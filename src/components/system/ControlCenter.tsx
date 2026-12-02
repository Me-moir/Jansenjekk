"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal } from "@/components/animate-ui/icons/sliders-horizontal";
import { cx, useMediaQuery } from "@/lib/hooks";
import { MODE_LABELS, THEMES, originFromEvent, prefs, usePrefs, withThemeTransition, type Mode } from "@/lib/prefs";
import { Icon } from "./Icon";
import { Segmented, Switch } from "./Controls";
import s from "./ControlCenter.module.css";

export function themeSwatch(preview: readonly [string, string, string]): CSSProperties {
  return {
    background: `radial-gradient(circle at 28% 26%, ${preview[0]} 0%, transparent 58%),
      radial-gradient(circle at 78% 74%, ${preview[2]} 0%, transparent 62%), ${preview[1]}`,
  };
}

const MODE_OPTIONS: { value: Mode; label: React.ReactNode }[] = [
  {
    value: "light",
    label: (
      <>
        <Icon name="sun" size={15} /> {MODE_LABELS.light}
      </>
    ),
  },
  {
    value: "dark",
    label: (
      <>
        <Icon name="moon" size={15} /> {MODE_LABELS.dark}
      </>
    ),
  },
  {
    value: "system",
    label: (
      <>
        <Icon name="auto" size={15} /> {MODE_LABELS.system}
      </>
    ),
  },
];

const noop = () => () => {};

/**
 * Appearance, navigation and pointer settings, styled after iOS Control Center.
 * The trigger sits in the nav dock; the panel is portalled to <body> because
 * the dock's backdrop-filter would otherwise contain its fixed positioning.
 */
export function ControlCenter({
  triggerClassName,
  tipClassName,
}: {
  triggerClassName?: string;
  tipClassName?: string;
}) {
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const { mode, theme, cursor, pointer, navigationLocked } = usePrefs();
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine)", false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const focusTimer = window.setTimeout(() => {
      panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    }, 80);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  return (
    <>
      <AnimateIcon
        asChild
        animate={open ? "default-loop" : false}
        loop={open}
        loopDelay={6000}
        animateOnHover={!open}
        animateOnTap={!open}
      >
        <button
          ref={trigger}
          type="button"
          className={cx(triggerClassName, s.trigger)}
          aria-label="Control Center"
          aria-expanded={open}
          aria-controls="control-center"
          data-open={open}
          onClick={() => setOpen((o) => !o)}
        >
          <SlidersHorizontal size={19} strokeWidth={1.9} />
          {tipClassName && !open && (
            <span className={tipClassName} aria-hidden="true">
              Control Center
            </span>
          )}
        </button>
      </AnimateIcon>

      {mounted &&
        createPortal(
          <>
            <div className={s.backdrop} data-open={open} onClick={() => setOpen(false)} aria-hidden="true" />

            <div
              ref={panel}
              id="control-center"
              role="dialog"
              aria-label="Control Center"
              className={cx("glass", s.panel)}
              data-open={open}
              inert={!open}
            >
              <div className={s.group}>
                <p className={s.title}>Appearance</p>
                <Segmented
                  label="Appearance"
                  value={mode}
                  options={MODE_OPTIONS}
                  onChange={(value, event) => withThemeTransition(() => prefs.setMode(value), originFromEvent(event))}
                />
              </div>

              <div className={s.group}>
                <p className={s.title}>Theme</p>
                <div role="radiogroup" aria-label="Theme" className={s.swatches}>
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={theme === t.id}
                      aria-label={`${t.label}: ${t.note}`}
                      className={s.swatch}
                      onClick={(event) => withThemeTransition(() => prefs.setTheme(t.id), originFromEvent(event))}
                    >
                      <span
                        className={cx(s.chip, t.id === "obsidian" && s.chipJet)}
                        style={t.id === "obsidian" ? undefined : themeSwatch(t.preview)}
                      />
                      <span className={s.swatchLabel}>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={cx(s.group, s.row)}>
                <div>
                  <p className={s.rowTitle}>Lock navigation</p>
                  <p className={s.rowHint}>Keep the dock visible while scrolling</p>
                </div>
                <Switch checked={navigationLocked} onChange={prefs.setNavigationLocked} label="Lock navigation" />
              </div>

              {finePointer && (
                <>
                  <div className={cx(s.group, s.row)}>
                    <div>
                      <p className={s.rowTitle}>Custom cursor</p>
                      <p className={s.rowHint}>Use the site’s cursor instead of the browser’s</p>
                    </div>
                    <Switch checked={cursor} onChange={prefs.setCursor} label="Custom cursor" />
                  </div>

                  <div className={cx(s.group, s.row, !cursor && s.rowDisabled)}>
                    <div>
                      <p className={s.rowTitle}>Magnetic pointer</p>
                      <p className={s.rowHint}>Snaps onto buttons as you move</p>
                    </div>
                    <Switch
                      checked={cursor && pointer}
                      onChange={prefs.setPointer}
                      disabled={!cursor}
                      label="Magnetic pointer"
                    />
                  </div>
                </>
              )}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
