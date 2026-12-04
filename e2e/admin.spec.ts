import { test, expect, type Page } from "@playwright/test";
import { adminSession, mission, mockApi, review } from "./fixtures";

const VISIBLE = { timeout: 10_000 };

/** The card of the mission titled `title` in the missions tab. */
const card = (page: Page, title: string) =>
  page.locator(".rt-Card", { has: page.getByRole("heading", { name: title }) });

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
        hints_used: 2,
      }),
    ],
  });

  await page.goto("/admin");
  const titles = page.getByRole("heading", { name: /^Mission (à valider|validée)$/ });
  await expect(titles).toHaveText(["Mission à valider"], VISIBLE);
  await expect(page.getByText("💡 2 indices utilisés")).toBeVisible();

  await page.getByRole("radio", { name: /Toutes \(2\)/ }).click();
  await expect(titles).toHaveText(["Mission à valider", "Mission validée"]);
});

test("a loading error is shown with a retry button", async ({ page }) => {
  await mockApi(page, { session: adminSession, all: [] });
  let failures = 1;
  await page.route("**/.netlify/functions/missions?drafts=true", (route) => {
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

test("the missions list shows what comes next, drafts included", async ({
  page,
}) => {
  const approved = review({ mission_id: 1, status: "approved" });
  await mockApi(page, {
    session: adminSession,
    // In Thomas's order, as the server sends it.
    all: [
      { ...mission, id: 1, title: "Finie", position: 1, is_current: false, submissions: [approved] },
      { ...mission, id: 2, title: "En cours", position: 2, is_current: true, submissions: [] },
      { ...mission, id: 4, title: "Idée", position: 3, is_draft: true, is_current: false, submissions: [] },
      { ...mission, id: 3, title: "Plus tard", position: 4, is_current: false, submissions: [] },
    ],
  });
  const withDrafts = page.waitForRequest(/\/missions\?drafts=true$/);

  await page.goto("/admin");
  await withDrafts;
  await page.getByRole("tab", { name: /Missions/ }).click();

  // What comes next in order, then what is done.
  const titles = page.getByRole("heading", {
    name: /^(Finie|En cours|Idée|Plus tard)$/,
  });
  await expect(titles).toHaveText(["En cours", "Idée", "Plus tard", "Finie"], VISIBLE);
  await expect(card(page, "En cours")).toContainText("🎯 En cours");
  await expect(card(page, "Idée")).toContainText("📝 Brouillon");
  await expect(card(page, "Finie")).toContainText("✅ Validée");
  await expect(card(page, "Plus tard")).not.toContainText("En cours");
  await expect(card(page, "Idée").getByRole("button", { name: /Publier/ })).toBeVisible();
  await expect(card(page, "En cours").getByRole("button", { name: /Publier/ })).toHaveCount(0);
});

test("Thomas puts an easier mission first", async ({ page }) => {
  const approved = review({ mission_id: 1, status: "approved" });
  const missions = [
    { ...mission, id: 1, title: "Finie", position: 1, submissions: [approved] },
    { ...mission, id: 2, title: "Difficile", position: 2, submissions: [] },
    { ...mission, id: 3, title: "Facile", position: 3, submissions: [] },
  ];
  // What the server sends for an order: the first one left is current.
  const list = (order: number[]) =>
    order
      .map((id) => missions.find((m) => m.id === id)!)
      .map((m, _i, all) => ({
        ...m,
        is_current: m.id === all.find((x) => x.submissions.length === 0)?.id,
      }));
  let order = [1, 2, 3];
  const saved: number[][] = [];
  await mockApi(page, { session: adminSession });
  await page.route("**/.netlify/functions/missions?drafts=true", (route) =>
    route.fulfill({ json: list(order) }),
  );
  await page.route("**/.netlify/functions/missions", (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    order = route.request().postDataJSON().order;
    saved.push(order);
    return route.fulfill({ json: { success: true } });
  });

  await page.goto("/admin");
  await page.getByRole("tab", { name: /Missions/ }).click();
  const titles = page.getByRole("heading", { name: /^(Finie|Difficile|Facile)$/ });
  await expect(titles).toHaveText(["Difficile", "Facile", "Finie"], VISIBLE);
  await expect(page.getByRole("button", { name: "Monter « Difficile »" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Descendre « Facile »" })).toBeDisabled();
  // Done missions have no arrows.
  await expect(card(page, "Finie").getByRole("button", { name: /Monter|Descendre/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Monter « Facile »" }).click();

  await expect(titles).toHaveText(["Facile", "Difficile", "Finie"]);
  await expect(card(page, "Facile")).toContainText("🎯 En cours");
  await expect(card(page, "Difficile")).not.toContainText("En cours");
  // Every mission is sent, the done one where it was.
  expect(saved).toEqual([[1, 3, 2]]);
});

test("a draft is published from the list", async ({ page }) => {
  const draft = { ...mission, id: 5, title: "Idée", is_draft: true, is_current: false };
  await mockApi(page, { session: adminSession, all: [{ ...draft, submissions: [] }] });
  let patch: Record<string, unknown> | null = null;
  await page.route("**/.netlify/functions/missions", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    patch = route.request().postDataJSON();
    return route.fulfill({
      json: {
        ...draft,
        is_draft: false,
        is_current: true,
        notification: { status: "sent", devices: 1 },
      },
    });
  });

  await page.goto("/admin");
  await page.getByRole("tab", { name: /Missions/ }).click();
  await page.getByRole("button", { name: /Publier/ }).click();

  await expect(page.getByRole("status")).toHaveText(
    "🚀 Mission publiée. 📲 Ton neveu a été prévenu.",
  );
  expect(patch).toEqual({ id: 5, is_draft: false, notify_kid: true });
});

test("a new mission can wait as a draft", async ({ page }) => {
  await mockApi(page, { session: adminSession });
  let post: Record<string, unknown> | null = null;
  await page.route("**/.netlify/functions/missions", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    post = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      json: { ...mission, ...post, id: 9, is_current: false, notification: null },
    });
  });

  await page.goto("/admin");
  await page.getByRole("tab", { name: /Nouvelle mission/ }).click();
  await page.getByPlaceholder("Le Robot Danseur").fill("Le Robot Peintre");
  await page.getByPlaceholder(/adore la musique/).fill("Une histoire");
  await page.getByPlaceholder(/danse de 10 secondes/).fill("Dessine un carré");
  await page.getByPlaceholder(/Utilise au moins 3 mouvements/).fill("Quatre côtés");
  await page.getByPlaceholder(/Le robot bouge pendant/).fill("Un carré");

  const notify = page.getByRole("checkbox", { name: /Envoyer une notification/ });
  await expect(notify).toBeChecked();
  await page.getByRole("checkbox", { name: /Garder en brouillon/ }).click();
  // A draft reaches nobody, so there is nothing to notify.
  await expect(notify).toBeHidden();
  await page.getByRole("button", { name: /Enregistrer le brouillon/ }).click();

  await expect(page.getByRole("status")).toContainText("📝 Brouillon enregistré");
  expect(post).toMatchObject({
    title: "Le Robot Peintre",
    constraints: ["Quatre côtés"],
    is_draft: true,
    notify_kid: false,
  });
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
