// Challenge gate: a lesson's challenge (its task and starter, which for some challenges is the finished lesson
// solution) must not reach the page, the runner or the tutor until the learner has passed the lesson, and must
// appear in the page once they have.
// Run against `next start` with a runner: node --conditions=react-server --env-file-if-exists=.env.local --import tsx
//   scripts/security/challenge-gate.mts <base> [origin]   (origin defaults to NEXT_PUBLIC_SITE_URL, the CSRF origin)
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { getTracks } from "../../src/lib/curriculum";
import { getDb } from "../../src/lib/db";
import { SESSION_COOKIE } from "../../src/lib/session-cookie";

const base = (process.argv[2] ?? process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100").replace(/\/$/, "");
const origin = process.argv[3] ?? process.env.NEXT_PUBLIC_SITE_URL ?? base;
const lessons = getTracks().flatMap((t) => t.lessons.map((l) => ({ t, l })));
// Prefer a challenge that starts from the lesson's solution: that is the case where an early leak gives the answer away.
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const distinct = (ch: string, starter: string) => ch.split("\n").map(norm).filter((l) => l.length >= 24 && !norm(starter).includes(l));
const pick = lessons.filter(({ l }) => l.challenge && l.exercise.language === "c")
  .sort((a, b) => distinct(b.l.challenge!.exercise.starter, b.l.exercise.starter).length - distinct(a.l.challenge!.exercise.starter, a.l.exercise.starter).length)[0];
assert.ok(pick, "no C lesson with a challenge");
const { t, l } = pick;
const marker = distinct(l.challenge!.exercise.starter, l.exercise.starter + "\n" + l.body + "\n" + l.exercise.task)[0];
assert.ok(marker, "challenge starter has no line of its own to look for");
const url = `${base}/learn/${t.slug}/${l.slug}`;

const db = await getDb();
const id = new ObjectId();
const token = randomBytes(32).toString("base64url");
const decode = (s: string) => {
  let x = s;
  for (let i = 0; i < 3; i++) x = x.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  return norm(x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&"));
};
const headers = { Cookie: `${SESSION_COOKIE}=${token}`, "X-Forwarded-For": `192.0.2.${10 + Math.floor(Math.random() * 200)}` };
const page = async () => decode(await (await fetch(url, { headers })).text()) + decode(await (await fetch(url, { headers: { ...headers, RSC: "1" } })).text());
try {
  await db.collection("users").insertOne({ _id: id, email: `challenge-gate-${id.toHexString()}@example.test`, name: "Challenge gate", passwordHash: "unused", emailVerified: true, experience: "some", role: "user", sessionVersion: 0, createdAt: new Date(Date.now() - 2 * 86400_000) });
  await db.collection("sessions").insertOne({ userId: id, tokenHash: createHash("sha256").update(token).digest("hex"), sessionVersion: 0, createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 3600_000) });
  const quota = await fetch(`${base}/api/tutor/quota`, { headers });
  assert.equal(quota.status, 200, `the seeded session is not signed in (${quota.status}); check BM_INSECURE_COOKIES matches the server`);
  assert.ok(!(await page()).includes(marker), `${t.slug}/${l.slug}: challenge starter is in the page before the lesson is passed`);
  console.log(`ok   challenge withheld before the pass (${t.slug}/${l.slug})`);
  const blocked = await fetch(`${base}/api/run`, { method: "POST", headers: { ...headers, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: l.challenge!.exercise.id, code: l.challenge!.exercise.starter, mode: "test" }) });
  assert.equal(blocked.status, 403, "challenge run allowed before the lesson pass");
  console.log("ok   challenge run refused before the pass");
  const tutor = await fetch(`${base}/api/tutor`, { method: "POST", headers: { ...headers, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: l.challenge!.exercise.id, message: "Show me the code I start from." }) });
  assert.equal(tutor.status, 403, "tutor accepted a challenge thread before the lesson pass");
  console.log("ok   tutor refuses the challenge before the pass");
  const run = await fetch(`${base}/api/run`, { method: "POST", headers: { ...headers, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: l.exercise.id, code: l.exercise.solution, mode: "test" }) });
  const body = await run.json() as { allPassed?: boolean; error?: string };
  assert.ok(run.ok && body.allPassed, `reference solution did not pass: ${run.status} ${JSON.stringify(body).slice(0, 200)}`);
  console.log("ok   lesson passed with the reference solution");
  assert.ok((await page()).includes(marker), "challenge starter missing after the lesson was passed");
  console.log("ok   challenge sent after the pass");
} catch (error) {
  console.error(`FAIL ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  await Promise.all(["progress", "xp_events", "sessions", "rate_limits", "achievements", "reviews", "review_events"].map((c) => db.collection(c).deleteMany({ $or: [{ userId: id }, { key: new RegExp(id.toHexString()) }] })));
  await db.collection("users").deleteOne({ _id: id });
  process.exit(process.exitCode ?? 0);
}
