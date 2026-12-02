"use client";

import Image from "next/image";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import s from "./hover-preview.module.css";

export type HoverPreviewItem = {
  title: string;
  subtitle: string;
  image?: string;
  imageAspectRatio?: number;
  imageFit?: "contain" | "cover";
  imagePosition?: "top";
  unoptimized?: boolean;
};

type ActivePreview = {
  item: HoverPreviewItem;
  trigger: HTMLElement;
  source: "pointer" | "focus" | "press";
};

function placeCard(card: HTMLDivElement, x: number, top: number, bottom = top) {
  const margin = 12;
  const gap = 16;
  const { clientHeight, clientWidth } = document.documentElement;
  const maxLeft = clientWidth - card.offsetWidth - margin;
  const maxTop = clientHeight - card.offsetHeight - margin;
  const above = top - card.offsetHeight - gap;
  const y = above >= margin ? above : bottom + gap;

  card.style.left = `${Math.max(margin, Math.min(maxLeft, x - card.offsetWidth / 2))}px`;
  card.style.top = `${Math.max(margin, Math.min(maxTop, y))}px`;
}

function placeByTrigger(card: HTMLDivElement, trigger: HTMLElement) {
  const { left, width, top, bottom } = trigger.getBoundingClientRect();
  placeCard(card, left + width / 2, top, bottom);
}

const triggerSelector = "[data-hover-preview]";

function findTrigger(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>(triggerSelector) : null;
}

function findFocusTrigger(target: HTMLElement) {
  return findTrigger(target) ?? (target.matches("a, button") ? target.querySelector<HTMLElement>(triggerSelector) : null);
}

export function HoverPreview({ items, children, as: Container = "div", className, "aria-label": ariaLabel }: {
  items: Readonly<Record<string, HoverPreviewItem>>;
  children: ReactNode;
  as?: "div" | "nav";
  className?: string;
  "aria-label"?: string;
}) {
  const card = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState<ActivePreview | null>(null);

  function show(trigger: HTMLElement, source: ActivePreview["source"]) {
    const item = items[trigger.dataset.hoverPreview ?? ""];
    if (item) setActive({ item, trigger, source });
  }

  useLayoutEffect(() => {
    if (!active || !card.current) return;
    const { trigger, source } = active;
    trigger.setAttribute("data-preview-open", "");
    if (source === "pointer") {
      placeCard(card.current, pointer.current.x, pointer.current.y);
    } else {
      placeByTrigger(card.current, trigger);
    }
    return () => trigger.removeAttribute("data-preview-open");
  }, [active]);

  useEffect(() => {
    if (!active) return;

    const close = () => setActive(null);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    const closeOutside = (event: PointerEvent) => {
      if (findTrigger(event.target) !== active.trigger) close();
    };
    const onScroll = () => {
      const { top, bottom } = active.trigger.getBoundingClientRect();
      if (active.source === "pointer" || bottom <= 0 || top >= document.documentElement.clientHeight) {
        close();
      } else if (card.current) {
        placeByTrigger(card.current, active.trigger);
      }
    };

    document.addEventListener("keydown", closeOnEscape, true);
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener("keydown", closeOnEscape, true);
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [active]);

  return (
    <Container
      className={className}
      aria-label={ariaLabel}
      onPointerOver={(event) => {
        if (event.pointerType !== "mouse" || active?.source === "press") return;
        const trigger = findTrigger(event.target);
        if (!trigger || trigger === findTrigger(event.relatedTarget)) return;
        pointer.current = { x: event.clientX, y: event.clientY };
        show(trigger, "pointer");
      }}
      onPointerMove={(event) => {
        if (active?.source === "pointer" && card.current && findTrigger(event.target) === active.trigger) {
          placeCard(card.current, event.clientX, event.clientY);
        }
      }}
      onPointerOut={(event) => {
        const trigger = findTrigger(event.target);
        if (!trigger || trigger === findTrigger(event.relatedTarget)) return;
        setActive((previous) => previous?.trigger === trigger && previous.source === "pointer" ? null : previous);
      }}
      onFocus={(event) => {
        if (!event.target.matches(":focus-visible")) return;
        const trigger = findFocusTrigger(event.target);
        if (trigger) show(trigger, "focus");
      }}
      onBlur={(event) => {
        const trigger = findFocusTrigger(event.target);
        setActive((previous) => previous?.trigger === trigger && previous.source !== "pointer" ? null : previous);
      }}
      onClick={(event) => {
        const trigger = findTrigger(event.target);
        if (!(trigger instanceof HTMLButtonElement)) return;
        if (active?.trigger === trigger && active.source === "press") {
          setActive(null);
        } else {
          show(trigger, "press");
        }
      }}
    >
      {children}
      {active && createPortal(
        <div ref={card} className={s.card} aria-hidden="true">
          <div key={active.item.title} className={s.surface}>
            {active.item.image && (
              <div
                className={s.media}
                style={{ aspectRatio: active.item.imageAspectRatio }}
                data-fit={active.item.imageFit ?? "cover"}
                data-position={active.item.imagePosition}
              >
                <Image src={active.item.image} alt="" fill sizes="280px" unoptimized={active.item.unoptimized} />
              </div>
            )}
            <div className={s.caption}>
              <div className={s.title}>{active.item.title}</div>
              <div className={s.subtitle}>{active.item.subtitle}</div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </Container>
  );
}

export function HoverPreviewTrigger({ children, itemKey, subtitle, inControl }: {
  children: ReactNode;
  itemKey: string;
  subtitle: string;
  inControl: boolean;
}) {
  const descriptionId = useId();
  const props = { className: s.trigger, "data-hover-preview": itemKey };
  if (inControl) return <span {...props}>{children}</span>;

  return (
    <>
      <button type="button" aria-describedby={descriptionId} {...props}>{children}</button>
      <span id={descriptionId} hidden>{subtitle}</span>
    </>
  );
}
