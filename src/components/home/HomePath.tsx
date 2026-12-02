"use client";

import { Fragment, useRef } from "react";
import { home } from "@/content/home";
import { site } from "@/content/site";
import { gsap, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { Chapter } from "./Chapter";
import { CHART, chartX, PathChart, yearAt } from "./PathChart";
import { drawRule, fadeUp, riseLines } from "./story";
import st from "./Story.module.css";
import s from "./HomePath.module.css";

/** Screens wide enough to read the road across, left to right. */
const ACROSS = "(min-width: 900px) and (min-aspect-ratio: 1/1)";

/** The ScrollTrigger id of the pin that holds the road while it slides. */
export const PATH_PIN = "home-path-pin";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2021.4 → "May 2021". */
const reading = (year: number) => `${MONTHS[Math.min(11, Math.floor((year % 1) * 12))]} ${Math.floor(year)}`;

/**
 * Chapter six, the road so far: from senior high to now, one stop a year,
 * over a chart of the same road drawn to scale (studies end to end, with
 * the company and the shipped systems alongside). On wide screens the
 * chapter holds still and the years slide past from right to left as the
 * page scrolls, while a playhead reads along the chart in step; on narrow
 * ones the stops simply stack above the chart.
 */
export function HomePath() {
  const root = useRef<HTMLElement>(null);
  const { title, link, stops, now } = home.path;

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      ensureSmoother();
      if (prefersReducedMotion()) return;
      const q = (selector: string, scope: ParentNode = el) => Array.from(scope.querySelectorAll<HTMLElement>(selector));
      const [stage] = q("[data-stage]");
      const [track] = q("[data-track]");
      const [viewport] = q("[data-viewport]");
      const [chart] = q("[data-chart]");
      const [rail] = q("[data-rail]");
      const stopEls = q("[data-stop]");
      if (!stage || !track) return;
      if (rail) {
        q("[data-rule]", rail).forEach((rule) => drawRule(rule, { trigger: rail }));
        fadeUp(q("[data-rail-item]", rail), { trigger: rail, delay: 0.2 });
      }
      q("[data-title]").forEach((heading) => riseLines(heading, { trigger: stage }));

      const mm = gsap.matchMedia();
      mm.add(ACROSS, () => {
        // Laid out in a row (see the CSS), then held while the row slides.
        el.dataset.across = "";
        // The road slides within the page's two long rules, which crop it.
        const distance = () => Math.max(0, track.scrollWidth - (viewport ?? stage).clientWidth);

        /* The chart under the road reads along as the stops pass: its
           playhead stands on each stop's year as that stop comes to where
           the last one (now) comes to rest, so it runs faster over the long
           years between stops and reaches today as the road ends. */
        const stretches = chart
          ? q("[data-stretch]", chart).map((stretch) => ({
              lit: stretch.querySelector<HTMLElement>("[data-lit]"),
              from: Number(stretch.dataset.from),
              to: Number(stretch.dataset.to),
            }))
          : [];
        const moments = chart ? q("[data-moment]", chart) : [];
        const [playhead] = chart ? q("[data-playhead]", chart) : [];
        const [readout] = chart ? q("[data-reading]", chart) : [];
        const ticks = chart ? q("[data-tick]", chart) : [];
        if (chart) chart.dataset.reading = "";
        let marks: { p: number; year: number }[] = [];
        const measure = () => {
          const D = distance();
          const now = yearAt(Date.now());
          const origin = track.getBoundingClientRect().left;
          const offsets = stopEls.map((stop) => stop.getBoundingClientRect().left - origin);
          const last = offsets[offsets.length - 1] ?? 0;
          marks = [{ p: 0, year: CHART.lo }];
          stopEls.forEach((_, i) => {
            const year = home.path.stopsAt[i] ?? now;
            const p = D ? clamp01(1 - (last - offsets[i]) / D) : 1;
            marks.push({ p: Math.max(p, marks[marks.length - 1].p), year });
          });
          marks.push({ p: 1, year: now });
        };
        let shown = "";
        const read = (p: number) => {
          if (!chart || !marks.length) return;
          let year = marks[marks.length - 1].year;
          for (let k = 1; k < marks.length; k++) {
            const [a, b] = [marks[k - 1], marks[k]];
            if (p <= b.p) {
              year = b.p > a.p ? a.year + ((p - a.p) / (b.p - a.p)) * (b.year - a.year) : b.year;
              break;
            }
          }
          const x = chartX(year);
          if (playhead) playhead.style.left = `${x.toFixed(3)}%`;
          const text = reading(year);
          if (readout && text !== shown) {
            readout.textContent = text;
            shown = text;
          }
          // The ruler's own labels step aside from under the reading.
          if (readout && chart) {
            const W = chart.clientWidth;
            const at = (x / 100) * W;
            const half = readout.offsetWidth / 2 + 16;
            for (const tick of ticks) {
              const left = (Number(tick.dataset.tick) / 100) * W;
              const [a, b] = "tickEnd" in tick.dataset ? [left - tick.offsetWidth, left] : [left, left + tick.offsetWidth];
              if (b > at - half && a < at + half) tick.dataset.hidden = "";
              else delete tick.dataset.hidden;
            }
          }
          for (const { lit, from, to } of stretches) {
            if (lit) lit.style.transform = `scaleX(${clamp01((year - from) / Math.max(1e-6, to - from)).toFixed(4)})`;
          }
          for (const moment of moments) {
            if (year < Number(moment.dataset.from)) moment.dataset.off = "";
            else delete moment.dataset.off;
          }
        };

        const slide = gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            // ./PageBeam holds still while this pin runs.
            id: PATH_PIN,
            trigger: stage,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: true,
            invalidateOnRefresh: true,
            onRefresh: (self) => {
              measure();
              read(self.progress);
            },
            onUpdate: (self) => read(self.progress),
          },
        });
        measure();
        read(slide.scrollTrigger?.progress ?? 0);
        // Each stop comes up into view as it slides in from the right, its
        // stretch of the road drawing on ahead of it. Both finish before a
        // stop is two thirds of the way across, where the last one comes to
        // rest.
        stopEls.forEach((stop) => {
          const scrollTrigger = { trigger: stop, containerAnimation: slide, scrub: true };
          gsap.fromTo(
            q("[data-fade]", stop),
            { opacity: 0, y: 28 },
            {
              opacity: 1,
              y: 0,
              stagger: 0.05,
              ease: "power2.out",
              scrollTrigger: { ...scrollTrigger, start: "left 98%", end: "left 74%" },
            },
          );
          gsap.fromTo(
            q("[data-road]", stop),
            { scaleX: 0 },
            {
              scaleX: 1,
              transformOrigin: "0% 50%",
              ease: "power1.inOut",
              scrollTrigger: { ...scrollTrigger, start: "left 104%", end: "left 76%" },
            },
          );
        });
        return () => {
          delete el.dataset.across;
          if (chart) delete chart.dataset.reading;
          stretches.forEach(({ lit }) => lit?.style.removeProperty("transform"));
          moments.forEach((moment) => delete moment.dataset.off);
          ticks.forEach((tick) => delete tick.dataset.hidden);
        };
      });
      mm.add(`not all and ${ACROSS}`, () => {
        stopEls.forEach((stop) => {
          q("[data-road]", stop).forEach((road) => drawRule(road, { trigger: stop }));
          fadeUp(q("[data-fade]", stop), { trigger: stop });
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className={cx(st.chapter, s.path)} aria-labelledby="path-title">
      <div className={s.stage} data-stage>
        <div className={s.top}>
          <Chapter link={link} />
        </div>

        <div className={s.viewport} data-viewport>
          <div className={s.track} data-track>
            <div className={s.intro}>
              <h2 id="path-title" className={cx(st.display, s.title)} data-title>
                {title.map((line, i) => (
                  <Fragment key={i}>
                    {i > 0 && <br />}
                    {line}
                  </Fragment>
                ))}
              </h2>
              <span className={s.stopRule} aria-hidden="true" />
            </div>

            <ol className={s.stops}>
              {stops.map(({ year, when, title: stopTitle, body }) => (
                <li key={year + stopTitle} className={s.stop} data-stop>
                  <span className={s.year} data-fade>
                    {year}
                  </span>
                  <span className={s.stopRule} data-road aria-hidden="true" />
                  <span className={s.when} data-fade>
                    {when}
                  </span>
                  <h3 className={s.stopTitle} data-fade>
                    {stopTitle}
                  </h3>
                  <p className={s.stopBody} data-fade>
                    {body}
                  </p>
                </li>
              ))}
              <li className={cx(s.stop, s.now)} data-stop>
                <span className={s.year} data-fade>
                  {now.year}
                  <span className={s.live} aria-hidden="true" />
                </span>
                <span className={s.stopRule} data-road aria-hidden="true" />
                <span className={s.when} data-fade>
                  {now.when}
                </span>
                <h3 className={s.stopTitle} data-fade>
                  {now.title}
                </h3>
                <p className={s.stopBody} data-fade>
                  {site.availability.long}
                </p>
                <SmartLink href="/contact" className={s.nowLink} data-fade>
                  Write to me
                  <Icon name="chevronRight" size={13} strokeWidth={2.2} />
                </SmartLink>
              </li>
            </ol>
          </div>
        </div>

        {/* The road to scale, read along as the stops pass */}
        <div className={s.foot}>
          <PathChart />
        </div>
      </div>
    </section>
  );
}
