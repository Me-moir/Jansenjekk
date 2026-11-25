import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Footer } from "@/components/system/Footer";
import { CaseStudy } from "@/components/work/CaseStudy";
import { projects, type ProjectSlug } from "@/content/projects";

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

function find(slug: string) {
  return projects.find((p) => p.slug === (slug as ProjectSlug));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const project = find((await params).slug);
  if (!project) return {};
  return { title: `${project.name} case study`, description: project.summary };
}

/* The slug is URL data, so it's read inside Suspense to keep navigation
   instant. The project slugs are prerendered, so the fallback rarely shows. */
export default function CaseStudyPage({ params }: { params: Params }) {
  return (
    <main tabIndex={-1} data-page="case-study">
      <Suspense fallback={<div style={{ minHeight: "100svh" }} />}>
        <Content params={params} />
      </Suspense>
      <Footer />
    </main>
  );
}

async function Content({ params }: { params: Params }) {
  const project = find((await params).slug);
  if (!project) notFound();
  return <CaseStudy project={project} />;
}
