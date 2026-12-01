/**
 * The hero's black hole, ray-traced live with WebGL2.
 *
 * A port of vgpu's "Optimized Black Hole" (https://vgpu.sh/examples/optimized-black-hole)
 * from WebGPU to WebGL2, so it runs in every current browser. As there, the
 * expensive part runs once: every pixel's light ray is traced back through
 * the hole's gravity (a Schwarzschild null geodesic, integrated step by
 * step) and where it crosses the accretion disk, twice at most, is baked
 * into a G-buffer, with the direction it leaves in for the stars behind. A
 * second pass refines the photon ring and the disk's edges with sub-pixel
 * rays. Then each frame only shades: the disk's smoke turning in its
 * differential orbit, its glow beamed by its speed, the lensed stars, three
 * levels of bloom and a filmic tone curve, in black and white.
 *
 * Here it also arrives: the stars come up and the disk ignites from its
 * inner edge outwards. The pointer turns the scene a touch, as in the
 * reference, and over the hero it becomes a lens, a small mass that bends
 * the light around it into an Einstein ring.
 *
 * The bake runs in strips across frames, so no frame keeps the GPU long,
 * and a new one (on resize) is baked behind the old one, which stays on
 * screen until the new one is whole. It runs in a worker on an
 * OffscreenCanvas where it can (see singularity.worker.ts).
 *
 * Shaders ported from vgpu, under its licence:
 *
 * MIT License
 *
 * Copyright (c) 2025 Vercel, Inc.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a
 * copy of this software and associated documentation files (the "Software"),
 * to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 * DEALINGS IN THE SOFTWARE.
 */

import { NOISE_SIZE, noiseVolume } from "./noise";

/* ---- What the page tells it ---- */

/** Where the camera is and how the hole is framed */
export type Camera = {
  /** The hole's centre on the screen, -1 to 1 (right, up) */
  readonly centerX: number;
  readonly centerY: number;
  /** The camera's roll, in radians */
  readonly roll: number;
  /** Focal length, in half the screen's height: larger is narrower */
  readonly fov: number;
  /** How far above the disk's plane the camera sits, in radians */
  readonly pitch: number;
  /** The camera's distance from the hole, in horizon radii */
  readonly distance: number;
  /** The disk's outer radius, in horizon radii */
  readonly diskOuter: number;
};

export type View = {
  /** The canvas, in CSS pixels */
  readonly width: number;
  readonly height: number;
  /** Render pixels per CSS pixel */
  readonly scale: number;
  /** Device pixels per CSS pixel (the bloom is sized for it) */
  readonly dpr: number;
  readonly camera: Camera;
  /** How far the pointer turns the scene, at most, in radians */
  readonly yaw: number;
  /** The pointer lens's Einstein radius, in CSS pixels */
  readonly lens: number;
};

export type Setup = {
  readonly view: View;
  /** Reduced motion: no arrival, the disk held still, drawn only on change */
  readonly still: boolean;
};

export type Command =
  | { readonly type: "view"; readonly view: View }
  /** The pointer across the window, -1 to 1; 0 recentres */
  | { readonly type: "pointer"; readonly x: number }
  /** The lens over the canvas, in CSS pixels */
  | { readonly type: "lens"; readonly x: number; readonly y: number; readonly on: boolean }
  | { readonly type: "running"; readonly on: boolean }
  | { readonly type: "ignite"; readonly quick: boolean };

export type Events = {
  /** The first bake is done: the hole can be shown */
  readonly ready: () => void;
  readonly error: (message: string) => void;
};

export type FrameClock = {
  readonly request: (callback: (now: number) => void) => number;
  readonly cancel: (handle: number) => void;
};

export type BlackHole = {
  readonly send: (command: Command) => void;
  readonly dispose: () => void;
};

/* ---- The reference's look ---- */

const DISK = {
  brightness: 0.75,
  speed: 0.75,
  stretch: 5.75,
  detail: 3.44,
  turbulence: 4.46,
  density: 1.38,
  doppler: 1.21,
  cloudScale: 20,
  cloudSpeed: 0.3,
  cloudStrength: 0.2,
  spare0: 0.43,
  spare1: -0.25,
  spare2: -0.67,
  spare3: 0.69,
} as const;
const STARS = { brightness: 1, density: 1, contrast: 13, warmth: 0.5, twinkle: 0 } as const;
const BLOOM = { strength: 1, radius: 1.5, knee: 0.18 } as const;
/** The disk's and the stars' look, as the shade pass's uniforms */
const LOOK: Record<string, number> = Object.fromEntries([
  ...Object.entries(DISK).map(([key, value]) => [`disk.${key}`, value]),
  ...Object.entries(STARS).map(([key, value]) => [`stars.${key}`, value]),
]);

/** Frames are drawn at 60 Hz at most: the disk turns slowly */
const FRAME_MS = 1000 / 60 - 2;
/** The pointer's turn settles over this long, in seconds */
const YAW_TAU = 0.325;
/** The lens follows the pointer with a little weight, in seconds */
const LENS_TAU = 0.1;
/** Its pop: a spring that overshoots a touch on the way in */
const LENS_SPRING = { stiffness: 190, damping: 15 } as const;
/** About this many pixels are baked per frame, so no frame stalls */
const BAKE_STRIP = 260_000;
const REFINE_STRIP = 420_000;
/** Too slow for long (below ~36 fps for 1.5 s): draw at fewer pixels */
const SLOW = { ms: 28, frames: 90, step: 0.8, floor: 0.55 } as const;
/** The moment the disk is held at, with reduced motion */
const STILL_TIME = 7.5;

/* ---- Shaders ---- */

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
`;

/** The camera and the ray integration shared by the bake and the refinement */
const GEODESIC = `
const float HORIZON = 1.0;
const float ISCO = 3.0;
const int MAX_STEPS = 768;

uniform vec2 resolution;
uniform float yaw;
uniform float pitch;
uniform float orbitRadius;
uniform float diskOuter;
uniform float fov;
uniform float centerX;
uniform float centerY;
uniform float roll;

struct TraceResult {
  vec2 hit1Plane;
  vec2 hit1Direction;
  vec2 hit2Plane;
  vec2 hit2Direction;
  int hitCount;
  float swallowed;
  float escaped;
  vec3 finalVelocity;
};

struct CameraRay {
  vec3 position;
  vec3 velocity;
};

float escapeRadius() {
  return max(120.0, orbitRadius + 8.0);
}

vec2 encodeDirection(vec3 direction) {
  return vec2(direction.y, atan(direction.z, direction.x));
}

vec3 geodesicAcceleration(vec3 position, vec3 velocity) {
  float r2 = max(dot(position, position), 0.0001);
  vec3 angularMomentum = cross(position, velocity);
  float h2 = dot(angularMomentum, angularMomentum);
  return -1.5 * h2 * position / (r2 * r2 * sqrt(r2));
}

// uv runs 0 to 1 across the screen from its top left, as in the reference.
CameraRay cameraRay(vec2 uv) {
  float aspect = resolution.x / max(resolution.y, 1.0);
  vec2 ndc = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  vec2 screenPlane = (ndc - vec2(centerX, centerY)) * vec2(aspect, 1.0);
  float cosine = cos(roll);
  float sine = sin(roll);
  vec2 screen = vec2(
    screenPlane.x * cosine - screenPlane.y * sine,
    screenPlane.x * sine + screenPlane.y * cosine
  );
  float clampedPitch = clamp(pitch, -1.319, 1.319);
  vec3 cameraPosition = vec3(
    sin(yaw) * cos(clampedPitch) * orbitRadius,
    sin(clampedPitch) * orbitRadius,
    cos(yaw) * cos(clampedPitch) * orbitRadius
  );
  vec3 forward = normalize(-cameraPosition);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  CameraRay ray;
  ray.position = cameraPosition;
  ray.velocity = normalize(forward * fov + right * screen.x + up * screen.y);
  return ray;
}

