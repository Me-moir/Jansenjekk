import type { Metadata } from "next";
import { site } from "@/content/site";
import { type InlineSegment, parseInlineMarkdown } from "@/lib/rich-text";

/**
 * The public origin every canonical, sitemap and share-card URL is built on.
 * Set NEXT_PUBLIC_SITE_URL to the production domain; on Vercel it falls back
 * to the project's production URL, and to localhost in development.
 */
function resolveSiteUrl() {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  ];
  for (const value of candidates) {
    if (value && URL.canParse(value)) return new URL(value).origin;
  }
  return "http://localhost:3000";
}

export const siteUrl = resolveSiteUrl();
export const absoluteUrl = (path = "/") => new URL(path, siteUrl).toString();

/** Home page title, as it reads in search results and the browser tab. */
/** Short name every inner page title ends with: "Work | Jansen Jekk". */
/** The one site name Google should show above the URL; every site-name signal uses it. */
export const siteName = "Jansen Jekk";
export const titleSuffix = siteName;

export const siteTitle = "Jansen Jekk: Engineering Gravitational Problems";
export const siteDescription = `${site.name} (${site.legalName}) is a ${site.role.toLowerCase()} and UI/UX architect in ${site.city}, ${site.country}, studying ${site.education.degree} (${site.education.major}) at the ${site.education.school}.`;

export const seoKeywords = [
  site.name,
  ...site.aliases,
  "portfolio",
  "systems analyst",
  "full-stack developer",
  "UI/UX designer",
  "business intelligence",
  "Next.js developer",
  "University of Santo Tomas",
  "BS Information Systems",
  `${site.city} ${site.country}`,
];

/** Same-as links that identify the person across the web. */
export const sameAs = ([site.linkedin, site.profiles.github, site.profiles.instagram, site.profiles.crunchbase] as (string | null)[]).filter(
  (url): url is string => Boolean(url),
);

/**
 * Metadata for one public page: title, description, canonical URL and the
 * matching Open Graph / Twitter fields. Metadata merges shallowly, so the
 * nested objects repeat the site-wide values instead of inheriting them.
 */
export function pageMetadata({
  title,
  description,
  path,
  type = "website",
}: {
  title: string;
  description: string;
  path: `/${string}`;
  type?: "website" | "article" | "profile";
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      siteName,
      locale: "en_PH",
      url: path,
      title: `${title} | ${titleSuffix}`,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${titleSuffix}`,
      description,
    },
  };
}

/** Portal text may carry inline markdown; search snippets need it plain. */
export function plainText(markdown: string) {
  const flatten = (segments: InlineSegment[]): string =>
    segments.map((seg) => (seg.type === "text" ? seg.text : flatten(seg.children))).join("");
  return flatten(parseInlineMarkdown(markdown)).replace(/\s+/g, " ").trim();
}

/** Plain text cut at a word boundary to fit a search snippet (~160 chars). */
export function snippet(markdown: string, max = 160) {
  const text = plainText(markdown);
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\s]+$/, "")}…`;
}

/** Serializes structured data for a <script type="application/ld+json">, escaping `<`. */
export function jsonLd(data: object) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}

export const personId = `${siteUrl}/#person`;
export const websiteId = `${siteUrl}/#website`;

export const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": personId,
      name: site.name,
      legalName: site.legalName,
      givenName: "Jansen Jekk",
      familyName: "Tesnado",
      alternateName: [...site.aliases, site.shortName],
      url: absoluteUrl("/"),
      image: absoluteUrl("/profile.jpg"),
      jobTitle: site.role,
      description: siteDescription,
      ...(site.email ? { email: `mailto:${site.email}` } : {}),
      address: {
        "@type": "PostalAddress",
        addressLocality: site.city,
        addressCountry: "PH",
      },
      alumniOf: {
        "@type": "CollegeOrUniversity",
        name: site.education.school,
        sameAs: "https://www.ust.edu.ph/",
      },
      knowsAbout: site.aboutRoles,
      sameAs,
    },
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: absoluteUrl("/"),
      // Google reads the site name shown above the URL from these two.
      name: siteName,
      alternateName: [site.name, site.legalName],
      description: siteDescription,
      inLanguage: "en",
      author: { "@id": personId },
      publisher: { "@id": personId },
    },
  ],
};
