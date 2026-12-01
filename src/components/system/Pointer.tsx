"use client";

import { useEffect, useRef } from "react";
import { useMediaQuery } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import s from "./Pointer.module.css";

type Mode = "free" | "highlight" | "text" | "hidden";

const INTERACTIVE =
  'a[href], button:not(:disabled), [role="button"], [role="switch"], [role="radio"], [role="tab"], label[for], select, summary, [data-pointer="highlight"]';
const TEXT =
  'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"], [contenteditable="plaintext-only"]';

/** The pointer's arrival once the boot screen has opened onto the site: it
    pops up from nothing, overshoots a touch and settles, like iPadOS's */
const POP: Keyframe[] = [
  { scale: 0, offset: 0 },
  { scale: 1.22, offset: 0.55 },
  { scale: 0.94, offset: 0.8 },
  { scale: 1, offset: 1 },
];
const POP_TIMING: KeyframeAnimationOptions = { duration: 620, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };

const booting = () => {
  const state = document.documentElement.dataset.boot;
  return state === "show" || state === "run";
};

function radiusOf(el: Element, w: number, h: number) {
  const raw = getComputedStyle(el).borderTopLeftRadius;
  if (raw.endsWith("%")) return (Math.min(w, h) * parseFloat(raw)) / 100;
  const px = parseFloat(raw) || 0;
  return px > 0 ? Math.min(px, Math.min(w, h) / 2) : 10;
}

/**
 * A pointer modelled on iPadOS: a soft circle that morphs into a highlight
 * behind small controls, becomes a caret over text, and steps aside where
 * the page has its own cursor (modal dialogs, the hero lens, resize handles, iframes).
 */
