# Writing curriculum content

Everything a learner reads, writes and is tested against lives under `content/`. This guide covers the file layout, what each file does, the rules that keep the tests honest, and how to verify your work. For how the content is loaded and executed, see [architecture.md](architecture.md).

## Layout

```
content/
  <track>/                  e.g. c-memory, go-concurrency, osdev
    track.json              course metadata
    <NN>-<slug>/            lesson folders, ordered by the NN prefix
      lesson.md             frontmatter + the lesson body (markdown)
      learning.json         optional authored objectives, prior knowledge and concept IDs
      task.md               what the learner must write
      hints.md              progressive hints, separated by lines containing only ===
      starter.<ext>         what the editor starts with
      solution.<ext>        reference solution (server-only)
      tests.<ext>           hidden harness  — or —  cases.json for stdout lessons
                            — or —  driver.c (C/assembly; external transcript verdict, see below)
      challenge.md          optional harder variant (see below)
      challenge-starter.<ext>, challenge-solution.<ext>, challenge-tests.<ext> | challenge-cases.json
  paths.json                the recommended long courses, built from core tracks (see "Recommended long courses")
  legal/                    Terms, Privacy and Cookie notices (rendered at /terms, /privacy, /cookies)
  .lesson-ids.json          snapshot of published lesson ids (see "Stable ids")
```

Extensions follow the track's `language`: `c` → `.c`, `rust` → `.rs`, `go` → `.go`, `asm` → `.s` for starter and solution with a C `tests.c`, `kernel` → `.c` (`kernel.c`) with a C `tests.c`.

## `track.json`

The `//` comments below are explanatory only; real JSON can't contain them.

```jsonc
{
  "title": "Pointers & Memory in C",
  "summary": "One or two sentences, used as the meta description.",
  "description": "A longer paragraph shown on the course page.",
  "level": "Beginner",          // Beginner | Intermediate | Advanced
  "language": "c",              // c | rust | go | asm | kernel
  "path": "c",                  // start | c | rust | go | low | security  (src/lib/curriculum/paths.ts)
  "order": 1,                   // position within the path; unique per path, and a prerequisite in the same path must have a lower order
  "core": true,                 // optional; a chapter of a recommended long course (content/paths.json); everything else is a specialist course
  "prerequisite": "c-data",     // optional track slug; recommendations and the course map use it
  "outcomes": ["Concrete things a learner can do after finishing."],
  "draft": true                 // optional; hides the whole course (see "Drafts")
}
```

The track slug is the folder name (`path` is reserved: it is the `/learn/path/<course>` route). `npm run verify:content` validates prerequisites (missing slugs and cycles fail).

## Recommended long courses (`content/paths.json`)

The catalogue at `/learn` opens on a few long courses, one per path, and lists the rest as specialist courses. A long course owns no lessons: its chapters are existing core tracks, in order, so lesson ids, lesson URLs and progress are those of the tracks, and a pass counts in both places. Each course has a page at `/learn/path/<id>` with combined progress and a Continue button, and each chapter's track page says "Part N of <course>".

```jsonc
{
  "courses": [
    {
      "id": "rust",                       // URL segment, lowercase kebab-case
      "path": "rust",                     // a path id from paths.ts
      "title": "Rust: Ownership to Fearless Concurrency",
      "summary": "One or two sentences (card text and meta description).",
      "description": "A paragraph for the course page.",
      "outcomes": ["Concrete things a learner can do after finishing."],
      "prerequisite": "c-memory",         // optional track slug, shown as advice before the course starts
      "chapters": [
        { "track": "first-steps", "optional": true },   // offered to beginners, not counted in totals or progress
        { "track": "rust-foundations" },
        { "track": "rust-traits" }
      ]
    }
  ]
}
```

Rules, checked when the curriculum loads (so `npm run dev`, `verify:content` and `check:learning` all fail on a mistake):

- Every chapter must be a track with `"core": true`, and every core track must be a required (non-optional) chapter of exactly one course. Making a track core therefore means adding it to a course here, and the reverse.
- Chapters from the same path must follow their `order`. A chapter whose track is a draft is skipped; an unknown slug is an error.
- Required chapters are numbered from 1; an optional chapter is shown as "Before you start (optional)".
- After a learner finishes a required chapter, the recommendation is the course's next unfinished chapter (`nextCourse` in `src/lib/learning.ts`), not the next specialist course in the path. After the last chapter it falls back to the path's next course whose prerequisite is done.
- On a long-course page a chapter whose track `prerequisite` is outside the earlier chapters (for example the kernel chapter needing Systems Programming in C) shows it as "Best after ...".

