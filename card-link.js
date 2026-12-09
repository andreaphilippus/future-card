// The card data in the QR code of the take-away: the fragment after the "#" of the address of the phone page
// (phone/). The kiosk page encodes it; the phone page, which hosts a copy of this file, decodes it. Both run the
// same code, and kiosk/cardlink.py checks it again on the kiosk before it becomes a QR code.
//
// The fragment is base64url of the UTF-8 of a JSON array: [1, type, nickname, promise, avatar, colour, date], and
// the card number as an eighth item when the card has one. Never a photo, and no name other than the nickname.
// A browser does not send a fragment to the server.

export const VERSION = 1;
// The most characters of the nickname and of the promise that the kiosk can be set to (card.nickname_max and
// card.promise_max in config.toml): a static page cannot read that file, so it takes the largest.
export const NICKNAME_MAX = 11;
export const PROMISE_MAX = 30;
export const COLOURS = ["navy", "green", "violet", "brick", "sky", "ochre"];
export const AVATARS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
// The most characters of a fragment: the longest card takes 244, and no photo fits.
export const FRAGMENT_MAX = 400;
const DATE = /^\d{4}\.\d{2}\.\d{2}$/;
// The alphabet of a card number (ALPHABET in kiosk/takeaway.py).
const NUMBER = /^[2-9A-HJKMNP-Z]{6}$/;
// What the keyboard of the kiosk can type (TYPED in kiosk/wall.py): digits, Latin letters, Hangul syllables and letters,
// the space and four marks. Nothing else passes, so no look-alike letter, emoji, combining mark, control or "/" and ":".
// A dot passes: "x.com" is a text here, and the filter on the kiosk (kiosk/textfilter.py) is what stops an address.
const TYPED = /^[0-9A-Za-z가-힣ㄱ-ㅣ .,!?]+$/u;

// A day that exists, written YYYY.MM.DD.
function realDate(date) {
  if (typeof date !== "string" || !DATE.test(date)) { return false; }
  const [year, month, day] = date.split(".").map(Number);
  const made = new Date(Date.UTC(year, month - 1, day));
  return made.getUTCFullYear() === year && made.getUTCMonth() === month - 1 && made.getUTCDate() === day && year > 0;
}

export class CardLinkError extends Error {}

const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

// The fragment of a card { type, nickname, promise, avatar, colour, date, number }; number is null or missing for
// a card without one. It does not check the fields: decodeFragment does.
export function encodeFragment({ type, nickname, promise, avatar, colour, date, number = null }) {
  const items = [VERSION, type, nickname, promise, avatar, colour, date, ...(number === null ? [] : [number])];
  return toBase64Url(new TextEncoder().encode(JSON.stringify(items)));
}

function text(value, most) {
  if (typeof value !== "string" || value === "" || value !== value.trim() || [...value].length > most || !TYPED.test(value)) {
    throw new CardLinkError("a text of the card is empty, too long or holds a character that the keyboard has not");
  }
  return value;
}

// The card in the fragment, as { type, nickname, promise, avatar, colour, date, number } (number null without
// one). types is the list of the type ids that the page knows. Throws CardLinkError for anything else: bad base64,
// bad UTF-8 or JSON, another version, an unknown type, avatar or colour, a text that is too long.
export function decodeFragment(fragment, types) {
  if (typeof fragment !== "string" || fragment.length === 0 || fragment.length > FRAGMENT_MAX || !/^[A-Za-z0-9_-]+$/.test(fragment) || fragment.length % 4 === 1) {
    throw new CardLinkError("the fragment is no base64url text of the right size");
  }
  let items, json;
  try {
    const binary = atob(fragment.replaceAll("-", "+").replaceAll("_", "/"));
    json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    items = JSON.parse(json);
  } catch {
    throw new CardLinkError("the fragment is no UTF-8 JSON");
  }
  // The version is the whole number 1: JSON.parse reads "1.0" as 1, so the text itself is looked at (as Python's json does).
  if (!Array.isArray(items) || ![7, 8].includes(items.length) || items[0] !== VERSION || !json.startsWith(`[${VERSION},`)) {
    throw new CardLinkError("the fragment has not the fields of this version");
  }
  const [, type, nickname, promise, avatar, colour, date, number = null] = items;
  if (!types.includes(type) || !AVATARS.includes(avatar) || !COLOURS.includes(colour) || !realDate(date)
    || (number !== null && !(typeof number === "string" && NUMBER.test(number)))) {
    throw new CardLinkError("a field of the card is none of the allowed ones");
  }
  return { type, nickname: text(nickname, NICKNAME_MAX), promise: text(promise, PROMISE_MAX), avatar, colour, date, number };
}
