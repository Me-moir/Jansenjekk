"use client";

import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { prefersReducedMotion } from "@/lib/smoother";
import s from "./HomeCompare.module.css";

/** Home reports how far the base is revealed (0 to 1) as the bar moves. */
export const PROGRESS_EVENT = "home:reveal-progress";

/** How long one slide across takes, in seconds. */
const SLIDE = 1.15;
/**
 * How far the bar travels: it rests this far in from the card's right edge
 * (so the base peeks through), and scrolling takes it no closer than the
 * same distance to the left edge. Dragging can still take it to either edge.
 */
const REST = 0.025;
const MAX = 1 - REST;
/**
 * Scrolling: how many screen-heights of wheel (or finger) travel take the
 * bar all the way across, and how quickly it glides after (per second).
 */
const SCRUB = { range: 1.1, touch: 0.8, ease: 9 };

/**
 * Home's two screens as one, after Aceternity's compare slider: the hero
 * lies over the base, cut away right of a glowing bar. Scrolling (wheel,
 * swipe or keys) moves the bar across bit by bit to reveal the base, or
 * back; the bar's handle can also be dragged to compare the two.
 */
export function HomeCompare({ first, second }: { first: ReactNode; second: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const topInner = useRef<HTMLDivElement>(null);
  const beam = useRef<HTMLDivElement>(null);
  const ticks = useRef<HTMLSpanElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const sparks = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ set: (p: number) => void; slide: (to: number) => void; get: () => number } | null>(null);

  useGSAP(
    () => {
      const rootEl = root.current;
      const topEl = top.current;
      const underEl = under.current;
      const handleEl = handle.current;
      const trackEl = track.current;
      const canvas = sparks.current;
      const topInnerEl = topInner.current;
      const beamEl = beam.current;
      const ticksEl = ticks.current;
      if (!rootEl || !topEl || !topInnerEl || !underEl || !handleEl || !trackEl || !beamEl || !ticksEl || !canvas) return;
      const reduce = prefersReducedMotion();

      // p: 0 shows the hero, 1 the base. The bar sits at the card's right
      // edge at 0 and its left edge at 1.
      const state = { p: REST };
      let inset = 0;
      let cardW = 0;

      // The track lies exactly over the card.
      let rootW = 0;
      const measure = () => {
        inset = trackEl.offsetLeft;
        cardW = trackEl.clientWidth;
        rootW = rootEl.clientWidth;
        apply();
      };

      // Each frame only moves composited layers: the hero is cut by sliding
      // its frame left and its content back right by the same amount, so
      // nothing inside it restyles or repaints. State that changes rarely
      // (edges, inertness, the readout for screen readers) is written only
      // when it changes.
      let edge = "";
      let pctShown = -1;
      const apply = () => {
        const p = state.p;
        const x = inset + (1 - p) * cardW;
        const cut = rootW - x;
        topEl.style.transform = `translate3d(${(-cut).toFixed(2)}px, 0, 0)`;
        topInnerEl.style.transform = `translate3d(${cut.toFixed(2)}px, 0, 0)`;
        beamEl.style.transform = `translate3d(${(x - inset).toFixed(2)}px, 0, 0)`;
        // `translate`, not `transform`: the hover `scale` composes after `transform`
        // and would scale this offset too, flinging the handle off the cursor.
        handleEl.style.translate = `${(x - 12).toFixed(2)}px -50%`;
        const roll = `center ${(p * -320).toFixed(1)}px`;
        ticksEl.style.backgroundPosition = `${roll}, ${roll}`;

        const nextEdge = p <= REST + 0.002 ? "start" : p >= MAX - 0.002 ? "end" : "";
        if (nextEdge !== edge) {
          edge = nextEdge;
          rootEl.dataset.edge = edge;
          // The base only takes part once it's being revealed; the hero
          // steps out once it's gone.
          underEl.inert = edge === "start";
          topEl.inert = edge === "end";
        }
        // How far along its travel the bar is, 0 to 1.
        const along = Math.min(1, Math.max(0, (p - REST) / (MAX - REST)));
        const pct = Math.round(along * 100);
        if (pct !== pctShown) {
          pctShown = pct;
          handleEl.setAttribute("aria-valuenow", String(pct));
          handleEl.setAttribute("aria-valuetext", pct === 0 ? "Hero" : pct === 100 ? "Base of operations" : `${pct}% Base of operations`);
        }
        window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: along }));
        wakeSparks();
      };

      // Scrolling sets a goal the bar glides after. Keyboard jumps tween it
      // the whole way instead.
      let goal = REST;
      let sliding = false;
      let loop = 0;
      let loopAt = 0;
      const glide = (now: number) => {
        loop = 0;
        const dt = loopAt ? Math.min(0.05, (now - loopAt) / 1000) : 1 / 60;
        loopAt = now;
        state.p += (goal - state.p) * (reduce ? 1 : 1 - Math.exp(-SCRUB.ease * dt));
        if (Math.abs(goal - state.p) < 0.0005) state.p = goal;
        apply();
        if (state.p !== goal) loop = requestAnimationFrame(glide);
        else loopAt = 0;
      };
      const stopSlide = () => {
        if (!sliding) return;
        gsap.killTweensOf(state);
        sliding = false;
        goal = state.p;
      };

      const set = (p: number) => {
        stopSlide();
        cancelAnimationFrame(loop);
        loop = 0;
        goal = state.p = Math.min(1, Math.max(0, p));
        apply();
      };

      const scrub = (by: number) => {
        stopSlide();
        // Arrive at the top of the base, whatever was read last time.
        if (by > 0 && state.p <= REST + 0.002) underEl.scrollTop = 0;
        // Scrolling back stops at the resting place (unless dragged past it).
        goal = Math.min(Math.max(MAX, goal), Math.max(Math.min(REST, goal), goal + by));
        if (!loop) loop = requestAnimationFrame(glide);
      };

      const slide = (target: number) => {
        const to = Math.min(MAX, Math.max(REST, target));
        cancelAnimationFrame(loop);
        loop = 0;
        gsap.killTweensOf(state);
        goal = to;
        if (to === MAX && state.p <= REST + 0.002) underEl.scrollTop = 0;
        if (reduce) {
          state.p = to;
          apply();
          return;
        }
        sliding = true;
        gsap.to(state, {
          p: to,
          duration: SLIDE * Math.max(0.35, Math.abs(to - state.p)),
          ease: "power3.inOut",
          onUpdate: apply,
          onComplete: () => {
            sliding = false;
          },
        });
      };
      api.current = { set, slide, get: () => state.p };

      /* ---- Sparkles drift beside the bar while it's on the card ---- */
      const ctx = canvas.getContext("2d");
      const dots = Array.from({ length: 70 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.4 + Math.random() * 0.8,
        v: 0.02 + Math.random() * 0.06,
        phase: Math.random() * Math.PI * 2,
      }));
      let raf = 0;
      let last = 0;
      const draw = (t: number) => {
        raf = 0;
        if (!ctx) return;
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
        last = t;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#fff";
        for (const d of dots) {
          d.y -= d.v * dt;
          if (d.y < 0) {
            d.y += 1;
            d.x = Math.random();
          }
          ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t / 700 + d.phase));
          ctx.beginPath();
          ctx.arc(d.x * w, d.y * h, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
        if (onCard()) raf = requestAnimationFrame(draw);
        else last = 0;
      };
      const onCard = () => state.p > 0.002 && state.p < 0.998;
      function wakeSparks() {
        if (!reduce && !raf && onCard()) raf = requestAnimationFrame(draw);
      }

      /* ---- Scrolling moves the bar instead of the page ---- */
      const visible = () => rootEl.checkVisibility?.() ?? rootEl.offsetParent !== null;
      const ownsScroll = (target: EventTarget | null) =>
        target instanceof Element && !!target.closest('[role="dialog"], [data-scroll-own]');

      // On tall screens the base runs longer than the screen: once it's fully
      // revealed it scrolls on its own, and scrolling back up past its top
      // moves the bar again.
      const baseScrolls = () => underEl.scrollHeight > underEl.clientHeight + 2;
      const baseTakes = (forward: boolean) =>
        state.p >= MAX - 0.002 && goal >= MAX && baseScrolls() && (forward || underEl.scrollTop > 0);

      const onWheel = (e: WheelEvent) => {
        if (!visible() || ownsScroll(e.target) || e.ctrlKey || rootEl.hasAttribute("data-dragging")) return;
        const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
        if (!dy || baseTakes(dy > 0)) return;
        scrub(dy / (window.innerHeight * SCRUB.range));
      };

      let touchY: number | null = null;
      const onTouchStart = (e: TouchEvent) => {
        // A touch on the handle or the line drags the bar; it isn't a scroll.
        const onBar = handleEl.contains(e.target as Node) || beamEl.contains(e.target as Node);
        touchY = e.touches.length === 1 && !onBar ? e.touches[0].clientY : null;
      };
      const onTouchMove = (e: TouchEvent) => {
        if (touchY === null || e.touches.length !== 1) return;
        const y = e.touches[0].clientY;
        const dy = touchY - y; // finger up: forward
        touchY = y;
        if (!dy || baseTakes(dy > 0)) return;
        scrub(dy / (window.innerHeight * SCRUB.touch));
      };
      const onTouchEnd = () => {
        touchY = null;
      };

      const onKey = (e: globalThis.KeyboardEvent) => {
        if (!visible() || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
        const t = e.target as Element | null;
        if (t?.closest("input, textarea, select, [contenteditable], [role='slider'], [role='dialog']")) return;
        if (e.key === " " && t?.closest("a, button")) return;
        const steps: Record<string, number> = { ArrowDown: 0.1, ArrowUp: -0.1, PageDown: 0.5, PageUp: -0.5, " ": e.shiftKey ? -0.5 : 0.5 };
        const jump = e.key === "End" ? 1 : e.key === "Home" ? 0 : null;
        const step = steps[e.key];
        if (step === undefined && jump === null) return;
        e.preventDefault();
        const forward = jump !== null ? jump === 1 : step > 0;
        if (baseTakes(forward)) {
          const by = jump !== null ? (forward ? 1e6 : -1e6) : step * 1.6 * underEl.clientHeight;
          underEl.scrollBy({ top: by, behavior: reduce ? "auto" : "smooth" });
          return;
        }
        if (jump !== null) slide(jump);
        else scrub(step);
      };

      const observer = new ResizeObserver(measure);
      observer.observe(rootEl);
      measure();
      window.addEventListener("wheel", onWheel, { passive: true });
      rootEl.addEventListener("touchstart", onTouchStart, { passive: true });
      rootEl.addEventListener("touchmove", onTouchMove, { passive: true });
      rootEl.addEventListener("touchend", onTouchEnd, { passive: true });
      rootEl.addEventListener("touchcancel", onTouchEnd, { passive: true });
      window.addEventListener("keydown", onKey);

      return () => {
        observer.disconnect();
        cancelAnimationFrame(raf);
        cancelAnimationFrame(loop);
        gsap.killTweensOf(state);
        window.removeEventListener("wheel", onWheel);
        rootEl.removeEventListener("touchstart", onTouchStart);
        rootEl.removeEventListener("touchmove", onTouchMove);
        rootEl.removeEventListener("touchend", onTouchEnd);
        rootEl.removeEventListener("touchcancel", onTouchEnd);
        window.removeEventListener("keydown", onKey);
        api.current = null;
      };
    },
    { scope: root },
  );

  /* ---- Dragging the bar ---- */
  const drag = useRef<{ id: number } | null>(null);
  const fromPointer = (e: ReactPointerEvent<HTMLElement>) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || !r.width || !api.current) return;
    api.current.set(1 - (e.clientX - r.left) / r.width);
  };
  const onDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId };
    root.current?.setAttribute("data-dragging", "");
    e.preventDefault();
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.id === e.pointerId) fromPointer(e);
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    root.current?.removeAttribute("data-dragging");
  };
  const onHandleKey = (e: KeyboardEvent<HTMLElement>) => {
    const a = api.current;
    if (!a) return;
    const step = e.shiftKey ? 0.25 : 0.05;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => a.set(a.get() + step),
      ArrowRight: () => a.set(a.get() - step),
      ArrowUp: () => a.set(a.get() + step),
      ArrowDown: () => a.set(a.get() - step),
      Home: () => a.slide(0),
      End: () => a.slide(1),
      Enter: () => a.slide(a.get() < 0.5 ? 1 : 0),
      " ": () => a.slide(a.get() < 0.5 ? 1 : 0),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    move();
  };

  return (
    <div ref={root} className={s.compare} data-edge="start">
      <div ref={under} className={s.under}>
        {second}
      </div>
      <div ref={top} className={s.top}>
        <div ref={topInner} className={s.topInner}>
          {first}
        </div>
      </div>

      {/* The bar: a white line with ruler ticks, its glow and sparkles, kept to the card */}
      <div ref={track} className={s.track} aria-hidden="true">
        <div ref={beam} className={s.beam} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className={s.glow} />
          <span className={s.glowCore} />
          <span ref={ticks} className={s.ticks} />
          <span className={s.line} />
          <span className={s.cap} data-end="top" />
          <span className={s.cap} data-end="bottom" />
          <canvas ref={sparks} className={s.sparks} />
        </div>
      </div>
      <div
        ref={handle}
        className={s.handle}
        role="slider"
        tabIndex={0}
        aria-label="Reveal Base of operations"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext="Hero"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onHandleKey}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M9.5 7 4.5 12l5 5M14.5 7l5 5-5 5" />
        </svg>
      </div>
    </div>
  );
}
