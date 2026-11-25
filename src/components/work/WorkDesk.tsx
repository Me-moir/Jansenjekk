"use client";

import { projects } from "@/content/projects";
import { useMediaQuery } from "@/lib/hooks";
import { Desktop } from "./Desktop";
import { Switcher } from "./Switcher";
import s from "./WorkDesk.module.css";

export function WorkDesk() {
  // null until the browser answers, so neither layout flashes on load.
  const wide = useMediaQuery("(min-width: 900px)", null);

  return (
    <section className={s.desk} aria-labelledby="work-title">
      <div className={s.card}>
        <div className="wallpaper" />
        <header className={s.head}>
          <h1 id="work-title">Work</h1>
          <p>
            {projects.length === 2 ? "Two" : projects.length} live systems.{" "}
            {wide === false
              ? "Tap one to open it, then scroll and follow its links."
              : "Drag and resize the windows, scroll the pages and follow their links."}
          </p>
        </header>
        {wide === true && <Desktop />}
        {wide === false && <Switcher />}
      </div>
    </section>
  );
}
