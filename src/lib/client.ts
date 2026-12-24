import { loginAddress } from "./next-path";

/** A refusal from the server. `field` and `step` say where the answer that needs fixing is. */
export class RequestError extends Error {
  constructor(message: string, readonly status: number, readonly field?: string, readonly step?: string) {
    super(message);
    this.name = "RequestError";
  }
}

const SLOW = "This is taking too long. Check your connection and try again.";

/** One signal that aborts when either does. */
function either(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (typeof AbortSignal.any === "function") return AbortSignal.any([a, b]);
  const both = new AbortController();
  for (const signal of [a, b]) {
    if (signal.aborted) both.abort();
    else signal.addEventListener("abort", () => both.abort(), { once: true });
  }
  return both.signal;
}

/**
 * Same-origin JSON request. Throws an Error whose message is safe to show to the user.
 * Gives up after 15 seconds, or 60 for an upload, unless `timeoutMs` says otherwise.
 */
export async function request<T = Record<string, unknown>>(
  url: string,
  options: { method?: string; json?: unknown; body?: BodyInit; signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<T> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), options.timeoutMs ?? (options.body instanceof FormData ? 60_000 : 15_000));
  let res: Response;
  let data;
  try {
    res = await fetch(url, {
      method: options.method ?? "GET",
      headers: options.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
      signal: options.signal ? either(options.signal, timeout.signal) : timeout.signal,
      cache: "no-store",
    });
    // The body can stall as well as the headers.
    data = await res.json().catch((error) => {
      if (timeout.signal.aborted || options.signal?.aborted) throw error;
      return {};
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error(timeout.signal.aborted ? SLOW : "You seem to be offline. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && !url.startsWith("/api/auth/")) {
    // Back to the same page after signing in again. The server accepts only workspace addresses.
    window.location.assign(loginAddress(window.location.pathname, Object.fromEntries(new URLSearchParams(window.location.search))));
  }
  if (!res.ok) throw new RequestError(data.error || "Something went wrong on our side. Try again shortly.", res.status, data.field, data.step);
  return data as T;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
