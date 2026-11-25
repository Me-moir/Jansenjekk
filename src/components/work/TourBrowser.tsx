"use client";

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
} from "react";
import { preconnect } from "react-dom";
import { capturesFor, type CaptureLink, type CapturePage } from "@/content/captures";
import { projectBySlug, projects, type Project, type ProjectSlug } from "@/content/projects";
import { explore, tours } from "@/content/tours";
import { isBooting, onBootReveal } from "@/lib/boot";
import { gsap } from "@/lib/gsap";
import { cx, useMediaQuery } from "@/lib/hooks";
import { Icon } from "../system/Icon";
import { abortable, Autopilot, play, sleep, type Look, type Point, type Surface, type SurfaceLink } from "./autopilot";
import { LiveBridge, safePath, safeProjectUrl, type BridgeEvent, type LiveLink, type LiveLook, type LiveState } from "./bridge";
import { LiveFrame } from "./LiveFrame";
import { createTourUi, useTourUi, type TourUi } from "./tourUi";
import s from "./TourBrowser.module.css";

/** auto: the autopilot has the controls. manual: the visitor has. resuming: the visitor left, and the autopilot is about to take back over. */
type Mode = "auto" | "manual" | "resuming";
/** What the status light says: who's flying, and whether the live site is up. */
type Status = Mode;
/** What's in the viewport: the recording, the live site on its way, or the live site. */
type Source = "snapshot" | "linking" | "live";
/**
 * The live site the autopilot drives, through the bridge each site mounts:
 * off until the window is near, connecting while its first page (and the
 * site's own loading screen) plays out unseen behind the recording, on once
 * it answers, failed for a site that never does (the tour then plays on the
 * captures).
 */
type Drive = "off" | "connecting" | "on" | "failed";
type Entry = { stack: string[]; index: number };
type Histories = Record<ProjectSlug, Entry>;

/** Viewports narrower than this show the phone capture, as a real browser would. */
const LAYOUT_BREAK = 640;
/** How long to wait for a live page's `load` before revealing it anyway (sites streaming media fire it late). */
const LIVE_REVEAL_BY = 3500;
/** How long after the pointer leaves before the autopilot takes back over. */
const RESUME_AFTER = 2400;
/** The same after a spell on the live site, which closes when the autopilot takes over. */
const RESUME_AFTER_LIVE = 3600;
/** How long a site has to answer the bridge before the tour plays on the captures instead. */
const DRIVE_CONNECT = 20000;
/** The same, counted from when the page has loaded: a site without the bridge is known by then. */
const DRIVE_ANSWER_AFTER_LOAD = 5000;
/** How long to wait for a site's own loading screen to finish before showing it anyway. */
const DRIVE_SPLASH = 15000;
/** How long to wait for a page the autopilot opened to arrive. */
const DRIVE_ROUTE = 7000;
/** The CSS widths the live site is laid out at. */
const DESKTOP_W = 1280;
const PHONE_W = 390;
/** On a touch screen without the live site, how long without a touch before the autopilot takes back over. */
const TOUCH_IDLE = 9000;

const STATUS_LABEL: Record<Status, string> = {
  auto: "Autopilot",
  manual: "",
  resuming: "Re-engaging",
};

/**
 * Where each site runs live. NEXT_PUBLIC_WORK_LIVE_ORIGINS can point sites
 * elsewhere for testing, e.g. "ranktrack=http://localhost:3001 comelec=http://localhost:3003"
 * (the site must list this portfolio in its PORTFOLIO_ORIGINS).
 */
const liveOverrides: Partial<Record<ProjectSlug, string>> = Object.fromEntries(
  (process.env.NEXT_PUBLIC_WORK_LIVE_ORIGINS ?? "")
    .split(/[\s,]+/)
    .map((pair) => pair.split("="))
    .filter(([slug, origin]) => slug && origin && URL.canParse(origin))
    .map(([slug, origin]) => [slug, new URL(origin).origin]),
);
const liveUrl = (slug: ProjectSlug) => liveOverrides[slug] ?? projectBySlug[slug].url;

const homeOf = (slug: ProjectSlug) => capturesFor(slug)[0]?.path ?? "/";
/** Where a tab opens: an embedded site's live start page (which may have no capture), or its first captured page. */
const startOf = (slug: ProjectSlug) => {
  const p = projectBySlug[slug];
  return (p.embed && p.liveStart) || homeOf(slug);
};
const hasPage = (slug: ProjectSlug, path: string) => capturesFor(slug).some((p) => p.path === path);
const nextOf = (slug: ProjectSlug) => projects[(projects.findIndex((p) => p.slug === slug) + 1) % projects.length].slug;
const freshHistories = () =>
  Object.fromEntries(projects.map((p) => [p.slug, { stack: [startOf(p.slug)], index: 0 }])) as Histories;
const pct = (n: number, of: number) => `${(n / of) * 100}%`;

/** A tab's history moved back to the nearest page that has a capture, for the tour to carry on from. */
function toCaptured(h: Histories, slug: ProjectSlug): Histories {
  const e = h[slug];
  if (hasPage(slug, e.stack[e.index])) return h;
  for (let i = e.index; i >= 0; i--) {
    if (hasPage(slug, e.stack[i])) return { ...h, [slug]: { ...e, index: i } };
  }
  return { ...h, [slug]: { stack: [homeOf(slug)], index: 0 } };
}

function firstTile(slug: ProjectSlug, path: string, mobile: boolean) {
  return capturesFor(slug).find((p) => p.path === path)?.[mobile ? "mobile" : "desktop"].tiles[0]?.src;
}

/** Fetches and decodes an image so the page it starts appears at once. Gives up after a moment. */
function warm(src: string | undefined, timeout = 1200) {
  if (!src) return Promise.resolve();
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return Promise.race([
    img.decode().catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeout)),
  ]);
}

