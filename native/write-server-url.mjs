// Runs after `npx cap copy` / `npx cap sync` (the "capacitor:copy:after"
// script in package.json). The offline page bundled in the apps needs to
// know which site to retry: write it next to the page, from the same
// capacitor.config.ts the apps use.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const config = JSON.parse(process.env.CAPACITOR_CONFIG || "{}");
const url = config.server?.url;
const root = process.env.CAPACITOR_ROOT_DIR || process.cwd();
const publicDirs = {
  android: join(root, "android/app/src/main/assets/public"),
  ios: join(root, "ios/App/App/public"),
};
const dir = publicDirs[process.env.CAPACITOR_PLATFORM_NAME];

if (url && dir) {
  writeFileSync(
    join(dir, "server.js"),
    `window.TONTON_SERVER_URL = ${JSON.stringify(url.replace(/\/+$/, ""))};\n`,
  );
}
