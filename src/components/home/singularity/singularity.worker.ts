/**
 * Runs the hero's black hole off the page's thread, on the canvas the page
 * hands over, so nothing the page does (hydrating, its entrances, page
 * transitions) ever holds up a frame, and nothing the black hole does
 * (compiling its shaders, baking its rays) holds up the page.
 */
import { runBlackHole, type BlackHole, type Command, type FrameClock, type Setup } from "./renderer";

export type WorkerMessage = { readonly type: "start"; readonly canvas: OffscreenCanvas; readonly setup: Setup } | Command;

export type WorkerNotice = { readonly type: "ready" } | { readonly type: "error"; readonly message: string };

type WorkerScope = {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null;
  postMessage(message: WorkerNotice): void;
  requestAnimationFrame?: (callback: (now: number) => void) => number;
  cancelAnimationFrame?: (handle: number) => void;
};

const scope = self as unknown as WorkerScope;

/** The display's own frames where workers get them, a steady 60 Hz where not */
const clock: FrameClock = scope.requestAnimationFrame
  ? {
      request: (callback) => scope.requestAnimationFrame!(callback),
      cancel: (handle) => scope.cancelAnimationFrame?.(handle),
    }
  : {
      request: (callback) => Number(setTimeout(() => callback(performance.now()), 1000 / 60)),
      cancel: (handle) => clearTimeout(handle),
    };

let hole: BlackHole | undefined;

scope.onmessage = ({ data }) => {
  if (data.type !== "start") {
    hole?.send(data);
    return;
  }
  try {
    hole = runBlackHole(
      data.canvas,
      data.setup,
      {
        ready: () => scope.postMessage({ type: "ready" }),
        error: (message) => scope.postMessage({ type: "error", message }),
      },
      clock,
    );
  } catch (error) {
    scope.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
