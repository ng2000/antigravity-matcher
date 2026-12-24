/** Where a sign-in goes back to. Only the three workspaces are ever accepted. Pure. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && value.length <= 2000 && /^\/(dashboard|bureau|admin)($|[/?#])/.test(value) ? value : "";
}

/** The sign-in address that remembers `path` and its query. */
export function loginAddress(path: string, query: Record<string, string | string[] | undefined> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of [value ?? []].flat()) params.append(key, item);
  }
  const next = params.size ? `${path}?${params}` : path;
  return `/login?next=${encodeURIComponent(next)}`;
}
