import { longCourseOf } from "./curriculum/long-courses";
import type { Lesson, Track } from "./curriculum/types";

export type LearningProgress = { exerciseId: string; status: string; updatedAt: Date };
export type Recommendation = { track: Track; lesson: Lesson; /** One line on why this was picked. */ reason?: string };

/** Where a learner with no progress yet should begin, from what they said about their experience when they signed up. */
const EXPERIENCE_START: Record<string, { slug: string; reason: string }> = {
  none: { slug: "first-steps", reason: "You said you have never written code, so this starts from zero." },
  some: { slug: "first-steps", reason: "You said you have done a little coding. This fills in the basics C builds on." },
  other_lang: { slug: "c-data", reason: "You said you know another language, so you can skip the basics and start with C's arrays, strings and structs." },
  experienced: { slug: "c-memory", reason: "You said you are an experienced developer, so you can start straight at pointers and memory." },
};

export function unfinishedLesson(track: Track, progress: ReadonlyMap<string, LearningProgress>) {
  return track.lessons.find((lesson) => progress.get(lesson.exercise.id)?.status !== "passed");
}

export function courseComplete(track: Track, progress: ReadonlyMap<string, LearningProgress>) {
  return track.lessons.length > 0 && !unfinishedLesson(track, progress);
}

/**
 * A required chapter of a long course (content/paths.json) is followed by the next unfinished chapter of that course.
 * Otherwise, and after a long course's last chapter, the next course in the same path whose prerequisite is done.
 * Prerequisites are advice, never access restrictions. Catalogue order breaks ties.
 */
export function nextCourse(tracks: Track[], current: Track, progress: ReadonlyMap<string, LearningProgress>) {
  const owner = longCourseOf(current.slug, tracks);
  if (owner) {
    const later = owner.course.chapters.slice(owner.index + 1).find((c) => !c.optional && c.track.lessons.length && !courseComplete(c.track, progress));
    if (later) return later.track;
  }
  const path = current.slug === "first-steps" ? "c" : current.path;
  const bySlug = new Map(tracks.map((track) => [track.slug, track]));
  return tracks.find((track) => {
    if (track.slug === current.slug || track.path !== path || courseComplete(track, progress) || !track.lessons.length) return false;
    if (current.path === path && tracks.indexOf(track) <= tracks.indexOf(current)) return false;
    if (!track.prerequisite || track.prerequisite === current.slug) return true;
    const prerequisite = bySlug.get(track.prerequisite);
    return !!prerequisite && courseComplete(prerequisite, progress);
  });
}

/** An explicit course context is used by catalogue actions and completion banners. */
export function recommendLearning(tracks: Track[], progress: ReadonlyMap<string, LearningProgress>, context?: { track: Track; afterPass?: string }, options?: { experience?: string }): Recommendation | null {
  let effective = progress;
  if (context?.afterPass) {
    effective = new Map(progress);
    (effective as Map<string, LearningProgress>).set(context.afterPass, { exerciseId: context.afterPass, status: "passed", updatedAt: new Date(0) });
  }
  const lessons = tracks.flatMap((track) => track.lessons.map((lesson) => ({ track, lesson })));
  const recent = lessons.filter(({ lesson }) => effective.has(lesson.exercise.id))
    .sort((a, b) => +effective.get(b.lesson.exercise.id)!.updatedAt - +effective.get(a.lesson.exercise.id)!.updatedAt)[0];
  if (!context && !recent && options?.experience) {
    const start = EXPERIENCE_START[options.experience];
    const track = start && tracks.find((t) => t.slug === start.slug && t.lessons.length);
    if (track) return { track, lesson: track.lessons[0], reason: start.reason };
  }
  const current = context?.track ?? recent?.track ?? tracks.find((track) => track.slug === "first-steps") ?? tracks[0];
  if (!current) return null;
  if (!context && recent && effective.get(recent.lesson.exercise.id)?.status !== "passed") return { ...recent, reason: "You left this one unfinished. Pick up where you stopped." };
  const lesson = unfinishedLesson(current, effective);
  if (lesson) return { track: current, lesson, reason: recent ? `Next in ${current.title}, the course you are working through.` : undefined };
  const next = nextCourse(tracks, current, effective);
  const nextLesson = next && unfinishedLesson(next, effective);
  return next && nextLesson ? { track: next, lesson: nextLesson, reason: `You finished ${current.title}. This is the next course on the path.` } : null;
}

export function validateLearningPaths(tracks: Track[]) {
  const bySlug = new Map(tracks.map((track) => [track.slug, track]));
  const positions = new Map<string, string>();
  for (const track of tracks) {
    const key = `${track.path}:${track.order}`;
    if (positions.has(key)) throw new Error(`${track.slug}: order ${track.order} in path "${track.path}" is already used by ${positions.get(key)}; orders must be unique within a path`);
    positions.set(key, track.slug);
    const prerequisite = track.prerequisite ? bySlug.get(track.prerequisite) : undefined;
    if (prerequisite && prerequisite.path === track.path && prerequisite.order >= track.order) throw new Error(`${track.slug}: its prerequisite ${prerequisite.slug} must come earlier in path "${track.path}" (order ${prerequisite.order} is not below ${track.order})`);
  }
  for (const track of tracks) {
    if (!Array.isArray(track.outcomes) || !track.outcomes.length || track.outcomes.some((value) => typeof value !== "string" || !value.trim())) throw new Error(`${track.slug}: needs authored course outcomes`);
    const seen = new Set<string>();
    let current: Track | undefined = track;
    while (current) {
      if (seen.has(current.slug)) throw new Error(`${track.slug}: prerequisite cycle at ${current.slug}`);
      seen.add(current.slug);
      if (current.prerequisite && !bySlug.has(current.prerequisite)) throw new Error(`${current.slug}: missing prerequisite ${current.prerequisite}`);
      current = current.prerequisite ? bySlug.get(current.prerequisite) : undefined;
    }
  }
}
