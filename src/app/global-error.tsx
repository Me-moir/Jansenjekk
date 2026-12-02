"use client"; // Error boundaries must be Client Components

import "./globals.css";
import { Geist, Geist_Mono } from "next/font/google";
import { HomeIcon, RotateCwIcon } from "lucide-react";
import { useEffect } from "react";
import { StatusScreen, statusButton } from "@/components/ui/not-found-2";
import { themeScript } from "@/lib/theme-script";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

/*
 * The last-resort fallback when the root layout itself fails. It replaces the
 * whole document, so it brings its own <html>, styles, fonts and theme, and
 * links do a full reload rather than a client transition.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <html
      lang="en"
      data-theme="obsidian"
      data-mode="light"
      data-boot="skip"
      className={`${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <title>Something went wrong</title>
        <StatusScreen
          code="500"
          label="Something went wrong"
          description={
            <>
              The site hit an error it couldn&apos;t recover from. <br />
              Try again, or reload the home page.
            </>
          }
          actions={
            <>
              <button type="button" onClick={() => retry()} className={statusButton.primary}>
                <RotateCwIcon aria-hidden="true" width={16} height={16} />
                Try again
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point here */}
              <a href="/" className={statusButton.outline}>
                <HomeIcon aria-hidden="true" width={16} height={16} />
                Go Home
              </a>
            </>
          }
          detail={digest ? `ref ${digest}` : undefined}
        />
      </body>
    </html>
  );
}
