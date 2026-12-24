"use client";

import { useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { aboutDraft } from "@/lib/profile-tiers";
import { voice } from "@/lib/voice";
import { Button, FormError, Sheet, SheetCancel, useToast } from "../ui";
import { focusFirstError } from "./BirthDetails";
import { savedMessage } from "./Checklist";
import { draftPayload, profileDraft, requiredFor, SECTIONS, SectionFields, sectionTitle, tierOf, validateDraft, type Errors, type FieldKey, type SectionKey } from "./ProfileFields";
import type { MyProfile } from "./types";

/** Sections whose changes are the ones a reviewer vouched for. */
const REVIEWED_SECTIONS: SectionKey[] = ["basics", "background", "work", "about"];
const REVIEW_NOTICE = "Changing your photos or main details sends your profile for review again. It stays visible meanwhile.";

/** Who the profile is: the Basics sheet of first run, where the rest of "Basics" is step 6. */
export const IDENTITY_FIELDS: readonly FieldKey[] = ["fullName", "gender", "dateOfBirth", "managedByLabel", "accountName"];

/** One section of the profile in a sheet, saved with its own request. Used under You and by first run. */
export function EditSheet({ section, profile, onSaved, onClose, fields, startDraft = false, history = false }: {
  section: SectionKey;
  profile: MyProfile;
  onSaved: (p: Partial<MyProfile>) => void;
  onClose: () => void;
  /** Shows and saves these in place of the section's own. */
  fields?: readonly FieldKey[];
  /** Opens "About" with a draft written from the profile. */
  startDraft?: boolean;
  history?: boolean;
}) {
  const toast = useToast();
  const [initial] = useState(() => profileDraft(profile));
  const [draft, setDraft] = useState(() => (startDraft ? { ...initial, about: aboutDraft(tierOf(initial), voice(initial)) } : initial));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ message: string; field?: string }>({ message: "" });
  const form = useRef<HTMLFormElement>(null);
  const keys = fields ?? SECTIONS[section].keys;
  const check = validateDraft(keys, draft, requiredFor(keys, draft, initial));
  const underField = refused.field && (keys as string[]).includes(refused.field) ? { [refused.field]: refused.message } : {};
  const errors: Errors = tried ? { ...underField, ...check } : {};

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setRefused({ message: "" });
    if (Object.keys(check).length > 0) return focusFirstError(form.current);
    setBusy(true);
    try {
      const { profile: saved, horoscope } = await request<{ profile: MyProfile; horoscope: MyProfile["horoscope"] }>("/api/profile", { method: "PATCH", json: draftPayload(keys, draft) });
      // The account carries the profile's name only when the member made it for themselves.
      const holder = saved.managedByLabel === "Self" ? saved.fullName : draft.accountName.trim();
      onSaved({ ...saved, horoscope, ...(holder ? { accountName: holder } : {}) });
      toast(savedMessage(profile, saved));
      onClose();
    } catch (err) {
      setRefused({ message: messageOf(err), field: err instanceof RequestError ? err.field : undefined });
      setBusy(false);
      focusFirstError(form.current);
    }
  }
  return (
    <Sheet title={sectionTitle(section, voice(draft))} history={history} onClose={onClose} dirty={JSON.stringify(draft) !== JSON.stringify(initial)} footer={<div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="edit-section" busy={busy}>Save</Button></div>}>
      <form id="edit-section" ref={form} noValidate onSubmit={save} className="space-y-4 p-5">
        {REVIEWED_SECTIONS.includes(section) && profile.verificationStatus === "VERIFIED" && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{REVIEW_NOTICE}</p>}
        <SectionFields section={section} fields={keys} draft={draft} set={(patch) => { setRefused({ message: "" }); setDraft((d) => ({ ...d, ...patch })); }} errors={errors} birthPlace={profile.birthPlace} />
        <FormError message={Object.keys(underField).length ? "" : refused.message} />
      </form>
    </Sheet>
  );
}
