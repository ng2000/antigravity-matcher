"use client";

import {
  CITIES,
  CITY_STATE,
  COMMUNITIES,
  DIETS,
  DRINK_SMOKE,
  EDUCATIONS,
  FAMILY_TYPES,
  FAMILY_VALUES,
  MANAGED_BY,
  MARITAL_STATUSES,
  MOTHER_TONGUES,
  RELIGIONS,
} from "@/lib/constants";
import { formatHeight, safeJsonArray } from "@/lib/matching";
import { answered } from "@/lib/profile-tiers";
import { Field, SelectField, Switch, TextField } from "../ui";
import type { BiodataCandidate } from "../BiodataModal";

// 4'6" to 7'2", inside the API's 120 to 220 cm limits.
export const HEIGHTS = Array.from({ length: 33 }, (_, i) => Math.round((54 + i) * 2.54)).map((cm) => ({
  value: String(cm),
  label: formatHeight(cm),
}));

export function profileDraft(p: BiodataCandidate) {
  // A height that was never chosen stays empty, so the control shows "Choose". A stored height
  // snaps to the nearest one on the list, so the select always shows it.
  const height = answered(p, "heightCm")
    ? HEIGHTS.reduce((a, b) => (Math.abs(Number(b.value) - p.heightCm) < Math.abs(Number(a.value) - p.heightCm) ? b : a)).value
    : "";
  return {
    fullName: p.fullName,
    managedByLabel: p.managedByLabel,
    gender: p.gender,
    dateOfBirth: p.dateOfBirth,
    heightCm: height,
    // Empty text means "not answered" for this and for family type, family values, diet, drinking and smoking.
    maritalStatus: p.maritalStatus,
    motherTongue: p.motherTongue,
    religion: p.religion,
    community: p.community,
    city: p.city,
    state: p.state,
    country: p.country || "India",
    education: p.education,
    college: p.college || "",
    profession: p.profession,
    company: p.company || "",
    annualIncomeLakhs: p.annualIncomeLakhs ? String(p.annualIncomeLakhs) : "",
    familyType: p.familyType,
    familyValues: p.familyValues,
    fatherOccupation: p.fatherOccupation || "",
    motherOccupation: p.motherOccupation || "",
    siblingsCount: answered(p, "siblingsCount") ? String(p.siblingsCount) : "",
    diet: p.diet,
    drinking: p.drinking,
    smoking: p.smoking,
    about: p.about,
    hobbies: safeJsonArray(p.hobbies).join(", "),
    contactPhone: p.contactPhone || "",
    contactEmail: p.contactEmail || "",
    birthTime: p.birthTime || "",
    birthPlace: p.birthPlace || "",
    manglik: p.manglik || "",
    gotra: p.gotra || "",
    rashi: p.rashi || "",
    nakshatra: p.nakshatra || "",
    shareHoroscope: p.shareHoroscope ? "1" : "",
  };
}

export type Draft = ReturnType<typeof profileDraft>;

export const BLANK_DRAFT: Draft = {
  fullName: "", managedByLabel: "Bureau", gender: "", dateOfBirth: "", heightCm: "", maritalStatus: "", motherTongue: "",
  religion: "", community: "", city: "", state: "", country: "India", education: "", college: "", profession: "", company: "",
  annualIncomeLakhs: "", familyType: "", familyValues: "", fatherOccupation: "", motherOccupation: "", siblingsCount: "",
  diet: "", drinking: "", smoking: "", about: "", hobbies: "", contactPhone: "", contactEmail: "",
  birthTime: "", birthPlace: "", manglik: "", gotra: "", rashi: "", nakshatra: "", shareHoroscope: "",
};
export type SectionKey = "basics" | "roots" | "career" | "family" | "about" | "horoscope" | "contact";

export const SECTIONS: Record<SectionKey, { title: string; intro: string; keys: (keyof Draft)[] }> = {
  basics: {
    title: "The basics",
    intro: "These appear at the top of the profile.",
    keys: ["fullName", "managedByLabel", "gender", "dateOfBirth", "heightCm", "maritalStatus"],
  },
  roots: {
    title: "Roots and home",
    intro: "Community and location help families find each other.",
    keys: ["religion", "community", "motherTongue", "city", "state", "country"],
  },
  career: {
    title: "Education and work",
    intro: "College, company and income are optional.",
    keys: ["education", "college", "profession", "company", "annualIncomeLakhs"],
  },
  family: {
    title: "Family",
    intro: "A little about the people at home.",
    keys: ["familyType", "familyValues", "fatherOccupation", "motherOccupation", "siblingsCount"],
  },
  about: {
    title: "In your words",
    intro: "This is the part people remember.",
    keys: ["about", "hobbies", "diet", "drinking", "smoking"],
  },
  horoscope: {
    title: "Horoscope",
    intro: "Optional. Add the birth time and place and we work out the rest.",
    keys: ["birthTime", "birthPlace", "gotra", "shareHoroscope"],
  },
  contact: {
    title: "Contact details",
    intro: "Hidden from everyone until you both say yes, unless you choose otherwise.",
    keys: ["contactPhone", "contactEmail"],
  },
};

