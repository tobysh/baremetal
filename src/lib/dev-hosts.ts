/**
 * Development only: the Host names the dev server answers. Loopback, `*.localhost`, and the LAN addresses in
 * DEV_ORIGINS (the same list next.config.ts gives allowedDevOrigins, for phone testing). Anything else is
 * DNS rebinding: a web page whose domain now resolves to 127.0.0.1 would otherwise be same-origin with
 * itself and could drive the API (including anonymous code runs) from the developer's browser.
 */
export function devHostAllowed(host: string | null): boolean {
  if (!host || !/^[A-Za-z0-9.\-]+(?::\d+)?$|^\[[0-9A-Fa-f:.]+\](?::\d+)?$/.test(host)) return false;
  let hostname: string;
  try {
    hostname = new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".localhost")) return true;
  const extra = (process.env.DEV_ORIGINS ?? "192.168.5.150").split(",").map((o) => o.trim().toLowerCase()).filter(Boolean);
  return extra.includes(hostname);
}
