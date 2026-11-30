import type { FlareNotice, FlareStart } from "./flare.worker";
import type { FlareSetup } from "./renderer";

/** A light that is running: settled once it has gone and the screen is dark */
export type Flare = {
  readonly done: Promise<void>;
  readonly dispose: () => void;
};

/** The boot screen's parts the light is measured from */
export type FlareParts = {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly field: HTMLElement;
  readonly grid: HTMLElement;
};

export type FlareHooks = {
  /** The light is leaving the name, and will be out in this many seconds */
  readonly leaving?: (seconds: number) => void;
};

/** The width of the letters' lines, in em: fine, as on the mark */
const STROKE = 0.012;
/** Room around the name for its lines and their glow, in em */
const PAD = 0.6;
/**
 * How the letters' lines dissolve, letter by letter in turn, as the Next.js
 * mark's do: whole along the top, then fading out along a direction, down
 * the letter or down and across it, from `from` of the way to `to`.
 */
const FADES = [
  { dx: 0.6, dy: 1, from: 0.42, to: 0.92 },
  { dx: 0, dy: 1, from: 0.34, to: 0.8 },
] as const;
/** How much each letter's fade differs from the last, so they don't repeat */
const VARY = 0.07;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Starts the boot screen's light (see ./renderer) on `canvas`, laid over
 * `parts`: in a worker where the browser can hand it the canvas, on this
 * thread where it can't. Rejects when there is no WebGL2 to draw it with.
 */
export async function startFlare(canvas: HTMLCanvasElement, parts: FlareParts, hooks: FlareHooks = {}): Promise<Flare> {
  const style = getComputedStyle(parts.name);
  const em = parseFloat(style.fontSize);
  const font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
  // The lines must be drawn in the name's own face.
  await Promise.race([document.fonts.load(font), wait(1500)]);

  const setup = measure(parts, em);
  const raster = rasterize(parts.name.textContent ?? "", style, font, setup);

  if (typeof Worker !== "undefined" && "transferControlToOffscreen" in canvas) {
    const offscreen = canvas.transferControlToOffscreen();
    const bitmap = await createImageBitmap(raster);
    const worker = new Worker(new URL("./flare.worker.ts", import.meta.url), { type: "module" });
    const done = new Promise<void>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<FlareNotice>) => {
        if (data.type === "leaving") hooks.leaving?.(data.seconds);
        else if (data.type === "done") resolve();
        else reject(new Error(data.message));
      };
      worker.onerror = (event) => reject(new Error(event.message));
    });
    const start: FlareStart = { canvas: offscreen, raster: bitmap, setup };
    worker.postMessage(start, [offscreen, bitmap]);
    return { done, dispose: () => worker.terminate() };
  }

  const { runFlare } = await import("./renderer");
  let settle = () => {};
  const done = new Promise<void>((resolve) => (settle = resolve));
  const stop = runFlare(
    canvas,
    raster,
    setup,
    { leaving: (seconds) => hooks.leaving?.(seconds), done: () => settle() },
    { request: (callback) => requestAnimationFrame(callback), cancel: (handle) => cancelAnimationFrame(handle) },
  );
  return { done, dispose: stop };
}

function measure(parts: FlareParts, em: number): FlareSetup {
  const screen = parts.root.getBoundingClientRect();
  const name = parts.name.getBoundingClientRect();
  const field = parts.field.getBoundingClientRect();
  const grid = getComputedStyle(parts.grid);
  const [offsetX = 0, offsetY = 0] = (grid.maskPosition || grid.webkitMaskPosition).split(" ").map(parseFloat);
  const cell = parseFloat((grid.maskSize || grid.webkitMaskSize).split(" ")[0]) || 1;
  // The page rules its hairlines one device pixel wide (see the CSS).
  const sharp = matchMedia("(min-resolution: 2dppx)").matches;
  const sharper = matchMedia("(min-resolution: 3dppx)").matches;
  const pad = PAD * em;
  const ink = (getComputedStyle(parts.root).color.match(/[\d.]+/g) ?? ["0", "0", "0"])
    .slice(0, 3)
    .map((channel) => Number(channel) / 255) as [number, number, number];

  // When the screen first painted, on a clock the worker shares
  const paint =
    performance.getEntriesByName("first-contentful-paint")[0] ?? performance.getEntriesByName("first-paint")[0];

  return {
    width: screen.width,
    height: screen.height,
    dpr: window.devicePixelRatio || 1,
    name: { left: name.left, top: name.top, right: name.right, em },
    box: { x: name.left - pad, y: name.top - pad, w: name.width + pad * 2, h: name.height + pad * 2 },
    stroke: Math.max(1, STROKE * em),
    grid: {
      axisX: field.left + offsetX,
      axisY: field.top + offsetY,
      cell,
      hair: sharper ? 1 / 3 : sharp ? 0.5 : 1,
      cover: sharp ? 1 : 0.5,
      centerX: field.left + field.width / 2,
      centerY: field.top + field.height / 2,
      radius: field.width / 2,
    },
    dark: document.documentElement.dataset.mode === "dark",
    ink,
    paintedAt: paint ? performance.timeOrigin + paint.startTime : undefined,
    freeze: devFreeze(),
  };
}

