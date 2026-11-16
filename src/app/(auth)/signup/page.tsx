import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { safeNext } from "@/lib/auth";
import { AuthShell } from "../auth-shell";
import { SignupForm } from "../auth-forms";

export const metadata: Metadata = {
  title: "Create your free account",
  description: "Create a free Baremetal account to save your progress through the courses and get help from the AI tutor.",
  alternates: { canonical: "/signup" },
};

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthShell
      title="Create your free account"
      intro="Save your progress and get help from the AI tutor. We email you a link; you choose your password once, when you follow it."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-accent underline underline-offset-2">
            Sign in
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="space-y-5" aria-busy="true"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-11" /></div>}>
        <SignupBody searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function SignupBody({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const sp = await searchParams;
  return <SignupForm next={safeNext(sp.next, "")} />;
}
