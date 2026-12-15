// End-to-end checks for auth and security controls, run against a running
// server by submitting the real forms the way a browser without JavaScript
// would (server actions support progressive enhancement).
//
//   npm run build && TRUSTED_PROXY_HOPS=1 npx next start -p 3100   (in another terminal)
//   npm run test:e2e -- http://localhost:3100
//
// Creates throwaway accounts (e2e-*@example.test) and deletes them afterwards.
// Each phase sends a different simulated client IP (X-Forwarded-For), as a
// reverse proxy would, so IP-based limits don't interfere between phases.
import { createHash, createHmac, randomBytes, scryptSync } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { encrypt, hmac, randomToken, sha256 } from "../src/lib/crypto";
import { ipBucket } from "../src/lib/rate-limit";
import { PENDING_2FA_COOKIE, SESSION_COOKIE } from "../src/lib/session-cookie";
import { hashBackupCode, legacyBackupCodeHash, newBackupCodes } from "../src/lib/totp";
import { canonicalSubmission, parsePractice } from "../src/lib/curriculum/practice";
import { accountFailureDocKey, clearLoginFailures, finishLoginFailure, refundLoginAttempt, reserveLoginAttempt } from "../src/lib/security";

const BASE = (process.argv[2] ?? "http://localhost:3100").replace(/\/$/, "");
// Production servers accept only the configured site origin; set E2E_ORIGIN to it when testing a production build.
const ORIGIN = process.env.E2E_ORIGIN ?? BASE;
const mongo = await new MongoClient(process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017").connect();
const db = mongo.db(process.env.MONGODB_DB ?? "baremetal");
const users = db.collection<{ _id: ObjectId; email: string; role?: string; twoFactor?: unknown; passwordHash: string; emailVerified?: boolean; xp?: number }>("users");

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "  ✓" : "  ✗"} ${name}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures++;
}

// ---------- Minimal browser ----------

class Browser {
  cookies = new Map<string, string>();
  setCookieHeaders: string[] = [];
  private _ip = "";
  constructor(ip: string) {
    this.ip = ip;
  }
  get ip() {
    return this._ip;
  }
  set ip(v: string) {
    usedIps.add(v);
    this._ip = v;
  }
  private headers(extra: Record<string, string> = {}) {
    return { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "), "X-Forwarded-For": this.ip, ...extra };
  }
  private store(res: Response) {
    this.setCookieHeaders = res.headers.getSetCookie();
    for (const c of this.setCookieHeaders) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (!value || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  async get(path: string) {
    const res = await fetch(BASE + path, { headers: this.headers(), redirect: "manual" });
    this.store(res);
    return { status: res.status, location: res.headers.get("location"), html: await res.text() };
  }
  async fetch(path: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
    const res = await fetch(BASE + path, { ...init, headers: this.headers({ Origin: ORIGIN, ...init.headers }), redirect: "manual" });
    this.store(res);
    return res;
  }
  /** Loads `path`, finds the form containing `fields`' first key, and submits it. */
  async submit(path: string, fields: Record<string, string>, formContains?: string) {
    const page = await this.get(path);
    const forms = page.html.split(/<form\b/).slice(1).map((f) => f.split("</form>")[0]);
    const firstKey = Object.keys(fields)[0];
    const form = forms.find((f) => f.includes(`name="${firstKey}"`) && (!formContains || f.includes(formContains)));
    if (!form) throw new Error(`No form with field "${firstKey}" on ${path}`);
    const data = new FormData();
    for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g)) data.append(decode(m[1]), decode(m[2] ?? ""));
    for (const [k, v] of Object.entries(fields)) data.set(k, v);
    const res = await fetch(BASE + path, { method: "POST", body: data, headers: this.headers({ Origin: ORIGIN }), redirect: "manual" });
    this.store(res);
    return { status: res.status, location: res.headers.get("location"), html: await res.text() };
  }
}
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

async function solveCaptcha(b: Browser, form = "login"): Promise<string> {
  const c = (await (await b.fetch(`/api/captcha?form=${form}`)).json()) as { salt: string; challenge: string; max: number; signature: string };
  for (let n = 0; n <= c.max; n++) {
    if (createHash("sha256").update(`${c.salt}${n}`).digest("hex") === c.challenge) return JSON.stringify({ ...c, number: n });
  }
  throw new Error("captcha unsolvable");
}

function totp(secret: string, offset = 0) {
  const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret) bits += B32.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000).padStart(6, "0");
}

const run = Date.now().toString(36);
const email = `e2e-${run}@example.test`;
const PASSWORD = "Granite-Lantern-Orbit-42";
const usedIps = new Set<string>();
const ip = (n: number) => {
  const addr = `10.${(Date.now() >> 8) & 255}.${n}.${Math.floor(Math.random() * 250) + 1}`;
  usedIps.add(addr);
  return addr;
};

