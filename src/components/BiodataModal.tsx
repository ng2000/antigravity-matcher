"use client";

import { Printer } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { APP_NAME } from "@/lib/branding";
import { messageOf, request } from "@/lib/client";
import { CREATED_BY_LABEL } from "@/lib/constants";
import { calcAge, formatHeight, safeJsonArray } from "@/lib/matching";
import { factRows } from "@/lib/profile-tiers";
import { Photo, type PhotoReference } from "./PhotoGallery";
import { Button, Sheet, Switch, useToast } from "./ui";

export interface BiodataCandidate {
  id: string;
  profileCode: string;
  fullName: string;
  gender: string;
  /** Empty when the viewer isn't entitled to the exact date; use `age`. */
  dateOfBirth: string;
  age?: number;
  /** 0 until the member chooses a height. */
  heightCm: number;
  /** "" until answered. The same holds for family type, family values, diet, drinking and smoking. */
  maritalStatus: string;
  /** null | NONE | WITH_ME | ELSEWHERE. Asked only when previously married. */
  children?: string | null;
  religion: string;
  community: string;
  motherTongue: string;
  city: string;
  state: string;
  country?: string;
  education: string;
  college?: string | null;
  profession: string;
  company?: string | null;
  annualIncomeLakhs: number;
  familyType: string;
  familyValues: string;
  fatherOccupation?: string | null;
  motherOccupation?: string | null;
  lastActiveAt?: string | Date | null;
  shareHoroscope?: boolean;
  /** null (not asked) | EXACT | ROUGH | UNKNOWN | NOT_USED. Others receive it only after a match, and only when shared. */
  birthTimeStatus?: string | null;
  birthTime?: string | null;
  /** "HH:MM-HH:MM", the part of the day for a rough time. */
  birthTimeBand?: string | null;
  birthPlace?: string | null;
  manglik?: string | null;
  gotra?: string | null;
  rashi?: string | null;
  nakshatra?: string | null;
  /** -1 until answered. */
  siblingsCount: number;
  diet: string;
  drinking: string;
  smoking: string;
  about: string;
  hobbies: string;
  avatarTone: string;
  blurPhotos: boolean;
  visibleToBureaus?: boolean;
  hideContactInfo?: boolean;
  photos?: PhotoReference[];
  verificationStatus: string;
  managedByLabel: string;
  managedByBureauId?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  contactUnlocked?: boolean;
  managedByBureau?: { businessName: string; city: string } | null;
}


function Rows({ title, rows }: { title: string; rows: [string, string | null | undefined][] }) {
  return (
    <section className="break-inside-avoid">
      <h4 className="border-b border-stone-200 pb-1.5 font-semibold text-brand-700">{title}</h4>
      <dl className="mt-2 grid grid-cols-[8.5rem_1fr] gap-x-4 gap-y-1.5 text-[15px]">
        {rows.filter(([, v]) => v).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-stone-500">{label}</dt>
            <dd className="font-medium text-stone-900">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function BiodataModal({
  candidate: c,
  bureauBranding,
  locked = false,
  contactSwitch = false,
  onClose,
}: {
  candidate: BiodataCandidate;
  bureauBranding?: string | null;
  locked?: boolean;
  /** The member's own biodata: they choose whether it carries their phone and email. */
  contactSwitch?: boolean;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [includeContact, setIncludeContact] = useState(true);
  const [savedFrom, setSavedFrom] = useState("");
  const toast = useToast();
  const age = c.age ?? calcAge(c.dateOfBirth);
  const cover = [...(c.photos ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))[0];
  const hobbies = safeJsonArray(c.hobbies);
  // Rows that have no answer, and "Prefer not to say", are left out by factRows.
  const groups = factRows(c).map((group) => ({
    ...group,
    rows: group.key === "lifestyle" && hobbies.length > 0 ? [...group.rows, { key: "hobbies", label: "Interests", value: hobbies.join(", ") }] : group.rows,
  }));
  if (hobbies.length > 0 && !groups.some((group) => group.key === "lifestyle")) {
    groups.push({ key: "lifestyle", title: "Lifestyle", rows: [{ key: "hobbies", label: "Interests", value: hobbies.join(", ") }] });
  }
  const createdBy = c.managedByBureau ? `Represented by ${c.managedByBureau.businessName}` : CREATED_BY_LABEL[c.managedByLabel] ?? "";

  async function print() {
    setBusy(true);
    try {
      // The server checks that this copy is allowed and writes the line that says whose it is.
      const reply = await request<{ savedFrom: string }>("/api/audit", { method: "POST", json: { action: "BIODATA_EXPORTED", entityId: c.id } });
      flushSync(() => {
        setSavedFrom(reply.savedFrom);
        setBusy(false);
      });
      window.print();
    } catch (err) {
      toast.error(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="Biodata"
      size="lg"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-stone-600">Choose “Save as PDF” in the print window to share it.</p>
          <Button className="shrink-0 whitespace-nowrap" busy={busy} onClick={print}>{!busy && <Printer className="h-4 w-4" aria-hidden="true" />} Print or save</Button>
        </div>
      }
    >
      {contactSwitch && (
        <div className="no-print border-b border-stone-200 px-6 sm:px-9">
          <Switch label="Include phone and email" checked={includeContact} onChange={setIncludeContact} />
        </div>
      )}
      <div id="biodata-print-area" className="bg-surface p-6 sm:p-9">
        <header className="flex items-start gap-5 border-b-2 border-marigold pb-6">
          <span className="relative h-32 w-28 shrink-0 overflow-hidden rounded-xl">
            <Photo photo={cover} name={c.fullName} tone={c.avatarTone} locked={locked} size="full" priority />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-3xl leading-tight text-stone-900">{c.fullName}</h3>
            <p className="mt-1 text-stone-700">{[`${age} years`, formatHeight(c.heightCm)].filter(Boolean).join(", ")}</p>
            {(c.profession || c.city) && <p className="text-stone-700">{[c.profession, c.city].filter(Boolean).join(", ")}</p>}
            <p className="mt-2 text-sm text-stone-500">Profile {c.profileCode}</p>
          </div>
          {bureauBranding && <p className="hidden text-right text-sm text-stone-500 sm:block">Presented by<br /><strong className="text-base text-brand-700">{bureauBranding}</strong></p>}
        </header>
        {c.about.trim() && <p className="mt-6 whitespace-pre-line leading-relaxed text-stone-700">{c.about}</p>}
        <div className="mt-7 grid gap-x-10 gap-y-7 sm:grid-cols-2">
          {groups.map((group) => <Rows key={group.key} title={group.title} rows={group.rows.map((row): [string, string] => [row.label, row.value])} />)}
        </div>
        <section className="mt-7 break-inside-avoid rounded-xl bg-stone-50 p-4">
          <h4 className="font-semibold">Contact</h4>
          {includeContact && c.contactUnlocked && (c.contactPhone || c.contactEmail) ? (
            <p className="mt-1 font-medium">{[c.contactPhone, c.contactEmail].filter(Boolean).join("  ·  ")}</p>
          ) : (
            <p className="mt-1 text-sm text-stone-600">Shared once both sides accept an interest on {APP_NAME}.</p>
          )}
        </section>
        <p className="mt-6 text-sm text-stone-500">{[createdBy, APP_NAME].filter(Boolean).join(" · ")}</p>
        <p className="mt-2 text-sm text-stone-500">For your family only. Sharing it further breaks our terms.</p>
        {savedFrom && <p className="text-sm text-stone-500">{savedFrom}</p>}
      </div>
    </Sheet>
  );
}
