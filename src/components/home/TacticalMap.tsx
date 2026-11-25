"use client";

import { useEffect, useRef, type JSX } from "react";
import { site } from "@/content/site";
import { clamp, cx } from "@/lib/hooks";
import { formatCoordinates } from "@/lib/hud";
import { prefersReducedMotion } from "@/lib/smoother";
import s from "./TacticalMap.module.css";

type Coordinates = { lon: number; lat: number };
type Point = { x: number; y: number };
type Bounds = [west: number, south: number, east: number, north: number];
type Rgb = [number, number, number];

type Region = {
  v: 1;
  q: number;
  bbox: Bounds;
  home: number[][];
  land: number[][];
  relief: { z: number; rings: number[][] }[];
  depth: { z: number; lines: number[][] }[];
};

type DecodedRegion = {
  bbox: Bounds;
  home: Float64Array[];
  land: Float64Array[];
  relief: { z: number; rings: Float64Array[] }[];
  depth: { z: number; lines: Float64Array[] }[];
};

type View = {
  width: number;
  height: number;
  dpr: number;
  anchor: Point;
  scale: number;
  sin: number;
  cos: number;
  distance: number;
  extrusion: number;
  beam: number;
};

/** `field` is the card colour behind the map: labels are haloed in it. */
type Palette = { accent: Rgb; ink: Rgb; field: Rgb; night: boolean; font: string };

type Box = { x: number; y: number; w: number; h: number };

type Side = "left" | "right";

/**
 * Where Manila sits, in wrapper CSS pixels, which side its callout opens to,
 * and optionally the scale in px per degree of longitude.
 */
export type MapAnchor = { x: number; y: number; side?: Side; scale?: number };

type MapProps = {
  variant?: "display" | "schematic";
  apiRef?: { current: MapApi | null };
  /** Places Manila. Without it, the map frames itself. */
  anchor?: MapAnchor | null;
  className?: string;
};

/** Controls the Manila anchor and reads coordinates in wrapper CSS pixels. */
export type MapApi = {
  /** Reads the point under the cursor, accounting for parallax. */
  locate(x: number, y: number): Coordinates | null;
  /** Moves Manila (picking the callout's side, and the scale if given) and redraws the map. */
  setAnchor(x: number, y: number, side?: Side, scale?: number): void;
};

const RAD = Math.PI / 180;
const EARTH_RADIUS = 6371;
const MANILA = site.coordinates;
const MANILA_Y = mercator(MANILA.lat);
const MANILA_LAT = MANILA.lat * RAD;
const MANILA_COORDINATES = formatCoordinates(MANILA);
const DIAMOND_RADIUS = 7;
const HOVER_FADE_MS = 240;
const DEPTH_ALPHA: Readonly<Record<number, number>> = {
  [-200]: 0.11,
  [-1000]: 0.08,
  [-2000]: 0.07,
  [-4000]: 0.06,
  [-6000]: 0.05,
};
// Luzon goes unlabelled: Manila's callout already sits on it.
const PLACES = [
  ["CELEBES SEA", 123.0, 4.4],
] as const;

let regionPromise: Promise<DecodedRegion | null> | undefined;

function loadRegion() {
  regionPromise ??= fetch("/map/region.json")
    .then(async (response) => {
      if (!response.ok) return null;
      const region: Region = await response.json();
      if (region.v !== 1 || region.q <= 0) return null;

      function decode(line: number[]) {
        let x = 0;
        let y = 0;
        const points = new Float64Array(line.length);
        for (let i = 0; i < line.length; i += 2) {
          x += line[i];
          y += line[i + 1];
          points[i] = x / region.q;
          points[i + 1] = y / region.q;
        }
        return points;
      }

      return {
        bbox: region.bbox,
        home: region.home.map(decode),
        land: region.land.map(decode),
        relief: region.relief.map(({ z, rings }) => ({ z, rings: rings.map(decode) })),
        depth: region.depth.map(({ z, lines }) => ({ z, lines: lines.map(decode) })),
      };
    })
    .catch(() => null);
  return regionPromise;
}

/**
 * How far the beacon's marker (and its callout) rises above Manila, in CSS px,
 * so a caller can place the callout rather than the base.
 */
export function beamLength(width: number, height: number): number {
  return width >= height ? 40 : 32;
}

