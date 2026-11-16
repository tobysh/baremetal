"use server";

import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  clearPending2fa,
  createSession,
  destroySession,
  getDummyHash,
  getPending2fa,
  hashPassword,
  passwordNeedsRehash,
  revokeAllSessions,
  safeNext,
  startPending2fa,
  verifyPassword,
} from "@/lib/auth";
import { decrypt, randomToken, sha256 } from "@/lib/crypto";
import { verifyCaptcha } from "@/lib/captcha";
import { issuePasswordReset, RESET_MINUTES } from "@/lib/account-ops";
import { queueEmail, scheduleEmailDelivery, sendEmail } from "@/lib/email";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { usernameProblem } from "@/lib/gamification";
import { EXPERIENCE_LEVELS, TERMS_VERSION, type UserDoc } from "@/lib/models";
import { checkPassword } from "@/lib/password";
import { accountCaptchaRequired, authRateLimit, envLimit, recordAccountFailure, clearLoginFailures, finishLoginFailure, finishOtpFailure, formatWait, logAuthEvent, loginGuard, otpGuard, refundLoginAttempt, refundOtpAttempt, reserveLoginAttempt, reserveOtpAttempt, requestContext } from "@/lib/security";
import { hashBackupCode, legacyBackupCodeHash, verifyTotp } from "@/lib/totp";
import { absoluteUrl } from "@/lib/site";
import { isSuspended } from "@/lib/suspension";

const email = z.email("Enter a valid email address, like you@example.com").max(254).transform((e) => e.trim().toLowerCase());
const TOO_MANY = "Too many attempts from your network. Please wait 15 minutes and try again.";
const username = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((v, ctx) => {
    const problem = usernameProblem(v);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** Which unique index a duplicate-key error hit. */
const duplicateField = (e: unknown): string | null =>
  (e as { code?: number }).code === 11000 ? Object.keys((e as { keyPattern?: object }).keyPattern ?? {})[0] ?? "email" : null;

// ---------- Sign up ----------

const signupSchema = z
  .object({
    name: z.string().trim().min(1, "Tell us what to call you").max(80, "Keep it under 80 characters"),
    username,
    email,
    experience: z.enum(Object.keys(EXPERIENCE_LEVELS) as [keyof typeof EXPERIENCE_LEVELS], { message: "Pick the option closest to you" }),
    terms: z.literal("on", { message: "You need to accept the Terms and Privacy Notice to create an account" }),
    age: z.literal("on", { message: "You must be 16 or older to create an account" }),
  });

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["name", "username", "email", "experience"]);
  if (!(await authRateLimit("signup", envLimit("AUTH_LIMIT_SIGNUP_IP", 30)))) return { message: TOO_MANY, values };
  if (!(await verifyCaptcha(formData.get("captcha") as string | null, "signup"))) {
    await logAuthEvent("captcha_failed", { reason: "signup" });
    return { message: "Please complete the security check.", values, captchaRequired: true };
  }

  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values, captchaRequired: true };
  const d = parsed.data;

  // No password is collected here. The owner of the mailbox chooses it once, when they follow the
  // verification link, so someone who signs up with another person's address cannot set it. Until then
  // the account holds a random hash that nobody knows.
  const next = safeNext(formData.get("next"), "");

  const db = await getDb();
  const takenUsername = async () => !!(await db.collection<UserDoc>("users").findOne({ username: d.username }, { projection: { _id: 1 } }));
  const usernameTaken: FormState = { errors: { username: ["That username is taken. Pick another."] }, values, captchaRequired: true };
  // Usernames are public: report availability consistently for both existing and new emails.
  if (await takenUsername()) return usernameTaken;
  const now = new Date();
  // New and existing emails get the same visible response. A taken username is reported (usernames are public).
  const done: FormState = { ok: true, message: "If your account can be created, check your email for a verification link. If you already have an account, you can sign in or reset your password." };
  try {
    const res = await db.collection<Omit<UserDoc, "_id">>("users").insertOne({
      email: d.email, name: d.name, username: d.username, xp: 0, profilePublic: true,
      passwordHash: await hashPassword(randomToken(32)), experience: d.experience, role: "user",
      createdAt: now, termsAcceptedAt: now, termsVersion: TERMS_VERSION, sessionVersion: 0,
      passwordChangedAt: now, emailVerified: false,
    });
    const token = randomToken(32);
    await db.collection("email_verifications").insertOne({ tokenHash: sha256(token), userId: res.insertedId, expiresAt: new Date(Date.now() + 24 * 3600_000), ...(next ? { next } : {}) });
    await queueEmail(d.email, "Verify your Baremetal email", `Use this link within 24 hours to verify your email and choose your password:\n\n${absoluteUrl("/verify-email")}#${token}\n\nIf you did not request this account, ignore this email.`);
    await logAuthEvent("signup", { email: d.email, userId: res.insertedId.toHexString() });
  } catch (e) {
    const field = duplicateField(e);
    if (!field) throw e;
    // Recheck after an insert race, regardless of which unique index rejected the write.
    if (await takenUsername()) return usernameTaken;
    const existing = await db.collection<UserDoc>("users").findOne({ email: d.email });
    const { rateLimit } = await import("@/lib/rate-limit");
    if (existing && await rateLimit(`signup-email:${sha256(d.email)}`, 3, 3600)) {
      if (existing.emailVerified === false) {
        const token = randomToken(32);
        await db.collection("email_verifications").deleteMany({ userId: existing._id });
        await db.collection("email_verifications").insertOne({ tokenHash: sha256(token), userId: existing._id, expiresAt: new Date(Date.now() + 24 * 3600_000), ...(next ? { next } : {}) });
        await queueEmail(existing.email, "Verify your Baremetal email", `A signup was requested for this address. To verify your existing account within 24 hours, use:\n\n${absoluteUrl("/verify-email")}#${token}\n\nIf this was not you, ignore this email.`);
      } else {
        await queueEmail(existing.email, "Baremetal signup requested", "Someone requested a signup using your email address. Your existing account has not changed. If this was you, sign in or request a password reset.");
      }
    }
  }
  scheduleEmailDelivery();
  return done;
}

