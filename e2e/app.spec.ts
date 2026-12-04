import { test, expect, type Page } from "@playwright/test";
import {
  appCalls,
  appListeners,
  emitAppEvent,
  fakeApp,
  mission,
  mockApi,
  openSession,
  review,
  savedDevice,
} from "./fixtures";

// The Android and iOS apps open the website with a native bridge added to
// the page (see fakeApp).

const VISIBLE = { timeout: 10_000 };

const waitingForReview = review({
  mission_id: mission.id,
  mission_title: mission.title,
  status: "pending",
  reviewed: false,
  review_notes: null,
  reviewed_at: null,
});

/** Records what the app sends to push-subscriptions. */
async function recordDevices(page: Page) {
  const requests: { method: string; body: Record<string, unknown> }[] = [];
  await page.route("**/.netlify/functions/push-subscriptions", (route) => {
    const method = route.request().method();
    if (method === "GET") return route.fallback();
    const body = route.request().postDataJSON();
    requests.push({ method, body });
    return route.fulfill({
      status: method === "POST" ? 201 : 200,
      json: method === "POST" ? savedDevice(body) : { success: true },
    });
  });
  return requests;
}

/** Records the service workers the page registers (none get installed). */
async function spyOnServiceWorker(page: Page) {
  const registered: string[] = [];
  await page.exposeFunction("swRegistered", (url: string) => registered.push(url));
  await page.addInitScript(() => {
    const page = globalThis as unknown as {
      navigator: { serviceWorker?: object };
      swRegistered: (url: string) => void;
    };
    if (page.navigator.serviceWorker) {
      Object.defineProperty(page.navigator.serviceWorker, "register", {
        configurable: true,
        value: async (url: string) => {
          page.swRegistered(String(url));
          throw new Error("not in tests");
        },
      });
    }
  });
  return registered;
}

async function calledMethods(page: Page) {
  return (await appCalls(page)).map((call) => `${call.plugin}.${call.method}`);
}

test("asks who uses the app, and Thomas's app then opens on the admin page", async ({
  page,
}) => {
  await fakeApp(page, { user: null });
  await mockApi(page, { session: openSession, current: mission });

  await page.goto("/");
  await expect(page.getByTestId("who-uses-the-app")).toBeVisible(VISIBLE);
  await expect(
    page.getByTestId("who-uses-the-app").locator('[data-pose="hello"]'),
  ).toBeVisible();
  // The robot of the splash screen gives way to the question.
  await expect.poll(() => calledMethods(page)).toContain("SplashScreen.hide");

  await page.getByRole("button", { name: /Je suis Tonton Toto/ }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /Administration/ })).toBeVisible();

  // The next launch goes straight to the admin page.
  await page.goto("/");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /Administration/ })).toBeVisible(
    VISIBLE,
  );

  // He can hand the tablet over.
  await page.getByRole("button", { name: /Changer d'utilisateur/ }).click();
  await expect(page.getByTestId("who-uses-the-app")).toBeVisible(VISIBLE);
  await page.getByRole("button", { name: /Je fais les missions/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(mission.title).first()).toBeVisible(VISIBLE);
});

test("the status bar icons are light over his dark screens, dark over the admin", async ({
  page,
}) => {
  await fakeApp(page, { user: null });
  await mockApi(page, { session: openSession, current: mission });
  const lastStyle = async () =>
    (await appCalls(page))
      .filter((call) => `${call.plugin}.${call.method}` === "SystemBars.setStyle")
      .map((call) => call.options?.style)
      .pop();

  // The first launch's question is on the dark console too.
  await page.goto("/");
  await expect(page.getByTestId("who-uses-the-app")).toBeVisible(VISIBLE);
  await expect.poll(lastStyle).toBe("DARK");
  await page.getByRole("button", { name: /Je fais les missions/ }).click();
  await expect(page.getByText(mission.title).first()).toBeVisible(VISIBLE);
  await expect.poll(lastStyle).toBe("DARK");

  // He hands the tablet to Thomas.
  await page.getByRole("button", { name: /Changer d'utilisateur/ }).click();
  await expect(page.getByTestId("who-uses-the-app")).toBeVisible(VISIBLE);
  await page.getByRole("button", { name: /Je suis Tonton Toto/ }).click();
  await expect(page.getByRole("heading", { name: /Administration/ })).toBeVisible(
    VISIBLE,
  );
  await expect.poll(lastStyle).toBe("LIGHT");

  // Back to the mission, then the admin page reloaded.
  await page.getByRole("link", { name: /Retour à la mission en cours/ }).click();
  await expect(page.getByText(mission.title).first()).toBeVisible(VISIBLE);
  await expect.poll(lastStyle).toBe("DARK");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /Administration/ })).toBeVisible(
    VISIBLE,
  );
  await expect.poll(lastStyle).toBe("LIGHT");
});

