import type { ReactNode } from "react";
import { HoverPreviewTrigger, type HoverPreviewItem } from "@/components/ui/hover-preview";
import { FormattedText } from "../system/FormattedText";

export const aboutPreviews = {
  university: {
    title: "University of Santo Tomas",
    subtitle: "BS Information Systems, major in Business Analytics",
    image: "/hero/ust-seal.webp",
    imageFit: "contain",
  },
  notus: {
    title: "Notus Regalia",
    subtitle: "Founder and CEO",
    image: "/work/notus-regalia/home-desktop-0.webp",
  },
  palantir: {
    title: "Palantir",
    subtitle: "Foundry & AIP certifications",
    image: "/skills/palantir.svg",
    imageFit: "contain",
  },
  comelec: {
    title: "UST Central Comelec",
    subtitle: "Secretary (Executive)",
    image: "/work/comelec/home-desktop-0.webp",
  },
} satisfies Record<string, HoverPreviewItem>;

// Each capture maps to the corresponding preview key.
const previewKeys = ["university", "notus", "palantir", "comelec"] as const;
const mentions = /\b(?:(University\s+of\s+Santo\s+Tomas)\b|(Notus\s+Regalia)\b|(Palantir(?:\s+Technologies)?)\b|((?:UST\s+)?Central\s+(?:Comelec|Commission\s+on\s+Elections)\b(?:\s+\(COMELEC\))?))/gi;

function renderMentions(text: string, inControl: boolean): ReactNode {
  const parts: ReactNode[] = [];
  let offset = 0;

  for (const match of text.matchAll(mentions)) {
    const key = previewKeys[match.slice(1).findIndex(Boolean)];
    if (!key) continue;
    parts.push(
      text.slice(offset, match.index),
      <HoverPreviewTrigger key={match.index} itemKey={key} subtitle={aboutPreviews[key].subtitle} inControl={inControl}>
        {match[0]}
      </HoverPreviewTrigger>,
    );
    offset = match.index + match[0].length;
  }

  if (offset === 0) return text;
  return [...parts, text.slice(offset)];
}

export function AboutPreviewText({ text, formatted = false, inControl = false }: {
  text: string;
  formatted?: boolean;
  inControl?: boolean;
}) {
  return formatted
    ? <FormattedText text={text} renderText={(value, inLink) => renderMentions(value, inControl || inLink)} />
    : renderMentions(text, inControl);
}