const NULLABLE: (keyof Draft)[] = ["college", "company", "fatherOccupation", "motherOccupation", "contactPhone", "contactEmail", "birthTime", "birthPlace", "manglik", "gotra", "rashi", "nakshatra"];

/**
 * Converts one section of the form into the API's types. A height or a number of brothers and
 * sisters that was not chosen is left out: sending 0 would state a fact nobody gave.
 */
export function sectionPayload(section: SectionKey, draft: Draft): Record<string, unknown> {
  return Object.fromEntries(
    SECTIONS[section].keys.flatMap((key): [string, unknown][] => {
      const value = draft[key];
      if (key === "heightCm" || key === "siblingsCount") return value.trim() === "" ? [] : [[key, Math.round(Number(value) || 0)]];
      if (key === "annualIncomeLakhs") return [[key, Math.round(Number(value) || 0)]];
      if (key === "shareHoroscope") return [[key, value === "1"]];
      if (key === "hobbies") return [[key, value.split(",").map((h) => h.trim()).filter(Boolean)]];
      if (NULLABLE.includes(key)) return [[key, value.trim() || null]];
      return [[key, value]];
    })
  );
}

export function SectionFields({
  section,
  draft,
  set,
  byBureau = false,
}: {
  section: SectionKey;
  /** Clients of a bureau are always labelled as such, so the choice is hidden. */
  byBureau?: boolean;
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
}) {
  const grid = "grid gap-4 sm:grid-cols-2";
  if (section === "basics") {
    return (
      <div className={grid}>
        <TextField label="Full name" value={draft.fullName} onChange={(fullName) => set({ fullName })} required minLength={2} maxLength={100} autoComplete="off" className="sm:col-span-2" />
        <SelectField label="Profile is for a" placeholder="Choose" required value={draft.gender} options={[{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }]} onChange={(gender) => set({ gender })} />
        {!byBureau && <SelectField label="Created by" value={draft.managedByLabel} options={MANAGED_BY} onChange={(managedByLabel) => set({ managedByLabel })} />}
        <TextField label="Date of birth" type="date" value={draft.dateOfBirth} onChange={(dateOfBirth) => set({ dateOfBirth })} required hint="Others see only the age." />
        <SelectField label="Height" placeholder="Choose" required value={draft.heightCm} options={HEIGHTS} onChange={(heightCm) => set({ heightCm })} />
        <SelectField label="Marital status" placeholder="Choose" required value={draft.maritalStatus} options={MARITAL_STATUSES} onChange={(maritalStatus) => set({ maritalStatus })} />
      </div>
    );
  }
  if (section === "roots") {
    return (
      <div className={grid}>
        <SelectField label="Religion" value={draft.religion} options={RELIGIONS} placeholder="Choose" required onChange={(religion) => set({ religion })} />
        <SelectField label="Community" value={draft.community} options={COMMUNITIES} placeholder="Choose" required onChange={(community) => set({ community })} />
        <SelectField label="Mother tongue" value={draft.motherTongue} options={MOTHER_TONGUES} placeholder="Choose" required onChange={(motherTongue) => set({ motherTongue })} />
        <Field label="City" hint="Pick from the list or type your own.">
          {(id) => (
            <>
              <input id={id} className="input" list={`${id}-cities`} required maxLength={100} value={draft.city} onChange={(e) => { const city = e.target.value; set({ city, ...(CITY_STATE[city] ? { state: CITY_STATE[city], country: "India" } : {}) }); }} />
              <datalist id={`${id}-cities`}>{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
            </>
          )}
        </Field>
        <TextField label="State" value={draft.state} onChange={(state) => set({ state })} required maxLength={100} />
        <TextField label="Country" value={draft.country} onChange={(country) => set({ country })} required maxLength={100} />
      </div>
    );
  }
  if (section === "career") {
    return (
      <div className={grid}>
        <SelectField label="Highest education" value={draft.education} options={EDUCATIONS} placeholder="Choose" required onChange={(education) => set({ education })} />
        <TextField label="College (optional)" value={draft.college} onChange={(college) => set({ college })} maxLength={160} />
        <TextField label="Profession" value={draft.profession} onChange={(profession) => set({ profession })} required maxLength={120} placeholder="e.g. Civil engineer" />
        <TextField label="Company (optional)" value={draft.company} onChange={(company) => set({ company })} maxLength={160} />
        <TextField label="Yearly income in lakhs (optional)" type="number" inputMode="numeric" min={0} max={100000} step={1} value={draft.annualIncomeLakhs} onChange={(annualIncomeLakhs) => set({ annualIncomeLakhs })} hint="Leave empty to show “Not disclosed”." />
      </div>
    );
  }
  if (section === "family") {
    return (
      <div className={grid}>
        <SelectField label="Family type" placeholder="Choose" required value={draft.familyType} options={FAMILY_TYPES} onChange={(familyType) => set({ familyType })} />
        <SelectField label="Family values" placeholder="Choose" required value={draft.familyValues} options={FAMILY_VALUES} onChange={(familyValues) => set({ familyValues })} />
        <TextField label="Father's occupation (optional)" value={draft.fatherOccupation} onChange={(fatherOccupation) => set({ fatherOccupation })} maxLength={120} />
        <TextField label="Mother's occupation (optional)" value={draft.motherOccupation} onChange={(motherOccupation) => set({ motherOccupation })} maxLength={120} />
        <SelectField label="Brothers and sisters" placeholder="Choose" required value={draft.siblingsCount} options={Array.from({ length: 11 }, (_, i) => ({ value: String(i), label: i === 0 ? "None" : String(i) }))} onChange={(siblingsCount) => set({ siblingsCount })} />
      </div>
    );
  }
  if (section === "horoscope") {
    return (
      <div className={grid}>
        <TextField label="Birth time" type="time" value={draft.birthTime} onChange={(birthTime) => set({ birthTime })} hint="As exact as you can. An approximate time can change the manglik result." />
        <Field label="Birth place" hint="City or town.">
          {(id) => (
            <>
              <input id={id} className="input" list={`${id}-places`} maxLength={100} value={draft.birthPlace} onChange={(e) => set({ birthPlace: e.target.value })} />
              <datalist id={`${id}-places`}>{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
            </>
          )}
        </Field>
        <TextField label="Gotra (optional)" value={draft.gotra} onChange={(gotra) => set({ gotra })} maxLength={60} className="sm:col-span-2" />
        <p className="text-sm text-stone-600 sm:col-span-2">Rashi, nakshatra and manglik are worked out from the date, time and place of birth when you save.</p>
        <div className="sm:col-span-2">
          <Switch label="Show my horoscope to others" description="Off: nobody sees it. On: others see rashi, nakshatra, manglik and gotra, and a guna milan score with people who also share theirs. Birth time and place still wait for a match." checked={draft.shareHoroscope === "1"} onChange={(on) => set({ shareHoroscope: on ? "1" : "" })} />
        </div>
      </div>
    );
  }
  if (section === "about") {
    const length = draft.about.trim().length;
    return (
      <div className="space-y-4">
        <Field label="About" hint={length < 40 ? `At least 40 characters. ${40 - length} to go.` : `${length} of 1,500 characters. Leave out phone numbers and addresses.`}>
          {(id) => (
            <textarea id={id} rows={6} required minLength={40} maxLength={1500} className="input" value={draft.about} onChange={(e) => set({ about: e.target.value })} placeholder="What does a good Sunday look like? What matters at home? Who are you hoping to meet?" />
          )}
        </Field>
        <TextField label="Interests (optional)" value={draft.hobbies} onChange={(hobbies) => set({ hobbies })} placeholder="Trekking, Carnatic music, baking" hint="Separate with commas." />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Diet" placeholder="Choose" required value={draft.diet} options={DIETS} onChange={(diet) => set({ diet })} />
          <SelectField label="Drinking" placeholder="Choose" required value={draft.drinking} options={DRINK_SMOKE} onChange={(drinking) => set({ drinking })} />
          <SelectField label="Smoking" placeholder="Choose" required value={draft.smoking} options={DRINK_SMOKE} onChange={(smoking) => set({ smoking })} />
        </div>
      </div>
    );
  }
  return (
    <div className={grid}>
      <TextField label="Phone (optional)" type="tel" value={draft.contactPhone} onChange={(contactPhone) => set({ contactPhone })} placeholder="+91 98XXX XXXXX" maxLength={24} />
      <TextField label="Contact email (optional)" type="email" value={draft.contactEmail} onChange={(contactEmail) => set({ contactEmail })} maxLength={254} />
    </div>
  );
}
