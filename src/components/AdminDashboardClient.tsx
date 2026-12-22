"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Users,
  Flag,
  ScrollText,
  Check,
  X,
  ShieldCheck,
  Ban,
  BarChart3,
} from "lucide-react";

interface OverviewData {
  kpis: {
    totalUsers: number;
    totalCandidates: number;
    totalBureaus: number;
    pendingBureaus: number;
    totalInterests: number;
    mutualMatches: number;
    openReports: number;
  };
  bureaus: Array<{
    id: string;
    businessName: string;
    licenseNumber: string | null;
    city: string;
    state: string;
    approvalStatus: string;
    planTier: string;
    user: { email: string; fullName: string };
    _count: { clients: number; interestsSent: number; notes: number };
  }>;
  candidates: Array<{
    id: string;
    profileCode: string;
    fullName: string;
    gender: string;
    city: string;
    religion: string;
    community: string;
    managedByLabel: string;
    visibleToBureaus: boolean;
    verificationStatus: string;
    profileStatus: string;
    managedByBureau: { businessName: string } | null;
  }>;
  reports: Array<{
    id: string;
    reason: string;
    details: string | null;
    status: string;
    createdAt: string;
    reporter: { fullName: string; email: string; role: string };
    reportedCandidate: {
      id: string;
      profileCode: string;
      fullName: string;
      verificationStatus: string;
      profileStatus: string;
    };
  }>;
  auditLogs: Array<{
    id: string;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
    actor: { fullName: string; email: string } | null;
  }>;
}

