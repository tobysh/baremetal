// The full glossary explanations in content/glossary/<id>.md, and where each term is used. Reads the filesystem, so
// it is server-only in practice; scripts and tests import it directly.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getLesson, getTracks } from "./curriculum";
import { CATEGORIES, GLOSSARY, type Term } from "./glossary";
import { termsUsedIn } from "./glossary-links";

const DIR = path.join(process.cwd(), "content", "glossary");

export type GlossaryEntry = {
  term: Term;
  /** Markdown, written as a short lecture. */
  body: string;
  /** Ids of closely related terms, from `related:` in the frontmatter. */
  related: Term[];
};

export const termById = new Map(GLOSSARY.map((t) => [t.id, t]));
export const categoryOf = (term: Term) => CATEGORIES.find((c) => c.id === term.category)!;
/** Alphabetical, the order the glossary lists terms and steps through them. */
export const sortedTerms = () => [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));

function parse(id: string) {
  const src = readFileSync(path.join(DIR, `${id}.md`), "utf8");
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const meta = m?.[1] ?? "";
  const related = /^related:\s*(.*)$/m.exec(meta)?.[1].split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  return { body: (m?.[2] ?? src).trim(), related };
}

/** Markdown with fenced code blocks removed, so `#` comments in code aren't read as headings. */
const withoutCode = (md: string) => md.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");

/** The `##` sections of an entry, for its "On this page" list. */
export function sectionsOf(body: string): { title: string; text: string }[] {
  return [...withoutCode(body).matchAll(/^## (.+)$/gm)].map((m) => ({ text: m[1], title: m[1].replace(/[`*_]/g, "") }));
}

const cache = new Map<string, GlossaryEntry>();
export function getEntry(id: string): GlossaryEntry | undefined {
  const term = termById.get(id);
  if (!term) return undefined;
  let entry = cache.get(id);
  if (!entry) {
    const { body, related } = parse(id);
    entry = { term, body, related: related.map((r) => termById.get(r)).filter((t): t is Term => !!t) };
    cache.set(id, entry);
  }
  return entry;
}

let usage: Map<string, string[]> | undefined;
/** Term id to the slugs of the tracks whose lessons use it, in catalogue order. */
export function termUsage(): Map<string, string[]> {
  if (usage) return usage;
  usage = new Map(GLOSSARY.map((t) => [t.id, []]));
  for (const track of getTracks()) {
    const used = new Set<string>();
    for (const lesson of track.lessons) {
      for (const id of termsUsedIn(`${lesson.body}\n\n${lesson.exercise.task}`, track.slug)) used.add(id);
    }
    for (const id of used) usage.get(id)!.push(track.slug);
  }
  return usage;
}

/** Problems with the glossary content: missing or stray files, unknown related terms, missing lessons, thin entries. */
export function glossaryProblems(): string[] {
  const problems: string[] = [];
  const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)) : [];
  for (const f of files) if (!termById.has(f)) problems.push(`content/glossary/${f}.md has no term in src/lib/glossary.ts`);
  for (const term of GLOSSARY) {
    if (term.lesson) {
      const [track, slug] = term.lesson.split("/");
      if (!getLesson(track, slug)) problems.push(`${term.id}: lesson ${term.lesson} does not exist`);
    }
    if (!files.includes(term.id)) { problems.push(`${term.id}: missing content/glossary/${term.id}.md`); continue; }
    const { body, related } = parse(term.id);
    for (const r of related) {
      if (!termById.has(r)) problems.push(`${term.id}: related term "${r}" does not exist`);
      if (r === term.id) problems.push(`${term.id}: lists itself as related`);
    }
    if (related.length < 2) problems.push(`${term.id}: list at least two related terms`);
    const words = body.split(/\s+/).length;
    if (words < 250) problems.push(`${term.id}: explanation is only ${words} words`);
    if (/^# /m.test(withoutCode(body))) problems.push(`${term.id}: use ## headings; the page supplies the <h1>`);
    for (const [, target] of body.matchAll(/\]\(\/glossary\/([\w-]+)\)/g)) {
      if (!termById.has(target)) problems.push(`${term.id}: links to unknown term ${target}`);
    }
  }
  return problems;
}
