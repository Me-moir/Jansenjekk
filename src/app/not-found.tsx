import { SmartLink } from "@/components/system/SmartLink";
import s from "./not-found.module.css";

export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className={s.page}>
      <div className={s.card}>
        <div className="wallpaper" />
        <div className={`glass ${s.panel}`}>
          <p className={s.code}>404</p>
          <h1 className={s.title}>No signal at this address</h1>
          <p className={s.text}>This page doesn&apos;t exist. The link may be old, or the address may have a typo.</p>
          <SmartLink href="/" className="btn btn-primary">
            Go to the home screen
          </SmartLink>
        </div>
      </div>
    </main>
  );
}
