import { GistApiError } from "../../api.ts";
import { EMPTIED_KEY, LISTS_KEY, LOCAL_EDIT_KEY, RELOAD_GUARD_KEY } from "../../constants.ts";
import { log, short, warn } from "../../log.ts";
import {
  listsState,
  loadLists,
  onStorageEffect,
  onStorageRemove,
  onStorageSet,
  saveLists,
  updateGistEntry,
} from "../../storage.ts";
import { t } from "../../strings.ts";
import type { IGistConfig, IGistEntry, IList, SyncState } from "../../types.ts";
import { showConflictDialog, type IConflictInfo } from "../../ui/conflict.ts";
import { getDevice } from "../device.ts";
import { clearBase, recordGistStatus } from "../store.ts";
import { syncGist, type IPassContext, type IPendingConflict } from "./pass.ts";

const DEBOUNCE_MS = 1500;
const STALE_RETRY_MS = 5000;
const MAX_STALE_RETRIES = 12;
const RELOAD_GUARD_MS = 15000;

export class SyncEngine {
  state: SyncState = { status: "synced", warning: null };

  private readonly listeners = new Set<() => void>();
  private readonly deferred = new Map<string, IConflictInfo>();
  private readonly ctx: IPassContext;
  private running = false;
  private rerun = false;
  private suppress = false;
  private pulled = false; // survives a failed push: the page must still reload
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private staleRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private staleRetries = 0;
  private reloadTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly config: IGistConfig) {
    this.ctx = {
      token: config.token,
      device: getDevice(),
      resolutions: new Map(),
      deferred: this.deferred,
      saveLists: lists => {
        this.writeListsSilently(lists);
        this.pulled = true;
      },
    };
  }

  start(): void {
    // PSNP+ can start over after losing its lists, before a pass notices they are gone
    onStorageSet(LISTS_KEY, value => {
      const state = listsState();
      if (state === "missing" || state === "corrupt") this.forgetBases();
      return value;
    });

    onStorageEffect(LISTS_KEY, () => {
      localStorage.removeItem(EMPTIED_KEY);
      if (this.suppress) return;
      localStorage.setItem(LOCAL_EDIT_KEY, new Date().toISOString());
      this.schedule();
    });

    onStorageRemove(LISTS_KEY, () => {
      if (listsState() !== "ok" || loadLists().length > 1) return;
      const now = new Date().toISOString();
      localStorage.setItem(EMPTIED_KEY, now);
      localStorage.setItem(LOCAL_EDIT_KEY, now);
      this.schedule();
    });

    // push pending edits before the tab goes away, re-check when it comes back
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.flush();
      else this.requestSync();
    });
    window.addEventListener("pagehide", () => {
      this.flush();
    });

    this.requestSync();
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  trackedIds(): Set<string> {
    return new Set(this.config.gists.flatMap(g => g.files));
  }

  // re-open the dialogs the user postponed
  reviewConflicts(): void {
    if (this.deferred.size === 0) return;
    this.deferred.clear();
    this.requestSync();
  }

  requestSync(): void {
    if (this.running) {
      this.rerun = true;
      return;
    }
    void this.runLoop();
  }

  private schedule(): void {
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.requestSync();
    }, DEBOUNCE_MS);
  }

  private flush(): void {
    if (this.debounceTimer === null) return;
    clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
    this.requestSync();
  }

  // a method call, so TS doesn't narrow `rerun` to false across the await
  private rerunRequested(): boolean {
    return this.rerun;
  }

  private setState(state: SyncState): void {
    this.state = state;
    for (const fn of this.listeners) fn();
  }

  private async runLoop(): Promise<void> {
    this.running = true;

    try {
      // edits made during a pass (or conflict answers) trigger another pass
      do {
        this.rerun = false;
        try {
          await this.syncOnce();
        } catch (e) {
          warn("sync pass failed:", e);
          this.setState({ status: "error", message: errorMessage(e) });
        }
      } while (this.rerunRequested());
    } finally {
      this.running = false;
    }

    if (this.pulled) this.reloadAfterPull();
  }

  private async syncOnce(): Promise<void> {
    this.setState({ status: "syncing" });

    let stale = false;
    let error: string | null = null;
    let warning: string | null = null;
    const conflicts: IPendingConflict[] = [];

    this.autoAddNewLists();

    for (const entry of this.config.gists) {
      try {
        const result = await syncGist(entry, this.ctx);
        recordGistStatus(entry.id, null);
        stale ||= result.stale;
        warning = result.warning ?? warning;
        conflicts.push(...result.conflicts);
      } catch (e) {
        error = this.handleError(e, entry);
        recordGistStatus(entry.id, error);
      }
    }

    if (stale) this.scheduleStaleRetry();
    else this.staleRetries = 0;
    await this.askConflicts(conflicts);

    if (error !== null) {
      this.setState({ status: "error", message: error });
    } else if (this.deferred.size > 0) {
      const names = [...this.deferred.values()].map(i => i.name);
      this.setState({ status: "conflict", message: t.sync.deferred(names) });
    } else {
      this.setState({ status: "synced", warning });
    }
  }

  // one list at a time; answers are applied by the next pass
  private async askConflicts(conflicts: IPendingConflict[]): Promise<void> {
    for (const { key, info } of conflicts) {
      this.setState({ status: "conflict", message: t.sync.conflict(info.name) });
      const choice = await showConflictDialog(info);
      if (choice === "later") {
        this.deferred.set(key, info);
      } else {
        this.ctx.resolutions.set(key, choice);
        this.rerun = true;
      }
    }
  }

  private forgetBases(): void {
    for (const entry of this.config.gists) {
      for (const uuid of entry.files) clearBase(entry.id, uuid);
    }
  }

  private writeListsSilently(lists: IList[]): void {
    this.suppress = true;
    try {
      saveLists(lists);
    } finally {
      this.suppress = false;
    }
  }

  // lists created after "add new lists automatically" was turned on
  private autoAddNewLists(): void {
    const target = this.config.gists.find(g => g.autoAdd && !g.readOnly);
    if (target === undefined) return;

    const tracked = this.trackedIds();
    const ignored = new Set(target.ignored);
    const fresh = loadLists()
      .filter(l => (l.url ?? "") === "" && !tracked.has(l.id) && !ignored.has(l.id))
      .map(l => l.id);
    if (fresh.length === 0) return;

    target.files.push(...fresh);
    updateGistEntry(target.id, stored => {
      stored.files = [...new Set([...stored.files, ...fresh])];
      stored.ignored = stored.ignored.filter(f => !fresh.includes(f));
    });
    log(`auto-added ${fresh.length} new list(s) to ${short(target.id)}`);
  }

  private handleError(e: unknown, entry: IGistEntry): string {
    if (e instanceof GistApiError && e.error.kind === "forbidden") entry.readOnly = true;
    warn(`sync failed for ${short(entry.id)}:`, e);
    return errorMessage(e);
  }

  private scheduleStaleRetry(): void {
    if (this.staleRetryTimer !== null || this.staleRetries >= MAX_STALE_RETRIES) return;
    this.staleRetries++;
    this.staleRetryTimer = setTimeout(() => {
      this.staleRetryTimer = null;
      this.requestSync();
    }, STALE_RETRY_MS);
  }

  // PSNP+ renders from what it read at load; reload so it can't save old data back
  private reloadAfterPull(): void {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? "0");
    const wait = last + RELOAD_GUARD_MS - Date.now();

    if (wait > 0) {
      warn(`lists updated from the Gist, reloading in ${Math.ceil(wait / 1000)}s`);
      this.reloadTimer ??= setTimeout(() => {
        this.reloadTimer = null;
        // a running pass reloads when it ends
        if (!this.running) this.reloadAfterPull();
      }, wait);
      return;
    }

    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    log("lists updated from the Gist, reloading");
    location.reload();
  }
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
