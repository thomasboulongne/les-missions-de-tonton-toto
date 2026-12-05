import type { Page } from "@playwright/test";
import type {
  Mission,
  Program,
  ProgressStep,
  SubmissionWithMission,
} from "../src/types";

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

const number = (id: string, value: number) => ({
  shadow: { type: "math_number", id, fields: { NUM: value } },
});

/**
 * A program from the atelier, as it saves it: 4 times, move forward then
 * turn left (4 blocks).
 */
export const program: Program = {
  blocks: {
    blocks: [
      {
        type: "cyberpi.cyberpi_when_launch",
        id: "start",
        fields: {},
        next: {
          block: {
            type: "control_repeat",
            id: "loop",
            inputs: {
              TIMES: number("times", 4),
              SUBSTACK: {
                block: {
                  type: "mbot2.mbot2_move_direction_with_time",
                  id: "move",
                  fields: { DIRECTION: "forward" },
                  inputs: { POWER: number("power", 50), TIME: number("time", 1) },
                  next: {
                    block: {
                      type: "mbot2.mbot2_cw_and_ccw_with_angle",
                      id: "turn",
                      fields: { fieldMenu_1: "cw" },
                      inputs: { ANGLE: number("angle", 90) },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
  variables: [{ name: "ma variable", id: "var" }],
};

/**
 * The atelier kept `saved` for mission `missionId` (no mission: the atelier
 * on its own) on the device before the test. What it saves afterwards
 * stays, through reloads.
 */
export async function keepProgram(page: Page, missionId: number | null, saved: Program) {
  await page.addInitScript(
    ({ key, value }) => {
      try {
        if (localStorage.getItem(key) === null) {
          localStorage.setItem(key, JSON.stringify(value));
        }
      } catch {
        // about:blank has no storage.
      }
    },
    {
      key: missionId ? `atelier-programme-mission-${missionId}` : "atelier-programme",
      value: saved,
    },
  );
}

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
    hints_used: null,
    program: null,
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
  /** The progress strip: every published mission and its state. */
  progress?: ProgressStep[];
  unread?: SubmissionWithMission[];
  submissions?: SubmissionWithMission[];
  all?: unknown[];
  /** null: the server has no VAPID keys. */
  vapidKey?: string | null;
  pushDevices?: { kid: number; admin: number };
  /** Which push services the server can send through (all by default). */
  pushServices?: { web: boolean; ios: boolean; android: boolean };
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
    } else if (path === "missions" && url.searchParams.get("progress")) {
      body = api.progress ?? [];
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
    } else if (path === "push-config") {
      body = api.pushServices ?? { web: true, ios: true, android: true };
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

interface FakeApp {
  platform?: "android" | "ios";
  /** Who the app was set up for; null: its first launch. */
  user?: "kid" | "admin" | null;
  /** The notification permission when the app starts. */
  permission?: "granted" | "denied" | "prompt";
  /** What the system's permission prompt answers. */
  answer?: "granted" | "denied";
  /** The token Apple or Google hands over. */
  token?: string;
  /** Android: built with Firebase's google-services.json. */
  firebase?: boolean;
  /** What the app saved the last time it registered for notifications. */
  saved?: { token: string; role: "kid" | "admin" };
}

/** A plugin call the page made, as the fake app saw it. */
export interface AppCall {
  plugin: string;
  method: string;
  options: Record<string, unknown> | undefined;
}

/**
 * Stands in for the native side of the Android or iOS app: the bridge
 * Capacitor adds to the page, with the plugins the website uses. The page
 * then believes it runs inside the app. `appCalls()` lists what it asked
 * for, and `emitAppEvent()` plays an event from the system.
 */
export async function fakeApp(page: Page, options: FakeApp = {}) {
  await page.addInitScript(
    ({ platform, user, permission, answer, token, firebase, saved }) => {
      try {
        if (user && localStorage.getItem("appUser") === null) {
          localStorage.setItem("appUser", user);
        }
        if (saved && localStorage.getItem("pushAppToken") === null) {
          localStorage.setItem("pushAppToken", saved.token);
          localStorage.setItem("pushRole", saved.role);
        }
      } catch {
        // about:blank has no storage.
      }

      const methods = (promises: string[]) => [
        ...promises.map((name) => ({ name, rtype: "promise" })),
        { name: "addListener", rtype: "callback" },
        { name: "removeListener", rtype: "promise" },
      ];
      const calls: {
        plugin: string;
        method: string;
        options: unknown;
      }[] = [];
      const listeners = new Map<
        string,
        { plugin: string; event: string; callback: (data: unknown) => void }
      >();
      let nextId = 1;
      let current = permission;
      const emit = (plugin: string, event: string, data: unknown) => {
        for (const listener of listeners.values()) {
          if (listener.plugin === plugin && listener.event === event) {
            listener.callback(data);
          }
        }
      };
      const answers: Record<string, (options: unknown) => unknown> = {
        "PushNotifications.checkPermissions": () => ({ receive: current }),
        "PushNotifications.requestPermissions": () => {
          if (current === "prompt") current = answer;
          return { receive: current };
        },
        "PushNotifications.register": () => {
          setTimeout(() => emit("PushNotifications", "registration", { value: token }), 50);
          return undefined;
        },
        "NativePush.isAvailable": () => ({ available: firebase }),
        "PushNotifications.removeListener": (options) => {
          listeners.delete((options as { callbackId: string }).callbackId);
          return undefined;
        },
        "App.removeListener": (options) => {
          listeners.delete((options as { callbackId: string }).callbackId);
          return undefined;
        },
      };

      const win = globalThis as Record<string, unknown>;
      if (platform === "android") {
        win.androidBridge = { postMessage: () => {} };
      } else {
        win.webkit = { messageHandlers: { bridge: { postMessage: () => {} } } };
      }
      win.__app = {
        calls,
        emit,
        listening: () => [...listeners.values()].map((l) => `${l.plugin}.${l.event}`),
      };
      win.Capacitor = {
        PluginHeaders: [
          {
            name: "PushNotifications",
            methods: methods([
              "checkPermissions",
              "requestPermissions",
              "register",
              "unregister",
              "createChannel",
              "removeAllDeliveredNotifications",
            ]),
          },
          { name: "App", methods: methods(["exitApp", "getInfo", "getState"]) },
          { name: "SplashScreen", methods: methods(["show", "hide"]) },
          {
            name: "SystemBars",
            methods: methods(["setStyle", "show", "hide", "setAnimation"]),
          },
          ...(platform === "android"
            ? [{ name: "NativePush", methods: methods(["isAvailable"]) }]
            : []),
        ],
        nativePromise: async (plugin: string, method: string, options: unknown) => {
          calls.push({ plugin, method, options });
          const reply = answers[`${plugin}.${method}`];
          return reply ? reply(options) : undefined;
        },
        nativeCallback: (
          plugin: string,
          method: string,
          options: { eventName: string },
          callback: (data: unknown) => void,
        ) => {
          calls.push({ plugin, method, options });
          const id = String(nextId++);
          listeners.set(id, { plugin, event: options.eventName, callback });
          return id;
        },
      };
    },
    {
      platform: options.platform ?? "android",
      user: options.user === undefined ? "kid" : options.user,
      permission: options.permission ?? "prompt",
      answer: options.answer ?? "granted",
      token: options.token ?? "app-token-1",
      firebase: options.firebase ?? true,
      saved: options.saved ?? null,
    },
  );
}

/** The plugin calls the page made, oldest first. */
export async function appCalls(page: Page): Promise<AppCall[]> {
  return page.evaluate(
    () => (globalThis as unknown as { __app: { calls: AppCall[] } }).__app.calls,
  );
}

/** Plays an event from the system, such as a tapped notification. */
export async function emitAppEvent(
  page: Page,
  plugin: string,
  event: string,
  data: unknown,
) {
  await page.evaluate(
    ([plugin, event, data]) =>
      (
        globalThis as unknown as {
          __app: { emit: (plugin: string, event: string, data: unknown) => void };
        }
      ).__app.emit(plugin as string, event as string, data),
    [plugin, event, data] as const,
  );
}

/** The system events the page listens to, as "Plugin.event". */
export async function appListeners(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (globalThis as unknown as { __app: { listening: () => string[] } }).__app.listening(),
  );
}
