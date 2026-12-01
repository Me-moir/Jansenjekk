import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/system/Icon";
import { RippleGrid } from "@/components/work/RippleGrid";
import { site } from "@/content/site";
import { formatCoordinates } from "@/lib/hud";
import { signIn, signOut } from "./actions";
import {
  DtgClock,
  GoogleSignInButton,
  PortalNav,
  SignOutButton,
} from "./PortalChrome";
import type { ContentTab } from "./portal-tabs";
import { PORTFOLIO_URL, portalPath } from "@/lib/portal-path";
import s from "./portal.module.css";

export type PortalView = "inbox" | "content" | "socials" | "files";

const COORDS = formatCoordinates(site.coordinates);

export function PortalSignIn({ alert, ready }: { alert: string | null; ready: boolean }) {
  return (
    <div className={s.loginPage}>
      <RippleGrid className={s.loginGrid} />

      <header className={s.loginBar}>
        <a href={PORTFOLIO_URL} className={s.backLink}>
          <Icon name="chevronLeft" size={15} />
          <span>Portfolio</span>
        </a>
      </header>

      <main className={s.loginMain} id="main" tabIndex={-1}>
        <div className={s.loginFrame}>
          <section className={s.loginCard} aria-labelledby="sign-in-title">
            <span className={s.loginCardEdge} aria-hidden="true" />
            <div className={s.loginCardBody}>
              <div className={s.loginHead}>
                <span className={s.kicker}>Restricted Access</span>
                <h1 id="sign-in-title">Master Portal</h1>
                <p className={s.loginSub}>
                  Sign in with your authorized Google account to manage inquiries, content, and assets.
                </p>
              </div>

              {alert && (
                <p className={s.loginAlert} role="alert">
                  <Icon name="info" size={15} />
                  <span>{alert}</span>
                </p>
              )}

              <form action={signIn} className={s.loginForm}>
                <GoogleSignInButton disabled={!ready} />
              </form>
            </div>

            <div className={s.loginCardFoot}>
              <Icon name="lock" size={13} />
              <span>Protected by Google OAuth · Owner session</span>
            </div>
          </section>
        </div>
      </main>

      <footer className={s.loginFoot} aria-hidden="true">
        <span>{COORDS}</span>
        <DtgClock />
      </footer>
    </div>
  );
}

export function PortalWorkspace({
  view,
  initialTab,
  inquiriesCount,
  children,
}: {
  view: PortalView;
  initialTab: ContentTab;
  inquiriesCount: number | null;
  children: ReactNode;
}) {
  return (
    <div className={s.workspace}>
      <RippleGrid className={s.workspaceGrid} />
      <aside className={s.sidebar} aria-label="Portal">
        <div className={s.sidebarHead}>
          <Link href={portalPath()} className={s.brand}>
            <span>Portal</span>
          </Link>
          <form action={signOut}>
            <SignOutButton />
          </form>
        </div>

        <PortalNav view={view} initialTab={initialTab} inquiriesCount={inquiriesCount} />
      </aside>

      <div className={s.sheetWrap}>
        <main className={s.main} id="main" tabIndex={-1}>
          <div className={s.mainInner}>{children}</div>
        </main>
      </div>
    </div>
  );
}
