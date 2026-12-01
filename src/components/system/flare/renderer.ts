/**
 * The boot screen's light, drawn on the GPU with WebGL2: a flare passing
 * slowly through the name.
 *
 * The capitals are hollow, drawn only in fine lines that run out partway, as
 * the strokes of the Next.js mark the light is modelled on do (see the
 * dissolves in ./index). Near the light the lines catch it, and their light
 * scatters through the dark as volumetric rays: every pixel walks 48 steps
 * towards the light, gathering the softened lines it crosses with a decaying
 * weight, so rays stream from them away from the light and through the
 * hollow letters. As in the reference, the walk runs at full resolution,
 * jittered by a tile of blue noise that shifts every frame, the beams carry
 * a fine blue-noise film grain, and everything goes through a filmic
 * exposure curve. The light falls off gently, as one over distance squared,
 * so it reaches the whole name. The grid's lines catch the same light.
 *
 * It moves like something heavy: from rest it is pushed, glides at the
 * speed it reached, and is braked softly to rest again, every change of
 * force eased in, so there is never a jolt. It comes up before the first
 * letter, passes through every one, and goes out as it glides away past the
 * last, so the screen ends all black.
 *
 * The home hero borrows it for its name (see Hero.tsx), without the grid
 * and with a faint prism lens flare riding along: ghosts of the light in
 * the lens, sliding the other way across the sky.
 *
 * It runs in a worker on an OffscreenCanvas where it can (see
 * flare.worker.ts), so the page hydrating underneath never holds it up, and
 * on the page's own thread where it can't.
 */

import { BLUE_NOISE_SIZE, blueNoise } from "./blue-noise";

/** What the light needs to know about the screen, measured on the page */
export type FlareSetup = {
  /** The canvas, in CSS pixels, and device pixels per CSS pixel */
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  /** The name's line box, in CSS pixels, and its font size */
  readonly name: { readonly left: number; readonly top: number; readonly right: number; readonly em: number };
  /** Where the name's raster sits on the screen, in CSS pixels */
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  /** The width of the letters' lines, in CSS pixels */
  readonly stroke: number;
  /** The grid behind the name, in CSS pixels (radius 0: no grid) */
  readonly grid: {
    readonly axisX: number;
    readonly axisY: number;
    readonly cell: number;
    readonly hair: number;
    readonly cover: number;
    readonly centerX: number;
    readonly centerY: number;
    readonly radius: number;
  };
  /** Dark appearance: light in the dark. Light appearance: it inks instead. */
  readonly dark: boolean;
  /** The ink, for the light appearance, as 0–1 sRGB */
  readonly ink: readonly [number, number, number];
  /** A faint lens flare rides with the light, its rings split into colour
      as through a prism (dark appearance only) */
  readonly lens?: boolean;
  /** When the boot screen first painted, in ms since the epoch */
  readonly paintedAt?: number;
  /** Development only: hold the light this many seconds in */
  readonly freeze?: number;
};

export type FlareEvents = {
  /** The light is leaving the name, and will be out in this many seconds */
  readonly leaving: (seconds: number) => void;
  /** How far through the intro it is, 0 to 1, a few times a second */
  readonly progress: (share: number) => void;
  /** The light has gone and the screen is dark */
  readonly done: () => void;
};

/** A light that is running */
export type FlareRun = {
  /** Once it has gone, sends it through again from the start */
  readonly replay: () => void;
  /** Stops it for good and frees the GPU */
  readonly stop: () => void;
};

export type FrameClock = {
  readonly request: (callback: (now: number) => void) => number;
  readonly cancel: (handle: number) => void;
};

/* ---- The light's timeline and motion ---- */

/** Seconds from before the first letter to past the last */
const SWEEP = 8.8;
/** How the sweep's time divides: the push from rest, then the glide at the
    speed it reached; the rest is the brake, longest, so it lands softly */
const PUSH = 0.25;
const GLIDE = 0.15;
/** Seconds the light takes to come up, warming like a lamp */
const RAMP = 1.2;
/** When the light is due, in seconds after the first paint. Started later
    (a slow page), it picks up that much further into its slow start, up to
    this much, so the boot screen keeps its length. */
const CUE = 0.2;
const MAX_LEAD = 1.2;
/** It runs from this many em before the first letter to as many past the
    last */
