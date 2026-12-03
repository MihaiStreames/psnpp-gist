import type { IList } from "../../types.ts";
import type { IBase } from "../store.ts";

// one side of the comparison; null means the list does not exist there
export interface IVersion {
  list: IList;
  snap: string;
}

export type TAction = "none" | "push" | "pull" | "conflict";

export interface IListState {
  base: IBase | null;
  local: IVersion | null;
  remote: IVersion | null;
  stale: boolean; // remote is an older revision than base: a cached read, never act on it
}

export function plan({ base, local, remote, stale }: IListState): TAction {
  const localSnap = local?.snap ?? null;
  const remoteSnap = remote?.snap ?? null;
  if (localSnap === remoteSnap) return "none";

  // never synced on this device
  if (base === null) return local === null ? "pull" : remote === null ? "push" : "conflict";

  const localChanged = localSnap !== base.snap;
  const remoteChanged = !stale && remoteSnap !== base.snap;

  if (localChanged && remoteChanged) return "conflict";
  if (localChanged) return "push";
  if (remoteChanged) return "pull";
  return "none";
}
