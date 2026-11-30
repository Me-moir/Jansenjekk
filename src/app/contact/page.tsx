import { getPublishedPortfolio } from "@/lib/portfolio-content";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Contact } from "@/components/contact/Contact";
import { PublishedFooter } from "@/components/system/PublishedFooter";
import s from "../graphite.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description:
    "Contact Jansen Jekk Tesnado about systems analysis, full-stack development, business intelligence or UI/UX work. Send a message or reach out by email or LinkedIn.",
  path: "/contact",
  type: "website",
});

export default async function ContactPage() {
  const { email, socials } = await getPublishedPortfolio();
  return (
    <main id="main" className={s.page} tabIndex={-1} data-page="contact">
      <Contact email={email} linkedin={socials.linkedin.url} />
      <PublishedFooter />
    </main>
  );
}
