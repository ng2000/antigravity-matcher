"use client";

import { ArrowLeft, Ban, Flag, HeartCrack, MoreVertical, Phone, Send, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { normalisePhone } from "@/lib/phone";
import { PageTitle } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { Button, EmptyState, ErrorState, Sheet, Spinner, useToast, type SheetHandle, LoadingStatus } from "../ui";
import { BlockSheet, EndMatchSheet, ProfileSheet, ReportSheet } from "./ProfileSheet";
import type { Candidate, ChatMessage, Thread } from "./types";

const POLL_MS = 4000;
const SLOW_MS = 10_000;
const QUIET_MS = 60_000;
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
function day(iso: string) {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(days > 300 ? { year: "numeric" } : {}) });
}

const CLOSED = "This match has ended, so the chat is closed.";

interface Unsent {
  key: number;
  body: string;
  failed: boolean;
}

function Conversation({ thread, myId, onBack, onLeave, onClosedByOther, onActivity }: {
  thread: Thread;
  myId: string;
  onBack: () => void;
  /** This member ended or blocked the match. */
  onLeave: () => void;
  /** The server says the chat is no longer open. The conversation stays to say so. */
  onClosedByOther: () => void;
  onActivity: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [unsent, setUnsent] = useState<Unsent[]>([]);
  const [ended, setEnded] = useState("");
  const [said, setSaid] = useState("");
  const [hasOlder, setHasOlder] = useState(false);
  const [lastReadId, setLastReadId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [draft, setDraft] = useState("");
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [dialog, setDialog] = useState<"menu" | "report" | "block" | "unmatch" | null>(null);
  const [profile, setProfile] = useState<Candidate | null>(null);
  const menu = useRef<SheetHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const keepFromBottom = useRef<number | null>(null);
  // Only what the server listed moves the cursor, so a send never jumps over an unseen reply.
  const cursor = useRef<string | null>(null);
  const lastActive = useRef(Date.now());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const keys = useRef(0);
  const peer = thread.candidateId;

  const merge = (current: ChatMessage[] | null, incoming: ChatMessage[]) => {
    const known = new Set((current ?? []).map((m) => m.id));
    const fresh = incoming.filter((m) => !known.has(m.id));
    if (!fresh.length && current) return current;
    return [...(current ?? []), ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  };

  /** A refusal that means there is no chat any more. */
  const closed = useCallback(
    (err: unknown) => {
      if (!(err instanceof RequestError) || (err.status !== 403 && err.status !== 404)) return false;
      setEnded(/restricted/i.test(err.message) ? err.message : CLOSED);
      onClosedByOther();
      return true;
    },
    [onClosedByOther]
  );

  const loadInitial = useCallback(async () => {
    setError("");
    try {
      const data = await request<{ messages: ChatMessage[]; hasOlder: boolean; lastReadId: string | null }>(`/api/messages?peerId=${peer}`);
      cursor.current = data.messages.at(-1)?.id ?? null;
      setMessages(data.messages);
      setHasOlder(data.hasOlder);
      setLastReadId(data.lastReadId);
      onActivity();
    } catch (err) {
      if (closed(err)) setMessages([]);
      else setError(messageOf(err));
    }
  }, [peer, onActivity, closed]);
  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const ready = messages !== null;
  useEffect(() => {
    if (!ready || ended) return;
    const abort = new AbortController();
    let running = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      // A quiet minute slows the checks down.
      timer = setTimeout(poll, Date.now() - lastActive.current > QUIET_MS ? SLOW_MS : POLL_MS);
    };
    const poll = async () => {
      if (running) return;
      if (document.visibilityState !== "visible") return schedule();
      running = true;
      try {
        const after = cursor.current ? `&afterId=${cursor.current}` : "";
        const data = await request<{ messages: ChatMessage[]; lastReadId: string | null }>(`/api/messages?peerId=${peer}${after}`, { signal: abort.signal });
        if (abort.signal.aborted) return;
        setOffline(false);
        setLastReadId(data.lastReadId);
        if (data.messages.length) {
          cursor.current = data.messages.at(-1)!.id;
          lastActive.current = Date.now();
          setMessages((current) => merge(current, data.messages));
          const theirs = data.messages.filter((m) => m.fromCandidateId === peer);
          if (theirs.length) setSaid(`${thread.fullName}: ${theirs.map((m) => m.body).join(". ")}`);
          onActivity();
        }
      } catch (err) {
        if (!abort.signal.aborted && !closed(err)) setOffline(true);
      } finally {
        running = false;
        if (!abort.signal.aborted) schedule();
      }
    };
    const wake = () => {
      const slow = Date.now() - lastActive.current > QUIET_MS;
      lastActive.current = Date.now();
      if (slow) {
        clearTimeout(timer);
        void poll();
      }
    };
    const shown = () => {
      if (document.visibilityState !== "visible") return;
      lastActive.current = Date.now();
      clearTimeout(timer);
      void poll();
    };
    schedule();
    document.addEventListener("visibilitychange", shown);
    window.addEventListener("focus", shown);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      abort.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", shown);
      window.removeEventListener("focus", shown);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [ready, ended, peer, onActivity, closed, thread.fullName]);

  // Stay at the newest message, except when older ones are added above.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = keepFromBottom.current === null ? el.scrollHeight : el.scrollHeight - keepFromBottom.current;
    keepFromBottom.current = null;
  }, [messages, unsent]);

  async function older() {
    if (!messages?.length) return;
    setLoadingOlder(true);
    try {
      const data = await request<{ messages: ChatMessage[]; hasOlder: boolean }>(`/api/messages?peerId=${peer}&beforeId=${messages[0].id}`);
      const el = scroller.current;
      keepFromBottom.current = el ? el.scrollHeight - el.scrollTop : null;
      setMessages((current) => [...data.messages, ...(current ?? [])]);
      setHasOlder(data.hasOlder);
    } catch (err) {
      if (!closed(err)) toast.error(messageOf(err));
    } finally {
      setLoadingOlder(false);
    }
  }

  /** Messages leave one at a time, in the order they were written. */
  function post(key: number, body: string) {
    lastActive.current = Date.now();
    queue.current = queue.current.then(async () => {
      try {
        const { message } = await request<{ message: ChatMessage }>("/api/messages", { method: "POST", json: { toCandidateId: peer, body } });
        setUnsent((list) => list.filter((m) => m.key !== key));
        setMessages((current) => merge(current, [message]));
        onActivity();
      } catch (err) {
        setUnsent((list) => list.map((m) => (m.key === key ? { ...m, failed: true } : m)));
        if (!closed(err) && err instanceof RequestError) toast.error(err.message);
      }
    });
  }
  function send() {
    const body = draft.trim();
    if (!body || !messages || ended) return;
    const key = ++keys.current;
    setDraft("");
    setUnsent((list) => [...list, { key, body, failed: false }]);
    post(key, body);
  }
  function retry(message: Unsent) {
    setUnsent((list) => list.map((m) => (m.key === message.key ? { ...m, failed: false } : m)));
    post(message.key, message.body);
  }

  async function viewProfile() {
    try {
      setProfile((await request<{ candidate: Candidate }>(`/api/candidates/${peer}`)).candidate);
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  const readIndex = messages?.findIndex((m) => m.id === lastReadId) ?? -1;
  const lastMine = messages?.findLastIndex((m) => m.fromCandidateId === myId) ?? -1;
  const menuItem = "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left font-medium hover:bg-stone-100";
  return (
    <section aria-label={`Conversation with ${thread.fullName}`} className="flex h-dvh min-w-0 flex-col bg-surface lg:h-full">
      <h1 data-view-heading className="sr-only">{thread.fullName}</h1>
      <header className="flex items-center gap-2 border-b border-stone-200 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:px-4">
        <button type="button" onClick={onBack} className="icon-btn lg:hidden" aria-label="Back to chats"><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" onClick={viewProfile} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left hover:bg-stone-100">
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full"><Photo photo={thread.photos[0]} name={thread.fullName} tone={thread.avatarTone} alt="" /></span>
          <span className="min-w-0">
            <span className="flex font-semibold"><span className="truncate">{thread.fullName}</span><span className="shrink-0">, {thread.age}</span></span>
            <span className="block truncate text-sm text-stone-600">
              {thread.contactPerson ? `Contact: ${thread.contactPerson.name} (${thread.contactPerson.relation})` : [thread.profession, thread.city].filter(Boolean).join(", ")}
            </span>
          </span>
        </button>
        <button type="button" onClick={() => setDialog("menu")} className="icon-btn" aria-label="Conversation options"><MoreVertical className="h-5 w-5" /></button>
      </header>

      <p className="border-b border-stone-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
        Never send money or share OTPs. Report anyone who asks. <Link href="/safety" className="link">Safety advice</Link>
      </p>
      {offline && !ended && <p role="status" className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">Reconnecting… new messages will appear shortly.</p>}
      <p className="sr-only" aria-live="polite">{said}</p>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas px-4 py-5">
        {error ? (
          <ErrorState message={error} onRetry={loadInitial} />
        ) : !messages ? (
          <div role="status" className="flex h-full items-center justify-center text-stone-500"><Spinner className="h-6 w-6" /><span className="sr-only">Loading messages</span></div>
        ) : (
          <>
            {hasOlder && <div className="mb-4 text-center"><Button variant="quiet" busy={loadingOlder} onClick={older}>Show earlier messages</Button></div>}
            {messages.length === 0 && unsent.length === 0 && !ended && (
              <div className="mx-auto max-w-xs py-10 text-center text-stone-600">
                <p className="font-semibold text-stone-900">You both said yes.</p>
                <p className="mt-1 text-[15px]">Start with something from their profile: a place, a hobby, a question about family.</p>
              </div>
            )}
            <ol className="space-y-1.5">
              {messages.map((m, i) => {
                const mine = m.fromCandidateId === myId;
                const newDay = i === 0 || day(messages[i - 1].createdAt) !== day(m.createdAt);
                return (
                  <li key={m.id}>
                    {newDay && <p className="py-3 text-center text-xs font-medium text-stone-500">{day(m.createdAt)}</p>}
                    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[82%] rounded-2xl px-3.5 py-2 sm:max-w-[70%] ${mine ? "rounded-br-md bg-primary text-white" : "rounded-bl-md border border-stone-200 bg-surface"}`}>
                        <span className="sr-only">{mine ? "You" : thread.fullName}: </span>
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <p className={`mt-0.5 text-right text-xs ${mine ? "text-white/75" : "text-stone-500"}`}>{time(m.createdAt)}</p>
                      </div>
                    </div>
                    {mine && i === lastMine && unsent.length === 0 && <p className="mt-1 text-right text-xs text-stone-500">{readIndex >= i ? "Read" : "Sent"}</p>}
                  </li>
                );
              })}
              {unsent.map((m) => (
                <li key={`unsent-${m.key}`} className="flex flex-col items-end">
                  <div className="max-w-[82%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-white opacity-80 sm:max-w-[70%]">
                    <span className="sr-only">You: </span>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  </div>
                  {m.failed ? (
                    <button type="button" className="min-h-[44px] text-xs font-semibold text-rose-700 underline underline-offset-4" disabled={Boolean(ended)} onClick={() => retry(m)}>Not sent. Tap to try again.</button>
                  ) : (
                    <p className="mt-1 text-xs text-stone-500">Sending</p>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>

      {ended ? (
        <div className="space-y-3 border-t border-stone-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
          <p role="alert" className="text-stone-700">{ended}</p>
          <Button onClick={onBack}>Back to chats</Button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-stone-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <textarea
            aria-label={`Message ${thread.fullName}`}
            rows={1}
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Write a message"
            className="input max-h-36 min-h-[44px] resize-none [field-sizing:content]"
          />
          <button type="submit" disabled={!draft.trim() || !messages} aria-label="Send" className="btn-primary h-11 w-11 shrink-0 rounded-full p-0">
            <Send className="h-5 w-5" />
          </button>
        </form>
      )}

      {dialog === "menu" && (
        <Sheet ref={menu} title={thread.fullName} size="sm" onClose={() => setDialog(null)}>
          <div className="p-2 pb-4">
            <button type="button" className={menuItem} onClick={() => menu.current?.close(viewProfile)}><UserRound className="h-5 w-5" aria-hidden="true" /> View profile</button>
            {thread.contactPhone && (
              <a className={menuItem} href={`tel:${normalisePhone(thread.contactPhone) ?? thread.contactPhone.replace(/\s/g, "")}`}><Phone className="h-5 w-5" aria-hidden="true" /> Call</a>
            )}
            <button type="button" className={menuItem} onClick={() => menu.current?.close(() => router.push("/safety"))}><ShieldCheck className="h-5 w-5" aria-hidden="true" /> Safety advice</button>
            {!ended && <button type="button" className={menuItem} onClick={() => menu.current?.close(() => setDialog("unmatch"))}><HeartCrack className="h-5 w-5" aria-hidden="true" /> End this match</button>}
            <button type="button" className={menuItem} onClick={() => menu.current?.close(() => setDialog("report"))}><Flag className="h-5 w-5" aria-hidden="true" /> Report</button>
            <button type="button" className={menuItem} onClick={() => menu.current?.close(() => setDialog("block"))}><Ban className="h-5 w-5" aria-hidden="true" /> Block</button>
          </div>
        </Sheet>
      )}
      {dialog === "unmatch" && <EndMatchSheet name={thread.fullName} interestId={thread.interestId} iSentInterest={thread.iSentInterest} onClose={() => setDialog(null)} onEnded={onLeave} />}
      {dialog === "report" && <ReportSheet fromChat person={{ id: peer, fullName: thread.fullName }} onClose={() => setDialog(null)} onBlocked={onLeave} />}
      {dialog === "block" && <BlockSheet person={{ id: peer, fullName: thread.fullName }} onClose={() => setDialog(null)} onBlocked={onLeave} />}
      {profile && <ProfileSheet c={profile} onClose={() => setProfile(null)} />}
    </section>
  );
}

export function ChatsView({ myId, activeId, onOpen, onChanged, onBrowse, onImmersive }: {
  myId: string;
  activeId: string | null;
  onOpen: (id: string | null) => void;
  onChanged: () => void;
  onBrowse: () => void;
  /** A conversation is on screen, so the phone bars go. */
  onImmersive: (open: boolean) => void;
}) {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [error, setError] = useState("");
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  // A chat the server has closed stays on screen, so it can say so, until the member leaves it.
  const closedId = useRef<string | null>(null);
  const kept = useRef<Thread | null>(null);
  const load = useCallback(async () => {
    const asked = activeRef.current;
    try {
      const list = (await request<{ threads: Thread[] }>("/api/messages")).threads;
      setThreads(list);
      setError("");
      // An address that names no open chat is cleared, and the phone bars come back.
      if (asked && asked === activeRef.current && asked !== closedId.current && !list.some((t) => t.candidateId === asked)) onOpen(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [onOpen]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      // A conversation covers the list on a phone, so there is nothing to refresh behind it.
      if (document.visibilityState !== "visible" || (activeRef.current && window.matchMedia("(max-width: 1023px)").matches)) return;
      void load();
    }, 15_000);
    return () => clearInterval(timer);
  }, [load]);
  // A chat opened from elsewhere may be newer than the list.
  useEffect(() => {
    if (activeId && threads && !threads.some((t) => t.candidateId === activeId)) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);
  const onActivity = useCallback(() => {
    void load();
    onChanged();
  }, [load, onChanged]);
  const closedByOther = useCallback(() => {
    closedId.current = activeRef.current;
    onChanged();
  }, [onChanged]);

  const found = threads?.find((t) => t.candidateId === activeId);
  if (found) kept.current = found;
  const active = found ?? (activeId && activeId === closedId.current && kept.current?.candidateId === activeId ? kept.current : undefined);
  const immersive = Boolean(active);
  useEffect(() => {
    onImmersive(immersive);
    return () => onImmersive(false);
  }, [immersive, onImmersive]);

  const back = () => {
    onOpen(null);
    void load();
  };
  if (!threads) {
    return <><LoadingStatus text={error ? "" : "Loading chats"} />{error ? <ErrorState message={error} onRetry={load} /> : <div aria-hidden="true" className="card mt-5 h-72 animate-pulse bg-stone-200/60" />}</>;
  }
  if (threads.length === 0 && !active) {
    return (
      <>
        <LoadingStatus text="" />
        <PageTitle title="Chats" />
        <EmptyState title="No conversations yet" action={<Button onClick={onBrowse}>Browse profiles</Button>}>A chat opens when you and someone else both say yes.</EmptyState>
      </>
    );
  }
  return (
    <>
    <LoadingStatus text="" />
    <div className="lg:card lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[320px_minmax(0,1fr)] lg:overflow-hidden">
      <div className={`lg:flex lg:min-h-0 lg:flex-col lg:border-r lg:border-stone-200 ${active ? "hidden" : ""}`}>
        <h1 className="mb-4 font-serif text-3xl lg:mb-0 lg:px-5 lg:py-4">Chats</h1>
        <ul className="card divide-y divide-stone-200 overflow-hidden lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:rounded-none lg:border-x-0 lg:border-b-0 lg:shadow-none">
          {threads.map((t) => (
            <li key={t.candidateId}>
              <button type="button" onClick={() => onOpen(t.candidateId)} aria-current={t.candidateId === activeId ? "true" : undefined} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-100 ${t.candidateId === activeId ? "bg-brand-50" : ""}`}>
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full"><Photo photo={t.photos[0]} name={t.fullName} tone={t.avatarTone} alt="" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{t.fullName}</span>
                    <span className="shrink-0 text-xs text-stone-500">{day(t.lastMessageAt)}</span>
                  </span>
                  <span className={`block truncate text-sm ${t.unread ? "font-semibold text-stone-900" : "text-stone-600"}`}>{t.lastMessage ? `${t.lastMessageMine ? "You: " : ""}${t.lastMessage}` : "You matched. Say hello."}</span>
                </span>
                {t.iSentInterest && !t.lastMessage && <span className="shrink-0 rounded-full bg-marigold px-2 py-0.5 text-xs font-semibold text-plum-deep">New match</span>}
                {t.unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-marigold px-1.5 text-xs font-bold text-plum-deep">{t.unread}<span className="sr-only"> unread</span></span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {active ? (
        <Conversation key={active.candidateId} thread={active} myId={myId} onBack={back} onLeave={() => { back(); onChanged(); }} onClosedByOther={closedByOther} onActivity={onActivity} />
      ) : (
        <div className="hidden items-center justify-center text-stone-500 lg:flex">Choose a conversation to read it here.</div>
      )}
    </div>
    </>
  );
}
