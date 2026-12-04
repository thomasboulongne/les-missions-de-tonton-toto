import { afterEach, describe, expect, it, vi } from "vitest";
import {
  excerpt,
  newMissionMessage,
  newSubmissionMessage,
  notify,
  pushServices,
  reviewMessage,
} from "./push";

const submission = { id: 7, mission_title: "Le Robot Danseur" };

describe("excerpt", () => {
  it("keeps short text on one line", () => {
    expect(excerpt("Il danse !\n\n  Trop bien.")).toBe("Il danse ! Trop bien.");
  });

  it("cuts long text with an ellipsis", () => {
    const text = excerpt("a".repeat(200), 20);
    expect(text).toHaveLength(20);
    expect(text.endsWith("…")).toBe(true);
  });
});

describe("reviewMessage", () => {
  const pending = { status: "pending" as const, review_notes: null };

  it("announces an approval, and the next mission when there is one", () => {
    const approved = { status: "approved" as const, review_notes: null };
    expect(reviewMessage(pending, approved, submission)).toMatchObject({
      title: "🎉 Mission validée !",
      body: "Bravo pour « Le Robot Danseur » !",
      url: "/",
      tag: "review-7",
    });
    expect(reviewMessage(pending, approved, submission, true)?.body).toBe(
      "Bravo pour « Le Robot Danseur » ! Ta prochaine mission t'attend.",
    );
  });

  it("announces advice to work on", () => {
    expect(
      reviewMessage(
        pending,
        { status: "needs_work", review_notes: "Ajoute un virage" },
        submission,
      )?.title,
    ).toBe("💪 Tonton Toto a répondu");
  });

  it("announces a new message on an answered mission", () => {
    expect(
      reviewMessage(
        { status: "approved", review_notes: "Bravo" },
        { status: "approved", review_notes: "Bravo, et quelle danse !" },
        submission,
      )?.title,
    ).toBe("💬 Nouveau message de Tonton Toto");
  });

  it.each([
    [
      "the same answer saved again",
      { status: "approved", review_notes: "Bravo" },
      { status: "approved", review_notes: "Bravo" },
    ],
    [
      "a message removed",
      { status: "approved", review_notes: "Bravo" },
      { status: "approved", review_notes: null },
    ],
    [
      "a mission moved back to pending",
      { status: "approved", review_notes: "Bravo" },
      { status: "pending", review_notes: "Bravo" },
    ],
    [
      "a note on a pending mission",
      { status: "pending", review_notes: null },
      { status: "pending", review_notes: "À regarder" },
    ],
  ] as const)("stays quiet for %s", (_name, previous, next) => {
    expect(reviewMessage(previous, next, submission)).toBeNull();
  });
});

describe("messages", () => {
  it("tells Thomas what was sent and opens the admin page", () => {
    expect(
      newSubmissionMessage({ ...submission, what_happened: "Il danse !" }),
    ).toEqual({
      title: "📬 Nouvelle mission à valider",
      body: "Le Robot Danseur : Il danse !",
      url: "/admin",
      tag: "submission-7",
    });
  });

  it("tells the nephew about a new mission", () => {
    expect(newMissionMessage({ id: 3, title: "Le Robot Peintre" })).toEqual({
      title: "🚀 Nouvelle mission !",
      body: "« Le Robot Peintre » t'attend. À toi de jouer !",
      url: "/",
      tag: "mission-3",
    });
  });
});

describe("pushServices", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("says which push services are set up", () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("VAPID_SUBJECT", "mailto:tonton@example.com");
    vi.stubEnv("APNS_KEY_ID", "");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "");
    expect(pushServices()).toEqual({ web: true, ios: false, android: false });

    vi.stubEnv("VAPID_SUBJECT", "");
    expect(pushServices().web).toBe(false);
  });
});

describe("notify", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does nothing when no push service is set up", async () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "");
    vi.stubEnv("APNS_KEY_ID", "");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "");
    const sql = vi.fn();
    const result = await notify(
      sql as never,
      "kid",
      newMissionMessage({ id: 1, title: "x" }),
    );
    expect(result).toEqual({ status: "off", devices: 0 });
    expect(sql).not.toHaveBeenCalled();
  });
});