TraceResult traceRay(vec3 cameraPosition, vec3 initialVelocity) {
  float escape = escapeRadius();
  vec3 position = cameraPosition;
  vec3 velocity = initialVelocity;
  TraceResult result;
  result.hit1Plane = vec2(0.0);
  result.hit1Direction = vec2(0.0);
  result.hit2Plane = vec2(0.0);
  result.hit2Direction = vec2(0.0);
  result.hitCount = 0;
  result.swallowed = 0.0;
  result.escaped = 0.0;
  for (int stepIndex = 0; stepIndex < MAX_STEPS; stepIndex++) {
    float radius = length(position);
    if (radius < HORIZON * 1.004) {
      result.swallowed = 1.0;
      break;
    }
    if (radius > escape && dot(position, velocity) > 0.0) {
      result.escaped = 1.0;
      break;
    }
    float stepSize = clamp((radius - HORIZON) * 0.035, 0.0045, 0.075 * max(1.0, radius / 6.0));
    vec3 previousPosition = position;
    vec3 previousVelocity = velocity;
    vec3 acceleration0 = geodesicAcceleration(position, velocity);
    velocity += acceleration0 * (0.5 * stepSize);
    position += velocity * stepSize;
    vec3 acceleration1 = geodesicAcceleration(position, velocity);
    velocity += acceleration1 * (0.5 * stepSize);
    velocity = normalize(velocity);
    if (result.hitCount < 2) {
      float previousSide = previousPosition.y >= 0.0 ? 1.0 : -1.0;
      float currentSide = position.y >= 0.0 ? 1.0 : -1.0;
      if (previousSide != currentSide) {
        float t = clamp(previousPosition.y / (previousPosition.y - position.y), 0.0, 1.0);
        vec3 crossing = mix(previousPosition, position, t);
        float planeRadius = length(crossing.xz);
        if (planeRadius >= ISCO && planeRadius <= diskOuter) {
          vec2 direction = encodeDirection(normalize(mix(previousVelocity, velocity, t)));
          if (result.hitCount == 0) {
            result.hit1Plane = crossing.xz;
            result.hit1Direction = direction;
          } else {
            result.hit2Plane = crossing.xz;
            result.hit2Direction = direction;
          }
          result.hitCount += 1;
        }
      }
    }
  }
  result.finalVelocity = velocity;
  return result;
}

// This pixel's uv, from the top left (GL counts rows from the bottom)
vec2 pixelUv() {
  return vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y) / resolution;
}
`;

/** Once: trace each pixel's ray, keeping two disk crossings and the sky */
const BAKE = `${HEAD}${GEODESIC}
layout(location = 0) out vec4 hit1;
layout(location = 1) out vec4 hit2;
layout(location = 2) out vec4 sky;
layout(location = 3) out vec4 view;
void main() {
  CameraRay ray = cameraRay(pixelUv());
  TraceResult traced = traceRay(ray.position, ray.velocity);
  if (traced.swallowed < 0.5 && traced.escaped < 0.5) traced.swallowed = 1.0;
  hit1 = vec4(traced.hit1Plane, 0.0, 0.0);
  hit2 = vec4(traced.hit2Plane, 0.0, 0.0);
  sky = vec4(traced.finalVelocity, traced.swallowed + traced.escaped * 2.0);
  view = vec4(traced.hit1Direction, traced.hit2Direction);
}`;

/** Once: where the bake changes sharply (the photon ring, the disk's edges),
    measure sub-pixel coverage and fill in crossings the centre ray missed */
const REFINE = `${HEAD}${GEODESIC}
uniform sampler2D gHit1;
uniform sampler2D gSky;
const int SUB_STEPS = 4;
const int MASK_RADIUS = 2;
const float GRADIENT_LIMIT = 0.12;
const float B_CRIT = 2.59807621;
const float CRITICAL_BAND = 0.06;
layout(location = 0) out vec4 coverageOut;
layout(location = 1) out vec4 geometryOut;

bool isHitAt(vec2 plane) {
  return length(plane) > ISCO * 0.5;
}
bool isHoleAt(ivec2 at) {
  return (int(texelFetch(gSky, at, 0).w + 0.5) & 1) != 0;
}

void main() {
  ivec2 dimensions = textureSize(gHit1, 0);
  ivec2 texel = ivec2(gl_FragCoord.xy);
  float annulus = max(diskOuter - ISCO, 0.001);
  vec2 centerPlane = texelFetch(gHit1, texel, 0).xy;
  bool centerHit = isHitAt(centerPlane);
  bool centerHole = isHoleAt(texel);
  float centerRadiusNorm = clamp((length(centerPlane) - ISCO) / annulus, 0.0, 1.0);
  CameraRay centerRay = cameraRay(pixelUv());
  float impactParameter = length(cross(centerRay.position, centerRay.velocity));

  bool boundary = abs(impactParameter - B_CRIT) < CRITICAL_BAND * HORIZON;
  for (int dy = -MASK_RADIUS; dy <= MASK_RADIUS; dy++) {
    for (int dx = -MASK_RADIUS; dx <= MASK_RADIUS; dx++) {
      ivec2 neighbor = clamp(texel + ivec2(dx, dy), ivec2(0), dimensions - ivec2(1));
      vec2 plane = texelFetch(gHit1, neighbor, 0).xy;
      bool hit = isHitAt(plane);
      bool hole = isHoleAt(neighbor);
      if (hit != centerHit || hole != centerHole) boundary = true;
      if (hit && centerHit) {
        float radiusNorm = clamp((length(plane) - ISCO) / annulus, 0.0, 1.0);
        if (abs(radiusNorm - centerRadiusNorm) > GRADIENT_LIMIT) boundary = true;
      }
    }
  }

  if (!boundary) {
    coverageOut = vec4(centerHit ? 1.0 : 0.0, 0.0, 0.0, 0.0);
    geometryOut = vec4(0.0);
    return;
  }

  float hits = 0.0;
  float minRadius = 1e9;
  float maxRadius = -1e9;
  vec2 bestPlane = vec2(0.0);
  vec2 bestDirection = vec2(0.0);
  float bestRadius = 0.0;
  float bestDistance = 1e9;
  for (int sy = 0; sy < SUB_STEPS; sy++) {
    for (int sx = 0; sx < SUB_STEPS; sx++) {
      vec2 offset = (vec2(float(sx), float(sy)) + 0.5) / float(SUB_STEPS);
      vec2 subUv = vec2(float(texel.x) + offset.x, resolution.y - float(texel.y) - offset.y) / resolution;
      CameraRay ray = cameraRay(subUv);
      TraceResult traced = traceRay(ray.position, ray.velocity);
      if (traced.hitCount > 0) {
        float radius = length(traced.hit1Plane);
        hits += 1.0;
        minRadius = min(minRadius, radius);
        maxRadius = max(maxRadius, radius);
        float away = length(offset - vec2(0.5));
        if (away < bestDistance) {
          bestDistance = away;
          bestPlane = traced.hit1Plane;
          bestDirection = traced.hit1Direction;
          bestRadius = radius;
        }
      }
    }
  }

  float coverage = hits / float(SUB_STEPS * SUB_STEPS);
  if (hits < 0.5) {
    coverageOut = vec4(0.0);
    geometryOut = vec4(0.0);
    return;
  }
  float r0 = length(centerPlane);
  float span = 0.0;
  vec4 geometry = vec4(0.0);
  if (centerHit) {
    span = 2.0 * max(abs(maxRadius - r0), abs(r0 - minRadius));
  } else {
    r0 = 0.5 * (minRadius + maxRadius);
    span = maxRadius - minRadius;
    geometry = vec4(bestPlane * (r0 / max(bestRadius, ISCO)), bestDirection);
  }
  coverageOut = vec4(coverage, clamp(span / annulus, 0.0, 1.0), 0.0, 0.0);
  geometryOut = geometry;
}`;

/** Every frame: decode the bake, shade the lensed stars and both disk
    layers, and lay them together */
const SHADE = `${HEAD}
const float HORIZON = 1.0;
const float ISCO = 3.0;
const float TAU = 6.28318530718;
const float PI_CONST = 3.14159265359;

struct DiskLook {
  float brightness;
  float speed;
  float stretch;
  float detail;
  float turbulence;
  float density;
  float doppler;
  float cloudScale;
  float cloudSpeed;
  float cloudStrength;
  float spare0;
  float spare1;
  float spare2;
  float spare3;
};

struct StarLook {
  float brightness;
  float density;
  float contrast;
  float warmth;
  float twinkle;
};

uniform float time;
uniform float diskOuter;
uniform float sceneYaw;
uniform float ignite;
uniform float starLevel;
uniform DiskLook disk;
uniform StarLook stars;
uniform sampler2D gHit1;
uniform sampler2D gHit2;
uniform sampler2D gSky;
uniform sampler2D gView;
uniform sampler2D gAa;
uniform sampler2D gAaGeom;
uniform sampler3D noiseVolume;

out vec4 color;

/* ---- The G-buffer ---- */

struct GBufferSample {
  vec3 position;
  vec3 normal;
  vec2 diskUv;
  vec2 diskPolar;
  vec3 rayDirection;
  vec3 viewDirection;
  float side;
  float coverage;
  float span;
  bool isHit;
  bool synthesized;
  bool isBlackHole;
  bool escaped;
};

