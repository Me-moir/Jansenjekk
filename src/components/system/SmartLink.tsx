"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ComponentProps } from "react";
import { scrollToTarget } from "@/lib/smoother";
import { usePageTransition } from "./Transition";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * A Link for every internal destination. Other pages open with a smooth
 * client-side content transition (no reload); targets on the current page
 * scroll there smoothly through ScrollSmoother.
 */
export function SmartLink({ href, onClick, onNavigate, ...rest }: Props) {
  const pathname = usePathname();
  const go = usePageTransition();
  const origin = useRef<HTMLElement | null>(null);
  const [beforeHash, hash] = href.split("#");
  const path = beforeHash.split("?")[0];
  const samePage = (path === "" ? pathname : path) === pathname && !beforeHash.includes("?");

  return (
    <Link
      href={href}
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        origin.current = event.currentTarget;
        if (event.defaultPrevented || !samePage) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (hash) {
          scrollToTarget(`#${hash}`);
          window.history.replaceState(null, "", `${pathname}#${hash}`);
        } else {
          scrollToTarget(0);
          window.history.replaceState(null, "", pathname);
        }
      }}
      onNavigate={(event) => {
        onNavigate?.(event);
        if (samePage) return;
        event.preventDefault();
        void go(href, { origin: origin.current });
      }}
    />
  );
}
