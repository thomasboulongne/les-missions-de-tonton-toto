import { test, expect } from "@playwright/test";
import { adminSession, mission, mockApi, review } from "./fixtures";

const VISIBLE = { timeout: 10_000 };

test("submissions waiting for a review come first, with a filter for all", async ({
  page,
}) => {
  await mockApi(page, {
    session: adminSession,
    submissions: [
      review({ id: 2, mission_title: "Mission validée", status: "approved" }),
      review({
        id: 1,
        mission_title: "Mission à valider",
        status: "pending",
        reviewed: false,
        reviewed_at: null,
      }),
    ],
  });

  await page.goto("/admin");
  const titles = page.getByRole("heading", { name: /^Mission (à valider|validée)$/ });
  await expect(titles).toHaveText(["Mission à valider"], VISIBLE);

  await page.getByRole("radio", { name: /Toutes \(2\)/ }).click();
  await expect(titles).toHaveText(["Mission à valider", "Mission validée"]);
});

test("a loading error is shown with a retry button", async ({ page }) => {
  await mockApi(page, { session: adminSession, all: [] });
  let failures = 1;
  await page.route("**/.netlify/functions/missions", (route) => {
    if (failures > 0) {
      failures--;
      return route.fulfill({ status: 500, json: { error: "boom" } });
    }
    return route.fallback();
  });

  await page.goto("/admin");
  await expect(page.getByRole("alert")).toContainText(
    "le serveur a eu un problème",
    VISIBLE,
  );
  await page.getByRole("button", { name: /Réessayer/ }).click();
  await expect(page.getByRole("alert")).toBeHidden();
});

test("the missions list shows which one the nephew is on", async ({ page }) => {
  const approved = review({ mission_id: 1, status: "approved" });
  await mockApi(page, {
    session: adminSession,
    all: [
      { ...mission, id: 3, title: "Plus tard", created_at: "2026-03-01T00:00:00Z", submissions: [] },
      { ...mission, id: 2, title: "En cours", created_at: "2026-02-01T00:00:00Z", submissions: [] },
      { ...mission, id: 1, title: "Finie", created_at: "2026-01-01T00:00:00Z", submissions: [approved] },
    ],
  });

  await page.goto("/admin");
  await page.getByRole("tab", { name: /Missions/ }).click();

  const card = (title: string) =>
    page.locator(".rt-Card", { has: page.getByRole("heading", { name: title }) });
  await expect(card("En cours")).toContainText("🎯 En cours", VISIBLE);
  await expect(card("Finie")).toContainText("✅ Validée");
  await expect(card("Plus tard")).not.toContainText("En cours");
});

test("editing a mission can remove a hint", async ({ page }) => {
  await mockApi(page, {
    session: adminSession,
    all: [{ ...mission, hint1: "Utilise une boucle", submissions: [] }],
  });
  let patch: Record<string, unknown> | null = null;
  await page.route("**/.netlify/functions/missions", (route) => {
    if (route.request().method() === "PATCH") {
      patch = route.request().postDataJSON();
      return route.fulfill({ json: { ...mission, hint1: null } });
    }
    return route.fallback();
  });

  await page.goto("/admin");
  await page.getByRole("tab", { name: /Missions/ }).click();
  await page.getByRole("button", { name: /Modifier/ }).click();
  await page.getByPlaceholder("Premier indice pour aider...").fill("");
  await page.getByRole("button", { name: /Enregistrer les modifications/ }).click();

  await expect(page.getByRole("status")).toContainText("Mission mise à jour");
  expect(patch).toMatchObject({
    id: mission.id,
    hint1: null,
    hint2: null,
    banner_image_url: null,
  });
});
