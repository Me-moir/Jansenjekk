import type { ReactNode } from "react";
import { givenNames } from "@/content/site";
import { FooterWordmark } from "./FooterWordmark";
import s from "./Footer.module.css";

export function FooterClosing({ children }: { children?: ReactNode }) {
  return (
    <div className={s.closing}>
      <div className={s.mark}>
        <FooterWordmark text={givenNames} />
      </div>
      <div className={s.panel}>
        <div className={s.edge} aria-hidden="true" />
        <div className={s.spot} aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
