"use client";

import { useState } from "react";

/** "Show the reference solution": after every hint and a few attempts, or any time once the lesson is passed. */
export function SolutionReveal({ exerciseId, passed, signedIn, loginHref }: { exerciseId: string; passed: boolean; signedIn: boolean; loginHref: string }) {
  const [state, setState] = useState<"idle" | "confirm" | "loading" | "shown">("idle");
  const [solution, setSolution] = useState("");
  const [error, setError] = useState("");

  async function reveal() {
    setState("loading"); setError("");
    try {
      const res = await fetch("/api/solution", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId }) });
      const data = (await res.json().catch(() => null)) as { solution?: string; error?: string } | null;
      if (!res.ok || typeof data?.solution !== "string") { setError(data?.error ?? "Couldn't load the solution."); setState("idle"); return; }
      setSolution(data.solution); setState("shown");
    } catch {
      setError("Couldn't reach the server."); setState("idle");
    }
  }

  if (!signedIn) return <p className="mt-4 text-sm text-muted"><a href={loginHref} className="text-accent underline underline-offset-2">Sign in</a> to unlock the reference solution after the hints.</p>;
  if (state === "shown") {
    return (
      <div className="mt-4">
        <h3 className="text-sm font-semibold">Reference solution</h3>
        <p className="mt-1 text-xs text-muted">{passed ? "Compare it with yours: there is often more than one good way." : "Read it, then close it and write your own version from memory. Passing afterwards still earns the Passed seal and XP."}</p>
        <pre tabIndex={0} className="mt-2 max-h-96 overflow-auto rounded-lg border border-border bg-bg p-3 font-mono text-xs"><code>{solution}</code></pre>
      </div>
    );
  }
  return (
    <div className="mt-4">
      {state === "confirm" ? (
        <div className="rounded-lg border border-border bg-surface-2 p-3 text-sm">
          <p>{passed ? "Show the reference solution to compare with yours." : "Seeing the reference solution ends the Unaided seal for this lesson. Everything else stays: you can still pass, earn XP and the Passed seal."}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void reveal()} className="min-h-11 rounded-lg border border-accent px-3 text-accent hover:bg-accent-soft">Show the solution</button>
            <button type="button" onClick={() => setState("idle")} className="min-h-11 rounded-lg border border-border px-3 hover:bg-surface-2">Keep trying</button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={state === "loading"} onClick={() => setState("confirm")} className="min-h-11 rounded-lg border border-border px-3 text-sm hover:bg-surface-2 disabled:opacity-50">
          {state === "loading" ? "Loading…" : passed ? "Compare with the reference solution" : "Show the reference solution"}
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-err">{error}</p>}
    </div>
  );
}
