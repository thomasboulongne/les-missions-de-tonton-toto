import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Registered in src/main.tsx, except inside the Android and iOS apps.
      injectRegister: false,
      manifest: {
        name: "Les missions de Tonton Toto",
        short_name: "Tonton Toto",
        description: "Les missions de programmation mBot2 de Tonton Toto",
        // Mission control: the header's night navy, and the page's navy
        // behind it while the app opens.
        theme_color: "#0f0f1d",
        background_color: "#1a1a2e",
        display: "standalone",
        // A tablet on a stand next to the robot is often in landscape.
        orientation: "any",
        icons: [
          {
            src: "pwa-64x64.png",
            sizes: "64x64",
            type: "image/png",
          },
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2,otf}"],
        // Push notification handlers (public/custom-sw.js)
        importScripts: ["custom-sw.js"],
        // A new version takes over as soon as it is installed, so the app
        // on the nephew's home screen runs it from its next start instead
        // of waiting until every window of it is closed. The plugin only
        // sets these itself when it registers the worker, and src/main.tsx
        // does that instead.
        skipWaiting: true,
        clientsClaim: true,
        // Photos, videos and API calls are not app pages: without this, the
        // service worker answers "open in a new tab" links with the app shell.
        navigateFallbackDenylist: [/^\/images\//, /^\/api\//, /^\/\.netlify\//],
      },
    }),
  ],
  server: {
    port: 5174,
  },
});
