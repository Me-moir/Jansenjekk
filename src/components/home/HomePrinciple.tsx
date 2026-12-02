"use client";

import { Fragment, useRef, useState, type CSSProperties } from "react";
import { home } from "@/content/home";
import { gsap, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { prefersReducedMotion } from "@/lib/smoother";
import { FormattedText } from "../system/FormattedText";
import { Chapter } from "./Chapter";
import { PIN_EVENT } from "./HomeCompare";
import s from "./HomePrinciple.module.css";

/** The opening's pinned scroll (0 to 1) over which the phrase lights up:
    from just before the bar arrives to late in the beat it holds for. */
const LIGHT = { from: 0.48, to: 0.93 };
/** ...and over which its construction lines are drafted, behind the bar. */
const DRAFT = { from: 0.05, to: 0.64 };
/** Wide enough for each line of the phrase to stand on one line. */
const WIDE = "(min-width: 761px)";

const PX = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/** The first sentence of a paragraph. */
function firstSentence(text: string) {
  const match = /^[\s\S]*?[.!?](?=\s+[A-Z“"‘']|\s*$)/.exec(text.trim());
  return match ? match[0] : text.trim();
}

/** The phrase as measured on this screen, in px from the section's corner. */
type Drawing = {
  size: number;
  cap: number;
  xHeight: number;
  /** Each line: its baseline and the left and right of its letters */
  lines: { base: number; left: number; right: number }[];
};

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/**
 * Home's second screen, under the hero, revealed as the bar crosses: the
 * principle you work by, two lines from your own statement set large, with
 * the statement's opening sentence beneath. Behind the bar the phrase is
 * drawn up like a type specimen: its cap height, x-height and baselines
 * ruled across the screen and labelled with their sizes, measured from the
 * type as your browser sets it. Then, as the page holds, the words light up.
 */
export function HomePrinciple({ statement }: { statement: string }) {
  const root = useRef<HTMLElement>(null);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const { lines } = home.principle;

  /* ---- Measure the phrase as it's set (again whenever it reflows) ---- */
  useGSAP(
    () => {
      const el = root.current;
      const phrase = el?.querySelector<HTMLElement>("[data-phrase]");
      if (!el || !phrase) return;
      const ctx = document.createElement("canvas").getContext("2d");
      const wide = window.matchMedia(WIDE);
      let last = "";
      const measure = () => {
        if (!wide.matches) {
          if (last !== "none") setDrawing(null);
          last = "none";
          return;
        }
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(phrase);
        const size = parseFloat(style.fontSize);
        let cap = size * 0.7;
        let xHeight = size * 0.53;
        if (ctx) {
          ctx.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
          cap = ctx.measureText("H").actualBoundingBoxAscent || cap;
          xHeight = ctx.measureText("x").actualBoundingBoxAscent || xHeight;
        }
        const measured = Array.from(phrase.querySelectorAll<HTMLElement>("[data-line]")).map((line) => {
          const words = line.querySelectorAll<HTMLElement>("[data-word]");
          const probe = line.querySelector<HTMLElement>("[data-probe]");
          const first = words[0]?.getBoundingClientRect();
          const end = words[words.length - 1]?.getBoundingClientRect();
          return {
            base: Math.round((probe?.getBoundingClientRect().top ?? 0) - box.top),
            left: Math.round((first?.left ?? 0) - box.left),
            right: Math.round((end?.right ?? 0) - box.left),
          };
        });
        const next: Drawing = { size: Math.round(size * 10) / 10, cap: Math.round(cap), xHeight: Math.round(xHeight), lines: measured };
        const key = JSON.stringify(next);
        if (key === last) return;
        last = key;
        setDrawing(measured.length === 2 ? next : null);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      observer.observe(phrase);
      let cancelled = false;
      document.fonts?.ready.then(() => {
        if (!cancelled) measure();
      });
      return () => {
        cancelled = true;
        observer.disconnect();
      };
    },
    { scope: root },
  );

  /* ---- Draft the lines behind the bar, then light the words as it holds ---- */
  useGSAP(
    () => {
      const el = root.current;
      if (!el || prefersReducedMotion()) return;
      const words = Array.from(el.querySelectorAll<HTMLElement>("[data-word]"));
      el.dataset.fill = "";
      const fill = gsap.timeline({ paused: true });
      fill.fromTo(words, { opacity: 0.13 }, { opacity: 1, duration: 1, stagger: 0.55, ease: "power1.inOut" });
      // Eased a touch behind the scroll, so a flick still reads as a sweep.
      const follow = gsap.quickTo(fill, "progress", { duration: 0.55, ease: "power2.out" });
      const draft = { v: 0 };
      el.style.setProperty("--draft", "0");
      const toDraft = gsap.quickTo(draft, "v", {
        duration: 0.6,
        ease: "power2.out",
        onUpdate: () => el.style.setProperty("--draft", draft.v.toFixed(4)),
      });
      let done = false;
      const onPin = (e: Event) => {
        const p = (e as CustomEvent<number>).detail;
        follow(Math.min(1, Math.max(0, (p - LIGHT.from) / (LIGHT.to - LIGHT.from))));
        toDraft(Math.min(1, Math.max(0, (p - DRAFT.from) / (DRAFT.to - DRAFT.from))));
        // Once it has all lit up, a cue says the page goes on.
        const next = p >= LIGHT.to - 0.02;
        if (next !== done) {
          done = next;
          if (done) el.dataset.done = "";
          else delete el.dataset.done;
        }
      };
      window.addEventListener(PIN_EVENT, onPin);
      return () => {
        window.removeEventListener(PIN_EVENT, onPin);
        delete el.dataset.fill;
        delete el.dataset.done;
        el.style.removeProperty("--draft");
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} className={s.principle} aria-labelledby="principle-title">
      <Chapter />

      {drawing && <Specimen drawing={drawing} />}

      <h2 id="principle-title" className={s.phrase} data-phrase>
        {lines.map((line, i) => (
          <span key={i} className={s.line} data-line>
            <span className={s.probe} data-probe aria-hidden="true" />
            {line.split(" ").map((word, j) => (
              <Fragment key={j}>
                {j > 0 && " "}
                <span className={s.word} data-word>
                  {word}
                </span>
              </Fragment>
            ))}
          </span>
        ))}
      </h2>

      <div className={s.foot}>
        <p className={s.sentence}>
          <FormattedText text={firstSentence(statement)} />
        </p>
        <p className={s.cue} aria-hidden="true">
          <span className={s.cueLine} />
          Scroll on
        </p>
      </div>
    </section>
  );
}

/**
 * The phrase drawn up as a type specimen. The first line's cap height,
 * x-height and baseline run across the screen, labelled at its open right
 * end; the second line's cap height and baseline too, with the leading
 * (baseline to baseline) labelled in the open space at its left. The
 * story's side rails are marked where they meet the horizontal guides.
 * Each part is drafted in turn as `--draft` runs from 0 to 1.
 */
function Specimen({ drawing }: { drawing: Drawing }) {
  const { cap, xHeight, lines } = drawing;
  const [top, bottom] = lines;
  const leading = bottom.base - top.base;
  const guides = [
    { y: top.base - cap, name: "Cap height", value: cap },
    { y: top.base - xHeight, name: "x-height", value: xHeight },
    { y: top.base, name: "Baseline", value: null },
    { y: bottom.base - cap, name: null, value: null },
    { y: bottom.base, name: null, value: null },
  ];
  const marks = [
    { side: s.markStart, y: top.base - cap },
    { side: s.markStart, y: top.base },
    { side: s.markEnd, y: bottom.base - cap },
    { side: s.markEnd, y: bottom.base },
  ];
  // The first line's measure, dimensioned above its cap height
  const span = { y: top.base - cap - Math.round(drawing.size * 0.42), left: top.left, right: top.right };

  return (
    <div className={s.specimen} aria-hidden="true">
      {guides.map(({ y }, i) => (
        <span key={`g${i}`} className={s.guide} style={{ top: y, "--at": i * 0.06, "--len": 0.5 } as Vars} />
      ))}
      <span className={cx(s.edge, s.edgeEnd)} style={{ "--at": 0.04, "--len": 0.5 } as Vars} />
      <span className={cx(s.edge, s.edgeStart)} style={{ "--at": 0.36, "--len": 0.5 } as Vars} />

      {guides.map(({ y, name, value }, i) =>
        name ? (
          <span key={`l${i}`} className={s.note} style={{ top: y, right: `calc(100% - ${bottom.right}px)`, "--at": 0.42 + i * 0.05 } as Vars}>
            {name}
            {value !== null && <span className={s.value}>{PX.format(value)} px</span>}
          </span>
        ) : null,
      )}

      <span
        className={cx(s.note, s.noteLeading)}
        style={{ left: top.left + 18, top: top.base + leading / 2, "--at": 0.66 } as Vars}
      >
        Leading
        <span className={s.value}>{PX.format(leading)} px</span>
      </span>

      {/* The first line's measure */}
      <span className={s.span} style={{ left: span.left, top: span.y, width: span.right - span.left, "--at": 0.5 } as Vars} />
      <span className={cx(s.note, s.noteSpan)} style={{ left: (span.left + span.right) / 2, top: span.y, "--at": 0.62 } as Vars}>
        {PX.format(span.right - span.left)} px
      </span>

      {marks.map(({ side, y }, i) => (
        <span key={`m${i}`} className={cx(s.mark, side)} style={{ top: y, "--at": 0.62 + i * 0.04 } as Vars} />
      ))}
    </div>
  );
}
