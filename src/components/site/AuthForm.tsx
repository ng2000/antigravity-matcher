"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { APP_NAME } from "@/lib/branding";
import { CITIES, CITY_STATE } from "@/lib/constants";
import { Button, DateOfBirthField, Field, PasswordField, SelectField, TextField, FormError } from "../ui";
import { SignUpFlow } from "./SignUpFlow";

export type AuthMode = "login" | "register" | "bureau";

export function AuthForm({ initialMode }: { initialMode: AuthMode }) {
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({ fullName: "", email: "", password: "", businessName: "", licenseNumber: "", city: "", state: "", phone: "" });
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function change(next: AuthMode) {
    setMode(next);
    setError("");
    window.history.replaceState(null, "", next === "login" ? "/login" : `/login?mode=register${next === "bureau" ? "&as=bureau" : ""}`);
  }

  // Kept from the first address, since switching mode rewrites it.
  const next = useRef<string | undefined>(undefined);
  useEffect(() => {
    next.current = new URLSearchParams(window.location.search).get("next") ?? undefined;
  }, []);

  // The sign-up screens title themselves, one per step.
  useEffect(() => {
    if (mode !== "register") document.title = `${mode === "login" ? "Sign in" : "Register your bureau"} | ${APP_NAME}`;
  }, [mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { email, password, fullName, businessName, licenseNumber, city, state, phone } = form;
      const { redirectTo } = await request<{ redirectTo: string }>(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        json: mode === "login" ? { email, password, next: next.current } : { role: "BUREAU", fullName, email, password, businessName, licenseNumber, city, state, phone, acceptTerms: terms },
      });
      // Replaced, so that Back from the workspace never returns here.
      window.location.replace(redirectTo);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  if (mode === "register") return <SignUpFlow onSignIn={() => change("login")} onBureau={() => change("bureau")} />;

  return (
    <>
      <h1 className="font-serif text-4xl">{mode === "login" ? "Welcome back" : "Register your bureau"}</h1>
      <p className="mt-2 text-stone-600">
        {mode === "login" ? <>New to Sutra? <button type="button" className="link" onClick={() => change("register")}>Create a profile</button></> : <>Already registered? <button type="button" className="link" onClick={() => change("login")}>Sign in</button></>}
      </p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "bureau" && (
          <>
            <TextField label="Bureau name" value={form.businessName} onChange={(businessName) => set({ businessName })} required minLength={2} maxLength={120} autoComplete="organization" />
            <TextField label="Your full name" value={form.fullName} onChange={(fullName) => set({ fullName })} required minLength={2} maxLength={100} autoComplete="name" />
            <div className="grid grid-cols-2 gap-4">
              <SelectField label="City" placeholder="Choose" required value={form.city} options={CITIES} onChange={(city) => set({ city, state: CITY_STATE[city] ?? "" })} />
              <TextField label="State" value={form.state} onChange={(state) => set({ state })} required maxLength={100} />
            </div>
            <TextField label="Business phone" type="tel" value={form.phone} onChange={(phone) => set({ phone })} required autoComplete="tel" />
            <TextField label="Registration number (optional)" value={form.licenseNumber} onChange={(licenseNumber) => set({ licenseNumber })} maxLength={100} hint="Helps us review your bureau faster." />
          </>
        )}
        <TextField label="Email" type="email" value={form.email} onChange={(email) => set({ email })} required maxLength={254} autoComplete="username" />
        <PasswordField label="Password" value={form.password} onChange={(password) => set({ password })} required minLength={mode === "login" ? undefined : 8} maxLength={mode === "login" ? 200 : 72} hint={mode === "login" ? undefined : "At least 8 characters."} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        {mode === "bureau" && (
          <label className="flex items-start gap-3 text-[15px] text-stone-700">
            <input type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
            <span>
              {"I have my clients' consent to share their details. "}
              I accept the <Link className="link" href="/terms" target="_blank">terms</Link> and <Link className="link" href="/privacy" target="_blank">privacy policy</Link>.
            </span>
          </label>
        )}
        <FormError message={error} />
        <Button type="submit" busy={busy} className="min-h-[48px] w-full text-base">{mode === "login" ? "Sign in" : "Register bureau"}</Button>
      </form>
      <p className="mt-6 text-center text-[15px] text-stone-600">
        {mode === "login" && <Link href="/forgot-password" className="link">Forgot your password?</Link>}
        {mode === "bureau" && <>Looking for a match yourself? <button type="button" className="link" onClick={() => change("register")}>Create a profile</button></>}
      </p>
    </>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");
  if (state === "sent") {
    return <p role="status" className="mt-4 text-lg leading-relaxed text-stone-700">If {email} has a Sutra account, a reset link is on its way. It works once, for one hour. Check your spam folder too.</p>;
  }
  return (
    <form className="mt-6 space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setState("busy");
      setError("");
      try {
        await request("/api/auth/forgot-password", { method: "POST", json: { email } });
        setState("sent");
      } catch (err) {
        setError(messageOf(err));
        setState("idle");
      }
    }}>
      <TextField label="Email" type="email" required autoComplete="username" value={email} onChange={setEmail} />
      <FormError message={error} />
      <Button type="submit" busy={state === "busy"} className="w-full">Email me a reset link</Button>
    </form>
  );
}

