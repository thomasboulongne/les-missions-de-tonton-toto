import { test, expect, type Page } from "@playwright/test";
import type { GenerationResult, MissionAiStatus } from "../src/missions";
import { adminSession, mission, mockApi } from "./fixtures";

const VISIBLE = { timeout: 10_000 };

/** The live mission, already in the app. */
const treasureMap = {
  ...mission,
  title: "La Carte au Trésor",
  difficulty: "tricky" as const,
  submissions: [],
};

/** Answers the new mission form's POST and keeps what it sent. */
async function captureNewMission(page: Page) {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/.netlify/functions/missions", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    sent.push(body);
    return route.fulfill({
      status: 201,
      json: { ...mission, ...body, id: 9, is_current: false, notification: null },
    });
  });
  return sent;
}

async function openNewMission(page: Page) {
  await page.goto("/admin");
  await page.getByRole("tab", { name: /Nouvelle mission/ }).click();
  return page.getByTestId("mission-ideas");
}

test("a ready mission fills the new mission form", async ({ page }) => {
  await mockApi(page, { session: adminSession, all: [treasureMap] });
  const sent = await captureNewMission(page);

  const ideas = await openNewMission(page);
  // The live mission is in the library too: the first one comes next.
  await expect(ideas.getByText("👉 Prochaine étape conseillée")).toBeVisible(
    VISIBLE,
  );
  await expect(ideas.getByText("Le robot se réveille").first()).toBeVisible();
  await ideas.getByRole("button", { name: "Utiliser cette mission" }).click();

  await expect(page.getByPlaceholder("Le Robot Danseur")).toHaveValue(
    "Le robot se réveille",
  );
  await expect(
    page.getByText("✨ Rempli avec « Le robot se réveille »", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Créer la mission/ }).click();

  await expect(page.getByRole("status")).toContainText("Mission créée");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    title: "Le robot se réveille",
    difficulty: "easy",
    hint1: expect.stringContaining("«"),
    hint2: expect.any(String),
  });
  expect((sent[0].constraints as string[]).length).toBeGreaterThan(0);
  expect((sent[0].success_criteria as string[]).length).toBeGreaterThan(1);
});

test("the library shows what is already in the app, chapter by chapter", async ({
  page,
}) => {
  await mockApi(page, { session: adminSession, all: [treasureMap] });

  const ideas = await openNewMission(page);
  await expect(ideas.getByRole("combobox", { name: "Chapitre" })).toContainText(
    "Chapitre 1 · Premiers pas (1/4)",
    VISIBLE,
  );
  const treasure = ideas.getByRole("button", { name: /La carte au trésor/ });
  await expect(treasure).toContainText("Déjà dans l'appli");

  await treasure.click();
  await expect(ideas.getByText(/1 case = 20 centimètres/).first()).toBeVisible();
  await expect(ideas.getByText("🧑 Pour Tonton (pas affiché à ton neveu)")).toBeVisible();
});

const status: MissionAiStatus = {
  available: true,
  model: "claude-opus-5-5",
  viaNetlify: true,
  creditsPerUsd: 180,
  month: { usd: 0.12, count: 1, budgetUsd: 0.5 },
};

const invented: GenerationResult = {
  model: "claude-opus-5-5",
  costUsd: 0.11,
  warnings: ["Blocs à vérifier dans mBlock : « danser la polka »."],
  mission: {
    title: "Le dinosaure qui rugit",
    story: "Un dinosaure s'est caché dans ton robot !",
    objective: "Quand tu appuies sur le bouton A, le robot rugit et avance.",
    constraints: ["Utilise le bloc « lorsque le bouton A est pressé »"],
    success_criteria: ["Le robot rugit", "Le robot avance"],
    difficulty: "easy",
    hint1: "Commence par un bloc jaune.",
    hint2: "Ajoute « lire le son (salut) jusqu'à la fin ».",
    chapter: "lumieres-sons",
    skills: ["evenements", "son"],
    minutes: 20,
    materials: ["Le robot"],
    tonton_note: "Montre-lui où sont les sons.",
    why: "Il a réussi la télécommande.",
  },
};

test("the AI invents a mission that fills the form", async ({ page }) => {
  await mockApi(page, { session: adminSession, all: [treasureMap] });
  const sent = await captureNewMission(page);
  let request: Record<string, unknown> | null = null;
  let started: Record<string, unknown> | null = null;
  let polls = 0;
  await page.route("**/.netlify/functions/mission-ideas**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/mission-ideas-background")) {
      started = route.request().postDataJSON();
      return route.fulfill({ status: 202, body: "" });
    }
    if (route.request().method() === "POST") {
      request = route.request().postDataJSON();
      return route.fulfill({ status: 202, json: { job: "job-1" } });
    }
    if (url.searchParams.get("job") === "job-1") {
      polls += 1;
      return route.fulfill({
        json:
          polls < 2
            ? { id: "job-1", status: "running", createdAt: new Date().toISOString() }
            : {
                id: "job-1",
                status: "done",
                createdAt: new Date().toISOString(),
                result: invented,
              },
      });
    }
    return route.fulfill({ json: status });
  });

  const ideas = await openNewMission(page);
  await ideas.getByRole("radio", { name: /Inventer avec l'IA/ }).click();
  await expect(ideas.getByText(/0,12 \$ sur 0,50 \$ de budget \(≈ 90 crédits Netlify\)/)).toBeVisible(
    VISIBLE,
  );
  await ideas.getByLabel("Une envie ? (facultatif)").fill("il adore les dinosaures");
  await ideas.getByRole("button", { name: /Inventer une mission/ }).click();

  await expect(ideas.getByRole("heading", { name: "Le dinosaure qui rugit" })).toBeVisible(
    { timeout: 15_000 },
  );
  expect(request).toEqual({ wish: "il adore les dinosaures" });
  expect(started).toEqual({ job: "job-1" });
  await expect(ideas.getByText(/À vérifier : Blocs à vérifier dans mBlock/)).toBeVisible();
  await expect(ideas.getByText(/Coût de cette mission : 0,11 \$ \(≈ 20 crédits Netlify\)/)).toBeVisible();

  await ideas.getByRole("button", { name: "Utiliser cette mission" }).click();
  await expect(page.getByPlaceholder("Le Robot Danseur")).toHaveValue(
    "Le dinosaure qui rugit",
  );
  await page.getByRole("button", { name: /Créer la mission/ }).click();
  await expect(page.getByRole("status")).toContainText("Mission créée");
  expect(sent[0]).toMatchObject({
    title: "Le dinosaure qui rugit",
    constraints: ["Utilise le bloc « lorsque le bouton A est pressé »"],
    hint2: "Ajoute « lire le son (salut) jusqu'à la fin ».",
  });
});

test("the AI explains why it can't be used", async ({ page }) => {
  await mockApi(page, { session: adminSession, all: [] });
  await page.route("**/.netlify/functions/mission-ideas", (route) =>
    route.fulfill({
      json: {
        ...status,
        available: false,
        reason: "no-key",
        viaNetlify: false,
        month: { usd: 0, count: 0, budgetUsd: 1 },
      } satisfies MissionAiStatus,
    }),
  );

  const ideas = await openNewMission(page);
  await ideas.getByRole("radio", { name: /Inventer avec l'IA/ }).click();
  await expect(ideas.getByText(/Ajoute une clé ANTHROPIC_API_KEY/)).toBeVisible(VISIBLE);
  await expect(ideas.getByRole("button", { name: /Inventer une mission/ })).toBeHidden();
});
