import { site } from "@/content/site";
import { cx } from "@/lib/hooks";
import f from "./Figure.module.css";
import s from "./Daylight.module.css";

/** A day on a 240-unit line: ten units an hour. */
const W = 240;
const HORIZON = 46;
const PEAK = 12;
const xOf = (minutes: number) => (minutes / 1440) * W;
const clock = (minutes: number) => {
  const m = Math.round(minutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * When the sun rises and sets at a place on the day `ms` falls on there, in
 * minutes after its midnight (NOAA's solar equations, good to a minute or
 * two). Null where it doesn't rise or set that day.
 */
export function sunTimes(ms: number, { lat, lon }: { lat: number; lon: number }, offset: number) {
  const local = new Date(ms + offset * 60_000);
  const year = local.getUTCFullYear();
  const day = Math.round((Date.UTC(year, local.getUTCMonth(), local.getUTCDate()) - Date.UTC(year, 0, 1)) / 86_400_000);
  const g = ((2 * Math.PI) / 365) * day;
  const eq =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const rad = Math.PI / 180;
  const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null;
  const h = Math.acos(cosH) / rad;
  const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
  return { rise: wrap(720 - 4 * (lon + h) - eq + offset), set: wrap(720 - 4 * (lon - h) - eq + offset) };
}

/** Minutes after midnight at `offset` minutes east of UTC. */
const minutesAt = (ms: number, offset: number) => {
  const d = new Date(ms + offset * 60_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

/**
 * Today in Manila as a line of 24 hours: the sun's arc from sunrise to
 * sunset over the horizon, the hour it is there now, and, when you're
 * somewhere else, the hour it is where you are. Drawn from the clock and
 * the base's coordinates; nothing is drawn until the clock is read.
 */
export function Daylight({ now, offset }: { now: number | null; offset: number }) {
  const sun = now === null ? null : sunTimes(now, site.coordinates, offset);
  const here = now === null ? null : minutesAt(now, offset);
  const yours = now === null ? null : minutesAt(now, -new Date(now).getTimezoneOffset());
  const apart = here !== null && yours !== null && Math.abs(here - yours) >= 1;

  // The sun's height over the day, as a half sine from rise to set.
  const height = (m: number) => (sun && m >= sun.rise && m <= sun.set ? Math.sin((Math.PI * (m - sun.rise)) / (sun.set - sun.rise)) : 0);
  const arc = sun
    ? Array.from({ length: 49 }, (_, i) => {
        const m = sun.rise + ((sun.set - sun.rise) * i) / 48;
        return `${i ? "L" : "M"}${xOf(m).toFixed(2)} ${(HORIZON - (HORIZON - PEAK) * height(m)).toFixed(2)}`;
      }).join("")
    : "";
  const up = here !== null && sun !== null && here > sun.rise && here < sun.set;
  const hereY = here === null ? HORIZON : HORIZON - (HORIZON - PEAK) * height(here);
  const ticks = Array.from({ length: 25 }, (_, h) => `M${xOf(h * 60)} ${HORIZON}v${h % 6 === 0 ? 6 : 3}`).join("");

  return (
    <svg viewBox={`0 0 ${W} 86`} className={cx(f.fig, s.daylight)} role="img" aria-label={daylightLabel(sun)} data-daylight>
      {/* Daylight, washed in under the arc */}
      {sun && <path d={`${arc}Z`} className={s.wash} />}
      <path d={`M0 ${HORIZON}H${W}`} className={f.line} />
      <path d={ticks} className={f.hair} />
      {sun && <path d={arc} className={cx(f.ink, s.arc)} pathLength={1} />}
      {sun && (
        <>
          <path d={`M${xOf(sun.rise)} ${HORIZON - 4}v8M${xOf(sun.set)} ${HORIZON - 4}v8`} className={f.ink} />
          <text x={xOf(sun.rise)} y={HORIZON + 22} textAnchor="middle" className={cx(f.label, s.text)}>
            {clock(sun.rise)}
          </text>
          <text x={xOf(sun.set)} y={HORIZON + 22} textAnchor="middle" className={cx(f.label, s.text)}>
            {clock(sun.set)}
          </text>
        </>
      )}
      <text x={0} y={HORIZON + 22} className={cx(f.label, s.text, s.faint)}>
        00
      </text>
      <text x={W} y={HORIZON + 22} textAnchor="end" className={cx(f.label, s.text, s.faint)}>
        24
      </text>
      {/* Where you are, when it's another hour there */}
      {apart && yours !== null && (
        <g className={s.you}>
          <path d={`M${xOf(yours)} ${HORIZON + 1}l-3.5 7h7z`} className={s.youMark} />
          <text x={xOf(yours)} y={HORIZON + 36} textAnchor="middle" className={cx(f.label, s.text)}>
            You
          </text>
        </g>
      )}
      {/* The hour in Manila: the sun on its arc by day, a dot on the line by night */}
      {here !== null && (
        <g className={s.here}>
          <path d={`M${xOf(here)} ${HORIZON}V${hereY}`} className={f.ink} />
          <circle cx={xOf(here)} cy={hereY} r={up ? 4.2 : 3} className={up ? f.node : cx(f.node, s.moon)} />
        </g>
      )}
    </svg>
  );
}

function daylightLabel(sun: { rise: number; set: number } | null) {
  return sun
    ? `Daylight in ${site.city} today: sunrise at ${clock(sun.rise)}, sunset at ${clock(sun.set)}.`
    : `Daylight in ${site.city} today.`;
}
