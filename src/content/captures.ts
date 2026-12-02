import data from "./captures.json";
import type { ProjectSlug } from "./projects";

/** [x, y, width, height, path, label] in CSS pixels of the captured page. */
export type CaptureLink = [number, number, number, number, string, string];

export type CaptureVariant = {
  w: number;
  h: number;
  tiles: { src: string; h: number }[];
  links: CaptureLink[];
};

export type CapturePage = {
  path: string;
  label: string;
  title: string;
  desktop: CaptureVariant;
  mobile: CaptureVariant;
};

type Manifest = {
  capturedAt: string;
  projects: Partial<Record<ProjectSlug, { origin: string; pages: CapturePage[] }>>;
};

const manifest = data as unknown as Manifest;

/** When the captures were last refreshed, as YYYY-MM-DD. */
export const capturedAt = manifest.capturedAt;

export function capturesFor(slug: ProjectSlug): CapturePage[] {
  return manifest.projects[slug]?.pages ?? [];
}

export function projectPreviewImage(slug?: ProjectSlug): string | undefined {
  if (slug === "prestige-portal") return "/work/prestige-signin-preview.webp";
  return slug ? capturesFor(slug)[0]?.desktop.tiles[0]?.src : undefined;
}
