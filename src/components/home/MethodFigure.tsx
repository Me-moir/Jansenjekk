import type { ReactNode } from "react";
import { cx } from "@/lib/hooks";
import f from "./Figure.module.css";
import s from "./MethodFigure.module.css";

/*
 * One drawing for each step of the method, on a 240 × 150 canvas, telling
 * the same system's story: first a map of who does what, when and with
 * what; then that map set into a structure, each place with its status;
 * then figures checked against what was published before; then the product,
 * live. Strokes that draw in are marked `data-draw`, dots that pop in
 * `data-pop`, labels that fade in `data-label`.
 */

function Label({ x, y, children, anchor = "start", ink }: { x: number; y: number; children: ReactNode; anchor?: "start" | "middle" | "end"; ink?: boolean }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={cx(f.label, s.text, ink && f.labelInk)} data-label>
      {children}
    </text>
  );
}

/* The living parts, run by the page once a step is reached: a dot that
   travels a path over and over (`data-packet`, its points in `data-path`), a
   ring that pings out (`data-ping`), a mark that blinks (`data-blink`).
   They're hidden until then. */
function Packet({ path }: { path: string }) {
  const [x, y] = path.split(" ")[0].split(",").map(Number);
  return <circle cx={x} cy={y} r={2.4} className={cx(f.fill, s.live)} data-packet data-path={path} />;
}
function Ping({ x, y, r = 9 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} className={cx(f.ink, s.live)} data-ping />;
}

/* ---- 01 Map the system: who does what, when it's due, what it needs ---- */
const MAP: [number, number][] = [
  [34, 98],
  [70, 42],
  [120, 82],
  [166, 34],
  [208, 86],
  [156, 126],
  [86, 128],
];
const LINKS: [number, number, boolean][] = [
  [0, 1, false],
  [1, 2, true],
  [2, 3, true],
  [3, 4, false],
  [4, 5, false],
  [5, 2, true],
  [2, 6, true],
  [6, 0, false],
  [1, 3, false],
];
function Survey() {
  return (
    <>
      <circle cx={120} cy={82} r={58} className={f.hair} pathLength={1} data-draw />
      {LINKS.map(([a, b, strong], i) => (
        <path
          key={i}
          d={`M${MAP[a][0]} ${MAP[a][1]}L${MAP[b][0]} ${MAP[b][1]}`}
          className={strong ? f.line : f.hair}
          pathLength={1}
          data-draw
        />
      ))}
      <circle cx={120} cy={82} r={9} className={f.ink} pathLength={1} data-draw />
      {MAP.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 2 ? 3.4 : 2.8} className={i === 2 ? f.node : cx(f.node, s.dim)} data-pop />
      ))}
      <Ping x={120} y={82} />
      <Packet path="120,82 70,42" />
      <Packet path="120,82 166,34" />
      <Packet path="120,82 156,126" />
      <Packet path="120,82 86,128" />
      <Label x={MAP[1][0] - 8} y={MAP[1][1] - 9} anchor="middle">
        Who
      </Label>
      <Label x={MAP[3][0] + 6} y={MAP[3][1] - 9} anchor="middle">
        When
      </Label>
      <Label x={MAP[5][0] + 12} y={MAP[5][1] + 3.5}>
        What
      </Label>
    </>
  );
}

/* ---- 02 Structure it: every process in its place, with its status ---- */
function Structure() {
  const leaves = [24, 72, 120, 168, 216];
  const done = [true, true, false, true, false];
  return (
    <>
      <path d="M120 26V48M48 48H192M48 48V66M120 48V66M192 48V66" className={f.line} pathLength={1} data-draw />
      <path d="M48 78V96M24 96H72M24 96V112M72 96V112" className={f.hair} pathLength={1} data-draw />
      <path d="M120 78V112" className={f.hair} pathLength={1} data-draw />
      <path d="M192 78V96M168 96H216M168 96V112M216 96V112" className={f.hair} pathLength={1} data-draw />
      <rect x={110} y={12} width={20} height={14} rx={2} className={f.ink} pathLength={1} data-draw />
      {[48, 120, 192].map((x) => (
        <rect key={x} x={x - 9} y={66} width={18} height={12} rx={2} className={f.line} pathLength={1} data-draw />
      ))}
      {leaves.map((x, i) => (
        <rect key={x} x={x - 7} y={112} width={14} height={10} rx={1.5} className={done[i] ? f.fill : f.line} data-pop />
      ))}
      {/* Each one's status: done, or still open */}
      <path d="M17 134H31M65 134H79M161 134H175" className={f.ink} pathLength={1} data-draw />
      <path d="M113 134H127M209 134H223" className={f.hair} pathLength={1} data-draw />
      {/* The open ones, coming in and going out of done */}
      <rect x={113} y={112} width={14} height={10} rx={1.5} className={cx(f.fill, s.live)} data-blink />
      <rect x={209} y={112} width={14} height={10} rx={1.5} className={cx(f.fill, s.live)} data-blink />
      <Packet path="120,26 120,48 48,48 48,66 48,78 48,96 24,96 24,112" />
      <Packet path="120,26 120,66 120,78 120,112" />
      <Packet path="120,26 120,48 192,48 192,66 192,78 192,96 216,96 216,112" />
    </>
  );
}

