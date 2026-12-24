"use client";

import { useEffect, useRef, useState } from "react";
import {
  CHILDREN, COMMON_MOTHER_TONGUES, COMMUNITIES_BY_RELIGION, communityLabel, DIETS, dietLabel, DRINK_SMOKE, EDUCATIONS,
  FAMILY_TYPES, FAMILY_VALUES, INDIA_STATES, MARITAL_STATUSES, maritalStatusLabel, MOTHER_TONGUES, NEVER_MARRIED,
  PREFER_NOT_TO_SAY, PROFESSION_QUICK, PROFESSION_SUGGESTIONS, RELIGIONS,
} from "@/lib/constants";
import { formatHeight, safeJsonArray } from "@/lib/matching";
import { INTEREST_COUNT, INTEREST_LENGTH } from "@/lib/field-errors";
import { formatPhone, normalisePhone, PHONE_MESSAGE } from "@/lib/phone";
import { aboutDraft, answered, communityRule, LIVE_REQUIREMENTS, type TierProfile } from "@/lib/profile-tiers";
import { voice as voiceFor, type Voice, type VoiceMode } from "@/lib/voice";
import { PlaceField, type PickedPlace, type PlaceOffer } from "../PlaceField";
import { Button, ChoiceGroup, DateOfBirthField, Field, PickerField, revealAbove, Sheet, TextField } from "../ui";
import type { BiodataCandidate } from "../BiodataModal";

// 4'6" to 7'2", inside the API's 120 to 220 cm limits.
export const HEIGHTS = Array.from({ length: 33 }, (_, i) => Math.round((54 + i) * 2.54)).map((cm) => ({
  value: String(cm),
  label: formatHeight(cm),
}));

export function profileDraft(p: BiodataCandidate & { accountName?: string | null }) {
  // A height that was never chosen stays empty, so the control shows "Choose". A stored height
  // snaps to the nearest one on the list, so the list always shows it.
  const height = answered(p, "heightCm")
    ? HEIGHTS.reduce((a, b) => (Math.abs(Number(b.value) - p.heightCm) < Math.abs(Number(a.value) - p.heightCm) ? b : a)).value
    : "";
  // An account that still carries the profile's name has no holder's name of its own yet.
  const account = (p.accountName ?? "").trim();
  return {
    fullName: p.fullName,
    accountName: account.toLowerCase() === p.fullName.trim().toLowerCase() ? "" : account,
    managedByLabel: p.managedByLabel,
    gender: p.gender,
    dateOfBirth: p.dateOfBirth ?? "",
    /** Why the three date boxes do not make a date yet. Never sent. */
    dobProblem: "",
    heightCm: height,
    // Empty text means "not answered" for this and for family type, family values, diet, drinking and smoking.
    maritalStatus: p.maritalStatus,
    children: p.children ?? "",
    motherTongue: p.motherTongue,
    religion: p.religion,
    community: p.community,
    city: p.city,
    /** The id of a town picked from the list on this visit. */
    cityId: "",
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
    contactPhone: formatPhone(p.contactPhone),
    contactEmail: p.contactEmail || "",
  };
}

export type Draft = ReturnType<typeof profileDraft>;
export type FieldKey = Exclude<keyof Draft, "dobProblem" | "cityId">;
export type Errors = Partial<Record<FieldKey, string>>;

export const BLANK_DRAFT: Draft = {
  fullName: "", accountName: "", managedByLabel: "Bureau", gender: "", dateOfBirth: "", dobProblem: "", heightCm: "", maritalStatus: "",
  children: "", motherTongue: "", religion: "", community: "", city: "", cityId: "", state: "", country: "India", education: "",
  college: "", profession: "", company: "", annualIncomeLakhs: "", familyType: "", familyValues: "", fatherOccupation: "",
  motherOccupation: "", siblingsCount: "", diet: "", drinking: "", smoking: "", about: "", hobbies: "", contactPhone: "",
  contactEmail: "",
};

/** "birth" holds no fields of its own here: it is the block in BirthDetails. */
export type SectionKey = "basics" | "birth" | "background" | "work" | "about" | "family" | "lifestyle" | "contact";

