"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  BIRTH_BANDS, BIRTH_MESSAGES, from24h, isBirthStatus, parentBand, readHour, formatTime, timeEcho, to24h, usesHoroscopeGate,
  type BirthStatus, type DayPart, type HoroscopeResult, type Period,
} from "@/lib/birth";
import { messageOf, request, RequestError } from "@/lib/client";
import { GOTRA_RELIGIONS } from "@/lib/constants";
import { voice as voiceFor, type VoiceMode } from "@/lib/voice";
import { PlaceField, type PickedPlace, type PlaceOffer } from "../PlaceField";
import { Button, ChoiceGroup, FormError, revealAbove, Segmented, TextField, useFieldMessages } from "../ui";
import type { MyProfile } from "./types";

/* ---------------------------------------------------------------- the answers */

/** The birth answers as the form holds them. */
export interface BirthValue {
  birthTimeStatus: string;
  hour: string;
  minute: string;
  period: Period | "";
  birthTimeBand: string;
  birthPlace: string;
  birthPlaceId: number | null;
  birthPlaceCountry: string;
  /** "I do not know the place" was tapped. */
  placeUnknown: boolean;
  /** "Born outside India" was opened and no city chosen. */
  outsidePending: boolean;
  gotra: string;
}

export interface BirthSubject {
  managedByLabel?: string | null;
  gender?: string | null;
  fullName?: string | null;
  religion?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  gotra?: string | null;
}

type StoredBirth = {
  birthTimeStatus?: string | null;
  birthTime?: string | null;
  birthTimeBand?: string | null;
  birthPlace?: string | null;
  gotra?: string | null;
};

export function birthValueOf(p: StoredBirth | null): BirthValue {
  const time = from24h(p?.birthTime);
  return {
    birthTimeStatus: p?.birthTimeStatus ?? "",
    hour: time ? String(time.hour) : "",
    minute: time ? String(time.minute).padStart(2, "0") : "",
    period: time?.period ?? "",
    birthTimeBand: p?.birthTimeBand ?? "",
    birthPlace: p?.birthPlace ?? "",
    birthPlaceId: null,
    birthPlaceCountry: "",
    placeUnknown: p?.birthTimeStatus === "EXACT" && !p?.birthPlace,
    outsidePending: false,
    gotra: p?.gotra ?? "",
  };
}

const asksGotra = (subject: BirthSubject) => GOTRA_RELIGIONS.includes(subject.religion ?? "") || Boolean(subject.gotra);

/** The fields a save sends. Nothing when the question has not been answered. */
export function birthPayload(value: BirthValue, subject: BirthSubject): Record<string, unknown> {
  const gotra = asksGotra(subject) ? { gotra: value.gotra.trim() || null } : {};
  const status = value.birthTimeStatus;
  if (!isBirthStatus(status)) return value.gotra.trim() ? gotra : {};
  if (status === "NOT_USED") return { birthTimeStatus: status, ...gotra };
  return {
    birthTimeStatus: status,
    ...(status === "EXACT" ? { birthTime: to24h(value.hour, value.minute, value.period) } : {}),
    ...(status === "ROUGH" || status === "UNKNOWN" ? { birthTimeBand: value.birthTimeBand || null } : {}),
    birthPlace: value.birthPlace || null,
    ...(value.birthPlaceId ? { birthPlaceId: value.birthPlaceId } : {}),
    ...(value.birthPlaceCountry ? { birthPlaceCountry: value.birthPlaceCountry } : {}),
    ...gotra,
  };
}

type BirthErrors = Partial<Record<"status" | "time" | "band" | "place", string>>;

function birthErrors(value: BirthValue, gate: boolean, required: boolean): BirthErrors {
  const status = value.birthTimeStatus;
  if (!status) return required ? { status: gate ? BIRTH_MESSAGES.gate : BIRTH_MESSAGES.status } : {};
  const out: BirthErrors = {};
  if (status === "EXACT") {
    if (!readHour(value.hour) || !/^([0-5]?\d)$/.test(value.minute)) out.time = BIRTH_MESSAGES.time;
    else if (!to24h(value.hour, value.minute, value.period)) out.time = BIRTH_MESSAGES.period;
    if (value.outsidePending) out.place = "Choose the city of birth from the list.";
    else if (!value.birthPlace && !value.placeUnknown) out.place = "Choose the place of birth from the list, or tap I do not know the place.";
  }
  if (status === "ROUGH" && !value.birthTimeBand) out.band = BIRTH_MESSAGES.band;
  return out;
}

