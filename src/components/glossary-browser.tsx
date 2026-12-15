"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

export type GlossaryItem = { id: string; term: string; aliases: string[]; definition: string; category: string; tracks: string[] };
export type GlossaryCategory = { id: string; label: string; blurb: string };
export type GlossaryCourse = { slug: string; title: string; group: string };

const letterOf = (term: string) => (/^[a-z]/i.test(term) ? term[0].toUpperCase() : "#");
const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** Matches the query against the term and its aliases first, then the definition; ranks names above definitions. */
function score(item: GlossaryItem, q: string) {
  if (!q) return 1;
  const names = [item.term, ...item.aliases].map((n) => n.toLowerCase());
  if (names.some((n) => n === q)) return 4;
  if (names.some((n) => n.startsWith(q))) return 3;
  if (names.some((n) => n.includes(q))) return 2;
  return item.definition.toLowerCase().includes(q) ? 1 : 0;
}

/** The search, category chips and course filter. State lives in the URL so a filtered view can be shared. */
export function GlossaryBrowser({ items, categories, courses }: { items: GlossaryItem[]; categories: GlossaryCategory[]; courses: GlossaryCourse[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = params.get("q") ?? "";
  const category = categories.some((c) => c.id === params.get("category")) ? params.get("category")! : "";
  const course = courses.some((c) => c.slug === params.get("course")) ? params.get("course")! : "";

  // Lessons used to link to /glossary#<id>; send those old links to the term's own page.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id && items.some((i) => i.id === id)) router.replace(`/glossary/${id}`);
  }, [items, router]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const needle = q.trim().toLowerCase();
  const inCourse = (i: GlossaryItem) => !course || i.tracks.includes(course);
  const matches = items.map((i) => ({ i, s: score(i, needle) })).filter(({ i, s }) => s > 0 && inCourse(i));
  const shown = matches.filter(({ i }) => !category || i.category === category);
  const counts = new Map<string, number>();
  for (const { i } of matches) counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
  const active = categories.find((c) => c.id === category);
  const ranked = needle ? [...shown].sort((a, b) => b.s - a.s || a.i.term.localeCompare(b.i.term, "en", { sensitivity: "base" })).map(({ i }) => i) : shown.map(({ i }) => i);

  const chip = (on: boolean) =>
    `inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm ${on ? "border-accent bg-accent-soft font-medium text-text" : "border-line-strong text-text-2 hover:bg-surface-2"} disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent`;

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search the glossary</span>
          <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg>
          <input
            type="search"
            value={q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Search terms, aliases and definitions"
            className="h-11 w-full rounded-lg border border-field bg-bg pr-3 pl-9 text-sm placeholder:text-muted"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          <span className="shrink-0">Used in</span>
          <select value={course} onChange={(e) => set("course", e.target.value)} className="h-11 min-w-0 rounded-lg border border-field bg-bg px-2 text-sm text-text sm:w-56">
            <option value="">Any course</option>
            {[...new Set(courses.map((c) => c.group))].map((g) => (
              <optgroup key={g} label={g}>
                {courses.filter((c) => c.group === g).map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <div role="group" aria-label="Category" className="-mx-1 mt-4 flex flex-wrap gap-2 px-1">
        <button type="button" aria-pressed={!category} onClick={() => set("category", "")} className={chip(!category)}>
          All <span className="text-xs tabular-nums text-muted">{matches.length}</span>
        </button>
        {categories.map((c) => (
          <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => set("category", category === c.id ? "" : c.id)} className={chip(category === c.id)} disabled={!counts.get(c.id) && category !== c.id}>
            {c.label} <span className="text-xs tabular-nums text-muted">{counts.get(c.id) ?? 0}</span>
          </button>
        ))}
      </div>

      {active && <p className="mt-4 text-sm text-muted">{active.blurb}</p>}
      <p className="sr-only" aria-live="polite">{ranked.length} {ranked.length === 1 ? "term" : "terms"} shown</p>

      {ranked.length === 0 ? (
        <div className="mt-10 rounded-xl border border-border bg-surface p-6 text-center">
          <p className="font-medium">No terms match.</p>
          <button type="button" onClick={() => router.replace(pathname, { scroll: false })} className="mt-3 min-h-9 rounded-md px-3 text-sm text-accent hover:bg-surface-2">Clear filters</button>
        </div>
      ) : needle ? (
        <ul className="mt-6 grid gap-x-8 sm:grid-cols-2">{ranked.map((i) => <Entry key={i.id} item={i} categories={categories} showCategory={!category} />)}</ul>
      ) : (
        <GlossaryResults items={ranked} categories={categories} showCategory={!category} />
      )}
    </div>
  );
}

/** The A-Z list. Also the server-rendered fallback, so the whole glossary is in the HTML before any script runs. */
export function GlossaryResults({ items, categories, showCategory = true }: { items: GlossaryItem[]; categories: GlossaryCategory[]; showCategory?: boolean }) {
  const byLetter = new Map<string, GlossaryItem[]>();
  for (const i of items) byLetter.set(letterOf(i.term), [...(byLetter.get(letterOf(i.term)) ?? []), i]);
  const letters = [...byLetter.keys()];
  return (
    <>
      <nav aria-label="Jump to letter" className="sticky top-16 z-10 -mx-1 mt-6 flex flex-wrap gap-0.5 border-b border-line bg-bg px-1 py-2">
        {ALPHABET.map((l) =>
          byLetter.has(l)
            ? <a key={l} href={`#letter-${l}`} className="inline-flex h-8 min-w-8 items-center justify-center rounded-md font-mono text-sm text-text hover:bg-surface-2 hover:text-accent">{l}</a>
            : <span key={l} aria-hidden="true" className="inline-flex h-8 min-w-8 items-center justify-center font-mono text-sm text-muted opacity-40">{l}</span>,
        )}
      </nav>
      {letters.map((l) => (
        <section key={l} aria-labelledby={`letter-${l}`} className="mt-8">
          <h2 id={`letter-${l}`} className="display scroll-mt-32 border-b border-line pb-1 font-mono text-xl font-bold text-accent">{l}</h2>
          <ul className="grid gap-x-8 sm:grid-cols-2">{byLetter.get(l)!.map((i) => <Entry key={i.id} item={i} categories={categories} showCategory={showCategory} />)}</ul>
        </section>
      ))}
    </>
  );
}

function Entry({ item, categories, showCategory }: { item: GlossaryItem; categories: GlossaryCategory[]; showCategory: boolean }) {
  const category = categories.find((c) => c.id === item.category);
  return (
    <li id={item.id} className="scroll-mt-32 border-b border-line py-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <Link href={`/glossary/${item.id}`} className="font-semibold hover:text-accent hover:underline hover:underline-offset-2">{item.term}</Link>
        {showCategory && category && <span className="text-xs text-muted">{category.label}</span>}
      </div>
      <p className="mt-1 text-sm text-text-2">{item.definition}</p>
      {item.aliases.length > 0 && <p className="mt-1 text-xs text-muted">Also: {item.aliases.slice(0, 4).join(", ")}</p>}
    </li>
  );
}
