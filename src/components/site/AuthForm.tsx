"use client";

import Link from "next/link";
import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CITIES, CITY_STATE, MANAGED_BY } from "@/lib/constants";
import { Button, Segmented, SelectField, TextField, FormError } from "../ui";

export type AuthMode = "login" | "register" | "bureau";

export function AuthForm({ initialMode }: { initialMode: AuthMode }) {
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({ fullName: "", email: "", password: "", managedByLabel: "Self", gender: "", dateOfBirth: "", businessName: "", licenseNumber: "", city: "", state: "", phone: "" });
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function change(next: AuthMode) {
    setMode(next);
    setError("");
    window.history.replaceState(null, "", next === "login" ? "/login" : `/login?mode=register${next === "bureau" ? "&as=bureau" : ""}`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "register" && !form.gender) {
      setError("Choose whether this profile is for a bride or a groom.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { email, password } = form;
      const { fullName, managedByLabel, gender, dateOfBirth, businessName, licenseNumber, city, state, phone } = form;
      const { redirectTo } = await request<{ redirectTo: string }>(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        json:
          mode === "login"
            ? { email, password }
            : mode === "register"
              ? { role: "USER", fullName, email, password, managedByLabel, gender, dateOfBirth, acceptTerms: terms }
              : { role: "BUREAU", fullName, email, password, businessName, licenseNumber, city, state, phone, acceptTerms: terms },
      });
      window.location.assign(redirectTo);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  const relative = form.managedByLabel !== "Self";
  return (
    <>
      <h1 className="font-serif text-4xl">{{ login: "Welcome back", register: "Create a profile", bureau: "Register your bureau" }[mode]}</h1>
      <p className="mt-2 text-stone-600">
        {mode === "login" ? <>New to Sutra? <button type="button" className="link" onClick={() => change("register")}>Create a profile</button></> : <>Already registered? <button type="button" className="link" onClick={() => change("login")}>Sign in</button></>}
      </p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "register" && (
          <>
            <SelectField label="Who are you creating this for?" value={form.managedByLabel} onChange={(managedByLabel) => set({ managedByLabel })} options={MANAGED_BY.map((value) => ({ value, label: { Self: "Myself", Parent: "My son or daughter", Sibling: "My brother or sister", Relative: "A relative", Friend: "A friend" }[value] ?? value }))} />
            <div>
              <p className="label">Profile is for a</p>
              <Segmented label="Profile is for a" value={form.gender} onChange={(gender) => set({ gender })} options={[{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }]} />
            </div>
            <TextField label={relative ? "Their full name" : "Full name"} value={form.fullName} onChange={(fullName) => set({ fullName })} required minLength={2} maxLength={100} autoComplete={relative ? "off" : "name"} />
            <TextField label={relative ? "Their date of birth" : "Date of birth"} type="date" value={form.dateOfBirth} onChange={(dateOfBirth) => set({ dateOfBirth })} required hint="Brides must be 18 or older and grooms 21 or older. Others see only the age." />
          </>
        )}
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
        <TextField label={mode === "register" && relative ? "Your email" : "Email"} type="email" value={form.email} onChange={(email) => set({ email })} required maxLength={254} autoComplete="username" />
        <TextField label="Password" type="password" value={form.password} onChange={(password) => set({ password })} required minLength={mode === "login" ? undefined : 8} maxLength={mode === "login" ? 200 : 72} hint={mode === "login" ? undefined : "At least 8 characters."} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        {mode !== "login" && (
          <label className="flex items-start gap-3 text-[15px] text-stone-700">
            <input type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#7e1f57]" />
            <span>
              {mode === "register" ? (relative ? "They know about this profile and are looking to marry. " : "I'm looking to marry. ") : "I have my clients' consent to share their details. "}
              I accept the <Link className="link" href="/terms" target="_blank">terms</Link> and <Link className="link" href="/privacy" target="_blank">privacy policy</Link>.
            </span>
          </label>
        )}
        <FormError message={error} />
        <Button type="submit" busy={busy} className="min-h-[48px] w-full text-base">{{ login: "Sign in", register: "Create profile", bureau: "Register bureau" }[mode]}</Button>
      </form>
      <p className="mt-6 text-center text-[15px] text-stone-600">
        {mode === "login" && <Link href="/forgot-password" className="link">Forgot your password?</Link>}
        {mode === "register" && <>Marriage bureau? <button type="button" className="link" onClick={() => change("bureau")}>Register here</button></>}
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
      <TextField label="New password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" hint="At least 8 characters." value={password} onChange={setPassword} />
      {error && <p role="alert" className="text-[15px] text-rose-700">{error} <Link href="/forgot-password" className="link">Request a new link</Link></p>}
      <Button type="submit" busy={state === "busy"} className="w-full">Save new password</Button>
    </form>
  );
}
