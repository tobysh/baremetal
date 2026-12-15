"use client";

import { useId, useState } from "react";
import { highlight } from "./highlight";
import type { KindProps } from "./types";

/** Type a number. Decimal, 0x hex, 0b binary and 0o octal are all accepted; the server parses and checks it. */
export default function NumericPractice({ practice, language, locked, onAnswer }: KindProps<"numeric">) {
  const [value, setValue] = useState("");
  const id = useId();
  const hint = useId();
  return (
    <div>
      {practice.code && <pre tabIndex={0} className="overflow-x-auto rounded-xl border border-line-strong bg-[var(--code-bg)] p-3 font-mono text-[13px] text-[var(--code-text)]"><code>{highlight(practice.code, language)}</code></pre>}
      <label htmlFor={id} className="mt-3 block text-xs text-muted">Your answer</label>
      <div className="mt-1 flex items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="text"
          aria-describedby={hint}
          value={value}
          readOnly={locked}
          maxLength={80}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => { setValue(e.target.value); onAnswer(e.target.value.trim() ? e.target.value : null); }}
          className="min-h-11 w-full max-w-xs rounded-lg border border-line-strong bg-surface px-3 font-mono text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
        {practice.unit && <span className="text-sm text-muted">{practice.unit}</span>}
      </div>
      <p id={hint} className="mt-1 text-xs text-muted">Decimal, or hex with 0x, binary with 0b, octal with 0o.</p>
    </div>
  );
}
