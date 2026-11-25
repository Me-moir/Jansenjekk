import type { Metadata } from "next";
import { About } from "@/components/about/About";
import { Footer } from "@/components/system/Footer";
import s from "../graphite.module.css";

export const metadata: Metadata = {
  title: "About",
  description: "Critical systems analyst and developer, UI/UX architect, studying BS Information Systems at the University of Santo Tomas.",
};

export default function AboutPage() {
  return (
    <main className={s.page} tabIndex={-1} data-page="about">
      <About />
      <Footer />
    </main>
  );
}
