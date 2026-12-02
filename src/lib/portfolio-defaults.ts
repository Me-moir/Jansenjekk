import { createHash } from "node:crypto";
import { projects } from "@/content/projects";
import { resume } from "@/content/resume";
import { site } from "@/content/site";
import type { PortfolioDocument, PortfolioEntry } from "./portfolio-schema";

function stableId(input: string) {
  const h = createHash("sha256").update(input).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function entries(
  section: string,
  rows: readonly { title: string; period: string; organization?: string; detail?: string }[],
  group = "",
): PortfolioEntry[] {
  return rows.map((row, index) => ({
    id: stableId(`${section}:${group}:${index}`),
    title: row.title,
    period: row.period,
    organization: row.organization ?? "",
    detail: row.detail ?? "",
    group,
    visible: true,
  }));
}

export const DEFAULT_PORTFOLIO: PortfolioDocument = {
  email: site.email ?? "",
  about: {
    role: site.role,
    statement: site.statement,
    bio: "I am a third-year Information Systems student majoring in Business Analytics at the University of Santo Tomas, where my work sits at the intersection of critical systems analysis, full-stack engineering, and interface design. Before shifting into computing, I spent three years studying Medical Technology at UST’s Faculty of Pharmacy—earning Dean’s List honors and researching the post-pandemic competencies of clinical interns. Moving from healthcare into information systems shaped how I approach software: I care deeply about structure, reliability, and how systems hold up when accuracy and clarity genuinely matter.\n\nOutside the classroom, I founded Notus Regalia, a defense technology startup where I lead strategy, operations, product development, and partnerships across defense, government, healthcare, enterprise, and energy. I also co-founded CLAIRE, a conversational AI platform first prototyped at BPI DataWave 2025, and I hold Palantir Foundry and AIP certifications. Across my engineering work—from full-stack AI applications to institutional platforms like UST RankTrack and the PRESTIGE Portal for the Office of QS/THE Rankings—I focus on turning complex data and operational workflows into clear, dependable tools.",
    campus: "Across the university, much of my leadership has centered on institutional governance and election administration. I serve as Executive Secretary for UST Central COMELEC and Central Representative for ICS COMELEC, managing official correspondence, records, and directives while coordinating with university offices and student bodies. Earlier terms supporting both executive operations and legal documentation taught me how to work within formal procedures and keep high-trust processes organized under tight timelines.\n\nI have also spent years on the communications and creative side of campus life. As Associate Vice President for Corporate Communications for the UST Student Organizations Coordinating Council, I led the publicity and creatives committee and coordinated the Paskuhan and Agape 2025 campaigns across student organizations. Through roles with Thomasian Nihon Kyoukai—where I designed and built the organization’s website and delivered more than 47 creative projects—as well as the Central Student Council, ICS Student Council, and Information Systems Society, I learned how visual craft, clear writing, and dependable systems work together to serve a community.",
    approach: "Every critical system should be engineered with precision and designed with intention. In high-stakes environments, UI/UX is never an afterthought—even the most capable architecture falls short if an interface obscures the truth, slows down judgment, or invites error under pressure. Clear information architecture and intuitive design are what make complex systems legible, trustworthy, and decisive when it matters most. Whether mapping a data pipeline or shaping the screen someone relies on, I build around three questions: what they need to know, what they need to do next, and how the system holds up when something goes wrong.",
    education: "I spent three years studying Medical Technology at UST before moving into Information Systems. I now major in Business Analytics, where I get to bring together data, software, and how people make decisions.",
  },
  socials: {
    linkedin: { username: site.profileTooltips.linkedin.username, url: site.linkedin },
    github: { username: site.profileTooltips.github.username, url: site.profiles.github },
    instagram: { username: site.profileTooltips.instagram.username, url: site.profiles.instagram },
    discord: { username: site.profileTooltips.discord.username, url: site.profiles.discord ?? "" },
    gmail: { username: "", url: "" },
  },
  practiceAreas: site.practiceAreas.map((row) => ({
    ...row, id: stableId(`practice:${row.title}`), highlights: [...row.highlights], tools: [...row.tools],
  })),
  work: projects.map(({ slug, name, client, url, year, timeline, role, tagline, summary, contributions, stack, caseStudy }) => ({
    id: stableId(`work:${slug}`), slug, visible: true, name, client, url, year, timeline, role,
    tagline, summary, contributions, stack, caseStudy,
  })),
  entries: {
    experience: resume.experience.flatMap(({ heading, entries: rows }) => entries("experience", rows, heading)),
    education: entries("education", resume.education),
    certifications: entries("certifications", resume.certifications),
    projects: entries("projects", resume.projects),
    startupProjects: entries("startupProjects", resume.startupProjects),
    seminars: entries("seminars", resume.seminars),
  },
};
