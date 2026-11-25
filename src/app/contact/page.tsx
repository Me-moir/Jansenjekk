import type { Metadata } from "next";
import { Contact } from "@/components/contact/Contact";
import { Footer } from "@/components/system/Footer";
import s from "../graphite.module.css";

export const metadata: Metadata = {
  title: "Contact",
  description: "Send a message through the portfolio or get in touch directly.",
};

export default function ContactPage() {
  return (
    <main className={s.page} tabIndex={-1} data-page="contact">
      <Contact />
      <Footer />
    </main>
  );
}
