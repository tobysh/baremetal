// Answer-leak scan: fetches every lesson page signed out (the HTML and the RSC payload) and fails if a line of
// server-only exercise text appears in it: the reference solution, the hidden harness or driver, or a hint (hints
// come only from /api/hint), or a theory check's explanation or answer (sent only by /api/theory). Lines also present
// in the starter, task, lesson body or public practice are skipped.
// Usage: node --conditions=react-server --import tsx scripts/security/answer-leak-scan.mts [base]   (against next start)
import { getTracks } from "../../src/lib/curriculum";
import { revealAnswer, toPublicPractice } from "../../src/lib/curriculum/practice";
import { toPublicTheory } from "../../src/lib/curriculum/theory";
const leaves = (v: unknown): string[] => typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(leaves) : v && typeof v === "object" ? Object.values(v).flatMap(leaves) : [];
const BASE = (process.argv[2] ?? process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100").replace(/\/$/, "");
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const decode = (s: string) => {
  let t = s;
  for (let i = 0; i < 3; i++) t = t.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  return t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
};
type Ex = { solution: string; harness?: string; driver?: string; hints: string[]; starter: string; task: string; cases?: { stdout?: string; expected?: string }[]; theory?: string[] };
const secrets = (ex: Ex, publicText: string) => {
  const pub = norm(publicText);
  const out: [string, string][] = [];
  const add = (kind: string, text?: string) => { for (const line of (text ?? "").split("\n")) { const l = norm(line); if (l.length >= 24 && !pub.includes(l)) out.push([kind, l]); } };
  add("solution", ex.solution); add("harness", ex.harness); add("driver", ex.driver);
  ex.hints.forEach((h) => add("hint", h));
  ex.theory?.forEach((t) => add("theory answer", t));
  return out;
};
let pages = 0, findings = 0;
const seen = new Set<string>();
// Boilerplate that the lesson text shows too, in a form the line match misses. Each entry is "<url> <line>".
const ALLOWED = new Set([
  "/learn/c-memory/calloc-realloc IntVec v = {NULL, 0, 0};",
  "/learn/c-linux-internals/dup-and-redirect sys_init(&s); fdt_init(&t);",
]);
for (const t of getTracks()) for (const l of t.lessons) {
  const url = `/learn/${t.slug}/${l.slug}`;
  const [html, rsc] = await Promise.all([
    fetch(BASE + url).then((r) => r.text()),
    fetch(BASE + url, { headers: { RSC: "1" } }).then((r) => r.text()),
  ]);
  pages++;
  const page = norm(decode(html) + "\n" + decode(rsc));
  const theoryQs = l.theory ? [...(l.theory.pretest ? [l.theory.pretest] : []), ...l.theory.checks.flat()] : [];
  const exs: Ex[] = [{ ...(l.exercise as Ex), theory: theoryQs.flatMap((q) => [q.explain ?? "", revealAnswer(q)]) }];
  const theoryPublic = l.theory ? leaves(toPublicTheory(l.theory, l.exercise.id, l.difficulty)).join("\n") : "";
  const anyL = l as unknown as { challenge?: { exercise: Ex }; practice?: unknown; body: string; difficulty: string };
  const practicePublic = anyL.practice ? leaves(toPublicPractice(anyL.practice as never, l.exercise.id, anyL.difficulty as never)).join("\n") : "";
  if (anyL.challenge) exs.push(anyL.challenge.exercise);
  for (const ex of exs) for (const [kind, s] of secrets(ex, `${ex.starter}\n${ex.task}\n${anyL.body}\n${practicePublic}\n${theoryPublic}`)) {
    if (page.includes(s) && !ALLOWED.has(`${url} ${s}`)) { const k = `${url} ${kind} ${s}`; if (!seen.has(k)) { seen.add(k); findings++; if (findings <= 25) console.log(`LEAK ${url} [${kind}] ${s.slice(0, 110)}`); } }
  }
}
console.log(`scanned ${pages} lessons (HTML + RSC), ${findings} leaked line(s)`);
if (findings) process.exit(1);
