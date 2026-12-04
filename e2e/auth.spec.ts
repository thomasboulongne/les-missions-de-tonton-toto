import { test, expect } from "@playwright/test";
import { adminSession, mission, mockApi, openSession } from "./fixtures";

const VISIBLE = { timeout: 10_000 };

test("the nephew enters the family code once, then sees his mission", async ({
  page,
}) => {
  let loggedIn = false;
  await mockApi(page, { current: mission });
  await page.route("**/.netlify/functions/auth", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const { code } = request.postDataJSON();
      if (code === "robot42") {
        loggedIn = true;
        return route.fulfill({ json: { role: "kid" } });
      }
      return route.fulfill({ status: 401, json: { error: "Wrong code" } });
    }
    return route.fulfill({
      json: {
        role: loggedIn ? "kid" : null,
        familyCodeRequired: true,
        adminConfigured: true,
      },
    });
  });

  await page.goto("/");
  const code = page.getByLabel("Code secret");
  await code.fill("nope");
  await page.getByRole("button", { name: /C'est parti/ }).click();
  await expect(page.getByRole("alert")).toContainText("pas le bon code");

  await code.fill("robot42");
  await page.getByRole("button", { name: /C'est parti/ }).click();
  await expect(page.getByTestId("mission-card")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
});

test("the kid side stays open when no family code is configured", async ({
  page,
}) => {
  await mockApi(page, {
    current: mission,
    session: { role: null, familyCodeRequired: false, adminConfigured: true },
  });
  await page.goto("/");
  await expect(page.getByTestId("mission-card")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
});

test("admin asks the nephew's device for the admin password", async ({
  page,
}) => {
  await mockApi(page, {});
  await page.goto("/admin");
  await expect(page.getByLabel("Mot de passe")).toBeVisible();
  await expect(page.getByRole("tab", { name: /Nouvelle mission/ })).toHaveCount(
    0,
  );
});

test("with no codes, admin and the kid side open without a login", async ({
  page,
}) => {
  await mockApi(page, { current: mission, session: openSession });

  await page.goto("/");
  await expect(page.getByTestId("mission-card")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );

  await page.goto("/admin");
  await expect(
    page.getByRole("tab", { name: /Nouvelle mission/ }),
  ).toBeVisible(VISIBLE);
  // Nothing to log out of, and no nagging about codes.
  await expect(page.getByRole("button", { name: "Se déconnecter" })).toHaveCount(
    0,
  );
  await expect(page.getByText(/FAMILY_CODE|ADMIN_PASSWORD/)).toHaveCount(0);
});

test("with only a family code, admin asks for that code", async ({ page }) => {
  await mockApi(page, {
    session: { role: null, familyCodeRequired: true, adminConfigured: false },
  });
  await page.goto("/admin");
  await expect(page.getByLabel("Code secret")).toBeVisible(VISIBLE);
  await expect(page.getByLabel("Mot de passe")).toHaveCount(0);
});

test("Thomas can log out when he logged in", async ({ page }) => {
  await mockApi(page, { session: adminSession });
  await page.goto("/admin");
  await expect(
    page.getByRole("button", { name: "Se déconnecter" }),
  ).toBeVisible(VISIBLE);
});
