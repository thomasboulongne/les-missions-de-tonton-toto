// Draws every icon from the mascot (public/robot.svg, the mBot2 agent of
// src/components/Mascot) on the console's navy:
//
// - the website's icons in public/: the SVG and .ico favicons, the PWA
//   icons (also the large icon of web push notifications), the iPhone home
//   screen icon, and the monochrome badge of web push notifications;
// - the Android notification icon (android/.../drawable/ic_stat_notify.xml);
// - the sources in native/assets that `npx @capacitor/assets generate` turns
//   into every app icon and splash screen size for Android and iOS.
//
// Run it again after changing the mascot or the colours below, then
// regenerate the apps' files (docs/applications-mobiles.md):
//
//   node native/make-icon-sources.mjs
//   npx @capacitor/assets@4 generate --android --ios --assetPath native/assets \
//     --iconBackgroundColor '#1a1a2e' --iconBackgroundColorDark '#1a1a2e' \
//     --splashBackgroundColor '#1a1a2e' --splashBackgroundColorDark '#1a1a2e'
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

/** The nephew's screens' navy, also the apps' launch background. */
const NAVY = "#1a1a2e";
const CYAN = "#00e5ff";

const file = (path) => new URL(`../${path}`, import.meta.url).pathname;

const robotSvg = readFileSync(file("public/robot.svg"), "utf8");
const robotViewBox = robotSvg.match(/viewBox="([^"]+)"/)[1];
const robotDrawing = robotSvg
  .replace(/^[\s\S]*?<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "")
  .replace(/<!--[\s\S]*?-->/g, "");

/** The mascot in a square of `box` units centred on `center`. */
function robot(box, center) {
  const at = center - box / 2;
  return `<svg x="${at}" y="${at}" width="${box}" height="${box}" viewBox="${robotViewBox}">${robotDrawing}</svg>`;
}

/**
 * An icon on a 1024 unit canvas: the console's navy with two radar rings,
 * corners rounded by `radius`, the mascot `box` units wide. `background:
 * false` leaves only the mascot, `mascot: false` only the background.
 */
function icon({ box = 720, radius = 0, background = true, mascot = true }) {
  const backdrop = background
    ? `<defs><radialGradient id="console" cx="50%" cy="42%" r="72%"><stop offset="0" stop-color="#2a3060"/><stop offset="0.62" stop-color="${NAVY}"/><stop offset="1" stop-color="#0f0f1d"/></radialGradient><radialGradient id="glow"><stop offset="0" stop-color="${CYAN}" stop-opacity="0.24"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="1024" height="1024" rx="${radius}" fill="url(#console)"/>` +
      `<circle cx="512" cy="560" r="360" fill="url(#glow)"/>` +
      `<g fill="none" stroke="${CYAN}" stroke-width="6"><circle cx="512" cy="512" r="300" stroke-opacity="0.28"/><circle cx="512" cy="512" r="430" stroke-opacity="0.16"/></g>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${backdrop}${
    mascot ? robot(box, 512) : ""
  }</svg>`;
}

