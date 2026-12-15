"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import type { PublicExercise } from "@/lib/curriculum/types";
import type { PublicPractice } from "@/lib/curriculum/practice";
import { PracticePanel } from "../practice/practice-panel";
import { TaskStrip } from "./task-strip";
import { LayoutControls } from "./lesson-layout";
import { PreviousVersion } from "./previous-version";
import { MiniMarkdown } from "./mini-markdown";
import type { ChatMessage } from "./tutor-chat";
import { Workspace, type Variant } from "./workspace";

/** `exercise` is null until the lesson is passed (the server withholds it; a pass in this page refreshes to fetch it). */
export type ChallengeInfo = { exercise: PublicExercise | null; code: string | null; passed: boolean; xp: number };
export type ReviewInfo = { due: boolean; dueOn: string };

/**
 * One editor, up to three ways to use it: the lesson, its optional challenge (unlocked by passing the lesson) and
 * a review (re-solving a passed lesson from a fresh starter, which never earns XP).
 */
export function LessonWorkspace(props: {
  lesson: PublicExercise;
  lessonCode: string | null;
  /** The learner's code from before the lesson was rewritten, if any. */
  previousCode?: string | null;
  lessonPassed: boolean;
  initialHints: number;
  challenge: ChallengeInfo | null;
  review: ReviewInfo | null;
  practice?: PublicPractice | null;
  practicePassed?: boolean;
  startInReview: boolean;
  signedIn: boolean;
  draftOwner?: string;
  tutorHistory: ChatMessage[];
  nextHref: string | null;
  nextLabel?: string;
  loginHref: string;
}) {
  const { lesson, challenge, review, signedIn } = props;
  const [passed, setPassed] = useState(props.lessonPassed);
  const [variant, setVariant] = useState<Variant>(props.startInReview && review && props.lessonPassed ? "review" : "lesson");
  const [refreshed, setRefreshed] = useState(false);
  // Practice (tap and drag) is a side activity; the editor below stays mounted, hidden, so no code is lost.
  const [practiceOpen, setPracticeOpen] = useState(false);
  const practice = props.practice ?? null;
  const router = useRouter();
  const lockedChallenge = !!challenge && !challenge.exercise;
  const onPassed = useCallback(() => {
    setPassed(true);
    // The challenge is only sent for a passed lesson, so fetch it now.
    if (lockedChallenge) router.refresh();
  }, [lockedChallenge, router]);
  const challengeReady = passed && !!challenge?.exercise;
  const showReview = !!review && passed;
  const showChallenge = !!challenge && signedIn;
  const loneLesson = !showChallenge && !showReview;
  // The focus-on-code toggle (two-column layout only) go in the task strip, or in the row above when there is none.
  const controlsInStrip = !practiceOpen && variant !== "challenge";

  const tab = (v: Variant, label: string, enabled: boolean, note?: string) => (
    <button
      key={v}
      type="button"
      aria-pressed={variant === v}
      disabled={!enabled}
      title={enabled ? undefined : "Pass the lesson to unlock this"}
      onClick={() => setVariant(v)}
      className={`min-h-9 rounded-md px-3 text-sm ${variant === v ? "bg-surface-2 font-medium text-text" : "text-muted hover:text-text"} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-muted`}
    >
      {label}
      {note && <span className="ml-1.5 text-xs text-accent">{note}</span>}
    </button>
  );

  return (
    <div className="min-w-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
      {(showChallenge || showReview || practice) && (
        <div role="group" aria-label="What to work on" className="mb-2 flex flex-wrap items-center gap-1">
          <button type="button" aria-pressed={!practiceOpen} onClick={() => setPracticeOpen(false)} className={`min-h-11 rounded-md px-3 text-sm ${!practiceOpen ? "bg-surface-2 font-medium text-text" : "text-muted hover:text-text"}`}>Code</button>
          {practice && (
            <button type="button" aria-pressed={practiceOpen} title="Build the solution by tapping and dragging pieces" onClick={() => setPracticeOpen(true)} className={`min-h-11 rounded-md px-3 text-sm ${practiceOpen ? "bg-surface-2 font-medium text-text" : "text-muted hover:text-text"}`}>
              Practice<span className="ml-1.5 text-xs text-accent">{props.practicePassed ? "done" : `+${practice.xp} XP`}</span>
            </button>
          )}
          {/* With no challenge or review, "Lesson" is the only variant: in two columns the lesson is already on the left, so it goes. */}
          {!practiceOpen && <span aria-hidden="true" className={`mx-1 h-5 w-px bg-border${loneLesson ? " lg:hidden" : ""}`} />}
          {!practiceOpen && <span className={`contents${loneLesson ? " lg:hidden" : ""}`}>{tab("lesson", "Lesson", true)}</span>}
          {!practiceOpen && showChallenge && tab("challenge", "Challenge", challengeReady, challengeReady ? `+${challenge.xp} XP` : undefined)}
          {!practiceOpen && showReview && tab("review", "Review", true, review.due ? "due" : undefined)}
          {!controlsInStrip && <LayoutControls className="ml-auto" />}
        </div>
      )}
      {practice && practiceOpen && (
        <PracticePanel key={practice.id} practice={practice} language={lesson.language} passed={!!props.practicePassed} signedIn={signedIn} loginHref={props.loginHref} />
      )}
      <div hidden={practiceOpen} className="min-w-0 lg:min-h-0 lg:flex-1 lg:flex-col lg:[&:not([hidden])]:flex">
      {variant === "lesson" && (lesson.revision ?? 1) > 1 && (
        <PreviousVersion exerciseId={lesson.id} serverCode={props.previousCode ?? null} signedIn={signedIn} draftOwner={props.draftOwner} />
      )}
      {variant !== "challenge" && (
        // The task lives in the reading pane (another view on small screens); keep the objective pinned above the editor.
        <TaskStrip task={lesson.task} actions={controlsInStrip ? <LayoutControls /> : undefined} />
      )}
      {variant === "challenge" && challenge?.exercise && (
        <section aria-label="Challenge" className="mb-2 panel p-4 text-sm">
          <p className="text-xs font-semibold text-accent">Challenge · optional · {challenge.passed ? "passed" : `worth ${challenge.xp} XP`}</p>
          <div className="mt-2">
            <MiniMarkdown text={challenge.exercise.task} />
          </div>
        </section>
      )}
      {variant === "review" && review && (
        <section aria-label="Review" className="mb-2 panel p-4 text-sm">
          <p className="text-xs font-semibold text-accent">Review · no XP</p>
          <p className="mt-1 text-muted">
            Solve this again from a fresh start; your saved solution is untouched. {review.due ? "It's due now." : `Next review is due ${review.dueOn}; passing early is just practice.`}
          </p>
          <button
            type="button"
            disabled={refreshed}
            className="mt-2 min-h-9 rounded-md border border-border px-3 text-xs hover:bg-surface-2 disabled:opacity-60"
            onClick={async () => {
              const res = await fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: lesson.id, event: "review-reset" }) }).catch(() => null);
              if (res?.ok) setRefreshed(true);
            }}
          >
            {refreshed ? "Okay, we'll ask again in a few days" : "I need a refresher"}
          </button>
        </section>
      )}
      <Workspace
        key={`${lesson.id}:${variant}`}
        exercise={variant === "challenge" && challenge?.exercise ? challenge.exercise : lesson}
        initialCode={variant === "challenge" ? (challenge?.code ?? null) : variant === "review" ? null : props.lessonCode}
        signedIn={signedIn}
        draftOwner={props.draftOwner}
        alreadyPassed={variant === "challenge" ? !!challenge?.passed : variant === "review" ? false : passed}
        tutorHistory={variant === "challenge" ? [] : props.tutorHistory}
        nextHref={props.nextHref}
        nextLabel={props.nextLabel}
        loginHref={props.loginHref}
        variant={variant}
        initialHints={props.initialHints}
        onPassed={onPassed}
      />
      </div>
    </div>
  );
}
