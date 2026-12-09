// The card renderer: draws the profile card on a canvas after section 9 of docs/design/design-system.md, in one of
// the two frames of card-layout.js: "portrait" (1080x1944, the card of the wall and of the phone) or "wide"
// (1944x1080, the card of the kiosk screens). Both are drawn from the same data, so what the guest sees is what
// is produced. The places, line breaks and font sizes come from card-layout.js; the colours and the font
// families come from tokens.css through the canvas element, which takes its card colour from data-theme.
import { FRAMES, TAIL, areasOf, fit, place } from "./card-layout.js";

export const CARD_WIDTH = FRAMES.portrait.width;
export const CARD_HEIGHT = FRAMES.portrait.height;
// A finished card carries its number before the date.
const NUMBER_SEPARATOR = " · ";
// The text areas of the portrait card.
export const AREAS = areasOf(FRAMES.portrait);

const token = (canvas, name) => getComputedStyle(canvas).getPropertyValue(name).trim();

// The font size and the lines of a text in its area, measured with the canvas's own font.
export function fitted(ctx, area, text) {
  return fit(text, area, measurer(ctx)(area));
}

// A function that measures a part of a text at a size in the font of the area, in px.
const measurer = (ctx) => (area) => (part, size) => {
  ctx.font = `${area.weight} ${size}px ${token(ctx.canvas, "--font-text")}`;
  return ctx.measureText(part).width;
};

// Where the texts of the card go on the canvas in the frame, measured with the canvas's own font (see place).
export function placeOn(canvas, frameName, texts) {
  const measure = measurer(canvas.getContext("2d"));
  return place(FRAMES[frameName], texts, (part, size, area) => measure(area)(part, size));
}

// Writes one line; y is the middle of the line.
function write(pen, text, x, y, { weight, size, family = pen.family, colour = pen.text, align = "left" }) {
  const { ctx } = pen;
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

// The symbol file is drawn in black. It goes on the empty canvas first and takes the card's text colour there
// ("source-in" colours only what is already drawn); the card colour is then laid behind it.
function drawField({ ctx, field, text, frame }, symbol) {
  ctx.drawImage(symbol, frame.symbol.x, frame.symbol.y, frame.symbol.size, frame.symbol.size);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = text;
  ctx.fillRect(0, 0, frame.width, frame.height);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, frame.width, frame.height);
  ctx.globalCompositeOperation = "source-over";
}

function drawPhoto({ ctx, ground, frame: { photo } }, portrait) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(photo.x, photo.y, photo.width, photo.height, photo.radius);
  ctx.clip();
  ctx.fillStyle = ground;
  ctx.fillRect(photo.x, photo.y, photo.width, photo.height);
  if (portrait) { ctx.drawImage(portrait, photo.x, photo.y, photo.width, photo.height); }
  ctx.restore();
}

// The name plate is white with ink text in every card colour, and as wide as the name.
function drawPlate(pen, { size, lines, width }) {
  const { plate } = pen.frame;
  pen.ctx.fillStyle = pen.panel;
  pen.ctx.fillRect(plate.x, plate.y, width + 2 * plate.padding, plate.height);
  write(pen, lines[0], plate.x + plate.padding, plate.y + plate.height / 2, { weight: areasOf(pen.frame).nickname.weight, size, colour: pen.ink });
}

// Writes the lines of a placed text of the area downwards from its top.
function writeLines(pen, area, { size, lines, top, leading }) {
  lines.forEach((line, i) => write(pen, line, pen.frame.column.x, top + leading * (i + 0.5), { weight: area.weight, size }));
}

// The tail line under the promise: a rule as wide as the promise, with a stroke that rises from its left end.
function drawTail({ ctx, text, frame }, { top, width }) {
  const [left, inset] = [frame.column.x, TAIL.stroke / 2];
  ctx.beginPath();
  ctx.moveTo(left + inset + TAIL.rise, top + inset);
  ctx.lineTo(left + inset, top + TAIL.height - inset);
  ctx.lineTo(left + width - inset, top + TAIL.height - inset);
  ctx.lineWidth = TAIL.stroke;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = text;
  ctx.stroke();
}

// The room between the museum name at the left of the footer and the text at its right, in px. Less than nothing
// means that the two overlap.
export function footerRoom(ctx, museum, right, frame = FRAMES.portrait) {
  ctx.font = `${frame.footer.weight} ${frame.footer.size}px ${token(ctx.canvas, "--font-text")}`;
  return frame.column.width - ctx.measureText(museum).width - ctx.measureText(right).width;
}

function drawFooter(pen, museum, date, number) {
  const { column, footer } = pen.frame;
  pen.ctx.fillStyle = pen.text;
  pen.ctx.fillRect(column.x, footer.y, column.width, footer.rule);
  write(pen, museum, column.x, footer.textY, footer);
  write(pen, number ? number + NUMBER_SEPARATOR + date : date, column.x + column.width, footer.textY, { ...footer, align: "right" });
}

// Draws the card in the frame ("portrait" unless said). card is { type, nickname, promise, colour, portrait, symbol,
// museum, date, number }: type is the type object of the result; nickname and promise are texts, empty while the
// guest has not written them; portrait is the guest's photo or the chosen character, in the proportions of the
// photo window, and null until there is one; portrait and symbol are loaded images; number is the card number, or
// null while the card has none. The canvas takes the size of the frame. The bundled fonts must be loaded before
// the first call.
export function drawCard(canvas, card, frameName = "portrait") {
  const frame = FRAMES[frameName];
  if (canvas.width !== frame.width || canvas.height !== frame.height) { [canvas.width, canvas.height] = [frame.width, frame.height]; }
  canvas.dataset.theme = card.colour;
  const ctx = canvas.getContext("2d");
  const colour = (name) => token(canvas, name);
  const pen = { ctx, frame, field: colour("--theme"), text: colour("--on-theme"), ink: colour("--c-ink"), panel: colour("--c-panel"),
    ground: colour("--c-panel-2"), family: colour("--font-text") };
  const areas = areasOf(frame);
  const placed = placeOn(canvas, frameName, { nickname: card.nickname, promise: card.promise, message: card.type.message });
  ctx.reset();
  drawField(pen, card.symbol);
  const typeX = frame.symbol.x + frame.symbol.size + 24;
  write(pen, card.type.name, typeX, frame.typeName.y, { ...frame.typeName, family: colour("--font-display") });
  write(pen, card.type.english, typeX, frame.english.y, frame.english);
  drawPhoto(pen, card.portrait);
  if (placed.plate) { drawPlate(pen, placed.plate); }
  if (placed.promise) {
    writeLines(pen, areas.promise, placed.promise);
    drawTail(pen, placed.tail);
  }
  writeLines(pen, areas.message, placed.message);
  drawFooter(pen, card.museum, card.date, card.number);
}