/** Returns the great-circle distance between two coordinates in kilometres. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const halfLat = (b.lat - a.lat) * RAD / 2;
  const halfLon = (b.lon - a.lon) * RAD / 2;
  const h = Math.sin(halfLat) ** 2
    + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(halfLon) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(clamp(h, 0, 1)));
}

function mercator(lat: number) {
  return Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / RAD;
}

function makeView(width: number, height: number, dpr: number, anchor?: Point, scale?: number): View {
  const landscape = width >= height;
  const tilt = (landscape ? 30 : 22) * RAD;
  return {
    width,
    height,
    dpr,
    anchor: anchor ?? {
      x: width * (landscape ? 0.76 : 0.58),
      y: height * (landscape ? 0.40 : 0.22),
    },
    scale: scale ?? width * (landscape ? 0.031 : 0.07),
    sin: Math.sin(tilt),
    cos: Math.cos(tilt),
    distance: 1.8 * Math.max(width, height),
    extrusion: landscape ? 10 : 7,
    beam: beamLength(width, height),
  };
}

function perspective(view: View, py: number) {
  return view.distance / (view.distance - py * view.sin);
}

function planeY(view: View, y: number) {
  const offset = y - view.anchor.y;
  return offset / (view.cos + offset * view.sin / view.distance);
}

function project(view: View, lon: number, lat: number): Point {
  const px = (lon - MANILA.lon) * view.scale;
  const py = (MANILA_Y - mercator(lat)) * view.scale;
  const factor = perspective(view, py);
  return {
    x: view.anchor.x + px * factor,
    y: view.anchor.y + py * view.cos * factor,
  };
}

function unproject(view: View, x: number, y: number, bbox: Bounds): Coordinates | null {
  const py = planeY(view, y);
  const factor = perspective(view, py);
  if (!Number.isFinite(factor) || factor <= 0) return null;

  const lon = MANILA.lon + (x - view.anchor.x) / (factor * view.scale);
  const lat = (2 * Math.atan(Math.exp((MANILA_Y - py / view.scale) * RAD)) - Math.PI / 2) / RAD;
  const [west, south, east, north] = bbox;
  const epsilon = 1e-10;
  if (!(lon >= west - epsilon && lon <= east + epsilon
    && lat >= south - epsilon && lat <= north + epsilon)) return null;
  return { lon: clamp(lon, west, east), lat: clamp(lat, south, north) };
}

function destination(km: number, bearing: number): Coordinates {
  const angle = km / EARTH_RADIUS;
  const lat = Math.asin(
    Math.sin(MANILA_LAT) * Math.cos(angle)
    + Math.cos(MANILA_LAT) * Math.sin(angle) * Math.cos(bearing),
  );
  const lonOffset = Math.atan2(
    Math.sin(bearing) * Math.sin(angle) * Math.cos(MANILA_LAT),
    Math.cos(angle) - Math.sin(MANILA_LAT) * Math.sin(lat),
  );
  return { lat: lat / RAD, lon: MANILA.lon + lonOffset / RAD };
}

function colour(rgb: Rgb, alpha = 1) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function readColour(ctx: CanvasRenderingContext2D, value: string): Rgb {
  ctx.fillStyle = "transparent";
  ctx.fillStyle = value.trim();
  // Canvas normalises CSS colours. Sample values that retain their colour-space syntax.
  const resolved = ctx.fillStyle;
  if (/^#[\da-f]{6}$/i.test(resolved)) {
    const hex = Number.parseInt(resolved.slice(1), 16);
    return [hex >> 16, (hex >> 8) & 255, hex & 255];
  }
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = resolved;
  ctx.fillRect(0, 0, 1, 1);
  const [red, green, blue] = ctx.getImageData(0, 0, 1, 1).data;
  return [red, green, blue];
}

function readPalette(root: HTMLElement, ctx: CanvasRenderingContext2D): Palette {
  const css = getComputedStyle(root);
  const night = root.dataset.mode === "dark";
  const mono = css.getPropertyValue("--font-geist-mono").trim();
  return {
    accent: readColour(ctx, css.getPropertyValue("--accent")),
    ink: readColour(ctx, css.getPropertyValue("--hero-ink")),
    field: readColour(ctx, css.getPropertyValue("--wb")),
    night,
    font: mono ? `10px ${mono}, ui-monospace, monospace` : "10px ui-monospace, monospace",
  };
}

function sizeCanvas(ctx: CanvasRenderingContext2D, view: View) {
  const { canvas } = ctx;
  const width = Math.round(view.width * view.dpr);
  const height = Math.round(view.height * view.dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.setTransform(width / view.width, 0, 0, height / view.height, 0, 0);
}

function geometry(view: View, lines: Float64Array[], closed = false) {
  const path = new Path2D();
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 2) {
      const { x, y } = project(view, line[i], line[i + 1]);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    if (closed) path.closePath();
  }
  return path;
}

function drawGraticule(ctx: CanvasRenderingContext2D, view: View, bbox: Bounds, rgb: Rgb, schematic: boolean) {
  const { width, height, anchor, scale } = view;
  const [west, south, east, north] = bbox;
  const grid = new Path2D();
  // Degree labels are annotation: the wireframe in the lens carries them, the display stays quiet.
  const labelled = schematic;
  ctx.fillStyle = colour(rgb, 0.8);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  for (let lat = Math.ceil(south / 5) * 5; lat <= north; lat += 5) {
    const { y } = project(view, MANILA.lon, lat);
    if (y < 0 || y > height) continue;
    grid.moveTo(0, y);
    grid.lineTo(width, y);
    // Clear of the dock at the top and the status strip at the foot.
    if (labelled && y >= 110 && y <= height - 110) {
      ctx.fillText(`${Math.abs(lat)}°${lat < 0 ? "S" : "N"}`, 14, y);
    }
  }

  ctx.textAlign = "center";
  const topFactor = perspective(view, planeY(view, 0));
  const bottomFactor = perspective(view, planeY(view, height));
  const labelFactor = perspective(view, planeY(view, height - 14));
  for (let lon = Math.ceil(west / 5) * 5; lon <= east; lon += 5) {
    const px = (lon - MANILA.lon) * scale;
    grid.moveTo(anchor.x + px * topFactor, 0);
    grid.lineTo(anchor.x + px * bottomFactor, height);
    const labelX = anchor.x + px * labelFactor;
    if (labelled && height - 14 >= 110 && labelX >= 14 && labelX <= width - 14
      && Math.abs(labelX - width / 2) > 180) {
      ctx.fillText(`${Math.abs(lon)}°${lon < 0 ? "W" : "E"}`, labelX, height - 14);
    }
  }

  ctx.strokeStyle = colour(rgb, schematic ? 0.35 : 0.06);
  ctx.lineWidth = 1;
  ctx.stroke(grid);
}

function drawDepth(
  ctx: CanvasRenderingContext2D, view: View, region: DecodedRegion, palette: Palette, schematic: boolean,
) {
  ctx.lineWidth = schematic ? 0.6 : 1;
  for (const { z, lines } of region.depth) {
    ctx.strokeStyle = schematic ? colour(palette.accent, 0.3) : z === -8000
      ? colour(palette.accent, palette.night ? 0.4 : 0.3)
      : colour(palette.ink, DEPTH_ALPHA[z]);
    ctx.stroke(geometry(view, lines));
  }
}

function drawRelief(
  ctx: CanvasRenderingContext2D, view: View, region: DecodedRegion, accent: Rgb, schematic: boolean,
) {
  ctx.lineWidth = 0.6;
  ctx.fillStyle = colour(accent, 0.05);
  for (const { z, rings } of region.relief) {
    const path = geometry(view, rings, true);
    ctx.strokeStyle = colour(accent, schematic ? 0.45 : 0.18 + 0.37 * (z - 100) / 1900);
    if (!schematic) ctx.fill(path, "evenodd");
    ctx.stroke(path);
  }
}

function drawRanges(ctx: CanvasRenderingContext2D, view: View, rgb: Rgb, schematic: boolean) {
  ctx.strokeStyle = colour(rgb, schematic ? 0.5 : 0.12);
  ctx.fillStyle = colour(rgb, schematic ? 0.8 : 0.4);
  ctx.lineWidth = 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.setLineDash([3, 6]);
  // The display keeps the two nearest rings; the wireframe shows them all.
  for (const km of schematic ? [500, 1000, 1500, 2000] : [500, 1000]) {
    const ring = new Path2D();
    let label: Point | undefined;
    for (let bearing = 0; bearing < 360; bearing += 3) {
      const { lon, lat } = destination(km, bearing * RAD);
      const point = project(view, lon, lat);
      if (bearing === 0) ring.moveTo(point.x, point.y);
      else ring.lineTo(point.x, point.y);
      if (bearing === 135) label = point;
    }
    ring.closePath();
    ctx.stroke(ring);
    // Distances are annotation too: labelled in the wireframe only.
    if (schematic && label && label.x >= 0 && label.x < view.width && label.y >= 0 && label.y < view.height) {
      ctx.fillText(`${km} km`, label.x + 4, label.y - 3);
    }
  }
  ctx.setLineDash([]);
}

function drawPlaces(ctx: CanvasRenderingContext2D, view: View, ink: Rgb, field: Rgb, avoid: Box | null) {
  // At small scales the names crowd the islands they label, so they go.
  if (view.scale < 26) return;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) ctx.letterSpacing = "1.8px";
  for (const [name, lon, lat] of PLACES) {
    const { x: px, y } = project(view, lon, lat);
    // Keep the whole label on the canvas, and out from under Manila's callout.
    const half = ctx.measureText(name).width / 2;
    const x = clamp(px, half + 12, view.width - half - 12);
    const margin = 10;
    if (
      avoid &&
      x + half > avoid.x - margin &&
      x - half < avoid.x + avoid.w + margin &&
      y + 7 > avoid.y - margin &&
      y - 7 < avoid.y + avoid.h + margin
    ) {
      continue;
    }
    // A soft glow in the card colour clears the coastlines under a name, as
    // the callout's halo does; the name is then set over it.
    ctx.shadowColor = colour(field, 0.9);
    ctx.shadowBlur = 6 * view.dpr;
    ctx.fillStyle = colour(field, 0.7);
    ctx.fillText(name, x, y);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = colour(ink, 0.44);
    ctx.fillText(name, x, y);
  }
  ctx.restore();
}

function createSurface() {
  return document.createElement("canvas").getContext("2d");
}

type SlabSurfaces = {
  terrain: CanvasRenderingContext2D;
  background: CanvasRenderingContext2D;
  details: CanvasRenderingContext2D;
  dots: CanvasRenderingContext2D;
};

function createSlabSurfaces(): SlabSurfaces | null {
  const mask = createSurface();
  const walls = createSurface();
  const details = createSurface();
  const dots = createSurface();
  if (!mask || !walls || !details || !dots) return null;
  dots.canvas.width = dots.canvas.height = 5;
  return { terrain: mask, background: walls, details, dots };
}

function copyLayer(
  target: CanvasRenderingContext2D, source: CanvasRenderingContext2D, view: View, y = 0,
) {
  target.drawImage(source.canvas, 0, y, view.width, view.height);
}

function drawWalls(
  view: View, palette: Palette, home: Path2D, surfaces: SlabSurfaces,
) {
  const { accent, night } = palette;
  const { terrain: mask, background: walls } = surfaces;
  const { width, height, extrusion, dpr } = view;

  mask.clearRect(0, 0, width, height);
  mask.fillStyle = colour(accent);
  mask.fill(home, "evenodd");
  walls.clearRect(0, 0, width, height);

  if (night) {
    walls.save();
    walls.globalCompositeOperation = "lighter";
    walls.globalAlpha = 0.16;
    walls.shadowBlur = 28 * dpr;
    walls.shadowColor = colour(accent);
    copyLayer(walls, mask, view, extrusion);
    walls.restore();
  }

  mask.save();
  mask.globalCompositeOperation = "source-in";
  for (let offset = extrusion; offset >= 1; offset--) {
    const light = (extrusion - offset) / (extrusion - 1);
    // The exposed edge gets darker towards the foot of the slab.
    const shade = night ? 0.45 * (0.8 + 0.2 * light) : 0.92 + 0.08 * light;
    mask.fillStyle = colour([accent[0] * shade, accent[1] * shade, accent[2] * shade]);
    mask.fillRect(0, 0, width, height);
    copyLayer(walls, mask, view, offset);
  }
  mask.restore();

  // Clear the footprint so the translucent top stays clear of the wall colour.
  walls.save();
  walls.globalCompositeOperation = "destination-out";
  copyLayer(walls, mask, view);
  walls.restore();
}

/** Assemble the island layer in the mask canvas once the walls are built. */
function drawSlab(
  view: View, region: DecodedRegion, palette: Palette, home: Path2D, surfaces: SlabSurfaces,
) {
  const { accent, ink, night } = palette;
  const { terrain: ctx, background: walls, details, dots } = surfaces;
  const { width, height, dpr } = view;
  for (const layer of [ctx, walls, details]) sizeCanvas(layer, view);
  drawWalls(view, palette, home, surfaces);
  ctx.clearRect(0, 0, width, height);
  ctx.globalAlpha = night ? 1 : 0.35;
  copyLayer(ctx, walls, view);
  ctx.globalAlpha = 1;

  ctx.fillStyle = colour(accent, night ? 0.24 : 0.10);
  ctx.fill(home, "evenodd");

  details.clearRect(0, 0, width, height);
  details.save();
  details.clip(home, "evenodd");
  dots.clearRect(0, 0, 5, 5);
  dots.fillStyle = colour(accent, 0.22);
  dots.fillRect(0, 0, 1, 1);
  const pattern = details.createPattern(dots.canvas, "repeat");
  if (pattern) {
    details.fillStyle = pattern;
    details.fillRect(0, 0, width, height);
  }
  drawRelief(details, view, region, accent, false);
  details.restore();

  details.save();
  details.strokeStyle = colour(accent);
  details.lineWidth = 1.25;
  if (night) {
    details.globalCompositeOperation = "lighter";
    details.shadowColor = colour(accent);
    details.shadowBlur = 10 * dpr;
  }
  details.stroke(home);
  if (night) {
    details.shadowBlur = 0;
    details.strokeStyle = colour([
      accent[0] * 0.6 + ink[0] * 0.4,
      accent[1] * 0.6 + ink[1] * 0.4,
      accent[2] * 0.6 + ink[2] * 0.4,
    ]);
    details.lineWidth = 0.5;
    details.stroke(home);
  }
  details.restore();
  copyLayer(ctx, details, view);
}

