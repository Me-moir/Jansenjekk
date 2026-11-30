"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/hooks";
import { normalizeLinkUrl } from "@/lib/rich-text";
import { Icon } from "./Icon";
import s from "./TextSelectionMenu.module.css";

type PlainTextField = HTMLInputElement | HTMLTextAreaElement;

const TEXT_INPUT_TYPES = new Set(["", "text", "search", "url", "email", "tel"]);
const VIEWPORT_MARGIN = 8;

type MenuTarget =
  | {
      kind: "rich";
      root: HTMLElement;
      range: Range;
      selectedText: string;
      readOnly: boolean;
      boldActive: boolean;
      italicActive: boolean;
      existingHref: string;
    }
  | {
      kind: "plain";
      el: PlainTextField;
      start: number;
      end: number;
      selectedText: string;
      readOnly: boolean;
    };

interface MenuState {
  target: MenuTarget;
  anchorX: number;
  anchorY: number;
  mode: "menu" | "link";
}

function isPlainTextField(node: EventTarget | null): node is PlainTextField {
  if (node instanceof HTMLTextAreaElement) {
    return !node.disabled && node.dataset.textMenuIgnore === undefined;
  }
  if (node instanceof HTMLInputElement) {
    const type = (node.getAttribute("type") ?? "text").toLowerCase();
    return TEXT_INPUT_TYPES.has(type) && !node.disabled && node.dataset.textMenuIgnore === undefined;
  }
  return false;
}

function findRichEditableRoot(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Node)) return null;
  const el = node instanceof HTMLElement ? node : node.parentElement;
  if (!el) return null;
  const editable = el.closest<HTMLElement>('[contenteditable="true"]');
  if (!editable || editable.dataset.textMenuIgnore !== undefined) return null;
  if (editable.getAttribute("aria-disabled") === "true" || editable.closest("fieldset:disabled")) {
    return null;
  }
  return editable;
}

function closestTagInRoot(node: Node, root: HTMLElement, tags: string[]): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur instanceof HTMLElement && tags.includes(cur.tagName)) {
      return cur;
    }
    cur = cur.parentNode;
  }
  return null;
}

function detectRichState(root: HTMLElement, range: Range) {
  let boldActive = false;
  let italicActive = false;
  try {
    boldActive = document.queryCommandState("bold");
    italicActive = document.queryCommandState("italic");
  } catch {
    boldActive = Boolean(closestTagInRoot(range.commonAncestorContainer, root, ["STRONG", "B"]));
    italicActive = Boolean(closestTagInRoot(range.commonAncestorContainer, root, ["EM", "I"]));
  }
  const anchor =
    closestTagInRoot(range.commonAncestorContainer, root, ["A"]) ??
    closestTagInRoot(range.startContainer, root, ["A"]);
  const existingHref = anchor?.getAttribute("href") ?? "";
  return { boldActive, italicActive, existingHref };
}

function restoreRichSelection(root: HTMLElement, range: Range) {
  root.focus({ preventScroll: true });
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
}

async function copyTextToClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fall through to execCommand copy fallback
  }
  try {
    document.execCommand("copy");
  } catch {
    // Ignore clipboard failure in restricted environments
  }
}