/**
 * The name as the page sets it, at device resolution over `setup.box`: the
 * letters' lines in red, each dissolving partway, and the letters in green.
 * Glyph by glyph, kerned and spaced as the page sets the line.
 */
function rasterize(text: string, style: CSSStyleDeclaration, font: string, setup: FlareSetup): HTMLCanvasElement {
  const { box, dpr, name } = setup;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(box.w * dpr);
  canvas.height = Math.round(box.h * dpr);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not draw the name.");
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(dpr, 0, 0, dpr, -box.x * dpr, -box.y * dpr);
  context.font = font;
  context.textBaseline = "alphabetic";
  context.globalCompositeOperation = "lighter";
  context.lineWidth = setup.stroke;
  context.lineJoin = "round";

  // The baseline sits where CSS puts it in the name's 1em line.
  const metrics = context.measureText(text);
  const ascent = metrics.fontBoundingBoxAscent ?? 0.854 * name.em;
  const descent = metrics.fontBoundingBoxDescent ?? 0;
  const baseline = name.top + (name.em - (ascent + descent)) / 2 + ascent;
  const spacing = parseFloat(style.letterSpacing) || 0;

  const glyphs = Array.from(text);
  let set = "";
  let drawn = 0;
  glyphs.forEach((glyph, index) => {
    set += glyph;
    const advance = context.measureText(glyph).width;
    const x = name.left + context.measureText(set).width - advance + spacing * index;
    if (!glyph.trim()) return;
    context.fillStyle = "#0f0";
    context.fillText(glyph, x, baseline);
    const top = baseline - 0.76 * name.em;
    context.strokeStyle = dissolve(context, drawn, x, top, x + advance, baseline);
    context.strokeText(glyph, x, baseline);
    drawn += 1;
  });
  return canvas;
}

/** A letter's line, whole and then fading out across its box */
function dissolve(
  context: CanvasRenderingContext2D,
  index: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): CanvasGradient {
  const fade = FADES[index % FADES.length];
  const shift = (Math.abs(Math.sin((index + 1) * 12.9898) * 43758.5453) % 1) * 2 * VARY - VARY;
  const length = Math.hypot(fade.dx, fade.dy);
  const [ux, uy] = [fade.dx / length, fade.dy / length];
  // The box's extent along the fade, through its centre
  const along = [
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ].map(([x, y]) => x * ux + y * uy);
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
  const middle = cx * ux + cy * uy;
  const low = Math.min(...along) - middle;
  const high = Math.max(...along) - middle;
  const gradient = context.createLinearGradient(cx + low * ux, cy + low * uy, cx + high * ux, cy + high * uy);
  const from = Math.min(Math.max(fade.from + shift, 0), 1);
  const to = Math.min(Math.max(fade.to + shift, from), 1);
  gradient.addColorStop(0, "rgba(255, 0, 0, 1)");
  gradient.addColorStop(from, "rgba(255, 0, 0, 1)");
  gradient.addColorStop(to, "rgba(255, 0, 0, 0)");
  gradient.addColorStop(1, "rgba(255, 0, 0, 0)");
  return gradient;
}

/** In development, `?boot&boot-t=2.4` holds the light 2.4 s in, to study it */
function devFreeze(): number | undefined {
  if (process.env.NODE_ENV !== "development") return undefined;
  const value = Number(new URLSearchParams(window.location.search).get("boot-t"));
  return value > 0 ? value : undefined;
}
