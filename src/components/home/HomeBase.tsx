"use client";

import { useRef, useState, type ReactNode } from "react";
import { site } from "@/content/site";
import { gsap, useGSAP } from "@/lib/gsap";
import { cx, formatOffset, formatTime, useNow } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { PROGRESS_EVENT } from "./HomeCompare";
import { TacticalMap, distanceKm, type MapAnchor, type MapApi } from "./TacticalMap";
import s from "./HomeBase.module.css";

const TITLE = "Base of operations";
const KM = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const STATEMENT = site.statement.replace(/'/g, "’");

type Fact = { label: string; value?: string; detail: ReactNode };

const FACTS: Fact[] = [
  {
    label: "Education",
    value: site.education.degree,
    detail: (
      <>
        Major in {site.education.major}
        <br />
        {site.education.school}
      </>
    ),
  },
  {
    label: "Practice Areas",
    detail: site.aboutRoles.join(", "),
  },
];

/* ---- Your local time, as a world clock reads it to whoever's visiting ---- */

/** Minutes east of UTC, from an offset name like "GMT+8", "GMT+05:30" or "GMT". */
function offsetMinutes(name: string) {
  const match = /([+-])(\d{1,2})(?::?(\d{2}))?/.exec(name);
  if (!match) return 0;
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

/** "Today, 8 hours ahead of you", in the visitor's terms. */
function relation(ms: number) {
  const here = -new Date(ms).getTimezoneOffset();
  const there = offsetMinutes(formatOffset(ms, site.timeZone));
  const diff = there - here;
  if (diff === 0) return "Same time as you";
  const day = (timeZone?: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
  const [theirs, yours] = [day(site.timeZone), day()];
  const when = theirs === yours ? "Today" : theirs > yours ? "Tomorrow" : "Yesterday";
  const abs = Math.abs(diff);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  const amount = [hours && `${hours} hour${hours === 1 ? "" : "s"}`, minutes && `${minutes} minutes`]
    .filter(Boolean)
    .join(" ");
  return `${when}, ${amount} ${diff > 0 ? "ahead of" : "behind"} you`;
}

/** "14°36′N": degrees and whole minutes, enough for a pointer fix. */
function dm(value: number, positive: string, negative: string) {
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.round((abs - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return `${deg}°${String(min).padStart(2, "0")}′${value >= 0 ? positive : negative}`;
}

/**
 * The fill's clip, before and after: a word is revealed left to right, with
 * room above and below for ascenders and descenders.
 */
const CLIP = { hidden: "inset(-30% 102% -30% -2%)", shown: "inset(-30% -6% -30% -2%)" };

/**
 * The section's title, drawn twice in one cell: an outline that's there from
 * the start, and the solid copy that fills it in, word by word, as the
 * section scrolls into view.
 */
function Heading({ copy }: { copy: "outline" | "solid" }) {
  return (
    <span className={cx(s.heading, s[copy])} data-heading={copy} aria-hidden={copy === "outline" ? true : undefined}>
      {TITLE.split(" ").map((word, i) => (
        <span key={i} className={s.word} data-word>
          {word}
        </span>
      ))}
    </span>
  );
}

/**
 * Home's second screen: where you work from, and who you are, at a glance.
 * Beside the tactical map of the Philippines (its beacon on Manila) sit the
 * section's title, Manila's local time as a world clock reads it to the
 * visitor, your statement, education, and practice areas.
 * Over the map, the pointer reads its latitude, longitude and distance from Manila.
 */
export function HomeBase() {
  const root = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const fix = useRef<HTMLSpanElement>(null);
  const map = useRef<MapApi | null>(null);
  const [anchor, setAnchor] = useState<MapAnchor | null>(null);
  const now = useNow();

  useGSAP(
    () => {
      const sectionEl = root.current;
      const cardEl = card.current;
      const fixEl = fix.current;
      const copyEl = cardEl?.querySelector<HTMLElement>("[data-copy]");
      const titleEl = cardEl?.querySelector<HTMLElement>("[data-title]");
      const solidEl = cardEl?.querySelector<HTMLElement>('[data-heading="solid"]');
      const outlineEl = cardEl?.querySelector<HTMLElement>('[data-heading="outline"]');
      if (!sectionEl || !cardEl || !fixEl || !copyEl || !titleEl || !solidEl || !outlineEl) return;
      ensureSmoother();
      const reduce = prefersReducedMotion();

      /* ---- Frame the map beside the overview (above it, on tall screens) ---- */
      // Where the map is: right of `edge` on wide screens, above it on tall ones.
      const zone = { portrait: false, edge: 0, floor: 0 };
      let placed: MapAnchor | null = null;

      const layout = () => {
        const portrait = window.matchMedia("(max-aspect-ratio: 4/5)").matches;
        const W = cardEl.offsetWidth;
        const H = cardEl.offsetHeight;
        if (!W || !H) return;
        // Wide screens: the title fills the overview's width on one line, up
        // to a size. Tall screens wrap it, at a size the stylesheet sets.
        if (portrait) {
          sectionEl.style.removeProperty("--title-size");
        } else {
          sectionEl.style.setProperty("--title-size", "100px");
          const size = Math.max(36, Math.min((copyEl.clientWidth / solidEl.offsetWidth) * 100, 104));
          sectionEl.style.setProperty("--title-size", `${size.toFixed(2)}px`);
        }
        const c = cardEl.getBoundingClientRect();
        const r = copyEl.getBoundingClientRect();
        let next: MapAnchor;
        if (portrait) {
          // The whole archipelago fills the band between the dock and the
          // overview: Batanes sits ~5.7 scale units above Manila, Mindanao's
          // south ~9.2 below.
          const top = 84;
          const bottom = r.top - c.top - 28;
          const scale = Math.max(12, Math.min(W * 0.06, (bottom - top) / 15.5));
          next = { x: W / 2 - 0.9 * scale, y: top + 5.9 * scale, side: "right", scale };
          // Solid down to Mindanao, gone before the overview.
          const fadeFrom = Math.min(top + 15.1 * scale, bottom);
          const fadeTo = Math.max(fadeFrom + 24, r.top - c.top - 8);
          sectionEl.style.setProperty("--fade-from", `${Math.round(fadeFrom)}px`);
          sectionEl.style.setProperty("--fade-to", `${Math.round(fadeTo)}px`);
          sectionEl.style.setProperty("--map-h", `${Math.round(fadeTo + 8)}px`);
          zone.edge = fadeTo;
        } else {
          // Centred in the space right of the overview, Batanes to Mindanao in view.
          const edge = r.right - c.left;
          const scale = Math.min(W * 0.035, H * 0.06);
          const left = edge + 40;
          const right = W - 40;
          next = { x: (left + right) / 2 - 0.9 * scale, y: (H + 10 - 3.95 * scale) / 2, side: "right", scale };
          sectionEl.style.removeProperty("--map-h");
          // The map fades in from just inside the overview's edge.
          sectionEl.style.setProperty("--edge", `${Math.round(edge)}px`);
          zone.edge = edge;
        }
        zone.portrait = portrait;
        zone.floor = H - 72;

        next = { ...next, x: Math.round(next.x), y: Math.round(next.y), scale: Math.round((next.scale ?? 0) * 100) / 100 };
        if (!placed || placed.x !== next.x || placed.y !== next.y || placed.scale !== next.scale) {
          placed = next;
          setAnchor(next);
        }
      };
      layout();

      const observer = new ResizeObserver(() => layout());
      observer.observe(cardEl);
      observer.observe(copyEl);
      let cancelled = false;
      document.fonts?.ready.then(() => {
        if (!cancelled) layout();
      });

      /* ---- A position fix beside the pointer, wherever it is over the map ---- */
      let shown = "";
      let fixW = 0;
      const hideFix = () => {
        if ("on" in fixEl.dataset) delete fixEl.dataset.on;
      };
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const c = cardEl.getBoundingClientRect();
        const x = e.clientX - c.left;
        const y = e.clientY - c.top;
        const overMap = zone.portrait ? y < zone.edge : x > zone.edge && y < zone.floor;
        const at = overMap && !(e.target as Element).closest("a, button") ? map.current?.locate(x, y) : null;
        if (!at) {
          hideFix();
          return;
        }
        const km = KM.format(distanceKm(at, site.coordinates));
        const text = `${dm(at.lat, "N", "S")} ${dm(at.lon, "E", "W")}\n${km} km from ${site.city}`;
        if (text !== shown) {
          fixEl.textContent = text;
          shown = text;
          fixW = fixEl.offsetWidth;
        }
        // It sits below-right of the pointer, and flips left near the edge.
        const left = x + 18 + fixW > c.width - 12 ? x - 18 - fixW : x + 18;
        fixEl.style.transform = `translate3d(${left}px, ${y + 20}px, 0)`;
        fixEl.dataset.on = "";
      };
      cardEl.addEventListener("pointermove", onMove);
      cardEl.addEventListener("pointerleave", hideFix);

      /* ---- The title fills in as the bar slides across to reveal it ---- */
      let onReveal: ((e: Event) => void) | null = null;
      if (!reduce) {
        sectionEl.dataset.fill = "";
        const solidWords = Array.from(solidEl.querySelectorAll<HTMLElement>("[data-word]"));
        const outlineWords = Array.from(outlineEl.querySelectorAll<HTMLElement>("[data-word]"));
        const fill = gsap.timeline({ paused: true });
        // The last 60% of the slide fills it, eased a little behind the bar.
        const follow = gsap.quickTo(fill, "progress", { duration: 0.6, ease: "power2.out" });
        onReveal = (e: Event) => follow(Math.min(1, Math.max(0, (Number((e as CustomEvent).detail) - 0.4) / 0.6)));
        window.addEventListener(PROGRESS_EVENT, onReveal);
        // Each word takes as long as it has letters, so the fill keeps an even pace.
        let at = 0;
        solidWords.forEach((word, i) => {
          const length = (word.textContent ?? "").length;
          fill.fromTo(word, { clipPath: CLIP.hidden }, { clipPath: CLIP.shown, duration: length, ease: "none" }, at);
          // The outline under a word fades once the fill has covered it.
          const outline = outlineWords[i];
          if (outline) fill.fromTo(outline, { opacity: 1 }, { opacity: 0, duration: 2, ease: "none" }, at + length - 1);
          at += length + 0.6;
        });
      }

      return () => {
        cancelled = true;
        if (onReveal) window.removeEventListener(PROGRESS_EVENT, onReveal);
        observer.disconnect();
        cardEl.removeEventListener("pointermove", onMove);
        cardEl.removeEventListener("pointerleave", hideFix);
        delete sectionEl.dataset.fill;
        hideFix();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} id="base" className={s.base} aria-labelledby="base-title">
      <div className={s.lift}>
        <div ref={card} className={s.card}>
          <div className="wallpaper" />
          <TacticalMap apiRef={map} anchor={anchor} className={s.map} />

          <div className={s.layer}>
            <div className={s.copy} data-copy>
              <h2 id="base-title" className={s.title} data-title>
                <Heading copy="outline" />
                <Heading copy="solid" />
              </h2>

              {/* Manila's time, as a world clock reads it to you */}
              <div className={s.clock}>
                <p className={s.place}>
                  <span className={s.city}>
                    {site.city}, {site.country}
                  </span>
                  <span className={s.relation}>{now ? relation(now) : " "}</span>
                </p>
                <p className={s.time}>
                  <span className={s.digits}>{now ? formatTime(now, site.timeZone) : "--:--"}</span>
                  <span className={cx("hud", s.offset)}>{now ? formatOffset(now, site.timeZone) : " "}</span>
                </p>
              </div>

              <p className={s.statement}>{STATEMENT}</p>

              <dl className={s.facts}>
                {FACTS.map(({ label, value, detail }) => (
                  <div key={label} className={s.fact}>
                    <dt>{label}</dt>
                    <dd>
                      {value && <span className={s.value}>{value}</span>}
                      <span className={s.detail}>{detail}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <span ref={fix} className={cx("hud", s.fix)} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
