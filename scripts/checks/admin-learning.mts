// Isolated integration checks: never run against an ordinary application database.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { getDb } from "../../src/lib/db";
import { editLearningProgress, editLearningXp } from "../../src/lib/admin-learning";
import { recordAttempt } from "../../src/lib/progress";

if (!process.env.MONGODB_DB?.startsWith("bm_regression_")) throw new Error("Use an isolated regression database.");
const db = await getDb();
const userId = new ObjectId(), adminId = new ObjectId();
const lessons = [{ id: "fixture/one", track: "fixture", starter: "// starter" }, { id: "fixture/two", track: "fixture", starter: "// starter" }];
const reason = "Correct imported progress";
try {
  await db.collection("users").insertOne({ _id: userId, email: `${userId}@example.test`, xp: 0, role: "user" });
  await db.collection("users").insertOne({ _id: adminId, email: `${adminId}@example.test`, xp: 0, role: "admin" });
  assert.equal(await editLearningProgress(db, userId, adminId, lessons, "passed", reason), 2);
  assert.equal((await db.collection("users").findOne({ _id: userId }))!.xp, 0);
  assert.equal(await db.collection("reviews").countDocuments({ userId }), 2);
  assert.equal(await editLearningProgress(db, userId, adminId, lessons, "passed", reason), 0);
  await db.collection("progress").updateOne({ userId, exerciseId: lessons[0].id }, { $set: { code: "// saved code" } });
  await editLearningProgress(db, userId, adminId, lessons, "started", reason);
  assert.equal(await db.collection("reviews").countDocuments({ userId }), 0);
  assert.equal((await db.collection("progress").findOne({ userId, exerciseId: lessons[0].id }))!.code, "// saved code");
  const attempt = (id: string) => recordAttempt({ userId: userId.toHexString(), exerciseId: id, trackSlug: "fixture", code: "// saved code", passed: true, difficulty: "easy" });
  assert.equal((await attempt(lessons[0].id)).xpAwarded, 0, "admin completions cannot be farmed for XP after reset");
  assert.equal((await attempt("fixture/earned")).xpAwarded, 5);
  await editLearningProgress(db, userId, adminId, [{ ...lessons[0], id: "fixture/earned" }], "started", reason);
  assert.equal((await attempt("fixture/earned")).xpAwarded, 0, "earned XP cannot be awarded twice after reset");
  assert.equal((await db.collection("users").findOne({ _id: userId }))!.xp, 5);
  await editLearningXp(db, userId, adminId, 5, 100, reason);
  await assert.rejects(editLearningXp(db, userId, adminId, 5, 100, reason), /XP changed/);
  assert.equal((await db.collection("users").findOne({ _id: userId }))!.adminXpAdjustment, 95);
  await editLearningXp(db, userId, adminId, 100, 0, reason);
  assert.equal((await db.collection("users").findOne({ _id: userId }))!.adminXpAdjustment, -5);
  await assert.rejects(editLearningProgress(db, adminId, userId, lessons, "passed", reason), /Admin accounts/);
  await assert.rejects(editLearningXp(db, adminId, userId, 0, 10, reason), /XP changed/);
  await db.collection("progress").updateOne({ userId, exerciseId: lessons[0].id }, { $set: { xpPending: true } });
  await assert.rejects(editLearningProgress(db, userId, adminId, lessons, "started", reason), /unfinished XP/);
  assert.equal(await db.collection("users").countDocuments({ learningWriteLock: { $exists: true }, _id: { $in: [userId, adminId] } }), 0);
  await db.collection("progress").updateOne({ userId, exerciseId: lessons[0].id }, { $unset: { xpPending: "" } });
  execFileSync(process.execPath, ["--import", "tsx", "scripts/recompute-xp.mts", "--confirm-backup"], { env: process.env, stdio: "pipe" });
  assert.equal((await db.collection("users").findOne({ _id: userId }))!.xp, 0, "recompute preserves manual corrections and historical earned XP");
  console.log("Administrative learning corrections: pass, reset, repeat award prevention, XP CAS and protected accounts passed.");
} finally {
  for (const name of ["progress", "reviews", "xp_events"]) await db.collection(name).deleteMany({ userId });
  await db.collection("users").deleteMany({ _id: { $in: [userId, adminId] } });
}

process.exit(0);
