import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, dashboardPathForRole, logAudit } from "@/lib/auth";
import { AVATAR_TONES } from "@/lib/constants";

export const runtime = "nodejs";

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(6).max(24).optional().or(z.literal("")),
  password: z.string().min(6),
  role: z.enum(["USER", "BUREAU"]).default("USER"),
  // Optional user basics
  gender: z.enum(["Male", "Female"]).optional(),
  city: z.string().optional(),
  religion: z.string().optional(),
  community: z.string().optional(),
  // Optional bureau basics
  businessName: z.string().optional(),
  licenseNumber: z.string().optional(),
  state: z.string().optional(),
});

async function generateProfileCode(): Promise<string> {
  const count = await prisma.candidateProfile.count();
  return `SUT-${1001 + count + Math.floor(Math.random() * 90)}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const email = data.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        phone: data.phone || null,
        passwordHash,
        fullName: data.fullName.trim(),
        role: data.role,
        emailVerified: true,
        phoneVerified: false,
      },
    });

    if (data.role === "BUREAU") {
      const bureau = await prisma.bureauProfile.create({
        data: {
          userId: user.id,
          businessName: data.businessName?.trim() || `${data.fullName.trim()} Matchmakers`,
          licenseNumber: data.licenseNumber?.trim() || null,
          city: data.city?.trim() || "Delhi NCR",
          state: data.state?.trim() || "Delhi",
          contactPhone: data.phone || "+91 98000 00000",
          contactEmail: email,
          approvalStatus: "PENDING",
          planTier: "STARTER",
        },
      });

      await logAudit({
        actorUserId: user.id,
        actorRole: "BUREAU",
        action: "BUREAU_REGISTERED",
        entityType: "BureauProfile",
        entityId: bureau.id,
        summary: `New marriage bureau registered: ${bureau.businessName} (awaiting admin approval).`,
      });
    } else {
      const gender = data.gender || "Male";
      const profileCode = await generateProfileCode();
      const tone = AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)];

      const candidate = await prisma.candidateProfile.create({
        data: {
          profileCode,
          userId: user.id,
          managedByLabel: "Self",
          fullName: data.fullName.trim(),
          gender,
          dateOfBirth: "1997-01-01",
          heightCm: gender === "Male" ? 175 : 163,
          maritalStatus: "Never Married",
          religion: data.religion || "Hindu",
          community: data.community || "Punjabi",
          motherTongue: "Hindi",
          city: data.city || "Delhi NCR",
          state: data.state || "Delhi",
          education: "B.Tech / B.E.",
          profession: "Working Professional",
          annualIncomeLakhs: 15,
          about: "Tell potential matches about your values, career, family, and what you are looking for.",
          hobbies: JSON.stringify(["Travel", "Reading"]),
          avatarTone: tone,
          visibleToBureaus: true,
          blurPhotos: false,
          hideContactInfo: true,
          contactPhone: data.phone || null,
          contactEmail: email,
          verificationStatus: "PENDING",
          completionScore: 60,
        },
      });

      await prisma.partnerPreference.create({
        data: {
          label: `${data.fullName.trim()}'s Preferences`,
          candidateId: candidate.id,
          gender: gender === "Male" ? "Female" : "Male",
          minAge: 23,
          maxAge: 34,
          minHeightCm: 150,
          maxHeightCm: 192,
          minIncomeLakhs: 0,
          religions: JSON.stringify([data.religion || "Hindu"]),
          communities: JSON.stringify([]),
          cities: JSON.stringify([]),
          maritalStatuses: JSON.stringify(["Never Married"]),
          educations: JSON.stringify([]),
          diets: JSON.stringify([]),
        },
      });
    }

    await createSession(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
      redirectTo: dashboardPathForRole(user.role),
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Unable to create account right now." }, { status: 500 });
  }
}
