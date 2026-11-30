import { getPublishedPortfolio } from "@/lib/portfolio-content";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { About } from "@/components/about/About";
import { PublishedFooter } from "@/components/system/PublishedFooter";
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
      <About content={{ about, email, entries, files, practiceAreas, socials }} />
      <PublishedFooter />
    </main>
  );
}
