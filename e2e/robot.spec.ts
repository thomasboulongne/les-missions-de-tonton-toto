import { test, expect, type Page } from "@playwright/test";
import { keepProgram, mission, program } from "./fixtures";

// « Envoyer »: the program goes to the robot over the browser's Bluetooth.
// A pretend robot stands in for both: it answers like a CyberPi (as
// src/robot/cyberpi.test.ts's does) and keeps what it was sent on
// window.robot for the test to look at.

const VISIBLE = { timeout: 15_000 };

interface Robot {
  /** Whether the browser's list of robots was shown, and with what. */
  listed: { namePrefix?: string }[][];
  optionalServices: string[];
  /** The program as the robot keeps it, and where. */
  path: string;
  file: string;
  /** Whether the size and the check sent with the file match it. */
  fileChecks: boolean;
  biggestWrite: number;
  restarted: boolean;
  connections: number;
}

type Setup = { picks: boolean };

/** A CyberPi behind a pretend Web Bluetooth: `picks` false closes the list. */
function pretendRobot(page: Page, setup: Setup = { picks: true }) {
  return page.addInitScript((setup: Setup) => {
    const SERVICE = "0000ffe1-0000-1000-8000-00805f9b34fb";
    const robot: Robot = {
      listed: [],
      optionalServices: [],
      path: "",
      file: "",
      fileChecks: false,
      biggestWrite: 0,
      restarted: false,
      connections: 0,
    };
    (globalThis as unknown as { robot: Robot }).robot = robot;

    const frame = (body: number[]) => {
      const n = body.length;
      const sum = body.reduce((total, byte) => total + byte, 0) & 0xff;
      return [0xf3, (0xf3 + (n & 0xff) + (n >> 8)) & 0xff, n & 0xff, n >> 8, ...body, sum, 0xf4];
    };
    const u32 = (bytes: number[], at: number) =>
      (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;

    class Characteristic extends EventTarget {
      value: DataView | null = null;
      private readonly onWrite: (bytes: number[]) => void;
      constructor(onWrite: (bytes: number[]) => void = () => {}) {
        super();
        this.onWrite = onWrite;
      }
      async startNotifications() {
        return this;
      }
      async writeValueWithResponse(data: Uint8Array) {
        const bytes = [...data];
        robot.biggestWrite = Math.max(robot.biggestWrite, bytes.length);
        this.onWrite(bytes);
      }
    }

    const device = new EventTarget() as EventTarget & { name: string; gatt: unknown };
    let connected = false;
    let received: number[] = [];
    let file: number[] = [];
    let size = 0;
    let xor = 0;
    let fileDone = false;

    const notify = new Characteristic();
    const send = (bytes: number[]) =>
      setTimeout(() => {
        for (let i = 0; i < bytes.length && connected; i += 20) {
          notify.value = new DataView(new Uint8Array(bytes.slice(i, i + 20)).buffer);
          notify.dispatchEvent(new Event("characteristicvaluechanged"));
        }
      }, 5);
    const restart = () => {
      robot.restarted = true;
      fileDone = false;
      send([...new TextEncoder().encode("PYB: fast reboot\r\n")]);
    };

    const answer = (body: number[]) => {
      if (body[0] === 0x0d) {
        send(frame(body));
        if (fileDone) restart();
      } else if (body[0] === 0x28) {
        const result = [...new TextEncoder().encode('{"ret":None}')];
        send(frame([0x28, body[1], body[2], body[3], result.length, 0, ...result]));
      } else if (body[0] === 0x01 && body[3] === 0x01) {
        size = u32(body, 7);
        xor = u32(body, 11);
        robot.path = new TextDecoder().decode(new Uint8Array(body.slice(15)));
        file = new Array(size).fill(0);
        fileDone = false;
        send(frame([0x01, 0x00, 0x5e, 0x01, 0x00, 0x00]));
      } else if (body[0] === 0x01 && body[3] === 0x02) {
        const offset = u32(body, 6);
        file.splice(offset, body.length - 10, ...body.slice(10));
        if (offset + body.length - 10 === size) {
          fileDone = true;
          let check = 0;
          const words = [...file, 0, 0, 0];
          for (let i = 0; i < size; i += 4) check ^= u32(words, i);
          robot.fileChecks = file.length === size && check >>> 0 === xor;
          robot.file = new TextDecoder().decode(new Uint8Array(file));
        }
        send(frame([0x01, 0x00, 0x5e, 0x02, 0x00, 0x00]));
      }
    };

    const write = new Characteristic((bytes) => {
      received.push(...bytes);
      while (received.length >= 4) {
        const n = received[2] | (received[3] << 8);
        if (received.length < n + 6) return;
        answer(received.slice(4, 4 + n));
        received = received.slice(n + 6);
      }
    });

    const gatt = {
      get connected() {
        return connected;
      },
      async connect() {
        connected = true;
        robot.connections++;
        received = [];
        return gatt;
      },
      disconnect() {
        if (!connected) return;
        connected = false;
        device.dispatchEvent(new Event("gattserverdisconnected"));
      },
      async getPrimaryService(uuid: string) {
        if (uuid !== SERVICE) throw new DOMException("No such service", "NotFoundError");
        return {
          async getCharacteristic(id: string) {
            return id.startsWith("0000ffe3") ? write : notify;
          },
        };
      },
    };
    device.name = "Makeblock_LE001b10";
    device.gatt = gatt;

    Object.defineProperty(navigator, "bluetooth", {
      configurable: true,
      value: {
        async getAvailability() {
          return true;
        },
        async requestDevice(options: {
          filters: { namePrefix?: string }[];
          optionalServices: string[];
        }) {
          robot.listed.push(options.filters);
          robot.optionalServices = options.optionalServices;
          if (!setup.picks) {
            throw new DOMException("User cancelled the requestDevice() chooser.", "NotFoundError");
          }
          return device;
        },
      },
    });
  }, setup);
}

const robotState = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { robot: Robot }).robot);

