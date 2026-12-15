import "server-only";
import { isIP, isIPv4, isIPv6 } from "node:net";
import { randomBytes } from "node:crypto";
import { getDb } from "./db";

/**
 * Fixed-window rate limiter backed by MongoDB, so limits survive dev-server
 * reloads and apply across processes. Returns true when the call is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  return (await rateLimitHit(key, limit, windowSeconds)).ok;
}

export type RateLimitResult = { ok: boolean; remaining: number; limit: number; resetAt: Date };

/** Counts one request against `key` and reports what's left in the window. */
export async function rateLimitHit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const db = await getDb();
  const now = new Date();
  const windowStart = Math.floor(now.getTime() / (windowSeconds * 1000));
  const docKey = `${key}:${windowStart}`;
  const res = await db.collection<{ key: string; count: number; expiresAt: Date }>("rate_limits").findOneAndUpdate(
    { key: docKey },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((windowStart + 1) * windowSeconds * 1000) },
    },
    { upsert: true, returnDocument: "after" },
  );
  const count = res?.count ?? 1;
  return { ok: count <= limit, remaining: Math.max(0, limit - count), limit, resetAt: new Date((windowStart + 1) * windowSeconds * 1000) };
}

/**
 * The client's IP for rate limiting. X-Forwarded-For is a list that each proxy
 * appends to, and its left end is whatever the client sent, so it can't be
 * trusted. We read the entry added by our own reverse proxy instead:
 * TRUSTED_PROXY_HOPS=1 (default) means "the last entry", 2 means
 * "second-from-last" (e.g. CDN in front of nginx), and so on.
 *
 * Next.js only fills this header in itself when it's missing, so in production
 * the app must run behind a proxy that sets it (nginx:
 * `proxy_set_header X-Forwarded-For $remote_addr;`). The proxy must overwrite
 * the header, not append, and production refuses to boot without
 * TRUSTED_PROXY_HOPS (see src/instrumentation.ts). Per-account limits and
 * lockouts don't depend on the IP, so they hold even if this is misconfigured.
 */
export function clientIp(headers: Headers): string {
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS ?? 1) || 1);
  const chain = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  // A chain shorter than the configured hop count means the proxy contract is
  // broken (or the request skipped the proxy). Never fall back to chain[0]: that
  // entry is client-controlled.
  const ip = chain[chain.length - hops];
  return ip ? ipNetwork(ip) : UNKNOWN_IP;
}

/**
 * The unit every per-IP limit counts in. IPv4 stays one address; IPv6 becomes its /64, because one home or
 * server is normally given a whole /64 and could otherwise take a fresh address (and a fresh allowance)
 * for every request. IPv4-mapped IPv6 is read as the IPv4 address it carries.
 */
export function ipNetwork(raw: string): string {
  let ip = raw.trim().toLowerCase();
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (bracketed) ip = bracketed[1];
  ip = ip.replace(/%.*$/, "");
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return UNKNOWN_IP;
  const mapped = /^(?:0{0,4}:){0,5}(?:0{0,4}:)?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip.replace(/^::/, "0:"));
  if (mapped && isIPv4(mapped[1])) return mapped[1];
  const tail = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (tail) {
    const [a, b, c, d] = tail.slice(1).map(Number);
    ip = ip.slice(0, tail.index) + ((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16);
  }
  const [head, rest] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = rest === undefined ? [] : rest ? rest.split(":") : [];
  const groups = rest === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/**
 * Bucket for requests whose IP can't be determined. It is per-process, so a
 * missing header can't become one allowance shared with (and depleted by)
 * other users, and limits keyed on it are quartered.
 */
export const UNKNOWN_IP = `unknown-${process.pid}-${randomBytes(8).toString("hex")}`;

/** Divides a per-IP limit for the unknown bucket; pass-through otherwise. */
export function ipLimit(ip: string, limit: number): number {
  return ipBucket(ip) === UNKNOWN_IP ? Math.max(1, Math.floor(limit / 4)) : limit;
}

/** Stable network bucket: IPv4 stays per address; IPv6 shares one allowance per /64.
 * Keep the original address in security logs and CAPTCHA bindings.
 */
export function ipBucket(ip: string): string {
  if (ip === UNKNOWN_IP) return ip;
  if (ip.endsWith("/64") && isIPv6(ip.slice(0, -3))) return ip;
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family !== 6 || ip.includes("%")) return UNKNOWN_IP;
  // WHATWG URL canonicalisation also converts dotted IPv4 tails to hex groups.
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const [left, right] = canonical.split("::");
  const before = left ? left.split(":") : [];
  const after = right ? right.split(":") : [];
  const groups = right === undefined ? before : [...before, ...Array<string>(8 - before.length - after.length).fill("0"), ...after];
  const words = groups.map((group) => parseInt(group, 16));
  // IPv4-mapped IPv6 must share the IPv4 allowance, rather than pool every IPv4 user into ::ffff/64.
  if (words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff) {
    return `${words[6] >> 8}.${words[6] & 255}.${words[7] >> 8}.${words[7] & 255}`;
  }
  return `${words.slice(0, 4).map((word) => word.toString(16)).join(":")}::/64`;
}
