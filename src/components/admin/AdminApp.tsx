"use client";

import { Building2, ChevronLeft, ChevronRight, Flag, Inbox, KeyRound, LayoutDashboard, Pencil, Plus, Search, UserRound, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { CITIES, CITY_STATE, COMMUNITIES, RELIGIONS } from "@/lib/constants";
import { formatPhone } from "@/lib/phone";
import { profilePhone } from "@/lib/support";
import { communityRule } from "@/lib/profile-tiers";
import { voice } from "@/lib/voice";
import { AccountSettings } from "../AccountSettings";
import { AppShell, PageTitle, ToastProvider, SignOutButton } from "../AppShell";
import type { BiodataCandidate } from "../BiodataModal";
import { Photo } from "../PhotoGallery";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { BirthDetails, birthPayload, birthValueOf, focusFirstError, type BirthHandle, type BirthValue } from "../member/BirthDetails";
import { horoscopeRows, workedOutFor } from "../member/BirthDetails";
import { Facts, ProfileBody } from "../member/ProfileSheet";
import type { Candidate } from "../member/types";
import type { HoroscopeResult } from "@/lib/birth";
import { draftPayload, profileDraft, SECTION_KEYS, SECTIONS, SectionFields, sectionTitle, validateDraft } from "../member/ProfileFields";
import { Button, EmptyState, ErrorState, Field, SelectField, Sheet, SheetCancel, Spinner, Switch, TextField, useTab, useToast, FormError } from "../ui";
import { DecideReport } from "./Decide";
import { readEvidence } from "@/lib/report-records";
import { PasswordBox } from "./PasswordBox";
import { useRefusal } from "../useRefusal";
import { Requests, type ResetTarget } from "./Requests";

interface Overview {
  kpis: { totalUsers: number; totalCandidates: number; totalBureaus: number; pendingBureaus: number; pendingProfiles: number; totalInterests: number; mutualMatches: number; openReports: number; openRequests: number };
  bureaus: { id: string; businessName: string; licenseNumber: string | null; city: string; state: string; approvalStatus: string; description: string | null; contactPhone: string; user: { email: string; fullName: string }; _count: { clients: number; interestsSent: number } }[];
  candidates: { id: string; profileCode: string; fullName: string; gender: string; city: string; religion: string; community: string; managedByLabel: string; verificationStatus: string; profileStatus: string; managedByBureau: { businessName: string } | null; age: number; avatarTone: string; photos: { id: string }[] }[];
  reports: { id: string; reason: string; details: string | null; evidence: string | null; status: string; resolutionNote: string | null; createdAt: string; reporter: { fullName: string; role: string }; reportedCandidate: { id: string; profileCode: string; fullName: string; verificationStatus: string; profileStatus: string }; earlier: { id: string; reason: string; status: string; resolutionNote: string | null; createdAt: string }[] }[];
  auditLogs: { id: string; actorRole: string; action: string; summary: string; createdAt: string; actor: { fullName: string } | null }[];
  pagination: { pageSize: number } & Record<ListKey, { page: number; total: number }>;
}
type ListKey = "bureaus" | "candidates" | "reports" | "audit";

interface Account {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: string;
  status: string;
  createdAt: string;
  candidate: { id: string; profileCode: string; city: string; contactPhone: string | null } | null;
  bureau: { businessName: string; licenseNumber: string | null; city: string; state: string; description: string | null } | null;
}

const TABS = ["overview", "reports", "profiles", "bureaus", "accounts", "requests"] as const;
const GOOD = "bg-emerald-50 text-emerald-700";
const WAIT = "bg-amber-100 text-amber-900";
const BAD = "bg-rose-50 text-rose-700";
const MUTED = "bg-stone-100 text-stone-600";
const STATUS: Record<string, [string, string]> = {
  APPROVED: ["Approved", GOOD], VERIFIED: ["Reviewed", GOOD], ACTIVE: ["Active", GOOD], RESOLVED: ["Resolved", GOOD],
  PENDING: ["Waiting", WAIT], OPEN: ["Open", WAIT],
  REJECTED: ["Rejected", BAD], FLAGGED: ["Flagged", BAD], SUSPENDED: ["Suspended", BAD], BANNED: ["Banned", BAD],
  DISMISSED: ["Dismissed", MUTED], HIDDEN: ["Hidden", MUTED],
};
const ROLES: Record<string, string> = { USER: "Member", BUREAU: "Bureau", ADMIN: "Administrator" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

function Status({ value }: { value: string }) {
  const [label, color] = STATUS[value] ?? [value, MUTED];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}`}>{label}</span>;
}

function Pager({ page, total, size, busy, onPage }: { page: number; total: number; size: number; busy: boolean; onPage: (page: number) => void }) {
  if (total <= size) return null;
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm text-stone-600">
      <span>{(page - 1) * size + 1} to {Math.min(page * size, total)} of {total}</span>
      <span className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1 || busy} onClick={() => onPage(page - 1)}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous</Button>
        <Button variant="secondary" disabled={page * size >= total || busy} onClick={() => onPage(page + 1)}>Next <ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
      </span>
    </div>
  );
}

function SearchBar({ label, onSearch, children }: { label: string; onSearch: (q: string) => void; children?: React.ReactNode }) {
  const [text, setText] = useState("");
  return (
    <form className="mb-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }}>
      <input type="search" aria-label={label} placeholder={label} value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) onSearch(""); }} className="input min-w-[200px] flex-1" />
      <Button type="submit" variant="secondary"><Search className="h-4 w-4" aria-hidden="true" /> Search</Button>
      {children}
    </form>
  );
}

function Filter({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="input w-auto">
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

const PROFILE_KEYS = SECTION_KEYS.flatMap((key) => SECTIONS[key].keys).filter((key) => key !== "accountName");

type EditableProfile = Omit<BiodataCandidate, "hobbies"> & { managedByBureauId?: string | null; hobbies: string[]; verificationStatus: string; profileStatus: string; visibleToBureaus: boolean; hideContactInfo: boolean; isMember: boolean };

interface Review {
  asMembers: Candidate;
  account: { fullName: string; email: string } | null;
  bureau: string | null;
  reports: number;
}

const BIRTH_ANSWERS: Record<string, string> = { EXACT: "Time known", ROUGH: "Only roughly", UNKNOWN: "Time not known", NOT_USED: "The family does not use horoscopes" };

/** What a reviewer reads first: the profile as members see it, then what only staff are shown. */
function ProfileSummary({ review, horoscope, birth, choices }: { review: Review; horoscope: HoroscopeResult; birth: EditableProfile; choices: React.ReactNode }) {
  const c = review.asMembers;
  const worked = horoscopeRows(horoscope);
  const calculated = ["EXACT", "ROUGH", "UNKNOWN"].includes(birth.birthTimeStatus ?? "");
  return (
    <>
      <p className="px-5 pt-5 text-stone-700">
        {review.bureau ? `Client of ${review.bureau}` : review.account ? `Owner: ${review.account.fullName}, ${review.account.email}` : "No owner account"}.{" "}
        {review.reports === 0 ? "No reports." : `${review.reports} report${review.reports === 1 ? "" : "s"}.`}
      </p>
      <ProfileBody c={c} matched={false} locked={false} />
      <div className="space-y-7 p-5">
        <section>
          <h3 className="mb-3 text-lg font-semibold">Birth details and horoscope</h3>
          <Facts rows={[
            ["Birth answer", BIRTH_ANSWERS[birth.birthTimeStatus ?? ""] ?? "Not answered"],
            ...(birth.gotra ? [["Gotra", birth.gotra] as [string, string]] : []),
            ...(calculated ? worked.rows : []),
          ]} />
          {calculated && <p className="mt-2 text-sm text-stone-600">{worked.lost || workedOutFor(horoscope)}</p>}
        </section>
        {choices}
      </div>
    </>
  );
}

/** Profile review: a read-only summary with the decision in the footer, and every field behind "Edit details". */
function ProfileEditor({ id, onClose, onSaved, onNext }: { id: string; onClose: () => void; onSaved: () => void; onNext: (id: string) => void }) {
  const toast = useToast();
  const [original, setOriginal] = useState<EditableProfile | null>(null);
  const [draft, setDraft] = useState<ReturnType<typeof profileDraft> | null>(null);
  const [flags, setFlags] = useState({ visibleToBureaus: true, blurPhotos: false, hideContactInfo: true, shareHoroscope: false, verificationStatus: "", profileStatus: "" });
  const [birth, setBirth] = useState<BirthValue>(() => birthValueOf(null));
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const birthBlock = useRef<BirthHandle>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The box the server refused. */
  const [refused, setRefused] = useState("");
  const [review, setReview] = useState<{ review: Review; horoscope: HoroscopeResult } | null>(null);
  const [editing, setEditing] = useState(false);
  const flagsOf = (p: EditableProfile) => ({ visibleToBureaus: p.visibleToBureaus, blurPhotos: p.blurPhotos, hideContactInfo: p.hideContactInfo, shareHoroscope: Boolean(p.shareHoroscope), verificationStatus: p.verificationStatus, profileStatus: p.profileStatus });
  const toDraft = (p: EditableProfile) => profileDraft({ ...p, hobbies: JSON.stringify(p.hobbies) } as BiodataCandidate);

  const load = useCallback(async () => {
    setError("");
    try {
      const { candidate: p, review: summary, horoscope } = await request<{ candidate: EditableProfile; review: Review; horoscope: HoroscopeResult }>(`/api/admin/candidates/${id}`);
      setReview({ review: summary, horoscope });
      setOriginal(p);
      setDraft(toDraft(p));
      setFlags(flagsOf(p));
      setBirth(birthValueOf(p));
    } catch (err) {
      setError(messageOf(err));
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const dirty = Boolean(
    original && draft &&
      JSON.stringify([draft, birth, flags]) !== JSON.stringify([toDraft(original), birthValueOf(original), flagsOf(original)])
  );
  // Only the format of what is typed is checked here: a half-finished profile can still be moderated.
  const check = draft ? validateDraft(PROFILE_KEYS, draft, new Set()) : {};

  /** Changes the review status and nothing else, then moves to the next waiting profile. */
  async function decide(verificationStatus: "VERIFIED" | "FLAGGED") {
    if (!original) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/admin/candidates/${id}`, { method: "PATCH", json: { verificationStatus } });
      const queue = await request<Overview>("/api/admin/overview?candidatesStatus=PENDING");
      toast(`${verificationStatus === "VERIFIED" ? "Reviewed" : "Flagged"}. ${queue.kpis.pendingProfiles} left.`);
      onSaved();
      const next = queue.candidates.find((c) => c.id !== id);
      if (original.verificationStatus === "PENDING" && next) onNext(next.id);
      else onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!original || !draft) return;
    setTried(true);
    const birthOk = birthBlock.current?.validate() ?? true;
    if (Object.keys(check).length > 0) return focusFirstError(form.current);
    if (!birthOk) return;
    const before: Record<string, unknown> = { ...draftPayload(PROFILE_KEYS, toDraft(original)), ...flagsOf(original) };
    // Send only what changed, so a half-finished member profile can still be moderated.
    const change = {
      ...Object.fromEntries(Object.entries({ ...draftPayload(PROFILE_KEYS, draft), ...flags }).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k]))),
      // The birth answers go together: the server reads one against another.
      ...(JSON.stringify(birth) === JSON.stringify(birthValueOf(original)) ? {} : birthPayload(birth, { ...draft, gotra: original.gotra })),
    };
    if (Object.keys(change).length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    setError("");
    setRefused("");
    try {
      await request(`/api/admin/candidates/${id}`, { method: "PATCH", json: change });
      toast(`${original.profileCode} saved.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setRefused(err instanceof RequestError ? err.field ?? "" : "");
      setBusy(false);
      focusFirstError(form.current);
    }
  }

  const privacy = (
    <section>
      <h3 className="mb-1 text-lg font-semibold">Member&apos;s privacy choices</h3>
      <p className="mb-3 text-[15px] text-stone-600">Only the member can change these.</p>
      <dl className="divide-y divide-stone-200">
        {([
          ["Let approved marriage bureaus see this profile", original?.visibleToBureaus],
          ["Blur photos until a match", original?.blurPhotos],
          ["Hide contact details until a match", original?.hideContactInfo],
          ["Share the horoscope", original?.shareHoroscope],
        ] as const).map(([label, on]) => (
          <div key={label} className="flex justify-between gap-4 py-3">
            <dt>{label}</dt>
            <dd className="font-semibold">{on ? "Yes" : "No"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <Sheet title={original ? `${original.fullName}, ${original.profileCode}` : "Profile"} size="lg" onClose={onClose} dirty={dirty} footer={draft && (editing
      ? <div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="admin-profile" busy={busy}>Save profile</Button></div>
      : <div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => void decide("FLAGGED")}>Flag</Button><Button busy={busy} onClick={() => void decide("VERIFIED")}>Mark reviewed</Button></div>)}>
      {!draft || !original || !review ? (
        <div className="p-5">{error ? <ErrorState message={error} onRetry={load} /> : <div role="status" className="flex h-60 items-center justify-center"><Spinner className="h-6 w-6" /><span className="sr-only">Loading profile</span></div>}</div>
      ) : !editing ? (
        <>
          <div className="flex justify-end px-5 pt-3"><Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit details</Button></div>
          <FormError message={error} className="mx-5 mt-3" />
          <ProfileSummary review={review.review} horoscope={review.horoscope} birth={original} choices={original.isMember && privacy} />
        </>
      ) : (
        <div className="space-y-8 p-5">
          <ProfilePhotosManager name={original.fullName} tone={original.avatarTone} candidateId={id} />
          <form id="admin-profile" ref={form} noValidate onSubmit={save} className="space-y-8">
            <section className="rounded-2xl bg-stone-100 p-4">
              <h3 className="mb-3 text-lg font-semibold">Decision</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField label="Review" value={flags.verificationStatus} options={[{ value: "PENDING", label: "Waiting for review" }, { value: "VERIFIED", label: "Reviewed" }, { value: "FLAGGED", label: "Flagged" }]} onChange={(verificationStatus) => setFlags({ ...flags, verificationStatus })} />
                <SelectField label="Visibility" value={flags.profileStatus} options={[{ value: "ACTIVE", label: "Visible" }, { value: "HIDDEN", label: "Hidden" }, { value: "SUSPENDED", label: "Hide profile from members" }]} onChange={(profileStatus) => setFlags({ ...flags, profileStatus })} />
              </div>
            </section>
            {SECTION_KEYS.map((key) => (
              <section key={key}>
                <h3 className="mb-3 text-lg font-semibold">{sectionTitle(key, voice(draft, "staff"))}</h3>
                {key === "birth" ? (
                  <BirthDetails ref={birthBlock} mode="fields" voice="staff" profile={{ ...draft, gotra: original.gotra }} value={birth} stored={birthValueOf(original)} onChange={setBirth} />
                ) : (
                  <SectionFields section={key} voice="staff" byBureau={Boolean(original.managedByBureauId)} draft={draft} set={(patch) => setDraft((d) => d && { ...d, ...patch })} errors={tried ? { ...(refused ? { [refused]: error } : {}), ...check } : {}} />
                )}
              </section>
            ))}
            {original.isMember ? privacy : (
              <section className="divide-y divide-stone-200">
                <Switch label="Let approved marriage bureaus see this profile" checked={flags.visibleToBureaus} onChange={(visibleToBureaus) => setFlags({ ...flags, visibleToBureaus })} />
                <Switch label="Blur photos until a match" checked={flags.blurPhotos} onChange={(blurPhotos) => setFlags({ ...flags, blurPhotos })} />
                <Switch label="Hide contact details until a match" checked={flags.hideContactInfo} onChange={(hideContactInfo) => setFlags({ ...flags, hideContactInfo })} />
                <Switch label="Share the horoscope" checked={flags.shareHoroscope} onChange={(shareHoroscope) => setFlags({ ...flags, shareHoroscope })} />
              </section>
            )}
            <FormError message={(PROFILE_KEYS as string[]).includes(refused) ? "" : error} />
          </form>
        </div>
      )}
    </Sheet>
  );
}

const PROFILE_FOR = [["Self", "Myself"], ["Parent", "Parent"], ["Sibling", "Brother or sister"], ["Relative", "Relative"], ["Friend", "Friend"]].map(([value, label]) => ({ value, label }));

const NEW_ACCOUNT = { role: "USER", managedByLabel: "", accountName: "", fullName: "", email: "", phone: "", password: "", gender: "", dateOfBirth: "", city: "", state: "", religion: "", community: "", businessName: "", licenseNumber: "" };

function CreateAccount({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState(NEW_ACCOUNT);
  const [busy, setBusy] = useState(false);
  const { under, above, fail, clear } = useRefusal(["fullName", "email", "phone", "password", "managedByLabel", "accountName", "dateOfBirth"]);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  return (
    <Sheet title="Create an account" onClose={onClose} dirty={JSON.stringify(form) !== JSON.stringify(NEW_ACCOUNT)} footer={<div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="new-account" busy={busy}>Create account</Button></div>}>
      <form id="new-account" className="grid gap-4 p-5 sm:grid-cols-2" onChange={clear} onSubmit={async (e) => {
        e.preventDefault();
        const element = e.currentTarget;
        setBusy(true);
        clear();
        try {
          await request("/api/admin/users", { method: "POST", json: Object.fromEntries(Object.entries(form).filter(([k, v]) => v && (k !== "accountName" || (form.role === "USER" && form.managedByLabel !== "Self")))) });
          toast("Account created. Share the password with them securely.");
          onCreated();
          onClose();
        } catch (err) {
          fail(err, element);
          setBusy(false);
        }
      }}>
        <SelectField label="Type" value={form.role} options={Object.entries(ROLES).map(([value, label]) => ({ value, label }))} onChange={(role) => set({ role })} />
        <TextField label="Full name" error={under("fullName")} value={form.fullName} onChange={(fullName) => set({ fullName })} required minLength={2} maxLength={100} autoComplete="off" />
        <TextField label="Email" type="email" error={under("email")} value={form.email} onChange={(email) => set({ email })} required autoComplete="off" />
        <TextField label={form.role === "BUREAU" ? "Phone" : "Phone (optional)"} type="tel" error={under("phone")} value={form.phone} onChange={(phone) => set({ phone })} required={form.role === "BUREAU"} />
        <PasswordBox label="First password" error={under("password")} value={form.password} onChange={(password) => set({ password })} />
        {form.role === "USER" && (
          <>
            <SelectField label="Who is this profile for?" error={under("managedByLabel")} placeholder="Choose" required value={form.managedByLabel} options={PROFILE_FOR} onChange={(managedByLabel) => set({ managedByLabel })} />
            {form.managedByLabel && form.managedByLabel !== "Self" && <TextField label="Account holder's own name" error={under("accountName")} required minLength={2} maxLength={100} autoComplete="off" value={form.accountName} onChange={(accountName) => set({ accountName })} />}
            <SelectField label="Profile is for a" placeholder="Choose" required value={form.gender} options={[{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }]} onChange={(gender) => set({ gender })} />
            <TextField label="Date of birth" type="date" error={under("dateOfBirth")} required value={form.dateOfBirth} onChange={(dateOfBirth) => set({ dateOfBirth })} />
            <SelectField label="Religion" placeholder="Choose" required value={form.religion} options={RELIGIONS} onChange={(religion) => set({ religion })} />
            <SelectField label="Community" placeholder="Choose" required={communityRule(form.religion) === "required"} value={form.community} options={COMMUNITIES} onChange={(community) => set({ community })} />
          </>
        )}
        {form.role === "BUREAU" && (
          <>
            <TextField label="Bureau name" required value={form.businessName} onChange={(businessName) => set({ businessName })} minLength={2} maxLength={120} />
            <TextField label="Registration number (optional)" value={form.licenseNumber} onChange={(licenseNumber) => set({ licenseNumber })} maxLength={100} />
          </>
        )}
        {form.role !== "ADMIN" && (
          <>
            <SelectField label="City" placeholder="Choose" required value={form.city} options={CITIES} onChange={(city) => set({ city, state: CITY_STATE[city] ?? form.state })} />
            <TextField label="State" required value={form.state} onChange={(state) => set({ state })} maxLength={100} />
          </>
        )}
        <FormError message={above} className="sm:col-span-2" />
      </form>
    </Sheet>
  );
}

function EditAccount({ account, isSelf, onClose, onSaved }: { account: Account; isSelf: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ fullName: account.fullName, email: account.email, phone: account.phone ?? "", status: account.status });
  const [bureau, setBureau] = useState({ businessName: account.bureau?.businessName ?? "", licenseNumber: account.bureau?.licenseNumber ?? "", city: account.bureau?.city ?? "", state: account.bureau?.state ?? "", description: account.bureau?.description ?? "" });
  const [busy, setBusy] = useState(false);
  const { under, above, fail, clear } = useRefusal(["fullName", "email", "phone", "bureau.businessName", "bureau.licenseNumber", "bureau.city", "bureau.state"]);
  const [initial] = useState(() => JSON.stringify([form, bureau]));
  return (
    <Sheet title={`${ROLES[account.role]} account`} onClose={onClose} dirty={JSON.stringify([form, bureau]) !== initial} footer={<div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="edit-account" busy={busy}>Save account</Button></div>}>
      <form id="edit-account" className="grid gap-4 p-5 sm:grid-cols-2" onChange={clear} onSubmit={async (e) => {
        e.preventDefault();
        const element = e.currentTarget;
        setBusy(true);
        clear();
        try {
          // Name, email and phone also update the linked profile, so send only real changes.
          const changes: Record<string, unknown> = {};
          if (form.fullName !== account.fullName) changes.fullName = form.fullName;
          if (form.email !== account.email) changes.email = form.email;
          if (form.phone !== (account.phone ?? "")) changes.phone = form.phone || null;
          if (form.status !== account.status) changes.status = form.status;
          if (account.bureau) changes.bureau = { ...bureau, licenseNumber: bureau.licenseNumber || null, description: bureau.description || null };
          if (Object.keys(changes).length) {
            await request(`/api/admin/users/${account.id}`, { method: "PATCH", json: changes });
            toast("Account saved.");
            onSaved();
          }
          onClose();
        } catch (err) {
          fail(err, element);
          setBusy(false);
        }
      }}>
        <TextField label="Full name" error={under("fullName")} value={form.fullName} onChange={(fullName) => setForm({ ...form, fullName })} required minLength={2} maxLength={100} />
        <TextField label="Email" type="email" error={under("email")} value={form.email} onChange={(email) => setForm({ ...form, email })} required />
        <TextField label="Phone" type="tel" error={under("phone")} value={form.phone} onChange={(phone) => setForm({ ...form, phone })} maxLength={24} required={account.role === "BUREAU"} />
        {!isSelf && <SelectField label="Access" value={form.status} options={[{ value: "ACTIVE", label: "Active" }, { value: account.status === "BANNED" ? "BANNED" : "SUSPENDED", label: "Blocked from signing in" }]} onChange={(status) => setForm({ ...form, status })} hint={form.status !== "ACTIVE" ? "They're signed out everywhere and can't sign in." : undefined} />}
        {account.bureau && (
          <>
            <TextField label="Bureau name" error={under("bureau.businessName")} value={bureau.businessName} onChange={(businessName) => setBureau({ ...bureau, businessName })} required minLength={2} maxLength={120} />
            <TextField label="Registration number" error={under("bureau.licenseNumber")} value={bureau.licenseNumber} onChange={(licenseNumber) => setBureau({ ...bureau, licenseNumber })} maxLength={100} />
            <TextField label="City" error={under("bureau.city")} value={bureau.city} onChange={(city) => setBureau({ ...bureau, city })} required />
            <TextField label="State" error={under("bureau.state")} value={bureau.state} onChange={(state) => setBureau({ ...bureau, state })} required />
            <Field label="Description" className="sm:col-span-2">{(id) => <textarea id={id} rows={3} maxLength={2000} className="input" value={bureau.description} onChange={(e) => setBureau({ ...bureau, description: e.target.value })} />}</Field>
          </>
        )}
        <FormError message={above} className="sm:col-span-2" />
      </form>
    </Sheet>
  );
}

function ResetAccountPassword({ account, isSelf, onClose, onDone }: { account: ResetTarget; isSelf: boolean; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [called, setCalled] = useState(false);
  const member = account.role === "USER";
  const phone = profilePhone(account.candidate?.contactPhone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Set a new password" size="sm" onClose={onClose} dirty={password !== "" || called}>
      <form className="space-y-4 p-5" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await request(`/api/admin/users/${account.id}/password`, { method: "POST", json: { password, ...(member ? { confirmedByCall: called } : {}) } });
          if (isSelf) window.location.assign("/login");
          toast("Password changed. They're signed out everywhere.");
          onDone?.();
          onClose();
        } catch (err) {
          setError(messageOf(err));
          setBusy(false);
        }
      }}>
        <p className="text-stone-700">For {account.email}. Confirm who you&apos;re talking to first, then share the password securely.</p>
        <PasswordBox label="New password" value={password} onChange={setPassword} />
        {member && (phone ? (
          <>
            <p>Call this number: <a className="link" href={`tel:${phone}`}>{formatPhone(phone)}</a></p>
            <label className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" className="h-5 w-5 accent-primary" checked={called} onChange={(e) => setCalled(e.target.checked)} />
              <span>Confirmed by a call to the number on the profile</span>
            </label>
          </>
        ) : (
          <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">No phone on profile. Do not reset on these details alone.</p>
        ))}
        <FormError message={error} />
        <Button type="submit" busy={busy} className="w-full" disabled={member && (!phone || !called)}>Set a new password</Button>
      </form>
    </Sheet>
  );
}

function Accounts({ adminId, onChanged, onOpenProfile }: { adminId: string; onChanged: () => void; onOpenProfile: (id: string) => void }) {
  const [users, setUsers] = useState<Account[] | null>(null);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0 });
  const [view, setView] = useState({ page: 1, q: "", role: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ kind: "create" } | { kind: "edit" | "password"; account: Account } | null>(null);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const id = ++latest.current;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(view.page), q: view.q, ...(view.role ? { role: view.role } : {}) });
      const data = await request<{ users: Account[]; pagination: typeof pagination }>(`/api/admin/users?${params}`);
      if (id !== latest.current) return;
      setUsers(data.users);
      setPagination(data.pagination);
    } catch (err) {
      if (id === latest.current) setError(messageOf(err));
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }, [view]);
  useEffect(() => {
    void load();
  }, [load]);
  const changed = () => {
    void load();
    onChanged();
  };
  return (
    <>
      <PageTitle title="Accounts" action={<Button onClick={() => setDialog({ kind: "create" })}><Plus className="h-4 w-4" aria-hidden="true" /> Create account</Button>} />
      <SearchBar label="Name, email or phone" onSearch={(q) => setView((v) => ({ ...v, q, page: 1 }))}>
        <Filter label="Account type" value={view.role} options={[{ value: "", label: "All types" }, ...Object.entries(ROLES).map(([value, label]) => ({ value, label: `${label}s` }))]} onChange={(role) => setView((v) => ({ ...v, role, page: 1 }))} />
      </SearchBar>
      {error ? <ErrorState message={error} onRetry={load} /> : !users ? <div role="status" aria-label="Loading accounts" className="card h-72 animate-pulse bg-stone-200/60" /> : users.length === 0 ? <EmptyState title="No accounts found" /> : (
        <ul className={`card divide-y divide-stone-200 ${busy ? "opacity-60" : ""}`}>
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
              <div className="min-w-[220px] flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">{u.fullName} {u.status !== "ACTIVE" && <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${BAD}`}>Blocked from signing in</span>}</p>
                <p className="break-all text-[15px] text-stone-600">{u.email}{u.phone && `, ${u.phone}`}</p>
                <p className="text-sm text-stone-500">{ROLES[u.role]}{u.candidate && `, ${u.candidate.profileCode}`}{u.bureau && `, ${u.bureau.businessName}`}, joined {new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              <div className="flex gap-1.5">
                {u.candidate && <Button variant="secondary" onClick={() => onOpenProfile(u.candidate!.id)}>Profile</Button>}
                <Button variant="secondary" onClick={() => setDialog({ kind: "edit", account: u })}><Pencil className="h-4 w-4" aria-hidden="true" /> Account</Button>
                <button type="button" className="icon-btn" aria-label={`Set a new password for ${u.fullName}`} title="Set a new password" onClick={() => setDialog({ kind: "password", account: u })}><KeyRound className="h-5 w-5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={pagination.page} total={pagination.total} size={pagination.pageSize} busy={busy} onPage={(page) => setView((v) => ({ ...v, page }))} />
      {dialog?.kind === "create" && <CreateAccount onClose={() => setDialog(null)} onCreated={changed} />}
      {dialog?.kind === "edit" && <EditAccount account={dialog.account} isSelf={dialog.account.id === adminId} onClose={() => setDialog(null)} onSaved={changed} />}
      {dialog?.kind === "password" && <ResetAccountPassword account={dialog.account} isSelf={dialog.account.id === adminId} onClose={() => setDialog(null)} />}
    </>
  );
}

