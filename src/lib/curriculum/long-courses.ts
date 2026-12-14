// Recommended long courses: one per learning path, composed in content/paths.json from that path's core tracks.
// A long course owns no lessons of its own. Its chapters are existing tracks, so lesson ids, lesson URLs and
// progress documents are exactly those of the tracks. Server-only (reads content/ from disk).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { getTracks } from "./index";
import { PATHS } from "./paths";
import type { Lesson, Track } from "./types";

const FILE = path.join(process.cwd(), "content", "paths.json");

/** The route segment that holds long-course pages (`/learn/path/<id>`). No track may use it as its slug. */
export const LONG_COURSE_SEGMENT = "path";
export const longCoursePath = (id: string) => `/learn/${LONG_COURSE_SEGMENT}/${id}`;

export type LongCourseChapter = {
  track: Track;
  /** Offered for learners who need it (Programming from Zero ahead of Rust or Go); left out of totals and progress. */
  optional: boolean;
};

export type LongCourse = {
  id: string;
  /** Learning path id from paths.ts. */
  path: string;
  title: string;
  summary: string;
  description: string;
  outcomes: string[];
  /** A track recommended before starting (advice, never a lock), when the first chapter isn't the place to begin. */
  prerequisite?: string;
  chapters: LongCourseChapter[];
};

type Spec = { id: string; path: string; title: string; summary: string; description: string; outcomes: string[]; prerequisite?: string; chapters: { track: string; optional?: boolean }[] };

const str = (v: unknown) => typeof v === "string" && v.trim().length > 0;

function readSpecs(): Spec[] {
  if (!existsSync(FILE)) return [];
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(FILE, "utf8")); }
  catch (e) { throw new Error(`content/paths.json is not valid JSON: ${(e as Error).message}`); }
  const courses = (raw as { courses?: unknown })?.courses;
  if (!Array.isArray(courses)) throw new Error("content/paths.json needs a \"courses\" array");
  return courses.map((c, i) => {
    const where = `content/paths.json courses[${i}]`;
    if (!c || typeof c !== "object") throw new Error(`${where} must be an object`);
    const s = c as Spec;
    for (const key of ["id", "path", "title", "summary", "description"] as const) if (!str(s[key])) throw new Error(`${where} needs "${key}"`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) throw new Error(`${where}: id "${s.id}" must be lowercase kebab-case`);
    if (!Array.isArray(s.outcomes) || !s.outcomes.length || !s.outcomes.every(str)) throw new Error(`${where} needs authored outcomes`);
    if (s.prerequisite !== undefined && !str(s.prerequisite)) throw new Error(`${where}: prerequisite must be a track slug`);
    if (!Array.isArray(s.chapters) || !s.chapters.length) throw new Error(`${where} needs chapters`);
    for (const ch of s.chapters) {
      if (!ch || !str(ch.track)) throw new Error(`${where}: every chapter needs "track"`);
      if (ch.optional !== undefined && typeof ch.optional !== "boolean") throw new Error(`${where}: chapter ${ch.track}: optional must be true or false`);
    }
    return s;
  });
}

/** A chapter that isn't in the loaded tracks is skipped only when its track exists on disk (a draft); a typo is an error. */
const onDisk = (slug: string) => existsSync(path.join(process.cwd(), "content", slug, "track.json"));

function resolve(tracks: Track[], specs: Spec[]): LongCourse[] {
  const bySlug = new Map(tracks.map((t) => [t.slug, t]));
  const pathIds = new Set<string>(PATHS.map((p) => p.id));
  const ids = new Set<string>();
  const owner = new Map<string, string>();
  const courses = specs.map((s): LongCourse => {
    if (ids.has(s.id)) throw new Error(`content/paths.json: course id "${s.id}" is used twice`);
    ids.add(s.id);
    if (!pathIds.has(s.path)) throw new Error(`content/paths.json ${s.id}: unknown path "${s.path}"`);
    if (s.prerequisite && !bySlug.has(s.prerequisite) && !onDisk(s.prerequisite)) throw new Error(`content/paths.json ${s.id}: unknown prerequisite track "${s.prerequisite}"`);
    const chapters: LongCourseChapter[] = [];
    for (const ch of s.chapters) {
      const track = bySlug.get(ch.track);
      if (!track) {
        if (onDisk(ch.track)) continue;
        throw new Error(`content/paths.json ${s.id}: unknown track "${ch.track}"`);
      }
      if (chapters.some((c) => c.track.slug === track.slug)) throw new Error(`content/paths.json ${s.id}: ${track.slug} is listed twice`);
      if (!track.core) throw new Error(`content/paths.json ${s.id}: ${track.slug} is not a core track; only "core": true tracks can be chapters`);
      const earlier = chapters.filter((c) => c.track.path === track.path).at(-1);
      if (earlier && earlier.track.order > track.order) throw new Error(`content/paths.json ${s.id}: ${track.slug} must come before ${earlier.track.slug} (path order)`);
      if (!ch.optional) {
        if (owner.has(track.slug)) throw new Error(`content/paths.json: ${track.slug} is a required chapter of both ${owner.get(track.slug)} and ${s.id}`);
        owner.set(track.slug, s.id);
      }
      chapters.push({ track, optional: ch.optional === true });
    }
    return { id: s.id, path: s.path, title: s.title, summary: s.summary, description: s.description, outcomes: s.outcomes, ...(s.prerequisite ? { prerequisite: s.prerequisite } : {}), chapters };
  });
  for (const t of tracks) {
    if (t.slug === LONG_COURSE_SEGMENT) throw new Error(`Track slug "${t.slug}" is reserved for /learn/${LONG_COURSE_SEGMENT}/<course>`);
    if (specs.length && t.core && !owner.has(t.slug)) throw new Error(`${t.slug} is a core track but no course in content/paths.json lists it as a required chapter`);
  }
  return courses.filter((c) => c.chapters.some((ch) => !ch.optional));
}

