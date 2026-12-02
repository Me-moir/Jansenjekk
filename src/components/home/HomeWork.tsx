"use client";

import Image from "next/image";
import { useRef, type CSSProperties } from "react";
import { home } from "@/content/home";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { cx, useNow } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { Chapter } from "./Chapter";
import { drawRule, fadeUp, riseLines } from "./story";
import st from "./Story.module.css";
import s from "./HomeWork.module.css";

export type HomeWorkItem = {
  slug: string;
  name: string;
  tagline: string;
  year: string;
  /** When the work ran, e.g. "August 2026 – May 2027". */
  timeline: string;
  /** The opening screen of the live site, as captured for the Work page. */
  shot: string | null;
};

/** How far right of the pointer the preview floats, in px. */
const OFFSET = 36;

/* ---- Time in the field: each project's months, on one shared calendar ---- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A month as a count (year × 12 + month), so months can be measured. */
type Month = number;
type Span = { from: Month; to: Month };

/** "August 2026" → 2026 × 12 + 7. */
function readMonth(text: string): Month | null {
  const match = /([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})/.exec(text);
  const index = match ? MONTHS.findIndex((m) => m.toLowerCase() === match[1].toLowerCase()) : -1;
  return match && index >= 0 ? Number(match[2]) * 12 + index : null;
}
/** "August 2026 – May 2027" → the months it ran, first to last. */
function readSpan(timeline: string): Span | null {
  const [a, b] = timeline.split(/\s+[–—-]\s+/);
  const from = a ? readMonth(a) : null;
  const to = b ? readMonth(b) : null;
  return from !== null && to !== null && to >= from ? { from, to } : null;
}
const monthName = (m: Month) => `${MONTHS[m % 12]} ${Math.floor(m / 12)}`;
/** Where in its month a moment falls, as a fractional month. */
function monthAt(ms: number): number {
  const d = new Date(ms);
  const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getFullYear() * 12 + d.getMonth() + (d.getDate() - 1 + d.getHours() / 24) / days;
}

/** The calendar every project is set on: whole quarters, first month to last. */
function calendarFor(spans: (Span | null)[]) {
  const known = spans.filter((span): span is Span => span !== null);
  if (!known.length) return null;
  const lo = Math.floor(Math.min(...known.map((span) => span.from)) / 3) * 3;
  const hi = Math.ceil((Math.max(...known.map((span) => span.to)) + 1) / 3) * 3;
  const x = (m: number) => ((m - lo) / (hi - lo)) * 100;
  const quarters = Array.from({ length: (hi - lo) / 3 + 1 }, (_, i) => lo + i * 3);
  return { lo, hi, x, quarters };
}
type Calendar = NonNullable<ReturnType<typeof calendarFor>>;

/** A project's months on its row's line: what's done in ink, what's ahead faint. */
function Months({ span, calendar, index }: { span: Span; calendar: Calendar; index: number }) {
  const now = useNow();
  const left = calendar.x(span.from);
  const right = calendar.x(span.to + 1);
  const today = now === null ? null : monthAt(now);
  const done = today === null ? 0 : Math.min(1, Math.max(0, (today - span.from) / (span.to + 1 - span.from)));
  return (
    <span
      className={s.months}
      style={{ left: `${left}%`, width: `${right - left}%`, "--i": index } as CSSProperties}
      aria-hidden="true"
    >
      <span className={s.monthsDone} style={{ width: `${(done * 100).toFixed(2)}%` }} />
    </span>
  );
}

/** Today, ruled down through the calendar, while it falls within it. */
function Today({ calendar }: { calendar: Calendar }) {
  const now = useNow();
  if (now === null) return null;
  const today = monthAt(now);
  if (today < calendar.lo || today > calendar.hi) return null;
  return (
    <span className={s.today} style={{ left: `${calendar.x(today)}%` }} aria-hidden="true">
      <span className={s.todayLine} />
      <span className={s.todayLabel}>Today</span>
    </span>
  );
}

/**
 * Chapter four, the work: every live system as one large row of an index,
 * each opening its case study. On a pointer, a window onto the site floats
 * beside the cursor, showing whichever row it's over; on touch screens each
 * row carries its own picture.
 */
