import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { timed } from "./slow";

/**
 * Private photo storage. Production uses Vercel Blob. Setting LOCAL_BLOB_DIR stores files on
 * disk instead, so photos can be developed and tested without touching production storage.
 */
const localDir = process.env.VERCEL ? undefined : process.env.LOCAL_BLOB_DIR;

// The Mumbai photo store, next to the app and database. Falls back to the original store's token.
const token = process.env.PHOTOS_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;

function localPath(name: string): string {
  const root = path.resolve(/*turbopackIgnore: true*/ localDir!);
  const full = path.resolve(root, name);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage path.");
  return full;
}

export async function storePhoto(name: string, bytes: Buffer, contentType: string) {
  if (localDir) {
    const file = localPath(name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
    return;
  }
  await timed("photo store", () => put(name, bytes, { access: "private", contentType, cacheControlMaxAge: 60, token }));
}

export async function deletePhotos(names: string[]) {
  if (names.length === 0) return;
  if (localDir) {
    await Promise.all(names.map((name) => rm(localPath(name), { force: true })));
    return;
  }
  await timed("photo delete", () => del(names, { token }));
}

export async function readPhoto(
  name: string
): Promise<{ body: BodyInit; contentType: string; size: number } | null> {
  if (localDir) {
    const bytes = await readFile(localPath(name)).catch(() => null);
    if (!bytes) return null;
    return { body: new Uint8Array(bytes), contentType: "image/webp", size: bytes.length };
  }
  const image = await timed("photo read", () => get(name, { access: "private", token }));
  if (!image || image.statusCode !== 200) return null;
  return { body: image.stream, contentType: image.blob.contentType, size: image.blob.size };
}
