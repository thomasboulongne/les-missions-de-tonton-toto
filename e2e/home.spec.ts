import { test, expect } from "@playwright/test";
import { keepProgram, mission, mockApi, program, review } from "./fixtures";

// Home content starts at opacity 0 and is revealed by the GSAP animation.
// These tests make sure nothing is ever left invisible.
const VISIBLE = { timeout: 10_000 };

test("shows the current mission", async ({ page }) => {
  await mockApi(page, { current: mission });
  await page.goto("/");
  await expect(page.getByText("Mission en cours")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  await expect(
    page.getByRole("heading", { name: mission.title }),
  ).toBeVisible();
  await expect(page.getByTestId("mission-card")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  // Search engines are asked to leave the family's app alone.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
});

test("mission control: a dark console, the briefing on paper, the admin in light", async ({
  page,
}) => {
  await mockApi(page, { current: mission });
  await page.goto("/");
  const card = page.getByTestId("mission-card");
  await expect(card).toHaveCSS("opacity", "1", VISIBLE);

  // The console: the app's navy, behind everything.
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(26, 26, 46)",
  );
  // What he reads is navy ink on cream paper, easy to read in daylight.
  await expect(card).toHaveCSS("background-color", "rgb(246, 240, 225)");
  await expect(card.getByText(mission.story)).toHaveCSS(
    "color",
    "rgb(26, 26, 46)",
  );
  // The wordmark reads as one name, not a letter at a time.
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Les missions de Tonton Toto",
    }),
  ).toBeVisible();

  // Thomas's side stays light.
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /Administration/ })).toBeVisible(
    VISIBLE,
  );
  await expect(page.locator("body")).not.toHaveCSS(
    "background-color",
    "rgb(26, 26, 46)",
  );
});

test("shows how far he is, with a sticker per mission done", async ({
  page,
}) => {
  await mockApi(page, {
    current: mission,
    progress: [
      { id: 1, state: "done", title: "Finie" },
      { id: mission.id, state: "current", title: mission.title },
      { id: 3, state: "upcoming", title: null },
    ],
  });
  await page.goto("/");

  const strip = page.getByRole("region", { name: "Ta progression" });
  await expect(strip).toHaveCSS("opacity", "1", VISIBLE);
  await expect(strip).toContainText("Mission 2 sur 3");
  await expect(strip.getByRole("listitem")).toHaveText(["🦖", "🎯", "🔒"]);
  await expect(strip.getByRole("listitem", { name: "Réussie : Finie" })).toBeVisible();
  await expect(strip.getByRole("listitem", { name: "À débloquer" })).toBeVisible();
  await expect(strip).toContainText("1 autocollant gagné");
});

