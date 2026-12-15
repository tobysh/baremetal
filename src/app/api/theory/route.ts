import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkPractice, findExercise, flatChecks, isTheoryConfidence } from "@/lib/curriculum";
import { levelFor, titleBlurb } from "@/lib/gamification";
import { hmac } from "@/lib/crypto";
import { jsonError, readJson, sameOrigin } from "@/lib/http";
import { recordTheoryCheck } from "@/lib/progress";
import { evaluateAchievements, trackCompleteFor, type TrackComplete, type Unlocked } from "@/lib/rewards";
import { clientIp, ipBucket, ipLimit, rateLimit } from "@/lib/rate-limit";

type Body = { exerciseId?: unknown; index?: unknown; submission?: unknown; confidence?: unknown };

/**
 * Answers one check of a theory lesson. The request is `{ exerciseId, index, submission, confidence? }`, where `index`
 * is the check's position across all groups (see toPublicTheory) or `"pretest"`, and `confidence` is guess | unsure |
 * sure. The response is `{ ok, feedback?, explain?, sureWrong, solved?, passed?, achievements?, trackComplete?, outcome? }`
 * (achievements and trackComplete as from /api/run, on the first pass). Answers stay on the
 * server; `explain` is sent only for a right answer. Signed-out visitors may answer too (rate limited per IP), but
 * nothing is saved. With a session, right answers are recorded and the lesson passes once every check is solved.
 * The pretest never counts: it is there to be guessed before reading.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  const ip = clientIp(req.headers);
  if (!(await rateLimit(user ? `theory:user:${user.id}` : `theory:ip:${hmac("rate-ip", ipBucket(ip))}`, user ? 120 : ipLimit(ip, 60), 10 * 60))) {
    return jsonError(429, "You're answering very fast. Take a breath and try again in a few minutes.");
  }

  const body = await readJson<Body>(req, 16 * 1024);
  if (!body || typeof body.exerciseId !== "string" || body.submission === undefined) return jsonError(400, "Invalid request.");
  if (body.confidence !== undefined && !isTheoryConfidence(body.confidence)) return jsonError(400, "Invalid request.");
  const found = findExercise(body.exerciseId);
  const theory = found && !found.isChallenge ? found.lesson.theory : undefined;
  if (!found || !theory) return jsonError(404, "Unknown theory lesson.");

  const checks = flatChecks(theory);
  const isPretest = body.index === "pretest";
  const question = isPretest ? theory.pretest : Number.isInteger(body.index) ? checks[body.index as number] : undefined;
  if (!question) return jsonError(404, "Unknown question.");

  const check = checkPractice(question, body.submission);
  if (!check.valid) return jsonError(400, check.error);
  const correct = check.exact;
  // A confident error (hypercorrection): flagged so the page can say so, and counted so the first review comes sooner.
  const sureWrong = !correct && body.confidence === "sure";
  const reply = {
    ok: correct,
    ...(correct ? { explain: question.explain ?? null } : { feedback: check.feedback ?? "Not quite." }),
    sureWrong,
  };
  if (isPretest || !user) return NextResponse.json(reply);

  const index = body.index as number;
  const r = await recordTheoryCheck({ userId: user.id, exerciseId: found.exercise.id, trackSlug: found.track.slug, difficulty: found.lesson.difficulty, index, total: checks.length, correct, sureWrong });
  let achievements: Unlocked[] = [];
  let trackComplete: TrackComplete | null = null;
  if (r.firstPass) {
    const evaluated = await evaluateAchievements(user.id);
    achievements = evaluated.unlocked;
    trackComplete = trackCompleteFor(found.track.slug, evaluated.ctx);
  }
  const after = r.totalXp != null ? levelFor(r.totalXp) : null;
  const before = r.totalXp != null ? levelFor(r.totalXp - r.xpAwarded) : null;
  return NextResponse.json({
    ...reply,
    solved: r.solved,
    passed: r.passed,
    achievements,
    trackComplete,
    outcome: {
      firstPass: r.firstPass,
      xp: r.xpAwarded,
      paced: r.paced ?? false,
      reward: r.firstPass && after ? { xp: r.xpAwarded, totalXp: after.xp, level: after.level, title: after.title, blurb: titleBlurb(after.level), levelUp: after.level > (before?.level ?? 0) } : null,
    },
  });
}
