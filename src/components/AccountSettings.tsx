"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { messageOf, request, RequestError } from "@/lib/client";
import { forgetPush, pushEndpoint, pushIsOn, pushSupported, turnPushOff, turnPushOn } from "@/lib/push-client";
import { SignOutSheet } from "./AppShell";
import { paintThemeColor } from "@/lib/theme-color";
import { Button, PasswordField, Segmented, Sheet, Switch, useToast, FormError, TextField, type SheetHandle } from "./ui";

type Theme = "system" | "light" | "dark";

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  paintThemeColor(theme);
}

export interface ChangedEmail {
  email: string;
  contactEmail: string;
}

/** A new sign-in email, confirmed with the password. Used by Settings and by first run. */
export function ChangeEmailSheet({ onClose, onChanged }: { onClose: () => void; onChanged: (result: ChangedEmail) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const sheet = useRef<SheetHandle>(null);
  return (
    <Sheet ref={sheet} title="Change email" size="sm" onClose={onClose} dirty={email !== "" || password !== ""}>
      <form className="space-y-4 p-5" noValidate onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const changed = await request<ChangedEmail>("/api/account", { method: "PATCH", json: { email, password } });
          // The sheet's history entry goes first: reloading the page data while stepping back reloads the page.
          sheet.current?.close(() => onChanged(changed));
        } catch (err) {
          setError({ field: err instanceof RequestError ? err.field : undefined, message: messageOf(err) });
          setBusy(false);
        }
      }}>
        <TextField label="New email" type="email" autoComplete="email" maxLength={254} value={email} onChange={setEmail} error={error?.field === "email" ? error.message : undefined} />
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} error={error?.field === "password" ? error.message : undefined} />
        <FormError message={error && !error.field ? error.message : ""} />
        <Button type="submit" busy={busy} className="w-full">Change email</Button>
      </form>
    </Sheet>
  );
}

/** The delete confirm, which asks for the password. Used by Settings and by first run. */
export function DeleteAccountSheet({ role = "USER", onClose }: { role?: "USER" | "BUREAU" | "ADMIN"; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Delete your account?" size="sm" onClose={onClose}>
      <form className="space-y-4 p-5" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await request("/api/account", { method: "DELETE", json: { password } });
          await forgetPush();
          window.location.assign("/");
        } catch (err) {
          setError(messageOf(err));
          setBusy(false);
        }
      }}>
        <p className="text-stone-700">{role === "BUREAU" ? "This permanently removes your bureau, your managed client profiles, their photos, notes and introductions." : "This permanently removes your profile, photos, matches and messages."} It can&apos;t be undone.</p>
        <p className="text-stone-700">Reports made about this account are kept for safety checks.</p>
        <PasswordField label="Enter your password to confirm" autoComplete="current-password" required value={password} onChange={setPassword} />
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Keep account</Button>
          <Button type="submit" variant="danger" busy={busy}>Delete account</Button>
        </div>
      </form>
    </Sheet>
  );
}

/** Members only, and only where the browser can show notifications. */
function NotificationRow({ memberId }: { memberId: string }) {
  const toast = useToast();
  /** Null until the browser has been asked. */
  const [state, setState] = useState<"on" | "off" | "blocked" | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!pushSupported()) return;
    if (Notification.permission === "denied") setState("blocked");
    else void pushIsOn(memberId).then((on) => setState(on ? "on" : "off"));
  }, [memberId]);
  if (!state) return null;
  if (state === "blocked") {
    return (
      <div>
        <p className="text-sm font-semibold text-stone-900">Notifications on this phone</p>
        <p className="mt-0.5 text-sm text-stone-600">Notifications are blocked for Sutra in this browser&apos;s settings.</p>
      </div>
    );
  }
  return (
    <Switch label="Notifications on this phone" description="A short alert for a new interest, a match or a message. It never shows names." disabled={busy} checked={state === "on"} onChange={async (on) => {
      setBusy(true);
      try {
        if (on) {
          const permission = await turnPushOn(memberId);
          setState(permission === "granted" ? "on" : permission === "denied" ? "blocked" : "off");
        } else {
          await turnPushOff();
          setState("off");
        }
      } catch (err) {
        // A reply from the server says why, such as the limit on phones.
        toast.error(err instanceof RequestError ? err.message : `Couldn't turn ${on ? "on" : "off"} notifications. Check your connection and try again.`);
      }
      setBusy(false);
    }} />
  );
}

