/**
 * The Feedback page (docs/27): ideas, complaints and problem reports, with up to 3 pictures.
 *
 * Pictures are made smaller here before they are sent, so a phone photo of several megabytes
 * becomes a few hundred kilobytes and the whole message stays well under what the site's /api
 * forward accepts. Drawing a picture again also leaves its hidden details (such as where a
 * photo was taken) behind. The backend checks and draws every picture again anyway.
 */
import { accountCall } from "./account";
import type { components } from "./api-types";
import type { Locale } from "./i18n";
import { ensureOk } from "./request";

export type FeedbackKind = components["schemas"]["FeedbackIn"]["kind"];
export type FeedbackBody = components["schemas"]["FeedbackIn"];

/** In the order the dropdown lists them. */
export const KINDS: readonly FeedbackKind[] = ["problem", "complaint", "payment", "idea", "other"];

export const MAX_MESSAGE = 4000;
export const MAX_IMAGES = 3;
/** A file larger than this is not even opened: no phone photo is this large. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** The types the file picker offers and the backend accepts. */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
/** The longest side, and the most a shrunk picture may weigh before its quality is lowered. */
export const MAX_SIDE = 1600;
export const TARGET_BYTES = 700 * 1024;
const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45];

/** The Feedback page, with the kind to choose and the page the visitor was on, if known. */
export function feedbackPath(lang: Locale, kind?: FeedbackKind, from?: string): string {
  const query = new URLSearchParams();
  if (kind) query.set("kind", kind);
  if (from && isSitePath(from)) query.set("from", from);
  const text = query.toString();
  return `/${lang}/feedback${text ? `?${text}` : ""}`;
}

/** A path on this site: starts with one slash, plain characters only, no query or hash. */
const SITE_PATH = /^\/(?!\/)[A-Za-z0-9/_.~%-]*$/;
const isSitePath = (path: string) => SITE_PATH.test(path) && path.length <= 300;

/** The page named in the Feedback page's address (`?from=/en/hadahan`), if it is one. */
export function pageInAddress(search: string): string {
  const from = new URLSearchParams(search).get("from") ?? "";
  return isSitePath(from) ? from : "";
}

/** The kind named in the page's address (`?kind=payment`), if it is one. */
export function kindInAddress(search: string): FeedbackKind | null {
  const kind = new URLSearchParams(search).get("kind");
  return KINDS.find((known) => known === kind) ?? null;
}

/**
 * The page the visitor came from, when the browser says (an address typed or opened from
 * outside; moving within the site does not change it): only its path, never its query or hash
 * (a match's details can be in the query), and never another site's address.
 */
export function cameFrom(referrer: string, origin: string): string {
  try {
    const url = new URL(referrer);
    if (url.origin !== origin) return "";
    return url.pathname.endsWith("/feedback") ? "" : url.pathname;
  } catch {
    return "";
  }
}

export const isAcceptedType = (type: string) => (IMAGE_TYPES as readonly string[]).includes(type);

/** The size a picture is drawn at: its own, or smaller so its longest side is MAX_SIDE. */
export function fitWithin(width: number, height: number, side = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export class UnreadablePicture extends Error {
  constructor() {
    super("the picture could not be read");
    this.name = "UnreadablePicture";
  }
}

function blobOf(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new UnreadablePicture())), "image/jpeg", quality),
  );
}

function dataUrlOf(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new UnreadablePicture());
    reader.readAsDataURL(blob);
  });
}

/**
 * One picture, drawn again as a JPEG at most MAX_SIDE pixels long, as a `data:` address.
 * See-through parts become white, as on a page.
 */
export async function shrinkPicture(file: File): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new UnreadablePicture();
  }
  try {
    const size = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new UnreadablePicture();
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    let blob = await blobOf(canvas, QUALITIES[0]);
    for (const quality of QUALITIES.slice(1)) {
      if (blob.size <= TARGET_BYTES) break;
      blob = await blobOf(canvas, quality);
    }
    return await dataUrlOf(blob);
  } finally {
    bitmap.close();
  }
}

/**
 * Sends one message. A signed in visitor's account goes with it, so the owner can find their
 * orders; nobody is asked to sign in.
 */
export async function sendFeedback(body: FeedbackBody): Promise<string> {
  const response = await ensureOk(await accountCall("/feedback", { method: "POST", body }));
  return ((await response.json()) as components["schemas"]["FeedbackOut"]).id;
}
