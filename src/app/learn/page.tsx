import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, cache } from "react";
import { CourseProgress, LongCourseProgress } from "@/components/course-progress";
import { JsonLd } from "@/components/json-ld";
import { Container, ProgressBar, Skeleton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getTracks } from "@/lib/curriculum";
import { recommendLearning } from "@/lib/learning";
import { PATHS, groupByPath } from "@/lib/curriculum/paths";
import { getLongCourse, getLongCourses, hoursLabel, levelRange, longCourseLessons, longCourseMinutes, longCourseOf, longCoursePath, numberedChapters, requiredChapters, type LongCourse } from "@/lib/curriculum/long-courses";
import { getProgressMap } from "@/lib/progress";
import { SITE, absoluteUrl } from "@/lib/site";
import { LANGUAGE_LABEL, type Track } from "@/lib/curriculum/types";
import { TYPE_FILTERS, TYPE_LABEL, parseTypeFilter, trackTypeCounts, typeCounts, type LessonType } from "@/lib/curriculum/lesson-types";

export const metadata: Metadata = {
  title: "Courses: C, Rust, Go and assembly from beginner to kernel",
  description:
    "Five recommended long courses in C, Rust, Go, assembly and security, from your first program to a kernel, plus specialist courses. Every lesson has an exercise.",
  alternates: { canonical: "/learn" },
};

const LANG_FILTERS = [
  { id: "c", label: "C" }, { id: "rust", label: "Rust" }, { id: "go", label: "Go" },
  { id: "asm", label: "Assembly" }, { id: "kernel", label: "Kernel" }, { id: "security", label: "Security" },
] as const;
const LEVEL_FILTERS = ["Beginner", "Intermediate", "Advanced"] as const;

const matchesLang = (t: Track, lang: string) => (lang === "security" ? t.path === "security" : t.path !== "security" && t.language === lang);

type SearchParams = PageProps<"/learn">["searchParams"];
type Params = Awaited<SearchParams>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

/**
 * `?view=` picks the tab: the recommended long courses (default), the specialist (non-core) courses, or every course.
 * Old filter links (`?lang=` etc. without a view) open the full list they used to show.
 */
type View = "recommended" | "specialist" | "all";
function parseView(params: Params): View {
  const v = one(params.view);
  if (v === "specialist" || v === "all") return v;
  return one(params.lang) || one(params.level) || one(params.type) ? "all" : "recommended";
}
const specialistPool = (tracks: Track[]) => tracks.filter((t) => !t.core);

