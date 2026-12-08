"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import { useEffect, useRef, useState } from "react";
import { Coffee } from "@/components/animate-ui/icons/coffee";
import { House } from "@/components/animate-ui/icons/house";
import { Layers } from "@/components/animate-ui/icons/layers";
import { MessageCircle } from "@/components/animate-ui/icons/message-circle";
import { User } from "@/components/animate-ui/icons/user";
import { ROUTES, routeFor, type Route } from "@/content/routes";
import { site } from "@/content/site";
import { isBooting, onBootReveal } from "@/lib/boot";
import { gsap, useGSAP } from "@/lib/gsap";
import { usePrefs } from "@/lib/prefs";
import { prefersReducedMotion } from "@/lib/smoother";
import { ControlCenter } from "./ControlCenter";
import { SmartLink } from "./SmartLink";
import { useTargetPath } from "./Transition";
import s from "./NavDock.module.css";

const ACTIVE_LOOP_DELAY = 6000;

function RouteIcon({ icon }: { icon: Route["icon"] }) {
  switch (icon) {
    case "home":
      return <House size={19} strokeWidth={1.9} />;
    case "user":
      return <User size={19} strokeWidth={1.9} />;
    case "windows":
      return <Layers size={19} strokeWidth={1.9} />;
    case "bubble":
      return <MessageCircle size={19} strokeWidth={1.9} />;
    default:
      return <House size={19} strokeWidth={1.9} />;
  }
}

let booted = false;
const SCROLL_THRESHOLD = 4;
const REVERSAL_DISTANCE = 36;
const REVERSAL_WINDOW_MS = 200;
const POINTER_MARGIN = 24;

/**
 * The site's one navigation surface: a floating glass dock pinned to the top.
 * The four pages on the left (the current one opens into a labelled pill),
 * Support and Control Center on the right.
 */
export function NavDock() {
  const current = routeFor(useTargetPath());
  const { navigationLocked } = usePrefs();
  const wrap = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  const [hideOnScroll, setHideOnScroll] = useState(false);
  const [pointerNear, setPointerNear] = useState(false);

  useEffect(() => {
    const wrapper = wrap.current;
    const nav = dock.current;
    if (!wrapper || !nav) return;

    let lastY = window.scrollY;
    let wasAtBottom = false;
    let lastDown: { y: number; time: number } | null = null;
    let hide = false;
    let near = false;

    const updateScroll = () => {
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.min(maxY, Math.max(0, window.scrollY));
      const atBottom = maxY - y <= SCROLL_THRESHOLD;
      const atEdge = y <= SCROLL_THRESHOLD || atBottom;
      const delta = y - lastY;
      if (!atEdge && Math.abs(delta) < SCROLL_THRESHOLD) return;

      let nextHide = hide;
      const now = performance.now();
      if (atEdge) {
        nextHide = false;
        lastDown = null;
      } else if (delta > 0) {
        nextHide = true;
        lastDown = { y, time: now };
      } else if (wasAtBottom) {
        // Leaving the bottom starts a climb, so the dock tucks away again.
        nextHide = true;
      } else if (lastDown && now - lastDown.time <= REVERSAL_WINDOW_MS && lastDown.y - y >= REVERSAL_DISTANCE) {
        nextHide = false;
        lastDown = null;
      }

      wasAtBottom = atBottom;
      lastY = y;
      if (nextHide === hide) return;
      hide = nextHide;
      setHideOnScroll(hide);
    };

    const updatePointer = (nextNear: boolean) => {
      if (nextNear === near) return;
      near = nextNear;
      setPointerNear(near);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      // Layout offsets keep the reveal area in place while the dock slides.
      const center = wrapper.offsetLeft + wrapper.offsetWidth / 2;
      const bottom = wrapper.offsetTop + wrapper.offsetHeight;
      updatePointer(
        event.clientY <= bottom + POINTER_MARGIN &&
          Math.abs(event.clientX - center) <= nav.offsetWidth / 2 + POINTER_MARGIN,
      );
    };
    const clearPointer = () => updatePointer(false);

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", clearPointer);
    document.documentElement.addEventListener("pointerleave", clearPointer);
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", clearPointer);
      document.documentElement.removeEventListener("pointerleave", clearPointer);
    };
  }, []);

  // Drop in once per visit, not on every page change, and not until the
  // boot screen opens (when it plays) so the entrance isn't spent behind it.
  useGSAP(
    () => {
      if (booted || prefersReducedMotion() || !dock.current) return;
      booted = true;
      const entrance = gsap
        .timeline({ paused: true })
        .from(dock.current, { y: -28, scale: 0.86, opacity: 0, duration: 1, ease: "elastic.out(1, 0.75)" }, 0)
        .from(
          dock.current.querySelectorAll("[data-dock-item]"),
          { opacity: 0, y: -6, duration: 0.45, stagger: 0.045, ease: "power2.out" },
          0.25,
        );
      const delay = isBooting() ? 0.9 : 0.15;
      return onBootReveal(() => {
        entrance.delay(delay).restart(true);
      });
    },
    { scope: dock },
  );

  return (
    <div ref={wrap} className={s.wrap} data-hide-dock={!navigationLocked && hideOnScroll && !pointerNear}>
      <nav ref={dock} className={`glass ${s.dock}`} aria-label="Site" data-lens-avoid="0 72 80 72">
        <ul className={s.routes}>
          {ROUTES.map((route) => {
            const active = route.href === current.href;
            const loopVariant = route.icon === "windows" ? "default-loop" : true;
            return (
              <li key={route.href} data-dock-item>
                <AnimateIcon
                  asChild
                  animate={active ? loopVariant : false}
                  loop={active}
                  loopDelay={ACTIVE_LOOP_DELAY}
                  animateOnHover={!active ? loopVariant : false}
                  animateOnTap={!active ? loopVariant : false}
                >
                  <SmartLink
                    href={route.href}
                    className={s.route}
                    aria-current={active ? "page" : undefined}
                    aria-label={route.label}
                  >
                    <RouteIcon icon={route.icon} />
                    <span className={s.routeLabel} aria-hidden="true">
                      <span>{route.label}</span>
                    </span>
                    {!active && (
                      <span className={s.tip} aria-hidden="true">
                        {route.label}
                      </span>
                    )}
                  </SmartLink>
                </AnimateIcon>
              </li>
            );
          })}
        </ul>

        <span className={s.rule} aria-hidden="true" />

        <AnimateIcon asChild animateOnHover animateOnTap>
          <a
            href={site.support}
            className={s.tool}
            data-dock-item
            target="_blank"
            rel="noreferrer"
            aria-label="Support on Buy Me a Coffee (opens in a new tab)"
          >
            <Coffee className={s.coffeeIcon} size={19} strokeWidth={1.9} />
            <span className={s.tip} aria-hidden="true">
              Support
            </span>
          </a>
        </AnimateIcon>
        <span data-dock-item className={s.ccSlot}>
          <ControlCenter triggerClassName={s.tool} tipClassName={s.tip} />
        </span>
      </nav>
    </div>
  );
}
