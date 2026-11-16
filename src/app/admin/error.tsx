"use client";

import { Container } from "@/components/ui";

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return <Container className="max-w-[80rem] py-6">
    <h1 className="text-2xl font-semibold">Admin data unavailable</h1>
    <p role="alert" className="mt-3 text-muted">The dashboard could not load. Health and analytics are unknown; no zero values are being substituted.</p>
    <button onClick={() => retry()} className="mt-4 rounded border border-border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">Try again</button>
  </Container>;
}
