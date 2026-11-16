import { test, expect, type Page } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { createHash, randomBytes } from "node:crypto";
import { SECURE_COOKIES, SESSION_COOKIE } from "../../src/lib/session-cookie";

const dbName = process.env.MONGODB_DB;
if (!dbName?.startsWith("bm_regression_")) throw new Error("Admin tests require an isolated regression database.");
const mongo = new MongoClient(process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017");
const db = mongo.db(dbName);
const id = new ObjectId(), token = randomBytes(32).toString("hex");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

test.beforeAll(async () => {
  await mongo.connect();
  await db.collection("users").insertOne({ _id: id, name: "Admin layout fixture", email: `admin-${id}@example.test`, role: "admin", emailVerified: true, sessionVersion: 0, createdAt: new Date(), twoFactor: { enabled: true, secretEnc: "unused", backupCodeHashes: [] } });
  await db.collection("sessions").insertOne({ userId: id, tokenHash: createHash("sha256").update(token).digest("hex"), sessionVersion: 0, createdAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000) });
});
test.afterAll(async () => { await db.collection("users").deleteOne({ _id: id }); await db.collection("sessions").deleteMany({ userId: id }); await mongo.close(); });
test.beforeEach(async ({ page }) => {
  await page.context().addCookies([{ name: SESSION_COOKIE, value: token, domain: new URL(base).hostname, path: "/", httpOnly: true, secure: SECURE_COOKIES, sameSite: "Strict" }]);
});

