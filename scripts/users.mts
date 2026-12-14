// Manage accounts from the terminal, for local development (for example a forgotten admin password).
// Run `npm run user` for the commands. Acts on MONGODB_URI / MONGODB_DB from .env.local.
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { getDb } from "../src/lib/db";
import { hashPassword } from "../src/lib/password-hash";
import { deleteUserData } from "../src/lib/account-ops";
import { randomToken } from "../src/lib/crypto";
import { PASSWORD_MAX, PASSWORD_MIN } from "../src/lib/password-policy";
import { usernameProblem } from "../src/lib/gamification";
import { TERMS_VERSION, type UserDoc } from "../src/lib/models";

const USAGE = `Usage:
  npm run user:list
  npm run user:search -- <text>            match email, username or name
  npm run user:add -- <email> [username] [--admin]
  npm run user:password -- <email>         set a new password, sign out, clear lockouts
  npm run user:disable-2fa -- <email>      for a lost authenticator
  npm run user:remove -- <email> [--yes]   delete the account and all its data`;

class Fail extends Error {}

/** Asks on the terminal without echoing. The password is never taken from the command line, which shell history keeps. */
function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const muted = new Writable({ write: (_c, _e, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  return new Promise((resolve) => rl.question("", (answer) => { rl.close(); process.stdout.write("\n"); resolve(answer); }));
}

async function choosePassword(): Promise<string> {
  const typed = process.stdin.isTTY ? await askHidden("New password (leave empty to generate one): ") : "";
  if (!typed) {
    const generated = `${randomToken(15)}aA1!`;
    console.log(`Generated password: ${generated}`);
    return generated;
  }
  if (typed.length < PASSWORD_MIN || typed.length > PASSWORD_MAX) throw new Fail(`Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`);
  if ((await askHidden("Repeat it: ")) !== typed) throw new Fail("The passwords don't match.");
  return typed;
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flags = new Set(rest.filter((a) => a.startsWith("--")));
  const [first, second] = rest.filter((a) => !a.startsWith("--"));
  if (!["list", "search", "add", "password", "disable-2fa", "remove"].includes(command) || (command !== "list" && !first)) throw new Fail(USAGE);

  const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
  if (process.env.NODE_ENV === "production" || !/^mongodb:\/\/([^@/]*@)?(127\.0\.0\.1|localhost)([:/]|$)/.test(uri))
    throw new Fail("This script is for a local development database only.");

  const db = await getDb();
  const users = db.collection<UserDoc>("users");
  const email = first?.trim().toLowerCase();
  const find = async () => {
    const user = await users.findOne({ email });
    if (!user) throw new Fail(`No account found for ${email}.`);
    return user;
  };
  // The command-line equivalent of revokeAllSessions in auth.ts.
  const signOut = async (userId: UserDoc["_id"]) => {
    await users.updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } });
    await db.collection("sessions").deleteMany({ userId });
  };
  const clearLockouts = () => Promise.all([db.collection("login_failures").deleteMany({}), db.collection("rate_limits").deleteMany({})]);

  if (command === "list" || command === "search") {
    const rx = command === "search" ? new RegExp(first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
    const found = await users.find(rx ? { $or: [{ email: rx }, { username: rx }, { name: rx }] } : {}).sort({ createdAt: -1 }).limit(100).toArray();
    if (!found.length) console.log("No accounts found.");
    else console.table(found.map((u) => ({ email: u.email, username: u.username ?? "", name: u.name, role: u.role, "2fa": !!u.twoFactor?.enabled, status: u.suspension?.kind ?? "" })));
  } else if (command === "add") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Fail("That isn't an email address.");
    const username = second?.toLowerCase();
    const problem = username && usernameProblem(username);
    if (problem) throw new Fail(problem);
    if (await users.findOne({ $or: [{ email }, ...(username ? [{ username }] : [])] })) throw new Fail("That email or username is already taken.");
    const password = await choosePassword();
    const now = new Date();
    await db.collection<Omit<UserDoc, "_id">>("users").insertOne({
      email, name: username ?? email.split("@")[0], ...(username ? { username } : {}), xp: 0, profilePublic: true,
      passwordHash: await hashPassword(password), experience: "some", role: flags.has("--admin") ? "admin" : "user",
      createdAt: now, termsAcceptedAt: now, termsVersion: TERMS_VERSION, sessionVersion: 0, passwordChangedAt: now, emailVerified: true,
    });
    console.log(`Created ${email}.${flags.has("--admin") ? " Turn on 2FA at /settings/security to open /admin." : ""}`);
  } else if (command === "password") {
    const user = await find();
    const passwordHash = await hashPassword(await choosePassword());
    await users.updateOne({ _id: user._id }, { $set: { passwordHash, passwordChangedAt: new Date(), emailVerified: true } });
    await signOut(user._id);
    await db.collection("password_resets").deleteMany({ userId: user._id });
    await clearLockouts();
    console.log(`Password changed for ${email}.${user.suspension ? ` Note: the account is still ${user.suspension.kind}.` : ""}`);
  } else if (command === "disable-2fa") {
    const user = await find();
    await users.updateOne({ _id: user._id }, { $unset: { twoFactor: "" } });
    await signOut(user._id);
    await clearLockouts();
    console.log(`2FA turned off for ${email}.${user.role === "admin" ? " Set it up again at /settings/security to open /admin." : ""}`);
  } else {
    const user = await find();
    if (!flags.has("--yes")) {
      if (!process.stdin.isTTY) throw new Fail("Add --yes to delete without a prompt.");
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await new Promise<string>((resolve) => rl.question(`Delete ${email} and all its data? Type the email to confirm: `, resolve));
      rl.close();
      if (answer.trim().toLowerCase() !== email) throw new Fail("Nothing deleted.");
    }
    await deleteUserData(user);
    console.log(`Deleted ${email}.`);
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Fail ? error.message : error);
  process.exitCode = 1;
} finally {
  await (globalThis as unknown as { __mongo?: { client: { close(): Promise<void> } } }).__mongo?.client.close();
}
