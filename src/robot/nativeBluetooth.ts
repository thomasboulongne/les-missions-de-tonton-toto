/**
 * The robot through the Android and iOS apps' Bluetooth plugin
 * (@capacitor-community/bluetooth-le): their web views have no Web
 * Bluetooth. Only loaded in the apps (see pickRobot.ts).
 */
import { BleClient } from "@capacitor-community/bluetooth-le";
import { nativePlatform } from "../lib/platform";
import { RobotError, type Problem, type RobotChoice } from "./cyberpi";
import {
  CONNECT_TIMEOUT,
  MAX_WRITE,
  NAME_PREFIX,
  NOTIFY,
  SAFE_WRITE,
  SERVICE,
  WRITE,
  bytesOf,
  pieces,
} from "./link";

/** What the plugin's errors say, by what they mean. */
function errorOf(error: unknown, otherwise: Problem): RobotError {
  if (error instanceof RobotError) return error;
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  const text = message ?? String(error);
  // An app built before the plugin was added to it.
  if (code === "UNIMPLEMENTED") return new RobotError("appUpdate", text);
  if (/cancel/i.test(text)) return new RobotError("cancelled", text);
  if (/permission/i.test(text)) return new RobotError("permission", text);
  if (/not supported|not available|unsupported/i.test(text)) {
    return new RobotError("unsupported", text);
  }
  if (/no device found/i.test(text)) return new RobotError("notFound", text);
  return new RobotError(otherwise, text);
}

let ready: Promise<void> | null = null;

/** Asks for Bluetooth the first time: the system's own question. */
function initialize(): Promise<void> {
  ready ??= (async () => {
    // Scanning only to find the robot, never to tell where the tablet is.
    await BleClient.initialize({ androidNeverForLocation: true });
    await BleClient.setDisplayStrings({
      scanning: "Recherche des robots…",
      cancel: "Annuler",
      availableDevices: "Robots à proximité",
      noDeviceFound: "Aucun robot trouvé",
    });
  })().catch((error: unknown) => {
    ready = null; // asked again next time
    throw errorOf(error, "unknown");
  });
  return ready;
}

async function bluetoothOn(): Promise<boolean> {
  if (await BleClient.isEnabled()) return true;
  // Android can ask to turn it on; iOS shows its own message by itself.
  if (nativePlatform() !== "android") return false;
  await BleClient.requestEnable().catch(() => {});
  return BleClient.isEnabled();
}

/** Shows the plugin's list of robots nearby. */
export async function pickNativeRobot(): Promise<RobotChoice> {
  await initialize();
  if (!(await bluetoothOn())) throw new RobotError("bluetoothOff", "Bluetooth is off.");
  try {
    const device = await BleClient.requestDevice({
      namePrefix: NAME_PREFIX,
      optionalServices: [SERVICE],
    });
    return nativeRobot(device.deviceId);
  } catch (error) {
    throw errorOf(error, "unknown");
  }
}

/** A robot picked in the list, by its id. */
function nativeRobot(deviceId: string): RobotChoice {
  return {
    async connect(events, signal) {
      let open = true;
      const disconnect = () => BleClient.disconnect(deviceId).catch(() => {});
      // Stopping cuts a connection still on its way too.
      const stop = () => void disconnect();
      signal?.addEventListener("abort", stop, { once: true });
      try {
        await BleClient.connect(
          deviceId,
          () => {
            if (open) events.lost();
          },
          { timeout: CONNECT_TIMEOUT },
        );
        // Android asks for a larger packet size when connecting, and says
        // which it got: then mBlock's 64 bytes per write fit whole.
        let size = SAFE_WRITE;
        if (nativePlatform() === "android") {
          const mtu = await BleClient.getMtu(deviceId).catch(() => 0);
          size = Math.max(SAFE_WRITE, Math.min(MAX_WRITE, mtu - 3));
        }
        await BleClient.startNotifications(deviceId, SERVICE, NOTIFY, (value) => {
          if (open) events.received(bytesOf(value));
        });
        return {
          async write(bytes) {
            for (const piece of pieces(bytes, size)) {
              // Acknowledged writes: some systems drop the others silently.
              await BleClient.write(deviceId, SERVICE, WRITE, new DataView(piece.buffer));
            }
          },
          async close() {
            open = false;
            await BleClient.stopNotifications(deviceId, SERVICE, NOTIFY).catch(() => {});
            await disconnect();
          },
        };
      } catch (error) {
        open = false;
        await disconnect();
        if (signal?.aborted) throw new RobotError("cancelled", "Cancelled.");
        throw errorOf(error, "noConnection");
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    },
  };
}
