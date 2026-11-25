"use client";

import { useEffect, useRef } from "react";
import { site } from "@/content/site";
import { BOOT_SEEN_KEY, revealBoot } from "@/lib/boot";
import { gsap } from "@/lib/gsap";
import { formatCoordinates, formatDtg } from "@/lib/hud";
import { MODE_LABELS, THEMES } from "@/lib/prefs";
import { prefersReducedMotion, setScrollLocked } from "@/lib/smoother";
import { RippleGrid } from "../work/RippleGrid";
import s from "./BootScreen.module.css";

type StepId = "clock" | "position" | "theme" | "type" | "interface";

/**
 * The boot log, in order. Every line waits for something real and then
 * reports it; each finished check also lands as a contact on the scope.
 */
const STEPS: { id: StepId; label: string; bearing: number; range: number }[] = [
  { id: "clock", label: "Clock", bearing: 34, range: 0.64 },
  { id: "position", label: "Position", bearing: 116, range: 0.42 },
  { id: "theme", label: "Theme", bearing: 204, range: 0.74 },
  { id: "type", label: "Typefaces", bearing: 258, range: 0.5 },
  { id: "interface", label: "Interface", bearing: 322, range: 0.3 },
];

/** Scope geometry, in viewBox units around a centre of 0,0. */
const R = 190;
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const BEARINGS = [0, 90, 180, 270];
const RINGS = [R * 0.25, R * 0.5, R * 0.75];
const GAP = 56;
const COORDS = formatCoordinates(site.coordinates);

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const within = (promise: Promise<unknown>, ms: number) => Promise.race([promise.then(() => undefined), wait(ms)]);

/** Seconds from navigation to the load event, as the browser measured it. */
function loadSeconds() {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const ms = nav && nav.loadEventStart > 0 ? nav.loadEventStart : performance.now();
  return (ms / 1000).toFixed(2);
}

function reading(id: StepId): string {
  const root = document.documentElement;
  switch (id) {
    case "clock":
      return formatDtg(Date.now(), site.timeZone, site.zoneLetter);
    case "position":
      return COORDS;
    case "theme": {
      const theme = THEMES.find((t) => t.id === root.dataset.theme) ?? THEMES[0];
      return `${theme.label}, ${MODE_LABELS[root.dataset.mode === "dark" ? "dark" : "light"].toLowerCase()}`;
    }
    case "type":
      return "Geist, Geist Mono";
    case "interface":
      return `Loaded in ${loadSeconds()} s`;
  }
}

function ready(id: StepId): Promise<void> {
  if (id === "type") return within(document.fonts?.ready ?? Promise.resolve(), 3000);
  if (id === "interface") {
    if (document.readyState === "complete") return Promise.resolve();
    return within(new Promise<void>((resolve) => window.addEventListener("load", () => resolve(), { once: true })), 6000);
  }
  return Promise.resolve();
}

/**
 * The first thing the site shows, once per tab: a scope acquiring the
 * page while a boot log checks the clock, position, theme, typefaces and
 * load. Once everything reports in, the reticle locks and the view zooms
 * through the scope onto the site. Click, tap or press Escape to skip.
 */
