import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CookieSettingsButton } from "@/components/consent";
import { PasswordForm, PrivacyControls, ProfileForm, RhythmForm } from "@/components/settings/settings-forms";
import { SettingsNav, SettingsSkeleton } from "@/components/settings/settings-nav";
import { Container } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Account settings",
  description: "Manage your Baremetal profile, password, privacy and data.",
  robots: { index: false },
};

export default function SettingsPage() {
  return (
    <Container width="narrow" className="py-10 sm:py-14">
      <h1 className="display text-3xl font-bold sm:text-4xl">Account settings</h1>
      <p className="mt-3 text-muted">Make Baremetal yours. Manage your profile, preferences, and privacy.</p>
      <SettingsNav current="account" />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsBody />
      </Suspense>
    </Container>
  );
}

async function SettingsBody() {
  const user = await requireUser("/settings");
  return (
    <div className="mt-8 divide-y divide-line border-t border-line">
      <section className="py-8">
        <h2 className="display-sm text-lg font-bold">Profile</h2>
        <p className="mt-1 break-words text-sm text-muted">Signed in as {user.email}</p>
        <div className="mt-5">
          <ProfileForm name={user.name} username={user.username} experience={user.experience} profilePublic={user.profilePublic} />
        </div>
      </section>
      <section className="py-8">
        <h2 className="display-sm text-lg font-bold">Learning rhythm</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">Set a gentle weekly goal. There are no streak penalties and no reminders. For every four weeks you meet your goal you save a rest week (up to two), and a saved rest week covers a missed week automatically, so your streak carries on.</p>
        <div className="mt-5">
          <RhythmForm weeklyGoal={user.weeklyGoal} timezone={user.timezone} />
        </div>
      </section>
      <section className="py-8">
        <h2 className="display-sm text-lg font-bold">Password</h2>
        <p className="mt-1 text-sm text-muted">Changing your password signs you out on every other device.</p>
        <div className="mt-5">
          <PasswordForm email={user.email} name={user.name} twoFactorEnabled={user.twoFactorEnabled} />
        </div>
      </section>
      <section className="py-8">
        <h2 className="display-sm text-lg font-bold">Cookies</h2>
        <p className="mt-1 text-sm text-muted">Choose whether we can count your visits with our privacy-friendly analytics.</p>
        <div className="mt-3 text-sm text-accent underline underline-offset-2">
          <CookieSettingsButton />
        </div>
      </section>
      <section className="py-8">
        <h2 className="display-sm text-lg font-bold">Your data</h2>
        <p className="mt-1 text-sm text-muted">
          Your rights are explained in the{" "}
          <Link href="/privacy" className="text-accent underline underline-offset-2">
            Privacy Notice
          </Link>
          .
        </p>
        <div className="mt-5">
          <PrivacyControls twoFactor={user.twoFactorEnabled} />
        </div>
      </section>
    </div>
  );
}
