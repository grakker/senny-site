// The checker's page. What counts as the same line is decided in check.js.
import { look, open } from './check.js';

const $ = (id) => document.getElementById(id);

/** A pasted line goes back on the page as text, never as HTML. */
function element(tag, className, ...inside) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...inside);
  return node;
}

function link(href, text) {
  const node = element('a', '', text);
  node.href = href;
  return node;
}

function bubble(line) {
  const face = element('img');
  Object.assign(face, { src: '../senny.png', alt: 'Senny', width: 48, height: 48 });
  return element('div', 'bubble', face, element('p', '', line));
}

async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

/** Each book is fetched the first time somebody asks for it, and kept. */
const books = new Map();
function book(who) {
  if (!books.has(who)) {
    const opening = json(`books/${who}.json`).then(open);
    opening.catch(() => books.delete(who));
    books.set(who, opening);
  }
  return books.get(who);
}

let chased;
/** Has this one got a page already? Whoever's name is on it. */
async function alreadyChased(quote) {
  chased ??= open({ passages: (await json('sayings.json')).map((entry) => [entry, entry.saying]) });
  const { found, where } = look(quote, chased);
  return found === 'exact' || found === 'close' ? where : null;
}

const VERDICT = { no: 'No.', close: 'Not quite.', yes: 'Yes.' };

function cite(shelf, where) {
  const work = shelf.works.find(({ title }) => where.startsWith(title));
  const by = work?.by ? ` (trans. ${work.by})` : '';
  return element('p', 'by', link(work?.url, `${shelf.name}, ${where}${by}`));
}

function answer(quote, shelf, result) {
  const { found, where, text } = result;
  const line = text && element('blockquote', '', `“${text}”`);
  const titles = new Intl.ListFormat('en', { type: 'disjunction' }).format(shelf.works.map(({ title }) => title));
  switch (found) {
    case 'exact':
      return [element('p', 'verdict yes', 'Yes.'), bubble('Word for word. I was hoping for that.'), line, cite(shelf, where),
              copy(text, shelf, where)];
    case 'close':
      return [element('p', 'verdict close', 'Close.'),
              bubble('Not in those words, but look at this one. Translators disagree for a living.'), line, cite(shelf, where),
              copy(text, shelf, where)];
    default:
      return [element('p', 'verdict close', 'I can’t find it.'),
              element('p', '', `I looked in ${titles}, and it isn’t there. ${shelf.missing ? `${shelf.missing}. ` : ''}So that doesn’t prove it was never said.`),
              ...(line ? [element('p', '', 'This is the nearest line I have. If it’s the same thought, you’re probably holding a newer translation. If it isn’t, be a little suspicious.'),
                          line, cite(shelf, where)] : [])];
  }
}

function copy(text, shelf, where) {
  const button = element('button', 'quiet', 'Copy it with its source');
  button.type = 'button';
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(`“${text}” ${shelf.name}, ${where}`);
    button.textContent = 'Copied';
  });
  return button;
}

let asking = 0;
$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const quote = $('quote').value.trim();
  if (!quote) return;
  const mine = ++asking;
  const show = (...parts) => {
    if (mine !== asking) return;
    $('answer').replaceChildren(...parts);
    $('answer').hidden = false;
  };
  show(element('p', 'lead', 'Reading. Give me a second, there’s a lot of him.'));
  $('answer').scrollIntoView({ block: 'nearest' });
  try {
    const known = await alreadyChased(quote);
    if (known) {
      return show(element('p', `verdict ${known.verdict}`, VERDICT[known.verdict]),
                  bubble('I’ve been asked about this one before, so I went and found out.'),
                  element('p', '', link(`${known.slug}/`, `Did ${known.who} say “${known.saying}”`)));
    }
    const shelf = await book($('who').value);
    const result = look(quote, shelf);
    if (result.found === 'short') {
      return show(element('p', 'lead', 'Give me a few more words than that. Even Marcus Aurelius said “it is” quite often.'));
    }
    show(...answer(quote, shelf, result));
  } catch {
    show(element('p', 'lead', 'I couldn’t get the book off the shelf. Check your connection and ask me again.'));
  }
});
