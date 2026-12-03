import type { SyncState } from "./types.ts";
import { button, el, faIcon, onClick, tip, type ButtonColor } from "./ui/dom.ts";

export interface IStatusSource {
  state: SyncState;
  trackedIds: () => Set<string>;
  onChange: (fn: () => void) => void;
  reviewConflicts: () => void;
}

const STATUS_ID = "psnpp-gist-status";
const TRACKED_SUFFIX = " ☁";

function look(state: SyncState): { icon: string; color: ButtonColor; tooltip: string } {
  switch (state.status) {
    case "syncing":
      return { icon: "fa-refresh fa-spin", color: "blue", tooltip: "" };
    case "synced":
      return { icon: "fa-cloud", color: "blue", tooltip: state.warning ?? "" };
    case "error":
      return { icon: "fa-exclamation-circle", color: "red", tooltip: state.message };
    case "conflict":
      return { icon: "fa-exclamation-triangle", color: "red", tooltip: state.message };
  }
}

function markTrackedLists(select: HTMLSelectElement, trackedIds: Set<string>): void {
  for (const option of select.options) {
    if (trackedIds.has(option.value) && !option.text.endsWith(TRACKED_SUFFIX)) {
      option.text += TRACKED_SUFFIX;
    }
  }
}

function inject(select: HTMLSelectElement, source: IStatusSource, onAllLists: boolean): void {
  const deleteCol = document.querySelector("a.button.red")?.closest(".col-xs-1") ?? null;
  if (deleteCol === null) return;

  const icon = faIcon("fa-cloud");
  icon.id = STATUS_ID;
  const btn = button("blue", icon);
  const col = el("div", { className: "col-xs-1", style: "padding-top: 6px;" }, btn);
  deleteCol.after(col);

  onClick(btn, () => {
    if (source.state.status === "conflict") source.reviewConflicts();
  });

  // keep the button row centered whether or not our column is shown
  const offsetCol = deleteCol.closest(".row")?.querySelector(".col-xs-offset-5");
  const refreshVisibility = (): void => {
    const shown = onAllLists || source.trackedIds().has(select.value);
    col.style.display = shown ? "" : "none";
    offsetCol?.classList.toggle("col-xs-offset-4", shown);
    offsetCol?.classList.toggle("col-xs-offset-5", !shown);
  };
  select.addEventListener("change", refreshVisibility);
  refreshVisibility();
  markTrackedLists(select, source.trackedIds());

  const render = (): void => {
    const { icon: iconClass, color, tooltip } = look(source.state);
    tip(btn, tooltip);
    btn.className = `button ${color}`;
    btn.style.cursor = source.state.status === "conflict" ? "pointer" : "default";
    icon.className = `fa ${iconClass}`;
  };
  source.onChange(render);
  render();
}

// PSNP+ renders the lists page dynamically (and only once a list exists), so keep watching
export function watchStatusIndicator(source: IStatusSource, onAllLists = false): void {
  let queued = false;

  const check = (): void => {
    queued = false;
    const select = document.querySelector<HTMLSelectElement>("label.select select");
    if (select !== null && document.getElementById(STATUS_ID) === null) {
      inject(select, source, onAllLists);
    }
  };

  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(check);
  }).observe(document.body, { childList: true, subtree: true });

  check();
}

// config incomplete: nothing is tracked yet, so show the error on every list
export function watchConfigError(message: string): void {
  watchStatusIndicator(
    {
      state: { status: "error", message },
      trackedIds: () => new Set(),
      onChange: () => {},
      reviewConflicts: () => {},
    },
    true,
  );
}
