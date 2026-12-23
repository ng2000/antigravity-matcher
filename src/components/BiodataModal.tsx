"use client";

import { Printer } from "lucide-react";
import { useState } from "react";
import { APP_NAME } from "@/lib/branding";
import { calcAge, formatHeight, formatIncome, safeJsonArray } from "@/lib/matching";
import { Photo, type PhotoReference } from "./PhotoGallery";
import { Button, Sheet } from "./ui";

export interface BiodataCandidate {
  id: string;
  profileCode: string;
  fullName: string;
  gender: string;
  /** Empty when the viewer isn't entitled to the exact date; use `age`. */
  dateOfBirth: string;
  age?: number;
  heightCm: number;
  maritalStatus: string;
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
  birthTime?: string | null;
  birthPlace?: string | null;
  manglik?: string | null;
  gotra?: string | null;
  rashi?: string | null;
  nakshatra?: string | null;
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
  onClose,
}: {
  candidate: BiodataCandidate;
  bureauBranding?: string | null;
  locked?: boolean;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const age = c.age ?? calcAge(c.dateOfBirth);
  const cover = [...(c.photos ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))[0];
  const born = c.dateOfBirth
    ? new Date(`${c.dateOfBirth}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    : null;

  async function print() {
    setBusy(true);
    await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "BIODATA_EXPORTED",
        entityType: "CandidateProfile",
        entityId: c.id,
        summary: `Exported printable biodata for ${c.fullName} (${c.profileCode}).`,
      }),
    }).catch(() => {});
    setBusy(false);
    window.print();
  }

  return (
    <Sheet
      title="Biodata"
      size="lg"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-stone-600">Choose “Save as PDF” in the print window to share it.</p>
          <Button busy={busy} onClick={print}>{!busy && <Printer className="h-4 w-4" aria-hidden="true" />} Print or save</Button>
        </div>
      }
    >
      <div id="biodata-print-area" className="bg-surface p-6 sm:p-9">
        <header className="flex items-start gap-5 border-b-2 border-marigold pb-6">
          <span className="relative h-32 w-28 shrink-0 overflow-hidden rounded-xl">
            <Photo photo={cover} name={c.fullName} tone={c.avatarTone} locked={locked} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-3xl leading-tight text-stone-900">{c.fullName}</h3>
            <p className="mt-1 text-stone-700">{age} years, {formatHeight(c.heightCm)}</p>
            <p className="text-stone-700">{c.profession}, {c.city}</p>
            <p className="mt-2 text-sm text-stone-500">Profile {c.profileCode}</p>
          </div>
          {bureauBranding && <p className="hidden text-right text-sm text-stone-500 sm:block">Presented by<br /><strong className="text-base text-brand-700">{bureauBranding}</strong></p>}
        </header>
        <p className="mt-6 whitespace-pre-line leading-relaxed text-stone-700">{c.about}</p>
        <div className="mt-7 grid gap-x-10 gap-y-7 sm:grid-cols-2">
          <Rows title="Personal" rows={[["Date of birth", born], ["Marital status", c.maritalStatus], ["Religion", c.religion], ["Community", c.community], ["Mother tongue", c.motherTongue], ["Lives in", [c.city, c.state].filter(Boolean).join(", ")]]} />
          <Rows title="Education and work" rows={[["Education", c.education], ["College", c.college], ["Profession", c.profession], ["Company", c.company], ["Yearly income", formatIncome(c.annualIncomeLakhs)]]} />
          <Rows title="Family" rows={[["Family type", c.familyType], ["Values", c.familyValues], ["Father", c.fatherOccupation], ["Mother", c.motherOccupation], ["Siblings", c.siblingsCount === 0 ? "None" : String(c.siblingsCount)]]} />
          {(c.rashi || c.nakshatra || c.manglik || c.gotra || c.birthTime || c.birthPlace) && <Rows title="Horoscope" rows={[["Rashi", c.rashi], ["Nakshatra", c.nakshatra], ["Manglik", c.manglik], ["Gotra", c.gotra], ["Birth time", c.birthTime], ["Birth place", c.birthPlace]]} />}
          <Rows title="Lifestyle" rows={[["Diet", c.diet], ["Drinking", c.drinking], ["Smoking", c.smoking], ["Interests", safeJsonArray(c.hobbies).join(", ")]]} />
        </div>
        <section className="mt-7 break-inside-avoid rounded-xl bg-stone-50 p-4">
          <h4 className="font-semibold">Contact</h4>
          {c.contactUnlocked && (c.contactPhone || c.contactEmail) ? (
            <p className="mt-1 font-medium">{[c.contactPhone, c.contactEmail].filter(Boolean).join("  ·  ")}</p>
          ) : (
            <p className="mt-1 text-sm text-stone-600">Shared once both sides accept an interest on {APP_NAME}.</p>
          )}
        </section>
        <p className="mt-6 text-sm text-stone-500">
          {c.managedByBureau ? `Represented by ${c.managedByBureau.businessName}` : `Profile created by ${c.managedByLabel.toLowerCase()}`} · {APP_NAME}
        </p>
      </div>
    </Sheet>
  );
}
