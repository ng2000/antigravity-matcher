"use client";

import { ArrowLeft, Building2, ChevronRight, MessageCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { messageOf, request, RequestError } from "@/lib/client";
import { shownCommunity } from "@/lib/profile-tiers";
import { firstName } from "@/lib/voice";
import { PageTitle } from "../AppShell";
import { Photo } from "../PhotoGallery";
import { Button, EmptyState, ErrorState, LoadingStatus, Segmented, useToast } from "../ui";
import { ContactActions } from "./ContactActions";
import { AcceptSheet, EndMatchSheet, ProfileSheet, type ProfileActions } from "./ProfileSheet";
import type { Candidate, InterestItem } from "./types";

const PARTS = ["received", "sent", "accepted"] as const;
type Part = (typeof PARTS)[number];
const STATUS: Record<string, string> = { PENDING: "Waiting for a reply", DECLINED: "Not a match", WITHDRAWN: "Withdrawn" };

function viewedLine(count: number): string {
  if (count === 0) return "Nobody has viewed your profile in the last 30 days";
  return `${count} ${count === 1 ? "person" : "people"} viewed your profile in the last 30 days`;
}

export function InterestsView({
  view,
  onView,
  viewCount,
  viewed,
  newIds,
  onSeenAccepted,
  status,
  onSettings,
  onMessage,
  onMatched,
  onChanged,
  onBrowse,
}: {
  /** The part named in the address: received, sent, accepted or viewed. */
  view: string | null;
  onView: (view: string | null) => void;
  /** Profile views in the last 30 days. Null until the count has arrived. */
  viewCount: number | null;
  /** The list behind the views row. */
  viewed: React.ReactNode;
  /** People whose acceptance this member has not acted on yet. */
  newIds: string[];
  onSeenAccepted: (ids: string[]) => void;
  status: string;
  onSettings: () => void;
  onMessage: (id: string) => void;
  onMatched: (person: { id: string; fullName: string; avatarTone: string; photos?: { id: string }[]; managedByBureau?: unknown }) => void;
  onChanged: () => void;
  onBrowse: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<InterestItem[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Candidate | null>(null);
  const [confirm, setConfirm] = useState<InterestItem | null>(null);
  const [ending, setEnding] = useState<InterestItem | null>(null);
  const tab: Part = PARTS.find((part) => part === view) ?? "received";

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
  useEffect(() => {
    if (tab === "accepted" && view !== "viewed" && items) onSeenAccepted(items.filter((i) => i.status === "ACCEPTED").map((i) => i.otherCandidate.id));
  }, [tab, view, items, onSeenAccepted]);

  const refused = (err: unknown) =>
    toast.error(messageOf(err), err instanceof RequestError && err.status === 403 ? { label: "Settings", run: onSettings } : undefined);

  async function respond(item: InterestItem, next: "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "PENDING") {
    if (busy) return;
    setBusy(`${item.id}:${next}`);
    try {
      await request("/api/interests", { method: "PATCH", json: { id: item.id, status: next, from: item.status } });
      setOpen(null);
      if (next === "ACCEPTED") onMatched(item.otherCandidate);
      else if (next === "WITHDRAWN") toast("Interest withdrawn.");
      else if (next === "DECLINED") {
        toast("Declined. They see 'Not a match' and nothing else.", {
          label: "Undo",
          run: () => {
            request("/api/interests", { method: "PATCH", json: { id: item.id, status: "PENDING", from: "DECLINED" } })
              .then(() => {
                onChanged();
                return load();
              })
              .catch(refused);
          },
        });
      }
      onChanged();
      await load();
    } catch (err) {
      // The sheet showed the old state: close it, and bring the list and the badge up to date.
      setOpen(null);
      await load();
      onChanged();
      refused(err);
      await load();
      onChanged();
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  async function openProfile(id: string) {
    setBusy(`open:${id}`);
    try {
      setOpen((await request<{ candidate: Candidate }>(`/api/candidates/${id}`)).candidate);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  const blocked =
    status === "SUSPENDED" ? "Sutra has restricted your profile. You can browse but not send interests."
      : status !== "ACTIVE" ? "Your profile is hidden, so you can browse but not send interests." : undefined;

  if (view === "viewed") {
    return (
      <>
        <Button variant="quiet" className="-ml-3 mb-2" onClick={() => onView(null)}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
        <PageTitle title="Viewed your profile">People who opened your profile in the last 30 days.</PageTitle>
        {viewed}
      </>
    );
  }
  if (error && !items) return <ErrorState message={error} onRetry={load} />;
  const groups: Record<Part, InterestItem[]> = {
    received: (items ?? []).filter((i) => i.direction === "received" && i.status === "PENDING"),
    sent: (items ?? []).filter((i) => i.direction === "sent" && i.status !== "ACCEPTED"),
    accepted: (items ?? []).filter((i) => i.status === "ACCEPTED"),
  };
  const declined = (items ?? []).filter((i) => i.direction === "received" && i.status === "DECLINED");
  const list = groups[tab];
  const itemFor = (c: Candidate) => items?.find((i) => i.otherCandidate.id === c.id);
  const sheetActions: ProfileActions = {
    busy,
    blocked,
    onInterest: (c) => { const i = itemFor(c); if (i) setConfirm(i); },
    onWithdraw: (c) => { const i = itemFor(c); if (i) void respond(i, "WITHDRAWN"); },
    onDecline: (c) => { const i = itemFor(c); if (i) void respond(i, "DECLINED"); },
    onEnded: () => { setOpen(null); onChanged(); void load(); },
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

  const person = (item: InterestItem) => {
    const p = item.otherCandidate;
    return (
      <button type="button" onClick={() => openProfile(p.id)} disabled={busy !== null} className="flex items-center gap-4 text-left">
        <span className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl"><Photo photo={p.photos[0]} name={p.fullName} tone={p.avatarTone} locked={p.blurPhotos && item.status !== "ACCEPTED"} alt="" /></span>
        <span className="min-w-0">
          <span className="flex text-lg font-semibold"><span className="truncate">{p.fullName}</span><span className="shrink-0">, {p.age}</span></span>
          <span className="block text-stone-600">{[p.profession, p.city].filter(Boolean).join(", ")}</span>
          <span className="block text-sm text-stone-500">{[p.religion, shownCommunity(p.community)].filter(Boolean).join(", ")}</span>
          <span className="mt-1 block text-sm font-semibold text-brand-700">{busy === `open:${p.id}` ? "Opening…" : "View profile"}</span>
        </span>
      </button>
    );
  };

  return (
    <>
      <LoadingStatus text={items ? "" : "Loading interests"} />
      <PageTitle title="Interests" />
      {viewCount !== null &&
        (viewCount > 0 ? (
          <button type="button" onClick={() => onView("viewed")} className="card mb-4 flex min-h-[52px] w-full max-w-lg items-center justify-between gap-3 px-4 py-3 text-left font-medium">
            {viewedLine(viewCount)}
            <ChevronRight className="h-5 w-5 shrink-0 text-stone-500" aria-hidden="true" />
          </button>
        ) : (
          <p className="mb-4 max-w-lg px-1 text-sm text-stone-600">{viewedLine(0)}</p>
        ))}
      <div className="mb-5 max-w-lg">
        <Segmented
          label="Interests"
          value={tab}
          onChange={(part) => onView(part === "received" ? null : part)}
          options={[
            { value: "received", label: `Received${groups.received.length ? ` (${groups.received.length})` : ""}` },
            { value: "sent", label: "Sent" },
            { value: "accepted", label: `Accepted${groups.accepted.length ? ` (${groups.accepted.length})` : ""}` },
          ]}
        />
      </div>

      {tab === "received" && blocked && list.length > 0 && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{blocked}</p>}

      {!items ? (
        <div aria-hidden="true" className="space-y-3">{[0, 1].map((i) => <div key={i} className="card h-36 animate-pulse bg-stone-200/60" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState title={{ received: "No interests waiting", sent: "You haven't sent an interest yet", accepted: "No accepted interests yet" }[tab]} action={<Button onClick={onBrowse}>Browse profiles</Button>}>
          {{ received: "When someone is interested in you, you'll decide here. A photo and a full profile bring more replies.", sent: "Send an interest from any profile. If they accept, you can talk.", accepted: "When you and someone else both say yes, their contact details appear here." }[tab]}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map((item) => {
            const p = item.otherCandidate;
            return (
              <li key={item.id} className="card flex flex-col gap-4 p-4">
                {tab === "accepted" && newIds.includes(p.id) && <span className="self-start rounded-full bg-marigold px-3 py-1 text-xs font-semibold text-plum-deep">New match</span>}
                {person(item)}
                {item.initiatedByBureau && <p className="flex items-center gap-2 text-sm text-amber-800"><Building2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Introduced by {item.initiatedByBureau}</p>}
                {item.note && <p className="rounded-xl bg-stone-100 px-4 py-3 text-[15px] text-stone-700">{item.note}</p>}
                {tab === "accepted" && (p.contactPhone || p.contactEmail) && <ContactActions phone={p.contactPhone} email={p.contactEmail} person={p.contactPerson} />}
                <div className="mt-auto space-y-2">
                  {tab === "received" && (
                    <>
                      <div className="flex gap-2">
                        <Button variant="quiet" className="flex-1" busy={busy === `${item.id}:DECLINED`} disabled={busy !== null} onClick={() => respond(item, "DECLINED")}>Decline</Button>
                        <Button className="flex-1" busy={busy === `${item.id}:ACCEPTED`} disabled={busy !== null || Boolean(blocked)} title={blocked} onClick={() => respond(item, "ACCEPTED")}>Accept</Button>
                      </div>
                      <p className="text-sm text-stone-600">
                        {p.canChat
                          ? `Accepting opens chat and shares your phone and email with ${firstName(p.fullName)}.`
                          : `Accepting shares your phone and email with ${p.managedByBureau ?? "the bureau"}, who represent ${firstName(p.fullName)}.`}
                      </p>
                    </>
                  )}
                  {tab === "sent" && (
                    <div className="flex gap-2">
                      <span className="flex flex-1 items-center text-sm text-stone-600">{STATUS[item.status]}</span>
                      {item.status === "PENDING" && <Button variant="secondary" busy={busy === `${item.id}:WITHDRAWN`} disabled={busy !== null} onClick={() => respond(item, "WITHDRAWN")}>Withdraw</Button>}
                    </div>
                  )}
                  {tab === "accepted" && (
                    <>
                      {p.canChat ? (
                        <Button className="w-full" onClick={() => onMessage(p.id)}><MessageCircle className="h-4 w-4" aria-hidden="true" /> Message</Button>
                      ) : (
                        <p className="text-sm text-stone-600">{p.managedByBureau ?? "A bureau"} represents this person. Call or email to arrange an introduction.</p>
                      )}
                      <Button variant="quiet" className="-ml-3" onClick={() => setEnding(item)}>End this match</Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {tab === "received" && declined.length > 0 && (
        <details className="mt-6">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold">Declined by you ({declined.length})</summary>
          <ul className="mt-2 grid gap-4 lg:grid-cols-2">
            {declined.map((item) => (
              <li key={item.id} className="card flex flex-col gap-4 p-4">
                {person(item)}
                <Button variant="secondary" busy={busy === `${item.id}:ACCEPTED`} disabled={busy !== null || Boolean(blocked)} title={blocked} onClick={() => respond(item, "ACCEPTED")}>Accept after all</Button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {open && <ProfileSheet c={open} actions={sheetActions} onClose={() => setOpen(null)} />}
      {confirm && (
        <AcceptSheet
          name={confirm.otherCandidate.fullName}
          bureau={confirm.otherCandidate.canChat ? null : confirm.otherCandidate.managedByBureau}
          onClose={() => setConfirm(null)}
          onAccept={() => void respond(confirm, "ACCEPTED")}
        />
      )}
      {ending && (
        <EndMatchSheet
          name={ending.otherCandidate.fullName}
          interestId={ending.id}
          iSentInterest={ending.direction === "sent"}
          onClose={() => setEnding(null)}
          onEnded={() => { onChanged(); void load(); }}
        />
      )}
    </>
  );
}
