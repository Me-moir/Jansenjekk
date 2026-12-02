import type { ReactNode } from "react";
import { cx } from "@/lib/hooks";
import { Icon } from "../system/Icon";
import { SmartLink } from "../system/SmartLink";
import s from "./Story.module.css";

/**
 * The rail that opens each Home chapter, with an optional link or note at the right.
 */
export function Chapter({
  link,
  aside,
}: {
  link?: { href: string; label: string };
  aside?: ReactNode;
}) {
  return (
    <div className={s.rail} data-rail>
      <span className={s.rule} data-rule aria-hidden="true" />
      {/* Where the rule meets the page's two long rules */}
      <span className={cx(s.cross, s.crossStart)} aria-hidden="true" />
      <span className={cx(s.cross, s.crossEnd)} aria-hidden="true" />
      {aside && (
        <span className={s.railAside} data-rail-item>
          {aside}
        </span>
      )}
      {link && (
        <SmartLink href={link.href} className={s.railLink} data-rail-item>
          {link.label}
          <Icon name="chevronRight" size={12} strokeWidth={2.2} />
        </SmartLink>
      )}
    </div>
  );
}
