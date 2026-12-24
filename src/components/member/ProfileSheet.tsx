"use client";

import { Ban, Bookmark, Building2, Check, ClipboardCheck, FileText, Flag, Heart, HeartCrack, Mail, MessageCircle, Minus, Phone, X } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CREATED_BY_LABEL } from "@/lib/constants";
import { safeJsonArray } from "@/lib/matching";
import { formatPhone } from "@/lib/phone";
import { factRows, gunaPrompt } from "@/lib/profile-tiers";
import { firstName } from "@/lib/voice";
import { BiodataModal } from "../BiodataModal";
import { Photo, PhotoCarousel } from "../PhotoGallery";
import { Button, Field, FormError, Sheet, useToast, type SheetHandle } from "../ui";
import { stored } from "./Checklist";
import { ContactActions } from "./ContactActions";
import type { Candidate, MyProfile } from "./types";

/** The member who is looking. Only the member workspace provides it, so bureaus see no prompt. */
export const ViewerContext = createContext<{ profile: MyProfile; openBirth: () => void } | null>(null);

export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-4 sm:gap-x-5 gap-y-2.5 text-[15px]">
      {rows.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-stone-500">{label}</dt>
          <dd className="break-words font-medium text-stone-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const REASONS = ["Fake or misleading profile", "Inappropriate photos or messages", "Asking for money", "Already married", "Under legal marriage age", "Something else"];

export function ReportSheet({ person, onClose, onBlocked, canBlock = true, fromChat = false }: { person: { id: string; fullName: string }; onClose: () => void; onBlocked: () => void; /** A bureau reports but has no one to block. */ canBlock?: boolean; /** Offers to send the recent messages with the report. */ fromChat?: boolean }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(canBlock);
  const [includeMessages, setIncludeMessages] = useState(fromChat);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("/api/reports", { method: "POST", json: { reportedCandidateId: person.id, reason, details: details.trim() || undefined, includeMessages: includeMessages || undefined } });
      if (block) await request("/api/blocks", { method: "POST", json: { candidateId: person.id } });
      toast("Report sent. We may suspend the profile while we check.");
      onClose();
      if (block) onBlocked();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <Sheet title={`Report ${person.fullName}`} size="sm" onClose={onClose} dirty={details.trim() !== ""}>
      <form onSubmit={submit} className="space-y-4 p-5">
        <p className="text-sm text-stone-600">They won&apos;t be told who reported them. We read every report. If you have lost money call 1930, and in an emergency call 112.</p>
        <fieldset className="space-y-1">
          <legend className="label">What&apos;s wrong?</legend>
          {REASONS.map((r) => (
            <label key={r} className="flex min-h-[44px] items-center gap-3 text-[15px]">
              <input type="radio" name="reason" required value={r} checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 accent-primary" /> {r}
            </label>
          ))}
        </fieldset>
        <Field label="Details (optional)">
          {(id) => <textarea id={id} rows={3} maxLength={1000} className="input" value={details} onChange={(e) => setDetails(e.target.value)} />}
        </Field>
        {fromChat && (
          <label className="flex min-h-[44px] items-center gap-3 text-[15px]">
            <input type="checkbox" checked={includeMessages} onChange={(e) => setIncludeMessages(e.target.checked)} className="h-4 w-4 shrink-0 accent-primary" /> Include the last 20 messages so our team can see what happened
          </label>
        )}
        {canBlock && (
          <label className="flex min-h-[44px] items-center gap-3 text-[15px]">
            <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} className="h-4 w-4 accent-primary" /> Also block this person
          </label>
        )}
        <FormError message={error} />
        <Button type="submit" variant="danger" busy={busy} className="w-full">Send report</Button>
      </form>
    </Sheet>
  );
}

