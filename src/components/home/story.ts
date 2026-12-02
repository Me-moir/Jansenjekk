"use client";

import { gsap, SplitText } from "@/lib/gsap";

/**
 * Motion shared by Home's chapters. Everything waits for the reader: lines
 * rise into place as they scroll into view, readouts fade up after them,
 * and a lead sentence lights up word by word as it's read. None of it runs
 * under reduced motion; callers check that first.
 */

/** Where an entrance starts: when the element's top passes this far down the screen. */
const START = "top 86%";

/**
 * Each line of `el` rises into place from behind its own mask as `el`
 * scrolls into view. Lines are measured again if the layout reflows.
 */
export function riseLines(
  el: HTMLElement,
  { trigger = el, start = START, delay = 0, stagger = 0.085, duration = 1.35 }: {
    trigger?: Element;
    start?: string;
    delay?: number;
    stagger?: number;
    duration?: number;
  } = {},
) {
  return SplitText.create(el, {
    type: "lines",
    mask: "lines",
    linesClass: "story-line",
    autoSplit: true,
    onSplit: (self: SplitText) =>
      gsap.from(self.lines, {
        yPercent: 115,
        duration,
        delay,
        stagger,
        ease: "expo.out",
        scrollTrigger: { trigger, start, once: true },
      }),
  });
}

/** `els` fade up into place, one after another, as `trigger` scrolls into view. */
export function fadeUp(
  els: Element | Element[],
  { trigger, start = START, delay = 0, stagger = 0.07, y = 18 }: {
    trigger: Element;
    start?: string;
    delay?: number;
    stagger?: number;
    y?: number;
  },
) {
  return gsap.from(els, {
    y,
    opacity: 0,
    duration: 1.2,
    delay,
    stagger,
    ease: "expo.out",
    clearProps: "transform,opacity",
    scrollTrigger: { trigger, start, once: true },
  });
}

/** A hairline draws itself out from the left as `trigger` scrolls into view. */
export function drawRule(rule: Element, { trigger = rule, start = START, delay = 0 }: { trigger?: Element; start?: string; delay?: number } = {}) {
  return gsap.from(rule, {
    scaleX: 0,
    transformOrigin: "0% 50%",
    duration: 1.6,
    delay,
    ease: "expo.inOut",
    clearProps: "transform",
    scrollTrigger: { trigger, start, once: true },
  });
}

/**
 * Keeps the strokes of each drawing one CSS pixel wide however large it's
 * shown, by telling it how many of its own units make a pixel (`--px`, read
 * by ./Figure.module.css). Returns a function that stops watching.
 */
export function hairlines(svgs: Iterable<SVGSVGElement>) {
  const set = (svg: SVGSVGElement, width: number) => {
    const box = svg.viewBox.baseVal;
    if (box && box.width && width) svg.style.setProperty("--px", (box.width / width).toFixed(4));
  };
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) set(entry.target as SVGSVGElement, entry.contentRect.width);
  });
  for (const svg of svgs) {
    set(svg, svg.getBoundingClientRect().width);
    observer.observe(svg);
  }
  return () => observer.disconnect();
}

/** Hides drawn strokes (`data-draw`) at the start of their length, ready to draw in. */
export const undrawn = { strokeDashoffset: 1 };
/** Strokes drawn in full. */
export const drawn = { strokeDashoffset: 0 };

/**
 * The strokes of a drawing (`data-draw`) draw themselves in along their
 * length, then its dots (`data-pop`) and labels (`data-label`) come up, as
 * `trigger` scrolls into view.
 */
export function drawIn(
  figure: Element,
  { trigger = figure, start = START, delay = 0, duration = 1.6 }: { trigger?: Element; start?: string; delay?: number; duration?: number } = {},
) {
  const strokes = figure.querySelectorAll("[data-draw]");
  const marks = figure.querySelectorAll("[data-pop]");
  const labels = figure.querySelectorAll("[data-label]");
  const tl = gsap.timeline({ delay, scrollTrigger: { trigger, start, once: true } });
  if (strokes.length)
    tl.fromTo(strokes, undrawn, { ...drawn, duration, ease: "expo.inOut", stagger: { amount: duration * 0.45 } }, 0);
  if (marks.length)
    tl.fromTo(
      marks,
      { opacity: 0, scale: 0.4, transformOrigin: "50% 50%" },
      { opacity: 1, scale: 1, transformOrigin: "50% 50%", duration: 0.9, ease: "expo.out", stagger: 0.04 },
      duration * 0.5,
    );
  if (labels.length) tl.fromTo(labels, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.out", stagger: 0.06 }, duration * 0.65);
  return tl;
}

/**
 * The words of `el` light up one by one, from faint to full ink, as `el`
 * is scrolled through the middle of the screen (and dim again on the way
 * back up).
 */
export function lightWords(el: HTMLElement, { start = "top 80%", end = "bottom 48%" }: { start?: string; end?: string } = {}) {
  const split = SplitText.create(el, { type: "words", wordsClass: "story-word" });
  gsap.fromTo(
    split.words,
    { opacity: 0.14 },
    {
      opacity: 1,
      ease: "none",
      stagger: 0.1,
      scrollTrigger: { trigger: el, start, end, scrub: 0.6 },
    },
  );
  return split;
}
