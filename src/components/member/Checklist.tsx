"use client";

import { ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { checklist, type ChecklistItem } from "@/lib/profile-tiers";
import { pushSupported } from "@/lib/push-client";
import { Button } from "../ui";
import type { MyProfile } from "./types";

export type Opens = Exclude<ChecklistItem["opens"], "">;

/** What the browser holds under this key, or nothing when storage cannot be read. */
export function stored(key: string, where: "local" | "session" = "local"): string | null {
  try {
    return (where === "local" ? window.localStorage : window.sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

/** The toast after a save: it says the new score when the save changed it. */
export function savedMessage(before: MyProfile, after: Partial<MyProfile>): string {
  const was = checklist(before, { photoCount: before.photos?.length ?? 0 }).score;
  const score = after.completionScore;
  return before.onboardedAt && score !== undefined && score !== was ? `Saved. Your profile is ${score}% complete.` : "Saved.";
}

/* ---------------------------------------------------------------- what is closed, per device */

const WEEK = 7 * 86_400_000;
/** "Not now" on the notification card. */
export const PUSH_SNOOZE = 2 * WEEK;

interface Saved {
  /** Item key to the time until which its card stays closed. */
  closed: Record<string, number>;
  /** Who the first interest went to. */
  askedBy: string;
  firstSession: boolean;
}

export interface Nudges {
  /** False until the browser's storage has been read, so no card flashes. */
  ready: boolean;
  firstSession: boolean;
  askedBy: string;
  closed: (item: string) => boolean;
  close: (item: string, forMs?: number) => void;
  interestSent: (name: string) => void;
}

export function useNudges(profileId: string): Nudges {
  const key = `sutra:nudges:${profileId}`;
  const [state, setState] = useState<Saved | null>(null);
  useEffect(() => {
    let kept: Partial<Saved> = {};
    try {
      kept = JSON.parse(stored(key) ?? "{}");
    } catch {}
    setState({ closed: kept.closed ?? {}, askedBy: kept.askedBy ?? "", firstSession: Boolean(stored(`sutra:firstSession:${profileId}`, "session")) });
  }, [key, profileId]);
  const change = useCallback(
    (next: (s: Saved) => Saved) =>
      setState((current) => {
        if (!current) return current;
        const made = next(current);
        try {
          window.localStorage.setItem(key, JSON.stringify({ closed: made.closed, askedBy: made.askedBy }));
        } catch {}
        return made;
      }),
    [key]
  );
  return {
    ready: state !== null,
    firstSession: state?.firstSession ?? true,
    askedBy: state?.askedBy ?? "",
    closed: (item) => (state?.closed[item] ?? 0) > Date.now(),
    close: (item, forMs = WEEK) => change((s) => ({ ...s, askedBy: item === "photo" ? "" : s.askedBy, closed: { ...s.closed, [item]: Date.now() + forMs } })),
    // Only the first one: the card keeps that name.
    interestSent: (name) => change((s) => (s.askedBy ? s : { ...s, askedBy: name })),
  };
}

/* ---------------------------------------------------------------- the next step on Matches */

export interface NextStep {
  title: string;
  text?: string;
  action: string;
  onAction: () => void;
  onClose?: () => void;
  /** Words for the way to close the card, where an icon is not enough. */
  closeLabel?: string;
}

/**
 * The single next step: the check while it is waiting, then, after a first interest, notifications if
 * the phone has not been asked, then the photo if there is none, then, from the second session, the first open item of the checklist.
 */
export function nextStepFor({ profile, photoCount, checkWaiting, nudges, onCheck, onOpen, onTurnOn }: {
  profile: MyProfile;
  photoCount: number;
  checkWaiting: boolean;
  nudges: Nudges;
  onCheck: () => void;
  onOpen: (what: Opens) => void;
  onTurnOn: () => void;
}): NextStep | null {
  if (checkWaiting) return { title: "Check a few details on your profile", action: "Check now", onAction: onCheck };
  if (!nudges.ready) return null;
  // Read only once the browser is there. A phone that has answered is not asked again.
  if (nudges.askedBy && !nudges.closed("push") && pushSupported() && Notification.permission === "default") {
    return { title: `Get a notification when ${nudges.askedBy} replies.`, action: "Turn on", onAction: onTurnOn, closeLabel: "Not now", onClose: () => nudges.close("push", PUSH_SNOOZE) };
  }
  const photo = (title: string, text?: string): NextStep => ({ title, text, action: "Add", onAction: () => onOpen("photos"), onClose: () => nudges.close("photo") });
  if (nudges.askedBy && photoCount === 0 && !nudges.closed("photo")) return photo(`Add a photo so ${nudges.askedBy}'s family can see who is asking.`);
  if (nudges.firstSession) return null;
  const item = checklist(profile, { photoCount }).items.find((i) => !i.done && i.opens);
  if (!item || nudges.closed(item.key)) return null;
  if (item.key === "photo") return photo("Add a photo");
  return { title: item.label, text: item.benefit, action: "Add", onAction: () => onOpen(item.opens as Opens), onClose: () => nudges.close(item.key) };
}

/** `line` is the swipe view's form: the title alone, on as little height as it can take. */
export function NextStepCard({ step, line = false }: { step: NextStep; line?: boolean }) {
  // Two worded buttons leave a phone too little width for the title, so they go under it.
  const stacked = Boolean(step.closeLabel) && !line;
  return (
    <aside data-next-step className={`card flex items-center gap-2 pl-4 ${line ? "py-1" : "py-2"} ${step.onClose ? "pr-1" : "pr-3"} ${stacked ? "flex-wrap justify-end" : ""}`}>
      <div className={`min-w-0 flex-1 ${stacked ? "basis-full sm:basis-0" : ""}`}>
        <p className="text-sm font-semibold">{step.title}</p>
        {!line && step.text && <p className="text-sm text-stone-600">{step.text}</p>}
      </div>
      <Button variant="secondary" className="shrink-0" onClick={step.onAction}>{step.action}</Button>
      {step.onClose && step.closeLabel && <Button variant="quiet" className="shrink-0" onClick={step.onClose}>{step.closeLabel}</Button>}
      {step.onClose && !step.closeLabel && (
        <button type="button" className="icon-btn shrink-0" aria-label="Hide this card" onClick={step.onClose}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}

/* ---------------------------------------------------------------- the cards on You */

export function CheckCard({ onCheck }: { onCheck: () => void }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="font-semibold">Check a few details on your profile</p>
      <Button onClick={onCheck}>Check now</Button>
    </div>
  );
}

/** "Complete your profile": the weighted checklist, hidden once everything is done. */
export function ChecklistCard({ profile, photoCount, onOpen }: { profile: MyProfile; photoCount: number; onOpen: (what: Opens) => void }) {
  const { score, level, items } = checklist(profile, { photoCount });
  if (score >= 100) return null;
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  return (
    <section className="card p-5" aria-labelledby="checklist-heading">
      <h2 id="checklist-heading" className="text-lg font-semibold">Complete your profile</h2>
      <p className="mt-1 font-medium">{score}% complete. {level}.</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200" aria-hidden="true">
        <div className="h-full rounded-full bg-marigold" style={{ width: `${score}%` }} />
      </div>
      <p className="mt-2 text-sm text-stone-600">Complete profiles are shown first among equally good fits.</p>
      <ul className="mt-3 divide-y divide-stone-200">
        {open.map((item) => (
          <li key={item.key}>
            <button type="button" className="flex min-h-[56px] w-full items-center gap-3 py-2.5 text-left hover:bg-stone-100" onClick={() => item.opens && onOpen(item.opens)}>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{item.key === "photo" ? "Add a photo" : item.label}</span>
                <span className="block text-sm text-stone-600">{item.benefit}</span>
              </span>
              <span className="shrink-0 text-sm font-medium text-stone-600">To do</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <details className="border-t border-stone-200">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold">Done</summary>
          <ul className="space-y-1 text-[15px] text-stone-700">
            {done.map((item) => <li key={item.key}>{item.label}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
