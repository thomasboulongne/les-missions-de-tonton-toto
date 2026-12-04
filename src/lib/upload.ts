import { jsonBody, request } from "./api";

/**
 * Upload a photo or video and return its URL.
 *
 * Netlify Functions accept at most ~4.5 MB per request, so:
 * - big photos are shrunk in the browser first (2000 px max), which also
 *   makes uploads from a tablet much faster;
 * - anything still over 4 MB (videos) is sent in 4 MB chunks, three at a
 *   time, each retried on failure.
 */

export const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];
export const VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
];

export const MAX_VIDEO_SIZE = 200 * 1024 * 1024;
export const MAX_IMAGE_SIZE = 25 * 1024 * 1024;
export const MAX_GIF_SIZE = 4 * 1000 * 1000;

const SINGLE_UPLOAD_LIMIT = 4_000_000;
const RESIZE_ABOVE_BYTES = 1_500_000;
const MAX_DIMENSION = 2000;
const PARALLEL_CHUNKS = 3;
const CHUNK_ATTEMPTS = 3;

export type ProgressCallback = (fraction: number) => void;

/** Returns an error message in French, or null when the file is fine. */
export function validateMediaFile(
  file: File,
  allowVideo: boolean,
): string | null {
  const isVideo = VIDEO_TYPES.includes(file.type);
  const isImage = IMAGE_TYPES.includes(file.type);
  if (!isImage && !(allowVideo && isVideo)) {
    return allowVideo
      ? "Type de fichier non supporté. Utilise une photo (JPEG, PNG, GIF, WebP) ou une vidéo (MP4, MOV, WebM)."
      : "Type de fichier non supporté. Utilise une image JPEG, PNG, GIF ou WebP.";
  }
  if (isVideo && file.size > MAX_VIDEO_SIZE) {
    return "Vidéo trop lourde (200 Mo maximum). Essaie une vidéo plus courte !";
  }
  if (file.type === "image/gif" && file.size > MAX_GIF_SIZE) {
    return "GIF trop lourd (4 Mo maximum).";
  }
  if (isImage && file.size > MAX_IMAGE_SIZE) {
    return "Image trop lourde (25 Mo maximum).";
  }
  return null;
}

/** Shrink a photo to MAX_DIMENSION, keeping its orientation. */
async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  // JPEG has no transparency: use a white background.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      0.85,
    ),
  );
}

async function prepare(file: File): Promise<Blob> {
  const resizable =
    IMAGE_TYPES.includes(file.type) && file.type !== "image/gif";
  if (!resizable || file.size <= RESIZE_ABOVE_BYTES) return file;
  try {
    const shrunk = await shrinkImage(file);
    return shrunk.size < file.size ? shrunk : file;
  } catch {
    return file; // the server resizes too
  }
}

async function singleUpload(blob: Blob, name: string): Promise<string> {
  const formData = new FormData();
  formData.append("file", blob, name);
  const { url } = await request<{ url: string }>("upload", {
    method: "POST",
    body: formData,
  });
  return url;
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= CHUNK_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

async function chunkedUpload(
  blob: Blob,
  onProgress?: ProgressCallback,
): Promise<string> {
  const { uploadId, chunkSize } = await request<{
    uploadId: string;
    chunkSize: number;
  }>(
    "upload?step=start",
    jsonBody("POST", { contentType: blob.type, size: blob.size }),
  );

  const count = Math.ceil(blob.size / chunkSize);
  let next = 0;
  let sent = 0;

  const worker = async () => {
    while (next < count) {
      const index = next++;
      const chunk = blob.slice(index * chunkSize, (index + 1) * chunkSize);
      await withRetry(() =>
        request(`upload?step=chunk&uploadId=${uploadId}&index=${index}`, {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: chunk,
        }),
      );
      sent += chunk.size;
      onProgress?.(sent / blob.size);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL_CHUNKS, count) }, worker),
  );

  const { url } = await request<{ url: string }>(
    "upload?step=complete",
    jsonBody("POST", { uploadId }),
  );
  return url;
}

export async function uploadFile(
  file: File,
  onProgress?: ProgressCallback,
): Promise<string> {
  const blob = await prepare(file);
  const url =
    blob.size <= SINGLE_UPLOAD_LIMIT
      ? await singleUpload(blob, file.name)
      : await chunkedUpload(blob, onProgress);
  onProgress?.(1);
  return url;
}

export function isVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)$/i.test(url.split("?")[0]);
}
