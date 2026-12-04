/**
 * What the website does differently inside the Android and iOS apps, through
 * their native plugins. Only loaded there (see loadNativeApp()).
 *
 * Mostly notifications, through Google's (FCM) and Apple's (APNs) push
 * services instead of Web Push: the app asks the system for a token, which
 * the server stores with the role the device asked for
 * (netlify/functions/push-subscriptions.ts), like a browser's push
 * subscription. pushNotifications.ts decides when to do what.
 */
import {
  registerPlugin,
  SystemBars,
  SystemBarsStyle,
  type PluginListenerHandle,
} from "@capacitor/core";
import { App } from "@capacitor/app";
import { PushNotifications } from "@capacitor/push-notifications";
import { SplashScreen } from "@capacitor/splash-screen";
import { request } from "./api";
import { nativePlatform, type NativePlatform } from "./platform";

/** The app's own plugin (android/.../NativePushPlugin.java), Android only. */
const NativePush = registerPlugin<{
  isAvailable(): Promise<{ available: boolean }>;
}>("NativePush");

export const platform = nativePlatform() as NativePlatform;

/** The Android channel the server sends to (netlify/lib/fcm.ts). */
const ANDROID_CHANNEL = "missions";

/** How long to wait for Apple or Google to hand over a token. */
const TOKEN_TIMEOUT_MS = 20_000;

let available: Promise<boolean> | null = null;

/**
 * Whether this app can get notifications at all: the server must be set up
 * for this platform (Apple's key for iOS, Firebase for Android), and the
 * Android app must have been built with Firebase's google-services.json,
 * without which registering crashes it.
 */
export function isAvailable(): Promise<boolean> {
  available ??= (async () => {
    const services = await request<Partial<Record<NativePlatform, boolean>>>(
      "push-config",
      { signalAuthRequired: false },
    );
    if (services[platform] !== true) return false;
    if (platform === "android") {
      return (await NativePush.isAvailable()).available === true;
    }
    return true;
  })().catch(() => {
    available = null; // ask again next time
    return false;
  });
  return available;
}

export type Permission = "granted" | "denied" | "prompt";

function permissionOf(receive: string): Permission {
  // Android says "prompt-with-rationale" after a first refusal: it can
  // still ask again.
  if (receive === "granted" || receive === "denied") return receive;
  return "prompt";
}

export async function permission(): Promise<Permission> {
  return permissionOf((await PushNotifications.checkPermissions()).receive);
}

/** Shows the system's permission prompt, unless it was already answered. */
export async function requestPermission(): Promise<Permission> {
  return permissionOf((await PushNotifications.requestPermissions()).receive);
}

/** Registers with Apple or Google, and returns this device's token. */
export async function register(): Promise<string> {
  if (platform === "android") {
    // Android 8+ files every notification under a channel, which people
    // can mute in the settings. The server's notifications use this one.
    await PushNotifications.createChannel({
      id: ANDROID_CHANNEL,
      name: "Missions",
      description: "Les nouvelles missions et les réponses de Tonton Toto",
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  }

  const listeners: Promise<PluginListenerHandle>[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const token = new Promise<string>((resolve, reject) => {
      listeners.push(
        PushNotifications.addListener("registration", ({ value }) =>
          resolve(value),
        ),
        PushNotifications.addListener("registrationError", ({ error }) =>
          reject(new Error(error)),
        ),
      );
      timer = setTimeout(
        () => reject(new Error("No push token from the system")),
        TOKEN_TIMEOUT_MS,
      );
    });
    await Promise.all(listeners);
    await PushNotifications.register();
    return await token;
  } finally {
    clearTimeout(timer);
    for (const listener of listeners) {
      listener.then((handle) => handle.remove()).catch(() => {});
    }
  }
}

/**
 * Calls `callback` when a notification arrives while the app is open, and
 * when the app comes back to the foreground, which an app's web view does
 * not always report as a visibility change.
 */
export function onPush(callback: () => void): () => void {
  const listeners = [
    PushNotifications.addListener("pushNotificationReceived", () => callback()),
    App.addListener("resume", () => callback()),
  ];
  return () => {
    for (const listener of listeners) {
      listener.then((handle) => handle.remove()).catch(() => {});
    }
  };
}

/**
 * Calls `open` with the page of each notification that is tapped, including
 * the one that launched the app.
 */
export function onNotificationTap(open: (path: string) => void): () => void {
  const listener = PushNotifications.addListener(
    "pushNotificationActionPerformed",
    ({ actionId, notification }) => {
      const url: unknown = notification.data?.url;
      if (
        actionId === "tap" &&
        typeof url === "string" &&
        url.startsWith("/") &&
        !url.startsWith("//")
      ) {
        open(url);
      }
    },
  );
  return () => {
    listener.then((handle) => handle.remove()).catch(() => {});
  };
}

/** Hides the robot shown while the app starts. */
export function hideSplashScreen(): void {
  SplashScreen.hide().catch(() => {});
}

/**
 * The status bar's icons, for the page under them: light icons over the
 * nephew's dark screens (src/components/MissionControl), dark ones over the
 * admin's light page, as the apps start (capacitor.config.ts).
 */
export function setSystemBarsFor(page: "dark" | "light"): void {
  SystemBars.setStyle({
    style: page === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
  }).catch(() => {});
}