test("empty analytics share one explanation; faults precede metrics; unified navigation remains responsive", async ({ page }) => {
  await db.collection("events").deleteMany({});
  const fault = new ObjectId();
  await db.collection("users").insertOne({ _id: fault, role: "admin", email: `${fault}@example.test` });
  try {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/admin?days=7");
      await expect(page.getByRole("heading", { name: "No traffic data available" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Traffic analytics" })).toContainText("No consented visits were recorded during this period.");
      const health = page.getByRole("region", { name: "System health" });
      await expect(health.getByText(/1 admin without 2FA/)).toBeVisible();
      expect(await health.evaluate((node) => node.getBoundingClientRect().top)).toBeLessThan(await page.locator("#platform-metrics").evaluate((node) => node.getBoundingClientRect().top));
      await expect(health.getByRole("link", { name: "View configuration details" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link")).toHaveCount(6);
      await noOverflow(page);
      await page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: /^Operations/ }).click();
      await expect(page).toHaveURL(/\/admin\/operations$/);
      await expect(page.getByRole("heading", { name: "Popular tutor answers" })).toBeVisible();
      await page.getByRole("link", { name: "90d", exact: true }).click();
      await expect(page).toHaveURL(/operations\?days=90/);
      await expect(page.getByRole("link", { name: "Export CSV" })).toHaveAttribute("href", "/api/admin/stats?days=90&format=csv");
      await noOverflow(page);
    }
  } finally { await db.collection("users").deleteOne({ _id: fault }); }
});

test("populated analytics retain daily data, tutor breakdowns, CSV, and theme-safe responsive rows", async ({ page }) => {
  const ts = new Date();
  await db.collection("events").insertOne({ type: "pageview", ts, visitor: "admin-layout-fixture", path: `/${"long-path-".repeat(30)}`, ref: "example.test", device: "desktop" });
  for (const [width, theme] of [[320, "dark"], [1440, "light"]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin?days=30");
    await page.evaluate((value) => document.documentElement.dataset.theme = value, theme);
    await expect(page.getByRole("heading", { name: "Traffic trends" })).toBeVisible();
    await page.getByText("Show data table", { exact: true }).click();
    await expect(page.getByRole("table", { name: "Daily pageviews and unique visitors" })).toContainText(ts.toISOString().slice(0, 10));
    const disclosure = page.getByText("Token, cost and allowance breakdowns (30 days)", { exact: true });
    await disclosure.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("table", { name: "AI tutor (30 days)", exact: true })).toContainText("Input tokens (uncached)");
    const rendered = await page.request.get("/admin?days=30");
    expect(await rendered.text()).toContain("Loading admin analytics and system health");
    const csv = await page.request.get("/api/admin/stats?days=30&format=csv");
    expect(csv.ok()).toBe(true); expect(await csv.text()).toContain(ts.toISOString().slice(0, 10));
    await noOverflow(page);
    await page.screenshot({ path: `test-results/admin-${width}-${theme}.png`, fullPage: true });
  }
  await db.collection("events").deleteMany({ visitor: "admin-layout-fixture" });
});

test("query failures show unknown data and a keyboard-operable retry", async ({ page }) => {
  // A failing view affects only this scratch database, then is restored before retry.
  await db.collection("admin_error_source").insertOne({ n: 0 });
  await db.collection("events").rename("admin_saved_events");
  try {
    await db.createCollection("events", { viewOn: "admin_error_source", pipeline: [{ $project: { broken: { $divide: [1, "$n"] } } }] });
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin data unavailable" })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "The dashboard could not load" })).toContainText("Health and analytics are unknown");
    await noOverflow(page);
    await db.collection("events").drop();
    await db.collection("admin_saved_events").rename("events");
    const retry = page.getByRole("button", { name: "Try again" });
    await retry.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
    await expect(page.locator("#platform-metrics")).toBeVisible();
  } finally {
    if (await db.listCollections({ name: "admin_saved_events" }).hasNext()) {
      await db.collection("events").drop().catch(() => {});
      await db.collection("admin_saved_events").rename("events");
    }
    await db.collection("admin_error_source").drop();
  }
});

test("Operations retains cached answer inspection and removal", async ({ page }) => {
  const answerId = new ObjectId();
  await db.collection("tutor_cache").insertOne({ _id: answerId, exerciseId: "admin-layout-fixture", kind: "exact", hits: 9, question: "Fixture question", reply: "Fixture cached reply", createdAt: new Date() });
  try {
    await page.goto("/admin/operations?days=7");
    const entry = page.getByRole("listitem").filter({ hasText: "admin-layout-fixture" });
    await expect(entry).toContainText("9 hits");
    await entry.locator("summary").focus(); await page.keyboard.press("Enter");
    await expect(entry.getByText("Fixture cached reply")).toBeVisible();
    await entry.getByRole("button", { name: "Remove from cache" }).click();
    await expect(entry).toHaveCount(0);
    expect(await db.collection("tutor_cache").countDocuments({ _id: answerId })).toBe(0);
    await expect(page).toHaveURL(/operations\?days=7/);
  } finally { await db.collection("tutor_cache").deleteOne({ _id: answerId }); }
});

test("admin permissions and two-factor requirements cover both views and CSV", async ({ page }) => {
  await db.collection("users").updateOne({ _id: id }, { $set: { role: "user" } });
  try {
    await page.goto("/admin?tab=operations");
    await expect(page.locator("#health")).toHaveCount(0);
    expect((await page.request.get("/api/admin/stats?format=csv")).status()).toBe(403);
    await db.collection("users").updateOne({ _id: id }, { $set: { role: "admin", "twoFactor.enabled": false } });
    await page.goto("/admin");
    await expect(page.locator("#platform-metrics")).toHaveCount(0);
    expect((await page.request.get("/api/admin/stats?format=csv")).status()).toBe(403);
  } finally { await db.collection("users").updateOne({ _id: id }, { $set: { role: "admin", "twoFactor.enabled": true } }); }
});


test("Learning, Users and Security remain reachable in the unified navigation", async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, title] of [["learning", "Learning"], ["users", "Users"], ["security", "Security log"]]) {
      await page.goto(`/admin/${path}`);
      await expect(page.getByRole("heading", { name: title, exact: true, level: 1 })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Admin", exact: true }).locator('[aria-current="page"]')).toHaveAttribute("href", `/admin/${path}`);
      await noOverflow(page);
    }
  }
});

