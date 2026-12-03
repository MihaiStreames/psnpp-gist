import { SETTINGS_KEY } from "../constants.ts";
import {
  clearEntryEdits,
  loadGistEntries,
  loadToken,
  onStorageSet,
  replayEntryEdits,
  saveToken,
} from "../storage.ts";
import { clearBase } from "../sync/store.ts";
import type { IGistConfig, IGistEntry } from "../types.ts";
import { injectCredit } from "./credit.ts";
import { findSettings, placeSection } from "./placement.ts";
import { SECTION_ID, buildSection } from "./section.ts";

// an old base would make a list missing here look deleted
function forgetNewLists(gists: IGistEntry[]): void {
  const before = new Map(loadGistEntries()?.map(g => [g.id, g.files]));

  for (const { id, files } of gists) {
    for (const uuid of files) if (before.get(id)?.includes(uuid) !== true) clearBase(id, uuid);
  }
}

export function setupSettings(): void {
  let readSection: (() => IGistConfig) | null = null;

  // merge our fields into psnpp-settings whenever PSNP+ saves
  onStorageSet(SETTINGS_KEY, value => {
    if (readSection === null) return value;

    const parsed = JSON.parse(value) as Record<string, unknown>;
    const config = readSection();
    replayEntryEdits(config.gists);
    forgetNewLists(config.gists);

    if (config.token !== loadToken()) saveToken(config.token);

    // the token never goes into psnpp-settings (readable by any script on the site)
    delete parsed["gistToken"];
    parsed["gistEntries"] = config.gists;

    return JSON.stringify(parsed);
  });

  new MutationObserver(() => {
    const inner = findSettings();
    if (inner === null) {
      readSection = null;
      return;
    }

    injectCredit(inner);
    if (inner.querySelector(`#${SECTION_ID}`) !== null) return;

    clearEntryEdits();
    const section = buildSection(loadGistEntries() ?? []);
    readSection = section.read;
    placeSection(inner, section.el);
  }).observe(document.body, { childList: true, subtree: true });
}
