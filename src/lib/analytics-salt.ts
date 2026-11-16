import "server-only";
import { randomToken } from "./crypto";
import { getDb } from "./db";

/**
 * The salt that keeps analytics visitor ids from linking across days. It is random and stored only for
 * two days, so once a day is over nothing (not even the server secret) can recompute that day's ids and
 * test guessed IP addresses against them. Every instance shares it through the database, so one visitor
 * is one id however many instances answer.
 */
const cache = new Map<string, string>();

export async function dailySalt(day: string): Promise<string> {
  const known = cache.get(day);
  if (known) return known;
  const doc = await (await getDb()).collection<{ _id: string; salt: string; expiresAt: Date }>("analytics_salts").findOneAndUpdate(
    { _id: day },
    { $setOnInsert: { salt: randomToken(32), expiresAt: new Date(Date.now() + 2 * 86_400_000) } },
    { upsert: true, returnDocument: "after" },
  );
  const salt = doc?.salt;
  if (!salt) throw new Error("analytics salt unavailable");
  if (cache.size > 3) cache.clear();
  cache.set(day, salt);
  return salt;
}
