"use client";

import Link from "next/link";
import { ChevronRight, Eye, FileText, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { birthTimeLabel, isBirthStatus } from "@/lib/birth";
import { messageOf, request, RequestError } from "@/lib/client";
import { calcAge, safeJsonArray } from "@/lib/matching";
import { formatPhone } from "@/lib/phone";
import { factRows, NOT_ADDED, pickFacts, withoutUnconfirmedDefaults } from "@/lib/profile-tiers";
import { voice } from "@/lib/voice";
import { AccountSettings } from "../AccountSettings";
import { BiodataModal, type BiodataCandidate } from "../BiodataModal";
import type { PhotoReference } from "../PhotoGallery";
import { PageTitle } from "../AppShell";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Segmented, Sheet, SheetCancel, Switch, useToast, FormError, type SheetHandle } from "../ui";
import { BirthDetails, focusFirstError, horoscopeRows, type BirthBar } from "./BirthDetails";
import { draftPayload, profileDraft, requiredFor, SECTION_KEYS, SECTIONS, SectionFields, sectionTitle, validateDraft, type Errors, type SectionKey } from "./ProfileFields";
import { ProfilePreview } from "./ProfilePreview";
import { Facts } from "./ProfileSheet";
import type { MyProfile } from "./types";

/** Sections whose changes are the ones a reviewer vouched for. */
const REVIEWED_SECTIONS: SectionKey[] = ["basics", "background", "work", "about"];
const REVIEW_NOTICE = "Changing your photos or main details sends your profile for review again. It stays visible meanwhile.";

function EditSheet({ section, profile, onSaved, onClose }: { section: SectionKey; profile: MyProfile; onSaved: (p: Partial<MyProfile>) => void; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => profileDraft(profile));
  const [initial] = useState(draft);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ message: string; field?: string }>({ message: "" });
  const form = useRef<HTMLFormElement>(null);
  const keys = SECTIONS[section].keys;
  const check = validateDraft(keys, draft, requiredFor(keys, draft, initial));
  const underField = refused.field && (keys as string[]).includes(refused.field) ? { [refused.field]: refused.message } : {};
  const errors: Errors = tried ? { ...underField, ...check } : {};

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setRefused({ message: "" });
    if (Object.keys(check).length > 0) return focusFirstError(form.current);
    setBusy(true);
    try {
      const { profile: saved, horoscope } = await request<{ profile: MyProfile; horoscope: MyProfile["horoscope"] }>("/api/profile", { method: "PATCH", json: draftPayload(keys, draft) });
      onSaved({ ...saved, horoscope, ...(draft.accountName.trim() ? { accountName: draft.accountName.trim() } : {}) });
      toast("Saved.");
      onClose();
    } catch (err) {
      setRefused({ message: messageOf(err), field: err instanceof RequestError ? err.field : undefined });
      setBusy(false);
      focusFirstError(form.current);
    }
  }
  return (
    <Sheet title={sectionTitle(section, voice(draft))} onClose={onClose} dirty={JSON.stringify(draft) !== JSON.stringify(initial)} footer={<div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="edit-section" busy={busy}>Save</Button></div>}>
      <form id="edit-section" ref={form} noValidate onSubmit={save} className="space-y-4 p-5">
        {REVIEWED_SECTIONS.includes(section) && profile.verificationStatus === "VERIFIED" && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{REVIEW_NOTICE}</p>}
        <SectionFields section={section} draft={draft} set={(patch) => { setRefused({ message: "" }); setDraft((d) => ({ ...d, ...patch })); }} errors={errors} birthPlace={profile.birthPlace} />
        <FormError message={Object.keys(underField).length ? "" : refused.message} />
      </form>
    </Sheet>
  );
}