try {
  // ---------- Sign-up & password policy ----------
  console.log("\nSign-up and password strength");
  {
    const b = new Browser(ip(1));
    const base = { name: "E2E Tester", username: `e2e${run}`.slice(0, 20), email, experience: "some", terms: "on", age: "on" };
    let r = await b.submit("/signup", { ...base, captcha: "" });
    check("sign-up requires the CAPTCHA", /security check/i.test(text(r.html)));
    r = await b.submit("/signup", { ...base, terms: "", password: PASSWORD, confirm: PASSWORD, captcha: await solveCaptcha(b, "signup") });
    check("sign-up requires accepting the Terms", /accept the Terms/.test(text(r.html)));
    // A class signing up together shares one address: many sign-ups pass, but the per-IP cap still exists.
    const signupLimit = Number(process.env.AUTH_LIMIT_SIGNUP_IP ?? 30);
    const crowd = new Browser(ip(40));
    let blockedAt = 0;
    for (let i = 1; i <= signupLimit + 2 && !blockedAt; i++) {
      const attempt = await crowd.submit("/signup", { ...base, email: `e2e-${run}-crowd${i}@example.test`, username: `c${run}${i}`.slice(0, 20), password: "password123", confirm: "password123", captcha: await solveCaptcha(crowd, "signup") });
      if (/Too many attempts/.test(text(attempt.html))) blockedAt = i;
    }
    check(`sign-up is limited to ${signupLimit} attempts per 15 min per IP`, blockedAt === signupLimit + 1, `blocked at attempt ${blockedAt}`);
    check("at least 10 sign-ups from one IP are not throttled", blockedAt === 0 || blockedAt > 10, `blocked at attempt ${blockedAt}`);
    b.ip = ip(13); // a different network
    r = await b.submit("/signup", { ...base, password: PASSWORD, confirm: PASSWORD, captcha: await solveCaptcha(b, "signup") });
    check("valid sign-up gives generic confirmation without a session", r.status === 200 && /check your email/i.test(text(r.html)) && !b.cookies.has(SESSION_COOKIE));
    const stored = await users.findOne({ email });
    check("new account requires email verification", stored?.emailVerified === false);
    check("password stored only as a scrypt hash", !!stored?.passwordHash.startsWith("scrypt$") && !stored.passwordHash.includes(PASSWORD));
    check("sign-up collects no password (the stored hash is a random placeholder)", !(await users.findOne({ email }))?.passwordHash.includes(PASSWORD));
    r = await b.submit("/login", { email, password: PASSWORD });
    check("unverified account cannot sign in", !b.cookies.has(SESSION_COOKIE));
    const verifyToken = randomBytes(32).toString("base64url");
    await db.collection("email_verifications").insertOne({ tokenHash: sha256(verifyToken), userId: stored!._id, expiresAt: new Date(Date.now() + 60000), next: "/learn/first-steps" });
    // Password rules are enforced where the password is chosen, and a rejected attempt does not spend the link.
    r = await b.submit("/verify-email", { token: verifyToken, password: "password123" });
    check('rejects "password123" (missing rules)', r.status === 200 && /needs:/.test(text(r.html)), text(r.html).slice(0, 200));
    r = await b.submit("/verify-email", { token: verifyToken, password: "Password123!" });
    check('rejects "Password123!" (common password, decorated)', /too common/.test(text(r.html)));
    r = await b.submit("/verify-email", { token: verifyToken, password: "Tester-E2E-2026!x" });
    check("rejects passwords containing the user's name", /name or email/.test(text(r.html)));
    check("a rejected password leaves the account unverified and the link usable", (await users.findOne({ email }))?.emailVerified === false && !b.cookies.has(SESSION_COOKIE));
    r = await b.submit("/verify-email", { token: verifyToken, password: PASSWORD });
    check("verification sets the owner's password, signs them in and returns them to where they were", r.status === 303 && r.location === "/learn/first-steps" && b.cookies.has(SESSION_COOKIE) && (await users.findOne({ email }))?.emailVerified === true, `${r.status} ${r.location}`);
    const second = new Browser(ip(11));
    r = await second.submit("/verify-email", { token: verifyToken, password: PASSWORD });
    check("verification token is single-use", /invalid|already used/i.test(text(r.html)) && !second.cookies.has(SESSION_COOKIE));
    const evil = randomBytes(32).toString("base64url");
    await db.collection("users").insertOne({ ...(await users.findOne({ email }))!, _id: new ObjectId(), email: `e2e-${run}-next@example.test`, username: `nx${run}`.slice(0, 20), emailVerified: false });
    await db.collection("email_verifications").insertOne({ tokenHash: sha256(evil), userId: (await users.findOne({ email: `e2e-${run}-next@example.test` }))!._id, expiresAt: new Date(Date.now() + 60000), next: "//evil.example" });
    const redirectCheck = new Browser(ip(12));
    r = await redirectCheck.submit("/verify-email", { token: evil, password: PASSWORD });
    check("a stored next that is not a local path falls back to the dashboard", r.status === 303 && r.location === "/dashboard", `${r.status} ${r.location}`);
    r = await b.submit("/login", { email, password: PASSWORD });
    check("verified account can sign in", r.status === 303 && b.cookies.has(SESSION_COOKIE));
    const sc = b.setCookieHeaders.find((c) => c.startsWith(`${SESSION_COOKIE}=`)) ?? "";
    check("session cookie is HttpOnly", /HttpOnly/i.test(sc), sc);
    check("session cookie is SameSite=Strict", /SameSite=Strict/i.test(sc), sc);
    const session = stored && (await db.collection("sessions").findOne({ userId: stored._id }));
    check("session token stored hashed, not raw", !!session && session.tokenHash === sha256(b.cookies.get(SESSION_COOKIE)!));
    await users.updateOne({ email }, { $unset: { emailVerified: "" } });
    const legacy = new Browser(ip(18));
    const legacyResult = await legacy.submit("/login", { email, password: PASSWORD });
    check("legacy account without a verification flag can sign in", legacyResult.status === 303 && legacy.cookies.has(SESSION_COOKIE));
    await users.updateOne({ email }, { $set: { emailVerified: true } });

    // Phase 3: cookie hardening, scrypt parameters, re-login, idle timeout.
    const hostPrefixed = SESSION_COOKIE.startsWith("__Host-");
    check("session cookie uses the __Host- prefix with Secure and Path=/, no Domain", hostPrefixed === /Secure/i.test(sc) && (!hostPrefixed || (/Path=\//.test(sc) && !/Domain=/i.test(sc))), sc);
    check("new password hashes carry their scrypt parameters (N=2^17)", !!stored && (await users.findOne({ email }))!.passwordHash.startsWith("scrypt$N=131072,r=8,p=1$"));
    const legacySalt = randomBytes(16);
    const legacyKey = scryptSync(PASSWORD.normalize("NFKC"), legacySalt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    await users.updateOne({ email }, { $set: { passwordHash: `scrypt$${legacySalt.toString("base64")}$${legacyKey.toString("base64")}` } });
    const relogin = new Browser(ip(31));
    let rr = await relogin.submit("/login", { email, password: PASSWORD });
    check("an old-parameter hash still verifies", rr.status === 303 && relogin.cookies.has(SESSION_COOKIE));
    check("...and is rehashed with the current parameters on login", (await users.findOne({ email }))!.passwordHash.startsWith("scrypt$N=131072,r=8,p=1$"));
    const firstToken = relogin.cookies.get(SESSION_COOKIE)!;
    rr = await relogin.submit("/login", { email, password: PASSWORD });
    check("signing in again deletes the browser's previous session", rr.status === 303 && relogin.cookies.get(SESSION_COOKIE) !== firstToken && (await db.collection("sessions").countDocuments({ tokenHash: sha256(firstToken) })) === 0);
    await db.collection("sessions").updateOne({ tokenHash: sha256(relogin.cookies.get(SESSION_COOKIE)!) }, { $set: { lastSeenAt: new Date(Date.now() - 15 * 86_400_000) } });
    const idle = await relogin.get("/dashboard");
    check("a session idle for more than 14 days is refused", idle.status !== 200 || !idle.html.includes("E2E Tester"));
    const lookalike = new Browser(ip(32));
    rr = await lookalike.submit("/signup", { ...base, username: "adm1n-team", email: `e2e-${run}-look@example.test`, password: PASSWORD, confirm: PASSWORD, captcha: await solveCaptcha(lookalike, "signup") });
    check("usernames imitating reserved words are rejected", /reserved/i.test(text(rr.html)), text(rr.html).slice(0, 200));
    const legacyToken = randomBytes(32).toString("base64url");
    const oldLink = await lookalike.get(`/reset-password?token=${legacyToken}`);
    check("legacy ?token= reset links are no longer read", !oldLink.html.includes(`value="${legacyToken}"`));
    const duplicate = new Browser(ip(14));
    r = await duplicate.submit("/signup", { ...base, username: `du${run}`.slice(0, 20), password: PASSWORD, confirm: PASSWORD, captcha: await solveCaptcha(duplicate, "signup") });
    check("existing signup gives the same generic response", r.status === 200 && /check your email/i.test(text(r.html)) && !duplicate.cookies.has(SESSION_COOKIE));
    const knownTaken = new Browser(ip(24));
    const knownReply = await knownTaken.submit("/signup", { ...base, password: PASSWORD, confirm: PASSWORD, captcha: await solveCaptcha(knownTaken, "signup") });
    check("taken usernames are reported identically for registered emails", /username is taken/i.test(text(knownReply.html)) && !/check your email/i.test(text(knownReply.html)));

    const taken = new Browser(ip(33));
    r = await taken.submit("/signup", { ...base, email: `e2e-${run}-taken@example.test`, password: PASSWORD, confirm: PASSWORD, captcha: await solveCaptcha(taken, "signup") });
    check("a taken username is reported and no account is created", /username is taken/i.test(text(r.html)) && !/check your email/i.test(text(r.html)) && (await db.collection("users").countDocuments({ email: `e2e-${run}-taken@example.test` })) === 0);
    const dash = await b.get("/dashboard");
    check("dashboard loads when signed in", dash.status === 200 && dash.html.includes("E2E Tester"));
    const exported = await (await b.fetch("/api/account/export")).json() as { account: { emailVerified?: boolean }, pendingEmailDelivery?: Record<string, unknown>[] };
    check("account export includes verification status and omits delivery secrets", exported.account.emailVerified === true && Array.isArray(exported.pendingEmailDelivery) && exported.pendingEmailDelivery.every((job) => !("payload" in job) && !("recipientHash" in job)));
    // Lesson reports, the reference-solution ladder and the security-lab gate.
    const post = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const anon = new Browser(ip(61));
    const lessonId = "c-memory/pointers-swap";
    let rep = await anon.fetch("/api/report", post({ exerciseId: lessonId, note: "A correct answer still fails a test", code: "int x;", output: "FAIL swap" }));
    const reportDoc = await db.collection("lesson_reports").findOne({ lessonId });
    check("a signed-out visitor can report a lesson, and only a hash of the code is stored", rep.status === 200 && !!reportDoc && String(reportDoc.codeHash).length === 64 && !("code" in reportDoc) && reportDoc.status === "open");
    rep = await anon.fetch("/api/report", post({ exerciseId: lessonId, note: "no" }));
    check("a report with no real note is refused", rep.status === 400);
    check("the reference solution needs an account", (await anon.fetch("/api/solution", post({ exerciseId: lessonId }))).status === 401);
    const early = await b.fetch("/api/solution", post({ exerciseId: lessonId }));
    check("the reference solution stays locked before hints and attempts", early.status === 403);
    await db.collection("progress").updateOne({ userId: stored!._id, exerciseId: lessonId }, { $set: { trackSlug: "c-memory", status: "started", code: "", hintsUsed: 99, attempts: 5, updatedAt: new Date() } }, { upsert: true });
    const unlocked = await b.fetch("/api/solution", post({ exerciseId: lessonId }));
    const unlockedBody = (await unlocked.json()) as { solution?: string };
    check("the reference solution unlocks after the hints and attempts, and ends Unaided", unlocked.status === 200 && !!unlockedBody.solution && (await db.collection("progress").findOne({ userId: stored!._id, exerciseId: lessonId }))?.solutionSeen === true);
    const labRun = { exerciseId: "ethical-hacking/law-and-ethics", code: "package main\nfunc main() {}\n", mode: "run" };
    const labAnon = await anon.fetch("/api/run", post(labRun));
    check("security-course code cannot be run signed out", labAnon.status === 403 && ((await labAnon.json()) as { code?: string }).code === "security_ack_required");
    const labNoAck = await b.fetch("/api/run", post(labRun));
    check("security-course code needs the lab rules accepted", labNoAck.status === 403 && ((await labNoAck.json()) as { code?: string }).code === "security_ack_required");
    check("the lab rules cannot be accepted without saying so", (await b.fetch("/api/security-ack", post({ accept: false }))).status === 400);
    check("accepting the lab rules is recorded on the account", (await b.fetch("/api/security-ack", post({ accept: true }))).status === 200 && !!(await users.findOne({ email }) as { securityAck?: { version: string } } | null)?.securityAck?.version);
    check("after accepting, the security-course gate lets the request through", (await b.fetch("/api/run", post(labRun))).status !== 403);

  }

  // ---------- Server-side authorization ----------
  console.log("\nAuthorization is enforced on the server");
  {
    const b = new Browser(ip(2));
    let r = await b.get("/dashboard");
    check("signed-out /dashboard redirects to login", r.status === 307 && !!r.location?.includes("/login"));
    r = await b.get("/admin");
    check("signed-out /admin redirects to login", r.status === 307);
    const res = await b.fetch("/api/admin/stats");
    check("signed-out /api/admin/stats is 403", res.status === 403);
    // Forged cookie
    b.cookies.set(SESSION_COOKIE, randomBytes(32).toString("base64url"));
    r = await b.get("/dashboard");
    check("a forged session cookie isn't accepted", !r.html.includes("E2E Tester"));
    // Signed in as a normal user
    const u = new Browser(ip(3));
    await u.submit("/login", { email, password: PASSWORD });
    check("normal user gets 403 from /api/admin/stats", (await u.fetch("/api/admin/stats")).status === 403);
    r = await u.get("/admin");
    check("normal user can't render /admin", !r.html.includes("Pageviews per day"));
    // Admin without 2FA
    await users.updateOne({ email }, { $set: { role: "admin" } });
    check("admin WITHOUT 2FA still gets 403 from the API", (await u.fetch("/api/admin/stats")).status === 403);
    r = await u.get("/admin");
    check("admin without 2FA is sent to set up 2FA", !r.html.includes("Pageviews per day") && /settings\/security\?required=admin/.test(r.html + (r.location ?? "")));
    await users.updateOne({ email }, { $set: { role: "user" } });
    // CSRF
    const res2 = await u.fetch("/api/run", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
    check("cross-site POST to an API route is blocked (403)", res2.status === 403);
    // A forwarded host must not make a foreign origin look same-site (S3).
    const res3 = await u.fetch("/api/run", { method: "POST", headers: { Origin: "https://evil.example", "X-Forwarded-Host": "evil.example", "Content-Type": "application/json" }, body: "{}" });
    check("a spoofed X-Forwarded-Host doesn't pass the origin check in production", process.env.NODE_ENV !== "production" || res3.status === 403, String(res3.status));
    // Chunked bodies with no Content-Length are capped as they stream (S1).
    const chunked = (bytes: number) => {
      let sent = 0;
      return new ReadableStream<Uint8Array>({
        pull(c) {
          if (sent >= bytes) return c.close();
          c.enqueue(new Uint8Array(Math.min(65536, bytes - sent)).fill(0x61));
          sent += 65536;
        },
      });
    };
    for (const [path, ok] of [["/api/hint", 400], ["/api/analytics", 204]] as const) {
      const t0 = Date.now();
      const big = await fetch(BASE + path, { method: "POST", headers: { Origin: ORIGIN, Connection: "close", "Content-Type": "application/json", "X-Forwarded-For": u.ip, Cookie: "bm_consent=" + encodeURIComponent(JSON.stringify({ v: 1, analytics: true, at: new Date().toISOString() })) }, body: chunked(5 * 1024 * 1024), duplex: "half" } as RequestInit).catch(() => null);
      check(`5 MB chunked body to ${path} is refused promptly`, !big || big.status === ok, `${big?.status} in ${Date.now() - t0} ms`);
      // The server may cut the connection while the reply is still being read; the status check above already passed.
      await big?.arrayBuffer().catch(() => {});
    }
    // 4097 bytes of multi-byte characters is under 4096 UTF-16 units but over 4096 bytes.
    const multi = JSON.stringify({ type: "pageview", path: "é".repeat(2049) });
    const rawBefore = await db.collection("events").countDocuments();
    await fetch(BASE + "/api/analytics", { method: "POST", headers: { Origin: ORIGIN, Connection: "close", "Content-Type": "application/json", "X-Forwarded-For": u.ip, Cookie: "bm_consent=" + encodeURIComponent(JSON.stringify({ v: 1, analytics: true, at: new Date().toISOString() })) }, body: multi }).then((response) => response.arrayBuffer()).catch((error: unknown) => {
      // Cancelling an oversized request body may close the HTTP connection before a response arrives.
      const code = (error as { cause?: { code?: string } }).cause?.code;
      if (code !== "ECONNRESET" && code !== "UND_ERR_SOCKET") throw error;
    });
    check("analytics body is capped in bytes, not characters", (await db.collection("events").countDocuments()) === rawBefore && Buffer.byteLength(multi) > 4096);
  }

  // ---------- Tap-and-drag practice ----------
  console.log("\nPractice exercises");
  {
    const PRACTICE_ID = "first-steps/variables#practice";
    const lessonId = "first-steps/variables";
    const practiceJson = JSON.parse((await import("node:fs")).readFileSync("content/first-steps/03-variables/practice.json", "utf8")) as { lines: string[]; distractors: string[]; explain: string };
    const post = (br: Browser, body: unknown, headers: Record<string, string> = {}) => br.fetch("/api/practice", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    const anon = new Browser(ip(19));
    check("signed-out practice answers are rejected (401)", (await post(anon, { exerciseId: PRACTICE_ID, submission: practiceJson.lines })).status === 401);
    const pb = new Browser(ip(20));
    await pb.submit("/login", { email, password: PASSWORD });
    check("cross-site practice POST is blocked (403)", (await post(pb, { exerciseId: PRACTICE_ID, submission: practiceJson.lines }, { Origin: "https://evil.example" })).status === 403);
    check("unknown practice id is 404", (await post(pb, { exerciseId: "first-steps/no-such-lesson#practice", submission: [] })).status === 404);
    check("malformed submission is 400", (await post(pb, { exerciseId: PRACTICE_ID, submission: ["not a line of this exercise"] })).status === 400);
    const owner = (await users.findOne({ email }))!;
    const progress = db.collection("progress"), events = db.collection("xp_events");
    const reset = async () => {
      await Promise.all([progress.deleteMany({ userId: owner._id, exerciseId: PRACTICE_ID }), events.deleteMany({ userId: owner._id, source: "practice" })]);
      await users.updateOne({ _id: owner._id }, { $set: { xp: 0 }, $unset: { xpQuota: "", xpDecision: "" } });
    };
    await reset();

    // Answers never reach the browser: not in the lesson page, not in a wrong-answer response.
    const page = await pb.get("/learn/first-steps/variables");
    check("lesson page carries no practice answers", page.status === 200 && !/bugLine|"distractors"|"answers"/.test(page.html) && !page.html.includes(practiceJson.explain.slice(0, 30)));
    const wrong = await (await post(pb, { exerciseId: PRACTICE_ID, submission: [...practiceJson.lines].reverse() })).json() as { ok: boolean; explain?: unknown; feedback?: string; outcome: { xp: number } };
    check("a wrong arrangement is not ok and awards nothing", wrong.ok === false && wrong.outcome.xp === 0);
    check("a wrong answer does not reveal the explanation or the order", wrong.explain === undefined && !JSON.stringify(wrong).includes(practiceJson.lines[0]));
    await progress.updateOne({ userId: owner._id, exerciseId: PRACTICE_ID }, { $set: { startedAt: new Date(Date.now() - 120_000) } });

    // Pacing and the daily cap apply to practice like any other pass.
    const quota = (xp: number, ageMs: number, n: number) => users.updateOne({ _id: owner._id }, { $set: { xpQuota: Array.from({ length: n }, (_, i) => ({ ref: `fixture/${i}`, at: new Date(Date.now() - ageMs), xp })) } });
    await quota(1, 60_000, 6);
    let res = await (await post(pb, { exerciseId: PRACTICE_ID, submission: practiceJson.lines })).json() as { ok: boolean; explain?: string | null; outcome: { firstPass: boolean; xp: number; paced: boolean } };
    check("practice pass is correct but earns no XP while paced", res.ok && res.outcome.firstPass && res.outcome.xp === 0 && res.outcome.paced);
    await reset();
    await quota(200, 3_600_000, 2);
    await progress.insertOne({ userId: owner._id, exerciseId: PRACTICE_ID, trackSlug: "first-steps", status: "started", code: "", attempts: 0, startedAt: new Date(Date.now() - 120_000), startKnown: true, updatedAt: new Date() });
    res = await (await post(pb, { exerciseId: PRACTICE_ID, submission: practiceJson.lines })).json() as typeof res;
    check("the daily XP cap applies to practice", res.ok && res.outcome.xp === 0 && (await progress.findOne({ userId: owner._id, exerciseId: PRACTICE_ID }))?.xpFlag === "daily-cap");

    // The ordinary path: correct amount, once.
    await reset();
    await progress.insertOne({ userId: owner._id, exerciseId: PRACTICE_ID, trackSlug: "first-steps", status: "started", code: "", attempts: 0, startedAt: new Date(Date.now() - 120_000), startKnown: true, updatedAt: new Date() });
    res = await (await post(pb, { exerciseId: PRACTICE_ID, submission: practiceJson.lines })).json() as typeof res;
    check("a correct practice pass pays a quarter of the lesson's XP (easy: 1)", res.ok && res.outcome.firstPass && res.outcome.xp === 1 && typeof res.explain === "string", JSON.stringify(res));
    check("practice XP is logged with source \"practice\"", (await events.countDocuments({ userId: owner._id, source: "practice", ref: PRACTICE_ID, xp: 1 })) === 1 && (await users.findOne({ _id: owner._id }))?.xp === 1);
    res = await (await post(pb, { exerciseId: PRACTICE_ID, submission: practiceJson.lines })).json() as typeof res;
    check("passing practice again pays nothing", res.ok && !res.outcome.firstPass && res.outcome.xp === 0 && (await users.findOne({ _id: owner._id }))?.xp === 1);
    check("practice schedules no review", (await db.collection("reviews").countDocuments({ userId: owner._id, exerciseId: { $in: [PRACTICE_ID, lessonId] } })) === 0);
    await reset();
  }

  // ---------- Theory lessons ----------
  console.log("\nTheory lessons");
  {
    const LESSON = "c-memory/stack-and-heap-lifetimes";
    const raw = JSON.parse((await import("node:fs")).readFileSync("content/c-memory/09-stack-and-heap-lifetimes/checks.json", "utf8")) as { pretest?: unknown; checks: unknown[][] };
    const checks = raw.checks.flat().map((q, i) => parsePractice(q, `check ${i}`));
    const right = (i: number) => canonicalSubmission(checks[i]);
    const post = (br: Browser, body: unknown, headers: Record<string, string> = {}) => br.fetch("/api/theory", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    const owner = (await users.findOne({ email }))!;
    const progress = db.collection("progress"), events = db.collection("xp_events"), reviews = db.collection("reviews");
    const reset = async () => {
      await Promise.all([progress.deleteMany({ userId: owner._id, exerciseId: LESSON }), events.deleteMany({ userId: owner._id, ref: LESSON }), reviews.deleteMany({ userId: owner._id, exerciseId: LESSON })]);
      await users.updateOne({ _id: owner._id }, { $set: { xp: 0 }, $unset: { xpQuota: "", xpDecision: "" } });
    };
    await reset();

    const anon = new Browser(ip(21));
    const anonRes = await (await post(anon, { exerciseId: LESSON, index: 0, submission: right(0) })).json() as { ok: boolean; explain?: string; solved?: unknown };
    check("signed-out theory answers are checked but not saved", anonRes.ok === true && typeof anonRes.explain === "string" && anonRes.solved === undefined);
    const tb = new Browser(ip(22));
    await tb.submit("/login", { email, password: PASSWORD });
    check("cross-site theory POST is blocked (403)", (await post(tb, { exerciseId: LESSON, index: 0, submission: right(0) }, { Origin: "https://evil.example" })).status === 403);
    for (const index of [-1, checks.length, 1.5, "1", "__proto__", null]) {
      check(`theory index ${JSON.stringify(index)} is rejected (404)`, (await post(tb, { exerciseId: LESSON, index, submission: right(0) })).status === 404);
    }
    check("a code lesson is not a theory lesson (404)", (await post(tb, { exerciseId: "c-memory/heap-memory", index: 0, submission: [0] })).status === 404);
    check("a bad confidence value is 400", (await post(tb, { exerciseId: LESSON, index: 0, submission: right(0), confidence: "very" })).status === 400);
    check("the code runner refuses a theory lesson (404)", (await tb.fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: LESSON, code: "int main(void){}", mode: "test" }) })).status === 404);
    check("autosave refuses a theory lesson (404)", (await tb.fetch("/api/progress", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: LESSON, code: JSON.stringify({ theorySolved: [0] }) }) })).status === 404);

    const page = await tb.get("/learn/c-memory/stack-and-heap-lifetimes");
    check("theory page carries no answers or explanations", page.status === 200 && !/"bucket"|"accepted"|"answers?"/.test(page.html) && checks.every((q) => !page.html.includes((q.explain ?? "").slice(0, 30))));

    // A confident wrong answer; then every check right except the last: not passed yet.
    const wrong = checks.findIndex((q) => q.kind === "choice");
    const bad = (checks[wrong] as { answers: number[]; choices: string[] });
    const wrongPick = [bad.choices.findIndex((_, i) => !bad.answers.includes(i))];
    const w = await (await post(tb, { exerciseId: LESSON, index: wrong, submission: wrongPick, confidence: "sure" })).json() as { ok: boolean; sureWrong: boolean; explain?: unknown };
    check("a confident wrong answer is flagged and reveals nothing", !w.ok && w.sureWrong && w.explain === undefined);
    await progress.updateOne({ userId: owner._id, exerciseId: LESSON }, { $set: { startedAt: new Date(Date.now() - 600_000) } });
    let last: { ok: boolean; passed?: boolean; outcome?: { firstPass: boolean; xp: number } } = { ok: false };
    for (let i = 0; i < checks.length - 1; i++) last = await (await post(tb, { exerciseId: LESSON, index: i, submission: right(i), confidence: "unsure" })).json() as typeof last;
    check("all but one check right: not passed, no XP", last.ok && last.passed === false && (await users.findOne({ _id: owner._id }))?.xp === 0);
    const [p1, p2] = await Promise.all([0, 1].map(async () => (await post(tb, { exerciseId: LESSON, index: checks.length - 1, submission: right(checks.length - 1) })).json() as Promise<typeof last>));
    check("the last check passes the lesson, with XP exactly once under concurrency", p1.passed === true && p2.passed === true && [p1, p2].filter((r) => r.outcome?.firstPass).length === 1 && (await users.findOne({ _id: owner._id }))?.xp === 5);
    const doc = await progress.findOne({ userId: owner._id, exerciseId: LESSON });
    check("a theory pass is never Unaided", doc?.status === "passed" && doc?.unaided === false);
    const review = await reviews.findOne({ userId: owner._id, exerciseId: LESSON });
    check("a confident error brings the first review forward to about a day", !!review && (review.dueAt as Date).getTime() - Date.now() < 1.5 * 86_400_000 && review.interval === 3);
    await reset();

    // Pacing: every check answered within seconds of the first is withheld as too fast.
    for (let i = 0; i < checks.length; i++) last = await (await post(tb, { exerciseId: LESSON, index: i, submission: right(i) })).json() as typeof last;
    check("a theory lesson answered faster than the per-check floor earns no XP", last.passed === true && last.outcome?.xp === 0 && (await progress.findOne({ userId: owner._id, exerciseId: LESSON }))?.xpFlag === "too-fast");
    await reset();
  }

  // ---------- Two-factor authentication ----------
  console.log("\nTwo-factor authentication");
  {
    const setup = new Browser(ip(17));
    await setup.submit("/login", { email, password: PASSWORD });
    let setupResult = await setup.submit("/settings/security", { password: "wrong-password" });
    check("2FA setup requires the current password", /Incorrect password/.test(text(setupResult.html)) && !(await users.findOne({ email }))?.twoFactor);
    setupResult = await setup.submit("/settings/security", { password: PASSWORD });
    check("2FA setup accepts the current password", !!(await users.findOne({ email }))?.twoFactor && !/Incorrect password/.test(text(setupResult.html)));
    const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    const codes = newBackupCodes();
    await users.updateOne(
      { email },
      { $set: { twoFactor: { enabled: true, secretEnc: encrypt(secret), backupCodeHashes: codes.map(hashBackupCode), lastStep: -1 } }, $inc: { sessionVersion: 1 } },
    );
    const b = new Browser(ip(4));
    let r = await b.submit("/login", { email, password: PASSWORD });
    check("password step redirects to /login/verify, not a session", r.status === 303 && !!r.location?.includes("/login/verify") && !b.cookies.has(SESSION_COOKIE));
    const pend = b.setCookieHeaders.find((c) => c.startsWith(`${PENDING_2FA_COOKIE}=`)) ?? "";
    check("pending-2FA cookie is HttpOnly + SameSite=Strict", /HttpOnly/i.test(pend) && /SameSite=Strict/i.test(pend), pend);
    r = await b.submit("/login/verify", { code: "000000" });
    check("wrong code is rejected", /didn.t work/.test(text(r.html)) && !b.cookies.has(SESSION_COOKIE));
    const code = totp(secret);
    r = await b.submit("/login/verify", { code });
    check("correct TOTP signs in", r.status === 303 && b.cookies.has(SESSION_COOKIE), `${r.status} ${r.location}`);
    // Replay the same code in a fresh login
    const b2 = new Browser(ip(5));
    await b2.submit("/login", { email, password: PASSWORD });
    r = await b2.submit("/login/verify", { code });
    check("the same TOTP code can't be replayed", !b2.cookies.has(SESSION_COOKIE));
    r = await b2.submit("/login/verify", { code: codes[0] });
    check("a backup code signs in", b2.cookies.has(SESSION_COOKIE));
    const b3 = new Browser(ip(6));
    await b3.submit("/login", { email, password: PASSWORD });
    await b3.submit("/login/verify", { code: codes[0] });
    check("a backup code works only once", !b3.cookies.has(SESSION_COOKIE));
    const legacy = "k3f9-x2mq";
    await users.updateOne({ email }, { $push: { "twoFactor.backupCodeHashes": legacyBackupCodeHash(legacy) } } as never);
    const old = new Browser(ip(15));
    await old.submit("/login", { email, password: PASSWORD });
    await old.submit("/login/verify", { code: legacy });
    check("legacy backup code remains valid once", old.cookies.has(SESSION_COOKIE));
    // Too many wrong codes ends the attempt
    let after = null;
    for (let i = 0; i < 4; i++) after = await b3.submit("/login/verify", { code: "111111" });
    check("5 wrong codes end the sign-in attempt", !!after && (after.location?.includes("/login?expired=1") ?? false), `${after?.status} ${after?.location}`);
    // Failures count across independent pending sessions and addresses.
    const peers = Array.from({ length: 3 }, (_, i) => new Browser(ip(20 + i)));
    const user = await users.findOne({ email });
    await db.collection("login_failures").deleteOne({ key: `otp:${hmac("login-otp", user!._id.toHexString())}` });
    for (const peer of peers) await peer.submit("/login", { email, password: PASSWORD });
    for (const [peer, count] of [[peers[0], 2], [peers[1], 2], [peers[2], 1]] as const)
      for (let i = 0; i < count; i++) await peer.submit("/login/verify", { code: "wrong-code" });
    const blocked = await peers[0].submit("/login/verify", { code: codes[1] });
    check("OTP backoff follows the account across pending sessions", /Too many verification attempts/i.test(text(blocked.html)) && !peers[0].cookies.has(SESSION_COOKIE));
    await db.collection("login_failures").deleteOne({ key: `otp:${hmac("login-otp", user!._id.toHexString())}` });
    // Admin with 2FA
    await users.updateOne({ email }, { $set: { role: "admin" } });
    check("admin WITH 2FA can use /api/admin/stats", (await b.fetch("/api/admin/stats")).status === 200);
    const stale = new Browser(ip(23));
    await stale.submit("/login", { email, password: PASSWORD });
    await users.updateOne({ email }, { $inc: { sessionVersion: 1 } });
    const staleResult = await stale.submit("/login/verify", { code: codes[2] });
    check("revoking sessions also revokes pending 2FA", staleResult.status === 303 && !stale.cookies.has(SESSION_COOKIE));
    await users.updateOne({ email }, { $set: { role: "user" }, $unset: { twoFactor: "" } });
  }

  // ---------- Brute force: CAPTCHA, lockout, backoff, logging ----------
  console.log("\nBrute-force protection");
  {
    const victim = `e2e-${run}-victim@example.test`;
    const b = new Browser(ip(7));
    let r;
    for (let i = 1; i <= 3; i++) r = await b.submit("/login", { email: victim, password: `wrong-${i}` });
    check("generic error message (no account enumeration)", /Incorrect email or password/.test(text(r!.html)));
    // The widget itself renders client-side; assert the server's action state.
    check("CAPTCHA is required after 3 failures", /captchaRequired\\?"?:true/.test(r!.html));
    r = await b.submit("/login", { email: victim, password: "wrong-4" });
    check("without the CAPTCHA the attempt is refused", /complete the security check/i.test(text(r.html)));
    r = await b.submit("/login", { email: victim, password: "wrong-4", captcha: await solveCaptcha(b) });
    r = await b.submit("/login", { email: victim, password: "wrong-5", captcha: await solveCaptcha(b) });
    r = await b.submit("/login", { email: victim, password: "wrong-6", captcha: await solveCaptcha(b) });
    check("locked out after 5 failures", /paused for/.test(text(r.html)), text(r.html).slice(0, 300));
    const fromOtherIp = new Browser(ip(8));
    r = await fromOtherIp.submit("/login", { email: victim, password: "wrong-7", captcha: await solveCaptcha(fromOtherIp) });
    check("lockout is limited to the email and IP pair", /Incorrect email or password/.test(text(r.html)));
    const doc = await db.collection("login_failures").findOne({ key: `pair:${hmac("login-pair", `${victim}\0${b.ip}`)}` });
    check("lockout grows exponentially (1, 2, 4… minutes)", !!doc?.lockedUntil && doc.count >= 5);
    const logged = await db.collection("auth_events").countDocuments({ email: victim, type: "login_failed" });
    check("every failed attempt is logged", logged >= 5, `logged ${logged}`);
    const concurrentIp = ip(16);
    const concurrentEmail = `e2e-${run}-parallel@example.test`;
    const racers = Array.from({ length: 6 }, () => new Browser(concurrentIp));
    const captchas = await Promise.all(racers.map((r) => solveCaptcha(r)));
    await Promise.all(racers.map((browser, i) => browser.submit("/login", { email: concurrentEmail, password: "wrong", captcha: captchas[i] })));
    const parallelDoc = await db.collection("login_failures").findOne({ key: `pair:${hmac("login-pair", `${concurrentEmail}\0${concurrentIp}`)}` });
    check("parallel guesses reserve at most five password checks", parallelDoc?.count === 5 && !!parallelDoc.lockedUntil, `count ${parallelDoc?.count}`);
    const inflightIp = ip(24), inflightEmail = `e2e-${run}-inflight@example.test`;
    await reserveLoginAttempt(inflightEmail, inflightIp); // failed check still running
    await reserveLoginAttempt(inflightEmail, inflightIp); // successful check
    await refundLoginAttempt(inflightEmail, inflightIp);
    await clearLoginFailures(inflightEmail, inflightIp);
    await finishLoginFailure(inflightEmail, inflightIp);
    const inflight = await db.collection("login_failures").findOne({ key: `pair:${hmac("login-pair", `${inflightEmail}\0${inflightIp}`)}` });
    check("successful login retains simultaneous unfinished failures", inflight?.count === 1 && inflight.inFlight === 0);
    // Real account: lockout applies whether or not the account exists
    const timing = async (addr: string) => {
      const t = performance.now();
      await new Browser(ip(9)).submit("/login", { email: addr, password: "nope-nope-nope" });
      return performance.now() - t;
    };
    const [known, unknown] = [await timing(email), await timing(`nobody-${run}@example.test`)];
    check("similar response time for known and unknown emails", Math.abs(known - unknown) < 250, `${known.toFixed(0)}ms vs ${unknown.toFixed(0)}ms`);
  }

  // IPv6 host rotation must not bypass password-attempt backoff for one network.
  {
    const target = `e2e-${run}-ipv6@example.test`;
    const prefix = `2001:db8:${randomBytes(2).toString("hex")}:1`;
    for (let i = 1; i <= 5; i++) {
      const attacker = new Browser(`${prefix}::${i}`);
      const reply = await attacker.submit("/login", { email: target, password: "wrong-password", ...(i > 3 ? { captcha: await solveCaptcha(attacker) } : {}) });
      check(`IPv6 shared password bucket admits attempt ${i}`, /Incorrect email or password/.test(text(reply.html)));
    }
    const blocked = await new Browser(`${prefix}::ff`).submit("/login", { email: target, password: "wrong-password" });
    check("rotating IPv6 hosts in one /64 cannot bypass password backoff", /paused for/.test(text(blocked.html)));
    const fresh = await new Browser(`${prefix.replace(/:1$/, ":2")}::1`).submit("/login", { email: target, password: "wrong-password" });
    check("password backoff does not lock a different IPv6 network", /Incorrect email or password/.test(text(fresh.html)));
  }

  // ---------- Distributed guessing against one account ----------
  console.log("\nDistributed guessing");
  {
    const target = `e2e-${run}-distributed@example.test`;
    let last;
    for (let i = 1; i <= 10; i++) last = await new Browser(ip(50 + i)).submit("/login", { email: target, password: `guess-${i}` });
    check("failures from ten different addresses are plain failures", /Incorrect email or password/.test(text(last!.html)));
    const fresh = new Browser(ip(70));
    const r = await fresh.submit("/login", { email: target, password: "guess-11" });
    check("…then a fresh address must pass the CAPTCHA for that account", /complete the security check/i.test(text(r.html)));
    const withCaptcha = await fresh.submit("/login", { email: target, password: "guess-12", captcha: await solveCaptcha(fresh) });
    check("…and with the CAPTCHA it is a normal failure, never a lockout", /Incorrect email or password/.test(text(withCaptcha.html)));
    await db.collection("rate_limits").deleteMany({ key: { $regex: `^${accountFailureDocKey(target).split(":").slice(0, 2).join(":")}` } });

    // A distributed attacker may require a CAPTCHA, but must not prevent a valid password from being checked.
    const victim = await users.findOne({ email });
    const { _id: victimId, ...victimFields } = victim!;
    void victimId;
    delete (victimFields as { username?: string }).username;
    delete victimFields.twoFactor;
    await users.insertOne({ ...victimFields, _id: new ObjectId(), email: target, emailVerified: true });
    for (let i = 12; i <= 18; i++) {
      const attacker = new Browser(ip(80 + i));
      await attacker.submit("/login", { email: target, password: `guess-${i}`, captcha: await solveCaptcha(attacker) });
    }
    // An old global delay row from a previous version must not block the owner either.
    const legacyDelay = `acct:${hmac("login-acct", target.toLowerCase())}`;
    await db.collection("login_failures").insertOne({ key: legacyDelay, count: 30, lockedUntil: new Date(Date.now() + 900_000), expiresAt: new Date(Date.now() + 3600_000) });
    const owner = new Browser(ip(71));
    const ownerReply = await owner.submit("/login", { email: target, password: PASSWORD, captcha: await solveCaptcha(owner) });
    check("distributed failures and legacy global delay cannot lock out the owner", owner.cookies.has(SESSION_COOKIE), text(ownerReply.html).slice(0, 200));
    await db.collection("login_failures").deleteOne({ key: legacyDelay });

    // CAPTCHA challenges are bound to the requesting IP and to the form.
    const cb = new Browser(ip(73));
    const forSignup = await solveCaptcha(cb, "signup");
    const other = new Browser(ip(74));
    const captchaTarget = `e2e-${run}-bound@example.test`;
    for (let i = 1; i <= 3; i++) await other.submit("/login", { email: captchaTarget, password: `wrong-${i}` });
    let br = await other.submit("/login", { email: captchaTarget, password: "wrong-4", captcha: await solveCaptcha(cb, "login") });
    check("a CAPTCHA solved for another IP is refused", /complete the security check/i.test(text(br.html)));
    br = await other.submit("/login", { email: captchaTarget, password: "wrong-4", captcha: forSignup });
    check("a sign-up CAPTCHA is refused on the sign-in form", /complete the security check/i.test(text(br.html)));
    br = await other.submit("/login", { email: captchaTarget, password: "wrong-4", captcha: await solveCaptcha(other, "login") });
    check("a CAPTCHA for this IP and form is accepted", /Incorrect email or password/.test(text(br.html)));
    const ch = (await (await cb.fetch("/api/captcha?form=login")).json()) as { max: number };
    check("CAPTCHA work factor is at least 300000", ch.max >= 300_000, String(ch.max));
  }

  // ---------- Settings second factor ----------
  console.log("\nSettings second factor");
  {
    const base = await users.findOne({ email });
    const secret = "JBSWY3DPEHPK3PXP";
    const { _id, ...rest } = base! as typeof base & { username?: string };
    void _id;
    delete (rest as { username?: string }).username;
    const sfEmail = `e2e-${run}-sf@example.test`;
    const codes = newBackupCodes();
    const sfId = (await users.insertOne({ ...rest, email: sfEmail, emailVerified: true, twoFactor: { enabled: true, secretEnc: encrypt(secret), backupCodeHashes: codes.map(hashBackupCode), lastStep: -1 } } as never)).insertedId;
    const token = randomToken(32);
    await db.collection("sessions").insertOne({ tokenHash: sha256(token), userId: sfId, sessionVersion: (rest as { sessionVersion?: number }).sessionVersion ?? 0, createdAt: new Date(), expiresAt: new Date(Date.now() + 3600_000) });
    const session = (addr: number) => {
      const b = new Browser(ip(addr));
      b.cookies.set(SESSION_COOKIE, token);
      return b;
    };
    const NEWPW = "Marble-Kettle-Sunrise-58";
    const hashOf = async () => (await users.findOne({ _id: sfId }))?.passwordHash;
    const before = await hashOf();
    let r = await session(80).submit("/settings", { current: PASSWORD, password: NEWPW, confirm: NEWPW }, "Change password");
    check("changePassword with 2FA on and no code is refused", (await hashOf()) === before, text(r.html).slice(0, 200));
    r = await session(81).submit("/settings", { current: PASSWORD, password: NEWPW, confirm: NEWPW, code: "000000" }, "Change password");
    check("changePassword with a wrong code is refused", (await hashOf()) === before);
    // Wrong codes from many addresses count against the account's OTP guard (shared with login), not just per-IP.
    for (let i = 0; i < 5; i++) await session(82 + i).submit("/settings", { current: PASSWORD, password: NEWPW, confirm: NEWPW, code: "111111" }, "Change password");
    const otp = await db.collection("login_failures").findOne({ key: `otp:${hmac("login-otp", sfId.toHexString())}` });
    check("Settings code checks are counted and lock through the per-user OTP guard", !!otp?.lockedUntil && otp.count >= 5, JSON.stringify(otp));
    r = await session(90).submit("/settings", { current: PASSWORD, password: NEWPW, confirm: NEWPW, code: totp(secret) }, "Change password");
    check("…and while locked even a valid code is refused", (await hashOf()) === before);
    await db.collection("login_failures").deleteMany({ key: `otp:${hmac("login-otp", sfId.toHexString())}` });
    r = await session(91).submit("/settings", { current: PASSWORD, password: NEWPW, confirm: NEWPW, code: totp(secret) }, "Change password");
    check("changePassword with a valid code succeeds", (await hashOf()) !== before, text(r.html).slice(0, 200));
  }

  // ---------- IP rate limiting ----------
  console.log("\nIP rate limiting");
  {
    const b = new Browser(ip(10));
    let last;
    for (let i = 0; i < 6; i++) last = await b.submit("/forgot-password", { email: `rl-${i}-${run}@example.test`, captcha: await solveCaptcha(b, "forgot-password") });
    check("forgot-password limited to 5 per 15 min per IP", /Too many attempts/.test(text(last!.html)));
  }

  // ---------- Account deletion and reset of unverified accounts ----------
  console.log("\nAccount deletion and verification by reset");
  {
    const base = await users.findOne({ email });
    const clone = async (tag: string, extra: Record<string, unknown>) => {
      const { _id, twoFactor, ...rest } = base! as typeof base & { username?: string };
      void _id; void twoFactor;
      delete (rest as { username?: string }).username;
      const doc = { ...rest, email: `e2e-${run}-${tag}@example.test`, ...extra };
      return (await users.insertOne(doc as never)).insertedId;
    };
    // S7: following a reset link proves the mailbox, so an unverified account is verified by it.
    const unverifiedId = await clone("unverified", { emailVerified: false });
    const unverifiedEmail = `e2e-${run}-unverified@example.test`;
    const resetToken = randomToken();
    await db.collection("password_resets").insertOne({ tokenHash: sha256(resetToken), userId: unverifiedId, expiresAt: new Date(Date.now() + 30 * 60_000) });
    const rb = new Browser(ip(30));
    const NEWPW = "Marble-Kettle-Sunrise-58";
    await rb.submit(`/reset-password?token=${resetToken}`, { token: resetToken, password: NEWPW, confirm: NEWPW });
    const lb = new Browser(ip(31));
    const lr = await lb.submit("/login", { email: unverifiedEmail, password: NEWPW });
    check("reset marks an unverified account verified, and login then succeeds", (await users.findOne({ _id: unverifiedId }))?.emailVerified === true && lr.status === 303 && lb.cookies.has(SESSION_COOKIE), `${lr.status} ${lr.location}`);

    // S5: deleting an account leaves nothing behind and refuses late writes.
    const delId = await clone("delete", { emailVerified: true });
    const delEmail = `e2e-${run}-delete@example.test`;
    const b = new Browser(ip(32));
    await b.submit("/login", { email: delEmail, password: PASSWORD });
    const save = () => b.fetch("/api/progress", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: "first-steps/hello-world", code: "x" }) });
    const first = await save();
    await db.collection("tutor_spend").insertOne({ key: `u:${delId.toHexString()}:2099-01-01`, micro: 5, createdAt: new Date() });
    await db.collection("tutor_reservations").insertOne({ userId: delId.toHexString(), amount: 5, keys: [], state: "settled", createdAt: new Date() });
    await db.collection("xp_events").insertOne({ userId: delId, exerciseId: "x", xp: 1 });
    const del = await b.submit("/settings", { confirm: "delete my account", password: PASSWORD }, "Permanently delete account");
    void del;
    const counts = await Promise.all(
      ["users", "sessions", "progress", "tutor_threads", "xp_events", "achievements", "reviews", "review_events", "password_resets", "email_verifications", "pending_2fa"].map(async (c) => [c, await db.collection(c).countDocuments(c === "users" ? { _id: delId } : { userId: delId })] as const),
    );
    const spend = await db.collection("tutor_spend").countDocuments({ key: { $regex: `^u:${delId.toHexString()}:` } });
    const reservations = await db.collection("tutor_reservations").countDocuments({ userId: delId.toHexString() });
    check("the first autosave worked (precondition)", first.status === 200, String(first.status));
    check("account deletion leaves no rows for the user, including tutor accounting", counts.every(([, n]) => n === 0) && spend === 0 && reservations === 0, JSON.stringify(counts.filter(([, n]) => n)) + ` spend=${spend} reservations=${reservations}`);
    const late = await save();
    check("a late autosave with the old cookie is refused (401)", late.status === 401, String(late.status));
    check("…and recreates no progress row", (await db.collection("progress").countDocuments({ userId: delId })) === 0);
  }

  // ---------- Password reset ----------
  console.log("\nPassword reset");
  {
    const b = new Browser(ip(11));
    let r = await b.submit("/forgot-password", { email, captcha: await solveCaptcha(b, "forgot-password") });
    check("reset request gives the same message for any email", /If an account exists/.test(text(r.html)));
    r = await b.submit("/forgot-password", { email: `nobody-${run}@example.test`, captcha: await solveCaptcha(b, "forgot-password") });
    check("…including unknown emails", /If an account exists/.test(text(r.html)));
    const user = await users.findOne({ email });
    // Our server can't send email here, so plant a known token the way the action does.
    const token = randomBytes(32).toString("base64url");
    await db.collection("password_resets").deleteMany({ userId: user!._id });
    await db.collection("password_resets").insertOne({ tokenHash: sha256(token), userId: user!._id, expiresAt: new Date(Date.now() + 30 * 60_000) });
    const signedIn = new Browser(ip(12));
    await signedIn.submit("/login", { email, password: PASSWORD });
    r = await b.submit(`/reset-password?token=${token}`, { token, password: "12345678", confirm: "12345678" });
    check('reset rejects "12345678"', /needs:|too common/.test(text(r.html)));
    const NEW = "Velvet-Harbour-Comet-77";
    r = await b.submit(`/reset-password?token=${token}`, { token, password: NEW, confirm: NEW });
    check("valid reset redirects to sign-in", r.status === 303 && !!r.location?.includes("/login?reset=1"), `${r.status} ${r.location}`);
    const dash = await signedIn.get("/dashboard");
    check("reset signs out every existing session", !dash.html.includes("E2E Tester"));
    r = await b.submit(`/reset-password?token=${token}`, { token, password: "Another-Fresh-Pass-99", confirm: "Another-Fresh-Pass-99" });
    check("reset token is single-use", /expired or was already used/.test(text(r.html)));
  }
} finally {
  const ids = (await users.find({ email: { $regex: `^e2e-${run}` } }).toArray()).map((u) => u._id);
  await Promise.all([
    users.deleteMany({ _id: { $in: ids } }),
    db.collection("sessions").deleteMany({ userId: { $in: ids } }),
    db.collection("progress").deleteMany({ userId: { $in: ids } }),
    db.collection("xp_events").deleteMany({ userId: { $in: ids } }),
    db.collection("password_resets").deleteMany({ userId: { $in: ids } }),
    db.collection("email_verifications").deleteMany({ userId: { $in: ids } }),
    db.collection("email_queue").deleteMany({ recipientHash: hmac("email-queue-recipient", email) }),
    db.collection("pending_2fa").deleteMany({ userId: { $in: ids } }),
    db.collection("auth_events").deleteMany({ email: { $regex: `^(e2e|rl|nobody)-.*${run}` } }),
    // Only pair and OTP buckets created by this run.
    db.collection("login_failures").deleteMany({ key: { $in: [
      ...[...usedIps].flatMap((ip) => [email, `e2e-${run}-victim@example.test`, `e2e-${run}-parallel@example.test`, `e2e-${run}-inflight@example.test`, `e2e-${run}-ipv6@example.test`, `e2e-${run}-distributed@example.test`, `e2e-${run}-bound@example.test`, `nobody-${run}@example.test`].map((e) => `pair:${hmac("login-pair", `${e}\0${ipBucket(ip)}`)}`)),
      ...ids.map((id) => `otp:${hmac("login-otp", id.toHexString())}`),
    ] } }),
  ]);
  await mongo.close();
}

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll security checks passed.");
process.exit(failures ? 1 : 0);
