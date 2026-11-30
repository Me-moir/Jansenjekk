"use client";

import { useSyncExternalStore } from "react";
import { CONTENT_TABS, parseContentTab, type ContentTab } from "./portal-tabs";

export { CONTENT_TABS, type ContentTab };

let currentTab: ContentTab = "profile";
let initialized = false;
const listeners = new Set<() => void>();

function readUrlTab(): ContentTab {
  if (typeof window === "undefined") return currentTab;
  const params = new URLSearchParams(window.location.search);
  return parseContentTab(params.get("tab"));
}

function ensureInit() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  currentTab = readUrlTab();
  window.addEventListener("popstate", () => {
    const next = readUrlTab();
    if (next !== currentTab) {
      currentTab = next;
      listeners.forEach((fn) => fn());
    }
  });
}

export function setContentTab(next: ContentTab) {
  ensureInit();
  currentTab = next;
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    if (url.searchParams.get("view") === "content") {
      if (next === "profile") url.searchParams.delete("tab");
      else url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }
  listeners.forEach((fn) => fn());
}

export function useContentTab(initial: ContentTab): ContentTab {
  return useSyncExternalStore(
    (listener) => {
      ensureInit();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => {
      ensureInit();
      return currentTab;
    },
    () => initial,
  );
}
