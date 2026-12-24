import crypto from "crypto";
import { cookies } from "next/headers";
import { after } from "next/server";
import { prisma } from "./prisma";

export const SESSION_COOKIE = "sutra_session";
const SESSION_TTL_DAYS = 180;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

export type AppRole = "USER" | "BUREAU" | "ADMIN";

export function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function createSession(userId: string) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
    secure: process.env.NODE_ENV === "production",
  });

  return { expiresAt };
}

export async function destroySession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (rawToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashToken(rawToken) },
    });
  }
  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: {
        include: {
          candidate: {
            include: {
              preference: true,
            },
          },
          bureau: true,
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date()) {
    return null;
  }

  if (session.user.status !== "ACTIVE") {
    return null;
  }

  touchActivity(session.user.candidate);

  return session.user;
}

/** "Active recently" on profiles. One small write every ten minutes at most, after the reply has gone. */
function touchActivity(profile: { id: string; lastActiveAt: Date | null } | null) {
  if (!profile || (profile.lastActiveAt && Date.now() - profile.lastActiveAt.getTime() <= 10 * 60_000)) return;
  const now = new Date();
  profile.lastActiveAt = now;
  after(() => prisma.candidateProfile.update({ where: { id: profile.id }, data: { lastActiveAt: now }, select: { id: true } }).catch(() => null));
}

/** The signed-in member with only what the polling routes read. */
export async function getSessionMember({ touch = true } = {}) {
  const rawToken = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true,
          role: true,
          status: true,
          candidate: { select: { id: true, profileStatus: true, onboardedAt: true, lastActiveAt: true } },
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") {
    return null;
  }

  if (touch) touchActivity(session.user.candidate);
  return session.user;
}

export async function getPhotoViewer() {
  const rawToken = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true,
          role: true,
          status: true,
          candidate: { select: { id: true } },
          bureau: { select: { id: true, approvalStatus: true } },
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") {
    return null;
  }

  return session.user;
}

/** Signs out every device except the one making this request. */
export async function destroyOtherSessions(userId: string) {
  const rawToken = (await cookies()).get(SESSION_COOKIE)?.value;
  await prisma.session.deleteMany({
    where: { userId, ...(rawToken ? { NOT: { tokenHash: hashToken(rawToken) } } : {}) },
  });
}

export function dashboardPathForRole(role: string): string {
  if (role === "ADMIN") return "/admin";
  if (role === "BUREAU") return "/bureau";
  return "/dashboard";
}

export async function logAudit(params: {
  actorUserId?: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: params.actorUserId ?? null,
        actorRole: params.actorRole,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        summary: params.summary,
      },
    });
  } catch {
    // Non-blocking audit log
  }
}
