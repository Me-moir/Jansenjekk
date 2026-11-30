"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { BootScreen } from "./BootScreen";
import { NavDock } from "./NavDock";
import { Pointer } from "./Pointer";
import { ScrollBeam } from "./ScrollBeam";
import { SmoothScroll } from "./SmoothScroll";
import { TextSelectionMenu } from "./TextSelectionMenu";
import { TransitionProvider } from "./Transition";

export function SiteFrame({ children }: { children: ReactNode }) {
  // The route segment, not the browser path: on the portal's own host "/" is the portal.
  if (useSelectedLayoutSegment() === "portal") {
    return (
      <>
        {children}
        <TextSelectionMenu surface="portal" />
      </>
    );
  }

  return (
    <>
      <TransitionProvider>
        <NavDock />
        <SmoothScroll>{children}</SmoothScroll>
        <ScrollBeam />
        <Pointer />
      </TransitionProvider>
      <BootScreen />
      <TextSelectionMenu surface="site" />
    </>
  );
}
