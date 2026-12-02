"use client";

import { Fragment, useRef } from "react";
import { home } from "@/content/home";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { Chapter } from "./Chapter";
import { MethodFigure } from "./MethodFigure";
import { drawRule, fadeUp, hairlines, riseLines } from "./story";
import st from "./Story.module.css";
import s from "./HomeMethod.module.css";

/** Wide enough for the four steps to stand side by side on one line. */
const WIDE = "(min-width: 1024px)";

/**
 * Chapter five, how a system comes together: the four steps the case
 * studies share, side by side under one line, each with a drawing of the
 * same system at that step (mapped, structured, checked, live), always
 * shown. On wide screens the line draws itself across as the steps are
 * scrolled through, and as it reaches each step's checkpoint that step's
 * words light up and its drawing comes alive.
 */
export function HomeMethod() {
  const root = useRef<HTMLElement>(null);
  const { title, link, steps } = home.method;

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      ensureSmoother();
      const q = (selector: string, scope: ParentNode = el) => Array.from(scope.querySelectorAll<HTMLElement>(selector));
      const stopHairlines = hairlines(el.querySelectorAll("svg"));
      // The shipped product's signal only runs while in sight.
      const sight = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const figure = entry.target as HTMLElement;
          if (entry.isIntersecting) figure.dataset.live = "";
          else delete figure.dataset.live;
        }
      });
      q("[data-figure]").forEach((figure) => sight.observe(figure));
      const cleanup = () => {
        sight.disconnect();
        stopHairlines();
      };
      if (prefersReducedMotion()) return cleanup;

      const [rail] = q("[data-rail]");
      if (rail) {
        q("[data-rule]", rail).forEach((rule) => drawRule(rule, { trigger: rail }));
        fadeUp(q("[data-rail-item]", rail), { trigger: rail, delay: 0.2 });
      }
      q("[data-title]").forEach((heading) => riseLines(heading));

      const [flow] = q("[data-flow]");
      const [line] = q("[data-line]");
      const [fill] = q("[data-flow-fill]");
      const stepEls = q("[data-step]");
      const figures = q("[data-figures] [data-figure]");

      /* Each drawing is always shown, and comes alive once its step is
         reached: signals travel its lines, rings ping out, marks blink,
         over and over, while it's on screen. */
      const SPEED = 70; // drawing units a second
      const liven = (figure: HTMLElement) => {
        const loops: gsap.core.Animation[] = [];
        q("[data-packet]", figure).forEach((dot, i) => {
          const pts = (dot.dataset.path ?? "").split(" ").map((pt) => pt.split(",").map(Number));
          if (pts.length < 2) return;
          const loop = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 0.9, delay: i * 0.45 });
          loop.set(dot, { attr: { cx: pts[0][0], cy: pts[0][1] }, opacity: 0 });
          loop.to(dot, { opacity: 1, duration: 0.18 });
          pts.slice(1).forEach(([x, y], k) => {
            const [px, py] = pts[k];
            loop.to(dot, { attr: { cx: x, cy: y }, duration: Math.hypot(x - px, y - py) / SPEED, ease: "none" }, k ? ">" : "<");
          });
          loop.to(dot, { opacity: 0, duration: 0.25 });
          loops.push(loop);
        });
        q("[data-ping]", figure).forEach((ring, i) =>
          loops.push(
            gsap.fromTo(
              ring,
              { scale: 1, opacity: 0.7, transformOrigin: "50% 50%" },
              { scale: 3.2, opacity: 0, duration: 1.9, ease: "power2.out", repeat: -1, repeatDelay: 0.7, delay: 0.3 + i * 0.5, paused: true },
            ),
          ),
        );
        q("[data-blink]", figure).forEach((mark, i) =>
          loops.push(
            gsap.fromTo(
              mark,
              { opacity: 0 },
              { opacity: 1, duration: 0.5, ease: "sine.inOut", yoyo: true, repeat: -1, repeatDelay: 0.9, delay: 0.6 + i * 0.8, paused: true },
            ),
          ),
        );
        let started = false;
        let seen = true;
        const run = () => loops.forEach((loop) => (started && seen ? loop.play() : loop.pause()));
        // Only while it's on screen.
        const sight = new IntersectionObserver(([entry]) => {
          seen = entry?.isIntersecting ?? true;
          run();
        });
        sight.observe(figure);
        return {
          start: () => {
            started = true;
            run();
          },
          kill: () => {
            sight.disconnect();
            loops.forEach((loop) => loop.kill());
          },
        };
      };

      const mm = gsap.matchMedia();
      mm.add(WIDE, () => {
        if (!flow || !line || !fill) return;
        // One line, drawn across the four steps as they pass through the
        // middle of the screen; as it reaches each step's checkpoint, that
        // step's words light up below and its drawing plays above.
        const range = { start: 80, end: 30 };
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: line, start: `top ${range.start}%`, end: `top ${range.end}%`, scrub: 0.8 },
        });
        tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 1 }, 0);
        const checkpoints: ScrollTrigger[] = [];
        const lives: ReturnType<typeof liven>[] = [];
        stepEls.forEach((step, i) => {
          const at = (i / stepEls.length) * 0.92;
          tl.fromTo(step, { opacity: 0.2 }, { opacity: 1, duration: 0.14 }, at);
          q("[data-node]", step).forEach((node) =>
            tl.fromTo(node, { scale: 0.5, "--lit": 0 }, { scale: 1, "--lit": 1, duration: 0.08 }, at),
          );
          const figure = figures[i];
          if (!figure) return;
          const life = liven(figure);
          lives.push(life);
          checkpoints.push(
            ScrollTrigger.create({
              trigger: line,
              start: `top ${range.start - (range.start - range.end) * at}%`,
              once: true,
              onEnter: life.start,
            }),
          );
        });
        return () => {
          tl.scrollTrigger?.kill();
          checkpoints.forEach((checkpoint) => checkpoint.kill());
          lives.forEach((life) => life.kill());
        };
      });
      mm.add(`not all and ${WIDE}`, () => {
        const lives: ReturnType<typeof liven>[] = [];
        stepEls.forEach((step) => {
          q("[data-rule]", step).forEach((rule) => drawRule(rule, { trigger: step }));
          fadeUp(q("[data-fade]", step), { trigger: step, delay: 0.1, stagger: 0.08 });
          q("[data-inline] [data-figure]", step).forEach((figure) => {
            const life = liven(figure);
            lives.push(life);
            ScrollTrigger.create({ trigger: figure, start: "top 75%", once: true, onEnter: life.start });
          });
        });
        return () => lives.forEach((life) => life.kill());
      });
      return () => {
        mm.revert();
        cleanup();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} className={cx(st.chapter, s.method)} aria-labelledby="method-title">
      <div className={st.inner}>
        <Chapter link={link} />

        <h2 id="method-title" className={cx(st.display, s.title)} data-title>
          {title.map((line, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {line}
            </Fragment>
          ))}
        </h2>

        <div className={s.flow} data-flow>
          {/* Each step's drawing, in its own cell over the line */}
          <div className={s.figures} data-figures aria-hidden="true">
            <span className={cx(st.cross, st.crossStart)} />
            <span className={cx(st.cross, st.crossEnd)} />
            {steps.map(({ title: stepTitle }, i) => (
              <div key={stepTitle} className={s.cell}>
                {i > 0 && <span className={cx(st.cross, st.crossStart)} />}
                <MethodFigure index={i} />
              </div>
            ))}
          </div>
          <div className={s.track}>
            <span className={s.line} data-line aria-hidden="true">
              <span className={s.lineFill} data-flow-fill />
            </span>
            <ol className={s.steps}>
              {steps.map(({ title: stepTitle, body }, i) => (
                <li key={stepTitle} className={s.step} data-step>
                  <span className={s.rule} data-rule aria-hidden="true" />
                  <span className={s.node} data-node aria-hidden="true" />
                  <div className={s.inline} data-inline aria-hidden="true">
                    <MethodFigure index={i} />
                  </div>
                  <span className={s.num} data-fade aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className={s.stepTitle} data-fade>
                    {stepTitle}
                  </h3>
                  <p className={s.stepBody} data-fade>
                    {body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