// ---------- Sign in ----------

const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(1024) });

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["email"]);
  const next = safeNext(formData.get("next"));
  if (!(await authRateLimit("login", envLimit("AUTH_LIMIT_LOGIN_IP", 60)))) return { message: TOO_MANY, values, captchaRequired: true };

  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { email: addr, password } = parsed.data;
  const { ip, userAgent } = await requestContext();

  const guard = await loginGuard(addr, ip);
  if (guard.locked) {
    await logAuthEvent("login_locked", { email: addr });
    return {
      message: `Too many failed sign-in attempts. For your security, sign-in is paused for ${formatWait(guard.retryAfterSeconds)}. You can also reset your password.`,
      values,
      captchaRequired: true,
    };
  }
  const accountCaptcha = await accountCaptchaRequired(addr);
  if ((guard.captchaRequired || accountCaptcha) && !(await verifyCaptcha(formData.get("captcha") as string | null, "login"))) {
    await logAuthEvent("captcha_failed", { email: addr, reason: "login" });
    return { message: "Please complete the security check, then sign in again.", values, captchaRequired: true };
  }

  if (!(await reserveLoginAttempt(addr, ip))) return { message: "Too many failed sign-in attempts. Please wait and try again.", values, captchaRequired: true };
  const db = await getDb();
  const user = await db.collection<UserDoc>("users").findOne({ email: addr });
  // Always run scrypt so response time doesn't reveal whether the email exists.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) {
    await finishLoginFailure(addr, ip);
    await recordAccountFailure(addr);
    await logAuthEvent("login_failed", { email: addr, reason: user ? "bad_password" : "unknown_email" });
    const after = await loginGuard(addr, ip);
    return { message: "Incorrect email or password.", values, captchaRequired: after.captchaRequired || (await accountCaptchaRequired(addr)) };
  }

  await refundLoginAttempt(addr, ip);
  if (isSuspended(user)) {
    await logAuthEvent("login_blocked", { email: addr, userId: user._id.toHexString(), reason: user.suspension?.kind });
    return { message: user.suspension?.kind === "banned" ? "This account has been closed." : "This account is temporarily locked. Contact support if you think this is a mistake.", values };
  }
  if (user.emailVerified === false) return { message: "Please verify your email before signing in. Check your inbox for the link.", values };
  const rehash = async () => {
    // Upgrade hashes made with older scrypt parameters now that we hold the plaintext. Guarded so a concurrent
    // password change is not overwritten.
    if (passwordNeedsRehash(user.passwordHash)) {
      await db.collection<UserDoc>("users").updateOne({ _id: user._id, passwordHash: user.passwordHash }, { $set: { passwordHash: await hashPassword(password) } });
    }
  };
  if (user.twoFactor?.enabled) {
    await rehash();
    await startPending2fa(user._id, next, user.sessionVersion ?? 0);
    redirect("/login/verify");
  }
  await clearLoginFailures(addr, ip, user._id.toHexString());
  await rehash();
  await createSession(user, userAgent);
  await logAuthEvent("login_success", { email: addr, userId: user._id.toHexString() });
  redirect(next);
}

