"use client";

import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Sheet, SheetCancel, Switch, useToast, FormError } from "../ui";
import { BLANK_DRAFT, profileDraft, SECTIONS, SectionFields, sectionPayload, type SectionKey } from "../member/ProfileFields";
import type { BureauCandidate } from "./types";

const KEYS = Object.keys(SECTIONS) as SectionKey[];

export function ClientEditor({ client, onSaved, onClose }: { client: BureauCandidate | null; onSaved: (id: string, isNew: boolean) => void; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => (client ? profileDraft(client) : BLANK_DRAFT));
  const [privacy, setPrivacy] = useState({
    visibleToBureaus: client?.visibleToBureaus ?? true,
    blurPhotos: client?.blurPhotos ?? false,
    hideContactInfo: client?.hideContactInfo ?? true,
  });
  const [consent, setConsent] = useState(false);
  const [initial] = useState(() => JSON.stringify([draft, privacy]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { managedByLabel: _label, ...profile } = Object.assign({}, ...KEYS.map((key) => sectionPayload(key, draft))) as Record<string, unknown>;
      const { candidate } = await request<{ candidate: { id: string; fullName: string } }>("/api/candidates", {
        method: client ? "PATCH" : "POST",
        json: { ...profile, ...privacy, ...(client ? { id: client.id } : {}) },
      });
      toast(client ? "Client saved." : `${candidate.fullName} added. You can add photos now.`);
      onSaved(candidate.id, !client);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={client ? client.fullName : "Add a client"} size="lg" onClose={onClose} dirty={JSON.stringify([draft, privacy]) !== initial} footer={<div className="flex justify-end gap-2"><SheetCancel>{client ? "Close" : "Cancel"}</SheetCancel><Button type="submit" form="client-form" busy={busy}>{client ? "Save changes" : "Add client"}</Button></div>}>
      <div className="space-y-8 p-5">
        {client && <ProfilePhotosManager name={client.fullName} tone={client.avatarTone} candidateId={client.id} />}
        <form id="client-form" onSubmit={save} className="space-y-8">
          {KEYS.map((key) => (
            <section key={key}>
              <h3 className="text-lg font-semibold">{key === "about" ? "About them" : SECTIONS[key].title}</h3>
              {key === "contact" && <p className="text-sm text-stone-600">Leave empty to use your bureau&apos;s phone and email.</p>}
              <div className="mt-3"><SectionFields section={key} byBureau draft={draft} set={(patch) => setDraft((d) => ({ ...d, ...patch }))} /></div>
            </section>
          ))}
          <section>
            <h3 className="text-lg font-semibold">Privacy</h3>
            <div className="divide-y divide-stone-200">
              <Switch label="Visible to other verified bureaus" checked={privacy.visibleToBureaus} onChange={(visibleToBureaus) => setPrivacy({ ...privacy, visibleToBureaus })} />
              <Switch label="Blur photos until a match" checked={privacy.blurPhotos} onChange={(blurPhotos) => setPrivacy({ ...privacy, blurPhotos })} />
              <Switch label="Hide contact details until a match" checked={privacy.hideContactInfo} onChange={(hideContactInfo) => setPrivacy({ ...privacy, hideContactInfo })} />
            </div>
          </section>
          {!client && (
            <label className="flex items-start gap-3 text-[15px]">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
              My client knows about this profile and agrees to these details being shared on Sutra.
            </label>
          )}
          <FormError message={error} />
        </form>
      </div>
    </Sheet>
  );
}
