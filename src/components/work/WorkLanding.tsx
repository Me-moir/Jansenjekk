"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { capturesFor } from "@/content/captures";
import type { Project, ProjectSlug } from "@/content/projects";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { ensureSmoother, prefersReducedMotion, scrollToTarget } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { RippleGrid } from "./RippleGrid";
import s from "./WorkLanding.module.css";

/** How long each project holds the stage before the next one comes forward. */
const HOLD_MS = 5600;

/** How far (px) a visitor scrolls between the landing and the first project before the page glides the rest of the way. */
const SNAP_AFTER = 90;

/** First capture tile of a project's opening page, desktop and phone. */
function shotsFor(slug: ProjectSlug) {
  const page = capturesFor(slug)[0];
  return { desktop: page?.desktop.tiles[0]?.src, mobile: page?.mobile.tiles[0]?.src };
}

/** The Work page opener pairs the headline with a rotating deck of project captures. */
export function WorkLanding({ projects, firstSlug }: {
  projects: Pick<Project, "slug" | "name" | "domain" | "livePath">[];
  firstSlug: string;
}) {
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLSpanElement>(null);

  // Cycle through the projects while the landing is visible and the deck is not hovered.
  useEffect(() => {
    if (held || prefersReducedMotion()) return;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (root.current) io.observe(root.current);

    let elapsed = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (visible && !document.hidden) elapsed += dt;
      progress.current?.style.setProperty("--p", String(Math.min(1, elapsed / HOLD_MS)));
      if (elapsed >= HOLD_MS) {
        elapsed = 0;
        setActive((a) => (a + 1) % projects.length);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [held, active, projects.length]);

  // Between the landing and the first project the page never rests halfway:
  // scrolling down past a small threshold glides on to the first project
  // (its title where the landing's headline sat), and scrolling back up past
  // the same threshold glides home to the landing. Wide screens only: on
  // phones the landing is taller than the screen and is read by scrolling.
  useEffect(() => {
    const el = root.current;
    const target = document.getElementById(`project-${firstSlug}`);
    if (!el || !target || prefersReducedMotion()) return;
    ensureSmoother();
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px) and (min-height: 640px)", () => {
      // Where a glide is headed, while one is under way.
      let gliding: number | null = null;
      let timer = 0;
      const glide = (y: number, to: number | Element, offset = 0) => {
        gliding = y;
        window.clearTimeout(timer);
        // Let go even if the glide was interrupted short of its mark.
        timer = window.setTimeout(() => (gliding = null), 1800);
        scrollToTarget(to, true, offset);
      };
      const st = ScrollTrigger.create({
        start: 0,
        endTrigger: target,
        end: "top top",
        onUpdate(self) {
          const y = self.scroll();
          const offset = parseFloat(getComputedStyle(el.parentElement ?? el).paddingTop) || 0;
          const project = self.end - offset;
          if (gliding !== null) {
            if (Math.abs(y - gliding) < 4) gliding = null;
            return;
          }
          if (self.direction === 1 && y > SNAP_AFTER && y < project - 8) glide(project, target, offset);
          else if (self.direction === -1 && y > 8 && y < project - SNAP_AFTER) glide(0, 0);
        },
      });
      return () => {
        window.clearTimeout(timer);
        st.kill();
      };
    });
    return () => mm.revert();
  }, [firstSlug]);

  // The deck leans toward the pointer.
  useEffect(() => {
    const el = root.current;
    const target = stage.current;
    if (!el || !target || prefersReducedMotion()) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = target.getBoundingClientRect();
        const x = ((e.clientX - (r.left + r.width / 2)) / window.innerWidth) * 2;
        const y = ((e.clientY - (r.top + r.height / 2)) / window.innerHeight) * 2;
        target.style.setProperty("--px", x.toFixed(3));
        target.style.setProperty("--py", y.toFixed(3));
      });
    };
    const onLeave = () => {
      target.style.setProperty("--px", "0");
      target.style.setProperty("--py", "0");
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const n = projects.length;

  return (
    <section ref={root} className={s.landing} aria-labelledby="work-title">
      <RippleGrid className={s.ripple} />

      <div className={s.grid}>
        <div className={s.copy}>
          <h1 id="work-title" className={s.title}>
            <span className={s.line}>
              <span>Work </span>
            </span>
            <span className={s.line}>
              <span>
                <em>Showcase.</em>
              </span>
            </span>
          </h1>
          <p className={s.lede}>
            Browse selected projects and read the case studies behind them.
          </p>
        </div>

        <div className={s.stageWrap}>
        <div
          ref={stage}
          className={s.stage}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
        >

          <div className={s.deck} aria-hidden="true">
            {projects.map((p, i) => {
              const k = (i - active + n) % n;
              const shot = shotsFor(p.slug).desktop;
              return (
                <div
                  key={p.slug}
                  className={s.card}
                  data-k={k}
                  style={{ "--k": k, "--i": i } as CSSProperties}
                >
                  <div className={s.chrome}>
                    <span className={s.url}>{p.domain + (p.livePath ?? "")}</span>
                  </div>
                  {shot && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={shot} alt="" className={s.shot} draggable={false} loading={i ? "lazy" : "eager"} />
                  )}
                </div>
              );
            })}
          </div>

          <div className={s.phone} aria-hidden="true">
            {projects.map((p, i) => {
              const shot = shotsFor(p.slug).mobile;
              return shot ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={p.slug}
                  src={shot}
                  alt=""
                  className={s.phoneShot}
                  data-on={i === active || undefined}
                  draggable={false}
                  loading="lazy"
                />
              ) : null;
            })}
          </div>
        </div>

        <div className={s.pager} role="group" aria-label="Project previews">
          {projects.map((p, i) => (
            <button
              key={p.slug}
              type="button"
              className={s.pip}
              data-on={i === active || undefined}
              aria-label={`Show ${p.name}`}
              aria-current={i === active ? "true" : undefined}
              onClick={() => setActive(i)}
            >
              {i === active && <span ref={progress} className={s.pipFill} />}
            </button>
          ))}
        </div>
        </div>
      </div>

      <div className={s.foot}>
        <SmartLink href={`#project-${firstSlug}`} className={s.scroll}>
          <span className={s.mouse} aria-hidden="true">
            <span className={s.wheel} />
          </span>
          <span className={s.scrollLabel}>Scroll</span>
          <Icon name="chevronDown" size={14} strokeWidth={2.2} className={s.chev} />
        </SmartLink>
      </div>
    </section>
  );
}