/** The birth details card's sheet: it opens on the result and stays open on a new one. */
function BirthSheet({ profile, onSaved, onClose }: { profile: MyProfile; onSaved: (p: Partial<MyProfile>) => void; onClose: () => void }) {
  const toast = useToast();
  const [bar, setBar] = useState<BirthBar | null>(null);
  const [dirty, setDirty] = useState(false);
  const sheet = useRef<SheetHandle>(null);
  const done = () => sheet.current?.close();
  const back = <SheetCancel>Back</SheetCancel>;
  const footer =
    bar?.kind === "share" ? (
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" busy={bar.busy === "keep"} disabled={bar.busy !== ""} onClick={bar.keep}>Keep it private</Button>
        <Button variant="secondary" busy={bar.busy === "share"} disabled={bar.busy !== ""} onClick={bar.share}>Share it</Button>
      </div>
    ) : (
      <div className="flex justify-end gap-2">
        {bar?.kind !== "continue" && back}
        {bar?.kind === "save" && <Button busy={bar.busy} onClick={bar.run}>{bar.label}</Button>}
        {bar?.kind === "continue" && <Button onClick={bar.run}>Done</Button>}
      </div>
    );
  return (
    <Sheet ref={sheet} title={SECTIONS.birth.title} onClose={onClose} dirty={dirty} footer={footer}>
      <div className="p-5">
        <BirthDetails mode="save" profile={profile} onSaved={({ profile: saved, horoscope }) => { onSaved({ ...saved, horoscope }); toast("Saved."); setDirty(false); }} onBar={setBar} onNext={done} onDirty={setDirty} />
      </div>
    </Sheet>
  );
}

/** The card's rows: what was worked out, what it was worked out from, and why anything is missing. */
function horoscopeCard(profile: MyProfile): [string, React.ReactNode][] {
  const h = profile.horoscope;
  const result = h ? horoscopeRows(h) : null;
  return [
    ["Birth time", birthTimeLabel(profile.birthTimeStatus, profile.birthTime, profile.birthTimeBand) || NOT_ADDED],
    ["Place of birth", profile.birthPlace || NOT_ADDED],
    ...(result?.lost ? [["Horoscope", result.lost] as [string, React.ReactNode]] : result?.rows ?? []),
    ["Gotra", profile.gotra],
    ["Shown to others", profile.shareHoroscope ? "Yes" : "No, private"],
  ];
}

/**
 * The member's own biodata. It is made to be handed to other families, so it states nothing the
 * member did not choose: no default from the old sign-up, and no horoscope value that may have
 * been typed before the birth question was answered.
 */
