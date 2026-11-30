// Wires the page: reads the address (from the form, or from a shared link's fragment), injects the
// current time, runs the adapter and the core, and hands the results to the page and the card.

import "@fontsource-variable/inter";
import "./style.css";
import { drawCard } from "./card";
import { dataFile } from "./datafile";
import { describeMovement, describeReceipt, shortAddress, type Labeller } from "./display";
import {
  Budget,
  CANDLE_WEIGHT,
  ReadError,
  browserEffects,
  marketLabel,
  parseAddress,
  readCandles,
  readFills,
  readSpotNames,
  type Effects,
} from "./hyperliquid";
import { renderError, renderProgress, renderReceipt, setNotice, setPrinting, showFieldError, type Actions, type MovementState } from "./page";
import {
  METHOD_VERSION,
  WINDOW_MS,
  buildReceipt,
  measureMovement,
  planCandleRequests,
  requestedWindow,
  type Fill,
  type PriceMovement,
  type Receipt,
  type Window,
} from "./receipt";
import { strings } from "./strings";

interface Printed {
  receipt: Receipt;
  fills: Fill[];
  movement: PriceMovement | null;
  movementState: MovementState;
  isAddressHidden: boolean;
  labelOf: Labeller;
}

let printed: Printed | null = null;
// Each run gets a number; results from a run that a newer one replaced are dropped.
let latestRun = 0;

fillStaticText();
document.getElementById("lookup")!.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("address") as HTMLInputElement;
  const address = parseAddress(input.value);
  if (address === null) {
    showFieldError(strings.badAddress);
    input.focus();
    return;
  }
  void print(address, requestedWindow(Date.now()), null);
});
openSharedLink();
// A link pasted into a tab that already has the page open changes only the fragment.
window.addEventListener("hashchange", openSharedLink);

async function print(address: string, requested: Window, linkNotice: string | null): Promise<void> {
  const run = ++latestRun;
  printed = null;
  showFieldError(null);
  setPrinting(true);

  const steps = [strings.readingFills(0)];
  let waitNotice: string | null = null;
  // Retries after a 429 wait a full minute; say so rather than look stuck.
  const effects: Effects = {
    ...browserEffects,
    sleep: async (ms) => {
      if (ms >= 60_000 && run === latestRun) {
        waitNotice = strings.rateLimited;
        if (printed === null) renderProgress(steps, waitNotice);
        else setNotice(waitNotice);
      }
      await browserEffects.sleep(ms);
    },
  };

  try {
    renderProgress(steps, null);
    // Spot names are only for display; they load alongside the fills and never block the receipt.
    const spotNames = readSpotNames(effects);
    const read = await readFills(
      address,
      requested,
      (count) => {
        if (run !== latestRun) return;
        steps[0] = strings.readingFills(count);
        renderProgress(steps, waitNotice);
      },
      effects,
    );
    if (run !== latestRun) return;

    const receipt = buildReceipt({ address, requested, generatedMs: Date.now(), fills: read.fills, partial: read.partial });
    const plan = planCandleRequests(read.fills, Date.now());
    const names = await spotNames;
    printed = {
      receipt,
      fills: read.fills,
      movement: null,
      movementState: { kind: "loading", label: strings.pricing(plan.length) },
      isAddressHidden: false,
      labelOf: (coin) => marketLabel(coin, names),
    };
    draw();
    setPrinting(false);
    if (linkNotice !== null) setNotice(linkNotice);

    const candles = await readCandles(plan, new Budget(CANDLE_WEIGHT), () => {}, effects);
    if (run !== latestRun || printed === null) return;
    const movement = measureMovement(read.fills, candles.candles, candles.notPriced);
    printed.movement = movement;
    printed.movementState = { kind: "measured", text: describeMovement(movement) };
    draw();
  } catch (error) {
    if (run !== latestRun) return;
    setPrinting(false);
    if (!(error instanceof ReadError)) throw error;
    renderError(strings.readFailed);
  }
}

function draw(): void {
  if (printed === null) return;
  renderReceipt(describeReceipt(printed.receipt, printed.isAddressHidden, printed.labelOf), printed.movementState, printed.isAddressHidden, actions);
}