export const SECTION_KEYS: SectionKey[] = ["basics", "birth", "background", "work", "about", "family", "lifestyle", "contact"];

export const SECTIONS: Record<SectionKey, { title: string; intro: string; keys: FieldKey[] }> = {
  basics: {
    title: "Basics",
    intro: "These appear at the top of the profile.",
    keys: ["fullName", "gender", "dateOfBirth", "managedByLabel", "accountName", "maritalStatus", "children", "heightCm"],
  },
  birth: { title: "Birth details and horoscope", intro: "", keys: [] },
  background: { title: "Religion and community", intro: "Families usually look for these first.", keys: ["religion", "community", "motherTongue"] },
  work: { title: "Home, education and work", intro: "", keys: ["city", "state", "country", "education", "college", "profession", "company", "annualIncomeLakhs"] },
  about: { title: "About", intro: "This is the part people remember.", keys: ["about", "hobbies"] },
  family: { title: "Family", intro: "All of this is optional.", keys: ["familyType", "familyValues", "fatherOccupation", "motherOccupation", "siblingsCount"] },
  lifestyle: { title: "Lifestyle", intro: "", keys: ["diet", "drinking", "smoking"] },
  contact: { title: "Contact", intro: "Hidden from everyone until you both say yes, unless you choose otherwise.", keys: ["contactPhone", "contactEmail", "accountName"] },
};

/** The section's heading in the words of the person filling it in. */
export const sectionTitle = (key: SectionKey, v: Voice) => (key === "about" ? v.aboutTitle : SECTIONS[key].title);

const NULLABLE: FieldKey[] = ["college", "company", "fatherOccupation", "motherOccupation", "contactEmail", "familyType", "familyValues", "drinking", "smoking"];
/** Left out while empty: sending a blank or a 0 would state a fact nobody gave. */
const OMIT_EMPTY: FieldKey[] = ["accountName", "gender", "dateOfBirth", "heightCm", "maritalStatus", "diet", "religion", "motherTongue", "city", "education", "profession"];

/** Converts fields of the form into the API's types. */
export function draftPayload(keys: readonly FieldKey[], draft: Draft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(keys)) {
    const value = draft[key];
    if (OMIT_EMPTY.includes(key) && !value.trim()) continue;
    if (key === "siblingsCount") out[key] = value === "" ? null : Number(value);
    else if (key === "heightCm") out[key] = Number(value);
    else if (key === "annualIncomeLakhs") out[key] = Math.max(0, Math.round(Number(value) || 0));
    else if (key === "children") out[key] = draft.maritalStatus === NEVER_MARRIED ? null : value || null;
    else if (key === "hobbies") out[key] = value.split(",").map((h) => h.trim()).filter(Boolean);
    else if (key === "contactPhone") out[key] = normalisePhone(value) ?? (value.trim() || null);
    else if (NULLABLE.includes(key)) out[key] = value.trim() || null;
    else out[key] = value;
  }
  if (keys.includes("city") && draft.cityId) out.cityId = Number(draft.cityId);
  return out;
}

export const sectionPayload = (section: SectionKey, draft: Draft) => draftPayload(SECTIONS[section].keys, draft);

/** The draft as the tier list reads a profile. */
export function tierOf(draft: Draft): TierProfile {
  return {
    ...draft,
    heightCm: Number(draft.heightCm) || 0,
    siblingsCount: draft.siblingsCount === "" ? -1 : Number(draft.siblingsCount),
    annualIncomeLakhs: Number(draft.annualIncomeLakhs) || 0,
    children: draft.children || null,
    hobbies: JSON.stringify(draft.hobbies.split(",").map((h) => h.trim()).filter(Boolean)),
  };
}

const MESSAGES: Partial<Record<FieldKey, string>> = {
  fullName: "Enter the full name.",
  accountName: "Enter your own name.",
  gender: "Select bride or groom.",
  managedByLabel: "Select who this profile is for.",
  state: "Select a state.",
  familyType: "Select a family type.",
  familyValues: "Select family values.",
  siblingsCount: "Select the number of brothers and sisters.",
  drinking: "Select an answer about drinking.",
  smoking: "Select an answer about smoking.",
};

