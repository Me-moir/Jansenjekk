import type { ReactNode } from "react";
import { cx } from "@/lib/hooks";
import f from "./Figure.module.css";
import s from "./Instrument.module.css";

/*
 * The instrument beside your practice: a dial whose bezel turns to the
 * discipline being read (its four quarters are numbered for them) and whose
 * face shows that discipline as a drawing. Each drawing takes its parts from
 * the discipline's own description: the requirements, failure points and
 * processes an analysis maps; the data model a build runs from and the
 * product it ships; an interface laid out on its grid around one clear
 * action; figures read against a target.
 *
 * Drawn on a 400-unit square around (200, 200): the bezel from r 164 to 188,
 * each face within r 136. Strokes that draw in are marked `data-draw`; dots
 * that pop in `data-pop`; labels that fade in `data-label`.
 */

const C = 200;
/** A point `r` from the centre, `deg` clockwise from straight up. */
function at(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [Math.round((C + r * Math.sin(a)) * 100) / 100, Math.round((C - r * Math.cos(a)) * 100) / 100];
}

/** The bezel's ticks: every 5°, longer every 30°. */
const TICKS = Array.from({ length: 72 }, (_, i) => {
  const deg = i * 5;
  const [x1, y1] = at(deg % 30 === 0 ? 168 : 174, deg);
  const [x2, y2] = at(180, deg);
  return `M${x1} ${y1}L${x2} ${y2}`;
}).join("");

export const FACES = ["Analysis", "Development", "Interface", "Analytics"] as const;

function Label({ x, y, children, anchor = "start", ink }: { x: number; y: number; children: ReactNode; anchor?: "start" | "middle" | "end"; ink?: boolean }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={cx(f.label, s.text, ink && f.labelInk)} data-label>
      {children}
    </text>
  );
}

/* ---- 01 Analysis: a scope with what the analysis maps ---- */
function Scope() {
  const req = at(104, 312);
  const fail = at(78, 60);
  const proc = at(118, 205);
  return (
    <>
      <circle cx={C} cy={C} r={45} className={f.hair} pathLength={1} data-draw />
      <circle cx={C} cy={C} r={90} className={f.hair} pathLength={1} data-draw />
      <circle cx={C} cy={C} r={136} pathLength={1} data-draw />
      <path d={`M64 ${C}H336`} className={f.hair} pathLength={1} data-draw />
      <path d={`M${C} 64V336`} className={f.hair} pathLength={1} data-draw />
      {/* A failure point, locked on */}
      <circle cx={fail[0]} cy={fail[1]} r={11} className={f.ink} pathLength={1} data-draw />
      <path
        d={`M${fail[0]} ${fail[1] - 19}v6M${fail[0]} ${fail[1] + 13}v6M${fail[0] - 19} ${fail[1]}h6M${fail[0] + 13} ${fail[1]}h6`}
        className={f.ink}
        pathLength={1}
        data-draw
      />
      <circle cx={fail[0]} cy={fail[1]} r={2.6} className={f.fill} data-pop />
      <circle cx={req[0]} cy={req[1]} r={3.4} className={f.node} data-pop />
      <circle cx={proc[0]} cy={proc[1]} r={3.4} className={f.node} data-pop />
      <Label x={req[0] + 11} y={req[1] - 9}>
        Requirements
      </Label>
      <Label x={fail[0] - 2} y={fail[1] + 36} anchor="middle" ink>
        Failure point
      </Label>
      <Label x={proc[0] + 11} y={proc[1] + 3.5}>
        Process
      </Label>
    </>
  );
}

/* ---- 02 Development: from the data model to the deployed product ---- */
function Table({ x, y, fields }: { x: number; y: number; fields: number[] }) {
  return (
    <>
      <rect x={x} y={y} width={76} height={13} className={f.washed} stroke="none" data-pop />
      <rect x={x} y={y} width={76} height={54} rx={2} className={f.line} pathLength={1} data-draw />
      <circle cx={x + 9} cy={y + 25} r={1.8} className={f.fill} data-pop />
      {fields.map((w, i) => (
        <path key={i} d={`M${x + 15} ${y + 25 + i * 11}h${w}`} className={i === 0 ? f.line : f.hair} pathLength={1} data-draw />
      ))}
    </>
  );
}
function Model() {
  return (
    <>
      <Table x={104} y={116} fields={[44, 30, 50]} />
      <Table x={222} y={100} fields={[38, 50, 26]} />
      <Table x={163} y={206} fields={[48, 26, 40]} />
      {/* Relations, each ending in a crow's foot at the many end */}
      <path d="M180 143H201V127H222M214 127L222 121M214 127L222 133" className={f.line} pathLength={1} data-draw />
      <path d="M142 170V233H163M155 233L163 227M155 233L163 239" className={f.line} pathLength={1} data-draw />
      <path d="M260 154V233H239M247 233L239 227M247 233L239 239" className={f.line} pathLength={1} data-draw />
      {/* Shipped */}
      <path d="M201 260V291" className={f.ink} pathLength={1} data-draw />
      <circle cx={201} cy={300} r={9} className={f.ink} pathLength={1} data-draw />
      <g data-pop>
        <circle cx={201} cy={300} r={3.2} className={f.fill} />
        <circle cx={201} cy={300} r={9} className={cx(f.ink, s.pulse)} />
        <circle cx={201} cy={300} r={9} className={cx(f.ink, s.pulse, s.pulseLate)} />
      </g>
      <Label x={104} y={107}>
        Data model
      </Label>
      <Label x={217} y={303.5} ink>
        Deployed
      </Label>
    </>
  );
}

