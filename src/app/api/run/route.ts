import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { findExercise } from "@/lib/curriculum";
import { revisionOf } from "@/lib/curriculum/types";
import { levelFor, titleBlurb } from "@/lib/gamification";
import { jsonError, readJson, sameOrigin } from "@/lib/http";
import { isSecurityTrack, securityAckCurrent } from "@/lib/security-lab";
import { getProgress, recordAttempt, recordReviewPass } from "@/lib/progress";
import { evaluateAchievements, trackCompleteFor, type TrackComplete, type Unlocked } from "@/lib/rewards";
import { envLimit } from "@/lib/security";
import { hmac } from "@/lib/crypto";
import { ipBucket, clientIp, ipLimit, rateLimit } from "@/lib/rate-limit";
import { executeRun, executeTest, RunnerBusyError, RunnerUnavailableError } from "@/lib/runner-client";

type Body = { exerciseId?: string; code?: string; stdin?: string; mode?: "run" | "test"; review?: boolean };

const MAX_CODE = 64 * 1024;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  // Signed-in learners get a higher limit; anyone can try the editor.
  const ip = clientIp(req.headers);
  const key = user ? `run:user:${user.id}` : `run:ip:${hmac("rate-ip", ipBucket(ip))}`;
  if (!(await rateLimit(key, user ? 120 : ipLimit(ip, envLimit("RUN_LIMIT_ANON_IP", 30)), 10 * 60))) {
    return jsonError(429, user ? "You're running code very fast — take a breath and try again in a few minutes." : "Run limit reached. Create a free account for more runs.");
  }

  const body = await readJson<Body>(req);
  if (!body || typeof body.code !== "string" || typeof body.exerciseId !== "string") return jsonError(400, "Invalid request.");
  if (body.code.length > MAX_CODE) return jsonError(413, "Your code is over 64 KB — that's much more than any exercise needs.");
  const found = findExercise(body.exerciseId);
  if (!found || found.exercise.mode === "theory") return jsonError(404, "Unknown exercise.");

  // Security courses run attack-technique code, so they need an account that has accepted the lab rules (src/lib/security-lab.ts).
  if (isSecurityTrack(found.track) && !securityAckCurrent(user)) {
    return jsonError(403, user ? "Accept the lab rules above the editor to run security-course code." : "Sign in and accept the lab rules to run security-course code.", "security_ack_required");
  }

  // A challenge opens once its lesson is passed.
  if (found.isChallenge && body.mode === "test") {
    if (!user) return jsonError(401, "Sign in to attempt challenges.");
    if ((await getProgress(user.id, found.lesson.exercise.id))?.status !== "passed") return jsonError(403, "Pass the lesson first; its challenge unlocks afterwards.");
  }

  // Signed-in learners are admitted per account only; many of them can share one school or office address.
  const context = { keys: [user ? `user:${user.id}` : `ip:${ip}`], signal: req.signal };
  try {
    if (body.mode === "test") {
      const result = await executeTest(found.exercise, body.code!, context);
      // Only a passed lesson can be reviewed; otherwise the run is an ordinary attempt and must be counted.
      const isReview = !!body.review && !found.isChallenge && !!user && (await getProgress(user.id, found.exercise.id))?.status === "passed";
      let achievements: Unlocked[] = [];
      let trackComplete: TrackComplete | null = null;
      let reviewed = false;
      let reward: Awaited<ReturnType<typeof recordAttempt>> | null = null;
      if (user && isReview) {
        // Reviews re-solve a passed lesson from a fresh starter. They move the schedule, never XP or attempts.
        if (result.allPassed) reviewed = await recordReviewPass(user.id, found.exercise.id);
        if (reviewed) achievements = (await evaluateAchievements(user.id)).unlocked;
      } else if (user) {
        reward = await recordAttempt({
          userId: user.id,
          exerciseId: found.exercise.id,
          trackSlug: found.track.slug,
          code: body.code,
          rev: revisionOf(found.exercise),
          passed: result.allPassed,
          difficulty: found.lesson.difficulty,
          challenge: found.isChallenge,
        });
        if (reward.firstPass) {
          const evaluated = await evaluateAchievements(user.id);
          achievements = evaluated.unlocked;
          trackComplete = found.isChallenge ? null : trackCompleteFor(found.track.slug, evaluated.ctx);
        }
      }
      const before = reward?.totalXp != null ? levelFor(reward.totalXp - reward.xpAwarded) : null;
      const after = reward?.totalXp != null ? levelFor(reward.totalXp) : null;
      return NextResponse.json({
        kind: "test",
        ...result,
        saved: !!user,
        paced: reward?.paced ?? false,
        unaided: reward?.unaided ?? false,
        reviewed,
        achievements,
        trackComplete,
        reward: reward?.firstPass && after ? { xp: reward.xpAwarded, totalXp: after.xp, level: after.level, title: after.title, blurb: titleBlurb(after.level), levelUp: after.level > (before?.level ?? 0) } : null,
      });
    }
    const stdin = typeof body.stdin === "string" ? body.stdin.slice(0, 16 * 1024) : "";
    const result = await executeRun(found.exercise, body.code!, stdin, context);
    return NextResponse.json({ kind: "run", ...result });
  } catch (e) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    if (e instanceof RunnerUnavailableError) return jsonError(503, "The code runner is temporarily unavailable. Your draft is still in the editor. Try again shortly.");
    if (e instanceof RunnerBusyError) {
      const res = jsonError(503, "The code runner is busy right now. Please try again in a few seconds.");
      res.headers.set("Retry-After", "5");
      return res;
    }
    console.error("[run] runner failure", e);
    return jsonError(500, "The code runner hit a problem on our side. Please try again.");
  }
}
