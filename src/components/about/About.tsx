"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import Image from "next/image";
import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown } from "@/components/animate-ui/icons/chevron-down";
import { portrait } from "@/content/portrait";
import type { PublishedAbout } from "@/lib/portfolio-content";
import { site } from "@/content/site";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { formatTime, useNow } from "@/lib/hooks";
import { ensureSmoother, prefersReducedMotion } from "@/lib/smoother";
import { FormattedText } from "../system/FormattedText";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import { AboutSummary, type BackgroundTab } from "./AboutSummary";
import s from "./About.module.css";

const profileLinks = [
  { key: "linkedin", name: "LinkedIn", icon: "linkedin" },
  { key: "github", name: "GitHub", icon: "github" },
  { key: "instagram", name: "Instagram", icon: "instagram" },
  { key: "discord", name: "Discord", icon: "discord" },
  { key: "gmail", name: "Email", icon: "gmail" },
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
        <div className={s.photo}>
          <Image className={s.subject} src={portrait.src} width={portrait.width} height={portrait.height}
            sizes="(max-width: 760px) 90vw, 50vw" alt={`Studio portrait of ${site.name}`} preload />
        </div>
        <div className={s.drawing} aria-hidden="true">
          <div className={`${s.subject} ${s.lines}`} style={{ "--lines": `url(${portrait.lines})` } as CSSProperties} />
        </div>
        <div className={s.divider} aria-hidden="true">
          <span><Icon name="chevronRight" size={13} /><Icon name="chevronRight" size={13} /></span>
        </div>
        <span id="portrait-comparison-hint" className={s.dragHint} data-side={split > 50 ? "left" : "right"}>
          Drag icon
        </span>
        <input className={s.scrubber} data-resize="e" type="range" min="0" max="100" value={split}
          aria-label="Portrait comparison" aria-describedby="portrait-comparison-hint" aria-valuetext={`${split}% line study`}
          onChange={(event) => setSplit(event.currentTarget.valueAsNumber)} />
      </div>
    </figure>
  );
}

export function About({ content }: { content: PublishedAbout }) {
  const profiles = profileLinks.map(({ key, name, icon }) => ({
    name, icon,
    href: key === "gmail" ? (content.email ? `mailto:${content.email}` : "") : content.socials[key].url,
    username: content.socials[key].username || (key === "gmail" ? content.email : name),
    avatar: content.files[key] ? `/media/${key}` : site.profileTooltips[key].avatar,
    uploaded: Boolean(content.files[key]),
    isEmail: key === "gmail",
  }));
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
            <p className={s.role}><FormattedText text={content.about.role} /></p>
            <p className={s.bio}><FormattedText text={content.about.statement} /></p>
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
              {profiles.map(({ name, href, icon, username, avatar, uploaded, isEmail }) => href && (
                <a
                  key={name}
                  className={s.profileLink}
                  href={href}
                  target={isEmail ? undefined : "_blank"}
                  rel={isEmail ? undefined : "noreferrer"}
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
                        unoptimized={uploaded}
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
        <AboutSummary content={content} activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </div>
  );
}
