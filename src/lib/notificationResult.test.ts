import { describe, expect, it } from "vitest";
import { describeNewMission, describeReview } from "./notificationResult";
import type { CreatedMission } from "../types";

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
  const mission = { id: 1, title: "x" } as CreatedMission;

  it("explains that a queued mission comes later", () => {
    expect(
      describeNewMission({ ...mission, is_current: false, notification: null }),
    ).toBe(
      "✅ Mission créée. Ton neveu la verra quand il aura terminé sa mission en cours.",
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