const actions: Actions = {
  downloadCard: () => {
    if (printed === null) return;
    const text = describeReceipt(printed.receipt, printed.isAddressHidden, printed.labelOf);
    void drawCard(text, location.host).then((blob) => save(blob, `${fileStem(printed!)}.png`));
  },
  downloadData: () => {
    if (printed === null) return;
    const file = dataFile(printed.receipt, printed.movement, printed.fills);
    save(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }), `${fileStem(printed)}.json`);
  },
  copyLink: () => {
    if (printed === null) return;
    const { address, requested } = printed.receipt;
    // A fragment is never sent to the host, so the address stays out of its logs.
    const hash = new URLSearchParams({
      a: address,
      from: String(requested.startMs),
      to: String(requested.endMs),
      m: String(METHOD_VERSION),
    });
    void navigator.clipboard.writeText(`${location.origin}${location.pathname}#${hash}`).then(() => setNotice(strings.linkCopied));
  },
  anotherWallet: () => {
    const input = document.getElementById("address") as HTMLInputElement;
    input.value = "";
    window.scrollTo({ top: 0 });
    input.focus();
  },
  toggleAddress: (isHidden) => {
    if (printed === null) return;
    printed.isAddressHidden = isHidden;
    draw();
    document.getElementById("hide-address")?.focus();
  },
};

// openSharedLink prints the receipt a copied link describes: the same address and frozen window.
function openSharedLink(): void {
  const params = new URLSearchParams(location.hash.slice(1));
  const address = parseAddress(params.get("a") ?? "");
  const startMs = Number(params.get("from"));
  const endMs = Number(params.get("to"));
  const method = Number(params.get("m"));
  const isWindowValid =
    Number.isSafeInteger(startMs) && Number.isSafeInteger(endMs) && startMs < endMs && endMs - startMs <= WINDOW_MS && endMs <= Date.now();
  if (address === null || !isWindowValid) return;
  (document.getElementById("address") as HTMLInputElement).value = address;
  const notice = method === METHOD_VERSION ? null : strings.linkMethodMismatch(method);
  void print(address, { startMs, endMs }, notice);
  document.getElementById("receipt")?.scrollIntoView();
}

function fillStaticText(): void {
  for (const element of document.querySelectorAll<HTMLElement>("[data-text]")) {
    const value = strings[element.dataset["text"] as keyof typeof strings];
    if (typeof value === "string") element.textContent = value;
  }
  for (const image of document.querySelectorAll<HTMLImageElement>("[data-alt]")) {
    const value = strings[image.dataset["alt"] as keyof typeof strings];
    if (typeof value === "string") image.alt = value;
  }
  for (const element of document.querySelectorAll<HTMLElement>("[data-label]")) {
    const value = strings[element.dataset["label"] as keyof typeof strings];
    if (typeof value === "string") element.setAttribute("aria-label", value);
  }
  const title = document.querySelector<HTMLElement>(".hero__title");
  if (title !== null) glideWords(title);
  (document.getElementById("address") as HTMLInputElement).placeholder = strings.addressPlaceholder;
  const notes = document.getElementById("hero-notes")!;
  notes.replaceChildren(
    ...strings.heroNotes.map((note) => {
      const item = document.createElement("li");
      item.textContent = note;
      return item;
    }),
  );
}

// glideWords wraps each word of an element in its own span, each starting a beat after the last,
// so the headline rises in word by word. The text itself is unchanged for screen readers.
function glideWords(element: HTMLElement): void {
  const words = (element.textContent ?? "").split(" ");
  element.replaceChildren(
    ...words.flatMap((word, index) => {
      const span = document.createElement("span");
      span.className = "glide-word";
      span.style.animationDelay = `${0.15 + index * 0.12}s`;
      span.textContent = word;
      return index === 0 ? [span] : [document.createTextNode(" "), span];
    }),
  );
}

function fileStem(state: Printed): string {
  const date = new Date(state.receipt.generatedMs).toISOString().slice(0, 10);
  const who = state.isAddressHidden ? "hidden" : shortAddress(state.receipt.address).replace("…", "-");
  return `vellum-${who}-${date}`;
}

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
