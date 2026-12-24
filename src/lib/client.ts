import { loginAddress } from "./next-path";

/** A refusal from the server. `field` and `step` say where the answer that needs fixing is. */
export class RequestError extends Error {
  constructor(message: string, readonly status: number, readonly field?: string, readonly step?: string) {
    super(message);
    this.name = "RequestError";
  }
}

/** Same-origin JSON request. Throws an Error whose message is safe to show to the user. */
export async function request<T = Record<string, unknown>>(
  url: string,
  options: { method?: string; json?: unknown; body?: BodyInit; signal?: AbortSignal } = {}
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? "GET",
      headers: options.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error("You seem to be offline. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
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
