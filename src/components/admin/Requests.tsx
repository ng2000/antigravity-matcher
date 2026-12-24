"use client";

import { useCallback, useEffect, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { formatPhone } from "@/lib/phone";
import { PageTitle } from "../AppShell";
import { Button, EmptyState, ErrorState, Field, FormError, Sheet, SheetCancel, useToast } from "../ui";

/** What the "Set a new password" sheet needs to know about an account. */
export interface ResetTarget {
  id: string;
  email: string;
  role: string;
  candidate: { contactPhone: string | null } | null;
}

interface SupportItem {
  id: string;
  kind: "PASSWORD_RESET" | "CONTACT";
  email: string;
  name: string | null;
  typedPhone: string | null;
  dateOfBirth: string | null;
  message: string | null;
  createdAt: string;
  account: { id: string; email: string; role: string; profileCode: string | null; profilePhone: string; dateOfBirthMatches: boolean } | null;
}

function CloseRequest({ item, onClose, onClosed }: { item: SupportItem; onClose: () => void; onClosed: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Close the request" size="sm" onClose={onClose} dirty={note !== ""}>
      <form className="space-y-4 p-5" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await request(`/api/admin/support/${item.id}`, { method: "PATCH", json: { status: "DONE", note } });
          toast("Request closed.");
          onClosed();
          onClose();
        } catch (err) {
          setError(messageOf(err));
          setBusy(false);
        }
      }}>
        <Field label="Note">{(id) => <textarea id={id} rows={3} required maxLength={500} className="input" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <SheetCancel>Cancel</SheetCancel>
          <Button type="submit" busy={busy}>Close</Button>
        </div>
      </form>
    </Sheet>
  );
}

export function Requests({ onChanged, onReset }: { onChanged: () => void; onReset: (account: ResetTarget, done: () => void) => void }) {
  const toast = useToast();
  const [data, setData] = useState<{ requests: SupportItem[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState<SupportItem | null>(null);
  const load = useCallback(async () => {
    setError("");
    try {
      setData(await request<{ requests: SupportItem[]; total: number }>("/api/admin/support"));
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const changed = () => {
    void load();
    onChanged();
  };

  // The password is already set by now, so only the request is left to close.
  async function markReset(item: SupportItem) {
    try {
      await request(`/api/admin/support/${item.id}`, { method: "PATCH", json: { status: "DONE", note: "New password set after a call to the number on the profile." } });
    } catch (err) {
      toast.error(messageOf(err));
    }
    changed();
  }

  return (
    <>
      <PageTitle title="Requests">Call only the number on the profile. An email, a date of birth or a typed number does not prove who is asking.</PageTitle>
      {error ? <ErrorState message={error} onRetry={load} /> : !data ? <div role="status" aria-label="Loading requests" className="card h-72 animate-pulse bg-stone-200/60" /> : data.requests.length === 0 ? <EmptyState title="No open requests" /> : (
        <ul className="card divide-y divide-stone-200">
          {data.requests.map((item) => {
            const account = item.account;
            const reset = item.kind === "PASSWORD_RESET";
            const canReset = reset && account?.role === "USER" && Boolean(account.profilePhone);
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                <div className="min-w-[240px] flex-1 space-y-1 text-[15px]">
                  <p className="font-semibold">{reset ? "Password reset" : `Message from ${item.name}`}</p>
                  {item.email && <p className="break-all text-stone-600">{item.email}</p>}
                  {item.message && <p className="whitespace-pre-line break-words text-stone-700">{item.message}</p>}
                  {reset && !account && <p>No account uses this email.</p>}
                  {reset && account && account.role !== "USER" && <p>This is not a member account.</p>}
                  {account?.profileCode && <p>Profile {account.profileCode}</p>}
                  {reset && account?.role === "USER" && <p>Date of birth {account.dateOfBirthMatches ? "matches" : "does not match"} the profile.</p>}
                  {reset && account?.role === "USER" && (account.profilePhone
                    ? <p>Call this number: <a className="link" href={`tel:${account.profilePhone}`}>{formatPhone(account.profilePhone)}</a></p>
                    : <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">No phone on profile. Do not reset on these details alone.</p>)}
                  {item.typedPhone && <p>{formatPhone(item.typedPhone)}{reset && <span className="text-stone-600"> Typed in the request. Not verified.</span>}</p>}
                  <p className="text-sm text-stone-500">{new Date(item.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canReset && account && <Button onClick={() => onReset({ id: account.id, email: account.email, role: account.role, candidate: { contactPhone: account.profilePhone } }, () => void markReset(item))}>Set a new password</Button>}
                  <Button variant="secondary" onClick={() => setClosing(item)}>Close</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.total > data.requests.length && <p className="mt-3 text-sm text-stone-600">Showing the oldest {data.requests.length} of {data.total}.</p>}
      {closing && <CloseRequest item={closing} onClose={() => setClosing(null)} onClosed={changed} />}
    </>
  );
}
