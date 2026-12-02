"use client";

import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { onBootReveal } from "@/lib/boot";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { ensureSmoother, getSmoother, prefersReducedMotion, scrollToTarget } from "@/lib/smoother";
import s from "./HomeCompare.module.css";

/** Home reports how far the second screen is revealed (0 to 1) as the bar moves. */
export const PROGRESS_EVENT = "home:reveal-progress";
/**
 * And how far through the whole pinned opening the page is (0 to 1): the
 * bar's slide, then the beat the second screen holds before the page
 * scrolls on.
 */
export const PIN_EVENT = "home:pin-progress";

/**
 * How far the bar travels: it rests this far in from the card's right edge
 * (so the second screen peeks through), and goes no closer than the same
 * distance to the left edge, whether it's scrolled, dragged or moved by keys.
 */
const REST = 0.025;
const MAX = 1 - REST;
/**
 * The opening holds still while the page scrolls this many screen-heights:
 * `slide` takes the bar all the way across, then the second screen `hold`s
 * for a beat before the page carries on scrolling as usual.
 */
const PIN = { slide: 1, hold: 0.55 };
/** Over the hold, the bar rests a beat (this share of it), then glides on
    past the left edge and fades, gone just as the pin lets go. */
const EXIT = { rest: 0.3 };
/** How far past the card's left edge the bar goes, in px. */
const OUT = 64;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/**
 * The bar's entrance, in seconds from the site showing: the first time it
 * waits for the hero's copy to land; coming back to Home it simply fades in.
 */
const ENTER = { first: 1.1, again: 0.3 };
let barPlayed = false;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Home's opening two screens as one, after Aceternity's compare slider: the
 * hero lies over the second screen, cut away right of a glowing bar. The
 * opening is pinned while the page scrolls the bar across, bit by bit, to
 * reveal the second screen (or back); once it's across and has held for a
 * beat, the page scrolls on as usual into the rest of Home. The bar's
 * handle can also be dragged, which scrolls the page to match.
 */