export function AdminDashboardClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [tab, setTab] = useState<"bureaus" | "candidates" | "reports" | "audit">("bureaus");
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const res = await fetch("/api/admin/overview");
      if (!res.ok) throw new Error("Admin overview request failed.");
      setData(await res.json());
    } catch {
      setOverviewError("Couldn't load the admin console. Check your connection and retry.");
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function updateBureau(id: string, approvalStatus: "APPROVED" | "REJECTED" | "PENDING") {
    const res = await fetch(`/api/admin/bureaus/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvalStatus }),
    });
    if (res.ok) {
      showToast(`Bureau status updated to ${approvalStatus}`);
      loadOverview();
    }
  }

  async function updateCandidate(
    id: string,
    payload: { verificationStatus?: string; profileStatus?: string }
  ) {
    const res = await fetch(`/api/admin/candidates/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast("Candidate moderation status updated");
      loadOverview();
    }
  }

  async function updateReport(id: string, status: "RESOLVED" | "DISMISSED") {
    const res = await fetch(`/api/admin/reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Report marked ${status}`);
      loadOverview();
    }
  }

  if (!data) {
    return (
      <div className="card space-y-3 p-12 text-center text-sm text-stone-500">
        {loadingOverview ? (
          "Loading admin console..."
        ) : (
          <>
            <p role="alert" className="text-rose-700">
              {overviewError}
            </p>
            <button type="button" onClick={loadOverview} className="btn-secondary">
              Retry
            </button>
          </>
        )}
      </div>
    );
  }

  const kpiCards = [
    { label: "Total Profiles", value: data.kpis.totalCandidates, sub: `${data.kpis.totalUsers} direct accounts` },
    { label: "Marriage Bureaus", value: data.kpis.totalBureaus, sub: `${data.kpis.pendingBureaus} pending approval` },
    { label: "Mutual Matches", value: data.kpis.mutualMatches, sub: `${data.kpis.totalInterests} total interests` },
    { label: "Open Reports", value: data.kpis.openReports, sub: `${data.auditLogs.length} recent audit logs` },
  ];

  const tabs = [
    { key: "bureaus", label: `Marriage Bureaus (${data.bureaus.length})`, icon: Building2 },
    { key: "candidates", label: `Profiles (${data.candidates.length})`, icon: Users },
    { key: "reports", label: `Reports (${data.kpis.openReports} open)`, icon: Flag },
    { key: "audit", label: "Audit Logs", icon: ScrollText },
  ] as const;

  return (
    <div className="space-y-6">
      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-50 rounded-xl bg-stone-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
      {overviewError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{overviewError}</span>
          <button type="button" onClick={loadOverview} className="btn-secondary">
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((k) => (
          <div key={k.label} className="card p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-stone-500">
              <span>{k.label}</span>
              <BarChart3 className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-3xl font-bold text-stone-900">{k.value}</div>
            <div className="mt-1 text-xs text-stone-500">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold ${
                active
                  ? "bg-slate-800 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "bureaus" && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3">Bureau</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.bureaus.map((b) => (
                  <tr key={b.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">{b.businessName}</div>
                      <div className="text-xs text-stone-500">
                        {b.city}, {b.state} • Lic: {b.licenseNumber || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      <div className="font-medium text-stone-800">{b.user.fullName}</div>
                      <div>{b.user.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      {b._count.clients} clients • {b._count.interestsSent} intros • {b._count.notes} notes
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          b.approvalStatus === "APPROVED"
                            ? "bg-emerald-50 text-emerald-700"
                            : b.approvalStatus === "REJECTED"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {b.approvalStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {b.approvalStatus !== "APPROVED" && (
                          <button
                            onClick={() => updateBureau(b.id, "APPROVED")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        {b.approvalStatus !== "REJECTED" && (
                          <button
                            onClick={() => updateBureau(b.id, "REJECTED")}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "candidates" && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3">Profile</th>
                  <th className="px-4 py-3">Managed By</th>
                  <th className="px-4 py-3">Bureau Visibility</th>
                  <th className="px-4 py-3">Verification / Status</th>
                  <th className="px-4 py-3 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">{c.fullName}</div>
                      <div className="text-xs text-stone-500">
                        {c.profileCode} • {c.gender} • {c.city} • {c.religion}, {c.community}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      {c.managedByLabel}
                      {c.managedByBureau ? ` (${c.managedByBureau.businessName})` : ""}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          c.visibleToBureaus
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {c.visibleToBureaus ? "Opted In" : "Opted Out"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            c.verificationStatus === "VERIFIED"
                              ? "bg-emerald-50 text-emerald-700"
                              : c.verificationStatus === "FLAGGED"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {c.verificationStatus}
                        </span>
                        {c.profileStatus !== "ACTIVE" && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-700">
                            {c.profileStatus}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => updateCandidate(c.id, { verificationStatus: "VERIFIED", profileStatus: "ACTIVE" })}
                          className="rounded-lg border border-stone-200 p-1.5 text-emerald-700 hover:bg-emerald-50"
                          title="Mark Verified"
                        >
                          <ShieldCheck className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() =>
                            updateCandidate(c.id, {
                              profileStatus: c.profileStatus === "SUSPENDED" ? "ACTIVE" : "SUSPENDED",
                            })
                          }
                          className="rounded-lg border border-stone-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Toggle Suspend"
                        >
                          <Ban className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-3">
          {data.reports.length === 0 ? (
            <div className="card p-10 text-center text-sm text-stone-500">No reports filed.</div>
          ) : (
            data.reports.map((r) => (
              <div key={r.id} className="card flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-stone-900">
                      {r.reportedCandidate.fullName} ({r.reportedCandidate.profileCode})
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.status === "OPEN"
                          ? "bg-amber-100 text-amber-800"
                          : r.status === "RESOLVED"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-sm text-stone-700">{r.reason}</p>
                  {r.details && <p className="text-xs text-stone-500">{r.details}</p>}
                  <p className="text-[11px] text-stone-400">
                    Reported by {r.reporter.fullName} ({r.reporter.role}) •{" "}
                    {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                {r.status === "OPEN" && (
                  <div className="flex gap-2">
                    <button onClick={() => updateReport(r.id, "RESOLVED")} className="btn-primary py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700">
                      Resolve
                    </button>
                    <button onClick={() => updateReport(r.id, "DISMISSED")} className="btn-secondary py-1.5 text-xs">
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "audit" && (
        <div className="card divide-y divide-stone-100">
          {data.auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-xs">
              <div>
                <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                  {log.action}
                </span>
                <span className="text-stone-800">{log.summary}</span>
              </div>
              <span className="text-stone-400">
                {log.actor?.fullName || log.actorRole} •{" "}
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
