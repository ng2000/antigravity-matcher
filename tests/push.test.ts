import assert from "node:assert/strict";
import { createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { allowedEndpoint, newKeyPair, notify, vapidHeader, type PushKind, type PushStore } from "../src/lib/push";

const key = newKeyPair();
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";

/** The stored 65 byte point, turned back into a key the way a push service reads it. */
function publicKeyOf(point: string) {
  const bytes = Buffer.from(point, "base64url");
  assert.equal(bytes.length, 65);
  assert.equal(bytes[0], 4);
  return createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: bytes.subarray(1, 33).toString("base64url"), y: bytes.subarray(33).toString("base64url") } });
}

test("the VAPID token is signed for the push service and expires within a day", () => {
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(vapidHeader(ENDPOINT, key, "https://sutra.example/contact"));
  assert.ok(match);
  const [, head, body, signature, k] = match;
  assert.equal(k, key.publicKey);
  assert.ok(verify("sha256", Buffer.from(`${head}.${body}`), { key: publicKeyOf(k), dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
  assert.equal(JSON.parse(Buffer.from(head, "base64url").toString()).alg, "ES256");
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "https://sutra.example/contact");
  const ahead = claims.exp - Date.now() / 1000;
  assert.ok(ahead > 11 * 3600 && ahead <= 24 * 3600);
});

test("only known push services are accepted", () => {
  for (const ok of [ENDPOINT, "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) {
    assert.ok(allowedEndpoint(ok), ok);
  }
  for (const bad of [
    "http://fcm.googleapis.com/x", "https://localhost/x", "https://127.0.0.1/x", "https://[::1]/x",
    "https://fcm.googleapis.com.example.org/x", "https://evil-push.apple.com/x", "https://push.apple.com.example.org/x",
    "https://fcm.googleapis.com:8443/x", "https://user:pw@fcm.googleapis.com/x", "https://example.org/fcm.googleapis.com",
    "not an address", "", undefined, 5,
  ]) {
    assert.equal(allowedEndpoint(bad), false, String(bad));
  }
});

function memory(phones: string[]) {
  const rows = phones.map((endpoint, i) => ({ id: `p${i}`, endpoint, lastSentAt: null as Date | null, lastKind: null as PushKind | null }));
  const store: PushStore = {
    list: async () => [...rows],
    key: async () => key,
    claim: async (id, kind, at, unlessSince) => {
      const row = rows.find((r) => r.id === id)!;
      if (unlessSince && row.lastSentAt && row.lastSentAt > unlessSince) return false;
      row.lastSentAt = at;
      row.lastKind = kind;
      return true;
    },
    remove: async (id) => rows.splice(rows.findIndex((r) => r.id === id), 1),
  };
  return { rows, store };
}

function sender(status = 201) {
  const sent: { url: string; init: RequestInit }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return new Response(null, { status });
  }) as unknown as typeof fetch;
  return { sent, send };
}

test("each kind sends one empty alert to every phone", async () => {
  for (const kind of ["interest", "match", "message"] as const) {
    const { rows, store } = memory([ENDPOINT, "https://web.push.apple.com/x"]);
    const { sent, send } = sender();
    await notify("u", kind, send, store);
    assert.deepEqual(sent.map((s) => s.url), [ENDPOINT, "https://web.push.apple.com/x"]);
    assert.equal(sent[0].init.method, "POST");
    assert.equal(sent[0].init.body, undefined);
    assert.equal(sent[0].init.redirect, "manual");
    const headers = sent[0].init.headers as Record<string, string>;
    assert.equal(headers.TTL, "86400");
    assert.ok(headers.Authorization.startsWith("vapid t="));
    assert.equal(rows[0].lastKind, kind);
    assert.ok(rows[0].lastSentAt);
  }
});

test("messages alert at most once in ten minutes", async () => {
  const { rows, store } = memory([ENDPOINT]);
  const { sent, send } = sender();
  await notify("u", "message", send, store);
  await notify("u", "message", send, store);
  assert.equal(sent.length, 1);
  await notify("u", "interest", send, store);
  assert.equal(sent.length, 2);
  rows[0].lastSentAt = new Date(Date.now() - 11 * 60_000);
  await notify("u", "message", send, store);
  assert.equal(sent.length, 3);
});

test("a gone subscription is removed and a failing sender is swallowed", async () => {
  for (const status of [404, 410]) {
    const { rows, store } = memory([ENDPOINT]);
    await notify("u", "match", sender(status).send, store);
    assert.equal(rows.length, 0);
  }
  const { rows, store } = memory([ENDPOINT]);
  await notify("u", "match", (async () => { throw new Error("offline"); }) as typeof fetch, store);
  assert.equal(rows.length, 1);
});

test("the service worker shows only the four fixed lines", () => {
  const sw = readFileSync("public/sw.js", "utf8");
  const lines = [...sw.matchAll(/"([^"\n]* on Sutra\.)"/g)].map((m) => m[1]);
  assert.deepEqual(lines, [
    "You have a new interest on Sutra.",
    "You have a new match on Sutra.",
    "You have a new message on Sutra.",
    "Something new is waiting for you on Sutra.",
  ]);
  assert.equal(sw.match(/showNotification\(/g)?.length, 1);
  assert.ok(sw.includes("showNotification(LINES[notice] || OTHER_LINE"));
  assert.ok(!/\bbody:/.test(sw));
});