## `lesson.md`

```markdown
---
title: Pointers and Swap
summary: One sentence, at most 160 characters; also the meta description.
minutes: 20
difficulty: medium              # easy | medium | hard | impossible
tags: pointers                  # optional; comma-separated lowercase kebab-case
kind: review                    # optional: review, or theory (see "Theory lessons"); omit for a normal lesson
id: c-memory/pointers-swap
mode: harness                   # harness (default) | stdout
---
Lesson body in markdown…
```

- `difficulty` sets the XP (5/10/20/40) and the badge colour. **Changing it later requires `npm run recompute-xp`** with the site stopped.
- `id` is `<track>/<slug>` by convention, where the slug is the folder name without its `NN-` prefix. It is the progress key, so treat it as permanent.
- A **review** lesson consolidates earlier material: no new concepts, familiar ideas combined with small twists, usually `easy` or `medium`, titled `Review: …`.
- Teach before you test: the body explains the idea with small examples before the task asks for anything. Use second person, short paragraphs, and runnable snippets.

## Optional `learning.json`

A lesson may add `learning.json` beside `lesson.md` to make its teaching intent
explicit without changing its exercise or saved-code format:

```json
{
  "objectives": ["Trace the value reached through a pointer after an assignment."],
  "prerequisites": ["Declare an integer variable and call a function."],
  "concepts": ["c.pointer-addresses", "c.pointer-dereference"]
}
```

Each field is optional, but the file must contain at least one. Present fields
must be non-empty arrays of non-blank, distinct strings. Surrounding whitespace
is trimmed; unknown fields, malformed JSON and invalid concept IDs fail loading
for published lessons. Draft lessons and courses remain excluded before their
metadata is loaded. Existing lessons need no sidecar and retain their current
shape. No lesson IDs, difficulty, XP or progress records change.

- **Objectives** describe observable things the learner should be able to do.
  Prefer "trace", "predict", "debug" or "implement" over "understand". A coding
  pass does not establish an explanation objective unless that explanation is
  assessed separately.
- **Prerequisites** name prior knowledge in plain language. They are authoring
  guidance, not access restrictions or assumptions that a learner has mastered
  an earlier lesson.
- **Concepts** map the lesson to stable, lowercase namespaced IDs. Use periods
  between namespace segments and hyphens within words, for example
  `c.pointer-addresses`; a single tag such as `pointers` is not a concept ID.
  Reuse an existing concept's ID rather than inventing a synonym. Do not rename
  an ID when changing a lesson title. These mappings are not persisted mastery
  scores or evidence that a learner has retained or transferred a skill.

The first mappings define `c.pointer-addresses` (pointer values as addresses),
`c.pointer-dereference` (reading or writing through a pointer), `c.pass-by-value`
(copied arguments), `c.array-indexing` (locating contiguous elements),
`c.array-decay` (array expressions becoming element pointers), and
`c.array-bounds` (keeping accesses within the available elements).

When authoring or revising a lesson, review objectives and prerequisites alongside
the explanation, real-world relevance, worked example, guided and independent
practice, common misconceptions, retrieval question and optional transfer task.
Use the parts that help teach this lesson; there are no mandatory word counts
or requirements to repeat sections a short lesson does not need. Prioritise
advanced lessons that assume unexplained knowledge before adding more content.
Review the resulting teaching with learners; metadata alone does not validate
educational quality or learning outcomes.

## `task.md` and `hints.md`

`task.md` states exactly what to write: function signatures, input and output formats, edge cases the tests will exercise. Everything the hidden tests demand must be derivable from the task.

The task strip above the editor shows the task's first paragraph and, when that paragraph ends in a colon, the block it introduces if it is short (a code block of up to 8 lines, up to 4 list items, at most 280 characters); the rest is behind "Full task". In a `mode: stdout` lesson, a fenced block right after a sentence that ends in a colon and mentions printing or output is also shown as "Expected output" in the Output panel, next to what Run printed. So open with the objective, and put a short expected output right after an introducing colon.

