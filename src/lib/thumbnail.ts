import sharp from "sharp";

/** The small copy of a photo, for avatars, cards and rows. Never made from, or in place of, the blurred copy. */
export function makeThumb(original: Buffer): Promise<Buffer> {
  return sharp(original).resize({ width: 480, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
}

/** Where a photo's small copy is kept, beside the original. */
export function thumbPathFor(pathname: string): string {
  return pathname.replace(/(\.\w+)?$/, "-thumb.webp");
}