struct GBufferLayers {
  GBufferSample front;
  GBufferSample back;
};

vec3 decodeDirection(vec2 encoded) {
  float horizontal = sqrt(max(1.0 - encoded.x * encoded.x, 0.0));
  return vec3(cos(encoded.y) * horizontal, encoded.x, sin(encoded.y) * horizontal);
}

GBufferSample decodeLayer(vec2 plane, vec2 encodedDirection, vec4 sky, int flags, vec2 aa, bool synthesized) {
  GBufferSample g;
  float planeRadius = length(plane);
  bool isHit = planeRadius > ISCO * 0.5;
  float radius = max(planeRadius, ISCO);
  float azimuth = isHit ? atan(plane.y, plane.x) : 0.0;
  vec3 direction = decodeDirection(encodedDirection);
  float side = direction.y > 0.0 ? -1.0 : 1.0;
  g.position = isHit ? vec3(plane.x, 0.0, plane.y) : vec3(0.0);
  g.normal = isHit ? vec3(0.0, side, 0.0) : vec3(0.0);
  g.diskUv = vec2(clamp((radius - ISCO) / max(diskOuter - ISCO, 0.001), 0.0, 1.0), (azimuth + PI_CONST) / TAU);
  g.diskPolar = vec2(radius, azimuth);
  g.rayDirection = sky.xyz;
  g.viewDirection = direction;
  g.side = isHit ? side : 0.0;
  g.coverage = clamp(aa.x, 0.0, 1.0);
  g.span = clamp(aa.y, 0.0, 1.0);
  g.isHit = isHit;
  g.synthesized = synthesized && isHit;
  g.isBlackHole = (flags & 1) != 0;
  g.escaped = (flags & 2) != 0;
  return g;
}

GBufferLayers decodeGBuffer(vec2 hit1, vec2 hit2, vec4 sky, vec4 view, vec2 aa, vec4 aaGeom) {
  int flags = int(sky.w + 0.5);
  bool substitute = length(hit1) <= ISCO * 0.5 && length(aaGeom.xy) > ISCO * 0.5;
  vec2 frontPlane = substitute ? aaGeom.xy : hit1;
  vec2 frontDirection = substitute ? aaGeom.zw : view.xy;
  GBufferLayers layers;
  layers.front = decodeLayer(frontPlane, frontDirection, sky, flags, aa, substitute);
  layers.back = decodeLayer(hit2, view.zw, sky, flags, vec2(1.0, 0.0), false);
  if (!layers.front.isHit) {
    layers.back.isHit = false;
    layers.back.side = 0.0;
    layers.back.normal = vec3(0.0);
  }
  return layers;
}

GBufferSample sampleAtRadius(GBufferSample g, float radius) {
  GBufferSample moved = g;
  float clamped = clamp(radius, ISCO, max(diskOuter, ISCO));
  float azimuth = g.diskPolar.y;
  moved.position = vec3(cos(azimuth) * clamped, 0.0, sin(azimuth) * clamped);
  moved.diskPolar = vec2(clamped, azimuth);
  moved.diskUv = vec2(clamp((clamped - ISCO) / max(diskOuter - ISCO, 0.001), 0.0, 1.0), g.diskUv.y);
  return moved;
}

/* ---- The stars, lensed, prefiltered to each pixel's footprint ---- */

const float STAR_INTENSITY = 1.9;
const float ANCHOR_CELLS = 36.0;
const float ANCHOR_FILL = 0.75;
const float ANCHOR_RADIUS = 0.00110;
const float ANCHOR_PEAK = 1.0;
const float FIELD_CELLS = 93.0;
const float FIELD_FILL = 0.75;
const float FIELD_RADIUS = 0.00070;
const float FIELD_PEAK = 0.45;
const float DUST_CELLS = 151.0;
const float DUST_FILL = 0.75;
const float DUST_RADIUS = 0.00040;
const float DUST_PEAK = 0.22;
const float COUNT_SLOPE = 2.0;
const float STAR_FLUX_AREA = 0.5385;
const float MAX_PREFILTER_PIXELS = 4.0;
const vec3 STAR_WARM = vec3(1.1741, 0.9745, 0.7397);
const vec3 STAR_COOL = vec3(0.8954, 1.0131, 1.1781);

uvec3 pcg3d(uvec3 value) {
  uvec3 h = value * 1664525u + 1013904223u;
  h.x += h.y * h.z;
  h.y += h.z * h.x;
  h.z += h.x * h.y;
  h ^= h >> 16u;
  h.x += h.y * h.z;
  h.y += h.z * h.x;
  h.z += h.x * h.y;
  h ^= h >> 16u;
  return h;
}

float unitFloat(uint h) {
  return float(h >> 8u) * (1.0 / 16777216.0);
}

vec3 faceCoords(vec3 direction) {
  vec3 magnitude = abs(direction);
  if (magnitude.x >= magnitude.y && magnitude.x >= magnitude.z) {
    return vec3(direction.yz / magnitude.x, direction.x > 0.0 ? 0.0 : 1.0);
  }
  if (magnitude.y >= magnitude.z) {
    return vec3(direction.xz / magnitude.y, direction.y > 0.0 ? 2.0 : 3.0);
  }
  return vec3(direction.xy / magnitude.z, direction.z > 0.0 ? 4.0 : 5.0);
}

vec2 faceProject(vec3 direction, int axis) {
  if (axis == 0) return direction.yz / abs(direction.x);
  if (axis == 1) return direction.xz / abs(direction.y);
  return direction.xy / abs(direction.z);
}

struct SkyFilter {
  mat2 inverseJacobian;
  float pixelsPerFace;
  float faceMajor;
};

SkyFilter skyFilter(vec3 direction, int axis, vec3 ddx, vec3 ddy) {
  vec2 base = faceProject(direction, axis);
  vec2 jx = faceProject(direction + ddx, axis) - base;
  vec2 jy = faceProject(direction + ddy, axis) - base;
  float determinant = jx.x * jy.y - jx.y * jy.x;
  float safeDeterminant = abs(determinant) < 1.0e-24 ? 1.0e-24 : determinant;
  SkyFilter prefilter;
  prefilter.inverseJacobian = mat2(vec2(jy.y, -jx.y), vec2(-jy.x, jx.x)) * (1.0 / safeDeterminant);
  prefilter.pixelsPerFace = 1.0 / sqrt(max(abs(determinant), 1.0e-24));
  prefilter.faceMajor = max(length(jx), length(jy));
  return prefilter;
}

struct SkyState {
  float brightness;
  float rangePower;
  float meanFlux;
  float warmth;
  float twinkle;
  float fillScale;
  float radiusScale;
};

SkyState resolveSky(vec2 face) {
  float range = clamp(stars.contrast, 1.0, 512.0);
  float compression = 1.0 + dot(face, face);
  float root = sqrt(compression);
  SkyState state;
  state.brightness = max(0.0, stars.brightness) * STAR_INTENSITY;
  state.rangePower = range * range;
  state.meanFlux = COUNT_SLOPE / (range + COUNT_SLOPE - 1.0);
  state.warmth = clamp(stars.warmth, 0.0, 1.0);
  state.twinkle = clamp(stars.twinkle, 0.0, 1.0);
  state.fillScale = max(0.0, stars.density) / (compression * root);
  state.radiusScale = sqrt(compression * root);
  return state;
}

struct Species {
  float cells;
  float fill;
  float peak;
  float faceRadius;
  float radiusPixels;
  float gain;
};

Species resolveSpecies(float cells, float fill, float peak, float angularRadius, SkyState state, SkyFilter prefilter) {
  float faceRadius = angularRadius * state.radiusScale;
  float starPixels = faceRadius * prefilter.pixelsPerFace;
  Species species;
  species.cells = cells;
  species.fill = clamp(fill * state.fillScale, 0.0, 1.0);
  species.peak = peak * state.brightness;
  species.faceRadius = faceRadius;
  species.radiusPixels = clamp(starPixels, 1.0, MAX_PREFILTER_PIXELS);
  species.gain = min(1.0, starPixels * starPixels);
  return species;
}

