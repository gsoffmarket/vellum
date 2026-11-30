// Renders the receipt page. Text from the API (coin names, addresses) only ever enters the DOM as
// text nodes, never as HTML.

import type { Line, MarketRow, MovementText, ReceiptText } from "./display";
import { strings } from "./strings";

/** Actions are what the receipt's buttons do; main.ts supplies them. */
export interface Actions {
  downloadCard: () => void;
  downloadData: () => void;
  copyLink: () => void;
  anotherWallet: () => void;
  toggleAddress: (isHidden: boolean) => void;
}

/** MovementState is the price-movement section while it loads, once measured, or when skipped. */
export type MovementState = { kind: "loading"; label: string } | { kind: "measured"; text: MovementText };

type Child = Node | string | null;

function h(tag: string, attributes: Record<string, string> = {}, ...children: Child[]): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  for (const child of children) {
    if (child !== null) element.append(child);
  }
  return element;
}

function receiptRoot(): HTMLElement {
  const root = document.getElementById("receipt");
  if (root === null) throw new Error("page is missing #receipt");
  return root;
}

/** showFieldError shows or clears the address field's error. */
export function showFieldError(message: string | null): void {
  const input = document.getElementById("address") as HTMLInputElement;
  const error = document.getElementById("address-error")!;
  error.textContent = message ?? "";
  input.setAttribute("aria-invalid", message === null ? "false" : "true");
}

/** setPrinting disables the form while a receipt is being read. */
export function setPrinting(isPrinting: boolean): void {
  const button = document.getElementById("print") as HTMLButtonElement;
  button.disabled = isPrinting;
  button.textContent = isPrinting ? strings.printing : strings.print;
}

/** renderProgress shows the receipt printing, one real count per line. */
export function renderProgress(steps: string[], notice: string | null): void {
  const root = receiptRoot();
  root.hidden = false;
  root.setAttribute("aria-busy", "true");
  root.replaceChildren(
    h("ul", { class: "progress", "aria-live": "polite" }, ...steps.map((step) => h("li", { class: "enter" }, step))),
    h("p", { class: "notice", role: "status" }, notice),
  );
}

/** renderError replaces the receipt with an error message. */
export function renderError(message: string): void {
  const root = receiptRoot();
  root.hidden = false;
  root.removeAttribute("aria-busy");
  root.replaceChildren(h("p", { class: "status", role: "alert" }, message));
}

/** renderReceipt draws the whole receipt. */
export function renderReceipt(
  text: ReceiptText,
  movement: MovementState,
  isAddressHidden: boolean,
  actions: Actions,
): void {
  const root = receiptRoot();
  root.hidden = false;
  root.setAttribute("aria-busy", movement.kind === "loading" ? "true" : "false");
  const sections: Child[] = [
    header(text),
    ...text.partialNotes.map((note) => h("p", { class: "status", role: "status" }, note)),
    text.isEmpty ? h("p", { class: "status" }, strings.noTrades) : null,
    headline(text),
    table(strings.linesCaption, text.lines),
    text.markets.length > 0 ? markets(text) : null,
    movementSection(movement),
    method(),
    actionBar(isAddressHidden, actions),
  ];
  root.replaceChildren(...sections.filter((section) => section !== null));
}

/** setNotice shows a short message under the receipt's actions. */
export function setNotice(message: string): void {
  const notice = document.getElementById("receipt-notice");
  if (notice !== null) notice.textContent = message;
}

function header(text: ReceiptText): HTMLElement {
  return h(
    "header",
    { class: "receipt__head enter" },
    h(
      "div",
      { class: "receipt__kicker" },
      h("span", {}, strings.kicker),
      h("span", {}, text.methodLabel),
      h("span", {}, text.statusLabel),
    ),
    h("h2", { class: "receipt__address" }, text.address),
    h(
      "p",
      { class: "caption" },
      `${strings.requested}: ${text.requested} · ${strings.observed}: ${text.observed} · ${strings.generated}: ${text.generated}`,
    ),
  );
}

function headline(text: ReceiptText): HTMLElement {
  return h(
    "section",
    { class: "headline enter", "aria-label": text.headlineLabel },
    h("p", { class: "caption" }, text.headlineLabel),
    h("p", { class: "headline__value" }, text.headline),
    text.headlineNote === null ? null : h("p", { class: "section__lead" }, text.headlineNote),
  );
}

