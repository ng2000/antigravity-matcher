"use client";

import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MARITAL_STATUSES, RELIGIONS } from "@/lib/constants";
import { safeJsonArray } from "@/lib/matching";
import { Button, ChipGroup, SelectField, Sheet, SheetCancel, Switch, TextField, useToast, FormError } from "../ui";
import { HEIGHTS } from "../member/ProfileFields";
import type { Preference } from "../member/types";
import type { BureauCandidate } from "./types";

export type Brief = Preference & { id: string; label: string; forClientName: string | null; forClientId: string | null };

const AGES = Array.from({ length: 58 }, (_, i) => String(18 + i));

/**
 * The brief of one client: chosen by id. A brief saved before ids existed is taken by name, and
 * only when exactly one client has that name.
 */
export function briefFor(briefs: Brief[], client: BureauCandidate, clients: BureauCandidate[]): Brief | undefined {
  return (
    briefs.find((b) => b.forClientId === client.id) ??
    (clients.filter((c) => c.fullName === client.fullName).length === 1
      ? briefs.find((b) => !b.forClientId && b.forClientName === client.fullName)
      : undefined)
  );
}

/** Where a client's brief starts: the other gender, the age range a new member gets, their religion. */
export function briefStart(client: BureauCandidate) {
  const male = client.gender === "Male";
  const age = client.age;
  return {
    label: client.fullName,
    forClientId: client.id,
    gender: male ? "Female" : "Male",
    minAge: Math.min(75, Math.max(male ? 18 : 21, male ? age - 7 : age - 2)),
    maxAge: Math.min(80, male ? age + 2 : age + 7),
    minHeightCm: Number(HEIGHTS[0].value),
    maxHeightCm: Number(HEIGHTS[HEIGHTS.length - 1].value),
    religions: client.religion && client.religion !== "Other" && client.religion !== "No religion" ? [client.religion] : [],
  };
}

interface Props {
  brief: Brief | null;
  /** Set when the editor was opened from a client's row. */
  client?: BureauCandidate | null;
  clients: BureauCandidate[];
  onSaved: (b: Brief) => void;
  onClose: () => void;
}

