/** This phone's side of notifications (spec 9.9). Browser only. */
import { request } from "./client";

/** Whose alerts this phone was last turned on for, so another member does not see the switch as on. */
const OWNER = "sutra:pushOwner";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function subscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushIsOn(memberId: string): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    return window.localStorage.getItem(OWNER) === memberId && Boolean(await subscription());
  } catch {
    return false;
  }
}

/** If this phone's switch is on, makes sure the server still has it. */
export async function keepPush(memberId: string): Promise<void> {
  try {
    if (!(await pushIsOn(memberId))) return;
    await request("/api/push/subscribe", { method: "POST", json: { endpoint: await pushEndpoint() } });
  } catch {}
}

/** Call only from a tap: this is where the browser asks its permission question. */
export async function turnPushOn(memberId: string): Promise<NotificationPermission> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  const { publicKey } = await request<{ publicKey: string }>("/api/push/key");
  const registration = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const made = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await request("/api/push/subscribe", { method: "POST", json: { endpoint: made.endpoint } });
  window.localStorage.setItem(OWNER, memberId);
  return permission;
}

export async function turnPushOff(): Promise<void> {
  const current = await subscription();
  if (!current) return;
  await request("/api/push/subscribe", { method: "DELETE", json: { endpoint: current.endpoint } });
  await current.unsubscribe();
}

/** The address to send with a sign-out. */
export async function pushEndpoint(): Promise<string | undefined> {
  return (await subscription().catch(() => null))?.endpoint;
}

/** After the server has forgotten this phone. */
export async function forgetPush(): Promise<void> {
  try {
    window.localStorage.removeItem(OWNER);
    await (await subscription())?.unsubscribe();
  } catch {}
}
