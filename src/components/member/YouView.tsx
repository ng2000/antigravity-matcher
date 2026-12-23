"use client";

import Link from "next/link";
import { ChevronRight, Eye, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { calcAge, formatHeight, formatIncome, safeJsonArray } from "@/lib/matching";
import { AccountSettings } from "../AccountSettings";
import { PageTitle } from "../AppShell";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Segmented, Sheet, Switch, useToast, FormError } from "../ui";
import { profileDraft, SECTIONS, SectionFields, sectionPayload, type SectionKey } from "./ProfileFields";
import { Facts, ProfileSheet } from "./ProfileSheet";
import type { MyProfile } from "./types";

function EditSheet({ section, profile, onSaved, onClose }: { section: SectionKey; profile: MyProfile; onSaved: (p: MyProfile) => void; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => profileDraft(profile));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { profile: saved } = await request<{ profile: MyProfile }>("/api/profile", { method: "PATCH", json: sectionPayload(section, draft) });
      onSaved(saved);
      toast("Saved.");
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <Sheet title={SECTIONS[section].title} onClose={onClose} footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="edit-section" busy={busy}>Save</Button></div>}>
      <form id="edit-section" onSubmit={save} className="space-y-4 p-5">
        {section === "basics" && profile.verificationStatus === "VERIFIED" && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Changing the name, date of birth or bride/groom choice sends your profile for review again.</p>}
        <SectionFields section={section} draft={draft} set={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
        <FormError message={error} />
      </form>
    </Sheet>
  );
}

