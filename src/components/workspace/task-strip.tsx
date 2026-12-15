"use client";

import { useId, useState, type ReactNode } from "react";
import { MiniMarkdown } from "./mini-markdown";

/** Splits markdown into blocks at blank lines, keeping fenced code blocks whole. */
function blocksOf(markdown: string) {
  const blocks: string[] = [];
  let current: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (line.trimStart().startsWith("```")) fenced = !fenced;
    if (!fenced && line.trim() === "") {
      if (current.length) blocks.push(current.join("\n"));
      current = [];
    } else current.push(line);
  }
  if (current.length) blocks.push(current.join("\n"));
  return blocks.filter((block) => !/^#{1,6}\s/.test(block));
}

/**
 * The opening of the task: its first paragraph, plus the block it introduces when that paragraph ends in a colon and the
 * block is short (the expected output, a few list items), since "print exactly:" means nothing without what follows.
 */
function taskLead(task: string) {
  const blocks = blocksOf(task);
  if (blocks.length < 2 || !blocks[0].trimEnd().endsWith(":")) return { lead: blocks[0] ?? "", more: blocks.length > 1 };
  const next = blocks[1];
  const lines = next.split("\n").length;
  const short = next.length <= 280 && (next.startsWith("```") ? lines <= 8 : /^\s*([-*]|\d+\.)\s/.test(next) ? lines <= 4 : lines <= 3);
  if (!short) return { lead: blocks[0], more: true };
  return { lead: `${blocks[0]}\n\n${next}`, more: blocks.length > 2 };
}

/**
 * The output a stdout lesson asks for, when its task states it as a fenced block right after a sentence ending in a
 * colon ("make the program print exactly these three lines:"). Shown next to the learner's output; null otherwise.
 */
export function expectedOutputOf(task: string): string | null {
  const blocks = blocksOf(task);
  for (let i = 0; i + 1 < blocks.length; i++) {
    const intro = blocks[i].trimEnd();
    const next = blocks[i + 1];
    if (!next.startsWith("```") || !intro.endsWith(":") || !/\b(print|output|show|display)/i.test(intro)) continue;
    const body = next.split("\n").slice(1);
    if (body.at(-1)?.trimStart().startsWith("```")) body.pop();
    return body.join("\n");
  }
  return null;
}

/**
 * The task's opening, pinned above the editor, with the full text one click away, so the learner sees what to write
 * (including a short expected output) without leaving the code. It grows to fit instead of scrolling; only a very
 * long full task scrolls. `actions` sit at the end of the header row.
 */
export function TaskStrip({ task, actions }: { task: string; actions?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { lead, more } = taskLead(task);
  return (
    <section aria-label="Task" className="mb-2 shrink-0 panel px-4 py-1.5 text-sm">
      <div className="flex items-start gap-3">
        <span className="shrink-0 py-2 font-semibold leading-5">Task</span>
        {/* A scroll container needs to be reachable by keyboard when it overflows. */}
        <div id={id} tabIndex={open ? 0 : -1} className={`min-w-0 flex-1 py-1.5 ${open ? "max-h-[45dvh] overflow-y-auto" : ""}`}>
          <MiniMarkdown text={open ? task : lead} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {more && (
            <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="min-h-9 whitespace-nowrap rounded-md px-2 text-xs text-accent hover:bg-surface-2">
              {open ? "Show less" : "Full task"}
            </button>
          )}
          {actions}
        </div>
      </div>
    </section>
  );
}
