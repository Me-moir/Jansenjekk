import type { Metadata } from "next";
import { Footer } from "@/components/system/Footer";
import { Showcase } from "@/components/work/Showcase";
import s from "../graphite.module.css";

export const metadata: Metadata = {
  title: "Work",
  description:
    "UST RankTrack, the PRESTIGE Portal, COMET and the Notus Regalia corporate website, each in its own section and browser window, with a case study for each.",
};

export default function WorkPage() {
  return (
    <main className={s.page} tabIndex={-1} data-page="work">
      <Showcase />
      <Footer />
    </main>
  );
}
