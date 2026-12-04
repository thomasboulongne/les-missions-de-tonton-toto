/**
 * The functions against a real Postgres database, with web-push mocked.
 *
 * Runs when TEST_DATABASE_URL points at a scratch database (CI starts a
 * Postgres service for it); skipped otherwise. Every table in that database
 * is dropped and recreated.
 */
import { readFileSync } from "node:fs";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createSessionToken, SESSION_COOKIE } from "../lib/auth";
import { closePool, query, TEST_DATABASE_URL } from "./pg-sql";
import missions from "../functions/missions";
import submissions from "../functions/submissions";
import pushSubscriptions from "../functions/push-subscriptions";

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification },
}));

vi.mock("@neondatabase/serverless", async () => {
  const { pgSql } = await import("./pg-sql");
  return { neon: () => pgSql() };
});

const config = { secret: "test-secret", adminPassword: "pw", familyCode: "code" };
const env = { ...process.env };

type Handler = (req: Request) => Promise<Response>;

/** The fields these tests read from responses. */
interface Body {
  id: number;
  title: string;
  status: string;
  review_notes: string | null;
  notification: unknown;
  [field: string]: unknown;
}

async function call(
  handler: Handler,
  path: string,
  method: string,
  role: "admin" | "kid",
  body?: unknown,
) {
  const response = await handler(
    new Request(`https://example.com/.netlify/functions/${path}`, {
      method,
      headers: {
        cookie: `${SESSION_COOKIE}=${createSessionToken(config, role)}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  return { status: response.status, body: (await response.json()) as Body };
}

const kidDevice = {
  endpoint: "https://push.example/kid",
  keys: { p256dh: "kid-key", auth: "kid-auth" },
};
const thomasDevice = {
  endpoint: "https://push.example/thomas",
  keys: { p256dh: "thomas-key", auth: "thomas-auth" },
};

/** The notifications web-push was asked to send, oldest first. */
function pushes() {
  return sendNotification.mock.calls.map(([subscription, payload]) => ({
    endpoint: (subscription as { endpoint: string }).endpoint,
    ...JSON.parse(payload as string),
  }));
}

async function addMission(title: string, createdAt: string): Promise<number> {
  const [row] = await query(
    `INSERT INTO missions (title, story, objective, difficulty, created_at)
     VALUES ($1, 'Une histoire', 'Un objectif', 'easy', $2) RETURNING id`,
    [title, createdAt],
  );
  return row.id;
}

async function addSubmission(
  missionId: number,
  status = "pending",
  notes: string | null = null,
): Promise<number> {
  const reviewed = status !== "pending";
  const [row] = await query(
    `INSERT INTO submissions (mission_id, what_happened, status, review_notes, reviewed, reviewed_at)
     VALUES ($1, 'Ça marche', $2, $3, $4, $5)
     RETURNING id`,
    [missionId, status, notes, reviewed, reviewed ? new Date() : null],
  );
  return row.id;
}

async function submission(id: number) {
  const [row] = await query(`SELECT * FROM submissions WHERE id = $1`, [id]);
  return row;
}

async function subscribeDevices() {
  expect(
    (await call(pushSubscriptions, "push-subscriptions", "POST", "kid", kidDevice))
      .status,
  ).toBe(201);
  expect(
    (
      await call(
        pushSubscriptions,
        "push-subscriptions",
        "POST",
        "admin",
        thomasDevice,
      )
    ).status,
  ).toBe(201);
}

describe.skipIf(!TEST_DATABASE_URL)("with a database", () => {
  beforeAll(async () => {
    Object.assign(process.env, {
      SESSION_SECRET: config.secret,
      ADMIN_PASSWORD: config.adminPassword,
      FAMILY_CODE: config.familyCode,
      DATABASE_URL: "postgres://mocked",
      VAPID_PUBLIC_KEY: "public",
      VAPID_PRIVATE_KEY: "private",
      VAPID_SUBJECT: "mailto:tonton@example.com",
    });
    await query(
      "DROP TABLE IF EXISTS push_subscriptions, submissions, missions CASCADE",
    );
    // The push_subscriptions table as production has it, before devices
    // had a role, with the nephew's tablet already subscribed.
    await query(`
      CREATE TABLE push_subscriptions (
        id SERIAL PRIMARY KEY,
        endpoint TEXT UNIQUE NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    await query(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth)
       VALUES ('https://push.example/tablet', 'k', 'a')`,
    );
    await query(
      readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8"),
    );
  });

  afterAll(async () => {
    await closePool();
    process.env = { ...env };
  });

  beforeEach(() => {
    sendNotification.mockReset();
    sendNotification.mockResolvedValue({ statusCode: 201 });
  });

  it("adds the role column to an existing database, keeping devices as the nephew's", async () => {
    const { status, body } = await call(
      pushSubscriptions,
      "push-subscriptions",
      "GET",
      "admin",
    );
    expect(status).toBe(200);
    expect(body).toEqual({ kid: 1, admin: 0 });
  });

  describe("", () => {
    beforeEach(async () => {
      await query(
        "TRUNCATE push_subscriptions, submissions, missions RESTART IDENTITY CASCADE",
      );
    });

    it("stores each device with the role of its session", async () => {
      await subscribeDevices();
      expect(
        (await call(pushSubscriptions, "push-subscriptions", "GET", "admin"))
          .body,
      ).toEqual({ kid: 1, admin: 1 });

      // Thomas logs in on the tablet: it now gets his notifications.
      await call(pushSubscriptions, "push-subscriptions", "POST", "admin", kidDevice);
      expect(
        (await call(pushSubscriptions, "push-subscriptions", "GET", "admin"))
          .body,
      ).toEqual({ kid: 0, admin: 2 });

      await call(pushSubscriptions, "push-subscriptions", "DELETE", "admin", {
        endpoint: kidDevice.endpoint,
      });
      expect(
        (await call(pushSubscriptions, "push-subscriptions", "GET", "admin"))
          .body,
      ).toEqual({ kid: 0, admin: 1 });
    });

    it("tells Thomas, and only Thomas, about a new submission", async () => {
      const missionId = await addMission("Le Robot Danseur", "2026-01-01");
      await subscribeDevices();

      const { status, body } = await call(submissions, "submissions", "POST", "kid", {
        mission_id: missionId,
        what_happened: "Il danse !\n\nTrop bien.",
      });

      expect(status).toBe(201);
      expect(body).toMatchObject({
        mission_id: missionId,
        mission_title: "Le Robot Danseur",
        status: "pending",
      });
      expect(pushes()).toEqual([
        {
          endpoint: thomasDevice.endpoint,
          title: "📬 Nouvelle mission à valider",
          body: "Le Robot Danseur : Il danse ! Trop bien.",
          url: "/admin",
          tag: `submission-${body.id}`,
        },
      ]);
    });

    it("refuses a submission for a mission that does not exist", async () => {
      const { status } = await call(submissions, "submissions", "POST", "kid", {
        mission_id: 999,
        what_happened: "Hein ?",
      });
      expect(status).toBe(400);
      expect(pushes()).toEqual([]);
    });

    it("tells the nephew when his mission is approved, keeping Thomas's message", async () => {
      const first = await addMission("Mission 1", "2026-01-01");
      await addMission("Mission 2", "2026-01-02");
      const id = await addSubmission(first, "pending", "Bien joué");
      await subscribeDevices();

      const { status, body } = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "approved",
      });

      expect(status).toBe(200);
      expect(body).toMatchObject({
        status: "approved",
        reviewed: true,
        review_notes: "Bien joué",
        mission_title: "Mission 1",
        notification: { status: "sent", devices: 1 },
      });
      expect(body.reviewed_at).toBeTruthy();
      expect(pushes()).toEqual([
        {
          endpoint: kidDevice.endpoint,
          title: "🎉 Mission validée !",
          body: "Bravo pour « Mission 1 » ! Ta prochaine mission t'attend.",
          url: "/",
          tag: `review-${id}`,
        },
      ]);

      // The next mission is now the current one.
      const current = await call(missions, "missions?current=true", "GET", "kid");
      expect(current.body.title).toBe("Mission 2");
    });

    it("only bothers the nephew when the answer changes", async () => {
      const missionId = await addMission("Mission 1", "2026-01-01");
      const id = await addSubmission(missionId);
      await subscribeDevices();

      await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "needs_work",
        review_notes: "Ajoute un virage",
      });
      expect(pushes().map((p) => p.title)).toEqual(["💪 Tonton Toto a répondu"]);
      const reviewedAt = (await submission(id)).reviewed_at;

      // Saving the same answer again: nothing new for him.
      const again = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "needs_work",
        review_notes: "Ajoute un virage",
      });
      expect(again.body.notification).toBeNull();
      expect((await submission(id)).reviewed_at).toEqual(reviewedAt);
      expect(pushes()).toHaveLength(1);

      // A new message: he hears about it, and his app shows it as unread.
      const edited = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "needs_work",
        review_notes: "Ajoute un virage à gauche",
      });
      expect(edited.body.notification).toEqual({ status: "sent", devices: 1 });
      expect(pushes()[1].title).toBe("💬 Nouveau message de Tonton Toto");
      expect((await submission(id)).reviewed_at.getTime()).toBeGreaterThan(
        reviewedAt.getTime(),
      );

      // Back to "pending": no notification, no longer reviewed.
      const reopened = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "pending",
      });
      expect(reopened.body.notification).toBeNull();
      expect(reopened.body).toMatchObject({
        status: "pending",
        reviewed: false,
        reviewed_at: null,
        review_notes: "Ajoute un virage à gauche",
      });
      expect(pushes()).toHaveLength(2);

      // An empty message removes it.
      const cleared = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        review_notes: "",
      });
      expect(cleared.body.review_notes).toBeNull();
    });

    it("forgets devices that turned notifications off", async () => {
      const missionId = await addMission("Mission 1", "2026-01-01");
      const id = await addSubmission(missionId);
      await subscribeDevices();
      sendNotification.mockRejectedValue(
        Object.assign(new Error("Gone"), { statusCode: 410 }),
      );

      const { body } = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "approved",
      });

      expect(body.notification).toEqual({ status: "no-devices", devices: 0 });
      expect(
        (await call(pushSubscriptions, "push-subscriptions", "GET", "admin"))
          .body,
      ).toEqual({ kid: 0, admin: 1 });
    });

    it("reports a push service failure without failing the review", async () => {
      const missionId = await addMission("Mission 1", "2026-01-01");
      const id = await addSubmission(missionId);
      await subscribeDevices();
      sendNotification.mockRejectedValue(
        Object.assign(new Error("Server error"), { statusCode: 500 }),
      );

      const { status, body } = await call(submissions, "submissions", "PATCH", "admin", {
        id,
        status: "approved",
      });

      expect(status).toBe(200);
      expect(body.status).toBe("approved");
      expect(body.notification).toEqual({ status: "failed", devices: 0 });
    });

    it("says when notifications are not configured", async () => {
      const missionId = await addMission("Mission 1", "2026-01-01");
      const id = await addSubmission(missionId);
      await subscribeDevices();
      const privateKey = process.env.VAPID_PRIVATE_KEY;
      delete process.env.VAPID_PRIVATE_KEY;

      try {
        const { body } = await call(submissions, "submissions", "PATCH", "admin", {
          id,
          status: "approved",
        });
        expect(body.notification).toEqual({ status: "off", devices: 0 });
        expect(sendNotification).not.toHaveBeenCalled();
      } finally {
        process.env.VAPID_PRIVATE_KEY = privateKey;
      }
    });

    it("announces a new mission only when it is the one the nephew will see", async () => {
      await subscribeDevices();
      const mission = {
        title: "Le Robot Peintre",
        story: "Une histoire",
        objective: "Dessine un carré",
        constraints: ["Quatre côtés"],
        success_criteria: ["Un carré"],
        difficulty: "easy",
        notify_kid: true,
      };

      const first = await call(missions, "missions", "POST", "admin", mission);
      expect(first.status).toBe(201);
      expect(first.body).toMatchObject({
        title: "Le Robot Peintre",
        is_current: true,
        notification: { status: "sent", devices: 1 },
      });
      expect(pushes()).toEqual([
        {
          endpoint: kidDevice.endpoint,
          title: "🚀 Nouvelle mission !",
          body: "« Le Robot Peintre » t'attend. À toi de jouer !",
          url: "/",
          tag: `mission-${first.body.id}`,
        },
      ]);

      // He is still busy with the first one: this one waits its turn.
      const second = await call(missions, "missions", "POST", "admin", {
        ...mission,
        title: "Le Robot Musicien",
      });
      expect(second.body).toMatchObject({ is_current: false, notification: null });
      expect(pushes()).toHaveLength(1);

      // Unticked: no notification even when it is current.
      await query("DELETE FROM missions");
      const quiet = await call(missions, "missions", "POST", "admin", {
        ...mission,
        notify_kid: false,
      });
      expect(quiet.body).toMatchObject({ is_current: true, notification: null });
      expect(pushes()).toHaveLength(1);
    });

    it("updates only the mission fields that are sent, and clears with null", async () => {
      const id = await addMission("Mission 1", "2026-01-01");
      await query("UPDATE missions SET hint1 = 'Un indice' WHERE id = $1", [id]);

      const renamed = await call(missions, "missions", "PATCH", "admin", {
        id,
        title: "Mission renommée",
      });
      expect(renamed.body).toMatchObject({
        title: "Mission renommée",
        story: "Une histoire",
        hint1: "Un indice",
      });

      const cleared = await call(missions, "missions", "PATCH", "admin", {
        id,
        hint1: null,
      });
      expect(cleared.body.hint1).toBeNull();
    });
  });
});
