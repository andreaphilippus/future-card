// The phone page: reads the card from the fragment of its address (the part after the "#", which a browser never
// sends to a server), checks it, and draws it with the card renderer of the kiosk (card.js, a copy of web/card.js).
// Text reaches the page only through canvas fillText and textContent. Every request goes to a file of this folder.
import { drawCard } from "./card.js";
import { decodeFragment } from "./card-link.js";

const el = (id) => document.getElementById(id);
// Safari before 17.4 has no CanvasRenderingContext2D.reset(), which card.js calls; resizing the canvas does the same.
if (!CanvasRenderingContext2D.prototype.reset) {
  CanvasRenderingContext2D.prototype.reset = function reset() { this.canvas.width = this.canvas.width; };
}

async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// The bundled fonts must be loaded before the card is drawn.
function loadFonts() {
  const tokens = getComputedStyle(document.documentElement);
  return Promise.all(["--font-display", "--font-text"].map((name) => document.fonts.load(`1em ${tokens.getPropertyValue(name)}`)));
}

// Draws the card of the fragment on the canvas. Throws when the fragment or a file is bad: nothing is shown then.
async function draw(canvas) {
  const data = await (await fetch("card-data.json")).json();
  const card = decodeFragment(location.hash.slice(1), Object.keys(data.types));
  // Only after the check: the type and the character name the two files that are loaded.
  const [symbol, portrait] = await Promise.all([
    loadImage(`assets/symbols/${card.type}.svg`), loadImage(`assets/avatars/avatar-${card.avatar}.svg#${card.colour}`), loadFonts(),
  ]);
  drawCard(canvas, { ...card, type: { id: card.type, ...data.types[card.type] }, symbol, portrait, museum: data.museum });
  return card;
}

// The card as a picture that can be saved: the picture of the page, which a long press saves, and the link.
function offerPicture(canvas, nickname) {
  canvas.toBlob((blob) => {
    if (blob === null) { return; }
    const url = URL.createObjectURL(blob);
    el("picture").src = url;
    el("picture").alt = `${nickname}의 미래 명함`;
    el("picture").hidden = false;
    el("save").href = url;
    el("save").hidden = false;
  }, "image/png");
}

async function main() {
  try {
    const canvas = el("canvas");
    const card = await draw(canvas);
    el("nickname").textContent = card.nickname;
    el("loading").hidden = true;
    el("card").hidden = false;
    offerPicture(canvas, card.nickname);
  } catch {
    el("loading").hidden = true;
    el("card").hidden = true;
    el("error").hidden = false;
  }
}

main();
