"use client";

import { ArrowLeft, ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MARITAL_STATUSES, RELIGIONS } from "@/lib/constants";
import { ANY_HEIGHT, safeJsonArray } from "@/lib/matching";
import { shownCommunity } from "@/lib/profile-tiers";
import { PageTitle } from "../AppShell";
import { Button, ChipGroup, ChoiceGroup, FormError, PickerSheet, SelectField, Sheet, Switch, TextField, useToast } from "../ui";
import { HEIGHTS } from "./ProfileFields";
import type { MyProfile, Preference } from "./types";

const nearestHeight = (cm: number) =>
  HEIGHTS.reduce((a, b) => (Math.abs(Number(b.value) - cm) < Math.abs(Number(a.value) - cm) ? b : a)).value;

/** Town rows for the city list. The common cities are chips above it, so it is empty until something is typed. */
async function searchCities(q: string) {
  if (q.length < 2) return [];
  const { places } = await request<{ places: { id?: number | string; name: string; label: string }[] }>(`/api/places?q=${encodeURIComponent(q)}`);
  const seen = new Set<string>();
  return places.filter((p) => p.id && !seen.has(p.name) && seen.add(p.name)).map((p) => ({ value: p.name, label: p.label }));
}

/** The chosen values as chips that can be taken off, with a button that opens the full list. */
function Picked({ label, choose, selected, onChange, onOpen }: { label: string; choose: string; selected: string[]; onChange: (next: string[]) => void; onOpen: () => void }) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-2">
        {selected.map((value) => (
          <button key={value} type="button" aria-label={`Remove ${value}`} onClick={() => onChange(selected.filter((v) => v !== value))} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-100 px-4 text-sm font-medium text-brand-700">
            {value} <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ))}
        <Button variant="secondary" aria-haspopup="dialog" onClick={onOpen}>{choose}</Button>
      </div>
    </div>
  );
}

