import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentUser, getUserDoc } from "@/lib/auth";
import { findExercise } from "@/lib/curriculum";
import { getDb } from "@/lib/db";
import { jsonError, readJson, sameOrigin } from "@/lib/http";
import { hmac } from "@/lib/crypto";
import type { TutorThreadDoc } from "@/lib/models";
import { getProgress, getTutorThread } from "@/lib/progress";
import { ipBucket, clientIp, ipLimit, rateLimit, rateLimitHit } from "@/lib/rate-limit";
import { checkBudget, estimateCostMicro, recordTutorUsage, reserveBudget } from "@/lib/tutor-budget";
import { HOUR, LIMITS } from "@/lib/tutor-limits";
import { markTutorUsed } from "@/lib/tutor-used";
import { MAX_REPLY_TOKENS, TUTOR_PROVIDER, TUTOR_SYSTEM, TutorUnavailableError, exposesSolution, SolutionGuard, buildMessages, lessonContext, planCache, streamTutor, type TutorUsage } from "@/lib/tutor";
import { POPULAR_HITS, expiryFor, replyLeaks, type CacheKind } from "@/lib/tutor-cache";

type CacheDoc = { key: string; kind?: CacheKind; reply: string; hits?: number };

type Body = { exerciseId?: string; message?: string; code?: string; lastOutput?: string };

