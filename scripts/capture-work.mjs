#!/usr/bin/env node
/**
 * Captures the pages listed for each project in src/content/projects.ts so
 * the Work windows can show them: full-page screenshots (desktop and phone
 * layouts) cut into WebP tiles, plus where every internal link sits so the
 * preview can follow them.
 *
 *   npm run capture            # every project
 *   npm run capture comelec    # just one
 *
 * Needs Google Chrome installed (it drives your local Chrome, headless).
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { projects } from "../src/content/projects.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_DIR = path.join(ROOT, "public", "work");
const MANIFEST = path.join(ROOT, "src", "content", "captures.json");

const VARIANTS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
/** Height of each screenshot pass, in CSS pixels. */
const SEGMENT = 3000;
/** Height of each image tile, in device pixels. */
const TILE = 2000;
/** Empty stretches taller than this (scroll-driven sections leave them) are shortened. */
const QUIET_RUN = 480;
const QUIET_KEEP = 160;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pageId = (p) => (p === "/" ? "home" : p.replace(/^\/|\/$/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase());

async function prepare(page) {
  // Wait out page loaders and intro animations.
  await page
    .waitForFunction(
      () =>
        Array.from(document.querySelectorAll('[class*="loader" i], [aria-busy="true"]')).every((el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05 || r.width * r.height < 100;
        }),
      null,
      { timeout: 15000 },
    )
    .catch(() => {});
  await wait(3000);

  const isNotusRegalia = new URL(page.url()).hostname === "www.notusregalia.tech";
  if (isNotusRegalia) {
    const cookies = page.getByRole("button", { name: "Essential Only", exact: true });
    await cookies.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    if (await cookies.isVisible()) {
      await cookies.click({ timeout: 5000 });
      await cookies.waitFor({ state: "hidden", timeout: 5000 });
    }
  }

  for (const name of [/^got it$/i, /^accept( all)?$/i, /^okay$/i]) {
    const button = page.getByRole("button", { name });
    if (await button.count()) {
      await button.first().click({ timeout: 2000 }).catch(() => {});
      await wait(600);
    }
  }

  // The Notus Regalia guide can open after the cookie banner is dismissed.
  if (isNotusRegalia) {
    const guide = page.getByText("Your guide, everywhere", { exact: true });
    await guide.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
    if (await guide.isVisible()) {
      await page.getByRole("button", { name: "Skip", exact: true }).click({ timeout: 5000 });
      await guide.waitFor({ state: "hidden", timeout: 5000 });
    }
  }

  // Walk down the page so lazy images load and scroll reveals play.
  const step = Math.round(page.viewportSize().height * 0.6);
  let y = 0;
  let height = await page.evaluate(() => document.documentElement.scrollHeight);
  while (y < height) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await wait(180);
    y += step;
    height = await page.evaluate(() => document.documentElement.scrollHeight);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(2000);
}

function collectLinks(visible) {
  const seen = new Set();
  const out = [];
  for (const a of document.querySelectorAll("a[href]")) {
    const r = a.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) continue;
    if (visible && (r.top < visible.top || r.bottom > visible.bottom)) continue;
    if (!a.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    let url;
    try {
      url = new URL(a.href, location.href);
    } catch {
      continue;
    }
    if (url.origin !== location.origin) continue;
    const box = [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round);
    const key = box.join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    const label = (a.getAttribute("aria-label") || a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
    out.push([...box, url.pathname + url.search, label]);
  }
  return out;
}

/** Marks rows that are background only (allowing for the odd star or speck). */
function quietRows(raw, width, height, channels) {
  const quiet = new Uint8Array(height);
  const samples = Math.ceil(width / 2);
  for (let y = 0; y < height; y++) {
    const row = y * width * channels;
    let sum = 0;
    for (let x = 0; x < width; x += 2) {
      const i = row + x * channels;
      sum += raw[i] * 0.3 + raw[i + 1] * 0.59 + raw[i + 2] * 0.11;
    }
    const mean = sum / samples;
    let busy = 0;
    for (let x = 0; x < width; x += 2) {
      const i = row + x * channels;
      if (Math.abs(raw[i] * 0.3 + raw[i + 1] * 0.59 + raw[i + 2] * 0.11 - mean) > 26) busy++;
    }
    quiet[y] = busy / samples < 0.004 ? 1 : 0;
  }
  return quiet;
}

/** Rows to keep, as [start, end) ranges in device pixels. */
function keptRanges(quiet, dpr) {
  const run = QUIET_RUN * dpr;
  const half = Math.round((QUIET_KEEP * dpr) / 2);
  const keep = [];
  let start = 0;
  let y = 0;
  while (y < quiet.length) {
    if (!quiet[y]) {
      y++;
      continue;
    }
    let end = y;
    while (end < quiet.length && quiet[end]) end++;
    if (end - y >= run) {
      keep.push([start, y + half]);
      start = end - half;
    }
    y = end;
  }
  keep.push([start, quiet.length]);
  return keep;
}

async function captureVariant(browser, project, entry, variant) {
  const config = VARIANTS[variant];
  const captureViewport = project.captureViewport === variant;
  const context = await browser.newContext({ ...config, reducedMotion: "no-preference" });
  const page = await context.newPage();
  const url = project.url + entry.path;
  const waitUntil = project.captureViewport ? "domcontentloaded" : "networkidle";
  await page.goto(url, { waitUntil, timeout: 60000 }).catch(() => {});
  await prepare(page);

  const title = await page.title();
  const links = captureViewport ? [] : await page.evaluate(collectLinks);
  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.scrollHeight,
  }));
  const dpr = config.deviceScaleFactor;
  const segment = captureViewport ? config.viewport.height : SEGMENT;

  // Screenshot in passes and stitch them into one raw image.
  const parts = [];
  for (let y = 0; y < height; y += segment) {
    const h = Math.min(segment, height - y);
    let top = y;
    if (captureViewport) {
      await page.evaluate((position) => window.scrollTo({ top: position, behavior: "instant" }), y);
      await wait(750);
      const scrollTop = await page.evaluate(() => window.scrollY);
      top = y - scrollTop;
      links.push(...(await page.evaluate(collectLinks, { top, bottom: top + h })));
    }
    const png = await page.screenshot({
      fullPage: !captureViewport,
      clip: { x: 0, y: top, width, height: h },
      animations: captureViewport ? "allow" : "disabled",
    });
    parts.push(await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
  }
  await context.close();

  const W = parts[0].info.width;
  const channels = parts[0].info.channels;
  const raw = Buffer.concat(parts.map((p) => p.data));
  const H = raw.length / (W * channels);

  const ranges = keptRanges(quietRows(raw, W, H, channels), dpr);
  const keptHeight = ranges.reduce((sum, [a, b]) => sum + (b - a), 0);
  const out = Buffer.alloc(keptHeight * W * channels);
  let cursor = 0;
  for (const [a, b] of ranges) {
    raw.copy(out, cursor, a * W * channels, b * W * channels);
    cursor += (b - a) * W * channels;
  }

  // Map an original y (CSS px) to its place after the quiet stretches were removed.
  const mapY = (yCss) => {
    const yDev = yCss * dpr;
    let removed = 0;
    let prevEnd = 0;
    for (const [a, b] of ranges) {
      removed += a - prevEnd;
      if (yDev < b) return (Math.max(yDev, a) - removed) / dpr;
      prevEnd = b;
    }
    return (yDev - removed) / dpr;
  };
  const mappedLinks = links
    .map(([x, y, w, h, href, label]) => {
      const top = mapY(y);
      const bottom = mapY(y + h);
      if (bottom - top < h * 0.6) return null;
      return [x, Math.round(top), w, Math.round(bottom - top), href, label];
    })
    .filter(Boolean);

  // Cut into tiles.
  const dir = path.join(PUBLIC_DIR, project.slug);
  const id = pageId(entry.path);
  const tiles = [];
  for (let y = 0, n = 0; y < keptHeight; y += TILE, n++) {
    const th = Math.min(TILE, keptHeight - y);
    const file = `${id}-${variant}-${n}.webp`;
    await sharp(out.subarray(y * W * channels, (y + th) * W * channels), { raw: { width: W, height: th, channels } })
      .webp({ quality: variant === "mobile" ? 66 : 72, effort: 5 })
      .toFile(path.join(dir, file));
    tiles.push({ src: `/work/${project.slug}/${file}`, h: Math.round((th / dpr) * 100) / 100 });
  }

  const cssHeight = keptHeight / dpr;
  console.log(
    `  ${variant.padEnd(7)} ${entry.path.padEnd(38)} ${width}×${Math.round(cssHeight)} (was ${height}), ${tiles.length} tiles, ${mappedLinks.length} links`,
  );
  return { title, w: width, h: Math.round(cssHeight), dpr, tiles, links: mappedLinks };
}

