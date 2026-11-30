"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/system/Icon";
import { site } from "@/content/site";
import { cx } from "@/lib/hooks";
import { formatDtg } from "@/lib/hud";
import { prefersReducedMotion } from "@/lib/smoother";
import { CONTENT_TABS, setContentTab, useContentTab, type ContentTab } from "./portal-tab";
import { PORTFOLIO_URL, portalPath } from "@/lib/portal-path";
import s from "./portal.module.css";

/** Bearings of the scope's tick marks, every 15°. */
const SCOPE_TICKS = Array.from({ length: 24 }, (_, i) => i * 15);

/**
 * The boot screen's scope in miniature: rings, a crosshair and a sweep
 * that turns while `live`. Drawn in currentColor with the sweep in the
 * theme colour.
 */
export function ScopeMark({ className, live = false }: { className?: string; live?: boolean }) {
  const sweepId = `sweep-${useId().replace(/:/g, "")}`;
  return (
    <svg className={cx(s.scope, live && s.scopeLive, className)} viewBox="-50 -50 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={sweepId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <circle r="47" className={s.scopeRim} />
      <circle r="31" className={s.scopeRing} />
      <circle r="15" className={s.scopeRing} />
      <path d="M-47 0H47M0 -47V47" className={s.scopeRing} />
      {SCOPE_TICKS.map((deg) => (
        <line
          key={deg}
          x1="0"
          y1={deg % 90 === 0 ? -40 : -43}
          x2="0"
          y2="-47"
          transform={`rotate(${deg})`}
          className={s.scopeTick}
        />
      ))}
      <g className={s.scopeSweep}>
        <path d="M0 0L0 -47A47 47 0 0 1 33.2 -33.2Z" fill={`url(#${sweepId})`} />
        <line x1="0" y1="0" x2="33.2" y2="-33.2" className={s.scopeBeam} />
      </g>
      <circle cx="20" cy="-24" r="2.4" className={s.scopeBlip} />
      <circle r="3" className={s.scopeCore} />
    </svg>
  );
}

const subscribeMinute = (tick: () => void) => {
  const id = window.setInterval(tick, 5_000);
  return () => window.clearInterval(id);
};
const dtgNow = () => formatDtg(Math.floor(Date.now() / 60_000) * 60_000, site.timeZone, site.zoneLetter);

/** The date-time group in Manila, kept current. */
export function DtgClock({ className }: { className?: string }) {
  const value = useSyncExternalStore(subscribeMinute, dtgNow, () => null);
  return (
    <time className={className} suppressHydrationWarning>
      {value ?? "\u00a0"}
    </time>
  );
}

type SpringConfig = {
  mass: number;
  stiffness: number;
  damping: number;
};

const PRIMARY_SPRING: SpringConfig = { mass: 1.55, stiffness: 240, damping: 26 };

/**
 * Drives a sliding active-tab pill with second-order mass-spring-damper
 * physics so tab switches accelerate out of rest, carry momentum, and
 * decelerate into a cushioned settle.
 */
