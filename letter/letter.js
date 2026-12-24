// A letter to a friend, as it travels in a link.
//
// Everything is after the "#", which a browser keeps to itself: this website
// is never told what a letter says, or that there was one.
//
// The app reads and writes the same letters (Senny/Models/FriendLetter.swift).
// tools/letter_vectors.json holds the two together, and tools/site_test.mjs
// runs it here.

export const NOTE_LIMIT = 280;
export const NAME_LIMIT = 40;
/** The hour a letter opens, by the reader's own clock. */
const HOUR = 7;

/** Null for anything that is not a letter. */
export function decode(payload) {
  if (typeof payload !== 'string' || payload.length > 4000 || !/^[\w-]+$/.test(payload)) return null;
  let wire;
  try {
    const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    wire = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  const { v, k, i, f = null, n = null, o = null } = wire ?? {};
  const kind = { r: 'reading', q: 'quote' }[k];
  if (v !== 1 || !kind) return null;
  if (typeof i !== 'string' || !/^[a-z0-9-]{1,80}$/.test(i)) return null;
  if (o !== null && !(typeof o === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o))) return null;
  if ([f, n].some((text) => text !== null && typeof text !== 'string')) return null;
  return letter({ kind, id: i, from: f ?? '', note: n ?? '', opens: o });
}

/** opens: "2026-12-24", or null to open at once. */
export function letter({ kind, id, from, note, opens }) {
  return {
    kind,
    id,
    from: tidy(from.replaceAll('\n', ' '), NAME_LIMIT),
    note: tidy(note, NOTE_LIMIT),
    opens,
  };
}

export function encode({ kind, id, from, note, opens }) {
  const json = JSON.stringify({
    f: from || undefined,
    i: id,
    k: kind[0],
    n: note || undefined,
    o: opens ?? undefined,
    v: 1,
  });
  const binary = Array.from(new TextEncoder().encode(json), (b) => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/** Ordinary text only: no control characters, and none of the ones that turn
 *  a line back to front. */
function tidy(text, limit) {
  const clean = text.replace(/[^\P{Cc}\n]|[\u202A-\u202E\u2066-\u2069]/gu, '').trim();
  return characters(clean).slice(0, limit).join('');
}

/** What a reader would count as one character: an emoji family is one. */
export function characters(text) {
  if (!globalThis.Intl?.Segmenter) return Array.from(text);
  return Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);
}

/** Seven o'clock, at least six hours off, so a letter sealed at 1 a.m. still
 *  opens that same morning. */
export function nextMorning(now = new Date()) {
  const earliest = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const morning = new Date(earliest.getFullYear(), earliest.getMonth(), earliest.getDate(), HOUR);
  if (morning <= earliest) morning.setDate(morning.getDate() + 1);
  const pad = (number) => String(number).padStart(2, '0');
  return `${morning.getFullYear()}-${pad(morning.getMonth() + 1)}-${pad(morning.getDate())}`;
}

export function opensAt({ opens }) {
  if (!opens) return null;
  const [year, month, day] = opens.split('-').map(Number);
  return new Date(year, month - 1, day, HOUR);
}

export function isSealed(letter, now = new Date()) {
  const date = opensAt(letter);
  return date !== null && now < date;
}

/** "tomorrow at 7:00 AM" */
export function openingText(letter, now = new Date()) {
  const date = opensAt(letter);
  if (!date) return null;
  const midnight = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((midnight(date) - midnight(now)) / 86_400_000);
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return `today at ${time}`;
  if (days === 1) return `tomorrow at ${time}`;
  const day = days > 1 && days < 7
    ? date.toLocaleDateString([], { weekday: 'long' })
    : date.toLocaleDateString([], { day: 'numeric', month: 'long' });
  return `${day} at ${time}`;
}

/** One event at the minute it opens, with the way back to the letter in it. */
export function calendarFile(letter, url, now = new Date()) {
  const escaped = (text) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const title = `The letter from ${letter.from || 'a friend'} can be opened`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Senny//Letters//EN',
    'BEGIN:VEVENT',
    `UID:${now.getTime()}@senny`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${letter.opens.replaceAll('-', '')}T${String(HOUR).padStart(2, '0')}0000`,
    'DURATION:PT5M',
    `SUMMARY:${escaped(title)}`,
    `DESCRIPTION:${escaped(`Open it here: ${url}`)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    `DESCRIPTION:${escaped(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(folded).join('\r\n') + '\r\n';
}

/** Calendar lines may be 75 bytes long and no longer. */
function folded(line) {
  const lines = [''];
  let size = 0;
  for (const character of line) {
    const bytes = new TextEncoder().encode(character).length;
    if (size + bytes > 73) {
      lines.push(' ');
      size = 1;
    }
    lines[lines.length - 1] += character;
    size += bytes;
  }
  return lines.join('\r\n');
}