export function BootScreen() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    if (!el || html.dataset.boot !== "show") return;
    const scope = el.querySelector<HTMLElement>("[data-scope]");
    const sweep = el.querySelector<HTMLElement>("[data-sweep]");
    const pct = el.querySelector<HTMLElement>("[data-pct]");
    const bar = el.querySelector<HTMLElement>("[data-bar]");
    if (!scope || !sweep || !pct || !bar) return;

    html.dataset.boot = "run";
    setScrollLocked(true);
    const reduce = prefersReducedMotion();
    const ctx = gsap.context(() => {}, el);
    const progress = { v: 0 };
    let cancelled = false;
    let exiting = false;
    let finished = false;

    const drawProgress = () => {
      pct.textContent = String(Math.round(progress.v * 100)).padStart(3, "0");
      bar.style.transform = `scaleX(${progress.v})`;
    };

    const finish = () => {
      finished = true;
      html.dataset.boot = "done";
      setScrollLocked(false);
    };

    const markSeen = () => {
      try {
        sessionStorage.setItem(BOOT_SEEN_KEY, "1");
      } catch {
        /* storage can be unavailable in private windows */
      }
    };

    /* ---- Lock on, then zoom through the scope onto the site ---- */
    const exit = () => {
      if (exiting || cancelled) return;
      exiting = true;
      markSeen();
      if (reduce) {
        revealBoot();
        finish();
        return;
      }
      ctx.add(() => {
        el.dataset.phase = "lock";
        const rect = scope.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        // Inner edge of the bezel, in screen px.
        const rim = (rect.width / 2) * (R / 200) * 0.985;
        const far = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
        el.style.setProperty("--hx", `${cx}px`);
        el.style.setProperty("--hy", `${cy}px`);
        const zoom = { scale: 1, hole: 0 };
        // The hole always matches the bezel, so the rim reads as the edge of the lens.
        const apply = () => {
          scope.style.transform = `scale(${zoom.scale})`;
          el.style.setProperty("--hole", `${zoom.hole * zoom.scale}px`);
        };
        gsap
          .timeline({ onComplete: finish })
          .to(sweep, { opacity: 0, duration: 0.25, ease: "power1.out" }, 0)
          .fromTo(
            "[data-bracket]",
            { opacity: 0, scale: 1.9, transformOrigin: "50% 50%" },
            { opacity: 1, scale: 1, duration: 0.42, ease: "expo.out", stagger: 0.035 },
            0,
          )
          .call(
            () => {
              el.dataset.phase = "open";
              revealBoot();
            },
            [],
            0.5,
          )
          .to(zoom, { hole: rim, duration: 0.42, ease: "power2.out", onUpdate: apply }, 0.5)
          .to("[data-fade]", { opacity: 0, duration: 0.3, ease: "power1.out" }, 0.5)
          .to(zoom, { scale: (far / rim) * 1.06, duration: 0.95, ease: "power3.in", onUpdate: apply }, 0.7);
      });
    };

    /* ---- Run the checks in order; each waits for the real thing ---- */
    const run = async () => {
      await wait(reduce ? 0 : 450);
      for (const [i, step] of STEPS.entries()) {
        if (cancelled || exiting) return;
        const line = el.querySelector<HTMLElement>(`[data-step="${step.id}"]`);
        if (line) line.dataset.state = "active";
        await Promise.all([ready(step.id), wait(reduce ? 40 : 300)]);
        if (cancelled || exiting) return;
        const value = line?.querySelector<HTMLElement>("[data-value]");
        if (value) value.textContent = reading(step.id);
        if (line) line.dataset.state = "done";
        ctx.add(() => {
          const target = (i + 1) / STEPS.length;
          if (reduce) {
            progress.v = target;
            drawProgress();
            gsap.set(`[data-blip="${step.id}"]`, { opacity: 1 });
            return;
          }
          gsap.to(progress, { v: target, duration: 0.45, ease: "power2.out", overwrite: true, onUpdate: drawProgress });
          gsap.fromTo(
            `[data-blip="${step.id}"]`,
            { opacity: 0, scale: 0, transformOrigin: "50% 50%" },
            { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(3)" },
          );
          gsap.fromTo(
            `[data-ping="${step.id}"]`,
            { opacity: 0.9, scale: 1, transformOrigin: "50% 50%" },
            { opacity: 0, scale: 4.5, duration: 1.1, ease: "power2.out" },
          );
        });
      }
      await wait(reduce ? 250 : 380);
      exit();
    };
    void run();

    /* ---- Skip: click, tap, or Escape / Enter / Space ---- */
    const onPointer = () => exit();
    const onKey = (e: KeyboardEvent) => {
      // Once the boot is on its way out, leave these keys to the page (dialogs, buttons, scrolling)
      if (exiting) return;
      if (["Escape", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        exit();
      }
    };
    el.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);

    return () => {
      cancelled = true;
      el.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      ctx.revert();
      // Unmounted before it opened (e.g. a development remount): start over next time.
      if (!finished) {
        html.dataset.boot = "show";
        setScrollLocked(false);
        delete el.dataset.phase;
        el.querySelectorAll<HTMLElement>("[data-step]").forEach((line) => {
          delete line.dataset.state;
        });
      }
    };
  }, []);

  return (
    <div ref={root} className={s.boot} aria-hidden="true">
      <RippleGrid className={s.ripple} />

      <div className={s.scope} data-scope>
        <div className={s.sweep} data-sweep />
        <svg className={s.svg} viewBox="-200 -200 400 400" aria-hidden="true">
          {RINGS.map((r) => (
            <circle key={r} className={s.ring} r={r} />
          ))}
          <path
            className={s.cross}
            d={`M ${-R} 0 H ${-GAP} M ${GAP} 0 H ${R} M 0 ${-R} V ${-GAP} M 0 ${GAP} V ${R}`}
          />
          {TICKS.map((a) => (
            <line
              key={a}
              className={a % 30 === 0 ? s.tickMajor : s.tick}
              x1="0"
              y1={-R}
              x2="0"
              y2={a % 30 === 0 ? -R + 12 : -R + 6}
              transform={`rotate(${a})`}
            />
          ))}
          {BEARINGS.map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <text className={s.bearing} x="0" y={-R + 26} transform={`rotate(${-a} 0 ${-R + 26})`}>
                {String(a).padStart(3, "0")}
              </text>
            </g>
          ))}
          <circle className={s.bezel} r={R} />
          {STEPS.map((step) => (
            <g key={step.id} transform={`rotate(${step.bearing})`}>
              <circle className={s.ping} data-ping={step.id} cx="0" cy={-R * step.range} r="3.5" />
              <circle className={s.blip} data-blip={step.id} cx="0" cy={-R * step.range} r="3.5" />
            </g>
          ))}
          <path className={s.bracket} data-bracket d="M -78 -50 V -78 H -50" />
          <path className={s.bracket} data-bracket d="M 50 -78 H 78 V -50" />
          <path className={s.bracket} data-bracket d="M 78 50 V 78 H 50" />
          <path className={s.bracket} data-bracket d="M -50 78 H -78 V 50" />
        </svg>
        <div className={s.hub}>
          <span className={`hud ${s.pct}`} data-pct>
            000
          </span>
        </div>
      </div>

      <ol className={`hud ${s.log}`} data-fade>
        {STEPS.map((step) => (
          <li key={step.id} className={s.line} data-step={step.id}>
            <i className={s.light} />
            <span className={s.label}>{step.label}</span>
            <span className={s.leader} />
            <span className={s.value} data-value>
              Waiting
            </span>
          </li>
        ))}
      </ol>

      <span className={s.bar} data-bar data-fade />
    </div>
  );
}
