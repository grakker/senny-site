// The home page: fifty days of stones, a passage in two versions, one guess.
// Without this file the page still says everything, it just doesn't move.

const $ = (id) => document.getElementById(id);
document.documentElement.classList.add('ready');

// The slider. 1 to 24 are days, 25 is a week off, and 26 to 51 are days 25 to 50.
const LAST = 51, WEEK_OFF = 25;
const NOTES = [
  [1, 'One stone. It has to start somewhere.'],
  [5, 'That’s a floor.'],
  [10, 'And a second step. Fancy.'],
  [15, 'Your first pillar.'],
  [20, 'Two. Now it looks deliberate.'],
  [WEEK_OFF, 'Then life happened for a week. Nothing falls. The lamp stays lit.'],
  [26, 'Your first stone back, and the sun’s up.'],
  [31, 'Four pillars.'],
  [36, 'A beam, to keep them talking to each other.'],
  [41, 'A roof. In time for the rain.'],
  [46, 'Walls, for hanging things on.'],
  [LAST, 'Senny moves in.'],
];
const name = (at) => at === WEEK_OFF ? 'week-off' : `day-${at < WEEK_OFF ? at : at - 1}`;
const slider = $('days'), canvas = $('scene'), still = document.querySelector('.scene img');
const pictures = [];

function load() {
  if (pictures.length) return;
  for (let at = 1; at <= LAST; at += 1) {
    pictures[at] = new Image();
    pictures[at].src = `home/${name(at)}.webp`;
    pictures[at].addEventListener('load', () => { if (+slider.value === at) show(at); });
  }
}

function show(at) {
  const picture = pictures[at];
  $('day').textContent = at === WEEK_OFF ? 'A week off' : `Day ${at < WEEK_OFF ? at : at - 1}`;
  $('note').textContent = NOTES.findLast(([from]) => from <= at)[1];
  slider.setAttribute('aria-valuetext', `${$('day').textContent}. ${$('note').textContent}`);
  if (!picture?.complete || !picture.naturalWidth) return;
  const paint = canvas.getContext('2d');
  paint.clearRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
  canvas.hidden = false;
  still.hidden = true;
}

// It goes up once by itself, and stops the moment somebody takes hold of it.
let touched = false;
for (const event of ['pointerdown', 'keydown', 'input']) slider.addEventListener(event, () => { touched = true; });
slider.addEventListener('input', () => { load(); show(+slider.value); });

async function play() {
  await Promise.all(pictures.slice(1).map((picture) => picture.decode().catch(() => {})));
  for (let at = 1; at <= LAST && !touched; at += 1) {
    slider.value = at;
    show(at);
    await new Promise((next) => { setTimeout(next, at === WEEK_OFF ? 2600 : at === WEEK_OFF + 1 ? 1200 : 130); });
  }
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
new IntersectionObserver(([seen], watch) => {
  if (seen.isIntersecting) { watch.disconnect(); load(); }
}, { rootMargin: '600px' }).observe(slider);
if (!calm) {
  new IntersectionObserver(([seen], watch) => {
    if (seen.isIntersecting) { watch.disconnect(); load(); play(); }
  }, { threshold: 1 }).observe(slider);
}

// Plain English, or the book's own words.
for (const button of document.querySelectorAll('.versions button')) {
  button.addEventListener('click', () => {
    for (const other of document.querySelectorAll('.versions button')) {
      other.setAttribute('aria-pressed', other === button);
      $(other.dataset.shows).hidden = other !== button;
    }
    $('label').textContent = button.dataset.shows === 'plain' ? 'Retold by Senny, not word for word' : 'Word for word from the book';
  });
}

// The guess. The answer is the one on the quote's own page.
function element(tag, className, ...inside) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...inside);
  return node;
}
$('choices').addEventListener('click', (event) => {
  const choice = event.target.closest('a');
  if (!choice) return;
  event.preventDefault();
  const face = element('img');
  Object.assign(face, { src: 'senny.png', alt: 'Senny', width: 48, height: 48 });
  const more = element('a', '', 'The whole story');
  more.href = choice.getAttribute('href');
  $('choices').hidden = true;
  $('verdict').replaceChildren(
    element('p', 'no', 'No.'),
    element('p', 'answer', 'Aristotle didn’t say “We are what we repeatedly do.” Will Durant wrote it in The Story of Philosophy, in 1926, to sum Aristotle up. ', more, '.'),
    element('div', 'bubble', face, element('p', '', 'Will Durant explained Aristotle so well that everybody thanked Aristotle.')),
  );
});
