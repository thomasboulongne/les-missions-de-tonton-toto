import { generateKeyPairSync, verify } from "node:crypto";
import { createServer, type Http2Server, type IncomingHttpHeaders } from "node:http2";
import type { AddressInfo } from "node:net";
import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import {
  ApnsClient,
  apnsConfig,
  apnsJwt,
  apnsOutcome,
  apnsPayload,
  DEFAULT_BUNDLE_ID,
  type ApnsConfig,
} from "./apns";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const env = { APNS_KEY_ID: "ABC123DEFG", APNS_TEAM_ID: "TEAM123456", APNS_PRIVATE_KEY: pem };

const message = {
  title: "🎉 Mission validée !",
  body: "Bravo pour « Le Robot Danseur » !",
  url: "/",
  tag: "review-7",
};

function decode(part: string) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

describe("apnsConfig", () => {
  it("is null until the key, its ID and the team ID are all set", () => {
    expect(apnsConfig({})).toBeNull();
    expect(apnsConfig({ ...env, APNS_TEAM_ID: "" })).toBeNull();
  });

  it("reads the .p8 key pasted on several lines, on one line, or in base64", () => {
    const oneLine = pem.replace(/\n/g, "\\n");
    const base64 = Buffer.from(pem).toString("base64");
    for (const key of [pem, oneLine, base64]) {
      const config = apnsConfig({ ...env, APNS_PRIVATE_KEY: key });
      expect(config).toMatchObject({
        keyId: "ABC123DEFG",
        teamId: "TEAM123456",
        bundleId: DEFAULT_BUNDLE_ID,
      });
    }
  });

  it("uses APNS_BUNDLE_ID when set", () => {
    expect(apnsConfig({ ...env, APNS_BUNDLE_ID: "com.example.app" })?.bundleId).toBe(
      "com.example.app",
    );
  });

  it("is null, with a log, when the key is not a key", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(apnsConfig({ ...env, APNS_PRIVATE_KEY: "not a key" })).toBeNull();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("apnsJwt", () => {
  const config = apnsConfig(env) as ApnsConfig;

  it("is an ES256 token Apple can verify with the key", () => {
    const jwt = apnsJwt(config, 1_000_000);
    const [header, claims, signature] = jwt.split(".");
    expect(decode(header)).toEqual({ alg: "ES256", kid: "ABC123DEFG" });
    expect(decode(claims)).toEqual({ iss: "TEAM123456", iat: 1_000_000 });
    expect(
      verify(
        "sha256",
        Buffer.from(`${header}.${claims}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
  });

  it("is reused for 50 minutes, then renewed", () => {
    const first = apnsJwt(config, 2_000_000);
    expect(apnsJwt(config, 2_000_000 + 49 * 60)).toBe(first);
    const renewed = apnsJwt(config, 2_000_000 + 51 * 60);
    expect(renewed).not.toBe(first);
    expect(decode(renewed.split(".")[1]).iat).toBe(2_000_000 + 51 * 60);
  });
});

describe("apnsPayload", () => {
  it("shows the title and text, badges the icon, and says what to open", () => {
    expect(JSON.parse(apnsPayload(message))).toEqual({
      aps: {
        alert: { title: message.title, body: message.body },
        sound: "default",
        badge: 1,
        "thread-id": "review-7",
      },
      url: "/",
      tag: "review-7",
    });
  });
});

describe("apnsOutcome", () => {
  it.each([
    [{ status: 200 }, "sent"],
    [{ status: 410, reason: "Unregistered" }, "gone"],
    [{ status: 410, reason: "ExpiredToken" }, "gone"],
    [{ status: 400, reason: "DeviceTokenNotForTopic" }, "gone"],
    [{ status: 400, reason: "BadDeviceToken" }, "wrong-environment"],
    [{ status: 403, reason: "InvalidProviderToken" }, "failed"],
    [{ status: 429, reason: "TooManyRequests" }, "failed"],
    [{ status: 503, reason: "ServiceUnavailable" }, "failed"],
  ] as const)("%o is %s", (response, outcome) => {
    expect(apnsOutcome(response)).toBe(outcome);
  });
});

describe("ApnsClient", () => {
  interface Received {
    headers: IncomingHttpHeaders;
    body: string;
  }
  const received: Received[] = [];
  // What the fake Apple server answers, by device token.
  const answers: Record<string, { status: number; reason?: string }> = {
    "good-token": { status: 200 },
    "old-token": { status: 410, reason: "Unregistered" },
    "dev-token": { status: 400, reason: "BadDeviceToken" },
  };
  let server: Http2Server;
  let origin: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        received.push({ headers: req.headers, body });
        const token = req.url.split("/").pop() ?? "";
        const answer = answers[token] ?? { status: 500, reason: "InternalServerError" };
        res.writeHead(answer.status, { "apns-id": "some-id" });
        res.end(answer.reason ? JSON.stringify({ reason: answer.reason }) : "");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  afterEach(() => {
    received.length = 0;
    vi.restoreAllMocks();
  });

  function client() {
    return new ApnsClient(apnsConfig(env) as ApnsConfig, {
      production: origin,
      sandbox: origin,
    });
  }

  it("sends an alert for the app, signed with the key", async () => {
    const apns = client();
    try {
      expect(await apns.send("good-token", message, "production")).toBe("sent");
    } finally {
      apns.close();
    }

    const [{ headers, body }] = received;
    expect(headers).toMatchObject({
      ":method": "POST",
      ":path": "/3/device/good-token",
      "apns-topic": DEFAULT_BUNDLE_ID,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-collapse-id": "review-7",
    });
    expect(headers.authorization).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    const expiration = Number(headers["apns-expiration"]);
    expect(expiration).toBeGreaterThan(Date.now() / 1000 + 6 * 24 * 3600);
    expect(JSON.parse(body)).toEqual(JSON.parse(apnsPayload(message)));
  });

  it("reuses one connection for several devices", async () => {
    const apns = client();
    try {
      const outcomes = await Promise.all([
        apns.send("good-token", message, "production"),
        apns.send("old-token", message, "production"),
        apns.send("dev-token", message, "production"),
      ]);
      expect(outcomes).toEqual(["sent", "gone", "wrong-environment"]);
    } finally {
      apns.close();
    }
    expect(received).toHaveLength(3);
  });

  it("reports Apple's refusals and network failures without throwing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const apns = client();
    try {
      expect(await apns.send("unknown-token", message, "production")).toBe("failed");
    } finally {
      apns.close();
    }

    const offline = new ApnsClient(apnsConfig(env) as ApnsConfig, {
      production: "http://127.0.0.1:1",
      sandbox: "http://127.0.0.1:1",
    });
    try {
      expect(await offline.send("good-token", message, "sandbox")).toBe("failed");
    } finally {
      offline.close();
    }
    expect(error).toHaveBeenCalledTimes(2);
  });
});
