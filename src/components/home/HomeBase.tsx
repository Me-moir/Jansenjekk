"use client";

import { useRef, useState } from "react";
import { home } from "@/content/home";
import { site } from "@/content/site";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { cx, formatOffset, formatTime, useNow } from "@/lib/hooks";
import { formatCoordinates } from "@/lib/hud";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { Chapter } from "./Chapter";
import { Daylight } from "./Daylight";
import { drawRule, fadeUp, hairlines } from "./story";
import { TacticalMap, distanceKm, type MapAnchor, type MapApi } from "./TacticalMap";
import st from "./Story.module.css";
import s from "./HomeBase.module.css";

const KM = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const [LAT, LON] = formatCoordinates(site.coordinates).split(" ");
/** Below this aspect ratio the map sits in a band above the copy. */
const TALL = "(max-aspect-ratio: 4/5)";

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

/** The clock's digits, its colon keeping the seconds. */
function Clock({ now }: { now: number | null }) {
  const [hours, minutes] = (now ? formatTime(now, site.timeZone) : "--:--").split(":");
  return (
    <span className={s.clock}>
      {hours}
      <span className={s.colon}>:</span>
      {minutes}
    </span>
  );
}

/**
 * Chapter two, where you work from: Manila, set as large and light as your
 * name is at the top of the page, then its local time as a world clock
 * reads it to the visitor, its coordinates and your availability, on a spec
 * sheet of hairlines. The tactical map of the Philippines holds the right,
 * its beacon on Manila; over it, the pointer reads its own position fix.
 */