/** What a client's family is looking for, used to rank the directory. */
export function BriefEditor({ brief, client, clients, onSaved, onClose }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(() => {
    const start = !brief && client ? briefStart(client) : null;
    return {
      label: brief?.label ?? start?.label ?? "",
      // A client deleted since is no one, not a bare id in the list.
      forClientId: client?.id ?? clients.find((c) => c.id === brief?.forClientId)?.id ?? "",
      gender: brief?.gender ?? start?.gender ?? "",
      minAge: String(brief?.minAge ?? start?.minAge ?? 21),
      maxAge: String(brief?.maxAge ?? start?.maxAge ?? 40),
      minHeightCm: String(brief?.minHeightCm ?? HEIGHTS[0].value),
      maxHeightCm: String(brief?.maxHeightCm ?? HEIGHTS[HEIGHTS.length - 1].value),
      minIncomeLakhs: brief?.minIncomeLakhs ? String(brief.minIncomeLakhs) : "",
      religions: brief ? safeJsonArray(brief.religions) : start?.religions ?? [],
      communities: safeJsonArray(brief?.communities),
      cities: safeJsonArray(brief?.cities),
      maritalStatuses: safeJsonArray(brief?.maritalStatuses),
      educations: safeJsonArray(brief?.educations),
      diets: safeJsonArray(brief?.diets),
      mustHaveReligion: brief?.mustHaveReligion ?? false,
      mustHaveLocation: brief?.mustHaveLocation ?? false,
    };
  });
  const [initial] = useState(() => JSON.stringify(form));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { preset } = await request<{ preset: Brief }>("/api/preferences", {
        method: "POST",
        json: {
          ...form,
          ...(brief ? { id: brief.id } : {}),
          forClientId: form.forClientId || null,
          // A brief from before ids keeps its name while no client is chosen.
          forClientName: form.forClientId ? null : brief?.forClientId ? null : brief?.forClientName ?? null,
          minAge: Number(form.minAge),
          maxAge: Number(form.maxAge),
          minHeightCm: Number(form.minHeightCm),
          maxHeightCm: Number(form.maxHeightCm),
          minIncomeLakhs: Math.round(Number(form.minIncomeLakhs) || 0),
          mustHaveReligion: form.mustHaveReligion && form.religions.length > 0,
          mustHaveLocation: form.mustHaveLocation && form.cities.length > 0,
        },
      });
      toast("Brief saved.");
      onSaved(preset);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  const title = client ? `What ${client.fullName} is looking for` : brief ? "Edit brief" : "New client brief";
  return (
    <Sheet title={title} size="lg" onClose={onClose} dirty={JSON.stringify(form) !== initial} footer={<div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="brief-form" busy={busy}>Save brief</Button></div>}>
      <form id="brief-form" onSubmit={save} className="space-y-6 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name of this brief" value={form.label} onChange={(label) => set({ label })} required maxLength={120} placeholder="e.g. Meera, first choice" />
          <SelectField label="For which client? (optional)" placeholder="No one in particular" value={form.forClientId} options={clients.map((c) => ({ value: c.id, label: `${c.fullName}, ${c.age}, ${c.city}` }))} onChange={(forClientId) => set({ forClientId })} />
          <SelectField label="Looking for a" placeholder="Choose" required value={form.gender} options={[{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }]} onChange={(gender) => set({ gender })} />
          <TextField label="Minimum yearly income in lakhs (optional)" type="number" inputMode="numeric" min={0} max={500} value={form.minIncomeLakhs} onChange={(minIncomeLakhs) => set({ minIncomeLakhs })} />
          <SelectField label="Youngest age" value={form.minAge} options={AGES} onChange={(minAge) => set({ minAge })} />
          <SelectField label="Oldest age" value={form.maxAge} options={AGES} onChange={(maxAge) => set({ maxAge })} />
          <SelectField label="Shortest height" value={form.minHeightCm} options={HEIGHTS} onChange={(minHeightCm) => set({ minHeightCm })} />
          <SelectField label="Tallest height" value={form.maxHeightCm} options={HEIGHTS} onChange={(maxHeightCm) => set({ maxHeightCm })} />
        </div>
        <ChipGroup label="Religion" options={RELIGIONS} selected={form.religions} onChange={(religions) => set({ religions })} />
        <ChipGroup label="Community" options={COMMUNITY_CHOICES} selected={form.communities} onChange={(communities) => set({ communities })} />
        <ChipGroup label="City" options={CITIES} selected={form.cities} onChange={(cities) => set({ cities })} />
        <ChipGroup label="Marital status" options={MARITAL_STATUSES} selected={form.maritalStatuses} onChange={(maritalStatuses) => set({ maritalStatuses })} />
        <ChipGroup label="Education" options={EDUCATIONS} selected={form.educations} onChange={(educations) => set({ educations })} />
        <ChipGroup label="Diet" options={DIETS} selected={form.diets} onChange={(diets) => set({ diets })} />
        {(form.religions.length > 0 || form.cities.length > 0) && (
          <div className="divide-y divide-stone-200">
            {form.religions.length > 0 && <Switch label="Religion matters most" description="Rank anyone who doesn't fit much lower." checked={form.mustHaveReligion} onChange={(mustHaveReligion) => set({ mustHaveReligion })} />}
            {form.cities.length > 0 && <Switch label="City matters most" description="Rank anyone who doesn't fit much lower." checked={form.mustHaveLocation} onChange={(mustHaveLocation) => set({ mustHaveLocation })} />}
          </div>
        )}
        <FormError message={error} />
      </form>
    </Sheet>
  );
}
