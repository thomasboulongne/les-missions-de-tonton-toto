import { randomBytes } from "node:crypto";
import { getStore } from "@netlify/blobs";
import sharp from "sharp";
import { authorize } from "../lib/auth";
import { errorResponse, handle, json, readJson } from "../lib/http";
import {
  CHUNK_SIZE,
  chunkKey,
  EXTENSIONS,
  isImageType,
  isVideoType,
  MAX_CHUNKED_IMAGE_SIZE,
  MAX_GIF_SIZE,
  MAX_SINGLE_UPLOAD,
  MAX_VIDEO_SIZE,
  mediaStore,
} from "../lib/media";
import type { MediaMetadata } from "../lib/media";
import { requireString } from "../lib/validate";

/**
 * Uploads, two ways:
 *
 * - Small files (up to ~4 MB): POST multipart/form-data with a `file`.
 * - Large files (videos, big photos): chunked.
 *     POST ?step=start    { contentType, size }  -> { uploadId, chunkSize }
 *     PUT  ?step=chunk&uploadId=…&index=N        raw bytes, chunkSize each
 *     POST ?step=complete { uploadId }           -> { url }
 *
 * Images are resized to 2000 px max and stored as WebP. Videos are stored
 * as-is, in chunks, and served back in byte ranges by the images function.
 */

// Stored images: max width/height and WebP quality.
const MAX_DIMENSION = 2000;
const UPLOAD_QUALITY = 85;

// An upload must complete within a day of starting.
const PENDING_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

interface PendingUpload {
  key: string;
  contentType: string;
  size: number;
  chunkSize: number;
  chunkCount: number;
  createdAt: number;
}

function pendingStore() {
  return getStore({ name: "uploads-pending", consistency: "strong" });
}

function newKey(contentType: string): string {
  const id = `${Date.now()}-${randomBytes(6).toString("hex")}`;
  return `uploads/${id}.${EXTENSIONS[contentType]}`;
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

/** Resize and convert to WebP, applying the photo's EXIF orientation. */
async function optimizeImage(input: Buffer): Promise<ArrayBuffer> {
  const output = await sharp(input)
    .rotate()
    .resize(MAX_DIMENSION, MAX_DIMENSION, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: UPLOAD_QUALITY })
    .toBuffer();
  return toArrayBuffer(output);
}

/** Store an image (optimized, unless it's a GIF) and return its URL. */
async function storeImage(data: Buffer, contentType: string): Promise<string> {
  const store = mediaStore();
  if (contentType === "image/gif") {
    const key = newKey(contentType);
    await store.set(key, toArrayBuffer(data), {
      metadata: { contentType } satisfies MediaMetadata,
    });
    return `/images/${key}`;
  }
  const key = newKey("image/webp");
  await store.set(key, await optimizeImage(data), {
    metadata: { contentType: "image/webp" } satisfies MediaMetadata,
  });
  return `/images/${key}`;
}

function checkTypeAndSize(contentType: string, size: number): string | null {
  if (!isImageType(contentType) && !isVideoType(contentType)) {
    return "Invalid file type. Allowed: JPEG, PNG, GIF, WebP, MP4, WebM, MOV";
  }
  if (contentType === "image/gif" && size > MAX_GIF_SIZE) {
    return "GIF too large. Maximum size is 4 MB";
  }
  if (isImageType(contentType) && size > MAX_CHUNKED_IMAGE_SIZE) {
    return "Image too large. Maximum size is 25 MB";
  }
  if (isVideoType(contentType) && size > MAX_VIDEO_SIZE) {
    return "Video too large. Maximum size is 200 MB";
  }
  return null;
}

async function singleUpload(req: Request): Promise<Response> {
  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return errorResponse(400, "No file provided");
  }
  const problem = checkTypeAndSize(file.type, file.size);
  if (problem) return errorResponse(400, problem);
  if (file.size > MAX_SINGLE_UPLOAD) {
    return errorResponse(413, "File too large for a single upload");
  }

  const data = Buffer.from(await file.arrayBuffer());
  if (isImageType(file.type)) {
    const url = await storeImage(data, file.type);
    return json({ success: true, url }, 201);
  }

  const key = newKey(file.type);
  await mediaStore().set(key, toArrayBuffer(data), {
    metadata: { contentType: file.type } satisfies MediaMetadata,
  });
  return json({ success: true, url: `/images/${key}` }, 201);
}

