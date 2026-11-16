"use server";

import { revalidatePath } from "next/cache";
import { logAdminAction } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { setReportStatus } from "@/lib/reports";
import { rateLimit } from "@/lib/rate-limit";

/** Resolve or reopen a lesson report. The admin gate is re-checked here; the page is not trusted. */
export async function setReport(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (!(await rateLimit(`admin-action:${admin.id}`, 120, 3600))) return;
  const id = String(formData.get("id") ?? "");
  const status = formData.get("status") === "resolved" ? "resolved" : "open";
  if (await setReportStatus(id, status)) await logAdminAction(admin.id, status === "resolved" ? "report.resolve" : "report.reopen", undefined, id);
  revalidatePath("/admin/reports");
}
