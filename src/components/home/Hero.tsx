"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Layers } from "@/components/animate-ui/icons/layers";
import { MessageCircle } from "@/components/animate-ui/icons/message-circle";
import { portrait } from "@/content/portrait";
import { site } from "@/content/site";
import { onBootReveal } from "@/lib/boot";
import { gsap, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { SmartLink } from "../system/SmartLink";
import { FlipWord } from "./FlipWord";
import { PROGRESS_EVENT } from "./HomeCompare";
import s from "./Hero.module.css";

/** How much the lens magnifies what's under it. */
const MAG = 1.32;
const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Your name as a masthead: the given names on a line above the surname. */
const CUT = site.name.lastIndexOf(" ");
const GIVEN = CUT > 0 ? site.name.slice(0, CUT) : "";
const SURNAME = CUT > 0 ? site.name.slice(CUT + 1) : site.name;
/** What the lens reads in place of "Jansen": an easter egg only the magnifier shows. */
const LENS_GIVEN = GIVEN.replace("Jansen", "Johncen");
/** Your tagline, quoted, line by line (tall screens wrap a line if they must). */
const TAGLINE = site.tagline.map((line) => line.split(" "));
const QUOTE = `“${site.tagline.join(" ")}”`;

/**
 * The depth effect: where your head breaks through the surname. The head's
 * centre sits this far along the word, and the crown of your hair reaches
 * this far up its lowercase letters (as a share of the x-height).
 */
const HEAD_ALONG = 0.57;
const HEAD_REACH = 0.5;
/** Lift the crown with the card height and leave room above it for pointer drift. */
const HEAD_LIFT = { ratio: 0.3, max: 240, clearance: 16 };
/** The portrait's height as a share of the card's: wide screens crop it at the chest. */
const SCALE = { wide: 1.18, tall: 0.8 };
/** On tall screens you fade out above the copy, and by this far down the portrait at the latest (the waist). */
const FADE_BY = 0.56;
/** On tall screens the surname may take this share of the card's height at most; on wide ones, this. */
const SURNAME_BUDGET = { wide: 0.36, tall: 0.2 };
/** How far you and your name drift with the pointer, in px: in opposite directions, for depth. */
const DEPTH = { subject: { x: 12, y: 8 }, type: { x: -5, y: -3 } };
let introPlayed = false;

type Box = { w: number; h: number };
type Dims = { title: Box; subject: Box } | null;
type Copy = "solid" | "ghost" | "draft";

let ruler: CanvasRenderingContext2D | null = null;

/**
 * How far a line of text's ink sits in from its box at each end, in px at
 * the element's current size: the first glyph's left side bearing, and the
 * last one's right side bearing less the letter-spacing the box takes in.
 */
function sidebearings(el: HTMLElement, text: string) {
  ruler ??= document.createElement("canvas").getContext("2d");
  const chars = Array.from(text);
  if (!ruler || !chars.length) return { left: 0, right: 0 };
  const css = getComputedStyle(el);
  ruler.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const first = ruler.measureText(chars[0]);
  const last = ruler.measureText(chars[chars.length - 1]);
  return {
    left: -first.actualBoundingBoxLeft,
    right:
      last.width -
      last.actualBoundingBoxRight +
      (parseFloat(css.letterSpacing) || 0),
  };
}

function Chars({ text }: { text: string }) {
  return Array.from(text).map((ch, i) => (
    <span key={i} className={s.char} data-char>
      {ch}
    </span>
  ));
}

function Words({ text }: { text: string }) {
  return text.split(" ").map((word, i) => (
    <span key={i} className={s.word}>
      <Chars text={word} />
    </span>
  ));
}

const affiliations: { initials: string; name: string; logo?: `/${string}` }[] =
  [
    {
      initials: "UST",
      name: "University of Santo Tomas",
      logo: "/hero/ust-seal.webp",
    },
    { initials: "NR", name: "Notus Regalia", logo: "/hero/notus-regalia.webp" },
    {
      initials: "CC",
      name: "UST Central Commission on Elections",
      logo: "/hero/ust-central-comelec.webp",
    },
  ];

/** The tooltip leans after the pointer: -1 at the avatar's left edge, 1 at its right. */
function tilt(e: ReactPointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  const n = Math.max(
    -1,
    Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2)),
  );
  e.currentTarget.style.setProperty("--tilt", n.toFixed(3));
}
function untilt(e: ReactPointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty("--tilt", "0");
}

