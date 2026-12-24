"use client";

import { Button, TextField, useToast } from "../ui";

// 32 characters, so each random byte picks one evenly; no l or o, which read like 1 and 0.
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

const generate = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => ALPHABET[byte % ALPHABET.length]).join("");

/** A password an administrator sets for someone else: visible, so it can be read out or copied. */
export function PasswordBox({ label, value, error, onChange }: { label: string; value: string; error?: string; onChange: (value: string) => void }) {
  const toast = useToast();
  return (
    <div>
      <TextField label={label} error={error} type="text" required minLength={8} maxLength={72} autoComplete="off" autoCapitalize="none" spellCheck={false} hint="They should change it after signing in." value={value} onChange={onChange} />
      <div className="mt-2 flex gap-2">
        <Button variant="secondary" onClick={() => onChange(generate())}>Generate</Button>
        <Button variant="secondary" disabled={!value} onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast("Password copied.");
          } catch {
            toast.error("Couldn't copy. Select the password and copy it.");
          }
        }}>Copy</Button>
      </div>
    </div>
  );
}
