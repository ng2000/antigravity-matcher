"use client";

import { useEffect, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { Button, Segmented, Sheet, TextField, useToast, FormError } from "./ui";

type Theme = "system" | "light" | "dark";

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function AccountSettings({ email, role }: { email: string; role: "USER" | "BUREAU" | "ADMIN" }) {
  const toast = useToast();
  const [theme, setTheme] = useState<Theme>("system");
  const [dialog, setDialog] = useState<"password" | "delete" | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sutra-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    } catch {}
  }, []);

  function chooseTheme(value: Theme) {
    setTheme(value);
    applyTheme(value);
    try {
      if (value === "system") localStorage.removeItem("sutra-theme");
      else localStorage.setItem("sutra-theme", value);
    } catch {}
  }

  function open(which: "password" | "delete" | null) {
    setDialog(which);
    setCurrent("");
    setNext("");
    setError("");
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card space-y-5 p-5">
        <div>
          <h2 className="text-lg font-semibold">Account</h2>
          <p className="text-sm text-stone-600">Signed in as {email}</p>
        </div>
        <div className="max-w-sm">
          <p className="label">Appearance</p>
          <Segmented label="Appearance" value={theme} onChange={chooseTheme} options={[{ value: "system", label: "Automatic" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => open("password")}>Change password</Button>
          <Button variant="secondary" onClick={async () => {
            try {
              await request("/api/account/sessions", { method: "DELETE" });
              toast("Signed out on every other device.");
            } catch (err) {
              toast(messageOf(err));
            }
          }}>Sign out other devices</Button>
          {role !== "ADMIN" && <Button variant="quiet" className="text-rose-700" onClick={() => open("delete")}>Delete account</Button>}
        </div>
      </section>

      {dialog === "password" && (
        <Sheet title="Change password" size="sm" onClose={() => open(null)}>
          <form className="space-y-4 p-5" onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await request("/api/account/password", { method: "POST", json: { currentPassword: current, newPassword: next } });
              open(null);
              toast("Password changed. Other devices are signed out.");
            });
          }}>
            <TextField label="Current password" type="password" autoComplete="current-password" required value={current} onChange={setCurrent} />
            <TextField label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters." value={next} onChange={setNext} />
            <FormError message={error} />
            <Button type="submit" busy={busy} className="w-full">Change password</Button>
          </form>
        </Sheet>
      )}
      {dialog === "delete" && (
        <Sheet title="Delete your account?" size="sm" onClose={() => open(null)}>
          <form className="space-y-4 p-5" onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await request("/api/account", { method: "DELETE", json: { password: current } });
              window.location.assign("/");
            });
          }}>
            <p className="text-stone-700">{role === "BUREAU" ? "This permanently removes your bureau, your managed client profiles, their photos, notes and introductions." : "This permanently removes your profile, photos, matches and messages."} It can&apos;t be undone.</p>
            <TextField label="Enter your password to confirm" type="password" autoComplete="current-password" required value={current} onChange={setCurrent} />
            <FormError message={error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => open(null)}>Keep account</Button>
              <Button type="submit" variant="danger" busy={busy}>Delete account</Button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  );
}
