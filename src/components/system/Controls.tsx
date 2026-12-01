"use client";

import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/lib/hooks";
import s from "./Controls.module.css";

/** iOS-style switch. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cx(s.switch, className)}
      onClick={() => onChange(!checked)}
    >
      <span className={s.knob} />
    </button>
  );
}

/** iOS-style segmented control with a sliding thumb. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (value: T, event: React.MouseEvent<HTMLButtonElement>) => void;
  label: string;
  className?: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx(s.segmented, className)}
      style={{ "--count": options.length, "--index": index } as CSSProperties}
    >
      <span className={s.thumb} aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          title={option.title}
          className={s.segment}
          onClick={(event) => onChange(option.value, event)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
