import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { GLOSSARY } from "../../src/lib/glossary";
import { remarkGlossary } from "../../src/lib/glossary-links";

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
  const urls = JSON.stringify(tree).match(/\/glossary#[\w-]+/g);
  assert.deepEqual(urls, ["/glossary#stack-frame", "/glossary#stdin", "/glossary#u16"]);
});
