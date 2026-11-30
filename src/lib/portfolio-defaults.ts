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
    bio: "I am a third-year student studying Information Systems with a major in Business Analytics at the University of Santo Tomas. I founded Notus Regalia, a defense technology startup. I build AI-driven web applications and hold Palantir Foundry and AIP certifications. My background includes university election administration, student leadership, communications, and three years of Medical Technology studies.",
    campus: "I serve as an executive secretary for UST Central COMELEC, where I handle correspondence and records and coordinate with university offices. I’ve also worked on the creative side of campus life, including coordinating publicity for Paskuhan and Agape across student organizations.",
    approach: "I think about what someone needs to know, what they need to do next, and what happens if something goes wrong. Those questions matter to me just as much when I’m designing an interface as when I’m building the system behind it.",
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
