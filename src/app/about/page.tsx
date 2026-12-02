import { getPublishedPortfolio } from "@/lib/portfolio-content";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { About } from "@/components/about/About";
import { aboutPreviews } from "@/components/about/AboutPreviewText";
import { PublishedFooter } from "@/components/system/PublishedFooter";
import { HoverPreview } from "@/components/ui/hover-preview";
import s from "../graphite.module.css";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description:
    "About Jansen Jekk Tesnado: critical systems analyst and developer, UI/UX architect and BS Information Systems (Business Analytics) student at the University of Santo Tomas in Manila.",
  path: "/about",
  type: "profile",
});

export default async function AboutPage() {
  const { about, email, entries, files, practiceAreas, socials } = await getPublishedPortfolio();
  return (
    <main id="main" className={s.page} tabIndex={-1} data-page="about">
      <HoverPreview items={aboutPreviews}>
        <About content={{ about, email, entries, files, practiceAreas, socials }} />
      </HoverPreview>
      <PublishedFooter />
    </main>
  );
}
