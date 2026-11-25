"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Download } from "@/components/animate-ui/icons/download";
import { resume } from "@/content/resume";
import { site } from "@/content/site";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { prefersReducedMotion } from "@/lib/smoother";
import { RoleSheet } from "./RoleSheet";
import s from "./AboutSummary.module.css";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const pages = ["Profile", "Skills", "Experience", "Education", "Projects", "Seminars"] as const;
export type BackgroundTab = (typeof pages)[number];

type Entry = {
  title: string;
  period: string;
  organization?: string;
  detail?: string;
};

function EntryList({ entries }: { entries: readonly Entry[] }) {
  return (
    <ul className={s.entries} role="list">
      {entries.map(({ title, period, organization, detail }) => (
        <li key={title} className={s.entry}>
          <div className={s.entryHeading}>
            <h4>{title}</h4>
            <span className={s.period}>{period}</span>
          </div>
          {organization && <p className={s.organization}>{organization}</p>}
          {detail && <p className={s.detail}>{detail}</p>}
        </li>
      ))}
    </ul>
  );
}

function PageContent({
  page,
  selectedRoleIndex,
  onSelectRole,
}: {
  page: BackgroundTab;
  selectedRoleIndex: number | null;
  onSelectRole: (index: number, trigger: HTMLButtonElement) => void;
}) {
  switch (page) {
    case "Profile":
      return (
        <>
          <div className={s.spread} data-panel-item>
            <header>
              <h3 className={s.profileName}>{resume.name}</h3>
              <p className={s.profileAlias}>Also known as {site.name}</p>
            </header>
            <p className={s.profileBio}>
              I am a third-year student studying <strong>Information Systems</strong> with a major in Business Analytics at the{" "}
              <strong><a href="https://www.ust.edu.ph/" target="_blank" rel="noreferrer">{site.education.school}</a></strong>
              {" "}and founded{" "}
              <strong><a href="https://www.notusregalia.tech/" target="_blank" rel="noreferrer">Notus Regalia</a></strong>,
              a defense technology startup. I build AI-driven web applications with TypeScript, React,
              Next.js, Python, and LLM APIs, and hold <strong>Palantir Foundry</strong> and <strong>AIP certifications</strong>.
              My background also includes university election administration, student leadership,
              communications, and three years of Medical Technology studies.
            </p>
          </div>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Practice areas</h3>
            <ul className={s.roles} role="list" aria-label="Practice areas">
              {site.practiceAreas.map((role, index) => (
                <li key={role.title}>
                  <button
                    type="button"
                    className={s.rolePill}
                    data-pointer="highlight"
                    aria-haspopup="dialog"
                    aria-expanded={selectedRoleIndex === index}
                    onClick={(event) => onSelectRole(index, event.currentTarget)}
                  >
                    {role.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Student elections and campus communications</h3>
            <p>
              I serve as an executive secretary for{" "}
              <strong><a href="https://web.facebook.com/USTCentralCOMELEC" target="_blank" rel="noreferrer">UST Central COMELEC</a></strong>,
              where I handle correspondence and records and coordinate with university offices. I’ve also worked on the creative side of campus life, including coordinating publicity for Paskuhan and Agape across student organizations.
            </p>
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Clarity when it counts</h3>
            <p>I think about what someone needs to know, what they need to do next, and what happens if something goes wrong. Those questions matter to me just as much when I’m designing an interface as when I’m building the system behind it.</p>
          </section>
        </>
      );
    case "Skills":
      return (
        <dl className={s.skills}>
          {resume.skills.map(({ title, tools, logos }) => (
            <div key={title} className={s.skill} data-panel-item>
              <dt>{title}</dt>
              <dd>
                {tools}
                {logos && (
                  <span className={s.skillLogos}>
                    {logos.map(({ name, icon }) => (
                      <Image key={icon} src={`/skills/${icon}.svg`} width={20} height={20} alt={name} title={name} />
                    ))}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      );
    case "Experience":
      return resume.experience.map(({ heading, entries }) => (
        <section key={heading} className={s.spread} data-panel-item>
          <h3 className={s.groupTitle}>{heading}</h3>
          <EntryList entries={entries} />
        </section>
      ));
    case "Education":
      return (
        <>
          <section className={s.spread} data-panel-item>
            <div>
              <header className={s.school}>
                <Image src="/hero/ust-seal.webp" width={52} height={52} alt="" />
                <h3>{site.education.school}</h3>
              </header>
              <p className={s.educationIntro}>I spent three years studying Medical Technology at UST before moving into Information Systems. I now major in Business Analytics, where I get to bring together data, software, and how people make decisions.</p>
            </div>
            <EntryList entries={resume.education} />
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Certifications</h3>
            <EntryList entries={resume.certifications} />
          </section>
        </>
      );
    case "Projects":
      return (
        <>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Hackathons</h3>
            <EntryList entries={resume.projects} />
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Startup Projects</h3>
            <EntryList entries={resume.startupProjects} />
          </section>
        </>
      );
    case "Seminars":
      return (
        <section className={s.spread} data-panel-item>
          <h3 className={s.groupTitle}>Training & seminars</h3>
          <EntryList entries={resume.seminars} />
        </section>
      );
  }
}

function measureTab(button: HTMLButtonElement, indicator: HTMLSpanElement) {
  return {
    x: button.offsetLeft,
    y: button.offsetTop + button.offsetHeight - (indicator.offsetHeight || 3),
    width: button.offsetWidth,
  };
}

function resetPanel(panel: HTMLDivElement) {
  delete panel.dataset.leaving;
  gsap.killTweensOf(panel);
  gsap.set(panel, { clearProps: "opacity,transform" });
  const items = panel.querySelectorAll("[data-panel-item]");
  if (items.length > 0) {
    gsap.killTweensOf(items);
    gsap.set(items, { clearProps: "opacity,transform" });
  }
}

export function AboutSummary({ activeTab, onTabChange }: {
  activeTab: BackgroundTab;
  onTabChange: (tab: BackgroundTab) => void;
}) {
  const [selectedRoleIndex, setSelectedRoleIndex] = useState<number | null>(null);
  const roleTriggerRef = useRef<HTMLButtonElement | null>(null);
  const activeIndex = pages.indexOf(activeTab);
  const tabsRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activeIndexRef = useRef(activeIndex);
  const prevIndexRef = useRef(activeIndex);
  const indicatorReadyRef = useRef(false);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  useIsomorphicLayoutEffect(() => {
    const tabs = tabsRef.current;
    const indicator = indicatorRef.current;
    if (!tabs || !indicator) return;

    let cancelled = false;
    const snapIndicator = () => {
      if (cancelled) return;
      const button = tabRefs.current[activeIndexRef.current];
      if (!button) return;
      gsap.killTweensOf(indicator);
      gsap.set(indicator, measureTab(button, indicator));
      tabs.dataset.indicatorReady = "true";
      indicatorReadyRef.current = true;
    };

    snapIndicator();

    const observer = new ResizeObserver(snapIndicator);
    observer.observe(tabs);
    document.fonts?.ready.then(snapIndicator);

    return () => {
      cancelled = true;
      observer.disconnect();
      timelineRef.current?.kill();
      timelineRef.current = null;
      gsap.killTweensOf(indicator);
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    activeIndexRef.current = activeIndex;
    const prevIndex = prevIndexRef.current;
    prevIndexRef.current = activeIndex;

    const tabs = tabsRef.current;
    const indicator = indicatorRef.current;
    const nextButton = tabRefs.current[activeIndex];

    if (prevIndex === activeIndex) {
      if (tabs && indicator && nextButton && indicatorReadyRef.current) {
        gsap.set(indicator, measureTab(nextButton, indicator));
      }
      return;
    }

    const direction = activeIndex > prevIndex ? 1 : -1;
    const reduced = prefersReducedMotion();

    if (tabs && indicator && nextButton) {
      const target = measureTab(nextButton, indicator);
      if (reduced || !indicatorReadyRef.current) {
        gsap.set(indicator, target);
        tabs.dataset.indicatorReady = "true";
        indicatorReadyRef.current = true;
      } else {
        gsap.to(indicator, {
          ...target,
          duration: 0.42,
          ease: "ios",
          overwrite: "auto",
        });
      }
    }

    const stage = stageRef.current;
    const prevPanel = panelRefs.current[prevIndex];
    const nextPanel = panelRefs.current[activeIndex];
    if (!stage || !prevPanel || !nextPanel) return;

    const wasAnimating = stage.dataset.animating === "true";
    const currentStageHeight = wasAnimating ? stage.getBoundingClientRect().height : 0;

    timelineRef.current?.kill();
    timelineRef.current = null;

    panelRefs.current.forEach((panel, i) => {
      if (panel && i !== prevIndex && i !== activeIndex) resetPanel(panel);
    });

    if (reduced) {
      resetPanel(prevPanel);
      resetPanel(nextPanel);
      delete stage.dataset.animating;
      gsap.killTweensOf(stage);
      gsap.set(stage, { clearProps: "height" });
      ScrollTrigger.refresh();
      return;
    }

    resetPanel(nextPanel);
    prevPanel.dataset.leaving = "true";

    gsap.killTweensOf(stage);
    stage.style.height = "";
    const fromHeight = wasAnimating && currentStageHeight > 0 ? currentStageHeight : prevPanel.offsetHeight;
    const toHeight = nextPanel.offsetHeight;

    stage.dataset.animating = "true";
    gsap.set(stage, { height: fromHeight });

    const nextItems = nextPanel.querySelectorAll<HTMLElement>("[data-panel-item]");
    const incomingTargets = nextItems.length > 0 ? nextItems : nextPanel;

    const tl = gsap.timeline({
      onComplete: () => {
        delete stage.dataset.animating;
        gsap.set(stage, { clearProps: "height" });
        timelineRef.current = null;
        ScrollTrigger.refresh();
      },
    });

    tl.to(
      prevPanel,
      {
        opacity: 0,
        x: -direction * 24,
        duration: 0.2,
        ease: "power2.in",
        onComplete: () => resetPanel(prevPanel),
      },
      0,
    );

    if (Math.abs(fromHeight - toHeight) > 1) {
      tl.to(
        stage,
        {
          height: toHeight,
          duration: 0.44,
          ease: "ios",
        },
        0.04,
      );
    }

    tl.fromTo(
      incomingTargets,
      { opacity: 0, x: direction * 28 },
      {
        opacity: 1,
        x: 0,
        duration: 0.44,
        stagger: nextItems.length > 1 ? 0.035 : 0,
        ease: "ios",
        immediateRender: true,
        clearProps: "opacity,transform",
      },
      0.1,
    );

    timelineRef.current = tl;
  }, [activeIndex]);

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    let next: number;

    switch (event.key) {
      case "ArrowRight":
        next = (activeIndex + 1) % pages.length;
        break;
      case "ArrowLeft":
        next = (activeIndex + pages.length - 1) % pages.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = pages.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    onTabChange(pages[next]);
    tabRefs.current[next]?.focus();
  }

  return (
    <section className={s.background} id="profile" aria-labelledby="background-title">
      <h2 id="background-title" className="visually-hidden">Background</h2>
      <header className={s.navigation}>
        <div
          ref={tabsRef}
          className={s.tabs}
          role="tablist"
          aria-label="My background sections"
          onKeyDown={navigateTabs}
        >
          {pages.map((page, index) => (
            <button
              key={page}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`about-summary-tab-${page.toLowerCase()}`}
              className={s.tab}
              type="button"
              role="tab"
              aria-selected={activeTab === page}
              aria-controls={`about-summary-panel-${page.toLowerCase()}`}
              tabIndex={activeTab === page ? 0 : -1}
              onClick={() => onTabChange(page)}
            >
              {page}
            </button>
          ))}
          <span ref={indicatorRef} className={s.indicator} aria-hidden="true" />
        </div>
        <div className={s.downloads}>
          <AnimateIcon asChild animateOnHover>
            <a href="/documents/Tesnado_Resume_ATS.pdf" download>
              <Download size={16} strokeWidth={2} /> Résumé
            </a>
          </AnimateIcon>
          <AnimateIcon asChild animateOnHover>
            <a href="/documents/Tesnado_CV.pdf" download aria-label="Download curriculum vitae">
              <Download size={16} strokeWidth={2} /> CV
            </a>
          </AnimateIcon>
        </div>
      </header>

      <div ref={stageRef} className={s.stage}>
        {pages.map((page, index) => {
          const selected = activeTab === page;
          return (
            <div
              key={page}
              ref={(el) => {
                panelRefs.current[index] = el;
              }}
              id={`about-summary-panel-${page.toLowerCase()}`}
              className={s.panel}
              role="tabpanel"
              aria-labelledby={`about-summary-tab-${page.toLowerCase()}`}
              aria-hidden={!selected || undefined}
              data-active={selected ? "true" : "false"}
              inert={!selected || undefined}
              tabIndex={selected ? 0 : -1}
            >
              <PageContent
                page={page}
                selectedRoleIndex={selectedRoleIndex}
                onSelectRole={(roleIdx, trigger) => {
                  roleTriggerRef.current = trigger;
                  setSelectedRoleIndex(roleIdx);
                }}
              />
            </div>
          );
        })}
      </div>

      {selectedRoleIndex !== null && (
        <RoleSheet
          roles={site.practiceAreas}
          index={selectedRoleIndex}
          onSelectIndex={setSelectedRoleIndex}
          onClose={() => {
            setSelectedRoleIndex(null);
            roleTriggerRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </section>
  );
}
