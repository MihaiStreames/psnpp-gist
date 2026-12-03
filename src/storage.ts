import { EMPTIED_KEY, LISTS_KEY, SETTINGS_KEY, TOKEN_KEY } from "./constants.ts";
import { warn } from "./log.ts";
import { t } from "./strings.ts";
import type { GistConfigState, IGistEntry, IList } from "./types.ts";

const transforms: Array<[string, (value: string) => string]> = [];
const effects: Array<[string, () => void]> = [];
const removals: Array<[string, () => void]> = [];
let patched = false;
let removePatched = false;

// our own changes to a Gist entry, replayed over the settings panel when it saves
const entryEdits: Array<[string, (entry: IGistEntry) => void]> = [];
let ownWrite = false;

function runHooks<F>(hooks: Array<[string, F]>, key: string, call: (fn: F) => void): void {
  for (const [k, fn] of hooks) {
    if (k !== key) continue;
    try {
      call(fn);
    } catch (e) {
      warn("storage hook error:", e);
    }
  }
}

function patchSetItem(): void {
  if (patched) return;
  patched = true;

  // eslint-disable-next-line @typescript-eslint/unbound-method
  const original = Storage.prototype.setItem;

  Storage.prototype.setItem = function (key: string, value: string): void {
    if (!ownWrite) {
      runHooks(transforms, key, fn => {
        value = fn(value);
      });
    }
    original.call(this, key, value);
    runHooks(effects, key, fn => {
      fn();
    });
  };
}

function patchRemoveItem(): void {
  if (removePatched) return;
  removePatched = true;

  // eslint-disable-next-line @typescript-eslint/unbound-method
  const original = Storage.prototype.removeItem;

  Storage.prototype.removeItem = function (key: string): void {
    runHooks(removals, key, fn => {
      fn();
    });
    original.call(this, key);
  };
}

export function onStorageSet(key: string, transform: (value: string) => string): void {
  patchSetItem();
  transforms.push([key, transform]);
}

export function onStorageEffect(key: string, fn: () => void): void {
  patchSetItem();
  effects.push([key, fn]);
}

// runs before the key is removed
export function onStorageRemove(key: string, fn: () => void): void {
  patchRemoveItem();
  removals.push([key, fn]);
}

export function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;

  try {
    return JSON.parse(raw) as T;
  } catch {
    warn(`corrupted ${key} in localStorage, ignoring`);
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadToken(): string {
  return GM_getValue<string>(TOKEN_KEY, "");
}

export function saveToken(token: string): void {
  GM_setValue(TOKEN_KEY, token);
}

type Settings = { gistEntries?: Array<Partial<IGistEntry> & Pick<IGistEntry, "id" | "files">> };

function normalize(e: NonNullable<Settings["gistEntries"]>[number]): IGistEntry {
  return {
    id: e.id,
    files: e.files,
    readOnly: e.readOnly ?? false,
    autoAdd: e.autoAdd ?? false,
    ignored: e.ignored ?? [],
  };
}

export function loadGistEntries(): IGistEntry[] | null {
  return readJson<Settings>(SETTINGS_KEY, {}).gistEntries?.map(normalize) ?? null;
}

export function updateGistEntry(gistId: string, mutate: (entry: IGistEntry) => void): void {
  const settings = readJson<Settings | null>(SETTINGS_KEY, null);
  const entries = settings?.gistEntries?.map(normalize);
  const entry = entries?.find(g => g.id === gistId);
  if (settings === null || entries === undefined || entry === undefined) return;

  mutate(entry);
  entryEdits.push([gistId, mutate]);

  ownWrite = true;
  try {
    writeJson(SETTINGS_KEY, { ...settings, gistEntries: entries });
  } finally {
    ownWrite = false;
  }
}

// runs on every settings write, so the edits must be safe to apply twice
export function replayEntryEdits(entries: IGistEntry[]): void {
  for (const [gistId, mutate] of entryEdits) {
    const entry = entries.find(g => g.id === gistId);
    if (entry !== undefined) mutate(entry);
  }
}

export function clearEntryEdits(): void {
  entryEdits.length = 0;
}

export function loadGistConfigState(): GistConfigState {
  const gists = loadGistEntries();
  const token = loadToken();

  if (gists === null) {
    return token === "" ? { status: "none" } : { status: "partial", message: t.config.noGist };
  }
  if (token === "") return { status: "partial", message: t.config.noToken };

  return { status: "ok", config: { token, gists } };
}

export function loadLists(): IList[] {
  return readJson<IList[]>(LISTS_KEY, []);
}

// "missing" means the lists got lost, "emptied" that the user deleted the last one
export type ListsState = "ok" | "emptied" | "missing" | "corrupt";

export function listsState(): ListsState {
  const raw = localStorage.getItem(LISTS_KEY);
  if (raw === null) return localStorage.getItem(EMPTIED_KEY) !== null ? "emptied" : "missing";

  try {
    return Array.isArray(JSON.parse(raw)) ? "ok" : "corrupt";
  } catch {
    return "corrupt";
  }
}

export function saveLists(lists: IList[]): void {
  writeJson(LISTS_KEY, lists);
}
