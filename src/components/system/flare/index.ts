import type { FlareCommand, FlareNotice, FlareStart } from "./flare.worker";
import type { FlareSetup } from "./renderer";

/** A light that is running */
export type Flare = {
  /** Settles once it has gone and the screen is dark */
  readonly done: Promise<void>;
  /** Once it has gone, sends it through again, from the start, without
      setting it up again; settles when that pass has gone too */
  readonly again: () => Promise<void>;
  readonly dispose: () => void;
};

/**
 * The parts the light is measured from: the boot screen's, with its grid, or
 * a title's elsewhere (the home hero's name), without one. A title whose
 * letters are set one box each passes them as `letters`, so the lines are
 * drawn where each letter actually stands.
 */
export type FlareParts = {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly field?: HTMLElement;
  readonly grid?: HTMLElement;
  readonly letters?: readonly HTMLElement[];
};

export type FlareHooks = {
  /** The light is leaving the name, and will be out in this many seconds */
  readonly leaving?: (seconds: number) => void;
  /** How far through the intro it is, 0 to 1 */
  readonly progress?: (share: number) => void;
};

/** How the light looks, beyond the boot screen's own */
export type FlareLook = {
  /** A faint prism lens flare rides with the light */
  readonly lens?: boolean;
  /** At most this many device pixels per CSS pixel: a light that shares
      the GPU with other work can be drawn a little softer on dense screens */
  readonly maxDpr?: number;
};

/** The width of the letters' lines, in em, at least a pixel: as fine as the
    home page's drafted masthead */
const STROKE = 0.011;
/** Room around the name for its lines and their glow, in em */
const PAD = 0.6;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** A pass of the light: settled when it has gone, or failed */
function pass() {
  let settle = () => {};
  let fail: (error: Error) => void = () => {};
  const gone = new Promise<void>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  return { gone, settle, fail };
}

/* ---- How each letter's lines run out ---- */

/**
 * How much of a letter's line is left at a point of it: 1 whole, 0 gone,
 * with `u` across the letter's ink and `v` down it, both 0 to 1.
 */
type Dissolve = (u: number, v: number) => number;

