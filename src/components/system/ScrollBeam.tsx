"use client";

import { useEffect, useRef } from "react";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { getSmoother } from "@/lib/smoother";
import s from "./ScrollBeam.module.css";

/**
 * Shows page progress along a thin rail that can be dragged or clicked like
 * a scrollbar on pointer devices.
 */
export function ScrollBeam() {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const trackEl = track.current;
    const fillEl = fill.current;
    if (!el || !trackEl || !fillEl) return;
    const content = document.getElementById("smooth-content");

    let maxScroll = 0;
    let lastProgress = -1;
    let dragging = false;

    const measure = () => {
      maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      el.dataset.hidden = maxScroll < 4 ? "true" : "false";
    };

    const progress = () => {
      const smoother = getSmoother();
      if (smoother) return smoother.progress;
      return maxScroll > 0 ? window.scrollY / maxScroll : 0;
    };

    const tick = () => {
      const p = gsap.utils.clamp(0, 1, progress() || 0);
      if (p !== lastProgress) {
        fillEl.style.transform = `scaleY(${p})`;
        lastProgress = p;
      }
    };

    // Dragging and clicking the rail scrolls the page, like a scrollbar.
    const scrollFromPointer = (clientY: number) => {
      const rect = trackEl.getBoundingClientRect();
      const p = gsap.utils.clamp(0, 1, (clientY - rect.top) / rect.height);
      const y = p * maxScroll;
      const smoother = getSmoother();
      if (smoother) smoother.scrollTop(y);
      else window.scrollTo({ top: y, behavior: "auto" });
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      el.dataset.dragging = "true";
      el.setPointerCapture(e.pointerId);
      scrollFromPointer(e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) scrollFromPointer(e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      el.dataset.dragging = "false";
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };

    measure();

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(document.body);
    if (content) resizeObserver.observe(content);
    resizeObserver.observe(trackEl);
    ScrollTrigger.addEventListener("refresh", measure);
    window.addEventListener("resize", measure);

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      resizeObserver.disconnect();
      ScrollTrigger.removeEventListener("refresh", measure);
      window.removeEventListener("resize", measure);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, []);

  return (
    <div ref={root} className={s.rail} aria-hidden="true" data-hidden="true">
      <div ref={track} className={s.track}>
        <div ref={fill} className={s.fill} />
      </div>
    </div>
  );
}
