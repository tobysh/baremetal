import "server-only";
import { ObjectId, type Db } from "mongodb";
import type { ProgressDoc } from "./models";
import { withLearningWriteLock } from "./learning-write-lock";
import { REVIEW_INTERVALS_DAYS } from "./progress-constants";

export type EditableLesson = { id: string; track: string; starter: string };

/** Progress edits preserve code, first-pass evidence and earned XP. Each lesson write is idempotent. */
export async function editLearningProgress(db: Db, userId: ObjectId, adminId: ObjectId, lessons: EditableLesson[], status: "started" | "passed", reason: string) {
  return withLearningWriteLock(db, userId, async () => {
    const user = await db.collection("users").findOne({ _id: userId });
    if (!user || user.role === "admin" || userId.equals(adminId)) throw new Error("Admin accounts cannot be edited here.");
    const progress = db.collection<ProgressDoc>("progress");
    const filter = { userId, exerciseId: { $in: lessons.map((l) => l.id) } };
    const rows = await progress.find(filter).toArray();
    if (rows.some((p) => p.xpPending)) throw new Error("This progress has an unfinished XP award. Reconcile it before editing.");
    if (await db.collection("reviews").findOne({ ...filter, pendingEvent: { $exists: true } })) throw new Error("A review is still being saved. Try again shortly.");
    const byId = new Map(rows.map((p) => [p.exerciseId, p]));
    const now = new Date();
    // Validate every legacy award before changing any lesson in a course.
    const awards = new Map<string, number>();
    for (const previous of rows) {
      let award = previous.xpAwarded ?? 0;
      if (previous.status === "passed" && previous.xpAwarded === undefined) {
        const event = await db.collection("xp_events").findOne({ userId, source: "lesson", ref: previous.exerciseId });
        if (!event && !previous.xpWithheld) throw new Error("Legacy progress has no XP decision. Recompute XP before editing this lesson.");
        award = event?.xp ?? 0;
      }
      awards.set(previous.exerciseId, award);
    }
    let changed = 0;
    for (const lesson of lessons) {
      const previous = byId.get(lesson.id);
      if (!previous && status === "started") continue;
      const statusChanged = previous?.status !== status;
      const award = awards.get(lesson.id) ?? 0;
      if (statusChanged) await progress.updateOne({ userId, exerciseId: lesson.id }, {
        $set: { status, trackSlug: lesson.track, updatedAt: now, xpAwarded: award,
          xpSettledByAdmin: previous?.status === "passed" || previous?.xpSettledByAdmin === true || status === "passed",
          adminProgressEdit: { by: adminId, at: now, reason },
          ...((previous?.xpSettledAt ?? previous?.passedAt) ? { xpSettledAt: previous?.xpSettledAt ?? previous?.passedAt } : {}), ...(status === "passed" ? { passedAt: now } : {}) },
        ...(status === "started" ? { $unset: { passedAt: "", theorySolved: "", theorySureWrong: "" } } : {}),
        $setOnInsert: { code: lesson.starter, attempts: 0, unaided: false },
      }, { upsert: true });
      if (status === "passed") {
        await db.collection("reviews").updateOne({ userId, exerciseId: lesson.id }, { $setOnInsert: {
          dueAt: new Date(+now + REVIEW_INTERVALS_DAYS[0] * 86_400_000), interval: REVIEW_INTERVALS_DAYS[0], lastAt: now, count: 0,
        } }, { upsert: true });
      } else {
        await db.collection("reviews").deleteOne({ userId, exerciseId: lesson.id });
      }
      if (statusChanged) changed++;
    }
    return changed;
  });
}

/** Compare-and-set protects an admin's entered total from concurrent XP changes and duplicate submissions. */
export async function editLearningXp(db: Db, userId: ObjectId, adminId: ObjectId, expected: number, total: number, reason: string) {
  return withLearningWriteLock(db, userId, async () => {
    if (userId.equals(adminId)) throw new Error("Your own account cannot be edited here.");
    const delta = total - expected;
    const result = await db.collection("users").updateOne({ _id: userId, role: { $ne: "admin" },
      ...(expected === 0 ? { $or: [{ xp: 0 }, { xp: { $exists: false } }] } : { xp: expected }),
    }, { $inc: { xp: delta, adminXpAdjustment: delta }, $set: { lastAdminXpEdit: { by: adminId, at: new Date(), reason, from: expected, to: total } } });
    if (!result.matchedCount) throw new Error("XP changed since this page loaded. Refresh the page and try again.");
    return delta;
  });
}
