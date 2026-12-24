"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { APP_NAME } from "@/lib/branding";
import { messageOf, request, RequestError } from "@/lib/client";
import { readDate } from "@/lib/date-of-birth";
import { allowedStep, asksGender, EMPTY_ANSWERS, emailSuggestion, profileOf, SIGN_UP_STEPS, signUpErrors, WHO_CHOICES, type SignUpAnswers, type SignUpErrors } from "@/lib/signup";
import { voice } from "@/lib/voice";
import { Button, ChoiceGroup, DateOfBirthField, FormError, PasswordField, revealAbove, StickyActions, TextField, useFieldMessages, useStepHistory, useViewFocus } from "../ui";

const KEY = "sutra:signup";
const OFFLINE = "You seem to be offline. Check your connection and try again.";

/** Screens 1 to 3: who the profile is for, the name and date of birth, then the sign-in details. */
export function SignUpFlow({ onSignIn, onBureau }: { onSignIn: () => void; onBureau: () => void }) {
  const history = useStepHistory("signup");
  const [answers, setAnswers] = useState<SignUpAnswers>(EMPTY_ANSWERS);
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [refusal, setRefusal] = useState<{ field: string; message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [busy, setBusy] = useState(false);
  /** The account exists and the page is being left: keep this screen, with its button busy. */
  const [leaving, setLeaving] = useState(false);
  const [problems, setProblems] = useState(0);
  const toFocus = useRef(false);
  const revealGender = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const follow = useRef<HTMLDivElement>(null);

  const step = leaving ? "signin" : allowedStep(history.step, answers);
  const view = ready ? step : "";
  const profile = profileOf(answers);
  const words = voice(profile);
  const relative = profile.managedByLabel !== "Self";
  const heading = { who: "Who is this profile for?", name: words.nameHeading, signin: "Your email and password" }[step];
  const number = SIGN_UP_STEPS.indexOf(step) + 1;

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<SignUpAnswers> | null;
      if (saved) setAnswers({ ...EMPTY_ANSWERS, ...saved });
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready || leaving) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(answers));
    } catch {}
  }, [ready, leaving, answers]);
  // An address opened without the earlier answers is replaced, not followed.
  useEffect(() => {
    if (ready && !leaving && history.step && history.step !== step) history.replace(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, history.step]);
  useEffect(() => {
    setFormError("");
    window.scrollTo(0, 0);
  }, [view]);
  useViewFocus(view, ready ? `Step ${number} of 9: ${heading} | ${APP_NAME}` : `Create a profile | ${APP_NAME}`);
  // After the heading has taken focus: the first answer that needs fixing takes it instead.
  useEffect(() => {
    if (!toFocus.current) return;
    const marked = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!marked) return;
    toFocus.current = false;
    const target = marked.matches("input") ? marked : marked.querySelector<HTMLElement>('[tabindex="0"]');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }, [view, problems]);
  useEffect(() => {
    if (!revealGender.current) return;
    revealGender.current = false;
    revealAbove(follow.current);
  }, [answers.who]);

  function set(patch: Partial<SignUpAnswers>, typed = password) {
    const next = { ...answers, ...patch };
    setAnswers(next);
    // A message goes away as soon as its value is fixed; none appears while typing.
    const now = signUpErrors(step, next, typed);
    setErrors((shown) => Object.fromEntries(Object.entries(shown).filter(([key]) => now[key as keyof SignUpErrors])));
    const changed = { ...patch, ...(patch.date ? { dateOfBirth: true } : {}) };
    setRefusal((r) => (r && r.field in changed ? null : r));
  }

  function showProblem() {
    toFocus.current = true;
    setProblems((n) => n + 1);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const found = signUpErrors(step, answers, password);
    setErrors(found);
    setRefusal(null);
    setFormError("");
    if (Object.keys(found).length > 0) return showProblem();
    if (step !== "signin") return history.next(SIGN_UP_STEPS[number]);

    setBusy(true);
    try {
      const { redirectTo } = await request<{ redirectTo: string }>("/api/auth/register", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        json: {
          role: "USER",
          ...profile,
          dateOfBirth: readDate(answers.date).iso,
          ...(relative ? { accountName: answers.accountName.trim() } : {}),
          email: answers.email.trim(),
          password,
          acceptTerms: answers.terms,
        },
      });
      setLeaving(true);
      try {
        sessionStorage.removeItem(KEY);
      } catch {}
      // The sign-up entries go first, so Back on the next screen leaves the app.
      await history.collapse();
      window.location.replace(redirectTo);
    } catch (err) {
      setBusy(false);
      const field = err instanceof RequestError ? err.field : undefined;
      if (field === "email" || field === "accountName" || field === "fullName" || field === "dateOfBirth") {
        setRefusal({ field, message: messageOf(err) });
        if (field === "fullName" || field === "dateOfBirth") history.back("name");
        showProblem();
      } else {
        const gaveUp = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        setFormError(gaveUp ? OFFLINE : messageOf(err));
      }
    }
  }

  async function signIn() {
    // Sign-in replaces one entry, so the sign-up entries above the first one go before it.
    await history.collapse();
    onSignIn();
  }

  if (!ready) return <div data-signup className="min-h-[60dvh]" />;

  const errorFor = (key: keyof SignUpErrors) => errors[key] ?? (refusal?.field === key ? refusal.message : undefined);

  return (
    <div data-signup>
      <p className="text-sm font-semibold text-stone-600">Step {number} of 9</p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-stone-200" aria-hidden="true">
        <div className="h-full bg-marigold" style={{ width: `${(number / 9) * 100}%` }} />
      </div>
      <h1 data-view-heading className="mt-4 font-serif text-3xl outline-none sm:text-4xl">{heading}</h1>
      {step === "who" && (
        <p className="mt-2 text-stone-600">Already registered? <button type="button" className="link min-h-[44px]" onClick={() => void signIn()}>Sign in</button></p>
      )}
      {step === "signin" && <p className="mt-2 text-stone-600">You will use these to sign in again.</p>}

      <form ref={form} noValidate onSubmit={submit} className="mt-4 space-y-5">
        {step === "who" && (
          <>
            <ChoiceGroup
              size="card"
              label="Who is this profile for?"
              className="[&>p]:sr-only [&_[role=radio]:first-child]:col-span-2 [&_[role=radiogroup]]:grid-cols-2"
              options={WHO_CHOICES}
              value={answers.who}
              selectOnMove={false}
              error={errorFor("who")}
              onChange={(who) => {
                revealGender.current = true;
                set({ who });
              }}
            />
            {asksGender(answers) && (
              <div ref={follow}>
                <ChoiceGroup size="card" label="Bride or groom?" className="[&_[role=radiogroup]]:grid-cols-2" options={[{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }]} value={answers.gender} selectOnMove={false} error={errorFor("gender")} onChange={(gender) => set({ gender })} />
              </div>
            )}
          </>
        )}

        {step === "name" && (
          <>
            <TextField label="Full name" value={answers.fullName} onChange={(fullName) => set({ fullName })} hint="Shown to signed-in members." maxLength={100} autoComplete={relative ? "off" : "name"} autoCapitalize="words" autoCorrect="off" spellCheck={false} error={errorFor("fullName")} />
            <DateOfBirthField value={readDate(answers.date).iso} initialParts={answers.date} onChange={(_, __, date) => set({ date })} hint="Others see only the age until a match." autoFill={!relative} error={errorFor("dateOfBirth")} />
          </>
        )}

        {step === "signin" && (
          <>
            {relative && (
              <TextField label="Your own name" value={answers.accountName} onChange={(accountName) => set({ accountName })} hint="Shown as the contact person after a match." maxLength={100} autoComplete="name" autoCapitalize="words" error={errorFor("accountName")} />
            )}
            <div>
              <TextField
                label={relative ? "Your email" : "Email"}
                type="email"
                value={answers.email}
                onChange={(email) => {
                  setSuggestion("");
                  set({ email });
                }}
                onBlur={() => setSuggestion(emailSuggestion(answers.email))}
                hint="For signing in. Other members see it only after a match."
                maxLength={254}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                error={errorFor("email")}
              />
              {suggestion && (
                <button type="button" className="link mt-1 min-h-[44px] break-all text-left text-sm" onClick={() => { set({ email: suggestion }); setSuggestion(""); }}>
                  Did you mean {suggestion}?
                </button>
              )}
              {refusal?.field === "email" && refusal.message.startsWith("An account") && (
                <button type="button" className="link mt-1 min-h-[44px] text-sm" onClick={() => void signIn()}>Sign in</button>
              )}
            </div>
            <PasswordField
              label="Password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                set({}, value);
              }}
              hint="At least 8 characters."
              autoComplete="new-password"
              error={errorFor("password")}
            />
            <Consent checked={answers.terms} onChange={(terms) => set({ terms })} sentence={words.consent} error={errorFor("terms")} />
          </>
        )}

        <StickyActions
          className="lg:left-[41.6667%]"
          above={formError ? <FormError message={formError} /> : undefined}
          below={step === "signin" ? "Nobody sees the profile until you finish it and choose to show it." : undefined}
          back={step === "who" ? undefined : <Button variant="quiet" disabled={busy} onClick={() => history.back(SIGN_UP_STEPS[number - 2])}>Back</Button>}
        >
          <Button type="submit" busy={busy} className="min-h-[48px] w-full text-base">{step === "signin" ? "Create account and continue" : "Continue"}</Button>
        </StickyActions>
      </form>

      {step === "who" && (
        <p className="mt-6 text-center text-[15px] text-stone-600">Marriage bureau? <button type="button" className="link min-h-[44px]" onClick={onBureau}>Register here</button></p>
      )}
    </div>
  );
}

function Consent({ checked, onChange, sentence, error }: { checked: boolean; onChange: (checked: boolean) => void; sentence: string; error?: string }) {
  const { aria, messages } = useFieldMessages(undefined, error);
  const id = useId();
  return (
    <div>
      <div className="flex items-start gap-3 text-[15px] text-stone-700">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} {...aria} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
        <label htmlFor={id}>
          {sentence} I accept the <Link className="link" href="/terms" target="_blank">terms</Link> and <Link className="link" href="/privacy" target="_blank">privacy policy</Link>.
        </label>
      </div>
      {messages}
    </div>
  );
}
