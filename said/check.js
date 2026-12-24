// The rules of the quote checker: when is it the same line?
//
// It only ever reports what is in the books it was given. "I can't find it" is
// the strongest thing it says against a quote. Held by tools/site_test.mjs.

/** The translations are old. "Thy" and "your" are one word here. */
const TODAY = {
  thou: 'you', thee: 'you', ye: 'you', thy: 'your', thine: 'your', thyself: 'yourself',
  art: 'are', hast: 'have', hath: 'has', doth: 'does', dost: 'do', shalt: 'will', shall: 'will',
  wilt: 'will', wouldst: 'would', canst: 'can', whoso: 'whoever', whosoever: 'whoever',
  others: 'other', cannot: 'cant',
};

/** Spelling, capitals, accents and punctuation never decide anything. */
function plain(text) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’‘]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The words that carry a line, with their endings off: "fears" meets "fear". */
function words(text) {
  return plain(text).split(' ').map((word) => TODAY[word] ?? word)
    .map((word) => (word.length > 4 ? word.replace(/(?:ing|eth|est|ed|es|s|e|y|ies)$/, '') : word));
}

const sentences = (text) => text.match(/[^.!?;]+[.!?;]*["”']?\s*/g) ?? [text];

/** Reads a book once, so that every question after the first is quick. */
export function open(book) {
  const passages = book.passages.map(([where, text]) => ({ where, text }));
  let end = 0;
  for (const passage of passages) {
    passage.plain = plain(passage.text);
    passage.start = end;
    end += passage.plain.length + 1;
  }
  // One thought often runs over a full stop, so every sentence is also tried
  // with the one after it.
  const lines = [];
  passages.forEach((passage, index) => {
    const parts = sentences(passage.text);
    parts.forEach((part, at) => {
      lines.push({ index, text: part.trim() });
      if (parts[at + 1]) lines.push({ index, text: `${part}${parts[at + 1]}`.trim() });
    });
  });
  const seenIn = new Map();
  for (const line of lines) {
    // What a translator adds in brackets is a help to read and a hindrance to match.
    line.words = new Set(words(line.text.replace(/\([^)]*\)/g, ' ')));
    for (const word of line.words) seenIn.set(word, (seenIn.get(word) ?? 0) + 1);
  }
  // A rare word says far more about where a line is from than "the" does.
  const weight = (word) => Math.log(1 + lines.length / (1 + (seenIn.get(word) ?? 0)));
  for (const line of lines) line.weight = [...line.words].reduce((sum, word) => sum + weight(word), 0);
  return { ...book, passages, lines, weight, all: `${passages.map((passage) => passage.plain).join(' ')} ` };
}

/**
 * Looks for a line in an opened book.
 * found: 'exact' | 'close' | 'nowhere' | 'short', and the nearest real line.
 */
export function look(quote, book) {
  const asked = plain(quote);
  const wanted = new Set(words(quote));
  if (asked.split(' ').length < 4) return { found: 'short' };

  const at = ` ${book.all}`.indexOf(` ${asked} `);
  if (at >= 0) return { found: 'exact', ...around(book, at, at + asked.length) };

  const total = [...wanted].reduce((sum, word) => sum + book.weight(word), 0);
  let best = { score: 0 };
  for (const line of book.lines) {
    let shared = 0;
    for (const word of wanted) if (line.words.has(word)) shared += book.weight(word);
    // How much of the quote is there counts for more than how much else is.
    const score = (5 * shared) / (4 * total + line.weight);
    if (score > best.score) best = { score, line };
  }
  if (!best.line) return { found: 'nowhere' };
  const { where } = book.passages[best.line.index];
  return { found: best.score >= CLOSE ? 'close' : 'nowhere', score: best.score,
           ...(best.score >= WORTH_SHOWING && { where, text: best.line.text }) };
}

export const CLOSE = 0.6;
export const WORTH_SHOWING = 0.3;

/** The whole sentences an exact match sits in, and where they are. */
function around(book, from, to) {
  const index = book.passages.findLastIndex((passage) => passage.start <= from);
  const { where, text } = book.passages[index];
  const last = book.passages.findLastIndex((passage) => passage.start <= to);
  if (last > index) {
    return { where, text: book.passages.slice(index, last + 1).map((passage) => passage.text).join(' ') };
  }
  let reach = book.passages[index].start;
  const kept = [];
  for (const part of sentences(text)) {
    const next = reach + plain(part).length + 1;
    if (next > from && reach < to) kept.push(part);
    reach = next;
  }
  return { where, text: kept.join('').trim() };
}