export function HomeWork({ items }: { items: HomeWorkItem[] }) {
  const root = useRef<HTMLElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const { title, note, link } = home.work;
  const spans = items.map((item) => readSpan(item.timeline));
  const calendar = calendarFor(spans);

  useGSAP(
    () => {
      const el = root.current;
      const card = preview.current;
      if (!el || !card) return;
      ensureSmoother();
      const reduce = prefersReducedMotion();
      const q = (selector: string, scope: ParentNode = el) => Array.from(scope.querySelectorAll<HTMLElement>(selector));

      /* ---- Arrival ---- */
      if (!reduce) {
        const [rail] = q("[data-rail]");
        if (rail) {
          q("[data-rule]", rail).forEach((rule) => drawRule(rule, { trigger: rail }));
          fadeUp(q("[data-rail-item]", rail), { trigger: rail, delay: 0.2 });
        }
        q("[data-head-title]").forEach((heading) => riseLines(heading));
        q("[data-head-note]").forEach((noteEl) => fadeUp(noteEl, { trigger: noteEl, delay: 0.35 }));
        q("[data-item]").forEach((item, i) => {
          q("[data-rule]", item).forEach((rule) => drawRule(rule, { trigger: item, delay: i * 0.04 }));
          q("[data-name]", item).forEach((name) => riseLines(name, { trigger: item, delay: 0.08 }));
          fadeUp(q("[data-fade]", item), { trigger: item, delay: 0.22 });
        });
      }

      /* ---- The calendar: months drawn along each line, today ruled down ---- */
      const [field] = q("[data-field]");
      let fieldIn: ScrollTrigger | null = null;
      if (field && !reduce) {
        field.dataset.anim = "";
        fieldIn = ScrollTrigger.create({
          trigger: field,
          start: "top 78%",
          once: true,
          onEnter: () => {
            field.dataset.in = "";
          },
        });
      }

      /* ---- The window that floats beside the pointer ---- */
      const rows = Array.from(el.querySelectorAll<HTMLAnchorElement>("[data-index]"));
      const shots = q("[data-shot]", card);
      const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
      gsap.set(card, { scale: 0.6, opacity: 0 });
      const toX = gsap.quickTo(card, "x", {
        duration: reduce ? 0 : 0.75,
        ease: "power3.out",
      });
      const toY = gsap.quickTo(card, "y", {
        duration: reduce ? 0 : 0.75,
        ease: "power3.out",
      });
      const toTilt = gsap.quickTo(card, "rotation", {
        duration: 1,
        ease: "power3.out",
      });
      const pointer = { x: 0, y: 0, inside: false, lastX: 0 };
      let active = -1;
      let shown = false;
      let placed = false;

      const show = (index: number) => {
        if (index !== active) {
          active = index;
          shots.forEach((shot, i) => {
            if (i === index) shot.dataset.on = "";
            else delete shot.dataset.on;
          });
          rows.forEach((row, i) => {
            if (i === index) row.dataset.active = "";
            else delete row.dataset.active;
          });
        }
        if (shown || index < 0) return;
        shown = true;
        el.dataset.previewing = "";
        gsap.to(card, {
          scale: 1,
          opacity: 1,
          duration: reduce ? 0 : 0.6,
          ease: "expo.out",
          overwrite: "auto",
        });
      };
      const hide = () => {
        if (!shown) return;
        shown = false;
        placed = false;
        delete el.dataset.previewing;
        rows.forEach((row) => delete row.dataset.active);
        active = -1;
        gsap.to(card, {
          scale: 0.6,
          opacity: 0,
          rotation: 0,
          duration: reduce ? 0 : 0.45,
          ease: "power3.out",
          overwrite: "auto",
        });
      };
      // Beside the pointer, in the section's own coordinates (the page moves
      // under a resting pointer as it scrolls); flipped left near the edge.
      const place = () => {
        const box = el.getBoundingClientRect();
        const w = card.offsetWidth;
        const right = pointer.x + OFFSET + w < box.right - 12;
        const x = pointer.x - box.left + (right ? OFFSET + w / 2 : -OFFSET - w / 2);
        const y = pointer.y - box.top;
        if (!placed) {
          placed = true;
          gsap.set(card, { x, y });
        }
        toX(x);
        toY(y);
      };
      const rowAt = (x: number, y: number) =>
        rows.findIndex((row) => {
          const r = row.getBoundingClientRect();
          return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        });
      const update = () => {
        if (!pointer.inside || !fine.matches) return;
        const index = rowAt(pointer.x, pointer.y);
        if (index < 0) {
          hide();
          return;
        }
        place();
        show(index);
      };

      const list = q("[data-list]")[0];
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        pointer.inside = true;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        if (!reduce) toTilt(gsap.utils.clamp(-6, 6, (e.clientX - pointer.lastX) * 0.35));
        pointer.lastX = e.clientX;
        update();
      };
      // Browsers send hover events (not moves) when the page scrolls a row
      // under a resting mouse.
      const onOver = (e: MouseEvent) => {
        if ((e as PointerEvent).pointerType && (e as PointerEvent).pointerType !== "mouse") return;
        pointer.inside = true;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        update();
      };
      const onLeave = () => {
        pointer.inside = false;
        hide();
      };
      // The tilt settles once the pointer rests.
      let settle = 0;
      const onRest = () => {
        window.clearTimeout(settle);
        settle = window.setTimeout(() => !reduce && toTilt(0), 90);
      };
      list?.addEventListener("pointermove", onMove);
      list?.addEventListener("pointermove", onRest);
      list?.addEventListener("mouseover", onOver);
      list?.addEventListener("pointerleave", onLeave);
      // Scrolling slides rows under a resting pointer.
      const follow = ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        end: "bottom top",
        onUpdate: update,
      });

      // Keyboard focus shows the same window, beside the focused row.
      const onFocus = (e: FocusEvent) => {
        const row = (e.target as Element).closest<HTMLAnchorElement>("[data-index]");
        if (!row || !fine.matches || !row.matches(":focus-visible")) return;
        const r = row.getBoundingClientRect();
        pointer.x = r.left + r.width * 0.42;
        pointer.y = r.top + r.height / 2;
        placed = false;
        place();
        show(Number(row.dataset.index));
      };
      const onBlur = () => {
        if (!pointer.inside) hide();
      };
      list?.addEventListener("focusin", onFocus);
      list?.addEventListener("focusout", onBlur);

      return () => {
        window.clearTimeout(settle);
        follow.kill();
        fieldIn?.kill();
        list?.removeEventListener("pointermove", onMove);
        list?.removeEventListener("pointermove", onRest);
        list?.removeEventListener("mouseover", onOver);
        list?.removeEventListener("pointerleave", onLeave);
        list?.removeEventListener("focusin", onFocus);
        list?.removeEventListener("focusout", onBlur);
        delete el.dataset.previewing;
      };
    },
    { scope: root, dependencies: [items.length] },
  );

  return (
    <section ref={root} className={cx(st.chapter, s.work)} aria-labelledby="work-title">
      <div className={st.inner}>
        <Chapter link={link} />

        <div className={s.head}>
          <h2 id="work-title" className={cx(st.display, s.title)} data-head-title>
            {title}
          </h2>
          <p className={s.note} data-head-note>
            {note}
          </p>
        </div>

        <div className={s.field} data-field>
          {calendar && (
            <div className={s.axis} aria-hidden="true">
              {calendar.quarters.slice(0, -1).map((m, i) => (
                <span key={m} className={s.tick} style={{ left: `${calendar.x(m)}%`, "--i": i } as CSSProperties}>
                  {m % 12 === 0 ? Math.floor(m / 12) : MONTHS[m % 12]}
                </span>
              ))}
            </div>
          )}
          {calendar && <Today calendar={calendar} />}

          <ol className={s.list} data-list>
            {items.map(({ slug, name, tagline, year, shot }, i) => (
              <li key={slug} className={s.item} data-item>
                <span className={s.rule} data-rule aria-hidden="true" />
                {calendar && spans[i] && <Months span={spans[i]} calendar={calendar} index={i} />}
                <SmartLink
                  href={`/work/${slug}`}
                  className={s.row}
                  data-index={i}
                  aria-label={`${name}: ${tagline}. Read the case study`}
                >
                  {shot && (
                    <span className={s.thumb} aria-hidden="true">
                      <Image
                        src={shot}
                        alt=""
                        fill
                        sizes="(hover: none) 92vw, (pointer: coarse) 92vw, (max-width: 860px) 92vw, 1px"
                        className={s.thumbImg}
                      />
                    </span>
                  )}
                  <span className={s.num} data-fade aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={s.name} data-name aria-hidden="true">
                    {name}
                  </span>
                  <span className={s.tagline} data-fade aria-hidden="true">
                    {tagline}
                  </span>
                  <span className={s.end} data-fade aria-hidden="true">
                    {spans[i] ? (
                      <span className={s.when}>
                        <span>{monthName(spans[i].from)}</span>
                        <span>{monthName(spans[i].to)}</span>
                      </span>
                    ) : (
                      <span className={s.when}>{year}</span>
                    )}
                    <span className={s.go} data-pointer="highlight">
                      <Icon name="arrowUp" size={17} strokeWidth={1.9} />
                    </span>
                  </span>
                </SmartLink>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* The window beside the pointer: one picture per row, crossfading */}
      <div ref={preview} className={s.preview} aria-hidden="true">
        {items.map(({ slug, shot }) =>
          shot ? (
            <span key={slug} className={s.shot} data-shot>
              <Image src={shot} alt="" fill sizes="480px" className={s.shotImg} />
            </span>
          ) : (
            <span key={slug} className={s.shot} data-shot />
          ),
        )}
      </div>
    </section>
  );
}
