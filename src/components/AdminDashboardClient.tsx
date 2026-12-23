"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ProfilePhotosManager } from "./ProfilePhotosManager";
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
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  UserRound,
} from "lucide-react";

type OverviewList = "bureaus" | "candidates" | "reports" | "audit";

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
    reporter: { fullName: string; role: string };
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
    actor: { fullName: string } | null;
  }>;
  pagination: {
    pageSize: number;
    bureaus: { page: number; total: number };
    candidates: { page: number; total: number };
    reports: { page: number; total: number };
    audit: { page: number; total: number };
  };
}

interface AdminManagedUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: string;
  status: string;
  createdAt: string;
  candidate: {
    id: string;
    profileCode: string;
    gender: string;
    dateOfBirth: string;
    city: string;
    state: string;
    religion: string;
    community: string;
    profession: string;
    education: string;
    profileStatus: string;
    verificationStatus: string;
  } | null;
  bureau: {
    id: string;
    businessName: string;
    licenseNumber: string | null;
    city: string;
    state: string;
    contactPhone: string;
    contactEmail: string;
    description: string | null;
    approvalStatus: string;
    planTier: string;
  } | null;
}

interface AdminUserForm {
  fullName: string;
  email: string;
  phone: string;
  status: "ACTIVE" | "SUSPENDED" | "BANNED";
  gender: string;
  dateOfBirth: string;
  city: string;
  state: string;
  religion: string;
  community: string;
  profession: string;
  education: string;
  profileStatus: string;
  verificationStatus: string;
  businessName: string;
  licenseNumber: string;
  description: string;
  planTier: "STARTER" | "AGENCY_PRO";
}

interface AdminCandidateProfileForm {
  id: string;
  profileCode: string;
  fullName: string;
  managedByLabel: string;
  gender: string;
  dateOfBirth: string;
  heightCm: number;
  maritalStatus: string;
  religion: string;
  community: string;
  motherTongue: string;
  city: string;
  state: string;
  country: string;
  education: string;
  college: string | null;
  profession: string;
  company: string | null;
  annualIncomeLakhs: number;
  familyType: string;
  familyValues: string;
  fatherOccupation: string | null;
  motherOccupation: string | null;
  siblingsCount: number;
  diet: string;
  drinking: string;
  smoking: string;
  about: string;
  hobbies: string[];
  contactPhone: string | null;
  contactEmail: string | null;
  visibleToBureaus: boolean;
  blurPhotos: boolean;
  hideContactInfo: boolean;
  verificationStatus: string;
  profileStatus: string;
}

