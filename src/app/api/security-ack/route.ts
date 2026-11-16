import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { jsonError, readJson, sameOrigin } from "@/lib/http";
import type { UserDoc } from "@/lib/models";
import { rateLimit } from "@/lib/rate-limit";
import { SECURITY_ACK_VERSION } from "@/lib/security-lab";

/** Records, once per wording version, that the learner accepted the security-lab rules. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Sign in first.");
  if (!(await rateLimit(`security-ack:${user.id}`, 20, 3600))) return jsonError(429, "Too many requests.");
  const body = await readJson<{ accept?: unknown }>(req, 256);
  if (!body || body.accept !== true) return jsonError(400, "You need to accept the lab rules to continue.");
  await (await getDb()).collection<UserDoc>("users").updateOne({ _id: new ObjectId(user.id) }, { $set: { securityAck: { version: SECURITY_ACK_VERSION, at: new Date() } } });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
