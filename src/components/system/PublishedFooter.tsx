import { getPublishedPortfolio } from "@/lib/portfolio-content";
import { Footer } from "./Footer";

export async function PublishedFooter() {
  const { email, socials, work } = await getPublishedPortfolio();
  return <Footer email={email} socialLinks={socials} workLinks={work.map(({ name, slug }) => ({ name, slug }))} />;
}
