/** A server step slower than this is written to the log, with its name and time only. */
export const SLOW_MS = 1500;

export function noteIfSlow(label: string, started: number) {
  const ms = Date.now() - started;
  if (ms >= SLOW_MS) console.warn(`[slow] ${label} ${ms}ms`);
}

/** Runs one server step and logs it when it was slow. Never logs what the step read or wrote. */
export async function timed<T>(label: string, run: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    return await run();
  } finally {
    noteIfSlow(label, started);
  }
}