/**
 * One browser window that holds every project, a tab each.
 *
 * While nobody is using it, an autopilot cursor demos the live site: it
 * plays the tour in tours.ts, then explores on its own. The site loads
 * unseen as the window comes near, so its own loading screen has played by
 * the time it shows, and the autopilot drives it through the bridge the site
 * mounts (bridge.ts). The moment the visitor reaches for the window, the
 * autopilot hands over and the same live page is theirs, every menu and
 * button working; when they leave, the autopilot carries on from wherever
 * they got to.
 *
 * A site that can't be framed, or doesn't answer the bridge, gets the same
 * tour on a recording of it (captures), and loads live when the visitor
 * takes over.
 */
export function TourBrowser({
  active,
  onActive,
  solo = false,
}: {
  active: ProjectSlug;
  onActive?: (slug: ProjectSlug) => void;
  /** Hold just this project: one tab, and its tour loops instead of moving on to the next site. */
  solo?: boolean;
}) {
  const uid = useId();
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)", false);
  const fine = useMediaQuery("(hover: hover) and (pointer: fine)", true);
  const [ui] = useState(createTourUi);
  const [histories, setHistories] = useState<Histories>(freshHistories);
  const [mode, setMode] = useState<Mode>("auto");
  const [live, setLive] = useState(false);
  /** The live frame that has finished loading, by key. */
  const [liveReady, setLiveReady] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const [revealed, setRevealed] = useState(() => typeof document !== "undefined" && !isBooting());
  const [reloads, setReloads] = useState(0);
  const [drive, setDrive] = useState<Drive>("off");
  /** The page the driven frame first loads, and a count that remounts it (a reload). */
  const [driveSrc, setDriveSrc] = useState({ slug: active, path: "/", gen: 0 });
  const [driveFrameEl, setDriveFrameEl] = useState<HTMLIFrameElement | null>(null);
  /** The page the live site is on, as its bridge reports it. */
  const [livePath, setLivePath] = useState<string | null>(null);

  const project = projectBySlug[active];
  const tabs = solo ? [project] : projects;
  const pages = capturesFor(active);
  const entry = histories[active];
  const path = entry.stack[entry.index];
  const page = pages.find((p) => p.path === path) ?? null;
  // Only sites that allow this portfolio to frame them can run live here.
  const canLive = project.embed === true;
  // With reduced motion there's no autopilot, so nothing to drive.
  const canDrive = canLive && !reduce;
  // Another tab (only in the shared, many-tab window) starts its own site from the beginning.
  const driveNow: Drive = driveSrc.slug === active ? drive : "off";
  const driveFrame = canDrive && (driveNow === "connecting" || driveNow === "on");
  const driving = driveFrame && drive === "on";
  const liveOn = live && canLive;
  // A page without a capture can only be shown live.
  // A driven site is the only thing in the window from the start: no recording first, then a swap.
  const showLive = driveFrame || liveOn || !page;
  const liveKey = driveFrame ? `drive:${active}:${driveSrc.gen}` : `${active}:${path}:${reloads}`;
  const liveSrc = safeProjectUrl(liveUrl(active), driveFrame ? driveSrc.path : path);
  const ready = driveFrame ? driving : liveReady === liveKey || !page;
  const layerShown = driveFrame || ready;
  const source: Source = showLive ? (ready ? "live" : "linking") : "snapshot";
  // The tour plays on the live site once it answers, or on the captures for a site that can't be driven.
  const autopilot = !reduce && (driving || (!showLive && !driveFrame));
  const engaged = mode === "auto" && revealed && autopilot;
  const entryKey = `${active}:${entry.index}:${path}`;
  const shownPath = driving ? (livePath ?? path) : path;
  const status: Status = mode;

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const addressRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const shieldRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Partial<Record<ProjectSlug, HTMLButtonElement | null>>>({});
  const engineRef = useRef<Autopilot | null>(null);
  /** Where each project's tour is up to. Outlives the engine, which restarts when the page is hidden and shown. */
  const beats = useRef<Partial<Record<ProjectSlug, number>>>({});
  const scrollMemory = useRef(new Map<string, number>());
  const navWaiters = useRef<(() => void)[]>([]);
  const modeRef = useRef<Mode>("auto");
  const handoff = useRef<Point | undefined>(undefined);
  const inside = useRef(false);
  const lastMove = useRef<{ x: number; y: number } | null>(null);
  const liveAnnounced = useRef(false);
  const timers = useRef<{ resume?: number; idle?: number; live?: number }>({});
  const scrollFrame = useRef(0);
  const bridgeRef = useRef<LiveBridge | null>(null);
  const livePathRef = useRef<string>("/");
  const routeWaiters = useRef<((state: LiveState | null) => void)[]>([]);
  const latest = useRef({
    active,
    path,
    page,
    mobile,
    fine,
    showLive,
    liveOn,
    canLive,
    canDrive,
    driving,
    driveFrame,
    reduce,
    onActive,
    solo,
  });

  useEffect(() => {
    latest.current = {
      active,
      path,
      page,
      mobile,
      fine,
      showLive,
      liveOn,
      canLive,
      canDrive,
      driving,
      driveFrame,
      reduce,
      onActive,
      solo,
    };
  });

  // Anything waiting for a page change to land resolves once it has rendered.
  useEffect(() => {
    const waiting = navWaiters.current.splice(0);
    waiting.forEach((done) => done());
  }, [active, histories]);

  useEffect(() => onBootReveal(() => setRevealed(true)), []);

  // Open connections to the sites early, so taking over brings the live site up sooner.
  useEffect(() => {
    const sites = latest.current.solo ? [projectBySlug[latest.current.active]] : projects;
    for (const p of sites) if (p.embed) preconnect(new URL(liveUrl(p.slug)).origin);
  }, []);

  // The phone capture shows when the viewport is phone-sized.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([item]) => setMobile(item.contentRect.width < LAYOUT_BREAK));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  // A page opens where it was left, or at the top the first time.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scrollMemory.current.get(entryKey) ?? 0;
  }, [entryKey, showLive, reloads]);

  // The loading bar runs while a live page is on its way.
  useEffect(() => {
    if (source === "linking") ui.set({ loading: "loading" });
  }, [source, liveKey, ui]);

  const changeMode = useCallback((next: Mode) => {
    modeRef.current = next;
    setMode(next);
  }, []);

  /* ---- Navigation ---- */

  /** Resolves once the next page change has rendered (or after a moment, if none comes). */
  const settled = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 900);
        navWaiters.current.push(() => {
          window.clearTimeout(timer);
          resolve();
        });
      }),
    [],
  );

  const navigate = useCallback(
    async (to: string) => {
      const { active: slug, mobile: phone, path: from } = latest.current;
      if (to === from) {
        scrollerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      ui.set({ loading: "loading" });
      await warm(firstTile(slug, to, phone));
      const done = settled();
      setHistories((h) => {
        const e = h[slug];
        return { ...h, [slug]: { stack: [...e.stack.slice(0, e.index + 1), to], index: e.index + 1 } };
      });
      await done;
      // On the live site the bar finishes when the live page has loaded.
      if (!latest.current.liveOn) ui.set({ loading: "done" });
    },
    [settled, ui],
  );

  const openTab = useCallback(
    async (slug: ProjectSlug) => {
      const { mobile: phone, onActive: show } = latest.current;
      const home = startOf(slug);
      ui.set({ loading: "loading" });
      await warm(firstTile(slug, home, phone));
      for (const key of Array.from(scrollMemory.current.keys())) {
        if (key.startsWith(`${slug}:`)) scrollMemory.current.delete(key);
      }
      const done = settled();
      setHistories((h) => ({ ...h, [slug]: { stack: [home], index: 0 } }));
      show?.(slug);
      await done;
      ui.set({ loading: "done" });
    },
    [settled, ui],
  );

  const openLive = useCallback(
    (to: string) => {
      const slug = latest.current.active;
      setHistories((h) => {
        const e = h[slug];
        return { ...h, [slug]: { stack: [...e.stack.slice(0, e.index + 1), to], index: e.index + 1 } };
      });
      setLive(true);
      changeMode("manual");
    },
    [changeMode],
  );

  /**
   * Links in a capture: captured pages open here; anything else opens live in
   * this window, or in a new tab for a site that can't be framed.
   */
  const onLink = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const slug = latest.current.active;
      if (hasPage(slug, href)) {
        event.preventDefault();
        void navigate(href);
      } else if (projectBySlug[slug].embed) {
        event.preventDefault();
        openLive(href);
      }
    },
    [navigate, openLive],
  );

  const onLiveReady = useCallback(
    (key: string) => {
      setLiveReady(key);
      ui.set({ loading: "done" });
    },
    [ui],
  );

  const step = (delta: -1 | 1) => {
    if (driving) {
      void bridgeRef.current?.call(delta < 0 ? "back" : "forward").catch(() => undefined);
      return;
    }
    setHistories((h) => {
      const e = h[active];
      const index = e.index + delta;
      return index < 0 || index >= e.stack.length ? h : { ...h, [active]: { ...e, index } };
    });
  };

  const reload = () => {
    if (driveFrame) {
      // The live site loads again from the page it's on, loading screen and all, unseen behind the recording.
      setDriveSrc((d) => ({ slug: active, path: livePathRef.current || path, gen: d.gen + 1 }));
      setDrive("connecting");
      ui.set({ loading: "loading" });
      return;
    }
    scrollMemory.current.delete(entryKey);
    setReloads((n) => n + 1);
    // A live page drives the loading bar itself.
    if (showLive) return;
    ui.set({ loading: "loading" });
    window.setTimeout(() => ui.set({ loading: "done" }), 450);
  };

  const toggleLive = () => {
    window.clearTimeout(timers.current.live);
    changeMode("manual");
    if (!showLive) {
      setLive(true);
      return;
    }
    setLive(false);
    liveAnnounced.current = false;
    setHistories((h) => toCaptured(h, active));
  };

  const selectTab = (slug: ProjectSlug) => {
    if (slug !== active) onActive?.(slug);
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((p) => p.slug === active);
    const moves: Record<string, number> = {
      ArrowRight: (at + 1) % tabs.length,
      ArrowLeft: (at - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const slug = tabs[to].slug;
    selectTab(slug);
    tabRefs.current[slug]?.focus();
  };

  /* ---- Driving the live site ---- */

  // Load the live site as soon as the page is idle, whether or not the window is in view yet, so its own
  // loading screen has long played out by the time the visitor scrolls to it.
  useEffect(() => {
    if (!canDrive || driveNow !== "off") return;
    const start = () => {
      const now = latest.current;
      setDriveSrc((d) => ({ slug: now.active, path: now.path, gen: d.gen + 1 }));
      setDrive("connecting");
    };
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(start, 300);
    return () => clearTimeout(timer);
  }, [canDrive, driveNow]);

  /** The scrollbar's place for the live site, whose viewport is the window's, at the width the site is laid out at. */
  const liveScroll = useCallback((y: number, max: number) => {
    const vp = viewportRef.current;
    const frameW = latest.current.mobile ? PHONE_W : DESKTOP_W;
    const k = vp ? Math.min(1, vp.clientWidth / frameW) : 1;
    const viewH = vp ? vp.clientHeight / k : 0;
    return { scroll: max > 0 ? y / max : 0, view: max > 0 && viewH > 0 ? viewH / (viewH + max) : 1 };
  }, []);

  /** The live site has reached a page. */
  const arrived = useCallback(
    (state: LiveState) => {
      const nextPath = safePath(state.path);
      const nextState = nextPath === state.path ? state : { ...state, path: nextPath };
      livePathRef.current = nextPath;
      setLivePath(nextPath);
      ui.set(liveScroll(nextState.y, nextState.max));
      // The recording underneath follows along where it can, so a fallback to it picks up on the same page.
      const slug = latest.current.active;
      if (hasPage(slug, nextPath) && latest.current.path !== nextPath) {
        setHistories((h) => {
          const e = h[slug];
          return { ...h, [slug]: { stack: [...e.stack.slice(0, e.index + 1), nextPath], index: e.index + 1 } };
        });
      }
      routeWaiters.current.splice(0).forEach((done) => done(nextState));
    },
    [ui, liveScroll],
  );

  const onBridgeEvent = useCallback(
    (event: BridgeEvent) => {
      if (event.event === "scroll") ui.set(liveScroll(event.y, event.max));
      else if (event.event === "leaving") ui.set({ loading: "loading" });
      else arrived(event);
    },
    [arrived, ui, liveScroll],
  );

  /** Resolves when the live site next reaches a page (null if it doesn't in time). */
  const waitRoute = useCallback(
    (ms: number) =>
      new Promise<LiveState | null>((resolve) => {
        const done = (state: LiveState | null) => {
          window.clearTimeout(timer);
          resolve(state);
        };
        const timer = window.setTimeout(() => {
          routeWaiters.current = routeWaiters.current.filter((w) => w !== done);
          resolve(null);
        }, ms);
        routeWaiters.current.push(done);
      }),
    [],
  );

  // Talk to the driven frame: wait for it to answer and for its loading screen to finish, then reveal it.
  useEffect(() => {
    if (!driveFrame || !driveFrameEl) return;
    const frame = driveFrameEl;
    const bridge = new LiveBridge(frame, new URL(liveUrl(driveSrc.slug)).origin, onBridgeEvent);
    bridgeRef.current = bridge;
    let cancelled = false;
    let connected = false;
    let answered = false;
    let giveUp = 0;

    const fallbackToCapture = () => {
      if (cancelled) return;
      setHistories((h) => toCaptured(h, driveSrc.slug));
      setDrive("failed");
    };

    const settle = async (state: LiveState) => {
      const until = performance.now() + DRIVE_SPLASH;
      while (state.busy && performance.now() < until) {
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        if (cancelled) return null;
        state = await bridge.call<LiveState>("ping", {}, 1500).catch(() => state);
      }
      return state;
    };

    const connect = async () => {
      try {
        const first = await bridge.connect(connected ? DRIVE_CONNECT / 2 : DRIVE_CONNECT);
        answered = true;
        let state = await settle(first);
        if (!state || cancelled) return;
        // The visitor may have opened another recorded page while the site loaded.
        const want = latest.current.path;
        if (!connected && want !== state.path) {
          const arrival = waitRoute(DRIVE_ROUTE);
          const went = await bridge.call<boolean>("go", { path: want }).catch(() => false);
          if (went) state = (await arrival) ?? state;
          if (cancelled) return;
        }
        connected = true;
        arrived(state);
        ui.set({ loading: "done" });
        setDrive("on");
      } catch {
        if (!connected) fallbackToCapture();
      }
    };
    void connect();

    // A link that loads a whole new page in the frame brings a new bridge with it: connect again.
    const onLoad = () => {
      if (connected) {
        void connect();
        return;
      }
      window.clearTimeout(giveUp);
      giveUp = window.setTimeout(() => {
        if (!answered) fallbackToCapture();
      }, DRIVE_ANSWER_AFTER_LOAD);
    };
    frame.addEventListener("load", onLoad);
    return () => {
      cancelled = true;
      window.clearTimeout(giveUp);
      frame.removeEventListener("load", onLoad);
      bridge.destroy();
      if (bridgeRef.current === bridge) bridgeRef.current = null;
      routeWaiters.current.splice(0).forEach((done) => done(null));
    };
  }, [driveFrame, driveFrameEl, driveSrc, onBridgeEvent, arrived, waitRoute, ui]);

  /** The live site, driven through its bridge. */
  const liveSurface = useMemo<Surface>(() => {
    const toLook = (l: LiveLook): Look => {
      const vp = viewportRef.current;
      const k = vp && l.vw ? Math.min(1, vp.clientWidth / l.vw) : 1;
      return {
        layout: l.vw < LAYOUT_BREAK ? "mobile" : "desktop",
        path: l.path,
        links: l.links,
        pageW: l.vw,
        k,
        scroll: l.y,
        viewH: l.vh,
        max: l.max,
      };
    };
    const idOf = (link: SurfaceLink) => (link as Partial<LiveLink>).id;
    return {
      kind: "live",
      path: () => livePathRef.current,
      look: async () => {
        const bridge = bridgeRef.current;
        if (!bridge) return null;
        try {
          return toLook(await bridge.call<LiveLook>("look", {}, 3000));
        } catch {
          return null;
        }
      },
      scrollTo: async (y, ms, _flick, signal) => {
        const bridge = bridgeRef.current;
        if (!bridge) return;
        const stop = () => void bridge.call("stop").catch(() => undefined);
        signal.addEventListener("abort", stop, { once: true });
        try {
          await abortable(bridge.call("scroll", { y, ms }, ms + 5000).catch(() => undefined), signal);
        } finally {
          signal.removeEventListener("abort", stop);
        }
      },
      // The site's own hover effects, switched on by its bridge.
      hover: (link) => {
        const id = link ? idOf(link) : undefined;
        void bridgeRef.current?.call("hover", { link: id ?? null }).catch(() => undefined);
      },
      open: async (link, signal) => {
        const bridge = bridgeRef.current;
        if (!bridge) return;
        const arrival = waitRoute(DRIVE_ROUTE);
        const opened = await abortable(bridge.call<boolean>("click", { link: idOf(link) }).catch(() => false), signal);
        if (!opened) return;
        await abortable(arrival, signal);
        await sleep(350, signal);
      },
      can: () => true,
      go: async (to, signal) => {
        const bridge = bridgeRef.current;
        if (!bridge) return;
        if (to === livePathRef.current) {
          await abortable(bridge.call("scroll", { y: 0, ms: 700 }).catch(() => undefined), signal);
          return;
        }
        const arrival = waitRoute(DRIVE_ROUTE);
        const went = await abortable(bridge.call<boolean>("go", { path: to }).catch(() => false), signal);
        if (!went) return;
        await abortable(arrival, signal);
        await sleep(350, signal);
      },
    };
  }, [waitRoute]);

  /** The recording, for a site that can't be driven. */
  const snapshotSurface = useMemo<Surface>(() => {
    const toLink = ([x, y, w, h, href, label]: CaptureLink): SurfaceLink => ({ x, y, w, h, path: href, label });
    const view = (): Look | null => {
      const now = latest.current;
      const sc = scrollerRef.current;
      if (!now.page || !sc) return null;
      const layout = now.mobile ? "mobile" : "desktop";
      const variant = now.page[layout];
      const k = sc.clientWidth / variant.w;
      if (!k) return null;
      return {
        layout,
        path: now.path,
        links: variant.links.map(toLink),
        pageW: variant.w,
        k,
        scroll: sc.scrollTop / k,
        viewH: sc.clientHeight / k,
        max: Math.max(0, sc.scrollHeight - sc.clientHeight) / k,
      };
    };
    return {
      kind: "snapshot",
      path: () => latest.current.path,
      look: async () => view(),
      scrollTo: async (y, ms, flick, signal) => {
        const sc = scrollerRef.current;
        const v = view();
        if (!sc || !v) return;
        await play(
          gsap.to(sc, { scrollTop: y * v.k, duration: ms / 1000, ease: flick ? "power3.out" : "power2.inOut" }),
          signal,
        );
      },
      // A picture of a page has no hover effects to switch on.
      hover: () => undefined,
      open: async (link) => {
        if (hasPage(latest.current.active, link.path)) await navigate(link.path);
      },
      can: (to) => hasPage(latest.current.active, to),
      go: (to) => navigate(to),
      preload: (to) => void warm(firstTile(latest.current.active, to, latest.current.mobile)),
    };
  }, [navigate]);

  /* ---- Handing over ---- */

  /** A point on the page in the window's own pixels (the window may be tilted or scaled). */
  const toLocal = useCallback((clientX: number, clientY: number): Point | undefined => {
    const root = rootRef.current;
    if (!root) return undefined;
    const rect = root.getBoundingClientRect();
    if (!rect.width || !rect.height) return undefined;
    return {
      x: ((clientX - rect.left) * root.offsetWidth) / rect.width,
      y: ((clientY - rect.top) * root.offsetHeight) / rect.height,
    };
  }, []);

  /** Hands the controls back: the live site closes and the tour carries on from the captured page. */
  const resume = useCallback(() => {
    const slug = latest.current.active;
    window.clearTimeout(timers.current.resume);
    window.clearTimeout(timers.current.idle);
    window.clearTimeout(timers.current.live);
    liveAnnounced.current = false;
    setLive(false);
    setHistories((h) => toCaptured(h, slug));
    changeMode("auto");
  }, [changeMode]);

  const scheduleResume = useCallback(() => {
    window.clearTimeout(timers.current.resume);
    window.clearTimeout(timers.current.idle);
    window.clearTimeout(timers.current.live);
    // With reduced motion there's no autopilot to hand back to.
    if (latest.current.reduce || modeRef.current === "auto") return;
    changeMode("resuming");
    const { liveOn: wasLive, driving: wasDriving } = latest.current;
    timers.current.resume = window.setTimeout(resume, wasLive || wasDriving ? RESUME_AFTER_LIVE : RESUME_AFTER);
  }, [changeMode, resume]);

  /**
   * On a touch screen there's no "leaving", so without the live site the
   * autopilot comes back after a quiet spell. The live site keeps its touches
   * to itself, so there the cue is scrolling past the window or tapping
   * outside it instead.
   */
  const armIdle = useCallback(() => {
    const { fine: precise, canLive: framed } = latest.current;
    if (precise || framed) return;
    window.clearTimeout(timers.current.idle);
    timers.current.idle = window.setTimeout(scheduleResume, TOUCH_IDLE);
  }, [scheduleResume]);

  /** The pointer has left the window: the autopilot takes back over after a moment, unless a key is in use inside. */
  const leave = useCallback(
    (clientX: number, clientY: number) => {
      inside.current = false;
      lastMove.current = null;
      window.clearTimeout(timers.current.live);
      if (modeRef.current !== "manual") return;
      const focused = document.activeElement;
      if (
        focused &&
        focused.tagName !== "IFRAME" &&
        rootRef.current?.contains(focused) &&
        focused.matches(":focus-visible")
      ) {
        return;
      }
      handoff.current = toLocal(clientX, clientY);
      scheduleResume();
    },
    [scheduleResume, toLocal],
  );

  /**
   * Takes the controls from the autopilot: a click or tap on the window, or
   * keyboard focus. `go` is when a recording's live site loads: at once, or
   * only when asked (keyboard focus, so tabbing past the window doesn't load a
   * whole site).
   */
  const take = (at: Point | undefined, go: "now" | "later") => {
    window.clearTimeout(timers.current.resume);
    const was = modeRef.current;
    if (was === "manual") return;
    handoff.current = at;
    changeMode("manual");
    armIdle();
    // A driven site is already live (or on its way): taking over just hands it over.
    const linking = canLive && !showLive && !driveFrame && go !== "later";
    // The tour's caption steps aside while the visitor drives.
    ui.hideCaption();
    if (!linking) return;
    window.clearTimeout(timers.current.live);
    setLive(true);
  };

  /*
   * While the autopilot flies, the visitor's pointer only passes over the
   * window: the pane over the site catches it (so the wheel still scrolls the
   * portfolio), and its position goes to the site's bridge, which shows the
   * site's own hover effects under it and says which cursor to show.
   */
  const pointerAt = useRef<{ x: number; y: number } | null>(null);
  const pointerSending = useRef(false);

  /** A point on the page in the live site's own CSS pixels, or null off it. */
  const toSite = (clientX: number, clientY: number) => {
    const frame = driveFrameEl;
    if (!frame) return null;
    const rect = frame.getBoundingClientRect();
    const viewport = viewportRef.current?.getBoundingClientRect();
    if (!rect.width || !rect.height || !viewport) return null;
    if (clientX < viewport.left || clientX > viewport.right || clientY < viewport.top || clientY > viewport.bottom) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * frame.offsetWidth,
      y: ((clientY - rect.top) / rect.height) * frame.offsetHeight,
    };
  };

  const sendPointer = () => {
    const bridge = bridgeRef.current;
    if (!bridge || pointerSending.current) return;
    const sent = pointerAt.current;
    pointerSending.current = true;
    bridge
      .call<{ cursor: string }>("pointer", sent ?? { x: null, y: null }, 1500)
      .then((reply) => {
        if (shieldRef.current) shieldRef.current.style.cursor = sent ? reply.cursor : "";
      })
      .catch(() => undefined)
      .finally(() => {
        pointerSending.current = false;
        // Only the latest position matters: catch up if the pointer moved meanwhile.
        if (pointerAt.current !== sent) sendPointer();
      });
  };

  const passPointer = (clientX: number | null, clientY: number | null) => {
    if (!driving) return;
    const at = clientX === null || clientY === null ? null : toSite(clientX, clientY);
    if (at === null && pointerAt.current === null) return;
    pointerAt.current = at;
    sendPointer();
  };

  // Scrolled out of sight: the visitor has moved on, so the tour takes back over.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let inView = false;
    const update = () => engineRef.current?.setVisible(inView && document.visibilityState === "visible");
    const observer = new IntersectionObserver(
      ([item]) => {
        inView = item.intersectionRatio >= 0.35;
        update();
        if (item.intersectionRatio < 0.12 && modeRef.current !== "auto" && !latest.current.reduce) {
          handoff.current = undefined;
          resume();
        }
      },
      { threshold: [0, 0.12, 0.35, 0.7] },
    );
    observer.observe(root);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [resume]);

  // The pointer can leave straight out of the live site, whose events this page never sees,
  // so any movement elsewhere on the page counts as leaving too. A tap outside does on touch screens.
  useEffect(() => {
    const outside = (event: PointerEvent) =>
      event.target instanceof Node && !(rootRef.current?.contains(event.target) ?? true);
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && outside(event) && (inside.current || modeRef.current === "manual")) {
        leave(event.clientX, event.clientY);
      }
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" && outside(event) && modeRef.current === "manual") scheduleResume();
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [leave, scheduleResume]);

  // The engine, rebuilt whenever the page is shown again.
  useEffect(() => {
    const root = rootRef.current;
    const cursor = cursorRef.current;
    const ripple = rippleRef.current;
    if (!root || !cursor || !ripple) return;
    const engine = new Autopilot(
      {
        root,
        cursor,
        ripple,
        ui,
        viewport: () => viewportRef.current,
        tab: (slug) => tabRefs.current[slug] ?? null,
        address: () => addressRef.current,
        current: () => {
          const now = latest.current;
          return { slug: now.active, domain: projectBySlug[now.active].domain, touch: !now.fine };
        },
        surface: () => {
          const now = latest.current;
          if (now.driving) return liveSurface;
          // While the live site loads, or once the visitor has it, there's no recording to drive.
          if (now.driveFrame || now.showLive || !now.page) return null;
          return snapshotSurface;
        },
        tour: (slug) => tours[slug] ?? [],
        explore: (slug) => explore[slug],
        next: (slug) => (latest.current.solo ? slug : nextOf(slug)),
        openTab,
      },
      beats.current,
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [openTab, ui, liveSurface, snapshotSurface]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const at = handoff.current;
    handoff.current = undefined;
    if (engaged) engine.engage(at);
    else engine.disengage(at);
  }, [engaged]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      window.clearTimeout(pending.resume);
      window.clearTimeout(pending.idle);
      window.clearTimeout(pending.live);
      cancelAnimationFrame(scrollFrame.current);
    };
  }, []);

  // Warm each tab's first page once the tour is under way, so switching tabs is instant.
  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(() => {
      const warmUp = latest.current.solo ? [projectBySlug[latest.current.active]] : projects;
      for (const p of warmUp) void warm(firstTile(p.slug, homeOf(p.slug), latest.current.mobile), 4000);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [revealed]);

  /** The scrollbar's place for the recording. */
  function measureScroller() {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const max = scroller.scrollHeight - scroller.clientHeight;
    ui.set({
      scroll: max > 0 ? scroller.scrollTop / max : 0,
      view: max > 0 ? scroller.clientHeight / scroller.scrollHeight : 1,
    });
  }

  // A new page (or a new size) changes how long the page is.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || source === "live") return;
    const frame = requestAnimationFrame(measureScroller);
    const observer = new ResizeObserver(() => {
      if (!latest.current.driving) measureScroller();
    });
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryKey, reloads, source, mobile]);

  const onScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scrollMemory.current.set(entryKey, scroller.scrollTop);
    if (modeRef.current === "manual") armIdle();
    // The live site reports its own scroll position.
    if (scrollFrame.current || latest.current.driving) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0;
      measureScroller();
    });
  };

  // The pane also sits over a driven site still loading, so the wheel keeps scrolling the portfolio.
  const shielded = mode !== "manual" && (autopilot || driveFrame);
  const canBack = entry.index > 0;
  const canForward = entry.index < entry.stack.length - 1;

  return (
    <div
      ref={rootRef}
      className={s.window}
      data-solo={solo || undefined}
      data-mode={reduce ? "off" : mode}
      data-live={showLive}
      // Passing over the window leaves the autopilot flying; the site still answers the pointer with its hovers.
      onPointerMove={(event) => {
        if (event.pointerType === "touch") return;
        inside.current = true;
        lastMove.current = { x: event.clientX, y: event.clientY };
        if (modeRef.current !== "manual") passPointer(event.clientX, event.clientY);
      }}
      onPointerEnter={(event) => {
        // Coming back before the autopilot re-engages keeps the controls.
        if (event.pointerType === "touch") return;
        inside.current = true;
        if (modeRef.current === "resuming") take(toLocal(event.clientX, event.clientY), "now");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "touch") return;
        passPointer(null, null);
        leave(event.clientX, event.clientY);
      }}
      onPointerDown={(event) => {
        if (event.pointerType === "touch" && modeRef.current === "manual") armIdle();
      }}
      // Only a click or tap on the window takes the controls (a swipe doesn't: it scrolls the page).
      // A click on the site goes on to whatever was under it.
      onClickCapture={(event) => {
        if (modeRef.current === "manual") return;
        const onSite = driving && event.target === shieldRef.current ? toSite(event.clientX, event.clientY) : null;
        take(toLocal(event.clientX, event.clientY), "now");
        pointerAt.current = null;
        if (shieldRef.current) shieldRef.current.style.cursor = "";
        if (onSite) void bridgeRef.current?.call("clickAt", onSite).catch(() => undefined);
      }}
      onFocus={(event) => {
        if (event.target.tagName !== "IFRAME" && event.target.matches(":focus-visible")) take(undefined, "later");
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && rootRef.current?.contains(next)) return;
        if (!inside.current && modeRef.current === "manual" && fine) scheduleResume();
      }}
    >
      {/* Tabs, when there is more than one site to choose between */}
      {!solo && (
        <div className={s.tabstrip}>
          <div className={s.tabs} role="tablist" aria-label={solo ? project.name : "Projects"}>
            {tabs.map((p) => {
              const selected = p.slug === active;
              return (
                <button
                  key={p.slug}
                  ref={(el) => {
                    tabRefs.current[p.slug] = el;
                  }}
                  id={`${uid}-tab-${p.slug}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`${uid}-panel`}
                  tabIndex={selected ? 0 : -1}
                  className={s.tab}
                  onClick={() => selectTab(p.slug)}
                  onKeyDown={onTabKey}
                >
                  <span className={s.tabLabel}>{p.name}</span>
                  <TabProgress ui={ui} slug={p.slug} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className={s.toolbar}>
        <div className={s.nav}>
          <button type="button" disabled={!canBack && !driving} onClick={() => step(-1)} aria-label="Back">
            <Icon name="chevronLeft" size={17} strokeWidth={2} />
          </button>
          <button
            type="button"
            disabled={!canForward && !driving}
            onClick={() => step(1)}
            aria-label="Forward"
            className={s.forward}
          >
            <Icon name="chevronRight" size={17} strokeWidth={2} />
          </button>
          <button type="button" onClick={reload} aria-label="Reload" className={s.reload}>
            <Icon name="reset" size={15} strokeWidth={2} />
          </button>
        </div>
        <Address
          ref={addressRef}
          ui={ui}
          domain={project.domain}
          path={shownPath}
          known={source !== "live" || driving}
        />
        <div className={s.tools}>
          {/* Nothing to say while the visitor has the controls. */}
          {!reduce && status !== "manual" && (
            <StatusPill status={status} resumeMs={liveOn || driving ? RESUME_AFTER_LIVE : RESUME_AFTER} />
          )}
          {/* A driven site is live already. */}
          {canLive && !driveFrame && (
            <button
              type="button"
              className={s.liveToggle}
              aria-pressed={showLive}
              onClick={toggleLive}
              title={showLive ? "Back to the recorded tour" : "Load the live site in this window"}
            >
              <span className={s.liveLight} aria-hidden="true" />
              Live<span className="visually-hidden"> site in this window</span>
            </button>
          )}
          <a
            className={s.tool}
            href={safeProjectUrl(project.url, shownPath)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${project.domain}${shownPath === "/" ? "" : shownPath} in a new tab`}
          >
            <Icon name="external" size={15} />
          </a>
        </div>
      </div>

      {/* The page: the recording, with the live site over it once it has loaded */}
      <div
        ref={viewportRef}
        id={`${uid}-panel`}
        role={solo ? "region" : "tabpanel"}
        aria-label={solo ? project.name : undefined}
        aria-labelledby={solo ? undefined : `${uid}-tab-${active}`}
        className={s.viewport}
        data-source={source}
      >
        {page && !driveFrame && (
          <div
            ref={scrollerRef}
            className={s.scroller}
            onScroll={onScroll}
            inert={source === "live" ? true : undefined}
          >
            <CaptureView key={`${entryKey}:${reloads}`} project={project} page={page} ui={ui} onLink={onLink} />
          </div>
        )}
        {(showLive || driveFrame) && (
          <div className={s.liveLayer} data-ready={layerShown} data-drive={driveFrame}>
            <LiveFrame
              key={liveKey}
              src={liveSrc}
              title={`${project.name}, live`}
              width={mobile ? PHONE_W : DESKTOP_W}
              cover={driveFrame || !page}
              readyAfter={LIVE_REVEAL_BY}
              onReady={driveFrame ? undefined : () => onLiveReady(liveKey)}
              onFrame={driveFrame ? setDriveFrameEl : undefined}
            />
          </div>
        )}
        {showLive && page && !driveFrame && <span key={liveKey} className={s.scanline} data-ready={ready} aria-hidden="true" />}
        {shielded && <div ref={shieldRef} className={s.shield} aria-hidden="true" />}
        <ScrollThumb ui={ui} />
        <LoadBar ui={ui} />
      </div>


      {/* The autopilot's cursor */}
      <div ref={cursorRef} className={s.ghost} data-kind={fine ? "arrow" : "touch"} aria-hidden="true">
        <svg className={s.arrow} viewBox="0 0 20 28" width="20" height="28">
          <path
            d="M3 2v19.2l4.8-4.2 3.4 7.8 3.1-1.3-3.4-7.7h5.9Z"
            fill="#111113"
            stroke="#fff"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        <span className={s.fingertip} />
        <span className={s.tag}>Autopilot</span>
      </div>
      <span ref={rippleRef} className={s.ripple} aria-hidden="true" />
    </div>
  );
}

/* ---- Pieces ---- */

const LAYOUTS = ["desktop", "mobile"] as const;

/** A captured page in both layouts (CSS shows the one that fits), with its links laid over it. */
const CaptureView = memo(function CaptureView({
  project,
  page,
  ui,
  onLink,
}: {
  project: Project;
  page: CapturePage;
  ui: TourUi;
  onLink: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  return (
    <div className={s.page}>
      {LAYOUTS.map((layout) => {
        const v = page[layout];
        return (
          <div key={layout} className={s.layout} data-layout={layout} style={{ aspectRatio: `${v.w} / ${v.h}` }}>
            {v.tiles.map((tile, i) => (
              // Pre-cut WebP captures skip the image optimiser.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={tile.src}
                src={tile.src}
                alt={i === 0 ? `${project.name}: ${page.label} (${layout} layout, captured)` : ""}
                width={v.w}
                height={tile.h}
                loading="lazy"
                decoding="async"
                draggable={false}
                className={s.tile}
              />
            ))}
            {v.links.map(([x, y, w, h, href], i) =>
              // Copies parked off the page (marquees) aren't reachable.
              x < 0 || x + w > v.w + 1 ? null : (
                <a
                  key={i}
                  href={project.url + href}
                  target="_blank"
                  rel="noreferrer"
                  tabIndex={-1}
                  aria-hidden="true"
                  className={s.hot}
                  data-in-place={hasPage(project.slug, href)}
                  style={{ left: pct(x, v.w), top: pct(y, v.h), width: pct(w, v.w), height: pct(h, v.h) }}
                  onClick={(event) => onLink(event, href)}
                  onMouseEnter={() =>
                    ui.set({
                      status: `${project.domain}${href}${
                        hasPage(project.slug, href) ? "" : project.embed ? "  ·  opens live" : "  ·  opens in a new tab"
                      }`,
                    })
                  }
                  onMouseLeave={() => ui.set({ status: null })}
                />
              ),
            )}
          </div>
        );
      })}
    </div>
  );
});

function Address({
  ref,
  ui,
  domain,
  path,
  known,
}: {
  ref: Ref<HTMLDivElement>;
  ui: TourUi;
  domain: string;
  path: string;
  /** Whether the page on screen is known (a live site without the bridge keeps its navigation to itself). */
  known: boolean;
}) {
  const typing = useTourUi(ui, "typing");
  return (
    <div ref={ref} className={s.address} data-editing={typing !== null}>
      {typing ? (
        <span className={s.field}>
          {typing.all ? (
            <mark>{domain + (path === "/" ? "" : path)}</mark>
          ) : (
            <>
              {typing.typed}
              {typing.completion ? <mark>{typing.completion}</mark> : <i className={s.caret} />}
            </>
          )}
        </span>
      ) : (
        <>
          <Icon name="lock" size={11} strokeWidth={2.4} className={s.lock} />
          <span className={s.domain}>{domain}</span>
          {path !== "/" && known && <span className={s.path}>{path}</span>}
        </>
      )}
    </div>
  );
}

function TabProgress({ ui, slug }: { ui: TourUi; slug: ProjectSlug }) {
  const progress = useTourUi(ui, "progress")[slug] ?? 0;
  return <span className={s.tabProgress} style={{ "--p": progress } as CSSProperties} aria-hidden="true" />;
}

function StatusPill({ status, resumeMs }: { status: Status; resumeMs: number }) {
  return (
    <span
      className={cx("hud", s.pill)}
      data-state={status}
      style={{ "--resume": `${resumeMs}ms` } as CSSProperties}
      aria-live="polite"
    >
      <span className={s.pillLight} aria-hidden="true" />
      <span className={s.pillText}>{STATUS_LABEL[status]}</span>
    </span>
  );
}

/**
 * The window's scrollbar: a 1.5px hairline drawn here, since browsers won't all draw a native one that thin
 * (Firefox only offers "thin", and the live sites hide their own).
 */
function ScrollThumb({ ui }: { ui: TourUi }) {
  const scroll = useTourUi(ui, "scroll");
  const view = useTourUi(ui, "view");
  return (
    <span
      className={s.scrollbar}
      data-hidden={view >= 0.999}
      style={{ "--scroll": scroll, "--view": Math.max(view, 0.06) } as CSSProperties}
      aria-hidden="true"
    />
  );
}

function LoadBar({ ui }: { ui: TourUi }) {
  const loading = useTourUi(ui, "loading");
  return <span className={s.loadbar} data-state={loading} aria-hidden="true" />;
}
