import { projectPreviewImage } from "@/content/captures";
import { getPublishedPortfolio } from "@/lib/portfolio-content";
import { Footer } from "./Footer";

export async function PublishedFooter() {
  const { email, files, socials, work } = await getPublishedPortfolio();
  return (
    <Footer
      email={email}
      files={files}
      socialLinks={socials}
      workLinks={work.map(({ name, slug, visitUrl, tagline, preview }) => ({
        name, slug, visitUrl, tagline,
        image: projectPreviewImage(preview?.slug),
      }))}
    />
  );
}
