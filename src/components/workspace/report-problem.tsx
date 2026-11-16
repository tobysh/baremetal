"use client";

import { useId, useRef, useState } from "react";

type Status = "idle" | "sending" | "sent" | "error";

/** "Report a problem with this lesson": posts the note, a hash of the code and the last output to the admin queue. */
export function ReportProblem({ exerciseId, getCode, getOutput }: { exerciseId: string; getCode: () => string; getOutput: () => string }) {
  const id = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const note = useRef<HTMLTextAreaElement>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = note.current?.value.trim() ?? "";
    if (text.length < 5) { setError("Please say what went wrong."); return; }
    setStatus("sending"); setError("");
    try {
      const res = await fetch("/api/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId, note: text, code: getCode(), output: getOutput() }) });
      if (!res.ok) { setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn't send the report."); setStatus("error"); return; }
      setStatus("sent");
    } catch {
      setError("Couldn't reach the server. Your note is still here."); setStatus("error");
    }
  }

  if (status === "sent") return <p role="status" className="rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-muted">Thanks. The report was sent along with a fingerprint of your code, not the code itself.</p>;
  return (
    <details className="rounded-md border border-border text-sm">
      <summary className="min-h-11 cursor-pointer px-3 py-3 text-muted hover:text-text">Report a problem with this lesson</summary>
      <form onSubmit={send} className="space-y-2 border-t border-border p-3">
        <label htmlFor={id} className="block font-medium">What went wrong?</label>
        <textarea id={id} ref={note} rows={3} maxLength={1000} required className="block w-full resize-y rounded-md border border-field bg-bg px-2 py-1" placeholder="e.g. my answer matches the task but a test still fails" aria-describedby={`${id}-help`} />
        <p id={`${id}-help`} className="text-xs text-muted">We send this note, the lesson, a one-way hash of your code and the last output shown. We don&apos;t send the code itself.</p>
        {error && <p role="alert" className="text-xs text-err">{error}</p>}
        <button type="submit" disabled={status === "sending"} className="inline-flex min-h-11 items-center rounded-md border border-border px-4 hover:border-accent disabled:opacity-60">{status === "sending" ? "Sending…" : "Send report"}</button>
      </form>
    </details>
  );
}