`hints.md` needs **at least two hints**, ordered from a nudge to nearly the answer, separated by a line containing only `===`. They are served one at a time through `/api/hint`. Hints should not paste the full solution.

## Two kinds of exercise

### `mode: stdout`

The learner's program is run and its output compared with `cases.json`:

```json
[
  { "name": "3 by 4 grid", "expected": "   1   2   3   4\n…" },
  { "name": "1 by 1 grid", "set": { "rows": "1", "cols": "1" }, "expected": "   1\n" },
  { "name": "reads input", "stdin": "5\n", "expected": "25\n" }
]
```

**No hardcodable answers.** If the starter declares its inputs (`int rows = 3;`), a learner could print the expected text and pass. Defend against it:

- Add cases with `"set": { "name": "value" }`. The runner rewrites the first declaration of each named variable in the learner's source (`=`, `:=`, type annotations, comma declarations and quoted values are handled) and recompiles before running. If a variable is missing the case fails with a "keep the starter's variables" message.
- Use at least two variants and include edge values (0, an exact multiple, negatives).
- Tell the learner in `task.md` that other values will be tried.
- Lessons that read `stdin` vary `stdin` per case instead.
- Stdout lessons with nothing to vary (fixed text, hello-world lessons, FizzBuzz) cannot be protected this way; prefer a harness lesson when you can.

`npm run check:set-values` and `npm run check:stdout-order` guard the mechanism.

### `mode: harness`

A hidden test file calls the learner's code with many inputs:

| Language | Harness file | Shape |
|---|---|---|
| C | `tests.c` | Defines `main()`; call the learner's functions and report with `CHECK(name, condition, fmt, ...)`. The `CHECK` macro and prelude are injected by the runner; the harness is appended to the learner's file |
| Rust | `tests.rs` | `#[test]` functions appended to the learner's `main.rs` and run with `--test` |
| Go | `tests.go` | A `package main` file of `TestXxx` functions with its own imports; built as `bm_test.go` and run with `-test.v` |
| Assembly | `tests.c` | A C file declaring the learner's functions `extern`, with its own `main`; linked against the assembled `starter.s` |
| Kernel | `tests.c` | Appended to the learner's `kernel.c`; defines `kmain()` and inspects real hardware state in QEMU. Keep timing assertions loose |

Write harnesses so that:

- **Test names are stable and deterministic.** The server requires the learner's run to produce exactly the ordered list of names the reference solution produces. Do not build names from random values or timing.
- **Several different inputs** are exercised, including edge cases. A function that returns a constant must fail.
- **Failures explain themselves**: say what was expected and what was received (`"got %d"`). This is what the learner reads.
- **Expected values are independent.** Prefer fixed vectors or a separate reference over comparing two things the learner wrote.
- The starter must **compile but fail**; the solution must pass every test.

### Drivers: external transcript verdict (C and assembly)

A C or assembly harness lesson can ship `driver.c` instead of `tests.c`. Prefer it for new C/assembly function exercises and when you rewrite one: a `tests.c` decides pass or fail inside the learner's process, which a determined learner can forge (`docs/security.md`, L1); a driver never decides anything. It calls the learner's functions and records what went in and what came out; the runner links the same driver with the reference solution, runs learner and reference programs with the same fresh random seed in separate sandboxes, and compares the two record streams. A check passes when the learner's records equal the reference's. You never write expected values.

The driver is its own C translation unit, linked with the learner's object (C `main` is renamed). It can't see the learner's declarations, so it declares the functions it calls, and any struct it passes, itself, exactly as the starter does. For assembly it declares the existing exported System V function ABI with `extern`; the assembly source is assembled alone before driver material is placed in its directory. Assembly links without PIE so existing absolute references remain valid. UBSan can instrument C learner code, but does not instrument assembly. This is external verification of recorded behavior, not memory isolation between the adapter and learner functions. The runner prepends a prelude (`VERDICT_PRELUDE` in `src/lib/verdict.ts`) that provides:

