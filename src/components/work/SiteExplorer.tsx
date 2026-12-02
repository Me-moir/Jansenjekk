"use client";

import { useState } from "react";
import { capturedAt } from "@/content/captures";
import type { Project } from "@/content/projects";
import { cx } from "@/lib/hooks";
import { Icon } from "../system/Icon";
import { ProjectView } from "./ProjectView";
import { useBrowser } from "./useBrowser";
import s from "./SiteExplorer.module.css";

type Mode = "web" | "mobile";

const capturedLabel = capturedAt
  ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(capturedAt))
  : "";

/**
 * The captured site, browsable in place: switch between the web and mobile
 * layouts, jump between captured pages, scroll, and follow links.
 */
export function SiteExplorer({ project }: { project: Project }) {
  const browser = useBrowser(project);
  const [mode, setMode] = useState<Mode>("web");
  const path = browser.path === "/" ? "" : browser.path;

  return (
    <div className={s.explorer}>
      <div className={s.controls}>
        <div className={s.segmented} role="radiogroup" aria-label="Layout">
          {(["web", "mobile"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={s.segment}
              onClick={() => setMode(m)}
            >
              <Icon name={m === "web" ? "windows" : "grid"} size={15} />
              {m === "web" ? "Web" : "Mobile"}
            </button>
          ))}
        </div>
        <div className={s.pages} role="tablist" aria-label={`Pages of ${project.name}`}>
          {browser.pages.map((p) => (
            <button
              key={p.path}
              type="button"
              role="tab"
              aria-selected={p.path === browser.path}
              className={s.pageTab}
              onClick={() => browser.navigate(p.path)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.stage} data-mode={mode}>
        <div className="wallpaper" />

        {mode === "web" ? (
          <div className={s.browser}>
            <div className={s.bar}>
              <div className={s.nav}>
                <button type="button" disabled={!browser.canBack} onClick={browser.back} aria-label="Back">
                  <Icon name="chevronLeft" size={16} />
                </button>
                <button type="button" disabled={!browser.canForward} onClick={browser.forward} aria-label="Forward">
                  <Icon name="chevronRight" size={16} />
                </button>
              </div>
              <span className={s.address}>
                <Icon name="lock" size={10} strokeWidth={2.4} />
                <span>{project.domain}</span>
                {path && <span className={s.path}>{path}</span>}
              </span>
              <a
                className={s.open}
                href={project.url + browser.path}
                target="_blank"
                rel="noreferrer"
                aria-label="Open this page on the live site"
              >
                <Icon name="external" size={15} />
              </a>
            </div>
            <div className={s.viewport}>
              <ProjectView project={project} browser={browser} />
            </div>
          </div>
        ) : (
          <div className={s.phone}>
            <div className={s.phoneScreen}>
              <span className={s.island} aria-hidden="true" />
              <div className={s.phoneViewport}>
                <ProjectView project={project} browser={browser} mobile />
              </div>
            </div>
          </div>
        )}
      </div>

      <p className={cx("hud", s.note)}>
        <Icon name="camera" size={12} strokeWidth={2} />
        {project.embed
          ? "The live site, running in place."
          : `Snapshot captured ${capturedLabel}. Scroll inside the screen; links to captured pages open here, others open the live site.`}
      </p>
    </div>
  );
}
