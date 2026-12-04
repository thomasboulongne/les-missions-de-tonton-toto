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

/** `role` null: no login at all. */
async function call(
  handler: Handler,
  path: string,
  method: string,
  role: "admin" | "kid" | null,
  body?: unknown,
) {
  const response = await handler(
    new Request(`https://example.com/.netlify/functions/${path}`, {
      method,
      headers: {
        ...(role
          ? { cookie: `${SESSION_COOKIE}=${createSessionToken(config, role)}` }
          : {}),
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

/** What `role` gets from GET `path` on missions, as [title, ...picked]. */
async function missionList(
  path: string,
  role: "admin" | "kid",
  ...picked: string[]
) {
  const { status, body } = await call(missions, path, "GET", role);
  expect(status).toBe(200);
  return (body as unknown as Body[]).map((mission) =>
    picked.length === 0
      ? mission.title
      : [mission.title, ...picked.map((field) => mission[field])],
  );
}

const newMission = {
  title: "Le Robot Peintre",
  story: "Une histoire",
  objective: "Dessine un carré",
  constraints: ["Quatre côtés"],
  success_criteria: ["Un carré"],
  difficulty: "easy",
};

/** Creates a mission the way Thomas does, without notifying anyone. */
async function postMission(fields: Record<string, unknown>) {
  const response = await call(missions, "missions", "POST", "admin", {
    ...newMission,
    notify_kid: false,
    ...fields,
  });
  expect(response.status).toBe(201);
  return response.body;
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

/** Registers a device the way the app does, as `role` with that login. */
async function subscribe(
  device: typeof kidDevice,
  role: "admin" | "kid" | null,
  login: "admin" | "kid" | null = role,
) {
  return call(pushSubscriptions, "push-subscriptions", "POST", login, {
    ...device,
    ...(role ? { role } : {}),
  });
}

async function devices() {
  return (await call(pushSubscriptions, "push-subscriptions", "GET", "admin"))
    .body;
}

async function subscribeDevices() {
  expect((await subscribe(kidDevice, "kid")).status).toBe(201);
  expect((await subscribe(thomasDevice, "admin")).status).toBe(201);
}

/** Runs `test` without ADMIN_PASSWORD and FAMILY_CODE, as Thomas uses the app. */
async function withoutCodes(test: () => Promise<void>) {
  delete process.env.ADMIN_PASSWORD;
  delete process.env.FAMILY_CODE;
  try {
    await test();
  } finally {
    process.env.ADMIN_PASSWORD = config.adminPassword;
    process.env.FAMILY_CODE = config.familyCode;
  }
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
    // The missions table as production has it, before missions had an
    // order and drafts.
    await query(`
      CREATE TABLE missions (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        story TEXT NOT NULL,
        objective TEXT NOT NULL,
        constraints TEXT[] NOT NULL DEFAULT '{}',
        success_criteria TEXT[] NOT NULL DEFAULT '{}',
        difficulty VARCHAR(20) NOT NULL CHECK (difficulty IN ('easy', 'tricky', 'expert')),
        banner_image_url TEXT,
        setup_image_url TEXT,
        hint1 TEXT,
        hint2 TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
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
    // Missions saved by the old app, the first one done.
    await addMission("Deuxième", "2026-01-02");
    const first = await addMission("Première", "2026-01-01");
    await addMission("Troisième", "2026-01-03");
    await addSubmission(first, "approved");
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

  it("orders the existing missions as they were created", async () => {
    expect(
      await missionList("missions", "kid", "position", "is_draft", "is_current"),
    ).toEqual([
      ["Première", 1, false, false],
      ["Deuxième", 2, false, true],
      ["Troisième", 3, false, false],
    ]);
    // A new mission goes after them.
    const added = await postMission({ title: "Quatrième" });
    expect(added).toMatchObject({ position: 4, is_current: false });
  });

  describe("", () => {
    beforeEach(async () => {
      await query(
        "TRUNCATE push_subscriptions, submissions, missions RESTART IDENTITY CASCADE",
      );
    });

    it("stores each device with the role it asks for", async () => {
      await subscribeDevices();
      expect(await devices()).toEqual({ kid: 1, admin: 1 });

      // Thomas turns his notifications on from the tablet: it now gets his.
      const { body } = await subscribe(kidDevice, "admin");
      expect(body.role).toBe("admin");
      expect(await devices()).toEqual({ kid: 0, admin: 2 });

      await call(pushSubscriptions, "push-subscriptions", "DELETE", "admin", {
        endpoint: kidDevice.endpoint,
      });
      expect(await devices()).toEqual({ kid: 0, admin: 1 });
    });

    it("keeps a device's role when it registers again without one", async () => {
      await subscribeDevices();

      // A device that doesn't know its role (its storage was cleared).
      const again = await subscribe(thomasDevice, null, "kid");
      expect(again).toMatchObject({ status: 201, body: { role: "admin" } });

      // A new device without a role gets the role of its login.
      const tablet = { ...kidDevice, endpoint: "https://push.example/new" };
      expect((await subscribe(tablet, null, "kid")).body.role).toBe("kid");
      const phone = { ...kidDevice, endpoint: "https://push.example/phone" };
      expect((await subscribe(phone, null, "admin")).body.role).toBe("admin");
      expect(await devices()).toEqual({ kid: 2, admin: 2 });
    });

    it("keeps the role of a subscription the browser renewed", () =>
      withoutCodes(async () => {
        await subscribe(kidDevice, "kid", null);
        await subscribe(thomasDevice, "admin", null);

        // What the service worker sends after `pushsubscriptionchange`.
        const renewed = await call(
          pushSubscriptions,
          "push-subscriptions",
          "POST",
          null,
          {
            endpoint: "https://push.example/thomas-renewed",
            keys: { p256dh: "new-key", auth: "new-auth" },
            previous_endpoint: thomasDevice.endpoint,
          },
        );

        expect(renewed).toMatchObject({ status: 201, body: { role: "admin" } });
        const rows = await query(
          "SELECT endpoint, role FROM push_subscriptions ORDER BY endpoint",
        );
        expect(rows).toEqual([
          { endpoint: kidDevice.endpoint, role: "kid" },
          { endpoint: "https://push.example/thomas-renewed", role: "admin" },
        ]);
      }));

    it("does not give Thomas's notifications to the nephew's login", async () => {
      const { status } = await subscribe(kidDevice, "admin", "kid");
      expect(status).toBe(401);
      expect(await devices()).toEqual({ kid: 0, admin: 0 });
    });

    it("works with no codes at all", () =>
      withoutCodes(async () => {
        // Nobody logs in: each device says whose notifications it wants.
        expect((await subscribe(kidDevice, "kid", null)).status).toBe(201);
        expect((await subscribe(thomasDevice, "admin", null)).status).toBe(201);

        const missionId = await addMission("Mission 1", "2026-01-01");
        const sent = await call(submissions, "submissions", "POST", null, {
          mission_id: missionId,
          what_happened: "Le robot avance",
        });
        expect(sent.status).toBe(201);
        const reviewed = await call(submissions, "submissions", "PATCH", null, {
          id: sent.body.id,
          status: "approved",
        });
        expect(reviewed.status).toBe(200);

        expect(pushes().map((push) => [push.endpoint, push.title])).toEqual([
          [thomasDevice.endpoint, "📬 Nouvelle mission à valider"],
          [kidDevice.endpoint, "🎉 Mission validée !"],
        ]);
        const counts = await call(
          pushSubscriptions,
          "push-subscriptions",
          "GET",
          null,
        );
        expect(counts.body).toEqual({ kid: 1, admin: 1 });
      }));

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

    it("keeps drafts from the nephew until Thomas publishes them", async () => {
      await subscribeDevices();
      const draft = await postMission({
        title: "Brouillon",
        is_draft: true,
        notify_kid: true,
      });
      expect(draft).toMatchObject({
        is_draft: true,
        is_current: false,
        notification: null,
      });
      await postMission({ title: "Publiée" });

      // The nephew only sees the published one.
      expect(await missionList("missions", "kid")).toEqual(["Publiée"]);
      const current = await call(missions, "missions?current=true", "GET", "kid");
      expect(current.body.title).toBe("Publiée");
      const hidden = await call(missions, `missions?id=${draft.id}`, "GET", "kid");
      expect(hidden.status).toBe(404);

      // Thomas sees both, in his order.
      expect(await missionList("missions?drafts=true", "admin", "is_current")).toEqual([
        ["Brouillon", false],
        ["Publiée", true],
      ]);
      const own = await call(missions, `missions?id=${draft.id}`, "GET", "admin");
      expect(own.status).toBe(200);

      // Editing the draft tells the nephew nothing.
      const edited = await call(missions, "missions", "PATCH", "admin", {
        id: draft.id,
        title: "Le Robot Peintre",
        notify_kid: true,
      });
      expect(edited.body).toMatchObject({ is_draft: true, notification: null });

      // Published, it comes first: it is his mission now, and he hears it.
      const published = await call(missions, "missions", "PATCH", "admin", {
        id: draft.id,
        is_draft: false,
        notify_kid: true,
      });
      expect(published.body).toMatchObject({
        is_draft: false,
        is_current: true,
        notification: { status: "sent", devices: 1 },
      });
      expect(pushes()).toEqual([
        {
          endpoint: kidDevice.endpoint,
          title: "🚀 Nouvelle mission !",
          body: "« Le Robot Peintre » t'attend. À toi de jouer !",
          url: "/",
          tag: `mission-${draft.id}`,
        },
      ]);

      // Saving a published mission again is not news.
      const again = await call(missions, "missions", "PATCH", "admin", {
        id: draft.id,
        is_draft: false,
        notify_kid: true,
      });
      expect(again.body.notification).toBeNull();
      expect(pushes()).toHaveLength(1);
    });

    it("puts the missions in the order Thomas chooses", async () => {
      const a = (await postMission({ title: "A" })).id;
      const b = (await postMission({ title: "B" })).id;
      const c = (await postMission({ title: "C" })).id;

      const put = await call(missions, "missions", "PUT", "admin", {
        order: [c, a, b],
      });
      expect(put.status).toBe(200);
      expect(await missionList("missions", "kid", "position")).toEqual([
        ["C", 1],
        ["A", 2],
        ["B", 3],
      ]);
      const current = await call(missions, "missions?current=true", "GET", "kid");
      expect(current.body.title).toBe("C");

      // A new mission joins the end of the queue.
      const d = await postMission({ title: "D" });
      expect(d).toMatchObject({ position: 4, is_current: false });

      // The order has to list every mission once, or nothing changes.
      for (const [order, status] of [
        [[c, a, b], 409],
        [[c, a, b, 999], 409],
        [[c, a, b, d.id, 999], 409],
        [[c, a, a, d.id], 400],
        ["c,a,b,d", 400],
      ] as const) {
        const refused = await call(missions, "missions", "PUT", "admin", { order });
        expect(refused.status).toBe(status);
      }
      expect(await missionList("missions", "kid")).toEqual(["C", "A", "B", "D"]);
    });
  });
});
