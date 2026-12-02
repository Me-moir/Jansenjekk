export type InlineSegment =
  | { type: "text"; text: string }
  | { type: "bold"; children: InlineSegment[] }
  | { type: "italic"; children: InlineSegment[] }
  | { type: "link"; href: string; children: InlineSegment[] };

const SAFE_URL_RE = /^(https?:\/\/|mailto:|tel:|\/|#)/i;

export function normalizeLinkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
  if (SAFE_URL_RE.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  return Boolean(trimmed) && SAFE_URL_RE.test(trimmed) && !/^(javascript|data|vbscript):/i.test(trimmed);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Parses inline Markdown (**bold**, *italic*, ***bold italic***, [label](url))
 * into a safe AST without allowing arbitrary HTML.
 */
export function parseInlineMarkdown(input: string, allowLinks = true): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let buffer = "";
  let i = 0;

  const flush = () => {
    if (buffer) {
      segments.push({ type: "text", text: buffer });
      buffer = "";
    }
  };

  while (i < input.length) {
    // Link: [label](url)
    if (allowLinks && input[i] === "[") {
      const closeBracket = input.indexOf("]", i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === "(") {
        const closeParen = input.indexOf(")", closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          const label = input.slice(i + 1, closeBracket);
          const rawHref = input.slice(closeBracket + 2, closeParen).trim();
          const href = isSafeHref(rawHref) ? rawHref : "";
          if (href) {
            flush();
            segments.push({
              type: "link",
              href,
              children: parseInlineMarkdown(label, false),
            });
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // Bold + Italic: ***text***
    if (input.startsWith("***", i)) {
      const close = input.indexOf("***", i + 3);
      if (close > i + 3) {
        flush();
        const inner = input.slice(i + 3, close);
        segments.push({
          type: "bold",
          children: [{ type: "italic", children: parseInlineMarkdown(inner, allowLinks) }],
        });
        i = close + 3;
        continue;
      }
    }

    // Bold: **text**
    if (input.startsWith("**", i)) {
      const close = input.indexOf("**", i + 2);
      if (close > i + 2) {
        flush();
        const inner = input.slice(i + 2, close);
        segments.push({
          type: "bold",
          children: parseInlineMarkdown(inner, allowLinks),
        });
        i = close + 2;
        continue;
      }
    }

    // Italic: *text* (not **)
    if (input[i] === "*" && input[i + 1] !== "*") {
      let close = input.indexOf("*", i + 1);
      while (close !== -1 && input[close + 1] === "*") {
        close = input.indexOf("*", close + 2);
      }
      if (close > i + 1) {
        flush();
        const inner = input.slice(i + 1, close);
        segments.push({
          type: "italic",
          children: parseInlineMarkdown(inner, allowLinks),
        });
        i = close + 1;
        continue;
      }
    }

    buffer += input[i];
    i += 1;
  }

  flush();
  return segments;
}

function segmentsToHtml(segments: InlineSegment[]): string {
  return segments
    .map((seg) => {
      switch (seg.type) {
        case "text":
          return escapeHtml(seg.text);
        case "bold":
          return `<strong>${segmentsToHtml(seg.children)}</strong>`;
        case "italic":
          return `<em>${segmentsToHtml(seg.children)}</em>`;
        case "link":
          return `<a href="${escapeHtml(seg.href)}" target="_blank" rel="noopener noreferrer">${segmentsToHtml(seg.children)}</a>`;
      }
    })
    .join("");
}

function segmentsToPlainText(segments: InlineSegment[]): string {
  return segments
    .map((seg) => (seg.type === "text" ? seg.text : segmentsToPlainText(seg.children)))
    .join("");
}

/**
 * Strips stored inline Markdown (**bold**, *italic*, [label](url)) to plain text.
 */
export function markdownToPlainText(markdown: string): string {
  if (!markdown) return "";
  return markdown
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => segmentsToPlainText(parseInlineMarkdown(line)))
    .join("\n");
}

/**
 * Converts stored inline Markdown into safe HTML for a contentEditable field.
 */
export function markdownToHtml(markdown: string, multiline: boolean): string {
  if (!markdown) return "";
  if (!multiline) {
    return segmentsToHtml(parseInlineMarkdown(markdown.replace(/\r?\n/g, " ")));
  }
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  return lines.map((line) => segmentsToHtml(parseInlineMarkdown(line))).join("<br>");
}

function wrapInlineMarker(content: string, marker: "**" | "*"): string {
  if (!content) return "";
  const leadingMatch = content.match(/^\s*/);
  const trailingMatch = content.match(/\s*$/);
  const leading = leadingMatch ? leadingMatch[0] : "";
  const trailing = trailingMatch ? trailingMatch[0] : "";
  const core = content.slice(leading.length, content.length - trailing.length);
  if (!core) return content;
  return `${leading}${marker}${core}${marker}${trailing}`;
}

function isBoldElement(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === "STRONG" || tag === "B") return true;
  const weight = el.style?.fontWeight;
  if (!weight) return false;
  if (weight === "bold" || weight === "bolder") return true;
  const numeric = Number(weight);
  return Number.isFinite(numeric) && numeric >= 600;
}

function isItalicElement(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === "EM" || tag === "I") return true;
  return el.style?.fontStyle === "italic" || el.style?.fontStyle === "oblique";
}

function serializeChildren(node: Node, multiline: boolean): string {
  let out = "";
  const children = Array.from(node.childNodes);

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType === Node.TEXT_NODE) {
      const raw = (child.textContent ?? "").replace(/\u00a0/g, " ");
      out += multiline ? raw : raw.replace(/\r?\n/g, " ");
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;
    const tag = el.tagName;

    if (tag === "BR") {
      if (multiline) {
        // Ignore a single trailing sentinel <br> browsers insert at the end of a block
        const isTrailingSentinel = i === children.length - 1 && out.endsWith("\n");
        if (!isTrailingSentinel) {
          out += "\n";
        }
      }
      continue;
    }

    const inner = serializeChildren(el, multiline);

    if (tag === "A") {
      const href = el.getAttribute("href") ?? "";
      if (inner && isSafeHref(href)) {
        out += `[${inner}](${href})`;
      } else {
        out += inner;
      }
      continue;
    }

    const bold = isBoldElement(el);
    const italic = isItalicElement(el);
    if (bold || italic) {
      let formatted = inner;
      if (italic) formatted = wrapInlineMarker(formatted, "*");
      if (bold) formatted = wrapInlineMarker(formatted, "**");
      out += formatted;
      continue;
    }

    if (tag === "DIV" || tag === "P" || tag === "LI") {
      if (multiline) {
        if (out.length > 0 && !out.endsWith("\n")) {
          out += "\n";
        }
        // An empty <div><br></div> represents a single empty line
        out += inner === "\n" ? "" : inner;
        if (i < children.length - 1 && !out.endsWith("\n")) {
          out += "\n";
        }
      } else {
        out += inner;
      }
      continue;
    }

    out += inner;
  }

  return out;
}

/**
 * Serializes a contentEditable element's DOM back into clean inline Markdown.
 */
export function htmlToMarkdown(root: HTMLElement, multiline: boolean): string {
  const result = serializeChildren(root, multiline);
  if (!multiline) {
    return result.replace(/\r?\n/g, " ");
  }
  // If the editor only contains a single browser-inserted <br>, treat it as empty
  if (root.textContent === "" && root.querySelectorAll("br").length <= 1) {
    return "";
  }
  return result;
}
