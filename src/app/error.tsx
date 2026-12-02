"use client"; // Error boundaries must be Client Components

import { HomeIcon, RotateCwIcon } from "lucide-react";
import { useEffect } from "react";
import { SmartLink } from "@/components/system/SmartLink";
import { StatusScreen, statusButton } from "@/components/ui/not-found-2";

/* Catches runtime errors in any page below the root layout; the nav dock stays. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <StatusScreen
      code="500"
      label="Something went wrong"
      description={
        <>
          Something broke while loading this page. <br />
          Try again, or head back home.
        </>
      }
      actions={
        <>
          <button type="button" onClick={() => retry()} className={statusButton.primary}>
            <RotateCwIcon aria-hidden="true" width={16} height={16} />
            Try again
          </button>
          <SmartLink href="/" className={statusButton.outline}>
            <HomeIcon aria-hidden="true" width={16} height={16} />
            Go Home
          </SmartLink>
        </>
      }
      detail={digest ? `ref ${digest}` : undefined}
    />
  );
}
