import { SETTINGS_KEY } from "../constants.ts";
import {
  clearEntryEdits,
  loadGistEntries,
  loadToken,
  onStorageSet,
  replayEntryEdits,
  saveToken,
} from "../storage.ts";
import type { IGistConfig } from "../types.ts";
import { injectCredit } from "./credit.ts";
import { SECTION_ID, buildSection } from "./section.ts";

function anchorFor(inner: Element): Element | null {
  const trophyH3 = Array.from(inner.querySelectorAll("h3")).find(
    h => h.textContent === "Trophy List",
  );
  return trophyH3?.closest(".row") ?? inner.querySelector(".bottom.cf");
}

export function setupSettings(): void {
  let readSection: (() => IGistConfig) | null = null;

  // merge our fields into psnpp-settings whenever PSNP+ saves
  onStorageSet(SETTINGS_KEY, value => {
    if (readSection === null) return value;

    const parsed = JSON.parse(value) as Record<string, unknown>;
    const config = readSection();
    replayEntryEdits(config.gists);

    if (config.token !== loadToken()) saveToken(config.token);

    // the token never goes into psnpp-settings (readable by any script on the site)
    delete parsed["gistToken"];
    parsed["gistEntries"] = config.gists;

    return JSON.stringify(parsed);
  });

  new MutationObserver(() => {
    const inner = document.querySelector("#inner");
    if (inner === null) {
      readSection = null;
      return;
    }

    injectCredit(inner);
    if (inner.querySelector(`#${SECTION_ID}`) !== null) return;

    clearEntryEdits();
    const section = buildSection(loadGistEntries() ?? []);
    readSection = section.read;
    anchorFor(inner)?.before(section.el);
  }).observe(document.body, { childList: true, subtree: true });
}
