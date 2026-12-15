import Link from "next/link";
import { getLesson, lessonPath } from "@/lib/curriculum";
import type { Helpful } from "@/lib/curriculum/learning-metadata";

/** A collapsed list of lessons worth reading first. `passed` holds lesson ids the reader has already passed. */
export function HelpfulLessons({ items, passed }: { items: Helpful[]; passed?: Set<string> }) {
  const found = items.flatMap((item) => {
    const [track, slug] = item.lesson.split("/");
    const hit = getLesson(track, slug);
    return hit ? [{ ...item, hit }] : [];
  });
  if (!found.length) return null;
  return (
    <details className="mt-4 max-w-[68ch] panel px-4 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Helpful before this lesson</summary>
      <ul className="space-y-2 pb-3">
        {found.map(({ lesson, why, hit }) => (
          <li key={lesson}>
            <Link href={lessonPath(hit.track.slug, hit.lesson.slug)} className="text-accent underline underline-offset-2">
              {hit.lesson.title}
            </Link>
            <span className="text-muted">: {why}</span>
            {passed?.has(hit.lesson.exercise.id) && <span className="text-ok"> ✓ passed</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}
