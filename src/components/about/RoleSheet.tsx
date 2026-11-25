"use client";

import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { PracticeArea } from "@/content/site";
import { gsap, useGSAP } from "@/lib/gsap";
import { prefersReducedMotion, setScrollLocked } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import s from "./RoleSheet.module.css";

function formatIndex(n: number) {
  return String(n).padStart(2, "0");
}

export function RoleSheet({
  roles,
  index,
  onSelectIndex,
  onClose,
}: {
  roles: readonly PracticeArea[];
  index: number;
  onSelectIndex: (nextIndex: number) => void;
  onClose: () => void;
}) {
  const scrimRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const prevIndexRef = useRef(index);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const role = roles[index];
  const total = roles.length;

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (prefersReducedMotion()) {
      onCloseRef.current();
      return;
    }
    gsap.to(scrimRef.current, { opacity: 0, duration: 0.24, ease: "power2.out" });
    gsap.to(sheetRef.current, {
      yPercent: 105,
      duration: 0.32,
      ease: "power2.in",
      onComplete: () => onCloseRef.current(),
    });
  }, []);

  const step = useCallback(
    (delta: number) => {
      onSelectIndex((index + delta + total) % total);
    },
    [index, total, onSelectIndex],
  );

  useEffect(() => {
    setScrollLocked(true);
    return () => setScrollLocked(false);
  }, []);

  useGSAP(() => {
    closeButtonRef.current?.focus({ preventScroll: true });
    if (prefersReducedMotion()) return;
    gsap.from(scrimRef.current, { opacity: 0, duration: 0.3, ease: "power2.out" });
    gsap.from(sheetRef.current, { yPercent: 105, duration: 0.52, ease: "ios" });
  });

  useEffect(() => {
    if (prevIndexRef.current === index) return;
    const prev = prevIndexRef.current;
    prevIndexRef.current = index;
    if (prefersReducedMotion() || !bodyRef.current) return;
    const forward =
      (index > prev && !(prev === 0 && index === total - 1)) ||
      (prev === total - 1 && index === 0);
    gsap.fromTo(
      bodyRef.current,
      { opacity: 0, x: forward ? 18 : -18 },
      { opacity: 1, x: 0, duration: 0.34, ease: "ios", clearProps: "opacity,transform" },
    );
  }, [index, total]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        step(1);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close, step]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className={s.layer}>
      <div ref={scrimRef} className={s.scrim} onClick={close} aria-hidden="true" />
      <div
        ref={sheetRef}
        className={s.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="role-sheet-title"
      >
        <button
          ref={closeButtonRef}
          type="button"
          className={s.close}
          data-pointer="highlight"
          onClick={close}
          aria-label="Close practice area details"
        >
          <Icon name="chevronDown" size={18} strokeWidth={2.4} />
        </button>

        <div ref={bodyRef} className={s.grid}>
          <div className={s.visualColumn}>
            <div className={s.showcase}>
              <div className={s.showcaseTop}>
                <span className={s.iconBadge} aria-hidden="true">
                  <Icon name={role.icon} size={20} strokeWidth={1.9} />
                </span>
                <span className={s.counterBadge}>
                  {formatIndex(index + 1)} / {formatIndex(total)}
                </span>
              </div>

              <div className={s.highlightsBlock}>
                <p className={s.showcaseLabel}>Key focus</p>
                <ul className={s.highlights} role="list">
                  {role.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <ul className={s.tools} role="list" aria-label="Tools and technologies">
                {role.tools.map((tool) => (
                  <li key={tool}>{tool}</li>
                ))}
              </ul>
            </div>

            <nav className={s.pager} aria-label="Browse practice areas">
              <button
                type="button"
                className={s.navBtn}
                data-pointer="highlight"
                onClick={() => step(-1)}
                aria-label="Previous practice area"
              >
                <Icon name="chevronLeft" size={16} strokeWidth={2.1} />
              </button>
              <span className={s.pageNum}>{formatIndex(index + 1)}</span>
              <span className={s.pageRule} aria-hidden="true" />
              <span className={s.pageTotal}>{formatIndex(total)}</span>
              <button
                type="button"
                className={s.navBtn}
                data-pointer="highlight"
                onClick={() => step(1)}
                aria-label="Next practice area"
              >
                <Icon name="chevronRight" size={16} strokeWidth={2.1} />
              </button>
            </nav>
          </div>

          <div className={s.detailColumn}>
            <p className={s.kicker}>{role.category}</p>
            <h3 id="role-sheet-title" className={s.title}>
              {role.title}
            </h3>

            <dl className={s.metaGrid}>
              <div>
                <dt>Focus</dt>
                <dd>{role.focus}</dd>
              </div>
              <div>
                <dt>Applied in</dt>
                <dd>{role.appliedIn}</dd>
              </div>
            </dl>

            <div className={s.capabilities}>
              <p className={s.metaLabel}>Core Capabilities</p>
              <p className={s.metaValue}>{role.capabilities}</p>
            </div>

            <p className={s.description}>{role.description}</p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
