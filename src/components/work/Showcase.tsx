"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import { useRef } from "react";
import { ChevronRight } from "@/components/animate-ui/icons/chevron-right";
import { ExternalLink } from "@/components/animate-ui/icons/external-link";
import type { PublishedWork } from "@/lib/portfolio-content";
import { gsap, useGSAP } from "@/lib/gsap";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { SmartLink } from "../system/SmartLink";
import { TourBrowser } from "./TourBrowser";
import { WorkLanding } from "./WorkLanding";
import s from "./Showcase.module.css";

/**
 * The Work page: a landing screen (WorkLanding), then one centered section per project: its title,
 * the story beside a grid of facts, and its own browser window below, fading
 * into the page at the bottom.
 * Each window is flown by an autopilot until the visitor takes the controls.
 */
export function Showcase({ projects }: { projects: PublishedWork[] }) {
  const previews = projects.flatMap(({ preview, name }) => preview ? [{ ...preview, name }] : []);
  const root = useRef<HTMLDivElement>(null);

  // Each window starts leaning back and comes upright as its section scrolls in.
  useGSAP(
    () => {
      ensureSmoother();
      if (prefersReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 900px)", () => {
        gsap.utils.toArray<HTMLElement>(`.${s.tilt}`).forEach((el) => {
          gsap.fromTo(
            el,
            { rotateX: 14, scale: 0.94, transformPerspective: 1800, transformOrigin: "50% 100%" },
            {
              rotateX: 0,
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: el, start: "top bottom", end: "top 30%", scrub: true },
            },
          );
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} className={s.root}>
      <section className={s.stage} aria-labelledby="work-title">

        {previews.length > 0 && projects.length > 0
          ? <WorkLanding projects={previews} firstSlug={projects[0].slug} />
          : <header className={s.work}><h1 id="work-title" className={s.name}>Work Showcase</h1></header>}

        <ol className={s.list}>
          {projects.map((p) => (
            <Work key={p.slug} project={p} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function Work({ project: p }: { project: PublishedWork }) {
  const id = `work-${p.slug}`;
  return (
    <li id={`project-${p.slug}`} className={s.work} aria-labelledby={id}>
      <header className={s.id}>
        <h2 id={id} className={s.name}>
          {p.name}
        </h2>
        <p className={s.client}>
          {p.client} · {p.year}
        </p>
      </header>

      <div className={s.copy}>
        <div className={s.story}>
          <p className={s.summary}>{p.summary}</p>
          <div className={s.actions}>
            <AnimateIcon asChild animateOnHover>
              <SmartLink href={`/work/${p.slug}`} className="btn btn-primary">
                Read the case study<span className="visually-hidden"> for {p.name}</span>
                <ChevronRight size={16} strokeWidth={2.2} />
              </SmartLink>
            </AnimateIcon>
            {p.visitUrl && <AnimateIcon asChild animateOnHover>
              <a href={p.visitUrl} target="_blank" rel="noreferrer" className="btn btn-secondary">
                Visit site<span className="visually-hidden"> of {p.name} (opens in a new tab)</span>
                <ExternalLink size={15} strokeWidth={2} />
              </a>
            </AnimateIcon>}
          </div>
        </div>

        <dl className={s.facts}>
          <div>
            <dt>Timeline</dt>
            <dd>{p.timeline}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{p.role}</dd>
          </div>
          <div className={s.factWide}>
            <dt>Stack</dt>
            <dd className={s.stack}>
              {p.stack.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </dd>
          </div>
        </dl>
      </div>

      {p.preview && <div className={s.tilt}>
        <TourBrowser active={p.preview.slug} solo />
      </div>}
    </li>
  );
}
