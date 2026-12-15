import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { findExercise } from "@/lib/curriculum";
import { getDb } from "@/lib/db";
import { jsonError, readJson, sameOrigin } from "@/lib/http";
import type { ProgressDoc } from "@/lib/models";
import { rateLimit } from "@/lib/rate-limit";
import { canRevealSolution, markSolutionSeen } from "@/lib/solution-reveal";

/** The reference solution for a lesson, once the learner has used the help ladder or passed. Signed-in only, so it is recorded. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Sign in to see the reference solution.");
  if (!(await rateLimit(`solution:user:${user.id}`, 30, 3600))) return jsonError(429, "Too many requests.");

  const body = await readJson<{ exerciseId?: unknown }>(req, 1024);
  if (!body || typeof body.exerciseId !== "string") return jsonError(400, "Invalid request.");
  const found = findExercise(body.exerciseId);
  if (!found || found.isChallenge || found.exercise.mode === "theory" || found.exercise.mode === "stdout" && !found.exercise.solution) return jsonError(404, "Unknown exercise.");

  const progress = await (await getDb()).collection<ProgressDoc>("progress").findOne(
    { userId: new ObjectId(user.id), exerciseId: found.exercise.id },
    { projection: { status: 1, attempts: 1, hintsUsed: 1 } },
  );
  const check = canRevealSolution(progress, found.exercise.hints.length);
  if (!check.ok) return jsonError(403, check.reason);
  await markSolutionSeen(user.id, found.exercise.id);
  return NextResponse.json({ solution: found.exercise.solution, language: found.exercise.language }, { headers: { "Cache-Control": "no-store" } });
}
