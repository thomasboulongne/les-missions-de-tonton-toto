import type { Icon } from "./catalog";

/**
 * Our own little drawings for the start of each block, where mBlock shows
 * the extension's picture: the CyberPi board, the mBot2, the ultrasonic
 * sensor's two eyes and the quad RGB sensor's four probes. 28 × 26, like
 * mBlock's.
 */
const DRAWINGS: Record<Icon, string> = {
  cyberpi:
    '<rect x="1.5" y="6.5" width="25" height="13" rx="3"/>' +
    '<rect x="9" y="9" width="10" height="8" rx="1" fill="currentColor" fill-opacity=".35"/>' +
    '<circle cx="5.3" cy="13" r="1.7" fill="currentColor" stroke="none"/>' +
    '<circle cx="22.7" cy="11" r="1.1" fill="currentColor" stroke="none"/>' +
    '<circle cx="22.7" cy="15" r="1.1" fill="currentColor" stroke="none"/>',
  mbot2:
    '<path d="M4 16.5V10a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v6.5"/>' +
    '<path d="M2.5 16.5h23"/>' +
    '<circle cx="8.5" cy="19.5" r="3" fill="currentColor" fill-opacity=".35"/>' +
    '<circle cx="19.5" cy="19.5" r="3" fill="currentColor" fill-opacity=".35"/>' +
    '<circle cx="11" cy="11.5" r="1.4" fill="currentColor" stroke="none"/>' +
    '<circle cx="17" cy="11.5" r="1.4" fill="currentColor" stroke="none"/>',
  ultrasonic:
    '<rect x="1.5" y="6" width="25" height="14" rx="4"/>' +
    '<circle cx="8.5" cy="13" r="4"/>' +
    '<circle cx="19.5" cy="13" r="4"/>' +
    '<circle cx="8.5" cy="13" r="1.5" fill="currentColor" stroke="none"/>' +
    '<circle cx="19.5" cy="13" r="1.5" fill="currentColor" stroke="none"/>',
  quadrgb:
    '<rect x="1.5" y="8" width="25" height="10" rx="3"/>' +
    [6.2, 11.4, 16.6, 21.8]
      .map((x) => `<circle cx="${x}" cy="13" r="1.6" fill="currentColor" stroke="none"/>`)
      .join(""),
};

/** The drawing as an image URL, in `colour` (white on the blocks). */
export function iconUrl(icon: Icon, colour = "#ffffff"): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="26" viewBox="0 0 28 26" ' +
    `fill="none" stroke="currentColor" color="${colour}" stroke-width="1.8" ` +
    `stroke-linecap="round" stroke-linejoin="round">${DRAWINGS[icon]}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