/* ---- 03 Design for trust: each figure beside the one before it ---- */
const PAIRS: [number, number][] = [
  [38, 34],
  [62, 58],
  [84, 92],
  [108, 100],
];
function Trust() {
  const ticks = [24, 44, 64, 84, 104, 124].map((y) => `M58 ${y}h6M176 ${y}h6`).join("");
  return (
    <>
      <path d="M64 18V128M176 18V128" className={f.line} pathLength={1} data-draw />
      <path d={ticks} className={f.hair} pathLength={1} data-draw />
      {PAIRS.map(([a, b], i) => (
        <path key={i} d={`M64 ${a}L176 ${b}`} className={i === 2 ? cx(f.ink, f.thick) : f.hair} pathLength={1} data-draw />
      ))}
      {PAIRS.map(([a, b], i) => (
        <g key={i}>
          <circle cx={64} cy={a} r={2.8} className={i === 2 ? f.node : cx(f.node, s.dim)} data-pop />
          <circle cx={176} cy={b} r={2.8} className={i === 2 ? f.node : cx(f.node, s.dim)} data-pop />
        </g>
      ))}
      <Packet path={`64,${PAIRS[2][0]} 176,${PAIRS[2][1]}`} />
      <Ping x={176} y={PAIRS[2][1]} r={5} />
      <Label x={64} y={144} anchor="middle">
        Before
      </Label>
      <Label x={176} y={144} anchor="middle" ink>
        Published
      </Label>
    </>
  );
}

/* ---- 04 Build and ship: the product, live ---- */
function Ship() {
  return (
    <>
      <rect x={22} y={18} width={138} height={112} rx={7} className={f.line} pathLength={1} data-draw />
      <path d="M22 36H160" className={f.hair} pathLength={1} data-draw />
      <path d="M34 54H112M34 66H96" className={cx(f.ink, f.thick)} pathLength={1} data-draw />
      <path d="M34 78H124" className={f.hair} pathLength={1} data-draw />
      <rect x={34} y={92} width={34} height={26} rx={2} className={f.hair} pathLength={1} data-draw />
      <rect x={74} y={92} width={34} height={26} rx={2} className={f.hair} pathLength={1} data-draw />
      <rect x={114} y={92} width={34} height={26} rx={2} className={f.hair} pathLength={1} data-draw />
      <rect x={34} y={24} width={56} height={6} rx={3} className={s.address} data-pop />
      <path d="M160 74H197" className={f.ink} pathLength={1} data-draw />
      <rect x={99} y={61} width={1.6} height={10} className={cx(f.fill, s.live)} data-blink />
      <Packet path="160,74 197,74" />
      <circle cx={206} cy={74} r={9} className={f.ink} pathLength={1} data-draw />
      <g data-pop>
        <circle cx={206} cy={74} r={3.2} className={f.fill} />
        <circle cx={206} cy={74} r={9} className={cx(f.ink, s.pulse)} />
        <circle cx={206} cy={74} r={9} className={cx(f.ink, s.pulse, s.pulseLate)} />
      </g>
      <Label x={206} y={104} anchor="middle" ink>
        Live
      </Label>
    </>
  );
}

const FIGURES = [Survey, Structure, Trust, Ship];

/** The drawing for step `index` (0 to 3) of the method. */
export function MethodFigure({ index, className }: { index: number; className?: string }) {
  const Figure = FIGURES[index] ?? Survey;
  return (
    <svg viewBox="0 0 240 150" className={cx(f.fig, s.figure, className)} aria-hidden="true" data-figure>
      <Figure />
    </svg>
  );
}
