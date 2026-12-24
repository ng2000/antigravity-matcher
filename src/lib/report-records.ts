/** What a report keeps of a chat, and what is written down before an account and its reports go. */

export const EVIDENCE_LIMIT = 20;

export interface EvidenceMessage {
  from: "reporter" | "reported";
  body: string;
  at: string;
}

/** `newestFirst` as the database returns them; stored oldest first. Null when there is nothing to keep. */
export function toEvidence(newestFirst: { fromCandidateId: string; body: string; createdAt: Date }[], reporterCandidateId: string): string | null {
  const messages: EvidenceMessage[] = newestFirst
    .slice(0, EVIDENCE_LIMIT)
    .reverse()
    .map((m) => ({ from: m.fromCandidateId === reporterCandidateId ? "reporter" : "reported", body: m.body, at: m.createdAt.toISOString() }));
  return messages.length ? JSON.stringify(messages) : null;
}

export function readEvidence(stored: string | null | undefined): EvidenceMessage[] {
  try {
    const list: unknown = JSON.parse(stored || "[]");
    return Array.isArray(list) ? (list as EvidenceMessage[]) : [];
  } catch {
    return [];
  }
}

interface OpenReport {
  reason: string;
  details: string | null;
  evidence: string | null;
  reportedCandidate: { id: string; profileCode: string };
}

/**
 * Activity log entries for an account about to be deleted: one for each of its profiles with open
 * reports (code, count and reasons), and one for each open report the account filed.
 */
export function deletionRecords(about: OpenReport[], filed: OpenReport[], filer: string, remover = "its owner") {
  const byProfile = new Map<string, OpenReport[]>();
  for (const report of about) byProfile.set(report.reportedCandidate.id, [...(byProfile.get(report.reportedCandidate.id) ?? []), report]);
  const record = (id: string, summary: string) => ({ action: "REPORT_KEPT", entityType: "CandidateProfile", entityId: id, summary });
  return [
    ...[...byProfile].map(([id, reports]) =>
      record(id, `Profile ${reports[0].reportedCandidate.profileCode} was deleted by ${remover} with ${reports.length} open report${reports.length === 1 ? "" : "s"} about it: ${reports.map((r) => r.reason).join("; ")}.`)),
    ...filed.map((r) => {
      const chat = readEvidence(r.evidence).map((m) => `${m.from === "reporter" ? "Reporter" : "Reported"}: ${m.body.slice(0, 300)}`);
      return record(
        r.reportedCandidate.id,
        [
          `A deleted account (${filer}) had an open report about ${r.reportedCandidate.profileCode}: ${r.reason}.`,
          r.details ? `Details: ${r.details}` : "",
          chat.length ? `Messages sent with it:\n${chat.join("\n")}` : "",
        ].filter(Boolean).join("\n")
      );
    }),
  ];
}
