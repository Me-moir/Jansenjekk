"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Project } from "@/content/projects";
import { gsap, useGSAP } from "@/lib/gsap";
import { prefersReducedMotion } from "@/lib/smoother";
import { cx } from "@/lib/hooks";
import { AppIcon } from "../system/AppIcon";
import { Icon } from "../system/Icon";
import s from "./ProjectSheet.module.css";

/** A bottom sheet with the case study details, inside a window or full-screen app. */
export function ProjectSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (prefersReducedMotion()) {
      onCloseRef.current();
      return;
    }
    gsap.to(scrim.current, { opacity: 0, duration: 0.25 });
    gsap.to(sheet.current, {
      yPercent: 105,
      duration: 0.32,
      ease: "power2.in",
      onComplete: () => onCloseRef.current(),
    });
  }, []);

  useGSAP(() => {
    closeButton.current?.focus({ preventScroll: true });
    if (prefersReducedMotion()) return;
    gsap.from(scrim.current, { opacity: 0, duration: 0.3 });
    gsap.from(sheet.current, { yPercent: 105, duration: 0.55, ease: "ios" });
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <div className={s.layer}>
      <div ref={scrim} className={s.scrim} onClick={close} aria-hidden="true" />
      <div ref={sheet} className={cx("glass", s.sheet)} role="dialog" aria-label={`About ${project.name}`}>
        <span className={s.grabber} aria-hidden="true" />
        <div className={s.head}>
          <AppIcon slug={project.slug} size={46} />
          <div className={s.headText}>
            <h3>{project.name}</h3>
            <p>{project.summary}</p>
          </div>
          <button ref={closeButton} type="button" className={s.close} onClick={close} aria-label="Close details">
            <Icon name="close" size={14} strokeWidth={2.4} />
          </button>
        </div>

        <dl className={s.facts}>
          <div>
            <dt>Role</dt>
            <dd>{project.role}</dd>
          </div>
          <div>
            <dt>For</dt>
            <dd>{project.client}</dd>
          </div>
          <div>
            <dt>Year</dt>
            <dd>{project.year}</dd>
          </div>
        </dl>

        <p className={s.label}>What I built</p>
        <ul className={s.did}>
          {project.contributions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <ul className={s.tags} aria-label="Built with">
          {project.stack.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        {project.url && (
          <a className={cx("btn", "btn-primary", s.cta)} href={project.url} target="_blank" rel="noreferrer">
            Visit {project.domain}
            <Icon name="external" size={15} />
          </a>
        )}
      </div>
    </div>
  );
}
