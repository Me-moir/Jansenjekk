import type { ProjectSlug } from "@/content/projects";
import type { ExploreRules, LinkMatch, TourBeat, TourStep } from "@/content/tours";
import { CustomEase, gsap } from "@/lib/gsap";
import type { TourUi } from "./tourUi";

/**
 * The autopilot: a scripted cursor that plays the tours in tours.ts inside
 * the tour browser, then explores the site on its own.
 *
 * It drives a `Surface`: the live site itself, through the bridge each site
 * mounts (bridge.ts), or, for a site that doesn't answer, the captures of
 * it. Either way it asks the surface where the links are and works every
 * position out from that and the browser's own layout.
 *
 * It runs as one async loop that any moment can interrupt: `disengage()`
 * aborts whatever step is in flight, and `engage()` picks the tour up again
 * from whatever page is on screen.
 */

export type Point = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };

/** A link on the page, in page pixels. `fixed` links sit in a fixed bar and don't scroll with the page. */
export type SurfaceLink = {
  x: number;
  y: number;
  w: number;
  h: number;
  path: string;
  label: string;
  fixed?: boolean;
};

/** What a surface shows right now. Lengths are page pixels. */
export type Look = {
  layout: "desktop" | "mobile";
  path: string;
  links: SurfaceLink[];
  /** Width of the page. */
  pageW: number;
  /** Rendered pixels (in the window) per page pixel. */
  k: number;
  scroll: number;
  viewH: number;
  max: number;
};

/** What the autopilot drives: the live site or the captures of it. */
export type Surface = {
  kind: "live" | "snapshot";
  path: () => string;
  look: () => Promise<Look | null>;
  /** Scrolls the page to `y` (page pixels) over `ms`; `flick` coasts to a stop, as a page flicked on a touch screen does. */
  scrollTo: (y: number, ms: number, flick: boolean, signal: AbortSignal) => Promise<void>;
  /** Lights a link up as the pointer rests on it, or clears it. */
  hover: (link: SurfaceLink | null, look: Look | null) => void;
  /** Clicks a link; resolves once the page it opens is on screen. */
  open: (link: SurfaceLink, signal: AbortSignal) => Promise<void>;
  /** Whether `go` can show this page. */
  can: (path: string) => boolean;
  /** Opens a page as if typed into the address bar; resolves once it's on screen. */
  go: (path: string, signal: AbortSignal) => Promise<void>;
  /** Warms a page up ahead of a click, as a browser prefetches on hover. */
  preload?: (path: string) => void;
};

export type AutopilotHost = {
  /** The browser window. Positions are measured from its top left, in its own (untransformed) pixels. */
  root: HTMLElement;
  /** The scripted cursor and its click ripple. */
  cursor: HTMLElement;
  ripple: HTMLElement;
  viewport: () => HTMLElement | null;
  tab: (slug: ProjectSlug) => HTMLElement | null;
  address: () => HTMLElement | null;
  /** What the browser is showing right now. */
  current: () => {
    slug: ProjectSlug;
    domain: string;
    /** The visitor's screen is touch-first, so the cursor is a fingertip. */
    touch: boolean;
  };
  surface: () => Surface | null;
  tour: (slug: ProjectSlug) => TourBeat[];
  explore: (slug: ProjectSlug) => ExploreRules;
  next: (slug: ProjectSlug) => ProjectSlug;
  /** Brings a tab to the front at its first page; resolves once it's on screen. */
  openTab: (slug: ProjectSlug) => Promise<void>;
  ui: TourUi;
};

const STOPPED = "AutopilotStopped";
const stopped = () => Object.assign(new Error("The autopilot was disengaged."), { name: STOPPED });
export const isStopped = (error: unknown) => error instanceof Error && error.name === STOPPED;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];

export function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(stopped());
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(stopped());
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Rejects as soon as the run is aborted, whatever `promise` is doing. */
export function abortable<T>(promise: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(stopped());
    const onAbort = () => reject(stopped());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/** Plays a tween or timeline to the end, or kills it when the run is aborted. */
export function play(animation: gsap.core.Animation, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      animation.kill();
      return reject(stopped());
    }
    const onAbort = () => {
      animation.kill();
      reject(stopped());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    animation.eventCallback("onComplete", () => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    });
  });
}

/**
 * An element's box relative to `root`, from layout offsets, so a transform on
 * the window (the scroll-linked tilt) doesn't skew it. Positioned ancestors
 * that scroll are allowed for.
 */