const RUN_UP = 1.3;
/** It starts going out once it is this many em past the last letter, and
    is out this many em before the end of its run */
const OUT_FROM = 0.15;
const OUT_TO = 0.25;
/** The height it passes at, in em from the top of the name's line: a little
    above the capitals, so its rays fan down past the letters */
const HEIGHT = -0.3;

/* ---- How it falls on the letters (lengths in em) ---- */

/** The light's fall-off, the reference's own: brightness over
    1 + 4.7 d², with d measured in the screen's shorter side, so it reaches
    across the whole name, brightest by the light */
const FALLOFF = 4.7;
/** The hot glow on the lines right by it, in the screen's shorter side */
const HALO = 0.094;
/** Everything fades out this far from the name's middle (from this far in),
    in the screen's shorter side */
const MASK = [1.35, 0.25] as const;
/** How soft the lines are that the rays are drawn from */
const GLOW = 0.04;

/* ---- Scattering ---- */

/** How far each pixel's walk reaches towards the light */
const DENSITY = 0.83;
/** How fast its weight decays per step, so near light counts most */
const DECAY = 0.94;
/** How bright the rays are */
const BEAMS = 3.4;
/** How far from itself, in em, each pixel's walk starts gathering light */
const SKIP = 0.1;
/** The rays' resolution, as the reference renders: the screen's own, up to
    1.75 device pixels per CSS pixel and 1920 across */
const RAY_SCALE = { dpr: 1.75, across: 1920 } as const;
/** The film grain in the beams */
const GRAIN = 0.03;
/** The grid lines' catch of the light */
const GRID_LIGHT = 0.2;
/** The grain on the grid's ground, kept faint: how much light it catches,
    how much shows away from the light, and how coarse it is */
const GROUND = { light: 0.035, ambient: 0.2, grain: 0.5 } as const;
/** The light's colour: a cool white */
const TINT: readonly [number, number, number] = [179 / 255, 191 / 255, 1];

/* ---- Shaders ---- */

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 color;
// Interleaved gradient noise: cheap, evenly spread jitter.
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/** A Gaussian blur along one axis, of the red channel */
const BLUR = `${HEAD}
uniform sampler2D source;
uniform vec2 stride;
uniform float sigma;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(source, 0));
  float sum = texture(source, uv).r;
  float weight = 1.0;
  for (int i = 1; i <= 64; i++) {
    float x = float(i);
    if (x > sigma * 3.0) break;
    float w = exp(-x * x / (2.0 * sigma * sigma));
    sum += (texture(source, uv + stride * x).r + texture(source, uv - stride * x).r) * w;
    weight += 2.0 * w;
  }
  color = vec4(sum / weight, 0.0, 0.0, 1.0);
}`;

/** The light's fall-off on the lines, the reference's: one over
    (1 + k d²), with d in the screen's shorter side */
const SPOT = `
uniform vec2 light;
uniform float side;
uniform float falloff;
float spot(vec2 q) {
  vec2 d = (q - light) / side;
  return 1.0 / (1.0 + dot(d, d) * falloff);
}
// The tile of blue noise, wrapped, and its frame-by-frame shift
uniform sampler2D noise;
uniform float frame;
float blue(ivec2 at) { return texelFetch(noise, at & ivec2(127), 0).r; }
`;

/** The scattering, at full resolution: each pixel walks towards the light,
    its start jittered by blue noise that shifts each frame along the golden
    ratio. It passes over the lines right beside it, so the rays start at
    the lines and stream away from the light, with no halo round them. */
const RAYS = `${HEAD}${SPOT}
uniform sampler2D glow;
uniform vec2 boxOrigin;
uniform vec2 boxSize;
uniform float texel;
uniform float density;
uniform float decay;
uniform float skip;
void main() {
  vec2 p = gl_FragCoord.xy * texel;
  vec2 delta = (p - light) * (density / 48.0);
  int f = int(frame);
  float jitter = fract(blue(ivec2(gl_FragCoord.xy) + ivec2(f * 73, f * 23)) + frame * 0.61803398875);
  vec2 q = p - delta * jitter;
  float w = 1.0;
  float sum = 0.0;
  float weight = 0.0;
  for (int i = 0; i < 48; i++) {
    q -= delta;
    float beyond = smoothstep(skip * 0.5, skip, length(q - p));
    sum += texture(glow, (q - boxOrigin) / boxSize).r * spot(q) * w * beyond;
    weight += w;
    w *= decay;
  }
  color = vec4(sum / weight, 0.0, 0.0, 1.0);
}`;

