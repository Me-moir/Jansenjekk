import { z } from "zod";

const text = (limit: number) => z.string().trim().max(limit);
const required = (limit: number) => text(limit).min(1);
const optionalEmail = z.union([z.literal(""), z.email().max(254)]);
const profileUrl = z.union([
  z.literal(""),
  z.url({ protocol: /^https$/ }).max(350).refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  }, "Use a public link without credentials."),
]);
const lines = (count: number, length: number) => z.array(z.string())
  .transform((values) => values.map((value) => value.trim()).filter(Boolean))
  .pipe(z.array(required(length)).max(count));

export const SOCIAL_KEYS = ["linkedin", "github", "instagram", "discord", "gmail"] as const;
export const ASSET_SLOTS = ["resume", "cv", ...SOCIAL_KEYS] as const;
export const ASSET_BUCKET = "portfolio-files";
export const MAX_ASSET_BYTES = 3 * 1024 * 1024;
export type AssetSlot = (typeof ASSET_SLOTS)[number];

export const SOCIAL_LABELS = {
  linkedin: "LinkedIn", github: "GitHub", instagram: "Instagram", discord: "Discord", gmail: "Email",
} as const;
export const PRACTICE_ICONS = ["radar", "chart", "code", "sliders", "grid", "layers", "crosshair", "windows", "check"] as const;
export const ENTRY_SECTIONS = ["experience", "education", "certifications", "projects", "startupProjects", "seminars"] as const;
export const ENTRY_LABELS = {
  experience: "Experience", education: "Education", certifications: "Certifications",
  projects: "Hackathons and projects", startupProjects: "Startup projects", seminars: "Training and seminars",
} as const;

const entrySchema = z.object({
  id: z.uuid(),
  title: required(180),
  period: text(100),
  organization: text(180),
  detail: text(2500),
  group: text(120),
  visible: z.boolean(),
});

const practiceSchema = z.object({
  id: z.uuid(),
  title: required(120),
  category: text(120),
  icon: z.enum(PRACTICE_ICONS),
  focus: text(200),
  appliedIn: text(250),
  capabilities: text(350),
  description: text(2500),
  highlights: lines(12, 360),
  tools: lines(25, 100),
});

const workSchema = z.object({
  id: z.uuid(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  visible: z.boolean(),
  name: required(180), client: text(180), url: profileUrl, year: text(35),
  timeline: text(150), role: text(220), tagline: text(220), summary: required(2500),
  stack: lines(30, 100), contributions: lines(30, 500),
  caseStudy: z.object({
    expansion: text(250).optional(), context: text(5000), problem: text(5000),
    goal: text(2500), outcome: text(5000),
    approach: z.array(z.object({ title: required(150), body: required(2500) })).max(18),
  }),
});
export type WorkEntry = z.infer<typeof workSchema>;

const socialSchema = z.object({ username: text(120), url: profileUrl });
export const portfolioSchema = z.object({
  email: optionalEmail,
  about: z.object({
    role: required(180), statement: required(3000), bio: required(3500),
    campus: text(3500), approach: text(3500), education: text(3500),
  }),
  socials: z.record(z.enum(SOCIAL_KEYS), socialSchema),
  practiceAreas: z.array(practiceSchema).max(35),
  work: z.array(workSchema).max(50),
  entries: z.record(z.enum(ENTRY_SECTIONS), z.array(entrySchema).max(100)),
}).refine((doc) => {
  const lists = [doc.practiceAreas, doc.work, ...Object.values(doc.entries)];
  return lists.every((list) => new Set(list.map(({ id }) => id)).size === list.length)
    && new Set(doc.work.map(({ slug }) => slug)).size === doc.work.length;
}, { message: "Each entry needs a unique identifier and each work project needs a unique slug." });

export type PortfolioDocument = z.infer<typeof portfolioSchema>;
export type PortfolioEntry = z.infer<typeof entrySchema>;
export type PracticeArea = z.infer<typeof practiceSchema>;
export type EntrySection = (typeof ENTRY_SECTIONS)[number];
