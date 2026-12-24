"use client";

import { Bookmark, ClipboardCheck, Layers, LayoutGrid, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MANGLIK_OPTIONS, MARITAL_STATUSES, MOTHER_TONGUES, RELIGIONS } from "@/lib/constants";
import { activeLabel, formatHeightShort } from "@/lib/matching";
import { shownCommunity } from "@/lib/profile-tiers";
import { PageTitle } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { Button, EmptyState, ErrorState, LoadingStatus, SelectField, Sheet, Switch, useToast, type SheetHandle } from "../ui";
import { NextStepCard, type NextStep } from "./Checklist";
import { AcceptSheet, CONTACT_HREF, InterestButton, ProfileSheet, type ProfileActions } from "./ProfileSheet";
import { HEIGHTS } from "./ProfileFields";
import { PhotoChips, SwipeDeck } from "./SwipeDeck";
import type { Candidate, InterestItem, InterestLink, Started } from "./types";

const EMPTY = { city: "", religion: "", community: "", motherTongue: "", maritalStatus: "", diet: "", education: "", manglik: "", minAge: "", maxAge: "", minHeight: "", maxHeight: "", minIncome: "", verified: "", withPhoto: "", active: "" };
type Filters = typeof EMPTY;
const AGES = Array.from({ length: 53 }, (_, i) => String(18 + i));
const INCOMES = ["5", "10", "15", "20", "30", "50", "75", "100"].map((value) => ({ value, label: `₹${value} LPA or more` }));
const short = (cm: string) => formatHeightShort(Number(cm));
/** The text on a filter chip. */
const LABELS: Partial<Record<keyof Filters, (value: string) => string>> = {
  verified: () => "Reviewed only",
  withPhoto: () => "With photos",
  active: () => "Active this week",
  minAge: (v) => `${v} years or older`,
  maxAge: (v) => `${v} years or younger`,
  minHeight: (v) => `${short(v)} or taller`,
  maxHeight: (v) => `${short(v)} or shorter`,
  minIncome: (v) => `₹${v} LPA or more`,
  manglik: (v) => `Manglik: ${v}`,
};

