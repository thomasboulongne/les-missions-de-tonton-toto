import type { Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import sharp, { type FitEnum } from "sharp";
import { authorize } from "../lib/auth";
import { errorResponse, serverError } from "../lib/http";
import {
  CHUNK_SIZE,
  chunkKey,
  mediaStore,
  parseRange,
  responseWindow,
  snapSize,
} from "../lib/media";
import type { MediaMetadata } from "../lib/media";

// Supported image formats for transformation. GIFs are served as they are:
// resizing would keep only their first frame and stop the animation.
const TRANSFORMABLE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

// Formats this function can send back
type OutputFormat = "webp" | "avif" | "jpeg" | "png" | "gif";

const DEFAULT_QUALITY = 80;

// Output format mapping
const FORMAT_MAP: Record<string, OutputFormat> = {
  webp: "webp",
  avif: "avif",
  jpeg: "jpeg",
  jpg: "jpeg",
  png: "png",
};

// Content-Type mapping
const CONTENT_TYPE_MAP: Record<string, string> = {
  webp: "image/webp",
  avif: "image/avif",
  jpeg: "image/jpeg",
  png: "image/png",
};

interface TransformOptions {
  width?: number;
  height?: number;
  quality: number;
  format?: OutputFormat;
  fit: keyof FitEnum;
}

function parseTransformOptions(
  url: URL,
  acceptHeader: string | null,
): TransformOptions {
  const params = url.searchParams;

  // Width and height are rounded up to one of a few sizes (1920px max).
  const width = snapSize(params.get("w"));
  const height = snapSize(params.get("h"));

  // Parse quality (1-100, default 80)
  const q = Number.parseInt(params.get("q") ?? "", 10);
  const quality = Number.isFinite(q)
    ? Math.min(Math.max(1, q), 100)
    : DEFAULT_QUALITY;

  // Parse fit mode
  const fitParam = params.get("fit");
  const validFits: (keyof FitEnum)[] = [
    "cover",
    "contain",
    "fill",
    "inside",
    "outside",
  ];
  const fit: keyof FitEnum =
    fitParam && validFits.includes(fitParam as keyof FitEnum)
      ? (fitParam as keyof FitEnum)
      : "cover";

  // Parse format or auto-detect from Accept header
  const f = params.get("f");
  let format: OutputFormat | undefined;

  if (f && FORMAT_MAP[f]) {
    format = FORMAT_MAP[f];
  } else if (!f) {
    // Auto-detect best format from Accept header
    if (acceptHeader?.includes("image/avif")) {
      format = "avif";
    } else if (acceptHeader?.includes("image/webp")) {
      format = "webp";
    }
    // Otherwise keep original format
  }

  return { width, height, quality, format, fit };
}

function generateCacheKey(
  originalKey: string,
  options: TransformOptions,
): string {
  const parts = [originalKey];

  if (options.width || options.height) {
    parts.push(`${options.width || "auto"}x${options.height || "auto"}`);
  }

  parts.push(`q${options.quality}`);

  if (options.format) {
    parts.push(options.format);
  }

  parts.push(options.fit);

  return `transformed/${parts.join("-")}`;
}

function needsTransformation(options: TransformOptions): boolean {
  return !!(options.width || options.height || options.format);
}

/**
 * Only the copies the app itself asks for (a width, the default quality and
 * fit) are kept, so each photo has a few dozen stored copies at most. Other
 * combinations are resized on every request.
 */
function isStored(options: TransformOptions): boolean {
  return (
    options.height === undefined &&
    options.quality === DEFAULT_QUALITY &&
    options.fit === "cover"
  );
}

// Each response stays under Netlify's 6 MB buffered response limit.
const MAX_RESPONSE_BYTES = CHUNK_SIZE;

// Uploaded media are the nephew's photos and videos: browsers may cache
// them, shared caches (the CDN) must not, since access depends on a cookie.
// Search engines must not list them.
const MEDIA_HEADERS = {
  "Cache-Control": "private, max-age=31536000, immutable",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

function rangeResponse(
  req: Request,
  size: number,
  contentType: string,
  read: (start: number, end: number) => Promise<Uint8Array>,
): Promise<Response> | Response {
  const range = parseRange(req.headers.get("range"), size);
  if (range === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: { ...MEDIA_HEADERS, "Content-Range": `bytes */${size}` },
    });
  }
  const { start, end, partial } = responseWindow(
    range,
    size,
    MAX_RESPONSE_BYTES,
  );
  return read(start, end).then(
    (bytes) =>
      new Response(bytes, {
        status: partial ? 206 : 200,
        headers: {
          ...MEDIA_HEADERS,
          "Content-Type": contentType,
          "Content-Length": String(bytes.byteLength),
          "Accept-Ranges": "bytes",
          ...(partial
            ? { "Content-Range": `bytes ${start}-${end}/${size}` }
            : {}),
        },
      }),
  );
}

