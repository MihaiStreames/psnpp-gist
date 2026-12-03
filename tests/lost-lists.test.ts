import { beforeEach, expect, test } from "bun:test";
import { gist, resetAll } from "./env.ts";
import { LISTS_KEY } from "../src/constants.ts";
import type { SyncEngine } from "../src/sync/engine/index.ts";
import {
  idle,
  localNames,
  makeEngine,
  makeList,
  setLocal,
  setRemote,
  setSynced,
  sync,
} from "./helpers.ts";

const A = makeList("a", "A");
const B = makeList("b", "B");

const remoteLists = (): string[] => Object.keys(gist.files).filter(f => !f.startsWith("psnpp-"));

async function startEngine(): Promise<SyncEngine> {
  const engine = makeEngine({ files: ["a", "b"] });
  engine.start();
  await idle(engine);
  return engine;
}

beforeEach(() => {
  resetAll();
  setLocal(A, B);
  setSynced(A, 1);
  setSynced(B, 1);
  setRemote([A, 1], [B, 1]);
});

test("restores missing lists from the Gist", async () => {
  localStorage.removeItem(LISTS_KEY);
  await startEngine();

  expect(remoteLists()).toEqual(["a.json", "b.json"]);
  expect(localNames()).toEqual(["A", "B"]);
});

test("restores lists PSNP+ started over from", async () => {
  const engine = await startEngine();
  localStorage.removeItem(LISTS_KEY);
  setLocal(makeList("n", "new"));
  await sync(engine);

  expect(remoteLists()).toEqual(["a.json", "b.json"]);
  expect(localNames()).toEqual(["new", "A", "B"]);
});

test("refuses to sync unreadable lists", async () => {
  localStorage.setItem(LISTS_KEY, "[{bad");
  const engine = await startEngine();

  expect(engine.state.status).toBe("error");
  expect(remoteLists()).toEqual(["a.json", "b.json"]);
  expect(localStorage.getItem(LISTS_KEY)).toBe("[{bad");
});

test("restores lists PSNP+ replaced after they became unreadable", async () => {
  localStorage.setItem(LISTS_KEY, "[{bad");
  const engine = await startEngine();
  setLocal();
  await sync(engine);

  expect(remoteLists()).toEqual(["a.json", "b.json"]);
  expect(localNames()).toEqual(["A", "B"]);
});

test("still deletes the last list", async () => {
  const engine = await startEngine();
  setLocal(A);
  await sync(engine);
  expect(remoteLists()).toEqual(["a.json"]);

  localStorage.removeItem(LISTS_KEY);
  await sync(engine);
  expect(remoteLists()).toEqual([]);
  expect(localNames()).toEqual([]);
});

test("still deletes lists when PSNP+ saves an empty array", async () => {
  const engine = await startEngine();
  setLocal();
  await sync(engine);

  expect(remoteLists()).toEqual([]);
});
