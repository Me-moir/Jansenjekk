"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/content/site";
import { BOOT_SEEN_KEY } from "@/lib/boot";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { DEFAULT_THEME, prefs } from "@/lib/prefs";
import { ensureSmoother, prefersReducedMotion, scrollToTarget } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { RippleGrid } from "../work/RippleGrid";
import s from "./Privacy.module.css";

type SectionMeta = {
  id: string;
  label: string;
};

const SECTIONS: SectionMeta[] = [
  { id: "overview", label: "Overview & scope" },
  { id: "inquiries", label: "Contact inquiries" },
  { id: "storage", label: "Browser storage" },
  { id: "external", label: "Live previews & external links" },
  { id: "rights", label: "Your privacy rights" },
];

const STORAGE_MANIFEST: {
  key: string;
  store: "localStorage" | "sessionStorage";
  purpose: string;
  retention: string;
}[] = [
  {
    key: "pf:mode",
    store: "localStorage",
    purpose: "Remembers Day, Night, or Auto appearance mode.",
    retention: "Until cleared",
  },
  {
    key: "pf:theme",
    store: "localStorage",
    purpose: "Remembers your selected color palette.",
    retention: "Until cleared",
  },
  {
    key: "pf:cursor",
    store: "localStorage",
    purpose: "Remembers whether the custom cursor is enabled.",
    retention: "Until cleared",
  },
  {
    key: "pf:pointer",
    store: "localStorage",
    purpose: "Remembers whether the magnetic pointer snapping is enabled.",
    retention: "Until cleared",
  },
  {
    key: BOOT_SEEN_KEY,
    store: "sessionStorage",
    purpose: "Prevents the opening boot sequence from replaying in the same tab.",
    retention: "Current tab session",
  },
];

