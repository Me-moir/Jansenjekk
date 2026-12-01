import type { Command, Events, Setup } from "./renderer";
import type { WorkerMessage, WorkerNotice } from "./singularity.worker";

/** As the renderer asks for it (see CONTEXT there): no software rendering */
const PROBE: WebGLContextAttributes = { failIfMajorPerformanceCaveat: true };

export type { Camera, Command, View } from "./renderer";

/** A black hole that is running: commands in, and stopped for good */
export type Engine = {
  readonly send: (command: Command) => void;
  readonly dispose: () => void;
};

/** Whether this browser can draw WebGL2 on a canvas it hands to a worker */
function workerCanDraw(canvas: HTMLCanvasElement) {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return false;
  if (!("transferControlToOffscreen" in canvas)) return false;
  try {
    const probe = new OffscreenCanvas(1, 1).getContext("webgl2", PROBE);
    probe?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(probe);
  } catch {
    return false;
  }
}

/**
 * Starts the hero's black hole (see ./renderer) on `canvas`: in a worker
 * where the browser can hand it the canvas, on this thread where it can't.
 * A canvas can be handed over only once, so each start needs a fresh one.
 */
export async function startSingularity(canvas: HTMLCanvasElement, setup: Setup, events: Events): Promise<Engine> {
  if (workerCanDraw(canvas)) {
    const surface = canvas.transferControlToOffscreen();
    const worker = new Worker(new URL("./singularity.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WorkerNotice>) => {
      if (data.type === "ready") events.ready();
      else events.error(data.message);
    };
    worker.onerror = (event) => events.error(event.message || "The black hole's worker stopped.");
    const start: WorkerMessage = { type: "start", canvas: surface, setup };
    worker.postMessage(start, [surface]);
    return {
      send: (command) => worker.postMessage(command satisfies WorkerMessage),
      dispose: () => worker.terminate(),
    };
  }

  const { runBlackHole } = await import("./renderer");
  return runBlackHole(canvas, setup, events, {
    request: (callback) => requestAnimationFrame(callback),
    cancel: (handle) => cancelAnimationFrame(handle),
  });
}