function table(caption: string, lines: Line[]): HTMLElement {
  return h(
    "table",
    { class: "lines enter" },
    h("caption", { class: "visually-hidden" }, caption),
    h(
      "tbody",
      {},
      ...lines.map((line) =>
        h(
          "tr",
          {},
          h("th", { scope: "row" }, line.label, line.note === undefined ? null : h("span", { class: "note" }, line.note)),
          h("td", {}, line.value),
        ),
      ),
    ),
  );
}

function markets(text: ReceiptText): HTMLElement {
  return h(
    "section",
    { class: "section enter" },
    h("h2", { class: "section__title" }, strings.marketsTitle),
    h("p", { class: "section__lead" }, strings.marketsLead),
    h(
      "table",
      { class: "lines" },
      h(
        "thead",
        { class: "visually-hidden" },
        h(
          "tr",
          {},
          h("th", { scope: "col" }, strings.marketColumn),
          h("th", { scope: "col" }, strings.notionalColumn),
          h("th", { scope: "col" }, strings.feesColumn),
        ),
      ),
      h(
        "tbody",
        {},
        ...text.markets.map((market) =>
          h(
            "tr",
            {},
            h("th", { scope: "row" }, marketName(market)),
            h("td", { class: "caption" }, market.notional),
            h("td", {}, market.fees, h("span", { class: "note" }, market.feeRate)),
          ),
        ),
      ),
    ),
  );
}

// marketName shows a market's icon, when Hyperliquid has one, beside its name. The icon is
// decorative (the name is the label), and one that fails to load is removed rather than left broken.
function marketName(market: MarketRow): HTMLElement {
  // Every row keeps a 20 px slot, so tickers line up whether or not an icon loads.
  const slot = h("span", { class: "market__icon" });
  if (market.iconUrl !== null) {
    const icon = h("img", {
      src: market.iconUrl,
      alt: "",
      width: "20",
      height: "20",
      loading: "lazy",
      referrerpolicy: "no-referrer",
    });
    icon.addEventListener("error", () => icon.remove());
    slot.append(icon);
  }
  return h("span", { class: "market" }, slot, h("span", { class: "tag" }, market.name));
}

function movementSection(movement: MovementState): HTMLElement {
  const body =
    movement.kind === "loading"
      ? [h("p", { class: "section__lead", role: "status" }, movement.label)]
      : [
          h("p", { class: "caption" }, movement.text.period === null ? strings.movementNone : strings.movementPeriod(movement.text.period)),
          movement.text.period === null ? null : table(strings.movementTitle, movement.text.lines),
          movement.text.notPriced === null ? null : h("p", { class: "caption" }, movement.text.notPriced),
        ];
  return h(
    "section",
    { class: "section enter", "aria-live": "polite" },
    h("h2", { class: "section__title" }, strings.movementTitle),
    h("p", { class: "section__lead" }, strings.movementLead),
    ...body,
  );
}

function method(): HTMLElement {
  return h(
    "section",
    { class: "method enter" },
    h("h2", { class: "visually-hidden" }, strings.methodTitle),
    ...strings.methodNotes.map((note) => h("details", {}, h("summary", {}, note.title), h("p", {}, note.body))),
  );
}

function actionBar(isAddressHidden: boolean, actions: Actions): HTMLElement {
  const button = (label: string, className: string, onClick: () => void) => {
    const element = h("button", { type: "button", class: className }, label);
    element.addEventListener("click", onClick);
    return element;
  };
  const checkbox = h("input", { type: "checkbox", id: "hide-address", "aria-describedby": "hide-address-note" }) as HTMLInputElement;
  checkbox.checked = isAddressHidden;
  checkbox.addEventListener("change", () => actions.toggleAddress(checkbox.checked));

  return h(
    "div",
    {},
    h(
      "div",
      { class: "actions" },
      button(strings.downloadCard, "pill pill--filled", actions.downloadCard),
      button(strings.downloadData, "pill", actions.downloadData),
      button(strings.copyLink, "pill", actions.copyLink),
      button(strings.anotherWallet, "pill", actions.anotherWallet),
      h("label", { class: "toggle", for: "hide-address" }, checkbox, strings.hideAddress),
    ),
    h("p", { class: "caption", id: "hide-address-note" }, strings.hideAddressNote),
    h("p", { class: "notice", id: "receipt-notice", role: "status" }),
  );
}
