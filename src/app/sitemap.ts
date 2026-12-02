import type { MetadataRoute } from "next";
import { getPublishedPortfolio } from "@/lib/portfolio-content";
import { absoluteUrl } from "@/lib/seo";

/** Per-route date of the last commit to that page's sources, baked in by next.config at build. */
const sourceDates: Record<string, string> = (() => {
  try {
    return JSON.parse(process.env.SITEMAP_SOURCE_DATES ?? "{}");
  } catch {
    return {};
  }
})();

/** The later of the given ISO dates, ignoring missing or invalid ones. */
function latest(...dates: (string | null | undefined)[]) {
  const times = dates.map((date) => (date ? Date.parse(date) : NaN)).filter(Number.isFinite);
  return times.length > 0 ? new Date(Math.max(...times)) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { work, contentUpdatedAt } = await getPublishedPortfolio();
  // Pages built from portal content change when either the code or the published content does.
  const withContent = (route: string) => latest(sourceDates[route], contentUpdatedAt);
  const codeOnly = (route: string) => latest(sourceDates[route]);

  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: withContent("/"), changeFrequency: "monthly", priority: 1 },
    { url: absoluteUrl("/work"), lastModified: withContent("/work"), changeFrequency: "monthly", priority: 0.9 },
    { url: absoluteUrl("/about"), lastModified: withContent("/about"), changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/contact"), lastModified: codeOnly("/contact"), changeFrequency: "yearly", priority: 0.6 },
    { url: absoluteUrl("/privacy"), lastModified: codeOnly("/privacy"), changeFrequency: "yearly", priority: 0.2 },
  ];
  const caseStudies: MetadataRoute.Sitemap = work.map((project) => ({
    url: absoluteUrl(`/work/${project.slug}`),
    lastModified: withContent("/work/[slug]"),
    changeFrequency: "yearly",
    priority: 0.7,
  }));
  return [...pages, ...caseStudies];
}
