/**
 * The portfolio's end of the autopilot bridge: talks to a live site in an
 * iframe through `postMessage`. The site's end is
 * scripts/autopilot-bridge/autopilot-bridge.ts, copied into each site repo
 * and mounted in its layout. A site without it simply never answers, and the
 * tour plays on the captures instead.
 */

const TAG = "autopilot-bridge";
const VERSION = 1;

/** Where the live page is, as the site reports it. Lengths are CSS pixels of the framed page. */
export type LiveState = { path: string; title: string; busy: boolean; y: number; max: number };

/** A link on the live page, in page coordinates (`fixed` ones in viewport coordinates: they don't scroll). */
export type LiveLink = {
  x: number;
  y: number;
  w: number;
  h: number;
  path: string;
  label: string;
  id: number;
  fixed: boolean;
};

export type LiveLook = LiveState & { vw: number; vh: number; links: LiveLink[] };

export type BridgeEvent =
  | ({ event: "ready" | "route" } & LiveState)
  | { event: "scroll"; y: number; max: number }
  | { event: "leaving" };

/** Ensures a path reported by a framed site stays a relative same-origin path. */
export function safePath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || /[\x00-\x1f\x7f]/.test(value)) return fallback;
  return value;
}

/** Resolves a path against a project's base URL while pinning the result to the base origin. */
export function safeProjectUrl(baseUrl: string, path: string): string {
  try {
    const base = new URL(baseUrl);
    const resolved = new URL(safePath(path), base);
    return resolved.origin === base.origin ? resolved.href : base.href;
  } catch {
    return baseUrl;
  }
}

function parseBridgeEvent(data: Record<string, unknown>): BridgeEvent | null {
  if (data.event === "leaving") return { event: "leaving" };
  if (data.event === "scroll") {
    if (typeof data.y !== "number" || typeof data.max !== "number") return null;
    return { event: "scroll", y: data.y, max: data.max };
  }
  if (data.event === "ready" || data.event === "route") {
    if (typeof data.y !== "number" || typeof data.max !== "number") return null;
    return {
      event: data.event,
      path: safePath(data.path),
      title: typeof data.title === "string" ? data.title : "",
      busy: Boolean(data.busy),
      y: data.y,
      max: data.max,
    };
  }
  return null;
}

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: number };

export class LiveBridge {
  private frame: HTMLIFrameElement;
  private origin: string;
  private onEvent: (event: BridgeEvent) => void;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private pinging = 0;
  private dead = false;

  constructor(frame: HTMLIFrameElement, origin: string, onEvent: (event: BridgeEvent) => void) {
    this.frame = frame;
    this.origin = origin;
    this.onEvent = onEvent;
    window.addEventListener("message", this.onMessage);
  }

  /**
   * Pings until the site answers, then resolves with its state. Rejects after
   * `timeout` without an answer (a site without the bridge, or one that
   * couldn't load).
   */
  connect(timeout: number): Promise<LiveState> {
    window.clearInterval(this.pinging);
    return new Promise<LiveState>((resolve, reject) => {
      const started = performance.now();
      const attempt = () => {
        if (this.dead) {
          window.clearInterval(this.pinging);
          return reject(new Error("closed"));
        }
        if (performance.now() - started > timeout) {
          window.clearInterval(this.pinging);
          return reject(new Error("The live site didn't answer."));
        }
        this.call<LiveState>("ping", {}, 600).then(
          (state) => {
            window.clearInterval(this.pinging);
            resolve(state);
          },
          () => undefined,
        );
      };
      this.pinging = window.setInterval(attempt, 400);
      attempt();
    });
  }

  call<T>(cmd: string, args: Record<string, unknown> = {}, timeout = 8000): Promise<T> {
    // A ping carries nothing, so it may go out before the frame has reached the site (it's still
    // about:blank then, and a message addressed to the site would only log a warning).
    const to = cmd === "ping" ? "*" : this.origin;
    const target = this.frame.contentWindow;
    if (!target || this.dead) return Promise.reject(new Error("closed"));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`No answer to ${cmd}.`));
      }, timeout);
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
      target.postMessage({ [TAG]: VERSION, id, cmd, ...args }, to);
    });
  }

  destroy() {
    this.dead = true;
    window.clearInterval(this.pinging);
    window.removeEventListener("message", this.onMessage);
    for (const { reject, timer } of this.pending.values()) {
      window.clearTimeout(timer);
      reject(new Error("closed"));
    }
    this.pending.clear();
  }

  private onMessage = (event: MessageEvent) => {
    if (event.source !== this.frame.contentWindow || event.origin !== this.origin) return;
    const data = event.data as Record<string, unknown> | null;
    if (!data || data[TAG] !== VERSION) return;
    if (typeof data.re === "number") {
      const waiting = this.pending.get(data.re);
      if (!waiting) return;
      this.pending.delete(data.re);
      window.clearTimeout(waiting.timer);
      if (data.ok) waiting.resolve(data.data);
      else waiting.reject(new Error(String(data.data)));
      return;
    }
    const parsed = parseBridgeEvent(data);
    if (parsed) this.onEvent(parsed);
  };
}