/** The messages to show for these fields, in the order given. Empty when the form can be sent. */
export function validateDraft(
  keys: readonly FieldKey[],
  draft: Draft,
  required: ReadonlySet<FieldKey>,
  options: { aboutMin?: number; voice?: VoiceMode } = {}
): Errors {
  const errors: Errors = {};
  const profile = tierOf(draft);
  for (const key of keys) {
    if (key === "contactPhone") {
      if (draft.contactPhone.trim() && !normalisePhone(draft.contactPhone)) errors.contactPhone = PHONE_MESSAGE;
      continue;
    }
    if (key === "hobbies") {
      const list = draft.hobbies.split(",").map((h) => h.trim()).filter(Boolean);
      if (list.some((h) => h.length > 50)) errors.hobbies = INTEREST_LENGTH;
      else if (list.length > 30) errors.hobbies = INTEREST_COUNT;
      continue;
    }
    if (key === "annualIncomeLakhs") {
      // Rupees typed where lakhs are asked: the server takes no more than this.
      if (Number(draft.annualIncomeLakhs) > 100000) errors.annualIncomeLakhs = "Enter the yearly income in lakhs, for example 12.";
      continue;
    }
    if (key === "dateOfBirth" && draft.dobProblem) errors.dateOfBirth = draft.dobProblem;
    if (!required.has(key)) continue;
    if (key === "about") {
      if (options.aboutMin && draft.about.trim().length < options.aboutMin) {
        const v = voiceFor(draft, options.voice);
        errors.about = `Write at least ${options.aboutMin} characters about ${v.kind === "self" ? "yourself" : v.who} to finish.`;
      }
      continue;
    }
    const rule = LIVE_REQUIREMENTS.find((item) => item.key === key);
    if (rule) {
      if (!rule.met(profile)) errors[key] = rule.message(profile);
    } else if (!String(draft[key]).trim()) {
      errors[key] ??= key === "dateOfBirth" ? "Enter the date of birth." : MESSAGES[key];
    }
  }
  return errors;
}

const CREATED_FOR = [
  { value: "Self", label: "Myself" },
  { value: "Parent", label: "Parent" },
  { value: "Sibling", label: "Brother or sister" },
  { value: "Relative", label: "Relative" },
  { value: "Friend", label: "Friend" },
];
const BRIDE_GROOM = [{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }];
const FIRST_RELIGIONS = RELIGIONS.slice(0, 6);
const MORE = "__more";

interface Props {
  section: SectionKey;
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  /** "member" addresses the person or their relative; "staff" is for bureau and admin forms. */
  voice?: VoiceMode;
  errors?: Errors;
  /** Shows these fields in place of the section's own. */
  fields?: readonly FieldKey[];
  /** Clients of a bureau are always labelled as such, so the choice is hidden. */
  byBureau?: boolean;
  /** The stored place of birth, offered as the current city when it is a town in India. */
  birthPlace?: string | null;
}

function Religion({ draft, set, error }: { draft: Draft; set: Props["set"]; error?: string }) {
  const [more, setMore] = useState(false);
  const open = more || (draft.religion !== "" && !FIRST_RELIGIONS.includes(draft.religion));
  return (
    <ChoiceGroup
      label="Religion"
      error={error}
      options={open ? (draft.religion && !RELIGIONS.includes(draft.religion) ? [...RELIGIONS, draft.religion] : RELIGIONS) : [...FIRST_RELIGIONS, { value: MORE, label: "More" }]}
      value={draft.religion}
      selectOnMove={false}
      // The lists differ, so another religion starts without the old community.
      onChange={(religion) => (religion === MORE ? setMore(true) : religion !== draft.religion && set({ religion, community: "" }))}
    />
  );
}

