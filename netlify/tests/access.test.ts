/**
 * Every endpoint must check access before touching the database or blob
 * storage. These requests have no valid cookie, so they must all get a
 * 401 without any database configured.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Context } from "@netlify/functions";
import { createSessionToken, SESSION_COOKIE } from "../lib/auth";
import missions from "../functions/missions";
import submissions from "../functions/submissions";
import upload from "../functions/upload";
import images from "../functions/images";
import pushSubscriptions from "../functions/push-subscriptions";

const env = { ...process.env };
const config = {
  secret: "test-secret",
  adminPassword: "pw",
  familyCode: "code",
};

beforeAll(() => {
  process.env.SESSION_SECRET = config.secret;
  process.env.ADMIN_PASSWORD = config.adminPassword;
  process.env.FAMILY_CODE = config.familyCode;
  delete process.env.DATABASE_URL;
});

afterAll(() => {
  process.env = { ...env };
});

const kidCookie = () =>
  `${SESSION_COOKIE}=${createSessionToken(config, "kid")}`;

function req(path: string, method = "GET", cookie?: string, body?: unknown) {
  return new Request(`https://example.com/.netlify/functions/${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("access control", () => {
  it.each([
    ["missions (read)", () => missions(req("missions?current=true"))],
    ["missions (progress)", () => missions(req("missions?progress=true"))],
    [
      "missions (create)",
      () => missions(req("missions", "POST", undefined, {})),
    ],
    ["submissions (read)", () => submissions(req("submissions"))],
    [
      "submissions (send)",
      () => submissions(req("submissions", "POST", undefined, {})),
    ],
    ["upload", () => upload(req("upload", "POST"))],
    ["images", () => images(req("images/uploads/a.webp"), {} as Context)],
    [
      "push subscriptions",
      () => pushSubscriptions(req("push-subscriptions", "POST", undefined, {})),
    ],
  ])("%s requires a login", async (_name, call) => {
    expect((await call()).status).toBe(401);
  });

  it.each([
    [
      "create a mission",
      () => missions(req("missions", "POST", kidCookie(), {})),
    ],
    [
      "edit a mission",
      () => missions(req("missions", "PATCH", kidCookie(), {})),
    ],
    [
      "delete a mission",
      () => missions(req("missions", "DELETE", kidCookie(), {})),
    ],
    [
      "reorder the missions",
      () => missions(req("missions", "PUT", kidCookie(), { order: [] })),
    ],
    [
      "see Thomas's drafts",
      () => missions(req("missions?drafts=true", "GET", kidCookie())),
    ],
    [
      "review a submission",
      () => submissions(req("submissions", "PATCH", kidCookie(), {})),
    ],
    [
      "list notification devices",
      () => pushSubscriptions(req("push-subscriptions", "GET", kidCookie())),
    ],
    [
      "get Thomas's notifications",
      () =>
        pushSubscriptions(
          req("push-subscriptions", "POST", kidCookie(), {
            endpoint: "https://push.example/tablet",
            keys: { p256dh: "key", auth: "secret" },
            role: "admin",
          }),
        ),
    ],
  ])("the nephew cannot %s", async (_name, call) => {
    expect((await call()).status).toBe(401);
  });
});
