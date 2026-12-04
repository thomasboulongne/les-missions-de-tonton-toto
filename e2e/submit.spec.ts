import { test, expect } from "@playwright/test";
import { mission, mockApi } from "./fixtures";

test("a robot video uploads in chunks and is sent with the mission", async ({
  page,
}) => {
  await mockApi(page, { current: mission });
  // He opened the mission's only hint.
  await page.addInitScript((id) => {
    localStorage.setItem(
      `mission-hints-${id}`,
      JSON.stringify({ hint1: true, hint2: false }),
    );
  }, mission.id);

  const chunkIndexes: number[] = [];
  let submitted: Record<string, unknown> | null = null;

  await page.route("**/.netlify/functions/upload**", async (route) => {
    const url = new URL(route.request().url());
    const step = url.searchParams.get("step");
    if (step === "start") {
      expect(route.request().postDataJSON()).toMatchObject({
        contentType: "video/mp4",
        size: 9_000_000,
      });
      return route.fulfill({
        json: { uploadId: "a".repeat(32), chunkSize: 4_000_000 },
      });
    }
    if (step === "chunk") {
      chunkIndexes.push(Number(url.searchParams.get("index")));
      expect(route.request().headers()["content-type"]).toBe(
        "application/octet-stream",
      );
      // Slow enough to see the upload in progress
      await new Promise((resolve) => setTimeout(resolve, 700));
      return route.fulfill({ json: { success: true } });
    }
    if (step === "complete") {
      return route.fulfill({ json: { url: "/images/uploads/robot.mp4" } });
    }
    return route.fulfill({ status: 400, json: { error: "unexpected" } });
  });

  await page.route("**/.netlify/functions/submissions", async (route) => {
    if (route.request().method() === "POST") {
      submitted = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { id: 1, ...submitted } });
    }
    return route.fallback();
  });

  await page.goto("/");
  await page.getByRole("button", { name: /J'ai terminé ma mission/ }).click();
  await page
    .getByPlaceholder("Raconte comment s'est passée ta mission...")
    .fill("Le robot a dansé !");

  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "robot.mp4",
      mimeType: "video/mp4",
      buffer: Buffer.alloc(9_000_000, 1),
    });

  const send = page.getByRole("button", { name: /Attends la fin de l'envoi/ });
  await expect(send).toBeDisabled();
  await expect(page.getByText(/Envoi en cours\.\.\. \d+ %/)).toBeVisible();

  const ready = page.getByRole("button", { name: /Envoyer/ });
  await expect(ready).toBeEnabled({ timeout: 10_000 });
  expect(chunkIndexes.sort()).toEqual([0, 1, 2]);

  await ready.click();
  await expect(page.getByText("Ta mission est partie chez Tonton Toto")).toBeVisible();
  // The agent broadcasts it to the QG.
  await expect(page.getByRole("dialog").locator('[data-pose="sending"]')).toBeVisible();
  expect(submitted).toMatchObject({
    mission_id: mission.id,
    what_happened: "Le robot a dansé !",
    media_url: "/images/uploads/robot.mp4",
    hints_used: 1,
  });
});

test("a file that is not a photo or video is refused", async ({ page }) => {
  await mockApi(page, { current: mission });
  await page.goto("/");
  await page.getByRole("button", { name: /J'ai terminé ma mission/ }).click();
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello"),
    });
  await expect(page.getByRole("alert")).toContainText(
    "Type de fichier non supporté",
  );
});

test("on a small phone, the send button stays in sight while he fills the form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await mockApi(page, { current: mission });
  await page.route("**/.netlify/functions/submissions", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 201, json: { id: 1 } })
      : route.fallback(),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /J'ai terminé ma mission/ }).click();

  const dialog = page.getByRole("dialog");
  // The form is longer than the screen...
  await expect(dialog.getByText("Une photo de l'écran suffit")).not.toBeInViewport();
  // ...and the send button is on it anyway.
  const send = dialog.getByRole("button", { name: /Envoyer/ });
  await expect(send).toBeInViewport({ ratio: 1 });

  await dialog
    .getByPlaceholder("Raconte comment s'est passée ta mission...")
    .fill("Le robot a dansé !");
  await expect(send).toBeInViewport({ ratio: 1 });
  await send.click();
  await expect(dialog).toContainText("Ta mission est partie chez Tonton Toto");
});
