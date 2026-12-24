"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { isBureauEmail, isBureauPhone } from "@/lib/client-contact";
import { formatPhone } from "@/lib/phone";
import { checklist } from "@/lib/profile-tiers";
import type { HoroscopeResult } from "@/lib/birth";
import { voice } from "@/lib/voice";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Sheet, SheetCancel, Switch, TextField, useToast, FormError } from "../ui";
import {
  BirthDetails, BirthResult, birthPayload, birthValueOf, focusFirstError,
  type BirthBar, type BirthHandle, type SaveReply,
} from "../member/BirthDetails";
import {
  BLANK_DRAFT, draftPayload, profileDraft, requiredFor, SECTION_KEYS, SECTIONS, SectionFields, sectionTitle, tierOf, validateDraft,
  type Draft, type Errors, type FieldKey, type SectionKey,
} from "../member/ProfileFields";
import type { MyProfile } from "../member/types";
import type { BureauCandidate, BureauInfo } from "./types";

const KEYS = SECTION_KEYS.flatMap((key) => SECTIONS[key].keys).filter((key) => key !== "managedByLabel" && key !== "accountName");
/** The answers a new client cannot be added without: the same list a member goes live by. */
const REQUIRED = new Set<FieldKey>([
  "fullName", "gender", "dateOfBirth", "religion", "community", "motherTongue", "maritalStatus", "children",
  "heightCm", "diet", "city", "education", "profession",
]);

/** The one step a client needs, in the order it is asked. "birth" is the birth block. */
const ESSENTIALS: ("birth" | { section: SectionKey; fields: FieldKey[] })[] = [
  { section: "basics", fields: ["fullName", "gender", "dateOfBirth"] },
  "birth",
  { section: "background", fields: ["religion", "community", "motherTongue"] },
  { section: "basics", fields: ["maritalStatus", "children", "heightCm"] },
  { section: "lifestyle", fields: ["diet"] },
  { section: "work", fields: ["city", "state", "country", "education", "profession"] },
];

/** Everything else, closed until wanted. */
const LATER: { title: string; section: SectionKey; fields: FieldKey[] }[] = [
  { title: "College, company and income", section: "work", fields: ["college", "company", "annualIncomeLakhs"] },
  { title: "About", section: "about", fields: ["about", "hobbies"] },
  { title: "Family", section: "family", fields: ["familyType", "familyValues", "fatherOccupation", "motherOccupation", "siblingsCount"] },
  { title: "Lifestyle", section: "lifestyle", fields: ["drinking", "smoking"] },
];

/** Only what differs, so an old blank answer on a client never holds up another change. */
function changed(next: Record<string, unknown>, before: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])));
}

/** A number or email equal to the bureau's is an empty box: "Uses your bureau number". */
function draftOf(client: BureauCandidate, bureau: BureauInfo): Draft {
  const draft = profileDraft(client);
  return {
    ...draft,
    contactPhone: isBureauPhone(client.contactPhone, bureau) ? "" : draft.contactPhone,
    contactEmail: isBureauEmail(client.contactEmail, bureau) ? "" : draft.contactEmail,
  };
}

const PRIVACY = { visibleToBureaus: false, blurPhotos: false, hideContactInfo: true };
const storageKey = (bureauId: string) => `sutra:newClient:${bureauId}`;

/** What was typed for a new client and not yet added, on this tab. */
function keptDraft(bureauId: string): { draft?: Draft; birth?: ReturnType<typeof birthValueOf>; privacy?: typeof PRIVACY } {
  try {
    return JSON.parse(window.sessionStorage.getItem(storageKey(bureauId)) ?? "{}");
  } catch {
    return {};
  }
}

type Added = { candidate: BureauCandidate; horoscope: HoroscopeResult };

interface Props {
  client: BureauCandidate | null;
  bureau: BureauInfo;
  onSaved: (id: string, isNew: boolean) => void;
  onClose: () => void;
}

