import { test, expect } from "@playwright/test";
import { mission, review, mockApi } from "./fixtures";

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

test("after an approval, celebrates and shows the next mission", async ({
  page,
}) => {
  await mockApi(page, { current: mission, unread: [review()] });
  await page.goto("/");
  const feedback = page.getByTestId("feedback-card");
  await expect(feedback).toHaveCSS("opacity", "1", VISIBLE);
  await expect(feedback).toContainText("Mission validée");
  await expect(page.getByText("Mission en cours")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
  await feedback.getByRole("button").click();
  await expect(feedback).toBeHidden();
  await expect(page.getByText("Mission en cours")).toBeVisible();
});

test("after the last approval, celebrates and shows the all-done screen", async ({
  page,
}) => {
  await mockApi(page, { current: null, unread: [review()] });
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
  await page.getByRole("button", { name: /Réessayer/ }).click();
  await expect(page.getByText("Mission en cours")).toHaveCSS(
    "opacity",
    "1",
    VISIBLE,
  );
});

test("archives show the expanded mission card", async ({ page }) => {
  await mockApi(page, { all: [{ ...mission, submissions: [] }] });
  await page.goto("/missions");
  await page.getByText("Voir plus").click();
  await expect(page.getByTestId("mission-card")).toHaveCSS("opacity", "1");
});
