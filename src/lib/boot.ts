/**
 * The boot screen plays once per tab, the first time the site opens. The
 * inline head script decides before first paint whether it shows, by setting
 * `<html data-boot>`:
 *
 * - `show`: it will play (set by the head script, before any JS runs)
 * - `run`: the boot screen has taken over and is playing
 * - `done`: it has opened onto the site
 * - absent or `skip`: it isn't playing this time
 *
 * Anything that animates on arrival waits for `onBootReveal`, which fires the
 * moment the boot screen starts to open, or straight away when it isn't
 * playing, so entrances are never spent behind the overlay.
 */

/** Session key: set once the boot screen has played in this tab. */
export const BOOT_SEEN_KEY = "pf:booted";

type Listener = () => void;

const listeners = new Set<Listener>();
let revealed = false;

/** True while the boot screen covers the site. */
export function isBooting(): boolean {
  if (typeof document === "undefined" || revealed) return false;
  const state = document.documentElement.dataset.boot;
  return state === "show" || state === "run";
}

/**
 * Runs `callback` once the site is revealed: now, if it already is.
 * Returns a function that cancels the wait.
 */
export function onBootReveal(callback: Listener): () => void {
  if (!isBooting()) {
    callback();
    return () => {};
  }
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

/** Called by the boot screen as it starts to open. */
export function revealBoot() {
  if (revealed) return;
  revealed = true;
  const pending = Array.from(listeners);
  listeners.clear();
  pending.forEach((listener) => listener());
}
