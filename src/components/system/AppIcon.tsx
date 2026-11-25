import type { CSSProperties, ReactNode } from "react";
import type { ProjectSlug } from "@/content/projects";
import { Icon, type IconName } from "./Icon";
import s from "./AppIcon.module.css";

export type AppName = "work" | "about" | "contact" | "linkedin";

/* Project icons echo the visual identity of each site. */
const GOLD = "#f3c04f";
const projectIcons: Record<ProjectSlug, { bg: string; glyph: ReactNode }> = {
  comelec: {
    bg: "radial-gradient(120% 120% at 18% 92%, #1d2647 0%, #090b16 62%)",
    glyph: (
      <>
        <path d="M27 33L50 10" stroke={GOLD} strokeWidth="3.2" strokeLinecap="round" opacity=".95" />
        <path d="M29.5 35.5L52 15" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" opacity=".5" />
        <path d="M24.5 30.5L45 8" stroke={GOLD} strokeWidth="1.4" strokeLinecap="round" opacity=".42" />
        <circle cx="25.5" cy="34.5" r="5" fill="#fff4cf" />
        <circle cx="25.5" cy="34.5" r="8.5" fill={GOLD} opacity=".22" />
        <path
          d="M14 27.5v-4h4M33 23.5h4v4M37 41.5v4h-4M18 45.5h-4v-4"
          fill="none"
          stroke="#e8e9f2"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity=".8"
        />
      </>
    ),
  },
  ranktrack: {
    bg: "radial-gradient(110% 110% at 50% 100%, #2a2214 0%, #070706 64%)",
    glyph: (
      <>
        <path d="M17 47V30a13 13 0 0 1 26 0v17" fill="none" stroke={GOLD} strokeWidth="2.6" />
        <path d="M22.5 47V31a7.5 7.5 0 0 1 15 0v16" fill="#9cc6e8" opacity=".9" />
        <path d="M22.5 47V31a7.5 7.5 0 0 1 15 0v16" fill="none" stroke={GOLD} strokeWidth="1.4" opacity=".8" />
        <path d="M12 47.5h36" stroke={GOLD} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M30 9v6M27 12h6" stroke={GOLD} strokeWidth="2" strokeLinecap="round" />
      </>
    ),
  },
  "prestige-portal": {
    bg: "radial-gradient(110% 110% at 50% 0%, #3a2d12 0%, #0a0906 66%)",
    glyph: (
      <>
        <path d="M21 27v-4a9 9 0 0 1 18 0v4" fill="none" stroke={GOLD} strokeWidth="2.8" strokeLinecap="round" />
        <rect x="15" y="27" width="30" height="21" rx="5" fill={GOLD} opacity=".95" />
        <circle cx="30" cy="35.5" r="3" fill="#0a0906" />
        <path d="M30 37.5v5" stroke="#0a0906" strokeWidth="2.6" strokeLinecap="round" />
      </>
    ),
  },
  "notus-regalia": {
    bg: "linear-gradient(155deg, #303236, #111214 75%)",
    glyph: (
      <path
        d="M12 40V20l13 20V20m8 20V20h7a5 5 0 0 1 0 10h-7m7 0 7 10"
        fill="none"
        stroke="#f3f4f6"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
    ),
  },
};

/* Site sections as apps: Work leads in the theme accent, the rest are
   graphite instrument tiles. */
const appIcons: Record<AppName, { bg: string; ink: string; icon: IconName }> = {
  work: {
    bg: "linear-gradient(160deg, color-mix(in oklab, var(--accent) 72%, #fff) 0%, var(--accent) 70%)",
    ink: "var(--on-accent)",
    icon: "windows",
  },
  about: { bg: "linear-gradient(165deg, #43464e 0%, #17181c 100%)", ink: "var(--tile-ink)", icon: "user" },
  contact: { bg: "linear-gradient(165deg, #43464e 0%, #17181c 100%)", ink: "var(--tile-ink)", icon: "bubble" },
  linkedin: { bg: "linear-gradient(165deg, #2a8ae6 0%, #0a66c2 100%)", ink: "#ffffff", icon: "linkedin" },
};

export function AppIcon({
  slug,
  app,
  size = 56,
  className,
}: {
  slug?: ProjectSlug;
  app?: AppName;
  size?: number;
  className?: string;
}) {
  if (app) {
    const icon = appIcons[app];
    return (
      <span
        className={`${s.icon} ${s.app} ${className ?? ""}`}
        style={{ "--size": `${size}px`, background: icon.bg, color: icon.ink } as CSSProperties}
        aria-hidden="true"
      >
        <Icon name={icon.icon} size={Math.round(size * 0.52)} strokeWidth={1.7} />
      </span>
    );
  }
  const icon = projectIcons[slug ?? "comelec"];
  return (
    <span
      className={`${s.icon} ${className ?? ""}`}
      style={{ "--size": `${size}px`, background: icon.bg } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 60 60" width="100%" height="100%">
        {icon.glyph}
      </svg>
    </span>
  );
}
