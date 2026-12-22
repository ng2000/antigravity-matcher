"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  SlidersHorizontal,
  Users,
  GitBranch,
  Plus,
  FileText,
  Bookmark,
  Send,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  StickyNote,
  Building2,
  Loader2,
} from "lucide-react";
import { AvatarBadge } from "./AvatarBadge";
import { BiodataCandidate, BiodataModal } from "./BiodataModal";
import { PhotoGallery } from "./PhotoGallery";
import {
  CITIES,
  COMMUNITIES,
  DIETS,
  EDUCATIONS,
  MARITAL_STATUSES,
  PIPELINE_STAGES,
  RELIGIONS,
} from "@/lib/constants";
import { formatIncome, safeJsonArray } from "@/lib/matching";

interface BureauCandidate extends BiodataCandidate {
  age: number;
  matchScore: number;
  matchReasons: string[];
  shortlisted: boolean;
  bureauNote: { pipelineStage: string; note: string } | null;
}

interface Preset {
  id: string;
  label: string;
  forClientName: string | null;
  gender: string | null;
  minAge: number;
  maxAge: number;
  minIncomeLakhs: number;
  religions: string;
  communities: string;
  cities: string;
  diets: string;
  mustHaveReligion: boolean;
}

interface PipelineNote {
  id: string;
  pipelineStage: string;
  note: string;
  updatedAt: string;
  candidate: {
    id: string;
    profileCode: string;
    fullName: string;
    city: string;
    profession: string;
    community: string;
    religion: string;
    avatarTone: string;
    managedByLabel: string;
  };
}

interface SentIntro {
  id: string;
  status: string;
  note: string | null;
  fromCandidate: { profileCode: string; fullName: string; city: string };
  toCandidate: { profileCode: string; fullName: string; city: string };
  createdAt: string;
}

