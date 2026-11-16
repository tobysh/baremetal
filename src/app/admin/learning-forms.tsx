"use client";

import { useActionState, useId, useState } from "react";
import { Field, SubmitButton } from "@/components/forms";
import { initialFormState, type FormState } from "@/lib/forms";
import { updateLearningProgress, updateLearningXp } from "./actions";

type Course = { slug: string; title: string; lessons: { id: string; title: string; passed: boolean }[] };
function Feedback({ state }: { state: FormState }) {
  return state.message ? <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-ok" : "text-err"}`}>{state.message}</p> : null;
}

const selectClass = "mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-field bg-bg px-3 text-sm";

export function LearningEditor({ userId, xp, courses }: { userId: string; xp: number; courses: Course[] }) {
  const formId = useId();
  const [progressState, progressAction] = useActionState(updateLearningProgress, initialFormState);
  const [xpState, xpAction] = useActionState(updateLearningXp, initialFormState);
  const [scope, setScope] = useState("lesson");
  return <section aria-labelledby="edit-learning" className="border-t border-border pt-5">
    <h2 id="edit-learning" className="display-sm text-xl font-semibold">Edit learning progress</h2>
    <p className="mt-2 max-w-3xl text-sm text-muted">Update lesson completion or correct the user’s XP total. A reason is required for the audit log.</p>
    <div className="mt-5 grid gap-6 lg:grid-cols-2 lg:gap-8">
      <form action={progressAction} className="flex min-w-0 flex-col" aria-label="Edit lesson or course progress">
        <h3 className="mb-4 text-sm font-semibold">Lesson &amp; course completion</h3>
        <div className="space-y-3">
        <input type="hidden" name="userId" value={userId} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 text-sm font-medium"><label htmlFor={`${formId}-scope`}>Apply to</label><select id={`${formId}-scope`} name="scope" value={scope} onChange={(e) => setScope(e.target.value)} className={selectClass}><option value="lesson">One lesson</option><option value="course">Whole course</option></select></div>
          <div className="min-w-0 text-sm font-medium"><label htmlFor={`${formId}-status`}>Status</label><select id={`${formId}-status`} name="status" className={selectClass}><option value="passed">Complete</option><option value="started">Incomplete</option></select></div>
        </div>
        <div className="min-w-0 text-sm font-medium"><label htmlFor={`${formId}-target`}>{scope === "course" ? "Course" : "Lesson"}</label><select id={`${formId}-target`} key={scope} name="target" required defaultValue="" className={selectClass} aria-invalid={!!progressState.errors?.target}>
          <option value="" disabled>Choose {scope === "course" ? "a course" : "a lesson"}</option>
          {scope === "course" ? courses.map((c) => <option key={c.slug} value={c.slug}>{c.title} · {c.lessons.filter((l) => l.passed).length}/{c.lessons.length} complete</option>) : courses.map((c) => <optgroup key={c.slug} label={c.title}>{c.lessons.map((l) => <option key={l.id} value={l.id}>{l.title} · {l.passed ? "complete" : "incomplete"}</option>)}</optgroup>)}
        </select></div>
        {progressState.errors?.target && <p role="alert" className="text-sm text-err">{progressState.errors.target.join(" ")}</p>}
        <Field label="Reason for progress change" name="reason" required minLength={3} maxLength={200} errors={progressState.errors?.reason} />
        </div>
        <div className="mt-auto flex min-h-11 flex-wrap items-center gap-3 pt-4"><SubmitButton pendingText="Saving progress…">Save progress</SubmitButton><Feedback state={progressState} /></div>
      </form>
      <form action={xpAction} className="flex min-w-0 flex-col border-t border-border pt-5 lg:border-t-0 lg:pt-0" aria-label="Adjust user XP">
        <h3 className="mb-4 text-sm font-semibold">XP adjustment <span className="ml-2 font-normal text-muted">Current: {xp.toLocaleString("en-GB")}</span></h3>
        <div className="space-y-3">
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="expectedXp" value={xp} />
        <Field label="Total XP" name="xp" type="number" min={0} max={10_000_000} step={1} required defaultValue={xp} errors={xpState.errors?.xp} />
        <Field label="Reason for XP change" name="reason" required minLength={3} maxLength={200} errors={xpState.errors?.reason} />
        </div>
        <div className="mt-auto flex min-h-11 flex-wrap items-center gap-3 pt-4"><SubmitButton pendingText="Saving XP…">Save XP</SubmitButton><Feedback state={xpState} /></div>
      </form>
    </div>
    <details className="mt-4 text-sm text-muted"><summary className="inline-flex min-h-11 cursor-pointer items-center">How corrections affect progress and XP</summary><p className="mt-1 max-w-3xl">Course completion follows its lessons. Progress changes preserve saved code and earned XP; marking complete grants no XP. Resetting a completed lesson does not allow its XP to be earned again. Optional challenges, practice and unlocked achievements are unchanged.</p></details>
  </section>;
}