export function TextSelectionMenu({ surface = "site" }: { surface?: "site" | "portal" }) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [linkUrl, setLinkUrl] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenu((prev) => {
      if (restoreFocus && prev) {
        if (prev.target.kind === "rich" && prev.target.root.isConnected) {
          restoreRichSelection(prev.target.root, prev.target.range);
        } else if (prev.target.kind === "plain" && prev.target.el.isConnected) {
          prev.target.el.focus({ preventScroll: true });
          prev.target.el.setSelectionRange(prev.target.start, prev.target.end);
        }
      }
      return null;
    });
    setLinkUrl("");
  }, []);

  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (menuRef.current && target instanceof Node && menuRef.current.contains(target)) {
        return;
      }

      // 1. Check rich contentEditable text fields
      const richRoot = findRichEditableRoot(target);
      if (richRoot) {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
          setMenu(null);
          return;
        }
        const range = sel.getRangeAt(0);
        if (!richRoot.contains(range.commonAncestorContainer)) {
          setMenu(null);
          return;
        }
        const selectedText = range.toString();
        if (!selectedText.length) {
          setMenu(null);
          return;
        }

        event.preventDefault();
        const cloned = range.cloneRange();
        const { boldActive, italicActive, existingHref } = detectRichState(richRoot, cloned);
        setLinkUrl("");
        setPosition({ left: event.clientX, top: event.clientY });
        setMenu({
          target: {
            kind: "rich",
            root: richRoot,
            range: cloned,
            selectedText,
            readOnly: richRoot.getAttribute("aria-readonly") === "true",
            boldActive,
            italicActive,
            existingHref,
          },
          anchorX: event.clientX,
          anchorY: event.clientY,
          mode: "menu",
        });
        return;
      }

      // 2. Check plain native text inputs / textareas
      if (isPlainTextField(target)) {
        const start = target.selectionStart;
        const end = target.selectionEnd;
        if (start === null || end === null || end <= start) {
          setMenu(null);
          return;
        }
        const selectedText = target.value.slice(start, end);
        if (!selectedText.length) {
          setMenu(null);
          return;
        }

        event.preventDefault();
        setLinkUrl("");
        setPosition({ left: event.clientX, top: event.clientY });
        setMenu({
          target: {
            kind: "plain",
            el: target,
            start,
            end,
            selectedText,
            readOnly: target.readOnly,
          },
          anchorX: event.clientX,
          anchorY: event.clientY,
          mode: "menu",
        });
        return;
      }

      setMenu(null);
    };

    document.addEventListener("contextmenu", handleContextMenu);
    return () => document.removeEventListener("contextmenu", handleContextMenu);
  }, []);

  useEffect(() => {
    if (!menu) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };

    const handleScroll = (event: Event) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      closeMenu(false);
    };

    const handleResize = () => closeMenu(false);

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [menu, closeMenu]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - rect.width - VIEWPORT_MARGIN);
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - rect.height - VIEWPORT_MARGIN);
    const nextLeft = Math.min(Math.max(VIEWPORT_MARGIN, menu.anchorX), maxLeft);
    const nextTop = Math.min(Math.max(VIEWPORT_MARGIN, menu.anchorY), maxTop);
    setPosition({ left: nextLeft, top: nextTop });
  }, [menu]);

  useEffect(() => {
    if (menu?.mode === "link") {
      linkInputRef.current?.focus();
      linkInputRef.current?.select();
    }
  }, [menu?.mode]);

  if (!menu || typeof document === "undefined") return null;

  const canFormat = menu.target.kind === "rich" && !menu.target.readOnly;
  const boldActive = menu.target.kind === "rich" ? menu.target.boldActive : false;
  const italicActive = menu.target.kind === "rich" ? menu.target.italicActive : false;

  const keepSelectionOnMouseDown = (event: ReactMouseEvent) => {
    event.preventDefault();
  };

  const handleCopy = () => {
    void copyTextToClipboard(menu.target.selectedText);
    closeMenu(true);
  };

  const applyRichCommand = (command: "bold" | "italic") => {
    if (menu.target.kind !== "rich" || menu.target.readOnly) return;
    const { root, range } = menu.target;
    restoreRichSelection(root, range);
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch {
      // Ignore if unsupported
    }
    document.execCommand(command);
    root.dispatchEvent(new Event("input", { bubbles: true }));
    closeMenu(false);
  };

  const openLinkEditor = () => {
    if (menu.target.kind !== "rich" || menu.target.readOnly) return;
    setLinkUrl(menu.target.existingHref);
    setMenu((prev) => (prev ? { ...prev, mode: "link" } : null));
  };

  const handleLinkSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (menu.target.kind !== "rich" || menu.target.readOnly) return;
    const url = normalizeLinkUrl(linkUrl);
    if (!url) return;

    const { root, range } = menu.target;
    restoreRichSelection(root, range);
    document.execCommand("createLink", false, url);

    // Ensure created link(s) open cleanly in a new tab
    for (const anchor of root.querySelectorAll("a")) {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
    }

    root.dispatchEvent(new Event("input", { bubbles: true }));
    closeMenu(false);
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (menu.mode !== "menu") return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)',
      ) ?? [],
    );
    if (!items.length) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  return createPortal(
    <div
      ref={menuRef}
      className={s.menu}
      data-surface={surface}
      data-pointer="free"
      role={menu.mode === "menu" ? "menu" : "dialog"}
      aria-label={menu.mode === "menu" ? "Text selection actions" : "Insert link"}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      onKeyDown={handleMenuKeyDown}
    >
      {menu.mode === "menu" ? (
        <div className={s.list}>
          <button
            type="button"
            role="menuitem"
            className={s.item}
            onMouseDown={keepSelectionOnMouseDown}
            onClick={handleCopy}
          >
            <span className={s.itemIcon}>
              <Icon name="copy" size={15} />
            </span>
            <span className={s.itemLabel}>Copy</span>
          </button>

          <div className={s.separator} role="separator" />

          <button
            type="button"
            role="menuitemcheckbox"
            className={cx(s.item, boldActive && s.itemActive)}
            disabled={!canFormat}
            aria-checked={boldActive}
            onMouseDown={keepSelectionOnMouseDown}
            onClick={() => applyRichCommand("bold")}
          >
            <span className={s.itemIcon}>
              <Icon name="bold" size={15} strokeWidth={2.2} />
            </span>
            <span className={s.itemLabel}>Bold text</span>
            {boldActive && (
              <span className={s.itemCheck} aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
            )}
          </button>

          <button
            type="button"
            role="menuitemcheckbox"
            className={cx(s.item, italicActive && s.itemActive)}
            disabled={!canFormat}
            aria-checked={italicActive}
            onMouseDown={keepSelectionOnMouseDown}
            onClick={() => applyRichCommand("italic")}
          >
            <span className={s.itemIcon}>
              <Icon name="italic" size={15} />
            </span>
            <span className={s.itemLabel}>Italicize</span>
            {italicActive && (
              <span className={s.itemCheck} aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            className={s.item}
            disabled={!canFormat}
            onMouseDown={keepSelectionOnMouseDown}
            onClick={openLinkEditor}
          >
            <span className={s.itemIcon}>
              <Icon name="link" size={15} />
            </span>
            <span className={s.itemLabel}>Insert link</span>
          </button>
        </div>
      ) : (
        <form className={s.linkForm} onSubmit={handleLinkSubmit}>
          <div className={s.linkHeader}>
            <span className={s.linkTitle}>Insert link</span>
          </div>
          <input
            ref={linkInputRef}
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className={s.linkInput}
            data-text-menu-ignore="true"
            placeholder="https://example.com"
            aria-label="Link URL"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
          />
          <div className={s.linkActions}>
            <button
              type="button"
              className={s.linkCancel}
              onClick={() => closeMenu(true)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={s.linkSubmit}
              disabled={!linkUrl.trim()}
            >
              Apply
            </button>
          </div>
        </form>
      )}
    </div>,
    document.body,
  );
}