/* ---- 03 Interface: a screen on its grid, around one clear action ---- */
const COLS = Array.from({ length: 12 }, (_, i) => 110 + i * 15.333);
function Screen() {
  return (
    <>
      {COLS.map((x, i) => (
        <rect key={i} x={x} y={137} width={11.333} height={127} className={s.column} data-pop />
      ))}
      <rect x={100} y={116} width={200} height={158} rx={7} className={f.line} pathLength={1} data-draw />
      <path d="M100 137H300" className={f.hair} pathLength={1} data-draw />
      <circle cx={112} cy={126.5} r={3} className={f.fill} data-pop />
      <path d="M241 126.5h12M259 126.5h12M277 126.5h12" className={f.line} pathLength={1} data-draw />
      <rect x={110} y={147} width={118} height={66} rx={2} className={f.line} pathLength={1} data-draw />
      <path d="M120 165H206M120 177H190" className={cx(f.ink, f.thick)} pathLength={1} data-draw />
      <path d="M120 189H196" className={f.hair} pathLength={1} data-draw />
      <rect x={120} y={197} width={32} height={8} rx={4} className={f.fill} data-pop />
      <rect x={233.3} y={147} width={57} height={66} rx={2} className={f.hair} pathLength={1} data-draw />
      <rect x={110} y={221} width={57} height={38} rx={2} className={f.hair} pathLength={1} data-draw />
      <rect x={171.7} y={221} width={57} height={38} rx={2} className={f.hair} pathLength={1} data-draw />
      <rect x={233.3} y={221} width={57} height={38} rx={2} className={f.hair} pathLength={1} data-draw />
      {/* The one action, called out below the screen */}
      <path d="M136 205V289" className={f.ink} pathLength={1} data-draw />
      <circle cx={136} cy={289} r={2.4} className={f.fill} data-pop />
      <Label x={144} y={292.5} ink>
        One clear action
      </Label>
      <Label x={300} y={108} anchor="end">
        12 col
      </Label>
    </>
  );
}

/* ---- 04 Analytics: figures read against a target ---- */
const BARS = [34, 46, 40, 58, 52, 70, 64, 84];
const TREND = [56, 62, 58, 76, 70, 92, 86, 118];
const TARGET = 104;
const x0 = (i: number) => 112 + i * 23;
function Chart() {
  const pts = TREND.map((v, i) => `${x0(i) + 4.5},${268 - v}`).join(" ");
  const [lx, ly] = [x0(7) + 4.5, 268 - TREND[7]];
  const ticks = BARS.map((_, i) => `M${x0(i) + 4.5} 268v5`).join("");
  return (
    <>
      {[148, 188, 228].map((y) => (
        <path key={y} d={`M104 ${y}H296`} className={f.hair} pathLength={1} data-draw />
      ))}
      {BARS.map((h, i) => (
        <rect key={i} x={x0(i)} y={268 - h} width={9} height={h} className={s.bar} data-pop />
      ))}
      <path d={`M104 268H296${ticks}`} className={f.line} pathLength={1} data-draw />
      <path d={`M104 ${268 - TARGET}H296`} className={f.line} pathLength={1} data-draw />
      <polyline points={pts} className={cx(f.ink, f.thick)} pathLength={1} data-draw />
      <circle cx={lx} cy={ly} r={8} className={f.ink} pathLength={1} data-draw />
      <circle cx={lx} cy={ly} r={3} className={f.node} data-pop />
      <Label x={104} y={268 - TARGET - 7}>
        Target
      </Label>
      <Label x={lx} y={ly - 16} anchor="middle" ink>
        Act
      </Label>
    </>
  );
}

const DRAWINGS = [Scope, Model, Screen, Chart];

/**
 * The dial. Live (`face` unset), it carries all four faces for the page's
 * script to turn between; otherwise it shows one face, still.
 */
export function Instrument({ face, className }: { face?: number; className?: string }) {
  const still = face !== undefined;
  const shown = still ? [face] : DRAWINGS.map((_, i) => i);
  return (
    <div className={cx(s.instrument, className)} data-instrument={still ? undefined : ""} data-face={still ? face : 0}>
      {/* A scope's sweep, for the first face */}
      <span className={s.sweep} aria-hidden="true" />
      <svg viewBox="0 0 400 400" className={cx(f.fig, s.svg)} aria-hidden="true">
        {/* The index the bezel turns to */}
        <path d="M195 1h10l-5 7z" className={f.fill} />
        <g data-bezel transform={still ? `rotate(${-90 * face} ${C} ${C})` : undefined}>
          <circle cx={C} cy={C} r={188} className={f.hair} pathLength={1} data-draw />
          <path d={TICKS} className={s.ticks} pathLength={1} data-draw />
          <circle cx={C} cy={C} r={162} className={f.hair} pathLength={1} data-draw />
          {FACES.map((_, i) => {
            const [x, y] = at(149, i * 90);
            return (
              <text
                key={i}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(${i * 90} ${x} ${y})`}
                className={cx(f.label, s.numeral)}
                data-numeral={i}
              >
                {String(i + 1).padStart(2, "0")}
              </text>
            );
          })}
        </g>
        {shown.map((i) => {
          const Drawing = DRAWINGS[i];
          return (
            <g key={i} data-face-drawing={i} className={s.face}>
              <Drawing />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
