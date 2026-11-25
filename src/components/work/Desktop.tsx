"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { projectBySlug, projects, type Project, type ProjectSlug } from "@/content/projects";
import { Draggable, gsap, useGSAP } from "@/lib/gsap";
import { clamp } from "@/lib/hooks";
import { prefersReducedMotion } from "@/lib/smoother";
import { Dock } from "./Dock";
import { onOpenProject, readOpenParam } from "./events";
import { ProjectSheet } from "./ProjectSheet";
import { ProjectView } from "./ProjectView";
import { useBrowser } from "./useBrowser";
import { WindowBar } from "./WindowBar";
import s from "./Desktop.module.css";
import w from "./Window.module.css";

type Status = "open" | "minimized" | "closed";
type Geo = { x: number; y: number; w: number; h: number };
type ResizeDir = "e" | "s" | "se";

const MIN_W = 340;
const MIN_H = 260;
const SLUGS = projects.map((p) => p.slug);
/** Bottom to top. The last one starts focused. */
const INITIAL_ORDER = SLUGS;
const ALL_OPEN = Object.fromEntries(SLUGS.map((slug) => [slug, "open"])) as Record<ProjectSlug, Status>;

function frameToGeo(p: Project, W: number, H: number): Geo {
  const width = clamp(Math.round(p.frame.w * W), Math.min(MIN_W, W), W);
  const height = clamp(Math.round(p.frame.h * H), Math.min(MIN_H, H), H);
  return {
    x: clamp(Math.round(p.frame.x * W), 0, Math.max(0, W - width)),
    y: clamp(Math.round(p.frame.y * H), 0, Math.max(0, H - height)),
    w: width,
    h: height,
  };
}

function readGeo(el: HTMLElement): Geo {
  return {
    x: Number(gsap.getProperty(el, "x")),
    y: Number(gsap.getProperty(el, "y")),
    w: el.offsetWidth,
    h: el.offsetHeight,
  };
}

/**
 * The Work desktop: every project is a window you can drag (with inertia),
 * resize, minimize into the dock, fill the screen with, close and reopen, or
 * see all at once in the overview. Inside, each one browses its site.
 */
