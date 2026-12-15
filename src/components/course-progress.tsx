import { Badge, ButtonLink, ProgressBar } from "@/components/ui";
import { lessonPath } from "@/lib/curriculum";
import { unfinishedLesson } from "@/lib/learning";
import Link from "next/link";
import { longCoursePath, longCourseState, type LongCourse } from "@/lib/curriculum/long-courses";
import type { Track } from "@/lib/curriculum/types";
import type { ProgressDoc } from "@/lib/models";

export function courseState(track: Track, progress: Map<string, ProgressDoc>) {
  const done = track.lessons.filter((lesson) => progress.get(lesson.exercise.id)?.status === "passed").length;
  const started = track.lessons.some((lesson) => progress.has(lesson.exercise.id));
  const complete = track.lessons.length > 0 && done === track.lessons.length;
  const next = unfinishedLesson(track, progress) ?? track.lessons[0];
  return { done, started, complete, next, status: complete ? "Completed" : started ? "In progress" : "Not started", action: complete ? "Review course" : started ? "Continue course" : "Start course" };
}

export function CourseProgress({ track, progress = new Map(), signedIn = true }: { track: Track; progress?: Map<string, ProgressDoc>; signedIn?: boolean }) {
  const state = courseState(track, progress);
  return (
    <div className="space-y-4">
      {signedIn && <>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Badge tone={state.complete ? "ok" : state.started ? "accent" : "neutral"}>{state.status}</Badge>
          <span className="text-muted tabular-nums">{state.done} / {track.lessons.length} lessons</span>
        </div>
        <ProgressBar value={state.done / Math.max(1, track.lessons.length)} label={`${track.title} progress`} />
      </>}
      {state.next && <ButtonLink href={lessonPath(track.slug, state.next.slug)} variant={state.started && !state.complete ? "primary" : "secondary"} className="w-full">{state.action}<span aria-hidden="true"> →</span></ButtonLink>}
    </div>
  );
}

/**
 * Combined progress over a long course's required chapters, and the button to its next unfinished lesson.
 * `compact` (catalogue cards) shows progress only once started, with the button beside a link to the chapters.
 */
export function LongCourseProgress({ course, progress = new Map(), signedIn = true, compact = false }: { course: LongCourse; progress?: Map<string, ProgressDoc>; signedIn?: boolean; compact?: boolean }) {
  const state = longCourseState(course, progress);
  const showProgress = signedIn && (!compact || state.started);
  return (
    <div className="space-y-4">
      {showProgress && <>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Badge tone={state.complete ? "ok" : state.started ? "accent" : "neutral"}>{state.status}</Badge>
          <span className="text-muted tabular-nums">{state.done} / {state.total} lessons</span>
        </div>
        <ProgressBar value={state.done / Math.max(1, state.total)} label={`${course.title} progress`} />
      </>}
      {state.next && <>
        <div className={compact ? "flex flex-wrap items-center gap-x-5 gap-y-2" : undefined}>
          <ButtonLink href={lessonPath(state.next.track.slug, state.next.lesson.slug)} variant={state.started && !state.complete ? "primary" : "secondary"} className={compact ? undefined : "w-full"}>
            {state.action}<span aria-hidden="true"> →</span>
          </ButtonLink>
          {compact && <Link href={longCoursePath(course.id)} className="inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-2">See chapters<span className="sr-only"> of {course.title}</span></Link>}
        </div>
        {state.started && !state.complete && <p className="text-sm text-text-2">Next: <span className="font-medium text-text">{state.next.lesson.title}</span> <span className="text-muted">({state.next.track.title})</span></p>}
      </>}
    </div>
  );
}