function drawHomeGlow(ctx: CanvasRenderingContext2D, { anchor: { x, y } }: View, accent: Rgb) {
  const radius = 170;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, colour(accent, 0.16));
  glow.addColorStop(1, colour(accent, 0));
  ctx.save();
  ctx.fillStyle = glow;
  ctx.globalCompositeOperation = "lighter";
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

function drawSchematicMarker(ctx: CanvasRenderingContext2D, view: View, accent: Rgb) {
  const { x, y } = view.anchor;
  ctx.strokeStyle = ctx.fillStyle = colour(accent, 0.95);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, 2 * Math.PI);
  for (const direction of [-1, 1]) {
    ctx.moveTo(x + direction * 2.5, y);
    ctx.lineTo(x + direction * 9, y);
    ctx.moveTo(x, y + direction * 2.5);
    ctx.lineTo(x, y + direction * 9);
  }
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("BASE", x + 14, y);
}

function drawBackground(
  ctx: CanvasRenderingContext2D, view: View, region: DecodedRegion, palette: Palette, schematic: boolean,
) {
  const { accent, ink, night, font } = palette;
  const rgb = schematic ? accent : ink;
  ctx.clearRect(0, 0, view.width, view.height);
  ctx.font = font;
  drawGraticule(ctx, view, region.bbox, rgb, schematic);
  drawDepth(ctx, view, region, palette, schematic);

  const land = geometry(view, region.land, true);
  if (!schematic) {
    ctx.fillStyle = colour(ink, night ? 0.06 : 0.05);
    ctx.fill(land, "evenodd");
  }
  ctx.strokeStyle = colour(rgb, schematic ? 0.55 : 0.14);
  ctx.lineWidth = schematic ? 0.8 : 0.75;
  ctx.stroke(land);

  if (schematic) {
    drawRelief(ctx, view, region, accent, true);
    ctx.strokeStyle = colour(accent, 0.95);
    ctx.lineWidth = 1.25;
    ctx.stroke(geometry(view, region.home, true));
    drawRanges(ctx, view, rgb, true);
    drawSchematicMarker(ctx, view, accent);
  }
}