/** Everything together, at full resolution, over the page */
const COMPOSITE = `${HEAD}${SPOT}
uniform sampler2D raster;
uniform sampler2D glow;
uniform sampler2D rays;
uniform vec2 boxOrigin;
uniform vec2 boxSize;
uniform vec2 rayExtent;
uniform float dpr;
uniform float height;
uniform float halo;
uniform float level;
uniform float glowGain;
uniform float beams;
uniform vec3 tint;
uniform vec3 ink;
uniform bool paper;
uniform vec2 axis;
uniform float cell;
uniform float hair;
uniform float cover;
uniform vec3 field;
uniform float gridLight;
uniform vec4 tiles;
uniform vec2 maskAt;
uniform vec2 maskSpan;
uniform float grain;
uniform bool lens;
uniform vec2 centre;

// The grid's vignette, stop for stop as the page draws it.
const float VIGNETTE[11] = float[11](1.0, 1.0, 1.0, 1.0, 0.945, 0.796, 0.606, 0.394, 0.198, 0.055, 0.0);
float vignette(float x) {
  x = clamp(x, 0.0, 1.0) * 10.0;
  int i = min(int(x), 9);
  return mix(VIGNETTE[i], VIGNETTE[i + 1], x - float(i));
}

// How far each colour spreads in the lens, as through a prism: red widest,
// blue least; wider still in the halos, so their colours outlast the blur
const vec3 SPLIT = vec3(1.06, 1.0, 0.94);
const vec3 BOKEH_SPLIT = vec3(1.1, 1.0, 0.9);
// The site's prism colours, for the ghosts' tints
const vec3 AMBER = vec3(255.0, 196.0, 120.0) / 255.0;
const vec3 VIOLET = vec3(0.78, 0.72, 1.0);

// A ghost of the light in the lens's glass: a soft disc. Each colour lands
// a little further out than the next, so its edge splits into the
// spectrum, red outermost, through amber and white to cyan and blue within.
vec3 ghost(vec2 p, vec2 at, float radius) {
  vec3 d = length(p - at) / (radius * SPLIT);
  return 1.0 - smoothstep(vec3(0.4), vec3(1.0), d);
}

// A halo of it: a ring well out of focus, broad and soft, its colours
// split the same way
vec3 bokeh(vec2 p, vec2 at, float radius) {
  vec3 e = (length(p - at) / (radius * BOKEH_SPLIT) - 0.86) / 0.14;
  return exp(-e * e);
}

// The lens flare: faint ghosts and halos strung along the line from the
// light through the middle of the frame, well clear of the name, sliding
// the other way as the light moves. The light itself stays unseen.
vec3 lensFlare(vec2 p) {
  vec2 axis = centre - light;
  vec3 sum = bokeh(p, light + axis * 1.3, 0.06 * side) * 0.028;
  sum += ghost(p, light + axis * 1.58, 0.03 * side) * VIOLET * 0.05;
  sum += bokeh(p, light + axis * 2.05, 0.11 * side) * 0.034;
  sum += ghost(p, light + axis * 2.4, 0.014 * side) * AMBER * 0.08;
  return sum;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, height - gl_FragCoord.y);
  vec2 p = px / dpr;
  vec2 uv = (p - boxOrigin) / boxSize;
  vec4 letters = texture(raster, uv);
  // The letters are their lines alone: no fill of light, and no glow
  // inside them.
  float outside = 1.0 - letters.g;
  float edge = letters.r;
  float rim = texture(glow, uv).r * glowGain;

  float lit = spot(p) * level;
  vec2 d = p - light;
  float hot = exp(-dot(d, d) / (halo * halo)) * level;
  float soft = rim * lit * outside;
  // The lines lead; their glow is only a faint bloom beside them.
  float line = max(edge, soft * 0.4) * hot * 0.7;
  float outline = max(edge * lit, soft * 0.3) * (1.0 + hot * 0.9);
  // The letters are hollow, as the mark is: the rays pass through them.
  float beam = texture(rays, p / rayExtent).r * glowGain * beams * level;

  // The letters stand over the grid: its lines stop at them.
  vec2 g = mod(p - axis, cell);
  float onLine = (g.x < hair || g.y < hair) ? 1.0 : 0.0;
  float grid = onLine * vignette(length(p - field.xy) / field.z) * cover * outside;
  float caught = grid * gridLight * (lit + beam * 1.6 + hot);

  // The grid's ground has a fine, still grain, which only the light shows:
  // a faint, matte surface behind the lines. It runs on behind the hollow
  // letters, so they blend into it rather than standing out dark.
  float speck = blue(ivec2(px)) - 0.5;
  float ground = max(1.0 + speck * tiles.w * 2.0, 0.0) * tiles.x;
  caught += ground * vignette(length(p - field.xy) / field.z) * (lit + level * tiles.y) * step(0.0, field.z - 1.0);

  vec3 radiance = tint * line
    + mix(vec3(1.0), tint, 0.5) * outline
    + tint * outline * 0.4
    + tint * beam
    + tint * caught;
  // A wide, soft round fade about the name, as the reference's
  float reach = smoothstep(maskSpan.x, maskSpan.y, length(p - maskAt) / side);
  // The lens's flare is in the glass, not the scene: no fade about the name
  vec3 flare = lens && !paper ? lensFlare(p) * level : vec3(0.0);
  vec3 c = 1.0 - exp(-(radiance * reach + flare) * 1.3);
  // Film grain from decorrelated blue noise, only where the beams are dim to
  // middling and never on the lines
  int f = int(frame);
  ivec2 at = ivec2(px) * ivec2(3, 5) + ivec2(f * 37 + 53, f * 109 + 17);
  float n = (fract(blue(at) + frame * 0.61803398875 + 0.38196601125) - 0.5) * 2.0;
  float b = beam * reach;
  float gate = smoothstep(0.003, 0.05, b) * (1.0 - smoothstep(0.4, 1.0, b))
    * (1.0 - smoothstep(0.02, 0.3, max(edge, rim)));
  c = clamp(c + n * grain * gate, 0.0, 1.0);
  // A still, sub-level dither, so the dark gradients never band
  c = max(c + (ign(px) - 0.5) / 255.0, 0.0);

  if (paper) {
    // On paper the light inks instead, softer, so its rays read as shade.
    float a = dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.75;
    color = vec4(ink * a, a);
  } else {
    color = vec4(c, max(c.r, max(c.g, c.b)));
  }
}`;