export function HomeCompare({ first, second, secondName }: { first: ReactNode; second: ReactNode; secondName: string }) {
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const topInner = useRef<HTMLDivElement>(null);
  const beam = useRef<HTMLDivElement>(null);
  const ticks = useRef<HTMLSpanElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const sparks = useRef<HTMLCanvasElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const api = useRef<{
    /** Moves the bar to `p` (0 to 1) at once, and the page with it. */
    set: (p: number) => void;
    /** Scrolls the page so the bar glides to `p`. */
    slide: (p: number) => void;
    leave: () => void;
    get: () => number;
    drag: (on: boolean) => void;
  } | null>(null);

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
      ensureSmoother();
      const reduce = prefersReducedMotion();

      // p: 0 shows the hero, 1 the second screen. The bar sits at the card's
      // right edge at 0 and its left edge at 1.
      const state = { p: REST };
      let inset = 0;
      let cardW = 0;
      // Where the bar ends up once it has left: past the card's left edge.
      let pOut = 1;
      // The sparkles' frame loop, and whether the opening is on screen (the
      // scroll can move the bar before everything below is set up).
      let raf = 0;
      let last = 0;
      let inView = true;

      // The track lies exactly over the card.
      let rootW = 0;
      const measure = () => {
        inset = trackEl.offsetLeft;
        cardW = trackEl.clientWidth;
        pOut = cardW ? 1 + OUT / cardW : 1;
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
      let alongShown = -1;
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
          // The second screen only takes part once it's being revealed; the
          // hero steps out once it's gone.
          underEl.inert = edge === "start";
          topEl.inert = edge === "end";
        }
        // How far along its travel the bar is, 0 to 1.
        const along = clamp01((p - REST) / (MAX - REST));
        const pct = Math.round(along * 100);
        if (pct !== pctShown) {
          pctShown = pct;
          handleEl.setAttribute("aria-valuenow", String(pct));
          handleEl.setAttribute("aria-valuetext", pct === 0 ? "Hero" : pct === 100 ? secondName : `${pct}% ${secondName}`);
        }
        if (along !== alongShown) {
          alongShown = along;
          window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: along }));
        }
        wakeSparks();
      };
      const setP = (p: number) => {
        state.p = Math.min(MAX, Math.max(REST, p));
        apply();
      };

      /* ---- The bar's entrance ---- */
      // Until it starts, the bar and the scroll hint wait unseen (see the CSS).
      // The line draws out from its middle, a gleam runs down it, the caps
      // settle onto its ends, then the handle pops in and the hint rises.
      let entrance: gsap.core.Timeline | null = null;
      let pops: Animation[] = [];
      const cancelEnter = onBootReveal(() => {
        rootEl.dataset.bar = "";
        if (reduce) return;
        const q = (selector: string) => Array.from(rootEl.querySelectorAll<HTMLElement>(selector));
        const [line] = q(`.${s.line}`);
        const caps = q(`.${s.cap}`);
        const glows = q(`.${s.glow}, .${s.glowCore}, .${s.sparks}`);
        const [ticksIn] = q(`.${s.ticks}`);
        const [gleam] = q(`.${s.gleam}`);
        const hintEl = hint.current;
        const quick = barPlayed;
        const delay = quick ? ENTER.again : ENTER.first;
        const tl = gsap.timeline({
          delay,
          onComplete: () => {
            barPlayed = true;
          },
        });
        entrance = tl;
        // Use the Web Animations API so the entrance leaves inline styles alone.
        const pop = (el: HTMLElement | null, frames: Keyframe[], at: number, duration: number, easing: string) => {
          if (el) pops.push(el.animate(frames, { delay: (delay + at) * 1000, duration: duration * 1000, easing, fill: "backwards" }));
        };
        if (quick) {
          const fade = [{ opacity: 0 }, { opacity: 1 }];
          pop(handleEl, fade, 0, 0.7, "ease-out");
          pop(hintEl, fade, 0, 0.7, "ease-out");
          tl.from([line, ticksIn, ...caps, ...glows], {
            opacity: 0,
            duration: 0.7,
            ease: "power2.out",
            clearProps: "opacity",
          });
          return;
        }
        tl.fromTo(
          line,
          { scaleY: 0, opacity: 0 },
          { scaleY: 1, opacity: 1, duration: 1.5, ease: "expo.inOut", clearProps: "transform,opacity" },
          0,
        )
          .fromTo(
            gleam,
            { yPercent: -100, opacity: 1 },
            { yPercent: 700, duration: 1.6, ease: "power2.inOut" },
            0.55,
          )
          .set(gleam, { opacity: 0, clearProps: "transform" })
          .from(ticksIn, { opacity: 0, duration: 1, ease: "power1.out", clearProps: "opacity" }, 0.9)
          .from(
            caps,
            { opacity: 0, y: (i: number) => (i === 0 ? -14 : 14), duration: 0.9, ease: "expo.out", clearProps: "opacity,transform" },
            1.1,
          )
          .from(glows, { opacity: 0, duration: 1.2, ease: "power1.out", clearProps: "opacity" }, 1.2);
        pop(
          handleEl,
          [
            { opacity: 0, scale: 0.4, rotate: "-90deg" },
            { opacity: 1, scale: 1, rotate: "0deg" },
          ],
          1.35,
          0.85,
          "cubic-bezier(0.34, 1.8, 0.64, 1)",
        );
        pop(
          hintEl,
          [
            { opacity: 0, transform: "translateY(12px)", filter: "blur(6px)" },
            { opacity: 1, transform: "none", filter: "blur(0px)" },
          ],
          1.8,
          1,
          "cubic-bezier(0.16, 1, 0.3, 1)",
        );
      });

      /* ---- Sparkles drift beside the bar while it's on the card ---- */
      // Only while the opening is on screen and the page is showing: once
      // the page has scrolled on, they rest.
      const ctx = canvas.getContext("2d");
      const dots = Array.from({ length: 70 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.4 + Math.random() * 0.8,
        v: 0.02 + Math.random() * 0.06,
        phase: Math.random() * Math.PI * 2,
      }));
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
      const onCard = () => inView && document.visibilityState === "visible" && state.p > 0.002 && state.p < 0.998;
      function wakeSparks() {
        if (!reduce && !raf && onCard()) raf = requestAnimationFrame(draw);
      }
      const sight = new IntersectionObserver(([entry]) => {
        inView = entry?.isIntersecting ?? true;
        wakeSparks();
      });
      sight.observe(rootEl);
      document.addEventListener("visibilitychange", wakeSparks);

      /* ---- The page's scroll moves the bar while the opening is pinned ---- */
      // While the bar is being dragged, the bar leads and the page follows it.
      let dragging = false;
      const pin = ScrollTrigger.create({
        trigger: rootEl,
        start: "top top",
        end: () => `+=${Math.round(window.innerHeight * (PIN.slide + PIN.hold))}`,
        pin: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          window.dispatchEvent(new CustomEvent(PIN_EVENT, { detail: self.progress }));
          if (dragging) return;
          const t = self.progress * (PIN.slide + PIN.hold);
          if (t <= PIN.slide) {
            trackEl.style.removeProperty("opacity");
            setP(REST + (t / PIN.slide) * (MAX - REST));
            return;
          }
          // Then, as the second screen holds, the bar takes its leave.
          const out = easeInOut(clamp01((t - PIN.slide - PIN.hold * EXIT.rest) / (PIN.hold * (1 - EXIT.rest))));
          state.p = MAX + out * (pOut - MAX);
          const fade = clamp01((out - 0.35) / 0.65);
          if (fade > 0) trackEl.style.opacity = (1 - fade).toFixed(3);
          else trackEl.style.removeProperty("opacity");
          apply();
        },
      });
      /** Where the page has to be for the bar to sit at `p`. */
      const scrollFor = (p: number) => {
        const along = clamp01((p - REST) / (MAX - REST));
        return pin.start + (along * (pin.end - pin.start) * PIN.slide) / (PIN.slide + PIN.hold);
      };
      const set = (p: number) => {
        setP(p);
        scrollToTarget(scrollFor(state.p), false);
      };
      const slide = (p: number) => scrollToTarget(scrollFor(Math.min(MAX, Math.max(REST, p))), !reduce);
      api.current = {
        set,
        slide,
        // Let go at the far side: the page glides on through the hold, so the
        // bar rests a beat, then slips off the edge, at its own easy pace.
        leave: () => {
          const smoother = getSmoother();
          if (reduce || !smoother) {
            scrollToTarget(pin.end, !reduce);
            return;
          }
          gsap.to(smoother, { scrollTop: pin.end, duration: 1.8, ease: "power2.inOut", overwrite: "auto" });
        },
        get: () => state.p,
        drag: (on) => {
          dragging = on;
        },
      };

      const observer = new ResizeObserver(measure);
      observer.observe(rootEl);
      measure();

      return () => {
        observer.disconnect();
        sight.disconnect();
        document.removeEventListener("visibilitychange", wakeSparks);
        cancelEnter();
        entrance?.kill();
        pops.forEach((animation) => animation.cancel());
        pops = [];
        cancelAnimationFrame(raf);
        pin.kill();
        api.current = null;
      };
    },
    { scope: root, dependencies: [secondName] },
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
    api.current?.drag(true);
    root.current?.setAttribute("data-dragging", "");
    e.preventDefault();
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.id === e.pointerId) fromPointer(e);
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    api.current?.drag(false);
    root.current?.removeAttribute("data-dragging");
    // Let go at the far side, the bar carries on and takes its leave.
    if (api.current && api.current.get() >= MAX - 0.01) api.current.leave();
  };
  const onHandleKey = (e: KeyboardEvent<HTMLElement>) => {
    const a = api.current;
    if (!a) return;
    const step = e.shiftKey ? 0.25 : 0.05;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => a.slide(a.get() + step),
      ArrowRight: () => a.slide(a.get() - step),
      ArrowUp: () => a.slide(a.get() + step),
      ArrowDown: () => a.slide(a.get() - step),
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
          <span className={s.gleam} />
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
        aria-label={`Reveal ${secondName}`}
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
      </div>

      {/* A hint, bottom right, that scrolling moves on to the second screen;
          it steps away once the bar has left its resting place */}
      <div ref={hint} className={s.hint}>
        <span className={s.mouse} aria-hidden="true">
          <span className={s.wheel} />
        </span>
        <span className={s.hintText}>
          <span className={s.hintPointer}>Scroll down</span>
          <span className={s.hintTouch}>Swipe up</span>
        </span>
      </div>
    </div>
  );
}