/** "Showing grooms aged 27 to 34. Hindu, Brahmin and Pune come first." */
function startedLine(s: Started, full: boolean): string {
  const line = `Showing ${s.gender === "Male" ? "grooms" : "brides"} aged ${s.minAge} to ${s.maxAge}.`;
  const names = [s.religion, s.community, s.city].filter((n): n is string => Boolean(n));
  if (!full || names.length === 0) return line;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${line} ${list} ${names.length === 1 ? "comes" : "come"} first.`;
}

function Card({ c, actions, saved, onOpen, priority }: { c: Candidate; actions: ProfileActions; saved: boolean; onOpen: () => void; priority: boolean }) {
  const met = c.criteria.filter((x) => x.met).length;
  const likesMe = c.interest?.direction === "received" && c.interest.status === "PENDING";
  const id = useId();
  return (
    <article className="card flex flex-col overflow-hidden transition-shadow hover:shadow-lift">
      <div className="relative aspect-[4/5] w-full">
        <Photo photo={c.photos?.[0]} name={c.fullName} tone={c.avatarTone} locked={c.blurPhotos && c.interest?.status !== "ACCEPTED"} priority={priority} />
        <div id={`${id}c`} className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pb-4 pt-20 text-white">
          <h2 className="flex items-center gap-2 font-serif text-2xl leading-tight">
            {c.fullName}, {c.age}
            {c.verificationStatus === "VERIFIED" && (
              <>
                {/* Above the open-profile button, so the title can be read. */}
                <span className="pointer-events-auto relative z-10 shrink-0 cursor-pointer" title="Reviewed by Sutra" onClick={onOpen}><ClipboardCheck className="h-5 w-5 text-marigold-soft" aria-hidden="true" /></span>
                <span className="sr-only">, Reviewed by Sutra</span>
              </>
            )}
          </h2>
          {c.profession && <p className="mt-1 text-[15px] text-white/90">{c.profession}</p>}
          <p className="text-sm text-white/80">{[formatHeightShort(c.heightCm), c.city, shownCommunity(c.community), c.guna ? `Guna ${c.guna.total}/${c.guna.max}` : ""].filter(Boolean).join(" · ")}</p>
        </div>
        <PhotoChips c={c} likesId={`${id}l`} />
        {activeLabel(c.lastActiveAt) && <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white">{activeLabel(c.lastActiveAt)}</span>}
        <span id={`${id}m`} className="sr-only">. Open full profile</span>
        <button type="button" onClick={onOpen} className="absolute inset-0 focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-marigold" aria-labelledby={`${id}c${likesMe ? ` ${id}l` : ""} ${id}m`} />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        {c.criteria.length > 1 && (
          <div>
            <div className="flex gap-1" aria-hidden="true">
              {c.criteria.map((x) => <span key={x.key} className={`h-1.5 flex-1 rounded-full ${x.met ? "bg-marigold" : "bg-stone-200"}`} />)}
            </div>
            <p className="mt-1.5 text-sm text-stone-600">Fits {met} of your {c.criteria.length} preferences</p>
          </div>
        )}
        <div className="mt-auto flex items-center gap-2">
          {!saved && !c.interest && (
            <button type="button" onClick={() => actions.onPass(c)} disabled={actions.busy !== null} className="icon-btn border border-stone-300" aria-label={`Not for me: ${c.fullName}`} title="Not for me">
              <X className="h-5 w-5" />
            </button>
          )}
          {likesMe && actions.onDecline && (
            <Button variant="secondary" disabled={actions.busy !== null} onClick={() => actions.onDecline!(c)}>Decline</Button>
          )}
          <button type="button" onClick={() => actions.onSave(c)} disabled={actions.busy !== null} aria-pressed={c.shortlisted} aria-label={c.shortlisted ? `Remove ${c.fullName} from saved` : `Save ${c.fullName}`} title={c.shortlisted ? "Saved" : "Save"} className="icon-btn border border-stone-300">
            <Bookmark className={`h-5 w-5 ${c.shortlisted ? "fill-current text-brand-600" : ""}`} />
          </button>
          <InterestButton c={c} actions={actions} className="min-w-0 flex-1" />
        </div>
      </div>
    </article>
  );
}

/** Profiles whose view has been recorded in this session. */
const viewsSent = new Set<string>();
function recordView(id: string) {
  if (viewsSent.has(id)) return;
  viewsSent.add(id);
  fetch(`/api/candidates/${encodeURIComponent(id)}/view`, { method: "POST", keepalive: true }).catch(() => viewsSent.delete(id));
}

/** Set by the server's "that was the last one today" reply, until the next full load. */
let dailyLimitReached = false;

const received = (c: Candidate, ...statuses: string[]) => c.interest?.direction === "received" && statuses.includes(c.interest.status);
const without = (set: ReadonlySet<string>, id: string) => new Set([...set].filter((x) => x !== id));

export function MatchesView({
  scope = "all",
  status = "ACTIVE",
  onShowProfile,
  onSettings,
  onEditPreferences,
  onBrowse,
  onMessage,
  onMatched,
  onChanged,
  looking,
  strip,
  onCloseStrip,
  next = null,
  onInterestSent,
  onScreen = true,
}: {
  /** False while the list is kept but another tab is showing. */
  onScreen?: boolean;
  /** "viewers" is the list behind "viewed your profile" on Interests. */
  scope?: "all" | "saved" | "viewers";
  /** The member's own profile status: hidden and restricted profiles cannot send interests. */
  status?: string;
  onShowProfile: () => Promise<void> | void;
  onSettings: () => void;
  /** What the preference shows, said at the top of the Filters sheet. */
  looking?: { gender: string; minAge: number; maxAge: number } | null;
  /** The one card for what to do next. */
  next?: NextStep | null;
  onInterestSent?: (c: Candidate) => void;
  /** First session only: what the starting preference shows. */
  strip?: Started | null;
  onCloseStrip?: () => void;
  onEditPreferences: () => void;
  onBrowse: () => void;
  onMessage: (id: string) => void;
  onMatched: (c: Candidate) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const saved = scope === "saved";
  const main = scope === "all";
  const [items, setItems] = useState<Candidate[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "more" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<(Filters & { sort: string }) | null>(null);
  const [sort, setSort] = useState("best");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Candidate | null>(null);
  const [showing, setShowing] = useState(false);
  const [limited, setLimited] = useState(dailyLimitReached);
  // Answered on screen at once: passed or declined cards, and interests still on their way.
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const requestId = useRef(0);
  const filterSheet = useRef<SheetHandle>(null);
  const [view, setView] = useState<"list" | "deck">("list");
  useEffect(() => {
    // Phones start one profile at a time; larger screens start with the list. A choice, once made, sticks.
    const stored = window.localStorage.getItem("sutra:matchView");
    if (stored ? stored === "deck" : window.matchMedia("(max-width: 639px)").matches) setView("deck");
  }, []);
  const chooseView = (next: "list" | "deck") => {
    setView(next);
    window.localStorage.setItem("sutra:matchView", next);
  };

  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  /** How many of the server's list this screen already holds: where the next page starts. */
  const held = useRef(0);
  /** The last next page did not arrive, so the swipe view waits before asking again. */
  const failed = useRef(false);
  const unanswered = (c: Candidate) => !dropped.has(c.id) && !sending.has(c.id) && (!c.interest || received(c, "PENDING"));
  held.current = main && !q ? items.filter(unanswered).length : items.length;

  const load = useCallback(
    async (offset = 0) => {
      const id = ++requestId.current;
      setState(offset === 0 ? "loading" : "more");
      const params = new URLSearchParams({ offset: String(offset), sort });
      if (scope !== "all") params.set("scope", scope === "saved" ? "shortlist" : "viewers");
      if (q) params.set("q", q);
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
      try {
        const data = await request<{ candidates: Candidate[]; nextOffset: number | null; totalCandidates: number }>(`/api/candidates?${params}`);
        if (id !== requestId.current) return;
        setItems((current) => {
          if (offset === 0) return data.candidates;
          const known = new Set(current.map((c) => c.id));
          return [...current, ...data.candidates.filter((c) => !known.has(c.id))];
        });
        setNextOffset(data.nextOffset);
        setTotal(data.totalCandidates);
        setState("ready");
        failed.current = false;
      } catch (err) {
        if (id !== requestId.current) return;
        failed.current = offset > 0;
        if (offset === 0) {
          setError(messageOf(err));
          setState("error");
        } else {
          toast.error(messageOf(err));
          setState("ready");
        }
      }
    },
    [filters, q, scope, sort, toast]
  );
  useEffect(() => {
    void load();
  }, [load]);
  const more = () => load(held.current);

  // Interests may have been answered on another tab, or by the other person, since these cards were
  // read. Coming back reads where each one stands, and leaves the list itself as it was.
  const wasHidden = useRef(false);
  useEffect(() => {
    if (!onScreen) {
      wasHidden.current = true;
      return;
    }
    if (!wasHidden.current) return;
    wasHidden.current = false;
    request<{ interests: InterestItem[] }>("/api/interests")
      .then(({ interests }) => {
        const links = new Map(interests.map((i) => [i.otherCandidate.id, i.status === "WITHDRAWN" ? null : { id: i.id, status: i.status, direction: i.direction }]));
        setItems((list) => list.map((c) => ({ ...c, interest: (links.get(c.id) ?? null) as InterestLink | null })));
      })
      .catch(() => {});
  }, [onScreen]);

  const patch = (id: string, change: Partial<Candidate>) => setItems((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const remove = (id: string) => {
    setItems((list) => list.filter((c) => c.id !== id));
    setTotal((n) => Math.max(0, n - 1));
    setOpenId((open) => (open === id ? null : open));
  };

  async function act(key: string, work: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try {
      await work();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  /** Requests behind the cards go one at a time, in the order the cards were answered. */
  const enqueue = (work: () => Promise<void>) => {
    queue.current = queue.current.then(work).catch(refused);
  };
  const refused = (err: unknown) => {
    if (err instanceof RequestError && err.status === 429) {
      dailyLimitReached = true;
      setLimited(true);
    }
    // An interest that changed meanwhile: the list and the badge are read again.
    if (err instanceof RequestError && err.status === 409) {
      setOpenId(null);
      void load();
      onChanged();
    }
    toast.error(messageOf(err), err instanceof RequestError && err.status === 403 ? { label: "Settings", run: onSettings } : undefined);
  };

  function send(c: Candidate) {
    if (sending.has(c.id)) return;
    setSending((set) => new Set(set).add(c.id));
    enqueue(async () => {
      try {
        const { interest, matched } = await request<{ interest: { id: string; status: string }; matched: boolean }>("/api/interests", { method: "POST", json: { toCandidateId: c.id } });
        const link: InterestLink = { id: interest.id, status: interest.status, direction: matched ? "received" : "sent" };
        patch(c.id, { interest: link });
        if (matched) {
          setOpenId(null);
          onMatched({ ...c, interest: link });
        } else {
          toast(`Interest sent to ${c.fullName}.`, { label: "Undo", run: () => withdraw({ ...c, interest: link }, false) });
          onInterestSent?.(c);
        }
        onChanged();
      } catch (err) {
        refused(err);
      } finally {
        setSending((set) => without(set, c.id));
      }
    });
  }

  function withdraw(c: Candidate, say = true) {
    enqueue(async () => {
      await request("/api/interests", { method: "PATCH", json: { id: c.interest!.id, status: "WITHDRAWN", from: "PENDING" } });
      patch(c.id, { interest: null });
      if (say) toast("Interest withdrawn.");
      onChanged();
    });
  }

  function accept(c: Candidate) {
    void act(`interest:${c.id}`, async () => {
      try {
        await request("/api/interests", { method: "PATCH", json: { id: c.interest!.id, status: "ACCEPTED" } });
      } catch (err) {
        return refused(err);
      }
      const link: InterestLink = { ...c.interest!, status: "ACCEPTED" };
      patch(c.id, { interest: link });
      setOpenId(null);
      onMatched({ ...c, interest: link });
      onChanged();
    });
  }

  function decline(c: Candidate) {
    const link = c.interest!;
    // The viewers list keeps everyone it counts, so there the card only changes.
    const hide = scope !== "viewers";
    setOpenId(null);
    if (hide) setDropped((set) => new Set(set).add(c.id));
    enqueue(async () => {
      try {
        await request("/api/interests", { method: "PATCH", json: { id: link.id, status: "DECLINED", from: "PENDING" } });
      } catch (err) {
        setDropped((set) => without(set, c.id));
        throw err;
      }
      patch(c.id, { interest: { ...link, status: "DECLINED" } });
      onChanged();
      toast("Declined. They see 'Not a match' and nothing else.", {
        label: "Undo",
        run: () =>
          enqueue(async () => {
            await request("/api/interests", { method: "PATCH", json: { id: link.id, status: "PENDING", from: "DECLINED" } });
            patch(c.id, { interest: { ...link, status: "PENDING" } });
            setDropped((set) => without(set, c.id));
            onChanged();
          }),
      });
    });
  }

  function pass(c: Candidate) {
    setOpenId(null);
    // The viewers list keeps everyone it counts, as with a decline.
    if (scope !== "viewers") setDropped((set) => new Set(set).add(c.id));
    enqueue(async () => {
      try {
        await request("/api/passes", { method: "POST", json: { candidateId: c.id } });
      } catch (err) {
        setDropped((set) => without(set, c.id));
        throw err;
      }
    });
    toast(`${c.fullName} won't be shown again.`, {
      label: "Undo",
      run: () =>
        enqueue(async () => {
          await request(`/api/passes?candidateId=${encodeURIComponent(c.id)}`, { method: "DELETE" });
          setDropped((set) => without(set, c.id));
          // A reload in between would have left the card out.
          setItems((list) => (list.some((x) => x.id === c.id) ? list : [c, ...list]));
        }),
    });
  }

  const blocked =
    status === "SUSPENDED" ? "Sutra has restricted your profile. You can browse but not send interests."
      : status !== "ACTIVE" ? "Your profile is hidden, so you can browse but not send interests." : undefined;
  const actions: ProfileActions = {
    busy,
    blocked,
    limited,
    onInterest: (c) => (received(c, "PENDING", "DECLINED") ? setConfirm(c) : send(c)),
    onWithdraw: (c) => withdraw(c),
    onDecline: decline,
    onEnded: (c) => {
      // Ending a match they started leaves their request declined, so saying yes again asks first.
      patch(c.id, { interest: c.interest?.direction === "received" ? { ...c.interest, status: "DECLINED" } : null });
      setOpenId(null);
      onChanged();
    },
    onPass: pass,
    onSave: (c) =>
      act(`save:${c.id}`, async () => {
        const { shortlisted } = await request<{ shortlisted: boolean }>("/api/shortlist", { method: "POST", json: { targetCandidateId: c.id } });
        if (saved && !shortlisted) remove(c.id);
        else patch(c.id, { shortlisted });
        toast(shortlisted ? "Saved." : "Removed from saved.");
      }),
    onMessage,
    onRemoved: (id) => {
      remove(id);
      onChanged();
    },
  };
  /** Busy belongs to one card, so the others stay usable while its request runs. */
  const actionsFor = (c: Candidate): ProfileActions => ({
    ...actions,
    busy: sending.has(c.id) ? `interest:${c.id}` : busy?.endsWith(`:${c.id}`) ? busy : null,
  });

  async function restorePassed() {
    await act("restore", async () => {
      const { count } = await request<{ count: number }>("/api/passes", { method: "DELETE" });
      toast(count ? `${count} profile${count === 1 ? "" : "s"} brought back.` : "There are no passed profiles to bring back.");
      if (count) {
        setDropped(new Set());
        await load();
      }
    });
  }

  const active = (Object.entries(filters) as [keyof Filters, string][]).filter(([, value]) => value);
  const shown = items.filter((c) => !dropped.has(c.id));
  const count = Math.max(0, total - (items.length - shown.length));
  const open = shown.find((c) => c.id === openId);
  const openedId = open?.id;
  useEffect(() => {
    if (openedId) recordView(openedId);
  }, [openedId]);
  const filtered = active.length > 0 || Boolean(q);
  // One at a time shows only people still waiting for an answer from this member.
  // A name search is a lookup, so its results always come as a list.
  const phoneRow = main && view === "deck";
  const deck = phoneRow && !q;
  const undecided = shown.filter(unanswered);
  const deckNeedsMore = deck && state === "ready" && nextOffset !== null && undecided.length < 3;
  useEffect(() => {
    if (!deckNeedsMore) return;
    const timer = setTimeout(() => void more(), failed.current ? 10_000 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckNeedsMore, nextOffset]);

  // The swipe view fills what is left of a phone screen under whatever is above it. The next-step
  // card is one line there, and is left out when it would leave the profile card under 300 px.
  const slot = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(200);
  const [room, setRoom] = useState(true);
  const measure = useCallback(() => {
    // Nothing to measure while another tab is on screen.
    if (!results.current?.offsetParent) return;
    const at = Math.round(results.current.getBoundingClientRect().top + window.scrollY);
    const used = slot.current?.offsetHeight ? slot.current.offsetHeight + 16 : 0;
    const bottomBar = window.matchMedia("(min-width: 1024px)").matches ? 0 : 60;
    setTop(at);
    // The line itself with its margin, then the labelled buttons under the profile card.
    setRoom(window.innerHeight - (at - used) - 72 - 92 - bottomBar >= 300);
  }, []);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const countText = state === "ready" ? `${count} ${count === 1 ? "profile" : "profiles"}` : "";
  const toggle = (className: string, size: string) => (
    <div role="group" aria-label="How to show profiles" className={`rounded-lg border border-stone-300 p-0.5 ${className}`}>
      {([["list", "List", LayoutGrid], ["deck", "One at a time", Layers]] as const).map(([key, label, Icon]) => (
        <button key={key} type="button" onClick={() => chooseView(key)} aria-pressed={view === key} aria-label={label} title={label} className={`flex items-center justify-center rounded-md ${size} ${view === key ? "bg-brand-100 text-brand-700" : "text-stone-600"}`}>
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
  const searchShown = searching || Boolean(query);

  const deckWaiting = deck && undecided.length === 0 && (nextOffset !== null || state !== "ready" || sending.size > 0);

  return (
    <>
      <LoadingStatus text={(state === "loading" && items.length === 0) || (state !== "error" && deckWaiting) ? "Loading profiles" : ""} />
      {scope !== "viewers" && (
        <>
          {phoneRow && <h1 data-view-heading className="sr-only sm:hidden">Matches</h1>}
          <div className={phoneRow ? "hidden sm:block" : ""}>
            <PageTitle title={saved ? "Saved profiles" : "Matches"} action={!saved && <button type="button" onClick={onEditPreferences} className="link min-h-[44px]">Partner preferences</button>}>
              {saved ? "Only you can see who you've saved." : undefined}
            </PageTitle>
          </div>
        </>
      )}

      {strip && (
        <div className={`flex items-center gap-2 rounded-xl bg-brand-100 pl-4 pr-1 text-sm text-brand-700 ${deck ? "mb-2" : "mb-4"}`}>
          <p className={`min-w-0 flex-1 ${deck ? "" : "py-2.5"}`}>
            {startedLine(strip, view === "list")}{" "}
            <button type="button" onClick={onEditPreferences} className="link -my-3 inline-flex min-h-[44px] items-center align-middle">Change</button>
          </p>
          <button type="button" onClick={onCloseStrip} className="icon-btn shrink-0" aria-label="Hide this note">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {next && main && (!deck || room) && (
        <div ref={slot} className="mb-4">
          <NextStepCard step={next} line={deck} />
        </div>
      )}

      {blocked && main && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900">
          <p className="min-w-0 flex-1">{blocked}</p>
          {status === "SUSPENDED" ? (
            <Link href={CONTACT_HREF} className="link inline-flex min-h-[44px] items-center">Contact Sutra</Link>
          ) : (
            <Button variant="secondary" busy={showing} onClick={async () => {
              setShowing(true);
              await onShowProfile();
              setShowing(false);
            }}>Show this profile</Button>
          )}
        </div>
      )}

      {main && (
        <div className={`space-y-3 ${deck ? "mb-3" : "mb-5"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <div className={`relative ${!phoneRow ? "min-w-0 flex-1" : searchShown ? "order-last basis-full sm:order-none sm:flex-1 sm:basis-0" : "hidden sm:block sm:flex-1"}`}>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
              <input type="search" aria-label="Search by name, profession, city or profile ID" className="input min-h-[44px] pl-10" placeholder="Name, profession, city or ID" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {phoneRow && (
              <>
                <p className="mr-auto text-sm text-stone-600 sm:hidden" aria-live="polite">{countText}</p>
                <button type="button" className="icon-btn border border-stone-300 sm:hidden" aria-label="Search" aria-expanded={searchShown} onClick={() => { if (searchShown) { setQuery(""); setSearching(false); } else setSearching(true); }}>
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
            <Button variant="secondary" onClick={() => setDraft({ ...filters, sort })}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters{active.length > 0 && ` (${active.length})`}
            </Button>
            {phoneRow && toggle("flex sm:hidden", "h-11 w-11")}
          </div>
          <div className={`flex-wrap items-center gap-2 ${phoneRow && active.length === 0 ? "hidden sm:flex" : "flex"}`}>
            {active.map(([key, value]) => (
              <button key={key} type="button" onClick={() => setFilters({ ...filters, [key]: "" })} className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-full bg-brand-100 px-3 text-sm font-medium text-brand-700">
                {LABELS[key]?.(value) ?? value} <X className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">Remove filter</span>
              </button>
            ))}
            <p className={`text-sm text-stone-600 ${phoneRow ? "hidden sm:block" : ""}`} aria-live="polite">{countText}</p>
            {toggle(`ml-auto ${phoneRow ? "hidden sm:flex" : "flex"}`, "h-11 w-11")}
            <label className={`items-center gap-2 text-sm text-stone-600 ${phoneRow ? "hidden sm:flex" : "flex"}`}>
              Sort by
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="min-h-[44px] rounded-lg border border-stone-400 bg-surface px-2 py-1.5 text-base text-stone-900 sm:text-sm">
                <option value="best">Best fit</option>
                <option value="newest">Newest</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {/* The margin takes back the page padding the deck's height already allows for, so it does not scroll. */}
      <div ref={results} className={deck ? "-mb-11 sm:mb-0" : undefined} style={{ "--deck-h": `calc(100dvh - ${top}px - 68px - env(safe-area-inset-bottom))` } as React.CSSProperties}>
      {state === "loading" && items.length === 0 ? (
        <div aria-hidden="true" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card aspect-[4/6] animate-pulse bg-stone-200/60" />)}
        </div>
      ) : state === "error" ? (
        <ErrorState message={error} onRetry={() => load()} />
      ) : shown.length === 0 && nextOffset === null ? (
        saved ? (
          <EmptyState title="Nothing saved yet" action={<Button onClick={onBrowse}>Browse profiles</Button>}>Tap the bookmark on a profile to keep it here while you think, or to show your family.</EmptyState>
        ) : scope === "viewers" ? (
          <EmptyState title="Nobody new has looked yet" action={<Button onClick={onBrowse}>Browse profiles</Button>}>People who open your profile are listed here for 30 days.</EmptyState>
        ) : filtered ? (
          <EmptyState title="No one fits this search" action={<Button onClick={() => { setQuery(""); setFilters(EMPTY); }}>Clear search and filters</Button>}>Try fewer filters, or a different spelling.</EmptyState>
        ) : (
          <EmptyState title="You've seen everyone for now" action={<><Button onClick={onEditPreferences}>Widen my preferences</Button><Button variant="secondary" busy={busy === "restore"} onClick={restorePassed}>Bring back passed profiles</Button></>}>New profiles appear here as people join. A wider age range or more cities will show more people today.</EmptyState>
        )
      ) : deck ? (
        undecided.length > 0 ? (
          <SwipeDeck items={undecided} actions={actionsFor} onOpen={setOpenId} />
        ) : nextOffset !== null || state !== "ready" || sending.size > 0 ? (
          <div aria-hidden="true" className="card mx-auto aspect-[4/5] max-h-[58vh] w-full max-w-md animate-pulse bg-stone-200/60" />
        ) : (
          <EmptyState title="You&rsquo;ve answered everyone here" action={<Button onClick={() => chooseView("list")}>See them as a list</Button>}>The list still shows people you&rsquo;ve sent an interest to, so you can follow up or withdraw.</EmptyState>
        )
      ) : (
        <>
          <div className={`grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${state === "loading" ? "opacity-50" : ""}`} aria-busy={state === "loading"}>
            {shown.map((c, i) => <Card key={c.id} c={c} actions={actionsFor(c)} saved={scope !== "all"} onOpen={() => setOpenId(c.id)} priority={i < 3} />)}
          </div>
          {nextOffset !== null && (
            <div className="mt-8 text-center"><Button variant="secondary" busy={state === "more"} onClick={more}>Show more profiles</Button></div>
          )}
        </>
      )}
      </div>

      {open && <ProfileSheet c={open} actions={actionsFor(open)} onClose={() => setOpenId(null)} />}
      {confirm && <AcceptSheet name={confirm.fullName} bureau={confirm.managedByBureau?.businessName} onClose={() => setConfirm(null)} onAccept={() => accept(confirm)} />}

      {draft && (
        <Sheet
          ref={filterSheet}
          title="Filters"
          onClose={() => setDraft(null)}
          footer={
            <div className="flex justify-between gap-2">
              <Button variant="quiet" onClick={() => setDraft({ ...EMPTY, sort: draft.sort })}>Clear all</Button>
              <Button onClick={() => { const { sort: order, ...rest } = draft; setFilters(rest); setSort(order); filterSheet.current?.close(); }}>Show profiles</Button>
            </div>
          }
        >
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            {looking && (
              <p className="text-sm text-stone-600 sm:col-span-2">
                Showing {looking.gender === "Male" ? "grooms" : "brides"} aged {looking.minAge} to {looking.maxAge}.{" "}
                <button type="button" className="link min-h-[44px]" onClick={() => filterSheet.current?.close(onEditPreferences)}>Partner preferences</button>
              </p>
            )}
            {view === "deck" && <SelectField label="Sort by" value={draft.sort} options={[{ value: "best", label: "Best fit" }, { value: "newest", label: "Newest" }]} onChange={(value) => setDraft({ ...draft, sort: value })} />}
            <SelectField label="City" placeholder="Any" value={draft.city} options={CITIES} onChange={(city) => setDraft({ ...draft, city })} />
            <SelectField label="Religion" placeholder="Any" value={draft.religion} options={RELIGIONS} onChange={(religion) => setDraft({ ...draft, religion })} />
            <SelectField label="Community" placeholder="Any" value={draft.community} options={COMMUNITY_CHOICES} onChange={(community) => setDraft({ ...draft, community })} />
            <SelectField label="Mother tongue" placeholder="Any" value={draft.motherTongue} options={MOTHER_TONGUES} onChange={(motherTongue) => setDraft({ ...draft, motherTongue })} />
            <SelectField label="Marital status" placeholder="Any" value={draft.maritalStatus} options={MARITAL_STATUSES} onChange={(maritalStatus) => setDraft({ ...draft, maritalStatus })} />
            <SelectField label="Diet" placeholder="Any" value={draft.diet} options={DIETS} onChange={(diet) => setDraft({ ...draft, diet })} />
            <SelectField label="Youngest age" placeholder="From your preferences" value={draft.minAge} options={AGES} onChange={(minAge) => setDraft({ ...draft, minAge, maxAge: draft.maxAge && minAge && Number(draft.maxAge) < Number(minAge) ? minAge : draft.maxAge })} />
            <SelectField label="Oldest age" placeholder="From your preferences" value={draft.maxAge} options={AGES} onChange={(maxAge) => setDraft({ ...draft, maxAge, minAge: draft.minAge && maxAge && Number(draft.minAge) > Number(maxAge) ? maxAge : draft.minAge })} />
            <SelectField label="Shortest height" placeholder="Any" value={draft.minHeight} options={HEIGHTS} onChange={(minHeight) => setDraft({ ...draft, minHeight, maxHeight: draft.maxHeight && minHeight && Number(draft.maxHeight) < Number(minHeight) ? minHeight : draft.maxHeight })} />
            <SelectField label="Tallest height" placeholder="Any" value={draft.maxHeight} options={HEIGHTS} onChange={(maxHeight) => setDraft({ ...draft, maxHeight, minHeight: draft.minHeight && maxHeight && Number(draft.minHeight) > Number(maxHeight) ? maxHeight : draft.minHeight })} />
            <SelectField label="Education" placeholder="Any" value={draft.education} options={EDUCATIONS} onChange={(education) => setDraft({ ...draft, education })} />
            <SelectField label="Yearly income" placeholder="Any" value={draft.minIncome} options={INCOMES} onChange={(minIncome) => setDraft({ ...draft, minIncome })} />
            <SelectField label="Manglik" placeholder="Any" value={draft.manglik} options={MANGLIK_OPTIONS} onChange={(manglik) => setDraft({ ...draft, manglik })} />
            <div className="divide-y divide-stone-200 sm:col-span-2">
              <Switch label="Reviewed profiles only" checked={draft.verified === "1"} onChange={(on) => setDraft({ ...draft, verified: on ? "1" : "" })} />
              <Switch label="Only profiles with photos" checked={draft.withPhoto === "1"} onChange={(on) => setDraft({ ...draft, withPhoto: on ? "1" : "" })} />
              <Switch label="Active in the last week" checked={draft.active === "1"} onChange={(on) => setDraft({ ...draft, active: on ? "1" : "" })} />
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
