"use client";

import { useRef } from "react";
import { home } from "@/content/home";
import { site } from "@/content/site";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { FormattedText } from "../system/FormattedText";
import { Chapter } from "./Chapter";
import { FACES, Instrument } from "./Instrument";
import { drawIn, drawRule, drawn, fadeUp, hairlines, lightWords, riseLines, undrawn } from "./story";
import st from "./Story.module.css";
import s from "./HomePractice.module.css";

/** Wide enough for the dial to stand beside the disciplines as they pass. */
const WIDE = "(min-width: 1100px)";

/** Each discipline's toolkit, from the practice area it belongs to in site.ts. */
const TOOLKIT: Record<string, string> = {
  analysis: "Systems Analyst",
  development: "Full-Stack Developer",
  uiux: "Design Systems (UI/UX) Specialist",
  analytics: "Business Intelligence Analyst",
};
const toolsFor = (id: string) => site.practiceAreas.find((area) => area.title === TOOLKIT[id])?.tools ?? [];

/**
 * Chapter three, what you do: how you think about a system, in your own
 * words, lit up word by word as it's read, then your four disciplines set
 * large, one to a row, each with the tools it's done with. Beside them on
 * wide screens a dial holds still while they pass, its bezel turning to the
 * discipline being read and its face drawing that discipline; on narrow
 * screens each discipline carries its own face.
 */
