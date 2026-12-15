"use client";

import { useState } from "react";

/** Copies a lesson code block. Server-rendered markdown passes the block's text in, so it never reads the DOM. */
export function CopyCode({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}
      className="min-h-8 rounded-md px-2 text-xs text-muted hover:bg-surface hover:text-text"
    >
      {copied ? "Copied" : "Copy"}
      <span className="sr-only" aria-live="polite">{copied ? " to clipboard" : ""}</span>
    </button>
  );
}
