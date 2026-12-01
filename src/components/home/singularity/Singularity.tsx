"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { onBootReveal } from "@/lib/boot";
import { cx } from "@/lib/hooks";
import { prefersReducedMotion } from "@/lib/smoother";
import { PROGRESS_EVENT } from "../HomeCompare";
import { startSingularity, type Camera, type Command, type Engine, type View } from "./index";
import s from "./Singularity.module.css";

/** What the hero does with its black hole */
export type SingularityHandle = {
  /** Brings it up: the stars, then the disk lit from its inner edge out
      (quick: just a fade, for a second visit) */
  readonly ignite: (quick: boolean) => void;
  /** The pointer across the window, -1 to 1, which turns the scene a touch */
  readonly turn: (x: number) => void;
  /** The pointer's lens, in px from the canvas's top left */
  readonly lens: (x: number, y: number, on: boolean) => void;
};

/** About this many pixels are traced and shaded, however large the screen */
const PIXELS = 2_000_000;
/** …at up to this many per CSS pixel (small screens get a sharper ring) */
const MAX_SCALE = 1.5;
/** The pointer turns the scene this far at most, as the reference does */
const YAW = 0.15;
/** The lens's Einstein radius, in CSS px */
const LENS = 30;
/** Resizes settle for this long before the hole is baked again */
const SETTLE_MS = 160;

/**
 * How the hole is framed for the canvas's shape. Wide: as the reference
 * frames it, high on the right with its disk sweeping down to the left,
 * kept the same distance in from the right edge (in screen heights). On
 * screens narrower than 16:10 it draws back a little and further out, so
 * the copy keeps its room. Tall: whole, above the copy, tilted, sized to
 * the width.
 */
export function frameFor(width: number, height: number): Camera {
  const aspect = width / Math.max(height, 1);
  const base = { pitch: 0.16, distance: 13.5, diskOuter: 9 };
  if (aspect >= 1.05) {
    const narrow = 1 - Math.min(Math.max((aspect - 1.05) / (1.6 - 1.05), 0), 1);
    return {
      ...base,
      centerX: 1 - (0.32 - 0.08 * narrow) / aspect,
      centerY: 0.3 + 0.04 * narrow,
      roll: -0.27,
      fov: 3 * (1 - 0.22 * narrow),
    };
  }
  return { ...base, centerX: 0, centerY: 0.42, roll: -0.2, fov: Math.min(3, Math.max(1.1, 2.7 * aspect)) };
}

function viewOf(host: HTMLElement): View {
  const width = Math.max(1, host.clientWidth);
  const height = Math.max(1, host.clientHeight);
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(Math.max(Math.sqrt(PIXELS / (width * height)), 0.5), MAX_SCALE, Math.max(dpr, 1));
  const wide = width / height >= 1.05;
  return { width, height, scale, dpr, camera: frameFor(width, height), yaw: wide ? YAW : 0, lens: LENS };
}

/**
 * The hero's sky: a black hole ray-traced live on the GPU (see ./renderer),
 * drawn off the page's thread where the browser allows. It holds off while
 * the boot screen plays, so the boot's own light never shares the GPU with
 * it, then bakes, and waits to be lit. It rests while it's out of sight
 * (scrolled away, a hidden tab, or the base of operations slid over it).
 * Without WebGL2 a still of it stands in.
 */
export function Singularity({ ref, className }: { ref?: Ref<SingularityHandle>; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  // What was asked before the engine was up, sent the moment it is
  const pending = useRef<{ ignite?: boolean; turn?: number; lens?: Command }>({});
  const [state, setState] = useState<"dark" | "live" | "still">("dark");

  useImperativeHandle(
    ref,
    () => {
      const send = (command: Command) => {
        if (engine.current) engine.current.send(command);
        else if (command.type === "ignite") pending.current.ignite ??= command.quick;
        else if (command.type === "pointer") pending.current.turn = command.x;
        else if (command.type === "lens") pending.current.lens = command;
      };
      return {
        ignite: (quick) => send({ type: "ignite", quick }),
        turn: (x) => send({ type: "pointer", x }),
        lens: (x, y, on) => send({ type: "lens", x, y, on }),
      };
    },
    [],
  );

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let started: Engine | null = null;
    let settle = 0;
    let seen = true;
    let covered = false;

    // A canvas of its own each time: one handed to a worker can't be handed over again.
    const canvas = document.createElement("canvas");
    canvas.className = s.canvas;
    el.append(canvas);

    const run = () => started?.send({ type: "running", on: seen && covered === false && !document.hidden });

    const begin = () => {
      if (disposed) return;
      startSingularity(
        canvas,
        { view: viewOf(el), still: prefersReducedMotion() },
        {
          ready: () => {
            if (!disposed) setState("live");
          },
          error: (message) => {
            if (disposed) return;
            console.warn(`Black hole: ${message}`);
            setState("still");
          },
        },
      ).then(
        (engineNow) => {
          if (disposed) {
            engineNow.dispose();
            return;
          }
          started = engineNow;
          engine.current = engineNow;
          const { ignite, turn, lens } = pending.current;
          pending.current = {};
          if (turn !== undefined) engineNow.send({ type: "pointer", x: turn });
          if (lens) engineNow.send(lens);
          if (ignite !== undefined) engineNow.send({ type: "ignite", quick: ignite });
          run();
        },
        () => {
          if (!disposed) setState("still");
        },
      );
    };
    const cancelReveal = onBootReveal(begin);

    const resize = new ResizeObserver(() => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => started?.send({ type: "view", view: viewOf(el) }), SETTLE_MS);
    });
    resize.observe(el);
    const visible = new IntersectionObserver(([entry]) => {
      seen = entry?.isIntersecting ?? seen;
      run();
    });
    visible.observe(el);
    const onVisibility = () => run();
    document.addEventListener("visibilitychange", onVisibility);
    // Fully under the base of operations, it rests.
    const onProgress = (event: Event) => {
      const next = (event as CustomEvent<number>).detail >= 0.999;
      if (next === covered) return;
      covered = next;
      run();
    };
    window.addEventListener(PROGRESS_EVENT, onProgress);

    return () => {
      disposed = true;
      cancelReveal();
      window.clearTimeout(settle);
      resize.disconnect();
      visible.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(PROGRESS_EVENT, onProgress);
      started?.dispose();
      engine.current = null;
      canvas.remove();
    };
  }, []);

  return <div ref={host} className={cx(s.sky, className)} data-state={state} aria-hidden="true" />;
}
