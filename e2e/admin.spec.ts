import { test, expect, type Page } from "@playwright/test";
import { adminSession, mission, mockApi, program, review } from "./fixtures";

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
  await expect(card(page, "Finie")).toContainText("🎉 Réussie");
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

test("deleting a mission asks first, in the app's own dialog", async ({ page }) => {
  const sent = review({ mission_id: 2, status: "needs_work" });
  await mockApi(page, {
    session: adminSession,
    all: [{ ...mission, id: 2, title: "Trop dure", submissions: [sent] }],
  });
  const deleted: unknown[] = [];
  await page.route("**/.netlify/functions/missions", (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    deleted.push(route.request().postDataJSON());
    return route.fulfill({ json: { success: true } });
  });

  await page.goto("/admin");
  await page.getByRole("tab", { name: /Missions/ }).click();
  const remove = card(page, "Trop dure").getByRole("button", { name: /Supprimer/ });
  await remove.click();

  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Supprimer « Trop dure » ?");
  await expect(dialog).toContainText("avec l'envoi de ton neveu");
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(dialog).toBeHidden();
  expect(deleted).toEqual([]);

  await remove.click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Supprimer/ }).click();
  await expect.poll(() => deleted).toEqual([{ id: 2 }]);
});

test("a review shows the video big, beside what he wrote on a computer", async ({
  page,
}, testInfo) => {
  const sent = review({
    status: "pending",
    reviewed: false,
    reviewed_at: null,
    review_notes: null,
    media_url: "/images/uploads/robot.mp4",
    media_url_2: "/images/uploads/programme.png",
  });
  await mockApi(page, { session: adminSession, submissions: [sent] });
  await page.route("**/images/uploads/programme.png**", (route) =>
    route.fulfill({ path: "public/pwa-512x512.png" }),
  );

  await page.goto("/admin");
  const video = page.locator('video[src="/images/uploads/robot.mp4"]');
  await expect(video).toBeVisible(VISIBLE);
  await expect(page.getByRole("img", { name: "💻 Capture du programme" })).toBeVisible();

  const videoBox = await video.boundingBox();
  const textBox = await page.getByText("Ce qui s'est passé :").boundingBox();
  if (testInfo.project.name === "desktop") {
    // On the left, next to what he wrote, much bigger than a thumbnail.
    expect(videoBox!.x + videoBox!.width).toBeLessThanOrEqual(textBox!.x);
    expect(videoBox!.width).toBeGreaterThan(500);
  } else {
    expect(videoBox!.width).toBeGreaterThan(300);
  }

  // The same words as on his side.
  await expect(page.getByText("⏳ À valider", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "🎉 Valider" })).toBeVisible();
  await expect(page.getByRole("button", { name: "💪 À retravailler" })).toBeVisible();
  await expect(page.getByLabel("Message pour ton neveu :")).toBeVisible();
});

test("a review shows the blocks of his program, whole, then big or in Python", async ({
  page,
}) => {
  const sent = review({
    status: "pending",
    reviewed: false,
    reviewed_at: null,
    review_notes: null,
    program,
  });
  await mockApi(page, { session: adminSession, submissions: [sent] });
  await page.goto("/admin");

  const preview = page.getByTestId("program");
  await expect(preview).toContainText("🧩 Programme de l'atelier · 4 blocs", VISIBLE);
  // The blocks are drawn once they come near the screen.
  await preview.scrollIntoViewIfNeeded();
  const blocks = preview.locator(".blocklyBlockCanvas");
  await expect(blocks.locator(".blocklyPath").first()).toBeVisible(VISIBLE);
  await preview.scrollIntoViewIfNeeded();
  // The whole program fits in the picture, which has no buttons of its own.
  const frame = (await preview.locator("svg.blocklySvg").boundingBox())!;
  const drawn = (await blocks.boundingBox())!;
  expect(drawn.x).toBeGreaterThanOrEqual(frame.x);
  expect(drawn.y).toBeGreaterThanOrEqual(frame.y);
  expect(drawn.x + drawn.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(drawn.y + drawn.height).toBeLessThanOrEqual(frame.y + frame.height);
  await expect(preview.locator(".blocklyZoom")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "💻 Capture du programme" })).toHaveCount(0);

  // A tap on the picture opens it big, to move around and zoom into.
  await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height / 2);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "🧩 Programme de l'atelier" })).toBeVisible();
  const big = dialog.locator(".blocklyBlockCanvas");
  await expect(big.locator(".blocklyPath").first()).toBeVisible(VISIBLE);
  const before = (await big.boundingBox())!.width;
  await dialog.locator(".blocklyZoomIn").click();
  await expect.poll(async () => (await big.boundingBox())!.width).toBeGreaterThan(before * 1.1);

  // The Python the CyberPi gets for these blocks.
  await dialog.getByRole("radio", { name: "Python" }).click();
  const python = dialog.getByTestId("program-python");
  await expect(python).toContainText("for _ in range(4):");
  await expect(python).toContainText("mbot2.forward(50, 1)");
  await expect(python).toContainText("mbot2.turn(-90)");
  await dialog.getByRole("button", { name: "Fermer" }).click();
  await expect(dialog).toBeHidden();

  // Straight to the Python, without the big picture.
  await preview.getByRole("button", { name: "🐍 Python" }).click();
  await expect(page.getByRole("dialog").getByTestId("program-python")).toContainText(
    "mbot2.turn(-90)",
  );
});

