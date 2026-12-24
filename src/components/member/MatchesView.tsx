"use client";

import { Bookmark, Layers, LayoutGrid, Search, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MANGLIK_OPTIONS, MARITAL_STATUSES, MOTHER_TONGUES, RELIGIONS } from "@/lib/constants";
import { activeLabel, formatHeightShort } from "@/lib/matching";
import { shownCommunity } from "@/lib/profile-tiers";
import { PageTitle } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { Button, EmptyState, ErrorState, SelectField, Sheet, Switch, useToast } from "../ui";
import { NextStepCard, type NextStep } from "./Checklist";
import { InterestButton, ProfileSheet, type ProfileActions } from "./ProfileSheet";
import { HEIGHTS } from "./ProfileFields";
import { SwipeDeck } from "./SwipeDeck";
import type { Candidate, InterestLink, Started } from "./types";

const EMPTY = { city: "", religion: "", community: "", motherTongue: "", maritalStatus: "", diet: "", education: "", manglik: "", minAge: "", maxAge: "", minHeight: "", maxHeight: "", minIncome: "", verified: "", withPhoto: "", active: "", viewedMe: "" };
type Filters = typeof EMPTY;
const AGES = Array.from({ length: 53 }, (_, i) => String(18 + i));
const INCOMES = ["5", "10", "15", "20", "30", "50", "75", "100"].map((value) => ({ value, label: `₹${value} LPA or more` }));
const short = (cm: string) => formatHeightShort(Number(cm));
/** The text on a filter chip. */
const LABELS: Partial<Record<keyof Filters, (value: string) => string>> = {
  verified: () => "Reviewed only",
  withPhoto: () => "With photos",
  active: () => "Active this week",
  viewedMe: () => "Viewed your profile",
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
  return (
    <article className="card flex flex-col overflow-hidden transition-shadow hover:shadow-lift">
      <button type="button" onClick={onOpen} className="relative block aspect-[4/5] w-full text-left" aria-label={`Open ${c.fullName}'s profile`}>
        <Photo photo={c.photos?.[0]} name={c.fullName} tone={c.avatarTone} locked={c.blurPhotos && c.interest?.status !== "ACCEPTED"} priority={priority} />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pb-4 pt-20 text-white">
          <span className="flex items-center gap-2 font-serif text-2xl leading-tight">
            {c.fullName}, {c.age}
            {c.verificationStatus === "VERIFIED" && <ShieldCheck className="h-5 w-5 shrink-0 text-marigold-soft" aria-label="Reviewed by Sutra" />}
          </span>
          {c.profession && <span className="mt-1 block text-[15px] text-white/90">{c.profession}</span>}
          <span className="block text-sm text-white/80">{[formatHeightShort(c.heightCm), c.city, shownCommunity(c.community), c.guna ? `Guna ${c.guna.total}/${c.guna.max}` : ""].filter(Boolean).join(" · ")}</span>
        </span>
        {likesMe && <span className="absolute left-3 top-3 rounded-full bg-marigold px-3 py-1 text-sm font-semibold text-plum-deep">Interested in you</span>}
        {activeLabel(c.lastActiveAt) && <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white">{activeLabel(c.lastActiveAt)}</span>}
      </button>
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
          <button type="button" onClick={() => actions.onSave(c)} disabled={actions.busy !== null} aria-pressed={c.shortlisted} aria-label={c.shortlisted ? `Remove ${c.fullName} from saved` : `Save ${c.fullName}`} title={c.shortlisted ? "Saved" : "Save"} className="icon-btn border border-stone-300">
            <Bookmark className={`h-5 w-5 ${c.shortlisted ? "fill-current text-brand-600" : ""}`} />
          </button>
          <InterestButton c={c} actions={actions} className="min-w-0 flex-1" />
        </div>
      </div>
    </article>
  );
}

export function MatchesView({
  saved = false,
  hidden = false,
  onEditPreferences,
  onBrowse,
  onMessage,
  onMatched,
  onChanged,
  strip,
  onCloseStrip,
  next = null,
  onInterestSent,
}: {
  /** The one card for what to do next. */
  next?: NextStep | null;
  onInterestSent?: (c: Candidate) => void;
  /** First session only: what the starting preference shows. */
  strip?: Started | null;
  onCloseStrip?: () => void;
  saved?: boolean;
  /** The member's own profile is hidden, so interests can't be sent. */
  hidden?: boolean;
  onEditPreferences: () => void;
  onBrowse: () => void;
  onMessage: (id: string) => void;
  onMatched: (c: Candidate) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<Candidate[]>([]);
  const [total, setTotal] = useState(0);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "more" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [sort, setSort] = useState("best");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const requestId = useRef(0);
  const [viewers, setViewers] = useState(0);
  useEffect(() => {
    if (saved) return;
    request<{ profileViews?: number }>("/api/me/summary").then((d) => setViewers(d.profileViews ?? 0)).catch(() => {});
  }, [saved]);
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

  const load = useCallback(
    async (page = 1) => {
      const id = ++requestId.current;
      setState(page === 1 ? "loading" : "more");
      const params = new URLSearchParams({ page: String(page), sort });
      if (saved) params.set("scope", "shortlist");
      if (q) params.set("q", q);
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
      try {
        const data = await request<{ candidates: Candidate[]; nextPage: number | null; totalCandidates: number }>(`/api/candidates?${params}`);
        if (id !== requestId.current) return;
        setItems((current) => {
          if (page === 1) return data.candidates;
          const known = new Set(current.map((c) => c.id));
          return [...current, ...data.candidates.filter((c) => !known.has(c.id))];
        });
        setNextPage(data.nextPage);
        setTotal(data.totalCandidates);
        setState("ready");
      } catch (err) {
        if (id !== requestId.current) return;
        if (page === 1) {
          setError(messageOf(err));
          setState("error");
        } else {
          toast.error(messageOf(err));
          setState("ready");
        }
      }
    },
    [filters, q, saved, sort, toast]
  );
  useEffect(() => {
    void load();
  }, [load]);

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
      // An interest that changed meanwhile: the list and the badge are read again.
      if (key.startsWith("interest:") && err instanceof RequestError && err.status === 409) {
        setOpenId(null);
        await load();
        onChanged();
      }
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  const actions: ProfileActions = {
    busy,
    onInterest: (c) =>
      act(`interest:${c.id}`, async () => {
        const { interest, matched } = await request<{ interest: { id: string; status: string }; matched: boolean }>("/api/interests", { method: "POST", json: { toCandidateId: c.id } });
        const link: InterestLink = { id: interest.id, status: interest.status, direction: matched ? "received" : "sent" };
        patch(c.id, { interest: link });
        if (matched) {
          setOpenId(null);
          onMatched({ ...c, interest: link });
        } else {
          toast(`Interest sent to ${c.fullName}.`);
          onInterestSent?.(c);
        }
        onChanged();
      }),
    onWithdraw: (c) =>
      act(`interest:${c.id}`, async () => {
        await request("/api/interests", { method: "PATCH", json: { id: c.interest!.id, status: "WITHDRAWN" } });
        patch(c.id, { interest: null });
        toast("Interest withdrawn.");
      }),
    onPass: (c) =>
      act(`pass:${c.id}`, async () => {
        await request("/api/passes", { method: "POST", json: { candidateId: c.id } });
        const at = items.findIndex((x) => x.id === c.id);
        remove(c.id);
        toast(`${c.fullName} won't be shown again.`, {
          label: "Undo",
          run: () => {
            request(`/api/passes?candidateId=${encodeURIComponent(c.id)}`, { method: "DELETE" })
              .then(() => {
                setItems((list) => (list.some((x) => x.id === c.id) ? list : [...list.slice(0, Math.max(0, at)), c, ...list.slice(Math.max(0, at))]));
                setTotal((n) => n + 1);
              })
              .catch((err) => toast.error(messageOf(err)));
          },
        });
      }),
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

  async function restorePassed() {
    await act("restore", async () => {
      const { count } = await request<{ count: number }>("/api/passes", { method: "DELETE" });
      toast(count ? `${count} profile${count === 1 ? "" : "s"} brought back.` : "There are no passed profiles to bring back.");
      if (count) await load();
    });
  }

  const active = (Object.entries(filters) as [keyof Filters, string][]).filter(([, value]) => value);
  const open = items.find((c) => c.id === openId);
  const filtered = active.length > 0 || Boolean(q);
  // One at a time shows only people still waiting for an answer from this member.
  // A name search is a lookup, so its results always come as a list.
  const deck = !saved && view === "deck" && !q;
  const undecided = items.filter((c) => !c.interest || (c.interest.direction === "received" && c.interest.status === "PENDING"));
  const deckNeedsMore = deck && state === "ready" && nextPage !== null && undecided.length < 3;
  useEffect(() => {
    if (deckNeedsMore && nextPage) void load(nextPage);
  }, [deckNeedsMore, nextPage, load]);

  // In the swipe view the card is one line, and is left out when it would leave the profile card
  // under 300 px of the screen, whatever else (the first-session strip included) is above it.
  const slot = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(true);
  const measure = useCallback(() => {
    if (!results.current) return;
    const used = slot.current?.offsetHeight ? slot.current.offsetHeight + 16 : 0;
    const top = results.current.getBoundingClientRect().top + window.scrollY - used;
    const bottomBar = window.matchMedia("(min-width: 1024px)").matches ? 0 : 60;
    // The line itself with its margin, then the buttons under the profile card.
    setRoom(window.innerHeight - top - 72 - 76 - bottomBar >= 300);
  }, []);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  return (
    <>
      <PageTitle title={saved ? "Saved profiles" : "Matches"} action={!saved && <button type="button" onClick={onEditPreferences} className="link">Partner preferences</button>}>
        {saved ? "Only you can see who you've saved." : undefined}
      </PageTitle>

      {strip && (
        <div className="mb-4 flex items-start gap-2 rounded-xl bg-brand-100 py-1 pl-4 pr-1 text-sm text-brand-700">
          <p className="min-w-0 flex-1 py-2.5">
            {startedLine(strip, view === "list")}{" "}
            <button type="button" onClick={onEditPreferences} className="link -my-3 inline-flex min-h-[44px] items-center align-middle">Change</button>
          </p>
          <button type="button" onClick={onCloseStrip} className="icon-btn shrink-0" aria-label="Hide this note">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {next && !saved && (!deck || room) && (
        <div ref={slot} className="mb-4">
          <NextStepCard step={next} line={deck} />
        </div>
      )}

      {hidden && !saved && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Your profile is hidden, so you can browse but not send interests. You can make it visible in You, under Settings.</p>
      )}

      {!saved && viewers > 0 && !filters.viewedMe && (
        <button type="button" onClick={() => setFilters({ ...EMPTY, viewedMe: "1" })} className="mb-4 flex w-full items-center justify-between gap-3 rounded-xl bg-brand-100 px-4 py-3 text-left text-sm font-medium text-brand-700">
          <span>{viewers === 1 ? "1 person looked at your profile this month" : `${viewers} people looked at your profile this month`}</span>
          <span className="shrink-0 underline underline-offset-4">See who</span>
        </button>
      )}

      {!saved && (
        <div className="mb-5 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
              <input type="search" aria-label="Search by name, profession, city or profile ID" className="input min-h-[44px] pl-10" placeholder="Name, profession, city or ID" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <Button variant="secondary" onClick={() => setDraft(filters)}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters{active.length > 0 && ` (${active.length})`}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {active.map(([key, value]) => (
              <button key={key} type="button" onClick={() => setFilters({ ...filters, [key]: "" })} className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-brand-100 px-3 text-sm font-medium text-brand-700">
                {LABELS[key]?.(value) ?? value} <X className="h-3.5 w-3.5" aria-label="Remove filter" />
              </button>
            ))}
            <p className="text-sm text-stone-600" aria-live="polite">{state === "ready" && `${total} ${total === 1 ? "profile" : "profiles"}`}</p>
            <div role="group" aria-label="How to show profiles" className="ml-auto flex rounded-lg border border-stone-300 p-0.5">
              {([["list", "List", LayoutGrid], ["deck", "One at a time", Layers]] as const).map(([key, label, Icon]) => (
                <button key={key} type="button" onClick={() => chooseView(key)} aria-pressed={view === key} aria-label={label} title={label} className={`flex h-8 w-9 items-center justify-center rounded-md ${view === key ? "bg-brand-100 text-brand-700" : "text-stone-600"}`}>
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-stone-600">
              Sort by
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border border-stone-300 bg-surface px-2 py-1.5 text-stone-900">
                <option value="best">Best fit</option>
                <option value="newest">Newest</option>
              </select>
            </label>
          </div>
        </div>
      )}

      <div ref={results}>
      {state === "loading" && items.length === 0 ? (
        <div role="status" aria-label="Loading profiles" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card aspect-[4/6] animate-pulse bg-stone-200/60" />)}
        </div>
      ) : state === "error" ? (
        <ErrorState message={error} onRetry={() => load()} />
      ) : items.length === 0 ? (
        saved ? (
          <EmptyState title="Nothing saved yet" action={<Button onClick={onBrowse}>Browse matches</Button>}>Tap the bookmark on a profile to keep it here while you think, or to show your family.</EmptyState>
        ) : filtered ? (
          <EmptyState title="No one fits this search" action={<Button onClick={() => { setQuery(""); setFilters(EMPTY); }}>Clear search and filters</Button>}>Try fewer filters, or a different spelling.</EmptyState>
        ) : (
          <EmptyState title="You've seen everyone for now" action={<><Button onClick={onEditPreferences}>Widen my preferences</Button><Button variant="secondary" busy={busy === "restore"} onClick={restorePassed}>Bring back passed profiles</Button></>}>New profiles appear here as people join. A wider age range or more cities will show more people today.</EmptyState>
        )
      ) : deck ? (
        undecided.length > 0 ? (
          <SwipeDeck items={undecided} actions={actions} onOpen={setOpenId} />
        ) : deckNeedsMore || state !== "ready" ? (
          <div role="status" aria-label="Loading profiles" className="card mx-auto aspect-[4/5] max-h-[58vh] w-full max-w-md animate-pulse bg-stone-200/60" />
        ) : (
          <EmptyState title="You&rsquo;ve answered everyone here" action={<Button onClick={() => chooseView("list")}>See them as a list</Button>}>The list still shows people you&rsquo;ve sent an interest to, so you can follow up or withdraw.</EmptyState>
        )
      ) : (
        <>
          <div className={`grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${state === "loading" ? "opacity-50" : ""}`} aria-busy={state === "loading"}>
            {items.map((c, i) => <Card key={c.id} c={c} actions={actions} saved={saved} onOpen={() => setOpenId(c.id)} priority={i < 3} />)}
          </div>
          {nextPage && (
            <div className="mt-8 text-center"><Button variant="secondary" busy={state === "more"} onClick={() => load(nextPage)}>Show more profiles</Button></div>
          )}
        </>
      )}
      </div>

      {open && <ProfileSheet c={open} actions={actions} onClose={() => setOpenId(null)} />}

      {draft && (
        <Sheet
          title="Filters"
          onClose={() => setDraft(null)}
          footer={
            <div className="flex justify-between gap-2">
              <Button variant="quiet" onClick={() => setDraft(EMPTY)}>Clear all</Button>
              <Button onClick={() => { setFilters(draft); setDraft(null); }}>Show profiles</Button>
            </div>
          }
        >
          <div className="grid gap-4 p-5 sm:grid-cols-2">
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
              <Switch label="People who viewed my profile" checked={draft.viewedMe === "1"} onChange={(on) => setDraft({ ...draft, viewedMe: on ? "1" : "" })} />
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
