import { ScrollSmoother } from "./gsap";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function getSmoother(): ScrollSmoother | null {
  if (typeof window === "undefined") return null;
  return ScrollSmoother.get() ?? null;
}

/**
 * ScrollSmoother has to exist before any ScrollTrigger that relies on it.
 * React runs child effects before parent effects, so instead of creating it
 * once in the layout, every component that sets up ScrollTriggers calls this
 * first. The first caller creates it; everyone else gets the same instance.
 */
export function ensureSmoother(): ScrollSmoother | null {
  if (typeof window === "undefined") return null;
  const existing = ScrollSmoother.get();
  if (existing) return existing;
  if (prefersReducedMotion()) return null;
  const wrapper = document.getElementById("smooth-wrapper");
  const content = document.getElementById("smooth-content");
  if (!wrapper || !content) return null;
  return ScrollSmoother.create({
    wrapper,
    content,
    smooth: 1.1,
    smoothTouch: 0.12,
    effects: false,
    normalizeScroll: false,
  });
}

/** Scroll to an element, selector or y position, smoothly when allowed. */
export function scrollToTarget(
  target: string | Element | number,
  smooth = true,
  offset = 0,
) {
  const smoother = getSmoother();
  const el = typeof target === "string" ? document.querySelector(target) : target;
  if (el === null) return;

  if (smoother) {
    const y = typeof el === "number" ? el : smoother.offset(el, "top top") - offset;
    smoother.scrollTo(Math.max(0, y), smooth);
    return;
  }

  const top =
    typeof el === "number" ? el : el.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
  });
}

export function setScrollLocked(locked: boolean) {
  getSmoother()?.paused(locked);
  document.documentElement.classList.toggle("scroll-locked", locked);
}
