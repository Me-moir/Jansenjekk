/**
 * Everything personal about the site lives here. The hero fits any tagline
 * length, and the military readouts (coordinates, date-time group) are
 * computed from `coordinates` and `timeZone`.
 */
export const site = {
  name: "Jansen Jekk Tesnado",
  /** Legal name; search engines are told both names are the same person. */
  legalName: "Johncen Jekk Tesnado",
  /** Every name people search for. All point at this site. */
  aliases: ["Jansen Jekk", "Johncen Jekk Tesnado", "Johncen Jekk", "Jekk Tesnado"],
  /** What the site calls you in conversation, e.g. the Contact thread. */
  shortName: "Jekk",
  /**
   * Your quote in the hero, under your name, line by line (on narrow phones a
   * line may wrap). The hero's headline is your name.
   */
  tagline: ["Critical systems", "deserve world-class", "design."],
  // The hero flips the tagline's first of these through the rest, every 6 s.
  taglineFlip: ["world-class", "intuitive", "intelligent", "exceptional"],
  initials: "JJT",
  role: "Critical systems analyst & developer",
  aboutRoles: [
    "Systems Analyst",
    "Business Intelligence Analyst",
    "Full-Stack Developer",
    "Software Engineer",
    "Database Developer",
    "Design Systems (UI/UX) Specialist",
    "AI Automation Specialist",
    "Cloud Engineer",
    "Quality Assurance",
  ],
  practiceAreas: [
    {
      title: "Systems Analyst",
      category: "Systems & Architecture",
      icon: "radar",
      focus: "Critical & Enterprise Systems",
      appliedIn: "Notus Regalia, UST, CLAIRE",
      capabilities: "Requirements Engineering, Process Mapping, Failure-Mode Analysis",
      description:
        "Translating complex operational needs into clear system specifications, data flows, and resilient workflows. I focus on how a system behaves under real-world pressure—identifying edge cases, constraints, and decision bottlenecks before a single line of code is written.",
      highlights: [
        "Map end-to-end stakeholder workflows and operational bottlenecks",
        "Define system requirements, state transitions, and failure-mode safeguards",
        "Bridge technical teams and decision-makers across defense, enterprise, and campus operations",
      ],
      tools: ["Palantir Foundry", "Jira", "Notion", "UML / ERD", "Systems Architecture"],
    },
    {
      title: "Business Intelligence Analyst",
      category: "Data & Analytics",
      icon: "chart",
      focus: "Decision Intelligence",
      appliedIn: "UST Business Analytics, Palantir",
      capabilities: "KPI Modeling, Executive Dashboards, Operational Reporting",
      description:
        "Turning raw operational data into structured metrics and visual narratives that leadership can act on immediately. Grounded in my Business Analytics major at UST and Palantir Foundry certification, I design reporting pipelines that surface signal over noise.",
      highlights: [
        "Build clean data models and executive-ready dashboards",
        "Translate operational datasets into actionable strategic insights",
        "Fuse multi-source data for clearer situational awareness and forecasting",
      ],
      tools: ["Power BI", "Palantir Foundry", "SQL", "Python", "PostgreSQL"],
    },
    {
      title: "Full-Stack Developer",
      category: "Web Engineering",
      icon: "code",
      focus: "End-to-End Web Products",
      appliedIn: "Notus Regalia, CLAIRE, Campus Apps",
      capabilities: "Frontend Architecture, API Design, Production Deployment",
      description:
        "Building complete, production-grade web applications from database schema to polished interface. I pair modern React and Next.js frontends with typed APIs and cloud-backed data layers so products ship fast and stay maintainable.",
      highlights: [
        "Architect responsive, accessible interfaces in TypeScript, React, and Next.js",
        "Build secure REST APIs, authentication flows, and real-time data layers",
        "Own the full delivery lifecycle from local prototype to production deployment",
      ],
      tools: ["TypeScript", "Next.js", "React", "Node.js", "Supabase", "Vercel"],
    },
    {
      title: "Software Engineer",
      category: "Engineering",
      icon: "sliders",
      focus: "Reliable Application Systems",
      appliedIn: "Startup & Enterprise Builds",
      capabilities: "Modular Architecture, Performance Tuning, Maintainable Codebases",
      description:
        "Engineering software with clarity, modularity, and long-term reliability in mind. Whether shipping greenfield prototypes or scaling production platforms, I prioritize clean abstractions, strong typing, and predictable behavior under load.",
      highlights: [
        "Design clean, strongly typed architectures across TypeScript, Python, Java, and C#",
        "Optimize runtime performance, state management, and build pipelines",
        "Enforce version control discipline, code reviews, and automated CI/CD checks",
      ],
      tools: ["TypeScript", "Python", "Java", "C#", "Git / GitHub", "Docker"],
    },
    {
      title: "Database Developer",
      category: "Data Engineering",
      icon: "grid",
      focus: "Relational Data Systems",
      appliedIn: "Supabase, PostgreSQL, MySQL",
      capabilities: "Schema Design, Query Optimization, Row-Level Security",
      description:
        "Designing normalized, high-integrity relational schemas that keep application state fast, consistent, and secure. I focus on clean entity relationships, indexed query paths, and strict access policies so data scales without friction.",
      highlights: [
        "Model relational schemas with clear constraints, migrations, and auditability",
        "Optimize SQL queries and indexing strategies for low-latency reads",
        "Implement role-based access control and row-level security policies",
      ],
      tools: ["PostgreSQL", "MySQL", "Supabase", "SQL", "REST APIs"],
    },
    {
      title: "Design Systems (UI/UX) Specialist",
      category: "Product Design",
      icon: "layers",
      focus: "High-Clarity Interfaces",
      appliedIn: "Portfolio, Notus Regalia, UST Orgs",
      capabilities: "Component Systems, Information Architecture, Interactive Prototyping",
      description:
        "Crafting cohesive design systems and interfaces that stay calm and legible when the stakes are high. I combine visual typography, motion craft, and reusable component tokens so engineering and design speak the same language.",
      highlights: [
        "Establish scalable design tokens, typography scales, and reusable UI primitives",
        "Design intuitive user journeys and interactive prototypes in Figma",
        "Translate brand identity into responsive, accessible production interfaces",
      ],
      tools: ["Figma", "Design Systems", "Tailwind CSS", "Adobe CC", "GSAP"],
    },
    {
      title: "AI Automation Specialist",
      category: "AI & Intelligence",
      icon: "crosshair",
      focus: "Applied LLM Workflows",
      appliedIn: "CLAIRE, Palantir AIP, n8n",
      capabilities: "LLM Integration, RAG Pipelines, Agentic Workflow Automation",
      description:
        "Integrating large language models, retrieval pipelines, and workflow automation into practical tools that save hours of manual work. From conversational AI prototypes like CLAIRE to Palantir AIP workflows, I focus on dependable, human-in-the-loop AI.",
      highlights: [
        "Build conversational AI and retrieval-augmented generation (RAG) systems",
        "Orchestrate multi-step workflow automations with n8n and LLM APIs",
        "Design structured prompts, tool-calling agents, and evaluation guardrails",
      ],
      tools: ["OpenAI API", "Anthropic API", "Palantir AIP", "n8n", "Python"],
    },
    {
      title: "Cloud Engineer",
      category: "Cloud & Infrastructure",
      icon: "windows",
      focus: "Edge & Cloud Delivery",
      appliedIn: "AWS, Google Cloud, Cloudflare, Vercel",
      capabilities: "Cloud Deployment, Edge Networking, Containerized Environments",
      description:
        "Deploying and operating resilient cloud infrastructure that keeps applications fast, secure, and globally available. I configure CI/CD pipelines, edge caching, storage buckets, and containerized services with minimal operational overhead.",
      highlights: [
        "Provision and manage deployments across Vercel, AWS, Google Cloud, and Cloudflare",
        "Containerize services with Docker and automate releases via CI/CD",
        "Configure DNS, edge routing, asset storage, and environment security",
      ],
      tools: ["AWS", "Google Cloud", "Cloudflare", "Vercel", "Docker", "CI/CD"],
    },
    {
      title: "Quality Assurance",
      category: "Reliability & Verification",
      icon: "check",
      focus: "Verification & Edge-Case Testing",
      appliedIn: "Web Apps, Election & Campus Systems",
      capabilities: "Test Planning, Accessibility Audits, Regression Prevention",
      description:
        "Verifying that every feature behaves as promised before it reaches users. I systematically test user flows, edge cases, responsive layouts, and accessibility states so releases feel solid, predictable, and free of silent regressions.",
      highlights: [
        "Audit critical user journeys across desktop, mobile, and assistive technologies",
        "Catch edge-case bugs, broken states, and visual regressions prior to launch",
        "Document reproducible issue reports and validate fixes end-to-end",
      ],
      tools: ["Playwright", "TypeScript", "ESLint", "Accessibility Audits", "Jira"],
    },
  ],
  /** The hero cycles through these. */
  roles: [
    "UI/UX Architect",
    "Full-Stack Web & App Developer",
    "Critical Systems Analyst",
    "Student at University of Santo Tomas",
  ],

  city: "Manila",
  country: "Philippines",
  timeZone: "Asia/Manila",
  /** Military time zone letter for UTC+8 ("Hotel"), used in the date-time group. */
  zoneLetter: "H",
  coordinates: { lat: 14.5995, lon: 120.9842 },

  /** Public email address for direct inquiries and privacy requests. */
  email: "contact@jansenjekk.com" as string | null,
  /** Public Viber and WhatsApp numbers in international format. The footer links them once configured. */
  viber: null as string | null,
  whatsapp: null as string | null,
  linkedin: "https://www.linkedin.com/in/jansenjekk/",
  support: "https://buymeacoffee.com/jansenjekk",
  /** People featured in the hero, with public LinkedIn profile URLs and optional local photos. */
  // Hardcoded from their LinkedIn profiles. `title` is each one's most
  // prominent role ("CEO of X"); drop a square photo in public/hero/ and
  // point `photo` at it (initials show until then).
  featuredFollowers: [
    {
      name: "Kacey Shaira Francisco",
      title: "CEO & Founder of AWSLC - Genesis",
      initials: "KF",
      photo: "/hero/kacey-francisco-full.webp",
    },
    {
      name: "Aurélien Chu",
      title: "CEO of Eskwelabs",
      initials: "AC",
      photo: "/hero/aurelien-chu-eskwelabs-full.webp",
    },
    {
      name: "Paul Sears",
      title: "Founder and CEO of CloudSensei, LLC",
      initials: "PS",
      photo: "/hero/paul-sears-full.webp",
    },
    {
      name: "Sophia Nicole Sy",
      title: "Co-founder of SOFI AI Tech Solution",
      initials: "SS",
      photo: "/hero/sophia-nicole-sy-full.webp",
    },
    {
      name: "Dun Concha Abiera",
      title: "CEO of Work Beyond Borders",
      initials: "DA",
      photo: "/hero/dun-concha-abiera-full.webp",
    },
  ] as { name: string; title: string; initials: string; linkedin?: string; photo?: `/${string}` }[],
  additionalFollowers: "790+",
  // Only public profile URLs are shown in the About hero.
  profiles: {
    github: "https://github.com/Me-moir",
    instagram: "https://www.instagram.com/saint_jsa/",
    discord: null as string | null,
    // Not shown on the site; only tells search engines it is the same person.
    crunchbase: "https://www.crunchbase.com/person/jansen-jekk-tesnado",
  },
  // Username and avatar shown in the About hero's social link tooltips.
  profileTooltips: {
    linkedin: { username: "in/jansenjekk", avatar: "/profile.jpg" },
    github: { username: "@Me-moir", avatar: "/socials/github-avatar.jpg" },
    instagram: { username: "@saint_jsa", avatar: "/socials/instagram-avatar.jpg" },
    discord: { username: "@jansenjekk", avatar: "/profile.jpg" },
    gmail: { avatar: "/socials/gmail-avatar.jpg" },
  },
  copyrightYear: 2026,

  availability: {
    open: true,
    long: "Open to systems, analytics and interface work.",
  },

  education: {
    school: "University of Santo Tomas",
    college: "College of Information and Computing Sciences",
    degree: "BS Information Systems",
    major: "Business Analytics",
  },

  statement:
    "Great systems are not defined solely by what they can do, but by how effectively, securely, and intuitively they do it. From the underlying architecture to the smallest interface detail, every element should be engineered with precision and designed with intention. Because excellence in technology should never be measured by functionality alone, but by the value, reliability, and experience it delivers.",

  capabilities: [
    {
      id: "analysis",
      icon: "radar",
      title: "Critical systems analysis",
      body: "Mapping how a system behaves under pressure: its requirements, its failure points and the processes around it.",
    },
    {
      id: "development",
      icon: "code",
      title: "Systems development",
      body: "Full-stack builds in Next.js and Supabase, from the data model to the deployed product.",
    },
    {
      id: "uiux",
      icon: "layers",
      title: "UI/UX architecture",
      body: "Information architecture and interfaces that stay clear when the stakes are high.",
    },
    {
      id: "analytics",
      icon: "chart",
      title: "Business analytics",
      body: "Turning operational data into figures that decision-makers can act on.",
    },
  ],

  /** Taken from what the two live projects run on. */
  stack: ["Next.js", "React", "Supabase", "Cloudflare R2", "Vercel"],
} as const;

export const givenNames = site.name.split(" ").slice(0, 2).join(" ");

export type CapabilityIcon = (typeof site.capabilities)[number]["icon"];
export type PracticeArea = (typeof site.practiceAreas)[number];
