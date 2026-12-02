/**
 * The copy for Home's story, chapter by chapter, below the hero. Every line
 * is drawn from what the site already says about you: the statement in
 * site.ts, the approach and education notes in the portfolio, the case
 * studies in projects.ts and the record in resume.ts. Edit freely, but keep
 * it to things that are true.
 */
export const home = {
  /** The screen the hero's bar reveals: two lines from your statement. */
  principle: {
    label: "Principle",
    lines: ["Engineered with precision.", "Designed with intention."],
  },

  practice: {
    label: "Practice",
    lead: "I think about what someone needs to know, what they need to do next, and what happens if something goes wrong. Those questions matter to me just as much when I’m designing an interface as when I’m building the system behind it.",
    link: { href: "/about", label: "About me" },
  },

  work: {
    title: "Systems in the field.",
    note: "Every one is live, with a case study on how it came together.",
    link: { href: "/work", label: "All work" },
  },

  /** How a system comes together, as the case studies tell it. */
  method: {
    title: ["Every system", "starts with a map."],
    link: { href: "/work/ranktrack", label: "Read a case study" },
    steps: [
      {
        title: "Map the system",
        body: "I start from the data rather than the screens: who does what, when it is due, and what each step needs.",
      },
      {
        title: "Structure it",
        body: "That map becomes the information architecture. Every process gets its own place, its status and its deadline.",
      },
      {
        title: "Design for trust",
        body: "Figures read exactly as published and every process is explained in plain language, so nothing is overstated.",
      },
      {
        title: "Build and ship",
        body: "Full-stack builds in Next.js and Supabase on Vercel, from the data model to the deployed product.",
      },
    ],
  },

  /** The road so far, from resume.ts and the case studies. */
  path: {
    title: ["From the lab", "to the system."],
    link: { href: "/about", label: "Full story" },
    stops: [
      {
        year: "2019",
        when: "2019 – 2021",
        title: "Senior High School",
        body: "General Academic Strand, Health Allied, at the University of Santo Tomas.",
      },
      {
        year: "2021",
        when: "2021 – 2024",
        title: "Medical Technology",
        body: "Three years at UST’s Faculty of Pharmacy, on the Dean’s List for three terms running.",
      },
      {
        year: "2024",
        when: "2024 – Present",
        title: "Information Systems",
        body: "BS Information Systems, major in Business Analytics, at the College of Information and Computing Sciences.",
      },
      {
        year: "2025",
        when: "2025",
        title: "Notus Regalia",
        body: "Founded a technology holding and venture-building company.",
      },
      {
        year: "2026",
        when: "2026",
        title: "Certified, and shipped",
        body: "Palantir Foundry & AIP certified in March. Then COMET for the Central Comelec, and UST RankTrack with the PRESTIGE Portal for the Office of QS/THE Rankings.",
      },
    ],
    /** The last stop: where things stand, with your availability (site.ts). */
    now: { year: "Now", when: "Manila", title: "What’s next" },
    /**
     * The road drawn to scale under the stops, in years (a month is 1/12):
     * your studies end to end, then what ran alongside them, in the order
     * it began. Dates are from
     * resume.ts and projects.ts; `to: null` runs on to today, and a stretch
     * with no `to` is a single moment.
     */
    chart: [
      { lane: 0, label: "Senior High", from: 2019, to: 2021 },
      { lane: 0, label: "Medical Technology", from: 2021, to: 2024 },
      { lane: 0, label: "Information Systems", from: 2024, to: null },
      // CEO & Founder since December 2025
      { lane: 1, label: "Notus Regalia", from: 2025 + 11 / 12, to: null },
      // Palantir Foundry & AIP, March 2026
      { lane: 2, label: "Palantir certified", from: 2026 + 2 / 12 },
      // COMET from July 2026, RankTrack and the PRESTIGE Portal from August
      { lane: 3, label: "COMET and RankTrack", from: 2026 + 6 / 12, to: null },
    ] as { lane: number; label: string; from: number; to?: number | null }[],
    /** When each stop falls, in years, for the chart's reading as you pass it. */
    stopsAt: [2019, 2021, 2024, 2025 + 11 / 12, 2026 + 2 / 12],
  },

  base: {
    link: { href: "/contact", label: "Write to me" },
  },
} as const;
