import { createGist, fetchManifest } from "../api.ts";
import { loadLists, loadToken } from "../storage.ts";
import { t } from "../strings.ts";
import type { IGistConfig, IGistEntry, TManifest } from "../types.ts";
import { button, el, faIcon, onClick, tip } from "../ui/dom.ts";
import {
  COLORS,
  alignedRow,
  makeInput,
  panelInputRow,
  panelLabel,
  panelSection,
} from "../ui/panel.ts";
import { buildGistBlock, type IGistBlock } from "./gist-block.ts";

const PAT_RE = /^(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82})$/;
const GIST_ID_RE = /^[a-f0-9]{20,32}$/;

export const SECTION_ID = "psnpp-gist-section";

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const newEntry = (id: string, files: string[], autoAdd: boolean): IGistEntry => ({
  id,
  files,
  autoAdd,
  readOnly: false,
  ignored: [],
});

export function buildSection(storedGists: IGistEntry[]): {
  el: HTMLElement;
  read: () => IGistConfig;
} {
  const allLists = loadLists();
  const savedToken = loadToken();

  const tokenInput = makeInput(v => PAT_RE.test(v));
  tokenInput.type = "password";
  tokenInput.autocomplete = "off";
  tokenInput.placeholder = savedToken !== "" ? t.settings.tokenSaved : t.settings.tokenEmpty;

  const currentToken = (): string => {
    const entered = tokenInput.value.trim();
    return PAT_RE.test(entered) ? entered : savedToken;
  };

  const statusMsg = el("div", { style: "margin-top: 5px; font-size: 12px;" });
  const showStatus = (text: string, kind: keyof typeof COLORS): void => {
    statusMsg.textContent = text;
    statusMsg.style.color = COLORS[kind];
  };

  const validToken = (): string | null => {
    const entered = tokenInput.value.trim();
    if (entered !== "" && !PAT_RE.test(entered)) {
      showStatus(t.settings.tokenInvalid, "error");
      return null;
    }

    const token = currentToken();
    if (token === "") showStatus(t.settings.tokenMissing, "error");
    return token !== "" ? token : null;
  };

  const gistContainer = el("div");
  const blocks: IGistBlock[] = [];

  const mountBlock = (entry: IGistEntry, manifest: TManifest, checkAllLocal = false): void => {
    const block: IGistBlock = buildGistBlock(entry, manifest, allLists, {
      checkAllLocal,
      onRemove: () => {
        const idx = blocks.indexOf(block);
        if (idx !== -1) blocks.splice(idx, 1);
        block.el.remove();
      },
      onAutoAddChange: on => {
        if (!on) return;
        for (const other of blocks) if (other !== block) other.setAutoAdd(false);
      },
    });

    blocks.push(block);
    gistContainer.appendChild(block.el);
  };

  for (const entry of storedGists) mountBlock(entry, {});

  const addIdInput = makeInput(v => GIST_ID_RE.test(v));
  tip(addIdInput, t.settings.addTip);

  const addGist = (): void => {
    const id = addIdInput.value.trim();
    if (!GIST_ID_RE.test(id)) {
      showStatus(t.settings.badGistId, "error");
      return;
    }

    const token = validToken();
    if (token === null) return;

    if (blocks.some(b => b.read().id === id)) {
      showStatus(t.settings.duplicate, "error");
      return;
    }

    showStatus(t.settings.fetching, "muted");
    void fetchManifest(id, token).then(
      manifest => {
        mountBlock(newEntry(id, Object.keys(manifest), false), manifest);
        addIdInput.value = "";
        showStatus(t.settings.added, "ok");
      },
      (e: unknown) => {
        showStatus(errorText(e), "error");
      },
    );
  };

  const fetchBtn = button("blue", faIcon("fa-download"));
  tip(fetchBtn, t.settings.fetchTip);
  onClick(fetchBtn, addGist);
  addIdInput.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addGist();
  });

  const addRow = el(
    "div",
    { className: "row middle-xs", style: "margin-top: 10px; margin-bottom: 10px;" },
    panelLabel(t.settings.add),
    el("div", "col-xs-9", el("label", "input", addIdInput, el("i"))),
    el("div", "col-xs-1", fetchBtn),
  );

  let creating = false;
  const createLink = el("a", { href: "#", textContent: t.settings.create });
  tip(createLink, t.settings.createTip);
  onClick(createLink, () => {
    if (creating) return;
    const token = validToken();
    if (token === null) return;

    creating = true;
    showStatus(t.settings.creating, "muted");
    void createGist(token)
      .then(
        id => {
          for (const other of blocks) other.setAutoAdd(false);
          mountBlock(newEntry(id, [], true), {}, true);
          showStatus(t.settings.created, "ok");
        },
        (e: unknown) => {
          showStatus(errorText(e), "error");
        },
      )
      .finally(() => {
        creating = false;
      });
  });

  const createRow = el(
    "div",
    { style: `font-size: 12px; color: ${COLORS.muted}; margin-top: -4px;` },
    t.settings.noGistYet,
    createLink,
  );

  const section = panelSection(
    t.settings.title,
    panelInputRow(t.settings.token, tokenInput, t.settings.tokenTip),
    gistContainer,
    addRow,
    alignedRow(createRow),
    alignedRow(statusMsg),
  );
  section.id = SECTION_ID;

  return {
    el: section,
    read: () => ({ token: currentToken(), gists: blocks.map(b => b.read()) }),
  };
}
