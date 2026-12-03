import type { IList } from "../../src/types.ts";

// stands in for PSNProfiles and PSNP+ 11.19

const FADE_MS = 400;
const LISTS = "psnpp-lists";
const SETTINGS = "psnpp-settings";

type Handler = () => void;
const handlers = new Map<string, Handler[]>();

function trigger(event: string): void {
  if (event === "close.facebox") fadeOut();
  const run = handlers.get(event) ?? [];
  handlers.delete(event);
  for (const fn of run) fn();
}

function fadeOut(): void {
  setTimeout(() => {
    document.querySelector<HTMLElement>("#facebox")!.style.display = "none";
    trigger("afterClose.facebox");
  }, FADE_MS);
}

function facebox(content: Element): void {
  let box = document.querySelector<HTMLElement>("#facebox");
  if (box === null) {
    box = document.createElement("div");
    box.id = "facebox";
    document.body.append(box);
  }

  const close = document.createElement("a");
  close.className = "close";
  close.textContent = "x";
  close.addEventListener("click", () => {
    trigger("close.facebox");
  });

  box.replaceChildren(close, content);
  box.style.display = "";
}

const jquery = {
  off: () => jquery,
  tipTip: () => jquery,
  one: (event: string, fn: Handler) => {
    handlers.set(event, [...(handlers.get(event) ?? []), fn]);
  },
  trigger,
};

const stored = <T>(key: string, fallback: T): T =>
  JSON.parse(localStorage.getItem(key) ?? JSON.stringify(fallback)) as T;

// like PSNP+, read fresh before every save
function updateLists(change: (lists: IList[]) => IList[]): void {
  localStorage.setItem(LISTS, JSON.stringify(change(stored<IList[]>(LISTS, []))));
}

function render(): void {
  const options = stored<IList[]>(LISTS, [])
    .map(l => `<option value="${l.id}">${l.name}</option>`)
    .join("");

  document.querySelector("#lists")!.innerHTML = `
    <label class="select"><select>${options}</select></label>
    <div class="row"><div class="col-xs-1"><a class="button red">Delete</a></div></div>`;
}

const psnpp = {
  rename(id: string, name: string): void {
    updateLists(lists => lists.map(l => (l.id === id ? { ...l, name } : l)));
  },
  remove(id: string): void {
    updateLists(lists => lists.filter(l => l.id !== id));
  },
  create(list: IList): void {
    updateLists(lists => [...lists, list]);
  },
  clearData(): void {
    localStorage.removeItem(LISTS);
    localStorage.removeItem(SETTINGS);
    location.reload();
  },
  openSettings(): void {
    const inner = document.createElement("div");
    inner.id = "inner";
    inner.innerHTML = `
      <style>
        .psnpp-panel-tab-panel { visibility: hidden; }
        .psnpp-panel-tab-panel.psnpp-active { visibility: visible; }
      </style>
      <div class="psnpp-panel-tabs"></div>
      <div class="psnpp-panel-tab-panels"></div>`;

    const tabs = ["General", "Storage"].map(title => {
      const tab = document.createElement("a");
      tab.className = "psnpp-panel-tab";
      tab.textContent = title;

      const panel = document.createElement("div");
      panel.className = "psnpp-panel-tab-panel";
      panel.textContent = `${title} settings`;
      return { tab, panel };
    });

    const select = (index: number): void => {
      tabs.forEach(({ tab, panel }, i) => {
        tab.classList.toggle("psnpp-active", i === index);
        panel.classList.toggle("psnpp-active", i === index);
      });
    };

    tabs.forEach(({ tab, panel }, i) => {
      tab.addEventListener("click", () => {
        select(i);
      });
      inner.querySelector(".psnpp-panel-tabs")!.append(tab);
      inner.querySelector(".psnpp-panel-tab-panels")!.append(panel);
    });

    select(0);
    facebox(inner);
  },
  openCredits(): void {
    const inner = document.createElement("div");
    inner.id = "inner";
    inner.innerHTML = `<center>PSNP+<br></center><div class="row"><h3>Author</h3></div>`;
    facebox(inner);
  },
  saveAndReload(): void {
    localStorage.setItem(SETTINGS, JSON.stringify({ compactBanners: true }));
    location.reload();
  },
};

render();
Object.assign(window, { $: Object.assign(() => jquery, { facebox }), unsafeWindow: window, psnpp });

export type PsnpPlus = typeof psnpp;
