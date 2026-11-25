"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { capturesFor } from "@/content/captures";
import { projectBySlug, projects, type Project, type ProjectSlug } from "@/content/projects";
import { gsap, useGSAP } from "@/lib/gsap";
import { prefersReducedMotion, setScrollLocked } from "@/lib/smoother";
import { AppIcon } from "../system/AppIcon";
import { Icon } from "../system/Icon";
import { onOpenProject, readOpenParam } from "./events";
import { ProjectSheet } from "./ProjectSheet";
import { ProjectView } from "./ProjectView";
import { useBrowser } from "./useBrowser";
import s from "./Switcher.module.css";

/** The top of the phone capture, as the card's screen. */
function Preview({ project }: { project: Project }) {
  const tile = capturesFor(project.slug)[0]?.mobile.tiles[0];
  if (!tile) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={tile.src} alt="" className={s.shot} draggable={false} />;
}

const SLUGS = projects.map((p) => p.slug);

/**
 * Small screens get an app switcher instead of a desktop: swipe through the
 * cards, tap one and it expands into a full-screen, fully usable app.
 */
export function Switcher() {
  const [active, setActive] = useState<ProjectSlug | null>(null);
  const cards = useRef(new Map<ProjectSlug, HTMLElement>());

  // Close the open app when this route is hidden by navigation.
  useLayoutEffect(() => () => setActive(null), []);

  useEffect(() => {
    const off = onOpenProject((slug) => setActive(slug));
    const fromUrl = readOpenParam(SLUGS);
    const timer = fromUrl ? window.setTimeout(() => setActive(fromUrl), 400) : undefined;
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <div className={s.rail} role="list" aria-label="Projects">
        {projects.map((p) => (
          <article
            key={p.slug}
            role="listitem"
            className={s.card}
            ref={(el) => {
              if (el) cards.current.set(p.slug, el);
            }}
          >
            <header className={s.cardHead}>
              <AppIcon slug={p.slug} size={28} />
              <span>{p.name}</span>
            </header>
            <div className={s.screen} inert>
              <Preview project={p} />
            </div>
            <button type="button" className={s.hit} onClick={() => setActive(p.slug)} aria-label={`Open ${p.name}`} />
          </article>
        ))}
      </div>
      {active && (
        <FullscreenApp
          key={active}
          project={projectBySlug[active]}
          getOrigin={() => cards.current.get(active)?.querySelector<HTMLElement>(`.${s.screen}`) ?? null}
          onClose={() => setActive(null)}
        />
      )}
    </>
  );
}

function FullscreenApp({
  project,
  getOrigin,
  onClose,
}: {
  project: Project;
  getOrigin: () => HTMLElement | null;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const [sheet, setSheet] = useState(false);
  const browser = useBrowser(project);
  const path = project.embed || browser.path === "/" ? "" : browser.path;

  const originClip = () => {
    const r = getOrigin()?.getBoundingClientRect();
    if (!r) return "inset(30% 10% 30% 10% round 28px)";
    return `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round 28px)`;
  };

  useGSAP(() => {
    setScrollLocked(true);
    done.current?.focus({ preventScroll: true });
    if (!prefersReducedMotion()) {
      gsap.fromTo(
        root.current,
        { clipPath: originClip() },
        { clipPath: "inset(0px 0px 0px 0px round 0px)", duration: 0.6, ease: "ios" },
      );
    }
    return () => setScrollLocked(false);
  });

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (prefersReducedMotion()) {
      onClose();
      return;
    }
    gsap.to(root.current, { clipPath: originClip(), duration: 0.45, ease: "power3.inOut", onComplete: onClose });
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return createPortal(
    <div ref={root} className={s.full} role="dialog" aria-modal="true" aria-label={project.name}>
      <header className={s.fullBar}>
        {browser.canBack && !project.embed ? (
          <button type="button" className={s.round} aria-label="Back" onClick={browser.back}>
            <Icon name="chevronLeft" size={19} />
          </button>
        ) : (
          <AppIcon slug={project.slug} size={30} />
        )}
        <label className={s.fullTitle}>
          <b>{project.name}</b>
          <span>
            {project.domain}
            {path}
            {!project.embed && <Icon name="chevronDown" size={11} strokeWidth={2.4} />}
          </span>
          {!project.embed && (
            // Tapping the title brings up the system's own list of pages.
            <select
              className={s.pagePicker}
              value={browser.path}
              aria-label={`Pages of ${project.name}`}
              onChange={(e) => browser.navigate(e.target.value)}
            >
              {browser.pages.map((p) => (
                <option key={p.path} value={p.path}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
        </label>
        <button type="button" className={s.round} aria-label={`About ${project.name}`} onClick={() => setSheet(true)}>
          <Icon name="info" size={19} />
        </button>
        <button ref={done} type="button" className={s.done} onClick={close}>
          Done
        </button>
      </header>
      <div className={s.fullBody}>
        <ProjectView project={project} browser={browser} mobile />
        {sheet && <ProjectSheet project={project} onClose={() => setSheet(false)} />}
      </div>
      <button type="button" className={s.homeBar} onClick={close} aria-label={`Close ${project.name}`}>
        <span />
      </button>
    </div>,
    document.body,
  );
}
