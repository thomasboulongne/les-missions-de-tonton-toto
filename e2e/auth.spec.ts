import { test, expect } from "@playwright/test";
import { mission, mockApi } from "./fixtures";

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

test("admin explains how to configure a missing password", async ({ page }) => {
  await mockApi(page, {
    session: { role: null, familyCodeRequired: true, adminConfigured: false },
  });
  await page.goto("/admin");
  await expect(page.getByText("ADMIN_PASSWORD")).toBeVisible();
});

test("admin warns when the kid side is not protected", async ({ page }) => {
  await mockApi(page, {
    session: {
      role: "admin",
      familyCodeRequired: false,
      adminConfigured: true,
    },
  });
  await page.goto("/admin");
  await expect(
    page.getByRole("tab", { name: /Nouvelle mission/ }),
  ).toBeVisible();
  await expect(page.getByText("FAMILY_CODE")).toBeVisible();
});