// ---------- Second factor ----------

const MAX_OTP_ATTEMPTS = 5;

export async function verifySecondFactor(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await authRateLimit("verify-otp", 10))) return { message: TOO_MANY };
  const pending = await getPending2fa();
  if (!pending) redirect("/login?expired=1");

  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { errors: { code: ["Enter the 6-digit code from your authenticator app, or a backup code"] } };

  const db = await getDb();
  const users = db.collection<UserDoc>("users");
  const user = await users.findOne({ _id: pending.userId });
  if (!user?.twoFactor?.enabled || pending.sessionVersion !== (user.sessionVersion ?? 0) || isSuspended(user)) {
    await clearPending2fa();
    redirect("/login");
  }

  const userKey = user._id.toHexString();
  const otpStatus = await otpGuard(userKey);
  if (otpStatus.locked || !(await reserveOtpAttempt(userKey))) return { message: "Too many verification attempts. Please wait and try again." };
  let ok = false;
  let usedBackup = false;
  if (/^\d{6}$/.test(code.replace(/\s/g, ""))) {
    const step = verifyTotp(decrypt(user.twoFactor.secretEnc), code, user.twoFactor.lastStep);
    if (step !== null) {
      // Conditional update: a code can only be used once, even under concurrent requests.
      const res = await users.updateOne({ _id: user._id, "twoFactor.lastStep": { $lt: step } }, { $set: { "twoFactor.lastStep": step } });
      ok = res.modifiedCount === 1;
    }
  } else {
    const res = await users.updateOne({ _id: user._id }, { $pull: { "twoFactor.backupCodeHashes": { $in: [hashBackupCode(code), legacyBackupCodeHash(code)] } } });
    ok = usedBackup = res.modifiedCount === 1;
  }

  if (!ok) {
    await finishOtpFailure(userKey);
    const updated = await db
      .collection("pending_2fa")
      .findOneAndUpdate({ _id: pending._id }, { $inc: { attempts: 1 } }, { returnDocument: "after" });
    await logAuthEvent("otp_failed", { email: user.email, userId: user._id.toHexString() });
    if ((updated?.attempts ?? MAX_OTP_ATTEMPTS) >= MAX_OTP_ATTEMPTS) {
      await clearPending2fa();
      redirect("/login?expired=1");
    }
    return { errors: { code: ["That code didn't work. Codes change every 30 seconds — try the newest one."] } };
  }

  await refundOtpAttempt(userKey);
  await clearPending2fa();
  const { ip, userAgent } = await requestContext();
  await clearLoginFailures(user.email, ip, userKey);
  await createSession(user, userAgent);
  await logAuthEvent(usedBackup ? "backup_code_used" : "login_success", { email: user.email, userId: user._id.toHexString() });
  redirect(safeNext(pending.next));
}

// ---------- Password reset ----------

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["email"]);
  if (!(await authRateLimit("forgot-password", 5))) return { message: TOO_MANY, values };
  if (!(await verifyCaptcha(formData.get("captcha") as string | null, "forgot-password"))) {
    await logAuthEvent("captcha_failed", { reason: "forgot-password" });
    return { message: "Please complete the security check.", values };
  }
  const parsed = z.object({ email }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const addr = parsed.data.email;

  // Same response whether or not the account exists, so this can't be used to discover accounts.
  const done: FormState = { ok: true, message: `If an account exists for ${addr}, we've sent a link to reset your password. It expires in ${RESET_MINUTES} minutes.` };

  const { ip } = await requestContext();
  const { rateLimit } = await import("@/lib/rate-limit");
  if (!(await rateLimit(`reset-email:${sha256(addr)}`, 3, 3600))) return done;

  const db = await getDb();
  const user = await db.collection<UserDoc>("users").findOne({ email: addr });
  await logAuthEvent("password_reset_requested", { email: addr, reason: user ? undefined : "unknown_email" });
  if (!user) { scheduleEmailDelivery(); return done; }

  if (!isSuspended(user) || user.suspension?.kind !== "banned") await issuePasswordReset(user, ip);
  scheduleEmailDelivery();
  return done;
}