function ownBiodata(profile: MyProfile, photos: PhotoReference[]): BiodataCandidate {
  const stated = withoutUnconfirmedDefaults({
    ...profile,
    userId: profile.userId ?? null,
    detailsConfirmedAt: profile.detailsConfirmedAt ?? null,
  });
  return {
    ...stated,
    ...(profile.birthTimeStatus ? {} : { rashi: null, nakshatra: null, manglik: null }),
    age: calcAge(profile.dateOfBirth),
    photos,
    contactUnlocked: true,
  };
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
                toast.error(messageOf(err));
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
  const [preview, setPreview] = useState(false);
  const [biodata, setBiodata] = useState<BiodataCandidate | null>(null);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState("");
  const hobbies = safeJsonArray(profile.hobbies);

  async function openBiodata() {
    setOpening(true);
    try {
      const { photos } = await request<{ photos: PhotoReference[] }>("/api/profile/photos");
      setBiodata(ownBiodata(profile, photos));
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setOpening(false);
    }
  }

  async function toggle(change: Partial<MyProfile>) {
    const key = Object.keys(change)[0];
    setSaving(key);
    try {
      const { profile: saved } = await request<{ profile: MyProfile }>("/api/profile", { method: "PATCH", json: change });
      onProfile(saved);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setSaving("");
    }
  }

  // The member's own page: a fact that has not been answered reads "Not added", never a made-up value.
  const facts = factRows(profile, { own: true });
  const pick = (...keys: string[]) => pickFacts(facts, keys).map((row): [string, React.ReactNode] => [row.label, row.value]);
  const rows: Record<SectionKey, [string, React.ReactNode][]> = {
    basics: [["Name", profile.fullName], ["Age", `${calcAge(profile.dateOfBirth)} years`], ...pick("heightCm", "maritalStatus", "children"), ["Created by", profile.managedByLabel]],
    birth: horoscopeCard(profile),
    background: pick("religion", "community", "motherTongue"),
    work: pick("livesIn", "education", "college", "profession", "company", "annualIncomeLakhs"),
    about: [["Interests", hobbies.join(", ")]],
    family: pick("familyType", "familyValues", "fatherOccupation", "motherOccupation", "siblingsCount"),
    lifestyle: pick("diet", "drinking", "smoking"),
    contact: [["Phone", formatPhone(profile.contactPhone) || NOT_ADDED], ["Email", profile.contactEmail || NOT_ADDED]],
  };
  const missing = ([[!profile.college, "college"], [!profile.company, "company"], [!profile.fatherOccupation, "father's occupation"], [!profile.motherOccupation, "mother's occupation"], [hobbies.length === 0, "interests"], [!profile.contactPhone, "phone number"]] as [boolean, string][]).filter(([m]) => m).map(([, label]) => label);
  const review = { VERIFIED: "Reviewed by Sutra", PENDING: "Waiting for review", FLAGGED: "Under review" }[profile.verificationStatus] ?? "";

  return (
    <>
      <PageTitle
        title="You"
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setPreview(true)}><Eye className="h-4 w-4" aria-hidden="true" /> See what others see</Button>
            <Button variant="secondary" busy={opening} onClick={openBiodata}>{!opening && <FileText className="h-4 w-4" aria-hidden="true" />} Biodata</Button>
          </div>
        }
      >
        {profile.profileCode} · {review}
      </PageTitle>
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
            {SECTION_KEYS.map((key) => {
              const title = sectionTitle(key, voice(profile));
              // Nothing to show until the question is answered with something other than "no horoscopes".
              const unasked = key === "birth" && (!isBirthStatus(profile.birthTimeStatus) || profile.birthTimeStatus === "NOT_USED");
              return (
                <section key={key} className={`card p-5 ${key === "about" ? "lg:order-first lg:col-span-2" : ""}`}>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    {!unasked && <Button variant="quiet" className="-mr-2" aria-label={`Edit ${title.toLowerCase()}`} onClick={() => setEditing(key)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>}
                  </div>
                  {key === "about" && profile.about.trim() && <p className="mb-4 whitespace-pre-line leading-relaxed text-stone-700">{profile.about}</p>}
                  {unasked ? <Button variant="quiet" className="-ml-4" onClick={() => setEditing(key)}>Add birth details</Button> : <Facts rows={rows[key]} />}
                </section>
              );
            })}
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
          <AccountSettings email={email} role="USER" onEmailChanged={({ contactEmail }) => onProfile({ ...profile, contactEmail })} />
          <p className="flex flex-wrap gap-x-5 gap-y-2 px-1 text-sm"><Link className="link" href="/safety">Safety advice</Link><Link className="link" href="/privacy">Privacy policy</Link><Link className="link" href="/terms">Terms of use</Link></p>
        </div>
      )}
      {editing === "birth" && <BirthSheet profile={profile} onSaved={(next) => onProfile({ ...profile, ...next })} onClose={() => setEditing(null)} />}
      {editing && editing !== "birth" && <EditSheet section={editing} profile={profile} onSaved={(next) => onProfile({ ...profile, ...next })} onClose={() => setEditing(null)} />}
      {preview && <Sheet title="See what others see" size="lg" full history onClose={() => setPreview(false)}><ProfilePreview /></Sheet>}
      {biodata && <BiodataModal candidate={biodata} contactSwitch onClose={() => setBiodata(null)} />}
    </>
  );
}
