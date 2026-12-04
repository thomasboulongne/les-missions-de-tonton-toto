import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  authorize,
  checkCredential,
  createSessionToken,
  normalizeFamilyCode,
  readCookie,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  sessionCookie,
  verifySessionToken,
} from "./auth";
import type { AuthConfig } from "./auth";

const config: AuthConfig = {
  secret: "test-secret",
  adminPassword: "correct horse battery staple",
  familyCode: "robot42",
};

describe("session tokens", () => {
  it("round-trips both roles", () => {
    expect(
      verifySessionToken(config, createSessionToken(config, "admin")),
    ).toBe("admin");
    expect(verifySessionToken(config, createSessionToken(config, "kid"))).toBe(
      "kid",
    );
  });

  it("rejects a token signed with another secret", () => {
    const token = createSessionToken({ ...config, secret: "other" }, "admin");
    expect(verifySessionToken(config, token)).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const token = createSessionToken(config, "kid");
    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({
        r: "admin",
        iat: Math.floor(Date.now() / 1000),
        k: "x",
      }),
    ).toString("base64url");
    expect(verifySessionToken(config, `${forged}.${signature}`)).toBeNull();
  });

  it("rejects garbage", () => {
    expect(verifySessionToken(config, "")).toBeNull();
    expect(verifySessionToken(config, "a.b.c")).toBeNull();
    expect(verifySessionToken(config, "not-a-token")).toBeNull();
  });

  it("expires", () => {
    const issuedAt = Date.now();
    const token = createSessionToken(config, "admin", issuedAt);
    const justBefore = issuedAt + (SESSION_MAX_AGE_SECONDS.admin - 60) * 1000;
    const justAfter = issuedAt + (SESSION_MAX_AGE_SECONDS.admin + 60) * 1000;
    expect(verifySessionToken(config, token, justBefore)).toBe("admin");
    expect(verifySessionToken(config, token, justAfter)).toBeNull();
  });

  it("is invalidated when the credential changes", () => {
    const admin = createSessionToken(config, "admin");
    const kid = createSessionToken(config, "kid");
    expect(
      verifySessionToken({ ...config, adminPassword: "new" }, admin),
    ).toBeNull();
    expect(
      verifySessionToken({ ...config, familyCode: "new" }, kid),
    ).toBeNull();
    // Changing one credential leaves the other role signed in.
    expect(verifySessionToken({ ...config, adminPassword: "new" }, kid)).toBe(
      "kid",
    );
  });

  it("is invalid when the credential is removed", () => {
    const admin = createSessionToken(config, "admin");
    expect(
      verifySessionToken({ ...config, adminPassword: undefined }, admin),
    ).toBeNull();
  });

  it("cannot be created without a credential", () => {
    expect(() =>
      createSessionToken({ ...config, adminPassword: undefined }, "admin"),
    ).toThrow();
  });
});

describe("credentials", () => {
  it("checks credentials", () => {
    expect(checkCredential("robot42", "robot42")).toBe(true);
    expect(checkCredential("robot42", "robot43")).toBe(false);
    expect(checkCredential("robot42", "")).toBe(false);
    expect(checkCredential("robot42", undefined)).toBe(false);
    expect(checkCredential(undefined, "anything")).toBe(false);
  });

  it("normalizes family codes typed on a tablet", () => {
    expect(normalizeFamilyCode("  Robot42 ")).toBe("robot42");
    expect(normalizeFamilyCode("   ")).toBeUndefined();
    expect(normalizeFamilyCode(42)).toBeUndefined();
  });
});

describe("cookies", () => {
  it("reads one cookie among several", () => {
    const req = new Request("https://example.com", {
      headers: { cookie: `a=1; ${SESSION_COOKIE}=abc.def; b=2` },
    });
    expect(readCookie(req, SESSION_COOKIE)).toBe("abc.def");
    expect(readCookie(req, "missing")).toBeNull();
  });

  it("sets a secure, http-only cookie", () => {
    const cookie = sessionCookie("abc.def", "kid");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
  });
});

describe("authorize", () => {
  const env = { ...process.env };

  beforeEach(() => {
    process.env.SESSION_SECRET = config.secret;
    process.env.ADMIN_PASSWORD = config.adminPassword;
    process.env.FAMILY_CODE = "Robot42";
  });

  afterEach(() => {
    process.env = { ...env };
  });

  function requestWith(role?: "admin" | "kid") {
    const headers: Record<string, string> = {};
    if (role) {
      headers.cookie = `${SESSION_COOKIE}=${createSessionToken(config, role)}`;
    }
    return new Request("https://example.com/api/x", { headers });
  }

  it("admin endpoints need the admin cookie", async () => {
    expect((await authorize(requestWith(), "admin"))?.status).toBe(401);
    expect((await authorize(requestWith("kid"), "admin"))?.status).toBe(401);
    expect(await authorize(requestWith("admin"), "admin")).toBeNull();
  });

  it("family endpoints need a kid or admin cookie", async () => {
    expect((await authorize(requestWith(), "family"))?.status).toBe(401);
    expect(await authorize(requestWith("kid"), "family")).toBeNull();
    expect(await authorize(requestWith("admin"), "family")).toBeNull();
  });

  it("family endpoints stay open when FAMILY_CODE is not set", async () => {
    delete process.env.FAMILY_CODE;
    expect(await authorize(requestWith(), "family")).toBeNull();
  });

  it("admin is as open as the kid side when ADMIN_PASSWORD is not set", async () => {
    const adminCookie = requestWith("admin");
    delete process.env.ADMIN_PASSWORD;
    expect(await authorize(requestWith("kid"), "admin")).toBeNull();
    expect((await authorize(requestWith(), "admin"))?.status).toBe(401);
    // An admin cookie from before the password was removed counts for nothing.
    expect((await authorize(adminCookie, "admin"))?.status).toBe(401);
  });

  it("everything is open when neither code is set", async () => {
    delete process.env.ADMIN_PASSWORD;
    delete process.env.FAMILY_CODE;
    expect(await authorize(requestWith(), "admin")).toBeNull();
    expect(await authorize(requestWith(), "family")).toBeNull();
  });
});
