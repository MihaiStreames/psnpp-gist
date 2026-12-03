import { fetchGist, writeFiles } from "../../api.ts";
import { LOCAL_EDIT_KEY, MANIFEST_FILENAME, SYNC_FILENAME } from "../../constants.ts";
import { log, short, warn } from "../../log.ts";
import { listsState, loadLists, updateGistEntry } from "../../storage.ts";
import { t } from "../../strings.ts";
import type { IGistEntry, IList, TManifest, TSyncFile } from "../../types.ts";
import type { IConflictInfo } from "../../ui/conflict.ts";
import type { IDevice } from "../device.ts";
import {
  clearBase,
  getListSnapshot,
  loadBase,
  saveBackup,
  saveBase,
  type IBase,
} from "../store.ts";
import { describeConflict } from "./describe.ts";
import { plan, type IVersion } from "./plan.ts";

export interface IPassContext {
  token: string;
  device: IDevice;
  resolutions: Map<string, "local" | "remote">;
  deferred: Map<string, IConflictInfo>;
  saveLists: (lists: IList[]) => void;
}

export interface IPendingConflict {
  key: string;
  info: IConflictInfo;
}

export interface IPassResult {
  stale: boolean;
  conflicts: IPendingConflict[];
  warning: string | null;
}

function parseFile(files: Record<string, string>, name: string): unknown {
  const raw = files[name];
  if (raw === undefined) return null;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(t.api.invalidJson(name));
  }
}

const version = (list: IList | null): IVersion | null =>
  list !== null ? { list, snap: getListSnapshot(list) } : null;

class GistPass {
  private lists: IList[];
  private readonly manifest: TManifest;
  private readonly syncFile: TSyncFile;
  private readonly writes: Record<string, string | null> = {};
  private readonly afterPull: Array<() => void> = [];
  private readonly afterPush: Array<() => void> = [];
  private readonly untracked: string[] = [];
  private localDirty = false;
  private readonly result: IPassResult;

  constructor(
    private readonly entry: IGistEntry,
    private readonly ctx: IPassContext,
    private readonly files: Record<string, string>,
    scopeWarning: string | null,
  ) {
    const state = listsState();
    if (state === "corrupt") throw new Error(t.sync.corruptLists);
    // without a base, lost lists come back from the Gist instead of counting as deleted
    if (state === "missing") for (const uuid of entry.files) clearBase(entry.id, uuid);

    this.lists = loadLists();
    this.manifest = (parseFile(files, MANIFEST_FILENAME) as TManifest | null) ?? {};
    this.syncFile = (parseFile(files, SYNC_FILENAME) as TSyncFile | null) ?? {};
    this.result = { stale: false, conflicts: [], warning: scopeWarning };
  }

  syncList(uuid: string): void {
    const key = `${this.entry.id}:${uuid}`;
    const base = loadBase(this.entry.id, uuid);
    const local = version(this.lists.find(l => l.id === uuid) ?? null);
    const remote = version(parseFile(this.files, `${uuid}.json`) as IList | null);
    const meta = this.syncFile[uuid] ?? null;
    const remoteRev = meta?.rev ?? 0;

    const stale = base !== null && remoteRev < base.rev && local?.snap !== remote?.snap;
    if (stale) {
      this.result.stale = true;
      warn(`stale Gist response for ${uuid} (rev ${remoteRev} < ${base.rev}), ignoring`);
    }

    let action = plan({ base, local, remote, stale });

    if (action === "conflict") {
      const choice = this.ctx.resolutions.get(key);
      if (choice === undefined) {
        if (!this.ctx.deferred.has(key)) {
          const info = describeConflict(base, local, remote, meta, this.ctx.device);
          this.result.conflicts.push({ key, info });
        }
        return;
      }
      this.ctx.resolutions.delete(key);
      action = choice === "local" ? "push" : "pull";
    }
    this.ctx.deferred.delete(key);

    switch (action) {
      case "none":
        this.settle(uuid, base, local, remoteRev);
        break;
      case "push":
        this.push(uuid, base, local, remoteRev);
        break;
      case "pull":
        this.pull(uuid, local, remote, remoteRev);
        break;
    }
  }

