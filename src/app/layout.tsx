// Global tokens load first so component styles can build on (and override) them.
import "./globals.css";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { BootScreen } from "@/components/system/BootScreen";
import { NavDock } from "@/components/system/NavDock";
import { Pointer } from "@/components/system/Pointer";
import { ScrollBeam } from "@/components/system/ScrollBeam";
import { SmoothScroll } from "@/components/system/SmoothScroll";
import { TransitionProvider } from "@/components/system/Transition";
import { site } from "@/content/site";
import { themeScript } from "@/lib/theme-script";

/* Geist, Vercel's typeface: the voice of the whole site. */
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

/* Geist Mono for instrument readouts only. */
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${site.name}, ${site.role.toLowerCase()}`,
    template: `%s | ${site.name}`,
  },
  description: `${site.name} is a ${site.role.toLowerCase()} and UI/UX architect in ${site.city}, ${site.country}, studying ${site.education.degree} at the ${site.education.school}.`,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="crimson"
      data-mode="light"
      className={`${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <TransitionProvider>
          <NavDock />
          <SmoothScroll>{children}</SmoothScroll>
          <ScrollBeam />
          <Pointer />
        </TransitionProvider>
        <BootScreen />
      </body>
    </html>
  );
}
