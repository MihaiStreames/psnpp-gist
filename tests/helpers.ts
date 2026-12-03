import { LISTS_KEY, SETTINGS_KEY, SYNC_FILENAME } from "../src/constants.ts";
import { loadLists, writeJson } from "../src/storage.ts";
import { SyncEngine } from "../src/sync/engine/index.ts";
import { getListSnapshot, saveBase } from "../src/sync/store.ts";
import type { IGistEntry, IList } from "../src/types.ts";
import { gist } from "./env.ts";

export const GIST_ID = "gist";

export const makeList = (id: string, name: string): IList => ({
  id,
  name,
  timestamp: 1,
  tags: [],
  orderBy: "",
  direction: "",
  removeGames: "never",
  removeStartedGames: false,
  note: "",
  games: [],
});

export const makeEntry = (overrides: Partial<IGistEntry> = {}): IGistEntry => ({
  id: GIST_ID,
  files: [],
  readOnly: false,
  autoAdd: false,
  ignored: [],
  ...overrides,
});

export const makeEngine = (entry: Partial<IGistEntry>): SyncEngine =>
  new SyncEngine({ token: "token", gists: [makeEntry(entry)] });

export async function idle(engine: SyncEngine): Promise<void> {
  while (engine["running"]) await Bun.sleep(1);
}

export async function sync(engine: SyncEngine): Promise<void> {
  engine.requestSync();
  await idle(engine);
}

export const setLocal = (...lists: IList[]): void => {
  writeJson(LISTS_KEY, lists);
};

export const localNames = (): string[] => loadLists().map(l => l.name);

export const setSynced = (list: IList, rev: number): void => {
  saveBase(GIST_ID, list.id, { rev, snap: getListSnapshot(list) });
};

export function setRemote(...entries: Array<[list: IList, rev: number]>): void {
  gist.files = Object.fromEntries(
    entries.map(([list]) => [`${list.id}.json`, { content: JSON.stringify(list) }]),
  );
  const meta = entries.map(([list, rev]) => [list.id, { rev, at: "", device: "", deviceId: "" }]);
  gist.files[SYNC_FILENAME] = { content: JSON.stringify(Object.fromEntries(meta)) };
}

export function storedEntry(): IGistEntry | undefined {
  const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as {
    gistEntries?: IGistEntry[];
  };
  return settings.gistEntries?.[0];
}