| Macro | Meaning |
|---|---|
| `BM_DRIVER { ... }` | The driver's body (instead of `main`). |
| `BM_CASE("name")` | Starts a fixed edge case. On failure the learner sees the input, the expected values and their values. |
| `BM_SEEDED("name")` | Starts a seeded case. On failure the learner sees the input and their values, never the expected ones. |
| `BM_IN_I / BM_OUT_I(label, v)` | A signed integer (any integer type, as `int64_t`). `_U` for unsigned, `_F` for a `double` (compared bit for bit). |
| `BM_IN_S / BM_OUT_S(label, s)` | A NUL-terminated string, or `NULL`. |
| `BM_IN_BYTES / BM_OUT_BYTES(label, p, n)` | `n` raw bytes. |
| `BM_IN_ARR / BM_OUT_ARR(label, arr, n)` | `n` signed integers from any integer array. `_UARR` for unsigned. |
| `bm_int(lo, hi)`, `bm_rand()`, `bm_fill(arr, n, lo, hi)` | The seeded generator (splitmix64): an `int64_t` in `[lo, hi]`, a raw `uint64_t`, an array filled with `bm_int`. |

`IN` records are the arguments; emit them **before** the call. `OUT` records are what you observe afterwards: the return value, the memory a pointer argument points to, an array that must stay unchanged. Labels are what the learner reads (`"array_max(a, n)"`, `"arr afterwards"`). For a struct, record each field you care about with its own label (`"p.x"`, `"p.y"`); never record pointers, padding or uninitialised memory, which differ between runs.

```c
int array_max(int a[], int n);

BM_DRIVER {
    int d[4] = {-9, -3, -7, -20};
    BM_CASE("array_max works when all are negative");
    BM_IN_ARR("a", d, 4);
    BM_IN_I("n", 4);
    BM_OUT_I("array_max(a, n)", array_max(d, 4));

    int r[20];
    int n = (int)bm_int(1, 20);
    bm_fill(r, n, -500, 500);
    BM_SEEDED("array_max of a random array");
    BM_IN_ARR("a", r, n);
    BM_IN_I("n", n);
    BM_OUT_I("array_max(a, n)", array_max(r, n));
}
```

Rules:

- **Names and order are fixed.** Every run must produce the same list of checks in the same order whatever the seed: don't build names from random values, and don't skip or add checks depending on the seed or on the learner's results.
- **Never branch on the learner's results, and never draw random numbers after a call depending on what it returned.** The learner's run and the reference run must feed identical inputs; a difference is reported as tampering.
- Keep fixed edge cases for the classic traps (0, empty, one element, all negative, the extreme value, the maximum in the first and in the last place) and add seeded cases for the general behaviour, so neither hardcoding the visible edge cases nor a constant answer passes. Pick seeded ranges that can't overflow.
- Say in `task.md` that the functions are also tried on fresh random inputs.
- Undefined behaviour in the learner's code (UBSan), a crash or a timeout fails the check it happened in and every later one.

`npm run verify:content` checks a driver lesson more strictly: the solution passes under two different seeds, the driver has both fixed and seeded cases, the seeded records change with the seed while the list of names doesn't, and a stub with every function returning zero fails. The driver and the solution are server-only; neither reaches the learner's sandbox or the browser. Challenges still use `challenge-tests.c`.

## Challenges

An optional harder variant, unlocked once the lesson is passed and worth half XP. Add `challenge.md` (the brief) plus `challenge-starter.*`, `challenge-solution.*` and `challenge-tests.*` (or `challenge-cases.json`). The challenge's exercise id is `<lesson id>#challenge`. It must require more reasoning than the lesson: the verifier checks that the challenge solution passes **and that the plain lesson solution does not**.

## Practice (tap and drag)

A lesson may add `practice.json` beside `solution.*`: a short exercise for phones that needs no typing. It pays a quarter of the lesson's XP (minimum 1) once, and never replaces the coding task. Its progress id is `<lesson id>#practice`. The loader validates the file and fails the build on a malformed one.

Common fields: `kind` (`parsons`, `blanks`, `predict`, `bug`, `choice`, `typed`, `match`, `categorise`, `order` or `numeric`), `prompt` (short markdown, at most 600 characters) and optional `explain` (shown only after a correct answer). The browser never receives answers, the canonical order or blank values.

