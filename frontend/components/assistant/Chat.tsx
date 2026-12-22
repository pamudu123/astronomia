"use client";

import "@copilotkit/react-core/v2/styles.css";
import "./assistant.css";

import {
  CopilotChatConfigurationProvider,
  CopilotChatInput,
  CopilotChatSuggestionView,
  CopilotKitProvider,
  CopilotSidebar,
  useAgentContext,
  useConfigureSuggestions,
  useCopilotKit,
} from "@copilotkit/react-core/v2";
import { usePathname, useRouter } from "next/navigation";
import {
  type CSSProperties,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { CONTEXT_DESCRIPTION, type PageContext, type PageKey, pageFromPath, pageKey } from "@/lib/assistant/context";
import { pickFollowUps } from "@/lib/assistant/followups";
import { CONVERSATION_IDLE_MINUTES } from "@/lib/assistant/idle";
import { acknowledged } from "@/lib/assistant/notice";
import {
  ASK_EVENT,
  PANEL_MAX,
  PANEL_MIN,
  PANEL_WIDTH,
  clampWidth,
  followUpInstructions,
} from "@/lib/assistant/panel";
import { type ChatStatus, type LimitText, REPORT_HEADER, limitView, messageLength, readChatStatus, tooLong } from "@/lib/chat";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { accountHeaders } from "@/lib/paid";

import { AiNotice, useAiAcknowledged } from "./AiNotice";
import { IdleReset } from "./IdleReset";
import { NewChat } from "./NewChat";
import { ToolCards } from "./ToolCards";

// The agents' names, shared with app/api/copilotkit/route.ts: the guide answers, the
// suggester writes the follow-up questions under each answer.
const AGENT_ID = "guide";
const SUGGEST_ID = "suggest";
// Where the width the person chose is remembered, in this browser only.
const WIDTH_KEY = "sidera.assistant.width";

type Text = Dictionary["assistant"];
type Tools = Dictionary["allTools"];

/** The chat limits (docs/21): what is left, from the backend, and a message to put back. */
type Limits = {
  status: ChatStatus | null; // null: no limits (local runs), or not known yet
  refresh: () => Promise<ChatStatus | null>;
  restore: string | null; // a refused question's text, to go back into the input
  setRestore: (text: string | null) => void;
};

type Panel = {
  t: Text;
  lang: Locale;
  reading: string | null;
  close: () => void;
  page: PageContext;
  fixed: ReadonlySet<string>;
  limits: Limits;
  /** True after an idle chat was cleared (IdleReset), to say why the panel is empty. */
  fresh: boolean;
  onIdleReset: () => void;
  onNewChat: () => void;
};
const PanelContext = createContext<Panel | null>(null);

function usePanel(): Panel {
  const panel = useContext(PanelContext);
  if (!panel) throw new Error("usePanel outside the chat panel");
  return panel;
}

/** The four-point star used for the assistant everywhere: brass fading to sky blue. */
function Sparkle({ size = 20 }: { size?: number }) {
  // Each star has its own gradient: a shared id breaks when the star that defines it unmounts.
  const gradient = useId();
  return (
    <svg className="sidera-sparkle" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          {/* CSS variables work in style, not in SVG presentation attributes. */}
          <stop offset="0" style={{ stopColor: "var(--gold-hover)" }} />
          <stop offset="0.55" style={{ stopColor: "var(--gold)" }} />
          <stop offset="1" style={{ stopColor: "var(--sky)" }} />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gradient})`}
        d="M12 1.5c.5 4.9 2.4 8.4 9.9 10.5-7.5 2.1-9.4 5.6-9.9 10.5-.5-4.9-2.4-8.4-9.9-10.5 7.5-2.1 9.4-5.6 9.9-10.5Z"
      />
    </svg>
  );
}

/** Name, what the assistant is reading, new chat and close. Replaces CopilotKit's header. */
function Header() {
  const { t, reading, close, onIdleReset, onNewChat } = usePanel();
  return (
    <div className="sidera-panel-top">
      <div className="sidera-panel-header">
        <IdleReset agentId={AGENT_ID} onReset={onIdleReset} />
        <Sparkle size={22} />
        <div className="sidera-panel-heading">
          <h2>{t.title}</h2>
          {reading && <p>{fill(t.reading, { page: reading })}</p>}
        </div>
        <NewChat agentId={AGENT_ID} label={t.newChat} onStart={onNewChat} />
        <button type="button" className="sidera-panel-close" aria-label={t.close} onClick={close}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <LimitBar />
    </div>
  );
}

/**
 * What is left of the chat, at the top of the panel (docs/21): this week's free questions, or
 * the open report's own. Nothing while the chat runs without limits.
 */
function LimitBar() {
  const { t, lang, limits } = usePanel();
  if (!limits.status) return null;
  const view = limitView(limits.status, t.limits, lang);
  return (
    <p
      className="sidera-limit-bar"
      role="status"
      data-left
      data-mode={limits.status.mode}
      data-blocked={view.state === "blocked" || undefined}
    >
      {view.line}
    </p>
  );
}

/** The chat's text box, once it is on the screen. */
function focusInput() {
  window.setTimeout(() => document.querySelector<HTMLElement>(".copilotKitSidebar textarea")?.focus(), 50);
}

/**
 * Before the first message: a greeting in the middle, suggestions, then the input. Until the AI
 * notice is acknowledged it takes the place of the suggestions and the input, so nothing can be
 * sent before (AiNotice.tsx).
 */
function Welcome({ input, suggestionView }: { input: ReactElement; suggestionView: ReactElement }) {
  const { t, fresh, limits } = usePanel();
  const ok = useAiAcknowledged();
  return (
    <div className="sidera-welcome">
      <div className="sidera-welcome-hero">
        <Sparkle size={40} />
        <h3>{t.greeting}</h3>
        <p>{t.welcome}</p>
        {fresh && (
          <p className="sidera-welcome-fresh" role="status">
            {fill(t.notice.fresh, { minutes: CONVERSATION_IDLE_MINUTES })}
          </p>
        )}
      </div>
      {ok ? (
        <>
          {!limits.status?.blocked && <div className="sidera-welcome-chips">{suggestionView}</div>}
          <div className="sidera-welcome-input">{input}</div>
        </>
      ) : (
        <div className="sidera-welcome-notice">
          <AiNotice onAccept={focusInput} autoFocus={false} />
        </div>
      )}
    </div>
  );
}

type SuggestionViewProps = ComponentProps<typeof CopilotChatSuggestionView>;

/**
 * The chips under an answer: only those Astro can answer in full from this page, as many as
 * that leaves, which may be none (lib/assistant/followups.ts). With none, nothing is drawn.
 */
const FollowUps = forwardRef<HTMLDivElement, SuggestionViewProps>(function FollowUps(
  { suggestions, loadingIndexes, onSelectSuggestion, ...rest },
  ref,
) {
  const { page, fixed, limits } = usePanel();
  const picked = pickFollowUps(suggestions, page, loadingIndexes, fixed);
  // Nothing to ask with while the next question has to wait.
  if (picked.chips.length === 0 || limits.status?.blocked) return null;
  return (
    <CopilotChatSuggestionView
      {...rest}
      ref={ref}
      suggestions={picked.chips}
      loadingIndexes={picked.loading}
      onSelectSuggestion={(suggestion, index) => onSelectSuggestion?.(suggestion, picked.original[index])}
    />
  );
});

/** The page's name for the "Reading: …" line: the tool's own name, as the tools page shows it. */
function readingLabel(key: PageKey | null, page: string, t: Text, tools: Tools, shared: boolean): string | null {
  if (shared) return t.shared;
  if (!key) return null;
  if (key === "home") return t.home;
  if (key === "tools") return tools.title;
  const year = page.match(/\b(19|20)\d\d\b/)?.[0] ?? String(new Date().getFullYear());
  return fill(tools.items[key].name, { year });
}

/**
 * Whether the agent has registered with CopilotKit. Static suggestions only load for a known
 * agent, and the agent list arrives from the runtime a moment after the chat mounts.
 */
function useAgentReady(): boolean {
  const { copilotkit } = useCopilotKit();
  return useSyncExternalStore(
    useCallback(
      (onChange: () => void) => {
        const subscription = copilotkit.subscribe({ onAgentsChanged: onChange });
        return () => subscription.unsubscribe();
      },
      [copilotkit],
    ),
    () => Boolean(copilotkit.getAgent(AGENT_ID)),
    () => false,
  );
}

/**
 * Sends the current page context to the agent with every message, and sets the suggestions:
 * the page's own questions before the first message, then follow-ups written after each answer.
 */
function ContextBridge({
  value,
  t,
  lang,
  chipsKey,
}: {
  value: PageContext;
  t: Text;
  lang: Locale;
  chipsKey: PageKey | null;
}) {
  useAgentContext({ description: CONTEXT_DESCRIPTION, value });
  const ready = useAgentReady();
  const chips = useMemo(() => {
    const own = chipsKey && chipsKey in t.chips ? t.chips[chipsKey as keyof Text["chips"]] : [];
    // The page's own questions and "What can you do?"; pages without their own get both general ones.
    const list = own.length ? [...own, t.chips.any[0]] : t.chips.any;
    return list.slice(0, 3).map((message) => ({ title: message, message }));
  }, [chipsKey, t]);
  useConfigureSuggestions(
    { suggestions: chips, available: "before-first-message", consumerAgentId: AGENT_ID },
    [chips, ready],
  );
  const instructions = useMemo(() => followUpInstructions(lang), [lang]);
  useConfigureSuggestions(
    {
      instructions,
      // No fixed count: only questions Astro can answer in full, usually one to three, and
      // none when nothing fits (FollowUps filters again on the page).
      minSuggestions: 0,
      maxSuggestions: 3,
      available: "after-first-message",
      providerAgentId: SUGGEST_ID,
      consumerAgentId: AGENT_ID,
    },
    [instructions, ready],
  );
  return null;
}

/**
 * Questions a page puts to the assistant (askAssistant in lib/assistant/panel.ts): the panel
 * opens and the question is sent as the person's own message.
 */
function AskBridge({ onOpen, limits }: { onOpen: () => void; limits: Limits }) {
  const { copilotkit } = useCopilotKit();
  const { refresh } = limits;
  const ok = useAiAcknowledged();
  // A question asked before the AI notice was acknowledged waits here and is sent after.
  const waiting = useRef<string | null>(null);
  const send = useCallback(
    async (question: string) => {
      const agent = copilotkit.getAgent(AGENT_ID);
      if (!agent) return;
      // Then the limits: a question they would refuse stays unsent; the panel says why
      // (LimitedInput).
      const status = await refresh();
      if (status?.blocked) return;
      agent.addMessage({ id: crypto.randomUUID(), role: "user", content: question });
      void copilotkit.runAgent({ agent });
    },
    [copilotkit, refresh],
  );
  useEffect(() => {
    const onAsk = (event: Event) => {
      const question = (event as CustomEvent<string>).detail;
      onOpen();
      if (!question) return;
      if (acknowledged()) void send(question);
      else waiting.current = question;
    };
    window.addEventListener(ASK_EVENT, onAsk);
    return () => window.removeEventListener(ASK_EVENT, onAsk);
  }, [send, onOpen]);
  useEffect(() => {
    if (!ok || !waiting.current) return;
    const question = waiting.current;
    waiting.current = null;
    void send(question);
  }, [ok, send]);
  return null;
}

/** What is left of the chat, from the website's server (app/api/chat). */
function useChatLimits(active: boolean, report: string | null): Limits {
  const [latest, setLatest] = useState<{ report: string | null; status: ChatStatus | null } | null>(null);
  const status = latest?.report === report ? latest.status : null;
  const sequence = useRef(0);
  const invalidate = useCallback(() => { sequence.current++; }, []);
  const [restore, setRestore] = useState<string | null>(null);
  const refresh = useCallback(async (): Promise<ChatStatus | null> => {
    const id = ++sequence.current;
    let found: ChatStatus | null = null;
    try {
      // The paid report open on the page, whose own questions the chat then uses.
      const url = report ? `/api/chat?report=${encodeURIComponent(report)}` : "/api/chat";
      const response = await fetch(url, {
        headers: await accountHeaders(), cache: "no-store", signal: AbortSignal.timeout(15_000),
      });
      if (response.ok && response.status !== 204) found = readChatStatus(await response.json());
    } catch {
      // The page and input stay usable. The chat route enforces the actual allowance.
    }
    if (id !== sequence.current) return null;
    setLatest({ report, status: found });
    return found;
  }, [report]);
  useEffect(() => {
    // Asks the server when the panel opens, and again when a paid report opens or closes; the
    // state is set once its answer arrives.
    if (active) void refresh();
    return invalidate;
  }, [active, refresh, invalidate]);
  // A block ends at a known time (a minute for a burst, a day, a week): look again then, so
  // the input comes back without closing and reopening the panel.
  const until = status?.blocked?.until ?? null;
  useEffect(() => {
    if (!active || !until) return;
    const wait = new Date(until).getTime() - Date.now();
    if (Number.isNaN(wait)) return;
    // Long waits are looked at again each hour: a timer cannot run for weeks.
    const timer = window.setTimeout(() => void refresh(), Math.min(Math.max(wait, 0) + 1000, 3_600_000));
    return () => window.clearTimeout(timer);
  }, [active, until, status, refresh]);
  return useMemo(() => ({ status, refresh, restore, setRestore }), [status, refresh, restore]);
}

/**
 * A question that got no answer at all: the chat route refused it (a limit reached between the
 * last look and sending, a message too long), or the run failed before a word was written. Take
 * it back out of the conversation and put its text back in the input, so nothing typed is lost
 * and it is not sent again, unanswered, with the next question.
 */
function LimitsBridge({ limits }: { limits: Limits }) {
  const { copilotkit } = useCopilotKit();
  const { refresh, setRestore } = limits;
  useEffect(() => {
    const subscription = copilotkit.subscribe({
      onError: async ({ code }) => {
        if (!String(code).startsWith("agent_run_failed")) return;
        await refresh();
        const agent = copilotkit.getAgent(AGENT_ID);
        const last = agent?.messages.at(-1);
        if (!agent || last?.role !== "user") return;
        agent.setMessages(agent.messages.slice(0, -1));
        setRestore(typeof last.content === "string" ? last.content : "");
      },
    });
    return () => subscription.unsubscribe();
  }, [copilotkit, refresh, setRestore]);
  return null;
}

function onScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/** Is the page scrolled down from its top? */
const useScrolled = () =>
  useSyncExternalStore(
    onScroll,
    () => window.scrollY > 120,
    () => false,
  );

/** "Get the full report": the report's own card on this page, or the chart page to make one. */
function useFullReport(lang: Locale, close: () => void): () => void {
  const router = useRouter();
  return useCallback(() => {
    // A page kept alive behind this one (Next.js) can have a card too: only the one on screen.
    const cards = document.querySelectorAll<HTMLElement>('[data-card="full-report"]');
    const card = Array.from(cards).find((found) => found.offsetParent !== null);
    if (!card) {
      router.push(`/${lang}/hadahan`);
      return;
    }
    // On a phone the panel covers the page: close it to show the card.
    if (!window.matchMedia("(min-width: 768px)").matches) close();
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
  }, [lang, close, router]);
}

type InputProps = ComponentProps<typeof CopilotChatInput>;

/**
 * CopilotKit's input with the chat limits (docs/21): a character counter under it and, when the
 * next question has to wait, a friendly message with the date in place of the box. What is left
 * shows at the top of the panel (LimitBar). Nothing typed is lost: a refused or too long message
 * stays in the input.
 */
function LimitedInput(props: InputProps) {
  const { t, lang, limits, close } = usePanel();
  const { status, refresh, restore, setRestore } = limits;
  const words: LimitText = t.limits;
  const openReport = useFullReport(lang, close);
  const { value, onChange, onSubmitMessage, isRunning } = props;

  // A refused question's text comes back into an empty input.
  useEffect(() => {
    if (restore === null) return;
    // Before anything typed since, so neither is lost.
    onChange?.(value ? `${restore}\n${value}` : restore);
    setRestore(null);
  }, [restore, value, onChange, setRestore]);

  // After each answer, what is left has changed.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !isRunning) void refresh();
    wasRunning.current = Boolean(isRunning);
  }, [isRunning, refresh]);

  // True while the limits are looked up for a message: a second Enter must not send it twice.
  const sending = useRef(false);
  const submit = useCallback(
    async (text: string) => {
      if (sending.current) return;
      if (tooLong(text, status)) return; // stays in the input, to be shortened
      sending.current = true;
      try {
        const fresh = await refresh();
        if (fresh?.blocked || tooLong(text, fresh)) return; // the message below says why
        onSubmitMessage?.(text);
      } finally {
        sending.current = false;
      }
    },
    [status, refresh, onSubmitMessage],
  );

  if (!status) return <CopilotChatInput {...props} addMenuButton={() => null} />;

  const view = limitView(status, words, lang);
  if (view.state === "blocked") {
    return (
      <div className="sidera-limit" role="status" data-limit={view.reason}>
        <p>{view.message}</p>
        {value ? <p className="sidera-limit-kept">{words.kept}</p> : null}
        {view.offerReport && (
          <button type="button" className="btn btn-primary" onClick={openReport} data-get-report>
            {words.getReport}
          </button>
        )}
      </div>
    );
  }

  const length = messageLength(value ?? "");
  const over = length > status.max_length;
  return (
    <div className="sidera-limited">
      <CopilotChatInput {...props} addMenuButton={() => null} onSubmitMessage={submit} />
      {length > 0 && (
        <div className="sidera-limit-line">
          <span className="sidera-counter" data-over={over || undefined} aria-live="polite">
            {fill(words.counter, { count: length, max: status.max_length })}
          </span>
        </div>
      )}
      {over && (
        <p className="sidera-limit-note" role="alert">
          {fill(words.tooLong, { max: status.max_length })}
        </p>
      )}
    </div>
  );
}

/** The width the person last chose, or the default. Storage can be missing or blocked. */
function savedWidth(): number {
  try {
    const saved = Number(window.localStorage.getItem(WIDTH_KEY));
    if (saved) return clampWidth(saved, window.innerWidth);
  } catch {
    // Private windows and blocked storage: use the default.
  }
  return PANEL_WIDTH;
}

/**
 * The panel's left edge, which people drag to make the chat wider or narrower (laptops only;
 * on a phone the panel covers the screen). Arrow keys move it too, Home goes back to the default.
 */
function ResizeHandle({ width, onChange, label }: { width: number; onChange: (w: number) => void; label: string }) {
  const frame = useRef(0);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    // While dragging, the page follows the edge at once instead of easing after it.
    document.documentElement.classList.toggle("sidera-resizing", dragging);
    return () => document.documentElement.classList.remove("sidera-resizing");
  }, [dragging]);
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const next = clampWidth(window.innerWidth - event.clientX, window.innerWidth);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => onChange(next));
  };
  const key = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 80 : 24;
    const next =
      event.key === "ArrowLeft"
        ? width + step
        : event.key === "ArrowRight"
          ? width - step
          : event.key === "Home"
            ? PANEL_WIDTH
            : null;
    if (next === null) return;
    event.preventDefault();
    onChange(clampWidth(next, window.innerWidth));
  };
  return (
    <div
      className="sidera-resize"
      data-dragging={dragging || undefined}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={PANEL_MIN}
      aria-valuemax={PANEL_MAX}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={move}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onDoubleClick={() => onChange(PANEL_WIDTH)}
      onKeyDown={key}
    />
  );
}

/**
 * The CopilotKit chat, as a panel on the right like a browser's side panel. On a laptop it
 * pushes the page aside; on a phone it covers the screen. Loaded in the browser only, after
 * the page (see Assistant.tsx), so CopilotKit never runs during server rendering.
 */
export default function Chat({
  lang,
  t,
  tools,
  page,
  report,
}: {
  lang: Locale;
  t: Text;
  tools: Tools;
  page: PageContext | null;
  /** The paid report open on the page (its order id), whose own questions the chat uses. */
  report: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(savedWidth);
  const resize = useCallback((next: number) => {
    setWidth(next);
    try {
      window.localStorage.setItem(WIDTH_KEY, String(next));
    } catch {
      // Not remembered in private windows; the panel still resizes.
    }
  }, []);
  // A smaller window can leave a wide panel too wide: bring it back inside the limits.
  useEffect(() => {
    const fit = () => setWidth((current) => clampWidth(current, window.innerWidth));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const openPanel = useCallback(() => setOpen(true), []);
  const limits = useChatLimits(open, report);
  // Sent with every question. CopilotKit keeps the first headers function, so it reads the
  // report from a ref rather than closing over it.
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);
  const headers = useCallback(async (): Promise<Record<string, string>> => {
    const signedIn = await accountHeaders();
    const open = reportRef.current;
    return open ? { ...signedIn, [REPORT_HEADER]: open } : signedIn;
  }, []);
  const scrolled = useScrolled();
  const [fresh, setFresh] = useState(false);
  const onIdleReset = useCallback(() => setFresh(true), []);
  // Asked for, so the welcome screen does not say the chat was cleared for being idle.
  const onNewChat = useCallback(() => {
    setFresh(false);
    // Laptops only, so phones don't pop up the keyboard.
    if (window.matchMedia("(min-width: 768px)").matches) focusInput();
  }, []);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // Keyboard: Escape closes; opening moves focus to the input, or to the AI notice in its place
  // (laptops only, so phones don't pop up the keyboard); closing returns focus to the launcher.
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) launcher.current?.focus();
      return;
    }
    wasOpen.current = true;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const focus = window.setTimeout(() => {
      if (window.matchMedia("(min-width: 768px)").matches) {
        // The input, or the AI notice in its place until that is acknowledged.
        document.querySelector<HTMLElement>(".copilotKitSidebar textarea, .copilotKitSidebar [data-ai-notice]")?.focus();
      } else {
        document.querySelector<HTMLElement>(".copilotKitSidebar .sidera-panel-close:not(.sidera-panel-new)")?.focus();
      }
    }, 50);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(focus);
    };
  }, [open]);
  const pathname = usePathname();
  const value = useMemo(() => page ?? { page: pageFromPath(pathname), language: lang }, [page, pathname, lang]);
  const key = pageKey(value.page);
  const panel = useMemo<Panel>(
    () => ({
      t,
      lang,
      reading: readingLabel(key, value.page, t, tools, Boolean(value.shared)),
      close: () => setOpen(false),
      page: value,
      // The site's own page questions, shown before the first message: never filtered.
      fixed: new Set(Object.values(t.chips).flat()),
      limits,
      fresh,
      onIdleReset,
      onNewChat,
    }),
    [t, lang, tools, key, value, limits, fresh, onIdleReset, onNewChat],
  );

  return (
    <CopilotKitProvider
      runtimeUrl="/api/copilotkit"
      useSingleEndpoint
      agentId={AGENT_ID}
      enableInspector={false}
      // The sign in and the open paid report, so its questions use the report's own (docs/21).
      headers={headers}
    >
      <ContextBridge value={value} t={t} lang={lang} chipsKey={key} />
      <ToolCards lang={lang} t={t.cards} />
      <AskBridge onOpen={openPanel} limits={limits} />
      <LimitsBridge limits={limits} />
      <PanelContext value={panel}>
        {/* "dark" switches CopilotKit to light text; assistant.css sets the site colours.
            The panel's width is a CSS variable: CopilotKit reads its width prop only once,
            but it measures the panel, so the page's margin follows the variable. */}
        <div className="dark assistant-theme" style={{ "--sidera-panel-width": `${width}px` } as CSSProperties}>
          {open && <ResizeHandle width={width} onChange={resize} label={t.resize} />}
          {!open && (
            <button
              ref={launcher}
              type="button"
              aria-label={t.open}
              data-short={t.title}
              className={scrolled ? "sidera-launcher sidera-launcher-small" : "sidera-launcher"}
              onClick={() => setOpen(true)}
            >
              <Sparkle size={18} />
              <span>{t.open}</span>
            </button>
          )}
          {/* Owns the conversation's id. Without it above the chat, startNewThread (IdleReset,
              NewChat) changes an inner copy the chat never reads, and nothing is cleared. */}
          <div inert={!open}>
            <CopilotChatConfigurationProvider agentId={AGENT_ID}>
              <CopilotSidebar
                open={open}
                onOpenChange={setOpen}
                position="right"
                header={Header}
                // The launcher above replaces CopilotKit's round toggle button.
                toggleButton="sidera-hidden"
                welcomeScreen={Welcome}
                suggestionView={FollowUps}
                labels={{
                  modalHeaderTitle: t.title,
                  sidebarLabel: t.title,
                  welcomeMessageText: t.welcome,
                  chatInputPlaceholder: t.placeholder,
                  chatDisclaimerText: t.note,
                  chatToggleOpenLabel: t.open,
                  chatToggleCloseLabel: t.close,
                }}
                // The limits around CopilotKit's input (no attachments or tools menu yet, so no "+").
                input={LimitedInput}
              />
            </CopilotChatConfigurationProvider>
          </div>
        </div>
      </PanelContext>
    </CopilotKitProvider>
  );
}