test("« Envoyer » sends the program to the robot, which restarts and runs it", async ({
  page,
}) => {
  await pretendRobot(page);
  await keepProgram(page, mission.id, program);
  await page.goto(`/atelier?mission=${mission.id}`);
  await page.getByRole("button", { name: "Python" }).click();
  const python = page.getByTestId("python");
  await expect(python).toContainText("mbot2.turn(-90)", VISIBLE);

  await page.getByRole("button", { name: "Envoyer au robot" }).click();
  const dialog = page.getByTestId("send-to-robot");
  await expect(dialog.getByRole("heading", { name: "C'est parti !" })).toBeVisible(VISIBLE);

  const robot = await robotState(page);
  expect(robot.listed).toEqual([[{ namePrefix: "Makeblock" }]]);
  expect(robot.optionalServices).toEqual(["0000ffe1-0000-1000-8000-00805f9b34fb"]);
  expect(robot.path).toBe("/flash/_xx_main.py");
  expect(robot.fileChecks).toBe(true);
  expect(robot.file.trimEnd()).toBe((await python.locator("code").textContent())?.trimEnd());
  expect(robot.biggestWrite).toBeLessThanOrEqual(20);
  expect(robot.restarted).toBe(true);

  // Once more: the same robot, without the list.
  await dialog.getByRole("button", { name: "Super !" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Envoyer au robot" }).click();
  await expect(dialog.getByRole("heading", { name: "C'est parti !" })).toBeVisible(VISIBLE);
  const again = await robotState(page);
  expect(again.listed).toHaveLength(1);
  expect(again.connections).toBe(2);
});

test("closing the list of robots sends nothing", async ({ page }) => {
  await pretendRobot(page, { picks: false });
  await page.goto("/atelier");
  await page.getByRole("button", { name: "Envoyer au robot" }).click();
  await expect.poll(async () => (await robotState(page)).listed).toHaveLength(1);
  await expect(page.getByTestId("send-to-robot")).toBeHidden();
  expect((await robotState(page)).connections).toBe(0);
});

test("without Bluetooth in the browser, the atelier says where it works", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "bluetooth", { configurable: true, value: undefined });
  });
  await page.goto("/atelier");
  await page.getByRole("button", { name: "Envoyer au robot" }).click();
  const dialog = page.getByTestId("send-to-robot");
  await expect(dialog.getByRole("heading", { name: "Pas de Bluetooth ici" })).toBeVisible(
    VISIBLE,
  );
  await expect(dialog).toContainText("dans l'appli");
  await dialog.getByRole("button", { name: "OK" }).click();
  await expect(dialog).toBeHidden();
});
