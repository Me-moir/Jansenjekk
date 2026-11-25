"use client";

import { useEffect, useRef, useState } from "react";
import s from "./LiveFrame.module.css";

/**
 * A live site in an iframe, laid out at a real device width (1280 for the
 * web, 390 for a phone) and scaled to fit its box, so the site renders its
 * desktop or mobile layout rather than whatever width the box happens to be.
 * Only works for sites that allow this portfolio in `frame-ancestors`.
 */
export function LiveFrame({
  src,
  title,
  width,
  cover = true,
  onReady,
  readyAfter = 4000,
  onFrame,
}: {
  src: string;
  title: string;
  /** The CSS width the site is laid out at. */
  width: number;
  /** Show a skeleton until the site has loaded. */
  cover?: boolean;
  /** Called once the site has loaded, or after `readyAfter`, whichever comes first. */
  onReady?: () => void;
  /** How long to wait for `load` before treating the site as ready anyway, in ms. */
  readyAfter?: number;
  /** Receives the iframe, for the autopilot bridge (bridge.ts) to talk to. */
  onFrame?: (frame: HTMLIFrameElement | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const ready = useRef(onReady);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // The address that has finished loading; a new `src` shows the loader again.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const loaded = loadedSrc === src;

  useEffect(() => {
    ready.current = onReady;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      setSize({ w, h });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // `load` waits for every resource, and a site that streams media may not
  // fire it for a long while, so the cover lifts after a few seconds anyway.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoadedSrc(src);
      ready.current?.();
    }, readyAfter);
    return () => window.clearTimeout(timer);
  }, [src, readyAfter]);

  const scale = size ? Math.min(1, size.w / width) : 1;

  return (
    <div ref={box} className={s.box} aria-busy={cover && !loaded ? true : undefined}>
      {size && (
        <iframe
          key={src}
          ref={onFrame}
          src={src}
          title={title}
          className={s.frame}
          style={{ width, height: size.h / scale, transform: `scale(${scale})` }}
          onLoad={() => {
            setLoadedSrc(src);
            ready.current?.();
          }}
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow="fullscreen"
        />
      )}
      {/* Fades out once the site is up, rather than cutting to it. */}
      {cover && (
        <div className={s.skeleton} data-done={loaded} aria-hidden="true">
          <div className={s.placeholders}>
            <span className={s.nav} />
            <span className={s.heading} />
            <span className={s.line} />
            <span />
          </div>
        </div>
      )}
    </div>
  );
}
