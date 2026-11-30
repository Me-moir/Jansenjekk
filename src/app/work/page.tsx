import { getPublishedPortfolio } from "@/lib/portfolio-content";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { PublishedFooter } from "@/components/system/PublishedFooter";
import { Showcase } from "@/components/work/Showcase";
import s from "../graphite.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Work",
  description:
    "UST RankTrack, the PRESTIGE Portal, COMET and the Notus Regalia corporate website, each in its own section and browser window, with a case study for each.",
  path: "/work",
  type: "website",
});

export default async function WorkPage() {
  const { work } = await getPublishedPortfolio();
  return (
    <main id="main" className={s.page} tabIndex={-1} data-page="work">
      <Showcase projects={work} />
      <PublishedFooter />
    </main>
  );
}