export default async function LearnPage({ searchParams }: PageProps<"/learn">) {
  const tracks = getTracks();
  const courses = getLongCourses(tracks);
  const groups = groupByPath(tracks);
  const counts = typeCounts(tracks);
  const specialist = specialistPool(tracks);
  const tabCounts = { recommended: courses.length, specialist: specialist.length, all: tracks.length };
  return (
    <Container className="py-8 sm:py-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: [
            ...courses.map((c) => ({ url: absoluteUrl(longCoursePath(c.id)), name: c.title })),
            ...tracks.map((t) => ({ url: absoluteUrl(`/learn/${t.slug}`), name: t.title })),
          ].map((item, i) => ({ "@type": "ListItem", position: i + 1, ...item })),
        }}
      />
      <Suspense fallback={null}>
        <Welcome searchParams={searchParams} />
      </Suspense>
      <h1 className="display text-3xl font-bold sm:text-4xl">Courses</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">Pick one recommended course and work through it chapter by chapter. Specialist courses go deeper into a single topic once you have the basics.</p>
      {/* Everything is rendered; the tab (?view=) only decides what CSS hides, so the page stays cacheable and works without JavaScript. */}
      <style>{`[data-panel="catalogue"]{display:none}`}</style>
      <Suspense fallback={<ViewTabs view="recommended" counts={tabCounts} />}>
        <ViewTabsFromParams searchParams={searchParams} counts={tabCounts} />
      </Suspense>

      <div data-panel="recommended">
        <Suspense fallback={<Skeleton className="mt-8 h-40 w-full" />}><RecommendedLearning /></Suspense>
        <h2 className="display-sm mt-10 text-2xl font-bold">Recommended courses</h2>
        <p className="mt-1 max-w-2xl text-muted">Each one is a complete route through a language or topic, built from our core courses in order. Progress is shared: a lesson you pass counts in the long course and in its chapter.</p>
        <ol className="mt-6 grid gap-4 lg:grid-cols-2">
          {courses.map((c, i) => <LongCourseCard key={c.id} course={c} featured={i === 0} tracks={tracks} />)}
        </ol>
        <p className="mt-8 text-muted">
          Want to go deeper into one topic, such as networking, allocators, databases or malware analysis?{" "}
          <Link href="/learn?view=specialist" className="text-accent underline underline-offset-2">Browse the {specialist.length} specialist courses</Link>.
        </p>
      </div>

      <div data-panel="catalogue">
        <h2 data-only="specialist" className="display-sm mt-8 text-2xl font-bold">Specialist courses</h2>
        <p data-only="specialist" className="mt-1 max-w-2xl text-muted">Narrower courses that go deep into one topic. Each says what to take first; that is advice, never a lock.</p>
        <h2 data-only="all" className="display-sm mt-8 text-2xl font-bold">All courses</h2>
        <p data-only="all" className="mt-1 max-w-2xl text-muted">Every course, grouped by path. Core courses are the chapters of the recommended long courses; the rest are specialist. Prerequisites are advice, never locks.</p>
        <Suspense fallback={<CourseFilterBar view="all" lang={null} level={null} type={null} counts={counts} pool={tracks} />}><CourseFilters searchParams={searchParams} tracks={tracks} counts={counts} /></Suspense>
        <nav aria-label="Learning paths" className="mt-4">
          <ul className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]">
            {groups.map((g) => {
              const spec = g.tracks.filter((t) => !t.core).length;
              return (
                <li key={g.id} data-path-link={g.id}>
                  <a href={`#path-${g.id}`} className="flex h-full flex-col rounded-xl border border-border bg-surface p-4 hover:border-accent">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold">{g.title}</span>
                      <span data-only="all" className="text-sm text-muted tabular-nums">{g.tracks.length} {g.tracks.length === 1 ? "course" : "courses"}</span>
                      <span data-only="specialist" className="text-sm text-muted tabular-nums">{spec} {spec === 1 ? "course" : "courses"}</span>
                    </span>
                    <span className="mt-1 text-sm text-muted">{g.blurb}</span>
                    <span aria-hidden="true" className="mt-2 text-sm text-accent">View courses →</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
        {groups.map((g) => (
          <section key={g.id} id={`path-${g.id}`} aria-labelledby={`h-${g.id}`} className="mt-12 scroll-mt-20">
            <h3 id={`h-${g.id}`} className="display-sm text-2xl font-bold">{g.title}</h3>
            <p className="mt-1 text-muted">{g.blurb}</p>
            <ol className="mt-4 divide-y divide-border border-y border-border">
              {g.tracks.map((t) => <CatalogueRow key={t.slug} track={t} tracks={tracks} />)}
            </ol>
          </section>
        ))}
      </div>
    </Container>
  );
}

function LongCourseCard({ course, featured, tracks }: { course: LongCourse; featured: boolean; tracks: Track[] }) {
  const required = requiredChapters(course);
  const lessons = longCourseLessons(course).length;
  const prereq = course.prerequisite ? tracks.find((t) => t.slug === course.prerequisite) : undefined;
  const pathTitle = PATHS.find((p) => p.id === course.path)?.title ?? course.path;
  return (
    <li data-long-course={course.id} className={`panel flex flex-col p-5 sm:p-6${featured ? " lg:col-span-2" : ""}`}>
      <p className="text-sm font-semibold text-accent">{featured ? "Start here if you are new" : pathTitle}</p>
      <h3 className="display mt-1 text-2xl font-bold"><Link href={longCoursePath(course.id)} className="hover:text-accent">{course.title}</Link></h3>
      <p className="mt-2 max-w-3xl text-text-2">{course.summary}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span>{levelRange(required.map((c) => c.track))}</span><span aria-hidden="true">·</span>
        <span>{required.length} chapters</span><span aria-hidden="true">·</span>
        <span>{lessons} lessons, about {hoursLabel(longCourseMinutes(course))} h</span>
      </p>
      {prereq && <p className="mt-1 text-sm text-muted">Best after <Link href={`/learn/${prereq.slug}`} className="text-accent underline underline-offset-2">{prereq.title}</Link>.</p>}
      <ol aria-label={`${course.title} chapters`} className={`mt-4 space-y-1.5 text-sm${featured ? " sm:columns-2 sm:gap-8" : ""}`}>
        {numberedChapters(course).map(({ track, optional, part }) => {
          return (
            <li key={track.slug} className="flex break-inside-avoid items-baseline gap-2">
              <span className="w-5 shrink-0 font-mono text-xs text-muted">{part ?? "0"}</span>
              <span className="min-w-0">
                <Link href={`/learn/${track.slug}`} className="text-text-2 hover:text-accent">{track.title}</Link>
                <span className="text-muted"> · {optional ? "optional, if you have never programmed" : `${track.lessons.length} lessons`}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-auto grid gap-3 pt-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Suspense fallback={<Skeleton className="h-11 w-full" />}><LongCourseCardProgress id={course.id} /></Suspense>
        <Link href={longCoursePath(course.id)} className="inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-2">See all chapters<span className="sr-only"> of {course.title}</span></Link>
      </div>
    </li>
  );
}

function CatalogueRow({ track: t, tracks }: { track: Track; tracks: Track[] }) {
  const owner = longCourseOf(t.slug, tracks);
  const prereq = t.prerequisite ? tracks.find((x) => x.slug === t.prerequisite) : undefined;
  // Inside a long course the previous chapter is already the prerequisite; the advice matters for specialist courses.
  const showPrereq = prereq && !owner;
  return (
    <li data-track={t.slug} data-core={t.core ? "" : undefined} className="grid gap-4 py-5 md:grid-cols-[minmax(0,1fr)_14rem] md:gap-10">
      <div>
        <h4 className="text-lg font-semibold"><Link href={`/learn/${t.slug}`} className="hover:text-accent">{t.title}</Link></h4>
        <p className="mt-1 text-muted">{t.summary}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted">
          {owner
            ? <><Link href={longCoursePath(owner.course.id)} className="font-medium text-text-2 underline underline-offset-2 hover:text-accent">Part {owner.part} of {owner.course.title}</Link><span aria-hidden="true">·</span></>
            : <><span className="font-medium text-text-2">Specialist</span><span aria-hidden="true">·</span></>}
          <span>{LANGUAGE_LABEL[t.language]}</span><span aria-hidden="true">·</span><span>{t.level}</span>
          <span aria-hidden="true">·</span><span>{t.lessons.length} lessons, about {hoursLabel(t.lessons.reduce((m, l) => m + l.minutes, 0))} h</span>
        </p>
        {showPrereq && <p className="mt-1 text-sm text-text-2">Best after <Link href={`/learn/${prereq.slug}`} className="text-accent underline underline-offset-2">{prereq.title}</Link></p>}
        <details className="mt-2">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-text-2 hover:text-text">What you&apos;ll learn</summary>
          <ul className="list-disc space-y-1 pl-5 text-sm text-text-2">{t.outcomes.map((outcome) => <li key={outcome}>{outcome}</li>)}</ul>
        </details>
      </div>
      <div className="flex flex-col justify-center">
        <Suspense fallback={<Skeleton className="h-10 w-full" />}>
          <TrackProgress slug={t.slug} />
        </Suspense>
      </div>
    </li>
  );
}

async function ViewTabsFromParams({ searchParams, counts }: { searchParams: SearchParams; counts: Record<View, number> }) {
  const view = parseView(await searchParams);
  const tracks = getTracks();
  const css = view === "recommended" ? "" : [
    `body [data-panel="recommended"]{display:none}body [data-panel="catalogue"]{display:block}`,
    view === "specialist"
      ? `body [data-core],body [data-only="all"]{display:none}${groupByPath(tracks).filter((g) => g.tracks.every((t) => t.core)).map((g) => `body #path-${g.id},body [data-path-link="${g.id}"]{display:none}`).join("")}`
      : `body [data-only="specialist"]{display:none}`,
  ].join("");
  return <>{css && <style>{css}</style>}<ViewTabs view={view} counts={counts} /></>;
}

function ViewTabs({ view, counts }: { view: View; counts: Record<View, number> }) {
  const tabs: { id: View; href: string; label: string }[] = [
    { id: "recommended", href: "/learn", label: "Recommended" },
    { id: "specialist", href: "/learn?view=specialist", label: "Specialist" },
    { id: "all", href: "/learn?view=all", label: "All courses" },
  ];
  return (
    <nav aria-label="Course lists" className="mt-6 border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {tabs.map((t) => {
          const active = t.id === view;
          return (
            <li key={t.id} className="shrink-0">
              <Link href={t.href} scroll={false} aria-current={active ? "page" : undefined} className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 py-2 text-sm sm:px-4 sm:text-base ${active ? "border-accent font-semibold text-text" : "border-transparent text-text-2 hover:border-line-strong hover:text-text"}`}>
                {t.label}<span className={`font-mono text-xs ${active ? "text-text-2" : "text-muted"}`}>{counts[t.id]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Plain-link filters (`?lang=rust&level=Beginner`). The catalogue itself is always rendered in full so the page stays
 * cacheable and indexable; this small request-time part only emits CSS that hides what doesn't match, which works
 * without JavaScript.
 */
async function CourseFilters({ searchParams, tracks, counts }: { searchParams: SearchParams; tracks: Track[]; counts: Record<LessonType, number> }) {
  const params = await searchParams;
  const view = parseView(params) === "specialist" ? "specialist" : "all";
  const pool = view === "specialist" ? specialistPool(tracks) : tracks;
  const lang = LANG_FILTERS.find((l) => l.id === one(params.lang))?.id ?? null;
  const level = LEVEL_FILTERS.find((l) => l === one(params.level)) ?? null;
  const type = parseTypeFilter(params.type);
  const shown = pool.filter((t) => (!lang || matchesLang(t, lang)) && (!level || t.level === level) && (!type || trackTypeCounts(t)[type] > 0));
  const css = !lang && !level && !type ? "" : [
    ...pool.filter((t) => !shown.includes(t)).map((t) => `[data-track="${t.slug}"]{display:none}`),
    ...groupByPath(tracks).filter((g) => !g.tracks.some((t) => shown.includes(t))).map((g) => `#path-${g.id},[data-path-link="${g.id}"]{display:none}`),
  ].join("");
  return (
    <>
      {css && <style>{css}</style>}
      <CourseFilterBar view={view} lang={lang} level={level} type={type} counts={counts} pool={pool} />
    </>
  );
}

/** Filter chips for the specialist and all-courses tabs; `pool` is the courses that tab lists. */
function CourseFilterBar({ view, lang, level, type, counts, pool }: { view: "specialist" | "all"; lang: string | null; level: string | null; type: LessonType | null; counts: Record<LessonType, number>; pool: Track[] }) {
  const href = (nextLang: string | null, nextLevel: string | null, nextType: LessonType | null) => {
    const q = new URLSearchParams({ view });
    if (nextLang) q.set("lang", nextLang);
    if (nextLevel) q.set("level", nextLevel);
    if (nextType) q.set("type", nextType);
    return `/learn?${q}`;
  };
  // How many courses a chip would show, given the other two filters, so no click leads to an empty page by surprise.
  const howMany = (l: string | null, v: string | null, ty: LessonType | null) =>
    pool.filter((t) => (!l || matchesLang(t, l)) && (!v || t.level === v) && (!ty || trackTypeCounts(t)[ty] > 0)).length;
  const total = howMany(lang, level, type);
  const filtered = !!(lang || level || type);
  const clear = href(null, null, null);
  const chip = (active: boolean, n: number) => `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm ${active ? "border-accent bg-accent-soft font-medium text-text" : n === 0 ? "border-border text-muted opacity-60 hover:opacity-100" : "border-border text-text-2 hover:bg-surface-2 hover:text-text"}`;
  const chipLink = (key: string, to: string, active: boolean, n: number, children: React.ReactNode) => (
    <Link key={key} href={to} aria-current={active ? "true" : undefined} className={chip(active, n)} scroll={false}>
      {children}<span className={`font-mono text-xs ${active ? "text-text-2" : "text-muted"}`}>{n}</span>
    </Link>
  );
  const group = (label: string, hint: string, children: React.ReactNode) => (
    <div role="group" aria-label={label}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}{hint && <span className="font-normal normal-case tracking-normal"> {hint}</span>}</p>
      <div className="-mx-1 mt-1.5 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">{children}</div>
    </div>
  );
  const extra = (level ? 1 : 0) + (type ? 1 : 0);
  return (
    <section aria-label="Filter courses" className="mt-6">
      {group("Language", "", <>
        {chipLink("all", href(null, level, type), !lang, howMany(null, level, type), "Any")}
        {LANG_FILTERS.map((l) => chipLink(l.id, href(l.id, level, type), lang === l.id, howMany(l.id, level, type), l.label))}
      </>)}
      {/* Level and content type are tucked away until asked for, so the courses stay on screen. Open when one is active. */}
      <details open={extra > 0} className="group mt-2">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-text-2 hover:bg-surface-2 hover:text-text [&::-webkit-details-marker]:hidden">
          <span>More filters{extra ? ` (${extra} active)` : ""}</span>
          <span aria-hidden="true" className="transition-transform group-open:rotate-180">▾</span>
          <span className="font-normal text-muted">Level, lesson types</span>
        </summary>
        <div className="mt-2 grid gap-4 rounded-xl border border-border bg-surface p-4">
          {group("Level", "how far along you are", <>
            {chipLink("any", href(lang, null, type), !level, howMany(lang, null, type), "Any")}
            {LEVEL_FILTERS.map((l) => chipLink(l, href(lang, l, type), level === l, howMany(lang, l, type), l))}
          </>)}
          {/* Types with no lessons are hidden, so the row only grows as practice exercises are added. */}
          {(type || TYPE_FILTERS.some((t) => t !== "lesson" && counts[t] > 0)) && group("Course includes", "at least one of", <>
            {chipLink("all", href(lang, level, null), !type, howMany(lang, level, null), "Anything")}
            {TYPE_FILTERS.filter((t) => t !== "lesson" && (counts[t] > 0 || t === type)).map((t) => chipLink(t, href(lang, level, t), type === t, howMany(lang, level, t), TYPE_LABEL[t]))}
          </>)}
        </div>
      </details>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <p role="status"><span className="font-semibold tabular-nums">{filtered ? `${total} of ${pool.length}` : pool.length}</span> <span className="text-muted">{filtered ? "courses match" : "courses"}</span></p>
        {filtered && <Link href={clear} scroll={false} className="inline-flex min-h-11 items-center text-accent underline underline-offset-2">Clear filters</Link>}
      </div>
      {total === 0 && <p role="status" className="text-sm text-muted">No course has all of those together. <Link href={clear} className="text-accent underline underline-offset-2">Clear the filters</Link>.</p>}
    </section>
  );
}

async function Welcome({ searchParams }: { searchParams: PageProps<"/learn">["searchParams"] }) {
  const { welcome } = await searchParams;
  if (!welcome) return null;
  const user = await getCurrentUser();
  return (
    <div role="status" className="mb-8 rounded-xl border border-border bg-ok-soft p-4 text-sm">
      Welcome to {SITE.name}{user ? `, ${user.name}` : ""}! Your account is ready and your progress will be saved as you go.
    </div>
  );
}

// One progress query per render instead of one per course card.
const progressFor = cache(async () => {
  const user = await getCurrentUser();
  return { user, progress: user ? await getProgressMap(user.id) : new Map<string, Awaited<ReturnType<typeof getProgressMap>> extends Map<string, infer V> ? V : never>() };
});

async function TrackProgress({ slug }: { slug: string }) {
  const track = getTracks().find((t) => t.slug === slug)!;
  const { user, progress } = await progressFor();
  return <CourseProgress track={track} progress={progress} signedIn={!!user} />;
}

async function LongCourseCardProgress({ id }: { id: string }) {
  const course = getLongCourse(id)!;
  const { user, progress } = await progressFor();
  return <LongCourseProgress course={course} progress={progress} signedIn={!!user} />;
}

async function RecommendedLearning() {
  const { user, progress } = await progressFor();
  if (!user) {
    const c = getLongCourse("c");
    const first = c?.chapters[0]?.track;
    const second = c ? requiredChapters(c)[1]?.track : undefined;
    return (
      <section aria-labelledby="start-h" className="mt-8 rounded-2xl border border-accent bg-accent-soft p-5 sm:p-6">
        <h2 id="start-h" className="display-sm text-xl font-bold">Not sure where to begin?</h2>
        <ul className="mt-3 max-w-3xl list-disc space-y-1.5 pl-5 text-text-2">
          {c && first && <li><span className="font-medium text-text">Never programmed?</span> Start <Link className="text-accent underline underline-offset-2" href={longCoursePath(c.id)}>{c.title}</Link> at chapter 1, <Link className="text-accent underline underline-offset-2" href={`/learn/${first.slug}`}>{first.title}</Link>. It needs no experience.</li>}
          <li><span className="font-medium text-text">Already code in another language?</span> Go straight to the Rust or Go course{second && <>, or begin the C course at chapter 2, <Link className="text-accent underline underline-offset-2" href={`/learn/${second.slug}`}>{second.title}</Link></>}.</li>
          <li><span className="font-medium text-text">Know C already?</span> Assembly, kernels and security build on it.</li>
        </ul>
        <p className="mt-4 text-sm text-text-2"><Link className="text-accent underline underline-offset-2" href="/signup">Create an account</Link> to save your progress and get a recommendation that fits you.</p>
      </section>
    );
  }
  const tracks = getTracks();
  const next = recommendLearning(tracks, progress, undefined, { experience: user.experience });
  const done = next ? next.track.lessons.filter((l) => progress.get(l.exercise.id)?.status === "passed").length : 0;
  const started = progress.size > 0;
  const ctaLabel = next ? (done > 0 || progress.get(next.lesson.exercise.id)?.status === "started" ? "Continue" : "Start") : "";
  const reason = next?.reason && !/course|working through/i.test(next.reason) ? next.reason : null;
  const owner = next ? longCourseOf(next.track.slug, tracks) : undefined;
  return (
    <section aria-label="Recommended for you" className="mt-8 rounded-2xl border border-accent bg-accent-soft p-5 sm:p-8">
      <p className="text-sm font-semibold text-accent">{started ? "Continue where you left off" : "Recommended for you"}</p>
      {next ? <>
        <h2 className="display mt-2 text-3xl font-bold sm:text-4xl">{next.track.title}</h2>
        {owner && <p className="mt-1 text-sm text-text-2">Part {owner.part} of <Link className="font-medium text-accent underline underline-offset-2" href={longCoursePath(owner.course.id)}>{owner.course.title}</Link></p>}
        {(reason ?? (!started ? next.track.summary : null)) && <p className="mt-2 max-w-2xl text-text-2">{reason ?? next.track.summary}</p>}
        {started && <div className="mt-4 max-w-2xl"><p className="text-sm text-text-2">Next lesson: <span className="font-medium text-text">{next.lesson.title}</span></p><div className="mt-3 flex items-center gap-3"><div className="min-w-0 flex-1"><ProgressBar value={done / Math.max(1, next.track.lessons.length)} label={`${next.track.title} progress`} /></div><span className="shrink-0 text-sm tabular-nums text-text-2">{done} / {next.track.lessons.length} lessons</span></div></div>}
        {!started && <p className="mt-2 text-text-2">First lesson: {next.lesson.title}</p>}
        <div className="mt-5 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Link className="inline-flex min-h-12 items-center justify-center rounded-lg bg-accent px-6 text-center text-base font-semibold text-accent-ink" href={`/learn/${next.track.slug}/${next.lesson.slug}`}>{ctaLabel}: {next.lesson.title} →</Link>
          <Link className="inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-2" href={`/learn/${next.track.slug}`}>About this course</Link>
        </div>
      </> : <>
        <h2 className="display mt-2 text-3xl font-bold">You have finished this path.</h2>
        <p className="mt-2 text-text-2">Choose another recommended course below, try a <Link className="text-accent underline underline-offset-2" href="/learn?view=specialist">specialist course</Link>, or review what you have learned.</p>
      </>}
    </section>
  );
}
