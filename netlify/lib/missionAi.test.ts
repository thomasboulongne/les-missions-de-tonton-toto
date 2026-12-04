import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { MISSION_LIBRARY } from "../../src/missions";
import {
  AiError,
  DEFAULT_MODEL,
  aiAccess,
  aiSettings,
  describeApiError,
  finishMission,
  generateMission,
  systemPrompt,
  usageCostUsd,
  userPrompt,
  type ClaudeClient,
  type GeneratedMission,
} from "./missionAi";

const generated: GeneratedMission = {
  title: "  Le robot   pâtissier ",
  chapter: "ultrason",
  difficulty: "tricky",
  skills: ["condition", "ultrason", "condition"],
  minutes: 32.4,
  materials: ["Un gobelet", "  "],
  story: "Tonton Toto fait des crêpes. Le robot veut l'aider.",
  objective: "Programme le robot pour qu'il s'arrête devant le gobelet.",
  constraints: ["Utilise « attendre jusqu'à »."],
  success_criteria: ["Il s'arrête avant le gobelet.", "Il joue un son."],
  hint1: "Pense au radar.",
  hint2: "« avancer à 50 tr/min », puis « attendre jusqu'à ».",
  tonton_note: "Teste sur le carrelage.",
  why: "Il a réussi le radar, on ajoute l'attente.",
};

function fakeClient(response: Record<string, unknown>) {
  const parse = vi.fn().mockResolvedValue({
    stop_reason: "end_turn",
    parsed_output: generated,
    usage: {
      input_tokens: 400,
      output_tokens: 3000,
      cache_creation_input_tokens: 6000,
      cache_read_input_tokens: 0,
    },
    ...response,
  });
  return { client: { messages: { parse } } as unknown as ClaudeClient, parse };
}

const settings = { model: DEFAULT_MODEL, effort: "medium" as const, monthlyBudgetUsd: 1 };

describe("settings", () => {
  it("uses Opus 5.5 at medium effort with a 1 $ budget by default", () => {
    expect(aiSettings({})).toEqual({
      model: "claude-opus-5-5",
      effort: "medium",
      monthlyBudgetUsd: 1,
    });
  });

  it("spends less by default when Netlify credits pay", () => {
    expect(
      aiSettings({ NETLIFY_AI_GATEWAY_KEY: "k", NETLIFY_AI_GATEWAY_URL: "https://g" }),
    ).toMatchObject({ monthlyBudgetUsd: 0.5 });
    // Thomas's own budget still wins.
    expect(
      aiSettings({
        NETLIFY_AI_GATEWAY_KEY: "k",
        NETLIFY_AI_GATEWAY_URL: "https://g",
        MISSION_AI_MONTHLY_BUDGET_USD: "2",
      }),
    ).toMatchObject({ monthlyBudgetUsd: 2 });
  });

  it("reads the overrides, ignoring bad values", () => {
    expect(
      aiSettings({
        MISSION_AI_MODEL: "claude-sonnet-5-5",
        MISSION_AI_EFFORT: "LOW",
        MISSION_AI_MONTHLY_BUDGET_USD: "0",
      }),
    ).toEqual({ model: "claude-sonnet-5-5", effort: "low", monthlyBudgetUsd: 0 });
    expect(
      aiSettings({ MISSION_AI_EFFORT: "turbo", MISSION_AI_MONTHLY_BUDGET_USD: "-3" }),
    ).toMatchObject({ effort: "medium", monthlyBudgetUsd: 1 });
  });
});

