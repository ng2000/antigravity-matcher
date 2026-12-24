"use client";

import Link from "next/link";
import { ChevronRight, Eye, FileText, Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { birthTimeLabel, isBirthStatus } from "@/lib/birth";
import { messageOf, request } from "@/lib/client";
import { calcAge, safeJsonArray } from "@/lib/matching";
import { formatPhone } from "@/lib/phone";
import { factRows, NOT_ADDED, pickFacts, withoutUnconfirmedDefaults } from "@/lib/profile-tiers";
import { voice } from "@/lib/voice";
import { AccountSettings } from "../AccountSettings";
import { InstallCard, useInstall } from "../PwaManager";
import { BiodataModal, type BiodataCandidate } from "../BiodataModal";
import { Photo, type PhotoReference } from "../PhotoGallery";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Segmented, Sheet, SheetCancel, Switch, useToast, type SheetHandle } from "../ui";
import { BirthDetails, horoscopeRows, type BirthBar } from "./BirthDetails";
import { CheckCard, ChecklistCard, savedMessage, stored, type Opens } from "./Checklist";
import { EditSheet } from "./EditSheet";
import { SECTION_KEYS, SECTIONS, sectionTitle, type SectionKey } from "./ProfileFields";
import { ProfilePreview } from "./ProfilePreview";
import { CONTACT_HREF, Facts } from "./ProfileSheet";
import type { MyProfile } from "./types";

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
        <BirthDetails mode="save" profile={profile} onSaved={({ profile: saved, horoscope }) => { toast(savedMessage(profile, saved)); onSaved({ ...saved, horoscope }); setDirty(false); }} onBar={setBar} onNext={done} onDirty={setDirty} />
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

