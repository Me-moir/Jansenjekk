"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { PATH_PIN } from "./HomePath";
import s from "./PageBeam.module.css";

/**
 * A light down the left margin of Home, from chapter 02 (where the story
 * begins, after the hero and the principle) to the footer's line, keeping pace with
 * the reader: the way read so far faintly lit, and at its head (always at
 * the middle of the screen) a short prism hairline ending in a point of
 * light. Through the story it runs along the left of the page's two long
 * rules (./StoryRails).
 */
export function PageBeam() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      const page = el?.parentElement;
      const story = page?.querySelector<HTMLElement>("[data-story]");
      const trail = el?.querySelector<HTMLElement>("[data-trail]");
      const head = el?.querySelector<HTMLElement>("[data-head]");
      if (!el || !page || !story || !trail || !head) return;
      ensureSmoother();
      const dot = head.querySelector<HTMLElement>("[data-dot]");
      const prism = head.querySelector<HTMLElement>("[data-prism]");
      const rings = Array.from(head.querySelectorAll<HTMLElement>("[data-ring]"));
      let lit = false;
      let animations: Animation[] = [];
      const ripple = () => {
        if (prefersReducedMotion()) return;
        animations.forEach((animation) => animation.cancel());
        const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
        animations = [
          ...(dot
            ? [dot.animate([{ transform: "scale(0.2)" }, { transform: "scale(1.8)", offset: 0.35 }, { transform: "scale(1)" }], { duration: 700, easing })]
            : []),
          ...rings.map((ring, i) =>
            ring.animate(
              [
                { transform: "scale(0.06)", opacity: 0.8 },
                { transform: `scale(${i ? 1 : 0.62})`, opacity: 0 },
              ],
              { duration: i ? 1600 : 1100, delay: i * 180, easing },
            ),
          ),
        ];
      };
      // The light trails the scroll, like a beam on a spring: its head eases
      // after the reader, and the prism behind it follows slower still, so
      // it draws out long on a quick scroll and gathers back as it settles.
      const reduce = prefersReducedMotion();
      const at = { head: 0, tail: 0 };
      const render = () => {
        const stretch = Math.max(0, at.head - at.tail);
        trail.style.transform = `scaleY(${(height ? at.head / height : 0).toFixed(5)})`;
        head.style.transform = `translate3d(0, ${at.head.toFixed(1)}px, 0)`;
        if (prism) prism.style.transform = `scaleY(${(1 + Math.min(stretch, 420) / 140).toFixed(4)})`;
      };
      const toHead = gsap.quickTo(at, "head", { duration: reduce ? 0 : 2.2, ease: "power3.out", onUpdate: render });
      const toTail = gsap.quickTo(at, "tail", { duration: reduce ? 0 : 3.8, ease: "power3.out", onUpdate: render });
      // It runs from the top of the story to the footer's line, and stops.
      let height = 0;
      let held: { head: number; tail: number } | null = null;
      const footer = page.querySelector<HTMLElement>("footer");
      const place = () => {
        const top = story.offsetTop;
        const end = footer ? footer.offsetTop : top + story.offsetHeight;
        height = Math.max(0, end - top);
        el.style.top = `${top}px`;
        el.style.bottom = "auto";
        el.style.height = `${height}px`;
      };
      place();
      const follow = ScrollTrigger.create({
        trigger: story,
        start: "top center",
        ...(footer ? { endTrigger: footer, end: "top center" } : { end: "bottom center" }),
        // Measured after every pin on the page has added its length.
        refreshPriority: -1,
        onRefresh: place,
        onUpdate: (self) => {
          const y = self.progress * height;
          // While chapter 06 holds the page and slides its road across, the
          // beam holds too: it keeps where it stood on screen as the pin
          // took hold (lag, stretch and all) and moves only with the pin,
          // then eases on again once the road lets go.
          const pin = ScrollTrigger.getById(PATH_PIN);
          const scroll = self.scroll();
          if (pin && scroll >= pin.start && scroll <= pin.end) {
            if (!held) held = { head: at.head - y, tail: at.tail - y };
            toHead(y + held.head, y + held.head);
            toTail(y + held.tail, y + held.tail);
          } else {
            held = null;
            toHead(y);
            toTail(y);
          }
          // Once it reaches the footer it rests there, lit.
          const on = self.progress > 0;
          if (on === lit) return;
          lit = on;
          if (on) {
            el.dataset.on = "";
            // Lit on the way down, the beacon pops and sends out a ripple.
            if (self.direction > 0) ripple();
          } else delete el.dataset.on;
        },
      });
      return () => {
        follow.kill();
        animations.forEach((animation) => animation.cancel());
        gsap.killTweensOf(at);
      };
    },
    { scope: root },
  );

  return (
    <div ref={root} className={s.beam} aria-hidden="true">
      <span className={s.trail} data-trail />
      <span className={s.head} data-head>
        <span className={s.prism} data-prism />
        <span className={s.dot} data-dot />
        <span className={s.ring} data-ring />
        <span className={s.ring} data-ring />
      </span>
    </div>
  );
}
