"use client";

import { useEffect, useId, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/smoother";
import s from "./FooterWordmark.module.css";

/** SVG units: the text is set at this size and the viewBox is fitted to it. */
const FONT_SIZE = 100;
/** Radius (SVG units) of the light that follows the pointer, and of its faint wash. */
const GLOW_R = 90;
const WASH_R = 360;

/**
 * The name set large and faint. Hovering lights the letters' outlines where
 * the pointer is, with a soft bloom, and a quick move splits the outline
 * into red, green and blue for a moment.
 */
export function FooterWordmark({ text }: { text: string }) {
  const uid = useId().replace(/:/g, "");
  const id = (name: string) => `${name}-${uid}`;
  const base = useRef<SVGSVGElement>(null);
  const overlay = useRef<SVGSVGElement>(null);
  const measure = useRef<SVGTextElement>(null);
  const [box, setBox] = useState({ x: 0, y: -FONT_SIZE * 0.74, w: FONT_SIZE * 6, h: FONT_SIZE * 0.98 });
  const [active, setActive] = useState(false);

  // Fit the viewBox to the set text once the font is ready.
  useEffect(() => {
    let cancelled = false;
    const fit = () => {
      const t = measure.current;
      if (!t || cancelled) return;
      const b = t.getBBox();
      if (b.width) setBox({ x: b.x, y: b.y, w: b.width, h: b.height });
    };
    fit();
    document.fonts?.ready.then(fit);
    return () => {
      cancelled = true;
    };
  }, [text]);

  // Follow the pointer; a fast move splits the colours, which then settle.
  useEffect(() => {
    const svg = overlay.current;
    if (!svg || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const reduced = prefersReducedMotion();
    const glows = [...svg.querySelectorAll<SVGRadialGradientElement>("radialGradient")];
    const splits = [...svg.querySelectorAll<SVGPathElement | SVGTextElement>("[data-split]")];
    let last: { x: number; y: number; t: number } | null = null;
    let vx = 0;
    let vy = 0;
    let raf = 0;

    const settle = () => {
      vx *= 0.86;
      vy *= 0.86;
      const k = Math.min(1, Math.hypot(vx, vy));
      splits.forEach((el) => {
        const dir = Number(el.dataset.split);
        el.setAttribute("transform", `translate(${(vx * 6 * dir).toFixed(2)} ${(vy * 6 * dir).toFixed(2)})`);
        el.setAttribute("stroke-width", (k * 1.6).toFixed(2));
      });
      if (Math.abs(vx) + Math.abs(vy) > 0.01) raf = requestAnimationFrame(settle);
      else raf = 0;
    };

    const moveLight = (x: number, y: number) => {
      const now = performance.now();
      glows.forEach((g) => {
        g.setAttribute("cx", x.toFixed(1));
        g.setAttribute("cy", y.toFixed(1));
      });
      if (reduced) return;
      if (last) {
        const dt = Math.max(8, now - last.t);
        // Speed in SVG units per ms, kept within reason.
        vx = Math.max(-1, Math.min(1, ((x - last.x) / dt) * 0.35));
        vy = Math.max(-1, Math.min(1, ((y - last.y) / dt) * 0.35));
        if (!raf) raf = requestAnimationFrame(settle);
      }
      last = { x, y, t: now };
    };

    const onMove = (e: PointerEvent) => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      moveLight(p.x, p.y);
    };
    const onLeave = () => (last = null);

    const host = svg.parentElement!;
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const viewBox = `${box.x} ${box.y} ${box.w} ${box.h}`;
  const cx = box.x + box.w * 0.5;
  const cy = box.y + box.h / 2;
  const word = (props: React.SVGProps<SVGTextElement>) => (
    <text x={0} y={0} className={s.text} {...props}>
      {text}
    </text>
  );

  return (
    <div
      className={s.root}
      data-wordmark=""
      style={{ aspectRatio: `${box.w} / ${box.h}` }}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      aria-hidden="true"
    >
      {/* The faint fill */}
      <svg ref={base} className={s.svg} viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        {word({ ref: measure, fill: "var(--wordmark-fill)" })}
      </svg>

      {/* The light that follows the pointer */}
      <svg
        ref={overlay}
        className={s.svg}
        data-on={active || undefined}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        style={{ overflow: "visible" }}
      >
        <defs>
          <radialGradient id={id("glow")} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={GLOW_R}>
            <stop offset="0%" stopColor="var(--wordmark-ink)" />
            <stop offset="10%" stopColor="var(--wordmark-ink)" stopOpacity={0.5} />
            <stop offset="100%" stopColor="var(--wordmark-ink)" stopOpacity={0.04} />
          </radialGradient>
          <radialGradient id={id("wash")} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={WASH_R}>
            <stop offset="0%" stopColor="var(--wordmark-ink)" />
            <stop offset="10%" stopColor="var(--wordmark-ink)" stopOpacity={0} />
          </radialGradient>
          <filter id={id("bloom")} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="b1" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="30" result="b2" />
            <feMerge>
              <feMergeNode in="b2" />
              <feMergeNode in="b1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={id("ambient")} x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="20" />
          </filter>
          <filter id={id("aberration")} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="4.8" />
          </filter>
          <mask className={s.glowMask} id={id("mask")} maskUnits="userSpaceOnUse" x={box.x - 400} y={box.y - 400} width={box.w + 800} height={box.h + 800}>
            <rect x={box.x - 400} y={box.y - 400} width={box.w + 800} height={box.h + 800} fill={`url(#${id("glow")})`} />
          </mask>
        </defs>

        <g filter={`url(#${id("ambient")})`}>
          {word({ fill: "none", stroke: "color-mix(in srgb, var(--wordmark-ink) 40%, transparent)", strokeWidth: 2.4, mask: `url(#${id("mask")})` })}
        </g>
        <g filter={`url(#${id("bloom")})`}>
          {word({ fill: "none", stroke: `url(#${id("glow")})`, strokeWidth: 0.25 })}
        </g>
        <g filter={`url(#${id("bloom")})`}>
          {word({ fill: "none", stroke: `url(#${id("wash")})`, strokeWidth: 0.5 })}
        </g>
        <g filter={`url(#${id("aberration")})`}>
          {word({ fill: "none", stroke: "rgb(255 0 0 / 40%)", strokeWidth: 0, mask: `url(#${id("mask")})`, "data-split": "1" } as React.SVGProps<SVGTextElement>)}
          {word({ fill: "none", stroke: "rgb(0 100 255 / 40%)", strokeWidth: 0, mask: `url(#${id("mask")})`, "data-split": "-1" } as React.SVGProps<SVGTextElement>)}
          {word({ fill: "none", stroke: "rgb(0 255 0 / 20%)", strokeWidth: 0, mask: `url(#${id("mask")})`, "data-split": "0.5" } as React.SVGProps<SVGTextElement>)}
        </g>
      </svg>
    </div>
  );
}
