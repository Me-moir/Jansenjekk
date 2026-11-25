/**
 * Projects shown in the Work browser, one tab each.
 *
 * By default each window shows captures of the pages listed in `pages`:
 * real screenshots you can scroll and click through. Refresh them with
 * `npm run capture`.
 *
 * To embed the live site instead, allow this portfolio's origin in the site's
 * `frame-ancestors` directive, then set `embed: true`.
 *
 * Keep this file free of imports: the capture script reads it directly.
 */
export type ProjectSlug = "ranktrack" | "prestige-portal" | "comelec" | "notus-regalia";

export type Frame = { x: number; y: number; w: number; h: number };

/** The long read behind each project, shown at /work/<slug>. */
export type CaseStudy = {
  /** What the name stands for, when it's an acronym. */
  expansion?: string;
  /** Who the client is and what they do. */
  context: string;
  /** What wasn't working, or what didn't exist yet. */
  problem: string;
  /** What the system had to do, in one line. */
  goal: string;
  /** How the work went, in order. */
  approach: { title: string; body: string }[];
  /** Where it stands now. */
  outcome: string;
};

export type Project = {
  slug: ProjectSlug;
  name: string;
  /** Who it was built for. */
  client: string;
  domain: string;
  url: string;
  /** Where the live-site buttons go, when it isn't the site's home page. */
  livePath?: string;
  /** The page an embedded site's Work tab opens on, live, when it isn't the first capture. It needs no capture. */
  liveStart?: string;
  /** Load the live site in an iframe. Only works once the site allows framing. */
  embed?: boolean;
  /** Capture successive scroll positions for a layout driven by scroll animations. */
  captureViewport?: "desktop" | "mobile";
  year: string;
  /** When the work ran, month and year. */
  timeline: string;
  role: string;
  /** A short line under the name on the Work list. */
  tagline: string;
  summary: string;
  contributions: string[];
  stack: string[];
  /** Pages captured for the in-window preview. The first one opens first. */
  pages: { path: string; label: string }[];
  /** Window placement on the desktop, as fractions of the stage. */
  frame: Frame;
  caseStudy: CaseStudy;
};

