import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { LessonSkeleton } from "@/components/skeletons";
import { Markdown } from "@/components/markdown";
import { HelpfulLessons } from "@/components/helpful-lessons";
import { DifficultyBadge } from "@/components/gamification";
import { Badge, ProgressBar, Skeleton } from "@/components/ui";
import { LessonWorkspace } from "@/components/workspace/lesson-workspace";
import { TheoryArticle } from "./theory-article";
import { SealRow } from "@/components/seals";
import { LabNotice, SecurityAckGate } from "@/components/security-lab";
import { isSecurityTrack, securityAckCurrent } from "@/lib/security-lab";
import { CookieSettingsButton } from "@/components/consent";
import { LessonJump } from "@/components/workspace/lesson-jump";
import { LessonLayout } from "@/components/workspace/lesson-layout";
import { LessonBar } from "@/components/workspace/lesson-bar";
import { CodeFallback } from "@/components/workspace/code-fallback";
import { getCurrentUser } from "@/lib/auth";
import { getLesson, getTracks, lessonPath } from "@/lib/curriculum";
import { revisionOf, toPublicExercise } from "@/lib/curriculum/types";
import { toPublicPractice } from "@/lib/curriculum/practice";
import { challengeIdOf, challengeXpFor, practiceIdOf } from "@/lib/gamification";
import { sealsFor } from "@/lib/rewards-context";
import { recommendLearning } from "@/lib/learning";
import { getProgress, getProgressMap, getReviewFor, getTutorThread } from "@/lib/progress";
import { SITE, absoluteUrl } from "@/lib/site";
import { LANGUAGE_LABEL } from "@/lib/curriculum/types";
import type { Helpful } from "@/lib/curriculum/learning-metadata";

export function generateStaticParams() {
  return getTracks().flatMap((t) => t.lessons.map((l) => ({ track: t.slug, lesson: l.slug })));
}

export async function generateMetadata({ params }: PageProps<"/learn/[track]/[lesson]">): Promise<Metadata> {
  const { track: t, lesson: l } = await params;
  const found = getLesson(t, l);
  if (!found) return {};
  const { track, lesson, index } = found;
  const path = lessonPath(track.slug, lesson.slug);
  return {
    title: `${lesson.title} — ${track.title}, lesson ${index + 1}`,
    description: lesson.summary,
    alternates: { canonical: path },
    openGraph: { type: "article", title: `${lesson.title} · ${track.title}`, description: lesson.summary, url: path },
  };
}

