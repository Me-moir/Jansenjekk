"use client";

import { useState } from "react";
import { projects, type ProjectSlug } from "@/content/projects";
import { ScrollTrigger } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { scrollToTarget } from "@/lib/smoother";
import { AppIcon } from "../system/AppIcon";
import { Icon } from "../system/Icon";
import { requestOpenProject } from "./events";
import s from "./ProjectIndex.module.css";

/** The projects again as briefs, for reading rather than playing. */
export function ProjectIndex() {
  const [expanded, setExpanded] = useState<ProjectSlug | null>(null);

  return (
    <section className={s.section} aria-labelledby="index-title">
      <div className={s.inner}>
        <h2 id="index-title" className={s.title}>
          Briefs
        </h2>
        <p className={s.lede}>What each system does, who it serves, and what I built.</p>

        <ul className={s.list}>
          {projects.map((p) => {
            const open = expanded === p.slug;
            return (
              <li key={p.slug} className={s.item} data-expanded={open}>
                <button
                  type="button"
                  className={s.row}
                  aria-expanded={open}
                  aria-controls={`details-${p.slug}`}
                  data-pointer="free"
                  onClick={() => setExpanded(open ? null : p.slug)}
                >
                  <AppIcon slug={p.slug} size={46} />
                  <span className={s.rowText}>
                    <b>{p.name}</b>
                    <span>{p.summary}</span>
                  </span>
                  <span className={s.year}>{p.year}</span>
                  <Icon name="chevronDown" size={18} className={s.chevron} />
                </button>
                <div
                  id={`details-${p.slug}`}
                  className={s.panel}
                  inert={!open}
                  onTransitionEnd={(e) => {
                    if (e.propertyName === "grid-template-rows") ScrollTrigger.refresh();
                  }}
                >
                  <div className={s.panelInner}>
                    <dl className={s.facts}>
                      <div>
                        <dt>Role</dt>
                        <dd>{p.role}</dd>
                      </div>
                      <div>
                        <dt>For</dt>
                        <dd>{p.client}</dd>
                      </div>
                      <div>
                        <dt>Built with</dt>
                        <dd>{p.stack.join(", ")}</dd>
                      </div>
                    </dl>
                    <ul className={s.did}>
                      {p.contributions.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                    <div className={s.actions}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          scrollToTarget(0);
                          requestOpenProject(p.slug);
                        }}
                      >
                        <Icon name="windows" size={17} />
                        Open window
                      </button>
                      <a className={cx("btn", "btn-secondary")} href={p.url} target="_blank" rel="noreferrer">
                        Visit the live site
                        <Icon name="external" size={15} />
                      </a>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
