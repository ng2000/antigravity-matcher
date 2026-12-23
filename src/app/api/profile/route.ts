import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { computeCompletionScore } from "@/lib/matching";

export const runtime = "nodejs";

const pastDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value &&
      date <= new Date();
  }, "Enter a valid past date.");

const profileUpdateSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  managedByLabel: z.string().max(30).optional(),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: pastDateSchema.optional(),
  heightCm: z.number().int().min(120).max(220).optional(),
  maritalStatus: z.string().optional(),
  religion: z.string().optional(),
  community: z.string().optional(),
  motherTongue: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  education: z.string().optional(),
  college: z.string().nullable().optional(),
  profession: z.string().optional(),
  company: z.string().nullable().optional(),
  annualIncomeLakhs: z.number().int().min(0).max(500).optional(),
  familyType: z.string().optional(),
  familyValues: z.string().optional(),
  fatherOccupation: z.string().nullable().optional(),
  motherOccupation: z.string().nullable().optional(),
  siblingsCount: z.number().int().min(0).max(15).optional(),
  diet: z.string().optional(),
  drinking: z.string().optional(),
  smoking: z.string().optional(),
  about: z.string().max(1500).optional(),
  hobbies: z.array(z.string()).optional(),
  contactPhone: z.string().nullable().optional(),
  contactEmail: z.string().email().nullable().optional(),
  visibleToBureaus: z.boolean().optional(),
  blurPhotos: z.boolean().optional(),
  hideContactInfo: z.boolean().optional(),
  profileStatus: z.enum(["ACTIVE", "HIDDEN"]).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.candidate) {
    return NextResponse.json({ error: "Candidate profile not found." }, { status: 404 });
  }
  return NextResponse.json({ profile: user.candidate });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.candidate) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile update." },
      { status: 400 }
    );
  }

  if (user.candidate.profileStatus === "SUSPENDED" && parsed.data.profileStatus !== undefined) {
    return NextResponse.json(
      { error: "Profile visibility is restricted by an administrator." },
      { status: 403 }
    );
  }

  const { hobbies, ...rest } = parsed.data;
  const mergedData = {
    ...user.candidate,
    ...rest,
    hobbies: hobbies !== undefined ? JSON.stringify(hobbies) : user.candidate.hobbies,
  };

  const completionScore = computeCompletionScore(mergedData);

  const updated = await prisma.candidateProfile.update({
    where: { id: user.candidate.id },
    data: {
      ...rest,
      ...(hobbies !== undefined ? { hobbies: JSON.stringify(hobbies) } : {}),
      completionScore,
    },
  });

  if (rest.fullName) {
    await prisma.user.update({
      where: { id: user.id },
      data: { fullName: rest.fullName },
    });
  }

  return NextResponse.json({ profile: updated });
}
