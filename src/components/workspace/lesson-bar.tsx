"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

type Step = { href: string; title: string } | null;

/**
 * The top of the reading pane: breadcrumb, position in the course and previous/next. In the two-column layout it
 * sticks while the lesson scrolls, and swaps the breadcrumb for the lesson title once the page's <h1> has scrolled away.
 */
export function LessonBar({ crumbs, title, titleId, position, prev, next }: { crumbs: ReactNode; title: string; titleId: string; position: string; prev: Step; next: Step }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const heading = document.getElementById(titleId);
    if (!heading) return;
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0)), { root: heading.closest("[role=tabpanel]"), rootMargin: "-48px 0px 0px 0px" });
    observer.observe(heading);
    return () => observer.disconnect();
  }, [titleId]);
  const arrow = "inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text";
  return (
    <div className="flex min-h-11 items-center gap-2 border-b border-transparent bg-bg text-sm data-[scrolled=true]:border-border lg:sticky lg:top-0 lg:z-10" data-scrolled={scrolled}>
      <div className="min-w-0 flex-1 truncate text-muted">
        {scrolled ? <span className="font-medium text-text">{title}</span> : crumbs}
      </div>
      <span className="shrink-0 text-xs tabular-nums text-muted">{position}</span>
      <nav aria-label="Previous and next lesson" className="flex shrink-0 items-center">
        {prev ? <Link href={prev.href} className={arrow} aria-label={`Previous lesson: ${prev.title}`} title={`Previous: ${prev.title}`}>←</Link> : <span aria-hidden="true" className={`${arrow} opacity-40`}>←</span>}
        {next ? <Link href={next.href} className={arrow} aria-label={`Next lesson: ${next.title}`} title={`Next: ${next.title}`}>→</Link> : <span aria-hidden="true" className={`${arrow} opacity-40`}>→</span>}
      </nav>
    </div>
  );
}
