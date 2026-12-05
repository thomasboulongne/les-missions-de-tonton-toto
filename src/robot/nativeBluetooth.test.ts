import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkEvents, RobotChoice } from "./cyberpi";
import { SERVICE } from "./link";

// The apps' Bluetooth, with the plugin replaced by a pretend one: what the
// page asks it, and what its answers and errors become.

const plugin = vi.hoisted(() => ({
  platform: "android" as "android" | "ios",
  onDisconnect: null as null | ((deviceId: string) => void),
  onNotify: null as null | ((value: DataView) => void),
  ble: {} as Record<string, ReturnType<typeof vi.fn>>,
}));

vi.mock("../lib/platform", () => ({ nativePlatform: () => plugin.platform }));
vi.mock("@capacitor-community/bluetooth-le", () => ({
  BleClient: new Proxy({}, { get: (_, name: string) => plugin.ble[name] }),
}));

beforeEach(() => {
  vi.resetModules(); // the plugin is set up once per page
  plugin.platform = "android";
  plugin.onDisconnect = null;
  plugin.onNotify = null;
  plugin.ble = {
    initialize: vi.fn(async () => {}),
    setDisplayStrings: vi.fn(async () => {}),
    isEnabled: vi.fn(async () => true),
    requestEnable: vi.fn(async () => {}),
    requestDevice: vi.fn(async () => ({ deviceId: "AA:BB:CC:DD:EE:FF", name: "Makeblock_LE" })),
    connect: vi.fn(async (_id: string, onDisconnect: (deviceId: string) => void) => {
      plugin.onDisconnect = onDisconnect;
    }),
    getMtu: vi.fn(async () => 517),
    startNotifications: vi.fn(
      async (_id: string, _service: string, _char: string, callback: (value: DataView) => void) => {
        plugin.onNotify = callback;
      },
    ),
    stopNotifications: vi.fn(async () => {}),
    write: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
  };
});

async function pick() {
  const { pickNativeRobot } = await import("./nativeBluetooth");
  return pickNativeRobot();
}

function events() {
  return { received: vi.fn(), lost: vi.fn() } satisfies LinkEvents;
}

async function problem(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (error: unknown) => error,
  );
  // A RobotError, from a fresh copy of the modules.
  expect(error).toMatchObject({ name: "RobotError" });
  return (error as { problem: string }).problem;
}

describe("the robot in the apps", () => {
  it("asks for Bluetooth without the location, in French, then lists the robots", async () => {
    await pick();
    expect(plugin.ble.initialize).toHaveBeenCalledWith({ androidNeverForLocation: true });
    expect(plugin.ble.setDisplayStrings).toHaveBeenCalledWith(
      expect.objectContaining({ cancel: "Annuler", noDeviceFound: "Aucun robot trouvé" }),
    );
    expect(plugin.ble.requestDevice).toHaveBeenCalledWith({
      namePrefix: "Makeblock",
      optionalServices: [SERVICE],
    });
  });

  it("writes 64 bytes at a time on Android once the connection allows it, else 20", async () => {
    const sizes = async (robot: RobotChoice) => {
      plugin.ble.write.mockClear();
      const link = await robot.connect(events());
      await link.write(new Uint8Array(100));
      return plugin.ble.write.mock.calls.map(([, , , value]) => (value as DataView).byteLength);
    };
    const robot = await pick();
    expect(await sizes(robot)).toEqual([64, 36]);
    plugin.ble.getMtu.mockResolvedValue(23);
    expect(await sizes(robot)).toEqual([20, 20, 20, 20, 20]);
    plugin.platform = "ios";
    plugin.ble.getMtu.mockResolvedValue(185);
    expect(await sizes(robot)).toEqual([20, 20, 20, 20, 20]);
  });

  it("passes on what the robot sends, and says when the connection drops", async () => {
    const robot = await pick();
    const listener = events();
    await robot.connect(listener);
    plugin.onNotify?.(new DataView(new Uint8Array([0xf3, 0xf6, 0x03]).buffer, 1, 2));
    expect(listener.received).toHaveBeenCalledWith(new Uint8Array([0xf6, 0x03]));
    plugin.onDisconnect?.("AA:BB:CC:DD:EE:FF");
    expect(listener.lost).toHaveBeenCalledTimes(1);

    // Not once the page has closed it itself.
    const again = events();
    const second = await robot.connect(again);
    await second.close();
    plugin.onDisconnect?.("AA:BB:CC:DD:EE:FF");
    expect(again.lost).not.toHaveBeenCalled();
    expect(plugin.ble.disconnect).toHaveBeenCalled();
  });

  it("asks Android to turn Bluetooth on, and tells to on iOS", async () => {
    plugin.ble.isEnabled.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await pick();
    expect(plugin.ble.requestEnable).toHaveBeenCalled();

    vi.resetModules();
    plugin.platform = "ios";
    plugin.ble.isEnabled.mockResolvedValue(false);
    expect(await problem(pick())).toBe("bluetoothOff");
  });

  it("explains the plugin's errors", async () => {
    const plugInError = Object.assign(new Error('"BluetoothLe" plugin is not implemented'), {
      code: "UNIMPLEMENTED",
    });
    plugin.ble.initialize.mockRejectedValueOnce(plugInError);
    expect(await problem(pick())).toBe("appUpdate");
    // Asked again the next time, after a refusal too.
    plugin.ble.initialize.mockRejectedValueOnce(new Error("Permission denied."));
    expect(await problem(pick())).toBe("permission");
    plugin.ble.initialize.mockRejectedValueOnce(new Error("BLE unsupported"));
    expect(await problem(pick())).toBe("unsupported");

    plugin.ble.requestDevice.mockRejectedValueOnce(new Error("requestDevice cancelled."));
    expect(await problem(pick())).toBe("cancelled");
    plugin.ble.requestDevice.mockRejectedValueOnce(new Error("No device found."));
    expect(await problem(pick())).toBe("notFound");

    const robot = await pick();
    plugin.ble.connect.mockRejectedValueOnce(new Error("Connection timeout."));
    plugin.ble.disconnect.mockClear();
    expect(await problem(robot.connect(events()))).toBe("noConnection");
    expect(plugin.ble.disconnect).toHaveBeenCalled();
  });

  it("gives up connecting when stopped", async () => {
    const robot = await pick();
    const controller = new AbortController();
    plugin.ble.connect.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          plugin.ble.disconnect.mockImplementationOnce(async () => {
            reject(new Error("Disconnected."));
          });
        }),
    );
    const connecting = robot.connect(events(), controller.signal);
    controller.abort();
    expect(await problem(connecting)).toBe("cancelled");
  });
});