test("the website asks nobody who uses it", async ({ page }) => {
  await mockApi(page, { current: mission });

  await page.goto("/");
  await expect(page.getByText(mission.title).first()).toBeVisible(VISIBLE);
  await expect(page.getByTestId("who-uses-the-app")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Changer d'utilisateur/ })).toHaveCount(0);
});

for (const platform of ["android", "ios"] as const) {
  test(`the nephew turns notifications on in the ${platform} app`, async ({
    page,
  }) => {
    await fakeApp(page, { platform, token: `${platform}-token` });
    await mockApi(page, { current: mission, submissions: [waitingForReview] });
    const requests = await recordDevices(page);

    await page.goto("/");
    await expect(page.getByTestId("pending-review")).toBeVisible(VISIBLE);
    await page
      .getByRole("button", { name: /Préviens-moi quand Tonton Toto répond/ })
      .click();

    await expect(
      page.getByText("Tu recevras une notification dès que Tonton Toto aura répondu !"),
    ).toBeVisible();
    expect(requests).toEqual([
      {
        method: "POST",
        body: { platform, token: `${platform}-token`, role: "kid" },
      },
    ]);
    const methods = await calledMethods(page);
    expect(methods).toContain("PushNotifications.requestPermissions");
    expect(methods).toContain("PushNotifications.register");
    // Android files the notifications under the channel the server uses.
    expect(
      (await appCalls(page)).find((call) => call.method === "createChannel")
        ?.options,
    ).toEqual(
      platform === "android" ? expect.objectContaining({ id: "missions" }) : undefined,
    );
  });
}

test("Thomas turns his notifications on in the app", async ({ page }) => {
  await fakeApp(page, { user: "admin", platform: "ios", token: "thomas-iphone" });
  await mockApi(page, { session: openSession });
  const requests = await recordDevices(page);

  await page.goto("/");
  await page
    .getByRole("button", { name: /Me prévenir quand mon neveu envoie/ })
    .click();

  await expect(
    page.getByText("Cet appareil reçoit une notification à chaque mission envoyée."),
  ).toBeVisible(VISIBLE);
  expect(requests.map((request) => request.body)).toEqual([
    { platform: "ios", token: "thomas-iphone", role: "admin" },
  ]);
});

test("the app registers again at launch, passing a renewed token's role on", async ({
  page,
}) => {
  await fakeApp(page, {
    user: "admin",
    permission: "granted",
    token: "renewed-token",
    saved: { token: "old-token", role: "admin" },
  });
  await mockApi(page, { session: openSession });
  const requests = await recordDevices(page);

  await page.goto("/");
  await expect(page.getByTestId("notification-toggle")).toHaveAttribute(
    "data-state",
    "on",
    VISIBLE,
  );
  await expect.poll(() => requests.map((request) => request.body)).toEqual([
    {
      platform: "android",
      token: "renewed-token",
      role: "admin",
      previous_token: "old-token",
    },
  ]);
});

test("a device that never turned notifications on is not registered at launch", async ({
  page,
}) => {
  // Android before version 13 grants the permission without asking.
  await fakeApp(page, { user: "admin", permission: "granted" });
  await mockApi(page, { session: openSession });
  const requests = await recordDevices(page);

  await page.goto("/");
  await expect(page.getByTestId("notification-toggle")).toHaveAttribute(
    "data-state",
    "off",
    VISIBLE,
  );
  expect(requests).toEqual([]);
  expect(await calledMethods(page)).not.toContain("PushNotifications.register");
});

test("notifications turned off in the phone's settings are forgotten", async ({
  page,
}) => {
  await fakeApp(page, {
    permission: "denied",
    saved: { token: "kid-token", role: "kid" },
  });
  await mockApi(page, { current: mission, submissions: [waitingForReview] });
  const requests = await recordDevices(page);

  await page.goto("/");
  await expect(page.getByTestId("notification-toggle")).toContainText(
    "bloquées",
    VISIBLE,
  );
  await expect.poll(() => requests).toEqual([
    { method: "DELETE", body: { token: "kid-token" } },
  ]);
});

test("an Android app built without Firebase offers no notifications", async ({
  page,
}) => {
  await fakeApp(page, { user: "admin", firebase: false });
  await mockApi(page, { session: openSession });

  await page.goto("/");
  await expect(page.getByTestId("notification-toggle")).toContainText(
    "google-services.json",
    VISIBLE,
  );
  // Registering would crash an app without Firebase.
  expect(await calledMethods(page)).not.toContain("PushNotifications.register");
});

test("the nephew's app stays quiet while the server can't reach Apple", async ({
  page,
}) => {
  await fakeApp(page, { platform: "ios" });
  await mockApi(page, {
    current: mission,
    submissions: [waitingForReview],
    pushServices: { web: true, ios: false, android: true },
  });

  await page.goto("/");
  await expect(page.getByTestId("pending-review")).toBeVisible(VISIBLE);
  await expect(page.getByTestId("notification-toggle")).toHaveCount(0);
});

test("a tapped notification opens its page", async ({ page }) => {
  await fakeApp(page);
  await mockApi(page, { current: mission, all: [] });

  await page.goto("/missions");
  await expect
    .poll(() => appListeners(page))
    .toContain("PushNotifications.pushNotificationActionPerformed");

  // Swiping it away does nothing.
  await emitAppEvent(page, "PushNotifications", "pushNotificationActionPerformed", {
    actionId: "dismiss",
    notification: { id: "1", data: { url: "/" } },
  });
  await expect(page).toHaveURL(/\/missions$/);

  await emitAppEvent(page, "PushNotifications", "pushNotificationActionPerformed", {
    actionId: "tap",
    notification: { id: "2", data: { url: "/", tag: "review-1" } },
  });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(mission.title).first()).toBeVisible(VISIBLE);
});

