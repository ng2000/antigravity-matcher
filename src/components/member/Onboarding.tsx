"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { FIRST_RUN_STEPS, missingForLive, requiredKeys, stepNumber, stepsLeft, type FirstRunStep } from "@/lib/profile-tiers";
import { normalisePhone } from "@/lib/phone";
import { firstName, voice } from "@/lib/voice";
import { ChangeEmailSheet, DeleteAccountSheet, type ChangedEmail } from "../AccountSettings";
import { useSignOut } from "../AppShell";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, FormError, Sheet, StickyActions, TextField, useStepHistory, useViewFocus, type SheetHandle } from "../ui";
import { Logo } from "../ui/Logo";
import { BirthDetails, focusFirstError, savableBirth, type BirthBar, type BirthValue } from "./BirthDetails";
import { EditSheet, IDENTITY_FIELDS } from "./EditSheet";
import { draftPayload, profileDraft, SectionFields, validateDraft, type Draft, type Errors, type FieldKey } from "./ProfileFields";
import { ProfilePreview } from "./ProfilePreview";
import type { ProfileEdits } from "./ProfileSheet";
import type { MyProfile, Preference, Started } from "./types";

type FieldStep = "background" | "basics" | "work";

/** The draft fields each step asks. */
const STEP_FIELDS: Record<FirstRunStep, readonly FieldKey[]> = {
  background: ["religion", "community", "motherTongue"],
  birth: [],
  basics: ["maritalStatus", "children", "heightCm", "diet"],
  work: ["city", "state", "country", "education", "profession"],
  photo: ["contactPhone"],
  check: [],
};
/** What is typed on the open step, kept for a refresh. */
type Kept = Partial<Record<FirstRunStep, Partial<Draft>>> & { birthValue?: BirthValue };

const isStep = (value: string | null): value is FirstRunStep => FIRST_RUN_STEPS.includes(value as FirstRunStep);

/** The answers on a step that can be saved as they are: empty and invalid ones are left out. */
function savable(step: FirstRunStep, draft: Draft): Record<string, unknown> {
  const keys = STEP_FIELDS[step];
  const invalid = validateDraft(keys, draft, new Set());
  const good = keys.filter((key) => !invalid[key] && String(draft[key]).trim() !== "");
  // A state and a country belong to the city they came with.
  return draftPayload(good.filter((key) => (key !== "state" && key !== "country") || good.includes("city")), draft);
}