function Workspace({ adminId, userName, email }: { adminId: string; userName: string; email: string }) {
  const toast = useToast();
  const [tab, go] = useTab(TABS, "overview");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pages, setPages] = useState<Record<ListKey, number>>({ bureaus: 1, candidates: 1, reports: 1, audit: 1 });
  const [view, setView] = useState({ bureausStatus: "", candidatesStatus: "PENDING", candidatesQ: "", reportsStatus: "OPEN" });
  const [busy, setBusy] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ id: string; reason: string; name: string } | null>(null);
  const [reset, setReset] = useState<{ account: ResetTarget; done: () => void } | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(pages).map(([k, v]) => [`${k}Page`, String(v)])), ...view });
      const next = await request<Overview>(`/api/admin/overview?${params}`);
      if (id === latest.current) setData(next);
    } catch (err) {
      if (id === latest.current) setError(messageOf(err));
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [pages, view]);
  useEffect(() => {
    void load();
  }, [load]);

  const filter = (list: ListKey, change: Partial<typeof view>) => {
    setPages((p) => ({ ...p, [list]: 1 }));
    setView((v) => ({ ...v, ...change }));
  };
  async function patch(url: string, json: Record<string, string>, done: string) {
    if (busy) return;
    setBusy(url + Object.values(json)[0]);
    try {
      await request(url, { method: "PATCH", json });
      toast(done);
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }
  const pager = (list: ListKey) => data && <Pager {...data.pagination[list]} size={data.pagination.pageSize} busy={loading} onPage={(page) => setPages((p) => ({ ...p, [list]: page }))} />;

  const k = data?.kpis;
  const nav = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "reports", label: "Reports", icon: Flag, badge: k?.openReports },
    { key: "profiles", label: "Profiles", icon: Users, badge: k?.pendingProfiles },
    { key: "bureaus", label: "Bureaus", icon: Building2, badge: k?.pendingBureaus },
    { key: "accounts", label: "Accounts", icon: UserRound },
    { key: "requests", label: "Requests", icon: Inbox, badge: k?.openRequests },
  ] as const;
  const list = `card divide-y divide-stone-200 ${loading ? "opacity-60" : ""}`;
  const row = "flex flex-wrap items-center gap-x-4 gap-y-3 p-4";

  return (
    <AppShell<(typeof TABS)[number]> nav={nav} active={tab} onNavigate={go} userName={userName} context="Administrator" email={email} headerAction={<SignOutButton email={email} />}>
      {error && data && <p role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error} <Button variant="secondary" onClick={load}>Try again</Button></p>}
      {tab === "accounts" ? (
        <Accounts adminId={adminId} onChanged={load} onOpenProfile={setProfileId} />
      ) : tab === "requests" ? (
        <Requests onChanged={load} onReset={(account, done) => setReset({ account, done })} />
      ) : !data || !k ? (
        error ? <ErrorState message={error} onRetry={load} /> : <div role="status" aria-label="Loading" className="card h-80 animate-pulse bg-stone-200/60" />
      ) : tab === "overview" ? (
        <>
          <PageTitle title="Overview" />
          <dl className="card grid grid-cols-2 gap-px overflow-hidden bg-stone-200 lg:grid-cols-4">
            {([["Profiles", k.totalCandidates, `${k.totalUsers} member accounts`], ["Bureaus", k.totalBureaus, `${k.pendingBureaus} waiting for review`], ["Interests", k.totalInterests, "sent so far"], ["Matches", k.mutualMatches, "both sides accepted"]] as const).map(([label, value, note]) => (
              <div key={label} className="bg-surface p-5"><dt className="text-sm text-stone-600">{label}</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{value.toLocaleString("en-IN")}</dd><dd className="text-sm text-stone-500">{note}</dd></div>
            ))}
          </dl>
          <section className="mt-6">
            <h2 className="mb-3 text-lg font-semibold">Needs your attention</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {([["reports", k.openReports, "Open reports"], ["profiles", k.pendingProfiles, "Profiles to review"], ["bureaus", k.pendingBureaus, "Bureaus to review"]] as const).map(([key, count, label]) => (
                <button key={key} type="button" onClick={() => { if (key === "bureaus") filter("bureaus", { bureausStatus: "PENDING" }); go(key); }} className="card flex items-center justify-between p-4 text-left hover:shadow-lift">
                  <span>{label}</span><span className="flex items-center gap-2"><strong className="text-xl tabular-nums">{count}</strong><ChevronRight className="h-5 w-5 text-stone-500" aria-hidden="true" /></span>
                </button>
              ))}
            </div>
          </section>
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-semibold">Activity log</h2>
            {data.auditLogs.length === 0 ? <p className="text-stone-600">Nothing recorded yet.</p> : (
              <ul className={list}>
                {data.auditLogs.map((log) => <li key={log.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 text-[15px]"><span className="min-w-0 flex-1 basis-72 whitespace-pre-line break-words">{log.summary}</span><span className="text-sm text-stone-500">{log.actor?.fullName ?? ROLES[log.actorRole] ?? log.actorRole}, {when(log.createdAt)}</span></li>)}
              </ul>
            )}
            {pager("audit")}
          </section>
          <div className="mt-8 max-w-2xl"><AccountSettings email={email} role="ADMIN" /></div>
        </>
      ) : tab === "reports" ? (
        <>
          <PageTitle title="Reports" action={<Filter label="Report status" value={view.reportsStatus} options={[{ value: "OPEN", label: "Open" }, { value: "RESOLVED", label: "Resolved" }, { value: "DISMISSED", label: "Dismissed" }, { value: "", label: "All reports" }]} onChange={(reportsStatus) => filter("reports", { reportsStatus })} />} />
          {data.reports.length === 0 ? <EmptyState title={view.reportsStatus === "OPEN" ? "No open reports" : "No reports here"} /> : (
            <ul className={list}>
              {data.reports.map((r) => (
                <li key={r.id} className={row}>
                  <div className="min-w-[240px] flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{r.reason} <Status value={r.status} /></p>
                    {r.details && <p className="mt-1 whitespace-pre-line text-[15px] text-stone-700">{r.details}</p>}
                    <p className="mt-1 text-sm text-stone-500">About {r.reportedCandidate.fullName} ({r.reportedCandidate.profileCode}), from {r.reporter.fullName}, {when(r.createdAt)}</p>
                    {r.evidence && (
                      <details className="mt-2 text-sm text-stone-700">
                        <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold">Messages sent with the report: {readEvidence(r.evidence).length}</summary>
                        <ul className="space-y-1">{readEvidence(r.evidence).map((m, i) => <li key={i} className="whitespace-pre-wrap break-words"><strong>{m.from === "reporter" ? r.reporter.fullName : r.reportedCandidate.fullName}</strong>, {when(m.at)}: {m.body}</li>)}</ul>
                      </details>
                    )}
                    {r.status !== "OPEN" && r.resolutionNote && <p className="mt-1 text-sm text-stone-600">Note: {r.resolutionNote}</p>}
                    {r.earlier.length > 0 && (
                      <div className="mt-2 text-sm text-stone-600">
                        <p className="font-semibold">Earlier reports about this profile: {r.earlier.length}</p>
                        <ul>{r.earlier.map((e) => <li key={e.id}>{e.reason}, {STATUS[e.status]?.[0] ?? e.status}, {when(e.createdAt)}{e.resolutionNote ? `. ${e.resolutionNote}` : ""}</li>)}</ul>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setProfileId(r.reportedCandidate.id)}>Open profile</Button>
                    {r.status === "OPEN" && <Button onClick={() => setDeciding({ id: r.id, reason: r.reason, name: `${r.reportedCandidate.fullName} (${r.reportedCandidate.profileCode})` })}>Decide</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pager("reports")}
        </>
      ) : tab === "profiles" ? (
        <>
          <PageTitle title="Profiles">Open a profile to check its photos and details before marking it reviewed.</PageTitle>
          <SearchBar label="Name, profile ID or city" onSearch={(candidatesQ) => { if (candidatesQ !== view.candidatesQ) filter("candidates", { candidatesQ }); }}>
            <Filter label="Review status" value={view.candidatesStatus} options={[{ value: "PENDING", label: "Waiting for review" }, { value: "FLAGGED", label: "Flagged" }, { value: "SUSPENDED", label: "Suspended" }, { value: "VERIFIED", label: "Reviewed" }, { value: "", label: "All profiles" }]} onChange={(candidatesStatus) => filter("candidates", { candidatesStatus })} />
          </SearchBar>
          {data.candidates.length === 0 ? <EmptyState title={view.candidatesStatus === "PENDING" && !view.candidatesQ ? "Every profile is reviewed" : "No profiles found"} /> : (
            <ul className={list}>
              {data.candidates.map((c) => (
                <li key={c.id} className={row}>
                  <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full"><Photo photo={c.photos[0]} name={c.fullName} tone={c.avatarTone} alt="" /></span>
                  <div className="min-w-[200px] flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{c.fullName}, {c.age} <Status value={c.verificationStatus} /> {c.profileStatus !== "ACTIVE" && <Status value={c.profileStatus} />}</p>
                    <p className="text-[15px] text-stone-600">{[c.profileCode, c.gender === "Female" ? "Bride" : "Groom", c.city, c.religion, c.community].filter(Boolean).join(", ")}</p>
                    <p className="text-sm text-stone-500">{c.managedByBureau ? `Client of ${c.managedByBureau.businessName}` : `Created by ${c.managedByLabel.toLowerCase()}`}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => setProfileId(c.id)}>{c.verificationStatus === "PENDING" ? "Review" : "Open"}</Button>
                    {c.profileStatus === "SUSPENDED"
                      ? <Button variant="secondary" disabled={busy !== null} onClick={() => patch(`/api/admin/candidates/${c.id}`, { profileStatus: "ACTIVE" }, "Profile restored.")}>Restore</Button>
                      : <Button variant="secondary" disabled={busy !== null} onClick={() => patch(`/api/admin/candidates/${c.id}`, { profileStatus: "SUSPENDED" }, "Profile hidden from members.")}>Hide profile from members</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pager("candidates")}
        </>
      ) : (
        <>
          <PageTitle title="Bureaus" action={<Filter label="Bureau status" value={view.bureausStatus} options={[{ value: "", label: "All bureaus" }, { value: "PENDING", label: "Waiting for review" }, { value: "APPROVED", label: "Approved" }, { value: "REJECTED", label: "Rejected" }]} onChange={(bureausStatus) => filter("bureaus", { bureausStatus })} />}>An approved bureau can see every member who allows introductions. Check who they are first. Reject or Remove access closes the directory to that bureau and hides its clients from members.</PageTitle>
          {data.bureaus.length === 0 ? <EmptyState title="No bureaus here" /> : (
            <ul className={list}>
              {data.bureaus.map((b) => (
                <li key={b.id} className={row}>
                  <div className="min-w-[240px] flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{b.businessName} <Status value={b.approvalStatus} /></p>
                    <p className="break-words text-[15px] text-stone-600">{b.user.fullName}, {b.user.email}, {b.contactPhone}</p>
                    <p className="text-sm text-stone-500">{b.city}, {b.state}. {b.licenseNumber ? `Registration ${b.licenseNumber}` : "No registration number"}. {b._count.clients} clients, {b._count.interestsSent} introductions.</p>
                    {b.description && <p className="mt-1 max-w-2xl text-[15px] text-stone-700">{b.description}</p>}
                  </div>
                  <div className="flex gap-2">
                    {b.approvalStatus !== "REJECTED" && <Button variant="secondary" disabled={busy !== null} onClick={() => patch(`/api/admin/bureaus/${b.id}`, { approvalStatus: "REJECTED" }, `${b.businessName} rejected.`)}>{b.approvalStatus === "APPROVED" ? "Remove access" : "Reject"}</Button>}
                    {b.approvalStatus !== "APPROVED" && <Button disabled={busy !== null} onClick={() => patch(`/api/admin/bureaus/${b.id}`, { approvalStatus: "APPROVED" }, `${b.businessName} approved.`)}>Approve</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pager("bureaus")}
        </>
      )}
      {reset && <ResetAccountPassword account={reset.account} isSelf={false} onClose={() => setReset(null)} onDone={reset.done} />}
      {profileId && <ProfileEditor key={profileId} id={profileId} onClose={() => setProfileId(null)} onSaved={load} onNext={setProfileId} />}
      {deciding && <DecideReport report={deciding} onClose={() => setDeciding(null)} onDone={load} />}
    </AppShell>
  );
}

export function AdminApp(props: { adminId: string; userName: string; email: string }) {
  return <ToastProvider><Workspace {...props} /></ToastProvider>;
}
