/**
 * Web push with no payload (spec 11.12): the alert carries nothing, so there is no encryption code and
 * nothing personal leaves the server. Server only. The database is loaded when first used, so the unit
 * tests can run the sending rules without one.
 */
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { APP_URL } from "./branding";

export type PushKind = "interest" | "match" | "message";

export interface PushKey {
  /** The 65 byte uncompressed point, base64url: the form browsers and push services expect. */
  publicKey: string;
  /** PKCS8 PEM. */
  privateKey: string;
}

const PUSH_HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com"];
const PUSH_SUFFIXES = [".push.apple.com", ".notify.windows.com"];
const MESSAGE_GAP = 10 * 60_000;
export const NOTICE_WINDOW = 10 * 60_000;

/** The server later sends a request to this address, so anything but a known push service is refused. */
export function allowedEndpoint(address: unknown): address is string {
  if (typeof address !== "string" || address.length > 1000) return false;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  return PUSH_HOSTS.includes(url.hostname) || PUSH_SUFFIXES.some((end) => url.hostname.endsWith(end));
}

export function newKeyPair(): PushKey {
  const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const { x, y } = pair.publicKey.export({ format: "jwk" });
  const point = Buffer.concat([Buffer.from([4]), Buffer.from(x!, "base64url"), Buffer.from(y!, "base64url")]);
  return { publicKey: point.toString("base64url"), privateKey: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString() };
}

/** Made once and kept. Two instances starting together both read back the row that won. */
export async function serverKey(): Promise<PushKey> {
  const { prisma } = await import("./prisma");
  const found = await prisma.serverKey.findUnique({ where: { name: "push" } });
  if (found) return found;
  const made = newKeyPair();
  await prisma.$executeRaw`INSERT INTO "ServerKey" ("name", "publicKey", "privateKey") VALUES ('push', ${made.publicKey}, ${made.privateKey}) ON CONFLICT DO NOTHING`;
  return prisma.serverKey.findUniqueOrThrow({ where: { name: "push" } });
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

export function vapidHeader(endpoint: string, key: PushKey, subject: string): string {
  const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key: createPrivateKey(key.privateKey), dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${signature.toString("base64url")}, k=${key.publicKey}`;
}

export interface PushStore {
  list(userId: string): Promise<{ id: string; endpoint: string }[]>;
  key(): Promise<PushKey>;
  /** Records the alert, unless one was sent after `unlessSince`. False means do not send. */
  claim(id: string, kind: PushKind, at: Date, unlessSince: Date | null): Promise<boolean>;
  remove(id: string): Promise<unknown>;
}

const database: PushStore = {
  list: async (userId) => (await import("./prisma")).prisma.pushSubscription.findMany({ where: { userId }, select: { id: true, endpoint: true } }),
  key: serverKey,
  claim: async (id, kind, at, unlessSince) => {
    const { prisma } = await import("./prisma");
    const { count } = await prisma.pushSubscription.updateMany({
      where: { id, ...(unlessSince ? { OR: [{ lastSentAt: null }, { lastSentAt: { lte: unlessSince } }] } : {}) },
      data: { lastSentAt: at, lastKind: kind },
    });
    return count > 0;
  },
  remove: async (id) => (await import("./prisma")).prisma.pushSubscription.deleteMany({ where: { id } }),
};

/**
 * Wakes each of a user's phones. The alert is recorded before it is sent, because the phone asks what
 * it was for as soon as it arrives. Every failure is swallowed.
 */
export async function notify(userId: string, kind: PushKind, send: typeof fetch = fetch, store: PushStore = database): Promise<void> {
  try {
    const phones = await store.list(userId);
    if (!phones.length) return;
    const key = await store.key();
    await Promise.all(
      phones.map(async ({ id, endpoint }) => {
        try {
          if (!allowedEndpoint(endpoint)) return;
          const now = new Date();
          if (!(await store.claim(id, kind, now, kind === "message" ? new Date(now.getTime() - MESSAGE_GAP) : null))) return;
          const reply = await send(endpoint, {
            method: "POST",
            headers: { TTL: "86400", Authorization: vapidHeader(endpoint, key, `${APP_URL}/contact`) },
            // A redirect would leave the list of known push services.
            redirect: "manual",
            signal: AbortSignal.timeout(10_000),
          });
          if (reply.status === 404 || reply.status === 410) await store.remove(id);
        } catch {}
      })
    );
  } catch {}
}
