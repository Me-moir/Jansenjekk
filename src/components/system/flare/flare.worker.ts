/**
 * Runs the boot screen's light off the page's thread, on the canvas the page
 * hands over, so hydration and everything else the page does while the boot
 * screen plays never holds up a frame.
 */
import { runFlare, type FlareRun, type FlareSetup, type FrameClock } from "./renderer";

export type FlareStart = {
  readonly canvas: OffscreenCanvas;
  readonly raster: ImageBitmap;
  readonly setup: FlareSetup;
};

/** What the page sends: the light to start, or, once it has gone, to come
    round again */
export type FlareCommand = FlareStart | { readonly type: "again" };

export type FlareNotice =
  | { readonly type: "leaving"; readonly seconds: number }
  | { readonly type: "progress"; readonly share: number }
  | { readonly type: "done" }
  | { readonly type: "error"; readonly message: string };

type WorkerScope = {
  onmessage: ((event: MessageEvent<FlareCommand>) => void) | null;
  postMessage(message: FlareNotice): void;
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

let run: FlareRun | undefined;

scope.onmessage = ({ data }) => {
  if ("type" in data) {
    run?.replay();
    return;
  }
  try {
    run = runFlare(
      data.canvas,
      data.raster,
      data.setup,
      {
        leaving: (seconds) => scope.postMessage({ type: "leaving", seconds }),
        progress: (share) => scope.postMessage({ type: "progress", share }),
        done: () => scope.postMessage({ type: "done" }),
      },
      clock,
    );
  } catch (error) {
    scope.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
