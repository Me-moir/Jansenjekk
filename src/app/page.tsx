import { Hero } from "@/components/home/Hero";
import { HomeBase } from "@/components/home/HomeBase";
import { HomeCompare } from "@/components/home/HomeCompare";

export default function Home() {
  return (
    <main tabIndex={-1} data-page="home">
      <HomeCompare first={<Hero />} second={<HomeBase />} />
    </main>
  );
}
