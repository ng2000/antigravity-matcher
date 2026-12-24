import { plainError } from "@/lib/field-errors";
import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { AVATAR_TONES, MANAGED_BY } from "@/lib/constants";
import { computeCompletionScore } from "@/lib/matching";
import { communityRule, newProfileFacts } from "@/lib/profile-tiers";
import { normalisePhone, PHONE_MESSAGE } from "@/lib/phone";
import { ageProblem, dateSchema, newProfileCode } from "@/lib/profile-rules";

export const runtime = "nodejs";

const PAGE_SIZE = 25;

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  accountName: z.string().trim().min(2).max(100).optional(),
  email: z.string().email().max(254),
  phone: z.string().trim().min(6).max(24).optional().or(z.literal("")),
  password: z.string().min(8).max(128),
  role: z.enum(["USER", "BUREAU", "ADMIN"]),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: dateSchema.optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  religion: z.string().trim().max(80).optional(),
  community: z.string().trim().max(100).optional(),
  profession: z.string().trim().max(120).optional(),
  managedByLabel: z.string().refine((v) => MANAGED_BY.includes(v), "Choose who the profile is for.").optional(),
  education: z.string().trim().max(120).optional(),
  businessName: z.string().trim().max(120).optional(),
  licenseNumber: z.string().trim().max(100).optional(),
  description: z.string().trim().max(2000).optional(),
  planTier: z.enum(["STARTER", "AGENCY_PRO"]).optional(),
}).superRefine((data, ctx) => {
  if (data.role === "USER" && !data.managedByLabel) {
    ctx.addIssue({ code: "custom", path: ["managedByLabel"], message: "Choose who the profile is for." });
  }
  if (data.role === "USER" && data.managedByLabel && data.managedByLabel !== "Self" && !data.accountName) {
    ctx.addIssue({ code: "custom", path: ["accountName"], message: "Enter the account holder's own name." });
  }
  const needsCommunity = communityRule(data.religion) === "required" && !data.community;
  if (data.role === "USER" && (!data.gender || !data.dateOfBirth || !data.city || !data.religion || needsCommunity)) {
    ctx.addIssue({ code: "custom", message: "Complete the member profile details." });
  }
  if (data.role === "USER" && data.gender && data.dateOfBirth) {
    const problem = ageProblem(data.dateOfBirth, data.gender);
    if (problem) ctx.addIssue({ code: "custom", path: ["dateOfBirth"], message: problem });
  }
  if (data.role === "BUREAU" && (!data.city || !data.state || !data.phone)) {
    ctx.addIssue({ code: "custom", message: "Bureau accounts require a phone, city, and state." });
  }
});

function parsePage(value: string | null): number {
  const parsed = Number.parseInt(value || "1", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1;
}

export async function GET(req: Request) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim().slice(0, 100);
  const role = searchParams.get("role");
  const where = {
    ...(role && ["USER", "BUREAU", "ADMIN"].includes(role) ? { role } : {}),
    ...(query
      ? {
          OR: [
            { fullName: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const total = await prisma.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(parsePage(searchParams.get("page")), totalPages);
  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      status: true,
      createdAt: true,
      candidate: {
        select: {
          id: true,
          profileCode: true,
          gender: true,
          dateOfBirth: true,
          city: true,
          state: true,
          religion: true,
          community: true,
          profession: true,
          education: true,
          contactPhone: true,
          profileStatus: true,
          verificationStatus: true,
        },
      },
      bureau: {
        select: {
          id: true,
          businessName: true,
          licenseNumber: true,
          city: true,
          state: true,
          contactPhone: true,
          contactEmail: true,
          description: true,
          approvalStatus: true,
          planTier: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  return NextResponse.json({
    users,
    pagination: { page, pageSize: PAGE_SIZE, total, totalPages },
  });
}

export async function POST(req: Request) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = createUserSchema.safeParse(body, { error: plainError });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user details.", field: parsed.error.issues[0]?.path.join(".") },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return NextResponse.json({ error: "An account with this email already exists.", field: "email" }, { status: 409 });
  }

  if (data.role === "USER" && data.phone && !normalisePhone(data.phone)) {
    return NextResponse.json({ error: PHONE_MESSAGE, field: "phone" }, { status: 400 });
  }
  // A relative's account carries its holder's name, not the name on the profile.
  const holder = data.role === "USER" && data.managedByLabel !== "Self" ? data.accountName! : data.fullName;

  try {
    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          phone: data.phone || null,
          passwordHash,
          fullName: holder,
          role: data.role,
          emailVerified: true,
        },
      });

      if (data.role === "USER") {
        const gender = data.gender!;
        // The same blanks as sign-up, plus what the administrator typed. The member answers the
        // rest, and gets partner preferences, at first run.
        const facts = {
          ...newProfileFacts(),
          userId: created.id,
          managedByLabel: data.managedByLabel!,
          fullName: data.fullName,
          gender,
          dateOfBirth: data.dateOfBirth!,
          religion: data.religion!,
          community: communityRule(data.religion) === "hidden" ? "" : data.community ?? "",
          city: data.city!,
          state: data.state || "",
          education: data.education || "",
          profession: data.profession || "",
          contactPhone: normalisePhone(data.phone),
          contactEmail: email,
        };
        await tx.candidateProfile.create({
          data: {
            ...facts,
            profileCode: newProfileCode(),
            avatarTone: AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)],
            completionScore: computeCompletionScore(facts),
          },
        });
      } else if (data.role === "BUREAU") {
        await tx.bureauProfile.create({
          data: {
            userId: created.id,
            businessName: data.businessName || `${data.fullName} Matchmakers`,
            licenseNumber: data.licenseNumber || null,
            city: data.city!,
            state: data.state!,
            description: data.description || null,
            contactPhone: data.phone!,
            contactEmail: email,
            approvalStatus: "PENDING",
            planTier: data.planTier || "STARTER",
          },
        });
      }

      return created;
    });

    await logAudit({
      actorUserId: admin.id,
      actorRole: "ADMIN",
      action: "USER_CREATED",
      entityType: "User",
      entityId: user.id,
      summary: `Admin created a ${user.role} account for ${user.email}.`,
    });

    const account = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        candidate: {
          select: {
            id: true,
            profileCode: true,
            gender: true,
            dateOfBirth: true,
            city: true,
            state: true,
            religion: true,
            community: true,
            profession: true,
            education: true,
            contactPhone: true,
            profileStatus: true,
            verificationStatus: true,
          },
        },
        bureau: {
          select: {
            id: true,
            businessName: true,
            licenseNumber: true,
            city: true,
            state: true,
            contactPhone: true,
            contactEmail: true,
            description: true,
            approvalStatus: true,
            planTier: true,
          },
        },
      },
    });

    return NextResponse.json({ user: account }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "An account with this email already exists.", field: "email" }, { status: 409 });
    }
    console.error("Admin user creation failed:", error);
    return NextResponse.json({ error: "Could not create the account." }, { status: 500 });
  }
}