/** Videos uploaded in chunks: read only the chunks covering the range. */
async function serveChunked(
  req: Request,
  key: string,
  meta: MediaMetadata,
): Promise<Response> {
  const size = meta.size ?? 0;
  const chunkSize = meta.chunkSize ?? CHUNK_SIZE;
  const store = mediaStore();

  return rangeResponse(
    req,
    size,
    meta.contentType ?? "video/mp4",
    async (start, end) => {
      const first = Math.floor(start / chunkSize);
      const last = Math.floor(end / chunkSize);
      const parts = await Promise.all(
        Array.from({ length: last - first + 1 }, (_, i) =>
          store.get(chunkKey(key, first + i), { type: "arrayBuffer" }),
        ),
      );
      if (parts.some((part) => part === null)) {
        throw new Error(`Missing chunk for ${key}`);
      }
      const joined = Buffer.concat(parts.map((part) => Buffer.from(part!)));
      const offset = start - first * chunkSize;
      return joined.subarray(offset, offset + (end - start + 1));
    },
  );
}

function extractKey(url: URL): string | null {
  // /images/uploads/<file> (or /.netlify/functions/images/uploads/<file>)
  const parts = url.pathname.split("/");
  const key = parts.slice(parts.indexOf("images") + 1).join("/");
  if (!key || key.includes("..") || !/^[A-Za-z0-9._\-/]+$/.test(key)) {
    return null;
  }
  return key;
}

export default async (req: Request, context: Context) => {
  const denied = await authorize(req, "family");
  if (denied) return denied;

  const url = new URL(req.url);
  const key = extractKey(url);
  if (!key) return errorResponse(404, "Not found");

  const options = parseTransformOptions(url, req.headers.get("Accept"));
  const transform = needsTransformation(options);
  const stored = transform && isStored(options);

  try {
    const cacheStore = getStore({
      name: "images-cache",
      siteID: process.env.SITE_ID,
    });

    // Resized versions are cached: check before loading the original.
    if (stored) {
      const cached = await cacheStore.getWithMetadata(
        generateCacheKey(key, options),
        {
          type: "arrayBuffer",
        },
      );
      if (cached) {
        const contentType =
          (cached.metadata as MediaMetadata).contentType ?? "image/jpeg";
        return new Response(cached.data, {
          headers: {
            ...MEDIA_HEADERS,
            "Content-Type": contentType,
            "X-Cache": "HIT",
          },
        });
      }
    }

    const original = await mediaStore().getWithMetadata(key, {
      type: "arrayBuffer",
    });
    if (!original) return errorResponse(404, "Not found");

    const meta = original.metadata as MediaMetadata;
    if (meta.chunked) return await serveChunked(req, key, meta);

    const contentType = meta.contentType ?? "image/jpeg";
    const data = new Uint8Array(original.data);

    // Videos and anything we don't resize: serve as stored, with ranges.
    if (!TRANSFORMABLE_TYPES.includes(contentType) || !transform) {
      return await rangeResponse(
        req,
        data.byteLength,
        contentType,
        async (start, end) => data.subarray(start, end + 1),
      );
    }

    let transformer = sharp(Buffer.from(data));
    if (options.width || options.height) {
      transformer = transformer.resize(options.width, options.height, {
        fit: options.fit,
        withoutEnlargement: true,
      });
    }

    const outputFormat =
      options.format || getFormatFromContentType(contentType);
    const outputContentType = CONTENT_TYPE_MAP[outputFormat] || contentType;
    switch (outputFormat) {
      case "webp":
        transformer = transformer.webp({ quality: options.quality });
        break;
      case "avif":
        transformer = transformer.avif({ quality: options.quality });
        break;
      case "png":
        transformer = transformer.png({
          quality: options.quality,
          compressionLevel: 9,
        });
        break;
      case "jpeg":
      default:
        transformer = transformer.jpeg({ quality: options.quality });
        break;
    }

    const output = await transformer.toBuffer();
    const body = output.buffer.slice(
      output.byteOffset,
      output.byteOffset + output.byteLength,
    ) as ArrayBuffer;

    // Cache the resized version without delaying the response.
    if (stored) {
      context.waitUntil(
        cacheStore
          .set(generateCacheKey(key, options), body, {
            metadata: { contentType: outputContentType },
          })
          .catch((error) =>
            console.error("[images] cache write failed", error),
          ),
      );
    }

    return new Response(body, {
      headers: {
        ...MEDIA_HEADERS,
        "Content-Type": outputContentType,
        "X-Cache": stored ? "MISS" : "BYPASS",
      },
    });
  } catch (error) {
    return serverError("images", error);
  }
};

function getFormatFromContentType(contentType: string): OutputFormat {
  const map: Record<string, OutputFormat> = {
    "image/jpeg": "jpeg",
    "image/png": "png",
    "image/webp": "webp",
    "image/avif": "avif",
    "image/gif": "gif",
  };
  return map[contentType] || "jpeg";
}
