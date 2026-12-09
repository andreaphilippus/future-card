// The text layout of the card as pure functions: line breaking by measured width and the choice of a font
// size. The caller passes the measuring function, so a test can use a ruler in place of a canvas.

// The font size goes down in steps of this many px until the text fits.
const SHRINK_STEP = 2;

// Breaks the text into lines no wider than maxWidth; measure(text) gives a width in px. A line breaks at a
// space, as Korean text does with word-break: keep-all. Only a word wider than a whole line is cut inside.
export function wrap(text, maxWidth, measure) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ").filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= maxWidth) { line = joined; continue; }
    if (measure(word) <= maxWidth) { lines.push(line); line = word; continue; }
    line = line ? `${line} ` : "";
    for (const character of word) {
      if (line && measure(line + character) > maxWidth) { lines.push(line.trimEnd()); line = ""; }
      line += character;
    }
  }
  return line ? [...lines, line] : lines;
}

// The largest font size from maxSize down to minSize at which the text takes at most maxLines lines of
// maxWidth; measure(text, size) gives a width in px. Returns { size, lines }. A text that does not fit even
// at minSize comes back at minSize with more than maxLines lines.
export function fit(text, { maxSize, minSize, maxWidth, maxLines }, measure) {
  for (let size = maxSize; ; size -= SHRINK_STEP) {
    const lines = wrap(text, maxWidth, (part) => measure(part, size));
    if (lines.length <= maxLines || size - SHRINK_STEP < minSize) { return { size, lines }; }
  }
}

// ---- The two frames of the card -------------------------------------------------------------------
// Both frames carry the same data. The portrait card (1080x1944) is the card of the wall and of the phone; the
// wide card (1944x1080) is the card of the kiosk screens. A frame holds the places of everything that is drawn,
// in px of its card: the column of the texts, the photo window, the symbol and the name of the type, the name
// plate, the top of the promise and the footer.
const MARGIN = 72;
const PORTRAIT_COLUMN = { x: MARGIN, width: 1080 - 2 * MARGIN };
// The photo window keeps the proportions 4:5 in both frames, so one portrait fits both.
const WIDE_PHOTO = { x: MARGIN, y: MARGIN, width: 748, height: 935, radius: 12 };
const WIDE_COLUMN_X = WIDE_PHOTO.x + WIDE_PHOTO.width + MARGIN;
const FOOTER_STYLE = { rule: 2, weight: 600, size: 36 };
const typeName = (y) => ({ y, weight: 400, size: 76 });
const english = (y) => ({ y, weight: 600, size: 34 });

export const FRAMES = {
  portrait: {
    width: 1080, height: 1944, column: PORTRAIT_COLUMN,
    symbol: { x: MARGIN, y: 80, size: 104 }, typeName: typeName(111), english: english(174),
    photo: { x: MARGIN, y: 224, width: PORTRAIT_COLUMN.width, height: 1170, radius: 12 },
    plate: { x: MARGIN, y: 1326, height: 136, padding: 40 }, promiseY: 1500,
    footer: { ...FOOTER_STYLE, y: 1836, textY: 1864 },
  },
  wide: {
    width: 1944, height: 1080, column: { x: WIDE_COLUMN_X, width: 1944 - MARGIN - WIDE_COLUMN_X },
    symbol: { x: WIDE_COLUMN_X, y: MARGIN, size: 104 }, typeName: typeName(MARGIN + 31), english: english(MARGIN + 94),
    photo: WIDE_PHOTO,
    plate: { x: WIDE_COLUMN_X, y: 350, height: 136, padding: 40 }, promiseY: 570,
    footer: { ...FOOTER_STYLE, y: 930, textY: 976 },
  },
};

// The tail line under the promise and the type message under the tail line.
export const TAIL = { gap: 16, height: 28, stroke: 8, rise: 24 };
export const MESSAGE_GAP = 20;

// The text areas of a frame. A text is set at maxSize and shrinks towards minSize while it is too long for its
// lines; 36 px is the smallest text the card carries. leading is the line height as a share of the font size.
export function areasOf({ column, plate }) {
  return {
    nickname: { weight: 800, maxSize: 84, minSize: 36, maxWidth: column.width - 2 * plate.padding, maxLines: 1 },
    promise: { weight: 700, maxSize: 56, minSize: 36, maxWidth: column.width, maxLines: 2, leading: 76 / 56 },
    message: { weight: 500, maxSize: 36, minSize: 36, maxWidth: column.width, maxLines: 2, leading: 50 / 36 },
  };
}

// Where each text of the card goes, for the frame. texts is { nickname, promise, message }, the first two empty
// while the guest has not written them; measure(text, size, area) gives a width in px. Returns the plate (null
// without a nickname) with its size, line and width; the promise with its size, lines, top, bottom and widest
// line, and the tail line under it (both null without a promise); and the message. Without a promise the message
// stands where it stands under a promise of one line. The message ends above the footer when "room" is not
// negative: room is the px between the message and the rule of the footer.
export function place(frame, texts, measure) {
  const areas = areasOf(frame);
  const fitIn = (area, text) => fit(text, area, (part, size) => measure(part, size, area));
  const lineHeight = (area, size) => (area.leading ?? 1) * size;
  const set = (area, text, top) => {
    const { size, lines } = fitIn(area, text);
    const shown = lines.slice(0, area.maxLines);
    const width = Math.max(0, ...shown.map((line) => measure(line, size, area)));
    return { size, lines: shown, top, bottom: top + lineHeight(area, size) * shown.length, width, leading: lineHeight(area, size) };
  };
  const plate = texts.nickname ? set(areas.nickname, texts.nickname, frame.plate.y) : null;
  let promiseBottom = frame.promiseY + lineHeight(areas.promise, areas.promise.maxSize);
  const promise = texts.promise ? set(areas.promise, texts.promise, frame.promiseY) : null;
  if (promise) { promiseBottom = promise.bottom; }
  const tail = promise ? { top: promise.bottom + TAIL.gap, width: promise.width } : null;
  const message = set(areas.message, texts.message, promiseBottom + TAIL.gap + TAIL.height + MESSAGE_GAP);
  return { plate, promise, tail, message, room: frame.footer.y - message.bottom };
}
