"use client";

import { useState } from "react";
import { X, Printer, ShieldCheck, MapPin, Briefcase, GraduationCap, Users, Phone, Mail, Lock, Loader2 } from "lucide-react";
import { calcAge, formatHeight, formatIncome, safeJsonArray } from "@/lib/matching";
import { PhotoGallery, PhotoReference } from "./PhotoGallery";
import { APP_NAME } from "@/lib/branding";

export interface BiodataCandidate {
  id: string;
  profileCode: string;
  fullName: string;
  gender: string;
  dateOfBirth: string;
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

export function BiodataModal({
  candidate,
  bureauBranding,
  onClose,
}: {
  candidate: BiodataCandidate;
  bureauBranding?: string | null;
  onClose: () => void;
}) {
  const [isPrinting, setIsPrinting] = useState(false);
  const age = calcAge(candidate.dateOfBirth);
  const hobbies = safeJsonArray(candidate.hobbies);

  async function handlePrint() {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BIODATA_EXPORTED",
          entityType: "CandidateProfile",
          entityId: candidate.id,
          summary: `Exported printable biodata for ${candidate.fullName} (${candidate.profileCode}).`,
        }),
      }).catch(() => {});
      window.print();
    } finally {
      setIsPrinting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200 bg-white/95 px-6 py-4 backdrop-blur no-print">
          <div>
            <h3 className="font-serif text-lg font-bold text-stone-900">Profile Details</h3>
            <p className="text-xs text-stone-500">
              {candidate.profileCode} • Privacy-aware summary
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              disabled={isPrinting}
              aria-busy={isPrinting}
              className="btn-primary py-2 text-xs"
            >
              {isPrinting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              {isPrinting ? "Preparing..." : "Print / Save PDF"}
            </button>
            <button
              onClick={onClose}
              className="rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-100"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div id="biodata-print-area" className="p-6 sm:p-8">
          <div className="flex items-start justify-between border-b-2 border-brand-600/20 pb-5">
            <div className="flex items-center gap-4">
              <PhotoGallery
                photos={candidate.photos}
                name={candidate.fullName}
                tone={candidate.avatarTone}
                className="h-20 w-20 shrink-0 rounded-2xl"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-2xl font-bold text-stone-900">
                    {candidate.fullName}
                  </h2>
                  {candidate.verificationStatus === "VERIFIED" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" /> Verified
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-stone-600">
                  {age} yrs • {formatHeight(candidate.heightCm)} • {candidate.maritalStatus}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-stone-500">
                  <MapPin className="h-3.5 w-3.5 text-brand-500" />
                  {candidate.city}, {candidate.state} • ID: {candidate.profileCode}
                </p>
              </div>
            </div>
            {bureauBranding && (
              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-stone-400">
                  Presented By
                </div>
                <div className="font-serif text-sm font-bold text-brand-700">
                  {bureauBranding}
                </div>
              </div>
            )}
          </div>

          <section className="mt-5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-brand-700">About</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-700">{candidate.about}</p>
          </section>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="rounded-2xl bg-stone-50 p-4">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
                <GraduationCap className="h-4 w-4 text-brand-600" /> Background & Career
              </h4>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Education</dt>
                  <dd className="text-right font-medium text-stone-900">{candidate.education}</dd>
                </div>
                {candidate.college && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">College</dt>
                    <dd className="text-right font-medium text-stone-900">{candidate.college}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Profession</dt>
                  <dd className="text-right font-medium text-stone-900">{candidate.profession}</dd>
                </div>
                {candidate.company && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Organization</dt>
                    <dd className="text-right font-medium text-stone-900">{candidate.company}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Annual Income</dt>
                  <dd className="text-right font-medium text-stone-900">
                    {formatIncome(candidate.annualIncomeLakhs)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl bg-stone-50 p-4">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
                <Users className="h-4 w-4 text-brand-600" /> Family & Community
              </h4>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Religion</dt>
                  <dd className="text-right font-medium text-stone-900">{candidate.religion}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Community</dt>
                  <dd className="text-right font-medium text-stone-900">{candidate.community}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Mother Tongue</dt>
                  <dd className="text-right font-medium text-stone-900">{candidate.motherTongue}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Family</dt>
                  <dd className="text-right font-medium text-stone-900">
                    {candidate.familyType} • {candidate.familyValues}
                  </dd>
                </div>
                {candidate.fatherOccupation && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Father</dt>
                    <dd className="text-right font-medium text-stone-900">{candidate.fatherOccupation}</dd>
                  </div>
                )}
                {candidate.motherOccupation && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Mother</dt>
                    <dd className="text-right font-medium text-stone-900">{candidate.motherOccupation}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 p-4">
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                <Briefcase className="h-3.5 w-3.5 text-brand-600" /> Lifestyle & Hobbies
              </div>
              <p className="text-stone-700">
                Diet: <strong>{candidate.diet}</strong> • Drinking:{" "}
                <strong>{candidate.drinking}</strong> • Smoking: <strong>{candidate.smoking}</strong>
              </p>
              {hobbies.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {hobbies.map((h) => (
                    <span
                      key={h}
                      className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
              {candidate.contactUnlocked ? (
                <>
                  <Phone className="h-3.5 w-3.5" /> Contact Details (Unlocked)
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" /> Contact Details (Protected)
                </>
              )}
            </h4>
            {candidate.contactUnlocked ? (
              <div className="mt-2 flex flex-wrap gap-4 text-sm font-medium text-stone-800">
                {candidate.contactPhone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-amber-700" /> {candidate.contactPhone}
                  </span>
                )}
                {candidate.contactEmail && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-amber-700" /> {candidate.contactEmail}
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-1 text-xs text-amber-900/80">
                Phone number and email are hidden to protect candidate privacy. Send an interest or introduction request to unlock contact details upon mutual acceptance.
              </p>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-stone-200 pt-3 text-[11px] text-stone-400">
            <span>Profile managed by: {candidate.managedByLabel}{candidate.managedByBureau ? ` (${candidate.managedByBureau.businessName})` : ""}</span>
            <span>Generated via {APP_NAME}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