test("the page refreshes when a notification arrives or the app comes back", async ({
  page,
}) => {
  await fakeApp(page);
  let reviewed = false;
  await mockApi(page, { current: mission });
  await page.route("**/.netlify/functions/submissions**", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("reviewed_since")) {
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: reviewed ? [] : [waitingForReview] });
  });

  await page.goto("/");
  await expect(page.getByTestId("pending-review")).toBeVisible(VISIBLE);
  await expect.poll(() => appListeners(page)).toContain("App.resume");

  // Tonton Toto answered while the app was in the background.
  reviewed = true;
  await emitAppEvent(page, "App", "resume", {});
  await expect(page.getByTestId("pending-review")).toBeHidden(VISIBLE);
});

test("the app has camera buttons for the mission's photo or video", async ({
  page,
}) => {
  await fakeApp(page);
  await mockApi(page, { current: mission });
  await page.route("**/.netlify/functions/upload**", (route) =>
    route.fulfill({ json: { url: "/images/uploads/photo.jpg" } }),
  );

  await page.goto("/");
  await page.getByRole("button", { name: /J'ai terminé ma mission/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Prendre une photo/ }).first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Filmer/ }).first()).toBeVisible();
  // Exactly what makes the apps open the camera.
  const camera = dialog.getByTestId("take-photo").first();
  await expect(camera).toHaveAttribute("accept", "image/*");
  await expect(camera).toHaveAttribute("capture", "environment");
  await expect(dialog.getByTestId("take-video").first()).toHaveAttribute(
    "accept",
    "video/*",
  );

  await camera.setInputFiles({
    name: "photo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  });
  await expect(dialog.getByRole("img", { name: "Aperçu" })).toBeVisible();
});

test("the website keeps its own file picker and service worker", async ({
  page,
}) => {
  const registered = await spyOnServiceWorker(page);
  await mockApi(page, { current: mission });

  await page.goto("/");
  await page.getByRole("button", { name: /J'ai terminé ma mission/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: /Prendre une photo/ })).toHaveCount(0);
  await expect.poll(() => registered).toEqual(["/sw.js"]);
});

test("the apps do without the service worker", async ({ page }) => {
  const registered = await spyOnServiceWorker(page);
  await fakeApp(page);
  await mockApi(page, { current: mission });

  await page.goto("/");
  await expect(page.getByText(mission.title).first()).toBeVisible(VISIBLE);
  await page.waitForLoadState("load");
  await page.waitForTimeout(300);
  expect(registered).toEqual([]);
});
