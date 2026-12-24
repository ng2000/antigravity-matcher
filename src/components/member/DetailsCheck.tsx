"use client";

import { useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { isBirthStatus, type HoroscopeResult } from "@/lib/birth";
import { NEVER_MARRIED } from "@/lib/constants";
import { ANSWERED, factRows, isOldDefault, oldDefaultKeys, pickFacts } from "@/lib/profile-tiers";
import { Logo } from "../ui/Logo";
import { Button, ChoiceGroup, FormError, StickyActions, TextField, useToast } from "../ui";
import { BirthDetails, BirthResult, birthPayload, birthValueOf, focusFirstError, type BirthBar, type BirthHandle } from "./BirthDetails";
import { draftPayload, profileDraft, SectionFields, tierOf, validateDraft, type Errors, type FieldKey, type SectionKey } from "./ProfileFields";
import type { MyProfile } from "./types";

type Basic = "heightCm" | "maritalStatus" | "diet" | "children";
const BASICS: readonly Basic[] = ["heightCm", "maritalStatus", "children", "diet"];
const FAMILY = ["familyType", "familyValues", "siblingsCount", "drinking", "smoking"] as const;
const SECTION_OF: Record<string, SectionKey> = {
  heightCm: "basics", maritalStatus: "basics", children: "basics", diet: "lifestyle",
  familyType: "family", familyValues: "family", siblingsCount: "family", drinking: "lifestyle", smoking: "lifestyle",
};
const BUREAU_MESSAGE = "Select yes or no for marriage bureaus.";
const FAMILY_MESSAGE = "Select These are correct or Not sure, remove them.";

type Reply = { profile: MyProfile; horoscope: HoroscopeResult; notice?: string };

/** The one screen an existing member confirms, so nothing on a profile is a guess (spec 7.1). */
export function DetailsCheck({ profile, onStart, onLater, onDone }: {
  profile: MyProfile;
  /** The answers are being sent: stay on this screen until it says it is done. */
  onStart: () => void;
  onLater: () => void;
  onDone: (next: Partial<MyProfile>) => void;
}) {
  // What is asked again from nothing: an old default, or no answer at all.
  const [asked] = useState(() => new Set<FieldKey>(([ "heightCm", "maritalStatus", "diet"] as const).filter((key) => !ANSWERED[key](profile) || isOldDefault(profile, key))));
  const [initial] = useState(() => {
    const draft = profileDraft(profile);
    for (const key of asked) (draft as Record<string, string>)[key] = "";
    return draft;
  });
  const [draft, setDraft] = useState(initial);
  const [childrenAsked] = useState(() => !ANSWERED.children(profile));
  const [changing, setChanging] = useState<ReadonlySet<FieldKey>>(new Set());
  const [familyAnswer, setFamilyAnswer] = useState<"" | "correct" | "remove">("");
  const [bureaus, setBureaus] = useState<"" | "yes" | "no">("");
  const [askBirth] = useState(() => !isBirthStatus(profile.birthTimeStatus));
  const [birth, setBirth] = useState(() => birthValueOf(profile));
  const birthBlock = useRef<BirthHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ message: string; field?: string }>({ message: "" });
  const toast = useToast();
  const [reply, setReply] = useState<Reply | null>(null);
  const [bar, setBar] = useState<BirthBar | null>(null);

  // Asked only when the account still carries the profile's name.
  const [askName] = useState(() => profile.managedByLabel !== "Self" && (profile.accountName ?? "").trim().toLowerCase() === profile.fullName.trim().toLowerCase());
  const married = draft.maritalStatus !== "" && draft.maritalStatus !== NEVER_MARRIED;
  const opened = (key: FieldKey) => asked.has(key) || changing.has(key) || (key === "children" && childrenAsked);
  // A row the member has changed no longer holds its old default.
  const touched = (key: FieldKey) => changing.has(key) && draft[key] !== initial[key];
  const changed = draftPayload(FAMILY.filter(touched), draft);
  const old = oldDefaultKeys({ ...profile, ...changed });

  const basicKeys = BASICS.filter((key) => (key === "children" ? married : true));
  const invalid = validateDraft(basicKeys.filter(opened), draft, new Set<FieldKey>(basicKeys));
  const errors: Errors = tried ? { ...invalid, ...(refused.field ? { [refused.field]: refused.message } : {}) } : {};
  const familyError = tried && old.length > 0 && !familyAnswer ? FAMILY_MESSAGE : undefined;
  const bureauError = tried && !bureaus ? BUREAU_MESSAGE : undefined;

  const set = (patch: Partial<typeof draft>) => {
    setRefused({ message: "" });
    setDraft((d) => ({ ...d, ...patch }));
  };

  async function confirm() {
    setTried(true);
    setRefused({ message: "" });
    const birthOk = !askBirth || (birthBlock.current?.validate() ?? false);
    if (Object.keys(invalid).length > 0 || !birthOk || !bureaus || (old.length > 0 && !familyAnswer)) return focusFirstError(root.current);
    // A height left as it was is sent as stored, not rounded to the list.
    const height = draft.heightCm !== initial.heightCm ? Number(draft.heightCm) : profile.heightCm;
    const body = {
      ...changed,
      heightCm: height,
      maritalStatus: draft.maritalStatus,
      diet: draft.diet,
      ...(married ? { children: draft.children } : {}),
      ...(askBirth ? birthPayload(birth, profile) : {}),
      ...(askName && draft.accountName.trim() ? { accountName: draft.accountName.trim() } : {}),
      ...(old.length > 0 ? { familyAnswer } : {}),
      visibleToBureaus: bureaus === "yes",
      confirmDetails: true,
    };
    setBusy(true);
    try {
      const saved = await request<Reply>("/api/profile", { method: "PATCH", json: body });
      if (saved.notice) toast(saved.notice);
      const next: MyProfile = {
        ...profile,
        ...saved.profile,
        horoscope: saved.horoscope,
        detailsConfirmedAt: saved.profile.detailsConfirmedAt ?? new Date(),
        ...(askName && draft.accountName.trim() ? { accountName: draft.accountName.trim() } : {}),
      };
      const h = saved.horoscope;
      const result = next.birthTimeStatus !== "NOT_USED" && (h.parts.length > 1 || Boolean(h.rashi || h.nakshatra || h.manglik || next.gotra));
      if (!result) return onDone(next);
      onStart();
      setReply({ profile: next, horoscope: h });
      window.scrollTo(0, 0);
    } catch (err) {
      const field = err instanceof RequestError ? err.field : undefined;
      setRefused({ message: messageOf(err), field });
      setBusy(false);
      focusFirstError(root.current);
    }
  }

  const header = (
    <header className="mx-auto flex max-w-xl items-center px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
      <Logo />
    </header>
  );

  if (reply) {
    const enter = () => onDone(reply.profile);
    return (
      <div className="pad-actions min-h-dvh">
        {header}
        <main className="mx-auto max-w-xl px-4 pt-3 sm:px-5">
          <BirthResult
            profile={reply.profile}
            horoscope={reply.horoscope}
            fresh
            onSaved={({ profile: saved, horoscope }) => setReply((r) => r && { profile: { ...r.profile, ...saved, horoscope }, horoscope })}
            onBar={setBar}
            onNext={enter}
          />
          {bar?.kind === "share" ? (
            <StickyActions equal>
              <Button variant="secondary" busy={bar.busy === "keep"} disabled={bar.busy !== ""} onClick={bar.keep}>Keep it private</Button>
              <Button variant="secondary" busy={bar.busy === "share"} disabled={bar.busy !== ""} onClick={bar.share}>Share it</Button>
            </StickyActions>
          ) : bar?.kind === "continue" ? (
            <StickyActions>
              <Button onClick={bar.run}>Continue</Button>
            </StickyActions>
          ) : null}
        </main>
      </div>
    );
  }

  const facts = factRows(profile, { own: true });
  /** A stored value as a row, with "Change" beside it. */
  const row = (key: FieldKey) => {
    const [fact] = pickFacts(facts, [key]);
    if (!fact) return null;
    return (
      <div key={key} className="flex items-center justify-between gap-3 py-1.5">
        <p className="min-w-0 text-[15px]">
          <span className="block text-sm text-stone-500">{fact.label}</span>
          <span className="break-words font-medium">{fact.value}</span>
        </p>
        <button type="button" className="link min-h-[44px] min-w-[44px] shrink-0" aria-label={`Change: ${fact.label}`} onClick={() => setChanging((s) => new Set(s).add(key))}>Change</button>
      </div>
    );
  };
  const control = (key: FieldKey) => (
    <div key={key} className="py-2.5">
      <SectionFields section={SECTION_OF[key]} fields={[key]} draft={draft} set={set} errors={errors} />
    </div>
  );

  return (
    <div className="pad-actions min-h-dvh">
      {header}
      <main ref={root} className="mx-auto max-w-xl px-4 pt-3 sm:px-5">
        <h1 data-view-heading className="font-serif text-3xl text-stone-900 sm:text-4xl">Please check these details</h1>
        <p className="mt-2 text-stone-600">We now ask every member to confirm a few details so nothing on a profile is a guess. It takes about a minute.</p>
        <div className="mt-5 space-y-4">
          <section className="card px-5 py-2" data-part="basics">
            {BASICS.map((key) => (key === "children" && !married ? null : opened(key) ? control(key) : row(key)))}
          </section>
          <section className="card px-5 py-3" data-part="family">
            <h2 className="text-lg font-semibold">Family and lifestyle</h2>
            {FAMILY.map((key) => (changing.has(key) ? control(key) : row(key)))}
            {old.length > 0 && (
              <ChoiceGroup
                label="Family and lifestyle"
                hideLabel
                className="mt-2"
                options={[{ value: "correct", label: "These are correct" }, { value: "remove", label: "Not sure, remove them" }]}
                value={familyAnswer}
                error={familyError}
                selectOnMove={false}
                onChange={(value) => setFamilyAnswer(value as "correct" | "remove")}
              />
            )}
          </section>
          {askBirth && (
            <section className="card p-5" data-part="birth">
              <BirthDetails ref={birthBlock} mode="fields" required profile={{ ...tierOf(draft), gotra: profile.gotra }} value={birth} stored={birthValueOf(profile)} onChange={setBirth} />
            </section>
          )}
          {askName && (
            <section className="card p-5">
              <TextField label="Your own name" hint="Shown as the contact person after a match." value={draft.accountName} onChange={(accountName) => set({ accountName })} maxLength={100} autoComplete="name" error={errors.accountName} />
            </section>
          )}
          <section className="card p-5">
            <ChoiceGroup
              label="Can approved marriage bureaus see this profile?"
              hint="Approved bureaus see the profile and photos, not the phone or email. You decide on each introduction."
              options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No, members only" }]}
              value={bureaus}
              error={bureauError}
              selectOnMove={false}
              onChange={(value) => setBureaus(value as "yes" | "no")}
            />
          </section>
        </div>
        <StickyActions above={refused.message && !(refused.field && refused.field in errors && opened(refused.field as FieldKey)) ? <FormError message={refused.message} /> : undefined} back={<Button variant="quiet" onClick={onLater}>Remind me later</Button>}>
          <Button busy={busy} onClick={confirm}>Confirm and continue</Button>
        </StickyActions>
      </main>
    </div>
  );
}
