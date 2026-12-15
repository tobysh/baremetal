import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LongCourseProgress } from "@/components/course-progress";
import { DifficultyBadge } from "@/components/gamification";
import { JsonLd } from "@/components/json-ld";
import { TrackSkeleton } from "@/components/skeletons";
import { Badge, Container, Skeleton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getTracks, lessonPath } from "@/lib/curriculum";
import { getLongCourse, getLongCourses, hoursLabel, levelRange, longCourseLessons, longCourseMinutes, longCoursePath, longCourseState, numberedChapters, requiredChapters, type LongCourse } from "@/lib/curriculum/long-courses";
import { LANGUAGE_LABEL } from "@/lib/curriculum/types";
import type { ProgressDoc } from "@/lib/models";
import { getProgressMap } from "@/lib/progress";
import { SITE, absoluteUrl } from "@/lib/site";

export function generateStaticParams() {
  return getLongCourses().map((c) => ({ course: c.id }));
}

export async function generateMetadata({ params }: PageProps<"/learn/path/[course]">): Promise<Metadata> {
  const course = getLongCourse((await params).course);
  if (!course) return {};
  const chapters = requiredChapters(course).length;
  return {
    title: `${course.title} — free ${chapters}-chapter course`,
    description: course.summary,
    alternates: { canonical: longCoursePath(course.id) },
    openGraph: { title: course.title, description: course.summary, url: longCoursePath(course.id) },
  };
}

export default function LongCoursePage({ params }: PageProps<"/learn/path/[course]">) {
  return (
    <Suspense fallback={<TrackSkeleton />}>
      <LongCourseContent params={params} />
    </Suspense>
  );
}

async function LongCourseContent({ params }: { params: PageProps<"/learn/path/[course]">["params"] }) {
  const course = getLongCourse((await params).course);
  if (!course) notFound();
  const tracks = getTracks();
  const required = requiredChapters(course);
  const lessons = longCourseLessons(course);
  const minutes = longCourseMinutes(course);
  const prereq = course.prerequisite ? tracks.find((t) => t.slug === course.prerequisite) : undefined;
  const languages = [...new Set(required.map((c) => LANGUAGE_LABEL[c.track.language]))];

  return (
    <Container className="py-8 sm:py-12">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Course",
            name: course.title,
            description: course.summary,
            url: absoluteUrl(longCoursePath(course.id)),
            inLanguage: "en",
            educationalLevel: levelRange(required.map((c) => c.track)),
            teaches: course.outcomes,
            provider: { "@type": "Organization", name: SITE.name, sameAs: SITE.url },
            isAccessibleForFree: true,
            offers: { "@type": "Offer", category: "Free", price: 0, priceCurrency: "GBP" },
            hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: `PT${minutes}M` },
            hasPart: required.map((c) => ({ "@type": "Course", name: c.track.title, description: c.track.summary, url: absoluteUrl(`/learn/${c.track.slug}`) })),
            ...(prereq ? { coursePrerequisites: prereq.title } : {}),
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Courses", item: absoluteUrl("/learn") },
              { "@type": "ListItem", position: 2, name: course.title, item: absoluteUrl(longCoursePath(course.id)) },
            ],
          },
        ]}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/learn" className="hover:text-text">Courses</Link> / <span aria-current="page">{course.title}</span>
      </nav>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
        <div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="accent">Recommended course</Badge>
            <Badge>{levelRange(required.map((c) => c.track))}</Badge>
            <Badge>{languages.join(", ")}</Badge>
            <Badge>{required.length} chapters</Badge>
            <Badge>{lessons.length} lessons</Badge>
          </div>
          <h1 className="display mt-4 text-3xl font-bold sm:text-4xl">{course.title}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{course.description}</p>
          <section className="mt-6" aria-labelledby="outcomes-h">
            <h2 id="outcomes-h" className="display-sm text-lg font-semibold">What you will be able to do</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-text-2">{course.outcomes.map((o) => <li key={o}>{o}</li>)}</ul>
          </section>
          {prereq && (
            <p className="mt-4 text-sm text-muted">
              Recommended preparation: <Link className="text-accent underline underline-offset-2" href={`/learn/${prereq.slug}`}>{prereq.title}</Link>. Prerequisites are advice: start here if you already know those ideas.
            </p>
          )}
          <div className="mt-8 border-y border-line py-6 lg:hidden">
            <Suspense fallback={<Skeleton className="h-24" />}>
              <CourseAction id={course.id} />
            </Suspense>
          </div>
          <div className="display-sm mt-12 flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold">Chapters</h2>
            <span className="text-sm text-muted">{required.length} chapters, about {hoursLabel(minutes)} h</span>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted">Each chapter is also a course of its own, so your progress counts in both places.</p>
          <Suspense fallback={<Chapters course={course} />}>
            <ChaptersWithProgress id={course.id} />
          </Suspense>
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-24 border-t border-line pt-6">
            <h2 className="display-sm text-lg font-bold">One course, start to finish.</h2>
            <p className="mb-6 mt-2 text-sm text-muted">About {hoursLabel(minutes)} hours of hands-on practice across {required.length} chapters, at your own pace.</p>
            <Suspense fallback={<Skeleton className="h-24" />}>
              <CourseAction id={course.id} />
            </Suspense>
            <div className="mt-6 space-y-3 border-t border-border pt-5 text-sm text-muted"><p>✓ Real code in your browser</p><p>✓ Instant test feedback</p><p>✓ A tutor to help you think it through</p></div>
          </div>
        </aside>
      </div>
    </Container>
  );
}

