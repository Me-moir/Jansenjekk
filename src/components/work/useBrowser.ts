"use client";

import { useCallback, useMemo, useState } from "react";
import { capturesFor, type CapturePage } from "@/content/captures";
import type { Project } from "@/content/projects";

export type Browser = {
  pages: CapturePage[];
  page: CapturePage | null;
  path: string;
  canBack: boolean;
  canForward: boolean;
  navigate: (path: string) => void;
  back: () => void;
  forward: () => void;
  reset: () => void;
  /** Whether a path has a capture to show (otherwise it opens live). */
  has: (path: string) => boolean;
};

/** Back/forward history for one project's captured pages. */
export function useBrowser(project: Project): Browser {
  const pages = useMemo(() => capturesFor(project.slug), [project.slug]);
  const home = pages[0]?.path ?? "/";
  const [history, setHistory] = useState({ stack: [home], index: 0 });
  const path = history.stack[history.index];
  const page = pages.find((p) => p.path === path) ?? pages[0] ?? null;

  const has = useCallback((p: string) => pages.some((page) => page.path === p), [pages]);
  const navigate = useCallback(
    (to: string) =>
      setHistory((h) =>
        h.stack[h.index] === to ? h : { stack: [...h.stack.slice(0, h.index + 1), to], index: h.index + 1 },
      ),
    [],
  );
  const back = useCallback(() => setHistory((h) => ({ ...h, index: Math.max(0, h.index - 1) })), []);
  const forward = useCallback(() => setHistory((h) => ({ ...h, index: Math.min(h.stack.length - 1, h.index + 1) })), []);
  const reset = useCallback(() => setHistory({ stack: [home], index: 0 }), [home]);

  return {
    pages,
    page,
    path,
    canBack: history.index > 0,
    canForward: history.index < history.stack.length - 1,
    navigate,
    back,
    forward,
    reset,
    has,
  };
}
