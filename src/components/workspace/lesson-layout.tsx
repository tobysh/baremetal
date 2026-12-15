"use client";

import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type TouchEvent } from "react";
import { jumpEvent, type LessonTarget } from "./lesson-jump";
import styles from "./lesson-layout.module.css";

const preferenceKey = "bm:workspace:reading-width";
const subscribe = (listener: () => void) => {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
};
function readWidth() {
  try {
    const value = Number(localStorage.getItem(preferenceKey) ?? 40);
    return Number.isFinite(value) ? Math.max(32, Math.min(60, value)) : 40;
  } catch { return 40; }
}

type LayoutState = { focused: boolean; setFocused: (focused: boolean) => void };
const LayoutContext = createContext<LayoutState | null>(null);

/**
 * The "focus on code" toggle for the two-column (lg and up) layout, rendered inside the workspace's task or tab row so
 * it needs no toolbar of its own. Below lg the "Read lesson / Code & feedback" tabs do this job, so it stays hidden.
 * The full task is one click away in the task strip, and Alt+1 jumps to it in the lesson. Renders nothing outside a
 * LessonLayout.
 */
export function LayoutControls({ className = "" }: { className?: string }) {
  const layout = use(LayoutContext);
  if (!layout) return null;
  const label = layout.focused ? "Show the lesson next to the code" : "Focus on code: hide the lesson";
  return (
    <button type="button" aria-pressed={layout.focused} aria-label={label} title={label} onClick={() => layout.setFocused(!layout.focused)}
      className={`hidden min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text lg:inline-flex ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {layout.focused
          ? <><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><path d="M8 3.5v13" /></>
          : <path d="M3 7.5V4a1 1 0 0 1 1-1h3.5M12.5 3H16a1 1 0 0 1 1 1v3.5M17 12.5V16a1 1 0 0 1-1 1h-3.5M7.5 17H4a1 1 0 0 1-1-1v-3.5" />}
      </svg>
    </button>
  );
}

/** Both panes stay mounted so switching views never discards code or tutor state. */
export function LessonLayout({ reading, workspace }: { reading: ReactNode; workspace: ReactNode }) {
  const savedWidth = useSyncExternalStore(subscribe, readWidth, () => 40);
  const [width, setWidth] = useState<number | null>(null);
  const [view, setView] = useState<"lesson" | "code">("lesson");
  const currentView = useRef(view);
  const scrollPositions = useRef({ lesson: 0, code: 0 });
  const restoreScroll = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const readingWidth = width ?? savedWidth;
  const panes = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const clamp = (value: number) => Math.max(32, Math.min(60, Math.round(value)));
  const layoutState = useMemo(() => ({ focused, setFocused }), [focused]);

  const switchView = useCallback((target: "lesson" | "code") => {
    if (target === currentView.current) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      scrollPositions.current[currentView.current] = window.scrollY;
      restoreScroll.current = scrollPositions.current[target];
    }
    currentView.current = target;
    setView(target);
  }, []);

  useLayoutEffect(() => {
    if (restoreScroll.current === null) return;
    window.scrollTo({ top: restoreScroll.current, behavior: "instant" });
    restoreScroll.current = null;
  }, [view]);

  useEffect(() => {
    function show(target: LessonTarget) {
      switchView(target);
      setFocused((current) => (target === "lesson" ? false : current));
      // The editor is lazy and, on phones, only just became visible, so focus it once the pane has laid out.
      const focusEditor = (tries = 0) => {
        const el = document.querySelector<HTMLElement>("#view-panel-code .cm-content");
        if (el && el.offsetParent !== null) el.focus();
        else if (tries < 10) setTimeout(() => focusEditor(tries + 1), 60);
        else document.getElementById("view-panel-code")?.focus();
      };
      requestAnimationFrame(() => {
        if (target === "code") focusEditor();
        else {
          const reading = document.getElementById("view-panel-lesson");
          reading?.focus({ preventScroll: true });
          document.getElementById("task")?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      });
    }
    const onJump = (event: Event) => show((event as CustomEvent<LessonTarget>).detail);
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.code === "Digit1") { event.preventDefault(); show("lesson"); }
      else if (event.code === "Digit2") { event.preventDefault(); show("code"); }
    };
    window.addEventListener(jumpEvent, onJump);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(jumpEvent, onJump); window.removeEventListener("keydown", onKey); };
  }, [switchView]);

  // Phones: swipe sideways on the lesson text or the panels to switch between reading and coding. Touches that start in
  // the editor, a code block or a form field are left alone, since they scroll or select sideways themselves.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const selectingText = () => window.getSelection()?.isCollapsed === false;
  useEffect(() => {
    const cancelSelectionSwipe = () => { if (selectingText()) swipe.current = null; };
    document.addEventListener("selectionchange", cancelSelectionSwipe);
    return () => document.removeEventListener("selectionchange", cancelSelectionSwipe);
  }, []);
  function swipeStart(event: TouchEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    const t = event.touches[0];
    swipe.current = event.touches.length === 1 && !selectingText() && !target.closest(".cm-editor, pre, textarea, input, select, a, button, summary, [contenteditable], [role=separator], [data-no-swipe]") ? { x: t.clientX, y: t.clientY } : null;
  }
  function swipeMove(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current;
    if (!start) return;
    const touch = event.touches[0];
    // Once a gesture becomes a vertical scroll or text selection, it cannot turn into navigation.
    if (event.touches.length !== 1 || selectingText() || (Math.abs(touch.clientY - start.y) > 12 && Math.abs(touch.clientY - start.y) > Math.abs(touch.clientX - start.x))) swipe.current = null;
  }
  function swipeEnd(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || selectingText() || window.matchMedia("(min-width: 1024px)").matches || !event.changedTouches.length) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - start.x;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(t.clientY - start.y) * 2) return;
    const target = dx < 0 ? "code" : "lesson";
    switchView(target);
  }

  function resize(value: number) {
    setWidth(value);
    try { localStorage.setItem(preferenceKey, String(value)); } catch { /* Layout still works without storage. */ }
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const rect = panes.current?.getBoundingClientRect();
    if (!dragging || !rect?.width) return;
    resize(clamp(((event.clientX - rect.left) / rect.width) * 100));
  }
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 5 : 2;
    const next = event.key === "ArrowLeft" ? readingWidth - step : event.key === "ArrowRight" ? readingWidth + step : event.key === "Home" ? 32 : event.key === "End" ? 60 : null;
    if (next === null) return;
    event.preventDefault();
    resize(clamp(next));
  }

  return (
    <div className={styles.layout} data-view={view} data-focused={focused} style={{ "--reading-width": `${readingWidth}%` } as CSSProperties}>
      <div className={styles.toolbar}>
        <div className={styles.views} role="tablist" aria-label="Lesson views">
          {(["lesson", "code"] as const).map((item) => (
            <button key={item} id={`view-${item}`} type="button" role="tab" aria-selected={view === item} aria-controls={`view-panel-${item}`} tabIndex={view === item ? 0 : -1}
              onClick={() => switchView(item)} onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const target = event.key === "Home" ? "lesson" : event.key === "End" ? "code" : view === "lesson" ? "code" : "lesson";
                switchView(target);
                document.getElementById(`view-${target}`)?.focus();
              }}>
              {item === "lesson" ? "Read lesson" : "Code & feedback"}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.panes} ref={panes} onTouchStart={swipeStart} onTouchMove={swipeMove} onTouchEnd={swipeEnd} onTouchCancel={() => { swipe.current = null; }}>
        <div id="view-panel-lesson" role="tabpanel" tabIndex={0} aria-labelledby="view-lesson" className={styles.reading}>{reading}</div>
        <div
          role="separator" aria-orientation="vertical" aria-label="Resize the reading pane" aria-valuemin={32} aria-valuemax={60} aria-valuenow={readingWidth} aria-valuetext={`${readingWidth} percent`}
          tabIndex={0} className={styles.divider} data-dragging={dragging}
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDragging(true); }}
          onPointerMove={drag} onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)} onKeyDown={keys}
        />
        <div id="view-panel-code" role="tabpanel" tabIndex={0} aria-labelledby="view-code" className={styles.workspace}>
          <LayoutContext value={layoutState}>{workspace}</LayoutContext>
        </div>
      </div>
    </div>
  );
}
