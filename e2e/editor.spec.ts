import { test, expect, type Page } from "@playwright/test";

// The atelier: mBlock's blocks for the mBot2 and the Python they make. It
// needs no server, so nothing is mocked: a call to the API would fail.

const VISIBLE = { timeout: 15_000 };

/** The picture at the start of the palette block whose text matches. */
async function paletteBlock(page: Page, text: RegExp) {
  const label = page.locator(".blocklyFlyout text").filter({ hasText: text }).first();
  await expect(label).toBeVisible(VISIBLE);
  return label.evaluate((element) => {
    const picture = element.closest("g.blocklyDraggable")!.querySelector("image")!;
    const { x, y, width, height } = picture.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });
}

/** Drags from `from` to `to` in small steps, the way a finger does. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 10, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

async function openCategory(page: Page, name: string) {
  await page.getByRole("treeitem", { name }).click();
  // The palette scrolls to the category.
  await page.waitForTimeout(600);
}

test("the atelier opens with the mBot2's blocks in French", async ({ page }) => {
  const apiCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/.netlify/functions/")) apiCalls.push(request.url());
  });
  await page.goto("/atelier");

  for (const category of ["Audio", "Évènements", "Moteurs", "Capteur Ultrason 2", "Capteur Quad RGB"]) {
    await expect(page.getByRole("treeitem", { name: category })).toBeVisible(VISIBLE);
  }
  await expect(
    page.locator(".blocklyFlyout text").filter({ hasText: /^lire\s+le\s+son$/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Python" }).click();
  const python = page.getByTestId("python");
  await expect(python).toContainText("import event, time, cyberpi");
  await expect(python).toContainText("@event.start");
  expect(apiCalls).toEqual([]);
});

test("blocks dragged from the palette make the Python, and stay after a reload", async ({
  page,
}) => {
  await page.goto("/atelier");
  await openCategory(page, "Évènements");
  const start = await paletteBlock(page, /^lorsque\s+CyberPi\s+démarre$/);
  const flyout = (await page.locator(".blocklyFlyout").boundingBox())!;
  const drop = { x: flyout.x + flyout.width + 60, y: flyout.y + 120 };
  await drag(page, start, drop);

  await openCategory(page, "Moteurs");
  const move = await paletteBlock(page, /^tr\/min\s+pendant$/);
  // Right under the first block: it snaps on.
  await drag(page, move, { x: drop.x, y: drop.y + 50 });

  await page.getByRole("button", { name: "Python" }).click();
  const python = page.getByTestId("python");
  await expect(python).toContainText("import event, time, cyberpi, mbot2");
  await expect(python).toContainText("def on_start():");
  await expect(python).toContainText("mbot2.forward(50, 1)");
  await expect(python).not.toContainText("même sans bloc");

  await page.reload();
  await page.getByRole("button", { name: "Python" }).click();
  await expect(page.getByTestId("python")).toContainText("mbot2.forward(50, 1)", VISIBLE);

  // « Tout effacer », then « Annuler » brings the blocks back.
  await page.getByRole("button", { name: "Tout effacer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Tout effacer" }).click();
  await expect(page.getByTestId("python")).not.toContainText("mbot2", VISIBLE);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByTestId("python")).toContainText("mbot2.forward(50, 1)", VISIBLE);
});

test("a new variable is named in the page's own dialog", async ({ page }) => {
  await page.goto("/atelier");
  await openCategory(page, "Variables");
  await page.locator(".blocklyFlyout .blocklyFlyoutButton").first().click();

  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox").fill("vitesse");
  await dialog.getByRole("button", { name: "OK" }).click();
  await expect(dialog).toBeHidden();

  await expect(
    page.locator(".blocklyFlyout text").filter({ hasText: /^vitesse$/ }),
  ).toBeVisible(VISIBLE);
  await page.getByRole("button", { name: "Python" }).click();
  await expect(page.getByTestId("python")).toContainText("vitesse = 0");
});
