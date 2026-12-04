/**
 * The AI mission generator's functions, with an in-memory Netlify Blobs,
 * a fake database and a fake Claude.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MissionAiStatus, MissionJob } from "../../src/missions";
import { createSessionToken, SESSION_COOKIE } from "../lib/auth";
import type { ClaudeClient, GeneratedMission } from "../lib/missionAi";
import { viewJob, type Job } from "../lib/missionJobs";
import missionIdeas from "../functions/mission-ideas";
import background, { deps } from "../functions/mission-ideas-background";

type Entry = { data: string; etag: string };

const { blobs, missionRows } = vi.hoisted(() => ({
  blobs: new Map<string, Map<string, { data: string; etag: string }>>(),
  missionRows: [] as Record<string, unknown>[],
}));

vi.mock("@netlify/blobs", () => ({
  getStore: (options: string | { name: string }) => {
    const name = typeof options === "string" ? options : options.name;
    if (!blobs.has(name)) blobs.set(name, new Map());
    const store = blobs.get(name)!;
    let version = 0;
    const read = (key: string, type?: string) => {
      const entry = store.get(key);
      if (!entry) return null;
      return type === "json" ? JSON.parse(entry.data) : entry.data;
    };
    return {
      get: async (key: string, opts?: { type?: string }) => read(key, opts?.type),
      getWithMetadata: async (key: string, opts?: { type?: string }) => {
        const entry: Entry | undefined = store.get(key);
        if (!entry) return null;
        return { data: read(key, opts?.type), etag: entry.etag, metadata: {} };
      },
      setJSON: async (
        key: string,
        value: unknown,
        opts: { onlyIfNew?: boolean; onlyIfMatch?: string } = {},
      ) => {
        const current = store.get(key);
        if (opts.onlyIfNew && current) return { modified: false };
        if (opts.onlyIfMatch && current?.etag !== opts.onlyIfMatch) {
          return { modified: false };
        }
        const etag = `"${name}-${++version}-${Math.random()}"`;
        store.set(key, { data: JSON.stringify(value), etag });
        return { modified: true, etag };
      },
    };
  },
}));

// The missions query, answered from `missionRows`; the schema check is
// covered by the database tests.
vi.mock("../lib/schema", () => ({ ensureSchema: async () => {} }));
vi.mock("../lib/db", () => ({
  db: () => async (strings: TemplateStringsArray) =>
    strings.join("?").includes("FROM missions m") ? missionRows : [],
}));

const generated: GeneratedMission = {
  title: "Le robot pâtissier",
  chapter: "ultrason",
  difficulty: "tricky",
  skills: ["ultrason", "attendre"],
  minutes: 30,
  materials: ["Un gobelet"],
  story: "Tonton Toto fait des crêpes. Le robot veut l'aider.",
  objective: "Programme le robot pour qu'il s'arrête devant le gobelet.",
  constraints: ["Utilise « attendre jusqu'à »."],
  success_criteria: ["Il s'arrête avant le gobelet.", "Il joue un son."],
  hint1: "Pense au radar.",
  hint2: "« avancer à 50 tr/min », puis « attendre jusqu'à ».",
  tonton_note: "Testez sur le carrelage.",
  why: "Il a réussi le radar.",
};

const parse = vi.fn();
const config = { secret: "test-secret", adminPassword: "pw", familyCode: "code" };
const env = { ...process.env };

function call(
  handler: (req: Request) => Promise<Response>,
  path: string,
  method: string,
  role: "admin" | "kid" | null,
  body?: unknown,
) {
  return handler(
    new Request(`https://example.com/.netlify/functions/${path}`, {
      method,
      headers: {
        ...(role
          ? { cookie: `${SESSION_COOKIE}=${createSessionToken(config, role)}` }
          : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}

async function startJob(body: unknown = {}): Promise<string> {
  const res = await call(missionIdeas, "mission-ideas", "POST", "admin", body);
  expect(res.status).toBe(202);
  return ((await res.json()) as { job: string }).job;
}

async function job(id: string): Promise<MissionJob> {
  const res = await call(missionIdeas, `mission-ideas?job=${id}`, "GET", "admin");
  expect(res.status).toBe(200);
  return (await res.json()) as MissionJob;
}

async function status(): Promise<MissionAiStatus> {
  const res = await call(missionIdeas, "mission-ideas", "GET", "admin");
  expect(res.status).toBe(200);
  return (await res.json()) as MissionAiStatus;
}

beforeAll(() => {
  process.env.SESSION_SECRET = config.secret;
  process.env.ADMIN_PASSWORD = config.adminPassword;
  process.env.FAMILY_CODE = config.familyCode;
  deps.client = () =>
    process.env.ANTHROPIC_API_KEY
      ? ({ messages: { parse } } as unknown as ClaudeClient)
      : null;
});

afterAll(() => {
  process.env = { ...env };
});

beforeEach(() => {
  blobs.clear();
  missionRows.splice(0, missionRows.length);
  parse.mockReset();
  parse.mockResolvedValue({
    stop_reason: "end_turn",
    parsed_output: generated,
    usage: { input_tokens: 1000, output_tokens: 2000 },
  });
  process.env.ANTHROPIC_API_KEY = "test-key";
  delete process.env.ANTHROPIC_BASE_URL;
  delete process.env.NETLIFY_AI_GATEWAY_KEY;
  delete process.env.MISSION_AI_MONTHLY_BUDGET_USD;
});

describe("access", () => {
  it.each([
    ["status", () => call(missionIdeas, "mission-ideas", "GET", null)],
    ["new job", () => call(missionIdeas, "mission-ideas", "POST", "kid", {})],
    [
      "running a job",
      () =>
        call(background, "mission-ideas-background", "POST", "kid", {
          job: "00000000-0000-4000-8000-000000000000",
        }),
    ],
  ])("%s is for Thomas only", async (_name, request) => {
    expect((await request()).status).toBe(401);
    expect(parse).not.toHaveBeenCalled();
  });
});

describe("status", () => {
  it("says when there is no key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    expect(await status()).toMatchObject({ available: false, reason: "no-key" });
    const res = await call(missionIdeas, "mission-ideas", "POST", "admin", {});
    expect(res.status).toBe(503);
  });

  it("can be turned off with a budget of 0", async () => {
    process.env.MISSION_AI_MONTHLY_BUDGET_USD = "0";
    expect(await status()).toMatchObject({ available: false, reason: "disabled" });
  });

  it("shows the model, who pays and the month's spending", async () => {
    expect(await status()).toEqual({
      available: true,
      model: "claude-opus-5-5",
      viaNetlify: false,
      creditsPerUsd: 180,
      month: { usd: 0, count: 0, budgetUsd: 1 },
    });
  });
});

describe("a generation job", () => {
  it("invents a mission from what the nephew has done", async () => {
    missionRows.push(
      { title: "Le robot se réveille", difficulty: "easy", is_draft: false, status: "approved" },
      {
        title: "La Carte au Trésor",
        difficulty: "tricky",
        is_draft: false,
        status: "needs_work",
        what_was_hard: "Il fonce dans le mur",
        hints_used: 2,
      },
      { title: "Le feu tricolore", difficulty: "easy", is_draft: true, status: null },
    );
    const id = await startJob({ wish: "des crêpes", difficulty: "tricky" });
    expect(await job(id)).toMatchObject({ id, status: "queued" });

    const run = await call(background, "mission-ideas-background", "POST", "admin", {
      job: id,
    });
    expect(run.status).toBe(204);

    const done = await job(id);
    expect(done.status).toBe("done");
    expect(done.result?.mission).toMatchObject({
      title: "Le robot pâtissier",
      chapter: "ultrason",
      why: "Il a réussi le radar.",
    });
    expect(done.result?.warnings).toEqual([]);
    expect(done.result?.costUsd).toBeCloseTo((1000 * 4 + 2000 * 20) / 1e6);

    const prompt = parse.mock.calls[0][0].messages[0].content as string;
    expect(prompt).toContain('1. "Le robot se réveille" (facile) : réussie.');
    expect(prompt).toContain("à retravailler");
    expect(prompt).toContain("Il avait ouvert 2 indices sur 2.");
    expect(prompt).toContain('"Il fonce dans le mur"');
    expect(prompt).toContain('"Le feu tricolore" (facile) : brouillon');
    expect(prompt).toContain('"des crêpes"');
    expect(prompt).toContain("- Difficulty: costaud.");

    expect((await status()).month).toMatchObject({ count: 1 });
    expect((await status()).month.usd).toBeCloseTo(0.044);
  });

  it("runs only once, even when started twice", async () => {
    const id = await startJob();
    await Promise.all([
      call(background, "mission-ideas-background", "POST", "admin", { job: id }),
      call(background, "mission-ideas-background", "POST", "admin", { job: id }),
    ]);
    await call(background, "mission-ideas-background", "POST", "admin", { job: id });
    expect(parse).toHaveBeenCalledTimes(1);
    expect((await job(id)).status).toBe("done");
  });

  it("keeps the AI's error for the admin, and counts what it cost", async () => {
    parse.mockResolvedValue({
      stop_reason: "refusal",
      parsed_output: null,
      usage: { input_tokens: 1000, output_tokens: 10 },
    });
    const id = await startJob();
    await call(background, "mission-ideas-background", "POST", "admin", { job: id });
    expect(await job(id)).toMatchObject({
      status: "error",
      error: expect.stringContaining("refusé"),
    });
    expect((await status()).month.count).toBe(1);
  });

  it("stops when the month's budget is spent", async () => {
    process.env.MISSION_AI_MONTHLY_BUDGET_USD = "0.05";
    parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: generated,
      usage: { input_tokens: 0, output_tokens: 3000 },
    });
    const id = await startJob();
    await call(background, "mission-ideas-background", "POST", "admin", { job: id });
    expect(await status()).toMatchObject({ available: false, reason: "budget" });
    const res = await call(missionIdeas, "mission-ideas", "POST", "admin", {});
    expect(res.status).toBe(429);
  });

  it.each([
    [{ difficulty: "super" }],
    [{ chapter: "chapitre-99" }],
    [{ wish: "x".repeat(601) }],
    [{ avoid: "Le robot pâtissier" }],
  ])("rejects a bad request %j", async (body) => {
    const res = await call(missionIdeas, "mission-ideas", "POST", "admin", body);
    expect(res.status).toBe(400);
  });

  it("answers 404 for an unknown job and 400 for a bad id", async () => {
    const unknown = await call(
      missionIdeas,
      "mission-ideas?job=00000000-0000-4000-8000-000000000000",
      "GET",
      "admin",
    );
    expect(unknown.status).toBe(404);
    const bad = await call(missionIdeas, "mission-ideas?job=../usage", "GET", "admin");
    expect(bad.status).toBe(400);
  });
});

describe("a job that never finishes", () => {
  const base: Job = {
    id: "00000000-0000-4000-8000-000000000000",
    status: "queued",
    createdAt: "2026-12-04T10:00:00.000Z",
    updatedAt: "2026-12-04T10:00:00.000Z",
    request: {},
    missions: [],
  };
  const at = (iso: string) => Date.parse(iso);

  it("is reported as failed when it doesn't start within a minute", () => {
    expect(viewJob(base, at("2026-12-04T10:00:30Z")).status).toBe("queued");
    expect(viewJob(base, at("2026-12-04T10:01:30Z"))).toMatchObject({
      status: "error",
      error: expect.stringContaining("pas démarré"),
    });
  });

  it("is reported as failed when it runs past the background limit", () => {
    const running = { ...base, status: "running" as const };
    expect(viewJob(running, at("2026-12-04T10:10:00Z")).status).toBe("running");
    expect(viewJob(running, at("2026-12-04T10:20:00Z")).status).toBe("error");
  });
});