/** One line for a member who did not know the time, or gave it roughly. Closed once, it stays closed. */
function FoundTheTime({ profile }: { profile: MyProfile }) {
  const unsettled = profile.birthTimeStatus === "UNKNOWN" || (profile.birthTimeStatus === "ROUGH" && !(profile.horoscope?.rashi && profile.horoscope.nakshatra));
  const key = `sutra:foundTime:${profile.id}`;
  const [closed, setClosed] = useState(true);
  useEffect(() => setClosed(Boolean(stored(key))), [key]);
  if (!unsettled || closed) return null;
  return (
    <div className="mt-4 flex items-start gap-2 rounded-xl bg-stone-100 py-1 pl-4 pr-1 text-sm">
      <p className="min-w-0 flex-1 py-2.5">Found the exact time? Add it to settle nakshatra and manglik.</p>
      <button type="button" className="icon-btn shrink-0" aria-label="Hide this note" onClick={() => { window.localStorage.setItem(key, "1"); setClosed(true); }}>
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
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

/** A yes or no asked before a privacy switch changes. */
function AskSheet({ title, text, keep, go, onClose, onYes }: { title: string; text?: string; keep: string; go: string; onClose: () => void; onYes: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  return (
    <Sheet ref={sheet} title={title} size="sm" onClose={onClose}>
      <div className="space-y-5 p-5">
        {text && <p className="text-stone-700">{text}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => sheet.current?.close()}>{keep}</Button>
          <Button onClick={() => sheet.current?.close(onYes)}>{go}</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** The install offer on You, shown on one visit. Settings keeps it. */
function InstallOnce({ profileId }: { profileId: string }) {
  const key = `sutra:installShown:${profileId}`;
  const [shownBefore] = useState(() => Boolean(stored(key)));
  const { offer } = useInstall();
  useEffect(() => {
    if (!offer) return;
    try {
      window.localStorage.setItem(key, "1");
    } catch {}
  }, [offer, key]);
  return shownBefore ? null : <InstallCard />;
}

export function YouView({ view, onView, onPassesRestored, profile, email, onProfile, onPreferences, checkWaiting, onCheck, open, onOpened }: {
  /** "settings" or the profile, as the address says. */
  view: string | null;
  onView: (view: string | null) => void;
  onPassesRestored: () => void;
  profile: MyProfile;
  email: string;
  onProfile: (p: Partial<MyProfile>) => void;
  onPreferences: () => void;
  checkWaiting: boolean;
  onCheck: () => void;
  /** Asked for from another screen: opened on arrival. */
  open: Opens | null;
  onOpened: () => void;
}) {
  const toast = useToast();
  const tab: "profile" | "settings" = view === "settings" ? "settings" : "profile";
  const [asking, setAsking] = useState<"hide" | "contacts" | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [editing, setEditing] = useState<SectionKey | null>(null);
  const [preview, setPreview] = useState(false);
  const [biodata, setBiodata] = useState<BiodataCandidate | null>(null);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState("");
  const hobbies = safeJsonArray(profile.hobbies);
  const picker = useRef<{ pick: () => void }>(null);

  const openItem = (what: Opens) => {
    if (what === "photos") picker.current?.pick();
    else setEditing(what);
  };
  useEffect(() => {
    if (!open) return;
    openItem(open);
    onOpened();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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

  async function restorePassed() {
    setRestoring(true);
    try {
      const { count } = await request<{ count: number }>("/api/passes", { method: "DELETE" });
      toast(count ? `${count} profile${count === 1 ? "" : "s"} brought back.` : "There are no passed profiles to bring back.");
      if (count) onPassesRestored();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setRestoring(false);
    }
  }
  // Sharing needs something to share, and an answer that uses horoscopes.
  const canShare = Boolean(profile.rashi || profile.nakshatra || profile.manglik || profile.gotra) && profile.birthTimeStatus !== "NOT_USED";
  const suspended = profile.profileStatus === "SUSPENDED";

  // An account that still carries the profile's name has no holder's name of its own yet.
  const holder = (profile.accountName ?? "").trim();
  const ownName = holder && holder.toLowerCase() !== profile.fullName.trim().toLowerCase() ? holder : NOT_ADDED;
  // The member's own page: a fact that has not been answered reads "Not added", never a made-up value.
  const facts = factRows(profile, { own: true });
  const pick = (...keys: string[]) => pickFacts(facts, keys).map((row): [string, React.ReactNode] => [row.label, row.value]);
  const rows: Record<SectionKey, [string, React.ReactNode][]> = {
    basics: [["Name", profile.fullName], ["Bride or groom", profile.gender === "Female" ? "Bride" : "Groom"], ...pick("dateOfBirth"), ["Created by", profile.managedByLabel], ...pick("maritalStatus", "children", "heightCm")],
    birth: horoscopeCard(profile),
    background: pick("religion", "community", "motherTongue"),
    work: pick("livesIn", "education", "college", "profession", "company", "annualIncomeLakhs"),
    about: [["Interests", hobbies.join(", ")]],
    family: pick("familyType", "familyValues", "fatherOccupation", "motherOccupation", "siblingsCount"),
    lifestyle: pick("diet", "drinking", "smoking"),
    contact: [["Phone", formatPhone(profile.contactPhone) || NOT_ADDED], ["Email", profile.contactEmail || NOT_ADDED], ...(profile.managedByLabel === "Self" ? [] : [["Your own name", ownName] as [string, React.ReactNode]])],
  };
  const hidden = profile.profileStatus !== "ACTIVE";
  const status = hidden
    ? "Hidden from members."
    : profile.verificationStatus === "VERIFIED" ? "Visible to members. Reviewed by Sutra." : "Visible to members. Sutra review pending.";

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full">
            <Photo photo={profile.photos?.[0]} name={profile.fullName} tone={profile.avatarTone} alt="" />
          </span>
          <div className="min-w-0">
            <h1 data-view-heading className="break-words font-serif text-3xl text-stone-900 sm:text-4xl">{profile.fullName}</h1>
            <p className="text-sm text-stone-600">{profile.profileCode}</p>
            <p className="text-sm text-stone-600">{status}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setPreview(true)}><Eye className="h-4 w-4" aria-hidden="true" /> See what others see</Button>
          <Button variant="secondary" busy={opening} onClick={openBiodata}>{!opening && <FileText className="h-4 w-4" aria-hidden="true" />} Biodata</Button>
        </div>
      </div>
      <div className="mb-5 max-w-sm">
        <Segmented label="Section" value={tab} onChange={(next) => onView(next === "settings" ? next : null)} options={[{ value: "profile", label: "Profile" }, { value: "settings", label: "Settings" }]} />
      </div>

      {tab === "profile" ? (
        <div className="space-y-4">
          <InstallOnce profileId={profile.id} />
          {checkWaiting && <CheckCard onCheck={onCheck} />}
          <ChecklistCard profile={profile} photoCount={profile.photos?.length ?? 0} onOpen={openItem} />
          <ProfilePhotosManager ref={picker} name={profile.fullName} tone={profile.avatarTone} onBlur={(blurPhotos) => onProfile({ blurPhotos })} onReview={() => onProfile({ verificationStatus: "PENDING" })} onPhotos={(photos) => onProfile({ photos })} />
          <button type="button" onClick={onPreferences} className="card flex w-full items-center justify-between p-5 text-left hover:shadow-lift">
            <span><span className="block font-semibold">Partner preferences</span><span className="text-sm text-stone-600">Age, community, city and what matters to you</span></span>
            <ChevronRight className="h-5 w-5 text-stone-500" aria-hidden="true" />
          </button>
          <div className="grid gap-4 lg:grid-cols-2">
            {SECTION_KEYS.map((key) => {
              const title = sectionTitle(key, voice(profile));
              // Nothing to show until the question is answered with something other than "no horoscopes".
              const unasked = key === "birth" && (!isBirthStatus(profile.birthTimeStatus) || profile.birthTimeStatus === "NOT_USED");
              return (
                <section key={key} className={`card p-5 ${key === "about" ? "lg:col-span-2" : ""}`}>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    {!unasked && <Button variant="quiet" className="-mr-2" aria-label={`Edit ${title.toLowerCase()}`} onClick={() => setEditing(key)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>}
                  </div>
                  {key === "about" && profile.about.trim() && <p className="mb-4 whitespace-pre-line leading-relaxed text-stone-700">{profile.about}</p>}
                  {unasked ? <Button variant="quiet" className="-ml-4" onClick={() => setEditing(key)}>Add birth details</Button> : <Facts rows={rows[key]} />}
                  {key === "birth" && <FoundTheTime profile={profile} />}
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="max-w-2xl space-y-4">
          <section className="card divide-y divide-stone-200 px-5 py-2">
            <h2 className="py-3 text-lg font-semibold">Privacy</h2>
            <Switch label="Show this profile" disabled={suspended || saving !== ""} description={suspended ? "Sutra has restricted your profile. Contact Sutra below." : "Turn off to hide the profile from everyone, including matches, until you turn it back on. Nothing is deleted."} checked={profile.profileStatus === "ACTIVE"} onChange={(on) => (on ? toggle({ profileStatus: "ACTIVE" }) : setAsking("hide"))} />
            <Switch label="Blur photos until a match" disabled={saving !== ""} description="Others see a heavily blurred version until a match." checked={profile.blurPhotos} onChange={(blurPhotos) => toggle({ blurPhotos })} />
            <Switch label="Hide contact details until a match" disabled={saving !== ""} description="Your phone and email open only after you both say yes." checked={profile.hideContactInfo} onChange={(on) => (on ? toggle({ hideContactInfo: true }) : setAsking("contacts"))} />
            <Switch label="Share the horoscope" disabled={saving !== "" || (!canShare && !profile.shareHoroscope)} description={canShare ? "Others see rashi, nakshatra, manglik and gotra. You see guna milan with people who share theirs." : "Add birth details or a gotra to share a horoscope."} checked={Boolean(profile.shareHoroscope)} onChange={(shareHoroscope) => toggle({ shareHoroscope })} />
            <Switch label="Let approved marriage bureaus see this profile" disabled={saving !== ""} description="Bureaus that Sutra has approved can see the profile and photos, not the phone or email, and can suggest introductions. You decide on each one." checked={profile.visibleToBureaus} onChange={(visibleToBureaus) => toggle({ visibleToBureaus })} />
          </section>
          <Button variant="secondary" busy={restoring} onClick={restorePassed}>Bring back passed profiles</Button>
          <BlockedList />
          <section className="card px-5 py-3">
            <h2 className="py-2 text-lg font-semibold">Help and safety</h2>
            <ul>
              {([["Safety advice", "/safety"], ["Privacy policy", "/privacy"], ["Terms of use", "/terms"], ["Contact Sutra", CONTACT_HREF]] as const).map(([label, href]) => (
                <li key={label}><Link className="link inline-flex min-h-[44px] items-center" href={href}>{label}</Link></li>
              ))}
            </ul>
          </section>
          <InstallCard />
          <AccountSettings email={email} role="USER" memberId={profile.id} onEmailChanged={({ contactEmail }) => onProfile({ ...profile, contactEmail })} />
        </div>
      )}
      {asking === "hide" && <AskSheet title="Hide this profile?" text="Nobody will see it, including matches, and you cannot send interests until you show it again. Nothing is deleted." keep="Keep it visible" go="Hide the profile" onClose={() => setAsking(null)} onYes={() => void toggle({ profileStatus: "HIDDEN" })} />}
      {asking === "contacts" && <AskSheet title="Show your phone and email to every member?" keep="Keep hidden" go="Show to everyone" onClose={() => setAsking(null)} onYes={() => void toggle({ hideContactInfo: false })} />}
      {editing === "birth" && <BirthSheet profile={profile} onSaved={(next) => onProfile({ ...profile, ...next })} onClose={() => setEditing(null)} />}
      {editing && editing !== "birth" && <EditSheet section={editing} profile={profile} onSaved={(next) => onProfile({ ...profile, ...next })} onClose={() => setEditing(null)} />}
      {preview && <Sheet title="See what others see" size="lg" full onClose={() => setPreview(false)}><ProfilePreview /></Sheet>}
      {biodata && <BiodataModal candidate={biodata} contactSwitch onClose={() => setBiodata(null)} />}
    </>
  );
}