export default function LessonPage({ params, searchParams }: PageProps<"/learn/[track]/[lesson]">) {
  // URL data is read inside the boundary so client navigations between lessons
  // can show the skeleton immediately. Generated lesson paths are still fully
  // prerendered at build time.
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <Lesson params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Lesson({ params, searchParams }: { params: PageProps<"/learn/[track]/[lesson]">["params"]; searchParams: PageProps<"/learn/[track]/[lesson]">["searchParams"] }) {
  const { track: t, lesson: l } = await params;
  const found = getLesson(t, l);
  if (!found) notFound();
  const { track, lesson, index, prev, next } = found;
  const path = lessonPath(track.slug, lesson.slug);
  const exercise = toPublicExercise(lesson.exercise);

  return (
    <div className={lesson.theory ? "mx-auto w-full max-w-[120rem] px-4 py-6 sm:px-6 lg:px-8" : "mx-auto w-full max-w-[120rem] px-4 py-6 sm:px-6 lg:flex lg:h-[calc(100dvh-4rem-1px)] lg:flex-col lg:px-8 lg:py-3"}>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "LearningResource",
            name: lesson.title,
            description: lesson.summary,
            url: absoluteUrl(path),
            learningResourceType: lesson.theory ? "Lesson with review questions" : "Lesson with coding exercise",
            educationalLevel: track.level,
            inLanguage: "en",
            timeRequired: `PT${lesson.minutes}M`,
            ...(lesson.tags.length ? { keywords: lesson.tags.join(", ") } : {}),
            isAccessibleForFree: true,
            programmingLanguage: LANGUAGE_LABEL[track.language],
            isPartOf: { "@type": "Course", name: track.title, url: absoluteUrl(`/learn/${track.slug}`) },
            provider: { "@type": "Organization", name: SITE.name, url: SITE.url },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Courses", item: absoluteUrl("/learn") },
              { "@type": "ListItem", position: 2, name: track.title, item: absoluteUrl(`/learn/${track.slug}`) },
              { "@type": "ListItem", position: 3, name: lesson.title, item: absoluteUrl(path) },
            ],
          },
        ]}
      />
      {(() => { const article = (
        <article className="mx-auto min-w-0 max-w-[72ch]">
          <LessonBar
            titleId="lesson-title"
            title={lesson.title}
            position={`${index + 1} / ${track.lessons.length}`}
            prev={prev ? { href: lessonPath(track.slug, prev.slug), title: prev.title } : null}
            next={next ? { href: lessonPath(track.slug, next.slug), title: next.title } : null}
            crumbs={
              <nav aria-label="Breadcrumb">
                <Link href="/learn" className="hover:text-text">Courses</Link>{" / "}
                <Link href={`/learn/${track.slug}`} className="hover:text-text">{track.title}</Link>
              </nav>
            }
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={lesson.difficulty} />
            <Badge>{lesson.minutes} min</Badge>
            {lesson.kind === "review" && <Badge tone="accent">Review</Badge>}
            {lesson.kind === "theory" && <Badge tone="accent">Theory</Badge>}
            {lesson.tags.length > 0 && (
              <ul aria-label="Topics" className="flex flex-wrap gap-x-2 font-mono text-xs text-muted">
                {lesson.tags.map((t) => <li key={t}>#{t}</li>)}
              </ul>
            )}
            <Suspense fallback={null}>
              <LessonSeals exerciseId={exercise.id} hasChallenge={!!lesson.challenge} />
            </Suspense>
          </div>
          <div className="mt-3 max-w-xs"><ProgressBar value={(index + 1) / track.lessons.length} label={`Lesson ${index + 1} of ${track.lessons.length} in ${track.title}`} /></div>
          {isSecurityTrack(track) && <LabNotice />}
          <h1 id="lesson-title" className="display mt-3 text-3xl font-bold">{lesson.title}</h1>
          <p className="mt-2 text-muted">{lesson.summary}</p>
          {lesson.learning?.helpful && (
            <Suspense fallback={<HelpfulLessons items={lesson.learning.helpful} />}>
              <PersonalHelpfulLessons items={lesson.learning.helpful} />
            </Suspense>
          )}
          {lesson.theory ? <TheoryArticle track={track} lesson={lesson} /> : <>
          <Markdown className="mt-6" glossaryTrack={track.slug}>{lesson.body}</Markdown>
          <section aria-labelledby="task" className="mt-10 panel p-5">
            <h2 id="task" className="display-sm text-lg font-bold">
              Your task
            </h2>
            <Markdown className="mt-3" glossaryTrack={track.slug}>{exercise.task}</Markdown>
            <LessonJump target="code" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink hover:brightness-110">
              Start coding →
            </LessonJump>
          </section>
          </>}
          <nav aria-label="Lesson navigation" className="mt-10 flex justify-between gap-4 text-sm">
            {prev ? (
              <Link href={lessonPath(track.slug, prev.slug)} className="text-muted hover:text-text">
                ← {prev.title}
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link href={lessonPath(track.slug, next.slug)} className="text-right text-muted hover:text-text">
                {next.title} →
              </Link>
            ) : (
              <Link href="/learn" className="text-right text-muted hover:text-text">
                Back to all courses →
              </Link>
            )}
          </nav>
          <p className="mt-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-border pt-3 text-xs text-muted">
            <span>© 2026 {SITE.legal.copyrightHolder}</span>
            <span aria-hidden="true">-</span>
            <Link href="/terms" className="hover:text-text">Terms of Service</Link>
            <span aria-hidden="true">-</span>
            <Link href="/privacy" className="hover:text-text">Privacy Notice</Link>
            <span aria-hidden="true">-</span>
            <CookieSettingsButton />
          </p>
        </article>
      );
      return lesson.theory ? article : <LessonLayout reading={article} workspace={
        <div className="min-w-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
          <Suspense fallback={<WorkspaceSkeleton starter={exercise.starter} />}>
            <WorkspaceLoader exerciseId={exercise.id} path={path} trackSlug={track.slug} lessonSlug={lesson.slug} searchParams={searchParams} />
          </Suspense>
        </div>
      } />; })()}
    </div>
  );
}

async function PersonalHelpfulLessons({ items }: { items: Helpful[] }) {
  const user = await getCurrentUser();
  const progress = user ? await getProgressMap(user.id) : null;
  const passed = new Set([...(progress?.values() ?? [])].filter((p) => p.status === "passed").map((p) => p.exerciseId));
  return <HelpfulLessons items={items} passed={passed} />;
}

