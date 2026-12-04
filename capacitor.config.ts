/// <reference types="@capacitor/push-notifications" />
/// <reference types="@capacitor/splash-screen" />
import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android and iOS apps are native shells around the website: they open
 * the deployed site, so every Netlify deploy updates them without a new app
 * build. What they add is what a website can't do everywhere: notifications
 * through Apple's and Google's push services, the camera from inside the app,
 * and an icon on the home screen without "Add to Home Screen".
 *
 * Set CAP_SERVER_URL before `npx cap sync` to point the apps at another
 * deploy, such as a deploy preview, without editing this file.
 */
const serverUrl =
  process.env.CAP_SERVER_URL ||
  "https://les-missions-de-tonton-toto.netlify.app";

const config: CapacitorConfig = {
  appId: "com.thomasboulongne.tontontoto",
  appName: "Tonton Toto",
  // Only the page shown when the site can't be reached: the app itself
  // comes from `server.url`.
  webDir: "native/www",
  // Tells the apps' requests apart from browsers' in Netlify's logs. The
  // website itself looks for the native bridge (src/lib/platform.ts).
  appendUserAgent: "TontonTotoApp",
  // The app's background, shown while the site loads: the navy of the
  // nephew's screens (the admin is light, but only Thomas's copy opens on it).
  backgroundColor: "#1a1a2e",
  server: {
    url: serverUrl,
    errorPath: "offline.html",
    cleartext: serverUrl.startsWith("http://"),
  },
  plugins: {
    SplashScreen: {
      // Hidden by the website once it has drawn its first screen, or after
      // 4 seconds if it never does (no network, for instance).
      launchAutoHide: true,
      launchShowDuration: 4000,
      backgroundColor: "#1a1a2e",
      showSpinner: false,
    },
    PushNotifications: {
      // When the app is open, still show the notification, as the website
      // does (the page refreshes behind it). No badge: the app is open.
      presentationOptions: ["sound", "banner", "list"],
    },
    SystemBars: {
      // Light status bar icons over the navy launch screen. Then each page
      // picks its own (setSystemBarsFor in src/lib/nativeApp.ts). The site
      // draws under the bars and keeps its content clear of them
      // (viewport-fit=cover in index.html, --safe-* in src/styles/global.css).
      style: "DARK",
      initialViewportFitValueHint: "cover",
    },
  },
};

export default config;