async function startChunkedUpload(req: Request): Promise<Response> {
  const body = await readJson(req);
  const contentType = requireString(body.contentType, "contentType", 100);
  const size = Number(body.size);
  if (!Number.isInteger(size) || size <= 0) {
    return errorResponse(400, "size must be a positive integer");
  }
  const problem = checkTypeAndSize(contentType, size);
  if (problem) return errorResponse(400, problem);

  const uploadId = randomBytes(16).toString("hex");
  const pending: PendingUpload = {
    key: newKey(contentType),
    contentType,
    size,
    chunkSize: CHUNK_SIZE,
    chunkCount: Math.ceil(size / CHUNK_SIZE),
    createdAt: Date.now(),
  };
  await pendingStore().setJSON(uploadId, pending);
  return json({ uploadId, chunkSize: CHUNK_SIZE }, 201);
}

async function loadPending(
  uploadId: string | null,
): Promise<PendingUpload | null> {
  if (!uploadId || !/^[0-9a-f]{32}$/.test(uploadId)) return null;
  const pending = (await pendingStore().get(uploadId, {
    type: "json",
  })) as PendingUpload | null;
  if (!pending || Date.now() - pending.createdAt > PENDING_UPLOAD_TTL_MS) {
    return null;
  }
  return pending;
}

function expectedChunkLength(pending: PendingUpload, index: number): number {
  return index === pending.chunkCount - 1
    ? pending.size - pending.chunkSize * (pending.chunkCount - 1)
    : pending.chunkSize;
}

async function uploadChunk(req: Request, url: URL): Promise<Response> {
  const pending = await loadPending(url.searchParams.get("uploadId"));
  if (!pending) return errorResponse(404, "Unknown or expired upload");

  const index = Number(url.searchParams.get("index"));
  if (!Number.isInteger(index) || index < 0 || index >= pending.chunkCount) {
    return errorResponse(400, "Invalid chunk index");
  }

  const data = await req.arrayBuffer();
  if (data.byteLength !== expectedChunkLength(pending, index)) {
    return errorResponse(400, "Unexpected chunk size");
  }

  await mediaStore().set(chunkKey(pending.key, index), data);
  return json({ success: true });
}

async function completeChunkedUpload(req: Request): Promise<Response> {
  const body = await readJson(req);
  const uploadId = typeof body.uploadId === "string" ? body.uploadId : null;
  const pending = await loadPending(uploadId);
  if (!pending || !uploadId) {
    return errorResponse(404, "Unknown or expired upload");
  }

  const store = mediaStore();
  const indexes = Array.from({ length: pending.chunkCount }, (_, i) => i);
  const present = await Promise.all(
    indexes.map((i) => store.getMetadata(chunkKey(pending.key, i))),
  );
  const missing = indexes.filter((i) => !present[i]);
  if (missing.length > 0) {
    return errorResponse(409, `Missing chunks: ${missing.join(", ")}`);
  }

  let url: string;
  if (isImageType(pending.contentType)) {
    // Big photos: put the pieces back together and store one optimized image.
    const parts = await Promise.all(
      indexes.map((i) =>
        store.get(chunkKey(pending.key, i), { type: "arrayBuffer" }),
      ),
    );
    const data = Buffer.concat(parts.map((part) => Buffer.from(part!)));
    url = await storeImage(data, pending.contentType);
    await Promise.all(
      indexes.map((i) => store.delete(chunkKey(pending.key, i))),
    );
  } else {
    // Videos stay in chunks. The entry under the key only describes them.
    const metadata: MediaMetadata = {
      contentType: pending.contentType,
      chunked: true,
      size: pending.size,
      chunkSize: pending.chunkSize,
      chunkCount: pending.chunkCount,
    };
    await store.set(pending.key, "", { metadata: { ...metadata } });
    url = `/images/${pending.key}`;
  }

  await pendingStore().delete(uploadId);
  return json({ success: true, url }, 201);
}

export default async (req: Request) =>
  handle("upload", async () => {
    const denied = await authorize(req, "family");
    if (denied) return denied;

    const url = new URL(req.url);
    const step = url.searchParams.get("step");

    if (req.method === "POST" && step === null) return singleUpload(req);
    if (req.method === "POST" && step === "start")
      return startChunkedUpload(req);
    if (req.method === "PUT" && step === "chunk") return uploadChunk(req, url);
    if (req.method === "POST" && step === "complete") {
      return completeChunkedUpload(req);
    }
    return errorResponse(405, "Method not allowed");
  });