export function HomePractice({ approach }: { approach: string }) {
  const root = useRef<HTMLElement>(null);
  const { label, link } = home.practice;

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      ensureSmoother();
      const reduce = prefersReducedMotion();
      const q = (selector: string, scope: ParentNode = el) => Array.from(scope.querySelectorAll<HTMLElement>(selector));
      const stopHairlines = hairlines(el.querySelectorAll("svg"));

      // The dials' living parts (a sweep, a signal) only run while in sight.
      const sight = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const dial = entry.target as HTMLElement;
          if (entry.isIntersecting) dial.dataset.live = "";
          else delete dial.dataset.live;
        }
      });
      q("[data-face]").forEach((dial) => sight.observe(dial));

      if (!reduce) {
        const [rail] = q("[data-rail]");
        const [lead] = q("[data-lead]");
        if (rail) {
          q("[data-rule]", rail).forEach((rule) => drawRule(rule, { trigger: rail }));
          fadeUp(q("[data-rail-item]", rail), { trigger: rail, delay: 0.2 });
        }
        if (lead) lightWords(lead);
        q("[data-row]").forEach((row) => {
          q("[data-rule]", row).forEach((rule) => drawRule(rule, { trigger: row }));
          q("[data-title]", row).forEach((title) => riseLines(title, { trigger: row, delay: 0.1 }));
          fadeUp(
            q("[data-fade]", row).filter((item) => !item.closest("[data-inline]")),
            { trigger: row, delay: 0.25 },
          );
        });
      }

      const rows = q("[data-row]");
      const [list] = q("[data-list]");
      const [aside] = q("[data-aside]");
      const [dial] = aside ? q("[data-instrument]", aside) : [];
      const mm = gsap.matchMedia();

      /* ---- Wide: one dial, held beside the list, turning as it's read ---- */
      mm.add(WIDE, () => {
        if (!list || !aside || !dial) return;
        const faces = q("[data-face-drawing]", dial);
        const [bezel] = q("[data-bezel]", dial);
        const captions = q("[data-caption]", aside);
        const bezelStrokes = bezel ? q("[data-draw]", bezel) : [];
        let current = -1;
        let turn: gsap.core.Timeline | null = null;

        const go = (i: number) => {
          if (i === current || !faces[i]) return;
          const prev = current;
          const first = prev < 0;
          current = i;
          dial.dataset.face = String(i);
          captions.forEach((caption, k) => {
            if (k === i) caption.dataset.on = "";
            else delete caption.dataset.on;
          });
          rows.forEach((row, k) => {
            if (k === i) row.dataset.current = "";
            else delete row.dataset.current;
          });
          turn?.kill();
          faces.forEach((face, k) => {
            if (k !== i && k !== prev) gsap.set(face, { opacity: 0 });
          });
          const face = faces[i];
          const strokes = q("[data-draw]", face);
          const pops = q("[data-pop]", face);
          const labels = q("[data-label]", face);
          if (reduce) {
            faces.forEach((other, k) => gsap.set(other, { opacity: k === i ? 1 : 0 }));
            if (bezel) gsap.set(bezel, { rotation: -90 * i, svgOrigin: "200 200" });
            return;
          }
          turn = gsap.timeline();
          if (prev >= 0) turn.to(faces[prev], { opacity: 0, duration: 0.3, ease: "power2.out" }, 0);
          if (first) turn.to(bezelStrokes, { ...drawn, duration: 1.8, ease: "expo.inOut", stagger: 0.12 }, 0);
          if (bezel) turn.to(bezel, { rotation: -90 * i, svgOrigin: "200 200", duration: 1.15, ease: "expo.inOut" }, 0);
          const at = first ? 0.55 : 0.18;
          turn.set(face, { opacity: 1 }, at);
          turn.fromTo(strokes, undrawn, { ...drawn, duration: 1.25, ease: "expo.inOut", stagger: { amount: 0.45 } }, at);
          turn.fromTo(
            pops,
            { opacity: 0, scale: 0.3, transformOrigin: "50% 50%" },
            { opacity: 1, scale: 1, transformOrigin: "50% 50%", duration: 0.8, ease: "expo.out", stagger: 0.025 },
            at + 0.5,
          );
          turn.fromTo(labels, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: "power2.out", stagger: 0.06 }, at + 0.7);
        };

        // Undrawn until it first comes into view.
        if (!reduce) {
          gsap.set(bezelStrokes, undrawn);
          gsap.set(q("[data-draw]", faces[0]), undrawn);
          gsap.set(q("[data-pop], [data-label]", faces[0]), { opacity: 0 });
        }
        list.dataset.tracking = "";

        // Held in the middle of the screen while the list passes it.
        const top = () => Math.max(96, (window.innerHeight - aside.offsetHeight) / 2);
        const hold = ScrollTrigger.create({
          trigger: list,
          start: () => `top ${top()}`,
          end: () => `bottom ${top() + aside.offsetHeight}`,
          pin: aside,
          pinSpacing: false,
          invalidateOnRefresh: true,
        });
        const arrive = ScrollTrigger.create({ trigger: aside, start: "top 82%", once: true, onEnter: () => go(0) });
        const reads = rows.map((row, i) =>
          ScrollTrigger.create({
            trigger: row,
            start: "top 55%",
            end: "bottom 55%",
            onToggle: (self) => {
              if (self.isActive) go(i);
            },
          }),
        );
        return () => {
          turn?.kill();
          hold.kill();
          arrive.kill();
          reads.forEach((read) => read.kill());
          delete list.dataset.tracking;
          rows.forEach((row) => delete row.dataset.current);
        };
      });

      /* ---- Narrow: each discipline draws its own face as it arrives ---- */
      mm.add(`not all and ${WIDE}`, () => {
        if (reduce) return;
        rows.forEach((row) => {
          q("[data-inline] svg", row).forEach((svg) => drawIn(svg, { trigger: svg, start: "top 88%" }));
        });
      });

      return () => {
        mm.revert();
        sight.disconnect();
        stopHairlines();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} className={cx(st.chapter, s.practice)} aria-labelledby="practice-title">
      <div className={st.inner}>
        <Chapter link={link} />
        <h2 id="practice-title" className="visually-hidden">
          {label}
        </h2>

        <p className={s.lead} data-lead>
          <FormattedText text={approach} />
        </p>

        <div className={s.stage}>
          <ol className={s.list} data-list>
            {site.capabilities.map(({ id, title, body }, i) => {
              const tools = toolsFor(id);
              return (
                <li key={id} className={s.row} data-row>
                  <span className={s.rule} data-rule aria-hidden="true" />
                  <span className={s.num} data-fade>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className={s.copy}>
                    <h3 className={s.title} data-title>
                      {title}
                    </h3>
                    <p className={s.body} data-fade>
                      {body}
                    </p>
                    {tools.length > 0 && (
                      <ul className={s.tools} data-fade aria-label={`Tools for ${title}`}>
                        {tools.map((tool) => (
                          <li key={tool}>{tool}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className={s.inline} data-inline aria-hidden="true">
                    <Instrument face={i} />
                  </div>
                </li>
              );
            })}
          </ol>

          <div className={s.aside} data-aside aria-hidden="true">
            <Instrument />
            <p className={s.caption}>
              {FACES.map((name, i) => (
                <span key={name} className={s.captionItem} data-caption={i}>
                  {name}
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