/** What "Save and finish later" can send from an unsaved form: invalid answers are left out. */
export function savableBirth(value: BirthValue, subject: BirthSubject): Record<string, unknown> {
  const errors = birthErrors(value, false, false);
  const broken = Boolean(errors.time || errors.band) || value.outsidePending;
  return birthPayload(broken ? { ...value, birthTimeStatus: "" } : value, subject);
}

/** Moves to the first field with a message under it. */
export function focusFirstError(container: HTMLElement | null) {
  setTimeout(() => {
    const invalid = container?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const target = invalid?.matches("input, textarea, select, button") ? invalid : invalid?.querySelector<HTMLElement>("input, button");
    target?.focus();
    if (target) revealAbove(target);
  });
}

/* ---------------------------------------------------------------- the bottom bar */

/** Which bar the screen around the block shows (spec 3.4). */
export type BirthBar =
  | { kind: "save"; label: string; busy: boolean; run: () => void }
  | { kind: "followup" }
  | { kind: "share"; busy: "" | "keep" | "share"; keep: () => void; share: () => void }
  | { kind: "continue"; run: () => void };

function useBar(onBar: ((bar: BirthBar) => void) | undefined, key: string, make: () => BirthBar) {
  const latest = useRef(make);
  latest.current = make;
  useEffect(() => {
    if (!onBar || !key) return;
    const bar = latest.current();
    const call = (name: "run" | "keep" | "share") => () => {
      const now = latest.current() as unknown as Record<string, () => void>;
      now[name]?.();
    };
    if (bar.kind === "save" || bar.kind === "continue") onBar({ ...bar, run: call("run") });
    else if (bar.kind === "share") onBar({ ...bar, keep: call("keep"), share: call("share") });
    else onBar(bar);
  }, [key, onBar]);
}

/* ---------------------------------------------------------------- the question and its inputs */

const CHOICES: { value: BirthStatus; label: string; staff: string; sub: string }[] = [
  { value: "EXACT", label: "Yes, I know the time", staff: "Time known", sub: "" },
  { value: "ROUGH", label: "Only roughly", staff: "Only roughly", sub: "For example early morning or late evening" },
  { value: "UNKNOWN", label: "No, I do not know it", staff: "Time not known", sub: "You can add it later" },
  { value: "NOT_USED", label: "We do not use horoscopes", staff: "The family does not use horoscopes", sub: "Skip birth time and place" },
];

function TimeBoxes({ value, set, error }: { value: BirthValue; set: (patch: Partial<BirthValue>) => void; error?: string }) {
  const { aria, messages } = useFieldMessages(
    "Check the birth certificate, hospital papers or janam patri, or ask an elder. If you could be off by more than about half an hour, choose Only roughly.",
    error
  );
  const digits = (text: string) => text.replace(/\D/g, "").slice(0, 2);
  // 13 to 23 and 0 are read on the 24-hour clock.
  const hourPatch = (hour: string): Partial<BirthValue> => {
    const read = readHour(hour);
    return read?.period ? { hour: String(read.hour), period: read.period } : { hour };
  };
  const echo = timeEcho(to24h(value.hour, value.minute, value.period));
  return (
    <fieldset aria-describedby={aria["aria-describedby"]}>
      <legend className="sr-only">Time of birth</legend>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block w-20">
          <span className="label">Hour</span>
          <input
            className="input" inputMode="numeric" autoComplete="off" maxLength={2} value={value.hour} {...aria}
            onChange={(e) => {
              const hour = digits(e.target.value);
              set(hour.length === 2 ? hourPatch(hour) : { hour });
            }}
            onBlur={() => { if (value.hour === "0") set(hourPatch("0")); }}
          />
        </label>
        <label className="block w-20">
          <span className="label">Minute</span>
          <input className="input" inputMode="numeric" autoComplete="off" maxLength={2} value={value.minute} {...aria} onChange={(e) => set({ minute: digits(e.target.value) })} />
        </label>
        <div className="w-32">
          <Segmented label="AM or PM" value={value.period} options={[{ value: "AM", label: "AM" }, { value: "PM", label: "PM" }]} onChange={(period) => set({ period })} />
        </div>
      </div>
      <p aria-live="polite" className={echo ? "mt-1.5 text-sm font-medium text-stone-700" : "sr-only"}>{echo}</p>
      {messages}
    </fieldset>
  );
}