/** C2-smooth 0-to-1 step, so a line thins out without a visible start or end */
function ease(from: number, to: number, x: number) {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * A line whole until `from` of the way across the letter along (dx, dy),
 * corner to corner, and gone by `to`: the mark's gradient strokes.
 */
function along(dx: number, dy: number, from: number, to: number): Dissolve {
  const length = Math.hypot(dx, dy);
  const [ux, uy] = [dx / length, dy / length];
  const corners = [0, ux, uy, ux + uy];
  const low = Math.min(...corners);
  const span = Math.max(...corners) - low;
  return (u, v) => 1 - ease(from, to, (u * ux + v * uy - low) / span);
}

/** Two dissolves side by side, handing over softly at `at` of its width, as
    the mark's two strokes do */
function split(left: Dissolve, right: Dissolve, at: number, soft = 0.1): Dissolve {
  return (u, v) => {
    const k = ease(at - soft, at + soft, u);
    return left(u, v) * (1 - k) + right(u, v) * k;
  };
}

/** Both dissolves at once: the line breaks off wherever either says */
function both(first: Dissolve, second: Dissolve): Dissolve {
  return (u, v) => first(u, v) * second(u, v);
}

/** The top breaks too: a corner of the letter's top runs out towards it,
    up and to the left (dx < 0) or right (dx > 0) */
const top = (dx: number, from = 0.58, to = 0.94) => along(dx, -1, from - 0.2, to - 0.22);

/**
 * Each capital's lines, for its first time in the name and its next. Every
 * letter runs out below or across and breaks at a corner of its top too, a
 * little differently each time, like the strokes of the Next.js mark. The first N is the mark's
 * own: its first stem whole, the diagonal running out, the second stem only
 * begun at the top.
 */
const LETTERS: Readonly<Record<string, readonly Dissolve[]>> = {
  J: [both(along(-0.45, 1, 0.36, 0.86), top(-0.9)), along(0.2, 1, 0.36, 0.84)],
  A: [both(along(0.55, 1, 0.38, 0.9), top(-1.1, 0.6, 0.98)), both(along(-0.55, 1, 0.38, 0.9), top(1.1, 0.6, 0.98))],
  N: [
    split(along(0.4, 1, 0.8, 1.15), along(0.12, 1, 0.16, 0.6), 0.5),
    both(split(along(0.3, 1, 0.5, 0.95), along(0, 1, 0.1, 0.5), 0.55), top(-0.8, 0.75, 1.05)),
  ],
  S: [both(along(-0.6, 1, 0.38, 0.9), top(0.9)), both(along(0.6, 1, 0.38, 0.9), top(-0.9))],
  E: [along(1, 0.2, 0.28, 0.88), both(along(1, 0.45, 0.32, 0.9), top(0.5, 0.78, 1.14))],
  K: [
    both(along(0.6, 1, 0.45, 0.98), top(0.9, 0.75, 1.05)),
    both(split(along(0.25, 1, 0.62, 1.08), along(0.15, 1, 0.34, 0.78), 0.42), top(-0.9, 0.82, 1.12)),
  ],
};
const ANY: readonly Dissolve[] = [along(0.5, 1, 0.42, 0.95)];

/**
 * Starts the boot screen's light (see ./renderer) on `canvas`, laid over
 * `parts`: in a worker where the browser can hand it the canvas, on this
 * thread where it can't. Rejects when there is no WebGL2 to draw it with.
 */
export async function startFlare(
  canvas: HTMLCanvasElement,
  parts: FlareParts,
  hooks: FlareHooks = {},
  look: FlareLook = {},
): Promise<Flare> {
  const style = getComputedStyle(parts.name);
  const em = parseFloat(style.fontSize);
  const font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
  // The lines must be drawn in the name's own face.
  await Promise.race([document.fonts.load(font), wait(1500)]);

  const text = parts.letters ? parts.letters.map((letter) => letter.textContent ?? " ").join("") : (parts.name.textContent ?? "");
  const measured = measure(parts, em);
  const setup: FlareSetup = {
    ...measured,
    dpr: Math.min(measured.dpr, look.maxDpr ?? Infinity),
    lens: look.lens,
  };
  const raster = rasterize(
    style.textTransform === "uppercase" ? text.toLocaleUpperCase() : text,
    style,
    font,
    setup,
    letterPositions(parts),
  );

  if (typeof Worker !== "undefined" && "transferControlToOffscreen" in canvas) {
    const offscreen = canvas.transferControlToOffscreen();
    const bitmap = await createImageBitmap(raster);
    const worker = new Worker(new URL("./flare.worker.ts", import.meta.url), { type: "module" });
    let current = pass();
    worker.onmessage = ({ data }: MessageEvent<FlareNotice>) => {
      if (data.type === "leaving") hooks.leaving?.(data.seconds);
      else if (data.type === "progress") hooks.progress?.(data.share);
      else if (data.type === "done") current.settle();
      else current.fail(new Error(data.message));
    };
    worker.onerror = (event) => current.fail(new Error(event.message));
    const start: FlareStart = { canvas: offscreen, raster: bitmap, setup };
    worker.postMessage(start satisfies FlareCommand, [offscreen, bitmap]);
    return {
      done: current.gone,
      again: () => {
        current = pass();
        worker.postMessage({ type: "again" } satisfies FlareCommand);
        return current.gone;
      },
      dispose: () => worker.terminate(),
    };
  }

  const { runFlare } = await import("./renderer");
  let current = pass();
  const run = runFlare(
    canvas,
    raster,
    setup,
    {
      leaving: (seconds) => hooks.leaving?.(seconds),
      progress: (share) => hooks.progress?.(share),
      done: () => current.settle(),
    },
    { request: (callback) => requestAnimationFrame(callback), cancel: (handle) => cancelAnimationFrame(handle) },
  );
  return {
    done: current.gone,
    again: () => {
      current = pass();
      run.replay();
      return current.gone;
    },
    dispose: run.stop,
  };
}

/** Turns a box on the page into the light's space: CSS pixels from the
    root's corner, undoing any scale the root is shown at */
function frame(root: HTMLElement) {
  const box = root.getBoundingClientRect();
  const k = box.width / (root.offsetWidth || box.width) || 1;
  return {
    width: box.width / k,
    height: box.height / k,
    x: (x: number) => (x - box.left) / k,
    y: (y: number) => (y - box.top) / k,
    k,
  };
}

/** Where each of a title's letters stands, from the left of the root */
function letterPositions(parts: FlareParts): readonly number[] | undefined {
  if (!parts.letters) return undefined;
  const space = frame(parts.root);
  return parts.letters.map((letter) => space.x(letter.getBoundingClientRect().left));
}

function measure(parts: FlareParts, em: number): FlareSetup {
  const space = frame(parts.root);
  const line = parts.name.getBoundingClientRect();
  const first = parts.letters?.[0]?.getBoundingClientRect();
  const last = parts.letters?.at(-1)?.getBoundingClientRect();
  const name = {
    left: space.x(first?.left ?? line.left),
    top: space.y(line.top),
    right: space.x(last?.right ?? line.right),
    height: line.height / space.k,
  };
  const pad = PAD * em;
  const ink = (getComputedStyle(parts.root).color.match(/[\d.]+/g) ?? ["0", "0", "0"])
    .slice(0, 3)
    .map((channel) => Number(channel) / 255) as [number, number, number];
  // The page rules its hairlines one device pixel wide (see the CSS).
  const sharp = matchMedia("(min-resolution: 2dppx)").matches;
  const sharper = matchMedia("(min-resolution: 3dppx)").matches;

  // Only the boot screen has a grid; a title elsewhere is lit over the page,
  // in the dark it sits in.
  const boot = Boolean(parts.field && parts.grid);
  let grid: FlareSetup["grid"] = { axisX: 0, axisY: 0, cell: 1, hair: 1, cover: 0, centerX: 0, centerY: 0, radius: 0 };
  if (parts.field && parts.grid) {
    const field = parts.field.getBoundingClientRect();
    const lines = getComputedStyle(parts.grid);
    const [offsetX = 0, offsetY = 0] = (lines.maskPosition || lines.webkitMaskPosition).split(" ").map(parseFloat);
    const cell = parseFloat((lines.maskSize || lines.webkitMaskSize).split(" ")[0]) || 1;
    grid = {
      axisX: space.x(field.left) + offsetX,
      axisY: space.y(field.top) + offsetY,
      cell,
      hair: sharper ? 1 / 3 : sharp ? 0.5 : 1,
      cover: sharp ? 1 : 0.5,
      centerX: space.x(field.left + field.width / 2),
      centerY: space.y(field.top + field.height / 2),
      radius: field.width / space.k / 2,
    };
  }

  // When the screen first painted, on a clock the worker shares
  const paint =
    performance.getEntriesByName("first-contentful-paint")[0] ?? performance.getEntriesByName("first-paint")[0];

  return {
    width: space.width,
    height: space.height,
    dpr: window.devicePixelRatio || 1,
    name: { left: name.left, top: name.top, right: name.right, em },
    box: { x: name.left - pad, y: name.top - pad, w: name.right - name.left + pad * 2, h: name.height + pad * 2 },
    stroke: Math.max(1, STROKE * em),
    grid,
    dark: boot ? document.documentElement.dataset.mode === "dark" : true,
    ink,
    paintedAt: boot && paint ? performance.timeOrigin + paint.startTime : undefined,
    freeze: boot ? devFreeze() : undefined,
  };
}

/**
 * The name as the page sets it, at device resolution over `setup.box`: the
 * letters' lines in red, each running out as its letter's dissolve says, and
 * the letters themselves in green. Glyph by glyph, kerned and spaced as the
 * page sets the line.
 */
function rasterize(
  text: string,
  style: CSSStyleDeclaration,
  font: string,
  setup: FlareSetup,
  positions?: readonly number[],
): HTMLCanvasElement {
  const { box, dpr, name, stroke } = setup;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(box.w * dpr);
  canvas.height = Math.round(box.h * dpr);
  const context = canvas.getContext("2d");
  // Each letter's line is drawn here first, to be thinned pixel by pixel.
  const scratch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!context || !scratch) throw new Error("Could not draw the name.");
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(dpr, 0, 0, dpr, -box.x * dpr, -box.y * dpr);
  context.font = font;
  context.textBaseline = "alphabetic";
  context.globalCompositeOperation = "lighter";
  context.fillStyle = "#0f0";

  // The baseline sits where CSS puts it in the name's 1em line.
  const metrics = context.measureText(text);
  const ascent = metrics.fontBoundingBoxAscent ?? 0.854 * name.em;
  const descent = metrics.fontBoundingBoxDescent ?? 0;
  const baseline = name.top + (name.em - (ascent + descent)) / 2 + ascent;
  const spacing = parseFloat(style.letterSpacing) || 0;

  const glyphs = Array.from(text);
  const seen = new Map<string, number>();
  let set = "";
  glyphs.forEach((glyph, index) => {
    set += glyph;
    const shape = context.measureText(glyph);
    const x = positions?.[index] ?? name.left + context.measureText(set).width - shape.width + spacing * index;
    if (!glyph.trim()) return;
    context.fillText(glyph, x, baseline);

    // Its line, over the letter's ink and a little room
    const left = x - shape.actualBoundingBoxLeft;
    const right = x + shape.actualBoundingBoxRight;
    const top = baseline - shape.actualBoundingBoxAscent;
    const bottom = baseline + shape.actualBoundingBoxDescent;
    const room = stroke * 2;
    const ox = Math.floor((left - room - box.x) * dpr);
    const oy = Math.floor((top - room - box.y) * dpr);
    const w = Math.ceil((right + room - box.x) * dpr) - ox;
    const h = Math.ceil((bottom + room - box.y) * dpr) - oy;
    scratch.canvas.width = w;
    scratch.canvas.height = h;
    scratch.setTransform(dpr, 0, 0, dpr, -box.x * dpr - ox, -box.y * dpr - oy);
    scratch.font = font;
    scratch.textBaseline = "alphabetic";
    scratch.lineWidth = stroke;
    scratch.lineJoin = "round";
    scratch.strokeStyle = "#f00";
    scratch.strokeText(glyph, x, baseline);

    const times = seen.get(glyph) ?? 0;
    seen.set(glyph, times + 1);
    const recipes = LETTERS[glyph] ?? ANY;
    const dissolve = recipes[Math.min(times, recipes.length - 1)];
    const image = scratch.getImageData(0, 0, w, h);
    const pixels = image.data;
    const across = right - left;
    const down = bottom - top;
    for (let py = 0; py < h; py++) {
      const v = (box.y + (oy + py + 0.5) / dpr - top) / down;
      for (let px = 0; px < w; px++) {
        const at = (py * w + px) * 4 + 3;
        if (!pixels[at]) continue;
        const u = (box.x + (ox + px + 0.5) / dpr - left) / across;
        pixels[at] = Math.round(pixels[at] * Math.min(Math.max(dissolve(u, v), 0), 1));
      }
    }
    scratch.putImageData(image, 0, 0);
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(scratch.canvas, ox, oy);
    context.restore();
  });
  return canvas;
}

/** In development, `?boot&boot-t=2.4` holds the light 2.4 s in, to study it */
function devFreeze(): number | undefined {
  if (process.env.NODE_ENV !== "development") return undefined;
  const value = Number(new URLSearchParams(window.location.search).get("boot-t"));
  return value > 0 ? value : undefined;
}
