import { permanentRedirect } from "next/navigation";

// /learn/path/<course> holds the long courses; the bare segment has nothing of its own, so send visitors to the catalogue.
export default function LongCoursesIndex() {
  permanentRedirect("/learn");
}
