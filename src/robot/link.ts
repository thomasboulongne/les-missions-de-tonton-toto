/**
 * The CyberPi over Bluetooth LE: a serial port, as mBlock and mbot2-ble use
 * it (see protocol.ts). Bytes for the robot are written to one
 * characteristic; its answers come as notifications from another.
 */

export const SERVICE = "0000ffe1-0000-1000-8000-00805f9b34fb";
export const WRITE = "0000ffe3-0000-1000-8000-00805f9b34fb";
export const NOTIFY = "0000ffe2-0000-1000-8000-00805f9b34fb";

/** The robot's Bluetooth name: « Makeblock_LE » and a number. */
export const NAME_PREFIX = "Makeblock";

/**
 * Bytes per write. 20 always fit in one Bluetooth packet. The robot takes
 * 64 at most, whatever the connection allows: mBlock's size, and faster,
 * where the connection is known to carry them whole.
 */
export const SAFE_WRITE = 20;
export const MAX_WRITE = 64;

/** How long connecting to the robot may take. */
export const CONNECT_TIMEOUT = 15_000;

/** `bytes` in writes of `size` at most, each in its own buffer. */
export function pieces(bytes: Uint8Array, size: number): Uint8Array<ArrayBuffer>[] {
  const parts = [];
  for (let i = 0; i < bytes.length; i += size) parts.push(bytes.slice(i, i + size));
  return parts;
}

/** The bytes a notification carries. */
export function bytesOf(value: DataView): Uint8Array {
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}
