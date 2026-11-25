"use client";

import { useEffect, useRef } from "react";
import type { CaptureVariant } from "@/content/captures";
import type { Project } from "@/content/projects";
import { cx } from "@/lib/hooks";
import { LiveFrame } from "./LiveFrame";
import type { Browser } from "./useBrowser";
import s from "./ProjectView.module.css";

/**
 * What a window shows: the live site in an iframe when the project allows
 * embedding, otherwise the captured pages. Captures scroll like the real
 * page and their links work: captured pages open in place, anything else
 * opens the live site in a new tab.
 */
export function ProjectView({ project, browser, mobile = false }: { project: Project; browser: Browser; mobile?: boolean }) {
  if (project.embed) {
    return (
      <LiveFrame
        src={project.url + browser.path}
        title={`${project.name}, live`}
        width={mobile ? 390 : 1280}
      />
    );
  }
  return <CaptureView project={project} browser={browser} mobile={mobile} />;
}

function CaptureView({ project, browser, mobile }: { project: Project; browser: Browser; mobile: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const page = browser.page;

  // A new page starts at the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [page?.path]);

  if (!page) {
    return (
      <div className={s.empty}>
        <p>No captures yet. Run npm run capture to take them.</p>
      </div>
    );
  }

  return (
    <div ref={scroller} className={cx(s.scroller, mobile && s.forceMobile)}>
      <Variant key={`${page.path}-d`} project={project} browser={browser} v={page.desktop} kind="desktop" title={page.title} />
      <Variant key={`${page.path}-m`} project={project} browser={browser} v={page.mobile} kind="mobile" title={page.title} />
    </div>
  );
}

function Variant({
  project,
  browser,
  v,
  kind,
  title,
}: {
  project: Project;
  browser: Browser;
  v: CaptureVariant;
  kind: "desktop" | "mobile";
  title: string;
}) {
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <div className={s.page} data-variant={kind} style={{ aspectRatio: `${v.w} / ${v.h}` }}>
      {v.tiles.map((tile, i) => (
        // Tiles are pre-cut WebP, so they skip the image optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={tile.src}
          src={tile.src}
          alt={i === 0 ? `${project.name}, ${title} (${kind} layout, captured)` : ""}
          width={v.w}
          height={tile.h}
          loading={i === 0 ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className={s.tile}
        />
      ))}
      {v.links.map(([x, y, w, h, href, label], i) => {
        const inPlace = browser.has(href);
        return (
          <a
            key={i}
            href={project.url + href}
            target="_blank"
            rel="noreferrer"
            tabIndex={-1}
            aria-hidden="true"
            title={inPlace ? label : `${label} (opens the live site)`}
            className={s.hot}
            data-in-place={inPlace}
            style={{ left: pct(x, v.w), top: pct(y, v.h), width: pct(w, v.w), height: pct(h, v.h) }}
            onClick={(e) => {
              if (!inPlace || e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              browser.navigate(href);
            }}
          />
        );
      })}
    </div>
  );
}
