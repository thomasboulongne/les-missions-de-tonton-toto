import { test, expect, type Locator, type Page } from "@playwright/test";
import { keepProgram, mission, program } from "./fixtures";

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

/**
 * Drags from `from` to `to` in small steps, the way a finger does, and
 * runs `beforeDrop` just before letting go.
 */
async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  beforeDrop?: () => Promise<void>,
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 10, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await beforeDrop?.();
  await page.mouse.up();
}

/** The middle of a box on the screen. */
async function middle(locator: Locator) {
  const { x, y, width, height } = (await locator.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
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

test("opened for a mission, the atelier keeps that mission's program apart", async ({
  page,
}) => {
  const saved = (key: string) => page.evaluate((name) => localStorage.getItem(name), key);
  await keepProgram(page, mission.id, program);
  await page.goto(`/atelier?mission=${mission.id}`);
  await expect(page.getByRole("link", { name: "Retour à la mission" })).toHaveAttribute("href", "/");
  await page.getByRole("button", { name: "Python" }).click();
  const python = page.getByTestId("python");
  await expect(python).toContainText("for _ in range(4):", VISIBLE);
  await expect(python).toContainText("mbot2.forward(50, 1)");
  await expect(python).toContainText("mbot2.turn(-90)");

  // Another mission starts on an empty page, and keeps what he builds there.
  await page.goto("/atelier?mission=3");
  await openCategory(page, "Évènements");
  const start = await paletteBlock(page, /^lorsque\s+CyberPi\s+démarre$/);
  const flyout = (await page.locator(".blocklyFlyout").boundingBox())!;
  await drag(page, start, { x: flyout.x + flyout.width + 60, y: flyout.y + 120 });
  await expect
    .poll(() => saved("atelier-programme-mission-3"))
    .toContain("cyberpi.cyberpi_when_launch");
  expect(await saved(`atelier-programme-mission-${mission.id}`)).toContain(
    "mbot2.mbot2_cw_and_ccw_with_angle",
  );

  // The atelier on its own has neither, and no mission to go back to.
  await page.goto("/atelier");
  await page.getByRole("button", { name: "Python" }).click();
  await expect(page.getByTestId("python")).toContainText("même sans bloc", VISIBLE);
  await expect(page.getByRole("link", { name: "Retour à la mission" })).toHaveCount(0);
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

/** The blocks on the page (not in the palette), one per stack. */
const PAGE_BLOCKS = "svg.blocklySvg .blocklyBlockCanvas > g.blocklyDraggable";

/** Drops « lorsque CyberPi démarre » on the page, right of the palette. */
async function dropStartBlock(page: Page) {
  await openCategory(page, "Évènements");
  const start = await paletteBlock(page, /^lorsque\s+CyberPi\s+démarre$/);
  const flyout = (await page.locator("svg.blocklyFlyout").boundingBox())!;
  await drag(page, start, { x: flyout.x + flyout.width + 40, y: flyout.y + 120 });
  const block = page.locator(PAGE_BLOCKS);
  await expect(block).toHaveCount(1);
  return block;
}

test("a tap on the page closes the palette, and a category opens it again", async ({ page }) => {
  await page.goto("/atelier");
  const block = await dropStartBlock(page);
  const before = (await block.boundingBox())!;
  const palette = page.locator("svg.blocklyFlyout");
  const editor = (await page.locator("svg.blocklySvg").boundingBox())!;

  // An empty spot of the page, away from the block and the buttons.
  await page.mouse.click(editor.x + editor.width - 120, editor.y + editor.height / 2);
  await expect(palette).toBeHidden();
  await expect(page.getByRole("treeitem", { selected: true })).toHaveCount(0);
  // The page didn't move under the block.
  let after = (await block.boundingBox())!;
  expect(after.x).toBeCloseTo(before.x, 0);
  expect(after.y).toBeCloseTo(before.y, 0);

  // A category opens it again, right at that category.
  await page.getByRole("treeitem", { name: "Moteurs" }).click();
  await expect(palette).toBeVisible();
  await expect(page.getByRole("treeitem", { name: "Moteurs", selected: true })).toBeVisible();
  const title = (await palette.locator("text").filter({ hasText: /^Moteurs$/ }).boundingBox())!;
  const top = (await palette.boundingBox())!.y;
  expect(title.y - top).toBeGreaterThanOrEqual(0);
  expect(title.y - top).toBeLessThan(40);
  after = (await block.boundingBox())!;
  expect(after.x).toBeCloseTo(before.x, 0);
  expect(after.y).toBeCloseTo(before.y, 0);
});

test("a block dragged onto the trash is deleted, and « Annuler » brings it back", async ({
  page,
}) => {
  await page.goto("/atelier");
  const block = await dropStartBlock(page);
  const trash = page.getByRole("img", { name: "Corbeille" });
  await expect(trash).toBeVisible();

  await drag(page, await middle(block.locator("image").first()), await middle(trash), async () => {
    // The lid lifts over it.
    await expect(trash).toHaveClass(/atelierTrashOpen/);
  });
  await expect(block).toHaveCount(0);
  await expect(trash).not.toHaveClass(/atelierTrashOpen/);

  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(block).toHaveCount(1);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  test("a pinch zooms around the fingers and follows them", async ({ page, context }) => {
    await page.goto("/atelier");
    await openCategory(page, "Évènements");
    const start = await paletteBlock(page, /^lorsque\s+CyberPi\s+démarre$/);
    const flyout = (await page.locator(".blocklyFlyout").boundingBox())!;
    const editor = (await page.locator("svg.blocklySvg").boundingBox())!;
    // The part of the page right of the palette.
    const left = flyout.x + flyout.width;
    const width = editor.x + editor.width - left;
    const middle = editor.y + editor.height / 2;
    await drag(page, start, { x: left + width * 0.4, y: middle - 60 });
    const block = page.locator("svg.blocklySvg .blocklyBlockCanvas > g.blocklyDraggable");
    await expect(block).toHaveCount(1);
    const before = (await block.boundingBox())!;

    // Two fingers part to 2.5 times their gap, and slide a little meanwhile.
    const from = { x: left + width * 0.6, y: middle, gap: width * 0.1 };
    const to = { x: left + width * 0.55, y: middle + 20, gap: width * 0.25 };
    const fingers = (t: number) => {
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const half = (from.gap + (to.gap - from.gap) * t) / 2;
      return [
        { x: x - half, y, id: 0 },
        { x: x + half, y, id: 1 },
      ];
    };
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(0) });
    for (let step = 1; step <= 20; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: fingers(step / 20),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    // The block grew as much as the gap did, and what was between the
    // fingers is still between them: nothing jumped.
    const growth = to.gap / from.gap;
    await expect
      .poll(async () => (await block.boundingBox())!.width)
      .toBeCloseTo(before.width * growth, -1);
    const after = (await block.boundingBox())!;
    expect(Math.abs(after.width - before.width * growth)).toBeLessThan(2);
    expect(Math.abs(after.x - (to.x + (before.x - from.x) * growth))).toBeLessThan(2);
    expect(Math.abs(after.y - (to.y + (before.y - from.y) * growth))).toBeLessThan(2);
  });
});
