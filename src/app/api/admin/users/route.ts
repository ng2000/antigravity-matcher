import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { AVATAR_TONES } from "@/lib/constants";

export const runtime = "nodejs";

const PAGE_SIZE = 25;

function isValidPastDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    date <= new Date();
}

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().email().max(254),
  phone: z.string().trim().min(6).max(24).optional().or(z.literal("")),
  password: z.string().min(8).max(128),
  role: z.enum(["USER", "BUREAU", "ADMIN"]),
  gender: z.enum(["Male", "Female"]).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidPastDate, "Date of birth must be a valid past date.").optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  religion: z.string().trim().max(80).optional(),
  community: z.string().trim().max(100).optional(),
  profession: z.string().trim().max(120).optional(),
  education: z.string().trim().max(120).optional(),
  businessName: z.string().trim().max(120).optional(),
  licenseNumber: z.string().trim().max(100).optional(),
  description: z.string().trim().max(2000).optional(),
  planTier: z.enum(["STARTER", "AGENCY_PRO"]).optional(),
}).superRefine((data, ctx) => {
  if (data.role === "USER" && (!data.gender || !data.dateOfBirth || !data.city || !data.religion || !data.community)) {
    ctx.addIssue({ code: "custom", message: "Complete the member profile details." });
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

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user details." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  try {
    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          phone: data.phone || null,
          passwordHash,
          fullName: data.fullName,
          role: data.role,
          emailVerified: true,
        },
      });

      if (data.role === "USER") {
        const gender = data.gender!;
        const candidate = await tx.candidateProfile.create({
          data: {
            profileCode: `SUT-${randomBytes(4).toString("hex").toUpperCase()}`,
            userId: created.id,
            managedByLabel: "Self",
            fullName: data.fullName,
            gender,
            dateOfBirth: data.dateOfBirth!,
            heightCm: gender === "Male" ? 175 : 163,
            maritalStatus: "Never Married",
            religion: data.religion!,
            community: data.community!,
            motherTongue: "Hindi",
            city: data.city!,
            state: data.state || "Delhi",
            education: data.education || "B.Tech / B.E.",
            profession: data.profession || "Working Professional",
            annualIncomeLakhs: 15,
            about: "Tell potential matches about your values, career, family, and what you are looking for.",
            hobbies: JSON.stringify(["Travel", "Reading"]),
            avatarTone: AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)],
            contactPhone: data.phone || null,
            contactEmail: email,
            verificationStatus: "PENDING",
            completionScore: 60,
          },
        });
        await tx.partnerPreference.create({
          data: {
            label: `${data.fullName}'s Preferences`,
            candidateId: candidate.id,
            gender: gender === "Male" ? "Female" : "Male",
            minAge: 23,
            maxAge: 34,
            minHeightCm: 150,
            maxHeightCm: 192,
            religions: JSON.stringify([data.religion]),
            communities: JSON.stringify([]),
            cities: JSON.stringify([]),
            maritalStatuses: JSON.stringify(["Never Married"]),
            educations: JSON.stringify([]),
            diets: JSON.stringify([]),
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
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    console.error("Admin user creation failed:", error);
    return NextResponse.json({ error: "Could not create the account." }, { status: 500 });
  }
}
