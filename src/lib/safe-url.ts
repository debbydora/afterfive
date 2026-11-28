/**
 * Only same-site paths like "/chats/123" – never "//evil.com", "/\evil.com",
 * "https://…" or "javascript:…". Used for redirects and links whose value
 * comes from the URL or the API.
 */
export function safeInternalPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  // Must start with exactly one "/" (browsers treat "/\" like "//")
  if (!/^\/(?![/\\])/.test(v)) return null;
  // No control characters / whitespace tricks
  if (/[\u0000-\u001f\u007f]/.test(v)) return null;
  try {
    const base = "https://afterfive.invalid";
    const url = new URL(v, base);
    if (url.origin !== base) return null;
    const path = url.pathname + url.search + url.hash;
    // "/..//evil.com" normalises to "//evil.com" – check again after parsing
    return /^\/(?![/\\])/.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** An id from the API, safe to put in a path segment */
export const seg = (id: string) => encodeURIComponent(id);