export function BureauDashboardClient({
  bureau,
}: {
  bureau: {
    id: string;
    businessName: string;
    city: string;
    state: string;
    licenseNumber: string | null;
    approvalStatus: string;
    planTier: string;
  };
}) {
  const [tab, setTab] = useState<"directory" | "clients" | "presets" | "pipeline">("directory");
  const [candidates, setCandidates] = useState<BureauCandidate[]>([]);
  const [myClients, setMyClients] = useState<BureauCandidate[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [notes, setNotes] = useState<PipelineNote[]>([]);
  const [intros, setIntros] = useState<SentIntro[]>([]);
  const [bureauPending, setBureauPending] = useState(bureau.approvalStatus !== "APPROVED");
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [gender, setGender] = useState("Any");
  const [city, setCity] = useState("Any");
  const [religion, setReligion] = useState("Any");
  const [diet, setDiet] = useState("Any");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [minIncome, setMinIncome] = useState("");
  const [activePresetId, setActivePresetId] = useState("");
  const [onlyShortlist, setOnlyShortlist] = useState(false);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [nextDirectoryPage, setNextDirectoryPage] = useState<number | null>(null);
  const [loadingMoreDirectory, setLoadingMoreDirectory] = useState(false);
  const [loadMoreDirectoryError, setLoadMoreDirectoryError] = useState<string | null>(null);
  const directoryRequestId = useRef(0);
  const hasLoadedDirectory = useRef(false);

  // Modals
  const [biodataTarget, setBiodataTarget] = useState<BiodataCandidate | null>(null);
  const [introTarget, setIntroTarget] = useState<BureauCandidate | null>(null);
  const [introFromId, setIntroFromId] = useState("");
  const [introNote, setIntroNote] = useState("");
  const [noteTarget, setNoteTarget] = useState<BureauCandidate | null>(null);
  const [noteStage, setNoteStage] = useState("SHORTLISTED");
  const [noteText, setNoteText] = useState("");
  const [showAddClient, setShowAddClient] = useState(false);
  const [showAddPreset, setShowAddPreset] = useState(false);

  // New Client Form
  const [clientForm, setClientForm] = useState({
    fullName: "",
    gender: "Female" as "Male" | "Female",
    dateOfBirth: "1998-06-15",
    heightCm: 163,
    maritalStatus: "Never Married",
    religion: "Hindu",
    community: "Punjabi",
    motherTongue: "Hindi",
    city: "Delhi NCR",
    state: "Delhi",
    education: "MBA / PGDM",
    college: "",
    profession: "",
    company: "",
    annualIncomeLakhs: 20,
    diet: "Vegetarian",
    fatherOccupation: "",
    motherOccupation: "",
    contactPhone: "",
    about: "",
  });

  // New Preset Form
  const [presetForm, setPresetForm] = useState({
    label: "",
    forClientName: "",
    gender: "Female" as "Male" | "Female" | "Any",
    minAge: 24,
    maxAge: 31,
    minIncomeLakhs: 15,
    religions: ["Hindu"] as string[],
    cities: ["Delhi NCR"] as string[],
    diets: ["Vegetarian"] as string[],
    mustHaveReligion: false,
  });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const loadDirectory = useCallback(async (page = 1, append = false) => {
    const requestId = ++directoryRequestId.current;
    setDirectoryError(null);
    setLoadMoreDirectoryError(null);
    if (append) {
      setLoadingMoreDirectory(true);
    } else {
      setLoadingDirectory(true);
      setLoadingMoreDirectory(false);
      setNextDirectoryPage(null);
    }
    const params = new URLSearchParams();
    params.set("page", String(page));
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (gender !== "Any") params.set("gender", gender);
    if (city !== "Any") params.set("city", city);
    if (religion !== "Any") params.set("religion", religion);
    if (diet !== "Any") params.set("diet", diet);
    if (minAge) params.set("minAge", minAge);
    if (maxAge) params.set("maxAge", maxAge);
    if (minIncome) params.set("minIncome", minIncome);
    if (activePresetId) params.set("presetId", activePresetId);
    if (onlyShortlist) params.set("scope", "shortlist");

    try {
      const res = await fetch(`/api/candidates?${params.toString()}`);
      if (!res.ok) throw new Error("Directory request failed.");
      const data = await res.json();
      if (requestId !== directoryRequestId.current) return;
      const loadedCandidates = data.candidates || [];
      hasLoadedDirectory.current = true;
      setCandidates((current) =>
        append ? [...current, ...loadedCandidates] : loadedCandidates
      );
      setNextDirectoryPage(data.nextPage ?? null);
      setBureauPending(Boolean(data.bureauPending));
    } catch {
      if (requestId === directoryRequestId.current) {
        if (append) {
          setLoadMoreDirectoryError("Couldn't load more profiles. Please retry.");
        } else if (hasLoadedDirectory.current) {
          showToast("Couldn't update the directory. Showing the previous results.");
        } else {
          setCandidates([]);
          setDirectoryError("Couldn't load the candidate directory. Check your connection and retry.");
        }
      }
    } finally {
      if (requestId === directoryRequestId.current) {
        setLoadingDirectory(false);
        setLoadingMoreDirectory(false);
      }
    }
  }, [debouncedQ, gender, city, religion, diet, minAge, maxAge, minIncome, activePresetId, onlyShortlist]);

  const loadMyClients = useCallback(async () => {
    const res = await fetch("/api/candidates?scope=my-clients");
    if (res.ok) {
      const data = await res.json();
      setMyClients(data.candidates || []);
      if (data.candidates?.length && !introFromId) {
        setIntroFromId(data.candidates[0].id);
      }
    }
  }, [introFromId]);

  const loadPresets = useCallback(async () => {
    const res = await fetch("/api/preferences");
    if (res.ok) {
      const data = await res.json();
      setPresets(data.presets || []);
    }
  }, []);

  const loadPipeline = useCallback(async () => {
    const [notesRes, introsRes] = await Promise.all([
      fetch("/api/bureau/notes"),
      fetch("/api/interests"),
    ]);
    if (notesRes.ok) {
      const d = await notesRes.json();
      setNotes(d.notes || []);
    }
    if (introsRes.ok) {
      const d = await introsRes.json();
      setIntros(d.interests || []);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    loadMyClients();
    loadPresets();
    loadPipeline();
  }, [loadMyClients, loadPresets, loadPipeline]);

  async function toggleShortlist(targetId: string) {
    const res = await fetch("/api/shortlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetCandidateId: targetId }),
    });
    if (res.ok) {
      const data = await res.json();
      showToast(data.shortlisted ? "Shortlisted for bureau" : "Removed from shortlist");
      setCandidates((current) =>
        current.flatMap((candidate) => {
          if (candidate.id !== targetId) return [candidate];
          if (onlyShortlist && !data.shortlisted) return [];
          return [{ ...candidate, shortlisted: data.shortlisted }];
        })
      );
      if (onlyShortlist && !data.shortlisted) {
        void loadDirectory();
      }
    }
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTarget) return;
    const noteCandidateId = noteTarget.id;
    const res = await fetch("/api/bureau/notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        candidateId: noteTarget.id,
        pipelineStage: noteStage,
        note: noteText,
      }),
    });
    if (res.ok) {
      showToast("Pipeline stage & private note saved");
      setCandidates((current) =>
        current.map((candidate) =>
          candidate.id === noteCandidateId
            ? { ...candidate, bureauNote: { pipelineStage: noteStage, note: noteText } }
            : candidate
        )
      );
      setNoteTarget(null);
      loadPipeline();
    }
  }

  async function handleSendIntro(e: React.FormEvent) {
    e.preventDefault();
    if (!introTarget || !introFromId) return;
    const res = await fetch("/api/interests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromCandidateId: introFromId,
        toCandidateId: introTarget.id,
        note: introNote.trim() || `Introduced by ${bureau.businessName}.`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Introduction sent to ${introTarget.fullName}`);
      setIntroTarget(null);
      setIntroNote("");
      loadPipeline();
    } else {
      showToast(data.error || "Unable to send introduction.");
    }
  }

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/candidates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...clientForm,
        heightCm: Number(clientForm.heightCm),
        annualIncomeLakhs: Number(clientForm.annualIncomeLakhs),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Added client ${data.candidate.fullName}`);
      setShowAddClient(false);
      loadMyClients();
      loadDirectory();
    } else {
      showToast(data.error || "Could not create client.");
    }
  }

  async function handleSavePreset(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...presetForm,
        minAge: Number(presetForm.minAge),
        maxAge: Number(presetForm.maxAge),
        minIncomeLakhs: Number(presetForm.minIncomeLakhs),
      }),
    });
    if (res.ok) {
      showToast("Saved preference preset");
      setShowAddPreset(false);
      setPresetForm({
        label: "",
        forClientName: "",
        gender: "Female",
        minAge: 24,
        maxAge: 31,
        minIncomeLakhs: 15,
        religions: ["Hindu"],
        cities: ["Delhi NCR"],
        diets: ["Vegetarian"],
        mustHaveReligion: false,
      });
      loadPresets();
    }
  }

  async function handleDeletePreset(id: string) {
    await fetch(`/api/preferences?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (activePresetId === id) setActivePresetId("");
    loadPresets();
  }

  function stageBadge(stageKey: string) {
    return PIPELINE_STAGES.find((s) => s.key === stageKey) ?? PIPELINE_STAGES[0];
  }

  function toggleChip(list: string[], value: string, key: "religions" | "cities" | "diets") {
    const next = list.includes(value) ? list.filter((i) => i !== value) : [...list, value];
    setPresetForm((prev) => ({ ...prev, [key]: next }));
  }

  const tabs = [
    { key: "directory", label: "Candidate Directory", icon: Search },
    { key: "clients", label: `My Clients (${myClients.length})`, icon: Users },
    { key: "presets", label: `Preference Presets (${presets.length})`, icon: SlidersHorizontal },
    { key: "pipeline", label: `Pipeline & Intros (${notes.length})`, icon: GitBranch },
  ] as const;

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-stone-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Bureau Summary Header */}
      <div className="card grid gap-4 p-5 sm:grid-cols-4">
        <div className="sm:col-span-2 flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-700 text-white shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-xl font-bold text-stone-900">{bureau.businessName}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  bureau.approvalStatus === "APPROVED"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {bureau.approvalStatus}
              </span>
            </div>
            <p className="text-xs text-stone-500">
              {bureau.city}, {bureau.state} • License: {bureau.licenseNumber || "Pending"} • Plan:{" "}
              {bureau.planTier.replace("_", " ")}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-stone-50 px-4 py-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Active Directory
          </div>
          <div className="text-2xl font-bold text-stone-900">{candidates.length}</div>
        </div>
        <div className="rounded-xl bg-amber-50/70 px-4 py-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
            Intros Sent
          </div>
          <div className="text-2xl font-bold text-amber-900">{intros.length}</div>
        </div>
      </div>

      {bureauPending && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <strong>Pending Admin Approval:</strong> You can add offline client profiles now, and full platform directory access unlocks once an Admin approves your bureau.
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
                    ? "bg-amber-700 text-white shadow-sm"
                    : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          onClick={() => {
            setShowAddClient(true);
            setTab("clients");
          }}
          className="btn-primary py-2 text-xs"
        >
          <Plus className="h-4 w-4" /> Add Offline Client
        </button>
      </div>

      {/* DIRECTORY TAB */}
      {tab === "directory" && (
        <div className="space-y-4">
          <div className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Match Against Client Preset:
                </span>
                <select
                  className="input w-auto min-w-[240px] py-1.5 text-xs font-semibold"
                  value={activePresetId}
                  onChange={(e) => setActivePresetId(e.target.value)}
                >
                  <option value="">None (Standard Directory View)</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}{p.forClientName ? ` — ${p.forClientName}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-600">
                <input
                  type="checkbox"
                  checked={onlyShortlist}
                  onChange={(e) => setOnlyShortlist(e.target.checked)}
                  className="accent-amber-600"
                />
                Shortlisted only
              </label>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                <input
                  className="input py-2 pl-9 text-xs"
                  placeholder="Search by name, ID (SUT-1001), role..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <select className="input py-2 text-xs" value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="Any">Any Gender</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
              <select className="input py-2 text-xs" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="Any">All Cities</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select className="input py-2 text-xs" value={religion} onChange={(e) => setReligion(e.target.value)}>
                <option value="Any">All Religions</option>
                {RELIGIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input
                type="number"
                className="input py-2 text-xs"
                placeholder="Min Age"
                value={minAge}
                onChange={(e) => setMinAge(e.target.value)}
              />
              <input
                type="number"
                className="input py-2 text-xs"
                placeholder="Min LPA"
                value={minIncome}
                onChange={(e) => setMinIncome(e.target.value)}
              />
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Background</th>
                    <th className="px-4 py-3">Career &amp; Income</th>
                    <th className="px-4 py-3">Source</th>
                    {activePresetId && <th className="px-4 py-3">Preset Score</th>}
                    <th className="px-4 py-3">Pipeline</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {loadingDirectory && candidates.length === 0 ? (
                    <tr>
                      <td colSpan={activePresetId ? 7 : 6} className="px-4 py-12 text-center text-sm text-stone-500">
                        <span role="status" className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading directory...
                        </span>
                      </td>
                    </tr>
                  ) : directoryError ? (
                    <tr>
                      <td colSpan={activePresetId ? 7 : 6} className="px-4 py-8 text-center text-sm text-rose-700">
                        <p role="alert">{directoryError}</p>
                        <button type="button" onClick={() => loadDirectory()} className="btn-secondary mt-3">
                          Retry
                        </button>
                      </td>
                    </tr>
                  ) : candidates.length === 0 ? (
                    <tr>
                      <td colSpan={activePresetId ? 7 : 6} className="px-4 py-12 text-center text-sm text-stone-500">
                        No eligible opted-in profiles match these search criteria.
                      </td>
                    </tr>
                  ) : (
                    <>
                    {loadingDirectory && (
                      <tr>
                        <td colSpan={activePresetId ? 7 : 6} className="px-4 py-3 text-center text-xs text-stone-500">
                          <span role="status" className="inline-flex items-center gap-2">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Updating directory...
                          </span>
                        </td>
                      </tr>
                    )}
                    {candidates.map((c) => {
                      const stage = c.bureauNote ? stageBadge(c.bureauNote.pipelineStage) : null;
                      return (
                        <tr key={c.id} className="hover:bg-stone-50/70">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <PhotoGallery
                                photos={c.photos}
                                name={c.fullName}
                                tone={c.avatarTone}
                                className="h-12 w-12 shrink-0 rounded-xl"
                              />
                              <div>
                                <div className="flex items-center gap-1 font-semibold text-stone-900">
                                  {c.fullName}
                                  {c.verificationStatus === "VERIFIED" && (
                                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                                  )}
                                </div>
                                <div className="text-xs text-stone-500">
                                  {c.profileCode} • {c.gender}, {c.age} yrs • {c.city}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-stone-600">
                            <div className="font-medium text-stone-800">
                              {c.religion}, {c.community}
                            </div>
                            <div>{c.maritalStatus} • {c.diet}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-stone-600">
                            <div className="font-medium text-stone-800">{c.profession}</div>
                            <div>{c.education} • {formatIncome(c.annualIncomeLakhs)}</div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                c.managedByLabel === "Bureau"
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-stone-100 text-stone-600"
                              }`}
                            >
                              {c.managedByLabel}
                            </span>
                          </td>
                          {activePresetId && (
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                  c.matchScore >= 80
                                    ? "bg-emerald-50 text-emerald-700"
                                    : c.matchScore >= 60
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-stone-100 text-stone-600"
                                }`}
                              >
                                {c.matchScore}%
                              </span>
                            </td>
                          )}
                          <td className="px-4 py-3 text-xs">
                            {stage ? (
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${stage.color}`}>
                                {stage.label}
                              </span>
                            ) : (
                              <span className="text-stone-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                onClick={() => setBiodataTarget(c)}
                                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100"
                                title="View / Print Biodata PDF"
                              >
                                <FileText className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setNoteTarget(c);
                                  setNoteStage(c.bureauNote?.pipelineStage || "SHORTLISTED");
                                  setNoteText(c.bureauNote?.note || "");
                                }}
                                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100"
                                title="Pipeline & Notes"
                              >
                                <StickyNote className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => toggleShortlist(c.id)}
                                className={`rounded-lg border p-1.5 ${
                                  c.shortlisted
                                    ? "border-amber-300 bg-amber-50 text-amber-700"
                                    : "border-stone-200 text-stone-500 hover:bg-stone-100"
                                }`}
                                title="Shortlist"
                              >
                                <Bookmark className="h-4 w-4" fill={c.shortlisted ? "currentColor" : "none"} />
                              </button>
                              {c.managedByBureauId !== bureau.id && (
                                <button
                                  onClick={() => setIntroTarget(c)}
                                  className="rounded-lg bg-brand-600 p-1.5 text-white hover:bg-brand-700"
                                  title="Send Introduction"
                                >
                                  <Send className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {nextDirectoryPage && !loadingDirectory && (
            <div className="space-y-2 text-center">
              {loadMoreDirectoryError && (
                <p role="alert" className="text-sm text-rose-700">{loadMoreDirectoryError}</p>
              )}
              <button
                type="button"
                onClick={() => loadDirectory(nextDirectoryPage, true)}
                disabled={loadingMoreDirectory}
                className="btn-secondary"
              >
                {loadingMoreDirectory ? "Loading more..." : "Load more profiles"}
              </button>
            </div>
          )}
          <p className="text-[11px] text-stone-500">
            Note: Candidates who opted out of bureau visibility (e.g., privacy-first self-managed accounts) are automatically excluded from bureau directory searches.
          </p>
        </div>
      )}

      {/* MY CLIENTS TAB */}
      {tab === "clients" && (
        <div className="space-y-4">
          {showAddClient && (
            <form onSubmit={handleCreateClient} className="card space-y-4 border-amber-200 p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-stone-900">
                  Add Offline / Bureau-Managed Client
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddClient(false)}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-900"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">Full Name</label>
                  <input className="input" required value={clientForm.fullName} onChange={(e) => setClientForm({ ...clientForm, fullName: e.target.value })} />
                </div>
                <div>
                  <label className="label">Gender</label>
                  <select className="input" value={clientForm.gender} onChange={(e) => setClientForm({ ...clientForm, gender: e.target.value as "Male" | "Female" })}>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
                <div>
                  <label className="label">Date of Birth</label>
                  <input type="date" className="input" required value={clientForm.dateOfBirth} onChange={(e) => setClientForm({ ...clientForm, dateOfBirth: e.target.value })} />
                </div>
                <div>
                  <label className="label">Religion</label>
                  <select className="input" value={clientForm.religion} onChange={(e) => setClientForm({ ...clientForm, religion: e.target.value })}>
                    {RELIGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Community</label>
                  <select className="input" value={clientForm.community} onChange={(e) => setClientForm({ ...clientForm, community: e.target.value })}>
                    {COMMUNITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">City</label>
                  <select className="input" value={clientForm.city} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })}>
                    {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Education</label>
                  <select className="input" value={clientForm.education} onChange={(e) => setClientForm({ ...clientForm, education: e.target.value })}>
                    {EDUCATIONS.map((ed) => <option key={ed} value={ed}>{ed}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Profession</label>
                  <input className="input" required value={clientForm.profession} onChange={(e) => setClientForm({ ...clientForm, profession: e.target.value })} placeholder="e.g., Architect" />
                </div>
                <div>
                  <label className="label">Annual Income (LPA)</label>
                  <input type="number" className="input" value={clientForm.annualIncomeLakhs} onChange={(e) => setClientForm({ ...clientForm, annualIncomeLakhs: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="label">About Candidate &amp; Family Summary</label>
                <textarea rows={3} required className="input" value={clientForm.about} onChange={(e) => setClientForm({ ...clientForm, about: e.target.value })} placeholder="Brief profile summary for prospective families..." />
              </div>
              <button type="submit" className="btn-primary">
                Save Client Profile
              </button>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myClients.map((c) => (
              <div key={c.id} className="card flex flex-col justify-between p-5">
                <div className="flex items-start gap-3">
                  <AvatarBadge name={c.fullName} tone={c.avatarTone} size="md" />
                  <div>
                    <h3 className="font-serif text-lg font-bold text-stone-900">{c.fullName}</h3>
                    <p className="text-xs text-stone-500">
                      {c.profileCode} • {c.gender}, {c.age} yrs • {c.city}
                    </p>
                    <p className="mt-1 text-xs font-medium text-stone-700">
                      {c.profession} • {formatIncome(c.annualIncomeLakhs)}
                    </p>
                    <p className="text-xs text-stone-500">
                      {c.religion}, {c.community} • {c.diet}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2 border-t border-stone-100 pt-3">
                  <button onClick={() => setBiodataTarget(c)} className="btn-secondary flex-1 py-2 text-xs">
                    <FileText className="h-3.5 w-3.5" /> Biodata PDF
                  </button>
                  <button
                    onClick={() => {
                      setIntroFromId(c.id);
                      setTab("directory");
                      showToast(`Ready to send intros for ${c.fullName}`);
                    }}
                    className="btn-primary flex-1 py-2 text-xs"
                  >
                    Find Matches
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PREFERENCE PRESETS TAB */}
      {tab === "presets" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-stone-600">
              Save reusable partner-preference profiles for your clients, then score the entire directory in one click.
            </p>
            <button onClick={() => setShowAddPreset(!showAddPreset)} className="btn-primary py-2 text-xs">
              <Plus className="h-4 w-4" /> New Preset
            </button>
          </div>

          {showAddPreset && (
            <form onSubmit={handleSavePreset} className="card space-y-4 border-amber-200 p-6">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="label">Preset Name</label>
                  <input className="input" required value={presetForm.label} onChange={(e) => setPresetForm({ ...presetForm, label: e.target.value })} placeholder="e.g., Mumbai Jain Bride Preferences" />
                </div>
                <div>
                  <label className="label">For Client (optional)</label>
                  <input className="input" value={presetForm.forClientName} onChange={(e) => setPresetForm({ ...presetForm, forClientName: e.target.value })} placeholder="Client name / ID" />
                </div>
                <div>
                  <label className="label">Target Gender</label>
                  <select className="input" value={presetForm.gender} onChange={(e) => setPresetForm({ ...presetForm, gender: e.target.value as "Male" | "Female" | "Any" })}>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Any">Any</option>
                  </select>
                </div>
                <div>
                  <label className="label">Min Age</label>
                  <input type="number" className="input" value={presetForm.minAge} onChange={(e) => setPresetForm({ ...presetForm, minAge: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Max Age</label>
                  <input type="number" className="input" value={presetForm.maxAge} onChange={(e) => setPresetForm({ ...presetForm, maxAge: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Min Income (LPA)</label>
                  <input type="number" className="input" value={presetForm.minIncomeLakhs} onChange={(e) => setPresetForm({ ...presetForm, minIncomeLakhs: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="label">Religions</label>
                <div className="flex flex-wrap gap-1.5">
                  {RELIGIONS.map((r) => (
                    <button
                      type="button"
                      key={r}
                      onClick={() => toggleChip(presetForm.religions, r, "religions")}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        presetForm.religions.includes(r) ? "bg-amber-700 text-white" : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Cities</label>
                <div className="flex flex-wrap gap-1.5">
                  {CITIES.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => toggleChip(presetForm.cities, c, "cities")}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        presetForm.cities.includes(c) ? "bg-amber-700 text-white" : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <button type="submit" className="btn-primary">Save Preset</button>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {presets.map((p) => (
              <div key={p.id} className="card flex flex-col justify-between gap-3 p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-stone-900">{p.label}</h3>
                      {p.forClientName && (
                        <p className="text-xs font-medium text-amber-800">For: {p.forClientName}</p>
                      )}
                    </div>
                    <button
                      onClick={() => handleDeletePreset(p.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete Preset"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-stone-600">
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5">{p.gender || "Any"}</span>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5">
                      {p.minAge}–{p.maxAge} yrs
                    </span>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5">
                      ≥ ₹{p.minIncomeLakhs} LPA
                    </span>
                    {safeJsonArray(p.religions).map((r) => (
                      <span key={r} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-brand-700">{r}</span>
                    ))}
                    {safeJsonArray(p.cities).map((c) => (
                      <span key={c} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{c}</span>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setActivePresetId(p.id);
                    setTab("directory");
                  }}
                  className="btn-primary py-2 text-xs"
                >
                  Apply &amp; Rank Directory
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PIPELINE & INTROS TAB */}
      {tab === "pipeline" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="font-serif text-lg font-bold text-stone-900">Candidate Follow-up Pipeline</h2>
            <div className="mt-4 space-y-3">
              {notes.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Add private notes from the Directory tab to track family conversations.
                </p>
              ) : (
                notes.map((n) => {
                  const st = stageBadge(n.pipelineStage);
                  return (
                    <div key={n.id} className="rounded-xl border border-stone-200 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-stone-900">
                            {n.candidate.fullName}{" "}
                            <span className="text-xs font-normal text-stone-500">
                              ({n.candidate.profileCode})
                            </span>
                          </div>
                          <div className="text-xs text-stone-500">
                            {n.candidate.city} • {n.candidate.profession}
                          </div>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.color}`}>
                          {st.label}
                        </span>
                      </div>
                      {n.note && <p className="mt-2 text-xs text-stone-600">{n.note}</p>}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-serif text-lg font-bold text-stone-900">Bureau Introductions Sent</h2>
            <div className="mt-4 space-y-3">
              {intros.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Send an introduction from the Directory tab to connect one of your clients with a candidate.
                </p>
              ) : (
                intros.map((i) => (
                  <div key={i.id} className="rounded-xl border border-stone-200 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-stone-900">
                        {i.fromCandidate.fullName} → {i.toCandidate.fullName}
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          i.status === "ACCEPTED"
                            ? "bg-emerald-50 text-emerald-700"
                            : i.status === "DECLINED"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {i.status}
                      </span>
                    </div>
                    {i.note && <p className="mt-1.5 italic text-stone-600">&ldquo;{i.note}&rdquo;</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {biodataTarget && (
        <BiodataModal
          candidate={biodataTarget}
          bureauBranding={bureau.businessName}
          onClose={() => setBiodataTarget(null)}
        />
      )}

      {noteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveNote} className="card w-full max-w-md space-y-4 p-6">
            <h3 className="font-serif text-lg font-bold text-stone-900">
              Pipeline Note — {noteTarget.fullName}
            </h3>
            <div>
              <label className="label">Stage</label>
              <select className="input" value={noteStage} onChange={(e) => setNoteStage(e.target.value)}>
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Private Bureau Note</label>
              <textarea
                rows={4}
                className="input"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Family feedback, call notes, follow-up date..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNoteTarget(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">Save Note</button>
            </div>
          </form>
        </div>
      )}

      {introTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
          <form onSubmit={handleSendIntro} className="card w-full max-w-md space-y-4 p-6">
            <h3 className="font-serif text-lg font-bold text-stone-900">
              Introduce to {introTarget.fullName}
            </h3>
            <p className="text-xs text-stone-500">
              Send a verified introduction on behalf of one of your managed clients.
            </p>
            <div>
              <label className="label">Select Your Client</label>
              <select className="input" required value={introFromId} onChange={(e) => setIntroFromId(e.target.value)}>
                {myClients.map((mc) => (
                  <option key={mc.id} value={mc.id}>
                    {mc.fullName} ({mc.profileCode} • {mc.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Introduction Message</label>
              <textarea
                rows={3}
                className="input"
                value={introNote}
                onChange={(e) => setIntroNote(e.target.value)}
                placeholder={`Introduced by ${bureau.businessName} on behalf of the family...`}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIntroTarget(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={!introFromId} className="btn-primary">
                <Send className="h-3.5 w-3.5" /> Send Introduction
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export { DIETS, MARITAL_STATUSES };
