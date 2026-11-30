import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getPortalOwner, portalAuthReady } from "@/lib/portal-auth";
import { loadPortfolio, loadPortfolioAssetMetadata, loadPortfolioAssets } from "@/lib/portfolio-content";
import { portfolioDatabase } from "@/lib/supabase-server";
import { PortalEditor, PortalFiles, PortalSocials } from "./PortalEditor";
import { PortalInbox, type PortalInquiry } from "./PortalInbox";
import { PortalSignIn, PortalWorkspace, type PortalView } from "./PortalScreens";
import { parseContentTab, type ContentTab } from "./portal-tabs";
import s from "./portal.module.css";

const PAGE_SIZE = 20;
type Query = Promise<{ status?: string; page?: string; view?: string; tab?: string }>;

export const metadata: Metadata = {
  title: "Master Portal",
  robots: { index: false, follow: false, nocache: true },
};

export default function PortalPage({ searchParams }: { searchParams: Query }) {
  return (
    <div className={s.shell}>
      <Suspense
        fallback={
          <main id="main" className={s.loading} tabIndex={-1}>
            <span className={s.spinner} role="status" aria-label="Loading portal" />
          </main>
        }
      >
        <PortalContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function getInquiryCount() {
  const db = portfolioDatabase();
  if (!db) return null;
  const res = await db.from("contact_submissions").select("id", { count: "exact", head: true });
  return !res.error ? (res.count ?? 0) : null;
}

async function PortalContent({ searchParams }: { searchParams: Query }) {
  await connection();
  const [owner, query] = await Promise.all([getPortalOwner(), searchParams]);

  if (!owner) {
    const status = query.status;
    const ready = portalAuthReady();
    const alert =
      status === "denied"
        ? "This Google account doesn’t have access, or the link expired."
        : status === "limited"
          ? "Too many attempts. Try again in a few minutes."
          : !ready || status === "unavailable"
            ? "Sign-in is currently unavailable."
            : null;

    return <PortalSignIn alert={alert} ready={ready} />;
  }

  const view: PortalView =
    query.view === "content" || query.view === "socials" || query.view === "files" ? query.view : "inbox";
  const initialTab = parseContentTab(query.tab);
  const inquiriesCount = await getInquiryCount();

  return (
    <PortalWorkspace view={view} initialTab={initialTab} inquiriesCount={inquiriesCount}>
      {view === "inbox" && (
        <>
          <header className={s.pageBar}>
            <h1>Inquiries</h1>
          </header>
          <Inbox page={query.page} />
        </>
      )}

      {view === "content" && <ContentEditor initialTab={initialTab} />}

      {view === "socials" && <SocialsEditor />}

      {view === "files" && (
        <>
          <header className={s.pageBar}>
            <h1>Files</h1>
          </header>
          <FilesEditor />
        </>
      )}
    </PortalWorkspace>
  );
}

async function Inbox({ page }: { page?: string }) {
  const db = portfolioDatabase();
  const number = typeof page === "string" && /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1;
  const start = (number - 1) * PAGE_SIZE;
  const result = await db
    ?.from("contact_submissions")
    .select("id,created_at,first_name,last_name,email,reason,message", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + PAGE_SIZE);

  if (!result || result.error) {
    return (
      <div className={s.empty} role="alert">
        <p>Could not load inquiries.</p>
      </div>
    );
  }

  const rows = result.data as PortalInquiry[];
  const hasNext = rows.length > PAGE_SIZE && number < 9999;
  const inquiries = rows.slice(0, PAGE_SIZE);
  const totalCount = result.count ?? inquiries.length;

  return (
    <PortalInbox
      inquiries={inquiries}
      page={number}
      totalCount={totalCount}
      pageSize={PAGE_SIZE}
      hasNext={hasNext}
    />
  );
}

async function ContentEditor({ initialTab }: { initialTab: ContentTab }) {
  const snapshot = await loadPortfolio().catch(() => null);
  return snapshot ? (
    <PortalEditor initial={snapshot.document} initialRevision={snapshot.revision} initialTab={initialTab} />
  ) : (
    <div className={s.empty} role="alert">
      <p>Could not load portfolio content.</p>
    </div>
  );
}

async function SocialsEditor() {
  const [snapshot, paths] = await Promise.all([
    loadPortfolio().catch(() => null),
    loadPortfolioAssets().catch(() => null),
  ]);
  if (!snapshot || !paths) {
    return (
      <div className={s.empty} role="alert">
        <p>Could not load socials.</p>
      </div>
    );
  }
  return (
    <PortalSocials
      initial={snapshot.document}
      initialRevision={snapshot.revision}
      uploaded={Object.keys(paths)}
    />
  );
}

async function FilesEditor() {
  const assets = await loadPortfolioAssetMetadata().catch(() => null);
  if (!assets) {
    return (
      <div className={s.empty} role="alert">
        <p>Could not load files.</p>
      </div>
    );
  }
  return <PortalFiles assets={assets} />;
}
