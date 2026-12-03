import pkg from "./package.json" with { type: "json" };

const AUTHOR = "MihaiStreames";
const REPO_URL = `https://github.com/${AUTHOR}/psnpp-gist`;
const ICON_URL = `https://raw.githubusercontent.com/${AUTHOR}/psnpp-gist/master/assets/icon.png`;
const DOWNLOAD_URL = `${REPO_URL}/releases/latest/download`;

const HEADER = `// ==UserScript==
// @name         PSNP+ Gist Sync
// @namespace    psnp.plus.gist
// @version      ${pkg.version}
// @description  ${pkg.description}
// @icon         ${ICON_URL}
// @author       ${AUTHOR}
// @homepageURL  ${REPO_URL}
// @supportURL   ${REPO_URL}/issues
// @updateURL    ${DOWNLOAD_URL}/psnpp-gist-sync.meta.js
// @downloadURL  ${DOWNLOAD_URL}/psnpp-gist-sync.user.js
// @match        https://psnprofiles.com/*
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      api.github.com
// @run-at       document-idle
// ==/UserScript==`;

// declared in src/globals.d.ts
const globals = {
  __VERSION__: pkg.version,
  __AUTHOR__: AUTHOR,
  __REPO_URL__: REPO_URL,
  __ICON_URL__: ICON_URL,
};

const result = await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  minify: true,
  target: "browser",
  naming: "psnpp-gist-sync.user.js",
  define: Object.fromEntries(Object.entries(globals).map(([k, v]) => [k, JSON.stringify(v)])),
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }

  process.exit(1);
}

const userJs = "dist/psnpp-gist-sync.user.js";
const metaJs = "dist/psnpp-gist-sync.meta.js";

const built = await Bun.file(userJs).text();
await Bun.write(userJs, HEADER + "\n" + built);
await Bun.write(metaJs, HEADER + "\n");

console.log("Built:", userJs, metaJs);
