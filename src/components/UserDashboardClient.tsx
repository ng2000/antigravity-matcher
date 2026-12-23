"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Search,
  Heart,
  MessageSquare,
  SlidersHorizontal,
  UserCog,
  Bookmark,
  ShieldCheck,
  MapPin,
  Briefcase,
  GraduationCap,
  FileText,
  Check,
  X,
  Send,
  Flag,
  Building2,
  Loader2,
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
  MOTHER_TONGUES,
  RELIGIONS,
} from "@/lib/constants";
import { formatHeight, formatIncome, safeJsonArray } from "@/lib/matching";

interface EnrichedCandidate extends BiodataCandidate {
  age: number;
  matchScore: number;
  matchReasons: string[];
  shortlisted: boolean;
  interest: { id: string; status: string; direction: "sent" | "received" } | null;
}

interface InterestItem {
  id: string;
  status: string;
  note: string | null;
  direction: "sent" | "received";
  initiatedByBureau: string | null;
  otherCandidate: {
    id: string;
    profileCode: string;
    fullName: string;
    age: number;
    city: string;
    religion: string;
    community: string;
    education: string;
    profession: string;
    avatarTone: string;
    blurPhotos: boolean;
    photos: { id: string; sortOrder: number; isPrimary: boolean }[];
    managedByLabel: string;
    managedByBureau: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
  };
}

interface Thread {
  candidateId: string;
  profileCode: string;
  fullName: string;
  age: number;
  city: string;
  profession: string;
  avatarTone: string;
  lastMessage: string;
}

interface ChatMessage {
  id: string;
  fromCandidateId: string;
  toCandidateId: string;
  body: string;
  createdAt: string;
}