function Community({ draft, set, error }: { draft: Draft; set: Props["set"]; error?: string }) {
  const rule = communityRule(draft.religion);
  if (rule === "hidden") return null;
  const label = communityLabel(draft.religion);
  if (rule === "optional") {
    return <TextField label={`${label} (optional)`} value={draft.community === PREFER_NOT_TO_SAY ? "" : draft.community} onChange={(community) => set({ community })} maxLength={100} error={error} />;
  }
  const withheld = draft.community === PREFER_NOT_TO_SAY;
  return (
    <div>
      <PickerField
        label={label}
        error={error}
        value={withheld ? "" : draft.community}
        placeholder={withheld ? PREFER_NOT_TO_SAY : "Choose"}
        options={COMMUNITIES_BY_RELIGION[draft.religion]}
        other
        otherLabel="Type the community"
        otherMax={100}
        onChange={(community) => set({ community })}
      />
      <button type="button" className="link mt-1 min-h-[44px]" aria-pressed={withheld} onClick={() => set({ community: PREFER_NOT_TO_SAY })}>{PREFER_NOT_TO_SAY}</button>
    </div>
  );
}

function cityPatch(place: PickedPlace): Partial<Draft> {
  if (place.kind === "outside") return { city: place.name, cityId: "", state: "", country: place.country };
  if (place.kind === "unknown") return {};
  return { city: place.name, cityId: place.kind === "listed" && place.id ? String(place.id) : "", state: place.state, country: "India" };
}

/** "Born in Sangli. Use Sangli", when the place of birth is a town in India. */
export function bornOffer(birthPlace: string | null | undefined): PlaceOffer | undefined {
  const [name, state, ...rest] = (birthPlace ?? "").split(",").map((s) => s.trim());
  if (!name || rest.length || !state || !INDIA_STATES.includes(state)) return undefined;
  return { label: `Born in ${name}. Use ${name}`, place: { kind: "listed", name, state, label: `${name}, ${state}`, id: null } };
}

