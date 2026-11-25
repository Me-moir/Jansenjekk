import type { Metadata } from "next";
import { Privacy } from "@/components/privacy/Privacy";
import { Footer } from "@/components/system/Footer";
import s from "../graphite.module.css";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How this portfolio handles contact messages, browser preferences, and external previews.",
};

export default function PrivacyPage() {
  return (
    <main id="main" className={s.page} tabIndex={-1} data-page="privacy">
      <Privacy />
      <Footer />
    </main>
  );
}