async function LessonSeals({ exerciseId, hasChallenge }: { exerciseId: string; hasChallenge: boolean }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const progress = await getProgressMap(user.id);
  return <SealRow seals={sealsFor(progress, exerciseId)} hasChallenge={hasChallenge} size={22} />;
}

async function WorkspaceLoader({ exerciseId, path, trackSlug, lessonSlug, searchParams }: { exerciseId: string; path: string; trackSlug: string; lessonSlug: string; searchParams: PageProps<"/learn/[track]/[lesson]">["searchParams"] }) {
  const { lesson } = getLesson(trackSlug, lessonSlug)!;
  const user = await getCurrentUser();
  const wantReview = (await searchParams).review === "1";
  const [progress, thread, challengeProgress, review, practiceProgress] = user
    ? await Promise.all([
        getProgress(user.id, exerciseId),
        getTutorThread(user.id, exerciseId),
        lesson.challenge ? getProgress(user.id, challengeIdOf(exerciseId)) : null,
        getReviewFor(user.id, exerciseId),
        lesson.practice ? getProgress(user.id, practiceIdOf(exerciseId)) : null,
      ])
    : [null, null, null, null, null];
  const tracks = getTracks();
  const track = tracks.find((t) => t.slug === trackSlug)!;
  // Anonymous continuation follows the authored sequence, without claiming saved progress.
  const continuationProgress = user ? await getProgressMap(user.id) : new Map(track.lessons.slice(0, track.lessons.indexOf(lesson)).map((l) => [l.exercise.id, { exerciseId: l.exercise.id, status: "passed", updatedAt: new Date(0) }]));
  const continuation = recommendLearning(tracks, continuationProgress, { track, afterPass: exerciseId });
  const continuationHref = continuation ? lessonPath(continuation.track.slug, continuation.lesson.slug) : "/learn";
  const continuationLabel = continuation ? continuation.track.slug === trackSlug ? "Next lesson →" : `Next course: ${continuation.track.title} →` : "Choose another path →";
  // Code saved against an older revision of the lesson is not offered as the starting point. It is kept as "previous version".
  const stale = !!progress && (progress.rev ?? 1) < revisionOf(lesson.exercise);
  const previousCode = (stale ? progress?.code : progress?.previousCode) || null;
  const needsAck = isSecurityTrack(track) && !securityAckCurrent(user);
  return (
    <>
    {needsAck && <SecurityAckGate signedIn={!!user} loginHref={`/login?next=${encodeURIComponent(path)}`} />}
    <LessonWorkspace
      key={exerciseId}
      lesson={toPublicExercise(lesson.exercise)}
      lessonCode={stale ? null : (progress?.code ?? null)}
      previousCode={previousCode}
      lessonPassed={progress?.status === "passed"}
      initialHints={progress?.hintsUsed ?? 0}
      // The challenge's task and starter are sent only once the lesson is passed: a challenge that extends the finished
      // lesson starts from the lesson's solution, so sending it earlier would publish the answer. /api/run applies the same rule.
      challenge={lesson.challenge ? { exercise: progress?.status === "passed" ? toPublicExercise(lesson.challenge.exercise) : null, code: challengeProgress?.code ?? null, passed: challengeProgress?.status === "passed", xp: challengeXpFor(lesson.difficulty) } : null}
      review={review ? { due: review.dueAt <= new Date(), dueOn: review.dueAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) } : null}
      practice={lesson.practice ? toPublicPractice(lesson.practice, exerciseId, lesson.difficulty) : null}
      practicePassed={practiceProgress?.status === "passed"}
      startInReview={wantReview}
      signedIn={!!user}
      draftOwner={user?.id}
      tutorHistory={(thread?.messages ?? []).map((m) => ({ role: m.role, content: m.content }))}
      nextHref={continuationHref}
      nextLabel={continuationLabel}
      loginHref={`/login?next=${encodeURIComponent(path)}`}
    />
    </>
  );
}

function WorkspaceSkeleton({ starter }: { starter: string }) {
  return (
    <div className="flex flex-col overflow-hidden panel lg:h-full" aria-busy="true" aria-label="Loading the code editor">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Skeleton className="h-4 w-16" />
        <div className="ml-auto flex gap-2">
          <Skeleton className="h-8 w-14" />
          <Skeleton className="h-8 w-14" />
        </div>
      </div>
      <div className="h-[22rem] min-h-0 border-b border-border lg:h-auto lg:flex-[1.3]"><CodeFallback code={starter} /></div>
      <div className="space-y-2 p-4 lg:flex-1">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}
