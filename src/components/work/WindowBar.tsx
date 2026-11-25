"use client";

import { useEffect, useRef, useState } from "react";
import { capturedAt } from "@/content/captures";
import type { Project } from "@/content/projects";
import { cx } from "@/lib/hooks";
import { Icon } from "../system/Icon";
import type { Browser } from "./useBrowser";
import s from "./Window.module.css";

type Props = {
  project: Project;
  browser: Browser;
  focused?: boolean;
  maximized?: boolean;
  infoOpen?: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
  onZoom?: () => void;
  onInfo?: () => void;
};

const capturedLabel = capturedAt
  ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(capturedAt))
  : "";

/** A browser-style title bar: window controls, history, address and page menu. */
export function WindowBar({
  project,
  browser,
  focused = true,
  maximized = false,
  infoOpen = false,
  onClose,
  onMinimize,
  onZoom,
  onInfo,
}: Props) {
  const [menu, setMenu] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const live = Boolean(project.embed);
  const path = live || browser.path === "/" ? "" : browser.path;

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setMenu(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [menu]);

  return (
    <div
      className={s.bar}
      data-drag-handle
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest("button, a, [role=menu]")) onZoom?.();
      }}
    >
      <div className={s.lights} data-focused={focused}>
        <button type="button" className={s.light} data-kind="close" aria-label={`Close ${project.name}`} onClick={onClose}>
          <Icon name="close" size={8} strokeWidth={3.4} />
        </button>
        <button type="button" className={s.light} data-kind="min" aria-label={`Minimize ${project.name}`} onClick={onMinimize}>
          <Icon name="minus" size={8} strokeWidth={3.4} />
        </button>
        <button
          type="button"
          className={s.light}
          data-kind="zoom"
          aria-label={maximized ? `Restore ${project.name} to its size` : `Fill the desktop with ${project.name}`}
          onClick={onZoom}
        >
          <Icon name={maximized ? "collapse" : "expand"} size={8} strokeWidth={3} />
        </button>
      </div>

      <div className={s.center}>
        {!live && (
          <div className={s.history}>
            <button type="button" className={s.action} disabled={!browser.canBack} onClick={browser.back} aria-label="Back">
              <Icon name="chevronLeft" size={17} />
            </button>
            <button type="button" className={s.action} disabled={!browser.canForward} onClick={browser.forward} aria-label="Forward">
              <Icon name="chevronRight" size={17} />
            </button>
          </div>
        )}
        <div ref={wrap} className={s.addressWrap}>
          <button
            type="button"
            className={s.address}
            disabled={live}
            aria-haspopup="menu"
            aria-expanded={menu}
            aria-label={`${project.domain}${path}. Show the pages in this preview`}
            onClick={() => setMenu((open) => !open)}
          >
            <Icon name="lock" size={11} strokeWidth={2.4} />
            <span className={s.domain}>{project.domain}</span>
            {path && <span className={s.path}>{path}</span>}
            {!live && <Icon name="chevronDown" size={12} strokeWidth={2.2} className={s.caret} />}
          </button>
          {menu && (
            <div className={cx("glass", s.menu)} role="menu" aria-label={`Pages of ${project.name}`}>
              {browser.pages.map((p) => (
                <button
                  key={p.path}
                  type="button"
                  role="menuitemradio"
                  aria-checked={p.path === browser.path}
                  className={s.menuItem}
                  onClick={() => {
                    browser.navigate(p.path);
                    setMenu(false);
                  }}
                >
                  <span>{p.label}</span>
                  <span className="hud">{p.path}</span>
                </button>
              ))}
              <a
                role="menuitem"
                className={cx(s.menuItem, s.menuLive)}
                href={project.url + browser.path}
                target="_blank"
                rel="noreferrer"
                onClick={() => setMenu(false)}
              >
                <span>Open this page on the live site</span>
                <Icon name="external" size={14} />
              </a>
            </div>
          )}
        </div>
      </div>

      <div className={s.actions}>
        <span
          className={cx("hud", s.chip)}
          title={live ? "The live site, running in this window" : `Captured ${capturedLabel}. The live site doesn't allow embedding.`}
        >
          {live ? <i className="status-light" aria-hidden="true" /> : <Icon name="camera" size={12} strokeWidth={2} />}
          {live ? "Live" : "Snapshot"}
        </span>
        <button type="button" className={s.action} aria-label={`About ${project.name}`} aria-pressed={infoOpen} onClick={onInfo}>
          <Icon name="info" size={17} />
        </button>
        <a
          className={s.action}
          href={project.url + (live ? "" : browser.path)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${project.domain} in a new tab`}
        >
          <Icon name="external" size={16} />
        </a>
      </div>
    </div>
  );
}