export function UserDashboardClient({
  initialProfile,
  initialPreference,
}: {
  initialProfile: BiodataCandidate & {
    visibleToBureaus: boolean;
    hideContactInfo: boolean;
    profileStatus: string;
    completionScore: number;
    createdAt: string;
    updatedAt: string;
  };
  initialPreference: {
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
  } | null;
}) {
  const [tab, setTab] = useState<"matches" | "shortlist" | "interests" | "messages" | "preferences" | "profile">("matches");
  const [profile, setProfile] = useState(initialProfile);
  const [candidates, setCandidates] = useState<EnrichedCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(true);
  const [candidateError, setCandidateError] = useState<string | null>(null);
  const [nextCandidatePage, setNextCandidatePage] = useState<number | null>(null);
  const [loadingMoreCandidates, setLoadingMoreCandidates] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const candidateRequestId = useRef(0);
  const hasLoadedCandidates = useRef(false);
  const passedCandidateIds = useRef(new Set<string>());
  const [passedProfilesLoaded, setPassedProfilesLoaded] = useState(false);
  const swipeStartX = useRef<number | null>(null);
  const swipeTriggered = useRef(false);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [interests, setInterests] = useState<InterestItem[]>([]);
  const [loadingInterests, setLoadingInterests] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [chatConnectionIssue, setChatConnectionIssue] = useState(false);
  const [draftMsg, setDraftMsg] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [biodataTarget, setBiodataTarget] = useState<BiodataCandidate | null>(null);
  const [reportTarget, setReportTarget] = useState<EnrichedCandidate | null>(null);
  const [reportReason, setReportReason] = useState("");
  const messagesRequestId = useRef(0);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`sutra:passed-profiles:${profile.id}`);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
          passedCandidateIds.current = new Set(parsed);
        } else {
          throw new Error("Invalid saved profile list.");
        }
      }
    } catch {
      showToast("Skipped profiles couldn't be restored on this device.");
    } finally {
      setPassedProfilesLoaded(true);
    }
  }, [profile.id]);

  // Search filters
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [filterCity, setFilterCity] = useState("Any");
  const [filterReligion, setFilterReligion] = useState("Any");
  const [filterDiet, setFilterDiet] = useState("Any");

  // Preferences form state
  const [prefGender, setPrefGender] = useState(initialPreference?.gender || (profile.gender === "Male" ? "Female" : "Male"));
  const [minAge, setMinAge] = useState(initialPreference?.minAge ?? 24);
  const [maxAge, setMaxAge] = useState(initialPreference?.maxAge ?? 32);
  const [minHeight, setMinHeight] = useState(initialPreference?.minHeightCm ?? 150);
  const [maxHeight, setMaxHeight] = useState(initialPreference?.maxHeightCm ?? 195);
  const [minIncome, setMinIncome] = useState(initialPreference?.minIncomeLakhs ?? 0);
  const [prefReligions, setPrefReligions] = useState<string[]>(safeJsonArray(initialPreference?.religions));
  const [prefCommunities, setPrefCommunities] = useState<string[]>(safeJsonArray(initialPreference?.communities));
  const [prefCities, setPrefCities] = useState<string[]>(safeJsonArray(initialPreference?.cities));
  const [prefMaritalStatuses, setPrefMaritalStatuses] = useState<string[]>(safeJsonArray(initialPreference?.maritalStatuses));
  const [prefEducations, setPrefEducations] = useState<string[]>(safeJsonArray(initialPreference?.educations));
  const [prefDiets, setPrefDiets] = useState<string[]>(safeJsonArray(initialPreference?.diets));
  const [mustHaveReligion, setMustHaveReligion] = useState(Boolean(initialPreference?.mustHaveReligion));
  const [mustHaveLocation, setMustHaveLocation] = useState(Boolean(initialPreference?.mustHaveLocation));

  // Profile form state
  const [profileDraft, setProfileDraft] = useState({
    fullName: profile.fullName,
    managedByLabel: profile.managedByLabel,
    gender: profile.gender,
    dateOfBirth: profile.dateOfBirth,
    heightCm: profile.heightCm,
    maritalStatus: profile.maritalStatus,
    religion: profile.religion,
    community: profile.community,
    motherTongue: profile.motherTongue,
    city: profile.city,
    state: profile.state,
    country: profile.country || "India",
    education: profile.education,
    college: profile.college || "",
    profession: profile.profession,
    company: profile.company || "",
    annualIncomeLakhs: profile.annualIncomeLakhs,
    familyType: profile.familyType,
    familyValues: profile.familyValues,
    fatherOccupation: profile.fatherOccupation || "",
    motherOccupation: profile.motherOccupation || "",
    siblingsCount: profile.siblingsCount,
    diet: profile.diet,
    drinking: profile.drinking,
    smoking: profile.smoking,
    about: profile.about,
    hobbies: safeJsonArray(profile.hobbies).join(", "),
    contactPhone: profile.contactPhone || "",
    contactEmail: profile.contactEmail || "",
    profileStatus: profile.profileStatus,
  });
  const [visibleToBureaus, setVisibleToBureaus] = useState(profile.visibleToBureaus);
  const [blurPhotos, setBlurPhotos] = useState(profile.blurPhotos);
  const [hideContactInfo, setHideContactInfo] = useState(profile.hideContactInfo);

  function updateProfileDraft<K extends keyof typeof profileDraft>(
    key: K,
    value: (typeof profileDraft)[K]
  ) {
    setProfileDraft((current) => ({ ...current, [key]: value }));
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const loadCandidates = useCallback(async (page = 1, append = false) => {
    const requestId = ++candidateRequestId.current;
    setCandidateError(null);
    setLoadMoreError(null);
    if (append) {
      setLoadingMoreCandidates(true);
    } else {
      setLoadingCandidates(true);
      setLoadingMoreCandidates(false);
      setNextCandidatePage(null);
    }
    const params = new URLSearchParams();
    params.set("page", String(page));
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (filterCity !== "Any") params.set("city", filterCity);
    if (filterReligion !== "Any") params.set("religion", filterReligion);
    if (filterDiet !== "Any") params.set("diet", filterDiet);
    if (tab === "shortlist") params.set("scope", "shortlist");

    try {
      const res = await fetch(`/api/candidates?${params.toString()}`);
      if (!res.ok) throw new Error("Candidate request failed.");
      const data = await res.json();
      if (requestId !== candidateRequestId.current) return;
      const loadedCandidates = (data.candidates || []).filter(
        (candidate: EnrichedCandidate) =>
          tab !== "matches" || !passedCandidateIds.current.has(candidate.id)
      );
      hasLoadedCandidates.current = true;
      setCandidates((current) =>
        append ? [...current, ...loadedCandidates] : loadedCandidates
      );
      setNextCandidatePage(data.nextPage ?? null);
    } catch {
      if (requestId === candidateRequestId.current) {
        if (append) {
          setLoadMoreError("Couldn't load more matches. Please retry.");
        } else if (hasLoadedCandidates.current) {
          showToast("Couldn't refresh matches. Showing the previous results.");
        } else {
          setCandidates([]);
          setCandidateError("Couldn't load matches. Check your connection and retry.");
        }
      }
    } finally {
      if (requestId === candidateRequestId.current) {
        setLoadingCandidates(false);
        setLoadingMoreCandidates(false);
      }
    }
  }, [debouncedQ, filterCity, filterReligion, filterDiet, tab]);

  const loadInterests = useCallback(async () => {
    setLoadingInterests(true);
    try {
      const res = await fetch("/api/interests");
      if (!res.ok) throw new Error("Interest request failed.");
      const data = await res.json();
      setInterests(data.interests || []);
    } catch {
      showToast("Couldn't load interests. Please retry.");
    } finally {
      setLoadingInterests(false);
    }
  }, []);

  const loadMessages = useCallback(async (peerId?: string | null) => {
    const requestId = ++messagesRequestId.current;
    const target = peerId ?? activePeerId;
    const url = target ? `/api/messages?peerId=${encodeURIComponent(target)}` : "/api/messages";
    if (target) setMessages([]);
    setLoadingMessages(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Messages request failed.");
      const data = await res.json();
      if (requestId !== messagesRequestId.current) return;
      setThreads(data.threads || []);
      setMessages(data.messages || []);
      if (!target && data.threads?.length > 0) {
        setActivePeerId(data.threads[0].candidateId);
      }
    } catch {
      if (requestId === messagesRequestId.current) {
        showToast("Couldn't load messages. Please retry.");
      }
    } finally {
      if (requestId === messagesRequestId.current) {
        setLoadingMessages(false);
      }
    }
  }, [activePeerId]);

  useEffect(() => {
    if (!passedProfilesLoaded) return;
    if (tab === "matches" || tab === "shortlist") loadCandidates();
    if (tab === "interests") loadInterests();
    if (tab === "messages") loadMessages(activePeerId);
  }, [tab, loadCandidates, loadInterests, loadMessages, activePeerId, passedProfilesLoaded]);

  useEffect(() => {
    loadInterests();
  }, [loadInterests]);

  useEffect(() => {
    if (tab !== "messages" || !activePeerId || loadingMessages) {
      setChatConnectionIssue(false);
      return;
    }

    let cancelled = false;
    let polling = false;
    const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
    const pollMessages = async () => {
      if (polling || document.visibilityState !== "visible") return;
      polling = true;
      try {
        const params = new URLSearchParams({
          peerId: activePeerId,
          messagesOnly: "1",
        });
        if (lastMessageId) params.set("afterId", lastMessageId);
        const res = await fetch(
          `/api/messages?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Chat update failed.");
        const data = await res.json();
        if (cancelled) return;
        setChatConnectionIssue(false);
        const incoming: ChatMessage[] = data.messages || [];
        setMessages((current) => {
          const knownIds = new Set(current.map((message) => message.id));
          const newMessages = incoming.filter((message) => !knownIds.has(message.id));
          return newMessages.length > 0 ? [...current, ...newMessages] : current;
        });
        const latest = incoming[incoming.length - 1];
        if (latest) {
          setThreads((current) =>
            current.map((thread) =>
              thread.candidateId === activePeerId
                ? { ...thread, lastMessage: latest.body }
                : thread
            )
          );
        }
      } catch {
        if (!cancelled) setChatConnectionIssue(true);
      } finally {
        polling = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void pollMessages();
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [tab, activePeerId, loadingMessages, messages]);

  async function sendInterest(candidateId: string, name: string): Promise<boolean> {
    if (pendingAction) return false;
    setPendingAction(`interest:${candidateId}`);
    try {
      const res = await fetch("/api/interests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toCandidateId: candidateId }),
      });
      if (!res.ok) throw new Error("Interest request failed.");
      const data = await res.json();
      setCandidates((current) =>
        current.map((candidate) =>
          candidate.id === candidateId
            ? {
                ...candidate,
                interest: {
                  id: data.interest.id,
                  status: data.interest.status,
                  direction: "sent",
                },
              }
            : candidate
        )
      );
      showToast(`Interest sent to ${name}`);
      void loadInterests();
      return true;
    } catch {
      showToast("Couldn't send interest. Please try again.");
      return false;
    } finally {
      setPendingAction(null);
    }
  }

  async function respondInterest(id: string, status: "ACCEPTED" | "DECLINED" | "WITHDRAWN"): Promise<boolean> {
    if (pendingAction) return false;
    setPendingAction(`interest:${id}`);
    try {
      const res = await fetch("/api/interests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error("Interest response failed.");
      const data = await res.json();
      const candidateId =
        candidates.find((candidate) => candidate.interest?.id === id)?.id ??
        interests.find((interest) => interest.id === id)?.otherCandidate.id;
      const direction =
        candidates.find((candidate) => candidate.interest?.id === id)?.interest?.direction ??
        interests.find((interest) => interest.id === id)?.direction ??
        "sent";
      if (candidateId) {
        setCandidates((current) =>
          current.map((candidate) =>
            candidate.id === candidateId
              ? {
                  ...candidate,
                  interest: {
                    id: data.interest.id,
                    status: data.interest.status,
                    direction,
                  },
                }
              : candidate
          )
        );
      }
      setInterests((current) =>
        current.map((interest) =>
          interest.id === id ? { ...interest, status: data.interest.status } : interest
        )
      );
      showToast(`Interest ${status.toLowerCase()}`);
      void loadInterests();
      return true;
    } catch {
      showToast("Couldn't update this interest. Please try again.");
      return false;
    } finally {
      setPendingAction(null);
    }
  }

  function advanceSwipe(candidateId: string, passed = false) {
    if (passed) {
      passedCandidateIds.current.add(candidateId);
      try {
        window.localStorage.setItem(
          `sutra:passed-profiles:${profile.id}`,
          JSON.stringify(Array.from(passedCandidateIds.current))
        );
      } catch {
        showToast("This profile was skipped, but the skip couldn't be saved on this device.");
      }
    }
    setCandidates((current) => current.filter((candidate) => candidate.id !== candidateId));
    if (candidates.length <= 1 && nextCandidatePage) {
      void loadCandidates(nextCandidatePage, true);
    }
  }

  async function decideSwipe(direction: "left" | "right") {
    const candidate = candidates[0];
    if (!candidate || pendingAction) return;
    if (direction === "left") {
      advanceSwipe(candidate.id, true);
      return;
    }

    if (candidate.interest?.status === "PENDING" && candidate.interest.direction === "received") {
      if (await respondInterest(candidate.interest.id, "ACCEPTED")) advanceSwipe(candidate.id);
    } else if (!candidate.interest) {
      if (await sendInterest(candidate.id, candidate.fullName)) advanceSwipe(candidate.id);
    } else {
      advanceSwipe(candidate.id);
    }
  }

  useEffect(() => {
    if (tab !== "matches") return;
    function handleSwipeKeys(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, select, [contenteditable='true']")
      ) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        void decideSwipe("left");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        void decideSwipe("right");
      }
    }
    window.addEventListener("keydown", handleSwipeKeys);
    return () => window.removeEventListener("keydown", handleSwipeKeys);
  }, [tab, candidates, pendingAction]);

  async function toggleShortlist(candidateId: string) {
    if (pendingAction) return;
    setPendingAction(`shortlist:${candidateId}`);
    try {
      const res = await fetch("/api/shortlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetCandidateId: candidateId }),
      });
      if (!res.ok) throw new Error("Shortlist request failed.");
      const data = await res.json();
      showToast(data.shortlisted ? "Added to shortlist" : "Removed from shortlist");
      setCandidates((current) =>
        current.flatMap((candidate) => {
          if (candidate.id !== candidateId) return [candidate];
          if (tab === "shortlist" && !data.shortlisted) return [];
          return [{ ...candidate, shortlisted: data.shortlisted }];
        })
      );
      if (tab === "shortlist" && !data.shortlisted) {
        void loadCandidates();
      }
    } catch {
      showToast("Couldn't update your shortlist. Please try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (pendingAction || !activePeerId || !draftMsg.trim()) return;
    setPendingAction("message");
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toCandidateId: activePeerId, body: draftMsg.trim() }),
      });
      if (!res.ok) throw new Error("Message request failed.");
      const data = await res.json();
      setMessages((current) => [...current, data.message]);
      setThreads((current) =>
        current.map((thread) =>
          thread.candidateId === activePeerId
            ? { ...thread, lastMessage: data.message.body }
            : thread
        )
      );
      setDraftMsg("");
    } catch {
      showToast("Couldn't send your message. Please try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    if (pendingAction) return;
    setPendingAction("preferences");
    try {
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gender: prefGender,
          minAge: Number(minAge),
          maxAge: Number(maxAge),
          minHeightCm: Number(minHeight),
          maxHeightCm: Number(maxHeight),
          minIncomeLakhs: Number(minIncome),
          religions: prefReligions,
          communities: prefCommunities,
          cities: prefCities,
          maritalStatuses: prefMaritalStatuses,
          educations: prefEducations,
          diets: prefDiets,
          mustHaveReligion,
          mustHaveLocation,
        }),
      });
      if (!res.ok) throw new Error("Preference update failed.");
      showToast("Partner preferences saved — matches re-ranked!");
      setTab("matches");
    } catch {
      showToast("Couldn't save your preferences. Please try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (pendingAction) return;
    setPendingAction("profile");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...profileDraft,
          ...(profile.profileStatus === "SUSPENDED"
            ? { profileStatus: undefined }
            : {}),
          annualIncomeLakhs: Number(profileDraft.annualIncomeLakhs),
          hobbies: profileDraft.hobbies.split(",").map((hobby) => hobby.trim()).filter(Boolean),
          college: profileDraft.college || null,
          company: profileDraft.company || null,
          fatherOccupation: profileDraft.fatherOccupation || null,
          motherOccupation: profileDraft.motherOccupation || null,
          contactPhone: profileDraft.contactPhone || null,
          contactEmail: profileDraft.contactEmail || null,
          visibleToBureaus,
          blurPhotos,
          hideContactInfo,
        }),
      });
      if (!res.ok) throw new Error("Profile update failed.");
      const data = await res.json();
      setProfile((prev) => ({ ...prev, ...data.profile }));
      showToast("Profile & privacy settings saved");
    } catch {
      showToast("Couldn't save your profile. Please try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (pendingAction || !reportTarget || !reportReason.trim()) return;
    setPendingAction("report");
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportedCandidateId: reportTarget.id,
          reason: reportReason.trim(),
        }),
      });
      if (!res.ok) throw new Error("Report request failed.");
      showToast("Report submitted to Platform Admin");
      setReportTarget(null);
      setReportReason("");
    } catch {
      showToast("Couldn't submit your report. Please try again.");
    } finally {
      setPendingAction(null);
    }
  }

  function toggleChip(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  }

  const pendingReceivedCount = interests.filter(
    (i) => i.direction === "received" && i.status === "PENDING"
  ).length;
  const mutualCount = interests.filter((i) => i.status === "ACCEPTED").length;

  const navItems = [
    { key: "matches", label: "Matches", icon: Sparkles },
    { key: "shortlist", label: "Shortlist", icon: Bookmark },
    { key: "interests", label: "Interests", icon: Heart, badge: pendingReceivedCount },
    { key: "messages", label: "Messages", icon: MessageSquare, badge: mutualCount },
    { key: "preferences", label: "Preferences", icon: SlidersHorizontal },
    { key: "profile", label: "Profile & Privacy", icon: UserCog },
  ] as const;

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-stone-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Welcome Strip */}
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-4">
          <AvatarBadge name={profile.fullName} tone={profile.avatarTone} size="md" />
          <div>
            <h1 className="font-serif text-xl font-bold text-stone-900">
              Namaste, {profile.fullName.split(" ")[0]}
            </h1>
            <p className="text-xs text-stone-500">
              {profile.profession} • {profile.city} • Profile {profile.completionScore}% complete
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`rounded-full px-3 py-1 font-semibold ${
              visibleToBureaus
                ? "bg-emerald-50 text-emerald-700"
                : "bg-stone-100 text-stone-600"
            }`}
          >
            {visibleToBureaus ? "Visible to verified bureaus" : "Hidden from bureaus"}
          </span>
          <span className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700">
            {mutualCount} mutual match{mutualCount === 1 ? "" : "es"}
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold ${
                active
                  ? "bg-brand-600 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {"badge" in item && item.badge ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? "bg-white text-brand-700" : "bg-brand-100 text-brand-700"
                  }`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* MATCHES / SHORTLIST TAB */}
      {(tab === "matches" || tab === "shortlist") && (
        <div className="space-y-4">
          <div className="card grid gap-3 p-4 sm:grid-cols-4">
            <div className="relative sm:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
              <input
                className="input pl-9"
                placeholder="Search name, role, city..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select className="input" value={filterCity} onChange={(e) => setFilterCity(e.target.value)}>
              <option value="Any">All Cities</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select className="input" value={filterReligion} onChange={(e) => setFilterReligion(e.target.value)}>
              <option value="Any">All Religions</option>
              {RELIGIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select className="input" value={filterDiet} onChange={(e) => setFilterDiet(e.target.value)}>
              <option value="Any">Any Diet</option>
              {DIETS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {loadingCandidates && candidates.length === 0 ? (
            <div role="status" className="card flex items-center justify-center gap-2 p-12 text-sm text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading matches...
            </div>
          ) : candidateError ? (
            <div role="alert" className="card space-y-3 p-8 text-center text-sm text-rose-700">
              <p>{candidateError}</p>
              <button
                type="button"
                onClick={() => loadCandidates()}
                disabled={loadingCandidates}
                aria-busy={loadingCandidates}
                className="btn-secondary"
              >
                {loadingCandidates && <Loader2 className="h-4 w-4 animate-spin" />}
                {loadingCandidates ? "Retrying..." : "Retry"}
              </button>
            </div>
          ) : candidates.length === 0 ? (
            <div className="card p-12 text-center text-sm text-stone-500">
              {tab === "shortlist"
                ? "You haven't shortlisted any profiles yet."
                : nextCandidatePage
                  ? "You've seen this page of profiles. Load more to keep discovering."
                  : "No profiles match your current filters."}
            </div>
          ) : tab === "matches" ? (
            <div className="mx-auto w-full max-w-xl">
              <article
                className="card overflow-hidden shadow-lg"
                style={{
                  transform: `translateX(${swipeOffset}px) rotate(${swipeOffset / 24}deg)`,
                  touchAction: "pan-y",
                }}
                onPointerDown={(event) => {
                  if (event.button !== 0 || pendingAction) return;
                  swipeStartX.current = event.clientX;
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  if (swipeStartX.current !== null) {
                    setSwipeOffset(event.clientX - swipeStartX.current);
                  }
                }}
                onPointerUp={(event) => {
                  if (swipeStartX.current === null) return;
                  const distance = event.clientX - swipeStartX.current;
                  swipeStartX.current = null;
                  setSwipeOffset(0);
                  if (Math.abs(distance) < 100) return;
                  swipeTriggered.current = true;
                  void decideSwipe(distance < 0 ? "left" : "right");
                  window.setTimeout(() => {
                    swipeTriggered.current = false;
                  }, 0);
                }}
                onPointerCancel={() => {
                  swipeStartX.current = null;
                  setSwipeOffset(0);
                }}
                onClickCapture={(event) => {
                  if (swipeTriggered.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    swipeTriggered.current = false;
                  }
                }}
              >
                <PhotoGallery
                  photos={candidates[0].photos}
                  name={candidates[0].fullName}
                  tone={candidates[0].avatarTone}
                  locked={candidates[0].blurPhotos && candidates[0].interest?.status !== "ACCEPTED"}
                  className="aspect-[4/3] sm:aspect-[5/4]"
                />
                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="font-serif text-2xl font-bold text-stone-900">
                          {candidates[0].fullName}, {candidates[0].age}
                        </h2>
                        {candidates[0].verificationStatus === "VERIFIED" && (
                          <ShieldCheck className="h-5 w-5 text-emerald-600" />
                        )}
                      </div>
                      <p className="mt-1 text-sm text-stone-500">
                        {candidates[0].city} • {candidates[0].profileCode}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-bold text-brand-700">
                      {candidates[0].matchScore}% match
                    </span>
                  </div>

                  <div className="grid gap-2 text-sm text-stone-600 sm:grid-cols-2">
                    <p className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 shrink-0 text-stone-400" />
                      {candidates[0].profession}{candidates[0].company ? ` at ${candidates[0].company}` : ""}
                    </p>
                    <p className="flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 shrink-0 text-stone-400" />
                      {candidates[0].education}
                    </p>
                    <p className="flex items-center gap-2 sm:col-span-2">
                      <MapPin className="h-4 w-4 shrink-0 text-stone-400" />
                      {formatHeight(candidates[0].heightCm).split(" (")[0]} • {candidates[0].religion}, {candidates[0].community}
                    </p>
                  </div>

                  {candidates[0].matchReasons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {candidates[0].matchReasons.map((reason) => (
                        <span key={reason} className="rounded-full bg-stone-100 px-2.5 py-1 text-xs text-stone-600">
                          {reason}
                        </span>
                      ))}
                    </div>
                  )}
                  {candidates[0].about && (
                    <p className="line-clamp-3 text-sm leading-relaxed text-stone-600">
                      {candidates[0].about}
                    </p>
                  )}
                  {candidates[0].interest && (
                    <p className="text-xs font-medium text-stone-500">
                      {candidates[0].interest.status === "ACCEPTED"
                        ? "You are already a mutual match."
                        : candidates[0].interest.direction === "sent"
                          ? "You've already sent interest."
                          : "This person has already sent you interest."}
                    </p>
                  )}
                </div>
              </article>

              <div className="mt-5 flex items-center justify-center gap-5">
                <button
                  type="button"
                  onClick={() => void decideSwipe("left")}
                  disabled={pendingAction !== null}
                  aria-label="Pass on profile"
                  className="flex h-14 w-14 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow-sm transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  title="Pass"
                >
                  <X className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  onClick={() => setBiodataTarget(candidates[0])}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow-sm hover:bg-stone-50"
                  aria-label="View profile details"
                  title="View details"
                >
                  <FileText className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void decideSwipe("right")}
                  disabled={pendingAction !== null}
                  aria-label="Like profile and send interest"
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-md transition hover:bg-brand-700 disabled:opacity-50"
                  title="Like and send interest"
                >
                  {pendingAction?.startsWith("interest:") ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : (
                    <Heart className="h-7 w-7" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleShortlist(candidates[0].id)}
                  disabled={pendingAction !== null}
                  aria-label={candidates[0].shortlisted ? "Remove from shortlist" : "Add to shortlist"}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-sm ${
                    candidates[0].shortlisted
                      ? "border-brand-300 bg-brand-50 text-brand-700"
                      : "border-stone-200 bg-white text-stone-500 hover:bg-stone-50"
                  }`}
                  title="Shortlist"
                >
                  {pendingAction === `shortlist:${candidates[0].id}` ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Bookmark className="h-5 w-5" fill={candidates[0].shortlisted ? "currentColor" : "none"} />
                  )}
                </button>
              </div>
              <p className="mt-3 text-center text-xs text-stone-400">
                Swipe left to pass • Swipe right to like • Use ← and → keys
              </p>
            </div>
          ) : (
            <>
            {loadingCandidates && (
              <div role="status" className="flex items-center justify-center gap-2 text-xs text-stone-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Updating matches...
              </div>
            )}
            <div
              aria-busy={loadingCandidates}
              className={`grid gap-5 md:grid-cols-2 lg:grid-cols-3 transition-opacity ${
                loadingCandidates ? "opacity-60" : ""
              }`}
            >
              {candidates.map((c) => (
                <article key={c.id} className="card flex flex-col justify-between overflow-hidden p-5 transition hover:shadow-md">
                  <div>
                    <div className="-mx-5 -mt-5 mb-4">
                      <PhotoGallery
                        photos={c.photos}
                        name={c.fullName}
                        tone={c.avatarTone}
                        locked={c.blurPhotos && c.interest?.status !== "ACCEPTED"}
                        className="aspect-[4/3] rounded-t-2xl"
                      />
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-serif text-lg font-bold text-stone-900">{c.fullName}</h3>
                            {c.verificationStatus === "VERIFIED" && (
                              <ShieldCheck className="h-4 w-4 text-emerald-600" />
                            )}
                          </div>
                          <p className="text-xs text-stone-500">
                            {c.age} yrs • {formatHeight(c.heightCm).split(" (")[0]} • {c.profileCode}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
                        {c.matchScore}% match
                      </span>
                    </div>

                    <div className="mt-4 space-y-1.5 text-xs text-stone-600">
                      <p className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-stone-400" />
                        {c.profession}{c.company ? ` at ${c.company}` : ""} ({formatIncome(c.annualIncomeLakhs)})
                      </p>
                      <p className="flex items-center gap-1.5">
                        <GraduationCap className="h-3.5 w-3.5 text-stone-400" />
                        {c.education}{c.college ? ` • ${c.college}` : ""}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-stone-400" />
                        {c.city} • {c.religion}, {c.community} • {c.diet}
                      </p>
                      {c.managedByBureau && (
                        <p className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          <Building2 className="h-3 w-3" /> Managed by {c.managedByBureau.businessName}
                        </p>
                      )}
                    </div>

                    {c.matchReasons.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {c.matchReasons.map((r) => (
                          <span
                            key={r}
                            className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-stone-600">
                      {c.about}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                    {c.interest?.status === "ACCEPTED" ? (
                      <button
                        onClick={() => {
                          setActivePeerId(c.id);
                          setTab("messages");
                        }}
                        className="btn-primary flex-1 py-2 text-xs bg-emerald-600 hover:bg-emerald-700"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Message Match
                      </button>
                    ) : c.interest?.status === "PENDING" && c.interest.direction === "sent" ? (
                      <span className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                        Interest Sent
                      </span>
                    ) : c.interest?.status === "PENDING" && c.interest.direction === "received" ? (
                      <button
                        onClick={() => respondInterest(c.interest!.id, "ACCEPTED")}
                        disabled={pendingAction !== null}
                        aria-busy={pendingAction === `interest:${c.interest!.id}`}
                        className="btn-primary flex-1 py-2 text-xs"
                      >
                        {pendingAction === `interest:${c.interest!.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        {pendingAction === `interest:${c.interest!.id}` ? "Accepting..." : "Accept Interest"}
                      </button>
                    ) : (
                      <button
                        onClick={() => sendInterest(c.id, c.fullName)}
                        disabled={pendingAction !== null}
                        aria-busy={pendingAction === `interest:${c.id}`}
                        className="btn-primary flex-1 py-2 text-xs"
                      >
                        {pendingAction === `interest:${c.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Heart className="h-3.5 w-3.5" />
                        )}
                        {pendingAction === `interest:${c.id}` ? "Sending..." : "Send Interest"}
                      </button>
                    )}

                    <button
                      onClick={() => toggleShortlist(c.id)}
                      disabled={pendingAction !== null}
                      aria-busy={pendingAction === `shortlist:${c.id}`}
                      aria-label={pendingAction === `shortlist:${c.id}` ? "Updating shortlist" : "Shortlist"}
                      className={`rounded-xl border p-2 transition ${
                        c.shortlisted
                          ? "border-brand-300 bg-brand-50 text-brand-700"
                          : "border-stone-200 text-stone-500 hover:bg-stone-50"
                      }`}
                      title={pendingAction === `shortlist:${c.id}` ? "Updating shortlist..." : "Shortlist"}
                    >
                      {pendingAction === `shortlist:${c.id}` ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Bookmark className="h-4 w-4" fill={c.shortlisted ? "currentColor" : "none"} />
                      )}
                    </button>
                    <button
                      onClick={() => setBiodataTarget(c)}
                      className="rounded-xl border border-stone-200 p-2 text-stone-500 hover:bg-stone-50"
                      title="View Biodata"
                    >
                      <FileText className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setReportTarget(c)}
                      className="rounded-xl border border-stone-200 p-2 text-stone-400 hover:text-rose-600"
                      title="Report Profile"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
            </>
          )}
          {nextCandidatePage && !loadingCandidates && (
            <div className="space-y-2 text-center">
              {loadMoreError && <p role="alert" className="text-sm text-rose-700">{loadMoreError}</p>}
              <button
                type="button"
                onClick={() => loadCandidates(nextCandidatePage, true)}
                disabled={loadingMoreCandidates}
                aria-busy={loadingMoreCandidates}
                className="btn-secondary"
              >
                {loadingMoreCandidates && <Loader2 className="h-4 w-4 animate-spin" />}
                {loadingMoreCandidates ? "Loading more..." : "Load more matches"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* INTERESTS TAB */}
      {tab === "interests" && (
        <div className="grid gap-4 md:grid-cols-2">
          {loadingInterests && interests.length > 0 && (
            <div role="status" className="card col-span-2 flex items-center justify-center gap-2 p-3 text-xs text-stone-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Updating interests...
            </div>
          )}
          {loadingInterests && interests.length === 0 ? (
            <div role="status" className="card col-span-2 flex items-center justify-center gap-2 p-12 text-sm text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading your interests...
            </div>
          ) : interests.length === 0 ? (
            <div className="card col-span-2 p-12 text-center text-sm text-stone-500">
              No interests yet. Explore Matches to connect with people.
            </div>
          ) : (
            interests.map((item) => (
              <div key={item.id} className="card flex flex-col justify-between gap-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <PhotoGallery
                      photos={item.otherCandidate.photos}
                      name={item.otherCandidate.fullName}
                      tone={item.otherCandidate.avatarTone}
                      locked={item.otherCandidate.blurPhotos && item.status !== "ACCEPTED"}
                      className="h-20 w-20 shrink-0 rounded-2xl"
                    />
                    <div>
                      <h3 className="font-serif text-lg font-bold text-stone-900">
                        {item.otherCandidate.fullName}
                      </h3>
                      <p className="text-xs text-stone-500">
                        {item.otherCandidate.age} yrs • {item.otherCandidate.city} • {item.otherCandidate.profession}
                      </p>
                      <p className="text-xs text-stone-500">
                        {item.otherCandidate.religion}, {item.otherCandidate.community}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      item.status === "ACCEPTED"
                        ? "bg-emerald-50 text-emerald-700"
                        : item.status === "DECLINED"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {item.direction === "received" ? "Received" : "Sent"} • {item.status}
                  </span>
                </div>

                {item.initiatedByBureau && (
                  <p className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                    <Building2 className="h-3.5 w-3.5" /> Introduced by {item.initiatedByBureau}
                  </p>
                )}

                {item.note && (
                  <p className="rounded-xl bg-stone-50 p-3 text-xs italic text-stone-600">
                    &ldquo;{item.note}&rdquo;
                  </p>
                )}

                {item.status === "ACCEPTED" && item.otherCandidate.contactPhone && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                    <strong>Contact unlocked:</strong> {item.otherCandidate.contactPhone}
                    {item.otherCandidate.contactEmail ? ` • ${item.otherCandidate.contactEmail}` : ""}
                  </div>
                )}

                <div className="flex gap-2">
                  {item.direction === "received" && item.status === "PENDING" && (
                    <>
                      <button
                        onClick={() => respondInterest(item.id, "ACCEPTED")}
                        disabled={pendingAction !== null}
                        aria-busy={pendingAction === `interest:${item.id}`}
                        className="btn-primary flex-1 py-2 text-xs"
                      >
                        {pendingAction === `interest:${item.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        {pendingAction === `interest:${item.id}` ? "Accepting..." : "Accept"}
                      </button>
                      <button
                        onClick={() => respondInterest(item.id, "DECLINED")}
                        disabled={pendingAction !== null}
                        aria-busy={pendingAction === `interest:${item.id}`}
                        className="btn-secondary flex-1 py-2 text-xs"
                      >
                        {pendingAction === `interest:${item.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <X className="h-3.5 w-3.5" />
                        )}
                        {pendingAction === `interest:${item.id}` ? "Declining..." : "Decline"}
                      </button>
                    </>
                  )}
                  {item.direction === "sent" && item.status === "PENDING" && (
                    <button
                      onClick={() => respondInterest(item.id, "WITHDRAWN")}
                      disabled={pendingAction !== null}
                      aria-busy={pendingAction === `interest:${item.id}`}
                      className="btn-secondary py-2 text-xs"
                    >
                      {pendingAction === `interest:${item.id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {pendingAction === `interest:${item.id}` ? "Withdrawing..." : "Withdraw"}
                    </button>
                  )}
                  {item.status === "ACCEPTED" && (
                    <button
                      onClick={() => {
                        setActivePeerId(item.otherCandidate.id);
                        setTab("messages");
                      }}
                      className="btn-primary py-2 text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Open Chat
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MESSAGES TAB */}
      {tab === "messages" && (
        <div className="card grid min-h-[460px] overflow-hidden md:grid-cols-3">
          <aside className="border-b border-stone-200 md:border-b-0 md:border-r">
            <div className="border-b border-stone-100 px-4 py-3 text-xs font-bold uppercase tracking-wider text-stone-500">
              Mutual Matches ({threads.length})
            </div>
            {loadingMessages ? (
              <div role="status" className="flex items-center justify-center gap-2 p-5 text-xs text-stone-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading conversations...
              </div>
            ) : threads.length === 0 ? (
              <p className="p-5 text-xs text-stone-500">
                Accept an interest to unlock private messaging.
              </p>
            ) : (
              threads.map((t) => (
                <button
                  key={t.candidateId}
                  onClick={() => setActivePeerId(t.candidateId)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                    activePeerId === t.candidateId ? "bg-brand-50" : "hover:bg-stone-50"
                  }`}
                >
                  <AvatarBadge name={t.fullName} tone={t.avatarTone} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-stone-900">{t.fullName}</div>
                    <div className="truncate text-xs text-stone-500">{t.lastMessage}</div>
                  </div>
                </button>
              ))
            )}
          </aside>

          <section className="flex flex-col md:col-span-2">
            {activePeerId ? (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {chatConnectionIssue && (
                    <p role="status" className="flex items-center justify-center gap-2 rounded-xl bg-amber-50 p-2 text-center text-xs text-amber-800">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Reconnecting to chat...
                    </p>
                  )}
                  {loadingMessages ? (
                    <div role="status" className="flex items-center justify-center gap-2 py-8 text-xs text-stone-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading conversation...
                    </div>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-xs text-stone-400">
                      Say hello to start the conversation!
                    </p>
                  ) : (
                    messages.map((m) => {
                      const mine = m.fromCandidateId === profile.id;
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                              mine
                                ? "bg-brand-600 text-white"
                                : "bg-stone-100 text-stone-800"
                            }`}
                          >
                            {m.body}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                <form
                  onSubmit={handleSendMessage}
                  className="flex gap-2 border-t border-stone-200 p-4"
                >
                  <input
                    className="input flex-1"
                    placeholder="Write a respectful message..."
                    value={draftMsg}
                    onChange={(e) => setDraftMsg(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={pendingAction !== null || !draftMsg.trim()}
                    aria-busy={pendingAction === "message"}
                    className="btn-primary"
                  >
                    {pendingAction === "message" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {pendingAction === "message" ? "Sending..." : "Send"}
                  </button>
                </form>
              </>
            ) : (
              <div className="grid flex-1 place-items-center p-6 text-sm text-stone-400">
                Select a mutual match to view your conversation.
              </div>
            )}
          </section>
        </div>
      )}

      {/* PREFERENCES TAB */}
      {tab === "preferences" && (
        <form onSubmit={savePreferences} className="card space-y-5 p-6">
          <div>
            <h2 className="font-serif text-xl font-bold text-stone-900">Partner Preferences</h2>
            <p className="text-sm text-stone-500">
              Matches outside your selected age range are excluded. Other criteria help rank the remaining candidates by compatibility.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="label">Looking For</label>
              <select className="input" value={prefGender} onChange={(e) => setPrefGender(e.target.value)}>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Any">Any</option>
              </select>
            </div>
            <div>
              <label className="label">Min Age</label>
              <input type="number" className="input" value={minAge} onChange={(e) => setMinAge(Number(e.target.value))} min={18} max={70} />
            </div>
            <div>
              <label className="label">Max Age</label>
              <input type="number" className="input" value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))} min={18} max={75} />
            </div>
            <div>
              <label className="label">Min Height (cm)</label>
              <input type="number" className="input" value={minHeight} onChange={(e) => setMinHeight(Number(e.target.value))} min={120} max={220} />
            </div>
            <div>
              <label className="label">Max Height (cm)</label>
              <input type="number" className="input" value={maxHeight} onChange={(e) => setMaxHeight(Number(e.target.value))} min={120} max={220} />
            </div>
            <div>
              <label className="label">Min Income (LPA)</label>
              <input type="number" className="input" value={minIncome} onChange={(e) => setMinIncome(Number(e.target.value))} min={0} max={200} />
            </div>
          </div>

          <div>
            <label className="label">Preferred Religions</label>
            <div className="flex flex-wrap gap-2">
              {RELIGIONS.map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => toggleChip(prefReligions, r, setPrefReligions)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    prefReligions.includes(r)
                      ? "bg-brand-600 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <label className="mt-2 inline-flex items-center gap-2 text-xs text-stone-600">
              <input type="checkbox" checked={mustHaveReligion} onChange={(e) => setMustHaveReligion(e.target.checked)} />
              Treat religion as a must-have filter
            </label>
          </div>

          <div>
            <label className="label">Preferred Communities</label>
            <div className="flex flex-wrap gap-2">
              {COMMUNITIES.map((community) => (
                <button
                  type="button"
                  key={community}
                  aria-pressed={prefCommunities.includes(community)}
                  onClick={() => toggleChip(prefCommunities, community, setPrefCommunities)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    prefCommunities.includes(community)
                      ? "bg-brand-600 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {community}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Preferred Cities</label>
            <div className="flex flex-wrap gap-2">
              {CITIES.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => toggleChip(prefCities, c, setPrefCities)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    prefCities.includes(c)
                      ? "bg-brand-600 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="mt-2 inline-flex items-center gap-2 text-xs text-stone-600">
              <input type="checkbox" checked={mustHaveLocation} onChange={(e) => setMustHaveLocation(e.target.checked)} />
              Treat city as a must-have filter
            </label>
          </div>

          <div>
            <label className="label">Preferred Marital Statuses</label>
            <div className="flex flex-wrap gap-2">
              {MARITAL_STATUSES.map((status) => (
                <button
                  type="button"
                  key={status}
                  aria-pressed={prefMaritalStatuses.includes(status)}
                  onClick={() => toggleChip(prefMaritalStatuses, status, setPrefMaritalStatuses)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    prefMaritalStatuses.includes(status)
                      ? "bg-brand-600 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Preferred Education</label>
            <div className="flex flex-wrap gap-2">
              {EDUCATIONS.map((education) => (
                <button
                  type="button"
                  key={education}
                  aria-pressed={prefEducations.includes(education)}
                  onClick={() => toggleChip(prefEducations, education, setPrefEducations)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    prefEducations.includes(education)
                      ? "bg-brand-600 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {education}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Preferred Diet</label>
            <div className="flex flex-wrap gap-2">
              {DIETS.map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => toggleChip(prefDiets, d, setPrefDiets)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    prefDiets.includes(d)
                      ? "bg-brand-600 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={pendingAction !== null}
            aria-busy={pendingAction === "preferences"}
            className="btn-primary"
          >
            {pendingAction === "preferences" && <Loader2 className="h-4 w-4 animate-spin" />}
            {pendingAction === "preferences" ? "Saving preferences..." : "Save Preferences & Re-rank Matches"}
          </button>
        </form>
      )}

      {/* PROFILE & PRIVACY TAB */}
      {tab === "profile" && (
        <form onSubmit={saveProfile} className="grid gap-6 lg:grid-cols-3">
          <div className="card space-y-5 p-6 lg:col-span-2">
            <div>
              <h2 className="font-serif text-xl font-bold text-stone-900">Edit My Profile</h2>
              <p className="text-xs text-stone-500">Update the details shown to potential matches.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="label">Full Name
                <input className="input mt-1 normal-case tracking-normal" required minLength={2} maxLength={100} value={profileDraft.fullName} onChange={(e) => updateProfileDraft("fullName", e.target.value)} />
              </label>
              <label className="label">Profile Managed By
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.managedByLabel} onChange={(e) => updateProfileDraft("managedByLabel", e.target.value)}>
                  <option>Self</option><option>Parent</option><option>Sibling</option><option>Guardian</option>
                </select>
              </label>
              {profile.profileStatus === "SUSPENDED" ? (
                <p className="self-end rounded-lg bg-rose-50 p-3 text-xs text-rose-700">Profile visibility is restricted by an administrator.</p>
              ) : (
                <label className="label">Profile Visibility
                  <select className="input mt-1 normal-case tracking-normal" value={profileDraft.profileStatus} onChange={(e) => updateProfileDraft("profileStatus", e.target.value)}>
                    <option value="ACTIVE">Active</option><option value="HIDDEN">Hidden</option>
                  </select>
                </label>
              )}
              <label className="label">Gender
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.gender} onChange={(e) => updateProfileDraft("gender", e.target.value)}>
                  <option>Female</option><option>Male</option>
                </select>
              </label>
              <label className="label">Date of Birth
                <input className="input mt-1 normal-case tracking-normal" type="date" required value={profileDraft.dateOfBirth} onChange={(e) => updateProfileDraft("dateOfBirth", e.target.value)} />
              </label>
              <label className="label">Height (cm)
                <input className="input mt-1 normal-case tracking-normal" type="number" min={120} max={220} value={profileDraft.heightCm} onChange={(e) => updateProfileDraft("heightCm", Number(e.target.value))} />
              </label>
              <label className="label">Marital Status
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.maritalStatus} onChange={(e) => updateProfileDraft("maritalStatus", e.target.value)}>
                  {MARITAL_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label className="label">Religion
                <input className="input mt-1 normal-case tracking-normal" required maxLength={80} value={profileDraft.religion} onChange={(e) => updateProfileDraft("religion", e.target.value)} />
              </label>
              <label className="label">Community
                <input className="input mt-1 normal-case tracking-normal" required maxLength={100} value={profileDraft.community} onChange={(e) => updateProfileDraft("community", e.target.value)} />
              </label>
              <label className="label">Mother Tongue
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.motherTongue} onChange={(e) => updateProfileDraft("motherTongue", e.target.value)}>
                  {MOTHER_TONGUES.map((tongue) => <option key={tongue}>{tongue}</option>)}
                </select>
              </label>
              <label className="label">City
                <input className="input mt-1 normal-case tracking-normal" required value={profileDraft.city} onChange={(e) => updateProfileDraft("city", e.target.value)} />
              </label>
              <label className="label">State
                <input className="input mt-1 normal-case tracking-normal" required value={profileDraft.state} onChange={(e) => updateProfileDraft("state", e.target.value)} />
              </label>
              <label className="label">Country
                <input className="input mt-1 normal-case tracking-normal" required value={profileDraft.country} onChange={(e) => updateProfileDraft("country", e.target.value)} />
              </label>
              <label className="label">Education
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.education} onChange={(e) => updateProfileDraft("education", e.target.value)}>
                  {EDUCATIONS.map((education) => <option key={education}>{education}</option>)}
                </select>
              </label>
              <label className="label">College / Institution
                <input className="input mt-1 normal-case tracking-normal" value={profileDraft.college} onChange={(e) => updateProfileDraft("college", e.target.value)} />
              </label>
              <label className="label">Profession
                <input className="input mt-1 normal-case tracking-normal" required value={profileDraft.profession} onChange={(e) => updateProfileDraft("profession", e.target.value)} />
              </label>
              <label className="label">Company
                <input className="input mt-1 normal-case tracking-normal" value={profileDraft.company} onChange={(e) => updateProfileDraft("company", e.target.value)} />
              </label>
              <label className="label">Annual Income (LPA)
                <input className="input mt-1 normal-case tracking-normal" type="number" min={0} max={500} value={profileDraft.annualIncomeLakhs} onChange={(e) => updateProfileDraft("annualIncomeLakhs", Number(e.target.value))} />
              </label>
              <label className="label">Family Type
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.familyType} onChange={(e) => updateProfileDraft("familyType", e.target.value)}>
                  <option>Nuclear</option><option>Joint</option>
                </select>
              </label>
              <label className="label">Family Values
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.familyValues} onChange={(e) => updateProfileDraft("familyValues", e.target.value)}>
                  <option>Traditional</option><option>Moderate</option><option>Liberal</option>
                </select>
              </label>
              <label className="label">Father&apos;s Occupation
                <input className="input mt-1 normal-case tracking-normal" value={profileDraft.fatherOccupation} onChange={(e) => updateProfileDraft("fatherOccupation", e.target.value)} />
              </label>
              <label className="label">Mother&apos;s Occupation
                <input className="input mt-1 normal-case tracking-normal" value={profileDraft.motherOccupation} onChange={(e) => updateProfileDraft("motherOccupation", e.target.value)} />
              </label>
              <label className="label">Number of Siblings
                <input className="input mt-1 normal-case tracking-normal" type="number" min={0} max={15} value={profileDraft.siblingsCount} onChange={(e) => updateProfileDraft("siblingsCount", Number(e.target.value))} />
              </label>
              <label className="label">Diet
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.diet} onChange={(e) => updateProfileDraft("diet", e.target.value)}>
                  {DIETS.map((diet) => <option key={diet}>{diet}</option>)}
                </select>
              </label>
              <label className="label">Drinking
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.drinking} onChange={(e) => updateProfileDraft("drinking", e.target.value)}>
                  <option>No</option><option>Occasionally</option><option>Yes</option>
                </select>
              </label>
              <label className="label">Smoking
                <select className="input mt-1 normal-case tracking-normal" value={profileDraft.smoking} onChange={(e) => updateProfileDraft("smoking", e.target.value)}>
                  <option>No</option><option>Occasionally</option><option>Yes</option>
                </select>
              </label>
              <label className="label">Contact Phone
                <input className="input mt-1 normal-case tracking-normal" type="tel" value={profileDraft.contactPhone} onChange={(e) => updateProfileDraft("contactPhone", e.target.value)} />
              </label>
              <label className="label">Contact Email
                <input className="input mt-1 normal-case tracking-normal" type="email" value={profileDraft.contactEmail} onChange={(e) => updateProfileDraft("contactEmail", e.target.value)} />
              </label>
              <label className="label sm:col-span-2">Hobbies (comma-separated)
                <input className="input mt-1 normal-case tracking-normal" value={profileDraft.hobbies} onChange={(e) => updateProfileDraft("hobbies", e.target.value)} />
              </label>
            </div>
            <label className="label">About Me
              <textarea rows={4} maxLength={1500} className="input mt-1 normal-case tracking-normal" value={profileDraft.about} onChange={(e) => updateProfileDraft("about", e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={pendingAction !== null}
                aria-busy={pendingAction === "profile"}
                className="btn-primary"
              >
                {pendingAction === "profile" && <Loader2 className="h-4 w-4 animate-spin" />}
                {pendingAction === "profile" ? "Saving profile..." : "Save Profile & Privacy"}
              </button>
              <button
                type="button"
                onClick={() => setBiodataTarget({ ...profile, contactUnlocked: true })}
                className="btn-secondary"
              >
                <FileText className="h-4 w-4" /> Preview My Biodata PDF
              </button>
            </div>
          </div>

          <div className="lg:col-span-3">
            <ProfilePhotosManager name={profile.fullName} tone={profile.avatarTone} />
          </div>

          <div className="card space-y-4 p-6">
            <h2 className="font-serif text-xl font-bold text-stone-900">Privacy &amp; Consent</h2>
            <p className="text-xs text-stone-500">
              Control exactly who can discover your profile and view sensitive contact details.
            </p>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-stone-200 p-3.5">
              <div>
                <div className="text-sm font-semibold text-stone-900">
                  Visible to Marriage Bureaus
                </div>
                <div className="text-xs text-stone-500">
                  Let admin-verified bureaus include you in family searches &amp; introductions.
                </div>
              </div>
              <input
                type="checkbox"
                checked={visibleToBureaus}
                onChange={(e) => setVisibleToBureaus(e.target.checked)}
                className="mt-1 h-4 w-4 accent-brand-600"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-stone-200 p-3.5">
              <div>
                <div className="text-sm font-semibold text-stone-900">Blur Photos</div>
                <div className="text-xs text-stone-500">
                  Other members see a blurred preview until an interest is accepted.
                </div>
              </div>
              <input
                type="checkbox"
                checked={blurPhotos}
                onChange={(e) => setBlurPhotos(e.target.checked)}
                className="mt-1 h-4 w-4 accent-brand-600"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-stone-200 p-3.5">
              <div>
                <div className="text-sm font-semibold text-stone-900">Hide Contact Info</div>
                <div className="text-xs text-stone-500">
                  Mask phone &amp; email until mutual acceptance.
                </div>
              </div>
              <input
                type="checkbox"
                checked={hideContactInfo}
                onChange={(e) => setHideContactInfo(e.target.checked)}
                className="mt-1 h-4 w-4 accent-brand-600"
              />
            </label>
          </div>
        </form>
      )}

      {/* BIODATA MODAL */}
      {biodataTarget && (
        <BiodataModal candidate={biodataTarget} onClose={() => setBiodataTarget(null)} />
      )}

      {/* REPORT MODAL */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
          <form onSubmit={submitReport} className="card w-full max-w-md space-y-4 p-6">
            <h3 className="font-serif text-lg font-bold text-stone-900">
              Report {reportTarget.fullName}
            </h3>
            <p className="text-xs text-stone-500">
              Reports go directly to the Platform Admin moderation queue.
            </p>
            <textarea
              rows={3}
              required
              className="input"
              placeholder="Describe the concern..."
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportTarget(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                type="submit"
                disabled={pendingAction !== null}
                aria-busy={pendingAction === "report"}
                className="btn-primary"
              >
                {pendingAction === "report" && <Loader2 className="h-4 w-4 animate-spin" />}
                {pendingAction === "report" ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// Re-export check so unused import warning doesn't trigger
export { MARITAL_STATUSES };