export function BlockSheet({ person, onClose, onBlocked }: { person: { id: string; fullName: string }; onClose: () => void; onBlocked: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await request("/api/blocks", { method: "POST", json: { candidateId: person.id } });
      toast(`${person.fullName} is blocked.`);
      onClose();
      onBlocked();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <Sheet title={`Block ${person.fullName}?`} size="sm" onClose={onClose}>
      <div className="space-y-5 p-5">
        <p className="text-stone-700">You won&apos;t see each other anywhere on Sutra, and any match or chat between you ends. They aren&apos;t notified. You can unblock them in You, under Settings.</p>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" busy={busy} onClick={confirm}>Block</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** Where "Contact Sutra" goes. */
export const CONTACT_HREF = "/contact";

/** Accepting outside the Received list: what is shared is said before it happens. */
export function AcceptSheet({ name, bureau, onClose, onAccept }: { name: string; bureau?: string | null; onClose: () => void; onAccept: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const first = firstName(name);
  return (
    <Sheet ref={sheet} title={`Accept ${first}'s interest?`} size="sm" onClose={onClose}>
      <div className="space-y-5 p-5">
        <p className="text-stone-700">
          {bureau
            ? `You will match straight away. ${bureau}, who represent ${first}, will see your phone and email, and you will see theirs.`
            : "You will match straight away. Chat opens and you both see each other's phone, email, date of birth and clear photos."}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => sheet.current?.close()}>Not now</Button>
          <Button onClick={() => sheet.current?.close(onAccept)}>Accept</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** The one question before a match ends, from the chat, the Accepted card or a profile. */
export function EndMatchSheet({ name, interestId, iSentInterest, onClose, onEnded }: { name: string; interestId: string; iSentInterest: boolean; onClose: () => void; onEnded: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const sheet = useRef<SheetHandle>(null);
  async function end() {
    setBusy(true);
    try {
      await request("/api/interests", { method: "PATCH", json: { id: interestId, status: iSentInterest ? "WITHDRAWN" : "DECLINED", from: "ACCEPTED" } });
      toast(`Your match with ${name} has ended.`);
      sheet.current?.close(onEnded);
    } catch (err) {
      toast.error(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <Sheet ref={sheet} title="End this match?" size="sm" onClose={onClose}>
      <div className="space-y-5 p-5">
        <p className="text-stone-700">The chat closes for both of you and {name} no longer sees your contact details in Sutra.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => sheet.current?.close()}>Keep match</Button>
          <Button variant="danger" busy={busy} onClick={end}>End match</Button>
        </div>
      </div>
    </Sheet>
  );
}

export interface ProfileActions {
  busy: string | null;
  /** Why this member cannot send or accept interests right now. */
  blocked?: string;
  /** The daily limit on new interests is used up. */
  limited?: boolean;
  /** Declines an interest received from this person. */
  onDecline?: (c: Candidate) => void;
  /** After "End this match" on the profile. */
  onEnded?: (c: Candidate) => void;
  onInterest: (c: Candidate) => void;
  onWithdraw: (c: Candidate) => void;
  onPass: (c: Candidate) => void;
  onSave: (c: Candidate) => void;
  onMessage: (id: string) => void;
  onRemoved: (id: string) => void;
}

export function InterestButton({ c, actions, className = "" }: { c: Candidate; actions: ProfileActions; className?: string }) {
  const busy = actions.busy === `interest:${c.id}`;
  const status = c.interest?.status;
  if (status === "ACCEPTED") {
    return c.managedByBureau ? (
      <span className={`inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 ${className}`}>Matched</span>
    ) : (
      <Button className={className} onClick={() => actions.onMessage(c.id)}><MessageCircle className="h-4 w-4" aria-hidden="true" /> Message</Button>
    );
  }
  if (status === "PENDING" && c.interest?.direction === "sent") {
    return <Button variant="secondary" busy={busy} className={className} onClick={() => actions.onWithdraw(c)}>Withdraw interest</Button>;
  }
  if (status === "DECLINED" && c.interest?.direction === "sent") {
    return <span className={`inline-flex min-h-[44px] items-center justify-center rounded-xl bg-stone-100 px-4 text-sm font-medium text-stone-600 ${className}`}>Not a match</span>;
  }
  const received = c.interest?.direction === "received" && status === "PENDING";
  return (
    <Button busy={busy} disabled={actions.busy !== null || Boolean(actions.blocked) || (!received && actions.limited)} title={actions.blocked} className={className} onClick={() => actions.onInterest(c)}>
      {!busy && <Heart className="h-4 w-4" aria-hidden="true" />} {received ? "Accept" : "Send interest"}
    </Button>
  );
}

/** First run's check step: where each part of the preview is corrected. */
export interface ProfileEdits {
  /** The Basics sheet: name, bride or groom, date of birth, who it is for, own name. */
  name: () => void;
  step: (step: "background" | "birth" | "basics" | "work" | "photo") => void;
  about: (withDraft: boolean) => void;
  email: () => void;
  /** The sign-in email, when the profile has no contact email. */
  signInEmail: string;
}

function EditLink({ what, onClick, children = "Change" }: { what?: string; onClick: () => void; children?: string }) {
  return (
    <button type="button" className="link min-h-[44px] min-w-[44px] shrink-0" aria-label={what ? `${children}: ${what}` : undefined} onClick={onClick}>
      {children}
    </button>
  );
}

/** The badge says what was checked, and what was not, when pressed. */
function ReviewedPill() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
        <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Reviewed by Sutra
      </button>
      {open && (
        <Sheet title="Reviewed by Sutra" size="sm" onClose={() => setOpen(false)}>
          <div className="space-y-4 p-5">
            <p className="text-stone-700">Our team has read this profile and looked at its photos. We have not checked identity documents, income or marital status, so please make your own enquiries.</p>
            <Link href="/safety" className="link inline-flex min-h-[44px] items-center">Safety advice</Link>
          </div>
        </Sheet>
      )}
    </>
  );
}

/**
 * Photos and every section of a profile, as one reader sees it. The full profile and the member's
 * preview of their own both draw it, so the preview cannot differ from what others get.
 */
export function ProfileBody({
  c,
  matched,
  locked,
  bureauName,
  children,
  edit,
}: {
  edit?: ProfileEdits;
  c: Candidate;
  /** Both have accepted: what arrives after a match is no longer promised. */
  matched: boolean;
  /** Show the blurred copies. */
  locked: boolean;
  bureauName?: string;
  /** The actions under the last section. */
  children?: React.ReactNode;
}) {
  const hobbies = safeJsonArray(c.hobbies);
  const about = c.about.trim();
  // Facts with no answer, and "Prefer not to say", are left out, and so is a group with nothing in it.
  let facts = factRows(c);
  if (edit) {
    // Diet is asked with the basics, so it is shown and corrected with them.
    const diet = facts.find((group) => group.key === "lifestyle")?.rows.filter((row) => row.key === "diet") ?? [];
    facts = facts
      .map((group) =>
        group.key === "basics" ? { ...group, rows: [...group.rows, ...diet] }
          : group.key === "lifestyle" ? { ...group, rows: group.rows.filter((row) => row.key !== "diet") }
            : group)
      .filter((group) => group.rows.length > 0);
  }
  const stepOf = { basics: "basics", religion: "background", work: "work" } as const;
  const horoscope = facts.find((group) => group.key === "horoscope");
  const createdBy = CREATED_BY_LABEL[c.managedByLabel];
  const met = c.criteria.filter((x) => x.met).length;
  const heading = "mb-3 text-lg font-semibold";
  return (
    <div className={edit || c.photos?.length ? "sm:grid sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : ""}>
      {edit ? (
        <div>
          <PhotoCarousel photos={c.photos} name={c.fullName} tone={c.avatarTone} locked={locked} className="aspect-[4/5] max-h-[45dvh] w-full sm:max-h-none" />
          <div className="px-5 pt-2 sm:px-4">
            <Button variant="secondary" onClick={() => edit.step("photo")}>{c.photos?.length ? "Change photo" : "Add a photo"}</Button>
            {Boolean(c.photos?.length) && (
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-stone-600">
                {c.blurPhotos ? "Photos: blurred until a match." : "Photos: all members see them."}
                <EditLink what="who can see the photos" onClick={() => edit.step("photo")} />
              </p>
            )}
          </div>
        </div>
      ) : c.photos?.length ? (
        <PhotoCarousel photos={c.photos} name={c.fullName} tone={c.avatarTone} locked={locked} className="aspect-[4/5] max-h-[50dvh] w-full sm:sticky sm:top-0 sm:max-h-none" />
      ) : null}
      <div className="space-y-7 p-5 sm:p-6">
        <div>
          <div className="flex items-start justify-between gap-3">
            {!edit && !c.photos?.length && <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full"><Photo name={c.fullName} tone={c.avatarTone} alt="" /></span>}
            <h3 className="min-w-0 flex-1 self-center break-words font-serif text-3xl leading-tight">{c.fullName}, {c.age}</h3>
            {edit && <EditLink what="name and date of birth" onClick={edit.name} />}
          </div>
          {!edit && c.profileCode && <p className="mt-1 text-sm text-stone-500">{c.profileCode}</p>}
          {edit && <p className="mt-1 text-stone-600">{c.gender === "Female" ? "Bride" : "Groom"}</p>}
          {(c.profession || c.city) && <p className="mt-1 text-stone-600">{[c.profession, c.city].filter(Boolean).join(", ")}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {c.verificationStatus === "VERIFIED" && <ReviewedPill />}
            {c.verificationStatus === "PENDING" && <span className="rounded-full bg-stone-100 px-3 py-1 text-stone-700">New profile, not yet reviewed</span>}
            {c.managedByBureau ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-800"><Building2 className="h-4 w-4" aria-hidden="true" /> Represented by {c.managedByBureau.businessName}</span>
            ) : (
              createdBy && <span className="rounded-full bg-stone-100 px-3 py-1 text-stone-700">{createdBy}</span>
            )}
          </div>
        </div>

        {edit && matched && (
          <section className="rounded-2xl bg-emerald-50 p-4 text-[15px]">
            <h4 className="font-semibold text-emerald-800">Contact details</h4>
            <p className="flex flex-wrap items-center gap-x-2">
              <Phone className="h-4 w-4" aria-hidden="true" />
              {c.contactPhone ? <span className="font-medium">{formatPhone(c.contactPhone)}</span> : <>No phone added. <EditLink onClick={() => edit.step("photo")}>Add one</EditLink></>}
            </p>
            <p className="flex flex-wrap items-center gap-x-2">
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-all font-medium">{c.contactEmail || edit.signInEmail}.</span>
              <EditLink what="email" onClick={edit.email} />
            </p>
            {c.managedByLabel !== "Self" && (c.contactPerson
              ? <p className="font-medium">Contact: {c.contactPerson.name} ({c.contactPerson.relation})</p>
              : <p className="flex flex-wrap items-center gap-x-2">Contact person: not added. <EditLink onClick={edit.name}>Add your own name</EditLink></p>)}
          </section>
        )}
        {!edit && c.contactUnlocked && (c.contactPhone || c.contactEmail || c.contactPerson) && (
          <section className="rounded-2xl bg-emerald-50 p-4">
            <h4 className="mb-2 font-semibold text-emerald-800">Contact details</h4>
            <ContactActions phone={c.contactPhone} email={c.contactEmail} person={c.contactPerson} />
          </section>
        )}

        {c.criteria.length > 1 && (
          <section>
            <h4 className={heading}>{bureauName ? `Fits ${met} of ${c.criteria.length} points in this brief` : `Fits ${met} of your ${c.criteria.length} preferences`}</h4>
            <ul className="grid gap-x-5 gap-y-2 text-[15px] sm:grid-cols-2">
              {c.criteria.map((x) => (
                <li key={x.key} className="flex items-start gap-2">
                  {x.met ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> : <Minus className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />}
                  <span className="sr-only">{x.met ? "Fits" : "Differs"}</span>
                  <span className={x.met ? "" : "text-stone-500"}>{x.label}: {x.value}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {edit && (
          <section>
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-lg font-semibold">About</h4>
              {about && <EditLink what="About" onClick={() => edit.about(false)} />}
            </div>
            {about ? (
              <p className="whitespace-pre-line leading-relaxed text-stone-700">{c.about}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-stone-600">A few lines help families decide.</p>
                <Button variant="secondary" onClick={() => edit.about(true)}>Start with a draft</Button>
              </div>
            )}
          </section>
        )}
        {!edit && (about || hobbies.length > 0) && (
          <section>
            {/* With no about text there is nothing for an "About" heading to introduce. */}
            <h4 className={heading}>{about ? "About" : "Interests"}</h4>
            {about && <p className="whitespace-pre-line leading-relaxed text-stone-700">{c.about}</p>}
            {hobbies.length > 0 && (
              <ul className={`flex flex-wrap gap-2 ${about ? "mt-3" : ""}`}>
                {hobbies.map((h) => <li key={h} className="rounded-full border border-stone-300 px-3 py-1 text-sm text-stone-700">{h}</li>)}
              </ul>
            )}
          </section>
        )}
        {facts.filter((group) => group.key !== "horoscope").map((group) => (
          <section key={group.key}>
            {edit && group.key in stepOf ? (
              <div className="mb-1 flex items-center justify-between gap-3">
                <h4 className="text-lg font-semibold">{group.title}</h4>
                <EditLink what={group.title} onClick={() => edit.step(stepOf[group.key as keyof typeof stepOf])} />
              </div>
            ) : (
              <h4 className={heading}>{group.title}</h4>
            )}
            <Facts rows={group.rows.map((row): [string, React.ReactNode] => [row.label, row.value])} />
          </section>
        ))}
        {edit && (
          <section>
            <div className="mb-1 flex items-center justify-between gap-3">
              <h4 className="text-lg font-semibold">Horoscope</h4>
              <EditLink what="Horoscope" onClick={() => edit.step("birth")} />
            </div>
            {horoscope ? <Facts rows={horoscope.rows.map((row): [string, React.ReactNode] => [row.label, row.value])} /> : <p className="text-stone-600">Not shared.</p>}
          </section>
        )}
        {!edit && horoscope && (
          <section>
            <h4 className={heading}>{horoscope.title}</h4>
            <Facts rows={horoscope.rows.map((row): [string, React.ReactNode] => [row.label, row.value])} />
            {!horoscope.rows.some((row) => row.key === "birthTime" || row.key === "birthPlace") && !matched && <p className="mt-2 text-sm text-stone-500">Birth time and place, if added, are shared after you both say yes.</p>}
          </section>
        )}
        {c.guna && (
          <section>
            <h4 className={heading}>Guna milan</h4>
            <table className="w-full text-[15px]">
              <caption className="sr-only">Ashtakoot guna milan between you and {c.fullName}</caption>
              <thead>
                <tr className="text-left text-sm text-stone-500">
                  <th scope="col" className="pb-2 font-medium">Koota</th>
                  <th scope="col" className="pb-2 text-right font-medium">Score</th>
                  <th scope="col" className="pb-2 text-right font-medium">Out of</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {c.guna.kootas.map((k) => (
                  <tr key={k.key}>
                    <th scope="row" className="py-2 text-left font-normal text-stone-700">{k.label}</th>
                    <td className="py-2 text-right font-medium tabular-nums text-stone-900">{k.score}</td>
                    <td className="py-2 text-right tabular-nums text-stone-500">{k.max}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-stone-300">
                  <th scope="row" className="pt-3 text-left font-semibold text-stone-900">Total</th>
                  <td className="pt-3 text-right text-lg font-semibold tabular-nums text-brand-700">{c.guna.total}</td>
                  <td className="pt-3 text-right font-medium tabular-nums text-stone-500">{c.guna.max}</td>
                </tr>
              </tfoot>
            </table>
            <p className="mt-2 text-sm text-stone-500">A total of 18 or more is traditionally considered compatible.</p>
          </section>
        )}
        {children}
      </div>
    </div>
  );
}

/** Why there is no guna milan on a profile that shares its horoscope, and what would bring one. */
function GunaPrompt({ profile, c, open }: { profile: MyProfile; c: Candidate; open: () => void }) {
  const kind = c.guna ? null : gunaPrompt(profile, c);
  const key = `sutra:birthStar:${profile.id}`;
  // The question about the birth star is put once on this device, on whichever profile comes first.
  const [asked] = useState(() => Boolean(stored(key)));
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (kind === "star") window.localStorage.setItem(key, "1");
  }, [kind, key]);
  const name = firstName(c.fullName);
  if (!kind) return null;
  if (kind === "star") {
    if (asked || closed) return null;
    return (
      <section className="flex items-start gap-2 rounded-2xl bg-brand-100 py-2 pl-4 pr-1 text-[15px]">
        <div className="min-w-0 flex-1 py-1">
          <p>Guna milan needs your nakshatra.</p>
          <button type="button" className="link min-h-[44px]" onClick={open}>Do you know the birth star?</button>
        </div>
        <button type="button" className="icon-btn shrink-0" aria-label="Hide this note" onClick={() => setClosed(true)}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    );
  }
  return (
    <section className="space-y-3 rounded-2xl bg-brand-100 p-4 text-[15px]">
      <p>{kind === "share" ? `Share your horoscope to see guna milan with ${name}.` : `Add your birth time and share your horoscope to see guna milan with ${name}.`}</p>
      <Button onClick={open}>{kind === "share" ? "Share it" : "Add birth details"}</Button>
    </section>
  );
}

export function ProfileSheet({
  c,
  actions,
  onClose,
  footer,
  bureauName,
  ownClient = false,
  bureauMatched = false,
}: {
  c: Candidate;
  actions?: ProfileActions;
  onClose: () => void;
  /** Replaces the member actions, e.g. in the bureau workspace. */
  footer?: React.ReactNode;
  bureauName?: string;
  /** The bureau looking manages this profile. */
  ownClient?: boolean;
  /** One of the bureau's clients has an accepted match with this person. */
  bureauMatched?: boolean;
}) {
  const [dialog, setDialog] = useState<"report" | "block" | "biodata" | "end" | null>(null);
  const matched = c.interest?.status === "ACCEPTED";
  const viewer = useContext(ViewerContext);
  const sheet = useRef<SheetHandle>(null);
  // A biodata is for your own profile, a bureau's own client, or an accepted match.
  const biodata = ownClient || matched || bureauMatched || c.id === viewer?.profile.id;
  const locked = c.blurPhotos && !matched && !(bureauName && c.contactUnlocked);
  return (
    <Sheet
      ref={sheet}
      title={`${c.fullName}, ${c.age}`}
      size="lg"
      onClose={onClose}
      footer={
        footer ?? (actions && (
          <div className="space-y-2">
            {actions.blocked && !matched && <p className="text-sm text-stone-600">{actions.blocked}</p>}
            <div className="flex items-center gap-2">
              {!c.interest && <Button variant="secondary" disabled={actions.busy !== null} onClick={() => actions.onPass(c)}>Not for me</Button>}
              {actions.onDecline && c.interest?.direction === "received" && c.interest.status === "PENDING" && (
                <Button variant="secondary" disabled={actions.busy !== null} onClick={() => actions.onDecline!(c)}>Decline</Button>
              )}
              <button type="button" onClick={() => actions.onSave(c)} disabled={actions.busy !== null} aria-pressed={c.shortlisted} aria-label={c.shortlisted ? "Remove from saved" : "Save profile"} className="icon-btn border border-stone-300">
                <Bookmark className={`h-5 w-5 ${c.shortlisted ? "fill-current text-brand-600" : ""}`} />
              </button>
              {/* The sheet closes first, so the chat opens on the right history entry. */}
              <InterestButton c={c} actions={{ ...actions, onMessage: (id) => sheet.current?.close(() => actions.onMessage(id)) }} className="flex-1" />
            </div>
          {c.managedByBureau && !c.interest && (
            <p className="mt-2 text-sm text-stone-600">
              Represented by {c.managedByBureau.businessName}. If you send an interest, the bureau sees your {viewer?.profile.visibleToBureaus ? "profile and photos" : "name, city and profile ID"}.
            </p>
          )}
          </div>
        ))
      }
    >
      <ProfileBody c={c} matched={matched} locked={locked} bureauName={bureauName}>
          {viewer && <GunaPrompt key={c.id} profile={viewer.profile} c={c} open={() => sheet.current?.close(viewer.openBirth)} />}
          <div className="flex flex-wrap gap-1 border-t border-stone-200 pt-4">
            {biodata ? (
              <Button variant="quiet" onClick={() => setDialog("biodata")}><FileText className="h-4 w-4" aria-hidden="true" /> Biodata</Button>
            ) : (
              <p className="w-full text-sm text-stone-500">Biodata opens after you match.</p>
            )}
            {actions && matched && c.interest && (
              <Button variant="quiet" onClick={() => setDialog("end")}><HeartCrack className="h-4 w-4" aria-hidden="true" /> End this match</Button>
            )}
            {actions && (
              <>
                <Button variant="quiet" onClick={() => setDialog("report")}><Flag className="h-4 w-4" aria-hidden="true" /> Report</Button>
                <Button variant="quiet" onClick={() => setDialog("block")}><Ban className="h-4 w-4" aria-hidden="true" /> Block</Button>
              </>
            )}
          </div>
      </ProfileBody>
      {dialog === "end" && c.interest && (
        <EndMatchSheet name={c.fullName} interestId={c.interest.id} iSentInterest={c.interest.direction === "sent"} onClose={() => setDialog(null)} onEnded={() => actions?.onEnded?.(c)} />
      )}
      {dialog === "biodata" && <BiodataModal candidate={c} bureauBranding={ownClient ? bureauName : undefined} locked={locked} onClose={() => setDialog(null)} />}
      {dialog === "report" && <ReportSheet person={c} onClose={() => setDialog(null)} onBlocked={() => actions?.onRemoved(c.id)} />}
      {dialog === "block" && <BlockSheet person={c} onClose={() => setDialog(null)} onBlocked={() => actions?.onRemoved(c.id)} />}
    </Sheet>
  );
}