test("admins can invite reserved usernames while duplicate usernames remain blocked", async ({ page }) => {
  const email = `reserved-${new ObjectId()}@example.test`;
  const invite = async (address: string) => {
    await page.goto("/admin/users");
    const fields = page.locator("section").filter({ has: page.getByRole("heading", { name: "Create an account", exact: true }) });
    await fields.getByLabel("Name", { exact: true }).fill("Reserved username fixture");
    await fields.getByLabel("Username", { exact: true }).fill("Support");
    await fields.getByLabel("Email", { exact: true }).fill(address);
    await fields.getByRole("button", { name: "Create account and send invite" }).click();
  };
  try {
    await invite(email);
    await expect(page).toHaveURL(/\/admin\/users\/[a-f0-9]{24}$/);
    const user = await db.collection("users").findOne({ email });
    expect(user?.username).toBe("support");
    expect(user?.role).toBe("user");
    expect(user?.emailVerified).toBe(false);
    expect(await db.collection("email_verifications").countDocuments({ userId: user!._id })).toBe(1);
    await invite(`duplicate-${email}`);
    await expect(page.getByText("That username is already taken.", { exact: true })).toBeVisible();
    expect(await db.collection("users").countDocuments({ username: "support" })).toBe(1);
  } finally {
    const user = await db.collection("users").findOne({ email });
    if (user) await db.collection("email_verifications").deleteMany({ userId: user._id });
    await db.collection("users").deleteMany({ email: { $in: [email, `duplicate-${email}`] } });
  }
});

test("learning editor changes progress and XP with aligned, cardless controls", async ({ page }) => {
  const targetId = new ObjectId();
  await db.collection("users").insertOne({ _id: targetId, role: "user", name: "Learning editor fixture", email: `${targetId}@example.test`, xp: 20, experience: "some", createdAt: new Date(), emailVerified: true });
  try {
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/admin/users/${targetId}`);
      const progress = page.getByRole("form", { name: "Edit lesson or course progress" });
      const xp = page.getByRole("form", { name: "Adjust user XP" });
      await expect(progress).toBeVisible();
      await expect(xp).toBeVisible();
      await noOverflow(page);
      if (width === 1440) {
        const top = async (selector: ReturnType<Page["locator"]>) => selector.evaluate((el) => Math.round(el.getBoundingClientRect().top));
        expect(await top(progress.getByRole("heading"))).toBe(await top(xp.getByRole("heading")));
        expect(await top(progress.getByRole("button", { name: "Save progress" }))).toBe(await top(xp.getByRole("button", { name: "Save XP" })));
      }
    }
    const progress = page.getByRole("form", { name: "Edit lesson or course progress" });
    const xp = page.getByRole("form", { name: "Adjust user XP" });
    await progress.getByLabel("Lesson", { exact: true }).selectOption("c-memory/arrays");
    await progress.getByLabel("Reason for progress change").fill("Restore imported completion");
    await progress.getByRole("button", { name: "Save progress" }).click();
    await expect(progress.getByRole("status")).toContainText("1 lesson updated. XP unchanged.");
    expect((await db.collection("progress").findOne({ userId: targetId, exerciseId: "c-memory/arrays" }))?.status).toBe("passed");
    await xp.getByLabel("Total XP").fill("100");
    await xp.getByLabel("Reason for XP change").fill("Correct imported XP");
    await xp.getByRole("button", { name: "Save XP" }).click();
    await expect(xp.getByRole("status")).toContainText("XP set to 100.");
    expect((await db.collection("users").findOne({ _id: targetId }))?.xp).toBe(100);
    expect(await db.collection("admin_audit").countDocuments({ targetId: targetId.toHexString(), action: { $in: ["user.xp", "user.progress"] } })).toBe(2);
    await page.getByRole("region", { name: "Edit learning progress", exact: true }).screenshot({ path: "test-results/admin-learning-editor-desktop.png" });
    await progress.getByLabel("Lesson", { exact: true }).selectOption("c-memory/arrays");
    await progress.locator('input[name="userId"]').evaluate((el, value) => { (el as HTMLInputElement).value = value; }, id.toHexString());
    await progress.getByLabel("Reason for progress change").fill("Attempt protected account change");
    await progress.getByRole("button", { name: "Save progress" }).click();
    await expect(progress.getByRole("alert")).toContainText("Admin accounts can only be changed from the command line.");
    expect(await db.collection("progress").countDocuments({ userId: id })).toBe(0);
  } finally {
    for (const name of ["progress", "reviews", "xp_events"]) await db.collection(name).deleteMany({ userId: targetId });
    await db.collection("admin_audit").deleteMany({ targetId: targetId.toHexString() });
    await db.collection("users").deleteOne({ _id: targetId });
  }
});