```jsonc
// parsons: put the lines in order. Lines keep their own indentation.
{ "kind": "parsons", "prompt": "...", "lines": ["...", "..."], "distractors": ["..."],
  "base": "int main(void) {\n{{code}}\n}",   // optional: source around the lines, {{code}} once; default is the lines alone
  "runTests": true }                          // optional, default true; false means only the canonical order counts

// blanks: fill {{0}}..{{n-1}} (each exactly once) from a tray; the template is the whole file
{ "kind": "blanks", "prompt": "...", "template": "int *p = {{0}}x;", "tokens": ["&", "*", "x"], "answers": ["&"] }

// predict: one question ...
{ "kind": "predict", "prompt": "...", "code": "...", "choices": ["1", "2"], "answer": 1 }
// ... or a trace of steps, each its own question
{ "kind": "predict", "prompt": "...", "trace": [{ "label": "after line 3, x is", "choices": ["1", "2"], "answer": 0 }] }

// bug: tap the faulty line (1-based); `explain` is required
{ "kind": "bug", "prompt": "...", "code": "...", "bugLine": 7, "explain": "..." }
{ "kind": "choice", "prompt": "...", "code": "(optional)", "choices": ["...", "..."], "answer": 1 }            // answer: [0, 2] makes it select-all
{ "kind": "typed", "prompt": "...", "code": "(optional)", "accepted": ["14"], "caseSensitive": false }       // short typed answer; spaces are collapsed
{ "kind": "match", "prompt": "...", "pairs": [{ "left": "%d", "right": "an int" }, { "left": "%c", "right": "a character" }] }
// categorise: sort 3-10 items into 2-4 buckets (bucket = 0-based index). Items are shown in authored order, so mix them; verify:content fails a list grouped bucket by bucket
{ "kind": "categorise", "prompt": "...", "buckets": ["Stack", "Heap"], "items": [{ "text": "a local int", "bucket": 0 }, { "text": "a malloc'd block", "bucket": 1 }, { "text": "a parameter", "bucket": 0 }] }
// order: 3-8 plain-text steps, listed in the correct order; the learner gets them shuffled and moves them up and down
{ "kind": "order", "prompt": "...", "items": ["SYN", "SYN-ACK", "ACK"] }
// numeric: a typed number. Decimal, 0x, 0b and 0o are accepted, with _ or thousands commas; tolerance is an absolute +/-, default 0; unit is shown after the box
{ "kind": "numeric", "prompt": "...", "code": "(optional)", "answer": 4096, "tolerance": 0, "unit": "bytes" }
```

Write `order` items so exactly one order is right: if two steps could swap (two independent `add`s), the question is ambiguous. A `numeric` answer that the prompt already states in another base is a conversion question, which is the point: the checker refuses a right value typed as a 0x, 0b or 0o literal in the same base as one in the prompt or code (copying `0xB4` back for "What is `0xB4` in decimal?"), and asks for another base. One that can be typed without working (asking for 100 in binary, where `100` is also accepted) is not.

A trace label may start with the register or stack slot it fills in square brackets, for example ``"[rax] after `add rax, rsi`"``. The learner sees a register panel (a name starting with `stack` or `mem` goes in the stack column, anything else is a register), fills each cell by tapping a value or dragging it onto the highlighted cell, and the latest answer for a name is what the cell shows. A backticked snippet in the label highlights the first `code` line containing it. Labels without a prefix get a "step N" cell. Keep `code` to the few instructions being traced.

Rules: a distractor must not equal a correct line; `answers` must be drawn from `tokens` (one token per slot); `answer` and `bugLine` must be in range. For parsons and blanks the assembled source is also what the lesson's hidden tests run against: `verify:content` requires the canonical answer to pass them, every distractor (inserted after the first line) to fail, and a reversed order to fail. A learner's non-canonical arrangement is accepted if it passes the same tests. Stdout lessons that use `set` variables need the variables to survive in the assembled source. Set `"runTests": false` for a fragment that cannot run on its own.

In the lesson workspace a lesson with `practice.json` gets a "Practice" tab beside "Code"; the editor stays mounted behind it. `PracticePanel` (`src/components/practice/practice-panel.tsx`) shows the prompt, the practice XP against the full task's XP, the Check button (it posts to `/api/practice`), feedback and the reward. Each kind is a component registered in `src/components/practice/registry.ts` (`practiceKinds`), receiving `KindProps` from `types.ts` and reporting its current submission through `onAnswer`. Parsons: tap a line to add it, drag the grip or press and hold a line to reorder, or use the Move up / Move down / Remove buttons (Alt+Arrow also moves the focused line). Blanks: tap a blank then a piece, tap pieces to fill the next blank, tap a filled blank to clear it, or drag a piece onto a blank. Authors: keep each line short (the board scrolls sideways on phones) and give blanks at most a handful of slots.

