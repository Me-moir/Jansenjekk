import { CompassIcon, HomeIcon } from "lucide-react";
import type { ReactNode } from "react";
import { SmartLink } from "@/components/system/SmartLink";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "./empty";
import s from "./not-found-2.module.css";

type StatusScreenProps = {
  /** The large figure that fades out at its base: "404", "500" … */
  code: string;
  /** What a screen reader announces in place of the bare code. */
  label: string;
  description: ReactNode;
  actions: ReactNode;
  /** A small mono readout under the actions, such as an error digest. */
  detail?: ReactNode;
};

/** The shared layout for every error page: 404, runtime errors and the global fallback. */
export function StatusScreen({ code, label, description, actions, detail }: StatusScreenProps) {
  return (
    <main id="main" tabIndex={-1} className={s.page}>
      <Empty>
        <EmptyHeader>
          <EmptyTitle className={s.code}>
            <span aria-hidden="true">{code}</span>
            <span className="visually-hidden">{label}</span>
          </EmptyTitle>
          <EmptyDescription className={s.description}>{description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className={s.actions}>{actions}</div>
          {detail ? <p className={s.detail}>{detail}</p> : null}
        </EmptyContent>
      </Empty>
    </main>
  );
}

/** Class names for the two button styles, so routes can put them on any link or button. */
export const statusButton = {
  primary: `btn btn-primary ${s.button}`,
  outline: `btn ${s.button} ${s.outline}`,
};

export function NotFound() {
  return (
    <StatusScreen
      code="404"
      label="Page not found"
      description={
        <>
          The page you&apos;re looking for might have been <br className={s.break} />
          moved or doesn&apos;t exist.
        </>
      }
      actions={
        <>
          <SmartLink href="/" className={statusButton.primary}>
            <HomeIcon aria-hidden="true" className={s.icon} />
            Go Home
          </SmartLink>
          <SmartLink href="/work" className={statusButton.outline}>
            <CompassIcon aria-hidden="true" className={s.icon} />
            Explore
          </SmartLink>
        </>
      }
    />
  );
}
