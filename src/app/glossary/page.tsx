import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui";
import { getLesson, lessonPath } from "@/lib/curriculum";
import { GLOSSARY } from "@/lib/glossary";

export const metadata: Metadata = {
  title: "Glossary",
  description: "Plain definitions of the technical terms used in Baremetal lessons, with links to the lessons that teach them.",
  alternates: { canonical: "/glossary" },
};

export default function Page() {
  const terms = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, "en"));
  return (
    <Container width="narrow" className="py-10 sm:py-14">
      <h1 className="display text-3xl font-bold sm:text-4xl">Glossary</h1>
      <p className="mt-3 text-muted">The technical terms used in lessons, in plain words.</p>
      <dl className="mt-8 divide-y divide-line border-y border-line">
        {terms.map((t) => {
          const [track, slug] = t.lesson?.split("/") ?? [];
          const found = t.lesson ? getLesson(track, slug) : undefined;
          return (
            <div key={t.id} id={t.id} className="scroll-mt-24 py-4 target:bg-accent-soft">
              <dt className="font-semibold">{t.term}</dt>
              <dd className="mt-1">{t.definition}</dd>
              {found && (
                <dd className="mt-2 text-sm">
                  <Link href={lessonPath(found.track.slug, found.lesson.slug)} className="text-accent underline underline-offset-2">
                    Lesson: {found.lesson.title} ({found.track.title})
                  </Link>
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </Container>
  );
}
