import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";

/** A learner's report that a lesson is broken or unclear. Kept one year (TTL index in db.ts). */
export type LessonReportDoc = {
  _id: ObjectId;
  lessonId: string;
  revision: number;
  /** SHA-256 of the submitted code: lets an admin tell whether two reports were about the same attempt without storing the code. */
  codeHash: string;
  note: string;
  output: string;
  userId?: ObjectId;
  status: "open" | "resolved";
  createdAt: Date;
  resolvedAt?: Date;
};

export const REPORT_NOTE_MAX = 1000;
export const REPORT_OUTPUT_MAX = 2000;

export async function createReport(r: { lessonId: string; revision: number; codeHash: string; note: string; output: string; userId?: string }) {
  await (await getDb()).collection<LessonReportDoc>("lesson_reports").insertOne({
    _id: new ObjectId(),
    lessonId: r.lessonId,
    revision: r.revision,
    codeHash: r.codeHash,
    note: r.note.slice(0, REPORT_NOTE_MAX),
    output: r.output.slice(0, REPORT_OUTPUT_MAX),
    ...(r.userId ? { userId: new ObjectId(r.userId) } : {}),
    status: "open",
    createdAt: new Date(),
  });
}

export type ReportRow = Omit<LessonReportDoc, "_id" | "userId"> & { id: string; reporter: string | null };

export async function listReports(status: "open" | "resolved", limit = 100): Promise<{ rows: ReportRow[]; counts: { open: number; resolved: number } }> {
  const db = await getDb();
  const reports = db.collection<LessonReportDoc>("lesson_reports");
  const [docs, open, resolved] = await Promise.all([
    reports.find({ status }).sort({ createdAt: -1 }).limit(limit).toArray(),
    reports.countDocuments({ status: "open" }),
    reports.countDocuments({ status: "resolved" }),
  ]);
  const ids = [...new Set(docs.flatMap((d) => (d.userId ? [d.userId.toHexString()] : [])))].map((i) => new ObjectId(i));
  const users = ids.length ? await db.collection<{ _id: ObjectId; username?: string; email: string }>("users").find({ _id: { $in: ids } }, { projection: { username: 1, email: 1 } }).toArray() : [];
  const names = new Map(users.map((u) => [u._id.toHexString(), u.username ?? u.email]));
  return {
    rows: docs.map(({ _id, userId, ...d }) => ({ ...d, id: _id.toHexString(), reporter: userId ? (names.get(userId.toHexString()) ?? "deleted account") : null })),
    counts: { open, resolved },
  };
}

export async function setReportStatus(id: string, status: "open" | "resolved") {
  if (!/^[0-9a-f]{24}$/i.test(id)) return false;
  const r = await (await getDb()).collection<LessonReportDoc>("lesson_reports").updateOne(
    { _id: new ObjectId(id) },
    status === "resolved" ? { $set: { status, resolvedAt: new Date() } } : { $set: { status }, $unset: { resolvedAt: "" } },
  );
  return r.matchedCount === 1;
}