function useWeightedSlider(
  containerRef: RefObject<HTMLElement | null>,
  pillRef: RefObject<HTMLElement | null>,
  activeSelector: string,
  triggerKey: string,
  config: SpringConfig,
) {
  const [ready, setReady] = useState(false);
  const stateRef = useRef({
    initialized: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    vx: 0,
    vy: 0,
    vw: 0,
    vh: 0,
    tx: 0,
    ty: 0,
    tw: 0,
    th: 0,
    rafId: 0,
    lastTime: 0,
  });

  useEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const st = stateRef.current;
    const { mass, stiffness, damping } = config;

    const applyTransform = () => {
      const stretchY = 1 + Math.min(0.065, Math.abs(st.vy) / 9500);
      const stretchX = 1 + Math.min(0.065, Math.abs(st.vx) / 9500);
      const scaleY = stretchY / Math.sqrt(stretchX);
      const scaleX = stretchX / Math.sqrt(stretchY);
      pill.style.width = `${st.w}px`;
      pill.style.height = `${st.h}px`;
      pill.style.transform = `translate3d(${st.x}px, ${st.y}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
    };

    const step = (now: number) => {
      const rawDt = st.lastTime ? Math.min((now - st.lastTime) / 1000, 1 / 30) : 1 / 60;
      st.lastTime = now;

      // Sub-step integration so the spring behaves identically at 60Hz and 120Hz+.
      const steps = Math.max(1, Math.ceil(rawDt / 0.004));
      const dt = rawDt / steps;

      for (let i = 0; i < steps; i++) {
        const ax = (-stiffness * (st.x - st.tx) - damping * st.vx) / mass;
        const ay = (-stiffness * (st.y - st.ty) - damping * st.vy) / mass;
        const aw = (-stiffness * (st.w - st.tw) - damping * st.vw) / mass;
        const ah = (-stiffness * (st.h - st.th) - damping * st.vh) / mass;

        st.vx += ax * dt;
        st.vy += ay * dt;
        st.vw += aw * dt;
        st.vh += ah * dt;

        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.w += st.vw * dt;
        st.h += st.vh * dt;
      }

      const settled =
        Math.abs(st.x - st.tx) < 0.15 &&
        Math.abs(st.y - st.ty) < 0.15 &&
        Math.abs(st.w - st.tw) < 0.15 &&
        Math.abs(st.h - st.th) < 0.15 &&
        Math.abs(st.vx) < 0.5 &&
        Math.abs(st.vy) < 0.5 &&
        Math.abs(st.vw) < 0.5 &&
        Math.abs(st.vh) < 0.5;

      if (settled) {
        st.x = st.tx;
        st.y = st.ty;
        st.w = st.tw;
        st.h = st.th;
        st.vx = 0;
        st.vy = 0;
        st.vw = 0;
        st.vh = 0;
        st.rafId = 0;
        st.lastTime = 0;
        applyTransform();
        return;
      }

      applyTransform();
      st.rafId = window.requestAnimationFrame(step);
    };

    const syncTarget = (instant = false) => {
      const target = container.querySelector<HTMLElement>(activeSelector);
      if (!target) {
        if (st.rafId) {
          window.cancelAnimationFrame(st.rafId);
          st.rafId = 0;
        }
        st.initialized = false;
        pill.style.opacity = "0";
        return;
      }

      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const nx = tRect.left - cRect.left - container.clientLeft + container.scrollLeft;
      const ny = tRect.top - cRect.top - container.clientTop + container.scrollTop;
      const nw = tRect.width;
      const nh = tRect.height;

      if (nw === 0 || nh === 0) return;

      st.tx = nx;
      st.ty = ny;
      st.tw = nw;
      st.th = nh;

      if (!st.initialized || instant || prefersReducedMotion()) {
        if (st.rafId) {
          window.cancelAnimationFrame(st.rafId);
          st.rafId = 0;
        }
        st.initialized = true;
        st.x = nx;
        st.y = ny;
        st.w = nw;
        st.h = nh;
        st.vx = 0;
        st.vy = 0;
        st.vw = 0;
        st.vh = 0;
        st.lastTime = 0;
        pill.style.opacity = "1";
        applyTransform();
        setReady(true);
        return;
      }

      pill.style.opacity = "1";
      if (!st.rafId) {
        st.lastTime = performance.now();
        st.rafId = window.requestAnimationFrame(step);
      }
    };

    syncTarget();

    const ro = new ResizeObserver(() => {
      syncTarget(false);
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
    };
  }, [containerRef, pillRef, activeSelector, triggerKey, config]);

  useEffect(() => {
    const st = stateRef.current;
    return () => {
      if (st.rafId) {
        window.cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
    };
  }, []);

  return ready;
}

export function PortalNav({
  view,
  initialTab,
  inquiriesCount,
}: {
  view: "inbox" | "content" | "socials" | "files";
  initialTab: ContentTab;
  inquiriesCount: number | null;
}) {
  const activeTab = useContentTab(initialTab);
  const [displayView, setDisplayView] = useState(view);
  const [syncedView, setSyncedView] = useState(view);
  if (syncedView !== view) {
    setSyncedView(view);
    setDisplayView(view);
  }
  const primaryRef = useRef<HTMLDivElement>(null);
  const primaryPillRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (view === "content") {
      setContentTab(initialTab);
    }
  }, [view, initialTab]);

  const primaryReady = useWeightedSlider(
    primaryRef,
    primaryPillRef,
    '[data-primary-active="true"]',
    `${displayView}:${activeTab}`,
    PRIMARY_SPRING,
  );

  return (
    <nav className={s.nav} aria-label="Portal sections">
      <div className={s.navSection}>
        <span className={s.navHeading}>Menu</span>
        <div
          ref={primaryRef}
          className={s.navPrimary}
          data-slider-ready={primaryReady ? "true" : undefined}
        >
          <span ref={primaryPillRef} className={s.navSlider} aria-hidden="true" />

          <Link
            href={portalPath()}
            className={s.navItem}
            aria-current={displayView === "inbox" ? "page" : undefined}
            data-primary-active={displayView === "inbox" ? "true" : undefined}
            onClick={() => setDisplayView("inbox")}
          >
            <Icon name="bubble" size={17} />
            <span className={s.navLabel}>Inquiries</span>
            {inquiriesCount !== null && inquiriesCount > 0 && (
              <span className={s.navCount}>{inquiriesCount}</span>
            )}
          </Link>

          {CONTENT_TABS.map((tab) => {
            const isActive = displayView === "content" && activeTab === tab.id;
            const href = tab.id === "profile" ? portalPath("?view=content") : portalPath(`?view=content&tab=${tab.id}`);

            if (view === "content") {
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={s.navItem}
                  aria-current={isActive ? "page" : undefined}
                  data-primary-active={isActive ? "true" : undefined}
                  onClick={() => {
                    setDisplayView("content");
                    setContentTab(tab.id);
                  }}
                >
                  <Icon name={tab.icon} size={17} />
                  <span className={s.navLabel}>{tab.label}</span>
                </button>
              );
            }

            return (
              <Link
                key={tab.id}
                href={href}
                className={s.navItem}
                aria-current={isActive ? "page" : undefined}
                data-primary-active={isActive ? "true" : undefined}
                onClick={() => {
                  setDisplayView("content");
                  setContentTab(tab.id);
                }}
              >
                <Icon name={tab.icon} size={17} />
                <span className={s.navLabel}>{tab.label}</span>
              </Link>
            );
          })}

          <Link
            href={portalPath("?view=socials")}
            className={s.navItem}
            aria-current={displayView === "socials" ? "page" : undefined}
            data-primary-active={displayView === "socials" ? "true" : undefined}
            onClick={() => setDisplayView("socials")}
          >
            <Icon name="share" size={17} />
            <span className={s.navLabel}>Socials</span>
          </Link>

          <Link
            href={portalPath("?view=files")}
            className={s.navItem}
            aria-current={displayView === "files" ? "page" : undefined}
            data-primary-active={displayView === "files" ? "true" : undefined}
            onClick={() => setDisplayView("files")}
          >
            <Icon name="layers" size={17} />
            <span className={s.navLabel}>Files</span>
          </Link>
        </div>
      </div>

      <div className={s.navSection}>
        <span className={s.navHeading}>Preferences</span>
        <a href={PORTFOLIO_URL} className={s.navItem}>
          <Icon name="external" size={16} />
          <span className={s.navLabel}>View portfolio</span>
        </a>
      </div>
    </nav>
  );
}

export function GoogleSignInButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className={s.googleBtn} disabled={disabled || pending} aria-busy={pending}>
      <span className={s.googleMark} aria-hidden="true">
        {pending ? (
          <span className={s.spinner} />
        ) : (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
            <path
              d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5Z"
              fill="currentColor"
              fillOpacity="0.92"
            />
            <path
              d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.2 10.2 0 0 0 12 22Z"
              fill="currentColor"
              fillOpacity="0.76"
            />
            <path
              d="M6.28 13.74a6.12 6.12 0 0 1 0-3.92V7.18H2.87a10.2 10.2 0 0 0 0 9.2l3.41-2.64Z"
              fill="currentColor"
              fillOpacity="0.6"
            />
            <path
              d="M12 5.61c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.55 14.76 1.56 12 1.56A10.2 10.2 0 0 0 2.87 7.18l3.41 2.64C7.09 7.41 9.34 5.61 12 5.61Z"
              fill="currentColor"
            />
          </svg>
        )}
      </span>
      <span className={s.googleLabel}>{pending ? "Continuing…" : "Continue with Google"}</span>
      <Icon name="chevronRight" size={15} className={s.googleArrow} />
    </button>
  );
}

export function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={s.signOutBtn}
      disabled={pending}
      aria-busy={pending}
      aria-label={pending ? "Logging out" : "Logout"}
      title={pending ? "Logging out…" : "Logout"}
    >
      {pending ? (
        <span className={s.spinner} />
      ) : (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 4h3.5A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5H14" />
          <path d="M10 16.5 5.5 12 10 7.5M5.5 12H15" />
        </svg>
      )}
    </button>
  );
}
