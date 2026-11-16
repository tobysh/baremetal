import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Db, ObjectId } from "mongodb";

/** Serializes administrative corrections with first-pass XP decisions on standalone MongoDB. */
export async function withLearningWriteLock<T>(db: Db, userId: ObjectId, work: () => Promise<T>): Promise<T> {
  const token = randomUUID();
  const users = db.collection("users");
  for (let attempt = 0; attempt < 100; attempt++) {
    const now = new Date();
    const acquired = await users.updateOne({ _id: userId, $or: [{ learningWriteLock: { $exists: false } }, { "learningWriteLock.until": { $lte: now } }] },
      { $set: { learningWriteLock: { token, until: new Date(+now + 120_000) } } });
    if (acquired.modifiedCount === 1) {
      try { return await work(); }
      finally { await users.updateOne({ _id: userId, "learningWriteLock.token": token }, { $unset: { learningWriteLock: "" } }); }
    }
    if (!(await users.findOne({ _id: userId }, { projection: { _id: 1 } }))) throw new Error("Account no longer exists.");
    await delay(50);
  }
  throw new Error("Learning activity is being updated. Try again shortly.");
}
