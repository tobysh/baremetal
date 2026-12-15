/** Only allow same-site relative redirects after login. */
export function safeNext(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/") || /[\\\x00-\x20\x7f]/.test(next) || /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(next)) return fallback;
  try {
    const url = new URL(next, "http://x");
    // Check the NORMALISED result too: "/.//evil.example" passes the checks above and resolves to "//evil.example".
    const out = url.pathname + url.search;
    // URL normalisation can turn "/.//host" or "/..//host" into "//host", which a browser reads as another site.
    if (url.origin !== "http://x" || !out.startsWith("/") || out.startsWith("//") || out.includes("\\")) return fallback;
    return out;
  } catch {
    return fallback;
  }
}

