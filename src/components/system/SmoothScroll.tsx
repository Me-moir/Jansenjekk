"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { ScrollTrigger, useGSAP } from "@/lib/gsap";
import { ensureSmoother, getSmoother, scrollToTarget } from "@/lib/smoother";

function findHashTarget(hash: string) {
  if (!hash || hash === "#") return null;
  try {
    return document.querySelector(decodeURIComponent(hash));
  } catch {
    return null;
  }
}

/**
 * Wraps every page in GSAP ScrollSmoother. Fixed UI (nav dock, control center,
 * pointer) lives outside the wrapper because transformed parents break
 * `position: fixed`.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isFirstRoute = useRef(true);

  useGSAP(() => {
    ensureSmoother();
    let cancelled = false;
    // Font swaps change line lengths, so trigger positions need a refresh.
    document.fonts?.ready.then(() => {
      if (!cancelled) ScrollTrigger.refresh();
    });
    return () => {
      cancelled = true;
      getSmoother()?.kill();
    };
  }, []);

  useEffect(() => {
    const first = isFirstRoute.current;
    isFirstRoute.current = false;
    // Wait a frame so the incoming route has laid out before measuring.
    const frame = requestAnimationFrame(() => {
      ensureSmoother();
      ScrollTrigger.refresh();
      const target = findHashTarget(window.location.hash);
      if (target) scrollToTarget(target, !first);
      else if (!first) scrollToTarget(0, false);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return (
    <div id="smooth-wrapper">
      <div id="smooth-content">{children}</div>
    </div>
  );
}
