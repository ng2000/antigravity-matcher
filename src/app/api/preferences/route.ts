import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ownClient } from "@/lib/visibility";

export const runtime = "nodejs";

const prefSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1).max(120).optional(),
  forClientName: z.string().max(120).nullable().optional(),
  forClientId: z.string().max(60).nullable().optional(),
  gender: z.enum(["Male", "Female", "Any"]).optional(),
  minAge: z.number().int().min(18).max(75).optional(),
  maxAge: z.number().int().min(18).max(80).optional(),
  minHeightCm: z.number().int().min(120).max(220).optional(),
  maxHeightCm: z.number().int().min(120).max(220).optional(),
  minIncomeLakhs: z.number().int().min(0).max(500).optional(),
  religions: z.array(z.string().max(100)).max(60).optional(),
  communities: z.array(z.string().max(100)).max(60).optional(),
  cities: z.array(z.string().max(100)).max(60).optional(),
  maritalStatuses: z.array(z.string().max(100)).max(60).optional(),
  educations: z.array(z.string().max(100)).max(60).optional(),
  diets: z.array(z.string().max(100)).max(60).optional(),
  mustHaveReligion: z.boolean().optional(),
  mustHaveLocation: z.boolean().optional(),
})
  // Checked against what will be stored: an end that is left out takes its default.
  .refine((d) => (d.minAge ?? 22) <= (d.maxAge ?? 35), "The youngest age can't be above the oldest.")
  .refine((d) => (d.minHeightCm ?? 150) <= (d.maxHeightCm ?? 195), "The minimum height can't be above the maximum.");

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (user.role === "USER" && user.candidate) {
    const preference = await prisma.partnerPreference.findUnique({
      where: { candidateId: user.candidate.id },
    });
    return NextResponse.json({ preference });
  }

  if (user.role === "BUREAU" && user.bureau) {
    const presets = await prisma.partnerPreference.findMany({
      where: { bureauId: user.bureau.id },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ presets });
  }

  return NextResponse.json({ presets: [] });
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.candidate) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await readJson(req);
  const parsed = prefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check your preferences." }, { status: 400 });
  }

  const d = parsed.data;
  // Only a bureau's brief is for a client, and only for one of its own.
  if (d.forClientId && !(user.bureau && (await ownClient(user.bureau.id, d.forClientId)))) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }
  const payload = {
    label: d.label || `${user.candidate.fullName}'s Preferences`,
    gender: d.gender ?? "Any",
    minAge: d.minAge ?? 22,
    maxAge: d.maxAge ?? 35,
    minHeightCm: d.minHeightCm ?? 150,
    maxHeightCm: d.maxHeightCm ?? 195,
    minIncomeLakhs: d.minIncomeLakhs ?? 0,
    religions: JSON.stringify(d.religions ?? []),
    communities: JSON.stringify(d.communities ?? []),
    cities: JSON.stringify(d.cities ?? []),
    maritalStatuses: JSON.stringify(d.maritalStatuses ?? []),
    educations: JSON.stringify(d.educations ?? []),
    diets: JSON.stringify(d.diets ?? []),
    mustHaveReligion: d.mustHaveReligion ?? false,
    mustHaveLocation: d.mustHaveLocation ?? false,
  };

  const preference = await prisma.partnerPreference.upsert({
    where: { candidateId: user.candidate.id },
    update: payload,
    create: { ...payload, candidateId: user.candidate.id },
  });

  return NextResponse.json({ preference });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Only marriage bureaus can save preference presets." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = prefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the preset." }, { status: 400 });
  }

  const d = parsed.data;
  const client = d.forClientId ? await ownClient(user.bureau.id, d.forClientId) : null;
  if (d.forClientId && !client) return NextResponse.json({ error: "Client not found." }, { status: 404 });
  const payload = {
    label: d.label?.trim() || "Saved Search Preset",
    // The name follows the chosen client. A request that says nothing keeps the stored one.
    forClientId: d.forClientId,
    forClientName: client?.fullName ?? d.forClientName ?? null,
    bureauId: user.bureau.id,
    gender: d.gender ?? "Any",
    minAge: d.minAge ?? 22,
    maxAge: d.maxAge ?? 35,
    minHeightCm: d.minHeightCm ?? 150,
    maxHeightCm: d.maxHeightCm ?? 195,
    minIncomeLakhs: d.minIncomeLakhs ?? 0,
    religions: JSON.stringify(d.religions ?? []),
    communities: JSON.stringify(d.communities ?? []),
    cities: JSON.stringify(d.cities ?? []),
    maritalStatuses: JSON.stringify(d.maritalStatuses ?? []),
    educations: JSON.stringify(d.educations ?? []),
    diets: JSON.stringify(d.diets ?? []),
    mustHaveReligion: d.mustHaveReligion ?? false,
    mustHaveLocation: d.mustHaveLocation ?? false,
  };

  if (d.id && !(await prisma.partnerPreference.findFirst({ where: { id: d.id, bureauId: user.bureau.id } }))) {
    return NextResponse.json({ error: "Preset not found." }, { status: 404 });
  }
  const preset = d.id
    ? await prisma.partnerPreference.update({
        where: { id: d.id, bureauId: user.bureau.id },
        data: payload,
      })
    : await prisma.partnerPreference.create({ data: payload });

  return NextResponse.json({ preset });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing preset id." }, { status: 400 });

  await prisma.partnerPreference.deleteMany({
    where: { id, bureauId: user.bureau.id },
  });

  return NextResponse.json({ ok: true });
}
