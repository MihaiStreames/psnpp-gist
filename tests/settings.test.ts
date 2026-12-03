import { beforeEach, expect, test } from "bun:test";
// must come first: src reads these globals when it loads
import { panel, resetAll } from "./env.ts";
import { SETTINGS_KEY } from "../src/constants.ts";
import { setupSettings } from "../src/settings/index.ts";
import { writeJson } from "../src/storage.ts";
import {
  makeEngine,
  makeEntry,
  makeList,
  setLocal,
  setRemote,
  setSynced,
  storedEntry,
  sync,
} from "./helpers.ts";

beforeEach(resetAll);

test("an auto-added list and unsaved panel edits don't overwrite each other", async () => {
  const synced = makeList("a", "A0");
  const entry = makeEntry({ files: ["a"], autoAdd: true });
  setRemote([synced, 1]);
  setLocal(synced, makeList("n", "new"));
  setSynced(synced, 1);
  writeJson(SETTINGS_KEY, { gistEntries: [entry] });

  setupSettings();
  panel.open();
  panel.config = { token: "", gists: [makeEntry({ autoAdd: true, ignored: ["n"] })] };

  await sync(makeEngine(entry));
  expect(storedEntry()).toEqual(makeEntry({ files: ["a", "n"], autoAdd: true }));

  // PSNP+ saving its own settings
  writeJson(SETTINGS_KEY, { theme: "dark" });
  expect(storedEntry()).toEqual(makeEntry({ files: ["n"], autoAdd: true }));
});
