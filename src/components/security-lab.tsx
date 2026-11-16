"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

/** Shown on every security-course lesson: the labs are simulated, and the skills are for authorised work only. */
export function LabNotice() {
  return (
    <aside aria-label="Lab only" className="mt-4 rounded-lg border border-border bg-surface-2 p-3 text-sm">
      <p>
        <strong>Lab only.</strong> Everything here runs against invented, simulated targets in a sandbox. Never use these techniques on a system you do not own or
        have written permission to test. Read <Link href="/learn/ethical-hacking/law-and-ethics" className="text-accent underline underline-offset-2">Law, ethics and permission</Link> first.
      </p>
    </aside>
  );
}

/** One-time acceptance, stored on the account, before security-course code can be run. */
export function SecurityAckGate({ signedIn, loginHref }: { signedIn: boolean; loginHref: string }) {
  const id = useId();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function accept() {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/security-ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accept: true }) });
      if (!res.ok) { setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn't save that. Try again."); setBusy(false); return; }
      router.refresh();
    } catch {
      setError("Couldn't reach the server."); setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="mb-3 rounded-lg border border-accent bg-accent-soft p-4 text-sm">
      <h2 id={`${id}-h`} className="font-semibold">Before you run security-course code</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>These courses teach how attacks and malware work, using invented targets and inert data, so you can defend against them.</li>
        <li>I will only use what I learn on systems I own or have explicit written permission to test, and I will follow the law where I live (in the UK, the Computer Misuse Act 1990).</li>
        <li>I will not use Baremetal, or anything built from these lessons, to attack, disrupt or gain access to anyone else&apos;s systems or data.</li>
      </ul>
      <p className="mt-2 text-muted">Part of the <Link href="/terms#security-lessons" className="text-accent underline underline-offset-2">Terms</Link>. You are asked once.</p>
      {signedIn ? (
        <>
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
            I understand and agree.
          </label>
          {error && <p role="alert" className="mt-2 text-err">{error}</p>}
          <button type="button" disabled={!checked || busy} onClick={() => void accept()} className="mt-2 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 font-semibold text-accent-ink disabled:opacity-50">{busy ? "Saving…" : "Accept and continue"}</button>
        </>
      ) : (
        <p className="mt-3"><Link href={loginHref} className="font-medium text-accent underline underline-offset-2">Sign in</Link> or <Link href={loginHref.replace(/^\/login/, "/signup")} className="font-medium text-accent underline underline-offset-2">create a free account</Link> to run security-course code.</p>
      )}
    </section>
  );
}