/* ---- The motion ---- */

/**
 * The light's progress along its path, 0 to 1, at `u` (0 to 1) of the sweep:
 * a heavy body, integrated in closed form. It is pushed from rest with
 * a = sin²(πt/T1), the force building from nothing and easing off again;
 * glides at the speed that gave it; then is braked with a = −D sin²(πs/T2),
 * which takes back exactly that speed, so it comes to rest with the brake
 * easing off too. No change of force is sudden, so nothing jolts.
 */
export function sweep(u: number): number {
  const t = Math.min(Math.max(u, 0), 1);
  const t1 = PUSH;
  const glide = GLIDE;
  const t2 = 1 - PUSH - GLIDE;
  const speed = t1 / 2;
  const pushed = (t1 * t1) / 4;
  const glided = speed * glide;
  const wave = (span: number, s: number) => ((span * span) / (8 * Math.PI * Math.PI)) * (Math.cos((2 * Math.PI * s) / span) - 1);
  let x: number;
  if (t <= t1) {
    x = (t * t) / 4 + wave(t1, t);
  } else if (t <= t1 + glide) {
    x = pushed + speed * (t - t1);
  } else {
    const s = t - t1 - glide;
    x = pushed + glided + speed * s - ((2 * speed) / t2) * ((s * s) / 4 + wave(t2, s));
  }
  return x / (pushed + glided + (speed * t2) / 2);
}

/** When (0 to 1 of the sweep) the light reaches `along` (0 to 1) of its path */
function reaches(along: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (sweep(middle) < along) low = middle;
    else high = middle;
  }
  return high;
}

/** C2-smooth 0-to-1 step, for lights coming up and going out without a seam */
const ease = (from: number, to: number, x: number) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/* ---- WebGL ---- */

type Uniform = number | readonly number[] | boolean;

