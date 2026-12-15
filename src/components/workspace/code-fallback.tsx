import { Fragment } from "react";

/**
 * Static stand-in for the lazy CodeMirror editor (server render, hydration and while the editor chunk and grammar load),
 * laid out like the editor so the swap neither shifts nor flashes: same font, line height, 12px vertical padding, line
 * number gutter and active first line. The sizes mirror `makeTheme` in code-editor.tsx and CodeMirror's base theme
 * (gutter numbers in `monospace` at line-height 1.4, padding 0 3px 0 5px, min-width 20px, plus 4px after the gutter;
 * lines padded 0 2px 0 6px). No "use client": the lesson page's server skeleton uses it too.
 */
export function CodeFallback({ code, fontSize = 15, tabWidth = 4, wrap = false }: { code: string; fontSize?: number; tabWidth?: number; wrap?: boolean }) {
  const lines = code.split("\n");
  return (
    <div className="h-full overflow-auto bg-[var(--code-bg)] text-[var(--code-text)]" style={{ fontSize, tabSize: tabWidth }}>
      <pre className={`grid py-3 font-mono leading-[1.65] ${wrap ? "grid-cols-[auto_minmax(0,1fr)]" : "min-w-max grid-cols-[auto_1fr]"}`}>
        {lines.map((line, i) => (
          <Fragment key={i}>
            <span
              aria-hidden="true"
              style={{ fontFamily: "monospace" }}
              className={`sticky left-0 min-w-6 select-none pl-[5px] pr-[7px] text-right leading-[1.4] ${i === 0 ? "bg-[var(--code-active)] text-[var(--code-text)]" : "bg-[var(--code-bg)] text-[var(--code-muted)]"}`}
            >
              {i + 1}
            </span>
            <span className={`min-h-[1.65em] pl-[6px] pr-[2px] ${wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre"}${i === 0 ? " bg-[var(--code-active)]" : ""}`}>{line}</span>
          </Fragment>
        ))}
      </pre>
    </div>
  );
}