function About({ draft, set, v, error, interestsError }: { draft: Draft; set: Props["set"]; v: Voice; error?: string; interestsError?: string }) {
  const [confirming, setConfirming] = useState(false);
  const length = draft.about.trim().length;
  const start = () => {
    setConfirming(false);
    set({ about: aboutDraft(tierOf(draft), v) });
  };
  const hint = length === 0
      ? "A few lines help families decide. Leave out phone numbers and addresses."
      : length < 40
        ? `${40 - length} more to reach 40 characters.`
        : `${length} of 1,500 characters. Leave out phone numbers and addresses.`;
  return (
    <div className="space-y-4">
      <div>
        <Field label={v.aboutLabel} hint={hint} error={error}>
          {(id, aria) => (
            <textarea id={id} {...aria} rows={6} maxLength={1500} className="input" value={draft.about} onChange={(e) => set({ about: e.target.value })} placeholder={v.kind === "self" ? "What does a good Sunday look like? What matters at home? Who are you hoping to meet?" : undefined} />
          )}
        </Field>
        <Button variant="secondary" className="mt-2" onClick={() => (draft.about.trim() ? setConfirming(true) : start())}>Start with a draft</Button>
      </div>
      <TextField label="Interests (optional)" value={draft.hobbies} onChange={(hobbies) => set({ hobbies })} placeholder="Trekking, Carnatic music, baking" hint="Separate with commas." error={interestsError} />
      {confirming && (
        <Sheet title="Replace what is written?" size="sm" onClose={() => setConfirming(false)}>
          <div className="flex justify-end gap-2 p-5">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Keep it</Button>
            <Button onClick={start}>Replace</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** One renderer per field, used by every screen that edits a profile. */
export function SectionFields({ section, draft, set, voice = "member", errors = {}, fields, byBureau = false, birthPlace }: Props) {
  const v = voiceFor(draft, voice);
  const staff = voice === "staff";
  const own = !staff && draft.managedByLabel === "Self";
  const children = useRef<HTMLDivElement>(null);
  const married = draft.maritalStatus !== "" && draft.maritalStatus !== NEVER_MARRIED;
  const wasMarried = useRef(married);
  useEffect(() => {
    if (married && !wasMarried.current) revealAbove(children.current);
    wasMarried.current = married;
  }, [married]);

  const render = (key: FieldKey): React.ReactNode => {
    const error = errors[key];
    switch (key) {
      case "fullName":
        return <TextField label="Full name" value={draft.fullName} onChange={(fullName) => set({ fullName })} maxLength={100} autoComplete={own ? "name" : "off"} autoCapitalize="words" autoCorrect="off" spellCheck={false} error={error} />;
      case "gender":
        return <ChoiceGroup label="Bride or groom?" options={BRIDE_GROOM} value={draft.gender} onChange={(gender) => set({ gender })} error={error} />;
      case "dateOfBirth":
        return <DateOfBirthField value={draft.dateOfBirth} onChange={(dateOfBirth, dobProblem) => set({ dateOfBirth, dobProblem })} hint="Others see only the age until a match." autoFill={own} error={error} />;
      case "managedByLabel":
        return byBureau ? null : <ChoiceGroup label="Who is this profile for?" options={CREATED_FOR} value={draft.managedByLabel} onChange={(managedByLabel) => set({ managedByLabel })} error={error} />;
      case "accountName":
        return staff || byBureau || draft.managedByLabel === "Self" ? null : (
          <TextField label="Your own name" hint="Shown as the contact person after a match." value={draft.accountName} onChange={(accountName) => set({ accountName })} maxLength={100} autoComplete="name" error={error} />
        );
      case "maritalStatus":
        return <ChoiceGroup label="Marital status" options={MARITAL_STATUSES.map((s) => ({ value: s, label: maritalStatusLabel(s) }))} value={draft.maritalStatus} onChange={(maritalStatus) => set({ maritalStatus })} error={error} />;
      case "children":
        return married ? (
          <div ref={children}>
            <ChoiceGroup label="Any children?" options={CHILDREN.map((c) => ({ value: c.value, label: c.value === "WITH_ME" ? v.childrenWith : c.label }))} value={draft.children} onChange={(value) => set({ children: value })} error={error} />
          </div>
        ) : null;
      case "heightCm":
        return <PickerField label="Height" options={HEIGHTS} value={draft.heightCm} onChange={(heightCm) => set({ heightCm })} startAt={draft.gender === "Male" ? "168" : "152"} error={error} />;
      case "religion":
        return <Religion draft={draft} set={set} error={error} />;
      case "community":
        return <Community draft={draft} set={set} error={error} />;
      case "motherTongue":
        return <PickerField label="Mother tongue" options={MOTHER_TONGUES.filter((t) => t !== "Other")} common={COMMON_MOTHER_TONGUES} other otherLabel="Type the language" value={draft.motherTongue} onChange={(motherTongue) => set({ motherTongue })} error={error} />;
      case "city": {
        const region = draft.country && draft.country !== "India" ? draft.country : draft.state;
        const shown = draft.city && region && region !== draft.city ? `${draft.city}, ${region}` : draft.city;
        return <PlaceField kind="city" label={v.whereQuestion} value={shown} offer={bornOffer(birthPlace)} onPick={(place) => set(cityPatch(place))} error={error ?? errors.state ?? errors.country} />;
      }
      // Filled from the city.
      case "state":
      case "country":
        return null;
      case "education":
        return <PickerField label="Highest education" options={EDUCATIONS} value={draft.education} onChange={(education) => set({ education })} error={error} />;
      case "college":
        return <TextField label="College (optional)" value={draft.college} onChange={(college) => set({ college })} maxLength={160} error={error} />;
      case "profession":
        return (
          <div>
            <Field label={v.workQuestion} error={error}>
              {(id, aria) => (
                <>
                  <input id={id} {...aria} className="input" list={`${id}-work`} maxLength={120} autoComplete="off" value={draft.profession} onChange={(e) => set({ profession: e.target.value })} />
                  <datalist id={`${id}-work`}>{PROFESSION_SUGGESTIONS.map((p) => <option key={p} value={p} />)}</datalist>
                </>
              )}
            </Field>
            <div className="mt-2 flex flex-wrap gap-2">
              {PROFESSION_QUICK.map((p) => (
                <button key={p} type="button" aria-pressed={draft.profession === p} className={`${draft.profession === p ? "btn-primary" : "btn-secondary"} !rounded-full`} onClick={() => set({ profession: p })}>{p}</button>
              ))}
            </div>
          </div>
        );
      case "company":
        return <TextField label="Company (optional)" value={draft.company} onChange={(company) => set({ company })} maxLength={160} error={error} />;
      case "annualIncomeLakhs":
        return <TextField label="Yearly income in lakhs (optional)" type="number" inputMode="numeric" min={0} max={100000} step={1} value={draft.annualIncomeLakhs} onChange={(annualIncomeLakhs) => set({ annualIncomeLakhs })} hint="Leave empty to keep income off the profile." error={error} />;
      case "about":
        return <About draft={draft} set={set} v={v} error={error} interestsError={errors.hobbies} />;
      // Drawn with the about text.
      case "hobbies":
        return null;
      case "familyType":
        return <ChoiceGroup label="Family type" options={FAMILY_TYPES} value={draft.familyType} onChange={(familyType) => set({ familyType })} error={error} />;
      case "familyValues":
        return <ChoiceGroup label="Family values" options={FAMILY_VALUES} value={draft.familyValues} onChange={(familyValues) => set({ familyValues })} error={error} />;
      case "fatherOccupation":
        return <TextField label="Father's occupation (optional)" value={draft.fatherOccupation} onChange={(fatherOccupation) => set({ fatherOccupation })} maxLength={120} error={error} />;
      case "motherOccupation":
        return <TextField label="Mother's occupation (optional)" value={draft.motherOccupation} onChange={(motherOccupation) => set({ motherOccupation })} maxLength={120} error={error} />;
      case "siblingsCount":
        return (
          <ChoiceGroup
            label="Brothers and sisters"
            options={[{ value: "0", label: "None" }, { value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4 or more" }]}
            value={Number(draft.siblingsCount) > 4 ? "4" : draft.siblingsCount}
            onChange={(siblingsCount) => set({ siblingsCount })}
            error={error}
          />
        );
      case "diet":
        return <ChoiceGroup label="Diet" options={DIETS.map((d) => ({ value: d, label: dietLabel(d) }))} value={draft.diet} onChange={(diet) => set({ diet })} error={error} />;
      case "drinking":
        return <ChoiceGroup label="Drinking" options={DRINK_SMOKE} value={draft.drinking} onChange={(drinking) => set({ drinking })} error={error} />;
      case "smoking":
        return <ChoiceGroup label="Smoking" options={DRINK_SMOKE} value={draft.smoking} onChange={(smoking) => set({ smoking })} error={error} />;
      case "contactPhone":
        return <TextField label={v.phoneLabel} type="tel" autoComplete={staff ? "off" : "tel"} value={draft.contactPhone} onChange={(contactPhone) => set({ contactPhone })} hint={v.phoneHintFull} maxLength={24} error={error} />;
      case "contactEmail":
        return <TextField label="Contact email (optional)" type="email" autoComplete={staff ? "off" : "email"} value={draft.contactEmail} onChange={(contactEmail) => set({ contactEmail })} maxLength={254} error={error} />;
    }
  };

  const keys = fields ?? SECTIONS[section].keys;
  return (
    <div className="space-y-5">
      {keys.map((key) => {
        const node = render(key);
        return node === null ? null : <div key={key}>{node}</div>;
      })}
    </div>
  );
}

/** The fields a form insists on: who it is, and the answers already given or newly needed. */
export function requiredFor(keys: readonly FieldKey[], draft: Draft, initial: Draft): Set<FieldKey> {
  const required = new Set<FieldKey>(["fullName", "gender", "dateOfBirth", "managedByLabel"]);
  const before = tierOf(initial);
  for (const item of LIVE_REQUIREMENTS) {
    const key = item.key as FieldKey;
    // What was answered cannot be blanked; what was never answered does not hold up other changes.
    if (keys.includes(key) && item.met(before)) required.add(key);
  }
  if (initial.managedByLabel === "Self" && draft.managedByLabel !== "Self") required.add("accountName");
  return required;
}
