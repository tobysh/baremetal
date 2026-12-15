import assert from "node:assert/strict";
import test from "node:test";
import { canonicalSubmission, checkPractice, parseNumber, parsePractice, revealAnswer, toPublicPractice } from "../../src/lib/curriculum/practice";
import { toPublicTheory } from "../../src/lib/curriculum/theory";

const categorise = parsePractice({ kind: "categorise", prompt: "Sort", buckets: ["Stack", "Heap"], items: [{ text: "local int", bucket: 0 }, { text: "malloc block", bucket: 1 }, { text: "argument", bucket: 0 }], explain: "why" }, "t");
const order = parsePractice({ kind: "order", prompt: "Order", items: ["SYN", "SYN-ACK", "ACK"], explain: "why" }, "t");
const numeric = parsePractice({ kind: "numeric", prompt: "0x2A?", answer: 42, unit: "bytes", explain: "why" }, "t");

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