function ConnectionCount() {
  const count = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const wheels = Array.from(count.current?.querySelectorAll<HTMLElement>("[data-count-wheel]") ?? []);
    let animations: Animation[] = [];
    let ready = false;
    let away = false;

    const roll = (delay = 0) => {
      animations.forEach((animation) => animation.cancel());
      if (prefersReducedMotion()) return;
      animations = wheels.map((wheel, index) =>
        wheel.animate(
          [{ transform: "translateY(0)" }, { transform: "translateY(var(--wheel-end))" }],
          {
            duration: 850 + index * 140,
            delay: delay + index * 60,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "backwards",
          },
        ),
      );
    };

    const onProgress = (event: Event) => {
      const { detail: progress } = event as CustomEvent<number>;
      // Re-arm once the divider has moved far enough to avoid edge jitter.
      if (progress >= 0.05) away = true;
      if (progress === 0 && away) {
        away = false;
        if (ready) roll();
      }
    };

    window.addEventListener(PROGRESS_EVENT, onProgress);
    const cancelReveal = onBootReveal(() => {
      ready = true;
      // The connections sit at the edge of the card, outside the opening iris.
      if (!away) roll(document.documentElement.dataset.boot === "run" ? 1100 : 0);
    });

    return () => {
      cancelReveal();
      window.removeEventListener(PROGRESS_EVENT, onProgress);
      animations.forEach((animation) => animation.cancel());
    };
  }, []);

  return (
    <span className={s.avatarCount}>
      <span ref={count} className={s.countDisplay} aria-hidden="true">
        {Array.from(site.additionalFollowers, (character, index) => {
          if (!/^[0-9]$/.test(character)) return <span key={index}>{character}</span>;
          const steps = 10 + Number(character);
          return (
            <span key={index} className={s.countDigit}>
              <span
                className={s.countWheel}
                data-count-wheel
                style={{ "--wheel-end": `${(-100 * steps) / (steps + 1)}%` } as CSSProperties}
              >
                {Array.from({ length: steps + 1 }, (_, step) => <span key={step}>{step % 10}</span>)}
              </span>
            </span>
          );
        })}
      </span>
      <span className="visually-hidden">and {site.additionalFollowers} more followers</span>
    </span>
  );
}