const cache = new WeakMap<Track[], LongCourse[]>();
/** The long courses, in file order. Cached per loaded track list, so dev edits to content/ show up with the tracks. */
export function getLongCourses(tracks: Track[] = getTracks()): LongCourse[] {
  let courses = cache.get(tracks);
  if (!courses) {
    courses = resolve(tracks, readSpecs());
    cache.set(tracks, courses);
  }
  return courses;
}

export function getLongCourse(id: string, tracks?: Track[]) {
  return getLongCourses(tracks).find((c) => c.id === id);
}

export const requiredChapters = (course: LongCourse) => course.chapters.filter((c) => !c.optional);

/** Chapters with their display number (required chapters count from 1; optional ones have none). */
export const numberedChapters = (course: LongCourse) =>
  course.chapters.map((c, i) => ({ ...c, part: c.optional ? undefined : course.chapters.slice(0, i + 1).filter((x) => !x.optional).length }));

/**
 * The long course a track is a required chapter of. `part` and `of` count required chapters only (an optional chapter
 * is shown as "before you start"); `index` is the position in `course.chapters`.
 */
export function longCourseOf(trackSlug: string, tracks?: Track[]) {
  for (const course of getLongCourses(tracks)) {
    const index = course.chapters.findIndex((c) => !c.optional && c.track.slug === trackSlug);
    if (index >= 0) {
      const required = requiredChapters(course);
      return { course, index, part: required.findIndex((c) => c.track.slug === trackSlug) + 1, of: required.length };
    }
  }
  return undefined;
}

/** Long courses that offer a track as an optional chapter (Programming from Zero ahead of Rust and Go). */
export const optionalIn = (trackSlug: string, tracks?: Track[]) => getLongCourses(tracks).filter((c) => c.chapters.some((ch) => ch.optional && ch.track.slug === trackSlug));
export const longCourseLessons = (course: LongCourse) => requiredChapters(course).flatMap((c) => c.track.lessons.map((lesson) => ({ track: c.track, lesson })));
export const longCourseMinutes = (course: LongCourse) => longCourseLessons(course).reduce((m, { lesson }) => m + lesson.minutes, 0);
/** Hours rounded to the half hour, as shown on course pages. */
export const hoursLabel = (minutes: number) => `${Math.round(minutes / 30) / 2}`;

const LEVELS: Track["level"][] = ["Beginner", "Intermediate", "Advanced"];
/** "Beginner to Advanced", or a single level when every chapter shares it. */
export function levelRange(tracks: Track[]) {
  const idx = tracks.map((t) => LEVELS.indexOf(t.level));
  const lo = LEVELS[Math.min(...idx)], hi = LEVELS[Math.max(...idx)];
  return lo === hi ? lo : `${lo} to ${hi}`;
}

type ProgressLike = ReadonlyMap<string, { status: string }>;

/**
 * Combined progress over the required chapters. The next lesson is the first unfinished one in chapter order, except
 * that a learner who has begun an optional chapter and nothing else is sent back to it.
 */
export function longCourseState(course: LongCourse, progress: ProgressLike) {
  const lessons = longCourseLessons(course);
  const passed = (l: Lesson) => progress.get(l.exercise.id)?.status === "passed";
  const done = lessons.filter(({ lesson }) => passed(lesson)).length;
  const startedRequired = lessons.some(({ lesson }) => progress.has(lesson.exercise.id));
  const optionalUnderWay = course.chapters.find((c) => c.optional && c.track.lessons.some((l) => progress.has(l.exercise.id)) && !c.track.lessons.every(passed));
  const complete = lessons.length > 0 && done === lessons.length;
  let next: { track: Track; lesson: Lesson } | undefined;
  if (!startedRequired && optionalUnderWay) next = { track: optionalUnderWay.track, lesson: optionalUnderWay.track.lessons.find((l) => !passed(l))! };
  else next = lessons.find(({ lesson }) => !passed(lesson));
  const started = startedRequired || !!optionalUnderWay;
  return {
    done,
    total: lessons.length,
    started,
    complete,
    /** Where "Continue" goes; the first lesson again once everything is passed. */
    next: next ?? lessons[0],
    action: complete ? "Review course" : started ? "Continue" : "Start course",
    status: complete ? "Completed" : started ? "In progress" : "Not started",
  };
}
