import { t } from "../strings.ts";
import { el, externalLink } from "../ui/dom.ts";

const CREDIT_ID = "psnpp-gist-credit";

export function injectCredit(inner: Element): void {
  if (inner.querySelector(`#${CREDIT_ID}`) !== null) return;

  const center = inner.querySelector(":scope > center");
  if (center === null) return;

  const line = el(
    "span",
    { id: CREDIT_ID },
    el("img", {
      src: __ICON_URL__,
      width: 16,
      height: 16,
      alt: "",
      style: "vertical-align: text-top;",
    }),
    " ",
    el("b", { textContent: "psnpp-gist" }),
    t.credit.by(__VERSION__),
    externalLink(`https://github.com/${__AUTHOR__}`, __AUTHOR__),
    " [ ",
    externalLink(__REPO_URL__, t.credit.repo),
    " | ",
    externalLink(`${__REPO_URL__}/issues`, t.credit.issues),
    " ]",
    el("br"),
  );

  // right below PSNP+'s "vX by HusKyCode [ Full Credits ]<br>" line
  const firstBreak = center.querySelector(":scope > br");
  if (firstBreak !== null) firstBreak.after(line);
  else center.prepend(line);
}
