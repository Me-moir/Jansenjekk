"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Download } from "@/components/animate-ui/icons/download";
import type { PublishedAbout } from "@/lib/portfolio-content";
import type { PortfolioEntry } from "@/lib/portfolio-schema";
import { resume } from "@/content/resume";
import { site } from "@/content/site";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { prefersReducedMotion, scrollToTarget } from "@/lib/smoother";
import { FormattedText } from "../system/FormattedText";
import { Icon } from "../system/Icon";
import { markdownToPlainText } from "@/lib/rich-text";
import { AboutPreviewText } from "./AboutPreviewText";
import { RoleSheet } from "./RoleSheet";
import s from "./AboutSummary.module.css";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const pages = ["Profile", "Skills", "Experience", "Education", "Projects", "Seminars"] as const;
export type BackgroundTab = (typeof pages)[number];

function groupExperience(entries: PortfolioEntry[]) {
  const groups = new Map<string, PortfolioEntry[]>();
  for (const entry of entries) {
    const heading = entry.group || "Experience";
    const group = groups.get(heading);
    if (group) group.push(entry);
    else groups.set(heading, [entry]);
  }
  return [...groups];
}

const issuerLogos = new Map([
  ["palantir technologies", "palantir"],
  ["university of santo tomas · college of information and computing sciences", "ust-cics"],
  ["university of santo tomas · faculty of pharmacy", "ust-pharmacy"],
  ["university of santo tomas · senior high school", "ust-shs"],
]);

function EntryList({ entries, showIssuerLogos = false, showPreviews = false }: {
  entries: readonly PortfolioEntry[];
  showIssuerLogos?: boolean;
  showPreviews?: boolean;
}) {
  const formattedText = (text: string) => showPreviews
    ? <AboutPreviewText formatted text={text} />
    : <FormattedText text={text} />;

  return (
    <ul className={s.entries} role="list">
      {entries.map(({ id, title, period, organization, detail }) => {
        const logo = showIssuerLogos ? issuerLogos.get(organization.trim().toLowerCase()) : undefined;

        return (
          <li key={id} className={s.entry} data-issuer-logo={logo}>
            {logo && logo !== "palantir" && (
              <Image className={s.issuerLogo} src={`/education/${logo}.webp`} width={56} height={56} alt="" unoptimized />
            )}
            <div className={s.entryHeading}>
              <h4>{showPreviews ? <AboutPreviewText text={title} /> : title}</h4>
              <span className={s.period}>{showPreviews ? <AboutPreviewText text={period} /> : period}</span>
            </div>
            {organization && <p className={s.organization}>{formattedText(organization)}</p>}
            {detail && <p className={s.detail}>{formattedText(detail)}</p>}
          </li>
        );
      })}
    </ul>
  );
}

async function copyPlainText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function CopyBioButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  if (!text) return null;

  const handleCopy = async () => {
    const ok = await copyPlainText(text);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 4000);
  };

  return (
    <>
      <span
        className={s.copyFeedback}
        data-copied={copied ? "true" : undefined}
        aria-hidden={!copied}
      >
        Copied to clipboard
      </span>
      <button
        type="button"
        className={s.copyBioButton}
        data-pointer="highlight"
        data-copied={copied ? "true" : undefined}
        onClick={() => void handleCopy()}
        aria-label="Copy biography to clipboard"
        title={copied ? "Copied to clipboard" : "Copy biography"}
      >
        <span className={s.copyIconStack}>
          <span className={s.copyDefault} aria-hidden={copied}>
            <Icon name="copy" size={14} />
          </span>
          <svg
            className={s.copyCheck}
            width={15}
            height={15}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path
              className={s.copyCheckPath}
              d="M5 12.6l4.4 4.4L19 7.4"
              pathLength={1}
            />
          </svg>
        </span>
      </button>
      <span className={s.srOnly} aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </>
  );
}

type Spring = { stiffness: number; damping: number; mass: number };
// Opening carries a little weight: slightly underdamped, so the drawer settles
// a hair past its height and back. Closing is critically damped, so it lands
// without a bounce.
const OPEN_SPRING: Spring = { stiffness: 170, damping: 23, mass: 1.1 };
const CLOSE_SPRING: Spring = { stiffness: 230, damping: 31, mass: 1.05 };