describe("access", () => {
  it("is off without any key", () => {
    expect(aiAccess({})).toBeNull();
  });

  it("knows when Netlify's AI Gateway pays", () => {
    expect(
      aiAccess({
        ANTHROPIC_API_KEY: "gw-key",
        ANTHROPIC_BASE_URL: "https://gateway.example/anthropic",
        NETLIFY_AI_GATEWAY_KEY: "gw-key",
        NETLIFY_AI_GATEWAY_URL: "https://gateway.example",
      }),
    ).toEqual({
      apiKey: "gw-key",
      baseURL: "https://gateway.example/anthropic",
      viaNetlify: true,
    });
    expect(
      aiAccess({ NETLIFY_AI_GATEWAY_KEY: "k", NETLIFY_AI_GATEWAY_URL: "https://g" }),
    ).toEqual({ apiKey: "k", baseURL: "https://g", viaNetlify: true });
  });

  it("uses Thomas's own key, billed by Anthropic", () => {
    expect(
      aiAccess({ ANTHROPIC_API_KEY: "own-key", NETLIFY_AI_GATEWAY_KEY: "gw" }),
    ).toEqual({ apiKey: "own-key", baseURL: undefined, viaNetlify: false });
  });
});

describe("cost", () => {
  it("prices every kind of token", () => {
    expect(
      usageCostUsd("claude-opus-5-5", {
        input_tokens: 1_000_000,
        output_tokens: 1_000_000,
        cache_creation_input_tokens: 1_000_000,
        cache_read_input_tokens: 1_000_000,
      }),
    ).toBeCloseTo(4 + 20 + 5 + 0.2);
  });

  it("assumes the highest price for an unknown model", () => {
    expect(
      usageCostUsd("claude-future-9", { input_tokens: 0, output_tokens: 1_000_000 }),
    ).toBe(50);
  });
});

describe("prompts", () => {
  it("gives the AI the rules, the blocks, the robot and the library", () => {
    const prompt = systemPrompt();
    expect(prompt).toContain("Une mission, une nouvelle idée");
    expect(prompt).toContain("« capteur ultrason (1) : distance jusqu'à l'objet (cm) »");
    expect(prompt).toContain("Les blocs « … jusqu'à la fin » bloquent le programme");
    for (const mission of MISSION_LIBRARY) expect(prompt).toContain(mission.title);
    expect(prompt).not.toContain('"slug"');
    // Thomas is "tu" in its notes, like everywhere in the admin.
    expect(prompt).toContain('address him as "tu"');
    // Stable from call to call, so the API can cache it.
    expect(systemPrompt()).toBe(prompt);
  });

  it("tells the AI what the nephew did and what Thomas wants", () => {
    const prompt = userPrompt(
      {
        difficulty: "easy",
        chapter: "boucles",
        wish: "  il adore les dinosaures ",
        avoid: ["Le T-Rex danseur"],
      },
      [
        { title: "Le robot se réveille", difficulty: "easy", status: "done", hints: 0 },
        {
          title: "La Carte au Trésor",
          difficulty: "tricky",
          status: "needs-work",
          hard: "Le robot ne s'arrête pas devant le mur",
          hints: 2,
        },
        { title: "Le feu tricolore", difficulty: "easy", status: "draft", hints: null },
        { title: "Le radar", difficulty: "easy", status: "submitted", hints: 1 },
      ],
      new Date("2026-12-04T12:00:00Z"),
    );
    expect(prompt).toContain(
      '1. "Le robot se réveille" (facile) : réussie. Sans ouvrir d\'indice.',
    );
    expect(prompt).toContain(
      '2. "La Carte au Trésor" (costaud) : à retravailler : Tonton lui a demandé de réessayer. Il avait ouvert 2 indices sur 2.',
    );
    expect(prompt).toContain(
      'Ce qui a été difficile pour lui : "Le robot ne s\'arrête pas devant le mur"',
    );
    expect(prompt).toContain('3. "Le feu tricolore" (facile) : brouillon, pas encore donnée.\n');
    expect(prompt).toContain(
      '4. "Le radar" (facile) : envoyée, pas encore relue par Tonton. Il avait ouvert 1 indice sur 2.',
    );
    expect(prompt).toContain("- Difficulty: facile.");
    expect(prompt).toContain("- Chapter: 3. Les boucles [boucles].");
    expect(prompt).toContain('- Thomas\'s wishes: "il adore les dinosaures".');
    expect(prompt).toContain('"Le T-Rex danseur"');
    expect(prompt).toContain("Current month: décembre");
  });

  it("lets the AI choose when Thomas has no preference", () => {
    const prompt = userPrompt({}, []);
    expect(prompt).toContain("ce sera sa toute première mission");
    expect(prompt).toContain("- Difficulty: choose what fits where he is now.");
    expect(prompt).toContain("- Thomas's wishes: none.");
    expect(prompt).not.toContain("didn't keep");
  });
});

