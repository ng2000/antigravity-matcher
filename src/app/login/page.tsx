"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { HeartHandshake, ArrowLeft, User, Building2, Loader2 } from "lucide-react";
import { CITIES, RELIGIONS } from "@/lib/constants";
import { APP_NAME } from "@/lib/branding";

function AuthFormInner({ initialMode }: { initialMode: "login" | "register" }) {
  const router = useRouter();
  const [isNavigating, startTransition] = useTransition();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [role, setRole] = useState<"USER" | "BUREAU">("USER");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<"Male" | "Female">("Male");
  const [city, setCity] = useState("Delhi NCR");
  const [religion, setReligion] = useState("Hindu");
  const [businessName, setBusinessName] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isBusy = submitting || isNavigating;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : {
              fullName,
              email,
              phone,
              password,
              role,
              gender,
              city,
              religion,
              businessName,
              licenseNumber,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      startTransition(() => {
        router.push(data.redirectTo || "/dashboard");
      });
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf7f5] px-4 py-10">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
            <HeartHandshake className="h-4 w-4" />
          </div>
          <span className="font-serif text-lg font-bold text-stone-900">{APP_NAME}</span>
        </div>
      </div>

      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setMode("login")}
            disabled={isBusy}
            aria-pressed={mode === "login"}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "login" ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            disabled={isBusy}
            aria-pressed={mode === "register"}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "register" ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"
            }`}
          >
            Create Account
          </button>
        </div>

        <h1 className="mt-5 font-serif text-2xl font-bold text-stone-900">
          {mode === "login" ? "Welcome back" : `Join ${APP_NAME}`}
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          {mode === "login"
            ? "Sign in to access your personalized portal."
            : "Create your profile to discover people and build meaningful connections."}
        </p>

        {error && (
          <div role="alert" aria-live="assertive" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "register" && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole("USER")}
                  disabled={isBusy}
                  aria-pressed={role === "USER"}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    role === "USER"
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-stone-200 text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  <User className="h-4 w-4" /> Dating Profile
                </button>
                <button
                  type="button"
                  onClick={() => setRole("BUREAU")}
                  disabled={isBusy}
                  aria-pressed={role === "BUREAU"}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    role === "BUREAU"
                      ? "border-amber-600 bg-amber-50 text-amber-800"
                      : "border-stone-200 text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  <Building2 className="h-4 w-4" /> Matchmaker Partner
                </button>
              </div>

              <div>
                <label className="label" htmlFor="fullName">Full Name</label>
                <input
                  id="fullName"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  autoComplete="name"
                  placeholder={role === "BUREAU" ? "Matchmaker name" : "Your name"}
                />
              </div>
            </>
          )}

          <div>
            <label className="label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete={mode === "login" ? "username" : "email"}
              placeholder="you@example.com"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="label" htmlFor="phone">Phone (optional)</label>
              <input
                id="phone"
                type="tel"
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                placeholder="+91 98XXX XXXXX"
              />
            </div>
          )}

          <div>
            <label className="label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder="Minimum 6 characters"
            />
          </div>

          {mode === "register" && role === "USER" && (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="label" htmlFor="gender">Gender</label>
                <select id="gender" className="input px-2.5" value={gender} onChange={(e) => setGender(e.target.value as "Male" | "Female")}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="religion">Religion</label>
                <select id="religion" className="input px-2.5" value={religion} onChange={(e) => setReligion(e.target.value)}>
                  {RELIGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="city">City</label>
                <select id="city" className="input px-2.5" value={city} onChange={(e) => setCity(e.target.value)}>
                  {CITIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode === "register" && role === "BUREAU" && (
            <div className="space-y-3 rounded-xl bg-amber-50/60 p-3.5">
              <div>
                <label className="label" htmlFor="businessName">Matchmaking Service Name</label>
                <input
                  id="businessName"
                  className="input"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  required
                  autoComplete="organization"
                  placeholder="Your service name"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="label" htmlFor="bureauCity">City</label>
                  <select id="bureauCity" className="input px-2.5" value={city} onChange={(e) => setCity(e.target.value)}>
                    {CITIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="licenseNumber">License / Reg #</label>
                  <input
                    id="licenseNumber"
                    className="input"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>
              <p className="text-[11px] text-amber-800">
                Matchmaker partner accounts are reviewed before directory features are enabled.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            aria-busy={isBusy}
            className="btn-primary w-full"
          >
            {isBusy
              ? <><Loader2 className="h-4 w-4 animate-spin" />{mode === "login" ? "Signing in..." : "Creating account..."}</>
              : mode === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: { mode?: string };
}) {
  const initialMode = searchParams.mode === "register" ? "register" : "login";
  return <AuthFormInner key={initialMode} initialMode={initialMode} />;
}
