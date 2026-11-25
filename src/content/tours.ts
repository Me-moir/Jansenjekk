import type { ProjectSlug } from "./projects";

/**
 * The guided tours the Work browser plays on its own. An autopilot cursor
 * works through each project's captured pages: it scrolls, points, opens
 * links and types addresses, while the caption says what's on screen. Once a
 * project's tour ends it moves to the next tab, and after the last it starts
 * again.
 *
 * Steps find links by where they go and what they say (the capture records
 * both), so the same tour plays on the desktop and phone layouts. A step
 * whose link a layout doesn't have is skipped there. Pointing and hovering
 * are skipped on the phone layout, where a finger only taps and swipes.
 *
 * Captions describe what's on screen and stay within what projects.ts says
 * about each project.
 *
 * On the live site, once a tour ends the autopilot explores on its own
 * (`explore`): it follows a few links it hasn't opened yet, reads each page,
 * then types its way back to the start. Its caption then only names the link
 * it opened, in the site's own words.
 */

/** A link on a captured page, found by where it goes and what it says. */
export type LinkMatch = {
  href: string;
  /** The start of the link's text, ignoring case. */
  label?: string;
  /** Match the whole text instead of its start. */
  exact?: boolean;
};

/** A spot on the desktop capture, in page pixels. */
export type PagePoint = { x: number; y: number };

export type TourStep =
  /** Hold still (the pointer drifts a little). */
  | { do: "wait"; ms: number }
  /** Move the pointer to a spot or a link without pressing anything. */
  | { do: "point"; at: PagePoint | LinkMatch }
  /** Rest on a link so it lights up and its address shows in the status bar. */
  | { do: "hover"; link: LinkMatch }
  /** Scroll to a fraction of the page (0 is the top, 1 the bottom) or bring a link into view. */
  | { do: "scroll"; to: number | LinkMatch; ms?: number }
  /** Bring a link into view and click it. */
  | { do: "open"; link: LinkMatch }
  /** Go to another captured page by typing it into the address bar. */
  | { do: "type"; path: string };

export type TourBeat = {
  /** The captured page the beat plays on. */
  page: string;
  /** What the caption says while it plays. */
  caption: string;
  steps: TourStep[];
};

/** Where the autopilot may wander once a tour ends. Paths match themselves and everything under them. */
export type ExploreRules = {
  /** How many links to follow before starting the tour again. */
  hops: number;
  /** Stay under this path. */
  within?: string;
  /** Never open these. */
  avoid?: string[];
};

/** Legal pages say nothing about the work. */
const LEGAL = ["/privacy", "/terms", "/cookies"];

export const explore: Record<ProjectSlug, ExploreRules> = {
  // The demo is its own project; sign-in and the workspaces are never framed anyway.
  ranktrack: { hops: 3, avoid: [...LEGAL, "/portal"] },
  "prestige-portal": { hops: 3, within: "/portal/demo", avoid: ["/portal/demo/signin"] },
  comelec: { hops: 3, avoid: [...LEGAL, "/fallback-test"] },
  "notus-regalia": { hops: 3, avoid: [...LEGAL, "/legal", "/status"] },
};

