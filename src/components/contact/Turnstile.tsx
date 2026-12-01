"use client";

import Script from "next/script";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

type TurnstileOptions = {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  appearance?: "always" | "execute" | "interaction-only";
  size?: "normal" | "flexible" | "compact";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
export const TURNSTILE_ACTION = "contact";

export type TurnstileHandle = { reset: () => void };

/**
 * Cloudflare Turnstile, rendered explicitly so it can be reset after each submit
 * (tokens are single-use). Always shown, full width of the form.
 */
export function Turnstile({
  ref,
  className,
  onToken,
}: {
  ref?: Ref<TurnstileHandle>;
  className?: string;
  onToken: (token: string | null) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  const render = () => {
    const el = container.current;
    if (!el || !window.turnstile || widgetId.current) return;
    widgetId.current = window.turnstile.render(el, {
      sitekey: TURNSTILE_SITE_KEY,
      action: TURNSTILE_ACTION,
      theme: document.documentElement.dataset.mode === "dark" ? "dark" : "light",
      appearance: "always",
      size: "flexible",
      callback: (token) => onTokenRef.current(token),
      "expired-callback": () => onTokenRef.current(null),
      "error-callback": () => onTokenRef.current(null),
    });
  };

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current(null);
      if (widgetId.current) window.turnstile?.reset(widgetId.current);
    },
  }));

  useEffect(() => {
    // Turnstile fixes its theme at render time, so redraw it when the site's mode flips.
    const root = document.documentElement;
    let mode = root.dataset.mode;
    const observer = new MutationObserver(() => {
      if (root.dataset.mode === mode) return;
      mode = root.dataset.mode;
      if (!widgetId.current) return;
      window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
      onTokenRef.current(null);
      render();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-mode"] });
    return () => {
      observer.disconnect();
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, []);

  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={render}
      />
      <div ref={container} className={className} />
    </>
  );
}
