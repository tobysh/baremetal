import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Container, Skeleton } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { listReports } from "@/lib/reports";
import { first, fmt } from "../admin-ui";
import { setReport } from "./actions";

export const metadata: Metadata = {
  title: "Admin: lesson reports",
  description: "Problems learners reported with lessons.",
  alternates: { canonical: "/admin/reports" },
  robots: { index: false, follow: false },
};

export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <Container className="max-w-[80rem] py-6">
      <h1 className="display text-3xl font-bold">Lesson reports</h1>
      <Suspense fallback={<Skeleton className="mt-8 h-72" />}>
        <ReportsBody searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function ReportsBody({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  await connection();
  await requireAdmin();
  const status = first((await searchParams).status) === "resolved" ? "resolved" : "open";
  const { rows, counts } = await listReports(status);
  const tab = (value: "open" | "resolved", label: string, n: number) => (
    <Link href={value === "open" ? "/admin/reports" : "/admin/reports?status=resolved"} aria-current={status === value ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-lg border px-4 text-sm ${status === value ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:text-text"}`}>
      {label} ({n})
    </Link>
  );
  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap gap-2">{tab("open", "Open", counts.open)}{tab("resolved", "Resolved", counts.resolved)}</div>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">No {status} reports.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                <Link href={`/learn/${r.lessonId}`} className="font-mono text-accent underline underline-offset-2">{r.lessonId}</Link>
                <span className="text-muted">revision {r.revision}</span>
                <span className="text-muted">{fmt(r.createdAt)}</span>
                <span className="text-muted">{r.reporter ?? "signed out"}</span>
                <span className="font-mono text-xs text-muted">code {r.codeHash.slice(0, 8)}</span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{r.note}</p>
              {r.output && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-muted">Last output</summary>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-border bg-bg p-3 font-mono text-xs whitespace-pre-wrap">{r.output}</pre>
                </details>
              )}
              <form action={setReport} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={status === "open" ? "resolved" : "open"} />
                <button type="submit" className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm hover:border-accent">
                  {status === "open" ? "Mark resolved" : "Reopen"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