test("after an approval, celebrates and shows the next mission", async ({
  page,
}) => {
  await mockApi(page, { current: mission, unread: [review()] });
  await page.goto("/");
  const feedback = page.getByTestId("feedback-card");
  await expect(feedback).toHaveCSS("opacity", "1", VISIBLE);
  await expect(feedback).toContainText("Mission accomplie");
  // The mBot2 agent jumps for joy.
  await expect(feedback.locator('[data-pose="celebrating"]')).toBeVisible();
  // The sticker of the mission he just succeeded (mission 1).
  await expect(feedback).toContainText("🦖Nouvel autocollant pour ta collection !");
  await expect(page.getByText("Mission en cours")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  // Confetti flies over the page, and the button still takes the tap.
  await expect(page.getByTestId("confetti")).toBeAttached();
  await feedback.getByRole("button").click();
  await expect(feedback).toBeHidden();
  await expect(page.getByText("Mission en cours")).toBeVisible();
});

test("after the last approval, celebrates and shows the all-done screen", async ({
  page,
}) => {
  await mockApi(page, {
    current: null,
    unread: [review()],
    progress: [
      { id: 1, state: "done", title: "Mission 1" },
      { id: 2, state: "done", title: "Mission 2" },
    ],
  });
  await page.goto("/");
  await expect(page.getByTestId("feedback-card")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  await expect(page.getByTestId("all-complete")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  // Its work done, the agent sleeps and recharges.
  await expect(
    page.getByTestId("all-complete").locator('[data-pose="resting"]'),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Ta progression" })).toContainText(
    "🏆 Les 2 missions réussies !",
  );
});

test("needs work: advice stays visible after dismissing the message", async ({
  page,
}) => {
  const needsWork = review({
    id: 7,
    mission_id: mission.id,
    mission_title: mission.title,
    status: "needs_work",
    review_notes: "Ajoute un virage",
  });
  await mockApi(page, {
    current: mission,
    unread: [needsWork],
    submissions: [needsWork],
  });
  await page.goto("/");
  const feedback = page.getByTestId("feedback-card");
  await expect(feedback).toHaveCSS("opacity", "1", VISIBLE);
  await expect(feedback).toContainText("Presque ! Un petit réglage et c'est bon");
  // A wink and a light bulb, not a red cross.
  await expect(feedback.locator('[data-pose="coaching"]')).toBeVisible();
  await expect(page.getByText("Mission à améliorer")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  await feedback.getByRole("button").click();
  await expect(page.getByText("Le conseil de Tonton Toto")).toBeVisible();
  await expect(page.getByText("Ajoute un virage")).toBeVisible();
});

test("pending review shows the waiting screen", async ({ page }) => {
  const pending = review({
    mission_id: mission.id,
    status: "pending",
    reviewed_at: null,
  });
  await mockApi(page, { current: mission, submissions: [pending] });
  await page.goto("/");
  await expect(page.getByTestId("pending-review")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  // The agent listens for Tonton's answer.
  await expect(
    page.getByTestId("pending-review").locator('[data-pose="waiting"]'),
  ).toBeVisible();
});

test("the mission opens the atelier for it, and the atelier leads back", async ({
  page,
}) => {
  await mockApi(page, { current: mission });
  await page.goto("/");
  const atelier = page.getByTestId("atelier-link");
  await expect(atelier).toContainText("Programmer ma mission", VISIBLE);
  await expect(atelier).toHaveAttribute("href", `/atelier?mission=${mission.id}`);

  await atelier.click();
  await expect(page).toHaveURL(new RegExp(`/atelier\\?mission=${mission.id}$`));
  await expect(page.getByRole("treeitem", { name: "Moteurs" })).toBeVisible(VISIBLE);
  await page.getByRole("link", { name: "Retour à la mission" }).click();
  await expect(page.getByRole("heading", { name: mission.title })).toBeVisible(VISIBLE);
});

test("with blocks in the atelier, the mission says where he left them", async ({
  page,
}) => {
  await mockApi(page, { current: mission });
  await keepProgram(page, mission.id, program);
  await page.goto("/");
  const atelier = page.getByTestId("atelier-link");
  await expect(atelier).toContainText("Continuer mon programme", VISIBLE);
  await expect(atelier).toContainText("4 blocs dans l'atelier");
});

// A mission long enough to scroll on any screen.
const longMission = {
  ...mission,
  story: "Le mBot2 adore la musique et veut gagner le concours de danse. ".repeat(8),
  constraints: [
    "Au moins 3 mouvements",
    "Le robot reste sur la table",
    "La musique commence avec la danse",
  ],
  success_criteria: [
    "Le robot danse 10 secondes",
    "Il fait au moins 3 mouvements",
    "Il s'arrête à la fin de la musique",
  ],
};

test("the main button stays on screen while he reads", async ({ page }) => {
  await mockApi(page, { current: longMission });
  await page.goto("/");
  await expect(page.getByTestId("mission-card")).toHaveCSS("opacity", "1", VISIBLE);
  // The page is longer than the screen...
  await expect(page.getByText("Il s'arrête à la fin de la musique")).not.toBeInViewport();
  // ...and the button is on it anyway, revealed with the mission.
  await expect(page.getByTestId("action-bar")).toHaveCSS("opacity", "1", VISIBLE);
  await expect(
    page.getByRole("button", { name: /J'ai terminé ma mission/ }),
  ).toBeInViewport();
});

test("the mission starts on the first screen: title, then what to do", async ({
  page,
}, testInfo) => {
  await mockApi(page, {
    current: { ...longMission, banner_image_url: "/images/uploads/banner.webp" },
    progress: [
      { id: 1, state: "done", title: "Finie" },
      { id: mission.id, state: "current", title: mission.title },
    ],
  });
  await page.route(/\/(\.netlify\/images|images\/uploads)\//, (route) =>
    route.fulfill({ path: "public/pwa-512x512.png" }),
  );
  await page.goto("/");
  const card = page.getByTestId("mission-card");
  await expect(card).toHaveCSS("opacity", "1", VISIBLE);
  await expect(page.getByTestId("action-bar")).toHaveCSS("opacity", "1", VISIBLE);
  // The sticker strip says which mission this is: no second label.
  await expect(page.getByRole("region", { name: "Ta progression" })).toContainText(
    "Mission 2 sur 2",
  );
  await expect(page.getByText("Mission en cours")).toHaveCount(0);

  // The title is on the first screen, above the main button.
  const title = card.getByRole("heading", { name: longMission.title });
  const titleBox = await title.boundingBox();
  const buttonBox = await page
    .getByRole("button", { name: /J'ai terminé ma mission/ })
    .boundingBox();
  expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(buttonBox!.y);

  // What to do comes right after the title, before the story.
  const goal = card.getByRole("heading", { name: "🎯 Ta mission" });
  const goalBox = await goal.boundingBox();
  const storyBox = await card.getByText(longMission.story.trim()).boundingBox();
  expect(goalBox!.y).toBeLessThan(storyBox!.y);

  // On a wide screen the picture sits beside the title instead of above it.
  const pictureBox = await card.getByRole("img", { name: longMission.title }).boundingBox();
  if (testInfo.project.name === "desktop") {
    expect(titleBox!.x).toBeGreaterThan(pictureBox!.x + pictureBox!.width);
  } else {
    expect(titleBox!.y).toBeGreaterThan(pictureBox!.y + pictureBox!.height);
  }
});

test("he ticks what works while testing, and the ticks stay", async ({
  page,
}) => {
  await mockApi(page, { current: longMission });
  await page.goto("/");
  await expect(page.getByTestId("mission-card")).toHaveCSS("opacity", "1", VISIBLE);
  const checklist = page.getByRole("region", { name: /C'est réussi si/ });
  const first = checklist.getByRole("checkbox", { name: "Le robot danse 10 secondes" });

  await checklist.getByText("Le robot danse 10 secondes").click();
  await expect(first).toBeChecked();
  await expect(checklist).toContainText("1 sur 3");

  await page.reload();
  await expect(first).toBeChecked(VISIBLE);

  await checklist.getByText("Il fait au moins 3 mouvements").click();
  await checklist.getByText("Il s'arrête à la fin de la musique").click();
  await expect(checklist).toContainText("Tout marche !");
});

test("the entrance plays once a day, then the mission shows at once", async ({
  page,
}) => {
  await mockApi(page, { current: mission });
  await page.goto("/");
  await expect(page.getByTestId("mission-card")).toHaveCSS("opacity", "1", VISIBLE);
  await page.reload();
  await expect(page.getByText("Mission en cours")).toHaveCSS("opacity", "1", VISIBLE);
  await expect(page.getByTestId("mission-card")).toHaveCSS("opacity", "1", VISIBLE);
});

test("a load error offers a retry", async ({ page }) => {
  let calls = 0;
  await mockApi(page, {});
  await page.route("**/.netlify/functions/missions?current=true", (route) => {
    calls++;
    return calls === 1
      ? route.fulfill({ status: 500, json: { error: "boom" } })
      : route.fulfill({ json: mission });
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Vérifie le Wi-Fi");
  await expect(page.getByRole("alert").locator('[data-pose="noSignal"]')).toBeVisible();
  await page.getByRole("button", { name: /Réessayer/ }).click();
  await expect(page.getByText("Mission en cours")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
});

test("archives show the expanded mission card", async ({ page }) => {
  await mockApi(page, {
    all: [{ ...mission, is_current: true, submissions: [] }],
  });
  await page.goto("/missions");
  await page.getByText("Voir plus").click();
  await expect(page.getByTestId("mission-card")).toHaveCSS("opacity", "1");
});

test("archives show the stickers and keep the next missions a surprise", async ({
  page,
}) => {
  const approved = review({
    mission_id: 1,
    status: "approved",
    media_url: "/images/uploads/robot.mp4",
    media_url_2: "/images/uploads/programme.png",
  });
  await mockApi(page, {
    all: [
      { ...mission, id: 1, title: "Finie", is_current: false, submissions: [approved] },
      { ...mission, id: 2, title: "En cours", is_current: true, submissions: [] },
      { ...mission, id: 3, title: "Secrète", is_current: false, submissions: [] },
      { ...mission, id: 4, title: "Encore plus secrète", is_current: false, submissions: [] },
    ],
  });
  // A 1×1 PNG for the screenshot of his program.
  await page.route("**/images/uploads/programme.png**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    }),
  );
  await page.goto("/missions");

  await expect(page.getByText("1 mission réussie sur 4")).toBeVisible(VISIBLE);
  const collection = page.getByRole("region", { name: /Ma collection/ });
  await expect(collection.getByRole("listitem")).toHaveText(["🦖"]);
  // Latest first, without the missions still to come.
  await expect(page.getByRole("heading", { level: 1 }).filter({ hasText: /Finie|En cours|Secrète/ })).toHaveText(["En cours", "Finie"]);
  await expect(page.getByText(/Secrète/)).toHaveCount(0);
  await expect(page.getByText("🔒 Encore 2 missions à débloquer", { exact: false })).toBeVisible();
  await expect(page.getByText("🎉 Réussie")).toBeVisible();

  // Both things he sent show in the page, with Tonton's word for it.
  await page.getByText("Voir plus").last().click();
  await expect(page.getByText("🎉 Validée")).toBeVisible();
  await expect(page.locator('video[src="/images/uploads/robot.mp4"]')).toBeVisible();
  await expect(page.getByRole("img", { name: "💻 Capture du programme" })).toBeVisible();
});

test("the carnet shows the blocks of the program he sent", async ({ page }) => {
  const approved = review({ mission_id: 1, status: "approved", program });
  await mockApi(page, {
    all: [
      { ...mission, id: 1, title: "Finie", is_current: false, submissions: [approved] },
      { ...mission, id: 2, title: "En cours", is_current: true, submissions: [] },
    ],
  });
  await page.goto("/missions");
  await page.getByText("Voir plus").last().click();

  const sent = page.getByTestId("program");
  await expect(sent).toContainText("🧩 Mon programme · 4 blocs");
  await sent.scrollIntoViewIfNeeded();
  await expect(sent.locator(".blocklyBlockCanvas .blocklyPath").first()).toBeVisible(VISIBLE);
  await expect(page.getByRole("img", { name: "💻 Capture du programme" })).toHaveCount(0);
});
