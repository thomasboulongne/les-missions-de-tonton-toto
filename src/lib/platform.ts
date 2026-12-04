/**
 * The Android and iOS apps (see capacitor.config.ts) open this same website.
 * Their native side adds a bridge to every page before it runs, which is how
 * a page knows it is inside an app, and which one: the same check as
 * Capacitor.getPlatform() from @capacitor/core, without loading it on the
 * website.
 */
export type NativePlatform = "android" | "ios";

type BridgeWindow = Window & {
  androidBridge?: unknown;
  webkit?: { messageHandlers?: { bridge?: unknown } };
};

export function nativePlatform(): NativePlatform | null {
  const win = window as BridgeWindow;
  if (win.androidBridge) return "android";
  if (win.webkit?.messageHandlers?.bridge) return "ios";
  return null;
}

export function isNativeApp(): boolean {
  return nativePlatform() !== null;
}

type NativeApp = typeof import("./nativeApp");

let nativeApp: Promise<NativeApp> | null = null;

/**
 * The apps' native side (nativeApp.ts), or null on the website, which never
 * downloads it.
 */
export function loadNativeApp(): Promise<NativeApp> | null {
  if (!isNativeApp()) return null;
  nativeApp ??= import("./nativeApp");
  return nativeApp;
}
