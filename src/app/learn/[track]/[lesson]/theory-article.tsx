import { Suspense } from "react";
import { Markdown } from "@/components/markdown";
import { TheoryCheck } from "@/components/theory/theory-check";
import { TheoryHydrate, TheoryProgress, TheoryProvider } from "@/components/theory/theory-context";
import { getCurrentUser } from "@/lib/auth";
import { getTracks, lessonPath, toPublicTheory } from "@/lib/curriculum";
import type { Lesson, Track } from "@/lib/curriculum/types";
import { recommendLearning } from "@/lib/learning";
import { getProgress, getProgressMap } from "@/lib/progress";

/**
 * The body of a theory lesson: the pretest, then each section followed by its checks, then the progress panel. The
 * text and questions are static; the learner's saved answers load inside Suspense.
 */
export function TheoryArticle({ track, lesson }: { track: Track; lesson: Lesson }) {
  const t = toPublicTheory(lesson.theory!, lesson.exercise.id, lesson.difficulty);
  const path = lessonPath(track.slug, lesson.slug);
  const language = track.language;
  return (
    <TheoryProvider exerciseId={lesson.exercise.id} total={t.total} loginHref={`/login?next=${encodeURIComponent(path)}`}>
      <p className="mt-4 text-sm text-muted">
        A theory lesson: no code, just short sections, each followed by a few questions. Answer every check to finish. The questions come back later as review cards.
      </p>
      {t.pretest && <TheoryCheck index="pretest" practice={t.pretest} language={language} />}
      {t.sections.map((section, i) => (
        <div key={i}>
          {section && <Markdown className="mt-6" glossaryTrack={track.slug}>{section}</Markdown>}
          {t.checks[i]?.map((c) => <TheoryCheck key={c.index} index={c.index} practice={c.practice} language={language} number={c.index + 1} of={t.total} />)}
        </div>
      ))}
      <Suspense fallback={<TheoryProgress nextHref="/learn" nextLabel="Back to all courses →" pending />}>
        <TheoryState track={track} lesson={lesson} />
      </Suspense>
    </TheoryProvider>
  );
}

async function TheoryState({ track, lesson }: { track: Track; lesson: Lesson }) {
  const user = await getCurrentUser();
  const exerciseId = lesson.exercise.id;
  const progress = user ? await getProgress(user.id, exerciseId) : null;
  const tracks = getTracks();
  const continuationProgress = user ? await getProgressMap(user.id) : new Map(track.lessons.slice(0, track.lessons.indexOf(lesson)).map((l) => [l.exercise.id, { exerciseId: l.exercise.id, status: "passed", updatedAt: new Date(0) }]));
  const continuation = recommendLearning(tracks, continuationProgress, { track, afterPass: exerciseId });
  const nextHref = continuation ? lessonPath(continuation.track.slug, continuation.lesson.slug) : "/learn";
  const nextLabel = continuation ? continuation.track.slug === track.slug ? "Next lesson →" : `Next course: ${continuation.track.title} →` : "Choose another path →";
  return (
    <>
      <TheoryHydrate solved={progress?.theorySolved ?? []} passed={progress?.status === "passed"} signedIn={!!user} />
      <TheoryProgress nextHref={nextHref} nextLabel={nextLabel} />
    </>
  );
}
