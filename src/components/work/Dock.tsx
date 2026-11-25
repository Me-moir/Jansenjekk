"use client";

import { useRef } from "react";
import { projects, type ProjectSlug } from "@/content/projects";
import { gsap } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { prefersReducedMotion } from "@/lib/smoother";
import { AppIcon } from "../system/AppIcon";
import { Icon } from "../system/Icon";
import s from "./Dock.module.css";

const BASE = 52;
const REACH = 150;
const GROWTH = 0.5;

type Props = {
  status: Record<ProjectSlug, "open" | "minimized" | "closed">;
  focused: ProjectSlug | null;
  overview: boolean;
  onActivate: (slug: ProjectSlug) => void;
  onOverview: () => void;
  onTidy: () => void;
  registerIcon: (slug: ProjectSlug, el: HTMLElement | null) => void;
};

export function Dock({ status, focused, overview, onActivate, onOverview, onTidy, registerIcon }: Props) {
  const dock = useRef<HTMLDivElement>(null);

  // Icons swell toward the pointer, pushing their neighbours aside.
  const magnify = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || prefersReducedMotion() || !dock.current) return;
    dock.current.querySelectorAll<HTMLElement>("[data-dock-item]").forEach((item) => {
      const rect = item.getBoundingClientRect();
      const distance = Math.abs(e.clientX - (rect.left + rect.width / 2));
      const t = Math.max(0, 1 - distance / REACH);
      const size = BASE * (1 + GROWTH * t * t * (3 - 2 * t));
      gsap.to(item, { width: size, height: size, duration: 0.18, ease: "power2.out", overwrite: "auto" });
    });
  };
  const rest = () => {
    if (!dock.current) return;
    gsap.to(dock.current.querySelectorAll("[data-dock-item]"), {
      width: BASE,
      height: BASE,
      duration: 0.4,
      ease: "power3.out",
      overwrite: "auto",
    });
  };

  return (
    <div className={s.row}>
      <nav
        ref={dock}
        className={cx("glass", s.dock)}
        aria-label="Project dock"
        onPointerMove={magnify}
        onPointerLeave={rest}
      >
        {projects.map((p) => {
          const st = status[p.slug];
          const label =
            st === "closed" ? `Open ${p.name}` : st === "minimized" ? `Restore ${p.name}` : `Show ${p.name}`;
          return (
            <button
              key={p.slug}
              type="button"
              data-dock-item
              data-pointer="free"
              ref={(el) => registerIcon(p.slug, el)}
              className={s.item}
              aria-label={label}
              aria-current={focused === p.slug ? "true" : undefined}
              onClick={() => onActivate(p.slug)}
            >
              <AppIcon slug={p.slug} size={BASE} className={s.icon} />
              <span className={s.tip} aria-hidden="true">
                {p.name}
              </span>
              {st !== "closed" && <span className={cx(s.dot, st === "minimized" && s.dotDim)} aria-hidden="true" />}
            </button>
          );
        })}
        <span className={s.divider} aria-hidden="true" />
        <button
          type="button"
          className={cx(s.tool, overview && s.toolOn)}
          aria-pressed={overview}
          aria-label="Show all windows"
          title="Show all windows"
          onClick={onOverview}
        >
          <Icon name="grid" size={22} />
        </button>
        <button type="button" className={s.tool} aria-label="Reset window layout" title="Reset window layout" onClick={onTidy}>
          <Icon name="reset" size={22} />
        </button>
      </nav>
    </div>
  );
}
