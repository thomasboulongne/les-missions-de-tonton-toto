import { jsonBody, request } from "./api";
import { isNativeApp, loadNativeApp } from "./platform";

type NativeApp = NonNullable<Awaited<ReturnType<typeof loadNativeApp>>>;

/**
 * Whose notifications a device gets: "admin" for Thomas's (new
 * submissions), "kid" for his nephew's (reviews, new missions).
 */
export type PushRole = "kid" | "admin";

/**
 * Where this device stands with one person's push notifications:
 * - "unsupported": the browser cannot receive them
 * - "ios-install": iPhone or iPad in Safari, which only allows them once the
 *   app is added to the home screen and opened from there
 * - "unavailable": the server has no VAPID keys yet (in the Android and iOS
 *   apps: no Firebase or Apple key for that platform)
 * - "denied": notifications are blocked for this site or app
 * - "off": they can be turned on
 * - "on": this device receives them
 * - "other-role": this device receives the other person's
 */
export type PushState =
  | "unsupported"
  | "ios-install"
  | "unavailable"
  | "denied"
  | "off"
  | "on"
  | "other-role";

/** Fired on `window` after this device turns notifications on or off. */
export const PUSH_STATE_EVENT = "tonton:push-state";

/** Message the service worker posts to open windows when a push arrives. */
const PUSH_MESSAGE_TYPE = "tonton:push";

// Set when someone turns notifications off here, so the app doesn't quietly
// turn them back on the next time it opens.
const OPTED_OUT_KEY = "pushOptedOut";

// The role this device was last registered with. Nobody has to log in, so
// the device itself remembers whether it is Thomas's or his nephew's.
const ROLE_KEY = "pushRole";

// In the Android and iOS apps: the token from Google or Apple that this
// device registered with the server.
const APP_TOKEN_KEY = "pushAppToken";

function savedRole(): PushRole | null {
  const role = localStorage.getItem(ROLE_KEY);
  return role === "admin" || role === "kid" ? role : null;
}

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  // iPadOS presents itself as a Mac; touch support gives it away.
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isPushSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

let publicKey: Promise<string | null> | null = null;

/** The server's VAPID public key, or null when push is not set up. */
function getPublicKey(): Promise<string | null> {
  publicKey ??= request<{ publicKey: string }>("vapid-public-key", {
    signalAuthRequired: false,
  })
    .then((data) => data.publicKey || null)
    .catch(() => {
      publicKey = null; // ask again next time
      return null;
    });
  return publicKey;
}

function decodeKey(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function keyMatches(
  current: ArrayBuffer | null | undefined,
  expected: Uint8Array,
): boolean {
  // A browser that doesn't report the key keeps its subscription: replacing
  // it on every visit could leave the device with none.
  if (!current) return true;
  if (current.byteLength !== expected.byteLength) return false;
  const bytes = new Uint8Array(current);
  return bytes.every((byte, i) => byte === expected[i]);
}

async function currentRegistration() {
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Waits for the service worker, which `ready` alone may never deliver. */
async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), 10_000),
  );
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    timeout,
  ]);
  if (!registration) throw new Error("Service worker not ready");
  return registration;
}

/**
 * Returns a subscription made with the server's current key, replacing one
 * made with an older key (it could no longer receive anything).
 */
async function subscribe(
  registration: ServiceWorkerRegistration,
  key: string,
): Promise<PushSubscription> {
  const applicationServerKey = decodeKey(key);
  const existing = await registration.pushManager.getSubscription();
  if (
    existing &&
    keyMatches(existing.options?.applicationServerKey, applicationServerKey)
  ) {
    return existing;
  }
  await existing?.unsubscribe();
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });
}

/**
 * Registers the device with the server. Without a role, the server keeps
 * the one it has for this device.
 */
async function saveSubscription(
  subscription: PushSubscription,
  role: PushRole | null,
  signalAuthRequired = true,
) {
  const saved = await request<{ role?: unknown }>("push-subscriptions", {
    ...jsonBody("POST", { ...subscription.toJSON(), role: role ?? undefined }),
    signalAuthRequired,
  });
  rememberRole(saved, role);
}

/** Keeps the role the server gave this device. */
function rememberRole(saved: { role?: unknown }, role: PushRole | null) {
  const next =
    saved.role === "admin" || saved.role === "kid" ? saved.role : role;
  if (next) localStorage.setItem(ROLE_KEY, next);
}

/** The apps' version of saveSubscription(). */
async function saveAppToken(
  app: NativeApp,
  token: string,
  role: PushRole | null,
  signalAuthRequired = true,
) {
  const previous = localStorage.getItem(APP_TOKEN_KEY);
  const saved = await request<{ role?: unknown }>("push-subscriptions", {
    ...jsonBody("POST", {
      platform: app.platform,
      token,
      role: role ?? undefined,
      // Google and Apple sometimes replace a device's token: the new one
      // takes the old one's role.
      previous_token: previous && previous !== token ? previous : undefined,
    }),
    signalAuthRequired,
  });
  localStorage.setItem(APP_TOKEN_KEY, token);
  rememberRole(saved, role);
}

async function forgetAppToken() {
  const token = localStorage.getItem(APP_TOKEN_KEY);
  localStorage.removeItem(APP_TOKEN_KEY);
  if (token) {
    await request("push-subscriptions", jsonBody("DELETE", { token })).catch(
      () => {
        // Nothing more to do offline: the device just won't show them.
      },
    );
  }
}

function announce() {
  window.dispatchEvent(new Event(PUSH_STATE_EVENT));
}