export function AdminDashboardClient({ currentAdminId }: { currentAdminId: string }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [tab, setTab] = useState<OverviewList | "users">("bureaus");
  const [toast, setToast] = useState<string | null>(null);
  const [listPages, setListPages] = useState<Record<OverviewList, number>>({
    bureaus: 1,
    candidates: 1,
    reports: 1,
    audit: 1,
  });
  const overviewRequestId = useRef(0);
  const [adminUsers, setAdminUsers] = useState<AdminManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPageSize, setUsersPageSize] = useState(25);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersTotalPages, setUsersTotalPages] = useState(1);
  const [userSearch, setUserSearch] = useState("");
  const [appliedUserSearch, setAppliedUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"ALL" | "USER" | "BUREAU" | "ADMIN">("ALL");
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminManagedUser | null>(null);
  const [editUserForm, setEditUserForm] = useState<AdminUserForm | null>(null);
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [candidateProfileForm, setCandidateProfileForm] = useState<AdminCandidateProfileForm | null>(null);
  const [loadingCandidateProfile, setLoadingCandidateProfile] = useState(false);
  const [savingCandidateProfile, setSavingCandidateProfile] = useState(false);
  const [passwordUser, setPasswordUser] = useState<AdminManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [busyUserAction, setBusyUserAction] = useState(false);
  const usersRequestId = useRef(0);
  const candidateProfileRequestId = useRef(0);
  const [createUserForm, setCreateUserForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    role: "USER" as "USER" | "BUREAU" | "ADMIN",
    gender: "Female" as "Male" | "Female",
    dateOfBirth: "1998-01-01",
    city: "Delhi NCR",
    state: "Delhi",
    religion: "Hindu",
    community: "Punjabi",
    profession: "Working Professional",
    education: "B.Tech / B.E.",
    businessName: "",
    licenseNumber: "",
    description: "",
    planTier: "STARTER" as "STARTER" | "AGENCY_PRO",
  });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  const loadOverview = useCallback(async () => {
    const requestId = ++overviewRequestId.current;
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const params = new URLSearchParams({
        bureausPage: String(listPages.bureaus),
        candidatesPage: String(listPages.candidates),
        reportsPage: String(listPages.reports),
        auditPage: String(listPages.audit),
      });
      const res = await fetch(`/api/admin/overview?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Admin overview request failed.");
      const overview = await res.json();
      if (requestId === overviewRequestId.current) setData(overview);
    } catch {
      if (requestId === overviewRequestId.current) {
        setOverviewError("Couldn't load the admin console. Check your connection and retry.");
      }
    } finally {
      if (requestId === overviewRequestId.current) setLoadingOverview(false);
    }
  }, [listPages]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadUsers = useCallback(async () => {
    const requestId = ++usersRequestId.current;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const params = new URLSearchParams({
        page: String(usersPage),
        q: appliedUserSearch,
      });
      if (userRoleFilter !== "ALL") params.set("role", userRoleFilter);
      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: "no-store" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not load accounts.");
      if (requestId === usersRequestId.current) {
        setAdminUsers(result.users || []);
        setUsersPage(result.pagination.page);
        setUsersPageSize(result.pagination.pageSize);
        setUsersTotal(result.pagination.total);
        setUsersTotalPages(result.pagination.totalPages);
      }
    } catch (error) {
      if (requestId === usersRequestId.current) {
        setUsersError(error instanceof Error ? error.message : "Could not load accounts.");
      }
    } finally {
      if (requestId === usersRequestId.current) setUsersLoading(false);
    }
  }, [usersPage, appliedUserSearch, userRoleFilter]);

  useEffect(() => {
    if (tab === "users") void loadUsers();
  }, [tab, loadUsers]);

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

  function openEditUser(user: AdminManagedUser) {
    setEditingUser(user);
    setEditUserForm({
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || user.bureau?.contactPhone || "",
      status: user.status as AdminUserForm["status"],
      gender: user.candidate?.gender || "Female",
      dateOfBirth: user.candidate?.dateOfBirth || "1998-01-01",
      city: user.candidate?.city || user.bureau?.city || "",
      state: user.candidate?.state || user.bureau?.state || "",
      religion: user.candidate?.religion || "",
      community: user.candidate?.community || "",
      profession: user.candidate?.profession || "",
      education: user.candidate?.education || "",
      profileStatus: user.candidate?.profileStatus || "ACTIVE",
      verificationStatus: user.candidate?.verificationStatus || "PENDING",
      businessName: user.bureau?.businessName || "",
      licenseNumber: user.bureau?.licenseNumber || "",
      description: user.bureau?.description || "",
      planTier: (user.bureau?.planTier || "STARTER") as AdminUserForm["planTier"],
    });
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (busyUserAction) return;
    setBusyUserAction(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createUserForm,
          phone: createUserForm.phone || undefined,
          city: createUserForm.city || undefined,
          state: createUserForm.state || undefined,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not create account.");
      showToast(`${result.user.role} account created.`);
      void loadOverview();
      setShowCreateUser(false);
      setCreateUserForm((current) => ({ ...current, fullName: "", email: "", phone: "", password: "" }));
      if (usersPage === 1 && !appliedUserSearch) {
        void loadUsers();
      } else {
        setUsersPage(1);
        setAppliedUserSearch("");
        setUserSearch("");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not create account.");
    } finally {
      setBusyUserAction(false);
    }
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser || !editUserForm || busyUserAction) return;
    if (editUserForm.status !== "ACTIVE" && editingUser.status !== editUserForm.status) {
      if (!window.confirm(`Set this account to ${editUserForm.status}? Its active sessions will be revoked.`)) return;
    }
    setBusyUserAction(true);
    const payload = {
      fullName: editUserForm.fullName,
      email: editUserForm.email,
      phone: editUserForm.phone || null,
      status: editUserForm.status,
      ...(editingUser.candidate
        ? {
            candidate: {
              gender: editUserForm.gender,
              dateOfBirth: editUserForm.dateOfBirth,
              city: editUserForm.city,
              state: editUserForm.state,
              religion: editUserForm.religion,
              community: editUserForm.community,
              profession: editUserForm.profession,
              education: editUserForm.education,
              profileStatus: editUserForm.profileStatus,
              verificationStatus: editUserForm.verificationStatus,
            },
          }
        : {}),
      ...(editingUser.bureau
        ? {
            bureau: {
              businessName: editUserForm.businessName,
              licenseNumber: editUserForm.licenseNumber || null,
              city: editUserForm.city,
              state: editUserForm.state,
              description: editUserForm.description || null,
              planTier: editUserForm.planTier,
            },
          }
        : {}),
    };
    try {
      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not update account.");
      setAdminUsers((current) =>
        current.map((user) => user.id === editingUser.id ? result.user : user)
      );
      void loadOverview();
      showToast("Account and profile updated.");
      setEditingUser(null);
      setEditUserForm(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update account.");
    } finally {
      setBusyUserAction(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordUser || busyUserAction) return;
    if (newPassword !== confirmNewPassword) {
      showToast("Passwords do not match.");
      return;
    }
    setBusyUserAction(true);
    try {
      const res = await fetch(`/api/admin/users/${passwordUser.id}/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not reset password.");
      const resettingSelf = passwordUser.id === currentAdminId;
      showToast("Password reset; the account's existing sessions were revoked.");
      if (!resettingSelf) void loadOverview();
      setPasswordUser(null);
      setNewPassword("");
      setConfirmNewPassword("");
      if (resettingSelf) window.location.assign("/login");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not reset password.");
    } finally {
      setBusyUserAction(false);
    }
  }

  async function openCandidateProfile(candidateId: string) {
    const requestId = ++candidateProfileRequestId.current;
    setEditingCandidateId(candidateId);
    setCandidateProfileForm(null);
    setLoadingCandidateProfile(true);
    try {
      const res = await fetch(`/api/admin/candidates/${candidateId}`, { cache: "no-store" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not load profile.");
      if (requestId === candidateProfileRequestId.current) {
        setCandidateProfileForm(result.candidate);
      }
    } catch (error) {
      if (requestId === candidateProfileRequestId.current) {
        setEditingCandidateId(null);
        showToast(error instanceof Error ? error.message : "Could not load profile.");
      }
    } finally {
      if (requestId === candidateProfileRequestId.current) setLoadingCandidateProfile(false);
    }
  }

  function closeCandidateProfile() {
    candidateProfileRequestId.current++;
    setEditingCandidateId(null);
    setCandidateProfileForm(null);
    setLoadingCandidateProfile(false);
  }

  function updateCandidateProfile<K extends keyof AdminCandidateProfileForm>(
    key: K,
    value: AdminCandidateProfileForm[K]
  ) {
    setCandidateProfileForm((current) => current ? { ...current, [key]: value } : current);
  }

  async function handleSaveCandidateProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!candidateProfileForm || savingCandidateProfile) return;
    const { id, profileCode, ...profile } = candidateProfileForm;
    setSavingCandidateProfile(true);
    try {
      const res = await fetch(`/api/admin/candidates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not update profile.");
      showToast(`Profile ${profileCode} updated.`);
      closeCandidateProfile();
      void loadOverview();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update profile.");
    } finally {
      setSavingCandidateProfile(false);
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
    { label: "Matchmakers", value: data.kpis.totalBureaus, sub: `${data.kpis.pendingBureaus} pending approval` },
    { label: "Mutual Matches", value: data.kpis.mutualMatches, sub: `${data.kpis.totalInterests} total interests` },
    { label: "Open Reports", value: data.kpis.openReports, sub: `${data.pagination.audit.total} audit logs` },
  ];

  const tabs = [
    { key: "bureaus", label: `Matchmakers (${data.pagination.bureaus.total})`, icon: Building2 },
    { key: "candidates", label: `Profiles (${data.pagination.candidates.total})`, icon: Users },
    { key: "reports", label: `Reports (${data.kpis.openReports} open)`, icon: Flag },
    { key: "audit", label: "Audit Logs", icon: ScrollText },
    { key: "users", label: `Users (${usersTotal})`, icon: UserRound },
  ] as const;

  function overviewPageControls(list: OverviewList) {
    if (!data) return null;
    const pagination = data.pagination[list];
    const first = pagination.total === 0 ? 0 : (pagination.page - 1) * data.pagination.pageSize + 1;
    const last = Math.min(pagination.page * data.pagination.pageSize, pagination.total);
    return (
      <div className="flex items-center justify-between gap-3 border-t border-stone-100 px-4 py-3 text-xs text-stone-500">
        <span>Showing {first}–{last} of {pagination.total}</span>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-secondary px-2 py-1"
            disabled={pagination.page <= 1 || loadingOverview}
            onClick={() => setListPages((current) => ({ ...current, [list]: pagination.page - 1 }))}
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Previous
          </button>
          <button
            type="button"
            className="btn-secondary px-2 py-1"
            disabled={last >= pagination.total || loadingOverview}
            onClick={() => setListPages((current) => ({ ...current, [list]: pagination.page + 1 }))}
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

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
                  <th className="px-4 py-3">Matchmaker</th>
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
          {overviewPageControls("bureaus")}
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
                  <th className="px-4 py-3">Matchmaker Visibility</th>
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
                          onClick={() => void openCandidateProfile(c.id)}
                          className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100"
                          title="Edit full profile"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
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
          {overviewPageControls("candidates")}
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
          {overviewPageControls("reports")}
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-4">
          <div className="card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-stone-900">Account management</h2>
                <p className="text-xs text-stone-500">Create accounts, edit profile details, manage access, or reset passwords.</p>
              </div>
              <button type="button" onClick={() => setShowCreateUser((current) => !current)} className="btn-primary py-2 text-xs">
                <Plus className="h-4 w-4" /> {showCreateUser ? "Close form" : "Add user"}
              </button>
            </div>

            {showCreateUser && (
              <form onSubmit={handleCreateUser} className="space-y-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="text-xs font-medium text-stone-600">Full name
                    <input required minLength={2} maxLength={100} value={createUserForm.fullName} onChange={(e) => setCreateUserForm((current) => ({ ...current, fullName: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-medium text-stone-600">Email
                    <input required type="email" value={createUserForm.email} onChange={(e) => setCreateUserForm((current) => ({ ...current, email: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-medium text-stone-600">Initial password
                    <input required minLength={8} type="password" autoComplete="new-password" value={createUserForm.password} onChange={(e) => setCreateUserForm((current) => ({ ...current, password: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-medium text-stone-600">Role
                    <select value={createUserForm.role} onChange={(e) => setCreateUserForm((current) => ({ ...current, role: e.target.value as typeof current.role }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm">
                      <option value="USER">Member</option>
                      <option value="BUREAU">Matchmaker</option>
                      <option value="ADMIN">Administrator</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-stone-600">Phone
                    <input required={createUserForm.role === "BUREAU"} value={createUserForm.phone} onChange={(e) => setCreateUserForm((current) => ({ ...current, phone: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                  </label>
                  {createUserForm.role === "USER" && (
                    <>
                      <label className="text-xs font-medium text-stone-600">Gender
                        <select value={createUserForm.gender} onChange={(e) => setCreateUserForm((current) => ({ ...current, gender: e.target.value as "Male" | "Female" }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm">
                          <option>Female</option><option>Male</option>
                        </select>
                      </label>
                      <label className="text-xs font-medium text-stone-600">Date of birth
                        <input required type="date" value={createUserForm.dateOfBirth} onChange={(e) => setCreateUserForm((current) => ({ ...current, dateOfBirth: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">City
                        <input required value={createUserForm.city} onChange={(e) => setCreateUserForm((current) => ({ ...current, city: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">Religion
                        <input required value={createUserForm.religion} onChange={(e) => setCreateUserForm((current) => ({ ...current, religion: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">Community
                        <input required value={createUserForm.community} onChange={(e) => setCreateUserForm((current) => ({ ...current, community: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">Profession
                        <input value={createUserForm.profession} onChange={(e) => setCreateUserForm((current) => ({ ...current, profession: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">Education
                        <input value={createUserForm.education} onChange={(e) => setCreateUserForm((current) => ({ ...current, education: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                    </>
                  )}
                  {createUserForm.role === "BUREAU" && (
                    <>
                      <label className="text-xs font-medium text-stone-600">Business name
                        <input value={createUserForm.businessName} onChange={(e) => setCreateUserForm((current) => ({ ...current, businessName: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">License / registration number
                        <input value={createUserForm.licenseNumber} onChange={(e) => setCreateUserForm((current) => ({ ...current, licenseNumber: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">City
                        <input required value={createUserForm.city} onChange={(e) => setCreateUserForm((current) => ({ ...current, city: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">State
                        <input required value={createUserForm.state} onChange={(e) => setCreateUserForm((current) => ({ ...current, state: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">Business description
                        <textarea maxLength={2000} value={createUserForm.description} onChange={(e) => setCreateUserForm((current) => ({ ...current, description: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-stone-600">Plan tier
                        <select value={createUserForm.planTier} onChange={(e) => setCreateUserForm((current) => ({ ...current, planTier: e.target.value as "STARTER" | "AGENCY_PRO" }))} className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm">
                          <option value="STARTER">Starter</option><option value="AGENCY_PRO">Agency Pro</option>
                        </select>
                      </label>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-stone-500">Share the initial password with the user through a secure channel.</p>
                  <button type="submit" disabled={busyUserAction} aria-busy={busyUserAction} className="btn-primary py-2 text-xs">
                    {busyUserAction ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {busyUserAction ? "Creating..." : "Create account"}
                  </button>
                </div>
              </form>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setUsersPage(1);
                setAppliedUserSearch(userSearch.trim());
              }}
              className="flex flex-wrap gap-2"
            >
              <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name, email, or phone" className="min-w-[220px] flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm" />
              <select aria-label="Filter by role" value={userRoleFilter} onChange={(e) => { setUsersPage(1); setUserRoleFilter(e.target.value as typeof userRoleFilter); }} className="rounded-lg border border-stone-200 px-3 py-2 text-sm">
                <option value="ALL">All roles</option>
                <option value="USER">Members</option>
                <option value="BUREAU">Matchmakers</option>
                <option value="ADMIN">Admins</option>
              </select>
              <button type="submit" className="btn-secondary py-2 text-xs"><Search className="h-4 w-4" /> Search</button>
            </form>
          </div>

          <div className="card overflow-hidden" aria-busy={usersLoading}>
            {usersError && (
              <div role="alert" className="flex items-center justify-between gap-3 border-b border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <span>{usersError}</span>
                <button type="button" onClick={() => void loadUsers()} className="btn-secondary px-2 py-1 text-xs">Retry</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Role / Profile</th>
                    <th className="px-4 py-3">Access</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {usersLoading && adminUsers.length === 0 ? (
                    <tr><td colSpan={5} className="p-10 text-center text-sm text-stone-500"><span role="status" className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Loading accounts...</span></td></tr>
                  ) : adminUsers.length === 0 ? (
                    <tr><td colSpan={5} className="p-10 text-center text-sm text-stone-500">{usersError ? "Unable to load accounts." : "No accounts found."}</td></tr>
                  ) : adminUsers.map((managedUser) => (
                    <tr key={managedUser.id} className={usersLoading ? "opacity-60" : ""}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-stone-900">{managedUser.fullName}</div>
                        <div className="text-xs text-stone-500">{managedUser.email}{managedUser.phone ? ` • ${managedUser.phone}` : ""}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600">
                        <div className="font-semibold">{managedUser.role}</div>
                        {managedUser.candidate ? `${managedUser.candidate.profileCode} • ${managedUser.candidate.city}` : managedUser.bureau ? `${managedUser.bureau.businessName} • ${managedUser.bureau.city}` : "No linked profile"}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${managedUser.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{managedUser.status}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500">{new Date(managedUser.createdAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button type="button" onClick={() => openEditUser(managedUser)} className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100" title="Edit account and profile"><Pencil className="h-4 w-4" /></button>
                          <button type="button" onClick={() => { setPasswordUser(managedUser); setNewPassword(""); setConfirmNewPassword(""); }} className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100" title="Reset password"><KeyRound className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-stone-100 px-4 py-3 text-xs text-stone-500">
              <span>{usersTotal === 0 ? 0 : (usersPage - 1) * usersPageSize + 1}–{Math.min(usersPage * usersPageSize, usersTotal)} of {usersTotal}</span>
              <div className="flex gap-2">
                <button type="button" className="btn-secondary px-2 py-1" disabled={usersPage <= 1 || usersLoading} onClick={() => setUsersPage((page) => page - 1)}><ChevronLeft className="h-3.5 w-3.5" /> Previous</button>
                <button type="button" className="btn-secondary px-2 py-1" disabled={usersPage >= usersTotalPages || usersLoading} onClick={() => setUsersPage((page) => page + 1)}>Next <ChevronRight className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          </div>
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
          {overviewPageControls("audit")}
        </div>
      )}

      {editingUser && editUserForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form role="dialog" aria-modal="true" aria-labelledby="edit-user-title" onSubmit={handleSaveUser} className="max-h-[90vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 id="edit-user-title" className="font-serif text-xl font-bold text-stone-900">Edit {editingUser.role} account</h2>
              <button type="button" onClick={() => { setEditingUser(null); setEditUserForm(null); }} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-stone-600">Full name<input required minLength={2} value={editUserForm.fullName} onChange={(e) => setEditUserForm((current) => current && ({ ...current, fullName: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
              <label className="text-xs font-medium text-stone-600">Email<input required type="email" value={editUserForm.email} onChange={(e) => setEditUserForm((current) => current && ({ ...current, email: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
              <label className="text-xs font-medium text-stone-600">Phone<input value={editUserForm.phone} onChange={(e) => setEditUserForm((current) => current && ({ ...current, phone: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
              <label className="text-xs font-medium text-stone-600">Account access{editingUser.id === currentAdminId ? <input disabled value="ACTIVE (current account)" className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm" /> : <select value={editUserForm.status} onChange={(e) => setEditUserForm((current) => current && ({ ...current, status: e.target.value as AdminUserForm["status"] }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="BANNED">Banned</option></select>}</label>
              {editingUser.candidate && (
                <>
                  <label className="text-xs font-medium text-stone-600">Gender<select value={editUserForm.gender} onChange={(e) => setEditUserForm((current) => current && ({ ...current, gender: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Female</option><option>Male</option></select></label>
                  <label className="text-xs font-medium text-stone-600">Date of birth<input type="date" value={editUserForm.dateOfBirth} onChange={(e) => setEditUserForm((current) => current && ({ ...current, dateOfBirth: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">City<input value={editUserForm.city} onChange={(e) => setEditUserForm((current) => current && ({ ...current, city: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">State<input value={editUserForm.state} onChange={(e) => setEditUserForm((current) => current && ({ ...current, state: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Religion<input value={editUserForm.religion} onChange={(e) => setEditUserForm((current) => current && ({ ...current, religion: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Community<input value={editUserForm.community} onChange={(e) => setEditUserForm((current) => current && ({ ...current, community: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Profession<input value={editUserForm.profession} onChange={(e) => setEditUserForm((current) => current && ({ ...current, profession: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Education<input value={editUserForm.education} onChange={(e) => setEditUserForm((current) => current && ({ ...current, education: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Profile status<select value={editUserForm.profileStatus} onChange={(e) => setEditUserForm((current) => current && ({ ...current, profileStatus: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>ACTIVE</option><option>HIDDEN</option><option>SUSPENDED</option></select></label>
                  <label className="text-xs font-medium text-stone-600">Verification<select value={editUserForm.verificationStatus} onChange={(e) => setEditUserForm((current) => current && ({ ...current, verificationStatus: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>PENDING</option><option>VERIFIED</option><option>FLAGGED</option></select></label>
                </>
              )}
              {editingUser.bureau && (
                <>
                  <label className="text-xs font-medium text-stone-600">Business name<input value={editUserForm.businessName} onChange={(e) => setEditUserForm((current) => current && ({ ...current, businessName: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">License number<input value={editUserForm.licenseNumber} onChange={(e) => setEditUserForm((current) => current && ({ ...current, licenseNumber: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">City<input value={editUserForm.city} onChange={(e) => setEditUserForm((current) => current && ({ ...current, city: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">State<input value={editUserForm.state} onChange={(e) => setEditUserForm((current) => current && ({ ...current, state: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Business description<textarea maxLength={2000} value={editUserForm.description} onChange={(e) => setEditUserForm((current) => current && ({ ...current, description: e.target.value }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-medium text-stone-600">Plan tier<select value={editUserForm.planTier} onChange={(e) => setEditUserForm((current) => current && ({ ...current, planTier: e.target.value as AdminUserForm["planTier"] }))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option value="STARTER">Starter</option><option value="AGENCY_PRO">Agency Pro</option></select></label>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary py-2 text-xs" onClick={() => { setEditingUser(null); setEditUserForm(null); }}>Cancel</button>
              <button type="submit" disabled={busyUserAction} aria-busy={busyUserAction} className="btn-primary py-2 text-xs">{busyUserAction && <Loader2 className="h-4 w-4 animate-spin" />}Save changes</button>
            </div>
          </form>
        </div>
      )}

      {passwordUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form role="dialog" aria-modal="true" aria-labelledby="reset-password-title" onSubmit={handleResetPassword} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 id="reset-password-title" className="font-serif text-xl font-bold text-stone-900">Reset password</h2>
              <button type="button" onClick={() => setPasswordUser(null)} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-sm text-stone-600">Set a new password for {passwordUser.email}. All current sessions will be revoked{passwordUser.id === currentAdminId ? ", including yours" : ""}.</p>
            <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" aria-label="New password" />
            <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" aria-label="Confirm new password" placeholder="Confirm new password" />
            <p className="text-xs text-stone-500">Share the new password securely; it is not emailed automatically or forced to change at next login.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary py-2 text-xs" onClick={() => setPasswordUser(null)}>Cancel</button>
              <button type="submit" disabled={busyUserAction} aria-busy={busyUserAction} className="btn-primary py-2 text-xs">{busyUserAction && <Loader2 className="h-4 w-4 animate-spin" />}Reset password</button>
            </div>
          </form>
        </div>
      )}

      {editingCandidateId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          {loadingCandidateProfile || !candidateProfileForm ? (
            <div role="dialog" aria-modal="true" className="flex items-center gap-2 rounded-2xl bg-white p-8 text-sm text-stone-600 shadow-xl">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading profile...
            </div>
          ) : (
            <form
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-profile-title"
              onSubmit={handleSaveCandidateProfile}
              className="max-h-[92vh] w-full max-w-5xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 id="edit-profile-title" className="font-serif text-xl font-bold text-stone-900">Edit full profile</h2>
                  <p className="text-xs text-stone-500">{candidateProfileForm.profileCode}</p>
                </div>
                <button type="button" onClick={closeCandidateProfile} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Close"><X className="h-4 w-4" /></button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-xs font-medium text-stone-600">Full name<input required minLength={2} maxLength={100} value={candidateProfileForm.fullName} onChange={(e) => updateCandidateProfile("fullName", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Profile managed by<select value={candidateProfileForm.managedByLabel} onChange={(e) => updateCandidateProfile("managedByLabel", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Self</option><option>Parent</option><option>Sibling</option><option>Guardian</option><option>Bureau</option></select></label>
                <label className="text-xs font-medium text-stone-600">Gender<select value={candidateProfileForm.gender} onChange={(e) => updateCandidateProfile("gender", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Female</option><option>Male</option></select></label>
                <label className="text-xs font-medium text-stone-600">Date of birth<input required type="date" value={candidateProfileForm.dateOfBirth} onChange={(e) => updateCandidateProfile("dateOfBirth", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Height (cm)<input required type="number" min={120} max={220} value={candidateProfileForm.heightCm} onChange={(e) => updateCandidateProfile("heightCm", Number(e.target.value))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Marital status<select value={candidateProfileForm.maritalStatus} onChange={(e) => updateCandidateProfile("maritalStatus", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Never Married</option><option>Divorced</option><option>Widowed</option><option>Awaiting Divorce</option></select></label>
                <label className="text-xs font-medium text-stone-600">Religion<input required value={candidateProfileForm.religion} onChange={(e) => updateCandidateProfile("religion", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Community<input required value={candidateProfileForm.community} onChange={(e) => updateCandidateProfile("community", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Mother tongue<input required value={candidateProfileForm.motherTongue} onChange={(e) => updateCandidateProfile("motherTongue", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">City<input required value={candidateProfileForm.city} onChange={(e) => updateCandidateProfile("city", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">State<input required value={candidateProfileForm.state} onChange={(e) => updateCandidateProfile("state", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Country<input required value={candidateProfileForm.country} onChange={(e) => updateCandidateProfile("country", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Education<input required value={candidateProfileForm.education} onChange={(e) => updateCandidateProfile("education", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">College<input value={candidateProfileForm.college || ""} onChange={(e) => updateCandidateProfile("college", e.target.value || null)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Profession<input required value={candidateProfileForm.profession} onChange={(e) => updateCandidateProfile("profession", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Company<input value={candidateProfileForm.company || ""} onChange={(e) => updateCandidateProfile("company", e.target.value || null)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Annual income (lakhs)<input required type="number" min={0} value={candidateProfileForm.annualIncomeLakhs} onChange={(e) => updateCandidateProfile("annualIncomeLakhs", Number(e.target.value))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Family type<select value={candidateProfileForm.familyType} onChange={(e) => updateCandidateProfile("familyType", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Nuclear</option><option>Joint</option></select></label>
                <label className="text-xs font-medium text-stone-600">Family values<select value={candidateProfileForm.familyValues} onChange={(e) => updateCandidateProfile("familyValues", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Traditional</option><option>Moderate</option><option>Liberal</option></select></label>
                <label className="text-xs font-medium text-stone-600">Father occupation<input value={candidateProfileForm.fatherOccupation || ""} onChange={(e) => updateCandidateProfile("fatherOccupation", e.target.value || null)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Mother occupation<input value={candidateProfileForm.motherOccupation || ""} onChange={(e) => updateCandidateProfile("motherOccupation", e.target.value || null)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Number of siblings<input required type="number" min={0} max={20} value={candidateProfileForm.siblingsCount} onChange={(e) => updateCandidateProfile("siblingsCount", Number(e.target.value))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Diet<select value={candidateProfileForm.diet} onChange={(e) => updateCandidateProfile("diet", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>Vegetarian</option><option>Non-Vegetarian</option><option>Eggetarian</option><option>Vegan</option><option>Jain</option></select></label>
                <label className="text-xs font-medium text-stone-600">Drinking<select value={candidateProfileForm.drinking} onChange={(e) => updateCandidateProfile("drinking", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>No</option><option>Occasionally</option><option>Yes</option></select></label>
                <label className="text-xs font-medium text-stone-600">Smoking<select value={candidateProfileForm.smoking} onChange={(e) => updateCandidateProfile("smoking", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"><option>No</option><option>Occasionally</option><option>Yes</option></select></label>
                <label className="text-xs font-medium text-stone-600">Contact phone<input value={candidateProfileForm.contactPhone || ""} onChange={(e) => updateCandidateProfile("contactPhone", e.target.value || null)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600">Contact email<input type="email" value={candidateProfileForm.contactEmail || ""} onChange={(e) => updateCandidateProfile("contactEmail", e.target.value || null)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600 sm:col-span-2 lg:col-span-3">Hobbies (comma-separated)<input value={candidateProfileForm.hobbies.join(", ")} onChange={(e) => updateCandidateProfile("hobbies", e.target.value.split(",").map((hobby) => hobby.trim()).filter(Boolean))} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium text-stone-600 sm:col-span-2 lg:col-span-3">About<textarea rows={4} maxLength={5000} value={candidateProfileForm.about} onChange={(e) => updateCandidateProfile("about", e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm" /></label>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-stone-700">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={candidateProfileForm.visibleToBureaus} onChange={(e) => updateCandidateProfile("visibleToBureaus", e.target.checked)} /> Visible to matchmakers</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={candidateProfileForm.blurPhotos} onChange={(e) => updateCandidateProfile("blurPhotos", e.target.checked)} /> Blur photos</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={candidateProfileForm.hideContactInfo} onChange={(e) => updateCandidateProfile("hideContactInfo", e.target.checked)} /> Hide contact details</label>
                <label className="text-xs font-medium text-stone-600">Verification<select value={candidateProfileForm.verificationStatus} onChange={(e) => updateCandidateProfile("verificationStatus", e.target.value)} className="ml-2 rounded-lg border border-stone-200 px-2 py-1"><option>PENDING</option><option>VERIFIED</option><option>FLAGGED</option></select></label>
                <label className="text-xs font-medium text-stone-600">Profile status<select value={candidateProfileForm.profileStatus} onChange={(e) => updateCandidateProfile("profileStatus", e.target.value)} className="ml-2 rounded-lg border border-stone-200 px-2 py-1"><option>ACTIVE</option><option>HIDDEN</option><option>SUSPENDED</option></select></label>
              </div>
              <ProfilePhotosManager
                name={candidateProfileForm.fullName}
                candidateId={candidateProfileForm.id}
              />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary py-2 text-xs" onClick={closeCandidateProfile}>Cancel</button>
                <button type="submit" disabled={savingCandidateProfile} aria-busy={savingCandidateProfile} className="btn-primary py-2 text-xs">{savingCandidateProfile && <Loader2 className="h-4 w-4 animate-spin" />}Save profile</button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