// Email verification sets the password once: the field has a show-password toggle, so a second copy only adds friction.
const verifySchema = z.object({ token: z.string().min(20).max(100), password: z.string().min(1, "Choose a password") });

const resetSchema = z
  .object({ token: z.string().min(20).max(100), password: z.string().min(1, "Choose a new password"), confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords don't match" });

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await authRateLimit("reset-password", 10))) return { message: TOO_MANY };
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { token, password } = parsed.data;

  const db = await getDb();
  const reset = await db.collection("password_resets").findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } });
  if (!reset) return { message: "This reset link has expired or was already used. Request a new one." };
  const user = await db.collection<UserDoc>("users").findOne({ _id: reset.userId });
  if (!user) return { message: "This reset link has expired or was already used. Request a new one." };

  const pwError = await checkPassword(password, [user.email, user.name]);
  if (pwError) return { errors: { password: [pwError] } };
  if (await verifyPassword(password, user.passwordHash)) return { errors: { password: ["Choose a password you haven't used here before."] } };

  // Single use: delete first so a concurrent request can't reuse the token.
  const del = await db.collection("password_resets").deleteOne({ _id: reset._id });
  if (del.deletedCount !== 1) return { message: "This reset link has expired or was already used. Request a new one." };

  await db.collection<UserDoc>("users").updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(password), passwordChangedAt: new Date(), emailVerified: true } });
  // The link was mailed to this address, so following it proves control of the mailbox.
  await db.collection("email_verifications").deleteMany({ userId: user._id });
  await revokeAllSessions(user._id);
  const { ip } = await requestContext();
  await clearLoginFailures(user.email, ip, user._id.toHexString());
  await logAuthEvent("password_reset", { email: user.email, userId: user._id.toHexString() });
  await sendEmail(user.email, "Your Baremetal password was changed", `Hi ${user.name},\n\nYour password was just reset and all devices were signed out. If this wasn't you, reset your password again immediately and contact us.\n`).catch((e) =>
    console.error("[auth] password-changed email failed", e),
  );
  redirect("/login?reset=1");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function verifyEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await authRateLimit("verify-email", 10))) return { message: TOO_MANY };
  const token = String(formData.get("token") ?? "");
  if (token.length < 20 || token.length > 100) return { message: "This verification link is invalid or expired." };
  const parsed = verifySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const db = await getDb();
  const record = await db.collection<{ _id: ObjectId; userId: ObjectId; next?: string }>("email_verifications").findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } });
  if (!record) return { message: "This verification link is invalid, expired, or already used." };
  const user = await db.collection<UserDoc>("users").findOne({ _id: record.userId, emailVerified: false });
  if (!user) return { message: "This verification link is invalid or already used." };
  const pwError = await checkPassword(parsed.data.password, [user.email, user.name, user.username ?? ""]);
  if (pwError) return { errors: { password: [pwError] } };
  const passwordHash = await hashPassword(parsed.data.password);
  const claimed = await db.collection("email_verifications").deleteOne({ _id: record._id, expiresAt: { $gt: new Date() } });
  if (!claimed.deletedCount) return { message: "This verification link is invalid or already used." };
  const result = await db.collection<UserDoc>("users").updateOne({ _id: user._id, emailVerified: false }, { $set: { emailVerified: true, passwordHash, passwordChangedAt: new Date(), ...(user.termsVersion === "pending" ? { termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION } : {}) } });
  if (!result.matchedCount) return { message: "This verification link is invalid or already used." };
  // The link was mailed to this address and the owner has just chosen the password, so this is a sign-in.
  const { userAgent } = await requestContext();
  await createSession(user, userAgent);
  await logAuthEvent("login_success", { email: user.email, userId: user._id.toHexString() });
  redirect(safeNext(record.next));
}
