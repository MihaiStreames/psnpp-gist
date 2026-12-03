import { t } from "../strings.ts";
import { loadGistStatus } from "../sync/store.ts";
import type { IGistEntry, IList, TManifest } from "../types.ts";
import { button, el, externalLink, faIcon, onClick, tip } from "../ui/dom.ts";
import { COLORS, checkbox, panelCheckboxRow, panelLabel } from "../ui/panel.ts";

export interface IGistBlock {
  el: HTMLElement;
  read: () => IGistEntry;
  setAutoAdd: (on: boolean) => void;
}

export interface IBlockOptions {
  checkAllLocal: boolean;
  onRemove: () => void;
  onAutoAddChange: (on: boolean) => void;
}

interface IListChoice {
  uuid: string;
  name: string;
  input: HTMLInputElement;
  localOnly: boolean;
}

function formatSyncTime(iso: string): string {
  const d = new Date(iso);
  const time = { hour: "2-digit", minute: "2-digit" } as const;

  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, time)
    : d.toLocaleString(undefined, { month: "short", day: "numeric", ...time });
}

function statusLine(gistId: string): HTMLElement {
  const line = el("span", { style: "font-size: 12px;" });
  const status = loadGistStatus(gistId);

  switch (status.status) {
    case "error":
      line.style.color = COLORS.error;
      line.append(faIcon("fa-exclamation-circle"), t.settings.lastError(status.error));

      if (status.lastSync !== null) {
        line.append(t.settings.lastGoodSync(formatSyncTime(status.lastSync)));
      }

      break;
    case "ok":
      line.style.color = COLORS.ok;
      line.append(faIcon("fa-check"), t.settings.lastSynced(formatSyncTime(status.lastSync)));
      break;
    case "never":
      line.style.color = COLORS.muted;
      line.textContent = t.settings.neverSynced;
      break;
  }

  return line;
}

function listChoices(
  entry: IGistEntry,
  manifest: TManifest,
  allLists: IList[],
  checkAllLocal: boolean,
): IListChoice[] {
  const tracked = new Set(entry.files);
  const choices: IListChoice[] = Object.entries(manifest).map(([uuid, name]) => ({
    uuid,
    name,
    input: checkbox(tracked.has(uuid)),
    localOnly: false,
  }));

  for (const list of allLists) {
    if ((list.url ?? "") !== "" || list.id in manifest) continue;
    choices.push({
      uuid: list.id,
      name: list.name,
      input: checkbox(checkAllLocal || tracked.has(list.id)),
      localOnly: true,
    });
  }

  const shown = new Set(choices.map(c => c.uuid));
  for (const uuid of entry.files) {
    if (shown.has(uuid)) continue;
    choices.push({
      uuid,
      name: allLists.find(l => l.id === uuid)?.name ?? t.settings.notOnDevice(uuid),
      input: checkbox(true),
      localOnly: false,
    });
  }

  return choices;
}

export function buildGistBlock(
  entry: IGistEntry,
  manifest: TManifest,
  allLists: IList[],
  opts: IBlockOptions,
): IGistBlock {
  const choices = listChoices(entry, manifest, allLists, opts.checkAllLocal);

  const autoAddInput = checkbox(entry.autoAdd);
  autoAddInput.addEventListener("change", () => {
    opts.onAutoAddChange(autoAddInput.checked);
  });
  const autoAddRow = panelCheckboxRow(t.settings.autoAdd, autoAddInput, t.settings.autoAddTip);
  autoAddRow.style.marginTop = "6px";

  const link = externalLink(
    `https://gist.github.com/${entry.id}`,
    `${entry.id.slice(0, 8)} `,
    faIcon("fa-external-link"),
  );
  link.style.cssText = "font-weight: bold; font-size: 12px;";
  tip(link, t.settings.gistLinkTip);

  const removeBtn = button("red", t.settings.remove);
  removeBtn.style.marginLeft = "auto";
  tip(removeBtn, t.settings.removeTip);
  onClick(removeBtn, opts.onRemove);

  const header = el(
    "div",
    { className: "row middle-xs", style: "margin-bottom: 4px;" },
    panelLabel(t.settings.gist),
    el(
      "div",
      "col-xs-10",
      el(
        "div",
        { style: "display: flex; align-items: center; gap: 8px;" },
        link,
        statusLine(entry.id),
        removeBtn,
      ),
    ),
  );

  const container = el(
    "div",
    {
      className: "psnpp-gist-entry",
      style:
        "padding: 10px 0; border-top: 1px solid rgba(0, 0, 0, 0.08); " +
        "border-bottom: 1px solid rgba(0, 0, 0, 0.08); margin-top: -1px;",
    },
    header,
    ...choices.map(c => panelCheckboxRow(c.name, c.input)),
    autoAddRow,
  );

  return {
    el: container,
    setAutoAdd: on => {
      autoAddInput.checked = on;
    },
    read: () => {
      const autoAdd = autoAddInput.checked;
      return {
        id: entry.id,
        files: choices.filter(c => c.input.checked).map(c => c.uuid),
        readOnly: entry.readOnly,
        autoAdd,
        // remember what the user left unticked so auto-add never picks it up
        ignored: autoAdd
          ? choices.filter(c => c.localOnly && !c.input.checked).map(c => c.uuid)
          : [],
      };
    },
  };
}
