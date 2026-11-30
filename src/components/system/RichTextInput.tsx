"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { cx } from "@/lib/hooks";
import { htmlToMarkdown, markdownToHtml } from "@/lib/rich-text";
import s from "./RichTextInput.module.css";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface RichTextInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
  disabled?: boolean;
  maxLength?: number;
  required?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  inputRef?: RefObject<HTMLDivElement | null>;
}

export function RichTextInput({
  id,
  value,
  onChange,
  onBlur,
  multiline = false,
  rows = 3,
  placeholder,
  className,
  readOnly = false,
  disabled = false,
  maxLength,
  required,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  inputRef,
}: RichTextInputProps) {
  const innerRef = useRef<HTMLDivElement>(null);
  const elRef = inputRef ?? innerRef;
  const lastValueRef = useRef<string | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (lastValueRef.current === value) return;
    el.innerHTML = markdownToHtml(value, multiline);
    lastValueRef.current = value;
  }, [value, multiline, elRef]);

  const emitChange = () => {
    const el = elRef.current;
    if (!el) return;
    let next = htmlToMarkdown(el, multiline);
    if (maxLength !== undefined && next.length > maxLength) {
      next = next.slice(0, maxLength);
    }
    if (next === "") {
      // Clear any leftover browser <br> so :empty::before placeholder renders
      if (el.innerHTML !== "") {
        el.innerHTML = "";
      }
    }
    lastValueRef.current = next;
    if (next !== value) {
      onChange(next);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || disabled) return;

    if (!multiline && event.key === "Enter") {
      event.preventDefault();
      const form = event.currentTarget.closest("form");
      form?.requestSubmit();
      return;
    }

    if ((event.metaKey || event.ctrlKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        document.execCommand("bold");
        emitChange();
      } else if (key === "i") {
        event.preventDefault();
        document.execCommand("italic");
        emitChange();
      }
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (readOnly || disabled) return;
    event.preventDefault();
    const raw = event.clipboardData.getData("text/plain");
    const text = multiline ? raw : raw.replace(/\r?\n/g, " ");
    document.execCommand("insertText", false, text);
    emitChange();
  };

  const style: CSSProperties | undefined = multiline
    ? { minHeight: `calc(${rows} * 1.55em + 24px)` }
    : undefined;

  return (
    <div
      ref={elRef}
      id={id}
      role="textbox"
      tabIndex={disabled ? -1 : 0}
      contentEditable={!disabled && !readOnly}
      suppressContentEditableWarning
      data-rich-input="true"
      data-placeholder={placeholder}
      aria-multiline={multiline || undefined}
      aria-readonly={readOnly || undefined}
      aria-disabled={disabled || undefined}
      aria-required={required || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      className={cx(className, s.richInput, multiline ? s.multiline : s.singleLine)}
      style={style}
      onInput={emitChange}
      onBlur={onBlur}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
    />
  );
}
