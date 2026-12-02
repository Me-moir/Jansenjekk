import type { Metadata } from "next";
import { getPublishedPortfolio } from "@/lib/portfolio-content";
import { projectPreviewImage } from "@/content/captures";
import { home } from "@/content/home";
import type { ProjectSlug } from "@/content/projects";
import { Hero } from "@/components/home/Hero";
import { HomeBase } from "@/components/home/HomeBase";
import { HomeCompare } from "@/components/home/HomeCompare";
import { HomeMethod } from "@/components/home/HomeMethod";
import { HomePath } from "@/components/home/HomePath";
import { HomePractice } from "@/components/home/HomePractice";
import { HomePrinciple } from "@/components/home/HomePrinciple";
import { HomeWork } from "@/components/home/HomeWork";
import { PageBeam } from "@/components/home/PageBeam";
import { StoryRails } from "@/components/home/StoryRails";
import st from "@/components/home/Story.module.css";
import { PublishedFooter } from "@/components/system/PublishedFooter";
import s from "./graphite.module.css";

// Title, description and share card come from the root layout.
export const metadata: Metadata = { alternates: { canonical: "/" } };

/**
 * Home tells the story in chapters: the hero, then (as its bar is scrolled
 * across) the principle you work by, and from there an ordinary scroll
 * through your base of operations, your practice, the work, the method
 * and the road so far, closing on the site's footer.
 */
export default async function Home() {
  const { about, work } = await getPublishedPortfolio();
  return (
    <main id="main" className={`${s.page} ${st.home}`} tabIndex={-1} data-page="home">
      <PageBeam />
      <HomeCompare
        first={<Hero />}
        second={<HomePrinciple statement={about.statement} />}
        secondName={home.principle.label}
      />
      <div className={st.story} data-story>
        <StoryRails />
        <HomeBase />
        <HomePractice approach={home.practice.lead} />
        <HomeWork
          items={work.map(({ slug, name, tagline, year, timeline }) => ({
            slug, name, tagline, year, timeline,
            shot: projectPreviewImage(slug as ProjectSlug) ?? null,
          }))}
        />
        <HomeMethod />
        <HomePath />
      </div>
      <PublishedFooter />
    </main>
  );
}
