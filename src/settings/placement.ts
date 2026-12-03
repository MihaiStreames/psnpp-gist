import { t } from "../strings.ts";
import { el, onClick } from "../ui/dom.ts";

const TAB = "psnpp-panel-tab";
const PANEL = "psnpp-panel-tab-panel";
const ACTIVE = "psnpp-active";

function addTab(tabs: Element, panels: Element, section: HTMLElement): void {
  const tab = el("a", { href: "#", className: TAB, textContent: t.settings.title });
  const panel = el("div", PANEL, section);

  const setActive = (on: boolean): void => {
    tab.classList.toggle(ACTIVE, on);
    panel.classList.toggle(ACTIVE, on);
  };

  onClick(tab, () => {
    for (const other of [...tabs.children, ...panels.children]) other.classList.remove(ACTIVE);
    setActive(true);
  });

  // PSNP+ only switches between its own tabs
  new MutationObserver(() => {
    const others = [...panels.children].filter(p => p !== panel);
    if (others.some(p => p.classList.contains(ACTIVE))) setActive(false);
  }).observe(panels, { attributes: true, attributeFilter: ["class"], subtree: true });

  tabs.append(tab);
  panels.append(panel);
}

// every PSNP+ window has an #inner, only the settings have tabs
export function findSettings(): Element | null {
  return document.querySelector(`.${TAB}s`)?.closest("#inner") ?? null;
}

export function placeSection(inner: Element, section: HTMLElement): void {
  addTab(inner.querySelector(`.${TAB}s`)!, inner.querySelector(`.${PANEL}s`)!, section);
}
