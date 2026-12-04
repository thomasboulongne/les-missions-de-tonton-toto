/**
 * The image function with real sharp and an in-memory Netlify Blobs.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Context } from "@netlify/functions";
import sharp from "sharp";
import images from "../functions/images";

type Entry = { data: ArrayBuffer; metadata: Record<string, unknown> };

const stores = vi.hoisted(() => new Map<string, Map<string, Entry>>());

vi.mock("@netlify/blobs", () => ({
  getStore: (options: string | { name: string }) => {
    const name = typeof options === "string" ? options : options.name;
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      getWithMetadata: async (key: string) => store.get(key) ?? null,
      get: async (key: string) => store.get(key)?.data ?? null,
      set: async (
        key: string,
        data: ArrayBuffer,
        options?: { metadata?: Record<string, unknown> },
      ) => {
        store.set(key, { data, metadata: options?.metadata ?? {} });
      },
    };
  },
}));

const env = { ...process.env };

beforeAll(async () => {
  // No codes: the app as Thomas runs it.
  delete process.env.ADMIN_PASSWORD;
  delete process.env.FAMILY_CODE;

  const photo = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: "#33aa77" },
  })
    .jpeg()
    .toBuffer();
  stores.set(
    "images",
    new Map([
      [
        "uploads/photo.jpg",
        {
          data: photo.buffer.slice(
            photo.byteOffset,
            photo.byteOffset + photo.byteLength,
          ) as ArrayBuffer,
          metadata: { contentType: "image/jpeg" },
        },
      ],
    ]),
  );
});

afterAll(() => {
  process.env = { ...env };
});

beforeEach(() => {
  stores.delete("images-cache");
});

async function get(query: string) {
  const pending: Promise<unknown>[] = [];
  const context = {
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  } as unknown as Context;
  const response = await images(
    new Request(`https://example.com/images/uploads/photo.jpg${query}`, {
      headers: { Accept: "image/avif,image/webp,*/*" },
    }),
    context,
  );
  await Promise.all(pending);
  const body = Buffer.from(await response.arrayBuffer());
  const { width } =
    response.status === 200 ? await sharp(body).metadata() : { width: 0 };
  return { response, width };
}

const stored = () => stores.get("images-cache")?.size ?? 0;

describe("resized photos", () => {
  it("come in a few sizes, and only the app's own copies are stored", async () => {
    const first = await get("?w=300");
    expect(first.response.status).toBe(200);
    expect(first.response.headers.get("Content-Type")).toBe("image/avif");
    expect(first.response.headers.get("X-Cache")).toBe("MISS");
    expect(first.width).toBe(320);
    expect(stored()).toBe(1);

    // Any width up to the same size reuses that copy.
    const second = await get("?w=310");
    expect(second.response.headers.get("X-Cache")).toBe("HIT");
    expect(second.width).toBe(320);

    // Other combinations are resized but not stored.
    for (const query of ["?w=300&h=200", "?w=300&q=55", "?w=300&fit=contain"]) {
      const other = await get(query);
      expect(other.response.status).toBe(200);
      expect(other.response.headers.get("X-Cache")).toBe("BYPASS");
    }
    expect(stored()).toBe(1);

    // Huge sizes are capped (and never enlarge the photo).
    expect((await get("?w=99999")).width).toBe(1200);
    expect(stored()).toBe(2);
  });

  it("are kept out of search engines", async () => {
    for (const query of ["", "?w=640"]) {
      const { response } = await get(query);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    }
  });
});
