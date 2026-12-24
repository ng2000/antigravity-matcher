"use client";

import { ArrowLeft, Ban, Flag, HeartCrack, MoreVertical, Send, UserRound } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { PageTitle } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { Button, EmptyState, ErrorState, Sheet, Spinner, useToast } from "../ui";
import { BlockSheet, ProfileSheet, ReportSheet } from "./ProfileSheet";
import type { Candidate, ChatMessage, Thread } from "./types";

const POLL_MS = 4000;
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
function day(iso: string) {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(days > 300 ? { year: "numeric" } : {}) });
}

function Conversation({ thread, myId, onBack, onEnded, onActivity }: { thread: Thread; myId: string; onBack: () => void; onEnded: () => void; onActivity: () => void }) {
  const toast = useToast();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [lastReadId, setLastReadId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [dialog, setDialog] = useState<"menu" | "report" | "block" | "unmatch" | null>(null);
  const [profile, setProfile] = useState<Candidate | null>(null);
  const [ending, setEnding] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const keepFromBottom = useRef<number | null>(null);
  const latestId = useRef<string | null>(null);
  latestId.current = messages?.at(-1)?.id ?? null;
  const peer = thread.candidateId;

  const merge = (current: ChatMessage[] | null, incoming: ChatMessage[]) => {
    const known = new Set((current ?? []).map((m) => m.id));
    const fresh = incoming.filter((m) => !known.has(m.id));
    return fresh.length || !current ? [...(current ?? []), ...fresh] : current;
  };

  const loadInitial = useCallback(async () => {
    setError("");
    try {
      const data = await request<{ messages: ChatMessage[]; hasOlder: boolean; lastReadId: string | null }>(`/api/messages?peerId=${peer}`);
      setMessages(data.messages);
      setHasOlder(data.hasOlder);
      setLastReadId(data.lastReadId);
      onActivity();
    } catch (err) {
      setError(messageOf(err));
    }
  }, [peer, onActivity]);
  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const ready = messages !== null;
  useEffect(() => {
    if (!ready) return;
    const abort = new AbortController();
    let running = false;
    const poll = async () => {
      if (running || document.visibilityState !== "visible") return;
      running = true;
      try {
        const after = latestId.current ? `&afterId=${latestId.current}` : "";
        const data = await request<{ messages: ChatMessage[]; lastReadId: string | null }>(`/api/messages?peerId=${peer}${after}`, { signal: abort.signal });
        if (abort.signal.aborted) return;
        setOffline(false);
        setLastReadId(data.lastReadId);
        if (data.messages.length) {
          setMessages((current) => merge(current, data.messages));
          onActivity();
        }
      } catch {
        if (!abort.signal.aborted) setOffline(true);
      } finally {
        running = false;
      }
    };
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [ready, peer, onActivity]);

  // Stay at the newest message, except when older ones are added above.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = keepFromBottom.current === null ? el.scrollHeight : el.scrollHeight - keepFromBottom.current;
    keepFromBottom.current = null;
  }, [messages]);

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
      toast.error(messageOf(err));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const { message } = await request<{ message: ChatMessage }>("/api/messages", { method: "POST", json: { toCandidateId: peer, body } });
      setMessages((current) => merge(current, [message]));
      setDraft("");
      onActivity();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setSending(false);
    }
  }

  async function endMatch() {
    setEnding(true);
    try {
      await request("/api/interests", { method: "PATCH", json: { id: thread.interestId, status: thread.iSentInterest ? "WITHDRAWN" : "DECLINED" } });
      toast(`Your match with ${thread.fullName} has ended.`);
      onEnded();
    } catch (err) {
      toast.error(messageOf(err));
      setEnding(false);
    }
  }

  async function viewProfile() {
    setDialog(null);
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
      <header className="flex items-center gap-2 border-b border-stone-200 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:px-4">
        <button type="button" onClick={onBack} className="icon-btn lg:hidden" aria-label="Back to chats"><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" onClick={viewProfile} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left hover:bg-stone-100">
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full"><Photo photo={thread.photos[0]} name={thread.fullName} tone={thread.avatarTone} /></span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{thread.fullName}, {thread.age}</span>
            <span className="block truncate text-sm text-stone-600">{[thread.profession, thread.city].filter(Boolean).join(", ")}</span>
          </span>
        </button>
        <button type="button" onClick={() => setDialog("menu")} className="icon-btn" aria-label="Conversation options"><MoreVertical className="h-5 w-5" /></button>
      </header>

      {offline && <p role="status" className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">Reconnecting… new messages will appear shortly.</p>}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas px-4 py-5">
        {error ? (
          <ErrorState message={error} onRetry={loadInitial} />
        ) : !messages ? (
          <div role="status" className="flex h-full items-center justify-center text-stone-500"><Spinner className="h-6 w-6" /><span className="sr-only">Loading messages</span></div>
        ) : (
          <>
            {hasOlder && <div className="mb-4 text-center"><Button variant="quiet" busy={loadingOlder} onClick={older}>Show earlier messages</Button></div>}
            {messages.length === 0 && (
              <div className="mx-auto max-w-xs py-10 text-center text-stone-600">
                <p className="font-semibold text-stone-900">You both said yes.</p>
                <p className="mt-1 text-[15px]">Start with something from their profile: a place, a hobby, a question about family.</p>
              </div>
            )}
            <ol className="space-y-1.5" aria-live="polite">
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
                    {mine && i === lastMine && <p className="mt-1 text-right text-xs text-stone-500">{readIndex >= i ? "Read" : "Sent"}</p>}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-end gap-2 border-t border-stone-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <textarea
          aria-label={`Message ${thread.fullName}`}
          rows={1}
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder="Write a message"
          className="input max-h-36 min-h-[44px] resize-none [field-sizing:content]"
        />
        <button type="submit" disabled={!draft.trim() || sending || !messages} aria-label="Send" className="btn-primary h-11 w-11 shrink-0 rounded-full p-0">
          {sending ? <Spinner /> : <Send className="h-5 w-5" />}
        </button>
      </form>

      {dialog === "menu" && (
        <Sheet title={thread.fullName} size="sm" onClose={() => setDialog(null)}>
          <div className="p-2 pb-4">
            <button type="button" className={menuItem} onClick={viewProfile}><UserRound className="h-5 w-5" aria-hidden="true" /> View profile</button>
            <button type="button" className={menuItem} onClick={() => setDialog("unmatch")}><HeartCrack className="h-5 w-5" aria-hidden="true" /> End this match</button>
            <button type="button" className={menuItem} onClick={() => setDialog("report")}><Flag className="h-5 w-5" aria-hidden="true" /> Report</button>
            <button type="button" className={menuItem} onClick={() => setDialog("block")}><Ban className="h-5 w-5" aria-hidden="true" /> Block</button>
          </div>
        </Sheet>
      )}
      {dialog === "unmatch" && (
        <Sheet title="End this match?" size="sm" onClose={() => setDialog(null)}>
          <div className="space-y-5 p-5">
            <p className="text-stone-700">The chat closes for both of you and {thread.fullName} no longer sees your contact details in Sutra.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDialog(null)}>Keep match</Button>
              <Button variant="danger" busy={ending} onClick={endMatch}>End match</Button>
            </div>
          </div>
        </Sheet>
      )}
      {dialog === "report" && <ReportSheet person={{ id: peer, fullName: thread.fullName }} onClose={() => setDialog(null)} onBlocked={onEnded} />}
      {dialog === "block" && <BlockSheet person={{ id: peer, fullName: thread.fullName }} onClose={() => setDialog(null)} onBlocked={onEnded} />}
      {profile && <ProfileSheet c={profile} onClose={() => setProfile(null)} />}
    </section>
  );
}

export function ChatsView({ myId, activeId, onOpen, onChanged, onBrowse }: { myId: string; activeId: string | null; onOpen: (id: string | null) => void; onChanged: () => void; onBrowse: () => void }) {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setThreads((await request<{ threads: Thread[] }>("/api/messages")).threads);
      setError("");
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15_000);
    return () => clearInterval(timer);
  }, [load]);
  const onActivity = useCallback(() => {
    void load();
    onChanged();
  }, [load, onChanged]);

  const active = threads?.find((t) => t.candidateId === activeId);
  if (!threads) {
    return error ? <ErrorState message={error} onRetry={load} /> : <div role="status" aria-label="Loading chats" className="card mt-5 h-72 animate-pulse bg-stone-200/60" />;
  }
  if (threads.length === 0) {
    return (
      <>
        <PageTitle title="Chats" />
        <EmptyState title="No conversations yet" action={<Button onClick={onBrowse}>Browse matches</Button>}>A chat opens when you and someone else both say yes.</EmptyState>
      </>
    );
  }
  return (
    <div className="lg:card lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[320px_minmax(0,1fr)] lg:overflow-hidden">
      <div className={`lg:flex lg:min-h-0 lg:flex-col lg:border-r lg:border-stone-200 ${active ? "hidden" : ""}`}>
        <h1 className="mb-4 font-serif text-3xl lg:mb-0 lg:px-5 lg:py-4">Chats</h1>
        <ul className="card divide-y divide-stone-200 overflow-hidden lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:rounded-none lg:border-x-0 lg:border-b-0 lg:shadow-none">
          {threads.map((t) => (
            <li key={t.candidateId}>
              <button type="button" onClick={() => onOpen(t.candidateId)} aria-current={t.candidateId === activeId ? "true" : undefined} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-100 ${t.candidateId === activeId ? "bg-brand-50" : ""}`}>
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full"><Photo photo={t.photos[0]} name={t.fullName} tone={t.avatarTone} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{t.fullName}</span>
                    <span className="shrink-0 text-xs text-stone-500">{day(t.lastMessageAt)}</span>
                  </span>
                  <span className={`block truncate text-sm ${t.unread ? "font-semibold text-stone-900" : "text-stone-600"}`}>{t.lastMessage ? `${t.lastMessageMine ? "You: " : ""}${t.lastMessage}` : "You matched. Say hello."}</span>
                </span>
                {t.unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-marigold px-1.5 text-xs font-bold text-plum-deep">{t.unread}<span className="sr-only"> unread</span></span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {active ? (
        <Conversation key={active.candidateId} thread={active} myId={myId} onBack={() => onOpen(null)} onEnded={() => { onOpen(null); onActivity(); }} onActivity={onActivity} />
      ) : (
        <div className="hidden items-center justify-center text-stone-500 lg:flex">Choose a conversation to read it here.</div>
      )}
    </div>
  );
}