type ProjectedIsland = { face: Path2D; footprint: Path2D };

function projectIsland(view: View, ring: Float64Array): ProjectedIsland {
  const face = geometry(view, [ring], true);
  const footprint = new Path2D(face);
  const shift = new DOMMatrix();
  for (let y = 1; y <= view.extrusion; y++) {
    shift.f = y;
    footprint.addPath(face, shift);
  }
  return { face, footprint };
}

function drawScan(
  ctx: CanvasRenderingContext2D, view: View, details: CanvasRenderingContext2D,
  night: boolean, time: number, islands: ProjectedIsland[], emphasis: number[], dim: number,
) {
  const progress = (time % 11) / 2.4;
  if (progress >= 1) return;
  const band = 90;
  const ease = progress * progress * (3 - 2 * progress);
  const left = (view.width + band) * ease - band;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, 0, band, view.height);
  ctx.clip();
  ctx.globalCompositeOperation = night ? "lighter" : "source-over";
  const strength = night ? 0.5 : 0.25;
  if (dim < 1) {
    ctx.globalAlpha = strength * (1 - dim);
    copyLayer(ctx, details, view);
  }
  islands.forEach(({ face }, i) => {
    if (!emphasis[i]) return;
    ctx.save();
    ctx.clip(face);
    ctx.globalAlpha = strength * emphasis[i];
    copyLayer(ctx, details, view);
    ctx.restore();
  });
  ctx.restore();
}

