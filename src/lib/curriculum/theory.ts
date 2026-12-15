// Theory lessons (kind: theory): reading split into short sections, each followed by retrieval checks. No fs or
// server imports. The browser gets PublicTheory, which carries no answers.
import type { Difficulty } from "../gamification";
import { toPublicPractice, type Practice, type PublicPractice } from "./practice";
import type { Theory } from "./types";

export const THEORY_CONFIDENCE = ["guess", "unsure", "sure"] as const;
export type TheoryConfidence = (typeof THEORY_CONFIDENCE)[number];
export const isTheoryConfidence = (v: unknown): v is TheoryConfidence => typeof v === "string" && (THEORY_CONFIDENCE as readonly string[]).includes(v);

/** A check's id, for shuffling and React keys. `index` counts across all groups (0-based), the same index /api/theory takes. */
export const theoryCheckId = (lessonExerciseId: string, index: number) => `${lessonExerciseId}#check-${index}`;
export const theoryPretestId = (lessonExerciseId: string) => `${lessonExerciseId}#pretest`;

/** The checks of a theory lesson in one list, in reading order. Index i here is check index i everywhere else. */
export const flatChecks = (t: Theory): Practice[] => t.checks.flat();

/** What the browser may see: the section text and the questions without answers, each with its flattened index. */
export type PublicTheory = {
  sections: string[];
  pretest: PublicPractice | null;
  checks: { index: number; practice: PublicPractice }[][];
  total: number;
};

export function toPublicTheory(t: Theory, lessonExerciseId: string, difficulty: Difficulty): PublicTheory {
  let n = 0;
  return {
    sections: t.sections,
    pretest: t.pretest ? toPublicPractice(t.pretest, lessonExerciseId, difficulty, theoryPretestId(lessonExerciseId)) : null,
    checks: t.checks.map((group) => group.map((q) => { const index = n++; return { index, practice: toPublicPractice(q, lessonExerciseId, difficulty, theoryCheckId(lessonExerciseId, index)) }; })),
    total: n,
  };
}
