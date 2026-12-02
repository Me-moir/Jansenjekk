"use client";

import type { CSSProperties } from "react";
import { home } from "@/content/home";
import { cx, useNow } from "@/lib/hooks";
import s from "./PathChart.module.css";

/** A moment as a year with its fraction, e.g. 1 December 2026 ≈ 2026.92. */
export function yearAt(ms: number) {
  const d = new Date(ms);
  const start = new Date(d.getFullYear(), 0, 1).getTime();
  const end = new Date(d.getFullYear() + 1, 0, 1).getTime();
  return d.getFullYear() + (ms - start) / (end - start);
}

const { chart } = home.path;
/** The years the chart spans: from the first year on it to the end of the last. */
export const CHART = {
  lo: Math.floor(Math.min(...chart.map((mark) => mark.from))),
  hi: Math.floor(Math.max(...chart.map((mark) => mark.from))) + 1,
};
export const chartX = (year: number) => ((Math.min(Math.max(year, CHART.lo), CHART.hi) - CHART.lo) / (CHART.hi - CHART.lo)) * 100;

/**
 * The road drawn to scale: your studies end to end along the first lane,
 * the company and the shipped systems that ran alongside them below, on a
 * ruler of years. Every stretch is in full ink until the page's script
 * reads it as you go, when a playhead moves along the years in step with
 * the stops sliding past, and only what's behind it is inked in.
 */
export function PathChart() {
  const now = useNow();
  // Until the clock is read, open stretches run to the end of the ruler.
  const today = now === null ? CHART.hi : yearAt(now);
  const lanes = Array.from(new Set(chart.map((mark) => mark.lane)))
    .sort((a, b) => a - b)
    .map((lane) => chart.filter((mark) => mark.lane === lane));
  const years = Array.from({ length: CHART.hi - CHART.lo }, (_, i) => CHART.lo + i);

  return (
    <div className={s.chart} data-chart aria-hidden="true">
      <div className={s.lanes}>
        {lanes.map((marks, i) => (
          <div key={i} className={s.lane}>
            {marks.map(({ label, from, to }) => {
              const left = chartX(from);
              if (to === undefined)
                return (
                  <span key={label} className={s.moment} style={{ left: `${left}%` }} data-moment data-from={from}>
                    <span className={s.momentLabel}>{label}</span>
                  </span>
                );
              const end = to === null ? today : to;
              const width = chartX(end) - left;
              return (
                <span
                  key={label}
                  className={s.stretch}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  data-stretch
                  data-from={from}
                  data-to={end}
                >
                  <span className={s.lit} data-lit />
                  <span className={cx(s.stretchLabel, left > 70 && s.labelEnd, left > 45 && s.labelLate)}>{label}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>

      <div className={s.ruler} style={{ "--years": CHART.hi - CHART.lo } as CSSProperties}>
        {years.map((year, i) => (
          <span
            key={year}
            className={cx(s.year, i === years.length - 1 && s.lastYear)}
            style={{ left: `${chartX(year)}%` }}
            data-tick={chartX(year)}
          >
            {year}
          </span>
        ))}
        {now !== null && (
          <span className={s.now} style={{ left: `${chartX(today)}%` }} data-tick={chartX(today)} data-tick-end>
            Now
          </span>
        )}
      </div>

      <span className={s.playhead} data-playhead>
        <span className={s.reading} data-reading />
      </span>
    </div>
  );
}