/** Who you're with: your affiliations over your connections, on the right. */
function HeroAvatars() {
  return (
    <>
      <dl
        className={s.avatarGroups}
        data-avatar-groups
        data-pointer="free"
        data-lens-avoid="96 64 72 120"
      >
        <div className={s.avatarRow}>
          <dt>Affiliated with</dt>
          <dd className={s.avatarStack}>
            {affiliations.map(({ initials, name, logo }) => (
              <span
                key={initials}
                className={s.avatar}
                role="img"
                aria-label={name}
                tabIndex={0}
                data-pointer="highlight"
                onPointerMove={tilt}
                onPointerLeave={untilt}
              >
                <span className={s.avatarDisc} aria-hidden="true">
                  {logo ? (
                    <Image
                      className={s.avatarPhoto}
                      src={logo}
                      alt=""
                      width={92}
                      height={92}
                    />
                  ) : (
                    initials
                  )}
                </span>
                <span className={s.avatarName} aria-hidden="true">
                  <b>{name}</b>
                </span>
              </span>
            ))}
          </dd>
        </div>
        <div className={s.avatarRow}>
          <dt>Connections with</dt>
          <dd className={s.avatarStack}>
            {site.featuredFollowers.map(
              ({ name, title, initials, linkedin, photo }) => {
                const who = `${name}${title ? `, ${title}` : ""}`;
                const face = (
                  <>
                    <span className={s.avatarDisc} aria-hidden="true">
                      {photo ? (
                        <Image
                          className={s.avatarPhoto}
                          src={photo}
                          alt=""
                          width={92}
                          height={92}
                        />
                      ) : (
                        initials
                      )}
                    </span>
                    <span className={s.avatarName} aria-hidden="true">
                      <b>{name}</b>
                      {title && <span>{title}</span>}
                    </span>
                  </>
                );
                // Linked to their profile when there is one.
                return linkedin ? (
                  <a
                    key={name}
                    className={s.avatar}
                    href={linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${who}, on LinkedIn (opens in a new tab)`}
                    onPointerMove={tilt}
                    onPointerLeave={untilt}
                  >
                    {face}
                  </a>
                ) : (
                  <span
                    key={name}
                    className={s.avatar}
                    role="img"
                    aria-label={who}
                    tabIndex={0}
                    onPointerMove={tilt}
                    onPointerLeave={untilt}
                  >
                    {face}
                  </span>
                );
              },
            )}
            <ConnectionCount />
          </dd>
        </div>
      </dl>
    </>
  );
}

/** Your role, which decodes into each of your roles in turn. */
function Role({ className, real }: { className: string; real?: boolean }) {
  return (
    <p className={cx(s.role, className)} data-part="role">
      {real && <span className="visually-hidden">{site.roles.join(", ")}</span>}
      <span data-role-text aria-hidden="true">
        {site.roles[0]}
      </span>
    </p>
  );
}

/**
 * Your name, set as a masthead: the given names and your role on a line
 * above the surname, which fills the measure. Drawn three times: the heading
 * itself (solid), its outline, drafted in for the entrance (ghost), and the
 * annotated schematic the lens shows (draft).
 */
function Title({ copy, dims }: { copy: Copy; dims?: Dims }) {
  const solid = copy === "solid";
  const draft = copy === "draft";
  const Heading = solid ? "h1" : "div";
  return (
    <div className={s.titleBox}>
      <div
        className={cx(s.title, s[copy])}
        data-title={copy}
        aria-hidden={solid ? undefined : true}
      >
        <Heading
          id={solid ? "hero-title" : undefined}
          className={s.surname}
          data-surname
        >
          {solid && <span className="visually-hidden">{site.name}</span>}
          <span className={s.word} aria-hidden="true">
            <span className={s.anchor} data-anchor />
            <span className={s.xProbe} data-x-probe />
            <Chars text={SURNAME} />
            {draft && (
              <>
                <span className={s.capGuide} data-label="Cap height" />
                <span className={s.xGuide} data-label="x-height" />
                <span className={s.baseGuide} data-label="Baseline" />
              </>
            )}
          </span>
          {draft && (
            <>
              <span className={s.handle} data-corner="tl" />
              <span className={s.handle} data-corner="tr" />
              <span className={s.handle} data-corner="bl" />
              <span className={s.handle} data-corner="br" />
              <span className={cx("hud", s.spec)}>
                Geist Variable wght 820
              </span>
              {dims && (
                <span className={cx("hud", s.dims)}>
                  {Math.round(dims.title.w)} × {Math.round(dims.title.h)}
                </span>
              )}
            </>
          )}
        </Heading>
        {GIVEN && (
          <p className={s.given} aria-hidden="true" data-given>
            <span className={s.anchor} data-anchor />
            <Words text={draft ? LENS_GIVEN : GIVEN} />
          </p>
        )}
        <Role className={s.roleMast} real={solid} />
      </div>
    </div>
  );
}

/**
 * You: the photograph, or traced as line art, for the entrance (lines) and
 * for the lens (schematic).
 */
function Subject({
  variant,
  dims,
}: {
  variant: "photo" | "lines" | "schematic";
  dims?: Dims;
}) {
  const photo = variant === "photo";
  return (
    <div
      className={s.subject}
      data-subject={variant}
      aria-hidden={photo ? undefined : true}
    >
      {photo ? (
        <Image
          src={portrait.src}
          alt={`Portrait of ${site.name}`}
          width={portrait.width}
          height={portrait.height}
          sizes="(max-aspect-ratio: 4/5) 60vh, 86vh"
          preload
          draggable={false}
          className={s.photo}
        />
      ) : (
        <span className={s.lines} />
      )}
      {variant === "schematic" && dims && (
        <span className={cx("hud", s.subjectSpec)}>
          Portrait {Math.round(dims.subject.w)} × {Math.round(dims.subject.h)}
        </span>
      )}
    </div>
  );
}

/**
 * Your tagline, set as your words with hanging quotation marks. Like your
 * name, it's drafted in outline for the entrance and rendered by the scan.
 */
function Tagline({ real }: { real?: boolean }) {
  const lastLine = TAGLINE.length - 1;
  return (
    <p className={s.tagline} data-tagline>
      {real && <span className="visually-hidden">{QUOTE}</span>}
      {TAGLINE.map((words, li) => (
        <span key={li} className={s.tagLine} aria-hidden="true">
          {words.map((word, wi) => (
            <span key={wi} className={s.word}>
              {li === 0 && wi === 0 && (
                <span className={cx(s.char, s.hang)} data-char>
                  “
                </span>
              )}
              {real && word === site.taglineFlip[0] ? (
                <FlipWord words={site.taglineFlip} every={6000} delay={15000} />
              ) : (
                <Chars
                  text={
                    li === lastLine && wi === words.length - 1
                      ? `${word}”`
                      : word
                  }
                />
              )}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}

/**
 * Your tagline and what to do next: low on the left, where you're looking.
 * Drawn three times: for real, in outline for the entrance (ghost), and as
 * wireframes in the lens (blueprint).
 */
function Copy({ variant }: { variant: "real" | "ghost" | "blueprint" }) {
  const real = variant === "real";
  return (
    <div
      className={s.copy}
      data-copy={variant}
      aria-hidden={real ? undefined : true}
    >
      <Tagline real={real} />
      {real && <HeroAvatars />}
      <div
        className={s.actions}
        data-lens-avoid={real ? "64 72 64 64" : undefined}
      >
        {!real ? (
          <>
            <span className={cx("btn", s.wire)}>
              <Layers size={17} strokeWidth={1.9} />
              View Portfolio
            </span>
            <span className={cx("btn", s.wire)}>
              <MessageCircle size={17} strokeWidth={1.9} />
              Write to me
            </span>
          </>
        ) : (
          <>
            <AnimateIcon asChild animateOnHover="default-loop">
              <SmartLink
                href="/work"
                className={cx("btn btn-primary", s.cta)}
                data-action
              >
                <Layers size={17} strokeWidth={1.9} />
                View Portfolio
              </SmartLink>
            </AnimateIcon>
            <AnimateIcon asChild animateOnHover>
              <SmartLink
                href="/contact"
                className={cx("btn glass", s.cta, s.secondary)}
                data-action
              >
                <MessageCircle size={17} strokeWidth={1.9} />
                Write to me
              </SmartLink>
            </AnimateIcon>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The engineering under the design, which the lens shows magnified: a
 * plotting grid, your name drafted with its guides, you as line art in your
 * layout box, and the copy as wireframes.
 */
function Blueprint({ dims }: { dims: Dims }) {
  return (
    <div className={s.blueprint} aria-hidden="true">
      <div className={s.grid} />
      <Title copy="draft" dims={dims} />
      <Subject variant="schematic" dims={dims} />
      <Copy variant="blueprint" />
    </div>
  );
}

/**
 * Home's hero, in the manner of a Lock Screen with the depth effect: your
 * portrait is the wallpaper, and your surname is set huge behind your head,
 * the given names and your role on a line above it. It's a photograph, so
 * it's a night scene in either appearance, backlit in your theme's colour.
 *
 * It arrives drafted, as a blueprint: construction lines, your name in
 * outline, you in line art. Then a scan runs down the card and renders it.
 * After that you and your name drift apart a little with the pointer, and a
 * lens under the pointer shows the blueprint again.
 */
export function Hero() {
  const root = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const scan = useRef<HTMLSpanElement>(null);
  const [dims, setDims] = useState<Dims>(null);

  useGSAP(
    (_, contextSafe) => {
      const heroEl = root.current;
      const cardEl = card.current;
      const lensEl = lens.current;
      const popEl = pop.current;
      const bodyEl = body.current;
      const counterEl = counter.current;
      const innerEl = inner.current;
      const readoutEl = readout.current;
      const scanEl = scan.current;
      const stageEl = cardEl?.querySelector<HTMLElement>("[data-stage]");
      const draftEl = cardEl?.querySelector<HTMLElement>(
        '[data-scene="draft"]',
      );
      const renderEl = cardEl?.querySelector<HTMLElement>(
        '[data-scene="render"]',
      );
      const solidEl = renderEl?.querySelector<HTMLElement>(
        '[data-title="solid"]',
      );
      const surnameEl = solidEl?.querySelector<HTMLElement>("[data-surname]");
      const copyEl = cardEl?.querySelector<HTMLElement>('[data-copy="real"]');
      if (
        !heroEl ||
        !cardEl ||
        !lensEl ||
        !popEl ||
        !bodyEl ||
        !counterEl ||
        !innerEl ||
        !readoutEl ||
        !scanEl ||
        !stageEl ||
        !draftEl ||
        !renderEl ||
        !solidEl ||
        !surnameEl ||
        !copyEl ||
        !contextSafe
      ) {
        return;
      }
      const reduce = prefersReducedMotion();
      ensureSmoother();

      const boxEl = solidEl.parentElement ?? cardEl;
      const surnameAnchor =
        surnameEl.querySelector<HTMLElement>("[data-anchor]");
      const surnameWord = surnameAnchor?.parentElement ?? null;
      const givenEl = solidEl.querySelector<HTMLElement>("[data-given]");
      const givenAnchor =
        givenEl?.querySelector<HTMLElement>("[data-anchor]") ?? null;
      const xProbe = surnameEl.querySelector<HTMLElement>("[data-x-probe]");
      const guides = Array.from(
        cardEl.querySelectorAll<HTMLElement>("[data-guide]"),
      );
      const axisEl = cardEl.querySelector<HTMLElement>("[data-axis]");
      const set = (name: string, value: string) =>
        heroEl.style.setProperty(name, value);

      /* ---- Size the surname to the measure, then stand you in front of it ---- */
      let radius = lensEl.offsetWidth / 2;
      let shown: Dims = null;

      const layout = () => {
        const W = cardEl.offsetWidth;
        const H = cardEl.offsetHeight;
        if (!W || !H) return;
        const tall = window.matchMedia("(max-aspect-ratio: 4/5)").matches;
        // Measure at rest: full width axis, no drift (mid-entrance, the
        // glyphs are still drafting in narrow).
        heroEl.dataset.measuring = "";
        // Positions are read in the card's own unscaled pixels (the entrance scales it).
        const c = cardEl.getBoundingClientRect();
        const k = c.width / W || 1;
        const local = (el: Element) => {
          const r = el.getBoundingClientRect();
          return {
            x: (r.left - c.left) / k,
            y: (r.top - c.top) / k,
            w: r.width / k,
            h: r.height / k,
          };
        };

        // The surname's ink (not its box: the T sits in from its side
        // bearing) fills the measure, within a height budget. Measured on the
        // word itself, not its grid box: at small sizes the masthead line
        // above is the wider row, and stretches the box.
        set("--surname-size", "100px");
        const ink = sidebearings(surnameEl, SURNAME);
        const word100 = surnameWord
          ? local(surnameWord).w
          : surnameEl.offsetWidth;
        const fit =
          (boxEl.clientWidth / (word100 - ink.left - ink.right)) * 100;
        const size = Math.max(
          40,
          Math.min(fit, H * (tall ? SURNAME_BUDGET.tall : SURNAME_BUDGET.wide)),
        );
        set("--surname-size", `${size}px`);
        // Shift the centred box so the ink sits centred instead, and set the
        // given names and the role flush with the ink at either end.
        const k100 = size / 100;
        const given = givenEl
          ? sidebearings(givenEl, GIVEN)
          : { left: 0, right: 0 };
        set(
          "--title-shift",
          `${(((ink.right - ink.left) * k100) / 2).toFixed(2)}px`,
        );
        set("--given-indent", `${(ink.left * k100 - given.left).toFixed(2)}px`);
        set("--role-indent", `${(ink.right * k100).toFixed(2)}px`);
        set("--card-w", `${W}px`);
        set("--card-h", `${H}px`);
        radius = lensEl.offsetWidth / 2;

        // The shine is one band across the whole name, but each glyph paints
        // its own slice of it: tell each where it sits in the name.
        const titleBox = local(solidEl);
        solidEl.style.setProperty("--shine-w", `${titleBox.w.toFixed(1)}px`);
        solidEl.querySelectorAll<HTMLElement>("[data-char]").forEach((ch) => {
          ch.style.setProperty(
            "--shine-x",
            `${(local(ch).x - titleBox.x).toFixed(1)}px`,
          );
        });

        const word = local(surnameWord ?? surnameEl);
        const baseline = surnameAnchor
          ? local(surnameAnchor).y
          : word.y + word.h * 0.8;
        const xHeight = xProbe?.offsetHeight || size * 0.52;

        const lift = Math.min(H * HEAD_LIFT.ratio, HEAD_LIFT.max);
        const crown = Math.max(
          HEAD_LIFT.clearance,
          baseline - xHeight * HEAD_REACH - lift,
        );
        const h = H * (tall ? SCALE.tall : SCALE.wide);
        const w = (h * portrait.width) / portrait.height;
        const headX = word.x + word.w * HEAD_ALONG;
        const x = headX - portrait.head.x * w;
        const y = crown - portrait.head.top * h;
        set("--subject-x", `${x.toFixed(1)}px`);
        set("--subject-y", `${y.toFixed(1)}px`);
        set("--subject-w", `${w.toFixed(1)}px`);
        set("--subject-h", `${h.toFixed(1)}px`);
        // The backlight sits behind your head and shoulders.
        const glowY =
          crown + (portrait.head.neck - portrait.head.top) * h * 0.5;
        set("--glow-x", `${((headX / W) * 100).toFixed(2)}%`);
        set("--glow-y", `${((glowY / H) * 100).toFixed(2)}%`);
        // On tall screens you fade out before the copy (or by the waist), in
        // your own box's pixels.
        if (tall) {
          const end = Math.min(local(copyEl).y - 12 - y, h * FADE_BY);
          set(
            "--fade-from",
            `${(end - Math.min(H * 0.16, h * 0.2)).toFixed(1)}px`,
          );
          set("--fade-to", `${end.toFixed(1)}px`);
        } else {
          heroEl.style.removeProperty("--fade-from");
          heroEl.style.removeProperty("--fade-to");
        }

        // Construction lines for the entrance: one per baseline, and a margin
        // line down the surname's left edge.
        const baselines = [givenAnchor, surnameAnchor]
          .filter((a): a is HTMLElement => !!a)
          .map((a) => local(a).y);
        guides.forEach((guide, i) => {
          const at = baselines[i];
          guide.hidden = at === undefined;
          if (at !== undefined) guide.style.top = `${at}px`;
        });
        if (axisEl) {
          const top = local(solidEl).y;
          axisEl.style.left = `${word.x}px`;
          axisEl.style.top = `${top - 24}px`;
          axisEl.style.height = `${word.y + word.h - top + 48}px`;
        }
        delete heroEl.dataset.measuring;
        cardEl.dataset.ready = "";

        const next = {
          title: { w: Math.round(word.w), h: Math.round(word.h) },
          subject: { w: Math.round(w), h: Math.round(h) },
        };
        if (
          !shown ||
          shown.title.w !== next.title.w ||
          shown.title.h !== next.title.h ||
          shown.subject.w !== next.subject.w ||
          shown.subject.h !== next.subject.h
        ) {
          shown = next;
          setDims(next);
        }
      };
      layout();

      const observer = new ResizeObserver(() => layout());
      observer.observe(cardEl);
      let cancelled = false;
      document.fonts?.ready.then(() => {
        if (!cancelled) layout();
      });

      /* ---- Depth: you and your name drift apart a little with the pointer ---- */
      // Every copy drifts, the lens's blueprint included, so they stay in register.
      const subjects = Array.from(
        cardEl.querySelectorAll<HTMLElement>("[data-subject]"),
      );
      const titles = Array.from(
        cardEl.querySelectorAll<HTMLElement>("[data-title]"),
      );
      const depth = { x: 0, y: 0 };
      const applyDepth = () => {
        const near = `${(depth.x * DEPTH.subject.x).toFixed(2)}px ${(depth.y * DEPTH.subject.y).toFixed(2)}px`;
        const far = `${(depth.x * DEPTH.type.x).toFixed(2)}px ${(depth.y * DEPTH.type.y).toFixed(2)}px`;
        subjects.forEach((el) => (el.style.translate = near));
        titles.forEach((el) => (el.style.translate = far));
      };
      const dx = gsap.quickTo(depth, "x", {
        duration: 1.4,
        ease: "power3.out",
        onUpdate: applyDepth,
      });
      const dy = gsap.quickTo(depth, "y", {
        duration: 1.4,
        ease: "power3.out",
        onUpdate: applyDepth,
      });
      const onDrift = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        dx((e.clientX / window.innerWidth) * 2 - 1);
        dy((e.clientY / window.innerHeight) * 2 - 1);
      };
      if (!reduce)
        window.addEventListener("pointermove", onDrift, { passive: true });

      /* ---- The lens: appears under the pointer, follows with a little liquid stretch ---- */
      const pos = { x: 0, y: 0 };
      const last = { x: 0, y: 0 };
      let stretch = 0;
      let angle = 0;
      let fix = "";
      let visible = false;
      let live = false;
      gsap.set(popEl, { scale: 0 });
      gsap.set(readoutEl, { opacity: 0 });
      const qx = gsap.quickTo(pos, "x", {
        duration: reduce ? 0.05 : 0.7,
        ease: "power3.out",
      });
      const qy = gsap.quickTo(pos, "y", {
        duration: reduce ? 0.05 : 0.7,
        ease: "power3.out",
      });

      const show = (on: boolean) => {
        if (on === visible) return;
        visible = on;
        if (on) live = true;
        gsap.to(popEl, {
          scale: on ? 1 : 0,
          duration: reduce ? 0.01 : on ? 0.55 : 0.25,
          ease: on ? "back.out(1.6)" : "power2.in",
          overwrite: true,
          onComplete: () => {
            if (!visible) live = false;
          },
        });
        gsap.to(readoutEl, {
          opacity: on ? 1 : 0,
          duration: on ? 0.3 : 0.12,
          overwrite: true,
        });
      };

      const render = () => {
        if (!live) return;
        const vx = pos.x - last.x;
        const vy = pos.y - last.y;
        last.x = pos.x;
        last.y = pos.y;
        const speed = Math.hypot(vx, vy);
        const target = reduce ? 0 : Math.min(speed / 38, 1) * 0.3;
        stretch += (target - stretch) * 0.16;
        if (speed > 0.6) angle = (Math.atan2(vy, vx) * 180) / Math.PI;
        lensEl.style.transform = `translate3d(${pos.x - radius}px, ${pos.y - radius}px, 0)`;
        bodyEl.style.transform = `rotate(${angle}deg) scale(${1 + stretch}, ${1 - stretch * 0.5})`;
        counterEl.style.transform = `rotate(${-angle}deg)`;
        innerEl.style.transform = `translate3d(${radius - MAG * pos.x}px, ${radius - MAG * pos.y}px, 0) scale(${MAG})`;
        // A plain position fix under the reticle.
        const text = `X ${String(Math.round(pos.x)).padStart(4, "0")}  Y ${String(Math.round(pos.y)).padStart(4, "0")}`;
        if (text !== fix) {
          readoutEl.textContent = text;
          fix = text;
        }
      };
      gsap.ticker.add(render);

      const toLocal = (e: PointerEvent) => {
        const r = cardEl.getBoundingClientRect();
        const k = r.width / cardEl.offsetWidth || 1;
        return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
      };
      // Near the controls the lens steps aside for the plain pointer, so it
      // doesn't crowd them as you approach. Each is marked with how far
      // around it that reaches: top, right, bottom and left, in px.
      const nearControls = (x: number, y: number) =>
        Array.from(
          document.querySelectorAll<HTMLElement>("[data-lens-avoid]"),
        ).some((el) => {
          if (!el.offsetParent && getComputedStyle(el).position !== "fixed")
            return false;
          const [t = 0, r = t, b = t, l = r] = (el.dataset.lensAvoid ?? "")
            .split(" ")
            .map(Number);
          const box = el.getBoundingClientRect();
          return (
            x > box.left - l &&
            x < box.right + r &&
            y > box.top - t &&
            y < box.bottom + b
          );
        });
      const setFree = (free: boolean) => {
        const next = free ? "free" : "lens";
        if (cardEl.dataset.pointer !== next) cardEl.dataset.pointer = next;
      };
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const free = nearControls(e.clientX, e.clientY);
        setFree(free);
        if (
          free ||
          (e.target as Element).closest("a, button, [data-avatar-groups]")
        ) {
          show(false);
          return;
        }
        const p = toLocal(e);
        if (!visible) {
          // Appear where the pointer is, not fly in from where it was last.
          qx(p.x, p.x);
          qy(p.y, p.y);
          pos.x = last.x = p.x;
          pos.y = last.y = p.y;
        }
        show(true);
        qx(p.x);
        qy(p.y);
      };
      const onLeave = () => {
        setFree(false);
        show(false);
      };
      cardEl.addEventListener("pointermove", onMove);
      cardEl.addEventListener("pointerleave", onLeave);

      /* ---- The role line decodes into each of the roles in turn ---- */
      const roleTargets = cardEl.querySelectorAll("[data-role-text]");
      let cycle: gsap.core.Timeline | null = null;
      if (!reduce && site.roles.length > 1) {
        const roles = gsap.timeline({ repeat: -1, paused: true });
        site.roles.forEach((_, i) => {
          roles
            .to(roleTargets, {
              duration: 1.1,
              ease: "none",
              scrambleText: {
                text: site.roles[(i + 1) % site.roles.length],
                chars: SCRAMBLE_CHARS,
                speed: 0.6,
                revealDelay: 0.2,
              },
            })
            .to({}, { duration: 3.6 });
        });
        cycle = roles;
      }

      /* ---- The entrance, once per visit: drafted as a blueprint, then rendered ---- */
      let intro: gsap.core.Timeline | null = null;
      if (!introPlayed && !reduce) {
        const H = cardEl.offsetHeight;
        const glyphs = (scene: HTMLElement, part: string) =>
          Array.from(
            scene.querySelectorAll<HTMLElement>(`[data-${part}] [data-char]`),
          );
        // Your name, then your tagline: each drafted in its own run.
        const name = [glyphs(draftEl, "title"), glyphs(renderEl, "title")];
        const words = [glyphs(draftEl, "tagline"), glyphs(renderEl, "tagline")];
        const linesEl = draftEl.querySelector<HTMLElement>(
          '[data-subject="lines"]',
        );
        const rest =
          parseFloat(getComputedStyle(surnameEl).getPropertyValue("--wdth")) ||
          100;
        const rules = axisEl ? [...guides, axisEl] : guides;
        // GSAP writes into the vars it's given, so each set of glyphs gets its own.
        const drafted = () => ({ yPercent: 30, opacity: 0, "--wi": rest - 25 });
        const settled = (each: number) => ({
          yPercent: 0,
          opacity: 1,
          "--wi": rest,
          duration: 1.2,
          ease: "expo.out",
          stagger: { each, from: "start" as const },
        });
        const role = solidEl.querySelector('[data-part="role"]');
        const rise = { y: 12, opacity: 0 };
        const risen = (at: object = {}) => ({
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: "expo.out",
          clearProps: "opacity,transform",
          ...at,
        });

        // Starting states the timeline doesn't set itself.
        gsap.set(draftEl, { autoAlpha: 1 });
        gsap.set(guides, { scaleX: 0, opacity: 1 });
        if (axisEl) gsap.set(axisEl, { scaleY: 0, opacity: 1 });

        intro = gsap
          .timeline({
            paused: true,
            onComplete: () => {
              introPlayed = true;
              // Hand the width axis back to the stylesheet.
              [...name, ...words]
                .flat()
                .forEach((el) => el.style.removeProperty("--wi"));
            },
          })
          // Explicit end states throughout (fromTo, not from), so an entrance
          // rebuilt mid-flight can never inherit a hidden state.
          .fromTo(
            cardEl,
            { scale: 1.04 },
            {
              scale: 1,
              duration: 1.6,
              ease: "expo.out",
              clearProps: "transform",
            },
            0,
          )
          // The studio lights come up...
          .fromTo(
            stageEl,
            { opacity: 0 },
            {
              opacity: 1,
              duration: 1.4,
              ease: "power2.out",
              clearProps: "opacity",
            },
            0,
          )
          // ...construction lines are ruled...
          .to(
            guides,
            { scaleX: 1, duration: 1, ease: "expo.out", stagger: 0.07 },
            0.05,
          )
          .to(
            axisEl ? [axisEl] : [],
            { scaleY: 1, duration: 1, ease: "expo.out" },
            0.1,
          )
          // ...your name and your words are drafted in outline, and you in line art...
          .fromTo(name[0], drafted(), settled(0.022), 0.2)
          .fromTo(name[1], drafted(), settled(0.022), 0.2)
          .fromTo(words[0], drafted(), settled(0.011), 0.4)
          .fromTo(words[1], drafted(), settled(0.011), 0.4)
          .fromTo(
            linesEl,
            { clipPath: "inset(0% 0% 100% 0%)" },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              duration: 1.1,
              ease: "power2.inOut",
            },
            0.3,
          )
          // ...and a scan runs down the card, rendering it all.
          .fromTo(
            renderEl,
            { clipPath: "inset(0% 0% 100% 0%)" },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              duration: 1.4,
              ease: "power2.inOut",
              clearProps: "clipPath",
            },
            1.05,
          )
          .fromTo(
            draftEl,
            { clipPath: "inset(0% 0% 0% 0%)" },
            {
              clipPath: "inset(100% 0% 0% 0%)",
              duration: 1.4,
              ease: "power2.inOut",
            },
            1.05,
          )
          .fromTo(
            scanEl,
            { y: 0, opacity: 1 },
            { y: H, duration: 1.4, ease: "power2.inOut" },
            1.05,
          )
          .to(scanEl, { opacity: 0, duration: 0.3, ease: "power1.out" }, 2.25)
          .to(rules, { opacity: 0, duration: 0.8, ease: "power2.out" }, 1.8)
          .set(draftEl, { autoAlpha: 0, clearProps: "clipPath" }, 2.5)
          // Then the rest, in reading order.
          .fromTo(role, rise, risen(), 1.6)
          .fromTo(
            copyEl.querySelectorAll("[data-action]"),
            rise,
            risen({ duration: 0.8, stagger: 0.07 }),
            1.9,
          );
      }

      // Hold everything until the boot screen opens (or start now if it isn't playing).
      const cancelReveal = onBootReveal(
        contextSafe(() => {
          const delay = introPlayed ? 2.5 : 4.4;
          intro?.play();
          if (cycle) gsap.delayedCall(delay, () => cycle?.play());
        }),
      );

      return () => {
        cancelled = true;
        cancelReveal();
        gsap.ticker.remove(render);
        observer.disconnect();
        window.removeEventListener("pointermove", onDrift);
        cardEl.removeEventListener("pointermove", onMove);
        cardEl.removeEventListener("pointerleave", onLeave);
        gsap.killTweensOf(depth);
      };
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      className={s.hero}
      aria-labelledby="hero-title"
      style={
        {
          "--lines": `url(${portrait.lines})`,
          "--portrait-ratio": `${portrait.width} / ${portrait.height}`,
        } as CSSProperties
      }
    >
      <div className={s.lift}>
        <div ref={card} className={s.card} data-pointer="lens">
          <div className={s.stage} data-stage />

          {/* The blueprint the entrance starts from: shown only while it plays. */}
          <div className={s.scene} data-scene="draft" aria-hidden="true">
            <Title copy="ghost" />
            <Subject variant="lines" />
            <Copy variant="ghost" />
          </div>
          <div className={s.scene} data-scene="render">
            <Title copy="solid" />
            <Subject variant="photo" />
            <div className={s.floor} aria-hidden="true" />
            <Copy variant="real" />
          </div>

          <div className={s.guides} aria-hidden="true">
            <span className={s.guide} data-guide />
            <span className={s.guide} data-guide />
            <span className={s.axis} data-axis />
          </div>
          <span ref={scan} className={s.scan} aria-hidden="true" />

          <div ref={lens} className={s.lens} aria-hidden="true">
            <div ref={pop} className={s.pop}>
              <div ref={body} className={s.lensBody}>
                <div ref={counter} className={s.lensCounter}>
                  <div ref={inner} className={s.lensInner}>
                    <Blueprint dims={dims} />
                  </div>
                  <span className={s.reticle} />
                </div>
                <span className={s.rim} />
              </div>
            </div>
            <span ref={readout} className={cx("hud", s.lensReadout)} />
          </div>
        </div>
      </div>
    </section>
  );
}
