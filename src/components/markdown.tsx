import type { ReactNode } from "react";
import { cacheLife } from "next/cache";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkGlossary } from "@/lib/glossary-links";
import { CopyCode } from "./copy-code";

type HastNode = { type: string; value?: string; tagName?: string; properties?: { className?: unknown }; children?: HastNode[] };
const textOf = (node: HastNode): string => node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");
const LANGUAGE_NAMES: Record<string, string> = { c: "C", rust: "Rust", rs: "Rust", go: "Go", asm: "Assembly", s: "Assembly", nasm: "Assembly", sh: "Shell", bash: "Shell", console: "Terminal", text: "", txt: "" };

/** A fenced block with its language (when the fence names one) and a copy button in the corner. */
function CodeBlock({ node, children }: { node?: HastNode; children: ReactNode }) {
  const code = node?.children?.find((c) => c.tagName === "code");
  const classes = code?.properties?.className;
  const fence = (Array.isArray(classes) ? classes : []).map(String).find((c) => c.startsWith("language-"))?.slice(9) ?? "";
  const language = fence in LANGUAGE_NAMES ? LANGUAGE_NAMES[fence] : fence;
  return (
    <div className="code-block">
      <div className="code-block-bar">
        {language && <span className="px-1 font-mono text-[11px] text-muted">{language}</span>}
        <CopyCode text={(code ? textOf(code) : "").replace(/\n$/, "")} />
      </div>
      <pre tabIndex={0}>{children}</pre>
    </div>
  );
}

/** The id a `##` heading gets, so pages can link to sections. */
export const headingId = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const plain = (node: ReactNode): string => typeof node === "string" || typeof node === "number" ? String(node) : Array.isArray(node) ? node.map(plain).join("") : "";

// Server component: markdown is rendered to HTML on the server, so neither the
// parser nor the content ships to the browser as JavaScript.
/**
 * `glossaryTrack` is the lesson's track slug; when given, technical terms link to the glossary in a new tab, so the
 * reader keeps their place and their code. `glossaryTerm` is set on a glossary page instead: every other term links,
 * in the same tab.
 */
type MarkdownProps = { children: string; className?: string; glossaryTrack?: string; glossaryTerm?: string };

/**
 * Cached: the output depends only on the props (glossary options included) and the files read at build time, so each
 * distinct text is parsed once per server process instead of on every request that renders it.
 */
export async function Markdown(props: MarkdownProps) {
  "use cache";
  cacheLife("max");
  return <MarkdownView {...props} />;
}

/** The uncached renderer, exported for the executable-markup fixtures (scripts/security/markdown.mts). */
export function MarkdownView({ children, className = "", glossaryTrack, glossaryTerm }: MarkdownProps) {
  const glossary = glossaryTrack ? { track: glossaryTrack } : glossaryTerm ? { exclude: glossaryTerm } : null;
  return (
    <div className={`prose ${className}`}>
      <ReactMarkdown
        remarkPlugins={glossary ? [remarkGfm, [remarkGlossary, glossary]] : [remarkGfm]}
        components={{
          // Page templates own the single <h1>; demote any stray one in content.
          h1: ({ children }) => <h2>{children}</h2>,
          h2: ({ children }) => <h2 id={headingId(plain(children))}>{children}</h2>,
          a: ({ href, title, children }) => {
            if (href?.startsWith("/glossary/")) {
              return (
                <a href={href} title={title} target={glossaryTrack ? "_blank" : undefined} className="term">
                  {children}
                </a>
              );
            }
            const external = href?.startsWith("http");
            return (
              <a href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {children}
              </a>
            );
          },
          pre: ({ node, children }) => <CodeBlock node={node as HastNode}>{children}</CodeBlock>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
