"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/smoother";
import s from "./FlipWord.module.css";

/**
 * A word that flips through alternatives, after Aceternity's layout text
 * flip: it sits in a selection box, as a design tool draws one round a
 * selected text layer, that springs to each word's width; the old
 * word drops away blurred and the next drops in from above. Decorative (the
 * sentence is read out with the first word); marked as one glyph so the
 * hero's entrance draws it in with the rest of the line.
 */
export function FlipWord({
  words,
  every = 6000,
  delay = 15000,
}: {
  words: readonly string[];
  every?: number;
  delay?: number;
}) {
  const [{ at, prev }, setFlip] = useState<{ at: number; prev: number | null }>({ at: 0, prev: null });
  const [width, setWidth] = useState<number | null>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLSpanElement>(null);
  const meter = useRef<HTMLSpanElement>(null);

  // Start the flip interval after the grace period, advancing only while the tab is showing.
  useEffect(() => {
    if (words.length < 2) return;
    let intervalId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        if (document.hidden) return;
        setFlip(({ at: current }) => ({
          at: (current + 1) % words.length,
          prev: current,
        }));
      }, every);
    }, delay);
    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [words.length, every, delay]);

  // The pill takes the width of the word it's showing.
  useLayoutEffect(() => {
    const fit = () => {
      const el = measure.current?.children[at] as HTMLElement | undefined;
      if (el) setWidth(el.getBoundingClientRect().width);
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (measure.current) observer.observe(measure.current);
    document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, [at]);

  // The meter reads the box's width as it springs, frame by frame.
  useEffect(() => {
    const el = root.current;
    const out = meter.current;
    if (!el || !out) return;
    const observer = new ResizeObserver(() => {
      out.textContent = `W ${Math.round(el.getBoundingClientRect().width)}`;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const still = typeof window !== "undefined" && prefersReducedMotion();

  return (
    <span ref={root} className={s.flip} data-char aria-hidden="true">
      <span className={s.pill} style={width === null ? undefined : { width }}>
        {prev !== null && !still && (
          <span
            key={`out-${prev}-${at}`}
            className={s.out}
            onAnimationEnd={() => setFlip((state) => (state.prev === prev ? { ...state, prev: null } : state))}
          >
            {words[prev]}
          </span>
        )}
        <span key={`in-${at}`} className={prev !== null && !still ? s.in : s.word}>
          {words[at]}
        </span>
        <span ref={measure} className={s.measure}>
          {words.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </span>
      </span>
      {/* The selection frame and its handles, unclipped */}
      <span className={s.frame}>
        <i data-corner="tl" />
        <i data-corner="tr" />
        <i data-corner="bl" />
        <i data-corner="br" />
        <span ref={meter} className={`hud ${s.meter}`} />
      </span>
    </span>
  );
}