function boxIn(el: HTMLElement, root: HTMLElement): Box {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    x += node.offsetLeft;
    y += node.offsetTop;
    const parent = node.offsetParent as HTMLElement | null;
    if (parent && parent !== root) {
      x -= parent.scrollLeft;
      y -= parent.scrollTop;
    }
    node = parent;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** Starts slow, travels fast, then settles in: a hand moving a mouse. */
function pointerEase() {
  return CustomEase.get("pointer") ?? CustomEase.create("pointer", "0.42, 0, 0.16, 1");
}

/** The middle of a link's text, shortened for a caption. */
const shortLabel = (label: string) => (label.length > 46 ? `${label.slice(0, 45).trimEnd()}…` : label);

export class Autopilot {
  private host: AutopilotHost;
  /** The beat each project's tour is on, owned by the component so it survives a remount. */
  private beats: Partial<Record<ProjectSlug, number>>;
  /** How many pages the autopilot has explored on its own since each tour ended. */
  private hops: Partial<Record<ProjectSlug, number>> = {};
  /** Pages already explored, so it keeps finding new ones. */
  private seen = new Set<string>();
  private pos: Point = { x: 0, y: 0 };
  private placed = false;
  private visible = false;
  private started = false;
  private run: AbortController | null = null;
  private waiters = new Set<() => void>();

  constructor(host: AutopilotHost, beats: Partial<Record<ProjectSlug, number>>) {
    this.host = host;
    this.beats = beats;
    pointerEase();
  }

  private get touch() {
    return this.host.current().touch;
  }

  get engaged() {
    return this.run !== null;
  }

  /** Takes the controls: the cursor appears (at `from`, if given) and the tour carries on. */
  engage(from?: Point) {
    if (this.run) return;
    const run = new AbortController();
    this.run = run;
    const { cursor, root } = this.host;
    if (from) {
      this.pos = { x: clamp(from.x, 8, root.offsetWidth - 8), y: clamp(from.y, 8, root.offsetHeight - 8) };
    } else if (!this.placed) {
      const vp = this.host.viewport();
      const b = vp ? boxIn(vp, root) : { x: 0, y: 0, w: root.offsetWidth, h: root.offsetHeight };
      this.pos = { x: b.x + b.w * 0.66, y: b.y + b.h * 0.58 };
    }
    this.placed = true;
    this.paint();
    cursor.dataset.shown = "true";
    this.loop(run.signal)
      .catch((error) => {
        if (!isStopped(error)) console.error(error);
      })
      .finally(() => {
        if (this.run === run) {
          this.run = null;
          cursor.dataset.shown = "false";
        }
      });
  }

  /** Hands the controls over. With `to`, the cursor glides into the visitor's pointer as it fades. */
  disengage(to?: Point) {
    this.run?.abort();
    this.run = null;
    const { cursor, ui } = this.host;
    delete cursor.dataset.pressed;
    delete cursor.dataset.down;
    this.host.surface()?.hover(null, null);
    ui.set({ status: null, typing: null });
    if (to && !this.touch && cursor.dataset.shown === "true") {
      gsap.to(this.pos, { x: to.x, y: to.y, duration: 0.32, ease: "power3.out", onUpdate: this.paint });
    }
    cursor.dataset.shown = "false";
  }

  /** The tour only moves while the window is on screen. */
  setVisible(visible: boolean) {
    this.visible = visible;
    if (!visible) return;
    const waiting = Array.from(this.waiters);
    this.waiters.clear();
    waiting.forEach((resume) => resume());
  }

  destroy() {
    this.disengage();
    gsap.killTweensOf(this.pos);
    this.waiters.clear();
  }

  /* ---- The loop ---- */

  private async loop(signal: AbortSignal) {
    await sleep(this.started ? 550 : 1100, signal);
    this.started = true;
    for (;;) {
      await this.gate(signal);
      const surface = this.host.surface();
      if (!surface) {
        await sleep(400, signal);
        continue;
      }
      const { slug } = this.host.current();
      const path = surface.path();
      const beats = this.host.tour(slug);
      let index = this.beats[slug] ?? 0;

      // Pick up from the page on screen: the visitor may have browsed elsewhere.
      if (index < beats.length && beats[index].page !== path) {
        let found = beats.findIndex((beat, n) => n > index && beat.page === path);
        if (found === -1) found = beats.findIndex((beat) => beat.page === path);
        if (found !== -1) index = found;
      }

      if (index >= beats.length) {
        // The tour is done: on the live site, look around on its own for a while, then start again.
        const rules = this.host.explore(slug);
        const hops = this.hops[slug] ?? 0;
        if (surface.kind === "live" && hops < rules.hops) {
          this.hops[slug] = hops + 1;
          const went = await this.explore(surface, rules, signal);
          if (went) continue;
        }
        this.hops[slug] = 0;
        const next = this.host.next(slug);
        if (next === slug && surface.kind === "live" && beats.length) {
          await this.restart(surface, slug, beats, signal);
        } else {
          await this.switchTab(next, signal);
        }
        continue;
      }

      const beat = beats[index];
      // A beat on a page only the live site has (no capture) plays there alone.
      if (!surface.can(beat.page)) {
        this.beats[slug] = index + 1;
        continue;
      }
      this.beats[slug] = index;
      this.hops[slug] = 0;
      this.host.ui.set({ caption: { tone: "tour", text: beat.caption, step: index + 1, of: beats.length } });
      if (path !== beat.page) await this.typeAddress(surface, beat.page, signal);
      for (const step of beat.steps) {
        await this.gate(signal);
        await this.step(surface, step, signal);
      }
      this.beats[slug] = index + 1;
      this.host.ui.setProgress(slug, (index + 1) / beats.length);
      await sleep(60, signal);
    }
  }

  private gate(signal: AbortSignal) {
    if (this.visible) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        this.waiters.delete(done);
        reject(stopped());
      };
      const done = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
      this.waiters.add(done);
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  private async step(surface: Surface, step: TourStep, signal: AbortSignal) {
    switch (step.do) {
      case "wait":
        return this.idle(step.ms, signal);

      case "type":
        return this.typeAddress(surface, step.path, signal);

      case "scroll": {
        const v = await surface.look();
        if (!v) return;
        let target: number;
        if (typeof step.to === "number") {
          target = step.to * v.max;
        } else {
          const link = this.find(step.to, v);
          if (!link) return;
          if (link.fixed) return;
          target = link.y + link.h / 2 - v.viewH * 0.45;
        }
        return this.scrollTo(surface, clamp(target, 0, v.max), step.ms, signal);
      }

      case "point": {
        // A fingertip doesn't hover, and spots are measured on the desktop
        // layout; either way the beat holds a moment so its caption can be read.
        if (this.touch) return sleep(650, signal);
        const v = await surface.look();
        if (!v) return;
        let x: number;
        let y: number;
        let fixed = false;
        if ("href" in step.at) {
          const link = this.find(step.at, v);
          if (!link) return;
          x = link.x + link.w / 2;
          y = link.y + link.h / 2;
          fixed = link.fixed === true;
        } else {
          if (v.layout !== "desktop") return sleep(650, signal);
          x = step.at.x;
          y = step.at.y;
        }
        if (!fixed) await this.bring(surface, y, signal);
        const after = await surface.look();
        if (!after) return;
        surface.hover(null, after);
        this.host.ui.set({ status: null });
        return this.moveTo(this.toWindow(after, x, y, fixed), signal);
      }

      case "hover": {
        if (this.touch) return sleep(450, signal);
        const v = await surface.look();
        const link = v && this.find(step.link, v);
        if (!link) return;
        await this.approach(surface, link, signal);
        return sleep(520, signal);
      }

      case "open": {
        const v = await surface.look();
        const link = v && this.find(step.link, v);
        if (!link) return;
        return this.click(surface, link, signal);
      }
    }
  }

  /** Looks around the live site: picks a link it hasn't followed yet, opens it, and reads the page. */
  private async explore(surface: Surface, rules: ExploreRules, signal: AbortSignal): Promise<boolean> {
    const v = await surface.look();
    if (!v) return false;
    const here = v.path.split("#")[0];
    const allowed = (path: string) => {
      const p = path.split(/[?#]/)[0];
      if (p === here.split("?")[0]) return false;
      if (rules.within && p !== rules.within && !p.startsWith(`${rules.within}/`)) return false;
      if (rules.avoid?.some((a) => p === a || p.startsWith(`${a}/`))) return false;
      return true;
    };
    // Links named in a few words (menus, cards, buttons), not the logo home or a paragraph-long card.
    const candidates = v.links.filter(
      (l) =>
        l.path !== "/" &&
        l.label.length > 1 &&
        l.label.length <= 40 &&
        l.x >= 0 &&
        l.x + l.w <= v.pageW + 1 &&
        l.w < v.pageW * 0.9 &&
        allowed(l.path),
    );
    if (candidates.length === 0) return false;
    const fresh = candidates.filter((l) => !this.seen.has(l.path));
    const pool = fresh.length ? fresh : candidates;
    // Prefer what's already on screen, as a visitor would, but sometimes go looking further down.
    const onScreen = pool.filter((l) => l.fixed || (l.y > v.scroll && l.y + l.h < v.scroll + v.viewH));
    const link = onScreen.length && Math.random() < 0.7 ? pick(onScreen) : pick(pool);
    this.seen.add(link.path);

    this.host.ui.set({ caption: { tone: "tour", text: `Exploring on its own: ${shortLabel(link.label)}` } });
    await this.idle(500, signal);
    if (!this.touch) {
      await this.approach(surface, link, signal);
      await sleep(rand(300, 700), signal);
    }
    const before = surface.path();
    await this.click(surface, link, signal);
    if (surface.path() === before) return false;

    // Read the page it opened: a look at the top, a scroll down, a pause.
    await this.idle(rand(900, 1400), signal);
    const page = await surface.look();
    if (page && page.max > page.viewH * 0.3) {
      await this.scrollTo(surface, page.max * rand(0.25, 0.45), rand(1700, 2300), signal);
      await this.idle(rand(1000, 1500), signal);
      if (Math.random() < 0.5) {
        await this.scrollTo(surface, page.max * rand(0.55, 0.8), rand(1600, 2100), signal);
        await this.idle(rand(900, 1300), signal);
      }
    } else {
      await this.idle(1500, signal);
    }
    return true;
  }

  /** Back to the start of the tour, by address, as anyone would. */
  private async restart(surface: Surface, slug: ProjectSlug, beats: TourBeat[], signal: AbortSignal) {
    const { ui } = this.host;
    ui.hideCaption();
    this.beats[slug] = 0;
    ui.setProgress(slug, 0);
    this.seen.clear();
    await sleep(500, signal);
    await this.typeAddress(surface, beats[0].page, signal);
    await sleep(400, signal);
  }

  /* ---- Moves ---- */

  /** Brings a link into view, moves onto it, lights it up, and clicks it. */
  private async click(surface: Surface, link: SurfaceLink, signal: AbortSignal) {
    const on = await this.approach(surface, link, signal);
    if (!on) return;
    await sleep(this.touch ? 140 : 380, signal);
    await this.press(signal);
    surface.hover(null, null);
    this.host.ui.set({ status: null, loading: "loading" });
    try {
      await surface.open(on, signal);
    } finally {
      this.host.ui.set({ loading: "done" });
    }
  }

  /** Brings a link into view, moves onto it and lights it up. Returns the link as it now sits. */
  private async approach(surface: Surface, link: SurfaceLink, signal: AbortSignal): Promise<SurfaceLink | null> {
    if (!link.fixed) await this.bring(surface, link.y + link.h / 2, signal);
    const v = await surface.look();
    if (!v) return null;
    // After a scroll the page may have moved under it (images loading, a pinned section): find the link again.
    const same = v.links.filter((l) => l.path === link.path && l.label === link.label && l.x >= 0 && l.x + l.w <= v.pageW + 1);
    const now = same.length
      ? same.reduce((best, l) => (Math.abs(l.y - link.y) < Math.abs(best.y - link.y) ? l : best))
      : link;
    surface.preload?.(now.path);
    await this.moveTo(this.linkPoint(now, v), signal);
    const { domain } = this.host.current();
    surface.hover(now, v);
    this.host.ui.set({ status: domain.replace(/^www\./, "") + now.path });
    return now;
  }

  /** Scrolls a spot on the page into the comfortable middle of the viewport, if it isn't there. */
  private async bring(surface: Surface, pageY: number, signal: AbortSignal) {
    const v = await surface.look();
    if (!v) return;
    const y = pageY - v.scroll;
    if (y > v.viewH * 0.16 && y < v.viewH * 0.78) return;
    await this.scrollTo(surface, clamp(pageY - v.viewH * 0.45, 0, v.max), undefined, signal);
  }

  private async scrollTo(surface: Surface, target: number, ms: number | undefined, signal: AbortSignal) {
    const v = await surface.look();
    if (!v) return;
    const distance = Math.abs(target - v.scroll) * v.k;
    if (distance < 3) return;
    const duration = ms ?? clamp(700 + distance * 0.4, 800, 2300);
    surface.hover(null, v);
    this.host.ui.set({ status: null });
    if (this.touch) return this.swipe(surface, v, target, duration, signal);
    // A wheel scrolls whatever is under the pointer, so the pointer goes to the page first.
    await this.enterPage(v, signal);
    await surface.scrollTo(target, duration, false, signal);
  }

  /** On a touch screen the page is flicked: the fingertip drags, lifts, and the page coasts. */
  private async swipe(surface: Surface, v: Look, target: number, ms: number, signal: AbortSignal) {
    const { cursor } = this.host;
    const box = this.box();
    const viewH = v.viewH * v.k;
    const down = target > v.scroll;
    this.pos = { x: box.x + box.w * rand(0.5, 0.66), y: box.y + viewH * (down ? 0.74 : 0.3) };
    this.paint();
    cursor.dataset.down = "true";
    const drag = Math.min(0.5, (ms / 1000) * 0.4);
    const finger = gsap
      .timeline()
      .to(this.pos, { y: box.y + viewH * (down ? 0.32 : 0.72), duration: drag, ease: "power1.in", onUpdate: this.paint })
      .call(() => void delete cursor.dataset.down);
    try {
      await Promise.all([play(finger, signal), surface.scrollTo(target, ms, true, signal)]);
    } finally {
      delete cursor.dataset.down;
    }
  }

  private async enterPage(v: Look, signal: AbortSignal) {
    const { x, y } = this.pos;
    const b = this.box();
    const viewH = v.viewH * v.k;
    if (x > b.x + 16 && x < b.x + b.w - 16 && y > b.y + 16 && y < b.y + viewH - 16) return;
    await this.moveTo({ x: b.x + b.w * rand(0.44, 0.62), y: b.y + viewH * rand(0.42, 0.6) }, signal);
  }

  /** Moves along a gentle curve, as a hand does, never in a ruler-straight line. */
  private moveTo(to: Point, signal: AbortSignal) {
    if (this.touch) {
      this.pos = { ...to };
      this.paint();
      this.host.cursor.dataset.down = "true";
      return sleep(150, signal);
    }
    const from = { ...this.pos };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1.5) return Promise.resolve();
    const duration = clamp(0.34 + distance / 1500, 0.42, 1.1);
    const bend = Math.min(distance * 0.16, 80) * rand(0.35, 1) * (Math.random() < 0.5 ? -1 : 1);
    const control = {
      x: from.x + dx / 2 - (dy / distance) * bend,
      y: from.y + dy / 2 + (dx / distance) * bend,
    };
    const state = { t: 0 };
    return play(
      gsap.to(state, {
        t: 1,
        duration,
        ease: "pointer",
        onUpdate: () => {
          const t = state.t;
          const u = 1 - t;
          this.pos.x = u * u * from.x + 2 * u * t * control.x + t * t * to.x;
          this.pos.y = u * u * from.y + 2 * u * t * control.y + t * t * to.y;
          this.paint();
        },
      }),
      signal,
    );
  }

  /** Holds still, drifting a few pixels the way a resting hand does. */
  private async idle(ms: number, signal: AbortSignal) {
    if (this.touch || ms < 650) return sleep(ms, signal);
    const from = { ...this.pos };
    const to = { x: from.x + rand(-8, 8), y: from.y + rand(-6, 6) };
    const state = { t: 0 };
    await play(
      gsap.to(state, {
        t: 1,
        duration: ms / 1000,
        ease: "sine.inOut",
        onUpdate: () => {
          this.pos.x = from.x + (to.x - from.x) * state.t;
          this.pos.y = from.y + (to.y - from.y) * state.t;
          this.paint();
        },
      }),
      signal,
    );
  }

  private async press(signal: AbortSignal) {
    const { cursor, ripple } = this.host;
    const touch = this.touch;
    cursor.dataset.pressed = "true";
    if (touch) cursor.dataset.down = "true";
    ripple.style.left = `${this.pos.x}px`;
    ripple.style.top = `${this.pos.y}px`;
    ripple.animate(
      [
        { opacity: 0.9, transform: "scale(0.3)" },
        { opacity: 0, transform: "scale(1.35)" },
      ],
      { duration: 560, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
    );
    try {
      await sleep(150, signal);
    } finally {
      delete cursor.dataset.pressed;
    }
    try {
      await sleep(touch ? 140 : 90, signal);
    } finally {
      if (touch) delete cursor.dataset.down;
    }
  }

  /** Clicks the address bar, types the address with the browser's autocomplete, and presses Return. */
  private async typeAddress(surface: Surface, path: string, signal: AbortSignal) {
    const { ui, root } = this.host;
    const field = this.host.address();
    if (field) {
      const b = boxIn(field, root);
      await this.moveTo({ x: b.x + Math.min(b.w * 0.34, 160), y: b.y + b.h / 2 }, signal);
      await this.press(signal);
    }
    const host = this.host.current().domain.replace(/^www\./, "");
    surface.hover(null, null);
    ui.set({ status: null, typing: { typed: "", completion: "", all: true } });
    await sleep(440, signal);

    let typed = "";
    for (const char of host.slice(0, 4)) {
      typed += char;
      ui.set({ typing: { typed, completion: "" } });
      await sleep(rand(70, 130), signal);
    }
    const rest = `${host.slice(4)}/`;
    ui.set({ typing: { typed, completion: rest } });
    await sleep(420, signal);
    typed += rest;
    for (const char of path.replace(/^\//, "")) {
      typed += char;
      ui.set({ typing: { typed, completion: "" } });
      await sleep(rand(45, 100), signal);
    }
    await sleep(460, signal);
    ui.set({ typing: null });
    if (!surface.can(path)) return;
    ui.set({ loading: "loading" });
    try {
      await surface.go(path, signal);
    } finally {
      ui.set({ loading: "done" });
    }
  }

  private async switchTab(next: ProjectSlug, signal: AbortSignal) {
    const { ui, root } = this.host;
    const from = this.host.current().slug;
    ui.hideCaption();
    const tab = this.host.tab(next);
    if (tab) {
      const b = boxIn(tab, root);
      await this.moveTo({ x: b.x + Math.min(b.w * 0.4, 64), y: b.y + b.h * 0.55 }, signal);
      await sleep(this.touch ? 100 : 300, signal);
      await this.press(signal);
    }
    this.beats[from] = 0;
    this.beats[next] = 0;
    this.seen.clear();
    ui.setProgress(from, 0);
    ui.setProgress(next, 0);
    await abortable(this.host.openTab(next), signal);
    await sleep(500, signal);
  }

  /* ---- Geometry ---- */

  private box(): Box {
    const vp = this.host.viewport();
    return vp ? boxIn(vp, this.host.root) : { x: 0, y: 0, w: this.host.root.offsetWidth, h: this.host.root.offsetHeight };
  }

  /** The matching link nearest the middle of the screen, skipping copies parked off the page (marquees). */
  private find(match: LinkMatch, v: Look): SurfaceLink | null {
    const label = match.label?.toLowerCase();
    const hits = v.links.filter(({ x, w, h, path, label: text }) => {
      if (path !== match.href || x < 0 || x + w > v.pageW + 1 || w < 4 || h < 4) return false;
      if (!label) return true;
      const t = text.toLowerCase();
      return match.exact ? t === label : t.startsWith(label);
    });
    if (hits.length === 0) return null;
    const middle = v.scroll + v.viewH / 2;
    const distance = (l: SurfaceLink) => (l.fixed ? v.viewH : Math.abs(l.y + l.h / 2 - middle));
    return hits.reduce((best, l) => (distance(l) < distance(best) ? l : best));
  }

  /** Where on a link to click: over its text rather than dead centre on a wide card. */
  private linkPoint(link: SurfaceLink, v: Look): Point {
    const px = link.x + Math.min(link.w / 2, 150) + rand(-1, 1) * Math.min(link.w * 0.08, 10);
    const py = link.y + link.h / 2 + rand(-1, 1) * Math.min(link.h * 0.12, 4);
    return this.toWindow(v, px, py, link.fixed === true);
  }

  private toWindow(v: Look, px: number, py: number, fixed = false): Point {
    const b = this.box();
    return { x: b.x + px * v.k, y: b.y + (fixed ? py : py - v.scroll) * v.k };
  }

  private paint = () => {
    this.host.cursor.style.transform = `translate3d(${this.pos.x.toFixed(1)}px, ${this.pos.y.toFixed(1)}px, 0)`;
  };
}
