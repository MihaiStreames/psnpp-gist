import { t } from "../strings.ts";
import type { IChangeSummary } from "../sync/summary.ts";
import { button, el, jq, onClick, type ButtonColor } from "./dom.ts";
import { panelColumn } from "./panel.ts";

export type TConflictChoice = "local" | "remote" | "later";

export interface IConflictSide {
  when: string | null;
  where: string;
  changes: IChangeSummary | null; // null = deleted on this side
}

export interface IConflictInfo {
  name: string;
  firstSync: boolean;
  local: IConflictSide;
  remote: IConflictSide;
}

const closeFacebox = (): void => {
  jq(document).trigger("close.facebox");
};

function formatWhen(iso: string | null): string {
  if (iso === null) return t.conflict.unknownTime;

  const date = new Date(iso);
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

  const relative =
    Math.abs(minutes) < 60
      ? rtf.format(-minutes, "minute")
      : Math.abs(minutes) < 60 * 48
        ? rtf.format(-Math.round(minutes / 60), "hour")
        : rtf.format(-Math.round(minutes / 1440), "day");

  const absolute = date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return t.conflict.at(absolute, relative);
}

function describeChanges(s: IChangeSummary | null, firstSync: boolean): string {
  if (s === null) return t.conflict.deleted;
  if (firstSync) return t.conflict.games(s.games);

  const parts: string[] = [];
  if (s.added > 0) parts.push(t.conflict.added(s.added));
  if (s.removed > 0) parts.push(t.conflict.removed(s.removed));
  if (s.reordered) parts.push(t.conflict.reordered);
  if (s.retagged > 0) parts.push(t.conflict.retagged(s.retagged));
  if (s.notes > 0) parts.push(t.conflict.notes(s.notes));
  if (s.settings) parts.push(t.conflict.settings);

  return `${t.conflict.games(s.games)} ${t.conflict.sinceLastSync(parts)}`;
}

function sideColumn(title: string, side: IConflictSide, firstSync: boolean, newer: boolean) {
  const line = (text: string): HTMLElement =>
    el("p", { style: "margin: 0 0 4px;", textContent: text });

  return panelColumn(
    newer ? t.conflict.newer(title) : title,
    6,
    line(t.conflict.origin(side.changes !== null, formatWhen(side.when), side.where)),
    line(describeChanges(side.changes, firstSync)),
  );
}

export function showConflictDialog(info: IConflictInfo): Promise<TConflictChoice> {
  const open = document.querySelector<HTMLElement>("#facebox");
  if (open !== null && open.style.display !== "none") return Promise.resolve("later");

  return new Promise(resolve => {
    let done = false;
    const finish = (choice: TConflictChoice): void => {
      if (done) return;
      done = true;
      resolve(choice);
    };

    const action = (label: string, color: ButtonColor, choice: TConflictChoice): HTMLElement => {
      const b = button(color, label);
      onClick(b, () => {
        finish(choice);
        closeFacebox();
      });
      return b;
    };

    const time = (side: IConflictSide): number => (side.when !== null ? Date.parse(side.when) : 0);
    const localTime = time(info.local);
    const remoteTime = time(info.remote);

    const content = el(
      "div",
      "",
      el(
        "div",
        "title-bar flex v-align",
        el("div", "grow", el("h3", { textContent: t.conflict.title(info.name) })),
      ),
      el(
        "div",
        "holder",
        el(
          "div",
          "inner",
          el("p", {
            style: "margin: 0 0 10px; text-align: center;",
            textContent: info.firstSync ? t.conflict.introFirstSync : t.conflict.intro,
          }),
          el(
            "div",
            "row",
            sideColumn(t.conflict.local, info.local, info.firstSync, localTime > remoteTime),
            sideColumn(t.conflict.remote, info.remote, info.firstSync, remoteTime > localTime),
          ),
        ),
        el(
          "div",
          "bottom cf",
          el(
            "span",
            "floatr",
            action(
              info.local.changes !== null ? t.conflict.keepLocal : t.conflict.deleteEverywhere,
              "blue",
              "local",
            ),
            " ",
            action(
              info.remote.changes !== null ? t.conflict.useRemote : t.conflict.deleteHere,
              "blue",
              "remote",
            ),
            " ",
            action(t.conflict.later, "red", "later"),
          ),
        ),
      ),
    );

    // closing with the X, the overlay or Escape = decide later
    jq(document).one("close.facebox", () => {
      finish("later");
    });

    jq.facebox(content);
  });
}
