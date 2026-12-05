import { readdirSync, readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

/** Where the editor finds scratch-blocks' pictures (see src/routes/Editor.tsx). */
const BLOCKS_MEDIA = "blocks-media";
const MEDIA_SOURCE = new URL("./node_modules/scratch-blocks/media/", import.meta.url);
const MEDIA_TYPES: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  gif: "image/gif",
  cur: "image/x-icon",
};

/**
 * scratch-blocks draws a few pictures from files it asks for by name (the
 * loop arrow, the menus' arrow, the zoom buttons): this serves them at
 * /blocks-media/ and copies them into the build. Not its sounds: the editor
 * makes none.
 */
function scratchBlocksMedia(): Plugin {
  const files = () =>
    readdirSync(MEDIA_SOURCE).filter((name) => (name.split(".").pop() ?? "") in MEDIA_TYPES);
  const read = (name: string) => readFileSync(new URL(name, MEDIA_SOURCE));
  return {
    name: "scratch-blocks-media",
    configureServer(server) {
      server.middlewares.use(`/${BLOCKS_MEDIA}/`, (req, res, next) => {
        const name = decodeURIComponent((req.url ?? "").split("?")[0].replace(/^\//, ""));
        if (!files().includes(name)) return next();
        res.setHeader("Content-Type", MEDIA_TYPES[name.split(".").pop() ?? ""]);
        res.end(read(name));
      });
    },
    generateBundle() {
      for (const name of files()) {
        this.emitFile({ type: "asset", fileName: `${BLOCKS_MEDIA}/${name}`, source: read(name) });
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    scratchBlocksMedia(),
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
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // The editor's block library is one 1.9 MB file: kept offline too,
        // so the atelier opens at once on the tablet.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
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
  build: {
    rollupOptions: {
      output: {
        // The block library (about 2 MB) gets a file of its own, which
        // keeps its name, and its place in the cache, from one version of
        // the site to the next. Only the editor loads it.
        manualChunks: (id) =>
          id.includes("/node_modules/scratch-blocks/") ? "scratch-blocks" : undefined,
      },
    },
  },
  server: {
    port: 5174,
  },
});
