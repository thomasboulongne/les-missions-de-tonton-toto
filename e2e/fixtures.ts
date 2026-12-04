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
  position: 1,
  is_draft: false,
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
  /** null: the server has no VAPID keys. */
  vapidKey?: string | null;
  pushDevices?: { kid: number; admin: number };
}

/** A well-formed VAPID public key (65 bytes, base64url). */
export const VAPID_KEY = Buffer.alloc(65, 4).toString("base64url");

export const adminSession: MockSession = {
  role: "admin",
  familyCodeRequired: true,
  adminConfigured: true,
};

export const kidSession: MockSession = {
  role: "kid",
  familyCodeRequired: true,
  adminConfigured: true,
};

/** No ADMIN_PASSWORD or FAMILY_CODE: nobody logs in. */
export const openSession: MockSession = {
  role: null,
  familyCodeRequired: false,
  adminConfigured: false,
};

/** What the server answers when a device registers for notifications. */
export function savedDevice(body: { role?: string }) {
  return { success: true, id: 1, role: body.role ?? "kid" };
}

export async function mockApi(page: Page, api: MockApi) {
  await page.route("**/.netlify/functions/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.split("/").pop();
    let body: unknown = null;
    if (path === "auth") {
      body = api.session ?? kidSession;
    } else if (path === "missions" && url.searchParams.get("current")) {
      body = api.current ?? null;
    } else if (path === "missions" && route.request().method() === "PUT") {
      body = { success: true };
    } else if (path === "missions") {
      body = api.all ?? [];
    } else if (
      path === "submissions" &&
      url.searchParams.has("reviewed_since")
    ) {
      body = api.unread ?? [];
    } else if (path === "submissions") {
      body = api.submissions ?? [];
    } else if (path === "vapid-public-key") {
      if (api.vapidKey === null) {
        return route.fulfill({ status: 503, json: { error: "not configured" } });
      }
      body = { publicKey: api.vapidKey ?? VAPID_KEY };
    } else if (path === "push-subscriptions") {
      const method = route.request().method();
      body =
        method === "GET"
          ? (api.pushDevices ?? { kid: 0, admin: 0 })
          : method === "POST"
            ? savedDevice(route.request().postDataJSON())
            : { success: true };
    }
    return route.fulfill({ json: body });
  });
}

type Permission = "default" | "granted" | "denied";

interface FakePush {
  /** Notification.permission when the page loads. */
  permission?: Permission;
  /** What the permission prompt answers. */
  answer?: Permission;
  /** Whether this device already has a push subscription. */
  subscribed?: boolean;
  /** Whose notifications the device was registered for, if it remembers. */
  savedRole?: "admin" | "kid";
}

/**
 * Stands in for the browser's notification APIs, which headless browsers
 * don't provide in a usable way.
 */
export async function fakePush(page: Page, options: FakePush = {}) {
  await page.addInitScript(
    ({ permission, answer, subscribed, savedRole, key }) => {
      try {
        if (savedRole && localStorage.getItem("pushRole") === null) {
          localStorage.setItem("pushRole", savedRole);
        }
      } catch {
        // about:blank has no storage.
      }
      const decode = (base64url: string) => {
        const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
        const raw = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
        return Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer;
      };
      let current = permission;
      const makeSubscription = (applicationServerKey: ArrayBuffer) => ({
        endpoint: "https://push.example/this-device",
        options: { applicationServerKey },
        toJSON: () => ({
          endpoint: "https://push.example/this-device",
          keys: { p256dh: "p256dh-key", auth: "auth-secret" },
        }),
        unsubscribe: async () => {
          state.subscription = null;
          return true;
        },
      });
      const state: { subscription: ReturnType<typeof makeSubscription> | null } =
        { subscription: subscribed ? makeSubscription(decode(key)) : null };

      // These run in the page, where globalThis is the window.
      Object.defineProperty(globalThis, "Notification", {
        configurable: true,
        value: class {
          static get permission() {
            return current;
          }
          static async requestPermission() {
            current = answer;
            return current;
          }
        },
      });
      Object.defineProperty(globalThis, "PushManager", {
        configurable: true,
        value: class {},
      });
      const registration = {
        pushManager: {
          getSubscription: async () => state.subscription,
          subscribe: async (options: { applicationServerKey: Uint8Array }) => {
            state.subscription = makeSubscription(
              options.applicationServerKey.buffer as ArrayBuffer,
            );
            return state.subscription;
          },
        },
      };
      Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
          ready: Promise.resolve(registration),
          getRegistration: async () => registration,
          register: async () => registration,
          addEventListener: () => {},
          removeEventListener: () => {},
        },
      });
    },
    {
      permission: options.permission ?? "default",
      answer: options.answer ?? "granted",
      subscribed: options.subscribed ?? false,
      savedRole: options.savedRole ?? null,
      key: VAPID_KEY,
    },
  );
}

/** Removes the push APIs, like Safari on an iPhone outside the home screen. */
export async function withoutPush(page: Page) {
  await page.addInitScript(() => {
    const page = globalThis as Record<string, unknown>;
    delete page.PushManager;
    delete page.Notification;
  });
}