export function Privacy({ email }: { email: string }) {
  const root = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);
  const railStickyRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<number | null>(null);
  const resetTimer = useRef<number | null>(null);

  const [activeId, setActiveId] = useState<string>(SECTIONS[0].id);
  const [emailCopied, setEmailCopied] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);


  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  useGSAP(
    () => {
      const smoother = ensureSmoother();
      if (!prefersReducedMotion()) {
        const items = gsap.utils.toArray<HTMLElement>("[data-in]");
        gsap.fromTo(
          items,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            stagger: 0.055,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
      }

      /* ScrollSmoother transforms #smooth-content, which disables CSS sticky.
         Pin the desktop TOC rail with ScrollTrigger when the smoother is active. */
      if (smoother && layoutRef.current && railStickyRef.current) {
        const mm = gsap.matchMedia();
        mm.add("(min-width: 961px)", () => {
          const layout = layoutRef.current;
          const rail = railStickyRef.current;
          if (!layout || !rail) return;
          ScrollTrigger.create({
            trigger: layout,
            pin: rail,
            pinSpacing: false,
            start: "top 104px",
            end: () => `+=${Math.max(0, layout.offsetHeight - rail.offsetHeight)}`,
            invalidateOnRefresh: true,
          });
        });
      }
    },
    { scope: root },
  );

  useEffect(() => {
    const els = SECTIONS.map((sec) => document.getElementById(sec.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-18% 0px -64% 0px", threshold: 0 },
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const jumpTo = (id: string) => {
    setActiveId(id);
    scrollToTarget(`#${id}`, true, 108);
  };

  const copyEmail = async () => {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      setEmailCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        setEmailCopied(false);
        copyTimer.current = null;
      }, 3600);
    } catch {
      /* Clipboard unavailable */
    }
  };

  const resetLocalData = () => {
    try {
      prefs.setMode("system");
      prefs.setTheme(DEFAULT_THEME);
      prefs.setCursor(true);
      prefs.setPointer(true);
      localStorage.removeItem("pf:contact-draft");
      localStorage.removeItem("pf:contact-draft:v1");
      localStorage.removeItem("pf:mode");
      localStorage.removeItem("pf:theme");
      localStorage.removeItem("pf:pointer");
      setStorageNotice("Preferences reset to defaults.");
    } catch {
      setStorageNotice("Your browser prevented clearing site storage.");
    }
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => {
      setStorageNotice(null);
      resetTimer.current = null;
    }, 5000);
  };

  return (
    <div ref={root} className={s.root}>
      {/* ---- Hero header ---- */}
      <header className={s.hero} aria-labelledby="privacy-title">
        <RippleGrid className={s.ripple} />
        <div className={s.heroInner}>
          <h1 id="privacy-title" className={s.title} data-in>
            Privacy <em>policy.</em>
          </h1>

          <p className={s.lede} data-in>
            This portfolio is designed to stay quiet and self-contained. It collects no
            analytics, runs no ad trackers, and only receives what you explicitly choose to send.
          </p>
        </div>
      </header>

      {/* ---- Main editorial body ---- */}
      <div className={s.shell}>
        {/* Two-column reading layout */}
        <div ref={layoutRef} className={s.layout}>
          <aside className={s.rail} aria-label="On this page">
            <div ref={railStickyRef} className={s.railSticky}>
              <p className={cx("hud", s.railHeading)}>CONTENTS</p>
              <nav className={s.toc}>
                {SECTIONS.map((sec) => {
                  const active = activeId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => jumpTo(sec.id)}
                      className={cx(s.tocItem, active && s.tocItemActive)}
                      aria-current={active ? "location" : undefined}
                    >
                      <span className={s.tocLabel}>{sec.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className={s.railFooter}>
                <p className={s.railNote}>Questions about your data?</p>
                <SmartLink href="/contact" className={s.railLink}>
                  <span>Open contact page</span>
                  <Icon name="chevronRight" size={14} strokeWidth={2.2} />
                </SmartLink>
              </div>
            </div>
          </aside>

          <article className={s.article} aria-labelledby="privacy-title">
            <section id="overview" className={s.section} aria-labelledby="h-overview" data-in>
              <div className={s.sectionHead}>
                <h2 id="h-overview">Overview &amp; scope</h2>
              </div>
              <div className={s.prose}>
                <p>
                  {site.name} operates this portfolio from {site.city}, {site.country}, and
                  handles inquiries sent through it. This policy explains what limited
                  information is processed when you browse the site, save preferences, or
                  reach out directly.
                </p>
                <p>
                  Public visitors can browse without an account. The private owner portal
                  uses Google sign-in and session cookies to keep the owner signed in.
                </p>
              </div>
            </section>

            <section id="inquiries" className={s.section} aria-labelledby="h-inquiries" data-in>
              <div className={s.sectionHead}>
                <h2 id="h-inquiries">Contact inquiries</h2>
              </div>
              <div className={s.prose}>
                <p>
                  When you submit the contact form, I receive your first and last name,
                  email address, reason for contacting me, and any message you enter.
                  The portfolio stores these details in a private database hosted by Supabase.
                </p>
                <p>
                  I use your details solely to respond and follow up on your inquiry. My
                  legitimate interest is handling messages people choose to send me. If I
                  reply by email, email providers process that correspondence.
                </p>
                <p>
                  I retain inquiries and correspondence for as long as needed to handle the inquiry
                  and any related follow-up, or longer when required by law.
                </p>
                <p>
                  To limit abusive submissions, the site uses short-lived, keyed identifiers
                  derived from connection information. The rate-limit records do not store
                  your raw IP address.
                </p>
              </div>
            </section>

            <section id="storage" className={s.section} aria-labelledby="h-storage" data-in>
              <div className={s.sectionHead}>
                <h2 id="h-storage">Browser storage</h2>
              </div>
              <div className={s.prose}>
                <p>
                  Your browser remembers your appearance and pointer settings. Use the
                  reset control below or clear this site’s data in your browser settings
                  to return to the defaults.
                </p>
              </div>

              <div className={s.manifest}>
                <div className={s.edge} aria-hidden="true" />
                <div className={s.manifestHeader}>
                  <span className="hud">ON-DEVICE STORAGE MANIFEST</span>
                  <span className={cx("hud", s.manifestTag)}>NEVER UPLOADED</span>
                </div>
                <div className={s.manifestTable} role="table" aria-label="Browser storage keys">
                  <div className={cx(s.manifestRow, s.manifestHead)} role="row">
                    <span className="hud" role="columnheader">KEY</span>
                    <span className="hud" role="columnheader">PURPOSE</span>
                    <span className="hud" role="columnheader">RETENTION</span>
                  </div>
                  {STORAGE_MANIFEST.map((row) => (
                    <div key={row.key} className={s.manifestRow} role="row">
                      <div className={s.manifestKeyCell} role="cell">
                        <code className={s.code}>{row.key}</code>
                        <span className={s.storeBadge}>{row.store}</span>
                      </div>
                      <p className={s.manifestPurpose} role="cell">
                        {row.purpose}
                      </p>
                      <span className={cx("hud", s.manifestRetention)} role="cell">
                        {row.retention}
                      </span>
                    </div>
                  ))}
                </div>
                <div className={s.manifestActions}>
                  <button
                    type="button"
                    className={s.resetButton}
                    onClick={resetLocalData}
                  >
                    <Icon name="reset" size={14} strokeWidth={2} />
                    <span>Reset preferences</span>
                  </button>
                  {storageNotice && (
                    <p className={s.notice} role="status" aria-live="polite">
                      {storageNotice}
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section id="external" className={s.section} aria-labelledby="h-external" data-in>
              <div className={s.sectionHead}>
                <h2 id="h-external">Live previews &amp; external services</h2>
              </div>
              <div className={s.prose}>
                <p>
                  Some project pages automatically load live embedded previews from external
                  websites. When a preview loads, those destination sites receive standard
                  network connection details—such as your IP address and user agent—and may
                  set their own cookies or browser storage.
                </p>
                <p>
                  Their respective privacy policies also apply whenever you follow an
                  external link or reach out through a third-party platform such as
                  LinkedIn, GitHub, Instagram, Viber, or WhatsApp.
                </p>
              </div>
            </section>

            <section id="rights" className={s.section} aria-labelledby="h-rights" data-in>
              <div className={s.sectionHead}>
                <h2 id="h-rights">Your privacy rights</h2>
              </div>
              <div className={s.prose}>
                <p>
                  Under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173) and
                  other applicable privacy laws, you may request access to or correction of
                  your personal data, object to its processing, or ask for deletion or
                  blocking where applicable.
                </p>
                <p>
                  You also have the right to lodge a complaint with the{" "}
                  <strong>Philippine National Privacy Commission (NPC)</strong> if you
                  believe your personal data has been mishandled.
                </p>
              </div>

              <div className={s.contactCard}>
                <div className={s.edge} aria-hidden="true" />
                <div className={s.contactCopy}>
                  <p className={cx("hud", s.contactEyebrow)}>PRIVACY REQUESTS</p>
                  <p className={s.contactText}>
                    For data access, correction, or deletion requests, reach out directly.
                  </p>
                </div>
                <div className={s.contactActions}>
                  {email ? (
                    <button
                      type="button"
                      className={s.secondaryBtn}
                      onClick={() => void copyEmail()}
                      aria-label={`Copy ${email} to clipboard`}
                    >
                      <Icon name={emailCopied ? "check" : "copy"} size={14} strokeWidth={2} />
                      <span>{emailCopied ? "Copied email" : email}</span>
                    </button>
                  ) : (
                    <SmartLink href="/contact" className={s.primaryBtn}>
                      <span>Use contact page</span>
                      <Icon name="chevronRight" size={15} strokeWidth={2.2} />
                    </SmartLink>
                  )}
                </div>
              </div>
            </section>
          </article>
        </div>
      </div>
    </div>
  );
}
