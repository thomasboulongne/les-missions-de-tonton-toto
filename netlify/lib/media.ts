/**
 * Shared rules for uploaded media.
 *
 * Netlify Functions accept at most ~4.5 MB of binary request body and
 * return at most 6 MB buffered, so large files (videos) are uploaded in
 * chunks and served back in byte ranges, which is also what <video>
 * players request (iOS Safari will not play a video without range
 * support).
 */
import { getStore } from "@netlify/blobs";

export const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;

export const VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
] as const;

/** Extensions come from the checked content type, never the file name. */
export const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-m4v": "m4v",
};

/** Largest body sent in one request: under the 4.5 MB binary limit. */
export const CHUNK_SIZE = 4_000_000;
/** A single (non-chunked) upload must fit in one request. */
export const MAX_SINGLE_UPLOAD = 4_400_000;
export const MAX_VIDEO_SIZE = 200 * 1024 * 1024;
/** Chunked images are reassembled and optimized in one function call. */
export const MAX_CHUNKED_IMAGE_SIZE = 25 * 1024 * 1024;
/** GIFs are stored as-is and served whole, so they must fit a response. */
export const MAX_GIF_SIZE = MAX_SINGLE_UPLOAD;

export function isImageType(type: string): boolean {
  return (IMAGE_TYPES as readonly string[]).includes(type);
}

export function isVideoType(type: string): boolean {
  return (VIDEO_TYPES as readonly string[]).includes(type);
}

export interface MediaMetadata {
  contentType?: string;
  /** Set on videos stored as CHUNK_SIZE pieces under chunkKey(). */
  chunked?: boolean;
  size?: number;
  chunkSize?: number;
  chunkCount?: number;
}

export function chunkKey(key: string, index: number): string {
  return `chunks/${key}/${String(index).padStart(5, "0")}`;
}

/**
 * The store holding originals. Strong consistency so a file can be shown
 * (and its chunks found) right after it was uploaded.
 */
export function mediaStore() {
  return getStore({
    name: "images",
    siteID: process.env.SITE_ID,
    consistency: "strong",
  });
}

export type ByteRange = { start: number; end: number };

/**
 * Parse a single HTTP Range header ("bytes=0-", "bytes=100-199",
 * "bytes=-500"). Returns null when there is no usable range (serve from
 * the start) and "unsatisfiable" when it starts past the end.
 */
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | null | "unsatisfiable" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null; // multiple or malformed ranges: ignore
  const [, startText, endText] = match;

  if (startText === "") {
    if (endText === "") return null;
    const suffix = Number(endText);
    if (suffix === 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(startText);
  if (start >= size) return "unsatisfiable";
  const end = endText === "" ? size - 1 : Math.min(Number(endText), size - 1);
  if (end < start) return null;
  return { start, end };
}

/**
 * The bytes to send for a request: at most `maxLength` bytes, so the
 * response stays under the buffered response limit. Players ask for the
 * rest with further range requests.
 */
export function responseWindow(
  range: ByteRange | null,
  size: number,
  maxLength: number,
): ByteRange & { partial: boolean } {
  const start = range?.start ?? 0;
  const requestedEnd = range?.end ?? size - 1;
  const end = Math.min(requestedEnd, start + maxLength - 1);
  const partial = range !== null || end < size - 1;
  return { start, end, partial };
}

// Resized photos come in these widths (and heights) only, so a handful of
// copies per photo serves every screen, and nobody can fill the cache by
// asking for one copy per pixel.
export const RESIZE_SIZES = [160, 320, 480, 640, 800, 1024, 1280, 1600, 1920];

/**
 * A requested width or height, rounded up to the next size in
 * RESIZE_SIZES (the largest one at most), or undefined when not given.
 */
export function snapSize(value: string | null): number | undefined {
  if (value === null) return undefined;
  const size = Number.parseInt(value, 10);
  if (!Number.isFinite(size) || size <= 0) return undefined;
  return (
    RESIZE_SIZES.find((step) => step >= size) ??
    RESIZE_SIZES[RESIZE_SIZES.length - 1]
  );
}