/** The beacon's colour: by night, the accent lifted towards white so it cuts through a dark field. */
function hot({ accent, night }: Palette): Rgb {
  if (!night) return accent;
  return [accent[0] + (255 - accent[0]) * 0.35, accent[1] + (255 - accent[1]) * 0.35, accent[2] + (255 - accent[2]) * 0.35];
}

function drawPulses(ctx: CanvasRenderingContext2D, view: View, accent: Rgb, time: number, reduced: boolean) {
  const { x, y } = view.anchor;
  ctx.lineWidth = 1.75;
  // Two slow pulses, half a cycle apart: steady rather than busy.
  for (let i = 0; i < (reduced ? 1 : 2); i++) {
    const age = ((time + i * 1.8) % 3.6) / 3.6;
    const fade = (1 - age) ** 2;
    const radius = reduced ? 46 : 8 + 84 * (1 - fade);
    ctx.strokeStyle = colour(accent, reduced ? 0.4 : 0.75 * fade);
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * view.cos, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
}

function drawBeam(ctx: CanvasRenderingContext2D, view: View, palette: Palette, top: number) {
  const { x, y } = view.anchor;
  const light = hot(palette);
  const beam = ctx.createLinearGradient(x, y, x, top);
  beam.addColorStop(0, colour(light, 1));
  beam.addColorStop(1, colour(light, 0.15));

  if (palette.night) {
    // Soften the halo horizontally and taper it along the beam.
    const halo = ctx.createLinearGradient(x - 8, y, x + 8, y);
    halo.addColorStop(0, colour(light, 0));
    halo.addColorStop(0.5, colour(light, 0.24));
    halo.addColorStop(1, colour(light, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x, top);
    ctx.lineTo(x + 8, y);
    ctx.fill();
  }
  ctx.fillStyle = beam;
  ctx.fillRect(x - 1.25, top, 2.5, y - top);
}

function drawBeacon(
  ctx: CanvasRenderingContext2D, view: View, palette: Palette, time: number, reduced: boolean,
) {
  const { x, y } = view.anchor;
  const { ink, night } = palette;
  const light = hot(palette);
  const top = y - view.beam + (reduced ? 0 : Math.sin(time * 2 * Math.PI / 2.6) * 2.5);
  ctx.save();
  if (night) ctx.globalCompositeOperation = "lighter";
  drawPulses(ctx, view, light, time, reduced);

  ctx.strokeStyle = colour(light);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y, 13, 13 * view.cos, 0, 0, 2 * Math.PI);
  for (const direction of [-1, 1]) {
    ctx.moveTo(x + direction * 16, y);
    ctx.lineTo(x + direction * 22, y);
    ctx.moveTo(x, y + direction * 16 * view.cos);
    ctx.lineTo(x, y + direction * 22 * view.cos);
  }
  ctx.stroke();

  drawBeam(ctx, view, palette, top);
  // The marker: a diamond with a solid core, the beacon's icon.
  const diamond = (r: number) => {
    ctx.beginPath();
    ctx.moveTo(x, top - r);
    ctx.lineTo(x + r, top);
    ctx.lineTo(x, top + r);
    ctx.lineTo(x - r, top);
    ctx.closePath();
  };
  if (night) {
    ctx.shadowBlur = 16 * view.dpr;
    ctx.shadowColor = colour(light);
  }
  diamond(DIAMOND_RADIUS);
  ctx.fillStyle = colour(light, 0.35);
  ctx.fill();
  ctx.lineWidth = 1.75;
  ctx.stroke();
  diamond(DIAMOND_RADIUS * 0.4);
  ctx.fillStyle = colour(light);
  ctx.fill();

  ctx.fillStyle = night ? "#ffffff" : colour(ink);
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

/** Places the callout beside the marker and returns the box it covers. */
function positionCallout(callout: HTMLDivElement, view: View, side?: Side): Box {
  const { x, y } = view.anchor;
  const right = side ? side === "right" : x <= view.width / 2;
  const edge = x + (right ? DIAMOND_RADIUS + 14 : -DIAMOND_RADIUS - 14);
  callout.dataset.side = right ? "right" : "left";
  callout.style.transform = `translate3d(${edge}px, ${y - view.beam}px, 0) translate(${right ? "0" : "-100%"}, -50%)`;
  const w = callout.offsetWidth;
  const h = callout.offsetHeight;
  return { x: right ? edge : edge - w, y: y - view.beam - h / 2, w, h };
}

/** Renders the tactical Home map or its schematic copy for the magnifier. */
export function TacticalMap({ variant = "display", apiRef, anchor, className }: MapProps): JSX.Element {
  return <MapLayers key={variant} variant={variant} apiRef={apiRef} anchor={anchor} className={className} />;
}

function MapLayers({ variant, apiRef, anchor: placed, className }: MapProps): JSX.Element {
  const display = variant !== "schematic";
  const mount = useRef({ display, apiRef });
  const anchor = useRef<Point | undefined>(undefined);
  const side = useRef<Side | undefined>(undefined);
  const zoom = useRef<number | undefined>(undefined);
  const control = useRef<MapApi | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { display, apiRef } = mount.current;
    const wrapper = wrapperRef.current;
    const parent = wrapper?.parentElement;
    const base = baseRef.current?.getContext("2d");
    const live = liveRef.current?.getContext("2d");
    const callout = calloutRef.current;
    const slab = display ? createSlabSurfaces() : null;
    const colourReader = createSurface();
    if (!wrapper || !parent || !base || !colourReader || (display && (!live || !slab))) return;
    colourReader.canvas.width = colourReader.canvas.height = 1;

    const root = document.documentElement;
    let palette = readPalette(root, colourReader);
    let region: DecodedRegion | null = null;
    let view: View | null = null;
    let active = true;
    let visible = false;
    let reduced = prefersReducedMotion();
    let frame: number | null = null;
    let previousTime: number | null = null;
    let time = 0;
    const offset = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };

    let islands: ProjectedIsland[] = [];
    let hovered = -1;
    const emphasis: number[] = [];
    let fadeFrom: number[] | null = null;
    let fadeStart = 0;
    let dim = 0;
    let pointer: Point | null = null;
    let lastX = NaN;
    let lastY = NaN;
    let avoid: Box | null = null;

    const drawIslands = () => {
      if (!view || !slab) return;
      base.clearRect(0, 0, view.width, view.height);
      copyLayer(base, slab.background, view);
      base.globalAlpha = 1 - 0.78 * dim;
      copyLayer(base, slab.terrain, view);
      base.globalAlpha = 1;
      for (const [i, island] of islands.entries()) {
        const alpha = emphasis[i];
        if (!alpha) continue;
        base.save();
        base.globalAlpha = alpha;
        base.clip(island.footprint);
        copyLayer(base, slab.terrain, view);
        base.restore();
        base.strokeStyle = colour(palette.accent, alpha);
        base.lineWidth = 1.5;
        base.stroke(island.face);
      }
      if (palette.night) drawHomeGlow(base, view, palette.accent);
      base.font = palette.font;
      drawRanges(base, view, palette.ink, false);
      drawPlaces(base, view, palette.ink, palette.field, avoid);
    };

    const islandAtPointer = () => {
      if (!view || !pointer) return -1;
      const rect = wrapper.getBoundingClientRect();
      const x = (pointer.x - rect.left) * view.width / rect.width;
      const y = (pointer.y - rect.top) * view.height / rect.height;
      if (x === lastX && y === lastY) return hovered;
      lastX = x;
      lastY = y;
      // Faces are drawn over all side walls. Test in the same order a viewer sees them.
      const face = islands.findIndex((island) => colourReader.isPointInPath(island.face, x, y));
      return face >= 0 ? face : islands.findIndex((island) => colourReader.isPointInPath(island.footprint, x, y));
    };

    const updateHover = (now = performance.now()) => {
      const next = islandAtPointer();
      if (next === hovered) return;
      hovered = next;
      // Interruptions start at the brightness currently on screen.
      fadeFrom = emphasis.slice();
      fadeStart = now;
    };

    const advanceFade = (now: number) => {
      if (!fadeFrom) return false;
      const progress = reduced ? 1 : clamp((now - fadeStart) / HOVER_FADE_MS, 0, 1);
      const ease = progress * progress * (3 - 2 * progress);
      dim = 0;
      for (let i = 0; i < islands.length; i++) {
        const from = fadeFrom[i] || 0;
        emphasis[i] = from * (1 - ease) + (i === hovered ? ease : 0);
        dim += emphasis[i];
      }
      dim = clamp(dim, 0, 1);
      if (progress === 1) fadeFrom = null;
      return true;
    };

    const drawLive = () => {
      if (!live || !view || !slab) return;
      live.clearRect(0, 0, view.width, view.height);
      if (!reduced) {
        drawScan(live, view, slab.details, palette.night, time, islands, emphasis, dim);
      }
      drawBeacon(live, view, palette, time, reduced);
    };

    const moveParallax = (delta: number) => {
      if (offset.x === target.x && offset.y === target.y) return;
      const step = 1 - 0.92 ** (delta * 0.06);
      offset.x += (target.x - offset.x) * step;
      offset.y += (target.y - offset.y) * step;
      if (Math.abs(target.x - offset.x) < 0.01) offset.x = target.x;
      if (Math.abs(target.y - offset.y) < 0.01) offset.y = target.y;
      parent.style.setProperty("--map-x", `${offset.x}px`);
      parent.style.setProperty("--map-y", `${offset.y}px`);
    };

    const tick = (now: number) => {
      const delta = previousTime === null ? 0 : clamp(now - previousTime, 0, 50);
      previousTime = now;
      time += delta / 1000;
      moveParallax(delta);
      updateHover(now);
      if (advanceFade(now)) drawIslands();
      drawLive();
      frame = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (display && region && view && visible && !document.hidden && !reduced) {
        if (frame === null) frame = requestAnimationFrame(tick);
      } else {
        if (frame !== null) cancelAnimationFrame(frame);
        frame = previousTime = null;
      }
    };

    const redraw = () => {
      if (!view || !region) return;
      // Measured here, after fonts have loaded, so labels avoid the real box.
      avoid = callout ? positionCallout(callout, view, side.current) : null;
      if (slab) {
        const currentView = view;
        islands = region.home.map((ring) => projectIsland(currentView, ring));
        const home = new Path2D();
        for (const { face } of islands) home.addPath(face);
        drawSlab(view, region, palette, home, slab);
        drawBackground(slab.background, view, region, palette, false);
        lastX = lastY = NaN;
        updateHover();
        advanceFade(performance.now());
        drawIslands();
      } else {
        drawBackground(base, view, region, palette, true);
      }
      drawLive();
      wrapper.dataset.ready = "true";
      syncLoop();
    };

    const updateView = (next: View) => {
      view = next;
      sizeCanvas(base, view);
      if (live) sizeCanvas(live, view);
      redraw();
    };

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = wrapper;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      if (width === 0 || height === 0) {
        view = null;
        syncLoop();
        return;
      }
      if (view?.width === width && view.height === height && view.dpr === dpr) return;
      updateView(makeView(width, height, dpr, anchor.current, zoom.current));
    };

    const api: MapApi = {
      locate(x, y) {
        if (!view || !region) return null;
        // The display map tracks its own parallax (this runs every frame, so no
        // style reads); the schematic reads the shared offset from its transform.
        if (display) {
          x -= offset.x;
          y -= offset.y;
        } else {
          const transform = getComputedStyle(wrapper).transform;
          if (transform !== "none") {
            const matrix = new DOMMatrixReadOnly(transform);
            x -= matrix.m41;
            y -= matrix.m42;
          }
        }
        return unproject(view, x, y, region.bbox);
      },
      setAnchor(x, y, nextSide, nextScale) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const previous = anchor.current ?? view?.anchor;
        const changed = nextSide !== side.current || nextScale !== zoom.current;
        anchor.current = { x, y };
        side.current = nextSide;
        zoom.current = nextScale;
        if (view && (changed || previous?.x !== x || previous.y !== y)) {
          updateView(makeView(view.width, view.height, view.dpr, anchor.current, zoom.current));
        }
      },
    };
    control.current = api;

    const refreshHover = () => {
      updateHover();
      if (reduced && advanceFade(performance.now())) drawIslands();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer = { x: event.clientX, y: event.clientY };
      if (reduced) {
        refreshHover();
        return;
      }
      const rect = parent.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      target.x = -10 * clamp(2 * (event.clientX - rect.left) / rect.width - 1, -1, 1);
      target.y = -6 * clamp(2 * (event.clientY - rect.top) / rect.height - 1, -1, 1);
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer = null;
      lastX = lastY = NaN;
      target.x = target.y = 0;
      refreshHover();
    };
    const clearParallax = () => {
      parent.style.removeProperty("--map-x");
      parent.style.removeProperty("--map-y");
      target.x = target.y = offset.x = offset.y = 0;
    };
    const onScroll = () => {
      if (reduced && pointer) refreshHover();
    };
    const onMotionChange = () => {
      reduced = prefersReducedMotion();
      if (reduced) clearParallax();
      refreshHover();
      if (region) drawLive();
      syncLoop();
    };

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(wrapper);
    const themeObserver = new MutationObserver(() => {
      palette = readPalette(root, colourReader);
      redraw();
    });
    themeObserver.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-mode"] });

    const motion = display ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    const intersection = display ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncLoop();
    }) : null;
    intersection?.observe(wrapper);
    if (display) {
      window.addEventListener("scroll", onScroll, { passive: true });
      document.addEventListener("visibilitychange", syncLoop);
      motion?.addEventListener("change", onMotionChange);
      parent.addEventListener("pointermove", onPointerMove, { passive: true });
      parent.addEventListener("pointerleave", onPointerLeave);
      parent.addEventListener("pointercancel", onPointerLeave);
    }

    resize();
    if (apiRef) apiRef.current = api;
    void loadRegion().then((data) => {
      if (!active || !data) return;
      region = data;
      redraw();
    });
    void document.fonts.ready.then(() => {
      if (!active) return;
      palette = readPalette(root, colourReader);
      redraw();
    });

    return () => {
      active = false;
      if (frame !== null) cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      themeObserver.disconnect();
      intersection?.disconnect();
      if (display) {
        window.removeEventListener("scroll", onScroll);
        document.removeEventListener("visibilitychange", syncLoop);
        motion?.removeEventListener("change", onMotionChange);
        parent.removeEventListener("pointermove", onPointerMove);
        parent.removeEventListener("pointerleave", onPointerLeave);
        parent.removeEventListener("pointercancel", onPointerLeave);
        clearParallax();
      }
      delete wrapper.dataset.ready;
      if (apiRef?.current === api) apiRef.current = null;
      if (control.current === api) control.current = null;
    };
  }, []);

  // Runs after the set-up above (same commit, declared later), so a placement
  // passed on the first render lands before anything is drawn.
  const placedX = placed?.x;
  const placedY = placed?.y;
  const placedSide = placed?.side;
  const placedScale = placed?.scale;
  useEffect(() => {
    if (placedX === undefined || placedY === undefined) return;
    control.current?.setAnchor(placedX, placedY, placedSide, placedScale);
  }, [placedX, placedY, placedSide, placedScale]);

  return (
    <div ref={wrapperRef} className={cx(s.wrap, className)} aria-hidden="true">
      <canvas ref={baseRef} className={s.canvas} />
      {display && (
        <>
          <canvas ref={liveRef} className={s.canvas} />
          <div ref={calloutRef} className={s.callout} aria-hidden="true">
            <span className={s.city}>{site.city}</span>
            <span className="hud">Base of operations</span>
            <span className="hud">{MANILA_COORDINATES}</span>
          </div>
        </>
      )}
    </div>
  );
}
