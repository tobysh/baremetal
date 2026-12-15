import assert from "node:assert/strict";
import test from "node:test";
import { canonicalSubmission, checkPractice, parseNumber, parsePractice, revealAnswer, toPublicPractice } from "../../src/lib/curriculum/practice";
import { toPublicTheory } from "../../src/lib/curriculum/theory";

const categorise = parsePractice({ kind: "categorise", prompt: "Sort", buckets: ["Stack", "Heap"], items: [{ text: "local int", bucket: 0 }, { text: "malloc block", bucket: 1 }, { text: "argument", bucket: 0 }], explain: "why" }, "t");
const order = parsePractice({ kind: "order", prompt: "Order", items: ["SYN", "SYN-ACK", "ACK"], explain: "why" }, "t");
const numeric = parsePractice({ kind: "numeric", prompt: "How many bytes?", answer: 42, unit: "bytes", explain: "why" }, "t");

test("parseNumber accepts decimal, hex, binary, octal, separators and rejects junk", () => {
  assert.equal(parseNumber("42"), 42);
  assert.equal(parseNumber(" -7 "), -7);
  assert.equal(parseNumber("0x2A"), 42);
  assert.equal(parseNumber("0X2a"), 42);
  assert.equal(parseNumber("0b101010"), 42);
  assert.equal(parseNumber("0o52"), 42);
  assert.equal(parseNumber("4,096"), 4096);
  assert.equal(parseNumber("4_096"), 4096);
  assert.equal(parseNumber("1 000 000"), 1_000_000);
  assert.equal(parseNumber("1.5e3"), 1500);
  assert.equal(parseNumber("-0x10"), -16);
  for (const bad of ["", "abc", "0x", "0b2", "1,00", "4,0960", "--1", "1e", "Infinity", "NaN", "0x" + "f".repeat(65), "1e400", "4 2", "0x20000000000000", "0b 1010"]) assert.equal(parseNumber(bad), null, bad);
});

test("numeric checks with tolerance and never leaks the answer", () => {
  assert.deepEqual(checkPractice(numeric, "0x2a"), checkPractice(numeric, "42"));
  assert.ok((checkPractice(numeric, "0x2a") as { exact: boolean }).exact);
  const r = checkPractice(numeric, "41");
  assert.ok(r.valid && !r.exact);
  assert.equal(checkPractice(numeric, "nope").valid, false);
  assert.equal(checkPractice(numeric, 42).valid, false);
  const tol = parsePractice({ kind: "numeric", prompt: "p", answer: 3.14, tolerance: 0.01 }, "t");
  assert.ok((checkPractice(tol, "3.149") as { exact: boolean }).exact);
  assert.ok(!(checkPractice(tol, "3.16") as { exact: boolean }).exact);
  const big = parsePractice({ kind: "numeric", prompt: "p", answer: 4294967295 }, "t");
  assert.ok(!(checkPractice(big, "4294967296") as { exact: boolean }).exact, "integers compare exactly");
  assert.ok((checkPractice(big, "0xFFFFFFFF") as { exact: boolean }).exact);
  const frac = parsePractice({ kind: "numeric", prompt: "p", answer: 0.3 }, "t");
  assert.ok((checkPractice(frac, "0.30000000000000004") as { exact: boolean }).exact, "fractions allow rounding");
  assert.throws(() => parsePractice({ kind: "numeric", prompt: "p", answer: 2 ** 60 }, "t"), /safe integer/);
  const pub = JSON.stringify(toPublicPractice(numeric, "x/y", "easy"));
  assert.ok(!pub.includes("42") && !pub.includes("answer"), pub);
  assert.equal(revealAnswer(numeric), "42 bytes");
});

test("numeric refuses a right value copied from the question in the same base", () => {
  const conv = parsePractice({ kind: "numeric", prompt: "What is `0xB4` in decimal?", answer: 180, explain: "why" }, "t");
  for (const copy of ["0xB4", "0xb4", "0x00B4", "0XB4"]) assert.equal(checkPractice(conv, copy).valid, false, copy);
  for (const worked of ["180", "0b10110100", "0o264"]) assert.ok((checkPractice(conv, worked) as { exact: boolean }).exact, worked);
  const code = parsePractice({ kind: "numeric", prompt: "Value of x in decimal?", code: "int x = 0b101101;", answer: 45 }, "t");
  assert.equal(checkPractice(code, "0b101101").valid, false);
  // A wrong copy is still just wrong, and counts as an attempt.
  const twos = parsePractice({ kind: "numeric", prompt: "Signed value of `0b11111010`?", answer: -6 }, "t");
  assert.ok(checkPractice(twos, "0b11111010").valid);
});

test("categorise checks per item, reports partial credit and hides buckets per item", () => {
  assert.ok((checkPractice(categorise, canonicalSubmission(categorise)) as { exact: boolean }).exact);
  const r = checkPractice(categorise, [0, 0, 0]);
  assert.ok(r.valid && !r.exact && r.partial?.right === 2 && r.partial.total === 3);
  for (const bad of [[0, 1], [0, 1, 2], ["0", 1, 0], null, "x"]) assert.equal(checkPractice(categorise, bad).valid, false);
  const pub = JSON.stringify(toPublicPractice(categorise, "x/y", "easy"));
  assert.ok(!pub.includes("bucket\""), pub);
  assert.throws(() => parsePractice({ kind: "categorise", prompt: "p", buckets: ["A", "B"], items: [{ text: "a", bucket: 0 }, { text: "b", bucket: 0 }, { text: "c", bucket: 0 }] }, "t"), /two buckets/);
  assert.throws(() => parsePractice({ kind: "categorise", prompt: "p", buckets: ["A", "B"], items: [{ text: "a", bucket: 2 }, { text: "b", bucket: 0 }, { text: "c", bucket: 1 }] }, "t"), /bucket/);
});

test("order is shuffled publicly and checked by position", () => {
  const pub = toPublicPractice(order, "x/y", "easy");
  assert.ok(pub.kind === "order" && pub.items.join() !== "SYN,SYN-ACK,ACK" && [...pub.items].sort().join() === "ACK,SYN,SYN-ACK");
  assert.ok((checkPractice(order, ["SYN", "SYN-ACK", "ACK"]) as { exact: boolean }).exact);
  const r = checkPractice(order, ["SYN", "ACK", "SYN-ACK"]);
  assert.ok(r.valid && !r.exact && r.partial?.right === 1);
  assert.equal(checkPractice(order, ["SYN", "SYN", "ACK"]).valid, false);
  assert.equal(checkPractice(order, ["SYN", "SYN-ACK"]).valid, false);
});

test("toPublicTheory numbers checks across groups and carries no answers", () => {
  const theory = { sections: ["a", "b", ""], pretest: order, checks: [[numeric, categorise], [order]] };
  const pub = toPublicTheory(theory, "t/l", "easy");
  assert.equal(pub.total, 3);
  assert.deepEqual(pub.checks.map((g) => g.map((c) => c.index)), [[0, 1], [2]]);
  assert.ok(pub.pretest && pub.pretest.id === "t/l#pretest");
  const json = JSON.stringify(pub);
  assert.ok(!/"(answer|bucket|explain|tolerance)"/.test(json), json);
});
