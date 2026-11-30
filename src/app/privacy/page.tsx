import { getPublishedPortfolio } from "@/lib/portfolio-content";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Privacy } from "@/components/privacy/Privacy";
import { PublishedFooter } from "@/components/system/PublishedFooter";
import s from "../graphite.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy",
  description:
    "How this portfolio handles contact messages, browser preferences, and external previews.",
  path: "/privacy",
  type: "website",
});

export default async function PrivacyPage() {
  const { email } = await getPublishedPortfolio();
  return (
    <main id="main" className={s.page} tabIndex={-1} data-page="privacy">
      <Privacy email={email} />
      <PublishedFooter />
    </main>
  );
}
