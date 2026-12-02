import { Fragment, type ReactNode } from "react";
import { parseInlineMarkdown, type InlineSegment } from "@/lib/rich-text";

type RenderText = (text: string, inLink: boolean) => ReactNode;

function renderSegments(segments: InlineSegment[], keyPrefix: string, renderText?: RenderText, inLink = false): ReactNode[] {
  return segments.map((seg, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (seg.type) {
      case "text":
        return <Fragment key={key}>{renderText ? renderText(seg.text, inLink) : seg.text}</Fragment>;
      case "bold":
        return <strong key={key}>{renderSegments(seg.children, key, renderText, inLink)}</strong>;
      case "italic":
        return <em key={key}>{renderSegments(seg.children, key, renderText, inLink)}</em>;
      case "link": {
        const external = /^https?:\/\//i.test(seg.href);
        return (
          <a
            key={key}
            href={seg.href}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            style={{ textDecoration: "underline", textUnderlineOffset: "2px" }}
          >
            {renderSegments(seg.children, key, renderText, true)}
          </a>
        );
      }
    }
  });
}

export function FormattedText({ text, renderText }: { text: string; renderText?: RenderText }) {
  if (!text) return null;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {renderSegments(parseInlineMarkdown(line), `l${i}`, renderText)}
        </Fragment>
      ))}
    </>
  );
}
