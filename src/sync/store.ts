import {
  BACKUP_KEY_PREFIX,
  BASE_KEY_PREFIX,
  SNAPSHOT_KEY_PREFIX,
  STATUS_KEY,
} from "../constants.ts";
import { warn } from "../log.ts";
import { readJson, writeJson } from "../storage.ts";
import type { GistStatus, IList } from "../types.ts";

// last-synced state of one list: the common ancestor for the 3-way comparison
export interface IBase {
  rev: number;
  snap: string;
}

export function getListSnapshot(list: IList): string {
  // strip scrapetime: cache field, not user data, should not trigger sync
  return JSON.stringify({
    ...list,
    games: list.games.map(({ scrapetime: _s, ...game }) => game),
  });
}

const baseKey = (gistId: string, uuid: string): string => `${BASE_KEY_PREFIX}${gistId}:${uuid}`;
const legacyKey = (gistId: string, uuid: string): string =>
  `${SNAPSHOT_KEY_PREFIX}${gistId}:${uuid}`;

export function loadBase(gistId: string, uuid: string): IBase | null {
  const base = readJson<IBase | null>(baseKey(gistId, uuid), null);
  if (base !== null) return base;

  // v0.2.x stored the raw snapshot without a revision
  const legacy = localStorage.getItem(legacyKey(gistId, uuid));
  return legacy !== null ? { rev: 0, snap: legacy } : null;
}

export function saveBase(gistId: string, uuid: string, base: IBase): void {
  writeJson(baseKey(gistId, uuid), base);
  localStorage.removeItem(legacyKey(gistId, uuid));
}

export function clearBase(gistId: string, uuid: string): void {
  localStorage.removeItem(baseKey(gistId, uuid));
  localStorage.removeItem(legacyKey(gistId, uuid));
}

// keep the local version before a pull overwrites it (one per list, latest wins)
export function saveBackup(list: IList): void {
  try {
    writeJson(`${BACKUP_KEY_PREFIX}${list.id}`, { savedAt: new Date().toISOString(), list });
  } catch (e) {
    warn("could not save local backup:", e);
  }
}

type StoredStatus = { lastSync: string | null; error: string | null };

const loadStatuses = (): Record<string, StoredStatus | undefined> => readJson(STATUS_KEY, {});

export function loadGistStatus(gistId: string): GistStatus {
  const s = loadStatuses()[gistId];
  if (s === undefined) return { status: "never" };
  if (s.error !== null) return { status: "error", error: s.error, lastSync: s.lastSync };
  if (s.lastSync !== null) return { status: "ok", lastSync: s.lastSync };
  return { status: "never" };
}

export function recordGistStatus(gistId: string, error: string | null): void {
  const all = loadStatuses();
  all[gistId] = {
    lastSync: error === null ? new Date().toISOString() : (all[gistId]?.lastSync ?? null),
    error,
  };
  try {
    writeJson(STATUS_KEY, all);
  } catch (e) {
    warn("could not save sync status:", e);
  }
}