export function Pointer() {
  const { cursor, pointer } = usePrefs();
  const fine = useMediaQuery("(hover: hover) and (pointer: fine)", false);
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)", false);
  const active = cursor && fine && !reduce;
  const magneticRef = useRef(pointer);
  useEffect(() => {
    magneticRef.current = pointer;
  }, [pointer]);
  const node = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const el = node.current;
    if (!active || !el) {
      delete root.dataset.pointer;
      return;
    }
    root.dataset.pointer = "on";

    const cur = { x: -100, y: -100, w: 18, h: 18, r: 9, o: 0 };
    const tgt = { ...cur };
    const mouse = { x: -100, y: -100 };
    // Tracks per-element magnetic translate so buttons ease smoothly in, follow,
    // and glide back to rest on leave instead of snapping.
    const nudge = new Map<HTMLElement, { x: number; y: number; tx: number; ty: number }>();
    let mode: Mode = "hidden";
    let hovered: HTMLElement | null = null;
    let highlightInsetY = 0;
    let modal: HTMLDialogElement | null = null;
    let frame = 0;
    let last = performance.now();
    // While the boot screen plays the pointer stays put and unseen; it pops
    // in where the mouse is once the site is showing.
    let held = booting();
    let popPending = held;

    const setMode = (next: Mode) => {
      if (next !== mode) {
        mode = next;
        el.dataset.mode = next;
      }
    };

    const release = () => {
      if (hovered) {
        const st = nudge.get(hovered);
        if (st) {
          st.tx = 0;
          st.ty = 0;
        }
      }
      hovered = null;
    };

    const classify = (target: Element | null) => {
      if (modal || !target || target.closest('dialog:modal, [data-pointer="none"], [data-resize], iframe')) {
        release();
        setMode("hidden");
        return;
      }
      const text = target.closest(TEXT);
      if (text) {
        release();
        setMode("text");
        const size = parseFloat(getComputedStyle(text).fontSize) || 16;
        tgt.w = 2.5;
        tgt.h = size * 1.3;
        tgt.r = 1.5;
        return;
      }
      const interactive = target.closest<HTMLElement>(INTERACTIVE);
      if (interactive) {
        if (magneticRef.current) {
          const rect = interactive.getBoundingClientRect();
          const explicit = interactive.dataset.pointer === "highlight";
          const small = (explicit || rect.width <= 280) && rect.height <= 96;
          if (small && !interactive.closest('[data-pointer="free"]')) {
            if (hovered !== interactive) {
              release();
              hovered = interactive;
              highlightInsetY = parseFloat(getComputedStyle(interactive).getPropertyValue("--pointer-highlight-inset-y")) || 0;
            }
            setMode("highlight");
            return;
          }
        }
        // Large, opted-out, or non-magnetic controls keep the plain circle.
        release();
        setMode("free");
        return;
      }
      release();
      // An opted-out area inside the lens keeps the plain circle.
      if (target.closest('[data-pointer="free"]')) {
        setMode("free");
        return;
      }
      if (target.closest('[data-pointer="lens"]')) {
        setMode("hidden");
        return;
      }
      setMode("free");
    };

    const syncModal = () => {
      const nextModal = document.querySelector<HTMLDialogElement>("dialog:modal");
      if (nextModal === modal) return;
      modal = nextModal;
      classify(document.elementFromPoint(mouse.x, mouse.y));
    };

    const onDialogToggle = (event: Event) => {
      if (event.target instanceof HTMLDialogElement) syncModal();
    };

    /** Shows the pointer at the mouse, popping it in the first time after the boot */
    const appear = (target: Element | null) => {
      classify(target);
      if (cur.o === 0 && mode !== "hidden") {
        // First appearance: start at the mouse instead of flying in.
        cur.x = mouse.x - 9;
        cur.y = mouse.y - 9;
        if (popPending) {
          popPending = false;
          el.animate(POP, POP_TIMING);
        }
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (held) return;
      appear(e.target as Element);
    };

    const watchBoot = new MutationObserver(() => {
      if (!held || booting()) return;
      held = false;
      watchBoot.disconnect();
      if (mouse.x > -100) appear(document.elementFromPoint(mouse.x, mouse.y));
    });
    if (held) watchBoot.observe(root, { attributes: true, attributeFilter: ["data-boot"] });
    const onLeave = () => {
      release();
      setMode("hidden");
    };
    const onDown = () => {
      if (!held) el.classList.add(s.pressed);
    };
    const onUp = () => el.classList.remove(s.pressed);

    const tick = (time: number) => {
      const dt = Math.min(64, time - last) / 16.67;
      last = time;

      if (modal && !modal.matches(":modal")) syncModal();

      if (mode === "highlight" && (!magneticRef.current || hovered)) {
        if (!magneticRef.current) {
          release();
          setMode("free");
        } else if (hovered) {
          const st = nudge.get(hovered);
          const curTx = st?.x ?? 0;
          const curTy = st?.y ?? 0;
          const rect = hovered.getBoundingClientRect();
          // Remove our own magnetic translate so bounds and pointer math stay
          // anchored to the button's resting rect (no feedback jitter).
          const baseLeft = rect.left - curTx;
          const baseTop = rect.top - curTy;
          const slack = 14;
          // The control moved away or disappeared under a still mouse
          // (a window zoomed, a panel closed, the page scrolled).
          const hidden =
            hovered.closest("[inert]") !== null ||
            (typeof hovered.checkVisibility === "function" &&
              !hovered.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
          if (
            hidden ||
            !hovered.isConnected ||
            mouse.x < baseLeft - slack ||
            mouse.x > baseLeft + rect.width + slack ||
            mouse.y < baseTop - slack ||
            mouse.y > baseTop + rect.height + slack
          ) {
            release();
            setMode("free");
          }
        }
      }

      if (mode === "highlight" && hovered) {
        let st = nudge.get(hovered);
        if (!st) {
          st = { x: 0, y: 0, tx: 0, ty: 0 };
          nudge.set(hovered, st);
        }
        const rect = hovered.getBoundingClientRect();
        const baseLeft = rect.left - st.x;
        const baseTop = rect.top - st.y;
        const pad = rect.height < 40 ? 6 : 4;
        const padY = pad - Math.min(highlightInsetY, rect.height / 2);
        const cx = baseLeft + rect.width / 2;
        const cy = baseTop + rect.height / 2;
        const dx = Math.max(-0.5, Math.min(0.5, (mouse.x - cx) / Math.max(rect.width, 1)));
        const dy = Math.max(-0.5, Math.min(0.5, (mouse.y - cy) / Math.max(rect.height, 1)));
        tgt.w = rect.width + pad * 2;
        tgt.h = rect.height + padY * 2;
        tgt.r = radiusOf(hovered, rect.width, rect.height) + pad;
        tgt.x = baseLeft - pad + dx * 5;
        tgt.y = baseTop - padY + dy * 4;
        tgt.o = 1;
        st.tx = dx * 3;
        st.ty = dy * 2.5;
      } else if (mode === "text") {
        tgt.x = mouse.x - tgt.w / 2;
        tgt.y = mouse.y - tgt.h / 2;
        tgt.o = 1;
      } else if (mode === "free") {
        tgt.w = 18;
        tgt.h = 18;
        tgt.r = 9;
        tgt.x = mouse.x - 9;
        tgt.y = mouse.y - 9;
        tgt.o = 1;
      } else {
        tgt.x = mouse.x - tgt.w / 2;
        tgt.y = mouse.y - tgt.h / 2;
        tgt.o = 0;
      }

      const k = (base: number) => 1 - Math.pow(1 - base, dt);
      const pos = k(mode === "highlight" ? 0.24 : 0.42);
      const shape = k(0.22);
      const hoverEase = k(0.16);
      const settleEase = k(0.14);
      cur.x += (tgt.x - cur.x) * pos;
      cur.y += (tgt.y - cur.y) * pos;
      cur.w += (tgt.w - cur.w) * shape;
      cur.h += (tgt.h - cur.h) * shape;
      cur.r += (tgt.r - cur.r) * shape;
      cur.o += (tgt.o - cur.o) * k(0.25);
      if (Math.abs(cur.o - tgt.o) < 0.01) cur.o = tgt.o;

      for (const [targetEl, st] of nudge) {
        if (!targetEl.isConnected) {
          nudge.delete(targetEl);
          continue;
        }
        const activeTarget = targetEl === hovered;
        if (!activeTarget) {
          st.tx = 0;
          st.ty = 0;
        }
        const ease = activeTarget ? hoverEase : settleEase;
        st.x += (st.tx - st.x) * ease;
        st.y += (st.ty - st.y) * ease;
        if (!activeTarget && Math.abs(st.x) < 0.02 && Math.abs(st.y) < 0.02) {
          targetEl.style.translate = "";
          nudge.delete(targetEl);
        } else {
          targetEl.style.translate = `${st.x.toFixed(3)}px ${st.y.toFixed(3)}px`;
        }
      }

      // Position with `translate`, not `transform`: the press `scale` composes
      // after `transform` around the viewport origin, which would drag the
      // pointer toward the top-left on every click.
      el.style.translate = `${cur.x}px ${cur.y}px`;
      el.style.width = `${cur.w}px`;
      el.style.height = `${cur.h}px`;
      el.style.borderRadius = `${cur.r}px`;
      el.style.opacity = String(cur.o);
      frame = requestAnimationFrame(tick);
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("toggle", onDialogToggle, true);
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    syncModal();
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      watchBoot.disconnect();
      release();
      for (const targetEl of nudge.keys()) {
        targetEl.style.translate = "";
      }
      nudge.clear();
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("toggle", onDialogToggle, true);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      delete root.dataset.pointer;
    };
  }, [active]);

  return <div ref={node} className={s.pointer} data-active={active} aria-hidden="true" />;
}