export function Desktop() {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const wins = useRef(new Map<ProjectSlug, HTMLElement>());
  const icons = useRef(new Map<ProjectSlug, HTMLElement>());
  const drags = useRef(new Map<ProjectSlug, Draggable>());
  const preMax = useRef(new Map<ProjectSlug, Geo>());
  const preMin = useRef(new Map<ProjectSlug, Geo>());
  const preOverview = useRef(new Map<ProjectSlug, Geo>());

  const [status, setStatus] = useState<Record<ProjectSlug, Status>>(ALL_OPEN);
  const [maxed, setMaxed] = useState<Partial<Record<ProjectSlug, boolean>>>({});
  const [order, setOrder] = useState<ProjectSlug[]>(INITIAL_ORDER);
  const [overview, setOverview] = useState(false);
  const [sheet, setSheet] = useState<ProjectSlug | null>(null);

  // Latest state for GSAP callbacks and window listeners.
  const live = useRef({ status, maxed, overview });
  useEffect(() => {
    live.current = { status, maxed, overview };
  });

  // Next keeps visited routes mounted but hidden. The GSAP layout resets when
  // this one is hidden, so reset the window state with it.
  useLayoutEffect(() => {
    const saved = [preMax.current, preMin.current, preOverview.current];
    return () => {
      setStatus(ALL_OPEN);
      setMaxed({});
      setOrder(INITIAL_ORDER);
      setOverview(false);
      setSheet(null);
      saved.forEach((map) => map.clear());
    };
  }, []);

  const focused = [...order].reverse().find((slug) => status[slug] === "open") ?? null;

  const focus = useCallback((slug: ProjectSlug) => {
    setOrder((o) => (o[o.length - 1] === slug ? o : [...o.filter((x) => x !== slug), slug]));
  }, []);

  const settle = (slug: ProjectSlug) => {
    const d = drags.current.get(slug);
    if (!d) return;
    if (!live.current.maxed[slug] && !live.current.overview) d.enable();
    d.update();
  };

  // Lay out the windows, make them draggable and launch them.
  useGSAP(
    () => {
      const st = stage.current;
      if (!st) return;
      const W = st.clientWidth;
      const H = st.clientHeight;
      const reduce = prefersReducedMotion();

      projects.forEach((p) => {
        const el = wins.current.get(p.slug);
        if (!el) return;
        const g = frameToGeo(p, W, H);
        gsap.set(el, { x: g.x, y: g.y, width: g.w, height: g.h });
        const handle = el.querySelector<HTMLElement>("[data-drag-handle]") ?? el;
        const [draggable] = Draggable.create(el, {
          type: "x,y",
          trigger: handle,
          bounds: st,
          inertia: !reduce,
          edgeResistance: 0.85,
          zIndexBoost: false,
          dragClickables: false,
          allowContextMenu: true,
          cursor: "default",
          activeCursor: "default",
          onPress: () => focus(p.slug),
          onDragStart: () => {
            st.dataset.dragging = "true";
          },
          onDragEnd: () => {
            delete st.dataset.dragging;
          },
        });
        drags.current.set(p.slug, draggable);
      });

      const els = INITIAL_ORDER.map((slug) => wins.current.get(slug)).filter(Boolean) as HTMLElement[];
      if (reduce) {
        gsap.set(els, { opacity: 1 });
      } else {
        gsap.fromTo(
          els,
          { opacity: 0, scale: 0.84, yPercent: 10 },
          { opacity: 1, scale: 1, yPercent: 0, duration: 0.95, ease: "expo.out", stagger: 0.08, delay: 0.1 },
        );
      }

      const created = drags.current;
      return () => {
        created.forEach((d) => d.kill());
        created.clear();
      };
    },
    { scope: root },
  );

  const iconRect = (slug: ProjectSlug) => {
    const icon = icons.current.get(slug);
    const st = stage.current;
    if (!icon || !st) return null;
    const ir = icon.getBoundingClientRect();
    const sr = st.getBoundingClientRect();
    return { cx: ir.left + ir.width / 2 - sr.left, cy: ir.top + ir.height / 2 - sr.top, size: ir.width };
  };

  const bounceIcon = (slug: ProjectSlug) => {
    const icon = icons.current.get(slug);
    if (!icon || prefersReducedMotion()) return;
    gsap.fromTo(icon, { y: 0 }, { y: -18, duration: 0.24, ease: "power2.out", yoyo: true, repeat: 3, overwrite: "auto" });
  };

  const minimize = (slug: ProjectSlug) => {
    const el = wins.current.get(slug);
    const target = iconRect(slug);
    if (!el || !target) return;
    const g = readGeo(el);
    preMin.current.set(slug, g);
    drags.current.get(slug)?.disable();
    setSheet((current) => (current === slug ? null : current));
    setStatus((prev) => ({ ...prev, [slug]: "minimized" }));
    if (prefersReducedMotion()) {
      gsap.set(el, { visibility: "hidden" });
      return;
    }
    gsap
      .timeline({ onComplete: () => gsap.set(el, { visibility: "hidden" }) })
      .to(el, { scaleX: 1.03, scaleY: 0.94, duration: 0.12, ease: "power1.out" })
      .to(el, {
        x: target.cx - g.w / 2,
        y: target.cy - g.h / 2,
        scaleX: target.size / g.w,
        scaleY: target.size / g.h,
        opacity: 0,
        duration: 0.5,
        ease: "power3.in",
      });
  };

  const restore = (slug: ProjectSlug) => {
    const el = wins.current.get(slug);
    const g = preMin.current.get(slug);
    if (!el || !g) return;
    setStatus((prev) => ({ ...prev, [slug]: "open" }));
    focus(slug);
    gsap.set(el, { visibility: "visible" });
    gsap.to(el, {
      x: g.x,
      y: g.y,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      duration: prefersReducedMotion() ? 0 : 0.6,
      ease: "expo.out",
      overwrite: "auto",
      onComplete: () => settle(slug),
    });
  };

  const close = (slug: ProjectSlug) => {
    const el = wins.current.get(slug);
    if (!el) return;
    drags.current.get(slug)?.disable();
    setSheet((current) => (current === slug ? null : current));
    setStatus((prev) => ({ ...prev, [slug]: "closed" }));
    setMaxed((m) => ({ ...m, [slug]: false }));
    gsap.to(el, {
      scale: 0.92,
      opacity: 0,
      duration: prefersReducedMotion() ? 0 : 0.22,
      ease: "power2.in",
      overwrite: "auto",
      onComplete: () => gsap.set(el, { visibility: "hidden", scale: 1 }),
    });
  };

  const reopen = (slug: ProjectSlug) => {
    const el = wins.current.get(slug);
    const st = stage.current;
    const target = iconRect(slug);
    if (!el || !st || !target) return;
    const g = frameToGeo(projectBySlug[slug], st.clientWidth, st.clientHeight);
    setStatus((prev) => ({ ...prev, [slug]: "open" }));
    focus(slug);
    bounceIcon(slug);
    gsap.set(el, {
      visibility: "visible",
      width: g.w,
      height: g.h,
      x: target.cx - g.w / 2,
      y: target.cy - g.h / 2,
      scaleX: target.size / g.w,
      scaleY: target.size / g.h,
      opacity: 0,
    });
    gsap.to(el, {
      x: g.x,
      y: g.y,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      duration: prefersReducedMotion() ? 0 : 0.7,
      delay: prefersReducedMotion() ? 0 : 0.25,
      ease: "expo.out",
      onComplete: () => settle(slug),
    });
  };

  const toggleMax = (slug: ProjectSlug) => {
    const el = wins.current.get(slug);
    const st = stage.current;
    if (!el || !st || overview) return;
    const d = drags.current.get(slug);
    const duration = prefersReducedMotion() ? 0 : 0.55;
    focus(slug);
    if (!maxed[slug]) {
      preMax.current.set(slug, readGeo(el));
      d?.disable();
      setMaxed((m) => ({ ...m, [slug]: true }));
      gsap.to(el, { x: 0, y: 0, width: st.clientWidth, height: st.clientHeight, duration, ease: "ios", overwrite: "auto" });
    } else {
      const g = preMax.current.get(slug) ?? frameToGeo(projectBySlug[slug], st.clientWidth, st.clientHeight);
      setMaxed((m) => ({ ...m, [slug]: false }));
      gsap.to(el, {
        x: g.x,
        y: g.y,
        width: g.w,
        height: g.h,
        duration,
        ease: "ios",
        overwrite: "auto",
        onComplete: () => settle(slug),
      });
    }
  };

  const enterOverview = () => {
    const st = stage.current;
    const visible = SLUGS.filter((slug) => status[slug] === "open");
    if (!st || visible.length === 0) return;
    setSheet(null);
    const W = st.clientWidth;
    const H = st.clientHeight;
    const n = visible.length;
    const cols = n <= 2 ? n : n <= 4 ? 2 : 3;
    const rows = Math.ceil(n / cols);
    const pad = 24;
    const gap = 28;
    const cellW = (W - pad * 2 - gap * (cols - 1)) / cols;
    const cellH = (H - pad * 2 - gap * (rows - 1)) / rows;

    visible.forEach((slug, i) => {
      const el = wins.current.get(slug);
      if (!el) return;
      const g = readGeo(el);
      preOverview.current.set(slug, g);
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = row === rows - 1 ? n - cols * (rows - 1) : cols;
      const offset = ((cols - inRow) * (cellW + gap)) / 2;
      const cx = pad + offset + col * (cellW + gap) + cellW / 2;
      const cy = pad + row * (cellH + gap) + cellH / 2;
      const scale = Math.min(cellW / g.w, cellH / g.h, 1);
      drags.current.get(slug)?.disable();
      gsap.to(el, {
        x: cx - g.w / 2,
        y: cy - g.h / 2,
        scale,
        duration: prefersReducedMotion() ? 0 : 0.6,
        ease: "ios",
        overwrite: "auto",
      });
    });
    setOverview(true);
  };

  const exitOverview = (pick?: ProjectSlug) => {
    preOverview.current.forEach((g, slug) => {
      const el = wins.current.get(slug);
      if (!el) return;
      gsap.to(el, {
        x: g.x,
        y: g.y,
        scale: 1,
        duration: prefersReducedMotion() ? 0 : 0.5,
        ease: "ios",
        overwrite: "auto",
        onComplete: () => settle(slug),
      });
    });
    preOverview.current.clear();
    setOverview(false);
    if (pick) focus(pick);
  };

  const activate = (slug: ProjectSlug) => {
    if (overview) {
      exitOverview(status[slug] === "open" ? slug : undefined);
      if (status[slug] === "open") return;
    }
    if (status[slug] === "minimized") restore(slug);
    else if (status[slug] === "closed") reopen(slug);
    else {
      focus(slug);
      const el = wins.current.get(slug);
      if (el && !prefersReducedMotion()) {
        gsap.fromTo(el, { scale: 0.97 }, { scale: 1, duration: 0.5, ease: "back.out(3)", overwrite: "auto" });
      }
    }
  };

  const tidy = () => {
    const st = stage.current;
    if (!st) return;
    preOverview.current.clear();
    setOverview(false);
    setSheet(null);
    setMaxed({});
    setStatus(ALL_OPEN);
    setOrder(INITIAL_ORDER);
    projects.forEach((p) => {
      const el = wins.current.get(p.slug);
      if (!el) return;
      const g = frameToGeo(p, st.clientWidth, st.clientHeight);
      gsap.set(el, { visibility: "visible" });
      gsap.to(el, {
        x: g.x,
        y: g.y,
        width: g.w,
        height: g.h,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        duration: prefersReducedMotion() ? 0 : 0.65,
        ease: "ios",
        overwrite: "auto",
        onComplete: () => {
          const d = drags.current.get(p.slug);
          d?.enable();
          d?.update();
        },
      });
    });
  };

  const startResize = (slug: ProjectSlug, dir: ResizeDir, e: React.PointerEvent<HTMLElement>) => {
    const el = wins.current.get(slug);
    const st = stage.current;
    if (!el || !st || maxed[slug] || overview) return;
    e.preventDefault();
    e.stopPropagation();
    focus(slug);
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const start = { px: e.clientX, py: e.clientY, ...readGeo(el) };
    const maxW = st.clientWidth - start.x;
    const maxH = st.clientHeight - start.y;
    st.dataset.dragging = "true";

    const move = (ev: PointerEvent) => {
      const width = dir === "s" ? start.w : clamp(start.w + ev.clientX - start.px, Math.min(MIN_W, maxW), maxW);
      const height = dir === "e" ? start.h : clamp(start.h + ev.clientY - start.py, Math.min(MIN_H, maxH), maxH);
      gsap.set(el, { width, height });
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      delete st.dataset.dragging;
      drags.current.get(slug)?.update();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  // Stable entry points for listeners registered once.
  const api = useRef({ activate, exitOverview });
  useEffect(() => {
    api.current = { activate, exitOverview };
  });

  // Requests from the project list and `?open=` deep links.
  useEffect(() => {
    const off = onOpenProject((slug) => api.current.activate(slug));
    const fromUrl = readOpenParam(SLUGS);
    const timer = fromUrl ? window.setTimeout(() => api.current.activate(fromUrl), 900) : undefined;
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!overview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") api.current.exitOverview();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [overview]);

  // Keep windows inside the desktop when the viewport changes size.
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    let prev = { W: st.clientWidth, H: st.clientHeight };
    const observer = new ResizeObserver(() => {
      const W = st.clientWidth;
      const H = st.clientHeight;
      if (W === prev.W && H === prev.H) return;
      prev = { W, H };
      if (live.current.overview) api.current.exitOverview();
      SLUGS.forEach((slug) => {
        const el = wins.current.get(slug);
        if (!el || live.current.status[slug] !== "open") return;
        if (live.current.maxed[slug]) {
          gsap.set(el, { x: 0, y: 0, width: W, height: H });
          return;
        }
        const g = readGeo(el);
        const width = Math.min(g.w, W);
        const height = Math.min(g.h, H);
        gsap.set(el, {
          width,
          height,
          x: clamp(g.x, 0, Math.max(0, W - width)),
          y: clamp(g.y, 0, Math.max(0, H - height)),
        });
        drags.current.get(slug)?.update();
      });
    });
    observer.observe(st);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={root} className={s.desktop} data-overview={overview}>
      <div
        ref={stage}
        className={s.stage}
        onPointerDown={(e) => {
          if (overview && e.target === e.currentTarget) exitOverview();
        }}
      >
        {projects.map((p) => (
          <ProjectWindow
            key={p.slug}
            project={p}
            z={order.indexOf(p.slug) + 1}
            status={status[p.slug]}
            focused={focused === p.slug && !overview}
            maximized={!!maxed[p.slug]}
            overview={overview}
            infoOpen={sheet === p.slug}
            register={(el) => {
              if (el) wins.current.set(p.slug, el);
            }}
            onFocus={() => {
              if (!overview && status[p.slug] === "open") focus(p.slug);
            }}
            onClose={() => close(p.slug)}
            onMinimize={() => minimize(p.slug)}
            onZoom={() => toggleMax(p.slug)}
            onInfo={() => setSheet((current) => (current === p.slug ? null : p.slug))}
            onCloseInfo={() => setSheet(null)}
            onResize={(dir, e) => startResize(p.slug, dir, e)}
            onPick={() => exitOverview(p.slug)}
          />
        ))}
      </div>

      <Dock
        status={status}
        focused={focused}
        overview={overview}
        onActivate={activate}
        onOverview={() => (overview ? exitOverview() : enterOverview())}
        onTidy={tidy}
        registerIcon={(slug, el) => {
          if (el) icons.current.set(slug, el);
        }}
      />
    </div>
  );
}

type WindowProps = {
  project: Project;
  z: number;
  status: Status;
  focused: boolean;
  maximized: boolean;
  overview: boolean;
  infoOpen: boolean;
  register: (el: HTMLElement | null) => void;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onZoom: () => void;
  onInfo: () => void;
  onCloseInfo: () => void;
  onResize: (dir: ResizeDir, e: React.PointerEvent<HTMLElement>) => void;
  onPick: () => void;
};

/** One window. It keeps its own browsing history. */
function ProjectWindow({
  project,
  z,
  status,
  focused,
  maximized,
  overview,
  infoOpen,
  register,
  onFocus,
  onClose,
  onMinimize,
  onZoom,
  onInfo,
  onCloseInfo,
  onResize,
  onPick,
}: WindowProps) {
  const browser = useBrowser(project);
  return (
    <section
      ref={register}
      className={w.window}
      style={{ zIndex: z }}
      data-focused={focused}
      aria-label={`${project.name} window`}
      inert={status !== "open"}
      onPointerDownCapture={onFocus}
    >
      <WindowBar
        project={project}
        browser={browser}
        focused={focused}
        maximized={maximized}
        infoOpen={infoOpen}
        onClose={onClose}
        onMinimize={onMinimize}
        onZoom={onZoom}
        onInfo={onInfo}
      />
      <div className={w.body} inert={overview}>
        <ProjectView project={project} browser={browser} />
        {infoOpen && <ProjectSheet project={project} onClose={onCloseInfo} />}
      </div>
      {!overview && !maximized && (
        <>
          <span className={w.handle} data-resize="e" onPointerDown={(e) => onResize("e", e)} />
          <span className={w.handle} data-resize="s" onPointerDown={(e) => onResize("s", e)} />
          <span className={w.handle} data-resize="se" onPointerDown={(e) => onResize("se", e)} />
        </>
      )}
      {overview && status === "open" && (
        <button type="button" className={w.pick} aria-label={`Bring ${project.name} to the front`} onClick={onPick} />
      )}
    </section>
  );
}
