import { el, tip } from "./dom.ts";

export const COLORS = { error: "#c9302c", ok: "#5a9a3a", muted: "#888" } as const;

export function makeInput(validate?: (v: string) => boolean): HTMLInputElement {
  const input = el("input", { type: "text" });

  if (validate !== undefined) {
    input.addEventListener("input", () => {
      const v = input.value.trim();
      input.style.borderColor = v === "" ? "" : validate(v) ? "#e3e3e6" : "#ffb6c1";
    });
  }

  return input;
}

export function checkbox(checked: boolean): HTMLInputElement {
  return el("input", { type: "checkbox", checked });
}

export function panelColumn(title: string, cols: number, ...children: HTMLElement[]): HTMLElement {
  return el(
    "div",
    `col-xs-${cols}`,
    el("div", "title center flex v-align", el("div", "grow", el("h3", { textContent: title }))),
    el("div", { className: "box no-top-border form", style: "padding: 10px;" }, ...children),
  );
}

export function panelSection(title: string, ...children: HTMLElement[]): HTMLElement {
  return el("div", "row", panelColumn(title, 12, ...children));
}

export function panelLabel(text: string): HTMLElement {
  return el(
    "div",
    { className: "col-xs-2", style: "text-align: right;" },
    el("span", { className: "small-title", textContent: text }),
  );
}

export function alignedRow(content: HTMLElement, className = "row"): HTMLElement {
  return el("div", className, el("div", "col-xs-10 col-xs-offset-2", content));
}

export function panelInputRow(label: string, input: HTMLInputElement, tooltip = ""): HTMLElement {
  tip(input, tooltip);

  return el(
    "div",
    { className: "row middle-xs", style: "margin-top: 10px; margin-bottom: 10px;" },
    panelLabel(label),
    el("div", "col-xs-10", el("label", "input", input, el("i"))),
  );
}

export function panelCheckboxRow(
  label: string,
  input: HTMLInputElement,
  tooltip = "",
): HTMLElement {
  const text = el("span", { textContent: label });
  tip(text, tooltip);

  return alignedRow(el("label", "checkbox", input, el("i"), text), "row middle-xs");
}
