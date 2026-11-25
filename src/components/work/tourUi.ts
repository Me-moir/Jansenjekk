"use client";

import { useSyncExternalStore } from "react";
import type { ProjectSlug } from "@/content/projects";

/**
 * The parts of the tour browser that change many times a second (the
 * caption, the link being pointed at, the address being typed, the loading
 * bar), kept outside React state so only the pieces that show them re-render.
 */

export type Caption = {
  text: string;
  /** "tour" narrates a step; "control" confirms the visitor has taken over. */
  tone: "tour" | "control";
  /** A quieter second sentence. */
  note?: string;
  step?: number;
  of?: number;
  hidden?: boolean;
};

/** What the address bar shows while the autopilot types into it. */
export type Typing = {
  typed: string;
  /** Inline autocomplete, shown selected after what's typed. */
  completion: string;
  /** The whole address selected, the moment the field is clicked. */
  all?: boolean;
};

export type TourUiState = {
  caption: Caption | null;
  /** The address shown in the status bar, as in a browser when a link is hovered. */
  status: string | null;
  typing: Typing | null;
  /** The loading bar: running, then finishing, then idle until the next page. */
  loading: "idle" | "loading" | "done";
  /** How far down the page the viewport is, 0 to 1. */
  scroll: number;
  /** How much of the page the viewport shows, 0 to 1 (1: nothing to scroll). */
  view: number;
  /** How far each project's tour has got, 0 to 1. */
  progress: Partial<Record<ProjectSlug, number>>;
};

const INITIAL: TourUiState = {
  caption: null,
  status: null,
  typing: null,
  loading: "idle",
  scroll: 0,
  view: 1,
  progress: {},
};

export function createTourUi() {
  let state = INITIAL;
  const listeners = new Set<() => void>();

  return {
    get: () => state,
    set(patch: Partial<TourUiState>) {
      const changed = (Object.keys(patch) as (keyof TourUiState)[]).some((key) => !Object.is(state[key], patch[key]));
      if (!changed) return;
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener());
    },
    setProgress(slug: ProjectSlug, value: number) {
      if (state.progress[slug] === value) return;
      this.set({ progress: { ...state.progress, [slug]: value } });
    },
    /** Fades the caption out without losing its text mid-fade. */
    hideCaption() {
      if (state.caption && !state.caption.hidden) this.set({ caption: { ...state.caption, hidden: true } });
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type TourUi = ReturnType<typeof createTourUi>;

/** Subscribes to one field of the tour UI. Select fields, not new objects. */
export function useTourUi<K extends keyof TourUiState>(ui: TourUi, key: K): TourUiState[K] {
  return useSyncExternalStore(
    ui.subscribe,
    () => ui.get()[key],
    () => INITIAL[key],
  );
}
