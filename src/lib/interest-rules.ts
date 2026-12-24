export type InterestStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";

interface PairRow {
  id: string;
  status: string;
  fromCandidateId: string;
}

const RANK: Record<string, number> = { ACCEPTED: 3, PENDING: 2, DECLINED: 1, WITHDRAWN: 0 };

/** Two people can have one row in each direction; the strongest one describes the relationship. */
export function strongestInterest<T extends { status: string }>(rows: T[]): T | null {
  return rows.reduce<T | null>(
    (best, row) => (!best || (RANK[row.status] ?? -1) > (RANK[best.status] ?? -1) ? row : best),
    null
  );
}

/**
 * The interest to show on a profile. A withdrawn one leaves nothing between the pair, so the
 * profile looks as if no interest was ever sent. (The Interests list still shows the history.)
 */
export function activeInterest<T extends { status: string }>(rows: T[]): T | null {
  return strongestInterest(rows.filter((row) => row.status !== "WITHDRAWN"));
}

export type SendDecision =
  | { kind: "create" }
  | { kind: "reopen"; id: string }
  | { kind: "accept"; id: string }
  | { kind: "unchanged"; id: string }
  | { kind: "refused" };

/** What should happen when `fromId` sends an interest, given the rows already between the pair. */
export function decideSend(rows: PairRow[], fromId: string): SendDecision {
  const accepted = rows.find((r) => r.status === "ACCEPTED");
  if (accepted) return { kind: "unchanged", id: accepted.id };

  const mine = rows.find((r) => r.fromCandidateId === fromId);
  const theirs = rows.find((r) => r.fromCandidateId !== fromId);

  // They already asked (or asked and I declined earlier): saying yes now makes it mutual.
  if (theirs && (theirs.status === "PENDING" || theirs.status === "DECLINED")) {
    return { kind: "accept", id: theirs.id };
  }
  if (!mine) return { kind: "create" };
  if (mine.status === "PENDING") return { kind: "unchanged", id: mine.id };
  if (mine.status === "WITHDRAWN") return { kind: "reopen", id: mine.id };
  return { kind: "refused" }; // They declined. No repeat requests.
}

/** Legal status changes. Ending a match is WITHDRAWN for the sender and DECLINED for the recipient. */
export function canTransition(
  from: string,
  to: InterestStatus,
  actor: "sender" | "recipient"
): boolean {
  if (actor === "sender") return to === "WITHDRAWN" && (from === "PENDING" || from === "ACCEPTED");
  if (to === "ACCEPTED") return from === "PENDING" || from === "DECLINED";
  if (to === "DECLINED") return from === "PENDING" || from === "ACCEPTED";
  // Undo of a decline. A sender can never put a request back.
  if (to === "PENDING") return from === "DECLINED";
  return false;
}