function compile(gl: WebGL2RenderingContext, fragment: string) {
  const stage = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Could not create a shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? "A shader did not compile.");
    }
    return shader;
  };
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create a program.");
  gl.attachShader(program, stage(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, stage(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? "A program did not link.");
  }
  const locations = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name) ?? null;
  };
  return {
    /** Uses the program with these uniforms; textures are [unit] numbers */
    use(uniforms: Record<string, Uniform>, samplers: Record<string, number> = {}) {
      gl.useProgram(program);
      for (const [name, unit] of Object.entries(samplers)) gl.uniform1i(at(name), unit);
      for (const [name, value] of Object.entries(uniforms)) {
        const location = at(name);
        if (typeof value === "boolean") gl.uniform1i(location, value ? 1 : 0);
        else if (typeof value === "number") gl.uniform1f(location, value);
        else if (value.length === 2) gl.uniform2f(location, value[0], value[1]);
        else if (value.length === 3) gl.uniform3f(location, value[0], value[1], value[2]);
        else gl.uniform4f(location, value[0], value[1], value[2], value[3]);
      }
    },
  };
}

type Surface = { texture: WebGLTexture; framebuffer: WebGLFramebuffer; width: number; height: number };

function surface(gl: WebGL2RenderingContext, width: number, height: number, precise: boolean): Surface {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) throw new Error("Could not create a render target.");
  gl.bindTexture(gl.TEXTURE_2D, texture);
  filtering(gl);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    precise ? gl.RGBA16F : gl.RGBA8,
    width,
    height,
    0,
    gl.RGBA,
    precise ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    null,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return { texture, framebuffer, width, height };
}

function filtering(gl: WebGL2RenderingContext) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function bind(gl: WebGL2RenderingContext, textures: readonly WebGLTexture[]) {
  textures.forEach((texture, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  });
}

function context(canvas: HTMLCanvasElement | OffscreenCanvas): WebGL2RenderingContext | null {
  const attributes: WebGLContextAttributes = {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  };
  return typeof OffscreenCanvas !== "undefined" && canvas instanceof OffscreenCanvas
    ? canvas.getContext("webgl2", attributes)
    : (canvas as HTMLCanvasElement).getContext("webgl2", attributes);
}

/**
 * Starts the light on `canvas` over `raster` (the name drawn at device
 * resolution over `setup.box`: its lines in red, its letters in green).
 * Once it has gone it stops drawing, the canvas left clear, until it is
 * sent through again.
 */
