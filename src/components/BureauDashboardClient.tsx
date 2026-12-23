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
  Pencil,
} from "lucide-react";
import { AvatarBadge } from "./AvatarBadge";
import { BiodataCandidate, BiodataModal } from "./BiodataModal";
import { PhotoGallery } from "./PhotoGallery";
import { ProfilePhotosManager } from "./ProfilePhotosManager";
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
  minHeightCm: number;
  maxHeightCm: number;
  minIncomeLakhs: number;
  religions: string;
  communities: string;
  cities: string;
  maritalStatuses: string;
  educations: string;
  diets: string;
  mustHaveReligion: boolean;
  mustHaveLocation: boolean;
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
    description: string | null;
    contactPhone: string;
    contactEmail: string;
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
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [showAddPreset, setShowAddPreset] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [showBureauProfile, setShowBureauProfile] = useState(false);
  const [bureauProfileDraft, setBureauProfileDraft] = useState({
    businessName: bureau.businessName,
    licenseNumber: bureau.licenseNumber || "",
    city: bureau.city,
    state: bureau.state,
    description: bureau.description || "",
    contactPhone: bureau.contactPhone || "",
    contactEmail: bureau.contactEmail || "",
  });
  const [savingBureauProfile, setSavingBureauProfile] = useState(false);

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
    country: "India",
    education: "MBA / PGDM",
    college: "",
    profession: "",
    company: "",
    annualIncomeLakhs: 20,
    familyType: "Nuclear",
    familyValues: "Moderate",
    diet: "Vegetarian",
    fatherOccupation: "",
    motherOccupation: "",
    siblingsCount: 1,
    drinking: "No",
    smoking: "No",
    hobbies: "",
    contactPhone: "",
    contactEmail: "",
    about: "",
    visibleToBureaus: true,
    blurPhotos: false,
    hideContactInfo: true,
  });

  // New Preset Form
  const [presetForm, setPresetForm] = useState({
    label: "",
    forClientName: "",
    gender: "Female" as "Male" | "Female" | "Any",
    minAge: 24,
    maxAge: 31,
    minHeightCm: 150,
    maxHeightCm: 195,
    minIncomeLakhs: 15,
    religions: ["Hindu"] as string[],
    communities: [] as string[],
    cities: ["Delhi NCR"] as string[],
    maritalStatuses: ["Never Married"] as string[],
    educations: [] as string[],
    diets: ["Vegetarian"] as string[],
    mustHaveReligion: false,
    mustHaveLocation: false,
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
      showToast(data.shortlisted ? "Profile saved" : "Removed from saved profiles");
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
        note: introNote.trim() || `Introduced by ${bureauProfileDraft.businessName}.`,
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
      method: editingClientId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...clientForm,
        heightCm: Number(clientForm.heightCm),
        annualIncomeLakhs: Number(clientForm.annualIncomeLakhs),
        siblingsCount: Number(clientForm.siblingsCount),
        hobbies: clientForm.hobbies.split(",").map((hobby) => hobby.trim()).filter(Boolean),
        ...(editingClientId
          ? {
              id: editingClientId,
              college: clientForm.college || null,
              company: clientForm.company || null,
              fatherOccupation: clientForm.fatherOccupation || null,
              motherOccupation: clientForm.motherOccupation || null,
              contactPhone: clientForm.contactPhone || null,
              contactEmail: clientForm.contactEmail || null,
            }
          : {}),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`${editingClientId ? "Updated" : "Added"} client ${data.candidate.fullName}`);
      setShowAddClient(false);
      if (!editingClientId) resetClientForm();
      setEditingClientId(null);
      void loadMyClients();
      void loadDirectory();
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
        minHeightCm: Number(presetForm.minHeightCm),
        maxHeightCm: Number(presetForm.maxHeightCm),
        minIncomeLakhs: Number(presetForm.minIncomeLakhs),
        ...(editingPresetId ? { id: editingPresetId } : {}),
      }),
    });
    if (res.ok) {
      showToast(`Preference preset ${editingPresetId ? "updated" : "saved"}`);
      setShowAddPreset(false);
      setEditingPresetId(null);
      setPresetForm({
        label: "",
        forClientName: "",
        gender: "Female",
        minAge: 24,
        maxAge: 31,
        minHeightCm: 150,
        maxHeightCm: 195,
        minIncomeLakhs: 15,
        religions: ["Hindu"],
        communities: [],
        cities: ["Delhi NCR"],
        maritalStatuses: ["Never Married"],
        educations: [],
        diets: ["Vegetarian"],
        mustHaveReligion: false,
        mustHaveLocation: false,
      });
      loadPresets();
    }
  }

  async function handleSaveBureauProfile(e: React.FormEvent) {
    e.preventDefault();
    if (savingBureauProfile) return;
    setSavingBureauProfile(true);
    try {
      const res = await fetch("/api/bureau/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...bureauProfileDraft,
          licenseNumber: bureauProfileDraft.licenseNumber || null,
          description: bureauProfileDraft.description || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save bureau profile.");
      setBureauProfileDraft({
        ...bureauProfileDraft,
        businessName: data.profile.businessName,
        licenseNumber: data.profile.licenseNumber || "",
        city: data.profile.city,
        state: data.profile.state,
        description: data.profile.description || "",
        contactPhone: data.profile.contactPhone,
        contactEmail: data.profile.contactEmail,
      });
      showToast("Matchmaker profile saved.");
      setShowBureauProfile(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not save matchmaker profile.");
    } finally {
      setSavingBureauProfile(false);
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

  function toggleChip(
    list: string[],
    value: string,
    key: "religions" | "communities" | "cities" | "maritalStatuses" | "educations" | "diets"
  ) {
    const next = list.includes(value) ? list.filter((i) => i !== value) : [...list, value];
    setPresetForm((prev) => ({ ...prev, [key]: next }));
  }

  function openClientEditor(client: BureauCandidate) {
    setEditingClientId(client.id);
    setClientForm({
      fullName: client.fullName,
      gender: client.gender as "Male" | "Female",
      dateOfBirth: client.dateOfBirth,
      heightCm: client.heightCm,
      maritalStatus: client.maritalStatus,
      religion: client.religion,
      community: client.community,
      motherTongue: client.motherTongue,
      city: client.city,
      state: client.state,
      country: client.country || "India",
      education: client.education,
      college: client.college || "",
      profession: client.profession,
      company: client.company || "",
      annualIncomeLakhs: client.annualIncomeLakhs,
      familyType: client.familyType,
      familyValues: client.familyValues,
      diet: client.diet,
      fatherOccupation: client.fatherOccupation || "",
      motherOccupation: client.motherOccupation || "",
      siblingsCount: client.siblingsCount,
      drinking: client.drinking,
      smoking: client.smoking,
      hobbies: safeJsonArray(client.hobbies).join(", "),
      contactPhone: client.contactPhone || "",
      contactEmail: client.contactEmail || "",
      about: client.about,
      visibleToBureaus: client.visibleToBureaus ?? true,
      blurPhotos: client.blurPhotos,
      hideContactInfo: client.hideContactInfo ?? true,
    });
    setShowAddClient(true);
    setTab("clients");
  }

  function resetClientForm() {
    setClientForm({
      fullName: "",
      gender: "Female",
      dateOfBirth: "1998-06-15",
      heightCm: 163,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Punjabi",
      motherTongue: "Hindi",
      city: "Delhi NCR",
      state: "Delhi",
      country: "India",
      education: "MBA / PGDM",
      college: "",
      profession: "",
      company: "",
      annualIncomeLakhs: 20,
      familyType: "Nuclear",
      familyValues: "Moderate",
      diet: "Vegetarian",
      fatherOccupation: "",
      motherOccupation: "",
      siblingsCount: 1,
      drinking: "No",
      smoking: "No",
      hobbies: "",
      contactPhone: "",
      contactEmail: "",
      about: "",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
    });
  }

  function openPresetEditor(preset: Preset) {
    setEditingPresetId(preset.id);
    setPresetForm({
      label: preset.label,
      forClientName: preset.forClientName || "",
      gender: (preset.gender || "Any") as "Male" | "Female" | "Any",
      minAge: preset.minAge,
      maxAge: preset.maxAge,
      minHeightCm: preset.minHeightCm,
      maxHeightCm: preset.maxHeightCm,
      minIncomeLakhs: preset.minIncomeLakhs,
      religions: safeJsonArray(preset.religions),
      communities: safeJsonArray(preset.communities),
      cities: safeJsonArray(preset.cities),
      maritalStatuses: safeJsonArray(preset.maritalStatuses),
      educations: safeJsonArray(preset.educations),
      diets: safeJsonArray(preset.diets),
      mustHaveReligion: preset.mustHaveReligion,
      mustHaveLocation: preset.mustHaveLocation,
    });
    setShowAddPreset(true);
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

      {/* Matchmaker Summary Header */}
      <div className="card grid gap-4 p-5 sm:grid-cols-4">
        <div className="sm:col-span-2 flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-700 text-white shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-xl font-bold text-stone-900">{bureauProfileDraft.businessName}</h1>
              <button
                type="button"
                onClick={() => setShowBureauProfile((current) => !current)}
                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50"
                aria-label="Edit matchmaker profile"
                title="Edit matchmaker profile"
              >
                <Pencil className="h-4 w-4" />
              </button>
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
              {bureauProfileDraft.city}, {bureauProfileDraft.state} • License: {bureauProfileDraft.licenseNumber || "Pending"} • Plan:{" "}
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

      {showBureauProfile && (
        <form onSubmit={handleSaveBureauProfile} className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-stone-900">Matchmaker Profile</h2>
            <button type="button" className="text-xs font-semibold text-stone-500" onClick={() => setShowBureauProfile(false)}>Close</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="label">Business Name<input required minLength={2} maxLength={120} className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.businessName} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, businessName: e.target.value })} /></label>
            <label className="label">License / Registration Number<input maxLength={100} className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.licenseNumber} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, licenseNumber: e.target.value })} /></label>
            <label className="label">City<input required className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.city} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, city: e.target.value })} /></label>
            <label className="label">State<input required className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.state} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, state: e.target.value })} /></label>
            <label className="label">Contact Phone<input required type="tel" className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.contactPhone} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, contactPhone: e.target.value })} /></label>
            <label className="label">Contact Email<input required type="email" className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.contactEmail} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, contactEmail: e.target.value })} /></label>
          </div>
          <label className="label">Business Description<textarea maxLength={2000} rows={3} className="input mt-1 normal-case tracking-normal" value={bureauProfileDraft.description} onChange={(e) => setBureauProfileDraft({ ...bureauProfileDraft, description: e.target.value })} /></label>
          <button type="submit" disabled={savingBureauProfile} aria-busy={savingBureauProfile} className="btn-primary">
            {savingBureauProfile && <Loader2 className="h-4 w-4 animate-spin" />}
            {savingBureauProfile ? "Saving..." : "Save Matchmaker Profile"}
          </button>
        </form>
      )}

      {bureauPending && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <strong>Pending Admin Approval:</strong> You can add client profiles now. Directory access unlocks once an Admin approves your matchmaker account.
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
            setEditingClientId(null);
            resetClientForm();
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
                                title="View / Print Profile PDF"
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
                  {editingClientId ? "Edit Client Profile" : "Add Offline / Bureau-Managed Client"}
                </h2>
                <button
                  type="button"
                  onClick={() => { setShowAddClient(false); setEditingClientId(null); resetClientForm(); }}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-900"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="label">Full Name<input className="input mt-1 normal-case tracking-normal" required value={clientForm.fullName} onChange={(e) => setClientForm({ ...clientForm, fullName: e.target.value })} /></label>
                <label className="label">Gender<select className="input mt-1 normal-case tracking-normal" value={clientForm.gender} onChange={(e) => setClientForm({ ...clientForm, gender: e.target.value as "Male" | "Female" })}><option>Female</option><option>Male</option></select></label>
                <label className="label">Date of Birth<input type="date" className="input mt-1 normal-case tracking-normal" required value={clientForm.dateOfBirth} onChange={(e) => setClientForm({ ...clientForm, dateOfBirth: e.target.value })} /></label>
                <label className="label">Height (cm)<input type="number" min={120} max={220} className="input mt-1 normal-case tracking-normal" value={clientForm.heightCm} onChange={(e) => setClientForm({ ...clientForm, heightCm: Number(e.target.value) })} /></label>
                <label className="label">Marital Status<select className="input mt-1 normal-case tracking-normal" value={clientForm.maritalStatus} onChange={(e) => setClientForm({ ...clientForm, maritalStatus: e.target.value })}>{MARITAL_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
                <label className="label">Religion<input className="input mt-1 normal-case tracking-normal" required value={clientForm.religion} onChange={(e) => setClientForm({ ...clientForm, religion: e.target.value })} /></label>
                <label className="label">Community<input className="input mt-1 normal-case tracking-normal" required value={clientForm.community} onChange={(e) => setClientForm({ ...clientForm, community: e.target.value })} /></label>
                <label className="label">Mother Tongue<input className="input mt-1 normal-case tracking-normal" value={clientForm.motherTongue} onChange={(e) => setClientForm({ ...clientForm, motherTongue: e.target.value })} /></label>
                <label className="label">City<input className="input mt-1 normal-case tracking-normal" required value={clientForm.city} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} /></label>
                <label className="label">State<input className="input mt-1 normal-case tracking-normal" value={clientForm.state} onChange={(e) => setClientForm({ ...clientForm, state: e.target.value })} /></label>
                <label className="label">Country<input className="input mt-1 normal-case tracking-normal" value={clientForm.country} onChange={(e) => setClientForm({ ...clientForm, country: e.target.value })} /></label>
                <label className="label">Education<input className="input mt-1 normal-case tracking-normal" required value={clientForm.education} onChange={(e) => setClientForm({ ...clientForm, education: e.target.value })} /></label>
                <label className="label">College / Institution<input className="input mt-1 normal-case tracking-normal" value={clientForm.college} onChange={(e) => setClientForm({ ...clientForm, college: e.target.value })} /></label>
                <label className="label">Profession<input className="input mt-1 normal-case tracking-normal" required value={clientForm.profession} onChange={(e) => setClientForm({ ...clientForm, profession: e.target.value })} /></label>
                <label className="label">Company<input className="input mt-1 normal-case tracking-normal" value={clientForm.company} onChange={(e) => setClientForm({ ...clientForm, company: e.target.value })} /></label>
                <label className="label">Annual Income (LPA)<input type="number" min={0} className="input mt-1 normal-case tracking-normal" value={clientForm.annualIncomeLakhs} onChange={(e) => setClientForm({ ...clientForm, annualIncomeLakhs: Number(e.target.value) })} /></label>
                <label className="label">Family Type<select className="input mt-1 normal-case tracking-normal" value={clientForm.familyType} onChange={(e) => setClientForm({ ...clientForm, familyType: e.target.value })}><option>Nuclear</option><option>Joint</option></select></label>
                <label className="label">Family Values<select className="input mt-1 normal-case tracking-normal" value={clientForm.familyValues} onChange={(e) => setClientForm({ ...clientForm, familyValues: e.target.value })}><option>Traditional</option><option>Moderate</option><option>Liberal</option></select></label>
                <label className="label">Father&apos;s Occupation<input className="input mt-1 normal-case tracking-normal" value={clientForm.fatherOccupation} onChange={(e) => setClientForm({ ...clientForm, fatherOccupation: e.target.value })} /></label>
                <label className="label">Mother&apos;s Occupation<input className="input mt-1 normal-case tracking-normal" value={clientForm.motherOccupation} onChange={(e) => setClientForm({ ...clientForm, motherOccupation: e.target.value })} /></label>
                <label className="label">Number of Siblings<input type="number" min={0} max={20} className="input mt-1 normal-case tracking-normal" value={clientForm.siblingsCount} onChange={(e) => setClientForm({ ...clientForm, siblingsCount: Number(e.target.value) })} /></label>
                <label className="label">Diet<select className="input mt-1 normal-case tracking-normal" value={clientForm.diet} onChange={(e) => setClientForm({ ...clientForm, diet: e.target.value })}>{DIETS.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="label">Drinking<select className="input mt-1 normal-case tracking-normal" value={clientForm.drinking} onChange={(e) => setClientForm({ ...clientForm, drinking: e.target.value })}><option>No</option><option>Occasionally</option><option>Yes</option></select></label>
                <label className="label">Smoking<select className="input mt-1 normal-case tracking-normal" value={clientForm.smoking} onChange={(e) => setClientForm({ ...clientForm, smoking: e.target.value })}><option>No</option><option>Occasionally</option><option>Yes</option></select></label>
                <label className="label">Contact Phone<input className="input mt-1 normal-case tracking-normal" type="tel" value={clientForm.contactPhone} onChange={(e) => setClientForm({ ...clientForm, contactPhone: e.target.value })} /></label>
                <label className="label">Contact Email<input className="input mt-1 normal-case tracking-normal" type="email" value={clientForm.contactEmail} onChange={(e) => setClientForm({ ...clientForm, contactEmail: e.target.value })} /></label>
                <label className="label sm:col-span-2 lg:col-span-3">Hobbies (comma-separated)<input className="input mt-1 normal-case tracking-normal" value={clientForm.hobbies} onChange={(e) => setClientForm({ ...clientForm, hobbies: e.target.value })} /></label>
              </div>
              <label className="label">About Candidate &amp; Family Summary
                <textarea rows={3} required maxLength={5000} className="input mt-1 normal-case tracking-normal" value={clientForm.about} onChange={(e) => setClientForm({ ...clientForm, about: e.target.value })} placeholder="Brief profile summary for prospective families..." />
              </label>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={clientForm.visibleToBureaus} onChange={(e) => setClientForm({ ...clientForm, visibleToBureaus: e.target.checked })} /> Visible to other bureaus</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={clientForm.blurPhotos} onChange={(e) => setClientForm({ ...clientForm, blurPhotos: e.target.checked })} /> Blur photos</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={clientForm.hideContactInfo} onChange={(e) => setClientForm({ ...clientForm, hideContactInfo: e.target.checked })} /> Hide contact details</label>
              </div>
              {editingClientId && (
                <ProfilePhotosManager
                  name={clientForm.fullName}
                  candidateId={editingClientId}
                />
              )}
              <button type="submit" className="btn-primary">
                {editingClientId ? "Save Client Changes" : "Save Client Profile"}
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
                  <button onClick={() => openClientEditor(c)} className="btn-secondary flex-1 py-2 text-xs">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button onClick={() => setBiodataTarget(c)} className="btn-secondary flex-1 py-2 text-xs">
                    <FileText className="h-3.5 w-3.5" /> Profile PDF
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
            <button
              onClick={() => {
                if (showAddPreset) setEditingPresetId(null);
                setShowAddPreset((current) => !current);
              }}
              className="btn-primary py-2 text-xs"
            >
              <Plus className="h-4 w-4" /> {showAddPreset ? "Close Form" : "New Preset"}
            </button>
          </div>

          {showAddPreset && (
            <form onSubmit={handleSavePreset} className="card space-y-4 border-amber-200 p-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                  <label className="label">Min Height (cm)</label>
                  <input type="number" min={120} max={220} className="input" value={presetForm.minHeightCm} onChange={(e) => setPresetForm({ ...presetForm, minHeightCm: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Max Height (cm)</label>
                  <input type="number" min={120} max={220} className="input" value={presetForm.maxHeightCm} onChange={(e) => setPresetForm({ ...presetForm, maxHeightCm: Number(e.target.value) })} />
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
              {([
                { label: "Communities", options: COMMUNITIES, key: "communities" },
                { label: "Marital Statuses", options: MARITAL_STATUSES, key: "maritalStatuses" },
                { label: "Education", options: EDUCATIONS, key: "educations" },
                { label: "Diets", options: DIETS, key: "diets" },
              ] as const).map(({ label, options, key }) => (
                <div key={key}>
                  <label className="label">Preferred {label}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {options.map((option) => (
                      <button
                        type="button"
                        key={option}
                        aria-pressed={presetForm[key].includes(option)}
                        onClick={() => toggleChip(presetForm[key], option, key)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          presetForm[key].includes(option) ? "bg-amber-700 text-white" : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={presetForm.mustHaveReligion} onChange={(e) => setPresetForm({ ...presetForm, mustHaveReligion: e.target.checked })} /> Religion is required</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={presetForm.mustHaveLocation} onChange={(e) => setPresetForm({ ...presetForm, mustHaveLocation: e.target.checked })} /> City is required</label>
              </div>
              <button type="submit" className="btn-primary">
                {editingPresetId ? "Update Preset" : "Save Preset"}
              </button>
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
                    <div className="flex gap-1">
                      <button
                        onClick={() => openPresetEditor(p)}
                        className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
                        title="Edit Preset"
                        aria-label={`Edit ${p.label}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeletePreset(p.id)}
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete Preset"
                        aria-label={`Delete ${p.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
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
          bureauBranding={bureauProfileDraft.businessName}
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
                placeholder={`Introduced by ${bureauProfileDraft.businessName} on behalf of the family...`}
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
