"use client";

import { useEffect, useRef } from "react";
import { givenNames } from "@/content/site";
import { BOOT_SEEN_KEY, revealBoot } from "@/lib/boot";
import { prefersReducedMotion, setScrollLocked } from "@/lib/smoother";
import { startFlare, type Flare } from "./flare";
import s from "./BootScreen.module.css";

/** Once the light has passed, the site fades up out of the dark. */
const FADE: KeyframeAnimationOptions = {
  duration: 800,
  easing: "cubic-bezier(0.65, 0, 0.35, 1)",
  fill: "forwards",
};
/** The grid goes out with the light, so the screen ends all black. */
const DIM: Pick<KeyframeAnimationOptions, "easing" | "fill"> = {
  easing: "cubic-bezier(0.45, 0, 0.55, 1)",
  fill: "forwards",
};
/** A beat of darkness after the light has gone, before the site appears. */
const HOLD_MS = 120;
/** The longest the dark waits for the page to finish loading. */
const LOAD_GRACE_MS = 1200;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * The boot screen: in the dark, the given names stand unseen in the middle
 * of the screen over a faint round grid, and a light passes through them
 * like a flare, catching the letters' fine lines and scattering rays from
 * them through the dark and over the grid. It glides out past the last
 * letter and goes out with the grid, all black, and the site fades up.
 *
 * The dark, the grid and the name are CSS, there from the first paint. The
 * light is a shader on a canvas laid over them (see ./flare), started here
 * and run off the page's thread where the browser allows, so it keeps its
 * pace while the page hydrates. This component dims the grid as the light
 * leaves, and waits for it to go and for the page to load before opening
 * onto the site; a click or a key skips it. Without WebGL2 there is no
 * light, and the screen just opens.
 */
export function BootScreen() {
  const root = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);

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

    const skip = () => exit({ duration: 220, easing: "ease-out", fill: "forwards" });

    function onKey(event: KeyboardEvent) {
      if (exiting) return;
      if (event.key === "Tab") {
        skip();
      } else if (["Escape", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        skip();
      }
    }

    if (prefersReducedMotion()) {
      skip();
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
      startFlare(canvas, { root: el, name, field, grid }, { leaving: dim })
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

    el.addEventListener("pointerdown", skip, { signal: listeners.signal });
    window.addEventListener("keydown", onKey, { signal: listeners.signal });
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
    </div>
  );
}
