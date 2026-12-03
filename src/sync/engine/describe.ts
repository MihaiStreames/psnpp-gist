import { LOCAL_EDIT_KEY } from "../../constants.ts";
import { t } from "../../strings.ts";
import type { IList, IRemoteMeta } from "../../types.ts";
import type { IConflictInfo } from "../../ui/conflict.ts";
import type { IDevice } from "../device.ts";
import type { IBase } from "../store.ts";
import { summarizeChanges } from "../summary.ts";
import type { IVersion } from "./plan.ts";

function parseSnap(snap: string): IList | null {
  try {
    return JSON.parse(snap) as IList;
  } catch {
    return null;
  }
}

function remoteOrigin(meta: IRemoteMeta | null, device: IDevice): string {
  if (meta === null) return t.sync.olderVersion;
  return meta.deviceId === device.id ? t.sync.thisDevice(meta.device) : meta.device;
}

export function describeConflict(
  base: IBase | null,
  local: IVersion | null,
  remote: IVersion | null,
  meta: IRemoteMeta | null,
  device: IDevice,
): IConflictInfo {
  const baseList = base !== null ? parseSnap(base.snap) : null;
  const changes = (v: IVersion | null) => (v !== null ? summarizeChanges(baseList, v.list) : null);

  return {
    name: local?.list.name ?? remote?.list.name ?? baseList?.name ?? t.sync.untitled,
    firstSync: base === null,
    local: {
      when: localStorage.getItem(LOCAL_EDIT_KEY),
      where: t.sync.thisDevice(device.label),
      changes: changes(local),
    },
    remote: {
      when: meta?.at ?? null,
      where: remoteOrigin(meta, device),
      changes: changes(remote),
    },
  };
}
