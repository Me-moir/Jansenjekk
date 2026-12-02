"use client";

import { useSyncExternalStore } from "react";
import { appearanceThemeColors } from "./theme-script";

export type Mode = "light" | "dark" | "system";
export type Resolved = "light" | "dark";
export type ThemeName = "obsidian" | "crimson" | "sonar" | "riel";

/** Palettes borrowed from instruments and field gear. */
export const THEMES: { id: ThemeName; label: string; note: string; preview: [string, string, string] }[] = [
  { id: "obsidian", label: "Space Obsidian", note: "Black and white, a touch of prism", preview: ["#ffffff", "#0a0a0a", "#000000"] },
  { id: "crimson", label: "Crimson", note: "Crimson on graphite", preview: ["#a30e20", "#7a0c18", "#16161a"] },
  { id: "sonar", label: "Sonar", note: "Naval sonar cyan", preview: ["#3ee0cf", "#0c5a6e", "#06223c"] },
  { id: "riel", label: "Riel", note: "Sakura pink", preview: ["#ffb7c5", "#b8607a", "#2c121b"] },
];

export const DEFAULT_THEME: ThemeName = "obsidian";

export const MODES: Mode[] = ["light", "dark", "system"];

/** Appearance names, in the vocabulary of day and night operations. */
export const MODE_LABELS: Record<Mode, string> = { light: "Day", dark: "Night", system: "Auto" };
const THEME_IDS = THEMES.map((t) => t.id);

export type Prefs = {
  mode: Mode;
  resolved: Resolved;
  theme: ThemeName;
  cursor: boolean;
  pointer: boolean;
  navigationLocked: boolean;
};

const SERVER_PREFS: Prefs = {
  mode: "system",
  resolved: "light",
  theme: DEFAULT_THEME,
  cursor: true,
  pointer: true,
  navigationLocked: false,
};

const KEY = {
  mode: "pf:mode",
  theme: "pf:theme",
  cursor: "pf:cursor",
  pointer: "pf:pointer",
  navigationLocked: "pf:navigation-locked",
} as const;

let state: Prefs | null = null;
const listeners = new Set<() => void>();

function systemDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolve(mode: Mode): Resolved {
  if (mode === "system") return systemDark() ? "dark" : "light";
  return mode;
}

/** Reads what the inline theme script already applied to <html>. */
function readFromDocument(): Prefs {
  const root = document.documentElement;
  const modeAttr = root.dataset.modePref as Mode | undefined;
  const themeAttr = root.dataset.theme as ThemeName | undefined;
  const mode = modeAttr && MODES.includes(modeAttr) ? modeAttr : "system";
  const theme = themeAttr && THEME_IDS.includes(themeAttr) ? themeAttr : DEFAULT_THEME;
  let cursor = true;
  let pointer = true;
  let navigationLocked = false;
  try {
    cursor = localStorage.getItem(KEY.cursor) !== "off";
    pointer = localStorage.getItem(KEY.pointer) !== "off";
    navigationLocked = localStorage.getItem(KEY.navigationLocked) === "on";
  } catch {
    /* storage can be unavailable in private windows */
  }
  return { mode, resolved: resolve(mode), theme, cursor, pointer, navigationLocked };
}

function init(): Prefs {
  if (state) return state;
  state = readFromDocument();
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (state?.mode === "system") update({});
    });
  return state;
}

function apply(next: Prefs) {
  const root = document.documentElement;
  root.dataset.modePref = next.mode;
  root.dataset.mode = next.resolved;
  root.dataset.theme = next.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", appearanceThemeColors[next.resolved]);
  try {
    localStorage.setItem(KEY.mode, next.mode);
    localStorage.setItem(KEY.theme, next.theme);
    localStorage.setItem(KEY.cursor, next.cursor ? "on" : "off");
    localStorage.setItem(KEY.pointer, next.pointer ? "on" : "off");
    localStorage.setItem(KEY.navigationLocked, next.navigationLocked ? "on" : "off");
  } catch {
    /* ignore */
  }
}

function update(partial: Partial<Omit<Prefs, "resolved">>) {
  const current = init();
  const merged = { ...current, ...partial };
  const next: Prefs = { ...merged, resolved: resolve(merged.mode) };
  state = next;
  apply(next);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  init();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => init();
const getServerSnapshot = () => SERVER_PREFS;

export const prefs = {
  setMode: (mode: Mode) => update({ mode }),
  setTheme: (theme: ThemeName) => update({ theme }),
  setCursor: (cursor: boolean) => update({ cursor }),
  setPointer: (pointer: boolean) => update({ pointer }),
  setNavigationLocked: (navigationLocked: boolean) => update({ navigationLocked }),
  get: () => (typeof window === "undefined" ? SERVER_PREFS : init()),
};

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { ready: Promise<void> };
};

/**
 * Runs a theme change inside a View Transition so the new appearance spreads
 * out in a circle from where the person clicked. Falls back to an instant
 * swap where View Transitions or motion aren't available.
 */
export function withThemeTransition(change: () => void, origin?: { x: number; y: number }) {
  const doc = document as ViewTransitionDocument;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduce) {
    change();
    return;
  }
  const transition = doc.startViewTransition(change);
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? 0;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
        },
        {
          duration: 720,
          easing: "cubic-bezier(0.32, 0.72, 0, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
      /* transition skipped */
    });
}

export function originFromEvent(event: { clientX: number; clientY: number; currentTarget: EventTarget }) {
  if (event.clientX || event.clientY) return { x: event.clientX, y: event.clientY };
  const el = event.currentTarget as Element;
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function toggleMode(origin?: { x: number; y: number }) {
  const current = prefs.get();
  withThemeTransition(() => prefs.setMode(current.resolved === "dark" ? "light" : "dark"), origin);
}
