import type { ComponentProps } from "react";
import s from "./empty.module.css";

/*
 * Empty-state primitives, after shadcn/ui's `Empty`, rebuilt on this
 * project's CSS Modules and tokens instead of Tailwind utility classes.
 */

const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");

export function Empty({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty" className={cx(s.empty, className)} {...props} />;
}

export function EmptyHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty-header" className={cx(s.header, className)} {...props} />;
}

export function EmptyMedia({
  className,
  variant = "default",
  ...props
}: ComponentProps<"div"> & { variant?: "default" | "icon" }) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cx(s.media, variant === "icon" && s.mediaIcon, className)}
      {...props}
    />
  );
}

export function EmptyTitle({ className, ...props }: ComponentProps<"h1">) {
  return <h1 data-slot="empty-title" className={cx(s.title, className)} {...props} />;
}

export function EmptyDescription({ className, ...props }: ComponentProps<"p">) {
  return <p data-slot="empty-description" className={cx(s.description, className)} {...props} />;
}

export function EmptyContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="empty-content" className={cx(s.content, className)} {...props} />;
}