async function main() {
  const only = process.argv.slice(2);
  const targets = projects.filter((p) => only.length === 0 || only.includes(p.slug));
  if (targets.length === 0) {
    console.error(`No project matches ${only.join(", ")}.`);
    process.exit(1);
  }

  let manifest = { capturedAt: "", projects: {} };
  try {
    manifest = JSON.parse(await readFile(MANIFEST, "utf8"));
  } catch {
    /* first run */
  }

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const project of targets) {
      console.log(`${project.name} (${project.url})`);
      const dir = path.join(PUBLIC_DIR, project.slug);
      await rm(dir, { recursive: true, force: true });
      await mkdir(dir, { recursive: true });
      const pages = [];
      for (const entry of project.pages) {
        const desktop = await captureVariant(browser, project, entry, "desktop");
        const mobile = await captureVariant(browser, project, entry, "mobile");
        pages.push({
          path: entry.path,
          label: entry.label,
          title: desktop.title,
          desktop: { w: desktop.w, h: desktop.h, tiles: desktop.tiles, links: desktop.links },
          mobile: { w: mobile.w, h: mobile.h, tiles: mobile.tiles, links: mobile.links },
        });
      }
      manifest.projects[project.slug] = { origin: project.url, pages };
    }
  } finally {
    await browser.close();
  }

  manifest.capturedAt = new Date().toISOString().slice(0, 10);
  await writeFile(MANIFEST, JSON.stringify(manifest) + "\n");
  console.log(`Wrote ${path.relative(ROOT, MANIFEST)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