vec3 starPoint(vec2 cell, vec2 grid, int faceIndex, int seed, Species species, SkyState state, SkyFilter prefilter) {
  uvec3 hashed = pcg3d(uvec3(ivec3(ivec2(cell), faceIndex * 131 + seed)));
  float presence = unitFloat(hashed.x);
  if (presence > species.fill) return vec3(0.0);
  vec2 jitter = vec2(unitFloat(hashed.y), unitFloat(hashed.z)) - vec2(0.5);
  vec2 center = cell + vec2(0.5) + jitter * 0.8;
  vec2 offsetPixels = prefilter.inverseJacobian * ((grid - center) / species.cells);
  float falloff = 1.0 - smoothstep(0.0, species.radiusPixels, length(offsetPixels));
  float uniform01 = presence / max(species.fill, 1.0e-6);
  float flux = inversesqrt(1.0 + uniform01 * (state.rangePower - 1.0));
  vec3 tint = mix(vec3(1.0), mix(STAR_WARM, STAR_COOL, unitFloat(hashed.y ^ hashed.z)), state.warmth);
  float phase = unitFloat(hashed.y) * 6.2831853;
  float shimmer = 1.0 + state.twinkle * 0.06 * sin(time * (0.35 + unitFloat(hashed.z) * 0.4) + phase);
  return tint * (falloff * falloff * species.peak * flux * shimmer * species.gain);
}

vec3 starSpecies(vec3 face, int seed, Species species, SkyState state, SkyFilter prefilter) {
  int faceIndex = int(face.z);
  vec2 grid = face.xy * species.cells;
  vec3 total = starPoint(floor(grid), grid, faceIndex, seed, species, state, prefilter);
  float extent = species.faceRadius * species.cells;
  float mean = species.peak * state.meanFlux * species.fill * STAR_FLUX_AREA * extent * extent;
  vec3 meanTint = mix(vec3(1.0), 0.5 * (STAR_WARM + STAR_COOL), state.warmth);
  float cellsPerPixel = species.cells * prefilter.faceMajor;
  return mix(total, meanTint * mean, smoothstep(1.0, 3.0, cellsPerPixel));
}

vec3 shadeStars(vec3 direction, vec3 ddx, vec3 ddy) {
  vec3 d = normalize(direction);
  vec3 face = faceCoords(d);
  SkyFilter prefilter = skyFilter(d, int(face.z) / 2, ddx, ddy);
  SkyState state = resolveSky(face.xy);
  return starSpecies(face, 17, resolveSpecies(ANCHOR_CELLS, ANCHOR_FILL, ANCHOR_PEAK, ANCHOR_RADIUS, state, prefilter), state, prefilter)
    + starSpecies(face, 71, resolveSpecies(FIELD_CELLS, FIELD_FILL, FIELD_PEAK, FIELD_RADIUS, state, prefilter), state, prefilter)
    + starSpecies(face, 149, resolveSpecies(DUST_CELLS, DUST_FILL, DUST_PEAK, DUST_RADIUS, state, prefilter), state, prefilter);
}

/* ---- The accretion disk: smoke in differential orbit ---- */

const float FIELD_MEAN = 0.52;
const float SHEAR_REF_RADIUS = 6.5;
const float SHEAR_PERIOD = 10.0;
const float TWO_PI = 6.283185307;
const float INV_NOISE = ${(1 / NOISE_SIZE).toFixed(8)};

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 u = f * f * (3.0 - 2.0 * f);
  return textureLod(noiseVolume, (i + u + vec3(0.5)) * INV_NOISE, 0.0).r;
}

float streakFbm(float angle, float radius, float angScale, float radScale, int octaves, float dAngle, float dRadius, float lacAng, float lacRad, float seed) {
  float value = 0.0;
  float total = 0.0;
  float amplitude = 0.5;
  float a = angScale;
  float r = radScale;
  float offset = seed;
  for (int i = 0; i < octaves; i++) {
    float visible = clamp(1.0 - 1.7 * max(dAngle * a, dRadius * r), 0.0, 1.0);
    float sampleValue = 0.5;
    if (visible > 0.004) {
      sampleValue = mix(0.5, noise3(vec3(cos(angle) * a, sin(angle) * a, radius * r + offset)), visible);
    }
    value += amplitude * sampleValue;
    total += amplitude;
    a *= lacAng;
    r *= lacRad;
    offset += 23.7;
    amplitude *= 0.55;
  }
  return value / max(total, 0.0001);
}

float ridgeFbm(float angle, float radius, float angScale, float radScale, int octaves, float dAngle, float dRadius, float lacAng, float lacRad, float seed) {
  float value = 0.0;
  float total = 0.0;
  float amplitude = 0.5;
  float a = angScale;
  float r = radScale;
  float offset = seed;
  for (int i = 0; i < octaves; i++) {
    float visible = clamp(1.0 - 1.7 * max(dAngle * a, dRadius * r), 0.0, 1.0);
    float crest = 0.42;
    if (visible > 0.004) {
      float n = noise3(vec3(cos(angle) * a, sin(angle) * a, radius * r + offset));
      crest = mix(0.42, pow(1.0 - abs(n * 2.0 - 1.0), 1.35), visible);
    }
    value += amplitude * crest;
    total += amplitude;
    a *= lacAng;
    r *= lacRad;
    offset += 41.9;
    amplitude *= 0.62;
  }
  return value / max(total, 0.0001);
}

struct FieldParams {
  float angBase;
  float radBase;
  float flowRad;
  float chaos;
  float outward;
  float dAngle;
  float dRadius;
};

vec2 smokeField(float angle, float radius, FieldParams p) {
  float warpA = streakFbm(angle, radius, p.angBase * 0.55, p.flowRad * 1.6, 2, p.dAngle, p.dRadius, 1.6, 2.0, 3.7) - 0.5;
  float warpB = streakFbm(angle + 2.4, radius * 1.13, p.angBase * 2.8, p.radBase * 0.45, 3, p.dAngle, p.dRadius, 1.7, 2.0, 61.3) - 0.5;
  float radiusW = radius + (warpA * 1.9 + warpB * 1.25 * p.outward) * p.chaos;
  float angleW = angle + (warpB * 0.9 - warpA * 0.35) * p.chaos * 0.55 / max(radius * 0.22, 0.35);
  float flow = streakFbm(angleW, radiusW, p.angBase, p.flowRad, 3, p.dAngle, p.dRadius, 2.0, 1.12, 131.7);
  float threads = ridgeFbm(angleW, radiusW, p.angBase * 0.85, p.radBase, 5, p.dAngle, p.dRadius, 1.26, 2.05, 0.0);
  float fineVis = clamp(1.0 - 1.7 * max(p.dAngle * p.angBase * 0.85, p.dRadius * p.radBase), 0.0, 1.0);
  float field = mix(flow, flow * 0.22 + threads * 1.05, fineVis);
  float rim = (warpA + warpB * 0.5) * 0.9;
  return vec2(field, rim);
}

struct DiskSample {
  vec3 color;
  float alpha;
};

