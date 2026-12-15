"use client";

import { useEffect, useRef, useState } from "react";
import type { KindProps } from "./types";

/**
 * Put steps in order with "move up" and "move down" buttons, so it works without dragging and with a keyboard or screen
 * reader. Focus follows the moved step. The submission is the step texts in the chosen order.
 */
export default function OrderPractice({ practice, locked, onAnswer }: KindProps<"order">) {
  const [items, setItems] = useState<string[]>(practice.items);
  const [moved, setMoved] = useState<{ text: string; dir: "up" | "down" } | null>(null);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const [touched, setTouched] = useState(false);

  // Nothing is reported until the first move: the public shuffle never equals the answer (see `shuffled`).
  useEffect(() => {
    if (!moved) return;
    // Keep focus on the moved step: the same button if it can still move that way, otherwise its other button.
    const same = refs.current.get(`${moved.text}:${moved.dir}`);
    const other = refs.current.get(`${moved.text}:${moved.dir === "up" ? "down" : "up"}`);
    (same && !same.disabled ? same : other)?.focus();
  }, [moved, items]);

  function move(i: number, dir: -1 | 1) {
    if (locked) return;
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = items.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
    setTouched(true);
    setMoved({ text: items[i], dir: dir < 0 ? "up" : "down" });
    onAnswer(next);
  }

  return (
    <div>
      <p className="text-xs text-muted">Move each step up or down until the list is in order, first at the top.</p>
      <ol className="mt-2 grid gap-2">
        {items.map((text, i) => (
          <li key={text} className="flex items-center gap-2 rounded-lg border border-line-strong bg-surface p-2">
            <span aria-hidden="true" className="w-6 shrink-0 text-center font-mono text-xs text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1 text-sm break-words">{text}</span>
            <span className="flex shrink-0 gap-1">
              <button type="button" ref={(el) => { if (el) refs.current.set(`${text}:up`, el); else refs.current.delete(`${text}:up`); }} aria-label={`Move “${text}” up`} disabled={i === 0} aria-disabled={locked || i === 0} onClick={() => move(i, -1)} className="grid size-11 place-items-center rounded-md border border-line-strong hover:bg-surface-2 disabled:opacity-30 sm:size-9">↑</button>
              <button type="button" ref={(el) => { if (el) refs.current.set(`${text}:down`, el); else refs.current.delete(`${text}:down`); }} aria-label={`Move “${text}” down`} disabled={i === items.length - 1} aria-disabled={locked || i === items.length - 1} onClick={() => move(i, 1)} className="grid size-11 place-items-center rounded-md border border-line-strong hover:bg-surface-2 disabled:opacity-30 sm:size-9">↓</button>
            </span>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">{touched && moved ? `“${moved.text}” moved ${moved.dir}. Now step ${items.indexOf(moved.text) + 1} of ${items.length}.` : ""}</p>
    </div>
  );
}
