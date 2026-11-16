"use client";

import Link from "next/link";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { track } from "../analytics";
import { MiniMarkdown } from "./mini-markdown";

export type ChatMessage = { role: "user" | "assistant"; content: string };
/** Lets the workspace send a question on the learner's behalf (e.g. "Elaborate"). */
export type TutorControl = { send: (text: string) => void };

const ERROR_MARKER = "__TUTOR_ERROR__";

export function TutorChat({
  exerciseId,
  signedIn,
  initialMessages,
  getContext,
  loginHref,
  onShowHint,
  controlRef,
  onShowDiagnostics,
}: {
  exerciseId: string;
  signedIn: boolean;
  initialMessages: ChatMessage[];
  getContext: () => { code: string; lastOutput: string };
  loginHref: string;
  onShowHint: (() => void) | null;
  controlRef: Ref<TutorControl>;
  /** Opens the free pre-written failure explanations (the Output tab). */
  onShowDiagnostics?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [budgetHit, setBudgetHit] = useState(false);
  const [quota, setQuota] = useState<{ remaining: number; limit: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The in-flight request, so Stop (and leaving the page) ends the call instead of leaving it running and billed.
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  // Show the allowance before the first question (answers served from the cache cost nothing and don't count).
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    fetch("/api/tutor/quota", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => { if (!cancelled && body && typeof body.remaining === "number") setQuota((q) => q ?? body); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [signedIn]);

  // "Thinking… 6s" while waiting for the first words.
  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);

  useImperativeHandle(controlRef, () => ({ send: (text: string) => void send(text) }));

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError(null);
    setBudgetHit(false);
    setElapsed(0);
    setAnnouncement("");
    setInput("");
    setMessages((m) => [...m, { role: "user", content: message }, { role: "assistant", content: "" }]);
    track("tutor_open");
    const controller = new AbortController();
    abortRef.current = controller;
    let reply = "";
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId, message, ...getContext() }),
      });
      const remaining = res.headers.get("X-Tutor-Remaining");
      const limit = res.headers.get("X-Tutor-Limit");
      if (remaining !== null && limit !== null) setQuota({ remaining: Number(remaining), limit: Number(limit) });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        if (body.code === "tutor_budget") setBudgetHit(true);
        throw new Error(body.error ?? "The tutor couldn't answer just now.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        const visible = reply.split(ERROR_MARKER)[0];
        setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: visible }]);
      }
      if (reply.includes(ERROR_MARKER)) throw new Error(reply.split(ERROR_MARKER)[1]);
      setAnnouncement("Tutor replied");
    } catch (e) {
      const stopped = (e as Error).name === "AbortError";
      if (stopped) setAnnouncement("Stopped");
      else setError((e as Error).message);
      // Nothing arrived yet: take the question back out of the thread and into the box. A partial reply is kept.
      setMessages((m) => (m.at(-1)?.role === "assistant" && !m.at(-1)?.content ? m.slice(0, -2) : m));
      if (!stopped || !reply) setInput(message);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  async function clear() {
    setConfirmClear(false);
    try {
      const res = await fetch(`/api/tutor?exerciseId=${encodeURIComponent(exerciseId)}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't delete the conversation.");
      setMessages([]);
      setError(null);
    } catch (e) {
      // Keep the messages: nothing was deleted.
      setError(`${(e as Error).message} Your conversation is still here; try again.`);
    }
  }

  if (!signedIn) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3 p-6">
        <h3 className="font-semibold">Stuck? Ask the tutor.</h3>
        <p className="text-sm text-muted">
          The AI tutor reads your code and errors and helps you work out the answer yourself. It&apos;s free with an account.
        </p>
        <div className="flex gap-2">
          <Link href={loginHref.replace(/^\/login/, "/signup")} className="inline-flex h-9 items-center rounded-lg bg-accent px-3 text-sm font-medium text-accent-ink" onClick={() => track("signup_cta")}>
            Create free account
          </Link>
          <Link href={loginHref} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-busy={busy}>
        {messages.length === 0 && (
          <div className="text-sm text-muted">
            <p>Ask anything about this lesson — what an error means, why your code behaves the way it does, or what to try next.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {onShowHint && (
                <button type="button" onClick={onShowHint} className="rounded-full border border-accent/50 bg-accent-soft px-3 py-1 text-xs text-text hover:brightness-110">
                  Show me the next hint
                </button>
              )}
              {["I don't know where to start", "Explain my error", "Is my approach on the right track?"].map((q) => (
                <button key={q} type="button" onClick={() => send(q)} className="rounded-full border border-border px-3 py-1 text-xs text-text hover:bg-surface-2">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-8 rounded-xl bg-surface-2 px-3 py-2 text-sm whitespace-pre-wrap">
              {m.content}
            </div>
          ) : (
            <div key={i} className="mr-4">
              {m.content ? <MiniMarkdown text={m.content} /> : <span className="text-sm text-muted">Thinking…{elapsed >= 3 ? ` ${elapsed}s` : ""}</span>}
            </div>
          ),
        )}
      </div>
      {error && (
        <p role="alert" className="mx-4 mb-2 rounded-lg bg-err-soft px-3 py-2 text-sm text-err">
          {error}
          {budgetHit && onShowDiagnostics && (
            <>
              {" "}
              <button type="button" className="underline underline-offset-2" onClick={onShowDiagnostics}>
                See what probably went wrong
              </button>
            </>
          )}
        </p>
      )}
      <form
        className="flex items-end gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="tutor-input" className="sr-only">
          Message the tutor
        </label>
        <textarea
          id="tutor-input"
          ref={inputRef}
          rows={2}
          maxLength={4000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // Enter confirms an IME candidate; it must not send the message.
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Ask the tutor… (Enter to send)"
          className="min-h-[2.5rem] flex-1 resize-none rounded-lg border border-field bg-bg px-3 py-2 text-sm placeholder:text-muted"
        />
        <div className="flex flex-col gap-1">
          <button type="submit" disabled={busy || !input.trim()} className="min-h-11 rounded-lg bg-accent px-3 text-sm font-medium text-accent-ink disabled:opacity-50 sm:h-9 sm:min-h-0">
            {busy ? "…" : "Send"}
          </button>
          {busy && (
            <button type="button" onClick={() => abortRef.current?.abort()} className="min-h-11 rounded-lg border border-field px-3 text-sm hover:bg-surface-2 sm:h-9 sm:min-h-0">
              Stop
            </button>
          )}
          {messages.length > 0 && (confirmClear ? (
            <div className="flex items-center gap-1 text-xs">
              <button type="button" onClick={clear} className="min-h-11 rounded-md px-2 text-err hover:bg-err-soft sm:min-h-8">Delete</button>
              <button type="button" onClick={() => setConfirmClear(false)} className="min-h-11 rounded-md px-2 text-muted hover:bg-surface-2 sm:min-h-8">Keep</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmClear(true)} disabled={busy} className="min-h-11 rounded-md px-2 text-xs text-muted hover:text-text sm:min-h-8">
              Clear
            </button>
          ))}
        </div>
      </form>
      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>
      <p className="px-3 pb-2 text-[11px] text-muted">
        The tutor is an AI and can make mistakes. Check its answers against the lesson and your own tests.
      </p>
      {quota && (
        <p className="px-3 pb-2 text-[11px] text-muted">
          {quota.remaining} of {quota.limit} tutor questions left this hour. Repeated common questions and hints don&apos;t count.
        </p>
      )}
    </div>
  );
}
