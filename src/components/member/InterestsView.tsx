"use client";

import { Building2, Mail, MessageCircle, Phone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { shownCommunity } from "@/lib/profile-tiers";
import { PageTitle } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { Button, EmptyState, ErrorState, Segmented, useToast } from "../ui";
import { ProfileSheet, type ProfileActions } from "./ProfileSheet";
import type { Candidate, InterestItem } from "./types";

type Tab = "received" | "sent" | "matched";
const STATUS: Record<string, string> = { PENDING: "Waiting for a reply", DECLINED: "Not a match", WITHDRAWN: "Withdrawn" };

export function InterestsView({
  onMessage,
  onMatched,
  onChanged,
  onBrowse,
}: {
  onMessage: (id: string) => void;
  onMatched: (person: { id: string; fullName: string; avatarTone: string; photos?: { id: string }[]; managedByBureau?: unknown }) => void;
  onChanged: () => void;
  onBrowse: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<InterestItem[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("received");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Candidate | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setItems((await request<{ interests: InterestItem[] }>("/api/interests")).interests);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function respond(item: InterestItem, status: "ACCEPTED" | "DECLINED" | "WITHDRAWN") {
    if (busy) return;
    setBusy(`${item.id}:${status}`);
    try {
      await request("/api/interests", { method: "PATCH", json: { id: item.id, status } });
      setOpen(null);
      if (status === "ACCEPTED") onMatched(item.otherCandidate);
      else toast(status === "DECLINED" ? "Declined. They aren't sent a message." : "Interest withdrawn.");
      onChanged();
      await load();
    } catch (err) {
      // The sheet showed the old state: close it, and bring the list and the badge up to date.
      setOpen(null);
      await load();
      onChanged();
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  async function view(id: string) {
    setBusy(`open:${id}`);
    try {
      setOpen((await request<{ candidate: Candidate }>(`/api/candidates/${id}`)).candidate);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  if (error && !items) return <ErrorState message={error} onRetry={load} />;
  const groups: Record<Tab, InterestItem[]> = {
    received: (items ?? []).filter((i) => i.direction === "received" && i.status === "PENDING"),
    sent: (items ?? []).filter((i) => i.direction === "sent" && i.status !== "ACCEPTED"),
    matched: (items ?? []).filter((i) => i.status === "ACCEPTED"),
  };
  const list = groups[tab];
  const itemFor = (c: Candidate) => items?.find((i) => i.otherCandidate.id === c.id);
  const sheetActions: ProfileActions = {
    busy,
    onInterest: (c) => { const i = itemFor(c); if (i) void respond(i, "ACCEPTED"); },
    onWithdraw: (c) => { const i = itemFor(c); if (i) void respond(i, "WITHDRAWN"); },
    onPass: () => setOpen(null),
    onSave: async (c) => {
      try {
        const { shortlisted } = await request<{ shortlisted: boolean }>("/api/shortlist", { method: "POST", json: { targetCandidateId: c.id } });
        setOpen({ ...c, shortlisted });
        toast(shortlisted ? "Saved." : "Removed from saved.");
      } catch (err) {
        toast.error(messageOf(err));
      }
    },
    onMessage,
    onRemoved: () => { setOpen(null); onChanged(); void load(); },
  };

  return (
    <>
      <PageTitle title="Interests" />
      <div className="mb-5 max-w-lg">
        <Segmented
          label="Interests"
          value={tab}
          onChange={setTab}
          options={[
            { value: "received", label: `Received${groups.received.length ? ` (${groups.received.length})` : ""}` },
            { value: "sent", label: "Sent" },
            { value: "matched", label: `Matched${groups.matched.length ? ` (${groups.matched.length})` : ""}` },
          ]}
        />
      </div>

      {!items ? (
        <div role="status" aria-label="Loading interests" className="space-y-3">{[0, 1].map((i) => <div key={i} className="card h-36 animate-pulse bg-stone-200/60" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState title={{ received: "No interests waiting", sent: "You haven't sent an interest yet", matched: "No matches yet" }[tab]} action={<Button onClick={onBrowse}>Browse matches</Button>}>
          {{ received: "When someone is interested in you, you'll decide here. A photo and a full profile bring more replies.", sent: "Send an interest from any profile. If they accept, you can talk.", matched: "When you and someone else both say yes, their contact details appear here." }[tab]}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map((item) => {
            const p = item.otherCandidate;
            const accepted = item.status === "ACCEPTED";
            return (
              <li key={item.id} className="card flex flex-col gap-4 p-4">
                <button type="button" onClick={() => view(p.id)} disabled={busy !== null} className="flex items-center gap-4 text-left">
                  <span className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl"><Photo photo={p.photos[0]} name={p.fullName} tone={p.avatarTone} locked={p.blurPhotos && !accepted} /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-semibold">{p.fullName}, {p.age}</span>
                    <span className="block text-stone-600">{[p.profession, p.city].filter(Boolean).join(", ")}</span>
                    <span className="block text-sm text-stone-500">{[p.religion, shownCommunity(p.community)].filter(Boolean).join(", ")}</span>
                    <span className="mt-1 block text-sm font-semibold text-brand-700">{busy === `open:${p.id}` ? "Opening…" : "View profile"}</span>
                  </span>
                </button>
                {item.initiatedByBureau && <p className="flex items-center gap-2 text-sm text-amber-800"><Building2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Introduced by {item.initiatedByBureau}</p>}
                {item.note && <p className="rounded-xl bg-stone-100 px-4 py-3 text-[15px] text-stone-700">{item.note}</p>}
                {accepted && (p.contactPhone || p.contactEmail) && (
                  <div className="space-y-1.5 text-[15px]">
                    {p.contactPhone && <a className="flex items-center gap-2 font-medium" href={`tel:${p.contactPhone.replace(/\s/g, "")}`}><Phone className="h-4 w-4 text-stone-500" aria-hidden="true" /> {p.contactPhone}</a>}
                    {p.contactEmail && <a className="flex items-center gap-2 break-all font-medium" href={`mailto:${p.contactEmail}`}><Mail className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" /> {p.contactEmail}</a>}
                  </div>
                )}
                <div className="mt-auto flex gap-2">
                  {tab === "received" && (
                    <>
                      <Button variant="secondary" className="flex-1" busy={busy === `${item.id}:DECLINED`} disabled={busy !== null} onClick={() => respond(item, "DECLINED")}>Decline</Button>
                      <Button className="flex-1" busy={busy === `${item.id}:ACCEPTED`} disabled={busy !== null} onClick={() => respond(item, "ACCEPTED")}>Accept</Button>
                    </>
                  )}
                  {tab === "sent" && (
                    <>
                      <span className="flex flex-1 items-center text-sm text-stone-600">{STATUS[item.status]}</span>
                      {item.status === "PENDING" && <Button variant="secondary" busy={busy === `${item.id}:WITHDRAWN`} disabled={busy !== null} onClick={() => respond(item, "WITHDRAWN")}>Withdraw</Button>}
                    </>
                  )}
                  {tab === "matched" && (p.canChat ? (
                    <Button className="flex-1" onClick={() => onMessage(p.id)}><MessageCircle className="h-4 w-4" aria-hidden="true" /> Message</Button>
                  ) : (
                    <p className="text-sm text-stone-600">{p.managedByBureau ?? "A bureau"} represents this person. Call or email to arrange an introduction.</p>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {open && <ProfileSheet c={open} actions={sheetActions} onClose={() => setOpen(null)} />}
    </>
  );
}
