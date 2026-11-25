"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import Image from "next/image";
import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown } from "@/components/animate-ui/icons/chevron-down";
import { portrait } from "@/content/portrait";
import { site } from "@/content/site";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { formatTime, useNow } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { AboutSummary, type BackgroundTab } from "./AboutSummary";
import s from "./About.module.css";

const profiles = [
  { name: "LinkedIn", href: site.linkedin, icon: "linkedin", ...site.profileTooltips.linkedin },
  { name: "GitHub", href: site.profiles.github, icon: "github", ...site.profileTooltips.github },
  { name: "Instagram", href: site.profiles.instagram, icon: "instagram", ...site.profileTooltips.instagram },
  { name: "Discord", href: site.profiles.discord, icon: "discord", ...site.profileTooltips.discord },
  { name: "Gmail", href: site.email && `mailto:${site.email}`, icon: "gmail", ...site.profileTooltips.gmail },
] as const;

function tiltTooltip(event: ReactPointerEvent<HTMLAnchorElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const normalized = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)));
  event.currentTarget.style.setProperty("--tilt", normalized.toFixed(3));
}

function resetTooltipTilt(event: ReactPointerEvent<HTMLAnchorElement>) {
  event.currentTarget.style.setProperty("--tilt", "0");
}

function LocalTime() {
  const now = useNow();
  return <span>{now ? formatTime(now, site.timeZone) : "UTC+8"}</span>;
}

const PORTRAIT_DEPTH = { x: 14, y: 9, scrollY: 28 };

function PortraitStudy() {
  const [split, setSplit] = useState(41);
  const figureRef = useRef<HTMLElement>(null);
  const artRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      ensureSmoother();
      const art = artRef.current;
      const figure = figureRef.current;
      if (!art || !figure || prefersReducedMotion()) return;

      const depth = { x: 0, y: 0 };
      const applyPointer = () => {
        art.style.setProperty("--px", `${(depth.x * PORTRAIT_DEPTH.x).toFixed(2)}px`);
        art.style.setProperty("--py", `${(depth.y * PORTRAIT_DEPTH.y).toFixed(2)}px`);
      };

      const dx = gsap.quickTo(depth, "x", {
        duration: 1.2,
        ease: "power3.out",
        onUpdate: applyPointer,
      });
      const dy = gsap.quickTo(depth, "y", {
        duration: 1.2,
        ease: "power3.out",
        onUpdate: applyPointer,
      });

      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        dx((e.clientX / window.innerWidth) * 2 - 1);
        dy((e.clientY / window.innerHeight) * 2 - 1);
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      const hero = figure.closest("header") ?? figure;
      ScrollTrigger.create({
        trigger: hero,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          art.style.setProperty("--sy", `${(self.progress * PORTRAIT_DEPTH.scrollY).toFixed(2)}px`);
        },
      });

      return () => {
        window.removeEventListener("pointermove", onPointerMove);
      };
    },
    { scope: figureRef },
  );

  return (
    <figure ref={figureRef} className={s.figure} style={{ "--split": `${split}%` } as CSSProperties}>
      <div ref={artRef} className={s.art}>
        <Image className={s.subject} src={portrait.src} width={portrait.width} height={portrait.height}
          sizes="(max-width: 760px) 90vw, 44vw" alt={`Studio portrait of ${site.name}`} preload />
        <div className={s.drawing} aria-hidden="true">
          <Image className={s.subject} src={portrait.lines} width={portrait.width} height={portrait.height}
            sizes="(max-width: 760px) 90vw, 44vw" alt="" loading="eager" />
        </div>
        <div className={s.divider} aria-hidden="true">
          <span><Icon name="chevronRight" size={13} /><Icon name="chevronRight" size={13} /></span>
        </div>
        <span id="portrait-comparison-hint" className={s.dragHint} data-side={split > 50 ? "left" : "right"}>
          Drag to compare
        </span>
        <input className={s.scrubber} data-resize="e" type="range" min="0" max="100" value={split}
          aria-label="Portrait comparison" aria-describedby="portrait-comparison-hint" aria-valuetext={`${split}% line study`}
          onChange={(event) => setSplit(event.currentTarget.valueAsNumber)} />
      </div>
    </figure>
  );
}

export function About() {
  const [activeTab, setActiveTab] = useState<BackgroundTab>("Profile");
  const lastSpace = site.name.lastIndexOf(" ");

  return (
    <div className={s.page}>
      <header className={s.hero} aria-labelledby="about-title">
        <div className={s.heroInner}>
          <div className={s.intro}>
            <h1 id="about-title">
              {site.name.slice(0, lastSpace)}{" "}
              <strong>{site.name.slice(lastSpace + 1)}</strong>
            </h1>
            <p className={s.role}>{site.role}</p>
            <p className={s.bio}>{site.statement}</p>
            <div className={s.actions}>
              <AnimateIcon asChild animateOnHover>
                <SmartLink href="#profile" className="btn btn-primary" onClick={() => setActiveTab("Profile")}>
                  Get Started <ChevronDown size={16} strokeWidth={2} />
                </SmartLink>
              </AnimateIcon>
              <SmartLink href="/work" className="btn btn-secondary">View my works</SmartLink>
            </div>
          </div>
          <PortraitStudy />
          <div className={s.readouts}>
            <p className={s.location}>
              <Icon name="pin" size={16} /> {site.city}, {site.country}
              <span className={s.clock} aria-label="Manila local time"><LocalTime /></span>
            </p>
            <div className={s.profiles}>
              {profiles.map(({ name, href, icon, username, avatar }) => href && (
                <a
                  key={name}
                  className={s.profileLink}
                  href={href}
                  target={name === "Gmail" ? undefined : "_blank"}
                  rel={name === "Gmail" ? undefined : "noreferrer"}
                  aria-label={`${name} (${username})`}
                  onPointerMove={tiltTooltip}
                  onPointerLeave={resetTooltipTilt}
                >
                  <Icon name={icon} size={16} />
                  <span className={s.profileLabel}>{name}</span>
                  <span className={s.profileTooltip} aria-hidden="true">
                    <span className={s.tooltipAvatar}>
                      <Image
                        className={s.tooltipAvatarImg}
                        src={avatar}
                        alt=""
                        width={72}
                        height={72}
                      />
                    </span>
                    <span className={s.tooltipMeta}>
                      <strong className={s.tooltipUsername}>{username}</strong>
                      <span className={s.tooltipPlatform}>{name}</span>
                    </span>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className={s.content} id="story">
        <AboutSummary activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </div>
  );
}