export function HomeBase() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const fix = useRef<HTMLSpanElement>(null);
  const map = useRef<MapApi | null>(null);
  const [anchor, setAnchor] = useState<MapAnchor | null>(null);
  const now = useNow();
  const { link } = home.base;

  useGSAP(
    () => {
      const sectionEl = root.current;
      const stageEl = stage.current;
      const fixEl = fix.current;
      const copyEl = stageEl?.querySelector<HTMLElement>("[data-copy]");
      if (!sectionEl || !stageEl || !fixEl || !copyEl) return;
      ensureSmoother();
      const reduce = prefersReducedMotion();
      const q = (selector: string, scope: ParentNode = sectionEl) => Array.from(scope.querySelectorAll<HTMLElement>(selector));
      const stopHairlines = hairlines(sectionEl.querySelectorAll<SVGSVGElement>("[data-daylight]"));

      /* ---- Frame the map beside the copy (above it, on tall screens) ---- */
      const zone = { tall: false, edge: 0 };
      let placed: MapAnchor | null = null;
      const layout = () => {
        const tall = window.matchMedia(TALL).matches;
        const W = stageEl.offsetWidth;
        const H = stageEl.offsetHeight;
        if (!W || !H) return;
        const c = stageEl.getBoundingClientRect();
        const r = copyEl.getBoundingClientRect();
        let next: MapAnchor;
        if (tall) {
          // The whole archipelago in a band over the copy: Batanes sits ~5.7
          // scale units above Manila, Mindanao's south ~9.2 below.
          const bottom = r.top - c.top - 24;
          const scale = Math.max(12, Math.min(W * 0.058, bottom / 15.8));
          next = { x: W / 2 - 0.9 * scale, y: 6.1 * scale, side: "right", scale };
          sectionEl.style.setProperty("--map-h", `${Math.round(bottom + 24)}px`);
          zone.edge = bottom;
        } else {
          // Centred in the room right of the copy, Batanes to Mindanao in view.
          const edge = r.right - c.left;
          const scale = Math.min(W * 0.034, H * 0.058);
          const left = edge + 48;
          const right = W - 24;
          next = { x: (left + right) / 2 - 0.9 * scale, y: (H + 16 - 3.95 * scale) / 2, side: "right", scale };
          sectionEl.style.removeProperty("--map-h");
          sectionEl.style.setProperty("--edge", `${Math.round(edge)}px`);
          zone.edge = edge;
        }
        zone.tall = tall;
        next = { ...next, x: Math.round(next.x), y: Math.round(next.y), scale: Math.round((next.scale ?? 0) * 100) / 100 };
        if (!placed || placed.x !== next.x || placed.y !== next.y || placed.scale !== next.scale) {
          placed = next;
          setAnchor(next);
        }
      };
      layout();
      const observer = new ResizeObserver(() => layout());
      observer.observe(stageEl);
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
        const c = stageEl.getBoundingClientRect();
        const x = e.clientX - c.left;
        const y = e.clientY - c.top;
        const overMap = zone.tall ? y < zone.edge : x > zone.edge;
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
      stageEl.addEventListener("pointermove", onMove);
      stageEl.addEventListener("pointerleave", hideFix);

      /* ---- Arrival: the city tracks in, as your name does at the top ---- */
      if (!reduce) {
        const [rail] = q("[data-rail]");
        if (rail) {
          q("[data-rule]", rail).forEach((rule) => drawRule(rule, { trigger: rail }));
          fadeUp(q("[data-rail-item]", rail), { trigger: rail, delay: 0.2 });
        }
        const [city] = q("[data-city]");
        if (city) {
          gsap.fromTo(
            city,
            { letterSpacing: "0.62em", opacity: 0, filter: "blur(12px)" },
            {
              letterSpacing: "0.16em",
              opacity: 1,
              filter: "blur(0px)",
              duration: 2.4,
              ease: "expo.out",
              clearProps: "letterSpacing,opacity,filter",
              scrollTrigger: { trigger: city, start: "top 88%", once: true },
            },
          );
        }
        fadeUp(q("[data-fade]", copyEl), { trigger: copyEl, delay: 0.5, stagger: 0.08 });
        q("[data-spec]").forEach((row, i) => {
          q("[data-rule]", row).forEach((rule) => drawRule(rule, { trigger: row, delay: i * 0.06 }));
          fadeUp(q("[data-spec-item]", row), { trigger: row, delay: 0.2 + i * 0.06 });
        });
        // The day's arc draws itself over the horizon once its row is in view.
        q("[data-daylight]").forEach((day) => {
          day.dataset.anim = "";
          ScrollTrigger.create({
            trigger: day,
            start: "top 88%",
            once: true,
            onEnter: () => {
              day.dataset.in = "";
            },
          });
        });
      }

      return () => {
        cancelled = true;
        stopHairlines();
        observer.disconnect();
        stageEl.removeEventListener("pointermove", onMove);
        stageEl.removeEventListener("pointerleave", hideFix);
        hideFix();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} id="base" className={cx(st.chapter, s.base)} aria-labelledby="base-title">
      <div className={st.inner}>
        <Chapter link={link} />
      </div>

      <div ref={stage} className={s.stage}>
        <TacticalMap apiRef={map} anchor={anchor} className={s.map} />

        <div className={cx(st.inner, s.layer)}>
          <div className={s.copy} data-copy>
            <p className={st.kicker} data-fade>
              Base of operations
            </p>
            <h2 id="base-title" className={s.city}>
              <span className="visually-hidden">
                Base of operations: {site.city}, {site.country}
              </span>
              <span className={s.cityName} data-city aria-hidden="true">
                {site.city}
              </span>
            </h2>
            <p className={s.country} data-fade>
              {site.country}
            </p>

            <dl className={s.spec}>
              <div className={s.specRow} data-spec>
                <span className={s.specRule} data-rule aria-hidden="true" />
                <dt data-spec-item>Local time</dt>
                <dd data-spec-item>
                  <span className={s.time}>
                    <Clock now={now} />
                    <span className={s.zone}>{now ? formatOffset(now, site.timeZone) : "UTC+8"}</span>
                  </span>
                  <span className={s.relation}>{now ? relation(now) : " "}</span>
                </dd>
              </div>
              <div className={cx(s.specRow, s.specFigure)} data-spec>
                <span className={s.specRule} data-rule aria-hidden="true" />
                <dt data-spec-item>Daylight</dt>
                <dd data-spec-item>
                  <Daylight now={now} offset={now ? offsetMinutes(formatOffset(now, site.timeZone)) : 480} />
                </dd>
              </div>
              <div className={s.specRow} data-spec>
                <span className={s.specRule} data-rule aria-hidden="true" />
                <dt data-spec-item>Coordinates</dt>
                <dd data-spec-item>
                  <span className={s.coords}>
                    <span>{LAT}</span>
                    <span>{LON}</span>
                  </span>
                </dd>
              </div>
              <div className={s.specRow} data-spec>
                <span className={s.specRule} data-rule aria-hidden="true" />
                <dt data-spec-item>Availability</dt>
                <dd data-spec-item>
                  <span className={s.available}>{site.availability.long}</span>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <span ref={fix} className={cx("hud", s.fix)} aria-hidden="true" />
      </div>
    </section>
  );
}
