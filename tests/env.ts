import { mock, setSystemTime } from "bun:test";
import type { IGistConfig } from "../src/types.ts";
import type { TConflictChoice } from "../src/ui/conflict.ts";

export const page = { failWritesTo: "", reloads: 0 };

export const gist = {
  files: {} as Record<string, { content: string }>,
  truncated: false,
  patchStatus: 200,
};

interface ITimer {
  fn: () => void;
  ms: number;
}

// timers only run when a test calls fireTimer
const timers: ITimer[] = [];

export const pendingTimers = (): number[] => timers.map(timer => timer.ms);

export function fireTimer(): void {
  const timer = timers.shift();
  if (timer === undefined) throw new Error("no pending timer");
  timer.fn();
}

class MemoryStorage {
  private readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (page.failWritesTo !== "" && key.startsWith(page.failWritesTo)) throw new Error("quota");
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

interface IRequest {
  method: string;
  data?: string;
  onload: (res: { status: number; responseText: string; responseHeaders: string }) => void;
}

function patchGist(data: string): void {
  const { files } = JSON.parse(data) as { files: Record<string, { content: string } | null> };

  for (const [name, file] of Object.entries(files)) {
    if (file === null) Reflect.deleteProperty(gist.files, name);
    else gist.files[name] = file;
  }
}

function gmRequest(req: IRequest): void {
  const status = req.method === "PATCH" ? gist.patchStatus : 200;
  if (req.method === "PATCH" && status === 200) patchGist(req.data ?? "{}");

  const responseText = JSON.stringify({ files: gist.files, truncated: gist.truncated });
  queueMicrotask(() => {
    req.onload({ status, responseText, responseHeaders: "" });
  });
}

let inner: unknown = null;
let notifyMutation = (): void => undefined;

export const panel = {
  config: { token: "", gists: [] } as IGistConfig,
  open(): void {
    inner = { querySelector: () => null };
    notifyMutation();
  },
};

export const conflictDialog = mock(
  (): Promise<TConflictChoice> => Promise.resolve<TConflictChoice>("later"),
);

class FakeMutationObserver {
  constructor(callback: () => void) {
    notifyMutation = callback;
  }

  observe(): void {
    return;
  }
}

Object.assign(globalThis, {
  Storage: MemoryStorage,
  MutationObserver: FakeMutationObserver,
  document: {
    body: {},
    addEventListener: () => undefined,
    querySelector: () => null,
  },
  window: { addEventListener: () => undefined },
  location: {
    reload: () => {
      page.reloads++;
    },
  },
  unsafeWindow: globalThis,
  GM_getValue: (_key: string, fallback: unknown) => fallback,
  GM_setValue: () => undefined,
  GM_xmlhttpRequest: gmRequest,
  setTimeout: (fn: () => void, ms: number) => timers.push({ fn, ms }),
});

void mock.module("../src/ui/conflict.ts", () => ({ showConflictDialog: conflictDialog }));
void mock.module("../src/settings/placement.ts", () => ({
  findSettings: () => inner,
  placeSection: () => undefined,
}));
void mock.module("../src/settings/credit.ts", () => ({ injectCredit: () => undefined }));
void mock.module("../src/settings/section.ts", () => ({
  SECTION_ID: "section",
  buildSection: () => ({ el: {}, read: () => structuredClone(panel.config) }),
}));

// a browser that has never run the script; the Gist is left alone
export function freshBrowser(): void {
  Object.assign(globalThis, {
    localStorage: new MemoryStorage(),
    sessionStorage: new MemoryStorage(),
  });
  Object.assign(page, { failWritesTo: "", reloads: 0 });

  timers.length = 0;
  inner = null;
  panel.config = { token: "", gists: [] };

  conflictDialog.mockReset();
  conflictDialog.mockResolvedValue("later");
  setSystemTime();
}

export function resetAll(): void {
  freshBrowser();
  Object.assign(gist, { files: {}, truncated: false, patchStatus: 200 });
}
