"use client";

import { Bookmark, Building2, ClipboardCheck, ClipboardList, Heart, Mail, Pencil, Phone, Plus, Search, Send, SlidersHorizontal, StickyNote, Trash2, Users, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MARITAL_STATUSES, maritalStatusLabel, MOTHER_TONGUES, PIPELINE_STAGES, RELIGIONS } from "@/lib/constants";
import { formatIncome } from "@/lib/matching";
import { shownCommunity } from "@/lib/profile-tiers";
import { AccountSettings } from "../AccountSettings";
import { AppShell, PageTitle, SignOutButton, ToastProvider } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { CONTACT_HREF, ProfileSheet, ReportSheet } from "../member/ProfileSheet";
import { HEIGHTS } from "../member/ProfileFields";
import { Button, EmptyState, ErrorState, Field, FormError, Segmented, SelectField, Sheet, TextField, useTab, useToast, LoadingStatus } from "../ui";
import { afterSheets, setBackGuard } from "../ui/sheet-stack";
import { useRefusal } from "../useRefusal";
import { BriefEditor, briefFor, briefStart, type Brief } from "./BriefEditor";
import { ClientEditor } from "./ClientEditor";
import type { BureauCandidate, BureauInfo, FollowUp, Introduction, OtherParty, Party } from "./types";

const TABS = ["directory", "clients", "introductions", "followups", "bureau"] as const;
const EMPTY = {
  gender: "", city: "", religion: "", community: "", diet: "", maritalStatus: "", motherTongue: "", education: "",
  minAge: "", maxAge: "", minHeight: "", maxHeight: "", minIncome: "", verified: "", withPhoto: "",
};
type Filters = typeof EMPTY;

const stageOf = (key: string) => PIPELINE_STAGES.find((s) => s.key === key) ?? PIPELINE_STAGES[0];
const role = (gender: string) => (gender === "Female" ? "Bride" : "Groom");

const firstWord = (name: string) => name.trim().split(/\s+/)[0];

/** "Introduced Kavya, waiting": what already stands between a listed person and a client. */
function introductionLabel(i: NonNullable<BureauCandidate["introductions"]>[number]) {
  const name = firstWord(i.clientName);
  if (i.status === "ACCEPTED") return `Matched with ${name}`;
  if (i.status === "DECLINED") return i.sent ? `Introduced ${name}, declined` : `${name} declined`;
  return i.sent ? `Introduced ${name}, waiting` : `Interested in ${name}`;
}

function updatedAgo(at: string) {
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  return days <= 0 ? "Updated today" : days === 1 ? "Updated 1 day ago" : `Updated ${days} days ago`;
}

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