export function PreferencesView({
  preference,
  me,
  onSaved,
  onBack,
  guard,
}: {
  preference: Preference | null;
  me: MyProfile;
  onSaved: (p: Preference) => void;
  /** Goes back to the screen this one was opened from. */
  onBack: () => void;
  /** Filled in here: leaving through it asks first when something has changed. */
  guard: React.MutableRefObject<((leave: () => void) => void) | null>;
}) {
  const toast = useToast();
  const lookingFor = me.gender === "Male" ? "Female" : "Male";
  const floor = lookingFor === "Male" ? 21 : 18;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [picking, setPicking] = useState<"community" | "city" | null>(null);
  /** Where to go once the member has answered "Save your changes?". */
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null);
  const [initial] = useState(() => {
    const minAge = Math.max(floor, preference?.minAge ?? floor);
    const minCm = preference?.minHeightCm ?? ANY_HEIGHT.min;
    const maxCm = preference?.maxHeightCm ?? ANY_HEIGHT.max;
    return {
      gender: preference?.gender && preference.gender !== "Any" ? preference.gender : lookingFor,
      minAge: String(minAge),
      maxAge: String(Math.max(minAge, preference?.maxAge ?? 40)),
      // Empty means "Any height".
      minHeightCm: minCm > ANY_HEIGHT.min ? nearestHeight(minCm) : "",
      maxHeightCm: maxCm < ANY_HEIGHT.max ? nearestHeight(maxCm) : "",
      minIncomeLakhs: preference?.minIncomeLakhs ? String(preference.minIncomeLakhs) : "",
      religions: safeJsonArray(preference?.religions),
      communities: safeJsonArray(preference?.communities),
      cities: safeJsonArray(preference?.cities),
      maritalStatuses: safeJsonArray(preference?.maritalStatuses),
      educations: safeJsonArray(preference?.educations),
      diets: safeJsonArray(preference?.diets),
      mustHaveReligion: preference?.mustHaveReligion ?? false,
      mustHaveLocation: preference?.mustHaveLocation ?? false,
    };
  });
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const ages = Array.from({ length: 75 - floor + 1 }, (_, i) => String(floor + i));
  const myCommunity = shownCommunity(me.community);
  const is = (list: string[], mine: string) => (list.length === 0 ? "any" : list.length === 1 && list[0] === mine ? "mine" : "");

  /** Set once the member is leaving on purpose, so the Back listener below lets the step through. */
  const passing = useRef(false);
  const pass = (leave: () => void) => {
    passing.current = true;
    leave();
  };

  useEffect(() => {
    guard.current = (leave) => (dirty ? setLeaving({ go: leave }) : leave());
    return () => {
      guard.current = null;
    };
  }, [guard, dirty]);

  // The phone's Back button: stay on this screen and ask. Capture, so the tabs do not see it first.
  const goBack = useRef(onBack);
  goBack.current = onBack;
  useEffect(() => {
    if (!dirty) return;
    const address = window.location.pathname + window.location.search;
    // Without any open sheet's marker: the entry put back belongs to this screen alone.
    const { sheets: _sheets, ...state } = (window.history.state ?? {}) as Record<string, unknown>;
    const onPop = (e: PopStateEvent) => {
      if (passing.current || !e.isTrusted || new URLSearchParams(window.location.search).get("tab") === "preferences") return;
      e.stopImmediatePropagation();
      window.history.pushState(state, "", address);
      setLeaving({ go: () => goBack.current() });
    };
    window.addEventListener("popstate", onPop, true);
    return () => window.removeEventListener("popstate", onPop, true);
  }, [dirty]);

  async function save(then: () => void) {
    setBusy(true);
    setError("");
    const minCm = Number(form.minHeightCm) || 0;
    const maxCm = Number(form.maxHeightCm) || 0;
    try {
      const { preference: saved } = await request<{ preference: Preference }>("/api/preferences", {
        method: "PUT",
        json: {
          ...form,
          minAge: Number(form.minAge),
          maxAge: Number(form.maxAge),
          // An open end widens to the other one, so the range is never upside down.
          minHeightCm: minCm || Math.min(ANY_HEIGHT.min, maxCm || ANY_HEIGHT.min),
          maxHeightCm: maxCm || Math.max(ANY_HEIGHT.max, minCm),
          minIncomeLakhs: Math.round(Number(form.minIncomeLakhs) || 0),
          mustHaveReligion: form.mustHaveReligion && form.religions.length > 0,
          mustHaveLocation: form.mustHaveLocation && form.cities.length > 0,
        },
      });
      toast("Preferences saved. Your matches are updated.");
      guard.current = null;
      onSaved(saved);
      pass(then);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(onBack); }} className="max-w-3xl">
      <Button variant="quiet" className="-ml-3 mb-2" onClick={() => guard.current?.(onBack)}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
      <PageTitle title="Partner preferences">Who you are looking for</PageTitle>
      <div className="space-y-4">
        <section className="card space-y-5 p-5">
          <h2 className="text-lg font-semibold">The basics</h2>
          <div className="grid grid-cols-2 gap-4">
            <SelectField label="Youngest age" value={form.minAge} options={ages} onChange={(minAge) => set({ minAge, maxAge: Number(form.maxAge) < Number(minAge) ? minAge : form.maxAge })} />
            <SelectField label="Oldest age" value={form.maxAge} options={ages} onChange={(maxAge) => set({ maxAge, minAge: Number(form.minAge) > Number(maxAge) ? maxAge : form.minAge })} />
          </div>
          {myCommunity && (
            <ChoiceGroup label="Community" options={[{ value: "mine", label: "Same as mine" }, { value: "any", label: "Open to all" }]} value={is(form.communities, myCommunity)} onChange={(v) => set({ communities: v === "mine" ? [myCommunity] : [] })} />
          )}
          {me.city && (
            <ChoiceGroup label="Location" options={[{ value: "mine", label: "My city first" }, { value: "any", label: "Anywhere" }]} value={is(form.cities, me.city)} onChange={(v) => set({ cities: v === "mine" ? [me.city] : [] })} />
          )}
        </section>
        <Button variant="quiet" className="-ml-3" aria-expanded={more} onClick={() => setMore((open) => !open)}>
          More preferences <ChevronDown className={`h-4 w-4 ${more ? "rotate-180" : ""}`} aria-hidden="true" />
        </Button>
        {more && (
          <>
            <p className="text-sm text-stone-600">Age range decides who you see. Everything else ranks them, unless you mark it as essential. Leave a list empty if you&apos;re open to anyone.</p>
            <section className="card grid grid-cols-2 gap-4 p-5">
              <SelectField label="Shortest height" placeholder="Any height" value={form.minHeightCm} options={HEIGHTS} onChange={(minHeightCm) => set({ minHeightCm, maxHeightCm: minHeightCm && form.maxHeightCm && Number(form.maxHeightCm) < Number(minHeightCm) ? minHeightCm : form.maxHeightCm })} />
              <SelectField label="Tallest height" placeholder="Any height" value={form.maxHeightCm} options={HEIGHTS} onChange={(maxHeightCm) => set({ maxHeightCm, minHeightCm: maxHeightCm && form.minHeightCm && Number(form.minHeightCm) > Number(maxHeightCm) ? maxHeightCm : form.minHeightCm })} />
            </section>
            <section className="card space-y-4 p-5">
              <ChipGroup label="Religion" options={RELIGIONS} selected={form.religions} onChange={(religions) => set({ religions })} />
              {form.religions.length > 0 && <Switch label="Religion is essential" description="Hide everyone who doesn't fit this." checked={form.mustHaveReligion} onChange={(mustHaveReligion) => set({ mustHaveReligion })} />}
              <Picked label="Communities" choose="Choose communities" selected={form.communities} onChange={(communities) => set({ communities })} onOpen={() => setPicking("community")} />
            </section>
            <section className="card space-y-4 p-5">
              <Picked label="Cities" choose="Choose cities" selected={form.cities} onChange={(cities) => set({ cities })} onOpen={() => setPicking("city")} />
              {form.cities.length > 0 && <Switch label="City is essential" description="Hide everyone who doesn't fit this." checked={form.mustHaveLocation} onChange={(mustHaveLocation) => set({ mustHaveLocation })} />}
            </section>
            <section className="card space-y-5 p-5">
              <ChipGroup label="Marital status" options={MARITAL_STATUSES} selected={form.maritalStatuses} onChange={(maritalStatuses) => set({ maritalStatuses })} />
              <ChipGroup label="Education" options={EDUCATIONS} selected={form.educations} onChange={(educations) => set({ educations })} />
              <ChipGroup label="Diet" options={DIETS} selected={form.diets} onChange={(diets) => set({ diets })} />
              <TextField label="Minimum yearly income in lakhs (optional)" type="number" inputMode="numeric" min={0} max={500} value={form.minIncomeLakhs} onChange={(minIncomeLakhs) => set({ minIncomeLakhs })} className="max-w-xs" />
            </section>
          </>
        )}
      </div>
      <div className="sticky bottom-[calc(60px+env(safe-area-inset-bottom))] -mx-4 mt-5 border-t border-stone-200 bg-canvas/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0 lg:mx-0 lg:px-0">
        <FormError message={error} className="mb-3" />
        <Button type="submit" busy={busy} className="w-full sm:w-auto sm:px-8">Save preferences</Button>
      </div>
      {picking === "community" && <PickerSheet title="Communities" multi options={COMMUNITY_CHOICES} selected={form.communities} onChange={(communities) => set({ communities })} onClose={() => setPicking(null)} />}
      {picking === "city" && <PickerSheet title="Cities" multi common={CITIES} source={searchCities} searchLabel="Search for a city or town" selected={form.cities} onChange={(cities) => set({ cities })} onClose={() => setPicking(null)} />}
      {leaving && (
        <Sheet title="Save your changes?" size="sm" onClose={() => setLeaving(null)}>
          <div className="flex justify-end gap-2 p-5">
            <Button variant="secondary" onClick={() => { const { go } = leaving; setLeaving(null); guard.current = null; pass(go); }}>Discard</Button>
            <Button onClick={() => { const { go } = leaving; setLeaving(null); void save(go); }}>Save</Button>
          </div>
        </Sheet>
      )}
    </form>
  );
}
