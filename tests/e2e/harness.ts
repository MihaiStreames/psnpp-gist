import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import type { IGistEntry, IList } from "../../src/types.ts";
import { makeEntry } from "../fixtures.ts";
import type { PsnpPlus } from "./page.ts";

const SITE = "https://psnprofiles.com/";
const ROOT = `${import.meta.dir}/../..`;

interface IRequest {
  method: string;
  data?: string;
}

export class FakeGist {
  files: Record<string, { content: string }> = {};

  put(...lists: IList[]): void {
    for (const list of lists) this.files[`${list.id}.json`] = { content: JSON.stringify(list) };
  }

  list(id: string): IList | null {
    const file = this.files[`${id}.json`];
    return file !== undefined ? (JSON.parse(file.content) as IList) : null;
  }

  handle = (req: IRequest): { status: number; responseText: string; responseHeaders: string } => {
    if (req.method === "PATCH") {
      const { files } = JSON.parse(req.data ?? "{}") as {
        files: Record<string, { content: string } | null>;
      };

      for (const [name, file] of Object.entries(files)) {
        if (file === null) Reflect.deleteProperty(this.files, name);
        else this.files[name] = file;
      }
    }

    return {
      status: 200,
      responseText: JSON.stringify({ files: this.files }),
      responseHeaders: "",
    };
  };
}

export async function buildScripts(): Promise<{ page: string; script: string }> {
  const built = await Bun.build({ entrypoints: [`${ROOT}/tests/e2e/page.ts`], target: "browser" });
  const run = Bun.spawnSync(["bun", "run", "build.ts"], { cwd: ROOT });
  if (!built.success || !run.success) throw new Error("build failed");

  return {
    page: await built.outputs[0]!.text(),
    script: await Bun.file(`${ROOT}/dist/psnpp-gist-sync.user.js`).text(),
  };
}

function installGrants(): void {
  type Reply = (req: unknown) => Promise<unknown>;
  Object.assign(window, {
    GM_getValue: () => "token",
    GM_setValue: () => undefined,
    GM_xmlhttpRequest: (req: { method: string; data?: string; onload: (r: unknown) => void }) => {
      const { gistRequest } = window as unknown as { gistRequest: Reply };
      void gistRequest({ method: req.method, data: req.data }).then(req.onload);
    },
  });
}

export class Device {
  private constructor(
    private readonly context: BrowserContext,
    readonly page: Page,
  ) {}

  static async open(
    browser: Browser,
    gist: FakeGist,
    scripts: { page: string; script: string },
    lists: IList[],
    entry: Partial<IGistEntry>,
  ): Promise<Device> {
    const context = await browser.newContext();
    const page = await context.newPage();

    page.setDefaultTimeout(8000);
    await page.exposeFunction("gistRequest", gist.handle);
    await page.addInitScript(installGrants);

    let withScript = false;

    await page.route(`${SITE}**`, async route => {
      const tag = withScript ? `<script src="/gist.js"></script>` : "";
      const assets: Record<string, string | undefined> = {
        "/page.js": scripts.page,
        "/gist.js": scripts.script,
      };
      const asset = assets[new URL(route.request().url()).pathname];

      await route.fulfill({
        contentType: asset !== undefined ? "text/javascript" : "text/html",
        body:
          asset ??
          `<style>.fa { display: inline-block; width: 1em; height: 1em; }</style><div id="lists"></div><script src="/page.js"></script>${tag}`,
      });
    });

    await page.goto(SITE);
    await page.evaluate(
      ([l, e]) => {
        localStorage.setItem("psnpp-lists", JSON.stringify(l));
        localStorage.setItem("psnpp-settings", JSON.stringify({ gistEntries: [e] }));
      },
      [lists, makeEntry({ files: lists.map(l => l.id), ...entry })] as const,
    );

    withScript = true;
    await page.reload();
    return new Device(context, page);
  }

  plus(action: keyof PsnpPlus, ...args: unknown[]): Promise<void> {
    return this.page.evaluate(
      ([name, params]) => {
        const { psnpp } = window as unknown as {
          psnpp: Record<string, (...a: unknown[]) => void>;
        };
        psnpp[name]!(...params);
      },
      [action, args] as const,
    );
  }

  async names(): Promise<string[]> {
    return await this.page.evaluate(() =>
      (JSON.parse(localStorage.getItem("psnpp-lists") ?? "[]") as IList[]).map(l => l.name),
    );
  }

  async entry(): Promise<IGistEntry> {
    return await this.page.evaluate(() => {
      const raw = localStorage.getItem("psnpp-settings") ?? "{}";
      return (JSON.parse(raw) as { gistEntries: IGistEntry[] }).gistEntries[0]!;
    });
  }

  async status(icon: string): Promise<void> {
    await this.page.waitForSelector(`#psnpp-gist-status.${icon}`, { state: "attached" });
  }

  // what coming back to the tab does
  async refocus(): Promise<void> {
    await this.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  }

  async close(): Promise<void> {
    await this.context.close();
  }
}

export async function until(check: () => boolean | Promise<boolean>, what: string): Promise<void> {
  const end = Date.now() + 8000;
  for (;;) {
    try {
      if (await check()) return;
    } catch (e) {
      // evaluating during a reload throws; try again
      if (Date.now() > end) throw e;
    }

    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await Bun.sleep(50);
  }
}

export const launch = (): Promise<Browser> => chromium.launch({ channel: "chrome" });