export function ClientEditor({ client, bureau, onSaved, onClose }: Props) {
  const toast = useToast();
  const [kept] = useState(() => (client ? {} : keptDraft(bureau.id)));
  const [initialDraft] = useState<Draft>(() => (client ? draftOf(client, bureau) : BLANK_DRAFT));
  const [draft, setDraft] = useState<Draft>(() => ({ ...initialDraft, ...kept.draft }));
  const [initialBirth] = useState(() => birthValueOf(client));
  const [birth, setBirth] = useState(() => ({ ...initialBirth, ...kept.birth }));
  const [initialPrivacy] = useState(() =>
    client ? { visibleToBureaus: client.visibleToBureaus ?? false, blurPhotos: client.blurPhotos, hideContactInfo: client.hideContactInfo ?? true } : PRIVACY
  );
  const [privacy, setPrivacy] = useState(() => ({ ...initialPrivacy, ...kept.privacy }));
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ message: string; field?: string }>({ message: "" });
  /** A client just added, while the horoscope result is on screen. */
  const [added, setAdded] = useState<Added | null>(null);
  const [bar, setBar] = useState<BirthBar | null>(null);
  /** An existing client's birth block saves by itself, apart from the rest of the form. */
  const [birthSubject, setBirthSubject] = useState(client);
  const [birthRound, setBirthRound] = useState(0);
  const [birthDirty, setBirthDirty] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const birthBlock = useRef<BirthHandle>(null);
  const savedBirth = useRef<HTMLElement>(null);

  // A client already on the books may lack an answer from before: only what was answered is insisted on.
  const required = client ? requiredFor(KEYS, draft, initialDraft) : REQUIRED;
  const check = validateDraft(KEYS, draft, required, { voice: "staff" });
  const underField = refused.field && (KEYS as string[]).includes(refused.field) ? { [refused.field]: refused.message } : {};
  const errors: Errors = tried ? { ...underField, ...check } : {};
  const typed = JSON.stringify([draft, birth, privacy]) !== JSON.stringify([initialDraft, initialBirth, initialPrivacy]);
  const dirty = !added && (typed || birthDirty);

  useEffect(() => {
    if (client || added) return;
    if (typed) window.sessionStorage.setItem(storageKey(bureau.id), JSON.stringify({ draft, birth, privacy }));
    else window.sessionStorage.removeItem(storageKey(bureau.id));
  }, [client, added, typed, draft, birth, privacy, bureau.id]);

  /** Closed by choice: what was typed is let go. */
  const close = () => {
    if (!client) window.sessionStorage.removeItem(storageKey(bureau.id));
    onClose();
  };

  const saveBirth = useCallback(
    async (id: string, json: Record<string, unknown>): Promise<SaveReply> => {
      const reply = await request<{ candidate: BureauCandidate; horoscope: HoroscopeResult }>("/api/candidates", { method: "PATCH", json: { id, ...json } });
      return { profile: reply.candidate as unknown as MyProfile, horoscope: reply.horoscope };
    },
    []
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setRefused({ message: "" });
    const birthOk = client ? true : birthBlock.current?.validate() ?? true;
    if (Object.keys(check).length > 0) return focusFirstError(form.current);
    if (!birthOk) return;
    // An existing client's birth answers have their own button. Closing now would throw them away.
    if (client && birthDirty) {
      toast.error("The birth details are not saved yet. Use the button under them, then save your other changes.");
      savedBirth.current?.scrollIntoView({ block: "center" });
      return;
    }
    if (!client && !consent) return setRefused({ message: "Tick the box to say your client agrees." });
    setBusy(true);
    try {
      const fields = draftPayload(KEYS, draft);
      if (client) {
        const { notice } = await request<{ notice?: string }>("/api/candidates", { method: "PATCH", json: { id: client.id, ...changed(fields, draftPayload(KEYS, initialDraft)), ...privacy } });
        toast(notice ?? "Client saved.");
        onSaved(client.id, false);
        return;
      }
      const reply = await request<Added>("/api/candidates", { method: "POST", json: { ...fields, ...birthPayload(birth, draft), ...privacy } });
      window.sessionStorage.removeItem(storageKey(bureau.id));
      toast(`${reply.candidate.fullName} added. You can add photos now.`);
      const h = reply.horoscope;
      const worthShowing = reply.candidate.birthTimeStatus !== "NOT_USED" && Boolean(h && (h.parts.length > 1 || h.rashi || h.nakshatra || h.manglik || reply.candidate.gotra));
      if (worthShowing) setAdded(reply);
      else onSaved(reply.candidate.id, true);
    } catch (err) {
      setRefused({ message: messageOf(err), field: err instanceof RequestError ? err.field : undefined });
      setBusy(false);
    }
  }

  const set = (patch: Partial<Draft>) => { setRefused({ message: "" }); setDraft((d) => ({ ...d, ...patch })); };
  const fieldsOf = (section: SectionKey, fields: FieldKey[]) => (
    <SectionFields section={section} fields={fields} voice="staff" byBureau draft={draft} set={set} errors={errors} birthPlace={birth.birthPlace} />
  );
  const hasError = (keys: FieldKey[]) => keys.some((key) => errors[key]);
  const percent = checklist({ ...tierOf(draft), userId: null, birthTimeStatus: client ? birthSubject?.birthTimeStatus : birth.birthTimeStatus }, { photoCount: client?.photos?.length ?? 0 }).score;
  const later = (title: string, open: boolean, children: React.ReactNode) => (
    <details key={title} open={open || undefined} className="border-b border-stone-200">
      <summary className="flex min-h-[48px] cursor-pointer items-center font-semibold">{title}</summary>
      <div className="space-y-5 pb-5 pt-1">{children}</div>
    </details>
  );
  /** The buttons the birth block and its result ask for. */
  const birthButtons = (current: BirthBar | null) =>
    current?.kind === "share" ? (
      <>
        <Button variant="secondary" busy={current.busy === "keep"} disabled={current.busy !== ""} onClick={current.keep}>Keep it private</Button>
        <Button variant="secondary" busy={current.busy === "share"} disabled={current.busy !== ""} onClick={current.share}>Share it</Button>
      </>
    ) : current?.kind === "save" ? (
      <Button variant="secondary" busy={current.busy} onClick={current.run}>{current.label}</Button>
    ) : current?.kind === "continue" ? (
      <Button onClick={current.run}>Done</Button>
    ) : null;

  if (added) {
    const id = added.candidate.id;
    const done = () => onSaved(id, true);
    return (
      <Sheet key="result" title={added.candidate.fullName} size="lg" onClose={done} footer={<div className="flex flex-wrap justify-end gap-2">{birthButtons(bar) ?? <Button variant="secondary" onClick={done}>Add photos</Button>}</div>}>
        <div className="p-5">
          <BirthResult
            mode="staff"
            fresh
            profile={added.candidate}
            horoscope={added.horoscope}
            save={(json) => saveBirth(id, json)}
            onSaved={(reply) => setAdded({ candidate: { ...added.candidate, ...(reply.profile as unknown as BureauCandidate) }, horoscope: reply.horoscope })}
            onBar={setBar}
            onNext={done}
          />
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={client ? client.fullName : "Add a client"} size="lg" onClose={close} dirty={dirty} footer={<div className="flex justify-end gap-2"><SheetCancel>{client ? "Close" : "Cancel"}</SheetCancel><Button type="submit" form="client-form" busy={busy}>{client ? "Save changes" : "Add client"}</Button></div>}>
      <div className="space-y-8 p-5">
        {client && <ProfilePhotosManager name={client.fullName} tone={client.avatarTone} candidateId={client.id} />}
        <form id="client-form" ref={form} noValidate onSubmit={save} className="space-y-8">
          <section className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold">Essentials</h3>
              <p className="text-sm text-stone-600">{percent}% complete</p>
            </div>
            {ESSENTIALS.map((part, i) =>
              part === "birth" ? (
                client ? null : (
                  <div key="birth">
                    <h4 className="mb-3 font-semibold">{sectionTitle("birth", voice(draft, "staff"))}</h4>
                    <BirthDetails ref={birthBlock} mode="fields" voice="staff" required profile={draft} value={birth} stored={initialBirth} onChange={setBirth} />
                  </div>
                )
              ) : (
                <div key={i}>{fieldsOf(part.section, part.fields)}</div>
              )
            )}
          </section>
          <section>
            <h3 className="mb-2 text-lg font-semibold">Add later</h3>
            {LATER.map((group) => later(group.title, hasError(group.fields), fieldsOf(group.section, group.fields)))}
            {later("Contact", hasError(["contactPhone", "contactEmail"]), (
              <>
                <p className="text-sm text-stone-600">Leave empty to use your bureau&apos;s phone and email.</p>
                <TextField label={voice(draft, "staff").phoneLabel} type="tel" autoComplete="off" maxLength={24} value={draft.contactPhone} onChange={(contactPhone) => set({ contactPhone })} hint={draft.contactPhone ? undefined : `Uses your bureau number: ${formatPhone(bureau.contactPhone)}`} error={errors.contactPhone} />
                <TextField label="Contact email (optional)" type="email" autoComplete="off" maxLength={254} value={draft.contactEmail} onChange={(contactEmail) => set({ contactEmail })} hint={draft.contactEmail ? undefined : `Uses your bureau email: ${bureau.contactEmail}`} error={errors.contactEmail} />
              </>
            ))}
            {later("Privacy", false, (
              <div className="divide-y divide-stone-200">
                <Switch label="Let approved marriage bureaus see this profile" description="Bureaus that Sutra has approved can see the profile and photos, not the phone or email, and can suggest introductions. You decide on each one." checked={privacy.visibleToBureaus} onChange={(visibleToBureaus) => setPrivacy({ ...privacy, visibleToBureaus })} />
                <Switch label="Blur photos until a match" description="Others see a heavily blurred version until a match." checked={privacy.blurPhotos} onChange={(blurPhotos) => setPrivacy({ ...privacy, blurPhotos })} />
                <Switch label="Hide contact details until a match" checked={privacy.hideContactInfo} onChange={(hideContactInfo) => setPrivacy({ ...privacy, hideContactInfo })} />
              </div>
            ))}
          </section>
          {!client && (
            <label className="flex items-start gap-3 text-[15px]">
              <input type="checkbox" required checked={consent} onChange={(e) => { setRefused({ message: "" }); setConsent(e.target.checked); }} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
              My client knows about this profile and agrees to these details being shared on Sutra.
            </label>
          )}
          <FormError message={Object.keys(underField).length ? "" : refused.message || (tried && Object.keys(check).length ? "Check the fields marked above." : "")} />
        </form>
        {/* Outside the form: it has its own button, and Enter in a time box must not save the client. */}
        {client && birthSubject && (
          <section ref={savedBirth} className="space-y-3">
            <h3 className="text-lg font-semibold">{sectionTitle("birth", voice(draft, "staff"))}</h3>
            <BirthDetails
              key={birthRound}
              mode="save"
              voice="staff"
              profile={birthSubject as unknown as MyProfile}
              save={(json) => saveBirth(client.id, json)}
              onSaved={({ profile, horoscope }) => setBirthSubject((current) => ({ ...current!, ...(profile as unknown as BureauCandidate), horoscope } as BureauCandidate))}
              onBar={setBar}
              onDirty={setBirthDirty}
              onNext={() => { setBirthDirty(false); setBirthRound((n) => n + 1); toast("Birth details saved."); }}
            />
            <div className="flex flex-wrap justify-end gap-2">{bar?.kind === "continue" ? null : birthButtons(bar)}</div>
          </section>
        )}
      </div>
    </Sheet>
  );
}
