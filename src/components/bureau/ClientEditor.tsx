"use client";

import { useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { voice } from "@/lib/voice";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Sheet, SheetCancel, Switch, useToast, FormError } from "../ui";
import { BirthDetails, birthPayload, birthValueOf, focusFirstError, type BirthHandle } from "../member/BirthDetails";
import {
  BLANK_DRAFT, draftPayload, profileDraft, SECTION_KEYS, SECTIONS, SectionFields, sectionTitle, validateDraft,
  type Draft, type Errors, type FieldKey,
} from "../member/ProfileFields";
import type { BureauCandidate } from "./types";

const KEYS = SECTION_KEYS.flatMap((key) => SECTIONS[key].keys).filter((key) => key !== "managedByLabel" && key !== "accountName");
/** The answers the bureau route asks of every client. */
const REQUIRED = new Set<FieldKey>([
  "fullName", "gender", "dateOfBirth", "heightCm", "maritalStatus", "religion", "community", "motherTongue", "city",
  "education", "profession", "familyType", "familyValues", "siblingsCount", "diet", "drinking", "smoking", "about",
]);

/** Only what differs, so an old blank answer on a client never holds up another change. */
function changed(next: Record<string, unknown>, before: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])));
}

export function ClientEditor({ client, onSaved, onClose }: { client: BureauCandidate | null; onSaved: (id: string, isNew: boolean) => void; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => (client ? profileDraft(client) : BLANK_DRAFT));
  const [initialDraft] = useState(draft);
  const [birth, setBirth] = useState(() => birthValueOf(client));
  const [initialBirth] = useState(birth);
  const [privacy, setPrivacy] = useState({
    visibleToBureaus: client?.visibleToBureaus ?? true,
    blurPhotos: client?.blurPhotos ?? false,
    hideContactInfo: client?.hideContactInfo ?? true,
    shareHoroscope: client?.shareHoroscope ?? false,
  });
  const [initialPrivacy] = useState(privacy);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ message: string; field?: string }>({ message: "" });
  const form = useRef<HTMLFormElement>(null);
  const birthBlock = useRef<BirthHandle>(null);

  // A client already on the books may lack an answer from before: only what was answered is insisted on.
  const required = client ? new Set(Array.from(REQUIRED).filter((key) => !validateDraft([key], initialDraft, REQUIRED, { aboutMin: 40 })[key])) : REQUIRED;
  const check = validateDraft(KEYS, draft, required, { aboutMin: 40, voice: "staff" });
  const underField = refused.field && (KEYS as string[]).includes(refused.field) ? { [refused.field]: refused.message } : {};
  const errors: Errors = tried ? { ...underField, ...check } : {};
  const dirty = JSON.stringify([draft, birth, privacy]) !== JSON.stringify([initialDraft, initialBirth, initialPrivacy]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setRefused({ message: "" });
    const birthOk = birthBlock.current?.validate() ?? true;
    if (Object.keys(check).length > 0) return focusFirstError(form.current);
    if (!birthOk) return;
    setBusy(true);
    try {
      const fields = draftPayload(KEYS, draft);
      const answers = birthPayload(birth, draft);
      const json = client
        ? {
            id: client.id,
            ...changed(fields, draftPayload(KEYS, initialDraft)),
            // The birth answers go together: the server reads one against another.
            ...(JSON.stringify(birth) === JSON.stringify(initialBirth) ? {} : answers),
            ...privacy,
          }
        : { ...fields, ...answers, ...privacy };
      const { candidate } = await request<{ candidate: { id: string; fullName: string } }>("/api/candidates", { method: client ? "PATCH" : "POST", json });
      toast(client ? "Client saved." : `${candidate.fullName} added. You can add photos now.`);
      onSaved(candidate.id, !client);
    } catch (err) {
      setRefused({ message: messageOf(err), field: err instanceof RequestError ? err.field : undefined });
      setBusy(false);
    }
  }

  const set = (patch: Partial<Draft>) => { setRefused({ message: "" }); setDraft((d) => ({ ...d, ...patch })); };
  return (
    <Sheet title={client ? client.fullName : "Add a client"} size="lg" onClose={onClose} dirty={dirty} footer={<div className="flex justify-end gap-2"><SheetCancel>{client ? "Close" : "Cancel"}</SheetCancel><Button type="submit" form="client-form" busy={busy}>{client ? "Save changes" : "Add client"}</Button></div>}>
      <div className="space-y-8 p-5">
        {client && <ProfilePhotosManager name={client.fullName} tone={client.avatarTone} candidateId={client.id} />}
        <form id="client-form" ref={form} noValidate onSubmit={save} className="space-y-8">
          {SECTION_KEYS.map((key) => (
            <section key={key}>
              <h3 className="text-lg font-semibold">{sectionTitle(key, voice(draft, "staff"))}</h3>
              {key === "contact" && <p className="text-sm text-stone-600">Leave empty to use your bureau&apos;s phone and email.</p>}
              <div className="mt-3">
                {key === "birth" ? (
                  <BirthDetails ref={birthBlock} mode="fields" voice="staff" profile={{ ...draft, gotra: client?.gotra }} value={birth} stored={initialBirth} onChange={setBirth} />
                ) : (
                  <SectionFields section={key} voice="staff" byBureau draft={draft} set={set} errors={errors} birthPlace={birth.birthPlace} />
                )}
              </div>
            </section>
          ))}
          <section>
            <h3 className="text-lg font-semibold">Privacy</h3>
            <div className="divide-y divide-stone-200">
              <Switch label="Visible to other verified bureaus" checked={privacy.visibleToBureaus} onChange={(visibleToBureaus) => setPrivacy({ ...privacy, visibleToBureaus })} />
              <Switch label="Blur photos until a match" checked={privacy.blurPhotos} onChange={(blurPhotos) => setPrivacy({ ...privacy, blurPhotos })} />
              <Switch label="Hide contact details until a match" checked={privacy.hideContactInfo} onChange={(hideContactInfo) => setPrivacy({ ...privacy, hideContactInfo })} />
              <Switch label="Share the horoscope" checked={privacy.shareHoroscope} onChange={(shareHoroscope) => setPrivacy({ ...privacy, shareHoroscope })} />
            </div>
          </section>
          {!client && (
            <label className="flex items-start gap-3 text-[15px]">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
              My client knows about this profile and agrees to these details being shared on Sutra.
            </label>
          )}
          <FormError message={Object.keys(underField).length ? "" : refused.message || (tried && Object.keys(check).length ? "Check the fields marked above." : "")} />
        </form>
      </div>
    </Sheet>
  );
}
