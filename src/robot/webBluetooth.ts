/// <reference types="web-bluetooth" />
/**
 * The robot through the browser's Web Bluetooth: Chrome and Edge, on a
 * computer or on Android. Not Safari nor Firefox, nor the apps' web views,
 * which have the Bluetooth plugin instead (nativeBluetooth.ts).
 */
import { RobotError, type RobotChoice } from "./cyberpi";
import {
  CONNECT_TIMEOUT,
  NAME_PREFIX,
  NOTIFY,
  SAFE_WRITE,
  SERVICE,
  WRITE,
  bytesOf,
  pieces,
} from "./link";

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Shows the browser's list of robots nearby. Only right after a tap:
 * browsers show it then and only then.
 */
export async function pickWebRobot(): Promise<RobotChoice> {
  const bluetooth = typeof navigator === "undefined" ? undefined : navigator.bluetooth;
  if (!bluetooth) throw new RobotError("unsupported", "No Web Bluetooth in this browser.");
  let device: BluetoothDevice;
  try {
    device = await bluetooth.requestDevice({
      filters: [{ namePrefix: NAME_PREFIX }],
      optionalServices: [SERVICE],
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    if (name === "NotFoundError") {
      // The list was closed without a robot, or there's no Bluetooth to list with.
      const available = await bluetooth.getAvailability().catch(() => true);
      throw new RobotError(available ? "cancelled" : "bluetoothOff", messageOf(error));
    }
    if (name === "SecurityError" || name === "NotAllowedError") {
      throw new RobotError("permission", messageOf(error));
    }
    const problem = name === "NotSupportedError" ? "unsupported" : "unknown";
    throw new RobotError(problem, messageOf(error));
  }
  return webRobot(device);
}

/** A robot picked in the list: connecting to it again needs no list. */
function webRobot(device: BluetoothDevice): RobotChoice {
  return {
    async connect(events, signal) {
      const gatt = device.gatt;
      if (!gatt) throw new RobotError("noConnection", "No GATT server on this device.");
      // Stopping cuts a connection still on its way too.
      const stop = () => gatt.disconnect();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        stop();
      }, CONNECT_TIMEOUT);
      signal?.addEventListener("abort", stop, { once: true });

      const lost = () => events.lost();
      const notified = (event: Event) => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (value) events.received(bytesOf(value));
      };
      let notify: BluetoothRemoteGATTCharacteristic | null = null;
      const close = async () => {
        device.removeEventListener("gattserverdisconnected", lost);
        notify?.removeEventListener("characteristicvaluechanged", notified);
        if (gatt.connected) gatt.disconnect();
      };

      try {
        const server = await gatt.connect();
        const service = await server.getPrimaryService(SERVICE);
        const write = await service.getCharacteristic(WRITE);
        notify = await service.getCharacteristic(NOTIFY);
        notify.addEventListener("characteristicvaluechanged", notified);
        await notify.startNotifications();
        device.addEventListener("gattserverdisconnected", lost);
        if (!gatt.connected) throw new Error("Disconnected while connecting.");
        return {
          async write(bytes) {
            // Acknowledged writes: some systems drop the others silently.
            for (const piece of pieces(bytes, SAFE_WRITE)) {
              await write.writeValueWithResponse(piece);
            }
          },
          close,
        };
      } catch (error) {
        await close();
        if (signal?.aborted) throw new RobotError("cancelled", "Cancelled.");
        const message = timedOut ? "Connecting took too long." : messageOf(error);
        throw new RobotError("noConnection", message);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
      }
    },
  };
}