function BiographyBody({ paragraphs, plainText }: { paragraphs: string[]; plainText: string }) {
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const motion = useRef({ x: 0, v: 0, target: 0, raf: 0, last: 0 });

  useEffect(() => {
    const drawer = drawerRef.current;
    const inner = innerRef.current;
    if (!drawer || !inner) return;
    const m = motion.current;
    m.target = expanded ? 1 : 0;
    const spring = expanded ? OPEN_SPRING : CLOSE_SPRING;
    const items = Array.from(inner.children) as HTMLElement[];

    const paint = () => {
      const full = inner.scrollHeight;
      const shown = Math.max(0, m.x) * full;
      drawer.style.height = `${shown}px`;
      // Each paragraph surfaces as the drawer's edge reaches it.
      const top = inner.getBoundingClientRect().top;
      for (const item of items) {
        const box = item.getBoundingClientRect();
        // Layout position only: strip the transform we apply below.
        const offset = box.top - top - (Number.parseFloat(item.dataset.shift ?? "0") || 0);
        const reach = (shown - offset) / Math.max(1, box.height * 0.75);
        const t = Math.min(1, Math.max(0, reach));
        item.style.opacity = String(t);
        item.dataset.shift = String((1 - t) * 12);
        item.style.transform = `translate3d(0, ${(1 - t) * 12}px, 0)`;
        item.style.filter = t >= 1 ? "" : `blur(${(1 - t) * 4}px)`;
      }
    };

    const settle = () => {
      m.raf = 0;
      m.x = m.target;
      m.v = 0;
      paint();
      if (m.target === 1) {
        drawer.style.height = "auto";
        for (const item of items) {
          item.style.opacity = "1";
          item.style.transform = "";
          item.style.filter = "";
          item.dataset.shift = "0";
        }
      } else {
        drawer.style.visibility = "hidden";
      }
      ScrollTrigger.refresh();
    };

    // Already at rest where we need to be (first mount): nothing to animate.
    if (!m.raf && m.x === m.target && m.v === 0) return;

    drawer.style.visibility = "visible";
    if (prefersReducedMotion()) {
      cancelAnimationFrame(m.raf);
      settle();
      return;
    }

    // Closing from below the fold: glide back to the top of the bio while the
    // drawer folds, so the reader is not left in empty space.
    if (!expanded) {
      const root = rootRef.current;
      if (root && root.getBoundingClientRect().top < 0) scrollToTarget(root, true, 120);
    }

    const step = (now: number) => {
      const dt = Math.min(0.064, (now - (m.last || now)) / 1000);
      m.last = now;
      // Fixed sub-steps keep the integration stable on slow frames.
      const n = Math.max(1, Math.ceil(dt / 0.004));
      const h = dt / n;
      for (let i = 0; i < n; i += 1) {
        const force = -spring.stiffness * (m.x - m.target) - spring.damping * m.v;
        m.v += (force / spring.mass) * h;
        m.x += m.v * h;
      }
      if (Math.abs(m.x - m.target) < 0.0008 && Math.abs(m.v) < 0.002) {
        settle();
        return;
      }
      paint();
      m.raf = requestAnimationFrame(step);
    };

    cancelAnimationFrame(m.raf);
    m.last = 0;
    m.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(m.raf);
  }, [expanded]);

  if (paragraphs.length === 0) return null;

  const [first, ...rest] = paragraphs;
  const hasMore = rest.length > 0;
  // A closing period gives way to the ellipsis while collapsed, so the two never stack.
  const endsWithPeriod = hasMore && /\.\s*$/.test(first) && !/\.\.\.\s*$|…\s*$/.test(first);
  const lead = endsWithPeriod ? first.replace(/\.\s*$/, "") : first;

  return (
    <div ref={rootRef} className={s.biography}>
      <p>
        <AboutPreviewText formatted text={lead} />
        {hasMore && (
          <span className={s.bioEnding} data-open={expanded ? "true" : undefined} aria-hidden="true">
            <span className={s.bioEllipsis}>…</span>
            {endsWithPeriod && <span className={s.bioPeriod}>.</span>}
          </span>
        )}
        {endsWithPeriod && <span className={s.srOnly}>.</span>}
      </p>
      {hasMore && (
        <div
          ref={drawerRef}
          id="biography-more"
          className={s.bioDrawer}
          inert={!expanded}
          aria-hidden={!expanded}
        >
          <div ref={innerRef} className={s.bioDrawerInner}>
            {rest.map((paragraph, index) => (
              <p key={index}><AboutPreviewText formatted text={paragraph} /></p>
            ))}
          </div>
        </div>
      )}
      <div className={s.bioActions}>
        <CopyBioButton text={plainText} />
        {hasMore && (
          <button
            type="button"
            className={s.bioToggle}
            data-pointer="highlight"
            data-open={expanded ? "true" : undefined}
            aria-expanded={expanded}
            aria-controls="biography-more"
            onClick={() => setExpanded((open) => !open)}
          >
            <span className={s.bioToggleLabels}>
              <span className={s.bioToggleMore} aria-hidden={expanded}>Learn more</span>
              <span className={s.bioToggleLess} aria-hidden={!expanded}>Show less</span>
            </span>
            <span className={s.bioToggleIcon} aria-hidden="true">
              <span />
              <span />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

function PageContent({
  content,
  page,
  selectedRoleIndex,
  onSelectRole,
}: {
  content: PublishedAbout;
  page: BackgroundTab;
  selectedRoleIndex: number | null;
  onSelectRole: (index: number, trigger: HTMLButtonElement) => void;
}) {
  switch (page) {
    case "Profile": {
      const bioParagraphs = [content.about.bio, content.about.campus]
        .filter(Boolean)
        .flatMap((block) => block.replace(/\r\n/g, "\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean));
      const plainBiography = bioParagraphs.map(markdownToPlainText).join("\n\n");

      return (
        <>
          <div className={s.spread} data-panel-item>
            <header>
              <h3 className={s.profileName}>{resume.name}</h3>
              <p className={s.profileAlias}>Also known as Jansen Jekk</p>
            </header>
            <ul className={s.roles} role="list" aria-label="Practice areas">
              {content.practiceAreas.map((role, index) => (
                <li key={role.id}>
                  <button
                    type="button"
                    className={s.rolePill}
                    data-pointer="highlight"
                    aria-haspopup="dialog"
                    aria-expanded={selectedRoleIndex === index}
                    onClick={(event) => onSelectRole(index, event.currentTarget)}
                  >
                    <AboutPreviewText text={role.title} inControl />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <section className={s.spread} data-panel-item aria-labelledby="biography-title">
            <h3 id="biography-title" className={s.groupTitle}>Biography</h3>
            <BiographyBody paragraphs={bioParagraphs} plainText={plainBiography} />
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Principle</h3>
            <p><AboutPreviewText formatted text={content.about.approach} /></p>
          </section>
        </>
      );
    }
    case "Skills":
      return (
        <dl className={s.skills}>
          {resume.skills.map(({ title, tools, logos }) => (
            <div key={title} className={s.skill} data-panel-item>
              <dt><AboutPreviewText text={title} /></dt>
              <dd>
                <AboutPreviewText text={tools} />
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
      return groupExperience(content.entries.experience).map(([heading, entries]) => (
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
              <p className={s.educationIntro}><FormattedText text={content.about.education} /></p>
            </div>
            <EntryList entries={content.entries.education} showIssuerLogos />
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Certifications</h3>
            <EntryList entries={content.entries.certifications} showIssuerLogos />
          </section>
        </>
      );
    case "Projects":
      return (
        <>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Hackathons</h3>
            <EntryList entries={content.entries.projects} showPreviews />
          </section>
          <section className={s.spread} data-panel-item>
            <h3 className={s.groupTitle}>Startup Projects</h3>
            <EntryList entries={content.entries.startupProjects} showPreviews />
          </section>
        </>
      );
    case "Seminars":
      return (
        <section className={s.spread} data-panel-item>
          <h3 className={s.groupTitle}>Training & seminars</h3>
          <EntryList entries={content.entries.seminars} showPreviews />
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

export function AboutSummary({ content, activeTab, onTabChange }: {
  content: PublishedAbout;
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
            <a href={content.files.resume ? "/media/resume" : "/documents/Tesnado_Resume_ATS.pdf"} download>
              <Download size={16} strokeWidth={2} /> Résumé
            </a>
          </AnimateIcon>
          <AnimateIcon asChild animateOnHover>
            <a href={content.files.cv ? "/media/cv" : "/documents/Tesnado_CV.pdf"} download aria-label="Download curriculum vitae">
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
                content={content}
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
          roles={content.practiceAreas}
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