describe("finishing a mission", () => {
  it("tidies what the model wrote", () => {
    const { mission, warnings } = finishMission(generated);
    expect(mission.title).toBe("Le robot pâtissier");
    expect(mission.skills).toEqual(["condition", "ultrason"]);
    expect(mission.minutes).toBe(32);
    expect(mission.materials).toEqual(["Un gobelet"]);
    expect(warnings).toEqual([]);
  });

  it("flags blocks that mBlock doesn't have", () => {
    const { warnings } = finishMission({
      ...generated,
      hint2: "Utilise « foncer jusqu'au mur » puis « arrêter le moteur encodeur tout ».",
    });
    expect(warnings).toEqual(["Blocs à vérifier dans mBlock : « foncer jusqu'au mur »."]);
  });

  it("refuses an incomplete mission", () => {
    expect(() => finishMission({ ...generated, hint1: " " })).toThrow(AiError);
    expect(() => finishMission({ ...generated, success_criteria: [] })).toThrow(AiError);
  });
});

describe("generating", () => {
  it("asks Claude with the cached rules, the request and the schema", async () => {
    const { client, parse } = fakeClient({});
    const result = await generateMission(client, settings, { wish: "gobelets" }, []);

    const params = parse.mock.calls[0][0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(params.messages[0].content).toContain('"gobelets"');
    expect(params.output_config.effort).toBe("medium");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(params.thinking).toBeUndefined();

    expect(result.mission.title).toBe("Le robot pâtissier");
    expect(result.model).toBe("claude-opus-5-5");
    // 400 input + 6000 cache writes + 3000 output tokens at Opus 5.5 prices.
    expect(result.costUsd).toBeCloseTo((400 * 4 + 6000 * 5 + 3000 * 20) / 1e6);
  });

  it("reports a refusal or a cut answer, with what it cost", async () => {
    for (const stop_reason of ["refusal", "max_tokens"]) {
      const { client } = fakeClient({ stop_reason, parsed_output: null });
      const error = await generateMission(client, settings, {}, []).catch((e) => e);
      expect(error).toBeInstanceOf(AiError);
      expect(error.costUsd).toBeGreaterThan(0);
    }
  });

  it("turns API errors into French messages", async () => {
    const headers = new Headers();
    const cases: [unknown, string][] = [
      [new Anthropic.AuthenticationError(401, {}, "no", headers), "La clé de l'IA"],
      [new Anthropic.RateLimitError(429, {}, "slow down", headers), "Trop de demandes"],
      [new Anthropic.InternalServerError(529, {}, "overloaded", headers), "surchargée"],
      [new Anthropic.APIError(402, {}, "pay", headers), "Plus de crédits"],
      [new Error("boom"), "n'a pas pu inventer"],
    ];
    for (const [error, expected] of cases) {
      expect(describeApiError(error)).toContain(expected);
    }

    const parse = vi
      .fn()
      .mockRejectedValue(new Anthropic.RateLimitError(429, {}, "slow", headers));
    const error = await generateMission(
      { messages: { parse } } as unknown as ClaudeClient,
      settings,
      {},
      [],
    ).catch((e) => e);
    expect(error).toBeInstanceOf(AiError);
    expect(error.message).toContain("Trop de demandes");
  });
});