DiskSample shadeDisk(GBufferSample g, float footprint) {
  vec2 plane = vec2(g.position.x, g.position.z);
  float radius = g.diskPolar.x;
  float azimuth = g.diskPolar.y;
  float radiusNorm = clamp(g.diskUv.x, 0.0, 1.0);
  vec3 viewDirection = g.viewDirection;

  float slant = max(abs(viewDirection.y), 0.022);
  float grazing = min(1.0 / slant, 34.0);
  vec2 viewPlane = normalize(vec2(viewDirection.x, viewDirection.z) + vec2(1e-6, 0.0));
  vec2 radialDir = normalize(plane + vec2(1e-6, 0.0));
  float alignR = clamp(abs(dot(radialDir, viewPlane)), 0.0, 1.0);
  float alignT = sqrt(max(1.0 - alignR * alignR, 0.0));
  float stretchSq = grazing * grazing - 1.0;
  float kR = sqrt(1.0 + stretchSq * alignR * alignR);
  float kT = sqrt(1.0 + stretchSq * alignT * alignT);
  float baseScaleR = max(disk.detail, 0.05);
  float baseScaleA = max(disk.stretch, 0.05);
  float pixelWorld = footprint / max(baseScaleR * kR, baseScaleA * kT / max(radius, ISCO));
  float dRadius = pixelWorld * kR;
  float dAngle = pixelWorld * kT / max(radius, ISCO);

  float omega = disk.speed * 0.55 / pow(radius, 1.5);
  float omegaRef = disk.speed * 0.55 / pow(SHEAR_REF_RADIUS, 1.5);
  float dOmega = omega - omegaRef;
  float rigid = fract(time * omegaRef / TWO_PI) * TWO_PI;
  float swirl = max(0.0, 0.85 + disk.spare1);
  float flowBase = azimuth - rigid + swirl * log(radius / ISCO);

  float cycle = time / SHEAR_PERIOD;
  float u0 = fract(cycle);
  float u1 = fract(cycle + 0.5);
  float shear0 = (u0 - 0.5) * SHEAR_PERIOD;
  float shear1 = (u1 - 0.5) * SHEAR_PERIOD;
  float w0 = 1.0 - abs(2.0 * u0 - 1.0);
  float w1 = 1.0 - w0;
  float angle0 = flowBase - dOmega * shear0;
  float angle1 = flowBase - dOmega * shear1;

  float outward = smoothstep(0.0, 0.92, radiusNorm);
  float fray = max(0.0, 1.0 + disk.spare3);
  float chaos = disk.turbulence * (0.08 + 2.10 * outward * outward) * fray;
  float angBase = max(disk.stretch, 0.05) * 0.45 * (0.80 + 1.45 * outward * fray);
  float radBase = max(disk.detail, 0.05) * 2.35;
  float flowRad = max(disk.detail, 0.05) * 0.105;

  FieldParams params;
  params.angBase = angBase;
  params.radBase = radBase;
  params.flowRad = flowRad;
  params.chaos = chaos;
  params.outward = outward;
  params.dAngle = dAngle;
  params.dRadius = dRadius;
  float lobeShift = abs(dOmega) * SHEAR_PERIOD * 0.5 * angBase * 0.85;
  float rho = 1.0 - smoothstep(0.12, 1.1, lobeShift);

  vec2 blended;
  float lobeVariance = 1.0;
  if (rho > 0.98) {
    blended = smokeField(mix(angle1, angle0, w0), radius, params);
  } else {
    vec2 lobe0 = smokeField(angle0, radius, params);
    vec2 lobe1 = smokeField(angle1, radius, params);
    blended = mix(lobe1, lobe0, w0);
    lobeVariance = sqrt(max(w0 * w0 + w1 * w1 + 2.0 * rho * w0 * w1, 0.25));
  }
  float field = FIELD_MEAN + (blended.x - FIELD_MEAN) / lobeVariance;

  float cloudRate = omegaRef * disk.cloudSpeed;
  float cloudRigid = fract(time * cloudRate / TWO_PI) * TWO_PI;
  float cloudAngle = azimuth - cloudRigid + 0.32 * log(radius / ISCO);
  float cloudScale = max(disk.cloudScale, 0.05);
  float cloudRaw = streakFbm(cloudAngle, radius, cloudScale, cloudScale * 0.34, 2, dAngle, dRadius, 1.72, 1.86, 211.7);
  float cloud = smoothstep(0.28, 0.72, cloudRaw);
  float cloudStrength = clamp(disk.cloudStrength, 0.0, 0.95);
  field *= mix(1.0 - cloudStrength, 1.0 + cloudStrength, cloud);

  float rimNoise = blended.y;
  float innerEdge = smoothstep(0.0, 0.055, radiusNorm);
  float outerEdge = 1.0 - smoothstep(0.42 + rimNoise * 0.30 * fray, 1.0, radiusNorm);
  float envelope = innerEdge * outerEdge * mix(1.0, 0.62, outward);

  float contrast = max(0.2, 1.0 + disk.spare2);
  float lo = 0.50 - 0.16 / contrast;
  float hi = 0.50 + 0.21 / contrast;
  float smoke = clamp(pow(smoothstep(lo, hi, field), 1.0 + 0.9 * contrast) * envelope, 0.0, 1.0);
  float fieldN = clamp((field - (lo - 0.10)) / max(hi - lo + 0.26, 0.02), 0.0, 1.0);
  float emissivity = (mix(0.05, 1.0, pow(fieldN, 1.35)) + 2.2 * pow(fieldN, 5.0)) * envelope;

  float path = pow(grazing, 0.62);
  float thickness = mix(0.30, 0.85, radiusNorm);
  float opticalDepth = smoke * thickness * path * disk.density * 0.95;
  float coverage = 1.0 - exp(-opticalDepth);

  float heat = pow(1.0 - radiusNorm, 1.25);
  vec3 thermal = mix(vec3(0.52, 0.14, 0.03), vec3(1.0, 0.56, 0.17), smoothstep(0.03, 0.5, heat));
  thermal = mix(thermal, vec3(1.0, 0.94, 0.83), pow(heat, 2.2));

  vec3 tangent = normalize(vec3(-plane.y, 0.0, plane.x));
  float orbitalSpeed = min(0.64, 0.94 / sqrt(max(radius - HORIZON, 0.25)));
  float towardObserver = dot(tangent, -normalize(viewDirection));
  float beaming = pow(clamp(1.0 / (1.0 - orbitalSpeed * towardObserver), 0.72, 1.55), 1.5 * disk.doppler);
  float redshift = sqrt(max(1.0 - HORIZON / radius, 0.025));
  float facing = mix(0.82, 1.0, step(0.0, g.side));
  float flux = pow(clamp(ISCO / radius, 0.0, 1.0), 1.7);
  float core = 1.0 + 2.6 * pow(1.0 - radiusNorm, 5.0);
  float arcLift = max(0.0, 1.0 + disk.spare0);
  float faceOn = smoothstep(0.16, 0.75, abs(viewDirection.y));
  float lift = 1.0 + 1.55 * arcLift * faceOn;
  float edgeGlow = 1.0 + 0.55 * smoothstep(6.0, 26.0, grazing);
  vec3 emission = thermal * beaming * redshift * facing * flux * lift * edgeGlow * core * emissivity * disk.brightness * 1.35;

  // As the hero arrives, the disk lights up from its inner edge outwards.
  float lit = 1.0 - smoothstep(ignite - 1.6, ignite, radius);
  DiskSample result;
  result.color = emission * lit;
  result.alpha = coverage * lit;
  return result;
}

/* ---- Per pixel ---- */

const int AA_TAPS = 6;
const float AA_SPAN_MIN = 0.15;
const float DISK_GAIN = 1.35;

vec2 diskFootprintAxes(GBufferSample g) {
  float angular = max(disk.stretch, 0.05);
  float noiseAngle = g.diskPolar.y - min(time, SHEAR_PERIOD * 0.5) * (disk.speed * 0.55 / pow(g.diskPolar.x, 1.5));
  vec3 noiseCoords = vec3(cos(noiseAngle) * angular, sin(noiseAngle) * angular, g.diskPolar.x * disk.detail);
  return vec2(max(fwidth(noiseCoords.x), fwidth(noiseCoords.y)), fwidth(noiseCoords.z));
}

float diskFootprint(vec2 axes) {
  return min(max(axes.x, axes.y), 4.0);
}

