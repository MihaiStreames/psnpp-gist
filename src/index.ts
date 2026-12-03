import { watchConfigError, watchStatusIndicator } from "./lists.ts";
import { log } from "./log.ts";
import { setupSettings } from "./settings/index.ts";
import { loadGistConfigState } from "./storage.ts";
import { SyncEngine } from "./sync/engine/index.ts";

const configState = loadGistConfigState();

setupSettings();

switch (configState.status) {
  case "none":
    log("init | not configured");
    break;

  case "partial":
    log("init | config incomplete");
    watchConfigError(configState.message);
    break;

  case "ok": {
    const { gists } = configState.config;
    log(`init | tracking ${gists.flatMap(g => g.files).length} lists in ${gists.length} gists`);
    if (gists.length === 0) break;

    const engine = new SyncEngine(configState.config);
    engine.start();
    watchStatusIndicator(engine);
    break;
  }
}
