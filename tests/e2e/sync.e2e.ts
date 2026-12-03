import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  setDefaultTimeout,
  test,
} from "bun:test";
import type { Browser } from "playwright-core";
import type { IGistEntry, IList } from "../../src/types.ts";
import { GIST_ID, makeList } from "../fixtures.ts";
import { Device, FakeGist, buildScripts, launch, until } from "./harness.ts";

setDefaultTimeout(40_000);

let browser: Browser;
let scripts: { page: string; script: string };
let gist: FakeGist;
let devices: Device[] = [];

const A = makeList("a", "A");
const B = makeList("b", "B");

beforeAll(async () => {
  scripts = await buildScripts();
  browser = await launch();
});

afterAll(async () => {
  await browser.close();
});

beforeEach(() => {
  gist = new FakeGist();
});

afterEach(async () => {
  for (const device of devices) await device.close();
  devices = [];
});

async function open(lists: IList[], entry: Partial<IGistEntry> = {}): Promise<Device> {
  const device = await Device.open(browser, gist, scripts, lists, entry);
  devices.push(device);
  return device;
}

async function openSynced(lists: IList[], entry: Partial<IGistEntry> = {}): Promise<Device> {
  const device = await open(lists, entry);
  await until(() => lists.every(l => gist.list(l.id)?.name === l.name), "first push");
  await device.status("fa-cloud");
  return device;
}

test("asks about two conflicts one after the other", async () => {
  gist.put(makeList("a", "A cloud"), makeList("b", "B cloud"));
  const { page } = await open([A, B]);

  await page.click("text=Keep this browser's version");
  await page.waitForSelector('text=Sync conflict: "B"');
  await page.click("text=Use the cloud version");

  await until(() => gist.list("a")?.name === "A", "A pushed");
  const device = devices[0]!;
  await until(async () => (await device.names()).join() === "A,B cloud", "B pulled");
});

test("closing the dialog postpones it and the button brings it back", async () => {
  gist.put(makeList("a", "A cloud"));
  const device = await open([A]);

  await device.page.click("#facebox .close");
  await device.status("fa-exclamation-triangle");
  expect(gist.list("a")?.name).toBe("A cloud");

  await device.page.click("#psnpp-gist-status");
  await device.page.waitForSelector('text=Sync conflict: "A"');
});

test("PSNP+ saving after a pull doesn't bring old data back", async () => {
  const one = await openSynced([A, B]);
  const two = await openSynced([A, B]);

  await one.plus("rename", "a", "A renamed");
  await until(() => gist.list("a")?.name === "A renamed", "push");

  const reloaded = two.page.waitForEvent("load");
  await two.refocus();
  await reloaded;
  await two.plus("rename", "b", "B renamed");
  await until(() => gist.list("b")?.name === "B renamed", "second push");

  expect(gist.list("a")?.name).toBe("A renamed");
  expect(await two.names()).toEqual(["A renamed", "B renamed"]);
});

test("a deletion reaches the other device", async () => {
  const one = await openSynced([A, B]);
  const two = await openSynced([A, B]);

  await one.plus("remove", "a");
  await until(() => gist.list("a") === null, "deletion pushed");
  await two.refocus();
  await until(async () => (await two.names()).join() === "B", "deletion pulled");
});

test("the last list stays deleted after a reload", async () => {
  const device = await openSynced([A]);
  await device.plus("remove", "a");
  await until(() => gist.list("a") === null, "deletion pushed");

  await device.page.reload();
  await Bun.sleep(500);
  expect(await device.names()).toEqual([]);
});

test("reconnecting a Gist after clearing PSNP+ data restores its lists", async () => {
  const device = await openSynced([A]);
  const { page } = device;
  const cleared = page.waitForEvent("load");
  await device.plus("clearData");
  await cleared;

  await device.plus("create", makeList("n", "new"));
  await device.plus("openSettings");
  await page.click(".psnpp-panel-tab >> text=Gist Sync");
  await page.fill("#psnpp-gist-section input[type=text]", GIST_ID);
  await page.press("#psnpp-gist-section input[type=text]", "Enter");
  await page.waitForSelector("text=Gist added");

  const saved = page.waitForEvent("load");
  await device.plus("saveAndReload");
  await saved;

  await until(async () => (await device.names()).join() === "new,A", "restored");
  expect(gist.list("a")?.name).toBe("A");
});

test("Gist Sync is a settings tab that switches with PSNP+'s own", async () => {
  const device = await openSynced([A]);
  const { page } = device;
  await device.plus("openSettings");

  const section = page.locator("#psnpp-gist-section");
  await section.waitFor({ state: "hidden" });
  expect(await page.locator(".psnpp-panel-tab").allTextContents()).toEqual([
    "General",
    "Storage",
    "Gist Sync",
  ]);

  await page.click("text=Gist Sync");
  await section.waitFor({ state: "visible" });
  expect(await page.isVisible("text=General settings")).toBe(false);

  await page.click(".psnpp-panel-tab >> text=Storage");
  await section.waitFor({ state: "hidden" });
  expect(await page.isVisible("text=Storage settings")).toBe(true);
});

test("other PSNP+ windows are left alone", async () => {
  const device = await openSynced([A]);
  await device.plus("openCredits");
  await device.page.waitForSelector("text=Author");
  await Bun.sleep(300);

  expect(await device.page.locator("#psnpp-gist-section").count()).toBe(0);
  expect(await device.page.locator("#psnpp-gist-credit").count()).toBe(0);
});

test("a list auto-added while settings are open survives Save & Reload", async () => {
  const device = await openSynced([A], { autoAdd: true });
  await device.plus("create", makeList("n", "new"));
  await device.plus("openSettings");
  await device.page.waitForSelector("#psnpp-gist-section", { state: "attached" });
  await until(() => gist.list("n") !== null, "auto-add");

  const reloaded = device.page.waitForEvent("load");
  await device.plus("saveAndReload");
  await reloaded;
  expect(await device.entry()).toMatchObject({ files: ["a", "n"], ignored: [] });
});
