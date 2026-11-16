import assert from "node:assert/strict";
import test from "node:test";
import { canRevealSolution, REVEAL_MIN_ATTEMPTS } from "../../src/lib/solution-reveal";

test("the solution stays locked until every hint is open and enough attempts are recorded", () => {
  assert.equal(canRevealSolution(null, 3).ok, false);
  assert.equal(canRevealSolution({ status: "started", attempts: 10, hintsUsed: 2 }, 3).ok, false);
  assert.equal(canRevealSolution({ status: "started", attempts: REVEAL_MIN_ATTEMPTS - 1, hintsUsed: 3 }, 3).ok, false);
  assert.equal(canRevealSolution({ status: "started", attempts: REVEAL_MIN_ATTEMPTS, hintsUsed: 3 }, 3).ok, true);
});

test("a passed lesson can always be compared with the reference", () => {
  assert.equal(canRevealSolution({ status: "passed", attempts: 1, hintsUsed: 0 }, 3).ok, true);
});

test("a lesson with no authored hints only needs the attempts", () => {
  assert.equal(canRevealSolution({ status: "started", attempts: REVEAL_MIN_ATTEMPTS, hintsUsed: 0 }, 0).ok, true);
  assert.equal(canRevealSolution({ status: "started", attempts: 0, hintsUsed: 0 }, 0).ok, false);
});
