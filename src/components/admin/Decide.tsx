"use client";

import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { Button, ChoiceGroup, Field, FormError, Sheet, SheetCancel, useToast } from "../ui";

/** One decision on a report: the outcome and the closing happen together. */
export function DecideReport({ report, onClose, onDone }: { report: { id: string; reason: string; name: string }; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [outcome, setOutcome] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Decide" size="sm" onClose={onClose} dirty={outcome !== "" || note !== ""}>
      <form className="space-y-4 p-5" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const suspend = outcome === "SUSPEND";
        try {
          await request(`/api/admin/reports/${report.id}`, {
            method: "PATCH",
            json: { status: suspend ? "RESOLVED" : "DISMISSED", suspendProfile: suspend, ...(note.trim() ? { resolutionNote: note.trim() } : {}) },
          });
          toast(suspend ? "Profile suspended and report closed." : "Report closed with no action.");
          onDone();
          onClose();
        } catch (err) {
          setError(messageOf(err));
          setBusy(false);
        }
      }}>
        <p className="text-stone-700">{report.reason}. About {report.name}.</p>
        <ChoiceGroup label="Outcome" size="card" value={outcome} onChange={setOutcome} options={[{ value: "NONE", label: "No action" }, { value: "SUSPEND", label: "Suspend profile" }]} />
        <Field label="Note (optional)">{(id) => <textarea id={id} rows={3} maxLength={500} className="input" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <SheetCancel>Cancel</SheetCancel>
          <Button type="submit" busy={busy} disabled={!outcome}>Confirm</Button>
        </div>
      </form>
    </Sheet>
  );
}
