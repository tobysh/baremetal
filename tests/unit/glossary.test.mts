import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { GLOSSARY } from "../../src/lib/glossary";
import { glossaryProblems } from "../../src/lib/glossary-entries";
import { remarkGlossary, termsUsedIn } from "../../src/lib/glossary-links";

test("every linked lesson exists", () => {
  for (const t of GLOSSARY) {
    if (!t.lesson) continue;
    const [track, slug] = t.lesson.split("/");
    assert.ok(existsSync(`content/${track}`) && readdirSync(`content/${track}`).some((d) => d.replace(/^\d+-/, "") === slug), `${t.term}: ${t.lesson}`);
  }
});

test("links the first use only, preferring the longer term and skipping headings", () => {
  const text = (value: string) => ({ type: "text", value });
  const tree = {
    type: "root",
    children: [
      { type: "heading", children: [text("Stdin")] },
      { type: "paragraph", children: [text("A stack frame, then stdin and stdin."), { type: "inlineCode", value: "u16" }] },
    ],
  };
  remarkGlossary({ track: "asm-systems" })(tree);
  const urls = JSON.stringify(tree).match(/\/glossary\/[\w-]+/g);
  assert.deepEqual(urls, ["/glossary/stack-frame", "/glossary/stdin", "/glossary/u16"]);
});

test("every term has a full explanation with valid related terms", () => {
  assert.deepEqual(glossaryProblems(), []);
});

test("a glossary page links other terms but never itself", () => {
  const tree = { type: "root", children: [{ type: "paragraph", children: [{ type: "text", value: "A stack frame lives on the stack." }] }] };
  remarkGlossary({ exclude: "stack-frame" })(tree);
  assert.deepEqual(JSON.stringify(tree).match(/\/glossary\/[\w-]+/g), ["/glossary/stack"]);
});

test("term usage ignores fenced code and respects track limits", () => {
  assert.ok(termsUsedIn("Push it onto the stack.", "c-memory").has("stack"));
  assert.ok(!termsUsedIn("```c\n// the stack\n```", "c-memory").has("stack"));
  assert.ok(!termsUsedIn("Push it onto the stack.", "go-services").has("stack"));
});