function Chapters({ course, progress }: { course: LongCourse; progress?: Map<string, ProgressDoc> }) {
  const state = progress ? longCourseState(course, progress) : undefined;
  const upNext = state?.started && !state.complete ? state.next.lesson.exercise.id : undefined;
  const firstRequired = course.chapters.find((c) => !c.optional)?.track.slug;
  const openSlug = upNext ? state!.next.track.slug : firstRequired;
  return (
    <ol className="mt-4 divide-y divide-line border-y border-line">
      {numberedChapters(course).map(({ track, optional, part }, i) => {
        // A prerequisite that isn't an earlier chapter (or the course's own preparation) is shown as advice on the chapter.
        const before = course.chapters.slice(0, i).map((c) => c.track.slug);
        const outside = track.prerequisite && !before.includes(track.prerequisite) && track.prerequisite !== course.prerequisite ? getTracks().find((t) => t.slug === track.prerequisite) : undefined;
        const done = progress ? track.lessons.filter((l) => progress.get(l.exercise.id)?.status === "passed").length : 0;
        const mins = track.lessons.reduce((m, l) => m + l.minutes, 0);
        return (
          <li key={track.slug} className="py-8" data-chapter={track.slug}>
            <p className="text-sm font-semibold text-accent">{optional ? "Before you start (optional)" : `Chapter ${part}`}</p>
            <h3 className="mt-1 text-lg font-semibold"><Link href={`/learn/${track.slug}`} className="hover:text-accent">{track.title}</Link></h3>
            {optional && <p className="mt-1 text-sm text-text-2">Only if you have never programmed. It teaches the basics in C; skip it if you can already write a small program with variables, functions and loops.</p>}
            <p className="mt-1 text-muted">{track.summary}</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <span>{LANGUAGE_LABEL[track.language]}</span><span aria-hidden="true">·</span><span>{track.level}</span><span aria-hidden="true">·</span>
              <span>{track.lessons.length} lessons, about {hoursLabel(mins)} h</span>
              {progress && <><span aria-hidden="true">·</span><span className="tabular-nums">{done} / {track.lessons.length} done</span></>}
            </p>
            {outside && <p className="mt-2 text-sm text-muted">Best after <Link className="text-accent underline underline-offset-2" href={`/learn/${outside.slug}`}>{outside.title}</Link>.</p>}
            <details open={track.slug === openSlug} className="group mt-3">
              <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text-2 hover:text-text">
                <span className="group-open:hidden">Show the {track.lessons.length} lessons</span>
                <span className="hidden group-open:inline">Hide lessons</span>
              </summary>
              <ol className="mt-2 divide-y divide-line border-y border-line">
                {track.lessons.map((l, i) => {
                  const passed = progress?.get(l.exercise.id)?.status === "passed";
                  const next = l.exercise.id === upNext;
                  return (
                    <li key={l.slug}>
                      <Link href={lessonPath(track.slug, l.slug)} aria-current={next ? "step" : undefined} className={`-mx-3 flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-surface-2${next ? " bg-accent-soft" : ""}`}>
                        <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs ${passed ? "border-transparent bg-ok-soft text-ok" : "border-border text-muted"}`}>{passed ? "✓" : i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{l.title}</span>
                          {passed && <span className="ml-2 text-xs font-medium text-ok">Completed</span>}
                          {next && <span className="ml-2 text-xs font-medium text-accent">Up next</span>}
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <DifficultyBadge difficulty={l.difficulty} />
                          <span className="hidden w-14 text-right text-xs text-muted sm:inline">{l.minutes} min</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

async function ChaptersWithProgress({ id }: { id: string }) {
  const course = getLongCourse(id)!;
  const user = await getCurrentUser();
  if (!user) return <Chapters course={course} />;
  return <Chapters course={course} progress={await getProgressMap(user.id)} />;
}

async function CourseAction({ id }: { id: string }) {
  const course = getLongCourse(id)!;
  const user = await getCurrentUser();
  const progress = user ? await getProgressMap(user.id) : new Map();
  return <><LongCourseProgress course={course} progress={progress} signedIn={!!user} />{!user && <p className="mt-3 text-xs text-muted">Free. Sign in to save progress and use the AI tutor.</p>}</>;
}
