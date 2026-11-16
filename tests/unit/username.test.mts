import { test } from "node:test";
import assert from "node:assert/strict";
import { usernameProblem } from "../../src/lib/gamification";

test("reserved usernames require the explicit admin creation exception", () => {
  for (const name of ["admin", "support", "baremetal", "moderator", "4dm1n", "staff-123"]) {
    assert.equal(usernameProblem(name), "That username is reserved", name);
    assert.equal(usernameProblem(name, { allowReserved: true }), null, name);
  }
  assert.equal(usernameProblem("learner-123"), null);
});

test("admin exception preserves username length and format validation", () => {
  for (const name of ["", "ab", "a".repeat(21), "Admin", "has space", "name!", "-admin", "admin_"]) {
    assert.ok(usernameProblem(name, { allowReserved: true }), name);
    assert.equal(usernameProblem(name, { allowReserved: true }), usernameProblem(name), name);
  }
});