export function runFlare(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  raster: ImageBitmap | HTMLCanvasElement,
  setup: FlareSetup,
  events: FlareEvents,
  clock: FrameClock,
): FlareRun {
  const { width, height, dpr, name, box, grid } = setup;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const gl = context(canvas);
  if (!gl) throw new Error("WebGL2 is unavailable.");

  const precise = Boolean(gl.getExtension("EXT_color_buffer_float"));
  const blur = compile(gl, BLUR);
  const scatter = compile(gl, RAYS);
  const composite = compile(gl, COMPOSITE);
  gl.bindVertexArray(gl.createVertexArray());
  gl.disable(gl.BLEND);

  /** Blurs `from` into `to` (through `across`), both ways */
  const soften = (from: WebGLTexture, across: Surface, to: Surface, sigma: number) => {
    gl.viewport(0, 0, to.width, to.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, across.framebuffer);
    bind(gl, [from]);
    blur.use({ stride: [1 / to.width, 0], sigma }, { source: 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
    bind(gl, [across.texture]);
    blur.use({ stride: [0, 1 / to.height], sigma }, { source: 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // The name, as drawn on the page, and its lines softened once
  const letters = gl.createTexture();
  if (!letters) throw new Error("Could not create the name's texture.");
  gl.bindTexture(gl.TEXTURE_2D, letters);
  filtering(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, raster);
  const glow = surface(gl, raster.width, raster.height, precise);
  soften(letters, surface(gl, raster.width, raster.height, precise), glow, GLOW * name.em * dpr);

  // Softening spreads a line thin: bring its peak back to about a third of
  // the line's, as a soft glow stands to the line it comes from.
  const glowGain = 0.32 / Math.min(1, setup.stroke / (GLOW * name.em * Math.sqrt(2 * Math.PI)));

  // The rays at the reference's resolution
  const scale = Math.min(Math.max(dpr, 1), RAY_SCALE.dpr, RAY_SCALE.across / Math.max(width, 1));
  const texel = 1 / scale;
  const rays = surface(gl, Math.ceil(width * scale), Math.ceil(height * scale), precise);

  // The blue noise, one byte a texel, read texel by texel
  const noise = gl.createTexture();
  if (!noise) throw new Error("Could not create the noise texture.");
  gl.bindTexture(gl.TEXTURE_2D, noise);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, BLUE_NOISE_SIZE, BLUE_NOISE_SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, blueNoise());
  const side = Math.min(width, height);

  const em = name.em;
  const start = name.left - RUN_UP * em;
  const end = name.right + RUN_UP * em;
  const outFrom = name.right + OUT_FROM * em;
  const outTo = end - OUT_TO * em;
  const goneAt = reaches((outTo - start) / (end - start));
  const shared = {
    boxOrigin: [box.x, box.y],
    boxSize: [box.w, box.h],
    side,
    falloff: FALLOFF,
  } as const;

  let handle = 0;
  let began: number | undefined;
  let frame = 0;
  let lead = 0;
  let leaving = false;
  let told = -1;
  let finished = false;
  let passes = 0;

  const draw = (now: number) => {
    if (began === undefined) {
      began = now;
      // Only the first pass keeps time with the page's first paint.
      const late =
        setup.paintedAt === undefined || passes > 0 ? 0 : (performance.timeOrigin + now - setup.paintedAt) / 1000 - CUE;
      lead = Math.min(Math.max(late, 0), MAX_LEAD);
    }
    const held = setup.freeze !== undefined;
    const t = setup.freeze ?? (now - began) / 1000;
    const progress = held ? t / SWEEP : (t + lead) / SWEEP;
    const x = start + (end - start) * sweep(progress);
    const light = [x, name.top + HEIGHT * em];
    const rise = held ? 1 : ease(0, RAMP, t);
    const level = rise * (1 - ease(outFrom, outTo, x));

    gl.bindFramebuffer(gl.FRAMEBUFFER, rays.framebuffer);
    gl.viewport(0, 0, rays.width, rays.height);
    bind(gl, [glow.texture, noise]);
    scatter.use(
      { ...shared, light, texel, density: DENSITY, decay: DECAY, skip: SKIP * em, frame },
      { glow: 0, noise: 1 },
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    bind(gl, [letters, glow.texture, rays.texture, noise]);
    composite.use(
      {
        ...shared,
        light,
        rayExtent: [rays.width * texel, rays.height * texel],
        dpr,
        height: canvas.height,
        halo: HALO * side,
        level,
        glowGain,
        beams: BEAMS,
        tint: setup.dark ? TINT : [1, 1, 1],
        ink: setup.ink,
        paper: !setup.dark,
        axis: [grid.axisX, grid.axisY],
        cell: grid.cell,
        hair: grid.hair,
        cover: grid.cover,
        field: [grid.centerX, grid.centerY, Math.max(grid.radius, 1)],
        gridLight: grid.radius > 0 ? GRID_LIGHT : 0,
        tiles: [GROUND.light, GROUND.ambient, 0, GROUND.grain],
        maskAt: [(name.left + name.right) / 2, name.top + 0.5 * em],
        maskSpan: MASK,
        grain: GRAIN,
        lens: setup.lens ?? false,
        centre: [width / 2, height / 2],
        frame,
      },
      { raster: 0, glow: 1, rays: 2, noise: 3 },
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frame = (frame + 1) % 1024;

    // The intro's progress, in even steps of time until the light is out
    const share = Math.min(Math.max(progress / goneAt, 0), 1);
    if (Math.floor(share * 100) !== told) {
      told = Math.floor(share * 100);
      events.progress(share);
    }
    if (!held && !leaving && x >= outFrom) {
      leaving = true;
      events.leaving(Math.max((goneAt - progress) * SWEEP, 0.2));
    }
    // Done the moment it's out: the dark that's left is just a beat. It
    // draws nothing more, the canvas clear, until it's sent round again.
    if (!held && !finished && progress >= goneAt) {
      finished = true;
      passes += 1;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      events.done();
      return;
    }
    handle = clock.request(draw);
  };
  handle = clock.request(draw);

  return {
    replay: () => {
      if (!finished) return;
      finished = false;
      leaving = false;
      told = -1;
      began = undefined;
      handle = clock.request(draw);
    },
    stop: () => {
      clock.cancel(handle);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