test("a program with a block this app doesn't draw still shows its Python", async ({
  page,
}) => {
  const sent = review({
    status: "pending",
    reviewed: false,
    reviewed_at: null,
    review_notes: null,
    program: {
      blocks: {
        blocks: [
          {
            type: "cyberpi.cyberpi_when_launch",
            id: "start",
            next: { block: { type: "mbot2.mbot2_jetpack", id: "new" } },
          },
        ],
      },
    },
  });
  await mockApi(page, { session: adminSession, submissions: [sent] });
  await page.goto("/admin");

  const preview = page.getByTestId("program");
  await expect(preview).toContainText("🧩 Programme de l'atelier · 2 blocs", VISIBLE);
  await preview.scrollIntoViewIfNeeded();
  await expect(preview).toContainText("Ces blocs ne s'affichent pas ici.", VISIBLE);
  await preview.getByRole("button", { name: "🐍 Python" }).click();
  await expect(page.getByRole("dialog").getByTestId("program-python")).toContainText(
    "# bloc inconnu : mbot2.mbot2_jetpack",
  );
});

test("the mission form shows what his nephew will see, as it is typed", async ({
  page,
}, testInfo) => {
  await mockApi(page, { session: adminSession });
  await page.goto("/admin");
  await page.getByRole("tab", { name: /Nouvelle mission/ }).click();

  await page.getByLabel("Titre *").fill("Le Robot Peintre");
  await page.getByLabel("Objectif *").fill("Dessine un carré");
  await page.getByLabel(/Critères de réussite/).fill("Un carré\nQuatre coins");

  const preview = page.getByRole("complementary", { name: "Aperçu de la mission" });
  await expect(preview.getByRole("heading", { name: "Le Robot Peintre" })).toBeVisible();
  await expect(preview).toContainText("🎯 Ta missionDessine un carré");
  await expect(preview.getByRole("listitem")).toHaveText(["Un carré", "Quatre coins"]);

  if (testInfo.project.name === "desktop") {
    // Beside the form.
    const fieldBox = await page.getByLabel("Titre *").boundingBox();
    const previewBox = await preview.boundingBox();
    expect(previewBox!.x).toBeGreaterThan(fieldBox!.x + fieldBox!.width);
  }
});

test("without a picture, the mission form gives the recipe for one", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockApi(page, { session: adminSession });
  await page.goto("/admin");
  await page.getByRole("tab", { name: /Nouvelle mission/ }).click();

  const recipe = page.getByTestId("banner-recipe");
  const copy = recipe.getByRole("button", { name: /Copier la recette/ });
  // It needs the mission first.
  await expect(copy).toBeDisabled();

  await page.getByLabel("Titre *").fill("Le Robot Peintre");
  await page.getByLabel(/Histoire/).fill("Le robot veut décorer le salon.");
  await page.getByLabel("Objectif *").fill("Dessine un carré");
  await copy.click();
  await expect(recipe.getByRole("button", { name: /Recette copiée/ })).toBeVisible();

  // A string: the e2e tests are typed without the browser's types.
  const copied = await page.evaluate<string>("navigator.clipboard.readText()");
  expect(copied).toContain("« Le Robot Peintre »");
  expect(copied).toContain("Le robot veut décorer le salon.");
  expect(copied).toContain("Makeblock mBot2");
  // The same words as the recipe he can read.
  await recipe.getByText("Voir la recette").click();
  await expect(recipe.locator("pre")).toHaveText(copied);
});
