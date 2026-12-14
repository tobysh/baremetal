import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkGlossary } from "@/lib/glossary-links";

// Server component: markdown is rendered to HTML on the server, so neither the
// parser nor the content ships to the browser as JavaScript.
/** `glossaryTrack` is the lesson's track slug; when given, technical terms link to the glossary. */
export function Markdown({ children, className = "", glossaryTrack }: { children: string; className?: string; glossaryTrack?: string }) {
  return (
    <div className={`prose ${className}`}>
      <ReactMarkdown
        remarkPlugins={glossaryTrack ? [remarkGfm, [remarkGlossary, { track: glossaryTrack }]] : [remarkGfm]}
        components={{
          // Page templates own the single <h1>; demote any stray one in content.
          h1: ({ children }) => <h2>{children}</h2>,
          a: ({ href, title, children }) => {
            // A new tab keeps the reader's place and their code in the editor.
            if (href?.startsWith("/glossary#")) {
              return (
                <a href={href} title={title} target="_blank" className="term">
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
          pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
