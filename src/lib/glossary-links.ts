import { GLOSSARY, type Term } from "./glossary";

/** The parts of an mdast node this plugin reads and writes. */
type Node = { type: string; value?: string; url?: string; title?: string; data?: object; children?: Node[] };

// Text inside these is left alone: a link can't nest, and headings and code stay clean.
const SKIP = new Set(["heading", "link", "linkReference", "code", "definition"]);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isAcronym = (s: string) => /[A-Z][^A-Z]*[A-Z]/.test(s);

const PATTERNS = GLOSSARY.flatMap((term) =>
  [term.term, ...(term.aliases ?? [])].map((name) => ({
    term,
    name,
    // Not part of a longer word, identifier or hyphenated compound.
    re: new RegExp(`(?<![\\w-])${escape(name)}(?![\\w-])`, isAcronym(name) ? "" : "i"),
  })),
).sort((a, b) => b.name.length - a.name.length); // "stack frame" wins over "stack"

function link(term: Term, child: Node): Node {
  return { type: "link", url: `/glossary#${term.id}`, title: term.definition, children: [child] };
}

/** Remark plugin: links the first use of each glossary term. */
export function remarkGlossary({ track }: { track: string }) {
  return (tree: Node) => {
    const patterns = PATTERNS.filter((p) => !p.term.tracks || p.term.tracks.some((prefix) => track.startsWith(prefix)));
    const used = new Set<string>();

    const splitText = (value: string): Node[] => {
      let best: { index: number; length: number; term: Term } | null = null;
      for (const { term, re } of patterns) {
        if (used.has(term.id)) continue;
        const m = re.exec(value);
        if (m && (!best || m.index < best.index)) best = { index: m.index, length: m[0].length, term };
      }
      if (!best) return value ? [{ type: "text", value }] : [];
      used.add(best.term.id);
      const end = best.index + best.length;
      return [
        ...(best.index ? splitText(value.slice(0, best.index)) : []),
        link(best.term, { type: "text", value: value.slice(best.index, end) }),
        ...splitText(value.slice(end)),
      ];
    };

    const walk = (node: Node) => {
      if (!node.children || SKIP.has(node.type)) return;
      node.children = node.children.flatMap((child) => {
        if (child.type === "text") return splitText(child.value ?? "");
        // Inline code such as `u16` links only when the whole span is the term.
        if (child.type === "inlineCode") {
          const hit = patterns.find((p) => p.name === child.value);
          if (!hit || used.has(hit.term.id)) return [child];
          used.add(hit.term.id);
          return [link(hit.term, child)];
        }
        walk(child);
        return [child];
      });
    };
    walk(tree);
  };
}
