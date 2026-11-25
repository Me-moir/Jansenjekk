"use client";

import { useCallback, useSyncExternalStore } from "react";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Media query as state. `serverValue` is what renders on the server and during
 * hydration; pass `null` to render nothing until the browser answers.
 */
export function useMediaQuery<T extends boolean | null = boolean>(
  query: string,
  serverValue: T = false as T,
): boolean | T {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore<boolean | T>(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/* A single shared clock so every time display ticks together. */
let now = 0;
let timer: number | undefined;
const clockListeners = new Set<() => void>();

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (timer === undefined) {
    now = Date.now();
    timer = window.setInterval(() => {
      now = Date.now();
      clockListeners.forEach((l) => l());
    }, 10_000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

function getClock() {
  if (now === 0) now = Date.now();
  return now;
}

/** Current time in ms, or null on the server and during hydration. */
export function useNow(): number | null {
  const value = useSyncExternalStore(subscribeClock, getClock, () => 0);
  return value === 0 ? null : value;
}

export function formatTime(ms: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(ms);
}

export function formatDate(ms: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(ms);
}

export function formatOffset(ms: number, timeZone: string) {
  const part = new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(ms)
    .find((p) => p.type === "timeZoneName");
  return part?.value.replace("GMT", "UTC") ?? "";
}
