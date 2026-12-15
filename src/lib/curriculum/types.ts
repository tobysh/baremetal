import type { Difficulty } from "../gamification";
import type { Practice } from "./practice";
import type { LessonLearning } from "./learning-metadata";

export type Language = "c" | "rust" | "asm" | "go" | "kernel";

/** Display names and the editor's file name per language. */
export const LANGUAGE_LABEL: Record<Language, string> = { c: "C", rust: "Rust", asm: "x86-64 assembly", go: "Go", kernel: "C (bare-metal kernel)" };
export const LANGUAGE_FILE: Record<Language, string> = { c: "main.c", rust: "main.rs", asm: "starter.s", go: "main.go", kernel: "kernel.c" };

/** `set` rewrites the initial value of the named variables in the learner's source (`int minutes = 275;`), so a program that prints hardcoded text fails the case. */
export type StdoutCase = { name: string; stdin?: string; expected: string; set?: Record<string, string> };

export type Exercise = {
  /** Stable id, used as the progress key. Never change once published. */
  id: string;
  language: Language;
  /** Short task statement shown above the editor (markdown). */
  task: string;
  starter: string;
  /** Reference solution. Server-only: used by the curriculum check and never sent to the browser. */
  solution: string;
  /** "stdout": compare program output. "harness": hidden tests call the learner's functions. "theory": no code at all; the lesson is passed by answering its checks (see Lesson.theory), and the runner refuses it. */
  mode: "stdout" | "harness" | "theory";
  /** Bumped (from 1) when a lesson's starter changes shape so that code saved against the old one no longer fits. From `revision:` in the frontmatter. */
  revision?: number;
  cases?: StdoutCase[];
  /** C: code using CHECK(name, cond, fmt, ...) with its own main(). Rust: #[test] functions. asm: C file (tests.c) declaring the learner's functions extern. Go: a bm_test.go file (package main, with its own imports) of TestXxx functions. */
  harness?: string;
  /** C/assembly: a `driver.c` (src/lib/verdict.ts) that replaces `harness`. It calls the learner's functions with fixed and seeded inputs and the runner compares its records with the reference solution's. Server-only, like `solution`. */
  driver?: string;
  hints: string[];
};

export type Lesson = {
  slug: string;
  title: string;
  /** One sentence; doubles as the meta description. */
  summary: string;
  minutes: number;
  difficulty: Difficulty;
  /** "review" lessons consolidate earlier ones: no new concepts, familiar ideas combined in a new setting. "theory" lessons have no code: reading in short sections, each followed by checks (`theory`). */
  kind: "lesson" | "review" | "theory";
  /** Lowercase kebab-case topic tags, from `tags:` in the frontmatter (comma-separated). */
  tags: string[];
  /** Optional authored objectives, prior knowledge and concept mappings; not learner mastery. */
  learning?: LessonLearning;
  /** Lesson body (markdown). */
  body: string;
  exercise: Exercise;
  /** Optional harder variant, unlocked once the lesson is passed. Its exercise id is the lesson's plus "#challenge". */
  challenge?: { brief: string; exercise: Exercise };
  /** Optional tap-and-drag practice from practice.json, with its answers. Server-only: send `toPublicPractice(...)` to the browser. Its id is the lesson's plus "#practice". */
  practice?: Practice;
  /** Optional extra recall questions from quiz.json (an array, same shapes as practice.json). They give XP to nobody and appear only on review cards, where one is picked each time the lesson is due. Server-only. */
  quiz?: Practice[];
  /** Theory lessons only (kind "theory"): the body split at `<!-- check -->` markers, and the checks after each section. Server-only: send `toPublicTheory(...)` to the browser. */
  theory?: Theory;
};

/**
 * A theory lesson: `sections[i]` is followed by `checks[i]` (1-3 questions), and `sections` has one more entry than
 * `checks`, the closing text after the last marker (may be empty). `pretest` is an optional question asked before the
 * reading, which never counts toward passing.
 */
export type Theory = { sections: string[]; pretest?: Practice; checks: Practice[][] };

export type Track = {
  slug: string;
  title: string;
  /** Meta-description-length summary. */
  summary: string;
  description: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  language: Language;
  prerequisite?: string;
  /** Concrete capabilities gained by completing this course. */
  outcomes: string[];
  /** Learning path this course belongs to (see paths.ts) and its position within it. */
  path: string;
  order: number;
  /** True for the courses that form the main route through their path; the rest are electives. */
  core?: boolean;
  lessons: Lesson[];
};

/** What the browser is allowed to see of an exercise. */
export type PublicExercise = Pick<Exercise, "id" | "language" | "task" | "starter" | "mode" | "revision"> & { hintCount: number };

export const toPublicExercise = ({ id, language, task, starter, hints, mode, revision }: Exercise): PublicExercise => ({
  id, language, task, starter, hintCount: hints.length, mode, ...(revision && revision > 1 ? { revision } : {}),
});

/** The revision of an exercise; 1 unless its lesson says otherwise. */
export const revisionOf = (e: { revision?: number }) => e.revision ?? 1;
