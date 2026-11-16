import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import type { ProgressDoc } from "./models";

/** Failed or repeated test runs a learner must have recorded before the reference solution unlocks (after every hint is open). */
export const REVEAL_MIN_ATTEMPTS = 3;

export type RevealCheck = { ok: true } | { ok: false; reason: string };

/**
 * The reference solution is available once the lesson is passed (to compare), or once the
 * learner has opened every authored hint and tried at least REVEAL_MIN_ATTEMPTS times.
 * Revealing it costs the Unaided seal and nothing else: help never reduces XP (docs/gamification.md).
 */
export function canRevealSolution(progress: Pick<ProgressDoc, "status" | "attempts" | "hintsUsed"> | null, hintCount: number): RevealCheck {
  if (progress?.status === "passed") return { ok: true };
  const hints = progress?.hintsUsed ?? 0, attempts = progress?.attempts ?? 0;
  if (hints < hintCount) return { ok: false, reason: "Open every hint first. Each one is free and they are written to get you moving." };
  if (attempts < REVEAL_MIN_ATTEMPTS) return { ok: false, reason: `Run the tests at least ${REVEAL_MIN_ATTEMPTS} times first (you have ${attempts}). Each attempt shows you something new.` };
  return { ok: true };
}

/** Sticky flag: the learner has read the reference, so the Unaided seal is no longer available for this lesson. */
export async function markSolutionSeen(userId: string, exerciseId: string): Promise<void> {
  await (await getDb()).collection<ProgressDoc>("progress").updateOne(
    { userId: new ObjectId(userId), exerciseId, status: { $ne: "passed" } },
    { $set: { solutionSeen: true, updatedAt: new Date() } },
  );
}
