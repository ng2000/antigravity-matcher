import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { clientIp, fail, readJson } from "@/lib/api";
import { createSession, dashboardPathForRole, logAudit } from "@/lib/auth";
import { AVATAR_TONES, MANAGED_BY } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { ageProblem, dateSchema, newProfileCode } from "@/lib/profile-rules";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const base = {
  fullName: z.string().trim().min(2, "Enter a full name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: z.string().min(8, "Use a password of at least 8 characters.").max(72, "Use 72 characters or fewer for the password."),
  acceptTerms: z.literal(true, { error: "Accept the terms and privacy policy to continue." }),
};

const schema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("USER"),
    ...base,
    managedByLabel: z.string().refine((v) => MANAGED_BY.includes(v), "Choose who is creating this profile."),
    gender: z.enum(["Male", "Female"], { error: "Choose bride or groom." }),
    dateOfBirth: dateSchema,
    // The person making a profile for someone else; a relative's account carries their own name.
    accountName: z.string().trim().min(2, "Enter your own name.").max(100).optional(),
  }),
  z.object({
    role: z.literal("BUREAU"),
    ...base,
    businessName: z.string().trim().min(2, "Enter your bureau's name.").max(120),
    licenseNumber: z.string().trim().max(100).optional(),
    city: z.string().trim().min(1, "Choose a city.").max(100),
    state: z.string().trim().min(1, "Enter a state.").max(100),
    phone: z.string().trim().regex(/^[+\d][\d\s-]{6,22}$/, "Enter a valid phone number."),
  }),
]);

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, parsed.error.issues[0]?.message || "Check your details and try again.");
    const data = parsed.data;
    if (data.role === "USER") {
      const problem = ageProblem(data.dateOfBirth, data.gender);
      if (problem) return fail(400, problem);
    }
    const limited = await rateLimit(`register-ip:${clientIp(req)}`, 10, 3600);
    if (limited) return limited;

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash,
        fullName: data.role === "USER" && data.managedByLabel !== "Self" ? data.accountName ?? data.fullName : data.fullName,
        role: data.role,
        emailVerified: false,
        termsAcceptedAt: new Date(),
        ...(data.role === "BUREAU"
          ? {
              phone: data.phone,
              bureau: {
                create: {
                  businessName: data.businessName,
                  licenseNumber: data.licenseNumber || null,
                  city: data.city,
                  state: data.state,
                  contactPhone: data.phone,
                  contactEmail: data.email,
                  approvalStatus: "PENDING",
                  planTier: "STARTER",
                },
              },
            }
          : {
              // Everything unknown stays blank; onboarding collects it before the profile is shown.
              candidate: {
                create: {
                  profileCode: newProfileCode(),
                  managedByLabel: data.managedByLabel,
                  fullName: data.fullName,
                  gender: data.gender,
                  dateOfBirth: data.dateOfBirth,
                  religion: "",
                  community: "",
                  motherTongue: "",
                  city: "",
                  state: "",
                  education: "",
                  profession: "",
                  annualIncomeLakhs: 0,
                  about: "",
                  avatarTone: AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)],
                  contactEmail: data.email,
                  verificationStatus: "PENDING",
                  completionScore: 0,
                },
              },
            }),
      },
      include: { bureau: true },
    });

    if (user.bureau) {
      await logAudit({
        actorUserId: user.id,
        actorRole: "BUREAU",
        action: "BUREAU_REGISTERED",
        entityType: "BureauProfile",
        entityId: user.bureau.id,
        summary: `New marriage bureau registered: ${user.bureau.businessName} (awaiting admin approval).`,
      });
    }

    await createSession(user.id);
    return NextResponse.json(
      {
        user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
        redirectTo: dashboardPathForRole(user.role),
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return fail(409, "An account with this email already exists. Sign in instead.");
    }
    console.error("Register error:", err);
    return fail(500, "We couldn't create your account just now. Try again shortly.");
  }
}
