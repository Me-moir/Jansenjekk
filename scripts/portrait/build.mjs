#!/usr/bin/env node
/**
 * Builds the Home hero's portrait from a photo of you: writes the cutout and
 * its line art to public/hero/ and their size and head position to
 * src/content/portrait.json, which the hero reads.
 *
 *   npm run portrait                  uses scripts/portrait/source.png
 *   npm run portrait -- path/to.jpg   uses another photo
 *
 * 1. mask.swift lifts you out of the photo with macOS's Vision framework
 *    (the same model as "Copy Subject" in Photos).
 * 2. process.py erases anything config.json lists (the stool seat), cleans
 *    the edges so the cutout sits on any backdrop, converts it to black and
 *    white, traces the line art and finds the head.
 * 3. This script encodes both as WebP, named by their content so a new
 *    portrait is never served from a stale cache.
 *
 * Needs macOS 14 or later with the Xcode command line tools (for swiftc),
 * and Python 3 with numpy, scipy, scikit-image and Pillow. The compiled mask
 * tool and the intermediate files are kept in node_modules/.cache/portrait.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const HERE = path.join("scripts", "portrait");
const CACHE = path.join("node_modules", ".cache", "portrait");
const OUT = path.join("public", "hero");
const MANIFEST = path.join("src", "content", "portrait.json");
const photo = process.argv[2] ?? path.join(HERE, "source.png");

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`\n${command} failed${result.error ? `: ${result.error.message}` : ""}.`);
    process.exit(1);
  }
}

if (process.platform !== "darwin") {
  console.error("npm run portrait needs macOS: the cutout uses the Vision framework.");
  process.exit(1);
}
if (!existsSync(photo)) {
  console.error(`No photo at ${photo}.`);
  process.exit(1);
}
await mkdir(CACHE, { recursive: true });
await mkdir(OUT, { recursive: true });

// 1. The mask tool, compiled once (again whenever its source changes).
const tool = path.join(CACHE, "mask");
const source = path.join(HERE, "mask.swift");
if (!existsSync(tool) || (await stat(tool)).mtimeMs < (await stat(source)).mtimeMs) {
  console.log("Compiling the mask tool…");
  run("swiftc", ["-O", source, "-o", tool]);
}
console.log(`Lifting the subject out of ${photo}…`);
const mask = path.join(CACHE, "mask.png");
run(tool, [photo, mask]);

// 2. Cutout, line art and head position.
console.log("Cleaning the edges and tracing the line art…");
run("python3", ["-I", path.join(HERE, "process.py"), photo, mask, path.join(HERE, "config.json"), CACHE]);

// 3. WebP, named by content.
const encode = async (input, options, stem) => {
  const buffer = await sharp(input).webp(options).toBuffer();
  const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 8);
  const name = `${stem}-${hash}.webp`;
  await writeFile(path.join(OUT, name), buffer);
  console.log(`  public/hero/${name}  ${(buffer.length / 1024).toFixed(0)} KB`);
  return name;
};
const photoName = await encode(path.join(CACHE, "subject.png"), { quality: 90, alphaQuality: 100, effort: 6 }, "portrait");
const linesName = await encode(path.join(CACHE, "lines.png"), { lossless: true, effort: 6 }, "portrait-lines");

// Clear out earlier builds.
for (const file of await readdir(OUT)) {
  if (/^portrait(-lines)?-[0-9a-f]{8}\.webp$/.test(file) && file !== photoName && file !== linesName) {
    await rm(path.join(OUT, file));
  }
}

const meta = JSON.parse(await readFile(path.join(CACHE, "meta.json"), "utf8"));
const manifest = { src: `/hero/${photoName}`, lines: `/hero/${linesName}`, ...meta };
await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Wrote ${MANIFEST}.`);