/** A splash screen: the mascot on flat navy, with faint radar rings. */
function splash() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="${NAVY}"/><g fill="none" stroke="${CYAN}" stroke-width="8"><circle cx="1366" cy="1366" r="560" stroke-opacity="0.16"/><circle cx="1366" cy="1366" r="820" stroke-opacity="0.09"/></g>${robot(
    760,
    1366,
  )}</svg>`;
}

/** Renders `svg` at `size` pixels, sharp from its own drawing. */
function render(svg, size) {
  const width = Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]);
  return sharp(Buffer.from(svg), { density: (72 * size) / width }).resize(
    size,
    size,
  );
}

async function png(svg, size, path) {
  await render(svg, size)
    .png({ compressionLevel: 9 })
    .toFile(file(path));
}

/** An .ico holding PNG images, which every current browser reads. */
async function ico(svg, sizes, path) {
  const images = await Promise.all(
    sizes.map((size) => render(svg, size).png().toBuffer()),
  );
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map((image, i) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(sizes[i], 0);
    entry.writeUInt8(sizes[i], 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(image.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += image.length;
    return entry;
  });
  writeFileSync(file(path), Buffer.concat([header, ...entries, ...images]));
}

// The mascot's outline on a 24 unit grid, for notifications: Android and
// browsers keep only its shape, in one colour. The antenna, the CyberPi
// with its screen cut out, the chassis with its two eyes, the wheels.
const n = (value) => Number(value.toFixed(2));
const roundRect = (x, y, w, h, r) =>
  `M${n(x + r)},${y}h${n(w - 2 * r)}a${r},${r} 0 0 1 ${r},${r}v${n(h - 2 * r)}a${r},${r} 0 0 1 -${r},${r}h-${n(w - 2 * r)}a${r},${r} 0 0 1 -${r},-${r}v-${n(h - 2 * r)}a${r},${r} 0 0 1 ${r},-${r}z`;
const circle = (cx, cy, r) =>
  `M${n(cx - r)},${cy}a${r},${r} 0 1 0 ${n(2 * r)},0a${r},${r} 0 1 0 -${n(2 * r)},0z`;
const OUTLINE = {
  antenna: "M15.2,5.4L16.3,3.5",
  tip: circle(16.6, 2.9, 1.7),
  cyberpi: roundRect(7.5, 5.2, 9, 6.6, 1.4) + roundRect(8.9, 6.5, 6.2, 3.8, 0.7),
  chassis:
    roundRect(2.2, 11, 19.6, 8.6, 2.6) +
    circle(8.4, 15.3, 2.6) +
    circle(8.4, 15.3, 1.1) +
    circle(15.6, 15.3, 2.6) +
    circle(15.6, 15.3, 1.1),
  wheels: circle(5, 19.6, 3) + circle(19, 19.6, 3),
};

function badge() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff"><path d="${OUTLINE.antenna}" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/><path d="${OUTLINE.tip}"/><path d="${OUTLINE.cyberpi}" fill-rule="evenodd"/><path d="${OUTLINE.wheels}"/><path d="${OUTLINE.chassis}" fill-rule="evenodd"/></svg>`;
}

function notificationIcon() {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Status bar icon for notifications: the mascot's outline (written by
     native/make-icon-sources.mjs), in white on transparent as Android
     requires. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24"
    android:tint="#FFFFFF">
    <path
        android:strokeColor="#FFFFFF"
        android:strokeWidth="1.3"
        android:strokeLineCap="round"
        android:pathData="${OUTLINE.antenna}" />
    <path
        android:fillColor="#FFFFFF"
        android:pathData="${OUTLINE.tip}" />
    <path
        android:fillColor="#FFFFFF"
        android:fillType="evenOdd"
        android:pathData="${OUTLINE.cyberpi}" />
    <path
        android:fillColor="#FFFFFF"
        android:pathData="${OUTLINE.wheels}" />
    <path
        android:fillColor="#FFFFFF"
        android:fillType="evenOdd"
        android:pathData="${OUTLINE.chassis}" />
</vector>
`;
}

// The website. "Any" icons are rounded squares; the maskable icon and the
// iPhone's fill their square, and keep the mascot in the middle 80% that
// every mask leaves.
const rounded = icon({ box: 760, radius: 230 });
writeFileSync(file("public/icon.svg"), `${rounded}\n`);
for (const size of [64, 192, 512]) {
  await png(rounded, size, `public/pwa-${size}x${size}.png`);
}
await png(icon({ box: 600 }), 512, "public/maskable-icon-512x512.png");
await png(icon({ box: 740 }), 180, "public/apple-touch-icon-180x180.png");
await ico(icon({ box: 860, radius: 200 }), [16, 32, 48], "public/favicon.ico");
await png(badge(), 96, "public/badge-96x96.png");
writeFileSync(
  file("android/app/src/main/res/drawable/ic_stat_notify.xml"),
  notificationIcon(),
);

// The apps. iOS and older Android launchers: the whole icon. Android
// adaptive icons: the generated mipmap-anydpi-v26 XML insets both layers to
// the part launchers show, then launchers cut it to a circle or a rounded
// square, so the mascot stays inside the circle that fits the square.
await png(icon({ box: 720 }), 1024, "native/assets/icon-only.png");
await png(icon({ box: 680, background: false }), 1024, "native/assets/icon-foreground.png");
await png(icon({ mascot: false }), 1024, "native/assets/icon-background.png");
for (const name of ["splash.png", "splash-dark.png"]) {
  await render(splash(), 2732)
    .flatten({ background: NAVY })
    .png({ compressionLevel: 9 })
    .toFile(file(`native/assets/${name}`));
}
console.log("Wrote the icons in public/, native/assets/ and ic_stat_notify.xml");
