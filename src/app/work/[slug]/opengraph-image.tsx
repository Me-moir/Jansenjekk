import { projects } from "@/content/projects";
import { site } from "@/content/site";
import { getPublishedPortfolio } from "@/lib/portfolio-content";
import { ogContentType, ogSize, renderOgImage } from "@/lib/og";
import { plainText } from "@/lib/seo";

export const alt = `Case study by ${site.name}`;
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, { work }] = await Promise.all([params, getPublishedPortfolio()]);
  const project = work.find((entry) => entry.slug === slug);
  return renderOgImage({
    eyebrow: "Case study",
    title: project?.name ?? site.name,
    subtitle: project ? plainText(project.tagline || project.role).slice(0, 110) : site.role,
  });
}