vec3 rotateY(vec3 v, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

float wrapAngle(float angle) {
  return angle - TAU * floor((angle + PI_CONST) / TAU);
}

GBufferSample rotateSample(GBufferSample g, float angle) {
  GBufferSample rotated = g;
  rotated.position = rotateY(g.position, angle);
  rotated.viewDirection = rotateY(g.viewDirection, angle);
  rotated.rayDirection = rotateY(g.rayDirection, angle);
  float azimuth = wrapAngle(g.diskPolar.y - angle);
  rotated.diskPolar = vec2(g.diskPolar.x, azimuth);
  rotated.diskUv = vec2(g.diskUv.x, (azimuth + PI_CONST) / TAU);
  return rotated;
}

// The front layer, averaged across the radii a refined pixel spans. One
// call site for the disk's shading keeps the shader quick to compile.
DiskSample shadeFront(GBufferSample g, float footprint, float angularFootprint) {
  float annulus = max(diskOuter - ISCO, 0.001);
  float spanWorld = g.span * annulus;
  float stepWidth = spanWorld / float(AA_TAPS);
  float start = g.diskPolar.x - spanWorld * 0.5;
  float tapFootprint = min(max(angularFootprint, max(disk.detail, 0.05) * stepWidth), 4.0);
  bool spread = g.span > AA_SPAN_MIN
    && start + (float(AA_TAPS) - 0.5) * stepWidth >= ISCO
    && start + 0.5 * stepWidth <= diskOuter;
  int count = spread ? AA_TAPS : 1;
  vec3 sumEmission = vec3(0.0);
  float sumAlpha = 0.0;
  float taps = 0.0;
  for (int i = 0; i < AA_TAPS; i++) {
    if (i >= count) break;
    GBufferSample tapSample = g;
    float tapPrint = footprint;
    if (spread) {
      float radius = start + (float(i) + 0.5) * stepWidth;
      if (radius < ISCO || radius > diskOuter) continue;
      tapSample = sampleAtRadius(g, radius);
      tapPrint = tapFootprint;
    }
    DiskSample tap = shadeDisk(tapSample, tapPrint);
    if (!spread) return tap;
    sumEmission += tap.color * tap.alpha;
    sumAlpha += tap.alpha;
    taps += 1.0;
  }
  DiskSample result;
  float meanAlpha = sumAlpha / max(taps, 1.0);
  result.alpha = meanAlpha;
  result.color = meanAlpha > 1e-6 ? (sumEmission / max(taps, 1.0)) / meanAlpha : vec3(0.0);
  return result;
}

vec3 compositeDisk(vec3 under, DiskSample s) {
  return s.color * s.alpha * DISK_GAIN + under * (1.0 - s.alpha);
}

void main() {
  ivec2 texel = ivec2(gl_FragCoord.xy);
  vec2 aa = texelFetch(gAa, texel, 0).xy;
  vec4 aaGeom = texelFetch(gAaGeom, texel, 0);
  GBufferLayers baked = decodeGBuffer(
    texelFetch(gHit1, texel, 0).xy,
    texelFetch(gHit2, texel, 0).xy,
    texelFetch(gSky, texel, 0),
    texelFetch(gView, texel, 0),
    aa,
    aaGeom
  );

  // Derivatives first, while every pixel is still in step.
  vec2 frontAxes = diskFootprintAxes(baked.front);
  vec2 backAxes = diskFootprintAxes(baked.back);
  float frontFootprint = diskFootprint(frontAxes);
  float backFootprint = diskFootprint(backAxes);
  vec3 skyDdx = dFdx(baked.front.rayDirection);
  vec3 skyDdy = dFdy(baked.front.rayDirection);

  GBufferSample front = rotateSample(baked.front, -sceneYaw);
  GBufferSample back = rotateSample(baked.back, -sceneYaw);

  vec3 background = vec3(0.0);
  if (!front.isBlackHole && front.escaped && starLevel > 0.0) {
    background = shadeStars(front.rayDirection, rotateY(skyDdx, -sceneYaw), rotateY(skyDdy, -sceneYaw)) * starLevel;
  }

  DiskSample backSample = DiskSample(vec3(0.0), 0.0);
  DiskSample frontSample = DiskSample(vec3(0.0), 0.0);
  if (back.isHit && ignite > ISCO - 1.6) backSample = shadeDisk(back, backFootprint);
  if (front.isHit && ignite > ISCO - 1.6) {
    frontSample = shadeFront(front, frontFootprint, frontAxes.x);
    frontSample.alpha *= front.coverage;
  }

  vec3 c = compositeDisk(background, backSample);
  c = compositeDisk(c, frontSample);
  color = vec4(c, 1.0);
}`;

/** HDR bloom: a downsample (with a soft threshold) or a separable Gaussian */
const BLOOM_PASS = `${HEAD}
uniform sampler2D source;
uniform vec2 sourceSize;
uniform vec2 targetSize;
uniform vec2 direction;
uniform vec4 params;
out vec4 color;

vec3 softThreshold(vec3 c) {
  float threshold = params.x;
  if (threshold <= 0.0) return c;
  float brightness = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = max(min(params.y, threshold), 0.000001);
  float soft = clamp(brightness - threshold + knee, 0.0, 2.0 * knee);
  float softContribution = soft * soft / (4.0 * knee + 0.0001);
  float contribution = max(brightness - threshold, softContribution) / max(brightness, 0.0001);
  return c * contribution;
}

vec3 downsample(vec2 uv) {
  vec2 offset = 0.5 / sourceSize;
  vec3 c = (
    texture(source, uv + vec2(-offset.x, -offset.y)).rgb +
    texture(source, uv + vec2(offset.x, -offset.y)).rgb +
    texture(source, uv + vec2(-offset.x, offset.y)).rgb +
    texture(source, uv + vec2(offset.x, offset.y)).rgb
  ) * 0.25;
  return softThreshold(c);
}

vec3 gaussianBlur(vec2 uv) {
  float sigma = max(params.z, 0.5);
  float inverseTwoSigmaSquared = 0.5 / (sigma * sigma);
  float w1 = exp(-1.0 * inverseTwoSigmaSquared);
  float w2 = exp(-4.0 * inverseTwoSigmaSquared);
  float w3 = exp(-9.0 * inverseTwoSigmaSquared);
  float w4 = exp(-16.0 * inverseTwoSigmaSquared);
  float pair12 = w1 + w2;
  float pair34 = w3 + w4;
  float offset12 = (w1 + 2.0 * w2) / max(pair12, 0.000001);
  float offset34 = (3.0 * w3 + 4.0 * w4) / max(pair34, 0.000001);
  float normalization = 1.0 + 2.0 * (pair12 + pair34);
  vec2 texel = direction / sourceSize;
  vec3 c = texture(source, uv).rgb;
  c += texture(source, uv + texel * offset12).rgb * pair12;
  c += texture(source, uv - texel * offset12).rgb * pair12;
  c += texture(source, uv + texel * offset34).rgb * pair34;
  c += texture(source, uv - texel * offset34).rgb * pair34;
  return c / normalization;
}

void main() {
  vec2 uv = gl_FragCoord.xy / targetSize;
  color = vec4(params.w > 0.5 ? gaussianBlur(uv) : downsample(uv), 1.0);
}`;

/** The bloom levels over the scene, the pointer's lens, the tone curve, the
    vignette, and black and white for the screen */
const COMPOSITE = `${HEAD}
uniform sampler2D scene;
uniform sampler2D bloomNear;
uniform sampler2D bloomMedium;
uniform sampler2D bloomFar;
uniform vec2 size;
uniform float bloomStrength;
uniform float exposure;
// The lens: its centre in pixels from the bottom left, and its Einstein radius
uniform vec3 lens;
out vec4 color;

const float EXPOSURE = 1.15;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// Interleaved gradient noise, to dither the dark gradients so they never band
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 at = frag;
  float shadow = 0.0;
  float ring = 0.0;
  float radius = lens.z;
  if (radius > 0.5) {
    // A point mass's lens equation, softened past twice its Einstein radius
    // and faded out by four: light from behind it is bent round it into a
    // ring, and its own shadow is dark.
    vec2 d = frag - lens.xy;
    float r = length(d);
    float bend = (radius * radius) / max(r * r, 1e-3) * (1.0 - smoothstep(2.0 * radius, 4.0 * radius, r));
    at = lens.xy + d * (1.0 - bend);
    float horizon = radius * 0.4;
    shadow = 1.0 - smoothstep(horizon - 1.0, horizon + 1.0, r);
    // Its photon ring: a fine line just outside the shadow, with a soft glow
    float band = (r - horizon * 1.07) / max(radius * 0.035, 0.7);
    float glow = (r - horizon * 1.07) / max(radius * 0.16, 2.0);
    ring = (exp(-band * band) * 0.26 + exp(-glow * glow) * 0.05) * (1.0 - shadow);
  }
  vec2 uv = at / size;
  vec3 sceneColor = texture(scene, uv).rgb;
  vec3 bloom =
    texture(bloomNear, uv).rgb * 0.50 +
    texture(bloomMedium, uv).rgb * 0.32 +
    texture(bloomFar, uv).rgb * 0.18;
  vec3 hdr = (sceneColor + bloom * bloomStrength) * (1.0 - shadow) + vec3(ring);
  vec3 c = aces(hdr * EXPOSURE * exposure);
  vec2 centered = frag / size - vec2(0.5);
  float vignette = 1.0 - smoothstep(0.55, 1.15, length(centered) * 1.6);
  c *= mix(0.72, 1.0, vignette);
  c = pow(c, vec3(1.0 / 2.2));
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  luma = max(luma + (ign(frag) - 0.5) / 255.0, 0.0);
  color = vec4(vec3(luma), 1.0);
}`;

/* ---- WebGL ---- */

/** No software rendering: tracing 768 steps a pixel on the CPU would only
    stall the machine, so a still stands in instead. */
export const CONTEXT: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: false,
  preserveDrawingBuffer: false,
  failIfMajorPerformanceCaveat: true,
};

type Uniform = number | readonly number[];

type Program = {
  readonly handle: WebGLProgram;
  readonly shaders: readonly WebGLShader[];
  /** Uses the program with these uniforms; samplers name texture units */
  readonly use: (uniforms: Record<string, Uniform>, samplers?: Record<string, number>) => void;
};

function program(gl: WebGL2RenderingContext, fragment: string): Program {
  const stage = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Could not create a shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const handle = gl.createProgram();
  if (!handle) throw new Error("Could not create a program.");
  const shaders = [stage(gl.VERTEX_SHADER, VERTEX), stage(gl.FRAGMENT_SHADER, fragment)];
  shaders.forEach((shader) => gl.attachShader(handle, shader));
  gl.linkProgram(handle);
  const locations = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(handle, name));
    return locations.get(name) ?? null;
  };
  return {
    handle,
    shaders,
    use(uniforms, samplers = {}) {
      gl.useProgram(handle);
      for (const [name, unit] of Object.entries(samplers)) gl.uniform1i(at(name), unit);
      for (const [name, value] of Object.entries(uniforms)) {
        const location = at(name);
        if (typeof value === "number") gl.uniform1f(location, value);
        else if (value.length === 2) gl.uniform2f(location, value[0], value[1]);
        else if (value.length === 3) gl.uniform3f(location, value[0], value[1], value[2]);
        else gl.uniform4f(location, value[0], value[1], value[2], value[3]);
      }
    },
  };
}

/** Throws with the compiler's own words when a program didn't build */
function verify(gl: WebGL2RenderingContext, built: Program, name: string) {
  if (gl.getProgramParameter(built.handle, gl.LINK_STATUS)) return;
  const logs = built.shaders.map((shader) => gl.getShaderInfoLog(shader)).filter(Boolean);
  throw new Error(`The ${name} shader did not build: ${[...logs, gl.getProgramInfoLog(built.handle)].join(" ")}`);
}

type Format = { readonly internal: number; readonly format: number; readonly type: number; readonly filter: number };

type Target = {
  readonly framebuffer: WebGLFramebuffer;
  readonly textures: readonly WebGLTexture[];
  readonly width: number;
  readonly height: number;
};

function target(gl: WebGL2RenderingContext, width: number, height: number, formats: readonly Format[]): Target {
  const framebuffer = gl.createFramebuffer();
  if (!framebuffer) throw new Error("Could not create a render target.");
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const textures = formats.map((f, index) => {
    const texture = gl.createTexture();
    if (!texture) throw new Error("Could not create a texture.");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f.filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f.filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, f.internal, width, height, 0, f.format, f.type, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0);
    return texture;
  });
  gl.drawBuffers(formats.map((_, index) => gl.COLOR_ATTACHMENT0 + index));
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error("This GPU can't render the black hole's buffers.");
  }
  return { framebuffer, textures, width, height };
}

function release(gl: WebGL2RenderingContext, ...targets: (Target | undefined)[]) {
  for (const t of targets) {
    if (!t) continue;
    t.textures.forEach((texture) => gl.deleteTexture(texture));
    gl.deleteFramebuffer(t.framebuffer);
  }
}

function bind(gl: WebGL2RenderingContext, textures: readonly WebGLTexture[]) {
  textures.forEach((texture, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  });
}

/* ---- Motion ---- */

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const easeOut = (x: number, power = 3) => 1 - (1 - clamp01(x)) ** power;

/** How the hole arrives, `since` seconds after it was lit */
function arrival(since: number, quick: boolean) {
  if (quick) {
    const k = easeOut(since / 0.9);
    return { exposure: k, stars: k, ignite: 12 };
  }
  return {
    exposure: easeOut(since / 1.2),
    stars: easeOut(since / 2),
    // The disk catches at its innermost orbit (and its photon ring with it)
    // at once, and the light runs outwards, slowing, past the disk's edge.
    ignite: 2.9 + 9.1 * easeOut(since / 3.2, 2.4),
  };
}

/* ---- The renderer ---- */

/** A view's sizes in render pixels */
function sizes(view: View) {
  const width = Math.max(1, Math.round(view.width * view.scale));
  const height = Math.max(1, Math.round(view.height * view.scale));
  return { width, height };
}

/**
 * Starts the black hole on `canvas` (or the worker's OffscreenCanvas).
 * Commands come in through `send`; `dispose` stops it and frees the GPU.
 */
export function runBlackHole(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  setup: Setup,
  events: Events,
  clock: FrameClock,
): BlackHole {
  const gl = (canvas as HTMLCanvasElement).getContext("webgl2", CONTEXT) as WebGL2RenderingContext | null;
  if (!gl) throw new Error("WebGL2 is unavailable, or only in software.");

  // Float targets: full precision where the bake keeps positions, half where it can.
  const full = Boolean(gl.getExtension("EXT_color_buffer_float"));
  const half = full || Boolean(gl.getExtension("EXT_color_buffer_half_float"));
  if (!half) throw new Error("This GPU can't render to float buffers.");
  const parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;

  const F16: Format = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.LINEAR };
  const F16_EXACT: Format = { ...F16, filter: gl.NEAREST };
  const F32_PAIR: Format = full
    ? { internal: gl.RG32F, format: gl.RG, type: gl.FLOAT, filter: gl.NEAREST }
    : F16_EXACT;
  const U8_PAIR: Format = { internal: gl.RG8, format: gl.RG, type: gl.UNSIGNED_BYTE, filter: gl.NEAREST };

  let view = setup.view;
  let quality = 1;
  let disposed = false;
  let failed = false;

  // Everything the GPU holds, built again if the context is lost
  type Pass = { bake: Program; refine: Program; shade: Program; bloom: Program; composite: Program };
  type Bake = { gbuffer: Target; aa: Target; width: number; height: number; camera: Camera };
  type Post = { scene: Target; near: Target; nearPing: Target; medium: Target; mediumPing: Target; far: Target; farPing: Target };
  let passes: Pass | undefined;
  let compiled = false;
  let noise: WebGLTexture | null = null;
  let current: Bake | undefined;
  let post: Post | undefined;
  let job: (Bake & { row: number; stage: "bake" | "refine" }) | undefined;

  const build = () => {
    const pending = {
      bake: program(gl, BAKE),
      refine: program(gl, REFINE),
      shade: program(gl, SHADE),
      bloom: program(gl, BLOOM_PASS),
      composite: program(gl, COMPOSITE),
    };
    passes = pending;
    compiled = false;
    noise = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, noise);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, noiseVolume());
    gl.bindVertexArray(gl.createVertexArray());
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    current = undefined;
    post = undefined;
    job = undefined;
  };

  /** Ready once every program has compiled (polled where it can be) */
  const ready = () => {
    if (compiled || !passes) return compiled;
    const all = Object.values(passes) as Program[];
    if (parallel && !all.every((p) => gl.getProgramParameter(p.handle, parallel.COMPLETION_STATUS_KHR))) return false;
    for (const [name, p] of Object.entries(passes)) verify(gl, p as Program, name);
    compiled = true;
    return true;
  };

  /** Starts baking the current view, behind whatever is on screen */
  const rebake = () => {
    if (job) release(gl, job.gbuffer, job.aa);
    const { width, height } = sizes({ ...view, scale: view.scale * quality });
    job = {
      gbuffer: target(gl, width, height, [F32_PAIR, F32_PAIR, F16_EXACT, F16_EXACT]),
      aa: target(gl, width, height, [U8_PAIR, F16_EXACT]),
      width,
      height,
      camera: view.camera,
      row: 0,
      stage: "bake",
    };
  };

  const cameraUniforms = (bake: Bake) => ({
    resolution: [bake.width, bake.height],
    yaw: 0,
    pitch: bake.camera.pitch,
    orbitRadius: bake.camera.distance,
    diskOuter: bake.camera.diskOuter,
    fov: bake.camera.fov,
    centerX: bake.camera.centerX,
    centerY: bake.camera.centerY,
    roll: bake.camera.roll,
  });

  /** Bakes or refines one strip of the job; true once it's whole */
  const advance = () => {
    if (!job || !passes) return false;
    const strip = Math.max(8, Math.floor((job.stage === "bake" ? BAKE_STRIP : REFINE_STRIP) / job.width));
    const rows = Math.min(strip, job.height - job.row);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, job.row, job.width, rows);
    gl.viewport(0, 0, job.width, job.height);
    if (job.stage === "bake") {
      gl.bindFramebuffer(gl.FRAMEBUFFER, job.gbuffer.framebuffer);
      passes.bake.use(cameraUniforms(job));
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, job.aa.framebuffer);
      bind(gl, [job.gbuffer.textures[0], job.gbuffer.textures[2]]);
      passes.refine.use(cameraUniforms(job), { gHit1: 0, gSky: 1 });
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.flush();
    job.row += rows;
    if (job.row < job.height) return false;
    if (job.stage === "bake") {
      job.stage = "refine";
      job.row = 0;
      return false;
    }
    return true;
  };

  /** The finished bake takes over: new post targets, the canvas resized */
  const swap = () => {
    if (!job) return;
    const done: Bake = { gbuffer: job.gbuffer, aa: job.aa, width: job.width, height: job.height, camera: job.camera };
    job = undefined;
    const resized = !current || current.width !== done.width || current.height !== done.height;
    if (current) release(gl, current.gbuffer, current.aa);
    current = done;
    if (resized || !post) {
      if (post) release(gl, ...Object.values(post));
      const { width, height } = done;
      const part = (divisor: number) => [Math.max(1, Math.floor(width / divisor)), Math.max(1, Math.floor(height / divisor))] as const;
      const make = ([w, h]: readonly [number, number]) => target(gl, w, h, [F16]);
      post = {
        scene: make([width, height]),
        near: make(part(2)),
        nearPing: make(part(2)),
        medium: make(part(4)),
        mediumPing: make(part(4)),
        far: make(part(8)),
        farPing: make(part(8)),
      };
      canvas.width = width;
      canvas.height = height;
    }
  };

  /* ---- State that moves ---- */

  let running = true;
  let lit: { at: number; quick: boolean } | undefined;
  let wantLit: boolean | undefined;
  let announced = false;
  let time = 0;
  let lastPresent: number | undefined;
  let pointerX = 0;
  let yaw = 0;
  const lens = { x: 0, y: 0, tx: 0, ty: 0, on: false, k: 0, v: 0 };
  let dirty = true;
  let slowFor = 0;
  let pace = 0;
  let handle = 0;
  let looping = false;

  /** Draws one frame of the hole */
  const render = (now: number, dt: number) => {
    if (!passes || !current || !post) return;
    const { shade, bloom, composite } = passes;
    const since = lit ? (now - lit.at) / 1000 : 0;
    const look = setup.still ? { exposure: 1, stars: 1, ignite: 12 } : lit ? arrival(since, lit.quick) : { exposure: 0, stars: 0, ignite: 0 };
    const bake = current;
    const p = post;

    // The scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, p.scene.framebuffer);
    gl.viewport(0, 0, p.scene.width, p.scene.height);
    bind(gl, [...bake.gbuffer.textures, ...bake.aa.textures]);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_3D, noise);
    shade.use(
      {
        time: setup.still ? STILL_TIME : time,
        diskOuter: bake.camera.diskOuter,
        sceneYaw: yaw,
        ignite: look.ignite,
        starLevel: look.stars,
        ...LOOK,
      },
      { gHit1: 0, gHit2: 1, gSky: 2, gView: 3, gAa: 4, gAaGeom: 5, noiseVolume: 6 },
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // The bloom, three levels down
    const bloomScale = Math.min(Math.max(view.dpr, 1), 2) / 2;
    const radius = Math.max(0.5, BLOOM.radius * bloomScale * view.scale * quality);
    const passInto = (into: Target, from: Target, blur: readonly [number, number] | null, threshold = -1) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, into.framebuffer);
      gl.viewport(0, 0, into.width, into.height);
      bind(gl, [from.textures[0]]);
      bloom.use(
        {
          sourceSize: [from.width, from.height],
          targetSize: [into.width, into.height],
          direction: blur ?? [0, 0],
          params: [threshold, BLOOM.knee, radius, blur ? 1 : 0],
        },
        { source: 0 },
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    passInto(p.near, p.scene, null, 0);
    passInto(p.nearPing, p.near, [1, 0]);
    passInto(p.near, p.nearPing, [0, 1]);
    passInto(p.medium, p.near, null);
    passInto(p.mediumPing, p.medium, [1, 0]);
    passInto(p.medium, p.mediumPing, [0, 1]);
    passInto(p.far, p.medium, null);
    passInto(p.farPing, p.far, [1, 0]);
    passInto(p.far, p.farPing, [0, 1]);

    // The lens follows the pointer with a little weight, and pops in on a
    // spring; with reduced motion it simply sits under the pointer.
    const goal = lens.on ? 1 : 0;
    if (setup.still) {
      lens.x = lens.tx;
      lens.y = lens.ty;
      lens.k = goal;
      lens.v = 0;
    } else {
      const follow = 1 - Math.exp(-dt / LENS_TAU);
      lens.x += (lens.tx - lens.x) * follow;
      lens.y += (lens.ty - lens.y) * follow;
      const step = Math.min(dt, 1 / 30);
      const force = (goal - lens.k) * LENS_SPRING.stiffness - lens.v * LENS_SPRING.damping;
      lens.v += force * step;
      lens.k = Math.max(0, lens.k + lens.v * step);
      if (!lens.on && lens.k < 0.01) lens.k = lens.v = 0;
    }
    const k = view.scale * quality;
    const lensRadius = view.lens * k * lens.k;

    // Onto the screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    bind(gl, [p.scene.textures[0], p.near.textures[0], p.medium.textures[0], p.far.textures[0]]);
    composite.use(
      {
        size: [canvas.width, canvas.height],
        bloomStrength: BLOOM.strength * bloomScale,
        exposure: look.exposure,
        lens: [lens.x * k, canvas.height - lens.y * k, lensRadius],
      },
      { scene: 0, bloomNear: 1, bloomMedium: 2, bloomFar: 3 },
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const tick = (now: number) => {
    looping = false;
    if (disposed || failed || gl.isContextLost()) return;
    try {
      if (!ready()) return schedule();
      if (job && advance()) {
        swap();
        dirty = true;
        if (!announced) {
          announced = true;
          events.ready();
          if (wantLit !== undefined && !lit) lit = { at: now, quick: wantLit };
        }
      }
      // Nothing shows before it's lit (with reduced motion it's lit at once).
      const shown = Boolean(current) && (setup.still || lit !== undefined);
      const animating = shown && !setup.still && running;
      const due = lastPresent === undefined || now - lastPresent >= FRAME_MS;
      if (shown && (animating ? due : dirty)) {
        const step = animating && lastPresent !== undefined ? Math.min(Math.max((now - lastPresent) / 1000, 0), 0.1) : 0;
        if (animating) {
          time += step;
          yaw += (pointerX * view.yaw - yaw) * (1 - Math.exp(-step / YAW_TAU));
          // Too slow for long: fewer pixels, baked again behind this frame.
          if (lastPresent !== undefined && !job) {
            pace = pace ? pace * 0.9 + (now - lastPresent) * 0.1 : now - lastPresent;
            slowFor = pace > SLOW.ms ? slowFor + 1 : 0;
            if (slowFor > SLOW.frames && quality > SLOW.floor) {
              quality = Math.max(SLOW.floor, quality * SLOW.step);
              slowFor = 0;
              pace = 0;
              rebake();
            }
          }
        }
        render(now, step);
        lastPresent = animating ? now : undefined;
        dirty = false;
      }
      if (!animating) lastPresent = undefined;
      if (job || animating || dirty) schedule();
    } catch (error) {
      failed = true;
      events.error(error instanceof Error ? error.message : String(error));
    }
  };

  function schedule() {
    if (looping || disposed) return;
    looping = true;
    handle = clock.request(tick);
  }

  const onLost = (event: Event) => {
    event.preventDefault();
    clock.cancel(handle);
    looping = false;
  };
  const onRestored = () => {
    try {
      build();
      rebake();
      schedule();
    } catch (error) {
      failed = true;
      events.error(error instanceof Error ? error.message : String(error));
    }
  };
  canvas.addEventListener("webglcontextlost", onLost as EventListener);
  canvas.addEventListener("webglcontextrestored", onRestored);

  build();
  rebake();
  schedule();

  const send = (command: Command) => {
    if (disposed) return;
    switch (command.type) {
      case "view": {
        const before = sizes({ ...view, scale: view.scale * quality });
        const camera = view.camera;
        view = command.view;
        const after = sizes({ ...view, scale: view.scale * quality });
        const moved = Object.keys(camera).some((key) => camera[key as keyof Camera] !== view.camera[key as keyof Camera]);
        if (moved || before.width !== after.width || before.height !== after.height) rebake();
        dirty = true;
        break;
      }
      case "pointer":
        pointerX = Math.min(Math.max(command.x, -1), 1);
        dirty = true;
        break;
      case "lens": {
        if (command.on && lens.k < 0.01) {
          // Appears where the pointer is, rather than flying in from where it was.
          lens.x = command.x;
          lens.y = command.y;
        }
        lens.tx = command.x;
        lens.ty = command.y;
        lens.on = command.on;
        dirty = true;
        break;
      }
      case "running":
        running = command.on;
        dirty = true;
        break;
      case "ignite":
        if (lit) break;
        if (announced) lit = { at: performance.now(), quick: command.quick };
        else wantLit = command.quick;
        dirty = true;
        break;
    }
    schedule();
  };

  return {
    send,
    dispose() {
      disposed = true;
      clock.cancel(handle);
      canvas.removeEventListener("webglcontextlost", onLost as EventListener);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