/** Shown where no email can be sent: an administrator calls the number on the profile. */
export function ResetRequestForm() {
  const [email, setEmail] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [dobProblem, setDobProblem] = useState("Enter the date of birth.");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  if (reply) return <p role="status" className="mt-4 text-lg leading-relaxed text-stone-700">{reply}</p>;
  return (
    <form className="mt-6 space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setTried(true);
      if (dobProblem) return;
      setBusy(true);
      setError("");
      try {
        setReply((await request<{ message: string }>("/api/support", { method: "POST", json: { kind: "PASSWORD_RESET", email, dateOfBirth, phone: phone.trim() } })).message);
      } catch (err) {
        setError(messageOf(err));
        setBusy(false);
      }
    }}>
      <TextField label="Email" type="email" required autoComplete="username" maxLength={254} value={email} onChange={setEmail} />
      <DateOfBirthField label="Date of birth on the profile" value={dateOfBirth} onChange={(value, problem) => { setDateOfBirth(value); setDobProblem(problem); }} error={tried ? dobProblem : undefined} />
      <TextField label="Phone number (optional)" type="tel" autoComplete="tel" maxLength={24} value={phone} onChange={setPhone} />
      <FormError message={error} />
      <Button type="submit" busy={busy} className="w-full">Send request</Button>
    </form>
  );
}

export function ContactForm() {
  const [name, setName] = useState("");
  const [replyOn, setReplyOn] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  if (reply) return <p role="status" className="text-lg text-stone-700">{reply}</p>;
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError("");
      const at = replyOn.trim();
      try {
        setReply((await request<{ message: string }>("/api/support", { method: "POST", json: { kind: "CONTACT", name, ...(at.includes("@") ? { email: at } : { phone: at }), message } })).message);
      } catch (err) {
        setError(messageOf(err));
        setBusy(false);
      }
    }}>
      <TextField label="Your name" required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={setName} />
      <TextField label="Phone or email to reply on" required maxLength={254} value={replyOn} onChange={setReplyOn} />
      <Field label="Message">{(id) => <textarea id={id} rows={6} required maxLength={2000} className="input" value={message} onChange={(e) => setMessage(e.target.value)} />}</Field>
      <FormError message={error} />
      <Button type="submit" busy={busy} className="w-full">Send message</Button>
    </form>
  );
}

export function ResetForm() {
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  if (state === "done") {
    return <div className="mt-4 space-y-5"><p role="status" className="text-lg text-stone-700">Your password is changed and other devices are signed out.</p><Link href="/login" className="btn-primary">Sign in</Link></div>;
  }
  return (
    <form className="mt-6 space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setState("busy");
      setError("");
      try {
        // The token travels in the URL fragment, which browsers never send to servers or in referrers.
        await request("/api/auth/reset-password", { method: "POST", json: { token: window.location.hash.slice(1), password } });
        window.history.replaceState(null, "", "/reset-password");
        setState("done");
      } catch (err) {
        setError(messageOf(err));
        setState("idle");
      }
    }}>
      <PasswordField label="New password" required minLength={8} maxLength={72} autoComplete="new-password" hint="At least 8 characters." value={password} onChange={setPassword} />
      {error && <p role="alert" className="text-[15px] text-rose-700">{error} <Link href="/forgot-password" className="link">Request a new link</Link></p>}
      <Button type="submit" busy={state === "busy"} className="w-full">Save new password</Button>
    </form>
  );
}