function BlockedList() {
  const toast = useToast();
  const [blocked, setBlocked] = useState<{ id: string; fullName: string; profileCode: string }[]>([]);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    request<{ blocked: typeof blocked }>("/api/blocks").then((d) => setBlocked(d.blocked)).catch(() => {});
  }, []);
  if (blocked.length === 0) return null;
  return (
    <section className="card p-5">
      <h2 className="text-lg font-semibold">Blocked people</h2>
      <ul className="mt-2 divide-y divide-stone-200">
        {blocked.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
            <span>{b.fullName} <span className="text-sm text-stone-500">{b.profileCode}</span></span>
            <Button variant="secondary" busy={busy === b.id} onClick={async () => {
              setBusy(b.id);
              try {
                await request(`/api/blocks?candidateId=${b.id}`, { method: "DELETE" });
                setBlocked((list) => list.filter((x) => x.id !== b.id));
                toast(`${b.fullName} is unblocked.`);
              } catch (err) {
                toast(messageOf(err));
              } finally {
                setBusy("");
              }
            }}>Unblock</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function YouView({ profile, email, onProfile, onPreferences }: { profile: MyProfile; email: string; onProfile: (p: MyProfile) => void; onPreferences: () => void }) {
  const toast = useToast();
  const [tab, setTab] = useState<"profile" | "settings">("profile");
  const [editing, setEditing] = useState<SectionKey | null>(null);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof loadPreview>> | null>(null);
  const [saving, setSaving] = useState("");
  const hobbies = safeJsonArray(profile.hobbies);

  async function loadPreview() {
    const { photos } = await request<{ photos: { id: string; sortOrder: number }[] }>("/api/profile/photos");
    return { ...profile, photos, age: calcAge(profile.dateOfBirth), matchScore: 0, criteria: [], shortlisted: false, interest: null, contactUnlocked: false };
  }

  async function toggle(change: Partial<MyProfile>) {
    const key = Object.keys(change)[0];
    setSaving(key);
    try {
      const { profile: saved } = await request<{ profile: MyProfile }>("/api/profile", { method: "PATCH", json: change });
      onProfile(saved);
    } catch (err) {
      toast(messageOf(err));
    } finally {
      setSaving("");
    }
  }

  const rows: Record<SectionKey, [string, React.ReactNode][]> = {
    basics: [["Name", profile.fullName], ["Age", `${calcAge(profile.dateOfBirth)} years`], ["Height", formatHeight(profile.heightCm)], ["Marital status", profile.maritalStatus], ["Created by", profile.managedByLabel]],
    roots: [["Religion", profile.religion], ["Community", profile.community], ["Mother tongue", profile.motherTongue], ["Lives in", [profile.city, profile.state, profile.country].filter(Boolean).join(", ")]],
    career: [["Education", profile.education], ["College", profile.college], ["Profession", profile.profession], ["Company", profile.company], ["Income", formatIncome(profile.annualIncomeLakhs)]],
    family: [["Family", `${profile.familyType}, ${profile.familyValues.toLowerCase()} values`], ["Father", profile.fatherOccupation], ["Mother", profile.motherOccupation], ["Siblings", profile.siblingsCount === 0 ? "None" : String(profile.siblingsCount)]],
    about: [["Interests", hobbies.join(", ")], ["Diet", profile.diet], ["Drinking", profile.drinking], ["Smoking", profile.smoking]],
    horoscope: [["Birth time", profile.birthTime || "Not added"], ["Birth place", profile.birthPlace], ["Rashi", profile.rashi], ["Nakshatra", profile.nakshatra], ["Manglik", profile.manglik], ["Gotra", profile.gotra], ["Shown to others", profile.shareHoroscope ? "Yes" : "No, private"]],
    contact: [["Phone", profile.contactPhone || "Not added"], ["Email", profile.contactEmail || "Not added"]],
  };
  const missing = ([[!profile.college, "college"], [!profile.company, "company"], [!profile.fatherOccupation, "father's occupation"], [!profile.motherOccupation, "mother's occupation"], [hobbies.length === 0, "interests"], [!profile.contactPhone, "phone number"]] as [boolean, string][]).filter(([m]) => m).map(([, label]) => label);
  const review = { VERIFIED: "Reviewed by Sutra", PENDING: "Waiting for review", FLAGGED: "Under review" }[profile.verificationStatus] ?? "";

  return (
    <>
      <PageTitle title="You" action={<Button variant="secondary" onClick={async () => { try { setPreview(await loadPreview()); } catch (err) { toast(messageOf(err)); } }}><Eye className="h-4 w-4" aria-hidden="true" /> See what others see</Button>}>{profile.profileCode} · {review}</PageTitle>
      <div className="mb-5 max-w-sm">
        <Segmented label="Section" value={tab} onChange={setTab} options={[{ value: "profile", label: "Profile" }, { value: "settings", label: "Settings" }]} />
      </div>

      {tab === "profile" ? (
        <div className="space-y-4">
          {missing.length > 0 && (
            <div className="card p-5">
              <div className="flex items-baseline justify-between"><h2 className="font-semibold">Profile strength</h2><span className="font-semibold">{profile.completionScore}%</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200"><div className="h-full rounded-full bg-marigold" style={{ width: `${profile.completionScore}%` }} /></div>
              <p className="mt-2 text-sm text-stone-600">Still to add: {missing.join(", ")}.</p>
            </div>
          )}
          <button type="button" onClick={onPreferences} className="card flex w-full items-center justify-between p-5 text-left hover:shadow-lift">
            <span><span className="block font-semibold">Partner preferences</span><span className="text-sm text-stone-600">Age, community, city and what matters to you</span></span>
            <ChevronRight className="h-5 w-5 text-stone-500" aria-hidden="true" />
          </button>
          <ProfilePhotosManager name={profile.fullName} tone={profile.avatarTone} />
          <div className="grid gap-4 lg:grid-cols-2">
            {(Object.keys(SECTIONS) as SectionKey[]).map((key) => (
              <section key={key} className={`card p-5 ${key === "about" ? "lg:order-first lg:col-span-2" : ""}`}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg font-semibold">{SECTIONS[key].title}</h2>
                  <Button variant="quiet" className="-mr-2" aria-label={`Edit ${SECTIONS[key].title.toLowerCase()}`} onClick={() => setEditing(key)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>
                </div>
                {key === "about" && <p className="mb-4 whitespace-pre-line leading-relaxed text-stone-700">{profile.about}</p>}
                <Facts rows={rows[key]} />
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-w-2xl space-y-4">
          <section className="card divide-y divide-stone-200 px-5 py-2">
            <h2 className="py-3 text-lg font-semibold">Privacy</h2>
            <Switch label="Show my profile" disabled={profile.profileStatus === "SUSPENDED" || saving !== ""} description={profile.profileStatus === "SUSPENDED" ? "An administrator has restricted your profile. Contact support." : "Turn off to take a break. Existing matches lose sight of you until you're back."} checked={profile.profileStatus === "ACTIVE"} onChange={(on) => toggle({ profileStatus: on ? "ACTIVE" : "HIDDEN" })} />
            <Switch label="Blur my photos until we match" disabled={saving !== ""} description="People see a soft preview until you accept each other." checked={profile.blurPhotos} onChange={(blurPhotos) => toggle({ blurPhotos })} />
            <Switch label="Hide my contact details until we match" disabled={saving !== ""} description="Turn off only if you want every member to see your phone and email." checked={profile.hideContactInfo} onChange={(hideContactInfo) => toggle({ hideContactInfo })} />
            <Switch label="Let verified marriage bureaus find me" disabled={saving !== ""} description="Approved bureaus can suggest introductions. You decide on each one." checked={profile.visibleToBureaus} onChange={(visibleToBureaus) => toggle({ visibleToBureaus })} />
          </section>
          <BlockedList />
          <AccountSettings email={email} role="USER" />
          <p className="flex flex-wrap gap-x-5 gap-y-2 px-1 text-sm"><Link className="link" href="/safety">Safety advice</Link><Link className="link" href="/privacy">Privacy policy</Link><Link className="link" href="/terms">Terms of use</Link></p>
        </div>
      )}
      {editing && <EditSheet section={editing} profile={profile} onSaved={onProfile} onClose={() => setEditing(null)} />}
      {preview && <ProfileSheet c={preview} preview onClose={() => setPreview(null)} />}
    </>
  );
}
