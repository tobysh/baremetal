import type { Exercise } from "./curriculum/types";

/** How far a pass can be trusted: "driver" verdicts are computed outside the learner's process, "stdout" cases are compared by the runner, "harness" markers are printed by hidden code sharing the learner's process. "theory" passes are answers checked on the server, but retries are unlimited, so they show understanding was reached, not coding skill. */
export type GradingTrust = "driver" | "stdout" | "harness" | "theory";

export function gradingTrust(ex: Pick<Exercise, "language" | "mode" | "driver">): GradingTrust {
  // Match testExercise dispatch: stdout takes priority; C and assembly support drivers.
  if (ex.mode === "theory") return "theory";
  if (ex.mode === "stdout") return "stdout";
  return (ex.language === "c" || ex.language === "asm") && ex.driver ? "driver" : "harness";
}

/** High-trust rewards (certification, rare achievements) may count only these passes. */
export const isHighTrust = (t: GradingTrust) => t === "driver" || t === "stdout";
