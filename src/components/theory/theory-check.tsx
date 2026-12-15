"use client";

import { Suspense, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Language } from "@/lib/curriculum/types";
import type { PracticeSubmission, PublicPractice } from "@/lib/curriculum/practice";
import type { TheoryConfidence } from "@/lib/curriculum/theory";
import { AchievementToasts, Celebration, type Reward, type TrackComplete, type Unlocked } from "../celebrations";
import { practiceKinds } from "../practice/registry";
import type { KindProps } from "../practice/types";
import { MiniMarkdown } from "../workspace/mini-markdown";
import { Skeleton } from "../ui";
import { useTheory } from "./theory-context";

type Status =
  | { s: "idle" }
  | { s: "checking" }
  | { s: "wrong"; feedback: string | null; sureWrong: boolean }
  | { s: "error"; message: string }
  | { s: "correct"; explain: string | null; xp: number; paced: boolean; confidence: TheoryConfidence | null };

const CONFIDENCE: { value: TheoryConfidence; label: string }[] = [
  { value: "guess", label: "Guessing" },
  { value: "unsure", label: "Fairly sure" },
  { value: "sure", label: "Certain" },
];

/**
 * One retrieval check in a theory lesson (or the pretest). The learner answers, says how sure they are, then checks.
 * The interaction comes from the practice kinds (../practice/registry.ts); the answer is checked by /api/theory.
 */
