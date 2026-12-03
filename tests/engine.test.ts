import { beforeEach, describe, expect, setSystemTime, test } from "bun:test";
// must come first: src reads these globals when it loads
import {
  conflictDialog,
  fireTimer,
  freshBrowser,
  gist,
  page,
  pendingTimers,
  resetAll,
} from "./env.ts";
import { fetchGist } from "../src/api.ts";
import { LISTS_KEY, RELOAD_GUARD_KEY, STATUS_KEY } from "../src/constants.ts";
import { loadBase } from "../src/sync/store.ts";
import {
  GIST_ID,
  idle,
  localNames,
  makeEngine,
  makeList,
  setLocal,
  setRemote,
  setSynced,
  sync,
} from "./helpers.ts";

const A0 = makeList("a", "A0");
const A1 = makeList("a", "A1");
const B0 = makeList("b", "B0");
const B1 = makeList("b", "B1");

beforeEach(resetAll);

describe("pull", () => {
  beforeEach(() => {
    setLocal(A0, B0);
    setSynced(A0, 1);
    setSynced(B0, 1);
    setRemote([A1, 2], [B0, 1]);
  });

  test("pulls one list and pushes another", async () => {
    setLocal(A0, B1);
    const engine = makeEngine({ files: ["a", "b"] });
    await sync(engine);

    expect(engine.state.status).toBe("synced");
    expect(localNames()).toEqual(["A1", "B1"]);
    expect(loadBase(GIST_ID, "a")?.rev).toBe(2);
    expect(loadBase(GIST_ID, "b")?.rev).toBe(2);
    expect(page.reloads).toBe(1);
  });

  test("reloads even when the push fails", async () => {
    setLocal(A0, B1);
    gist.patchStatus = 500;
    const engine = makeEngine({ files: ["a", "b"] });
    await sync(engine);

    expect(engine.state.status).toBe("error");
    expect(localNames()).toEqual(["A1", "B1"]);
    expect(page.reloads).toBe(1);
  });

  test("keeps the old base when the lists can't be saved", async () => {
    page.failWritesTo = LISTS_KEY;
    await sync(makeEngine({ files: ["a", "b"] }));

    expect(loadBase(GIST_ID, "a")?.rev).toBe(1);
    expect(localNames()).toEqual(["A0", "B0"]);
    expect(page.reloads).toBe(0);
  });

  test("keeps the base when a remote deletion can't be saved", async () => {
    Reflect.deleteProperty(gist.files, "a.json");
    page.failWritesTo = LISTS_KEY;
    await sync(makeEngine({ files: ["a", "b"] }));

    expect(loadBase(GIST_ID, "a")).not.toBeNull();
    expect(localNames()).toEqual(["A0", "B0"]);
  });

  test("survives a failed status write", async () => {
    page.failWritesTo = STATUS_KEY;
    const engine = makeEngine({ files: ["a", "b"] });
    await sync(engine);

    expect(engine.state.status).toBe("synced");
    expect(page.reloads).toBe(1);
  });

  test("shows an error and still reloads when the conflict dialog fails", async () => {
    setLocal(A0, B1);
    setRemote([A1, 2], [makeList("b", "B2"), 2]);
    conflictDialog.mockRejectedValue(new Error("no facebox"));
    const engine = makeEngine({ files: ["a", "b"] });
    await sync(engine);

    expect(engine.state.status).toBe("error");
    expect(page.reloads).toBe(1);
  });

  test("waits for the reload guard instead of skipping the reload", async () => {
    const now = Date.now();
    setSystemTime(now);
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(now - 10_000));
    await sync(makeEngine({ files: ["a", "b"] }));
    expect(page.reloads).toBe(0);
    expect(pendingTimers()).toEqual([5000]);

    setSystemTime(now + 5000);
    fireTimer();
    expect(page.reloads).toBe(1);
  });
});

describe("deletion", () => {
  beforeEach(async () => {
    setRemote([A0, 1]);
    setLocal();
    setSynced(A0, 1);
    await sync(makeEngine({ files: ["a"] }));
    expect(gist.files["a.json"]).toBeUndefined();

    freshBrowser();
    setSynced(A0, 1);
  });

  test("reaches the other device", async () => {
    setLocal(A0);
    await sync(makeEngine({ files: ["a"] }));

    expect(localNames()).toEqual([]);
    expect(loadBase(GIST_ID, "a")).toBeNull();
    expect(pendingTimers()).toEqual([]);
    expect(page.reloads).toBe(1);
  });

  test("conflicts with an edit on the other device", async () => {
    setLocal(A1);
    const engine = makeEngine({ files: ["a"] });
    await sync(engine);

    expect(conflictDialog).toHaveBeenCalledTimes(1);
    expect(engine.state.status).toBe("conflict");
    expect(gist.files["a.json"]).toBeUndefined();
    expect(localNames()).toEqual(["A1"]);
  });
});

test("stops retrying a stale Gist", async () => {
  setRemote([A0, 1]);
  setLocal(A1);
  setSynced(A1, 5);
  const engine = makeEngine({ files: ["a"] });
  await sync(engine);

  let retries = 0;
  while (pendingTimers().length > 0 && retries < 50) {
    fireTimer();
    await idle(engine);
    retries++;
  }

  expect(retries).toBe(12);
  expect(localNames()).toEqual(["A1"]);
});

test("rejects a Gist with files left out", async () => {
  gist.truncated = true;
  let error: unknown = null;
  try {
    await fetchGist(GIST_ID, "token");
  } catch (e) {
    error = e;
  }
  expect(String(error)).toContain("300");
});