  private settle(
    uuid: string,
    base: IBase | null,
    local: IVersion | null,
    remoteRev: number,
  ): void {
    if (local === null) {
      clearBase(this.entry.id, uuid);
      this.untracked.push(uuid);
    } else if (base?.snap !== local.snap || base.rev < remoteRev) {
      saveBase(this.entry.id, uuid, { rev: Math.max(remoteRev, base?.rev ?? 0), snap: local.snap });
    }
  }

  private push(uuid: string, base: IBase | null, local: IVersion | null, remoteRev: number): void {
    if (this.entry.readOnly) {
      this.result.warning = t.sync.readOnly;
      return;
    }

    const gistId = this.entry.id;
    const rev = Math.max(remoteRev, base?.rev ?? 0) + 1;

    // kept after a deletion too, so other devices can tell it from a cached read
    this.syncFile[uuid] = {
      rev,
      at: localStorage.getItem(LOCAL_EDIT_KEY) ?? new Date().toISOString(),
      device: this.ctx.device.label,
      deviceId: this.ctx.device.id,
    };

    if (local === null) {
      this.writes[`${uuid}.json`] = null;
      Reflect.deleteProperty(this.manifest, uuid);
      this.afterPush.push(() => {
        clearBase(gistId, uuid);
      });
      this.untracked.push(uuid);
      return;
    }

    this.writes[`${uuid}.json`] = JSON.stringify(local.list, null, 2);
    this.manifest[uuid] = local.list.name;
    this.afterPush.push(() => {
      saveBase(gistId, uuid, { rev, snap: local.snap });
    });
  }

  private pull(
    uuid: string,
    local: IVersion | null,
    remote: IVersion | null,
    remoteRev: number,
  ): void {
    const gistId = this.entry.id;

    if (local !== null) saveBackup(local.list);

    if (remote === null) {
      this.lists = this.lists.filter(l => l.id !== uuid);
      this.afterPull.push(() => {
        clearBase(gistId, uuid);
      });
      this.untracked.push(uuid);
    } else {
      const list: IList = { ...remote.list, id: uuid };
      const idx = this.lists.findIndex(l => l.id === uuid);
      if (idx === -1) this.lists.push(list);
      else this.lists[idx] = list;
      this.afterPull.push(() => {
        saveBase(gistId, uuid, { rev: remoteRev, snap: remote.snap });
      });
    }

    this.localDirty = true;
    log(`pulled ${uuid} (rev ${remoteRev})`);
  }

  async commit(): Promise<IPassResult> {
    // lists before bases: the other way around, a failed save looks like a local edit
    if (this.localDirty) {
      this.ctx.saveLists(this.lists);
      for (const fn of this.afterPull) fn();
    }

    const count = Object.keys(this.writes).length;
    if (count > 0) {
      this.writes[MANIFEST_FILENAME] = JSON.stringify(this.manifest, null, 2);
      this.writes[SYNC_FILENAME] = JSON.stringify(this.syncFile, null, 2);
      log(`pushing ${count} file(s) to ${short(this.entry.id)}`);
      await writeFiles(this.entry.id, this.ctx.token, this.writes);
      for (const fn of this.afterPush) fn();
      log("pushed");
    }

    if (this.untracked.length > 0) untrack(this.entry, this.untracked);

    return this.result;
  }
}

// stop tracking lists that no longer exist anywhere
function untrack(entry: IGistEntry, uuids: string[]): void {
  const keep = (f: string): boolean => !uuids.includes(f);
  entry.files = entry.files.filter(keep);
  updateGistEntry(entry.id, stored => {
    stored.files = stored.files.filter(keep);
  });
}

export async function syncGist(entry: IGistEntry, ctx: IPassContext): Promise<IPassResult> {
  const { files, scopeWarning } = await fetchGist(entry.id, ctx.token);
  const pass = new GistPass(entry, ctx, files, scopeWarning);
  for (const uuid of entry.files) pass.syncList(uuid);
  return await pass.commit();
}
