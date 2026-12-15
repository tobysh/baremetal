// Fails if a glossary term lacks its full explanation in content/glossary/<id>.md, or an entry is thin, links an
// unknown term or names a missing lesson.
import { GLOSSARY } from "../../src/lib/glossary";
import { glossaryProblems } from "../../src/lib/glossary-entries";

const problems = glossaryProblems();
for (const p of problems) console.error(`✗ ${p}`);
if (problems.length) process.exit(1);
console.log(`Glossary: ${GLOSSARY.length} terms, all with full explanations.`);