export const projects: Project[] = [
  {
    slug: "ranktrack",
    name: "UST RankTrack",
    client: "UST Office of QS/THE Rankings, Office of the Rector",
    domain: "rank-track-snowy.vercel.app",
    url: "https://rank-track-snowy.vercel.app",
    embed: true,
    year: "2026",
    timeline: "August 2026 – May 2027",
    role: "Systems analysis, UI/UX architecture and development",
    tagline: "Global rankings, with the evidence behind them",
    summary:
      "A public website for UST's Office of QS/THE Rankings. It shows how the University places in eight global rankings, such as QS and THE, with each result as published, how it changed from the last edition, and the stories and research behind it.",
    contributions: [
      "Result pages for eight global rankings, each with its published band and its history",
      "Stories, research articles and reports that trace each result to the work behind it",
      "A knowledge base of ranking terms, methods, evidence standards and templates",
      "Recognition for the colleges, centres and offices that contribute evidence",
      "Site-wide search across every result, story and term",
    ],
    stack: ["Next.js", "Supabase", "Cloudflare R2", "Vercel"],
    pages: [
      { path: "/", label: "Home" },
      { path: "/rankings", label: "Rankings" },
      { path: "/rankings/qs-wur", label: "QS World University Rankings" },
      { path: "/knowledge-base", label: "Knowledge Base" },
    ],
    frame: { x: 0.375, y: 0.075, w: 0.605, h: 0.9 },
    caseStudy: {
      context:
        "The University of Santo Tomas takes part in eight global rankings: the QS World University Rankings, QS Sustainability, QS by Subject, the THE World University Rankings, THE Impact Ratings, THE by Subject, UI GreenMetric and WURI. The Office of QS/THE Rankings, under the Office of the Rector, follows every one of them.",
      problem:
        "Each ranking publishes on its own schedule and in its own format, some as an exact rank and some as a band, while the work that earns each result happens in colleges, centres and offices across the University. There was no single place to see where UST stands, how that has changed, and why.",
      goal: "One portal where every result reads exactly as published, sits beside its history, and leads to the work behind it.",
      approach: [
        {
          title: "Map the system",
          body: "I started from the data rather than the screens: the eight rankings, how each one publishes, which editions to compare, and which offices supply evidence for which indicator.",
        },
        {
          title: "Structure it",
          body: "That map became the information architecture. Rankings holds the results, Publications the stories and reports behind them, the Knowledge Base the terms, methods and evidence standards, and Recognition the contributors.",
        },
        {
          title: "Design for trust",
          body: "Every figure is the rank or band the ranking body published, shown next to the previous edition so a change is never overstated. The look borrows from the University itself: the arch of the Main Building, gold on night, serif headlines.",
        },
        {
          title: "Build and ship",
          body: "Next.js on Vercel, with content and contributor accounts in Supabase and media on Cloudflare R2, plus search across every result, story and term.",
        },
      ],
      outcome:
        "The portal is live for the Office of QS/THE Rankings. Each of the eight rankings has its own page with the published result, its history and the evidence behind it, and the stories trace those results back to the people and projects that earned them.",
    },
  },
  {
    slug: "prestige-portal",
    name: "PRESTIGE Portal",
    client: "UST Office of QS/THE Rankings, Office of the Rector",
    domain: "rank-track-snowy.vercel.app",
    url: "https://rank-track-snowy.vercel.app",
    embed: true,
    livePath: "/portal/demo",
    liveStart: "/portal/demo/signin",
    year: "2026",
    timeline: "August 2026 – May 2027",
    role: "Systems analysis, UI/UX architecture and development",
    tagline: "Where the evidence behind each ranking comes in",
    summary:
      "The private workspace behind UST RankTrack. Colleges and offices upload the evidence each ranking asks for before its deadline, and the Office of QS/THE Rankings reviews it, sends it back with feedback or approves it, and sees how ready the University is for each ranking.",
    contributions: [
      "A contributor dashboard: the next deadline, a submission calendar across the rankings, the unit's readiness and its open actions",
      "Evidence submission with status tracking, from review through revision to validation",
      "A review queue for the Office, showing every unit's submissions and the rankings each one counts toward",
      "An executive dashboard: readiness by ranking against a goal, units engaged and overdue, open actions and a downloadable report",
      "Recognition for contributing units, earned through validated evidence",
      "Institution sign-in with a three-step access request, and a public demo of every role on fictional data",
    ],
    stack: ["Next.js", "Supabase", "Google sign-in", "Vercel"],
    pages: [
      { path: "/portal/demo", label: "Contributor dashboard" },
      { path: "/portal/demo/submit", label: "Submit evidence" },
      { path: "/portal/demo/unit-submissions", label: "Review queue" },
      { path: "/portal/demo/office", label: "Executive dashboard" },
    ],
    frame: { x: 0.3, y: 0.12, w: 0.6, h: 0.82 },
    caseStudy: {
      expansion: "Performance & Rankings Evaluator of Sustainability, Transparency, & Intelligence for Global Excellence",
      context:
        "Every result on UST RankTrack rests on evidence from the University's colleges, centres and offices. The Office of QS/THE Rankings takes each piece through six steps: identify, submit, validate, map, report and credit.",
      problem:
        "The public site shows the results, but the evidence has to come in somewhere. Contributors are spread across the University, each ranking collects data on its own deadline, and a piece of evidence should only need to be sent once, even when it counts in several rankings.",
      goal: "A signed-in workspace where each unit sends its evidence once, and the Office takes it from there.",
      approach: [
        {
          title: "Keep it inside the University",
          body: "Sign-in goes through the institution account. Anyone without access requests it in three steps, profile, affiliation and declarations, and can come back to track the request.",
        },
        {
          title: "One view per role",
          body: "A coordinator sees their unit's deadlines, submissions and feedback. Office staff work through a review queue. The director sees readiness across every ranking. Each role opens on the screen it needs first.",
        },
        {
          title: "Lead with the deadline",
          body: "Every dashboard opens with the next ranking's data-collection deadline and a calendar of the ones after it, so the most urgent work is always the first thing on screen.",
        },
        {
          title: "Send once, review in one place",
          body: "Units submit evidence and follow it through review, revision and validation. The Office sees which rankings each piece counts toward, and returns it with feedback when it needs work.",
        },
        {
          title: "A demo that can't leak",
          body: "A public demo runs the same screens on fictional data, with a switcher for each role. It is walled off from the database by the browser's security policy and by tests, and nothing a visitor does is saved.",
        },
        {
          title: "Build and ship",
          body: "The portal runs on the same Next.js and Supabase build as RankTrack, on Vercel, in the University's gold-on-night identity.",
        },
      ],
      outcome:
        "The portal is live in alpha for the Office of QS/THE Rankings and its contributing units, and the demo at /portal/demo lets anyone try each role's screens on fictional data.",
    },
  },
  {
    slug: "comelec",
    name: "COMET",
    client: "UST Central Commission on Elections",
    domain: "comelec-comet.vercel.app",
    url: "https://comelec-comet.vercel.app",
    embed: true,
    year: "2026",
    timeline: "July 2026 – December 2026",
    role: "Systems analysis, UI/UX architecture and development",
    tagline: "Student elections, in one accessible place",
    summary:
      "The online home of UST's Central Commission on Elections. Students can file their candidacy or register a party online and track it, read the commission's official orders and rulings, and follow plain-language guides on how the vote works.",
    contributions: [
      "Online filing of candidacy, party registration and commissioner applications, with submission tracking",
      "An archive of executive orders, memorandums, resolutions and cases",
      "Election news, statistics and plain-language guides for voters",
      "Sign-in with UST Google accounts and search across the whole site",
    ],
    stack: ["Next.js", "Supabase", "Google sign-in", "Vercel"],
    pages: [
      { path: "/", label: "Home" },
      { path: "/news", label: "News" },
      { path: "/explainer", label: "Election explainer" },
      { path: "/about", label: "The commission" },
    ],
    frame: { x: 0.015, y: 0.02, w: 0.6, h: 0.9 },
    caseStudy: {
      expansion: "COMELEC Engagement and Transparency Technology",
      context:
        "The UST Central Commission on Elections runs the University's student elections: candidacy filing, party registration, the rules that govern a campaign, the records the commission issues and the results it declares.",
      problem:
        "Students meet the commission at different moments of an election cycle, as candidates, as party officers, as applicants or as voters, and each needs something different: a form, a deadline, a ruling, a plain explanation. Those pieces needed one home that every student could reach and trust.",
      goal: "One platform for the commission: file online, track the submission, read the record and understand the vote.",
      approach: [
        {
          title: "Map the cycle",
          body: "I mapped an election cycle from both sides, the commission's and the student's: when each application opens, what a filing needs, which documents the commission issues, and when.",
        },
        {
          title: "Structure it",
          body: "Filing, records, news and guides became the platform's pillars. Each process carries its own status and deadline, so the home page always shows what is open and until when.",
        },
        {
          title: "Design for every voter",
          body: "Elections, illuminated: a night sky, a comet and gold for the identity, with plain-language explainers so a first-time voter understands the process as well as a candidate does.",
        },
        {
          title: "Build and ship",
          body: "Next.js and Supabase on Vercel. Students sign in with their UST Google accounts, so every filing comes from a University account and can be tracked after it is sent.",
        },
      ],
      outcome:
        "COMET is live for the Central Comelec, tracking the 93rd Central Elections with candidacy filing, party registration and commissioner applications open online, alongside the commission's archive of orders, memorandums, resolutions and cases.",
    },
  },
  {
    slug: "notus-regalia",
    name: "Notus Regalia",
    client: "Notus Regalia",
    domain: "www.notusregalia.tech",
    url: "https://www.notusregalia.tech",
    embed: true,
    captureViewport: "desktop",
    year: "2026",
    timeline: "January 2026 – May 2026",
    role: "Founder & CEO, systems architecture and engineering",
    tagline: "The public site for a technology venture builder",
    summary:
      "The company website for Notus Regalia, the technology venture builder I founded. It explains what the company does, the industries it works in, from government to energy, and who leads it, and keeps its news and public releases in one place.",
    contributions: [
      "Company pages covering the organization, its direction and executive leadership",
      "Sector pages and venture navigation that explain where the company works",
      "Information Central, a newsroom and resource hub for public releases and announcements",
    ],
    stack: ["Next.js", "Vercel"],
    pages: [
      { path: "/", label: "Home" },
      { path: "/company/about", label: "About the Company" },
      { path: "/information", label: "Information Central" },
    ],
    frame: { x: 0.22, y: 0.19, w: 0.65, h: 0.79 },
    caseStudy: {
      context:
        "I founded Notus Regalia in 2025 as a technology holding and venture-building company. The public site introduces its work across government, defense, healthcare, enterprise and energy.",
      problem:
        "The site needed to answer three questions for a first-time visitor: what the company does, where it works and where to find its official updates.",
      goal: "Give partners, investors and other visitors one place to understand the company and find its latest public information.",
      approach: [
        {
          title: "Separate company, ventures and technology",
          body: "The main navigation gives each of these areas its own entry point. Company pages explain the organization and its leadership, while sector pages give visitors a way into its work by industry.",
        },
        {
          title: "Centralize public information",
          body: "Information Central brings releases and other public resources into a dedicated section, with recent releases available from the homepage.",
        },
      ],
      outcome:
        "The site is live with company and sector pages, executive profiles and a newsroom for public updates.",
    },
  },
];

export const projectBySlug = Object.fromEntries(projects.map((p) => [p.slug, p])) as Record<
  ProjectSlug,
  Project
>;

/** The address the live-site buttons open. */
export const liveUrl = (p: Project) => p.url + (p.livePath ?? "");
