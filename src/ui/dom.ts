type JQuery = {
  tipTip(opts: object): JQuery;
  off(events: string): JQuery;
  one(event: string, fn: () => void): void;
  trigger(event: string): void;
};

type JQueryStatic = {
  (el: Element | Document): JQuery;
  facebox: (content: Element) => void;
};

// the site's own jQuery (with its tipTip and facebox plugins)
export const jq = (unsafeWindow as unknown as { $: JQueryStatic }).$;

export type ButtonColor = "blue" | "red" | "green";
type TipPosition = "top" | "bottom" | "left" | "right";

type Props<K extends keyof HTMLElementTagNameMap> = Partial<
  Omit<HTMLElementTagNameMap[K], "style">
> & { style?: string };

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: string | Props<K> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);

  if (typeof props === "string") {
    if (props !== "") e.className = props;
  } else {
    const { style, ...rest } = props;
    Object.assign(e, rest);
    if (style !== undefined) e.style.cssText = style;
  }

  e.append(...children);
  return e;
}

export function faIcon(classes: string): HTMLElement {
  const i = el("i", `fa ${classes}`);
  i.setAttribute("aria-hidden", "true");
  return i;
}

export function button(color: ButtonColor, ...children: Array<Node | string>): HTMLAnchorElement {
  return el("a", { href: "#", className: `button ${color}` }, ...children);
}

export function onClick(target: HTMLElement, fn: () => void): void {
  target.addEventListener("click", e => {
    e.preventDefault();
    fn();
  });
}

export function externalLink(href: string, ...children: Array<Node | string>): HTMLAnchorElement {
  return el("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...children);
}

export function tip(target: Element, content: string, position: TipPosition = "bottom"): void {
  jq(target).off("mouseenter mouseleave");
  if (content === "") return;

  jq(target).tipTip({
    maxWidth: "500px",
    edgeOffset: 0,
    delay: 0,
    fadeIn: 50,
    fadeOut: 50,
    defaultPosition: position,
    content,
  });
}
