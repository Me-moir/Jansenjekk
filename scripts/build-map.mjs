#!/usr/bin/env node
/**
 * Builds public/map/region.json, the map behind the Home hero: real
 * coastlines, terrain and sea depths for the Philippines and the region
 * around it. Run it with `npm run map`; it needs a network connection.
 *
 * Sources (both public):
 * - Coastlines: Natural Earth 1:10m countries, via the world-atlas package.
 * - Elevation and bathymetry: AWS Terrain Tiles (Terrarium encoding), zoom 6.
 *
 * Output coordinates are integers: degrees × Q, each ring delta-encoded as
 * [x0, y0, dx1, dy1, ...] with x = longitude and y = latitude.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { inflateSync } from "node:zlib";

const BBOX = [88, -6, 134, 28]; // west, south, east, north
const PH = "608"; // ISO 3166-1 numeric: Philippines
const Q = 100;
const ZOOM = 6;
const RELIEF = [100, 300, 500, 800, 1100, 1400, 1700, 2000]; // metres, Philippine terrain
const DEPTH = [-200, -1000, -2000, -4000, -6000, -8000]; // metres, the sea floor
const COUNTRIES_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-10m.json";
const TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const CACHE = path.join("node_modules", ".cache", "build-map");
const OUT = path.join("public", "map", "region.json");

/* ---------- Downloads, cached between runs ---------- */

async function cached(url, name) {
  const file = path.join(CACHE, name);
  if (existsSync(file)) return readFile(file);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buf);
  return buf;
}

/* ---------- Geometry helpers ---------- */

const inBox = ([x, y], [w, s, e, n]) => x >= w && x <= e && y >= s && y <= n;

function ringBox(ring) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

function area(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return Math.abs(a / 2);
}

/** Sutherland–Hodgman against the box, one edge at a time. */
function clip(ring, [w, s, e, n]) {
  const edges = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((b[0] - a[0]) * (s - a[1])) / (b[1] - a[1]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((b[0] - a[0]) * (n - a[1])) / (b[1] - a[1]), n]],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cut(prev, cur));
        out.push(cur);
      } else if (inside(prev)) {
        out.push(cut(prev, cur));
      }
    }
    if (out.length === 0) break;
  }
  return out;
}

/** Douglas–Peucker, iterative. Keeps the first and last points. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const t2 = tolerance * tolerance;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      let d2;
      if (len2 === 0) {
        d2 = (px - ax) ** 2 + (py - ay) ** 2;
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d2 = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      }
      if (d2 > worst) {
        worst = d2;
        index = i;
      }
    }
    if (worst > t2) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Integers, delta-encoded: [x0, y0, dx1, dy1, ...]. Drops repeats. */
function encode(points) {
  const out = [];
  let px = 0;
  let py = 0;
  for (const [x, y] of points) {
    const qx = Math.round(x * Q);
    const qy = Math.round(y * Q);
    if (out.length && qx === px && qy === py) continue;
    out.push(out.length ? qx - px : qx, out.length ? qy - py : qy);
    px = qx;
    py = qy;
  }
  return out;
}

/* ---------- TopoJSON ---------- */

function decodeTopology(topology) {
  const [sx, sy] = topology.transform.scale;
  const [tx, ty] = topology.transform.translate;
  return topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * sx + tx, y * sy + ty];
    });
  });
}

function stitch(arcs, indexes) {
  const ring = [];
  for (const index of indexes) {
    const arc = index < 0 ? arcs[~index].slice().reverse() : arcs[index];
    ring.push(...(ring.length ? arc.slice(1) : arc));
  }
  return ring;
}

function polygonsOf(arcs, geometry) {
  if (geometry.type === "Polygon") return [geometry.arcs.map((r) => stitch(arcs, r))];
  if (geometry.type === "MultiPolygon") return geometry.arcs.map((p) => p.map((r) => stitch(arcs, r)));
  return [];
}

/* ---------- PNG (8-bit RGB/RGBA, non-interlaced) ---------- */