export function TheoryCheck({ index, practice, language, number, of, headingLevel = 3 }: { index: number | "pretest"; practice: PublicPractice; language: Language; number?: number; of?: number; headingLevel?: 2 | 3 }) {
  const router = useRouter();
  const { exerciseId, solved, markSolved, signedIn } = useTheory();
  const pretest = index === "pretest";
  const already = !pretest && solved.has(index);
  const [round, setRound] = useState(0);
  const [submission, setSubmission] = useState<PracticeSubmission | null>(null);
  const [confidence, setConfidence] = useState<TheoryConfidence | null>(null);
  const [status, setStatus] = useState<Status>({ s: "idle" });
  const [attempt, setAttempt] = useState(0);
  const [celebration, setCelebration] = useState<{ levelUp: Reward | null; trackComplete: TrackComplete | null } | null>(null);
  const [toasts, setToasts] = useState<Unlocked[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  // Where focus goes after the button that was pressed disappears: the feedback after a check, the question after a retry.
  const focusNext = useRef<"feedback" | "heading" | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    (target === "feedback" ? feedbackRef.current : headingRef.current)?.focus();
  }, [status, round]);
  const confId = useId();
  const Kind = practiceKinds[practice.kind] as React.ComponentType<KindProps>;
  const locked = status.s === "checking" || status.s === "correct" || (pretest && status.s === "wrong");

  async function check() {
    if (!submission || (!confidence && !pretest) || locked) return;
    setStatus({ s: "checking" });
    try {
      const res = await fetch("/api/theory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId, index, submission, ...(confidence ? { confidence } : {}) }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({ s: "error", message: res.status === 429 ? "You're going a bit fast. Wait a few seconds and try again." : (body.error as string | undefined) ?? "Something went wrong checking your answer." });
        return;
      }
      if (body.ok) {
        const reward = (body.outcome?.reward as Reward | null | undefined) ?? null;
        setStatus({ s: "correct", explain: (body.explain as string | null | undefined) ?? null, xp: (body.outcome?.xp as number | undefined) ?? 0, paced: !!body.outcome?.paced, confidence });
        if (!pretest) markSolved(index, body.solved as number[] | undefined, body.passed as boolean | undefined);
        if (reward) router.refresh();
        const unlocked = (body.achievements as Unlocked[] | undefined) ?? [];
        if (unlocked.length) setToasts((t) => [...t, ...unlocked]);
        const trackComplete = (body.trackComplete as TrackComplete | null | undefined) ?? null;
        if (reward?.levelUp || trackComplete) setCelebration({ levelUp: reward?.levelUp ? reward : null, trackComplete });
      } else {
        setAttempt((n) => n + 1);
        setStatus({ s: "wrong", feedback: (body.feedback as string | undefined) ?? null, sureWrong: !!body.sureWrong });
      }
      focusNext.current = "feedback";
    } catch {
      setStatus({ s: "error", message: "Could not reach the server. Check your connection and try again." });
    }
  }

  function retry() {
    setRound((n) => n + 1);
    setSubmission(null);
    setConfidence(null);
    setStatus({ s: "idle" });
    focusNext.current = "heading";
  }

  const props: KindProps = {
    practice: practice as KindProps["practice"],
    language,
    locked,
    attempt,
    onAnswer: (s) => {
      setSubmission(s);
      setStatus((cur) => (cur.s === "idle" || cur.s === "error" ? { s: "idle" } : cur));
    },
  };

  const heading = pretest ? "Before you read: take a guess" : `Check ${number} of ${of}`;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`my-8 rounded-xl border p-4 text-sm ${pretest ? "border-border bg-surface-2" : "border-border bg-surface"}`}>
      <Heading id={headingId} ref={headingRef} tabIndex={-1} className="text-xs font-semibold text-accent focus:outline-none">
        {heading}
        {already && status.s !== "correct" && <span className="ml-2 font-normal text-ok">· answered correctly before</span>}
      </Heading>
      {pretest && <p className="mt-1 text-muted">You are not expected to know this yet. Guessing first, then reading, helps the answer stick. It does not count towards finishing.</p>}
      {/* predict draws its own prompt */}
      {practice.kind !== "predict" && <div className="mt-2"><MiniMarkdown text={practice.prompt} /></div>}

      <div className="mt-3">
        <Suspense fallback={<div aria-busy="true" aria-label="Loading the question" className="space-y-2"><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-2/3" /></div>}>
          <Kind key={round} {...props} />
        </Suspense>
      </div>

      {!pretest && !locked && status.s !== "wrong" && (
        <div className="mt-4">
          <p id={confId} className="text-xs text-muted">How sure are you?</p>
          <div role="radiogroup" aria-labelledby={confId} className="mt-1 flex flex-wrap gap-2">
            {CONFIDENCE.map((c) => (
              <button key={c.value} type="button" role="radio" aria-checked={confidence === c.value} onClick={() => setConfidence(c.value)}
                className={`min-h-11 rounded-lg border px-3 text-sm sm:min-h-9 ${confidence === c.value ? "border-accent bg-accent-soft font-medium ring-1 ring-accent" : "border-line-strong bg-surface hover:bg-surface-2"}`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {status.s === "wrong" && !pretest ? (
          <button type="button" onClick={retry} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-medium hover:bg-surface-2">Try again</button>
        ) : status.s !== "correct" && !(pretest && status.s === "wrong") && (
          <button type="button" onClick={check} disabled={!submission || (!confidence && !pretest) || locked} className="inline-flex min-h-11 items-center rounded-lg bg-accent px-5 font-semibold text-accent-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
            {status.s === "checking" ? "Checking…" : "Check answer"}
          </button>
        )}
        {(submission === null || (confidence === null && !pretest)) && status.s === "idle" && <span className="text-xs text-muted">{submission === null ? "Answer the question" : "Pick how sure you are"} to check.</span>}
      </div>

      <div ref={feedbackRef} tabIndex={-1} role="status" aria-live="polite" className="mt-3 empty:hidden focus:outline-none">
        {status.s === "wrong" && pretest && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <p className="font-medium">Not this time, and that is fine.</p>
            <p className="mt-1">Keep your guess in mind as you read: the lesson answers this question.</p>
          </div>
        )}
        {status.s === "wrong" && !pretest && (
          <div className="rounded-lg border border-border bg-err-soft p-3">
            <p className="font-medium text-err">Not quite.</p>
            <p className="mt-1">{status.feedback ?? "Have another look and try again."}</p>
            {status.sureWrong
              ? <p className="mt-1">You were certain, so this is worth a closer look. Confident mistakes are the ones people fix best once they see why: reread the section above, then try again.{signedIn && " This lesson will also come back for review sooner."}</p>
              : <p className="mt-1">Reread the section above, then try again.</p>}
          </div>
        )}
        {status.s === "error" && (
          <div className="rounded-lg border border-border bg-err-soft p-3"><p className="text-err">{status.message}</p></div>
        )}
        {status.s === "correct" && (
          <div className="rounded-lg border border-border bg-ok-soft p-3">
            <p className="font-medium text-ok">
              {pretest ? "Good guess, that's right." : "Correct!"}
              {status.xp > 0 && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-ink">+{status.xp} XP</span>}
            </p>
            {status.confidence === "guess" && !pretest && <p className="mt-1">You were guessing, so read why below: understanding it now means you won&apos;t need to guess next time.</p>}
            {status.paced && <p className="mt-1">No XP was added because you answered unusually fast or reached the daily XP limit. XP resumes automatically.</p>}
            {status.explain && <div className="mt-2"><MiniMarkdown text={status.explain} /></div>}
          </div>
        )}
      </div>
      <AchievementToasts items={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
      {celebration && <Celebration levelUp={celebration.levelUp} trackComplete={celebration.trackComplete} returnFocus={() => feedbackRef.current} onClose={() => setCelebration(null)} />}
    </section>
  );
}