function minutesUntil(d: Date) {
  return Math.max(1, Math.ceil((d.getTime() - Date.now()) / 60_000));
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Sign in to chat with the tutor.");
  const body = await readJson<Body>(req);
  if (!body || typeof body.message !== "string" || (body.code !== undefined && typeof body.code !== "string") || (body.lastOutput !== undefined && typeof body.lastOutput !== "string")) return jsonError(400, "Invalid request.");
  if (Buffer.byteLength(body.code ?? "", "utf8") > 16 * 1024 || Buffer.byteLength(body.lastOutput ?? "", "utf8") > 16 * 1024) return jsonError(400, "Code and output must each be at most 16 KB.");
  const message = body.message.trim();
  if (!body || !message || typeof body.exerciseId !== "string") return jsonError(400, "Invalid request.");
  if (message.length > 4000) return jsonError(413, "That message is a bit long — try asking about one thing at a time.");
  const found = findExercise(body.exerciseId);
  if (!found || found.exercise.mode === "theory") return jsonError(404, "Unknown exercise.");
  // Same rule as /api/run. A challenge's starter can be the finished lesson, and the guard treats starter text as
  // already given, so before the pass a challenge thread would not protect the lesson's own solution.
  if (found.isChallenge && (await getProgress(user.id, found.lesson.exercise.id))?.status !== "passed") return jsonError(403, "Pass the lesson first; its challenge unlocks afterwards.");
  if (!(await rateLimit(`tutor:req:${user.id}`, LIMITS.requestsPerHour, HOUR))) return jsonError(429, "Too many requests. Please slow down.");

  const db = await getDb();
  const code = body.code ?? "";
  const lastOutput = body.lastOutput ?? "";
  const unlocked = (await getProgress(user.id, found.exercise.id))?.hintsUsed ?? 0;
  const lessonCtx = lessonContext(found.track, found.lesson, user.experience, unlocked, found.exercise);
  const thread = await getTutorThread(user.id, found.exercise.id);
  const firstTurn = !thread?.messages.length;
  // Only the first turn is cached: follow-ups depend on the conversation.
  const plan = firstTurn ? planCache({ lessonCtx, message, code, lastOutput, language: found.exercise.language, starter: found.exercise.starter }) : null;
  const cacheCol = db.collection("tutor_cache");
  let cached: CacheDoc | null = null;
  if (plan) {
    const docs = await cacheCol.find<CacheDoc>({ key: { $in: plan.candidates.map((c) => c.key) } }).toArray();
    // Candidates are in preference order; a stored reply is checked again against the reference solution every time it is served.
    for (const c of plan.candidates) {
      const doc = docs.find((d) => d.key === c.key);
      if (!doc) continue;
      if (exposesSolution(doc.reply, found.exercise.solution, found.exercise.starter, [], found.exercise.language)) await cacheCol.deleteOne({ key: doc.key });
      else {
        cached = doc;
        break;
      }
    }
  }
  const cacheKind = cached?.kind ?? plan?.candidates.find((c) => c.key === cached?.key)?.kind;

  const saveTurn = async (reply: string) => {
    const now = new Date();
    await markTutorUsed(db, user.id, { id: found.exercise.id, trackSlug: found.track.slug }, code);
    await db.collection<TutorThreadDoc>("tutor_threads").updateOne(
      { userId: new ObjectId(user.id), lessonId: found.exercise.id },
      {
        $push: { messages: { $each: [{ role: "user", content: message, at: now }, { role: "assistant", content: reply, at: now }], $slice: -100 } },
        $set: { updatedAt: now },
      },
      { upsert: true },
    );
  };
  const recordUsage = (usage: Partial<TutorUsage> & { responseCacheHit: boolean; costMicroUsd?: number; cacheKind?: string }) =>
    recordTutorUsage(db, user.id, { ...usage, exerciseId: found.exercise.id });

  const encoder = new TextEncoder();
  const headers: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
  const kindOf = (k: CacheKind | undefined) => k ?? "none";

  if (cached) {
    // Hits cost no dollars and use no model quota, but they stay under the request limit above and a per-network limit.
    if (!(await rateLimit(`tutor:hit-ip:${hmac("rate-ip", ipBucket(clientIp(req.headers)))}`, ipLimit(clientIp(req.headers), LIMITS.cacheHitsIpPerHour), HOUR))) return jsonError(429, "Too many tutor questions from your network this hour. Please try again later.");
    const now = new Date();
    const hits = (cached.hits ?? 0) + 1;
    await Promise.all([
      saveTurn(cached.reply),
      recordUsage({ responseCacheHit: true, cacheKind: kindOf(cacheKind) }),
      // Frequently asked answers are promoted: kept longer, and listed for admins (getPopularTutorAnswers).
      cacheCol.updateOne({ key: cached.key }, { $inc: { hits: 1 }, $set: { lastHitAt: now, ...(hits >= POPULAR_HITS ? { popular: true, expireAt: expiryFor(hits) } : {}) } }),
    ]);
    return new Response(encoder.encode(cached.reply), { headers });
  }

  // Reserve model capacity for established accounts; cached help remains available immediately.
  const account = await getUserDoc();
  if (account?.emailVerified === false) return jsonError(403, "Verify your email address to use the tutor.");
  const age = Date.now() - (account?.createdAt.getTime() ?? Date.now());
  if (age < 10 * 60_000) return jsonError(403, "The tutor opens ten minutes after signup. You can use the lesson hints now.");

  // Dollar ceilings (per user and site-wide, per UTC day), checked before any quota is consumed.
  const budget = await checkBudget(db, user.id);
  if (!budget.ok) return jsonError(budget.scope === "user" ? 429 : 503, budget.message, "tutor_budget");

  // Only real model calls count against the quotas.
  const ip = clientIp(req.headers);
  const windowKey = (prefix: string, seconds: number) => `${prefix}:${Math.floor(Date.now() / (seconds * 1000))}`;
  const userHourKey = windowKey(`tutor:user:h:${user.id}`, HOUR);
  const userDayKey = windowKey(`tutor:user:d:${user.id}`, 24 * HOUR);
  const userHour = await rateLimitHit(`tutor:user:h:${user.id}`, LIMITS.userPerHour, HOUR);
  if (!userHour.ok)
    return jsonError(429, `You've used all ${LIMITS.userPerHour} tutor questions for this hour. They refill in about ${minutesUntil(userHour.resetAt)} minutes — meanwhile, the hints and "What probably went wrong" notes are free.`);
  const userDay = await rateLimitHit(`tutor:user:d:${user.id}`, LIMITS.userPerDay, 24 * HOUR);
  if (!userDay.ok) return jsonError(429, `You've reached today's limit of ${LIMITS.userPerDay} tutor questions. It resets in about ${Math.ceil(minutesUntil(userDay.resetAt) / 60)} hours.`);
  const newcomer = age < 24 * 3_600_000;
  // Many learners can share one address (a class, an office), so the per-IP quota only constrains brand-new accounts.
  if (newcomer && !(await rateLimit(`tutor:ip:${hmac("rate-ip", ipBucket(ip))}`, ipLimit(ip, LIMITS.ipPerHour), HOUR))) return jsonError(429, "Too many tutor questions from your network this hour. Please try again later.");
  const newcomerKey = windowKey("tutor:new-accounts", HOUR);
  if (newcomer && !(await rateLimit("tutor:new-accounts", Math.max(1, Math.floor(LIMITS.globalPerHour / 4)), HOUR))) return jsonError(503, "The tutor is at capacity for new accounts. Please try again later.");
  if (!(await rateLimit("tutor:global", LIMITS.globalPerHour, HOUR))) {
    if (newcomer) await db.collection("rate_limits").updateOne({ key: newcomerKey }, { $inc: { count: -1 } });
    console.warn(`[tutor] global hourly limit (${LIMITS.globalPerHour}) reached`);
    return jsonError(503, "The tutor is at capacity right now. Please try again a little later.");
  }
  headers["X-Tutor-Remaining"] = String(Math.min(userHour.remaining, userDay.remaining));
  headers["X-Tutor-Limit"] = String(LIMITS.userPerHour);

  const messages = buildMessages(thread?.messages ?? [], message, code, lastOutput, plan?.omitContext ?? false);
  // UTF-8 bytes conservatively bound input tokens, including cache-write pricing.
  const inputBound = Buffer.byteLength(TUTOR_SYSTEM + lessonCtx + JSON.stringify(messages), "utf8") + 1024;
  const settleBudget = await reserveBudget(db, user.id, Math.max(...[false, true].map((cached) => estimateCostMicro({ provider: TUTOR_PROVIDER, inputTokens: cached ? 0 : inputBound, cacheReadTokens: 0, cacheWriteTokens: cached ? inputBound : 0, outputTokens: MAX_REPLY_TOKENS }))));
  if (!settleBudget) return jsonError(429, "There is not enough tutor allowance left for another reply today. It resets at midnight UTC; the hints and What probably went wrong notes are still available.", "tutor_budget");

  const abort = new AbortController();
  let cancelled = false;
  const disconnect = () => abort.abort();
  req.signal.addEventListener("abort", disconnect, { once: true });
  if (req.signal.aborted) disconnect();
  let usage: TutorUsage | null = null;
  let cacheable = false;
  // Once the request has gone upstream Anthropic bills it whatever happens next, so the quota is never refunded
  // and the budget keeps at least the input cost reported by message_start.
  let upstreamCalled = false;
  let started: TutorUsage | null = null;
  const chunks = streamTutor(lessonCtx, messages, abort.signal, (u, ok) => {
    usage = u;
    cacheable = ok;
  }, { onUpstream: () => {
    upstreamCalled = true;
    // The learner may read the answer even if they abort, so the Unaided seal is lost from here on.
    markTutorUsed(db, user.id, { id: found.exercise.id, trackSlug: found.track.slug }, code).catch((e) => console.error("[tutor] tutorUsed", e));
  }, onStart: (u) => { started = u; } });

  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      let reply = "";
      // Text streams out as soon as it is certain no 24-token solution excerpt is forming (SolutionGuard).
      const guard = new SolutionGuard(found.exercise.solution, found.exercise.starter, (thread?.messages ?? []).filter((m) => m.role === "assistant").map((m) => m.content), found.exercise.language);
      const send = (text: string) => { if (text && !abort.signal.aborted) controller.enqueue(encoder.encode(text)); };
      const FALLBACK = "Let's work through the idea one step at a time. Which part of the task is unclear?";
      try {
        for await (const text of chunks) {
          reply += text;
          if (reply.length > 32 * 1024) throw new TutorUnavailableError("The tutor response was too long. Try a more specific question.");
          send(guard.push(text));
        }
        // Normal completion: spend is recorded as soon as the API reports final usage, even if the client left.
        // (An abort or error never reaches this line; the finally block settles those with the message_start usage.)
        await settleBudget(usage ?? started).catch((e) => console.error("[tutor] spend", e));
        if (abort.signal.aborted) return;
        const rest = guard.finish();
        let finalReply = reply;
        if (guard.leaked) {
          // Keep what was already shown, replace the rest.
          const shown = guard.released;
          finalReply = shown ? `${shown.trimEnd()}\n\n${FALLBACK}` : FALLBACK;
          send(shown ? `\n\n${FALLBACK}` : FALLBACK);
          cacheable = false;
        } else send(rest);
        reply = finalReply;
        await saveTurn(reply);
        if (usage) await recordUsage({ ...(usage as TutorUsage), costMicroUsd: estimateCostMicro(usage as TutorUsage), responseCacheHit: false, cacheKind: plan?.omitContext ? "concept-miss" : "none" });
        if (plan && cacheable && reply.trim()) {
          const now = new Date();
          for (const c of plan.candidates) {
            // Never share a reply that repeats this learner's own identifiers or comment text.
            if (!c.storable || replyLeaks(reply, c.priv)) continue;
            await cacheCol.updateOne(
              { key: c.key },
              { $setOnInsert: { key: c.key, kind: c.kind, reply, exerciseId: found.exercise.id, ...(c.question ? { question: c.question } : {}), hits: 0, createdAt: now, expireAt: expiryFor(0) } },
              { upsert: true },
            );
          }
        }
      } catch (e) {
        let msg = "The tutor is unavailable right now. Please try again in a moment.";
        if (e instanceof TutorUnavailableError) msg = e.message;
        // Give the question back only if the call failed before reaching Anthropic; a started call is billed.
        if (!upstreamCalled) await db.collection("rate_limits").updateMany({ key: { $in: [userHourKey, userDayKey] } }, { $inc: { count: -1 } });
        else if (!abort.signal.aborted) console.error("[tutor]", e);
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(`\n\n__TUTOR_ERROR__${msg}`));
      } finally {
        // Abort or error mid-stream: charge what message_start reported (final usage when we have it).
        await settleBudget(usage ?? started).catch((e) => console.error("[tutor] budget settlement", e));
        req.signal.removeEventListener("abort", disconnect);
        if (!cancelled) controller.close();
      }
    },
    cancel() {
      cancelled = true;
      abort.abort();
    },
  });

  return new Response(readable, { headers });
}

/** Clear the conversation for one lesson. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  if (!(await rateLimit(`tutor:delete:${user.id}`, 30, 60))) return jsonError(429, "Too many requests.");
  const exerciseId = new URL(req.url).searchParams.get("exerciseId");
  if (!exerciseId) return jsonError(400, "Missing exerciseId.");
  const db = await getDb();
  const oldThread = await getTutorThread(user.id, exerciseId);
  if (oldThread?.messages.some((m) => m.role === "user")) await db.collection("progress").updateOne(
    { userId: new ObjectId(user.id), exerciseId }, { $set: { tutorUsed: true } },
  );
  await db.collection("tutor_threads").deleteOne({ userId: new ObjectId(user.id), lessonId: exerciseId });
  return NextResponse.json({ ok: true });
}
