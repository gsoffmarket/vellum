// Draws the share card: a 1200 x 675 PNG, which X shows uncropped in the feed. It reads only the
// ReceiptText the page shows, so the card can never carry a number the page does not.

import { shortAddress, type ReceiptText } from "./display";
import { strings } from "./strings";

const WIDTH = 1200;
const HEIGHT = 675;
const BAND = 225;
const LEFT = 72;
const RIGHT = WIDTH - 72;
const FONT = '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif';
const INK = "#000000";
const PAPER = "#ffffff";
const FELT = "#6d6d6d";

/** drawCard renders the share card and resolves to a PNG blob. */
export async function drawCard(text: ReceiptText, domain: string): Promise<Blob> {
  // The card is drawn once, so the fonts must be ready or it falls back to a system face.
  await Promise.all([document.fonts.load(`300 40px ${FONT}`), document.fonts.load(`400 112px ${FONT}`)]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("canvas 2d context unavailable");

  context.fillStyle = PAPER;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawBand(context, text);
  drawBody(context, text);
  drawFooter(context, text, domain);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob === null ? reject(new Error("canvas produced no image")) : resolve(blob)), "image/png");
  });
}

// The band is the card's one chromatic surface: the iridescent field on obsidian, as in the hero,
// faded to black on the left so the white words stay at full contrast.
function drawBand(context: CanvasRenderingContext2D, text: ReceiptText): void {
  context.fillStyle = INK;
  context.fillRect(0, 0, WIDTH, BAND);
  const blobs: [number, number, number, string][] = [
    [960, 210, 320, "rgba(165, 45, 37, 0.95)"],
    [780, 250, 260, "rgba(255, 172, 46, 0.85)"],
    [1110, 90, 220, "rgba(160, 224, 171, 0.8)"],
  ];
  context.save();
  context.beginPath();
  context.rect(0, 0, WIDTH, BAND);
  context.clip();
  context.filter = "blur(36px)";
  for (const [x, y, radius, colour] of blobs) {
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, BAND);
  }
  context.filter = "none";
  const fade = context.createLinearGradient(0, 0, WIDTH, 0);
  fade.addColorStop(0.35, INK);
  fade.addColorStop(0.75, "rgba(0, 0, 0, 0)");
  context.fillStyle = fade;
  context.fillRect(0, 0, WIDTH, BAND);
  context.restore();

  context.fillStyle = PAPER;
  context.textBaseline = "alphabetic";
  context.font = `400 22px ${FONT}`;
  context.fillText(strings.cardKicker, LEFT, 84);
  context.font = `300 40px ${FONT}`;
  context.fillText(text.observed, LEFT, 146);
  context.font = `400 22px ${FONT}`;
  // A partial receipt carries its reason on the card too, never only on the page.
  const status = [text.statusLabel, ...text.partialShort, text.methodLabel].join(" · ");
  context.fillText(clip(context, status, RIGHT - LEFT - 72), LEFT, 188);
  drawMark(context, RIGHT - 44, 56);
}

// drawMark draws the Vellum mark (brand/vellum-mark.svg at 0.8 scale): the ghost pill and its "v",
// in white on the band, 44 x 66 with its top-left corner at x, y.
function drawMark(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.save();
  context.strokeStyle = PAPER;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 2.4;
  context.beginPath();
  context.roundRect(x, y, 44, 66, 22);
  context.stroke();
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x + 10.8, y + 22);
  context.lineTo(x + 22, y + 47.6);
  context.lineTo(x + 33.2, y + 22);
  context.stroke();
  context.restore();
}

function drawBody(context: CanvasRenderingContext2D, text: ReceiptText): void {
  const y = BAND + 64;
  context.fillStyle = FELT;
  context.font = `400 24px ${FONT}`;
  context.fillText(text.headlineLabel, LEFT, y);

  context.fillStyle = INK;
  context.font = `400 112px ${FONT}`;
  context.fillText(text.headline, LEFT - 4, y + 104);

  const rows: [string, string][] = [
    [strings.filledNotional, text.filledNotional],
    [strings.cardFeeRate, text.feeRate],
    [strings.cardTakerShare, text.takerShare],
  ];
  let rowY = y + 172;
  for (const [label, value] of rows) {
    context.fillStyle = INK;
    context.fillRect(LEFT, rowY - 36, RIGHT - LEFT, 1);
    context.font = `400 28px ${FONT}`;
    context.textAlign = "left";
    context.fillText(label, LEFT, rowY);
    context.textAlign = "right";
    context.fillText(value, RIGHT, rowY);
    rowY += 56;
  }
  context.textAlign = "left";
  context.fillRect(LEFT, rowY - 36, RIGHT - LEFT, 1);
}

function drawFooter(context: CanvasRenderingContext2D, text: ReceiptText, domain: string): void {
  context.fillStyle = FELT;
  context.font = `400 20px ${FONT}`;
  context.fillText(`${shortAddress(text.address)} · ${domain}`, LEFT, HEIGHT - 44);
  context.textAlign = "right";
  context.fillText(strings.cardFootnote, RIGHT, HEIGHT - 44);
  context.textAlign = "left";
}

// clip shortens a line with an ellipsis so it fits the width.
function clip(context: CanvasRenderingContext2D, line: string, width: number): string {
  if (context.measureText(line).width <= width) return line;
  let shortened = line;
  while (shortened.length > 1 && context.measureText(`${shortened}…`).width > width) {
    shortened = shortened.slice(0, -1);
  }
  return `${shortened}…`;
}