### Review questions (`quiz.json`)

Review cards (`/review`) test recall with a real question, not a self-grade. A lesson's deck is its `practice.json` plus an optional `quiz.json`: an array of 1-12 questions in the same shapes as `practice.json`, any kind. `quiz.json` questions pay no XP and appear only on review cards; one is picked each time the lesson comes due. Write questions that need recall of the idea (a value, a keyword, the faulty line, a prediction), not ones that restate the lesson heading, and give each an `explain`. `verify:content` checks that the canonical answer is accepted and that the public view hides answers. Lessons without a deck fall back to a card that opens the coding review.

Lesson types for the `?type=` filter are derived, not authored: `lesson` (or `review` for `kind: review`, `theory` for `kind: theory`), plus `challenge` when `challenge.md` exists, plus the practice `kind` (`lessonTypes()` in `src/lib/curriculum/lesson-types.ts`).

## Theory lessons (`kind: theory`)

A theory lesson teaches ideas with no code: short reading sections, each followed by questions. It has only `lesson.md` and `checks.json` (no `task.md`, starter, solution, hints, `practice.json`, `quiz.json` or challenge; the loader rejects them). Use it before code lessons that need a mental model first, or for ideas that are not practised by writing a program. A whole track may consist of theory lessons; it still sets a `language`, which picks the syntax colouring of code in questions.

```markdown
---
title: How computers store numbers
summary: One sentence, also the meta description.
minutes: 12
difficulty: easy          # easy or medium; verify:content fails hard and impossible
tags: number-bases, basics
id: first-steps/how-numbers-are-stored
kind: theory
---
Opening: why this matters and what the learner already knows that it builds on.

## First idea
One idea per section, with a worked example.

<!-- check -->

## Second idea
...

<!-- check -->

## Summary
```

```jsonc
// checks.json: one group of 1-3 questions per <!-- check --> marker (20 at most in all), plus an optional pretest
{ "pretest": { "kind": "choice", ... },
  "checks": [ [ { "kind": "numeric", ... }, { "kind": "match", ... } ], [ { "kind": "order", ... } ] ] }
```

Questions use the `practice.json` shapes, limited to the kinds that need no code run: `choice`, `typed`, `match`, `predict`, `categorise`, `order` and `numeric`. Every question needs `explain`. The page shows the pretest first, then each section followed by its checks, then a progress panel. The learner answers, says how sure they are (Guessing, Fairly sure or Certain), and checks; a wrong answer can be retried after rereading. The lesson passes, with the lesson's normal XP, once every check has been answered correctly. Answers are checked by `/api/theory`, which records right answers in the progress document's `theorySolved` (only that route writes it) and passes the lesson through `recordAttempt`. Signed-out visitors can answer but nothing is saved. The checks become the lesson's review deck, so they come back on review cards. Check indices count across groups in reading order; append new checks rather than reordering, or saved answers point at different questions.

Why this shape. Each feature follows a well-replicated finding, and authors should keep to it:

- **Retrieval practice** (Roediger and Karpicke, 2006): answering a question strengthens memory more than rereading. Every section ends in questions, not a summary to reread.
- **Segmenting** (Mayer's multimedia learning principles): short sections, each with one idea, are learned better than one long text. `verify:content` flags sections over about 450 words.
- **Pretesting** (Richland, Kornell and Kao, 2009): guessing before learning improves later recall, even when the guess is wrong. The pretest is about the lesson's central idea, never counts and never reveals the answer when wrong.
- **Elaborative feedback** (Shute, 2008): feedback that says why helps more than right or wrong alone, so every question has `explain`.
- **Hypercorrection** (Butterfield and Metcalfe, 2001): errors made with high confidence are corrected better once feedback is given. A confident wrong answer gets a prompt to look closer, and it brings the lesson's first review forward to one day.
- **Spacing** (Cepeda et al., 2006): the checks return as review cards on the usual review schedule.

Write questions that need recall or application of the idea to a new example (a value, a classification, an order, a prediction), never ones that restate a heading. Make distractors real misconceptions. Use a mix of kinds.

## Drafts

Work in progress can live in the repo without being published:

- `"draft": true` in `track.json` hides the whole course.
- `draft: true` in a lesson's frontmatter hides one lesson in an otherwise published course.

Drafts are excluded from the catalogue, search, recommendations, static routes and exercise lookup, and from `npm run verify:content`. To verify a draft, run the verifier on a working copy with the flag cleared, then remove the flag in the real tree once it passes. Anything *not* marked draft is published, and a missing file in published content is a hard error (so a broken lesson can't silently vanish).

## Stable ids

Learner progress is keyed by lesson id. Therefore:

- **Never change** a published lesson's folder slug or `id:`.
- Renumbering the `NN-` prefixes is safe and is how you insert a lesson mid-track.
- `npm run check:ids` compares ids against `content/.lesson-ids.json` (and `origin/main` when available) and fails if one has disappeared. New ids are allowed; add them to the snapshot with `npm run check:ids -- --update` and confirm the diff only adds lines.

## Rewriting a published lesson

Saved code is a single field on the learner's progress record (and a draft in their browser). If you change a lesson so that code written for the old version no longer makes sense as a starting point, add `revision: 2` (then 3, and so on) to its `lesson.md` frontmatter. Keep the id and difficulty.

- Learners whose saved code predates the revision open the **new starter**. Their old code is not lost: it is moved to `previousCode` on their progress record the first time they save or press Test, and the editor shows it in a collapsed "previous version" note with a copy button.
- Browser drafts for a revised lesson use a separate key (`…:r2`), so an old draft never becomes the starting point. The note also shows the old local draft.
- A lesson that was already **passed** stays passed, and its XP is unchanged. Review mode always starts from the starter, so it is unaffected.
- The revision does not change the lesson's difficulty or id, and `recompute-xp` is not needed.

Do not bump `revision` for wording changes, new diagrams or extra cases that the old solution still passes.

## Security content

Security lessons use **synthetic data and simulated systems only**: fictional targets, fictional advisory ids, inert bytecode formats, in-memory state machines. They never connect to real hosts, and a lesson must not need broader sandbox privileges. State each lesson's model boundaries honestly in its `task.md` or the track `description` ("a model of control-flow overwrite, not a native exploit"). Per-track notes: [security-labs.md](security-labs.md), [offensive-infrastructure-lab.md](offensive-infrastructure-lab.md), [toy-maldev.md](toy-maldev.md).

## Legal pages

`content/legal/*.md` describe what the code actually stores. When a change adds stored data, a cookie, or a `localStorage` key, update the relevant notice **and** bump `SITE.legal.lastUpdated` in `src/lib/site.ts`. Bump it whenever anything under `content/legal/` changes.

## Verifying your work

```bash
npm run verify:content -- <track>   # every solution passes; every starter compiles but fails; summaries ≤ 160 chars; ≥ 2 hints; ids unique
npm run verify:content              # the whole curriculum (needs gcc, rustc, go, bubblewrap, qemu-system-x86_64)
npm run check:ids                   # no published id disappeared
npm run check:learning              # prerequisites, recommendations and long courses still resolve
npm run check:curriculum            # draft isolation and strict loading
```

If `qemu-system-x86_64` is missing, `verify:content -- osdev` reports a bare "triple fault" for every lesson. Run it before a pull request, and run `npm run recompute-xp` (site stopped) if you changed a difficulty or removed a `practice.json` on a database with real learners.

## Teaching rules for beginner courses

These apply to `first-steps`, `c-data`, `c-memory` and any later beginner course. They exist so that learners practise designing programs and understanding the machine, not only filling in pre-designed functions.

### Fading the scaffolding

Split each course into thirds by lesson order. Review lessons do not count towards the final third.

| Third | What the starter gives | Typical mode |
|---|---|---|
| First | The function signature **and** `main` | harness, or stdout with a filled-in `main` |
| Middle | The signature only; the learner writes any `main` they want | harness |
| Final | At least some **design** lessons (below) | stdout |

A **design lesson** is `mode: stdout` with a prose spec. The starter holds `#include` lines and perhaps a comment; the learner chooses the functions and writes `main`. Edge cases must still be derivable from the spec, but the spec describes behaviour in prose ("an empty list prints nothing, not a blank line") rather than listing each case. Vary `stdin` per case (never `set`, because there are no declared inputs), include edge inputs and one long input, and tell the learner that other inputs are tried. Name the design-recipe steps the lesson expects them to use. Tag the lesson `design` (or `transfer`): `verify:content` then accepts a starter that fails only because it has no `main()` yet; any other compile failure in a starter is still an error.

When an existing lesson is converted to a design lesson, keep its id and difficulty. If the learner's old code would no longer fit the new starter (a harness lesson becoming a stdout lesson, or a different program), bump the lesson's `revision` (see "Rewriting a published lesson"). If the expected output is unchanged and the old solution still passes the same cases, no bump is needed.

### The notional machine

Any lesson that introduces variables, function calls, arrays, pointers or the heap includes:

1. A short **What's in memory** section: a text diagram of the stack frames and/or the heap at a named line of the example (addresses may be invented but must be consistent, and must say so).
2. At least one **trace-style `predict` question** in `practice.json` (a `trace` of steps, each asking what a variable or slot holds after a line). If the lesson already has a `practice.json`, add the trace to `quiz.json` (it also gives review cards more variety). If it has none, create a `practice.json` for the trace, so the question appears in the lesson itself.

Show the call stack explicitly at least once per course: a call, the new frame with its parameters and locals, and the return that discards it.

### Design recipe

Design lessons, and any lesson that asks the learner to plan, refer to these steps by name:

1. **Understand the problem.** Say it back in your own words; what goes in, what comes out?
2. **Write examples.** Two or three inputs with the output you expect, including an empty or extreme one.
3. **Choose signatures.** Decide which functions you need, with their parameters and return types, before writing bodies.
4. **Plan.** Pick the pattern (below) and sketch the steps in comments.
5. **Code.** Fill in one function at a time.
6. **Test.** Run your examples; change one thing at a time when something is wrong.

### Named patterns

Lessons refer to these by name and link the first lesson that introduces each. Do not invent synonyms.

- **Accumulator:** a variable that starts at a neutral value (0, 1) and is updated once per item (sum, product, longest).
- **Counter:** an accumulator that adds 1 when a condition holds.
- **Search:** walk the items until one matches; report where, or that none did.
- **Filter:** walk the items and keep, print or count only those that meet a condition.
- **Sentinel loop:** repeat until a special value or the end of input says stop (`EOF`, `'\0'`, `NULL`, 0).
- **Parse-validate-use:** read raw input, check it is well-formed (and say so if not), and only then compute with it.

## Design guidance

- Prefer harness lessons and deterministic simulations (fake clocks, allocators, devices, networks, schedulers) over timing assertions. A timing check alone never establishes a general performance claim.
- Give each lesson a concrete learning outcome and an observable completion condition. Explanations, code review and "teach-back" tasks cannot be graded by output alone; do not pretend they can.
- Vary hidden inputs and failure schedules instead of testing a single path.
- Include a public example the learner can actually run (a `main` that exercises the function) so they can explore before testing.
- Check that new exercises don't need toolchain features the runner lacks. For example, C cannot be linked into Rust or Go lessons today ([language-interop-feasibility.md](language-interop-feasibility.md)).
- Record the limits of any simulation: a model demonstrates its stated model, not a real system.

## Glossary

The first use of each term in `src/lib/glossary.ts` is linked automatically in a lesson's body and task, to the term's page at `/glossary/<id>` (opened in a new tab), so don't add those links by hand. When a lesson introduces a technical term that isn't listed, add it there with a plain one-line `definition`, a `category` (one of `CATEGORIES` in the same file), and, if one exists, the `lesson` that teaches it. Give ambiguous words a `tracks` list.

Every term also needs a full explanation in `content/glossary/<id>.md`, written as a short lecture: an opening that says what it is and why it matters, then `##` sections such as how it works, a worked example with code, common mistakes, and where it comes up in the courses. Start the file with frontmatter listing at least two related term ids:

```markdown
---
related: stack, heap, pointer
---
```

Don't use a `#` heading (the page supplies the `<h1>`). Other terms in the explanation are linked automatically. `/glossary` lists every term with search, category and course filters; the courses a term "comes up in" are worked out from where lessons use it. `npm run check:glossary` (also run by `npm run test:unit`) fails if a term has no explanation, an explanation is under 250 words, a related term or linked lesson doesn't exist, or a file has no matching term.

## Helpful before this lesson

Add `helpful` to a lesson's `learning.json` to suggest up to three lessons to read first: `[{ "lesson": "track/slug", "why": "few words" }]`. They appear in a collapsed section on the lesson page and lock nothing. Choose lessons this one really depends on, not every lesson that shares a term.
