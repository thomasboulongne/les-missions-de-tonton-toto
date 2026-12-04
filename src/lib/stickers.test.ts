import { describe, expect, it } from "vitest";
import { stickerFor } from "./stickers";

describe("stickerFor", () => {
  it("gives each of the first 30 missions its own sticker", () => {
    const stickers = Array.from({ length: 30 }, (_, i) => stickerFor(i + 1));
    expect(new Set(stickers).size).toBe(30);
    expect(stickerFor(1)).toBe("🦖");
  });

  it("always gives a mission the same sticker, and comes round again", () => {
    expect(stickerFor(7)).toBe(stickerFor(7));
    expect(stickerFor(31)).toBe(stickerFor(1));
    expect(stickerFor(0)).toBe(stickerFor(30));
  });
});
