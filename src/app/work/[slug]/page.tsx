import { getPublishedPortfolio } from "@/lib/portfolio-content";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublishedFooter } from "@/components/system/PublishedFooter";
import { CaseStudy } from "@/components/work/CaseStudy";
import { projects } from "@/content/projects";
import { site } from "@/content/site";
import { absoluteUrl, jsonLd, pageMetadata, personId, plainText, snippet } from "@/lib/seo";

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [{ slug }, { work }] = await Promise.all([params, getPublishedPortfolio()]);
  const project = work.find((entry) => entry.slug === slug);
  if (!project) return {};
  return pageMetadata({
    title: `${project.name} case study`,
    description: snippet(project.summary),
    path: `/work/${project.slug}`,
    type: "article",
  });
}

/* The slug is URL data, so it's read inside Suspense to keep navigation
   instant. The project slugs are prerendered, so the fallback rarely shows. */
export default function CaseStudyPage({ params }: { params: Params }) {
  return (
    <main id="main" tabIndex={-1} data-page="case-study">
      <Suspense fallback={<div style={{ minHeight: "100svh" }} />}>
        <Content params={params} />
      </Suspense>
      <PublishedFooter />
    </main>
  );
}

async function Content({ params }: { params: Params }) {
  const [{ slug }, { work }] = await Promise.all([params, getPublishedPortfolio()]);
  const project = work.find((entry) => entry.slug === slug);
  if (!project) notFound();
  const url = absoluteUrl(`/work/${project.slug}`);
  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CreativeWork",
        "@id": `${url}#work`,
        name: project.name,
        headline: `${project.name} case study`,
        description: plainText(project.summary),
        url,
        image: absoluteUrl(`/work/${project.slug}/opengraph-image`),
        author: { "@id": personId },
        creator: { "@id": personId },
        ...(project.client ? { sourceOrganization: { "@type": "Organization", name: project.client } } : {}),
        ...(project.year ? { dateCreated: project.year } : {}),
        ...(project.stack.length ? { keywords: project.stack.join(", ") } : {}),
        ...(project.url ? { sameAs: project.url } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: site.name, item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Work", item: absoluteUrl("/work") },
          { "@type": "ListItem", position: 3, name: project.name, item: url },
        ],
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structured)} />
      <CaseStudy project={project} projects={work} />
    </>
  );
}
