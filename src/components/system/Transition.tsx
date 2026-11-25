"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { prefersReducedMotion } from "@/lib/smoother";

type Origin = Element | null | undefined;
type Go = (href: string, options?: { origin?: Origin }) => Promise<void>;

const TransitionContext = createContext<Go | null>(null);
/** The path being navigated to, set the moment a page change starts. */
const TargetContext = createContext<string | null>(null);

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The page that's showing. Next keeps visited pages mounted but hidden. */
export function visibleMain(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>("#smooth-content main")).find(
      (el) => el.getClientRects().length > 0,
    ) ?? null
  );
}

/** Opaque surface colour behind a page, falling back to the document background. */
function surfaceColor(el: HTMLElement | null): string {
  if (el) {
    const bg = getComputedStyle(el).backgroundColor;
    if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
  }
  return getComputedStyle(document.body).backgroundColor;
}

/**
 * Smooth client-side content transitions between pages: the current page
 * settles softly out while the next route loads, then the incoming content
 * glides into place with no intermediate loading screen.
 */
export function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pending = useRef<{ path: string; resolve: () => void } | null>(null);
  const navId = useRef(0);
  const targetRef = useRef<string | null>(null);
  const lastPath = useRef<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);

  // Settle a pending navigation once the new route has rendered.
  useEffect(() => {
    if (pending.current && pending.current.path === pathname) {
      pending.current.resolve();
      pending.current = null;
    }
    // Only a real change of page counts (effects can run twice on mount).
    const previous = lastPath.current;
    lastPath.current = pathname;
    if (previous === null || previous === pathname) return;
    // Browser back/forward skips `go()`, so ease the incoming page in here.
    if (targetRef.current === null && !prefersReducedMotion()) {
      const frameId = requestAnimationFrame(() => {
        const main = visibleMain();
        if (!main) return;
        gsap.killTweensOf(main);
        gsap.fromTo(
          main,
          { opacity: 0, y: 14, scale: 0.992 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.48,
            ease: "ios",
            clearProps: "opacity,transform",
            onComplete: () => ScrollTrigger.refresh(),
          },
        );
      });
      return () => cancelAnimationFrame(frameId);
    }
  }, [pathname]);

  const go = useCallback<Go>(
    async (href) => {
      const url = new URL(href, window.location.href);
      if (url.pathname === window.location.pathname && !targetRef.current) {
        router.push(href, { scroll: false });
        return;
      }
      if (url.pathname === targetRef.current) return;

      const run = ++navId.current;
      const content = document.getElementById("smooth-content");
      const wrapper = document.getElementById("smooth-wrapper");

      // Cancel any in-flight route waiter from an earlier click.
      if (pending.current) {
        pending.current.resolve();
        pending.current = null;
      }

      // Clicking the current page mid-exit cancels the leave and glides it back.
      if (url.pathname === window.location.pathname) {
        targetRef.current = null;
        setTarget(null);
        const current = visibleMain();
        if (content) gsap.set(content, { clearProps: "opacity" });
        if (current) {
          gsap.killTweensOf(current);
          await gsap
            .to(current, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.35,
              ease: "ios",
              clearProps: "opacity,transform",
            })
            .then();
        }
        if (run === navId.current && wrapper) {
          gsap.killTweensOf(wrapper);
          gsap.set(wrapper, { clearProps: "backgroundColor" });
        }
        return;
      }

      targetRef.current = url.pathname;
      setTarget(url.pathname);

      const arrived = new Promise<void>((resolve) => {
        pending.current = { path: url.pathname, resolve };
      });

      if (prefersReducedMotion()) {
        router.push(href);
        await Promise.race([arrived, wait(6000)]);
        if (run !== navId.current) return;
        visibleMain()?.focus({ preventScroll: true });
        targetRef.current = null;
        setTarget(null);
        return;
      }

      // Warm the destination route while the outgoing content fades out.
      router.prefetch(href);

      const outgoing = visibleMain();
      const fromBg = surfaceColor(outgoing);
      if (wrapper) {
        gsap.killTweensOf(wrapper);
        gsap.set(wrapper, { backgroundColor: fromBg });
      }

      if (outgoing) {
        gsap.killTweensOf(outgoing);
        await gsap
          .to(outgoing, {
            opacity: 0,
            y: -12,
            scale: 0.992,
            duration: 0.22,
            ease: "power2.in",
          })
          .then();
      }
      if (run !== navId.current) return;

      // Mask the container across the React swap so the incoming route never flashes.
      if (content) gsap.set(content, { opacity: 0 });

      router.push(href, { scroll: false });
      await Promise.race([arrived, wait(6000)]);
      if (run !== navId.current) return;

      // Wait a frame so SmoothScroll resets scroll and the new page lays out.
      await frame();
      if (run !== navId.current) return;

      const incoming = visibleMain();
      if (outgoing && outgoing !== incoming) {
        gsap.set(outgoing, { clearProps: "opacity,transform" });
      }

      const toBg = surfaceColor(incoming);
      if (wrapper) {
        gsap.to(wrapper, {
          backgroundColor: toBg,
          duration: 0.3,
          ease: "power2.out",
        });
      }

      if (incoming) {
        gsap.killTweensOf(incoming);
        gsap.set(incoming, { opacity: 0, y: 18, scale: 0.992 });
        if (content) gsap.set(content, { clearProps: "opacity" });
        await gsap
          .to(incoming, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.52,
            ease: "ios",
            clearProps: "opacity,transform",
          })
          .then();
      } else if (content) {
        gsap.set(content, { clearProps: "opacity" });
      }

      if (run !== navId.current) return;

      if (wrapper) {
        gsap.killTweensOf(wrapper);
        gsap.set(wrapper, { clearProps: "backgroundColor" });
      }
      ScrollTrigger.refresh();
      // Keyboard and screen reader users start at the top of the new page.
      incoming?.focus({ preventScroll: true });
      targetRef.current = null;
      setTarget(null);
    },
    [router],
  );

  return (
    <TransitionContext.Provider value={go}>
      <TargetContext.Provider value={target}>{children}</TargetContext.Provider>
    </TransitionContext.Provider>
  );
}

/** Navigate with the smooth content transition. */
export function usePageTransition(): Go {
  const go = useContext(TransitionContext);
  const router = useRouter();
  return go ?? (async (href: string) => router.push(href));
}

/**
 * The path the site is showing or about to show. Navigation reads this so the
 * active tab moves on click instead of waiting for the route swap.
 */
export function useTargetPath(): string {
  const pathname = usePathname();
  return useContext(TargetContext) ?? pathname;
}
