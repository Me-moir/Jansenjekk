"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import Image from "next/image";
import {
  Fragment,
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Layers } from "@/components/animate-ui/icons/layers";
import { MessageCircle } from "@/components/animate-ui/icons/message-circle";
import { site } from "@/content/site";
import { isBooting, onBootReveal } from "@/lib/boot";
import { gsap, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/hooks";
import { prefs, usePrefs } from "@/lib/prefs";
import { prefersReducedMotion } from "@/lib/smoother";
import { startFlare, type Flare } from "../system/flare";
import { SmartLink } from "../system/SmartLink";
import { FlipWord } from "./FlipWord";
import { PROGRESS_EVENT } from "./HomeCompare";
import { Singularity, type SingularityHandle } from "./singularity/Singularity";
import s from "./Hero.module.css";

const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
/** Your name, set as a film title: thin capitals, widely spaced. */
const NAME = "JANSEN JEKK";
/** How far apart the name's letters start, as a share of where they rest
    from its middle: they close in like a title tracking in. */
const SPREAD = 0.42;
/** Your tagline, quoted, as one sentence on one line. */
const TAGLINE = site.tagline.join(" ");
const TAGLINE_WORDS = TAGLINE.split(" ");
/** The dark between the light's passes through your name, in ms */
const LIGHT_AGAIN_MS = 6000;
/** Back in view after being away, the light comes round after this beat */
const LIGHT_RESUME_MS = 1200;
let introPlayed = false;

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
      // The count rolls in with the strip, as the hero arrives.
      if (!away) roll(introPlayed ? 300 : 1900);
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

/** Who you're with: your affiliations and your connections, along the foot. */
function HeroAvatars() {
  return (
    <dl
      className={s.avatarGroups}
      data-avatar-groups
      data-pointer="free"
      data-lens-avoid="56 48 48 48"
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
                  <Image className={s.avatarPhoto} src={logo} alt="" width={92} height={92} />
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
          {site.featuredFollowers.map(({ name, title, initials, linkedin, photo }) => {
            const who = `${name}${title ? `, ${title}` : ""}`;
            const face = (
              <>
                <span className={s.avatarDisc} aria-hidden="true">
                  {photo ? (
                    <Image className={s.avatarPhoto} src={photo} alt="" width={92} height={92} />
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
          })}
          <ConnectionCount />
        </dd>
      </div>
    </dl>
  );
}

/**
 * Home's hero: a black hole, ray-traced live (see ./singularity), with your
 * name set beside it like a film's title card. The copy holds the left; the
 * hole hangs high on the right, its disk sweeping down and across, and the
 * foot carries who you're with and a caption for the figure. On tall
 * screens the hole sits whole above the copy.
 *
 * It arrives out of the dark: the stars come up and the disk ignites from
 * its inner edge outwards while your name tracks in. After that the scene
 * turns a touch with the pointer, and over the hero the pointer is a lens,
 * a small mass that bends the starlight round it.
 */
export function Hero() {
  const { cursor } = usePrefs();
  const root = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const sky = useRef<SingularityHandle>(null);

  useEffect(() => {
    if (!cursor) {
      if (card.current) card.current.dataset.pointer = "free";
      sky.current?.lens(0, 0, false);
    }
  }, [cursor]);

  useGSAP(
    (_, contextSafe) => {
      const heroEl = root.current;
      const cardEl = card.current;
      if (!heroEl || !cardEl || !contextSafe) return;
      const reduce = prefersReducedMotion();
      const q = <T extends Element = HTMLElement>(selector: string) =>
        Array.from(cardEl.querySelectorAll<T & HTMLElement>(selector));
      const [nameEl] = q("[data-name]");
      const letters = q("[data-name] [data-char]");
      const roleText = q("[data-role-text]");

      /* ---- The pointer: it turns the scene, and over the hero it's a lens ---- */
      const toLocal = (x: number, y: number) => {
        const r = cardEl.getBoundingClientRect();
        const k = r.width / cardEl.offsetWidth || 1;
        return { x: (x - r.left) / k, y: (y - r.top) / k };
      };
      // Near the controls the lens steps aside for the plain pointer, so it
      // doesn't crowd them as you approach. Each is marked with how far
      // around it that reaches: top, right, bottom and left, in px.
      const nearControls = (x: number, y: number) =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-lens-avoid]")).some((el) => {
          if (!el.offsetParent && getComputedStyle(el).position !== "fixed") return false;
          const [t = 0, r = t, b = t, l = r] = (el.dataset.lensAvoid ?? "").split(" ").map(Number);
          const box = el.getBoundingClientRect();
          return x > box.left - l && x < box.right + r && y > box.top - t && y < box.bottom + b;
        });
      const setFree = (free: boolean) => {
        // Outside the lens, let each control use the site's normal pointer behavior.
        if (free) delete cardEl.dataset.pointer;
        else if (cardEl.dataset.pointer !== "lens") cardEl.dataset.pointer = "lens";
      };
      let lensOn = false;
      const lens = (x: number, y: number, on: boolean) => {
        lensOn = on;
        const at = toLocal(x, y);
        sky.current?.lens(at.x, at.y, on);
      };
      const onLensMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        if (!prefs.get().cursor) {
          setFree(true);
          if (lensOn) lens(e.clientX, e.clientY, false);
          return;
        }
        const free = nearControls(e.clientX, e.clientY);
        setFree(free);
        const off = free || Boolean((e.target as Element | null)?.closest("a, button, [data-avatar-groups]"));
        lens(e.clientX, e.clientY, !off);
      };
      const onLeave = (e: PointerEvent) => {
        setFree(false);
        if (lensOn) lens(e.clientX, e.clientY, false);
      };

      // Where the mouse rests, kept even while the boot screen plays, so the
      // lens can pop in there the moment the site shows.
      const resting = { x: 0, y: 0, known: false };
      const onPointer = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        resting.x = e.clientX;
        resting.y = e.clientY;
        resting.known = true;
        // Nothing follows the pointer while the boot screen plays.
        if (isBooting()) return;
        sky.current?.turn((e.clientX / window.innerWidth) * 2 - 1);
      };
      const recentre = () => sky.current?.turn(0);
      const onOut = (e: PointerEvent) => {
        if (e.relatedTarget === null) recentre();
      };
      if (!reduce) {
        window.addEventListener("pointermove", onPointer, { passive: true });
        window.addEventListener("pointerout", onOut, { passive: true });
        window.addEventListener("blur", recentre);
      }
      cardEl.addEventListener("pointermove", onLensMove);
      cardEl.addEventListener("pointerleave", onLeave);

      // Once the boot screen has gone, the lens pops in where the mouse
      // already rests, and the scene turns to it, without waiting for a move.
      const landed = new MutationObserver(() => {
        if (document.documentElement.dataset.boot !== "done") return;
        landed.disconnect();
        if (!resting.known) return;
        const target = document.elementFromPoint(resting.x, resting.y);
        const at = { pointerType: "mouse", clientX: resting.x, clientY: resting.y } as const;
        onPointer(at as PointerEvent);
        if (target && cardEl.contains(target)) onLensMove({ ...at, target } as unknown as PointerEvent);
      });
      if (isBooting()) landed.observe(document.documentElement, { attributes: true, attributeFilter: ["data-boot"] });

      /* ---- The role line decodes into each of your roles in turn ---- */
      let cycle: gsap.core.Timeline | null = null;
      if (!reduce && site.roles.length > 1) {
        const roles = gsap.timeline({ repeat: -1, paused: true });
        site.roles.forEach((_, i) => {
          roles
            .to({}, { duration: 3.6 })
            .to(roleText, {
              duration: 1.1,
              ease: "none",
              scrambleText: {
                text: site.roles[(i + 1) % site.roles.length],
                chars: SCRAMBLE_CHARS,
                speed: 0.6,
                revealDelay: 0.2,
              },
            });
        });
        cycle = roles;
      }

      /* ---- The boot screen's light, passing through your name ---- */
      // Once the letters have settled, the same flare the boot screen ends
      // on crosses the name: its capitals' fine broken lines catch it and
      // scatter rays over the sky, a faint prism of lens flare rides with
      // it, and it glides out past the last letter. Six seconds after it
      // has gone it comes round again, for as long as the hero is in view
      // and the page is showing. It's set up once and sent round again, so
      // a pass costs the page nothing; out of sight, or resized, it's let go
      // and set up afresh when it next comes round.
      let flare: Flare | undefined;
      let flareCanvas: HTMLCanvasElement | undefined;
      let passing = false;
      let nextPass = 0;
      let cued = false;
      let inView = true;
      // Wholly under the second screen, the hero is out of sight too.
      let covered = false;
      let unlit = false;
      let gone = false;
      const endLight = () => {
        flare?.dispose();
        flare = undefined;
        flareCanvas?.remove();
        flareCanvas = undefined;
        passing = false;
      };
      const showing = () => inView && !covered && document.visibilityState === "visible";
      const again = (ms: number) => {
        window.clearTimeout(nextPass);
        nextPass = window.setTimeout(light, ms);
      };
      // Between passes its canvas is clear, and hidden, so nothing is
      // composited over the sky.
      const passed = (canvas: HTMLCanvasElement) => () => {
        if (flareCanvas !== canvas) return;
        passing = false;
        canvas.style.visibility = "hidden";
        again(LIGHT_AGAIN_MS);
      };
      const failed = () => {
        // Without WebGL2 the name simply stays as it is.
        unlit = true;
        endLight();
      };
      const light = () => {
        nextPass = 0;
        // Out of sight, it waits to be back (see `wake`).
        if (gone || unlit || passing || !nameEl || !letters.length || !showing()) return;
        passing = true;
        if (flare && flareCanvas) {
          flareCanvas.style.visibility = "";
          flare.again().then(passed(flareCanvas), failed);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.className = s.flare;
        canvas.setAttribute("aria-hidden", "true");
        cardEl.append(canvas);
        flareCanvas = canvas;
        // Drawn at most at 2x, as it shares the GPU with the black hole
        startFlare(canvas, { root: cardEl, name: nameEl, letters }, {}, { lens: true, maxDpr: 2 })
          .then((started) => {
            if (gone || flareCanvas !== canvas) return started.dispose();
            flare = started;
            return started.done.then(passed(canvas));
          })
          .catch(failed);
      };
      const firstLight = () => {
        cued = true;
        light();
      };
      // Out of sight, the light is let go; back in sight, it comes round again.
      const wake = () => {
        if (!cued || gone || unlit) return;
        if (!showing()) {
          window.clearTimeout(nextPass);
          nextPass = 0;
          endLight();
        } else if (!passing && !nextPass) {
          again(LIGHT_RESUME_MS);
        }
      };
      const sight = new IntersectionObserver(([entry]) => {
        inView = entry?.isIntersecting ?? true;
        wake();
      });
      sight.observe(cardEl);
      document.addEventListener("visibilitychange", wake);
      const onCover = (e: Event) => {
        const next = (e as CustomEvent<number>).detail >= 0.999;
        if (next === covered) return;
        covered = next;
        wake();
      };
      window.addEventListener(PROGRESS_EVENT, onCover);
      // A light is set up for the layout it started in: if that changes,
      // it's let go and set up afresh when it next comes round, straight
      // after the resizing if it was mid-pass.
      const onResize = () => {
        if (!flareCanvas) return;
        const mid = passing;
        endLight();
        if (mid) again(LIGHT_RESUME_MS);
      };
      window.addEventListener("resize", onResize);

      /* ---- The arrival: out of the dark, the name tracking in ---- */
      const enter = () => {
        cardEl.dataset.entered = "";
        if (reduce) return null;
        const quick = introPlayed;
        const rise = (y: number) => ({ y, opacity: 0, filter: "blur(6px)" });
        const risen = (duration: number, extra: gsap.TweenVars = {}) => ({
          y: 0,
          opacity: 1,
          filter: "blur(0px)",
          duration,
          ease: "expo.out",
          clearProps: "transform,opacity,filter",
          ...extra,
        });
        const tl = gsap.timeline({
          onComplete: () => {
            introPlayed = true;
          },
        });
        if (quick) {
          return tl
            .fromTo(q("[data-enter]"), rise(10), risen(0.9, { stagger: 0.05 }), 0)
            .fromTo(letters, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: "power2.out", clearProps: "opacity" }, 0)
            .call(firstLight, [], 0.6);
        }
        // The role decodes in from nothing.
        roleText.forEach((el) => (el.textContent = ""));
        // The letters start spread out from the name's middle and close in.
        const box = nameEl?.getBoundingClientRect();
        const middle = box ? box.left + box.width / 2 : 0;
        const spread = letters.map((letter) => {
          const r = letter.getBoundingClientRect();
          return (r.left + r.width / 2 - middle) * SPREAD;
        });
        return tl
          .fromTo(
            letters,
            { x: (i: number) => spread[i] ?? 0, opacity: 0, filter: "blur(10px)" },
            {
              x: 0,
              opacity: 1,
              filter: "blur(0px)",
              duration: 2.4,
              ease: "expo.out",
              stagger: { each: 0.035, from: "center" },
              clearProps: "transform,opacity,filter",
            },
            0.25,
          )
          .fromTo(q('[data-enter="role"]'), { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "power1.out", clearProps: "opacity" }, 0.95)
          .to(
            roleText,
            {
              duration: 1.2,
              ease: "none",
              scrambleText: { text: site.roles[0], chars: SCRAMBLE_CHARS, speed: 0.6, revealDelay: 0.25 },
            },
            0.95,
          )
          .fromTo(q('[data-enter="tagline"]'), rise(14), risen(1.3), 1.15)
          .fromTo(q('[data-enter="action"]'), rise(12), risen(1.1, { stagger: 0.08 }), 1.4)
          .fromTo(q('[data-enter="foot"]'), rise(8), risen(1.2, { stagger: 0.1 }), 1.7)
          // When the letters have closed in and come clear
          .call(firstLight, [], 2.85);
      };

      // Hold everything until the boot screen opens (or start now if it isn't playing).
      const cancelReveal = onBootReveal(
        contextSafe(() => {
          sky.current?.ignite(introPlayed);
          enter();
          if (cycle) gsap.delayedCall(introPlayed ? 2 : 3.2, () => cycle?.play());
        }),
      );

      return () => {
        gone = true;
        window.clearTimeout(nextPass);
        endLight();
        sight.disconnect();
        document.removeEventListener("visibilitychange", wake);
        window.removeEventListener(PROGRESS_EVENT, onCover);
        window.removeEventListener("resize", onResize);
        cancelReveal();
        landed.disconnect();
        window.removeEventListener("pointermove", onPointer);
        window.removeEventListener("pointerout", onOut);
        window.removeEventListener("blur", recentre);
        cardEl.removeEventListener("pointermove", onLensMove);
        cardEl.removeEventListener("pointerleave", onLeave);
        cycle?.kill();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} className={s.hero} aria-labelledby="hero-title">
      <div ref={card} className={s.card} data-pointer="lens">
        <Singularity ref={sky} />
        <div className={s.veil} aria-hidden="true" />

        <div className={s.copy}>
          <h1 id="hero-title" className={s.name} data-name>
            <span className="visually-hidden">{site.name}</span>
            <span aria-hidden="true">
              {Array.from(NAME).map((ch, i) => (
                <span key={i} className={s.char} data-char>
                  {ch === " " ? " " : ch}
                </span>
              ))}
            </span>
          </h1>

          <p className={s.role} data-enter="role">
            <span className="visually-hidden">{site.roles.join(", ")}</span>
            <span data-role-text aria-hidden="true">
              {site.roles[0]}
            </span>
          </p>

          <p className={s.tagline} data-enter="tagline">
            <span className="visually-hidden">{TAGLINE}</span>
            <span aria-hidden="true">
              {TAGLINE_WORDS.map((word, i) => (
                <Fragment key={i}>
                  {i > 0 && " "}
                  <span className={s.word}>
                    {word === site.taglineFlip[0] ? (
                      <FlipWord words={site.taglineFlip} every={6000} delay={15000} />
                    ) : (
                      word
                    )}
                  </span>
                </Fragment>
              ))}
            </span>
          </p>

          <div className={s.actions} data-lens-avoid="56 64 56 64">
            <AnimateIcon asChild animateOnHover="default-loop">
              <SmartLink href="/work" className={cx("btn btn-primary", s.cta)} data-enter="action" data-pointer="highlight">
                <Layers size={17} strokeWidth={1.9} />
                View Portfolio
              </SmartLink>
            </AnimateIcon>
            <AnimateIcon asChild animateOnHover>
              <SmartLink href="/contact" className={cx("btn glass", s.cta, s.secondary)} data-enter="action" data-pointer="highlight">
                <MessageCircle size={17} strokeWidth={1.9} />
                Write to me
              </SmartLink>
            </AnimateIcon>
          </div>
        </div>

        <div className={s.foot}>
          <div data-enter="foot">
            <HeroAvatars />
          </div>
        </div>
      </div>
    </section>
  );
}