export function Onboarding({ profile: initialProfile, email, onEmail, firstStep, resumed, onDone }: {
  profile: MyProfile;
  /** The sign-in email. */
  email: string;
  onEmail: (email: string) => void;
  firstStep: FirstRunStep;
  /** Opened without a step in the address: a return visit. */
  resumed: boolean;
  onDone: (profile: MyProfile, preference: Preference | null, started: Started | null) => void;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const history = useStepHistory("firstrun", firstStep);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState(() => profileDraft(initialProfile));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string; fix?: () => void }>({ message: "" });
  /** The answer about the photos is being saved. */
  const [choosing, setChoosing] = useState(false);
  const [bar, setBar] = useState<BirthBar | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photos, setPhotos] = useState({ count: initialProfile.photos?.length ?? 0, unanswered: false });
  const [sheet, setSheet] = useState<"saved" | "live" | "basics" | "about" | "draft" | null>(null);
  // Opened over whatever is showing, so the sheet underneath is still there afterwards.
  const [over, setOver] = useState<"email" | "delete" | null>(null);
  const [saving, setSaving] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [version, setVersion] = useState(0);
  // The line that greets a returning member belongs to the step they came back to.
  const [welcome] = useState(() => (resumed ? firstStep : null));
  const [firstVisit] = useState(() => !resumed && !initialProfile.religion);
  const kept = useRef<Kept>({});
  const form = useRef<HTMLFormElement>(null);
  const liveSheet = useRef<SheetHandle>(null);
  const { signOut, busy: signingOut } = useSignOut();
  const v = voice(profile);
  const storageKey = `sutra:firstrun:${initialProfile.id}`;

  // A step ahead of the first answer still missing is never drawn. While the hand-off to Matches
  // runs, history moves but the screen stays on the last step.
  const gap = missingForLive(profile)[0]?.step;
  const asked = isStep(history.step) ? history.step : firstStep;
  const step: FirstRunStep = leaving ? "check" : gap && FIRST_RUN_STEPS.indexOf(asked) > FIRST_RUN_STEPS.indexOf(gap) ? gap : asked;
  const fields = STEP_FIELDS[step];

  const keep = useCallback(() => {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(kept.current));
    } catch {}
  }, [storageKey]);

  useEffect(() => {
    try {
      kept.current = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "{}") as Kept;
    } catch {}
    setDraft((d) => FIRST_RUN_STEPS.reduce((all, name) => ({ ...all, ...kept.current[name] }), d));
    window.history.scrollRestoration = "manual";
    setReady(true);
  }, [storageKey]);

  // The address always names the step shown.
  useEffect(() => {
    if (ready && !leaving && new URLSearchParams(window.location.search).get("step") !== step) history.replace(step);
  }, [ready, leaving, step, history.step]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new step starts clean. Done while rendering, so it cannot undo what the new step reports.
  const [shown, setShown] = useState(step);
  if (shown !== step) {
    setShown(step);
    setTried(false);
    setError({ message: "" });
    setBar(null);
    setBusy(false);
    setUploading(false);
    setSheet(null);
    setOver(null);
  }
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const heading: Record<FirstRunStep, string> = {
    background: "Religion and community",
    birth: v.birthHeading,
    basics: v.basicsHeading,
    work: "Home, education and work",
    photo: "Add a photo",
    check: "Check the profile",
  };
  const number = stepNumber(step);
  useViewFocus(ready ? step : "", `Step ${number} of 9: ${heading[step]} | Sutra`);

  const required = new Set(step === "background" || step === "basics" || step === "work" ? (requiredKeys(step) as FieldKey[]) : []);
  const check = validateDraft(fields, draft, required);
  // A refusal that names a box on this screen is shown under it, not above the button.
  const underField = Boolean(error.field && (fields as readonly string[]).includes(error.field));
  const errors: Errors = tried ? { ...(underField ? { [error.field!]: error.message } : {}), ...check } : {};

  const set = (patch: Partial<Draft>) => {
    setError({ message: "" });
    setDraft((d) => {
      const next = { ...d, ...patch };
      kept.current[step] = Object.fromEntries([...fields, "cityId" as const].map((key) => [key, next[key]]));
      keep();
      return next;
    });
  };
  const forget = (name: FirstRunStep) => {
    delete kept.current[name];
    if (name === "birth") delete kept.current.birthValue;
    keep();
  };

  /** Takes in a saved profile: its replies carry no photos and no account name. */
  const accept = (next: Partial<MyProfile>) => {
    setProfile((p) => ({ ...p, ...next, photos: p.photos }));
    setVersion((n) => n + 1);
  };
  async function patch(json: Record<string, unknown>) {
    const reply = await request<{ profile: MyProfile; horoscope: MyProfile["horoscope"] }>("/api/profile", { method: "PATCH", json });
    accept({ ...reply.profile, horoscope: reply.horoscope });
    return reply;
  }

  const returning = () => new URLSearchParams(window.location.search).get("return") === "check";
  /** On to the next step, or back to the check step a "Change" link came from. */
  function advance() {
    if (returning()) return history.depth() > 0 ? history.returnFrom() : history.replace("check");
    history.next(FIRST_RUN_STEPS[FIRST_RUN_STEPS.indexOf(step) + 1]);
  }
  const previous = FIRST_RUN_STEPS[FIRST_RUN_STEPS.indexOf(step) - 1];
  const back = previous ? () => history.back(previous) : null;
  const open = (to: FirstRunStep) => history.next(to, { return: "check" });

  async function send(json: Record<string, unknown>, after: () => void) {
    setBusy(true);
    setError({ message: "" });
    try {
      await patch(json);
      after();
    } catch (err) {
      setError({ message: messageOf(err), field: err instanceof RequestError ? err.field : undefined });
      setBusy(false);
      focusFirstError(form.current);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (step === "photo") {
      if (uploading || choosing) return;
      if (Object.keys(check).length > 0 || photos.unanswered) return focusFirstError(form.current);
      return void send({ contactPhone: normalisePhone(draft.contactPhone) }, () => { forget(step); advance(); });
    }
    if (Object.keys(check).length > 0) return focusFirstError(form.current);
    const name = step as FieldStep;
    void send(draftPayload(STEP_FIELDS[name], draft), () => {
      forget(name);
      // The city just saved is no longer a new pick.
      setDraft((d) => ({ ...d, cityId: "" }));
      advance();
    });
  }

  async function finishLater() {
    setSaving(true);
    setError({ message: "" });
    try {
      const birth = kept.current.birthValue;
      await patch(step === "birth" ? (birth ? savableBirth(birth, profile) : {}) : savable(step, draft));
      setSheet("saved");
    } catch {
      setError({ message: "Couldn't save. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  async function goLive(visibleToBureaus: boolean) {
    setChoice(visibleToBureaus);
    setError({ message: "" });
    try {
      const reply = await request<{ profile: MyProfile; horoscope: MyProfile["horoscope"]; preference?: Preference; started?: Started }>("/api/profile", { method: "PATCH", json: { completeOnboarding: true, visibleToBureaus } });
      setLeaving(true);
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {}
      liveSheet.current?.close(async () => {
        // The first-run entries go, so one Back press from Matches leaves the app.
        await history.collapse();
        window.history.replaceState(null, "", "/dashboard");
        window.history.scrollRestoration = "auto";
        onDone({ ...profile, ...reply.profile, horoscope: reply.horoscope, photos: profile.photos }, reply.preference ?? null, reply.started ?? null);
      });
    } catch (err) {
      const refused = err instanceof RequestError ? err : null;
      const at = refused?.step;
      const identity = refused?.field === "accountName" || refused?.field === "dateOfBirth";
      liveSheet.current?.close(() => {
        setChoice(null);
        setError({
          message: messageOf(err),
          fix: at && isStep(at) ? () => open(at) : identity ? () => setSheet("basics") : undefined,
        });
      });
    }
  }

  const onBirthDraft = useCallback((value: BirthValue | null) => {
    if (value) kept.current.birthValue = value;
    else delete kept.current.birthValue;
    keep();
  }, [keep]);
  const onBirthError = useCallback((message: string) => setError({ message }), []);
  const emailChanged = (result: ChangedEmail) => {
    onEmail(result.email);
    accept({ contactEmail: result.contactEmail });
  };
  const basicsSaved = (next: Partial<MyProfile>) => {
    accept(next);
    const d = profileDraft({ ...profile, ...next });
    setDraft((current) => ({ ...current, fullName: d.fullName, gender: d.gender, dateOfBirth: d.dateOfBirth, managedByLabel: d.managedByLabel, accountName: d.accountName }));
  };
  const edits: ProfileEdits = {
    name: () => setSheet("basics"),
    step: open,
    about: (withDraft) => setSheet(withDraft ? "draft" : "about"),
    email: () => setOver("email"),
    signInEmail: email,
  };

  const backButton = back && <Button variant="quiet" onClick={back}>Back</Button>;
  const above = error.message && !underField ? (
    <div className="space-y-2">
      <FormError message={error.message} />
      {error.fix && <Button variant="secondary" className="w-full" onClick={error.fix}>Add it</Button>}
    </div>
  ) : undefined;
  const person = firstName(profile.fullName);
  const born = new Date(`${profile.dateOfBirth}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const uploadingLabel = uploading ? "Uploading the photo" : "Continue";

  return (
    <div className="pad-actions min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
        <Logo />
        <button type="button" onClick={finishLater} disabled={saving || busy || leaving || !ready} aria-busy={saving || undefined} className="btn-quiet">Save and finish later</button>
      </header>
      <main className={`mx-auto px-4 pt-3 sm:px-5 ${step === "check" ? "max-w-3xl" : "max-w-xl"}`}>
        {welcome === step && <p className="mb-3 rounded-xl bg-brand-100 px-4 py-3 text-[15px] text-brand-700">{v.welcomeBack(profile.accountName, stepsLeft(step))}</p>}
        {firstVisit && step === "background" && (
          <div className="mb-4 rounded-xl bg-stone-100 px-4 py-2 text-[15px] text-stone-700">
            <p className="flex flex-wrap items-center gap-x-2">
              <span className="break-all">You will sign in with {email}.</span>
              <button type="button" className="link min-h-[44px]" onClick={() => setOver("email")}>Change</button>
            </p>
            <p className="pb-2">Your answers are saved as you go.</p>
          </div>
        )}
        <p className="text-sm font-medium text-stone-600">Step {number} of 9</p>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-stone-200" aria-hidden="true">
          <div className="h-full rounded-full bg-marigold" style={{ width: `${(number / 9) * 100}%` }} />
        </div>
        <h1 data-view-heading className="mt-4 font-serif text-3xl text-stone-900 sm:text-4xl">{heading[step]}</h1>

        {!ready ? null : step === "birth" ? (
          <div className="mt-3">
            {bar?.kind === "share" && backButton && <button type="button" className="link mb-1 min-h-[44px]" onClick={back!}>Back</button>}
            <BirthDetails
              key={`${profile.fullName}|${profile.gender}|${profile.dateOfBirth}|${profile.managedByLabel}`}
              mode="save"
              profile={profile}
              draft={kept.current.birthValue}
              onDraft={onBirthDraft}
              onError={onBirthError}
              onSaved={({ profile: saved, horoscope }) => accept({ ...saved, horoscope })}
              onBar={setBar}
              onNext={() => { forget("birth"); advance(); }}
              lead={
                <p className="flex flex-wrap items-center gap-x-2 text-[15px]">
                  <span>{person}, {profile.gender === "Female" ? "bride" : "groom"}, born {born}.</span>
                  <button type="button" className="link min-h-[44px]" onClick={() => setSheet("basics")}>Change</button>
                </p>
              }
            />
            {bar?.kind === "share" ? (
              <StickyActions equal above={above}>
                <Button variant="secondary" busy={bar.busy === "keep"} disabled={bar.busy !== ""} onClick={bar.keep}>Keep it private</Button>
                <Button variant="secondary" busy={bar.busy === "share"} disabled={bar.busy !== ""} onClick={bar.share}>Share it</Button>
              </StickyActions>
            ) : bar?.kind === "save" || bar?.kind === "continue" ? (
              <StickyActions back={backButton} above={above}>
                <Button busy={bar.kind === "save" && bar.busy} onClick={bar.run}>{bar.kind === "save" ? bar.label : "Continue"}</Button>
              </StickyActions>
            ) : (
              <StickyActions above={above}>{backButton}</StickyActions>
            )}
          </div>
        ) : step === "check" ? (
          <>
            <div className="card mt-3 overflow-hidden">
              <ProfilePreview edit={edits} version={version} />
            </div>
            <StickyActions back={backButton} above={above}>
              <Button busy={leaving} onClick={() => { setError({ message: "" }); setChoice(null); setSheet("live"); }}>{v.showProfile}</Button>
            </StickyActions>
          </>
        ) : (
          <form ref={form} noValidate onSubmit={submit} key={step}>
            {step === "background" && <p className="mt-1 text-stone-600">Families usually look for these first.</p>}
            {step === "photo" && <p className="mt-1 text-stone-600">Profiles with a clear photo get more replies. You can blur it until a match.</p>}
            <div className="mt-5 space-y-5">
              {step === "photo" ? (
                <>
                  <ProfilePhotosManager
                    name={profile.fullName}
                    tone={profile.avatarTone}
                    step={{ blurPhotos: profile.blurPhotos }}
                    onBusy={setUploading}
                    onSaving={setChoosing}
                    onState={setPhotos}
                    onBlur={(blurPhotos) => accept({ blurPhotos })}
                    questionError={tried ? "Select who can see the photos." : undefined}
                  />
                  <TextField label={v.phoneLabel} type="tel" autoComplete="tel" maxLength={24} value={draft.contactPhone} onChange={(contactPhone) => set({ contactPhone })} hint={v.phoneHintFull} error={errors.contactPhone} />
                </>
              ) : (
                <SectionFields section={step as FieldStep} fields={fields} draft={draft} set={set} errors={errors} birthPlace={profile.birthPlace} />
              )}
            </div>
            <StickyActions
              above={above}
              back={
                <>
                  {backButton}
                  {step === "photo" && photos.count === 0 && !draft.contactPhone.trim() && !uploading && (
                    <Button variant="quiet" onClick={() => { forget("photo"); advance(); }}>Skip for now</Button>
                  )}
                </>
              }
            >
              <Button type="submit" busy={busy || choosing} disabled={step === "photo" && uploading}>{step === "photo" ? uploadingLabel : "Save and continue"}</Button>
            </StickyActions>
          </form>
        )}
      </main>

      {sheet === "saved" && (
        <Sheet title="Your answers are saved" size="sm" history onClose={() => setSheet((s) => (s === "saved" ? null : s))}>
          <div className="space-y-4 p-5">
            <p className="text-stone-700">
              Sign in any time with <span className="break-all font-medium">{email}</span> to finish. The profile stays hidden until then.{" "}
              <button type="button" className="link min-h-[44px]" onClick={() => setOver("email")}>Change</button>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => setSheet(null)}>Keep going</Button>
              <Button variant="secondary" busy={signingOut} onClick={signOut}>Sign out</Button>
            </div>
            <button type="button" className="link min-h-[44px] text-sm" onClick={() => setOver("delete")}>Delete this account</button>
          </div>
        </Sheet>
      )}
      {over === "email" && <ChangeEmailSheet onClose={() => setOver(null)} onChanged={emailChanged} />}
      {over === "delete" && <DeleteAccountSheet onClose={() => setOver(null)} />}
      {sheet === "live" && (
        <Sheet ref={liveSheet} title="One last choice" size="sm" history onClose={() => setSheet((s) => (s === "live" ? null : s))}>
          <div className="space-y-4 p-5">
            <p className="font-medium">Can approved marriage bureaus see this profile?</p>
            <p className="text-sm text-stone-600">Approved bureaus see the profile and photos, not the phone or email. You decide on each introduction.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" busy={choice === true} disabled={choice !== null} onClick={() => goLive(true)}>Yes, show it to them</Button>
              <Button variant="secondary" busy={choice === false} disabled={choice !== null} onClick={() => goLive(false)}>No, members only</Button>
            </div>
          </div>
        </Sheet>
      )}
      {sheet === "basics" && <EditSheet section="basics" fields={IDENTITY_FIELDS} profile={profile} history onSaved={basicsSaved} onClose={() => setSheet((s) => (s === "basics" ? null : s))} />}
      {(sheet === "about" || sheet === "draft") && <EditSheet section="about" startDraft={sheet === "draft"} profile={profile} history onSaved={accept} onClose={() => setSheet((s) => (s === "about" || s === "draft" ? null : s))} />}
    </div>
  );
}
