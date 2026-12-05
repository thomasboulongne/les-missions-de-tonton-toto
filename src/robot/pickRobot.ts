import { isNativeApp } from "../lib/platform";
import type { RobotChoice } from "./cyberpi";
import { pickWebRobot } from "./webBluetooth";

/**
 * Shows the list of robots nearby, and resolves with the one picked: the
 * apps' list through their Bluetooth plugin, or the browser's. Call it
 * straight from a tap, before anything else: browsers show it only then.
 */
export function pickRobot(): Promise<RobotChoice> {
  if (isNativeApp()) {
    return import("./nativeBluetooth").then((native) => native.pickNativeRobot());
  }
  return pickWebRobot();
}