function decodePng(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error("Unsupported PNG");
      colorType = data[9];
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    pos += 12 + len;
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!channels) throw new Error(`Unsupported PNG colour type ${colorType}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[y * stride + x - channels] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? out[(y - 1) * stride + x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + x] = v & 255;
    }
  }
  return { width, height, channels, data: out };
}

/* ---------- Web Mercator at the tile zoom ---------- */

const WORLD = 256 * 2 ** ZOOM;
const lonToX = (lon) => ((lon + 180) / 360) * WORLD;
const latToY = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD;
};
const xToLon = (x) => (x / WORLD) * 360 - 180;
const yToLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI;

/* ---------- Marching squares ---------- */

/**
 * Contours of `grid` (w × h) at `level`, as polylines in grid coordinates.
 * Values above the level count as inside; saddles resolve by the cell mean.
 */
function contour(grid, w, h, level) {
  // Each crossing lives on an edge: horizontal edges first, then vertical.
  const H = (i, j) => i * w + j;
  const V = (i, j) => w * h + i * w + j;
  const point = new Map();
  const links = new Map();
  const at = (i, j) => grid[i * w + j];
  const cross = (key, i1, j1, i2, j2) => {
    if (!point.has(key)) {
      const a = at(i1, j1);
      const b = at(i2, j2);
      const t = (level - a) / (b - a);
      point.set(key, [j1 + (j2 - j1) * t, i1 + (i2 - i1) * t]);
    }
    return key;
  };
  const link = (a, b) => {
    if (!links.has(a)) links.set(a, []);
    if (!links.has(b)) links.set(b, []);
    links.get(a).push(b);
    links.get(b).push(a);
  };
  for (let i = 0; i < h - 1; i++) {
    for (let j = 0; j < w - 1; j++) {
      const tl = at(i, j) > level ? 8 : 0;
      const tr = at(i, j + 1) > level ? 4 : 0;
      const br = at(i + 1, j + 1) > level ? 2 : 0;
      const bl = at(i + 1, j) > level ? 1 : 0;
      const c = tl | tr | br | bl;
      if (c === 0 || c === 15) continue;
      const top = () => cross(H(i, j), i, j, i, j + 1);
      const bottom = () => cross(H(i + 1, j), i + 1, j, i + 1, j + 1);
      const left = () => cross(V(i, j), i, j, i + 1, j);
      const right = () => cross(V(i, j + 1), i, j + 1, i + 1, j + 1);
      switch (c) {
        case 1: case 14: link(left(), bottom()); break;
        case 2: case 13: link(bottom(), right()); break;
        case 3: case 12: link(left(), right()); break;
        case 4: case 11: link(top(), right()); break;
        case 6: case 9: link(top(), bottom()); break;
        case 7: case 8: link(left(), top()); break;
        case 5: case 10: {
          const mid = (at(i, j) + at(i, j + 1) + at(i + 1, j) + at(i + 1, j + 1)) / 4 > level;
          if ((c === 5) === mid) {
            link(left(), top());
            link(bottom(), right());
          } else {
            link(left(), bottom());
            link(top(), right());
          }
          break;
        }
      }
    }
  }
  // Walk the links into chains, starting from open ends so lines come out whole.
  const used = new Set();
  const lines = [];
  const walk = (start) => {
    const chain = [start];
    used.add(start);
    let cur = start;
    for (;;) {
      const next = (links.get(cur) || []).find((k) => !used.has(k));
      if (next === undefined) break;
      used.add(next);
      chain.push(next);
      cur = next;
    }
    const closed = chain.length > 2 && (links.get(cur) || []).includes(start);
    const pts = chain.map((k) => point.get(k));
    if (closed) pts.push(pts[0]);
    return { pts, closed };
  };
  for (const [key, next] of links) if (next.length === 1 && !used.has(key)) lines.push(walk(key));
  for (const key of links.keys()) if (!used.has(key)) lines.push(walk(key));
  return lines;
}

/* ---------- Build ---------- */

await mkdir(CACHE, { recursive: true });
await mkdir(path.dirname(OUT), { recursive: true });

// Coastlines
const topology = JSON.parse(await cached(COUNTRIES_URL, "countries-10m.json"));
const arcs = decodeTopology(topology);
const home = [];
const land = [];
for (const geometry of topology.objects.countries.geometries) {
  const isHome = geometry.id === PH;
  for (const polygon of polygonsOf(arcs, geometry)) {
    for (const ring of polygon) {
      const box = ringBox(ring);
      if (box[2] < BBOX[0] || box[0] > BBOX[2] || box[3] < BBOX[1] || box[1] > BBOX[3]) continue;
      const clipped = box.every((v, i) => (i < 2 ? v >= BBOX[i] : v <= BBOX[i])) ? ring : clip(ring, BBOX);
      if (clipped.length < 4) continue;
      const simple = simplify(clipped, isHome ? 0.012 : 0.022);
      if (simple.length < 4 || area(simple) < (isHome ? 0.0004 : 0.003)) continue;
      (isHome ? home : land).push(simple);
    }
  }
}

// Elevation grid from Terrarium tiles covering the box
const x0 = Math.floor(lonToX(BBOX[0]) / 256);
const x1 = Math.floor(lonToX(BBOX[2]) / 256);
const y0 = Math.floor(latToY(BBOX[3]) / 256);
const y1 = Math.floor(latToY(BBOX[1]) / 256);
const gw = (x1 - x0 + 1) * 256;
const gh = (y1 - y0 + 1) * 256;
const raw = new Float32Array(gw * gh);
for (let ty = y0; ty <= y1; ty++) {
  for (let tx = x0; tx <= x1; tx++) {
    const png = decodePng(await cached(TILE_URL(ZOOM, tx, ty), `t${ZOOM}-${tx}-${ty}.png`));
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const p = (y * png.width + x) * png.channels;
        const metres = png.data[p] * 256 + png.data[p + 1] + png.data[p + 2] / 256 - 32768;
        raw[((ty - y0) * 256 + y) * gw + (tx - x0) * 256 + x] = metres;
      }
    }
  }
  process.stdout.write(".");
}
process.stdout.write("\n");

// A light 3×3 blur so contours read as terrain, not pixel steps.
const grid = new Float32Array(gw * gh);
for (let i = 0; i < gh; i++) {
  for (let j = 0; j < gw; j++) {
    let sum = 0;
    let n = 0;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= gh || jj >= gw) continue;
        sum += raw[ii * gw + jj];
        n++;
      }
    }
    grid[i * gw + j] = sum / n;
  }
}

// Grid coordinates to lon/lat (pixel centres).
const toLonLat = ([gx, gy]) => [xToLon(x0 * 256 + gx + 0.5), yToLat(y0 * 256 + gy + 0.5)];

// Terrain: closed rings, kept only where they sit on Philippine soil.
const padded = new Float32Array((gw + 2) * (gh + 2)).fill(-1e9);
for (let i = 0; i < gh; i++) padded.set(grid.subarray(i * gw, (i + 1) * gw), (i + 1) * (gw + 2) + 1);
const homeBoxes = home.map(ringBox);
const onHome = (p) => home.some((ring, k) => inBox(p, homeBoxes[k]) && inside(p, ring));
const relief = RELIEF.map((z) => {
  const rings = contour(padded, gw + 2, gh + 2, z)
    .filter((l) => l.closed)
    .map((l) => l.pts.map(([x, y]) => toLonLat([x - 1, y - 1])))
    .filter((ring) => onHome(ring[0]) || onHome(ring[Math.floor(ring.length / 2)]))
    .map((ring) => simplify(ring, 0.018))
    // Summits are small, so the bar for keeping a ring drops as the land rises.
    .filter((ring) => ring.length >= 4 && area(ring) > (z >= 1400 ? 0.0006 : 0.002));
  return { z, rings: rings.map(encode) };
});

// Sea floor: open lines are fine; skip the tiny ones.
const depth = DEPTH.map((z) => {
  const lines = contour(grid, gw, gh, z)
    .map((l) => simplify(l.pts.map(toLonLat), 0.03))
    .filter((pts) => {
      const [w, s, e, n] = ringBox(pts);
      return pts.length >= 4 && Math.hypot(e - w, n - s) > 0.6;
    });
  return { z, lines: lines.map(encode) };
});

const out = {
  v: 1,
  q: Q,
  bbox: BBOX,
  home: home.map(encode),
  land: land.map(encode),
  relief,
  depth,
  sources: [
    "Coastlines: Natural Earth 1:10m (public domain), via world-atlas",
    "Terrain and bathymetry: Terrain Tiles on AWS (Mapzen Terrarium)",
  ],
};
const json = JSON.stringify(out);
await writeFile(OUT, json);

const count = (rings) => rings.reduce((n, r) => n + r.length / 2, 0);
console.log(`home ${home.length} rings, ${count(out.home)} pts`);
console.log(`land ${land.length} rings, ${count(out.land)} pts`);
for (const r of relief) console.log(`relief ${r.z} m: ${r.rings.length} rings, ${count(r.rings)} pts`);
for (const d of depth) console.log(`depth ${d.z} m: ${d.lines.length} lines, ${count(d.lines)} pts`);
console.log(`wrote ${OUT}: ${(json.length / 1024).toFixed(0)} KB`);