export const tours: Record<ProjectSlug, TourBeat[]> = {
  ranktrack: [
    {
      page: "/",
      caption: "Where the University of Santo Tomas stands in eight global rankings.",
      steps: [
        { do: "wait", ms: 600 },
        { do: "point", at: { x: 260, y: 668 } },
        { do: "wait", ms: 1300 },
        { do: "scroll", to: { href: "/rankings", label: "Where UST stands" } },
        { do: "hover", link: { href: "/knowledge-base", label: "How the rankings work" } },
        { do: "wait", ms: 500 },
        { do: "open", link: { href: "/rankings", label: "Where UST stands" } },
      ],
    },
    {
      page: "/rankings",
      caption: "Every result reads exactly as published, beside the edition before it.",
      steps: [
        { do: "wait", ms: 700 },
        { do: "scroll", to: 0.13, ms: 1500 },
        { do: "point", at: { x: 740, y: 1160 } },
        { do: "wait", ms: 1400 },
        { do: "scroll", to: { href: "/rankings/qs-wur", label: "QS World University Rankings" } },
        { do: "open", link: { href: "/rankings/qs-wur", label: "QS World University Rankings" } },
      ],
    },
    {
      page: "/rankings/qs-wur",
      caption: "Each ranking has its own page: the result, what it measures and its method.",
      steps: [
        { do: "wait", ms: 800 },
        { do: "point", at: { x: 300, y: 380 } },
        { do: "wait", ms: 900 },
        { do: "scroll", to: 0.3, ms: 1900 },
        { do: "wait", ms: 900 },
        { do: "scroll", to: { href: "/knowledge-base", label: "Every ranking" } },
        { do: "open", link: { href: "/knowledge-base", label: "Every ranking" } },
      ],
    },
    {
      page: "/knowledge-base",
      caption: "A knowledge base of ranking terms, methods, evidence standards and templates.",
      steps: [
        { do: "wait", ms: 700 },
        { do: "hover", link: { href: "/knowledge-base", label: "Dictionary", exact: true } },
        { do: "hover", link: { href: "/knowledge-base", label: "Methods", exact: true } },
        { do: "hover", link: { href: "/knowledge-base", label: "Evidence standards", exact: true } },
        { do: "hover", link: { href: "/knowledge-base", label: "Templates", exact: true } },
        { do: "wait", ms: 400 },
        { do: "scroll", to: 0.16, ms: 2000 },
        { do: "wait", ms: 1600 },
      ],
    },
  ],

  "prestige-portal": [
    {
      // Live only: the demo's sign-in has no capture, and signing in just opens the demo.
      page: "/portal/demo/signin",
      caption: "Colleges and offices sign in with their University account.",
      steps: [
        { do: "wait", ms: 1400 },
        { do: "hover", link: { href: "/portal/demo", label: "Sign in via Institution Account" } },
        { do: "wait", ms: 900 },
        { do: "open", link: { href: "/portal/demo", label: "Sign in via Institution Account" } },
      ],
    },
    {
      page: "/portal/demo",
      caption: "A coordinator's dashboard opens on the next ranking deadline.",
      steps: [
        { do: "wait", ms: 700 },
        { do: "hover", link: { href: "/portal/demo/submit", label: "Next deadline" } },
        { do: "wait", ms: 1200 },
        { do: "point", at: { x: 940, y: 560 } },
        { do: "wait", ms: 1000 },
      ],
    },
    {
      page: "/portal/demo",
      caption: "Then the unit's readiness and its open actions, each with a status.",
      steps: [
        { do: "scroll", to: { href: "/portal/demo/submit", label: "Graduate employment" }, ms: 2000 },
        { do: "hover", link: { href: "/portal/demo/submit", label: "Graduate employment" } },
        { do: "wait", ms: 500 },
        { do: "hover", link: { href: "/portal/demo/submit", label: "Collect outcome" } },
        { do: "wait", ms: 500 },
        { do: "scroll", to: 0, ms: 1600 },
        { do: "open", link: { href: "/portal/demo/submit", label: "Submit evidence", exact: true } },
      ],
    },
    {
      page: "/portal/demo/submit",
      caption: "Units send evidence here, then follow it through review, revision and validation.",
      steps: [
        { do: "wait", ms: 800 },
        { do: "point", at: { x: 760, y: 400 } },
        { do: "wait", ms: 1600 },
        { do: "type", path: "/portal/demo/office" },
      ],
    },
    {
      page: "/portal/demo/office",
      caption: "The Office sees how ready the University is for every ranking, against its goal.",
      steps: [
        { do: "wait", ms: 700 },
        { do: "point", at: { x: 1010, y: 480 } },
        { do: "wait", ms: 1200 },
        { do: "scroll", to: 0.62, ms: 2100 },
        { do: "point", at: { x: 760, y: 1500 } },
        { do: "wait", ms: 1100 },
        { do: "scroll", to: 0, ms: 1700 },
        { do: "open", link: { href: "/portal/demo/unit-submissions", label: "Review submissions" } },
      ],
    },
    {
      page: "/portal/demo/unit-submissions",
      caption: "A review queue: every unit's submissions, and the rankings each one counts toward.",
      steps: [
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 720, y: 520 } },
        { do: "wait", ms: 800 },
        { do: "scroll", to: 0.45, ms: 2000 },
        { do: "wait", ms: 1500 },
      ],
    },
  ],

  comelec: [
    {
      page: "/",
      caption: "What's open for filing, and until when, sits on the first screen.",
      steps: [
        { do: "wait", ms: 700 },
        { do: "point", at: { x: 470, y: 786 } },
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 760, y: 786 } },
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 1040, y: 786 } },
        { do: "wait", ms: 700 },
        { do: "open", link: { href: "/news", label: "Latest from the commission" } },
      ],
    },
    {
      page: "/news",
      caption: "Election news from the commission, newest first.",
      steps: [
        { do: "wait", ms: 800 },
        { do: "point", at: { x: 430, y: 560 } },
        { do: "wait", ms: 900 },
        { do: "scroll", to: 0.42, ms: 1900 },
        { do: "wait", ms: 700 },
        { do: "scroll", to: { href: "/explainer", label: "Election Explainer" } },
        { do: "open", link: { href: "/explainer", label: "Election Explainer" } },
      ],
    },
    {
      page: "/explainer",
      caption: "Plain-language guides, so a first-time voter understands the process.",
      steps: [
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 420, y: 360 } },
        { do: "wait", ms: 900 },
        { do: "scroll", to: 0.5, ms: 1800 },
        { do: "wait", ms: 700 },
        { do: "scroll", to: { href: "/about", label: "Central Comelec" } },
        { do: "open", link: { href: "/about", label: "Central Comelec" } },
      ],
    },
    {
      page: "/about",
      caption: "The commission's mandate, and how to reach its office.",
      steps: [
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 420, y: 540 } },
        { do: "wait", ms: 1000 },
        { do: "scroll", to: 0.42, ms: 2000 },
        { do: "wait", ms: 1600 },
      ],
    },
  ],

  "notus-regalia": [
    {
      page: "/",
      caption: "The home page puts the company, and the sectors it serves, up front.",
      steps: [
        { do: "wait", ms: 700 },
        { do: "point", at: { x: 320, y: 470 } },
        { do: "wait", ms: 1200 },
        { do: "scroll", to: 0.22, ms: 2200 },
        { do: "point", at: { x: 690, y: 1960 } },
        { do: "wait", ms: 1300 },
      ],
    },
    {
      page: "/",
      caption: "Recent releases lead into Information Central.",
      steps: [
        { do: "scroll", to: { href: "/information", label: "Explore more in Information Central" }, ms: 2200 },
        { do: "open", link: { href: "/information", label: "Explore more in Information Central" } },
      ],
    },
    {
      page: "/information",
      caption: "Information Central: releases, announcements and resources in one place.",
      steps: [
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 420, y: 420 } },
        { do: "wait", ms: 900 },
        { do: "scroll", to: 0.38, ms: 2000 },
        { do: "wait", ms: 700 },
        { do: "scroll", to: { href: "/company/about", label: "About Us", exact: true } },
        { do: "open", link: { href: "/company/about", label: "About Us", exact: true } },
      ],
    },
    {
      page: "/company/about",
      caption: "Company pages cover the organization, its direction and its leadership.",
      steps: [
        { do: "wait", ms: 900 },
        { do: "point", at: { x: 400, y: 440 } },
        { do: "wait", ms: 900 },
        { do: "scroll", to: 0.35, ms: 2100 },
        { do: "wait", ms: 1600 },
      ],
    },
  ],
};