function PersonRow({ c, onOpen, children }: { c: BureauCandidate; onOpen: () => void; children: React.ReactNode }) {
  const met = c.criteria.filter((x) => x.met).length;
  // Only what the person has answered: no empty community, no income that was never given.
  const work = [c.profession, c.city].filter(Boolean).join(", ");
  const facts = [role(c.gender), c.religion, shownCommunity(c.community), c.annualIncomeLakhs > 0 ? formatIncome(c.annualIncomeLakhs) : ""].filter(Boolean).join(", ");
  // One criterion on its own ("Fits 1 of 1") says nothing.
  const ranked = c.criteria.length > 1;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <button type="button" onClick={onOpen} className="flex min-w-[240px] flex-1 items-center gap-4 text-left">
        <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl"><Photo photo={c.photos?.[0]} name={c.fullName} tone={c.avatarTone} locked={c.blurPhotos && !c.contactUnlocked} alt="" /></span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[17px] font-semibold">
            <span className="truncate">{c.fullName}, {c.age}</span>
            {c.verificationStatus === "VERIFIED" && <span className="shrink-0" title="Reviewed by Sutra"><ClipboardCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" /><span className="sr-only">Reviewed by Sutra</span></span>}
          </span>
          {work && <span className="block text-[15px] text-stone-700">{work}</span>}
          <span className="block text-sm text-stone-500">{facts}</span>
        </span>
      </button>
      {(ranked || c.bureauNote || c.guna || Boolean(c.introductions?.length) || c.profileStatus === "HIDDEN" || c.profileStatus === "SUSPENDED") && (
        <span className="flex flex-wrap items-center gap-2">
          {c.profileStatus === "HIDDEN" && <Pill className="bg-stone-100 text-stone-700">Hidden from members</Pill>}
          {c.profileStatus === "SUSPENDED" && <Pill className="bg-rose-100 text-rose-700">Restricted by Sutra</Pill>}
          {c.introductions?.map((i) => <Pill key={`${i.clientId}:${i.sent}`} className="bg-blue-100 text-blue-700">{introductionLabel(i)}</Pill>)}
          {c.guna && <Pill className="bg-emerald-50 text-emerald-700">Guna {c.guna.total} of {c.guna.max}</Pill>}
          {ranked && <Pill className="bg-amber-100 text-amber-900">Fits {met} of {c.criteria.length}</Pill>}
          {c.bureauNote && <Pill className={stageOf(c.bureauNote.pipelineStage).color}>{stageOf(c.bureauNote.pipelineStage).label}</Pill>}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-1.5">{children}</span>
    </li>
  );
}

function Workspace({ initialBureau, userName, email }: { initialBureau: BureauInfo; userName: string; email: string }) {
  const toast = useToast();
  const [tab, go] = useTab(TABS, "directory");
  /** Set by the business profile while something typed there is not saved. */
  const leaveGuard = useRef<((leave: () => void) => void) | null>(null);
  const [bureau, setBureau] = useState(initialBureau);
  const approved = bureau.approvalStatus === "APPROVED";

  const [people, setPeople] = useState<BureauCandidate[]>([]);
  const [total, setTotal] = useState(0);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "more" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [briefId, setBriefId] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const requestId = useRef(0);

  const [clients, setClients] = useState<BureauCandidate[] | null>(null);
  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [sent, setSent] = useState<Introduction[]>([]);
  const [received, setReceived] = useState<Introduction[]>([]);
  const [sideError, setSideError] = useState("");

  const [open, setOpen] = useState<BureauCandidate | null>(null);
  const [editing, setEditing] = useState<BureauCandidate | "new" | null>(null);
  const [deleting, setDeleting] = useState<BureauCandidate | null>(null);
  const [briefEditor, setBriefEditor] = useState<{ brief: Brief | null; client: BureauCandidate | null } | null>(null);
  const [deletingBrief, setDeletingBrief] = useState<Brief | null>(null);
  /** The client the directory is being searched for. */
  const [forClientId, setForClientId] = useState("");
  const [includeMine, setIncludeMine] = useState(false);
  const [reporting, setReporting] = useState<BureauCandidate | null>(null);
  /** A client whose match is fixed, offered to be hidden. */
  const [offerHide, setOfferHide] = useState<BureauCandidate | null>(null);
  const [noteFor, setNoteFor] = useState<{ id: string; fullName: string; pipelineStage: string; note: string; forClientId: string; was: string | null } | null>(null);
  const [introTo, setIntroTo] = useState<BureauCandidate | null>(null);
  const [introFrom, setIntroFrom] = useState("");
  const [introNote, setIntroNote] = useState("");
  // The follow-up as it was opened, so only a real change is asked about before closing.
  const noteStart = useRef("");
  if (!noteFor) noteStart.current = "";
  else if (!noteStart.current) noteStart.current = JSON.stringify(noteFor);
  const noteChanged = Boolean(noteFor) && JSON.stringify(noteFor) !== noteStart.current;
  const [busy, setBusy] = useState<string | null>(null);
  const [introTab, setIntroTab] = useState<"received" | "sent">("received");
  /** The introduction whose sender's profile is open, so it can be answered there. */
  const [answering, setAnswering] = useState<Introduction | null>(null);
  // A failure in the note or introduction sheet shows inside that sheet.
  const [sheetError, setSheetError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const loadDirectory = useCallback(async (page = 1) => {
    if (!approved) {
      setState("ready");
      return;
    }
    const id = ++requestId.current;
    setState(page === 1 ? "loading" : "more");
    const params = new URLSearchParams({ page: String(page) });
    if (q) params.set("q", q);
    if (briefId) params.set("presetId", briefId);
    if (savedOnly) params.set("scope", "shortlist");
    if (includeMine) params.set("includeMine", "1");
    if (forClientId) params.set("forClientId", forClientId);
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    try {
      const data = await request<{ candidates: BureauCandidate[]; nextPage: number | null; totalCandidates: number }>(`/api/candidates?${params}`);
      if (id !== requestId.current) return;
      setPeople((current) => {
        if (page === 1) return data.candidates;
        const known = new Set(current.map((c) => c.id));
        return [...current, ...data.candidates.filter((c) => !known.has(c.id))];
      });
      setNextPage(data.nextPage);
      setTotal(data.totalCandidates);
      setState("ready");
    } catch (err) {
      if (id !== requestId.current) return;
      if (page > 1) toast.error(messageOf(err));
      setError(messageOf(err));
      setState(page === 1 ? "error" : "ready");
    }
  }, [approved, q, briefId, savedOnly, includeMine, forClientId, filters, toast]);
  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const loadClients = useCallback(async () => {
    const data = await request<{ candidates: BureauCandidate[] }>("/api/candidates?scope=my-clients");
    setClients(data.candidates);
    return data.candidates;
  }, []);
  const loadSide = useCallback(async () => {
    setSideError("");
    try {
      const [, presets, notes, intros] = await Promise.all([
        loadClients(),
        request<{ presets: Brief[] }>("/api/preferences"),
        request<{ notes: FollowUp[] }>("/api/bureau/notes"),
        request<{ interests: Introduction[]; received: Introduction[] }>("/api/interests"),
      ]);
      setBriefs(presets.presets);
      setFollowUps(notes.notes);
      setSent(intros.interests);
      setReceived(intros.received);
    } catch (err) {
      setSideError(messageOf(err));
    }
  }, [loadClients]);
  useEffect(() => {
    void loadSide();
  }, [loadSide]);

  async function act(key: string, work: () => Promise<void>, onError: (message: string) => void = toast.error) {
    if (busy) return;
    setBusy(key);
    setSheetError("");
    try {
      await work();
    } catch (err) {
      onError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  const toggleSaved = (c: BureauCandidate) =>
    act(`save:${c.id}`, async () => {
      const { shortlisted } = await request<{ shortlisted: boolean }>("/api/shortlist", { method: "POST", json: { targetCandidateId: c.id } });
      setPeople((list) => (savedOnly && !shortlisted ? list.filter((p) => p.id !== c.id) : list.map((p) => (p.id === c.id ? { ...p, shortlisted } : p))));
      if (open?.id === c.id) setOpen({ ...c, shortlisted });
      toast(shortlisted ? "Saved." : "Removed from saved.");
    });

  const setStatus = async (id: string, status: "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "PENDING", from: string) => {
    try {
      await request("/api/interests", { method: "PATCH", json: { id, status, from } });
    } finally {
      // Also after a refusal: it usually means the list on screen is out of date.
      await loadSide();
    }
  };
  const answer = (item: Introduction, status: "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "PENDING") =>
    act(`${item.id}:${status}`, async () => {
      await setStatus(item.id, status, item.status);
      const said = { ACCEPTED: "Accepted. Contact details are now shared both ways.", DECLINED: "Declined.", WITHDRAWN: "Introduction withdrawn.", PENDING: "Back to waiting. Accept or decline it when you are ready." }[status];
      // Undo is run later, from the toast, so it does not go through act()'s busy guard.
      toast(said, status === "DECLINED" ? { label: "Undo", run: () => void setStatus(item.id, "PENDING", "DECLINED").catch((err) => toast.error(messageOf(err))) } : undefined);
    });

  const closeProfile = () => {
    setOpen(null);
    setAnswering(null);
  };
  const openById = (id: string, item: Introduction | null = null) =>
    act(`open:${id}`, async () => {
      const { candidate } = await request<{ candidate: BureauCandidate }>(`/api/candidates/${id}`);
      setAnswering(item);
      setOpen(candidate);
    });

  function startIntro(c: BureauCandidate) {
    const options = (clients ?? []).filter((x) => x.gender !== c.gender);
    setOpen(null);
    setIntroFrom((current) => {
      const wanted = forClientId || current;
      return options.some((x) => x.id === wanted) ? wanted : options[0]?.id ?? "";
    });
    setIntroNote("");
    setSheetError("");
    setIntroTo(c);
  }

  /** A client deleted since is no one, not a bare id in the list. */
  const knownClient = (id: string) => (clients && !clients.some((x) => x.id === id) ? "" : id);
  const noteEditor = (c: BureauCandidate) => {
    setSheetError("");
    const note = followUps.find((f) => f.candidate.id === c.id) ?? c.bureauNote;
    setNoteFor({ id: c.id, fullName: c.fullName, pipelineStage: note?.pipelineStage ?? "SHORTLISTED", note: note?.note ?? "", forClientId: knownClient(note?.forClientId ?? (c.id === forClientId ? "" : forClientId)), was: note?.pipelineStage ?? null });
  };

  const forClient = clients?.find((c) => c.id === forClientId);
  const clearClient = () => {
    setForClientId("");
    setBriefId("");
    setFilters((f) => ({ ...f, gender: "" }));
  };

  const findMatches = (c: BureauCandidate) =>
    act(`find:${c.id}`, async () => {
      let found = briefFor(briefs, c, clients ?? []);
      if (!found) {
        const { preset } = await request<{ preset: Brief }>("/api/preferences", { method: "POST", json: briefStart(c) });
        found = preset;
        setBriefs((list) => [preset, ...list]);
      }
      setBriefId(found.id);
      setForClientId(c.id);
      setIntroFrom(c.id);
      setQuery("");
      setSavedOnly(false);
      setFilters({ ...EMPTY, gender: found.gender && found.gender !== "Any" ? found.gender : c.gender === "Male" ? "Female" : "Male" });
      go("directory");
    });

  const pause = (c: BureauCandidate, profileStatus: "HIDDEN" | "ACTIVE", done?: () => void) =>
    act(`pause:${c.id}`, async () => {
      await request("/api/candidates", { method: "PATCH", json: { id: c.id, profileStatus } });
      toast(profileStatus === "HIDDEN" ? `${c.fullName} is hidden from members.` : `${c.fullName} is visible to members again.`);
      done?.();
      await loadClients();
      void loadDirectory();
    });

  const waiting = received.filter((r) => r.status === "PENDING").length;
  const isMine = (c: BureauCandidate) => c.managedByBureauId === bureau.id;
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const brief = briefs.find((b) => b.id === briefId);
  const introOptions = introTo ? (clients ?? []).filter((c) => c.gender !== introTo.gender) : [];
  // One introduction for a pair: a second try shows the one that exists.
  const existingIntro = introTo?.introductions?.find((i) => i.clientId === introFrom);
  const nav = [
    { key: "directory", label: "Directory", icon: Search },
    { key: "clients", label: "Clients", icon: Users },
    { key: "introductions", label: "Intros", icon: Heart, badge: waiting },
    { key: "followups", label: "Follow-ups", icon: ClipboardList },
    { key: "bureau", label: "Bureau", icon: Building2 },
  ] as const;

  const introCard = (item: Introduction, mine: Party, other: OtherParty, direction: "received" | "sent") => {
    // The server sends the facts only for someone who is open to bureaus.
    const open = other.age !== undefined;
    const ownOther = (clients ?? []).some((c) => c.id === other.id);
    const facts = open ? [other.profession, other.education, other.religion, other.community].filter(Boolean).join(", ") : "";
    return (
    <li key={item.id} className="card flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {open ? (
            <button type="button" onClick={() => openById(other.id, item)} className="flex items-center gap-3 text-left">
              <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl"><Photo photo={other.photos?.[0]} name={other.fullName} tone={other.avatarTone} locked={other.blurPhotos && item.status !== "ACCEPTED"} /></span>
              <span className="min-w-0">
                <span className="block font-semibold">{other.fullName}, {other.age}</span>
                <span className="block text-sm text-stone-600">{other.city}. {facts}</span>
                <span className="block text-sm text-stone-500">{other.profileCode}</span>
              </span>
            </button>
          ) : (
            <p className="font-semibold">{other.fullName} <span className="text-sm font-normal text-stone-500">{other.profileCode}, {other.city}</span></p>
          )}
          <p className="text-[15px] text-stone-600">{direction === "received" ? "is interested in your client" : "introduced to your client"} <strong className="font-semibold text-stone-900">{mine.fullName}</strong></p>
          {!open && approved && !ownOther && <p className="text-sm text-stone-500">This member has not opened their profile to bureaus.</p>}
        </div>
        <Pill className={{ ACCEPTED: "bg-emerald-50 text-emerald-700", PENDING: "bg-amber-100 text-amber-900" }[item.status] ?? "bg-stone-100 text-stone-600"}>{{ ACCEPTED: "Matched", PENDING: "Waiting", DECLINED: "Declined", WITHDRAWN: "Withdrawn" }[item.status] ?? item.status}</Pill>
      </div>
      {item.note && <p className="rounded-xl bg-stone-100 px-4 py-3 text-[15px] text-stone-700">{item.note}</p>}
      {item.status === "ACCEPTED" && (
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] font-medium">
          {other.contactPhone && <a href={`tel:${other.contactPhone.replace(/\s/g, "")}`} className="flex items-center gap-2"><Phone className="h-4 w-4 text-stone-500" aria-hidden="true" /> {other.contactPhone}</a>}
          {other.contactEmail && <a href={`mailto:${other.contactEmail}`} className="flex items-center gap-2 break-all"><Mail className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" /> {other.contactEmail}</a>}
        </div>
      )}
      {item.status === "PENDING" && (
        <div className="mt-auto space-y-2">
          {direction === "received" ? (
            answerButtons(item)
          ) : (
            <Button variant="secondary" disabled={busy !== null} busy={busy === `${item.id}:WITHDRAWN`} onClick={() => answer(item, "WITHDRAWN")}>Withdraw</Button>
          )}
        </div>
      )}
      {item.status === "DECLINED" && direction === "received" && (
        <div className="mt-auto">
          <Button variant="secondary" disabled={busy !== null} busy={busy === `${item.id}:PENDING`} onClick={() => answer(item, "PENDING")}>Reconsider</Button>
        </div>
      )}
    </li>
    );
  };

  const answerButtons = (item: Introduction, after?: () => void) => (
    <div className="space-y-2">
      <p className="text-sm text-stone-600">Accepting shares phone and email both ways.</p>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={busy !== null} busy={busy === `${item.id}:DECLINED`} onClick={() => { after?.(); void answer(item, "DECLINED"); }}>Decline</Button>
        <Button className="flex-1" disabled={busy !== null} busy={busy === `${item.id}:ACCEPTED`} onClick={() => { after?.(); void answer(item, "ACCEPTED"); }}>Accept</Button>
      </div>
    </div>
  );

  return (
    <AppShell<(typeof TABS)[number]> nav={nav} active={tab} onNavigate={(key) => (tab === "bureau" && key !== "bureau" && leaveGuard.current ? leaveGuard.current(() => go(key)) : go(key))} userName={userName} context={bureau.businessName} email={email} headerAction={<SignOutButton email={email} />}>
      {!approved && (
        <p role="status" className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-[15px] text-amber-900">
          {bureau.approvalStatus === "REJECTED" ? <>Your bureau wasn&apos;t approved, so the directory is closed to you. <a href="/contact" className="underline underline-offset-4">Contact Sutra</a> if you think this is a mistake.</> : "We're reviewing your bureau. You can add clients now. Members see them, and the directory opens, once you're approved."}
        </p>
      )}
      {sideError && tab !== "directory" && tab !== "bureau" && <div className="mb-5"><ErrorState message={sideError} onRetry={loadSide} /></div>}

      <LoadingStatus text={tab === "directory" && state === "loading" && people.length === 0 ? "Loading directory" : tab === "clients" && !clients && !sideError ? "Loading clients" : ""} />

      {tab === "directory" && (
        <>
          <PageTitle title="Directory" action={<Button variant="secondary" onClick={() => setBriefEditor({ brief: null, client: null })}><Plus className="h-4 w-4" aria-hidden="true" /> New brief</Button>}>
            Members and clients who are open to introductions.
          </PageTitle>
          {approved && (
            <div className="mb-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-[15rem] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                  <input type="search" aria-label="Search the directory" className="input min-h-[44px] pl-10" placeholder="Name, profession, city or ID" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <Button variant="secondary" onClick={() => setDraft(filters)}><SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters{activeFilters > 0 && ` (${activeFilters})`}</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[15px]">
                  Rank for
                  <select value={briefId} onChange={(e) => {
                    setBriefId(e.target.value);
                    const id = briefs.find((b) => b.id === e.target.value)?.forClientId;
                    setForClientId(id && clients?.some((c) => c.id === id) ? id : "");
                  }} className="max-w-[220px] rounded-lg border border-stone-300 bg-surface px-2 py-1.5">
                    <option value="">Newest first</option>
                    {briefs.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </label>
                {brief && (
                  <>
                    <Button variant="quiet" onClick={() => setBriefEditor({ brief, client: null })}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit brief</Button>
                    <Button variant="quiet" disabled={busy !== null} onClick={() => setDeletingBrief(brief)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete brief</Button>
                  </>
                )}
                <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} className="h-4 w-4 accent-primary" /> Saved only</label>
                <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={includeMine} onChange={(e) => setIncludeMine(e.target.checked)} className="h-4 w-4 accent-primary" /> Include my clients</label>
                <p className="ml-auto text-sm text-stone-600" aria-live="polite">{state === "ready" && `${total} ${total === 1 ? "profile" : "profiles"}`}</p>
              </div>
              {forClient && (
                <p className="inline-flex items-center gap-1 rounded-full bg-brand-100 py-1 pl-4 pr-1 text-[15px] font-medium">
                  Matches for {forClient.fullName}
                  <button type="button" className="icon-btn" onClick={clearClient} aria-label={`Clear matches for ${forClient.fullName}`}><X className="h-4 w-4" aria-hidden="true" /></button>
                </p>
              )}
            </div>
          )}
          {bureau.approvalStatus === "REJECTED" ? (
            <EmptyState title="The directory is closed">Your bureau wasn&apos;t approved, so members can&apos;t see your clients. <Link href={CONTACT_HREF} className="link">Contact Sutra</Link> if you think this is a mistake.</EmptyState>
          ) : !approved ? (
            <EmptyState title="The directory opens after review" action={<Button onClick={() => go("clients")}>Add clients meanwhile</Button>}>Adding your registration number under Bureau helps us review you faster.</EmptyState>
          ) : state === "loading" && people.length === 0 ? (
            <div aria-hidden="true" className="card h-80 animate-pulse bg-stone-200/60" />
          ) : state === "error" ? (
            <ErrorState message={error} onRetry={() => loadDirectory()} />
          ) : people.length === 0 ? (
            <EmptyState title={savedOnly ? "Nothing saved yet" : "No one fits this search"} action={<Button onClick={() => { setQuery(""); clearClient(); setFilters(EMPTY); setSavedOnly(false); }}>Show everyone</Button>}>{savedOnly ? "Save profiles with the bookmark to collect them here." : "Try fewer filters or a different spelling."}</EmptyState>
          ) : (
            <>
              <ul className={`card divide-y divide-stone-200 ${state === "loading" ? "opacity-50" : ""}`} aria-busy={state === "loading"}>
                {people.map((c) => (
                  <PersonRow key={c.id} c={c} onOpen={() => setOpen(c)}>
                    <button type="button" className="icon-btn" disabled={busy !== null} onClick={() => toggleSaved(c)} aria-pressed={c.shortlisted} aria-label={c.shortlisted ? `Remove ${c.fullName} from saved` : `Save ${c.fullName}`} title={c.shortlisted ? "Saved" : "Save"}><Bookmark className={`h-5 w-5 ${c.shortlisted ? "fill-current text-brand-600" : ""}`} /></button>
                    <button type="button" className="icon-btn" onClick={() => noteEditor(c)} aria-label={`Follow-up note for ${c.fullName}`} title="Follow-up note"><StickyNote className="h-5 w-5" /></button>
                    {isMine(c) ? <Pill className="bg-stone-100 text-stone-700">Your client</Pill> : <Button onClick={() => startIntro(c)}>Introduce</Button>}
                  </PersonRow>
                ))}
              </ul>
              {nextPage && <div className="mt-6 text-center"><Button variant="secondary" busy={state === "more"} onClick={() => loadDirectory(nextPage)}>Show more profiles</Button></div>}
            </>
          )}
        </>
      )}

      {tab === "clients" && (
        <>
          <PageTitle title="Your clients" action={<Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" aria-hidden="true" /> Add a client</Button>}>People you represent. You answer interests on their behalf.</PageTitle>
          {!clients ? (
            !sideError && <div aria-hidden="true" className="card h-60 animate-pulse bg-stone-200/60" />
          ) : clients.length === 0 ? (
            <EmptyState title="No clients yet" action={<Button onClick={() => setEditing("new")}>Add your first client</Button>}>Add their biodata once, then introduce them, print it, or let members find them.</EmptyState>
          ) : (
            <ul className="card divide-y divide-stone-200">
              {clients.map((c) => (
                <PersonRow key={c.id} c={c} onOpen={() => setOpen(c)}>
                  <Button variant="secondary" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>
                  {c.profileStatus !== "SUSPENDED" && (
                    <Button variant="secondary" disabled={busy !== null} busy={busy === `pause:${c.id}`} onClick={() => pause(c, c.profileStatus === "HIDDEN" ? "ACTIVE" : "HIDDEN")}>{c.profileStatus === "HIDDEN" ? "Show again" : "Pause"}</Button>
                  )}
                  <Button variant="secondary" onClick={() => setBriefEditor({ brief: briefFor(briefs, c, clients) ?? null, client: c })}>What they are looking for</Button>
                  <Button disabled={!approved || busy !== null} busy={busy === `find:${c.id}`} onClick={() => findMatches(c)}>Find matches</Button>
                  <button type="button" className="icon-btn" onClick={() => setDeleting(c)} aria-label={`Delete ${c.fullName}`} title="Delete"><Trash2 className="h-5 w-5" /></button>
                </PersonRow>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === "introductions" && (
        <>
          <PageTitle title="Introductions" />
          <div className="mb-5 max-w-sm"><Segmented label="Introductions" value={introTab} onChange={setIntroTab} options={[{ value: "received", label: `For your clients${waiting ? ` (${waiting})` : ""}` }, { value: "sent", label: "Sent by you" }]} /></div>
          {(introTab === "received" ? received : sent).length === 0 ? (
            <EmptyState title={introTab === "received" ? "No interests in your clients yet" : "You haven't introduced anyone yet"} action={<Button onClick={() => go(introTab === "received" ? "clients" : "directory")}>{introTab === "received" ? "Go to clients" : "Open the directory"}</Button>}>{introTab === "received" ? "When a member is interested in someone you represent, you'll answer here after speaking with the family." : "Choose someone in the directory and introduce one of your clients."}</EmptyState>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {introTab === "received" ? received.map((i) => introCard(i, i.toCandidate, i.fromCandidate, "received")) : sent.map((i) => introCard(i, i.fromCandidate, i.toCandidate, "sent"))}
            </ul>
          )}
        </>
      )}

      {tab === "followups" && (
        <>
          <PageTitle title="Follow-ups">Private to your bureau. Track each family from first call to a fixed match.</PageTitle>
          {followUps.length === 0 ? (
            <EmptyState title="No follow-ups yet" action={<Button onClick={() => go("directory")}>Open the directory</Button>}>Add a note to any profile to start tracking it.</EmptyState>
          ) : (
            <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
              {PIPELINE_STAGES.map((stage) => ({ stage, items: followUps.filter((f) => f.pipelineStage === stage.key) })).filter(({ items }) => items.length > 0).map(({ stage, items }) => (
                <section key={stage.key} className="card p-4">
                  <h2 className="flex items-center justify-between"><Pill className={stage.color}>{stage.label}</Pill><span className="text-sm text-stone-500">{items.length}</span></h2>
                  <ul className="mt-2 divide-y divide-stone-200">
                    {items.map((f) => {
                      const client = clients?.find((c) => c.id === f.forClientId);
                      return (
                        <li key={f.id} className="py-3">
                          <button type="button" onClick={() => openById(f.candidate.id)} className="link min-h-[44px] text-left font-semibold">{f.candidate.fullName}</button>
                          <p className="text-sm text-stone-500">{f.candidate.profileCode}, {f.candidate.city}</p>
                          {client && <p className="text-sm text-stone-600">For {client.fullName}</p>}
                          {f.note && <p className="mt-1 line-clamp-3 whitespace-pre-line text-[15px] text-stone-700">{f.note}</p>}
                          <p className="mt-1 flex items-center justify-between gap-2 text-sm text-stone-500">
                            {updatedAgo(f.updatedAt)}
                            <button type="button" className="link min-h-[44px]" aria-label={`Edit follow-up for ${f.candidate.fullName}`} onClick={() => { setSheetError(""); setNoteFor({ id: f.candidate.id, fullName: f.candidate.fullName, pipelineStage: f.pipelineStage, note: f.note, forClientId: knownClient(f.forClientId ?? ""), was: f.pipelineStage }); }}>Edit</button>
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "bureau" && <BureauSettings bureau={bureau} email={email} onSaved={setBureau} guard={leaveGuard} />}

      {open && (
        <ProfileSheet
          c={open}
          bureauName={bureau.businessName}
          ownClient={isMine(open)}
          bureauMatched={Boolean(open.matchedWithClient || open.introductions?.some((i) => i.status === "ACCEPTED"))}
          onClose={closeProfile}
          footer={answering?.status === "PENDING" && received.some((r) => r.id === answering.id) ? answerButtons(answering, closeProfile) : (
            <div className="flex flex-wrap justify-end gap-2">
              {!isMine(open) && <Button variant="quiet" onClick={() => setReporting(open)}>Report</Button>}
              <Button variant="secondary" onClick={() => { noteEditor(open); closeProfile(); }}><StickyNote className="h-4 w-4" aria-hidden="true" /> Follow-up</Button>
              {isMine(open) ? <Button onClick={() => { setEditing(open); closeProfile(); }}>Edit client</Button> : <Button onClick={() => startIntro(open)}>Introduce a client</Button>}
            </div>
          )}
        />
      )}
      {editing && (
        <ClientEditor
          key={editing === "new" ? "new" : editing.id}
          client={editing === "new" ? null : editing}
          bureau={bureau}
          onClose={() => { setEditing(null); void loadClients().catch(() => {}); }}
          onSaved={async (id, isNew) => {
            const list = await loadClients().catch(() => null);
            void loadDirectory();
            // Photos need a saved profile, so a new client goes straight on to them.
            setEditing(isNew ? list?.find((c) => c.id === id) ?? null : null);
          }}
        />
      )}
      {deleting && (
        <Sheet title={`Delete ${deleting.fullName}?`} size="sm" onClose={() => setDeleting(null)}>
          <div className="space-y-5 p-5">
            <p className="text-stone-700">Their biodata, photos, introductions and follow-up notes are removed for good.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
              <Button variant="danger" busy={busy === "delete"} onClick={() => act("delete", async () => {
                await request(`/api/candidates/${deleting.id}`, { method: "DELETE" });
                toast("Client deleted.");
                setDeleting(null);
                if (deleting.id === forClientId) clearClient();
                void loadSide();
                void loadDirectory();
              })}>Delete client</Button>
            </div>
          </div>
        </Sheet>
      )}
      {briefEditor && (
        <BriefEditor
          brief={briefEditor.brief}
          client={briefEditor.client}
          clients={clients ?? []}
          onClose={() => setBriefEditor(null)}
          onSaved={(b) => {
            setBriefs((list) => [b, ...list.filter((x) => x.id !== b.id)]);
            setBriefEditor(null);
            // Saved from a client's row, the brief waits there for "Find matches".
            if (briefEditor.client) return;
            const id = b.forClientId ?? "";
            if (briefId === b.id && forClientId === id) void loadDirectory();
            else {
              setBriefId(b.id);
              setForClientId(id);
            }
          }}
        />
      )}
      {noteFor && (
        <Sheet title={`Follow-up: ${noteFor.fullName}`} size="sm" onClose={() => setNoteFor(null)} dirty={noteChanged}>
          <form className="space-y-4 p-5" onSubmit={(e) => {
            e.preventDefault();
            void act("note", async () => {
              const { id, pipelineStage, note, was } = noteFor;
              const clientId = noteFor.forClientId || null;
              await request("/api/bureau/notes", { method: "PUT", json: { candidateId: id, pipelineStage, note, forClientId: clientId } });
              setPeople((list) => list.map((c) => (c.id === id ? { ...c, bureauNote: { pipelineStage, note, forClientId: clientId } } : c)));
              setNoteFor(null);
              toast("Follow-up saved.");
              // The client to take off the market: the one the note is for, or the person themself.
              const fixed = clients?.find((c) => c.id === (clientId ?? id));
              if (pipelineStage === "FINALIZED" && was !== "FINALIZED" && fixed?.profileStatus === "ACTIVE") setOfferHide(fixed);
              await loadSide();
            }, setSheetError);
          }}>
            <SelectField label="Stage" value={noteFor.pipelineStage} options={PIPELINE_STAGES.map((s) => ({ value: s.key, label: s.label }))} onChange={(pipelineStage) => setNoteFor({ ...noteFor, pipelineStage })} />
            <SelectField label="For which client? (optional)" placeholder="No one in particular" value={noteFor.forClientId} options={(clients ?? []).filter((c) => c.id !== noteFor.id).map((c) => ({ value: c.id, label: `${c.fullName}, ${c.age}, ${c.city}` }))} onChange={(forClientId) => setNoteFor({ ...noteFor, forClientId })} />
            <Field label="Private note" hint="Only your bureau can read this.">{(id) => <textarea id={id} rows={5} maxLength={1000} className="input" value={noteFor.note} onChange={(e) => setNoteFor({ ...noteFor, note: e.target.value })} />}</Field>
            <FormError message={sheetError} />
            <Button type="submit" busy={busy === "note"} className="w-full">Save follow-up</Button>
            {noteFor.was && (
              <Button variant="quiet" className="w-full" busy={busy === "remove-note"} onClick={() => act("remove-note", async () => {
                const { id } = noteFor;
                await request(`/api/bureau/notes?candidateId=${encodeURIComponent(id)}`, { method: "DELETE" });
                setPeople((list) => list.map((c) => (c.id === id ? { ...c, bureauNote: null } : c)));
                setNoteFor(null);
                toast("Follow-up removed.");
                await loadSide();
              }, setSheetError)}>Remove</Button>
            )}
          </form>
        </Sheet>
      )}
      {introTo && (
        <Sheet title={`Introduce to ${introTo.fullName}`} size="sm" onClose={() => setIntroTo(null)} dirty={introNote.trim() !== ""}>
          {introOptions.length === 0 ? (
            <div className="space-y-4 p-5">
              <p className="text-stone-700">You don&apos;t have a {introTo.gender === "Female" ? "groom" : "bride"} among your clients yet.</p>
              <Button onClick={() => { setIntroTo(null); setEditing("new"); }}>Add a client</Button>
            </div>
          ) : (
            <form className="space-y-4 p-5" onSubmit={(e) => {
              e.preventDefault();
              void act("intro", async () => {
                const { interest, matched } = await request<{ interest: { status: string }; matched: boolean }>("/api/interests", { method: "POST", json: { fromCandidateId: introFrom, toCandidateId: introTo.id, note: introNote.trim() || undefined } });
                toast(matched ? "It's a match: they had already shown interest." : interest.status === "ACCEPTED" ? "These two are already matched." : `Introduction sent to ${introTo.fullName}.`);
                const sentTo = introTo.id;
                const client = introOptions.find((c) => c.id === introFrom);
                if (client) {
                  setPeople((list) => list.map((c) => (c.id === sentTo ? { ...c, introductions: [...(c.introductions ?? []).filter((i) => i.clientId !== client.id), { clientId: client.id, clientName: client.fullName, status: interest.status, sent: true }] } : c)));
                }
                setIntroTo(null);
                await loadSide();
              }, setSheetError);
            }}>
              <SelectField label="Your client" value={introFrom} options={introOptions.map((c) => ({ value: c.id, label: `${c.fullName}, ${c.age}, ${c.city}` }))} onChange={setIntroFrom} />
              {existingIntro ? (
                <div className="space-y-3 rounded-xl bg-stone-100 p-4">
                  <p className="text-[15px]">{introductionLabel(existingIntro)}. There is nothing new to send.</p>
                  <Button variant="secondary" onClick={() => { setIntroTab(existingIntro.sent ? "sent" : "received"); setIntroTo(null); go("introductions"); }}>See introductions</Button>
                </div>
              ) : (
              <>
              <Field label="Message (optional)" hint="They see your bureau's name with it.">{(id) => <textarea id={id} rows={4} maxLength={400} className="input" value={introNote} onChange={(e) => setIntroNote(e.target.value)} placeholder="Why you think these two would get along" />}</Field>
              <FormError message={sheetError} />
              <Button type="submit" busy={busy === "intro"} className="w-full">{busy !== "intro" && <Send className="h-4 w-4" aria-hidden="true" />} Send introduction</Button>
              </>
              )}
            </form>
          )}
        </Sheet>
      )}
      {deletingBrief && (
        <Sheet title="Delete this brief?" size="sm" onClose={() => setDeletingBrief(null)}>
          <div className="space-y-5 p-5">
            <p className="text-stone-700">{deletingBrief.label} is removed for good.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeletingBrief(null)}>Cancel</Button>
              <Button variant="danger" busy={busy === "brief"} onClick={() => act("brief", async () => {
                await request(`/api/preferences?id=${encodeURIComponent(deletingBrief.id)}`, { method: "DELETE" });
                setBriefs((list) => list.filter((b) => b.id !== deletingBrief.id));
                if (deletingBrief.id === briefId) setBriefId("");
                setDeletingBrief(null);
                toast("Brief deleted.");
              })}>Delete brief</Button>
            </div>
          </div>
        </Sheet>
      )}
      {offerHide && (
        <Sheet title="Match fixed" size="sm" onClose={() => setOfferHide(null)}>
          <div className="space-y-5 p-5">
            <p className="text-stone-700">Members can still see {offerHide.fullName} and send interests. You can show the profile again from Clients.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setOfferHide(null)}>Not now</Button>
              <Button busy={busy === `pause:${offerHide.id}`} onClick={() => pause(offerHide, "HIDDEN", () => setOfferHide(null))}>Hide {offerHide.fullName} from members now</Button>
            </div>
          </div>
        </Sheet>
      )}
      {reporting && <ReportSheet person={reporting} canBlock={false} onClose={() => setReporting(null)} onBlocked={() => {}} />}
      {draft && (
        <Sheet title="Filters" onClose={() => setDraft(null)} footer={<div className="flex justify-between"><Button variant="quiet" onClick={() => setDraft(EMPTY)}>Clear all</Button><Button onClick={() => { setFilters(draft); setDraft(null); }}>Show profiles</Button></div>}>
          <div className="grid grid-cols-2 gap-4 p-5">
            <SelectField label="Looking for" placeholder="Anyone" value={draft.gender} options={[{ value: "Female", label: "Brides" }, { value: "Male", label: "Grooms" }]} onChange={(gender) => setDraft({ ...draft, gender })} />
            <SelectField label="City" placeholder="Any" value={draft.city} options={CITIES} onChange={(city) => setDraft({ ...draft, city })} />
            <SelectField label="Religion" placeholder="Any" value={draft.religion} options={RELIGIONS} onChange={(religion) => setDraft({ ...draft, religion })} />
            <SelectField label="Community" placeholder="Any" value={draft.community} options={COMMUNITY_CHOICES} onChange={(community) => setDraft({ ...draft, community })} />
            <SelectField label="Marital status" placeholder="Any" value={draft.maritalStatus} options={MARITAL_STATUSES.map((s) => ({ value: s, label: maritalStatusLabel(s) }))} onChange={(maritalStatus) => setDraft({ ...draft, maritalStatus })} />
            <SelectField label="Mother tongue" placeholder="Any" value={draft.motherTongue} options={MOTHER_TONGUES.filter((t) => t !== "Other")} onChange={(motherTongue) => setDraft({ ...draft, motherTongue })} />
            <SelectField label="Education" placeholder="Any" value={draft.education} options={EDUCATIONS} onChange={(education) => setDraft({ ...draft, education })} />
            <SelectField label="Diet" placeholder="Any" value={draft.diet} options={DIETS} onChange={(diet) => setDraft({ ...draft, diet })} />
            <SelectField label="Shortest height" placeholder="Any" value={draft.minHeight} options={HEIGHTS} onChange={(minHeight) => setDraft({ ...draft, minHeight })} />
            <SelectField label="Tallest height" placeholder="Any" value={draft.maxHeight} options={HEIGHTS} onChange={(maxHeight) => setDraft({ ...draft, maxHeight })} />
            <TextField label="Youngest age" type="number" inputMode="numeric" min={18} max={100} value={draft.minAge} onChange={(minAge) => setDraft({ ...draft, minAge })} />
            <TextField label="Oldest age" type="number" inputMode="numeric" min={18} max={100} value={draft.maxAge} onChange={(maxAge) => setDraft({ ...draft, maxAge })} />
            <TextField label="Minimum income in lakhs" type="number" inputMode="numeric" min={0} value={draft.minIncome} onChange={(minIncome) => setDraft({ ...draft, minIncome })} className="col-span-2" />
            <label className="flex min-h-[44px] items-center gap-2 text-[15px]"><input type="checkbox" checked={draft.verified === "1"} onChange={(e) => setDraft({ ...draft, verified: e.target.checked ? "1" : "" })} className="h-4 w-4 accent-primary" /> Reviewed only</label>
            <label className="flex min-h-[44px] items-center gap-2 text-[15px]"><input type="checkbox" checked={draft.withPhoto === "1"} onChange={(e) => setDraft({ ...draft, withPhoto: e.target.checked ? "1" : "" })} className="h-4 w-4 accent-primary" /> With photo</label>
          </div>
        </Sheet>
      )}
    </AppShell>
  );
}

const settingsOf = (bureau: BureauInfo) => ({ businessName: bureau.businessName, licenseNumber: bureau.licenseNumber ?? "", city: bureau.city, state: bureau.state, description: bureau.description ?? "", contactPhone: bureau.contactPhone, contactEmail: bureau.contactEmail });

function BureauSettings({ bureau, email, onSaved, guard }: { bureau: BureauInfo; email: string; onSaved: (b: BureauInfo) => void; guard: React.RefObject<((leave: () => void) => void) | null> }) {
  const toast = useToast();
  const [form, setForm] = useState(() => settingsOf(bureau));
  const [busy, setBusy] = useState(false);
  const { under, above, fail, clear } = useRefusal(["businessName", "licenseNumber", "city", "state", "contactPhone", "contactEmail"]);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = JSON.stringify(form) !== JSON.stringify(settingsOf(bureau));
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null);
  /** Set once the reader has chosen to leave, so the Back listener lets the step through. */
  const passing = useRef(false);
  useEffect(() => {
    guard.current = (leave) => (dirty ? setLeaving({ go: leave }) : leave());
    return () => {
      guard.current = null;
    };
  }, [guard, dirty]);
  useEffect(() => {
    if (!dirty) return;
    passing.current = false;
    const address = window.location.pathname + window.location.search;
    const { sheets: _sheets, ...state } = (window.history.state ?? {}) as Record<string, unknown>;
    return setBackGuard(() => {
      if (passing.current || new URLSearchParams(window.location.search).get("tab") === "bureau") return false;
      window.history.pushState(state, "", address);
      setLeaving({ go: () => window.history.back() });
      return true;
    });
  }, [dirty]);
  return (
    <div className="max-w-3xl">
      <PageTitle title="Your bureau">{{ APPROVED: "Approved by Sutra", PENDING: "Waiting for review", REJECTED: "Not approved" }[bureau.approvalStatus]}</PageTitle>
      <form className="card grid gap-4 p-5 sm:grid-cols-2" onChange={clear} onSubmit={async (e) => {
        e.preventDefault();
        const element = e.currentTarget;
        setBusy(true);
        clear();
        try {
          const { profile } = await request<{ profile: BureauInfo }>("/api/bureau/profile", { method: "PATCH", json: { ...form, licenseNumber: form.licenseNumber || null, description: form.description || null } });
          onSaved({ ...bureau, ...profile });
          setForm(settingsOf({ ...bureau, ...profile }));
          toast("Bureau details saved.");
        } catch (err) {
          fail(err, element);
        } finally {
          setBusy(false);
        }
      }}>
        <TextField label="Bureau name" error={under("businessName")} value={form.businessName} onChange={(businessName) => set({ businessName })} required minLength={2} maxLength={120} />
        <TextField label="Registration number (optional)" error={under("licenseNumber")} value={form.licenseNumber} onChange={(licenseNumber) => set({ licenseNumber })} maxLength={100} />
        <TextField label="City" error={under("city")} value={form.city} onChange={(city) => set({ city })} required maxLength={100} />
        <TextField label="State" error={under("state")} value={form.state} onChange={(state) => set({ state })} required maxLength={100} />
        <TextField label="Phone" type="tel" error={under("contactPhone")} value={form.contactPhone} onChange={(contactPhone) => set({ contactPhone })} required minLength={6} maxLength={24} />
        <TextField label="Contact email" type="email" error={under("contactEmail")} value={form.contactEmail} onChange={(contactEmail) => set({ contactEmail })} required maxLength={254} />
        <Field label="About your bureau (optional)" className="sm:col-span-2">{(id) => <textarea id={id} rows={4} maxLength={2000} className="input" value={form.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <FormError message={above} className="sm:col-span-2" />
        <div><Button type="submit" busy={busy}>Save details</Button></div>
      </form>
      <div className="mt-4"><AccountSettings email={email} role="BUREAU" /></div>
      {leaving && (
        <Sheet title="Discard what you entered?" size="sm" onClose={() => setLeaving(null)}>
          <div className="flex justify-end gap-2 p-5">
            <Button variant="secondary" onClick={() => setLeaving(null)}>Keep editing</Button>
            {/* The sheet closes first, so its history entry is gone before the tab changes. */}
            <Button variant="danger" onClick={() => { const { go } = leaving; passing.current = true; guard.current = null; setLeaving(null); setForm(settingsOf(bureau)); afterSheets(go); }}>Discard</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

export function BureauApp(props: { initialBureau: BureauInfo; userName: string; email: string }) {
  return <ToastProvider><Workspace {...props} /></ToastProvider>;
}
