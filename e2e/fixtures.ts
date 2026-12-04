import type { Page } from "@playwright/test";
import type { Mission, SubmissionWithMission } from "../src/types";

export const mission: Mission = {
  id: 2,
  title: "Le Robot Danseur",
  story: "Le mBot2 adore la musique !",
  objective: "Programme une danse de 10 secondes.",
  constraints: ["Au moins 3 mouvements"],
  success_criteria: ["Le robot danse 10 secondes"],
  difficulty: "easy",
  banner_image_url: null,
  setup_image_url: null,
  hint1: "Utilise une boucle",
  hint2: null,
  created_at: "2026-01-01T00:00:00Z",
};

export function review(
  overrides: Partial<SubmissionWithMission> = {},
): SubmissionWithMission {
  return {
    id: 1,
    mission_id: 1,
    mission_title: "Mission 1",
    what_happened: "Ça marche !",
    what_was_hard: null,
    media_url: null,
    media_url_2: null,
    submitted_at: new Date(Date.now() - 86_400_000).toISOString(),
    reviewed: true,
    review_notes: "Super boulot",
    status: "approved",
    reviewed_at: new Date().toISOString(),
    ...overrides,
  };
}

export interface MockSession {
  role: "admin" | "kid" | null;
  familyCodeRequired: boolean;
  adminConfigured: boolean;
}

interface MockApi {
  session?: MockSession;
  current?: Mission | null;
  unread?: SubmissionWithMission[];
  submissions?: SubmissionWithMission[];
  all?: unknown[];
}

export const kidSession: MockSession = {
  role: "kid",
  familyCodeRequired: true,
  adminConfigured: true,
};

export async function mockApi(page: Page, api: MockApi) {
  await page.route("**/.netlify/functions/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.split("/").pop();
    let body: unknown = null;
    if (path === "auth") {
      body = api.session ?? kidSession;
    } else if (path === "missions" && url.searchParams.get("current")) {
      body = api.current ?? null;
    } else if (path === "missions") {
      body = api.all ?? [];
    } else if (
      path === "submissions" &&
      url.searchParams.has("reviewed_since")
    ) {
      body = api.unread ?? [];
    } else if (path === "submissions") {
      body = api.submissions ?? [];
    }
    return route.fulfill({ json: body });
  });
}
