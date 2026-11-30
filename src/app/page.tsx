import type { Metadata } from "next";
import { getPublishedPortfolio } from "@/lib/portfolio-content";
import { Hero } from "@/components/home/Hero";
import { HomeBase } from "@/components/home/HomeBase";
import { HomeCompare } from "@/components/home/HomeCompare";

// Title, description and share card come from the root layout.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const { about } = await getPublishedPortfolio();
  return (
    <main id="main" tabIndex={-1} data-page="home">
      <HomeCompare first={<Hero />} second={<HomeBase statement={about.statement} />} />
    </main>
  );
}
