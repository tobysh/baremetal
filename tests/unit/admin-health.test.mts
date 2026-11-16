import { test } from "node:test";
import assert from "node:assert/strict";
import { healthItems, healthStatus } from "../../src/lib/admin-health";
import type { Health } from "../../src/lib/admin";

const healthy: Health = {
  db: { ok: true, pingMs: 2 }, smtp: { configured: true, host: "smtp.example.test", from: "admin@example.test" },
  queue: { pending: 0, retrying: 0, oldestMinutes: null }, tutor: { provider: "claude", configured: true },
  runner: { mode: "local", reachable: null }, secret: { ok: true },
  accounts: { total: 1, unverified: 0, suspended: 0, adminsWithout2fa: 0 },
};
test("local runners are explicitly development-only and become production faults", () => {
  const development = healthItems(healthy, false).find((i) => i.label === "Code runner")!;
  assert.equal(development.ok, true);
  assert.equal(development.developmentOnly, true);
  const production = healthItems(healthy, true).find((i) => i.label === "Code runner")!;
  assert.equal(production.ok, false);
  assert.match(production.value, /Production fault/);
});
test("queue, account and configuration problems remain actionable in development", () => {
  const faults = healthItems({ ...healthy, smtp: { ...healthy.smtp, configured: false }, queue: { pending: 2, retrying: 0, oldestMinutes: 16 }, accounts: { ...healthy.accounts, adminsWithout2fa: 1 } }, false).filter((i) => !i.ok);
  assert.deepEqual(faults.map((i) => i.label), ["Email (SMTP)", "Email queue", "Accounts"]);
});

test("health severity separates configuration, degradation, critical and informational conditions", () => {
  const items = healthItems({ ...healthy, smtp: { ...healthy.smtp, configured: false }, queue: { pending: 2, retrying: 1, oldestMinutes: 20 }, secret: { ok: false } }, false);
  const status = (label: string) => healthStatus(items.find((item) => item.label === label)!);
  assert.equal(status("Database"), "Healthy");
  assert.equal(status("Code runner"), "Informational");
  assert.equal(status("Email (SMTP)"), "Configuration required");
  assert.equal(status("Email queue"), "Degraded");
  assert.equal(status("Auth secret"), "Critical");
});
