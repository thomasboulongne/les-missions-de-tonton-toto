import { generateKeyPairSync, verify } from "node:crypto";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ANDROID_CHANNEL,
  fcmAssertion,
  fcmMessage,
  fcmOutcome,
  fcmServiceAccount,
  resetFcmAccessToken,
  sendFcm,
  type ServiceAccount,
} from "./fcm";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const key = {
  type: "service_account",
  project_id: "tonton-toto",
  private_key_id: "abc",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  client_email: "firebase-adminsdk@tonton-toto.iam.gserviceaccount.com",
  token_uri: "https://oauth2.googleapis.com/token",
};

const message = {
  title: "🚀 Nouvelle mission !",
  body: "« Le Robot Peintre » t'attend. À toi de jouer !",
  url: "/",
  tag: "mission-3",
};

function decode(part: string) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

describe("fcmServiceAccount", () => {
  it("is null when FIREBASE_SERVICE_ACCOUNT is not set", () => {
    expect(fcmServiceAccount({})).toBeNull();
  });

  it("reads the key file as pasted, or base64-encoded", () => {
    const json = JSON.stringify(key);
    for (const value of [json, Buffer.from(json).toString("base64")]) {
      expect(fcmServiceAccount({ FIREBASE_SERVICE_ACCOUNT: value })).toMatchObject({
        projectId: "tonton-toto",
        clientEmail: key.client_email,
        tokenUri: key.token_uri,
      });
    }
  });

  it("is null, with a log, for anything else", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(fcmServiceAccount({ FIREBASE_SERVICE_ACCOUNT: "{}" })).toBeNull();
    expect(fcmServiceAccount({ FIREBASE_SERVICE_ACCOUNT: "not json" })).toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});

describe("fcmAssertion", () => {
  it("is an RS256 token for the messaging scope, signed with the key", () => {
    const account = fcmServiceAccount({
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify(key),
    }) as ServiceAccount;
    const [header, claims, signature] = fcmAssertion(account, 1_000).split(".");
    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(claims)).toEqual({
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: key.token_uri,
      iat: 1_000,
      exp: 4_600,
    });
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(`${header}.${claims}`),
        publicKey,
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
  });
});

describe("fcmMessage", () => {
  it("shows the notification on the app's channel and says what to open", () => {
    expect(fcmMessage("device-token", message)).toEqual({
      message: {
        token: "device-token",
        notification: { title: message.title, body: message.body },
        data: { url: "/", tag: "mission-3" },
        android: {
          priority: "HIGH",
          ttl: "604800s",
          collapse_key: "mission-3",
          notification: {
            tag: "mission-3",
            channel_id: ANDROID_CHANNEL,
            default_sound: true,
          },
        },
      },
    });
  });
});

describe("fcmOutcome", () => {
  const error = (status: string, errorCode?: string) => ({
    error: {
      status,
      details: errorCode ? [{ errorCode }] : [],
    },
  });

  it.each([
    [200, {}, "sent"],
    [404, error("NOT_FOUND", "UNREGISTERED"), "gone"],
    [403, error("PERMISSION_DENIED", "SENDER_ID_MISMATCH"), "gone"],
    [400, error("INVALID_ARGUMENT", "INVALID_ARGUMENT"), "failed"],
    [401, error("UNAUTHENTICATED", "THIRD_PARTY_AUTH_ERROR"), "failed"],
    [503, error("UNAVAILABLE", "UNAVAILABLE"), "failed"],
  ] as const)("%i %o is %s", (status, body, outcome) => {
    expect(fcmOutcome(status, body)).toBe(outcome);
  });
});

describe("sendFcm", () => {
  interface Received {
    url: string;
    headers: IncomingHttpHeaders;
    body: string;
  }
  const received: Received[] = [];
  let server: Server;
  let origin: string;
  let account: ServiceAccount;

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        received.push({ url: req.url ?? "", headers: req.headers, body });
        res.setHeader("Content-Type", "application/json");
        if (req.url === "/token") {
          res.end(JSON.stringify({ access_token: "access-1", expires_in: 3599 }));
          return;
        }
        const { message: sent } = JSON.parse(body);
        if (sent.token === "old-token") {
          res.statusCode = 404;
          res.end(
            JSON.stringify({
              error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] },
            }),
          );
          return;
        }
        res.end(JSON.stringify({ name: "projects/tonton-toto/messages/1" }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    account = fcmServiceAccount({
      FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ ...key, token_uri: `${origin}/token` }),
    }) as ServiceAccount;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  afterEach(() => {
    received.length = 0;
    resetFcmAccessToken();
    vi.restoreAllMocks();
  });

  it("gets an access token once, then sends to each device", async () => {
    expect(await sendFcm(account, "good-token", message, origin)).toBe("sent");
    expect(await sendFcm(account, "old-token", message, origin)).toBe("gone");

    expect(received.map((r) => r.url)).toEqual([
      "/token",
      "/v1/projects/tonton-toto/messages:send",
      "/v1/projects/tonton-toto/messages:send",
    ]);
    const grant = new URLSearchParams(received[0].body);
    expect(grant.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    expect(grant.get("assertion")?.split(".")).toHaveLength(3);
    expect(received[1].headers.authorization).toBe("Bearer access-1");
    expect(JSON.parse(received[1].body)).toEqual(fcmMessage("good-token", message));
  });

  it("reports a failure without throwing when Google can't be reached", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const offline = { ...account, tokenUri: "http://127.0.0.1:1/token" };
    expect(await sendFcm(offline, "good-token", message, origin)).toBe("failed");
    expect(error).toHaveBeenCalled();
  });
});