/** Where this device stands with `role`'s notifications. */
export async function getPushState(role: PushRole): Promise<PushState> {
  const app = loadNativeApp();
  if (app) return getAppPushState(await app, role);
  if (!isPushSupported()) {
    return isIOS() && !isStandalone() ? "ios-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  if (!(await getPublicKey())) return "unavailable";
  if (Notification.permission !== "granted") return "off";
  const registration = await currentRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return "off";
  // Devices registered before roles existed are the nephew's.
  return (savedRole() ?? "kid") === role ? "on" : "other-role";
}

async function getAppPushState(
  app: NativeApp,
  role: PushRole,
): Promise<PushState> {
  if (!(await app.isAvailable())) return "unavailable";
  const permission = await app.permission();
  if (permission === "denied") return "denied";
  if (permission !== "granted" || !localStorage.getItem(APP_TOKEN_KEY)) {
    return "off";
  }
  return (savedRole() ?? "kid") === role ? "on" : "other-role";
}

/**
 * Ask for permission and subscribe this device to `role`'s notifications.
 * Call it straight from a tap: iPhones and iPads only show the permission
 * prompt after one.
 */
export async function enablePush(role: PushRole): Promise<PushState> {
  const app = loadNativeApp();
  if (app) return enableAppPush(await app, role);
  if (!isPushSupported()) return getPushState(role);

  // First thing after the tap, so the browser still counts it as one.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    announce();
    return permission === "denied" ? "denied" : "off";
  }

  const key = await getPublicKey();
  if (!key) return "unavailable";

  const subscription = await subscribe(await readyRegistration(), key);
  await saveSubscription(subscription, role);
  localStorage.removeItem(OPTED_OUT_KEY);
  announce();
  return "on";
}

async function enableAppPush(app: NativeApp, role: PushRole): Promise<PushState> {
  if (!(await app.isAvailable())) return "unavailable";
  const permission = await app.requestPermission();
  if (permission !== "granted") {
    announce();
    return permission === "denied" ? "denied" : "off";
  }
  await saveAppToken(app, await app.register(), role);
  localStorage.removeItem(OPTED_OUT_KEY);
  announce();
  return "on";
}

export async function disablePush(role: PushRole): Promise<PushState> {
  localStorage.setItem(OPTED_OUT_KEY, "true");
  localStorage.removeItem(ROLE_KEY);
  if (isNativeApp()) {
    await forgetAppToken();
    announce();
    return getPushState(role);
  }
  const registration = isPushSupported() ? await currentRegistration() : null;
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await request(
      "push-subscriptions",
      jsonBody("DELETE", { endpoint: subscription.endpoint }),
    ).catch(() => {
      // The server forgets it anyway the next time a push bounces.
    });
    await subscription.unsubscribe();
  }
  announce();
  return getPushState(role);
}

/**
 * Re-register this device when the app opens. Push services renew
 * subscriptions now and then, the VAPID keys may have changed, and the
 * server must keep knowing whether this device is Thomas's or his nephew's.
 */
export async function syncPushSubscription(): Promise<void> {
  try {
    const app = loadNativeApp();
    if (app) return await syncAppToken(await app);
    if (!isPushSupported() || Notification.permission !== "granted") return;
    if (localStorage.getItem(OPTED_OUT_KEY) === "true") return;
    const key = await getPublicKey();
    const registration = await currentRegistration();
    if (!key || !registration) return;
    // A refusal here (say, an expired admin login) must not sign anyone
    // out: the device just keeps the role the server has for it.
    await saveSubscription(await subscribe(registration, key), savedRole(), false);
    announce();
  } catch {
    // Some browsers only subscribe after a tap: the bell button stays
    // available for that.
  }
}

/**
 * The apps only register devices that turned notifications on in the app:
 * Android before version 13 grants the permission without asking, and
 * Thomas's phone must not start getting his nephew's notifications.
 */
async function syncAppToken(app: NativeApp): Promise<void> {
  if (!localStorage.getItem(APP_TOKEN_KEY) || !(await app.isAvailable())) {
    return;
  }
  if ((await app.permission()) !== "granted") {
    // Turned off in the phone's settings: Apple and Google would still
    // accept notifications for it, so the server would count it.
    await forgetAppToken();
  } else {
    await saveAppToken(app, await app.register(), savedRole(), false);
  }
  announce();
}

/**
 * Calls `callback` whenever a push arrives while the app is open (in the
 * Android and iOS apps, also when they come back to the foreground).
 */
export function onPushMessage(callback: () => void): () => void {
  const app = loadNativeApp();
  if (app) {
    let stop: (() => void) | undefined;
    let stopped = false;
    app.then((native) => {
      if (!stopped) stop = native.onPush(callback);
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }
  if (!("serviceWorker" in navigator)) return () => {};
  const listener = (event: MessageEvent) => {
    if (event.data?.type === PUSH_MESSAGE_TYPE) callback();
  };
  navigator.serviceWorker.addEventListener("message", listener);
  return () => navigator.serviceWorker.removeEventListener("message", listener);
}

/** Removes the dot the service worker puts on the app icon. */
export function clearAppBadge(): void {
  navigator.clearAppBadge?.().catch(() => {});
}

// Reviews the nephew has already seen on this device

const LAST_SEEN_REVIEW_KEY = "lastSeenReviewAt";

export function getLastSeenReviewTime(): string | null {
  return localStorage.getItem(LAST_SEEN_REVIEW_KEY);
}

export function markReviewsAsSeen(): void {
  localStorage.setItem(LAST_SEEN_REVIEW_KEY, new Date().toISOString());
}
