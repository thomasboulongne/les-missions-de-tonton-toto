import { describe, expect, it } from "vitest";
import {
  describeNewMission,
  describePublished,
  describeReview,
} from "./notificationResult";
import type { SavedMission } from "../types";

describe("describeReview", () => {
  it.each([
    [null, "✅ Enregistré."],
    [{ status: "sent", devices: 1 }, "✅ Enregistré. 📲 Ton neveu a été prévenu."],
    [
      { status: "sent", devices: 2 },
      "✅ Enregistré. 📲 Ton neveu a été prévenu sur 2 appareils.",
    ],
    [
      { status: "no-devices", devices: 0 },
      "✅ Enregistré. Ton neveu n'a pas activé les notifications : il le verra en ouvrant l'app.",
    ],
    [
      { status: "failed", devices: 0 },
      "✅ Enregistré. La notification n'est pas partie : il le verra en ouvrant l'app.",
    ],
    [
      { status: "off", devices: 0 },
      "✅ Enregistré. Les notifications ne sont pas configurées : il le verra en ouvrant l'app.",
    ],
  ] as const)("%j", (notification, text) => {
    expect(describeReview(notification)).toBe(text);
  });
});

describe("describeNewMission", () => {
  const mission = { id: 1, title: "x", is_draft: false } as SavedMission;

  it("explains that a queued mission comes later", () => {
    expect(
      describeNewMission({ ...mission, is_current: false, notification: null }),
    ).toBe(
      "✅ Mission créée. Ton neveu la verra quand il aura terminé les missions qui passent avant.",
    );
  });

  it("says a draft stays hidden", () => {
    expect(
      describeNewMission({
        ...mission,
        is_draft: true,
        is_current: false,
        notification: null,
      }),
    ).toBe(
      "📝 Brouillon enregistré. Ton neveu ne le verra pas tant que tu ne l'auras pas publié.",
    );
  });

  it("says whether the nephew was told", () => {
    expect(
      describeNewMission({
        ...mission,
        is_current: true,
        notification: { status: "sent", devices: 1 },
      }),
    ).toBe("✅ Mission créée. 📲 Ton neveu a été prévenu.");
    expect(
      describeNewMission({ ...mission, is_current: true, notification: null }),
    ).toBe("✅ Mission créée.");
  });
});

describe("describePublished", () => {
  const mission = { id: 1, title: "x", is_draft: false } as SavedMission;

  it("says whether the nephew sees it now and was told", () => {
    expect(
      describePublished({
        ...mission,
        is_current: true,
        notification: { status: "sent", devices: 1 },
      }),
    ).toBe("🚀 Mission publiée. 📲 Ton neveu a été prévenu.");
    expect(
      describePublished({ ...mission, is_current: false, notification: null }),
    ).toBe(
      "🚀 Mission publiée. Ton neveu la verra quand il aura terminé les missions qui passent avant.",
    );
  });
});
