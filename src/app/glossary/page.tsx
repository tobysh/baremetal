import type { Metadata } from "next";
import { Suspense } from "react";
import { GlossaryBrowser, GlossaryResults, type GlossaryCategory, type GlossaryCourse, type GlossaryItem } from "@/components/glossary-browser";
import { Container } from "@/components/ui";
import { getTracks } from "@/lib/curriculum";
import { LANGUAGE_LABEL } from "@/lib/curriculum/types";
import { CATEGORIES } from "@/lib/glossary";
import { sortedTerms, termUsage } from "@/lib/glossary-entries";

export const metadata: Metadata = {
  title: "Glossary",
  description: "Every technical term used in Baremetal lessons: a plain one-line definition and a full explanation with examples, common mistakes and the lessons that teach it.",
  alternates: { canonical: "/glossary" },
};

export default function Page() {
  const usage = termUsage();
  const items: GlossaryItem[] = sortedTerms().map((t) => ({ id: t.id, term: t.term, aliases: t.aliases ?? [], definition: t.definition, category: t.category, tracks: usage.get(t.id) ?? [] }));
  const categories: GlossaryCategory[] = CATEGORIES.map(({ id, label, blurb }) => ({ id, label, blurb }));
  const used = new Set(items.flatMap((i) => i.tracks));
  const courses: GlossaryCourse[] = getTracks().filter((t) => used.has(t.slug)).map((t) => ({ slug: t.slug, title: t.title, group: t.slug.startsWith("sec-") || t.slug === "ethical-hacking" ? "Security" : t.slug === "concepts" ? "Concepts" : LANGUAGE_LABEL[t.language] }));

  return (
    <Container className="py-10 sm:py-14">
      <header className="max-w-3xl">
        <h1 className="display text-3xl font-bold sm:text-4xl">Glossary</h1>
        <p className="mt-3 text-lg text-text-2">
          {items.length} technical terms from the lessons. Each has a one-line definition here and a full explanation on its own page, with worked examples, common mistakes and the lesson that teaches it.
        </p>
      </header>
      <div className="mt-8">
        <Suspense fallback={<GlossaryResults items={items} categories={categories} />}>
          <GlossaryBrowser items={items} categories={categories} courses={courses} />
        </Suspense>
      </div>
    </Container>
  );
}
