"use client";

import { useEffect, useRef } from "react";
import { givenNames } from "@/content/site";
import { BOOT_SEEN_KEY, revealBoot } from "@/lib/boot";
import { prefersReducedMotion, setScrollLocked } from "@/lib/smoother";
import { startFlare, type Flare } from "./flare";
import s from "./BootScreen.module.css";

/** Once the light has gone, the site fades up out of the dark, unhurried. */
const FADE: KeyframeAnimationOptions = {
  duration: 1100,
  easing: "cubic-bezier(0.6, 0, 0.3, 1)",
  fill: "forwards",
};
/** The grid goes out with the light, so the screen ends all black. */
const DIM: Pick<KeyframeAnimationOptions, "easing" | "fill"> = {
  easing: "cubic-bezier(0.45, 0, 0.55, 1)",
  fill: "forwards",
};
/** A beat of all black after the light has gone, before the site appears. */
const HOLD_MS = 350;
/** The longest the dark waits for the page to finish loading. */
const LOAD_GRACE_MS = 1200;

/** What the counter says it's doing, by how far along it is */
const STAGES = [
  { from: 0, word: "Building..." },
  { from: 25, word: "Unraveling..." },
  { from: 50, word: "Vivid dreaming..." },
  { from: 75, word: "Awakening..." },
] as const;
const stageAt = (percent: number) => STAGES.findLast((stage) => percent >= stage.from)?.word ?? STAGES[0].word;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * The boot screen: in the dark, over a faint round grid, a light passes
 * slowly through the name like a flare, finding the capitals' fine lines,
 * which run out partway as the Next.js mark's do, and scattering rays from
 * them through the dark and over the grid. It glides out past the last
 * letter and goes out with the grid, all black for a beat, and the site
 * fades up.
 *
 * The dark, the grid and the name are CSS, there from the first paint. The
 * light is a shader on a canvas laid over them (see ./flare), started here
 * and run off the page's thread where the browser allows, so it keeps its
 * pace while the page hydrates. This component dims the grid as the light
 * leaves, and waits for it to go and for the page to load before opening
 * onto the site. It can't be skipped. Without WebGL2 there is no
 * light, and the screen just opens.
 */
export function BootScreen() {
  const root = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const stageRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current;
    const name = nameRef.current;
    const field = fieldRef.current;
    const grid = gridRef.current;
    const html = document.documentElement;
    if (!el || !name || !field || !grid || html.dataset.boot !== "show") return;

    html.dataset.boot = "run";
    setScrollLocked(true);
    const listeners = new AbortController();
    const motion: Animation[] = [];
    let flare: Flare | undefined;
    let exiting = false;
    let disposed = false;

    // A canvas of its own each time: a canvas handed to a worker can't be
    // handed over again.
    const canvas = document.createElement("canvas");
    canvas.className = s.flare;
    el.append(canvas);

    function finish() {
      html.dataset.boot = "done";
      setScrollLocked(false);
      flare?.dispose();
    }

    /** Fades the screen out, once; the site's entrances begin under it. */
    function exit(options: KeyframeAnimationOptions) {
      if (disposed || exiting || !el) return;
      exiting = true;
      try {
        sessionStorage.setItem(BOOT_SEEN_KEY, "1");
      } catch {
        // The intro can still finish when storage is unavailable.
      }
      revealBoot();
      if (prefersReducedMotion()) {
        finish();
        return;
      }
      const fade = el.animate([{ opacity: 1 }, { opacity: 0 }], options);
      motion.push(fade);
      fade.finished.then(finish, () => {});
    }

    /** With reduced motion there is no intro: the site opens straight away. */
    const open = () => exit({ duration: 220, easing: "ease-out", fill: "forwards" });

    if (prefersReducedMotion()) {
      open();
    } else {
      const loaded =
        document.readyState === "complete"
          ? Promise.resolve()
          : new Promise<void>((resolve) =>
              window.addEventListener("load", () => resolve(), { once: true, signal: listeners.signal }),
            );
      const fadeOut = () => exit(FADE);
      const dim = (seconds: number) => {
        motion.push(field.animate([{ opacity: 1 }, { opacity: 0 }], { ...DIM, duration: seconds * 1000 }));
      };
      // The counter follows the intro, a whole percent at a time
      const progress = (share: number) => {
        const percent = Math.round(share * 100);
        if (countRef.current) countRef.current.textContent = `${percent}%`;
        if (stageRef.current) stageRef.current.textContent = stageAt(percent);
      };
      startFlare(canvas, { root: el, name, field, grid }, { leaving: dim, progress })
        .then((started) => {
          if (disposed || exiting) {
            started.dispose();
            return;
          }
          flare = started;
          return started.done;
        })
        .then(() => document.fonts?.ready)
        .then(() => Promise.race([Promise.all([loaded, wait(HOLD_MS)]), wait(LOAD_GRACE_MS)]))
        .then(fadeOut, fadeOut);
    }

    return () => {
      disposed = true;
      listeners.abort();
      motion.forEach((animation) => animation.cancel());
      flare?.dispose();
      canvas.remove();
      if (html.dataset.boot === "run") {
        html.dataset.boot = "show";
        setScrollLocked(false);
      }
    };
  }, []);

  return (
    <div ref={root} className={s.boot} data-boot-screen="" aria-hidden="true">
      {/* The grid the light falls on */}
      <div ref={fieldRef} className={s.field}>
        <div ref={gridRef} className={s.grid} />
      </div>
      <span ref={nameRef} className={s.name}>
        {givenNames}
      </span>
      {/* How far through the intro it is */}
      <span className={s.count}>
        <span ref={stageRef}>{STAGES[0].word}</span>
        <span ref={countRef} className={s.percent}>
          0%
        </span>
      </span>
    </div>
  );
}