function offerHome(subject: BirthSubject, mode: VoiceMode): PlaceOffer | undefined {
  const city = subject.city?.trim();
  if (!city) return undefined;
  const abroad = subject.country && subject.country !== "India";
  const region = abroad ? subject.country : subject.state;
  return {
    label: voiceFor(subject, mode).sameAsHome(city),
    place: { kind: "listed", name: city, state: subject.state ?? "", label: region && region !== city ? `${city}, ${region}` : city, id: null },
  };
}

function birthPlacePatch(place: PickedPlace): Partial<BirthValue> {
  const base = { birthPlaceId: null, birthPlaceCountry: "", placeUnknown: false, outsidePending: false };
  if (place.kind === "unknown") return { ...base, birthPlace: "", placeUnknown: true };
  if (place.kind === "listed") return { ...base, birthPlace: place.label, birthPlaceId: place.id };
  if (place.kind === "typed") return { ...base, birthPlace: place.label, birthPlaceId: place.near };
  return { ...base, birthPlace: place.label, birthPlaceCountry: place.countryCode };
}

function BirthInputs({
  value,
  set,
  stored,
  subject,
  mode,
  errors,
  onSkip,
  openOutside,
}: {
  value: BirthValue;
  set: (patch: Partial<BirthValue>) => void;
  /** What is saved now, so going back to the saved answer keeps its part of the day. */
  stored: BirthValue;
  subject: BirthSubject;
  mode: VoiceMode;
  errors: BirthErrors;
  /** "No, skip this" on the gate question. */
  onSkip: () => void;
  openOutside?: boolean;
}) {
  const staff = mode === "staff";
  const gated = usesHoroscopeGate(subject.religion);
  const [gateYes, setGateYes] = useState(false);
  const status = value.birthTimeStatus;
  const [open, setOpen] = useState(!status || status === "NOT_USED");
  const inputs = useRef<HTMLDivElement>(null);
  const reveal = useRef(false);
  useEffect(() => {
    if (!reveal.current || open) return;
    reveal.current = false;
    revealAbove(inputs.current?.firstElementChild ?? null);
  }, [status, open]);

  const askGate = gated && !status && !gateYes;
  const choices = CHOICES.filter((c) => !gated || status === "NOT_USED" || c.value !== "NOT_USED")
    .map((c) => ({ value: c.value, label: staff ? c.staff : c.label, sub: c.sub || undefined }));
  const choose = (next: string) => {
    reveal.current = true;
    set({
      birthTimeStatus: next,
      birthTimeBand: next === stored.birthTimeStatus ? stored.birthTimeBand : "",
    });
    setOpen(next === "NOT_USED");
  };
  const chosen = choices.find((c) => c.value === status);
  const question = staff ? "Is the time of birth known?" : "Do you know the time of birth?";

  return (
    <div className="space-y-4">
      {askGate ? (
        <ChoiceGroup
          label={staff ? "Does the family use horoscopes for marriage?" : "Does your family use horoscopes for marriage?"}
          options={[{ value: "yes", label: "Yes, add birth details" }, { value: "no", label: "No, skip this" }]}
          value=""
          error={errors.status}
          selectOnMove={false}
          onChange={(answer) => (answer === "yes" ? setGateYes(true) : onSkip())}
        />
      ) : open || !chosen ? (
        <ChoiceGroup size="card" label={question} options={choices} value={status} error={errors.status} selectOnMove={false} onChange={choose} />
      ) : (
        <p className="flex min-h-[44px] flex-wrap items-center gap-x-3 rounded-2xl border border-stone-300 bg-surface px-4 py-2 font-semibold">
          {chosen.label}.
          <button type="button" className="link min-h-[44px]" onClick={() => setOpen(true)}>Change</button>
        </p>
      )}

      <div ref={inputs} className="space-y-4">
        {status === "EXACT" && <TimeBoxes value={value} set={set} error={errors.time} />}
        {status === "ROUGH" && (
          <ChoiceGroup
            label="Around what time?"
            options={BIRTH_BANDS.map((b) => ({ value: b.value, label: b.label }))}
            value={parentBand(value.birthTimeBand) ?? ""}
            error={errors.band}
            onChange={(band) => set({ birthTimeBand: stored.birthTimeStatus === "ROUGH" && parentBand(stored.birthTimeBand) === band ? stored.birthTimeBand : band })}
          />
        )}
        {status === "UNKNOWN" && (
          <p className="text-[15px] text-stone-700">That is fine. You can add it later. A parent or older relative may remember it, or it may be on an old janam patri or hospital paper.</p>
        )}
        {(status === "EXACT" || status === "ROUGH" || status === "UNKNOWN") && (
          <PlaceField
            kind="birth"
            label={status === "EXACT" ? "Place of birth" : "Place of birth (optional)"}
            hint={status === "EXACT" ? undefined : "For a birth in India it does not change rashi or nakshatra. It is needed for manglik once you add the exact time."}
            error={errors.place}
            value={value.placeUnknown ? "I do not know the place" : value.birthPlace}
            offer={offerHome(subject, mode)}
            openOutside={openOutside}
            onPick={(place) => set(birthPlacePatch(place))}
            onAbandonOutside={() => set({ outsidePending: true })}
          />
        )}
        {asksGotra(subject) && (status || !askGate) && (
          <TextField label="Gotra (optional)" value={value.gotra} onChange={(gotra) => set({ gotra })} maxLength={60} autoComplete="off" />
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- the result */

const longDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : date;

/** "Worked out for 14 March 1996, 6:45 am, Sangli, Maharashtra." */
export function workedOutFor(h: HoroscopeResult): string {
  const { status, date, time, band, place } = h.used;
  const named = BIRTH_BANDS.find((b) => b.value === parentBand(band));
  const when =
    status === "ROUGH" && named ? `${named.name.toLowerCase()} (${named.hours})` : time ? formatTime(time) : "time not known";
  return `Worked out for ${longDate(date)}, ${when}, ${place || "Indian time"}.`;
}

const either = (values: string[]) => Array.from(new Set(values)).join(" or ");

/** Rashi, nakshatra and manglik, each with its value or the reason it has none. */
export function horoscopeRows(h: HoroscopeResult): { rows: [string, string][]; lost: string } {
  const lost = h.notes.find((n) => n.code === "foreign-place-not-found");
  if (lost) return { rows: [], lost: `We could not find ${lost.place}, so we cannot tell the local time. Choose the nearest large city.` };
  const rough = h.used.status === "ROUGH";
  const unsettled = (key: "rashi" | "nakshatra") => {
    const label = key === "rashi" ? "Rashi" : "Nakshatra";
    if (rough && h.parts.length > 1) return `${label} could be ${either(h.parts.map((p) => p[key]))}. Add the exact time to settle it.`;
    if (h.used.status === "UNKNOWN") {
      return key === "rashi" ? "The Moon changed sign that day, so we need the birth time to tell the rashi." : "Add the birth time to work out nakshatra and guna milan.";
    }
    return "Not worked out yet";
  };
  const reason = () => {
    for (const note of h.notes) {
      if (note.code === "manglik-needs-time") return "Manglik needs the exact birth time.";
      if (note.code === "manglik-needs-place") return "Manglik needs the place of birth. Add it to work this out.";
      if (note.code === "place-not-found") return `We could not find ${note.place}, so manglik is not worked out yet. Choose the nearest town on the list.`;
    }
    return "Not worked out yet";
  };
  return {
    rows: [["Rashi", h.rashi ?? unsettled("rashi")], ["Nakshatra", h.nakshatra ?? unsettled("nakshatra")], ["Manglik", h.manglik ?? reason()]],
    lost: "",
  };
}

const partTime = (part: DayPart, index: number, count: number) => {
  if (index === 0) return `until about ${formatTime(part.end)}`;
  if (index === count - 1) return `from about ${formatTime(part.start)}`;
  return `from about ${formatTime(part.start)} to about ${formatTime(part.end)}`;
};

export type SaveReply = { profile: MyProfile; horoscope: HoroscopeResult };
const patchProfile = (json: Record<string, unknown>) => request<SaveReply>("/api/profile", { method: "PATCH", json });

const shareable = (h: HoroscopeResult, gotra: string | null | undefined) => Boolean(h.rashi || h.nakshatra || h.manglik || gotra);

/**
 * The result panel with the follow-up and the sharing question. `fresh` is true straight after a
 * save: the follow-up is then asked, and sharing after it. A later visit shows what was saved.
 */
export function BirthResult({
  profile,
  horoscope,
  mode = "member",
  fresh,
  onSaved,
  onBar,
  onNext,
  onEdit,
  onAddPlace,
  save = patchProfile,
  onError,
}: {
  onError?: (message: string) => void;
  profile: BirthSubject & { shareHoroscope?: boolean | null };
  horoscope: HoroscopeResult;
  mode?: VoiceMode;
  fresh: boolean;
  onSaved: (reply: SaveReply) => void;
  onBar?: (bar: BirthBar) => void;
  onNext: () => void;
  /** "Change" on the "Worked out for" line. */
  onEdit?: () => void;
  onAddPlace?: () => void;
  /** How a follow-up or a sharing choice is saved: the member's own profile unless said otherwise. */
  save?: (json: Record<string, unknown>) => Promise<SaveReply>;
}) {
  const v = voiceFor(profile, mode);
  const followUp = horoscope.parts.length > 1;
  const [asking, setAsking] = useState(fresh && followUp);
  const [askShare, setAskShare] = useState(fresh);
  const [busy, setBusy] = useState<"" | "keep" | "share" | "part">("");
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const share = !asking && shareable(horoscope, profile.gotra);
  const kind = asking ? "followup" : share && askShare ? "share" : "continue";

  useEffect(() => {
    if (fresh) revealAbove(panel.current);
  }, [fresh]);
  useEffect(() => {
    if (asking) revealAbove(question.current);
  }, [asking]);

  async function send(json: Record<string, unknown>, key: "keep" | "share" | "part", then?: () => void) {
    setBusy(key);
    setError("");
    onError?.("");
    try {
      onSaved(await save(json));
      then?.();
      setBusy("");
    } catch (err) {
      if (onError) onError(messageOf(err));
      else setError(messageOf(err));
      setBusy("");
    }
  }
  const choosePart = (band: string) => send({ birthTimeBand: band }, "part", () => setAsking(false));
  const decide = (on: boolean) => send({ shareHoroscope: on }, on ? "share" : "keep", onNext);

  useBar(onBar, `${kind}|${busy}`, () =>
    kind === "followup"
      ? { kind }
      : kind === "share"
        ? { kind, busy: busy === "part" ? "" : busy, keep: () => void decide(false), share: () => void decide(true) }
        : { kind, run: onNext }
  );

  const { rows, lost } = horoscopeRows(horoscope);
  const rough = horoscope.used.status === "ROUGH";
  const split = rough ? horoscope.split : null;
  // Two signs can share one star: the question then names the signs.
  const named: "rashi" | "nakshatra" = split && split.before.nakshatra === split.after.nakshatra ? "rashi" : "nakshatra";
  // While the question is open it takes the place of the rows it is about.
  const shown = asking ? rows.filter(([label]) => label === "Manglik" || (label === "Rashi" ? horoscope.rashi : horoscope.nakshatra)) : rows;

  return (
    <div ref={panel} className="space-y-4">
      <h3 className="text-lg font-semibold">{v.horoscopeTitle}</h3>
      {lost ? (
        <p className="text-[15px] text-stone-700">{lost}</p>
      ) : (
        <dl className="space-y-2.5">
          {shown.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 text-[15px]">
              <dt className="text-stone-500">{label}</dt>
              <dd className="break-words font-medium text-stone-900">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {asking && split && (
        <div ref={question} className="space-y-3 rounded-2xl bg-stone-100 p-4">
          <p className="font-medium">
            The Moon moved from {split.before[named]} to {split.after[named]} at about {formatTime(split.at)} that day. Was the birth before or after {formatTime(split.at)}?
          </p>
          <div className="grid gap-2">
            <Button variant="secondary" disabled={busy !== ""} onClick={() => choosePart(split.before.band)}>Before {formatTime(split.at)} ({split.before[named]})</Button>
            <Button variant="secondary" disabled={busy !== ""} onClick={() => choosePart(split.after.band)}>After {formatTime(split.at)} ({split.after[named]})</Button>
            <Button variant="secondary" disabled={busy !== ""} onClick={() => setAsking(false)}>Not sure</Button>
          </div>
        </div>
      )}
      {asking && !rough && (
        <div ref={question} className="space-y-3 rounded-2xl bg-stone-100 p-4">
          <p className="font-semibold">Do you know the birth star?</p>
          <p className="text-[15px]">On {longDate(horoscope.used.date)} the Moon was in:</p>
          <div className="grid gap-2">
            {horoscope.parts.map((part, i) => (
              <Button key={part.band} variant="secondary" className="flex-col !gap-0.5" disabled={busy !== ""} onClick={() => choosePart(part.band)}>
                <span>{part.nakshatra}, {part.rashi}</span>
                <span className="text-sm font-normal text-stone-600">{partTime(part, i, horoscope.parts.length)}</span>
              </Button>
            ))}
            <Button variant="secondary" disabled={busy !== ""} onClick={() => setAsking(false)}>Not sure</Button>
          </div>
        </div>
      )}
      {!asking && followUp && (
        <button type="button" className="link min-h-[44px]" onClick={() => setAsking(true)}>{rough ? "Narrow it down" : "Do you know the birth star?"}</button>
      )}

      <p className="text-sm text-stone-600">
        {workedOutFor(horoscope)}{" "}
        {onEdit && <button type="button" className="link min-h-[44px]" onClick={onEdit}>Change</button>}
      </p>
      {!horoscope.used.place && onAddPlace && (
        <button type="button" className="link min-h-[44px]" onClick={onAddPlace}>Born outside India? Add the place.</button>
      )}
      {horoscope.manglik && <p className="text-sm text-stone-500">Manglik follows the common rule. Family astrologers sometimes differ.</p>}

      {share && askShare && (
        <div className="space-y-1.5 border-t border-stone-200 pt-4">
          <p className="font-semibold">{v.shareQuestion}</p>
          <p className="text-[15px] text-stone-700">If you share, others see rashi, nakshatra, manglik and gotra, and you see guna milan with people who share theirs.</p>
          <details className="text-[15px]">
            <summary className="link flex min-h-[44px] cursor-pointer items-center">What sharing means</summary>
            <p className="text-stone-700">Birth time and place are shown only after a match, and only if you share. If you keep it private, nobody sees it and you will not see guna milan. You can change this at any time in Settings.</p>
          </details>
        </div>
      )}
      {share && !askShare && (
        <p className="border-t border-stone-200 pt-3 text-[15px]">
          {profile.shareHoroscope ? "Shared with others." : "Kept private."}{" "}
          <button type="button" className="link min-h-[44px]" onClick={() => setAskShare(true)}>Change</button>
        </p>
      )}
      <FormError message={error} />
    </div>
  );
}

/* ---------------------------------------------------------------- the block */

export interface BirthHandle {
  /** Shows the messages under the inputs. False when something needs fixing. */
  validate: () => boolean;
}

type FieldsProps = {
  mode: "fields";
  profile: BirthSubject;
  value: BirthValue;
  onChange: (next: BirthValue) => void;
  /** What is stored now, when the profile already exists. */
  stored?: BirthValue;
  voice?: VoiceMode;
  required?: boolean;
  ref?: React.Ref<BirthHandle>;
};

type SaveProps = {
  mode: "save";
  profile: MyProfile;
  onSaved: (reply: SaveReply) => void;
  onBar: (bar: BirthBar) => void;
  /** Leaves the block: the next step, or closing the sheet. */
  onNext: () => void;
  onDirty?: (dirty: boolean) => void;
  voice?: VoiceMode;
  /** Answers typed earlier on this visit and not saved: the form opens with them. */
  draft?: BirthValue;
  /** The answers not saved yet, or null. */
  onDraft?: (value: BirthValue | null) => void;
  /** A line under the helper, and above the result. */
  lead?: React.ReactNode;
  /** Takes failures that belong to no field, so the screen can show them beside its bar. */
  onError?: (message: string) => void;
  /** Where the answers are saved: the member's own profile unless said otherwise. */
  save?: (json: Record<string, unknown>) => Promise<SaveReply>;
};

/** The whole of the birth question: asked, saved and answered with the result (spec 3.4 and 3.5). */
export function BirthDetails(props: FieldsProps | SaveProps) {
  return props.mode === "fields" ? <FieldsBlock {...props} /> : <SaveBlock {...props} />;
}

function FieldsBlock({ profile, value, onChange, stored, voice = "member", required = false, ref }: FieldsProps) {
  const [tried, setTried] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [initial] = useState(() => stored ?? value);
  const gate = usesHoroscopeGate(profile.religion) && !value.birthTimeStatus;
  useImperativeHandle(ref, () => ({
    validate() {
      setTried(true);
      const ok = Object.keys(birthErrors(value, gate, required)).length === 0;
      if (!ok) focusFirstError(root.current);
      return ok;
    },
  }));
  const set = (patch: Partial<BirthValue>) => onChange({ ...value, ...patch });
  return (
    <div ref={root}>
      <BirthInputs
        value={value}
        set={set}
        stored={initial}
        subject={profile}
        mode={voice}
        errors={tried ? birthErrors(value, gate, required) : {}}
        onSkip={() => set({ birthTimeStatus: "NOT_USED" })}
      />
    </div>
  );
}

function SaveBlock({ profile, onSaved, onBar, onNext, onDirty, voice = "member", draft, onDraft, lead, onError, save = patchProfile }: SaveProps) {
  const [value, setValue] = useState(() => draft ?? birthValueOf(profile));
  const [stored, setStored] = useState(() => birthValueOf(profile));
  const [subject, setSubject] = useState(profile);
  const [horoscope, setHoroscope] = useState(profile.horoscope);
  const answeredAlready = isBirthStatus(profile.birthTimeStatus) && profile.birthTimeStatus !== "NOT_USED" && Boolean(profile.horoscope);
  const [stage, setStage] = useState<"form" | "result">(answeredAlready && !draft ? "result" : "form");
  const [fresh, setFresh] = useState(false);
  const [round, setRound] = useState(0);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string }>({ message: "" });
  const [openOutside, setOpenOutside] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const gate = usesHoroscopeGate(profile.religion) && !value.birthTimeStatus;
  const dirty = stage === "form" && JSON.stringify(value) !== JSON.stringify(stored);
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);
  useEffect(() => onDraft?.(dirty ? value : null), [dirty, value, onDraft]);

  const accept = (reply: SaveReply) => {
    setSubject((s) => ({ ...s, ...reply.profile }));
    setHoroscope(reply.horoscope);
    const next = birthValueOf(reply.profile);
    setValue(next);
    setStored(next);
    onSaved(reply);
  };

  const fail = (next: { message: string; field?: string }) => {
    setError(next);
    onError?.(next.field === "birthPlace" ? "" : next.message);
  };

  async function submit(answer: BirthValue) {
    setTried(true);
    onError?.("");
    if (Object.keys(birthErrors(answer, gate, true)).length > 0) {
      focusFirstError(root.current);
      return;
    }
    setBusy(true);
    setError({ message: "" });
    try {
      const reply = await save(birthPayload(answer, subject));
      accept(reply);
      setBusy(false);
      setTried(false);
      setOpenOutside(false);
      const h = reply.horoscope;
      const status = reply.profile.birthTimeStatus;
      // Nothing to show: on to what comes next, with no panel of reasons.
      if (status === "NOT_USED" || (status === "UNKNOWN" && h.parts.length < 2 && !shareable(h, reply.profile.gotra))) return onNext();
      setFresh(true);
      setRound((n) => n + 1);
      setStage("result");
    } catch (err) {
      fail({ message: messageOf(err), field: err instanceof RequestError ? err.field : undefined });
      setBusy(false);
    }
  }

  const status = value.birthTimeStatus;
  const label = status === "EXACT" || status === "ROUGH" ? "Work out the horoscope" : "Continue";
  useBar(onBar, stage === "form" ? `save|${label}|${busy}` : "", () => ({ kind: "save", label, busy, run: () => void submit(value) }));

  const errors = tried ? birthErrors(value, gate, true) : {};
  if (error.field === "birthPlace") errors.place = error.message;

  return (
    <div ref={root}>
      {stage === "result" && horoscope ? (
        <div className="space-y-4">
        {lead}
        <BirthResult
          onError={onError}
          key={round}
          profile={subject}
          horoscope={horoscope}
          mode={voice}
          fresh={fresh}
          onSaved={accept}
          save={save}
          onBar={onBar}
          onNext={onNext}
          onEdit={() => setStage("form")}
          onAddPlace={() => { setOpenOutside(true); setStage("form"); }}
        />
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] text-stone-600">We use these to work out rashi, nakshatra and manglik. Nobody sees them unless you choose to share.</p>
          {lead}
          <BirthInputs
            value={value}
            set={(patch) => { fail({ message: "" }); setValue((v) => ({ ...v, ...patch })); }}
            stored={stored}
            subject={subject}
            mode={voice}
            errors={errors}
            openOutside={openOutside}
            onSkip={() => void submit({ ...value, birthTimeStatus: "NOT_USED" })}
          />
          <FormError message={onError || error.field === "birthPlace" ? "" : error.message} />
        </div>
      )}
    </div>
  );
}
