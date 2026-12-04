import { test, expect, type Page } from "@playwright/test";
import {
  fakePush,
  mission,
  mockApi,
  openSession,
  review,
  savedDevice,
  withoutPush,
} from "./fixtures";

const VISIBLE = { timeout: 10_000 };

const waitingForReview = review({
  mission_id: mission.id,
  mission_title: mission.title,
  status: "pending",
  reviewed: false,
  review_notes: null,
  reviewed_at: null,
});

/** Records the devices the app registers with the server. */
async function recordSubscriptions(page: Page) {
  const saved: { role?: string }[] = [];
  await page.route("**/.netlify/functions/push-subscriptions", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      saved.push(body);
      return route.fulfill({ status: 201, json: savedDevice(body) });
    }
    return route.fallback();
  });
  return saved;
}

test.describe("the nephew", () => {
  test("turns notifications on while waiting for a review", async ({ page }) => {
    await fakePush(page);
    await mockApi(page, { current: mission, submissions: [waitingForReview] });
    const saved = await recordSubscriptions(page);

    await page.goto("/");
    await expect(page.getByTestId("pending-review")).toBeVisible(VISIBLE);
    await page
      .getByRole("button", { name: /Préviens-moi quand Tonton Toto répond/ })
      .click();

    await expect(
      page.getByText("Tu recevras une notification dès que Tonton Toto aura répondu !"),
    ).toBeVisible();
    expect(saved).toEqual([
      {
        endpoint: "https://push.example/this-device",
        keys: { p256dh: "p256dh-key", auth: "auth-secret" },
        role: "kid",
      },
    ]);
  });

  test("is asked right after sending his mission", async ({ page }) => {
    await fakePush(page);
    await mockApi(page, { current: mission });
    const saved = await recordSubscriptions(page);
    let sent = false;
    await page.route("**/.netlify/functions/submissions**", (route) => {
      const request = route.request();
      if (request.method() === "POST") {
        sent = true;
        return route.fulfill({ status: 201, json: waitingForReview });
      }
      if (new URL(request.url()).searchParams.has("reviewed_since")) {
        return route.fulfill({ json: [] });
      }
      // After sending, the page behind the dialog shows "waiting for review".
      return route.fulfill({ json: sent ? [waitingForReview] : [] });
    });

    await page.goto("/");
    await page.getByRole("button", { name: /J'ai terminé ma mission/ }).click();
    await page
      .getByPlaceholder("Raconte comment s'est passée ta mission...")
      .fill("Le robot a dansé !");
    await page.getByRole("button", { name: /Envoyer/ }).click();

    await expect(
      page.getByText("Tu veux être prévenu quand Tonton Toto te répond ?"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Oui !" }).click();
    await expect(page.getByText("C'est noté, tu seras prévenu !")).toBeVisible();
    expect(saved.map((device) => device.role)).toEqual(["kid"]);

    // The dialog closes on its own, showing the waiting screen.
    await expect(page.getByRole("dialog")).toBeHidden(VISIBLE);
    await expect(page.getByTestId("pending-review")).toContainText(
      "Tu recevras une notification",
    );
  });

  test("is not asked again when notifications are already on", async ({
    page,
  }) => {
    await fakePush(page, { permission: "granted", subscribed: true });
    await mockApi(page, { current: mission, submissions: [waitingForReview] });
    const saved = await recordSubscriptions(page);

    await page.goto("/");
    await expect(page.getByTestId("notification-toggle")).toHaveAttribute(
      "data-state",
      "on",
      VISIBLE,
    );
    // The app re-registers the device each time it opens.
    await expect.poll(() => saved.length).toBe(1);
  });

  test.describe("on an iPhone", () => {
    test.use({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    });

    test("hears how to add the app to the home screen", async ({ page }) => {
      // Safari only offers notifications to apps on the home screen.
      await withoutPush(page);
      await mockApi(page, { current: mission, submissions: [waitingForReview] });

      await page.goto("/");
      await expect(page.getByTestId("notification-toggle")).toContainText(
        "Sur l'écran d'accueil",
        VISIBLE,
      );
    });
  });

  test("is told when notifications are blocked", async ({ page }) => {
    await fakePush(page, { permission: "denied" });
    await mockApi(page, { current: mission, submissions: [waitingForReview] });

    await page.goto("/");
    await expect(page.getByTestId("notification-toggle")).toContainText(
      "bloquées",
      VISIBLE,
    );
  });

  test("can ask to hear about the next mission when everything is done", async ({
    page,
  }) => {
    await fakePush(page);
    await mockApi(page, { current: null });

    await page.goto("/");
    await expect(page.getByTestId("all-complete")).toBeVisible(VISIBLE);
    await expect(
      page.getByRole("button", {
        name: /Préviens-moi quand une nouvelle mission arrive/,
      }),
    ).toBeVisible();
  });
});

test.describe("Thomas", () => {
  test("sees whether his nephew gets notifications and turns his own on", async ({
    page,
  }) => {
    await fakePush(page);
    await mockApi(page, {
      session: openSession,
      pushDevices: { kid: 1, admin: 0 },
    });
    const saved = await recordSubscriptions(page);

    await page.goto("/admin");
    await expect(
      page.getByText("Ton neveu reçoit les notifications sur 1 appareil."),
    ).toBeVisible(VISIBLE);

    await page
      .getByRole("button", { name: /Me prévenir quand mon neveu envoie/ })
      .click();
    await expect(
      page.getByText("Cet appareil reçoit une notification à chaque mission envoyée."),
    ).toBeVisible();
    // Nobody logs in, so the device says it is Thomas's.
    expect(saved.map((device) => device.role)).toEqual(["admin"]);
  });

  test("once both sides get notifications, the settings fold to one line", async ({
    page,
  }) => {
    await fakePush(page, { permission: "granted", subscribed: true, savedRole: "admin" });
    await mockApi(page, {
      session: openSession,
      pushDevices: { kid: 1, admin: 2 },
    });

    await page.goto("/admin");
    const fold = page.getByText(
      "🔔 Notifications prêtes : toi sur 2 appareils, ton neveu sur 1 appareil.",
    );
    await expect(fold).toBeVisible(VISIBLE);
    await expect(page.getByTestId("notification-toggle")).toBeHidden();

    await fold.click();
    await expect(page.getByTestId("notification-toggle")).toBeVisible();
  });

  test("keeps his notifications when he opens his nephew's page", async ({
    page,
  }) => {
    await fakePush(page, {
      permission: "granted",
      subscribed: true,
      savedRole: "admin",
    });
    await mockApi(page, {
      session: openSession,
      current: mission,
      submissions: [waitingForReview],
    });
    const saved = await recordSubscriptions(page);

    await page.goto("/");
    await expect(page.getByTestId("pending-review")).toBeVisible(VISIBLE);
    // The app re-registers the device as Thomas's, and doesn't offer to
    // switch it to his nephew's notifications.
    await expect.poll(() => saved.map((device) => device.role)).toEqual([
      "admin",
    ]);
    await expect(page.getByTestId("notification-toggle")).toHaveCount(0);

    await page.goto("/admin");
    await expect(page.getByTestId("notification-toggle")).toHaveAttribute(
      "data-state",
      "on",
      VISIBLE,
    );
  });

  test("can switch his nephew's device to his own notifications", async ({
    page,
  }) => {
    // A device registered before it remembered whose it is: the nephew's.
    await fakePush(page, { permission: "granted", subscribed: true });
    await mockApi(page, { session: openSession });
    const saved = await recordSubscriptions(page);

    await page.goto("/admin");
    const toggle = page.getByTestId("notification-toggle");
    await expect(toggle).toContainText(
      "Cet appareil reçoit les notifications de ton neveu.",
      VISIBLE,
    );
    await page
      .getByRole("button", { name: /Me prévenir quand mon neveu envoie/ })
      .click();

    await expect(toggle).toContainText(
      "Cet appareil reçoit une notification à chaque mission envoyée.",
    );
    expect(saved.at(-1)?.role).toBe("admin");
  });

  test("learns that notifications need the VAPID keys", async ({ page }) => {
    await fakePush(page);
    await mockApi(page, { session: openSession, vapidKey: null });

    await page.goto("/admin");
    await expect(page.getByTestId("notification-toggle")).toContainText(
      "VAPID_PUBLIC_KEY",
      VISIBLE,
    );
  });

  test("sees that his nephew was told about the review", async ({ page }) => {
    const submission = review({ status: "pending", review_notes: "Déjà écrit" });
    await mockApi(page, { session: openSession, submissions: [submission] });
    let patch: Record<string, unknown> | null = null;
    await page.route("**/.netlify/functions/submissions", (route) => {
      if (route.request().method() === "PATCH") {
        patch = route.request().postDataJSON();
        return route.fulfill({
          json: {
            ...submission,
            status: "approved",
            notification: { status: "sent", devices: 1 },
          },
        });
      }
      return route.fallback();
    });

    await page.goto("/admin");
    await page.getByRole("tab", { name: /Soumissions/ }).click();
    await page.getByRole("button", { name: "🎉 Valider" }).click();

    await expect(page.getByRole("status")).toContainText(
      "Ton neveu a été prévenu.",
    );
    // The message he already wrote is kept, not wiped.
    expect(patch).toEqual({ id: submission.id, status: "approved" });
  });
});
