"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type TheoryState = {
  exerciseId: string;
  total: number;
  solved: ReadonlySet<number>;
  passed: boolean;
  signedIn: boolean;
  loginHref: string;
  markSolved: (index: number, serverSolved?: number[], passed?: boolean) => void;
  hydrate: (o: { solved: number[]; passed: boolean; signedIn: boolean }) => void;
};

const Ctx = createContext<TheoryState | null>(null);

export function useTheory() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTheory needs a <TheoryProvider>");
  return v;
}

/**
 * Shared state of one theory lesson page: which checks are solved and whether the lesson is passed. The article itself
 * is static; <TheoryHydrate> (rendered inside Suspense with the learner's progress) fills this in after load.
 */
export function TheoryProvider({ exerciseId, total, loginHref, children }: { exerciseId: string; total: number; loginHref: string; children: React.ReactNode }) {
  const [solved, setSolved] = useState<ReadonlySet<number>>(new Set());
  const [passed, setPassed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const markSolved = useCallback((index: number, serverSolved?: number[], serverPassed?: boolean) => {
    setSolved((cur) => new Set([...cur, index, ...(serverSolved ?? [])]));
    if (serverPassed) setPassed(true);
  }, []);
  const hydrate = useCallback((o: { solved: number[]; passed: boolean; signedIn: boolean }) => {
    setSolved((cur) => new Set([...cur, ...o.solved]));
    setPassed((p) => p || o.passed);
    setSignedIn(o.signedIn);
  }, []);
  const value = useMemo(() => ({ exerciseId, total, solved, passed, signedIn, loginHref, markSolved, hydrate }), [exerciseId, total, solved, passed, signedIn, loginHref, markSolved, hydrate]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Hands the learner's saved progress to the provider. Renders nothing. */
export function TheoryHydrate({ solved, passed, signedIn }: { solved: number[]; passed: boolean; signedIn: boolean }) {
  const { hydrate } = useTheory();
  useEffect(() => { hydrate({ solved, passed, signedIn }); }, [hydrate, solved, passed, signedIn]);
  return null;
}

/** "3 of 9 checks" and the finish line. */
export function TheoryProgress({ nextHref, nextLabel, pending = false }: { nextHref: string; nextLabel: string; pending?: boolean }) {
  const { total, solved, passed, signedIn, loginHref } = useTheory();
  // While the learner's state is still loading, say nothing about signing in or saving.
  const showAccount = !pending;
  const done = Math.min(solved.size, total);
  const finished = passed || done === total;
  return (
    <section aria-label="Lesson progress" className={`mt-10 rounded-xl border p-5 ${finished ? "border-ok bg-ok-soft" : "border-border bg-surface"}`}>
      <p className="font-semibold" role="status" aria-live="polite">
        {finished ? "Lesson complete." : `${done} of ${total} checks answered correctly.`}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      {finished ? (
        <>
          <p className="mt-3 text-sm text-muted">
            {!showAccount ? "These questions come back later as review cards." : signedIn ? "These questions will come back as review cards in a few days. Recalling them after a gap is what makes them stick." : "Sign in to save this and get review cards that bring these questions back after a gap."}
          </p>
          {!pending && <Link href={nextHref} className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink hover:brightness-110">{nextLabel}</Link>}
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Answer every check to finish the lesson. Retries are fine: getting it wrong and then working out why is part of learning.
          {showAccount && !signedIn && <> <Link href={loginHref} className="text-accent underline underline-offset-2">Sign in</Link> to save your progress and earn XP.</>}
        </p>
      )}
    </section>
  );
}
