import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { clientIp, fail, readJson } from "@/lib/api";
import { createSession, dashboardPathForRole, logAudit } from "@/lib/auth";
import { AVATAR_TONES, MANAGED_BY } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { newProfileFacts } from "@/lib/profile-tiers";
import { ageProblem, dateSchema, newProfileCode } from "@/lib/profile-rules";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const base = {
  fullName: z.string().trim().min(2, "Enter the full name.").max(100, "Enter the full name."),
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com.").max(254),
  password: z.string().min(8, "Use a password of 8 characters or more.").max(72, "Use 72 characters or fewer for the password."),
  acceptTerms: z.literal(true, { error: "Tick the box to continue." }),
};

const schema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("USER"),
    ...base,
    managedByLabel: z.string().refine((v) => MANAGED_BY.includes(v), "Choose who is creating this profile."),
    gender: z.enum(["Male", "Female"], { error: "Choose bride or groom." }),
    dateOfBirth: dateSchema,
    // The person making a profile for someone else; a relative's account carries their own name.
    accountName: z.string().trim().min(2, "Enter your own name.").max(100, "Enter your own name.").optional(),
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

const DUPLICATE_MEMBER = "An account with this email already exists. Sign in, or use a different email to create a profile for another person.";

export async function POST(req: Request) {
  let role = "";
  try {
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(400, issue?.message || "Check your details and try again.", undefined, { field: issue?.path[0]?.toString() });
    }
    const data = parsed.data;
    role = data.role;
    if (data.role === "USER") {
      if (data.managedByLabel !== "Self" && !data.accountName) return fail(400, "Enter your own name.", undefined, { field: "accountName" });
      const problem = ageProblem(data.dateOfBirth, data.gender);
      if (problem) return fail(400, problem, undefined, { field: "dateOfBirth" });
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
              // Everything unknown stays blank; first run collects it before the profile is shown.
              candidate: {
                create: {
                  ...newProfileFacts(),
                  profileCode: newProfileCode(),
                  managedByLabel: data.managedByLabel,
                  fullName: data.fullName,
                  gender: data.gender,
                  dateOfBirth: data.dateOfBirth,
                  avatarTone: AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)],
                  contactEmail: data.email,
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
        redirectTo: user.role === "USER" ? `${dashboardPathForRole(user.role)}?step=background` : dashboardPathForRole(user.role),
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return fail(409, role === "USER" ? DUPLICATE_MEMBER : "An account with this email already exists. Sign in instead.", undefined, { field: "email" });
    }
    console.error("Register error:", err);
    return fail(500, "We couldn't create your account just now. Try again shortly.");
  }
}
