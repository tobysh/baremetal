import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { Markdown, headingId } from "@/components/markdown";
import { Container, Skeleton } from "@/components/ui";
import { DifficultyBadge } from "@/components/gamification";
import { getLesson, getTrack, lessonPath } from "@/lib/curriculum";
import { GLOSSARY } from "@/lib/glossary";
import { categoryOf, getEntry, sectionsOf, sortedTerms, termUsage } from "@/lib/glossary-entries";
import { absoluteUrl } from "@/lib/site";

export function generateStaticParams() {
  return GLOSSARY.map((t) => ({ term: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/glossary/[term]">): Promise<Metadata> {
  const entry = getEntry((await params).term);
  if (!entry) return {};
  const { term } = entry;
  return {
    title: `${term.term}: glossary`,
    description: term.definition,
    alternates: { canonical: `/glossary/${term.id}` },
    openGraph: { title: `${term.term} | Baremetal glossary`, description: term.definition, url: `/glossary/${term.id}` },
  };
}

export default function Page({ params }: PageProps<"/glossary/[term]">) {
  return (
    <Suspense fallback={<TermSkeleton />}>
      <Term params={params} />
    </Suspense>
  );
}

function TermSkeleton() {
  return (
    <Container className="py-8 sm:py-12">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-6 h-10 w-72" />
      <Skeleton className="mt-6 h-24 max-w-3xl" />
      <Skeleton className="mt-8 h-96 max-w-3xl" />
    </Container>
  );
}

async function Term({ params }: { params: PageProps<"/glossary/[term]">["params"] }) {
  const entry = getEntry((await params).term);
  if (!entry) notFound();
  const { term, body, related } = entry;
  const category = categoryOf(term);
  const sections = sectionsOf(body).map((s) => ({ id: headingId(s.title), title: s.title }));
  const minutes = Math.max(1, Math.round(body.split(/\s+/).length / 200));
  const [lessonTrack, lessonSlug] = term.lesson?.split("/") ?? [];
  const lesson = term.lesson ? getLesson(lessonTrack, lessonSlug) : undefined;
  const courses = (termUsage().get(term.id) ?? []).map((slug) => getTrack(slug)).filter((t) => !!t);
  const all = sortedTerms();
  const at = all.findIndex((t) => t.id === term.id);
  const prev = all[at - 1];
  const next = all[at + 1];
  const sameCategory = all.filter((t) => t.category === term.category && t.id !== term.id && !related.some((r) => r.id === t.id));

  return (
    <Container className="py-8 sm:py-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "DefinedTerm",
          name: term.term,
          description: term.definition,
          url: absoluteUrl(`/glossary/${term.id}`),
          inDefinedTermSet: { "@type": "DefinedTermSet", name: "Baremetal glossary", url: absoluteUrl("/glossary") },
        }}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/glossary" className="hover:text-text">Glossary</Link>{" / "}
        <Link href={`/glossary?category=${category.id}`} className="hover:text-text">{category.label}</Link>
      </nav>

      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12">
        <article className="min-w-0 max-w-[72ch]">
          <h1 className="display text-3xl font-bold sm:text-4xl">{term.term}</h1>
          <p className="mt-2 text-sm text-muted">
            {category.label} · {minutes} min read
            {term.aliases?.length ? <> · Also called {term.aliases.join(", ")}</> : null}
          </p>
          <div className="mt-6 rounded-xl border border-accent/30 bg-accent-soft px-5 py-4">
            <p className="text-xs font-semibold tracking-wide text-accent uppercase">In one line</p>
            <p className="mt-1 text-lg">{term.definition}</p>
          </div>

          {sections.length > 2 && (
            <nav aria-label="On this page" className="mt-8 lg:hidden">
              <p className="text-sm font-semibold">On this page</p>
              <ol className="mt-2 space-y-1 text-sm">
                {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="text-text-2 hover:text-accent">{s.title}</a></li>)}
              </ol>
            </nav>
          )}

          <Markdown className="mt-6" glossaryTerm={term.id}>{body}</Markdown>

          {lesson && (
            <section aria-labelledby="practise" className="mt-12 rounded-xl border border-border bg-surface p-5">
              <h2 id="practise" className="text-xs font-semibold tracking-wide text-muted uppercase">Practise it</h2>
              <Link href={lessonPath(lesson.track.slug, lesson.lesson.slug)} className="mt-2 block text-lg font-semibold hover:text-accent">
                {lesson.lesson.title} →
              </Link>
              <p className="mt-1 text-sm text-text-2">{lesson.lesson.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
                <DifficultyBadge difficulty={lesson.lesson.difficulty} />
                <span>{lesson.track.title} · {lesson.lesson.minutes} min</span>
              </div>
            </section>
          )}

          <nav aria-label="Previous and next term" className="mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
            {prev ? (
              <Link href={`/glossary/${prev.id}`} className="group rounded-lg p-3 hover:bg-surface-2">
                <span className="text-xs text-muted">← Previous</span>
                <span className="block font-medium group-hover:text-accent">{prev.term}</span>
              </Link>
            ) : <span />}
            {next && (
              <Link href={`/glossary/${next.id}`} className="group rounded-lg p-3 text-right hover:bg-surface-2">
                <span className="text-xs text-muted">Next →</span>
                <span className="block font-medium group-hover:text-accent">{next.term}</span>
              </Link>
            )}
          </nav>
        </article>

        <aside className="mt-12 space-y-8 lg:sticky lg:top-24 lg:mt-0 lg:max-h-[calc(100dvh-7rem)] lg:-mx-2 lg:self-start lg:overflow-x-hidden lg:overflow-y-auto lg:px-2 scroll-subtle">
          {sections.length > 2 && (
            <nav aria-label="Sections" className="hidden lg:block">
              <p className="text-sm font-semibold">On this page</p>
              <ol className="mt-2 space-y-0.5 text-sm">
                {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="-mx-2 block rounded-md px-2 py-1 text-text-2 hover:bg-surface-2 hover:text-text">{s.title}</a></li>)}
              </ol>
            </nav>
          )}
          {related.length > 0 && (
            <section aria-labelledby="related">
              <h2 id="related" className="text-sm font-semibold">Related terms</h2>
              <ul className="mt-2 space-y-2">
                {related.map((r) => (
                  <li key={r.id}>
                    <Link href={`/glossary/${r.id}`} className="block rounded-lg p-2 -mx-2 hover:bg-surface-2">
                      <span className="text-sm font-medium">{r.term}</span>
                      <span className="mt-0.5 block text-xs text-muted">{r.definition}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {courses.length > 0 && (
            <section aria-labelledby="courses">
              <h2 id="courses" className="text-sm font-semibold">Comes up in</h2>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {courses.map((t) => (
                  <li key={t.slug}><Link href={`/learn/${t.slug}`} className="inline-flex min-h-8 items-center rounded-full border border-line-strong px-3 text-xs text-text-2 hover:bg-surface-2 hover:text-text">{t.title}</Link></li>
                ))}
              </ul>
            </section>
          )}
          {sameCategory.length > 0 && (
            <section aria-labelledby="more">
              <h2 id="more" className="text-sm font-semibold">More in {category.label}</h2>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {sameCategory.map((t) => <li key={t.id}><Link href={`/glossary/${t.id}`} className="text-text-2 hover:text-accent">{t.term}</Link></li>)}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </Container>
  );
}
