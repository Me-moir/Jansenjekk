import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { siteDescription } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: site.shortName,
    description: siteDescription,
    start_url: "/",
    display: "standalone",
    background_color: "#f4f5f8",
    theme_color: "#a30e20",
    icons: [
      { src: "/icon.png", sizes: "64x64", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
