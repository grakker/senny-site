// What the letter page shows. The letter's own rules are in letter.js.
import * as letters from './letter.js';

const $ = (id) => document.getElementById(id);
/** There is one, and it moves to whichever desk is on show. */
const envelope = document.querySelector('.envelope');

/** Shows one section of the page and hides the rest. */
function show(id) {
  for (const section of document.querySelectorAll('main > section')) section.hidden = section.id !== id;
  scrollTo(0, 0);
}

/** Everything that came with a letter goes in as text, never as HTML. */
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

let quotes;
const allQuotes = () => (quotes ??= json('quotes.json'));

// Reading a letter

function read(letter, payload) {
  const inApp = `senny://letter#${payload}`;
  offerApp(inApp);
  document.title = letter.from ? `A letter from ${letter.from}` : 'A letter for you';
  $('closed-title').textContent = document.title;

  const refresh = () => {
    const sealed = letters.isSealed(letter);
    $('closed-when').hidden = !sealed;
    $('waiting').hidden = !sealed;
    $('break').hidden = sealed;
    $('closed-line').textContent = sealed
      ? 'Sealed until morning. I held it up to the lamp and learned nothing.'
      : 'A letter, from a person, on purpose. Seneca would be jealous. His came by boat.';
    if (sealed) $('closed-when').textContent = `Opens ${letters.openingText(letter)}`;
    return sealed;
  };
  if (refresh()) {
    const file = new Blob([letters.calendarFile(letter, location.href)], { type: 'text/calendar' });
    $('remind').href = URL.createObjectURL(file);
    const clock = setInterval(() => refresh() || clearInterval(clock), 10_000);
  }

  $('break').addEventListener('click', async () => {
    envelope.classList.add('is-open');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    await Promise.all([unfold(letter), new Promise((done) => setTimeout(done, still ? 0 : 550))]);
    show('open');
  }, { once: true });

  show('closed');
}

/** The app opens the same letter. The banner is iOS's own, and hands the app
 *  this address when somebody taps Open. */
function offerApp(address) {
  document.querySelector('meta[name="apple-itunes-app"]').content += `, app-argument=${address}`;

  const isApple = /iPhone|iPad/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  for (const line of document.querySelectorAll('.in-app')) line.hidden = !isApple;
  for (const link of document.querySelectorAll('[data-open-in-app]')) link.href = address;
}

async function unfold(letter) {
  $('note').hidden = !letter.note;
  $('note-text').textContent = letter.note;
  $('note-from').textContent = letter.from || 'A friend';
  $('enclosed').textContent = letter.note ? 'Enclosed' : `${letter.from || 'A friend'} sent you this`;
  let pages;
  try {
    pages = letter.kind === 'quote'
      ? quotePage((await allQuotes()).find(({ id }) => id === letter.id))
      : readingPage(await json(`readings/${letter.id}.json`));
  } catch {
    pages = [element('p', 'by', 'I can’t find the page they folded in. Try again in a minute, or ask them what it was.')];
  }
  $('passage').replaceChildren(...pages);
}

function quotePage({ text, by, take }) {
  const pages = [element('blockquote', '', `“${text}”`), element('p', 'by', by)];
  if (take) pages.push(bubble(take));
  return pages;
}

function readingPage({ title, by, plain, original, question }) {
  const label = element('p', 'by', 'Retold by Senny, not word for word');
  const text = element('p', 'text');
  const versions = element('div', 'versions');
  const choose = (isPlain) => {
    text.textContent = isPlain ? plain : original;
    label.hidden = !isPlain;
    [...versions.children].forEach((button, index) => button.setAttribute('aria-pressed', (index === 0) === isPlain));
  };
  for (const [name, isPlain] of [['Plain English', true], ['Original', false]]) {
    const button = element('button', '', name);
    button.type = 'button';
    button.addEventListener('click', () => choose(isPlain));
    versions.append(button);
  }
  versions.hidden = !plain;
  choose(Boolean(plain));
  return [element('h2', '', title), element('p', 'by', by), versions, label, text, bubble(question)];
}

function bubble(line) {
  const box = element('div', 'bubble');
  const face = element('img');
  Object.assign(face, { src: '../senny.png', alt: 'Senny', width: 48, height: 48 });
  box.append(face, element('p', '', line));
  return box;
}

// Writing one

let enclosure;

async function write() {
  document.title = 'Write a letter';
  show('write');
  if (enclosure) return;
  // The quote checker sends people here with a line already picked.
  const picked = new URLSearchParams(location.search).get('line');
  const line = picked && (await allQuotes()).find(({ id }) => id === picked);
  if (line) enclose(line);
  else await swap();
}

function enclose(quote) {
  enclosure = quote;
  $('line').textContent = `“${enclosure.text}”`;
  $('line-by').textContent = enclosure.by;
}

async function swap() {
  // Anything short will do. This is somebody turning pages.
  const others = (await allQuotes()).filter(({ id, text }) => text.length <= 160 && id !== enclosure?.id);
  enclose(others[Math.floor(Math.random() * others.length)]);
}

function countLeft() {
  const left = letters.NOTE_LIMIT - letters.characters($('text').value).length;
  $('left').hidden = left >= 60;
  $('left').textContent = left >= 0
    ? `${left} left. Letters used to be charged by the page.`
    : `${-left} over. The end will be cut off.`;
}

function seal(event) {
  event.preventDefault();
  if (!enclosure) return;
  const letter = letters.letter({
    kind: 'quote',
    id: enclosure.id,
    from: $('name').value,
    note: $('text').value,
    opens: $('form').elements.opens.value === 'now' ? null : letters.nextMorning(),
  });
  const url = `${location.origin}${location.pathname}#${letters.encode(letter)}`;
  const when = letters.openingText(letter);
  $('sealed-line').textContent = when
    ? `It opens ${when}, wherever they are. All it needs now is sending.`
    : 'It opens as soon as they tap it. All it needs now is sending.';
  $('send').textContent = navigator.share ? 'Send it' : 'Copy the link';
  $('send').onclick = () => send(url, letter);

  envelope.classList.add('is-open');
  $('desk').append(envelope);
  show('sealed');
  envelope.getBoundingClientRect(); // Drawn open first, so the flap is seen to close.
  envelope.classList.remove('is-open');
}

async function send(url, letter) {
  const text = letter.opens ? 'I wrote you a letter. It opens in the morning.' : 'I wrote you a letter.';
  if (navigator.share) {
    // Closing the share sheet is not an error worth a word.
    await navigator.share({ title: 'A letter for you', text, url }).catch(() => {});
  } else {
    await navigator.clipboard.writeText(url);
    $('send').textContent = 'Copied. Paste it to your friend.';
  }
}

for (const button of document.querySelectorAll('[data-write]')) button.addEventListener('click', write);
$('swap').addEventListener('click', swap);
$('text').addEventListener('input', countLeft);
$('form').addEventListener('submit', seal);
$('change').addEventListener('click', () => show('write'));
$('morning').textContent = letters.openingText({ opens: letters.nextMorning() }).startsWith('today')
  ? 'This morning' : 'Tomorrow morning';

function start() {
  const payload = location.hash.slice(1);
  if (!payload) return write();
  const letter = letters.decode(payload);
  return letter ? read(letter, payload) : show('lost');
}

// Another letter pasted over this one is a new page.
addEventListener('hashchange', () => location.reload());
start();
