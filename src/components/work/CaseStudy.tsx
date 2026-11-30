"use client";

import { useRef } from "react";
import type { PublishedWork } from "@/lib/portfolio-content";
import { gsap, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { AppIcon } from "../system/AppIcon";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { Devices } from "./Devices";
import { SiteExplorer } from "./SiteExplorer";
import s from "./CaseStudy.module.css";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A case study reads top to bottom in one column: the opening, the facts,
 * then Overview → Challenge → Approach → What I built → Outcome, and the
 * browsable site at full width after the text.
 */
export function CaseStudy({ project, projects }: { project: PublishedWork; projects: PublishedWork[] }) {
  const root = useRef<HTMLDivElement>(null);
  const index = projects.findIndex((p) => p.slug === project.slug);
  const next = projects[(index + 1) % projects.length];
  const cs = project.caseStudy;

  useGSAP(
    () => {
      ensureSmoother();
      if (prefersReducedMotion()) return;

      gsap.from("[data-open]", { opacity: 0, y: 24, duration: 1, ease: "ios", stagger: 0.08, delay: 0.2 });
      gsap.from("[data-hero-devices]", { opacity: 0, y: 60, scale: 0.97, duration: 1.3, ease: "ios", delay: 0.45 });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.from(el, { opacity: 0, y: 18, duration: 0.9, ease: "ios", scrollTrigger: { trigger: el, start: "top 88%" } });
      });
    },
    { scope: root, dependencies: [project.slug] },
  );

  return (
    <div ref={root} className={s.root}>
      {/* Opening */}
      <header className={s.hero}>
        <div className={s.heroText}>
          <SmartLink href="/work" className={s.back} data-open>
            <Icon name="chevronLeft" size={16} strokeWidth={2.2} />
            All work
          </SmartLink>
          <div className={s.titleRow} data-open>
            {project.preview && <AppIcon slug={project.preview.slug} size={56} />}
            <p className={cx("hud", s.kicker)}>
              Case study {pad(index + 1)} / {pad(projects.length)}
            </p>
          </div>
          <h1 className={s.title} data-open>
            {project.name}
          </h1>
          {cs.expansion && (
            <p className={s.expansion} data-open>
              {cs.expansion}
            </p>
          )}
          <p className={s.summary} data-open>
            {project.summary}
          </p>
          <div className={s.actions} data-open>
            {project.visitUrl && <a className="btn btn-primary" href={project.visitUrl} target="_blank" rel="noreferrer">
              Visit {project.hostname}
              {project.preview?.livePath}
              <Icon name="external" size={15} />
            </a>}
            {project.preview && <SmartLink href="#explore" className="btn btn-secondary">
              Browse it here
              <Icon name="chevronDown" size={16} />
            </SmartLink>}
          </div>
        </div>

        {project.preview && <div className={s.heroStage} data-hero-devices data-devices-host>
          <div className="wallpaper" />
          <Devices project={project.preview} size="lg" />
        </div>}

        <dl className={s.facts} data-open>
          <div>
            <dt>Client</dt>
            <dd>{project.client}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{project.role}</dd>
          </div>
          <div>
            <dt>Year</dt>
            <dd>{project.year}</dd>
          </div>
          <div>
            <dt>Built with</dt>
            <dd>{project.stack.join(", ")}</dd>
          </div>
        </dl>
      </header>

      <article className={s.body}>
        <div className={s.column}>
          <section className={s.section} aria-labelledby="overview-title">
            <Heading n={1} id="overview-title">
              Overview
            </Heading>
            <p className={s.goal} data-reveal>
              {cs.goal}
            </p>
            <p className={s.prose} data-reveal>
              {cs.context}
            </p>
          </section>

          <section className={s.section} aria-labelledby="challenge-title">
            <Heading n={2} id="challenge-title">
              The challenge
            </Heading>
            <p className={s.prose} data-reveal>
              {cs.problem}
            </p>
          </section>

          <section className={s.section} aria-labelledby="approach-title">
            <Heading n={3} id="approach-title">
              Approach
            </Heading>
            <ol className={s.steps}>
              {cs.approach.map((step, i) => (
                <li key={step.title} className={s.step} data-reveal>
                  <span className={cx("hud", s.stepNo)} aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={s.section} aria-labelledby="built-title">
            <Heading n={4} id="built-title">
              What I built
            </Heading>
            <ul className={s.built}>
              {project.contributions.map((item) => (
                <li key={item} data-reveal>
                  <Icon name="check" size={16} strokeWidth={2.4} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className={s.section} aria-labelledby="outcome-title">
            <Heading n={5} id="outcome-title">
              Outcome
            </Heading>
            <p className={s.outcome} data-reveal>
              <span className="status-light" aria-hidden="true" />
              <span>{cs.outcome}</span>
            </p>
          </section>
        </div>
      </article>

      {project.preview && <section id="explore" className={s.explore} aria-labelledby="explore-title">
        <div className={s.exploreHead}>
          <h2 id="explore-title" className={s.heading}>
            <span className={cx("hud", s.headingNo)}>{pad(6)}</span>
            The site, on web and mobile
          </h2>
          <p className={s.exploreLede}>Switch layouts, pick a page and scroll inside the screen.</p>
        </div>
        <div data-reveal>
          <SiteExplorer project={project.preview} />
        </div>
        <div className={s.exploreActions}>
          <a className="btn btn-primary" href={project.visitUrl} target="_blank" rel="noreferrer">
            Visit the live site
            <Icon name="external" size={15} />
          </a>
          <SmartLink href="/contact" className="btn btn-secondary">
            <Icon name="bubble" size={16} />
            Talk about a project
          </SmartLink>
        </div>
      </section>}

      {next && next.slug !== project.slug && (
        <SmartLink href={`/work/${next.slug}`} className={s.next} data-devices-host>
          <div className="wallpaper" />
          <span className={s.nextText}>
            <span className={cx("hud", s.nextKicker)}>Next case study</span>
            <span className={s.nextName}>{next.name}</span>
            <span className={s.nextTagline}>{next.tagline}</span>
            <span className={s.nextGo}>
              Open
              <Icon name="chevronRight" size={16} strokeWidth={2.2} />
            </span>
          </span>
          <div className={s.nextDevices} aria-hidden="true">
            {next.preview && <Devices project={next.preview} />}
          </div>
        </SmartLink>
      )}
    </div>
  );
}

function Heading({ n, id, children }: { n: number; id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className={s.heading} data-reveal>
      <span className={cx("hud", s.headingNo)}>{pad(n)}</span>
      {children}
    </h2>
  );
}