export function AccountSettings({ email, role, memberId, onEmailChanged }: { email: string; role: "USER" | "BUREAU" | "ADMIN"; /** The member's profile: shows the notification switch. */ memberId?: string; onEmailChanged?: (result: ChangedEmail) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [signedInAs, setSignedInAs] = useState(email);
  const [changingEmail, setChangingEmail] = useState(false);
  const [theme, setTheme] = useState<Theme>("system");
  const [dialog, setDialog] = useState<"password" | "delete" | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The box the server refused: its message goes under it. */
  const [refused, setRefused] = useState("");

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
    setRefused("");
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setRefused("");
    try {
      await work();
    } catch (err) {
      setError(messageOf(err));
      setRefused(err instanceof RequestError ? err.field ?? "" : "");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card space-y-5 p-5">
        <div>
          <h2 className="text-lg font-semibold">Account</h2>
          <p className="break-words text-sm text-stone-600">Signed in as {signedInAs}</p>
        </div>
        <div className="max-w-sm">
          <p className="label">Appearance</p>
          <Segmented label="Appearance" value={theme} onChange={chooseTheme} options={[{ value: "system", label: "Automatic" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
        </div>
        {memberId && <NotificationRow memberId={memberId} />}
        <div className="flex flex-wrap gap-2">
          {role === "USER" && <Button variant="secondary" onClick={() => setChangingEmail(true)}>Change email</Button>}
          <Button variant="secondary" onClick={() => open("password")}>Change password</Button>
          <Button variant="secondary" onClick={async () => {
            try {
              await request("/api/account/sessions", { method: "DELETE", json: { endpoint: await pushEndpoint() } });
              toast("Signed out on every other device.");
            } catch (err) {
              toast.error(messageOf(err));
            }
          }}>Sign out other devices</Button>
          <Button variant="secondary" onClick={() => setSigningOut(true)}>Sign out</Button>
          {role !== "ADMIN" && <Button variant="quiet" className="text-rose-700" onClick={() => open("delete")}>Delete account</Button>}
        </div>
      </section>

      {changingEmail && (
        <ChangeEmailSheet
          onClose={() => setChangingEmail(false)}
          onChanged={(result) => {
            setSignedInAs(result.email);
            onEmailChanged?.(result);
            // The page was rendered with the old address.
            router.refresh();
          }}
        />
      )}
      {dialog === "password" && (
        <Sheet title="Change password" size="sm" onClose={() => open(null)} dirty={current !== "" || next !== ""}>
          <form className="space-y-4 p-5" onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await request("/api/account/password", { method: "POST", json: { currentPassword: current, newPassword: next, endpoint: await pushEndpoint() } });
              open(null);
              toast("Password changed. Other devices are signed out.");
            });
          }}>
            <PasswordField label="Current password" autoComplete="current-password" required value={current} error={refused === "currentPassword" ? error : undefined} onChange={(value) => { setRefused(""); setError(""); setCurrent(value); }} />
            <PasswordField label="New password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters." value={next} error={refused === "newPassword" ? error : undefined} onChange={(value) => { setRefused(""); setError(""); setNext(value); }} />
            <FormError message={refused ? "" : error} />
            <Button type="submit" busy={busy} className="w-full">Change password</Button>
          </form>
        </Sheet>
      )}
      {dialog === "delete" && <DeleteAccountSheet role={role} onClose={() => open(null)} />}
      {signingOut && <SignOutSheet email={signedInAs} onClose={() => setSigningOut(false)} />}
    </>
  );
}
