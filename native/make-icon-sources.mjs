// Renders the robot logo (public/robot.svg) into the source images that
// `npx @capacitor/assets generate --assetPath native/assets` turns into every
// app icon and splash screen size for Android and iOS. Run it again after
// changing the logo or the colors below:
//
//   node native/make-icon-sources.mjs
//   npx @capacitor/assets@4 generate --assetPath native/assets \
//     --iconBackgroundColor '#fff3d6' --iconBackgroundColorDark '#fff3d6' \
//     --splashBackgroundColor '#f5f7fa' --splashBackgroundColorDark '#f5f7fa'
import { readFileSync } from "node:fs";
import sharp from "sharp";

const ICON_BACKGROUND = "#fff3d6";
const SPLASH_BACKGROUND = "#f5f7fa";
const robot = readFileSync(new URL("../public/robot.svg", import.meta.url));
const out = (name) => new URL(`./assets/${name}`, import.meta.url).pathname;

/** The robot, `size` pixels tall, on a transparent square of `canvas`. */
async function robotOn(canvas, size) {
  const logo = await sharp(robot, { density: 1200 })
    .resize(size, size, { fit: "contain", background: "#0000" })
    .png()
    .toBuffer();
  return sharp({
    create: { width: canvas, height: canvas, channels: 4, background: "#0000" },
  }).composite([{ input: logo, gravity: "center" }]);
}

async function flatten(image, background) {
  return sharp(await image.png().toBuffer()).flatten({ background });
}

// iOS and older Android launchers: the whole icon, no transparency.
await (await flatten(await robotOn(1024, 760), ICON_BACKGROUND)).toFile(
  out("icon-only.png"),
);
// Android adaptive icons: launchers crop the outer third, so the robot
// stays inside the middle 66%.
await (await robotOn(1024, 840)).toFile(out("icon-foreground.png"));
await sharp({
  create: { width: 1024, height: 1024, channels: 3, background: ICON_BACKGROUND },
})
  .png()
  .toFile(out("icon-background.png"));
// Splash screens, centered on the app's background.
for (const name of ["splash.png", "splash-dark.png"]) {
  await (await flatten(await robotOn(2732, 700), SPLASH_BACKGROUND)).toFile(
    out(name),
  );
}
console.log("Wrote native/assets/*.png");
