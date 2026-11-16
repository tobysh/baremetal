import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { findExercise } from "@/lib/curriculum";
import { revisionOf } from "@/lib/curriculum/types";
import { jsonError, readJson, sameOrigin } from "@/lib/http";
import { ipBucket, clientIp, ipLimit, rateLimit } from "@/lib/rate-limit";
import { hmac, sha256 } from "@/lib/crypto";
import { createReport, REPORT_NOTE_MAX, REPORT_OUTPUT_MAX } from "@/lib/reports";

/** "Report a problem with this lesson": open to signed-out visitors, limited per account or per network. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError(403, "Cross-site request blocked.");
  const user = await getCurrentUser();
  const ip = clientIp(req.headers);
  if (!(await rateLimit(user ? `report:user:${user.id}` : `report:ip:${hmac("rate-ip", ipBucket(ip))}`, user ? 10 : ipLimit(ip, 5), 3600))) return jsonError(429, "Too many reports. Try again later.");

  const body = await readJson<{ exerciseId?: unknown; note?: unknown; code?: unknown; output?: unknown }>(req, 64 * 1024);
  if (!body || typeof body.exerciseId !== "string" || typeof body.note !== "string") return jsonError(400, "Invalid request.");
  const note = body.note.trim();
  if (note.length < 5) return jsonError(400, "Please say what went wrong.");
  if (note.length > REPORT_NOTE_MAX) return jsonError(400, `Keep the note under ${REPORT_NOTE_MAX} characters.`);
  const found = findExercise(body.exerciseId);
  if (!found) return jsonError(404, "Unknown exercise.");

  await createReport({
    lessonId: found.exercise.id,
    revision: revisionOf(found.exercise),
    codeHash: sha256(typeof body.code === "string" ? body.code.slice(0, 50_000) : ""),
    note,
    output: typeof body.output === "string" ? body.output.slice(0, REPORT_OUTPUT_MAX) : "",
    userId: user?.id,
  });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
