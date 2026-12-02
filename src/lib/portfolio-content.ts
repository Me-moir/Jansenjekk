import "server-only";

import { projects, type Project } from "@/content/projects";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_PORTFOLIO } from "./portfolio-defaults";
import { ASSET_SLOTS, portfolioSchema, type AssetSlot, type PortfolioDocument, type WorkEntry } from "./portfolio-schema";
import { portfolioDatabase } from "./supabase-server";

export const PORTFOLIO_TAG = "published-portfolio";
export type PortfolioSnapshot = { document: PortfolioDocument; revision: number; updatedAt: string | null };
export type PublishedWork = WorkEntry & { preview: Project | null; visitUrl: string; hostname: string };
export type AssetPaths = Partial<Record<AssetSlot, string>>;
export type AssetMeta = { objectPath: string; fileName: string | null; updatedAt: string };
export type AssetMetaMap = Partial<Record<AssetSlot, AssetMeta>>;

export async function loadPortfolio(): Promise<PortfolioSnapshot> {
  const db = portfolioDatabase();
  if (!db) throw new Error("Portfolio database is unavailable.");
  const { data, error } = await db.from("portfolio_content").select("document,revision,updated_at").eq("id", 1).maybeSingle();
  if (error) throw new Error("Portfolio content could not be loaded.");
  if (!data) return { document: DEFAULT_PORTFOLIO, revision: 0, updatedAt: null };
  return { document: portfolioSchema.parse(data.document), revision: data.revision, updatedAt: data.updated_at };
}

export async function loadPortfolioAssets(): Promise<AssetPaths> {
  const db = portfolioDatabase();
  if (!db) throw new Error("Portfolio database is unavailable.");
  const { data, error } = await db.from("portfolio_assets").select("slot,object_path");
  if (error) throw new Error("Portfolio files could not be loaded.");
  return Object.fromEntries(data.filter(({ slot }) => ASSET_SLOTS.includes(slot)).map(({ slot, object_path }) => [slot, object_path]));
}

export async function loadPortfolioAssetMetadata(): Promise<AssetMetaMap> {
  const db = portfolioDatabase();
  if (!db) throw new Error("Portfolio database is unavailable.");
  const withName = await db.from("portfolio_assets").select("slot,object_path,file_name,updated_at");
  if (!withName.error) {
    return Object.fromEntries(
      withName.data
        .filter(({ slot }) => ASSET_SLOTS.includes(slot))
        .map(({ slot, object_path, file_name, updated_at }) => [
          slot,
          { objectPath: object_path, fileName: file_name ?? null, updatedAt: updated_at },
        ]),
    );
  }
  const fallback = await db.from("portfolio_assets").select("slot,object_path,updated_at");
  if (fallback.error) throw new Error("Portfolio files could not be loaded.");
  return Object.fromEntries(
    fallback.data
      .filter(({ slot }) => ASSET_SLOTS.includes(slot))
      .map(({ slot, object_path, updated_at }) => [
        slot,
        { objectPath: object_path, fileName: null, updatedAt: updated_at },
      ]),
  );
}

export async function getPublishedPortfolio() {
  "use cache";
  cacheLife("minutes");
  cacheTag(PORTFOLIO_TAG);
  const [content, files] = await Promise.allSettled([loadPortfolio(), loadPortfolioAssets()]);
  const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
  const source = content.status === "fulfilled" ? content.value.document : configured
    ? { ...DEFAULT_PORTFOLIO, email: "", practiceAreas: [], work: [], entries: {
        experience: [], education: [], certifications: [], projects: [], startupProjects: [], seminars: [],
      }, socials: {
        linkedin: { username: "", url: "" }, github: { username: "", url: "" },
        instagram: { username: "", url: "" }, discord: { username: "", url: "" }, gmail: { username: "", url: "" },
      } }
    : DEFAULT_PORTFOLIO;
  return {
    ...source,
    /** When the owner last published content from the portal; null when it could not be read. */
    contentUpdatedAt: content.status === "fulfilled" ? content.value.updatedAt : null,
    work: source.work.filter((entry) => entry.visible).map((entry): PublishedWork => {
      const preview = projects.find((project) => project.slug === entry.slug && project.url === entry.url) ?? null;
      return {
        ...entry, preview,
        visitUrl: entry.url + (preview?.livePath ?? ""),
        hostname: entry.url ? new URL(entry.url).hostname : "",
      };
    }),
    entries: {
      experience: source.entries.experience.filter((entry) => entry.visible),
      education: source.entries.education.filter((entry) => entry.visible),
      certifications: source.entries.certifications.filter((entry) => entry.visible),
      projects: source.entries.projects.filter((entry) => entry.visible),
      startupProjects: source.entries.startupProjects.filter((entry) => entry.visible),
      seminars: source.entries.seminars.filter((entry) => entry.visible),
    },
    files: files.status === "fulfilled"
      ? Object.fromEntries(Object.keys(files.value).map((slot) => [slot, true]))
      : {},
  };
}

export type PublishedPortfolio = Awaited<ReturnType<typeof getPublishedPortfolio>>;

export type PublishedAbout = Pick<PublishedPortfolio, "about" | "email" | "entries" | "files" | "practiceAreas" | "socials">;
