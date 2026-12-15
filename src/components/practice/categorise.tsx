"use client";

import { useState } from "react";
import type { KindProps } from "./types";

/**
 * Sort items into groups. Each item has one button per group (a radio group), which works the same with a mouse, touch,
 * keyboard or screen reader. The submission is the chosen group index for each item, in item order.
 */
export default function CategorisePractice({ practice, locked, onAnswer }: KindProps<"categorise">) {
  const { buckets, items } = practice;
  const [picked, setPicked] = useState<(number | null)[]>(() => items.map(() => null));

  function choose(item: number, bucket: number) {
    if (locked) return;
    const next = picked.map((v, i) => (i === item ? bucket : v));
    setPicked(next);
    onAnswer(next.every((v) => v !== null) ? (next as number[]) : null);
  }

  return (
    <div>
      <p className="text-xs text-muted">Choose a group for every item. Groups: {buckets.join(", ")}.</p>
      <ul className="mt-2 grid gap-2">
        {items.map((text, i) => (
          <li key={i} className="rounded-lg border border-line-strong bg-surface p-3">
            <p id={`cat-item-${practice.id}-${i}`} className="text-sm">{text}</p>
            <div role="radiogroup" aria-labelledby={`cat-item-${practice.id}-${i}`} className="mt-2 flex flex-wrap gap-2">
              {buckets.map((b, j) => {
                const on = picked[i] === j;
                return (
                  <button
                    key={j}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-disabled={locked}
                    onClick={() => choose(i, j)}
                    className={`min-h-11 rounded-lg border px-3 text-sm sm:min-h-9 ${on ? "border-accent bg-accent-soft font-medium ring-1 ring-accent" : "border-line-strong bg-surface hover:bg-surface-2"}`}
                  >
                    {b}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
