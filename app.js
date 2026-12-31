const SERVICES = { spotify: 'Spotify', youtube: 'YouTube', bandcamp: 'Bandcamp' };
const PEOPLE = ['Cody', 'John', 'Kyle', 'TJ'];
const $ = id => document.getElementById(id);
const wall = $('wall'), who = $('who'), view = $('view'), art = $('art'), side = $('side'), list = $('list');
const shade = view.querySelector('.shade');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Every album from every year, newest first.
const years = Object.keys(YEARS).filter(y => YEARS[y].length).sort((a, b) => b - a);
const albums = years.flatMap(y => [...YEARS[y]].reverse().map(a => ({ ...a, id: `${y}-${a.week}`, year: y })));
const byId = new Map(albums.map(a => [a.id, a]));

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const covers = (a, lazy = '') => a.discs.map((d, i) => d.cover
  ? `<img src="${esc(d.cover)}" alt=""${lazy}${i ? ' class="half"' : ''}>`
  : `<span class="nocover">${esc(a.title)}</span>`).join('');
const bigCover = u => u.replace(/_2\.jpg$/, '_10.jpg').replace('400x400', '1000x1000').replace('=w400-h400', '=w1000-h1000');
const links = a => a.discs.map(d => (d.title ? `<span class="disc">${esc(d.title)}</span>` : '')
  + (Object.keys(SERVICES).filter(k => d.links[k])
    .map(k => `<a href="${esc(d.links[k])}" target="_blank" rel="noopener">${SERVICES[k]}</a>`).join('')
    || '<span>No links yet</span>')).join('');

let person = null;     // whose picks are showing, or null for everyone
let current = null;    // the album that is zoomed in
let cameFromWall = false;
let closing = null;

wall.innerHTML = albums.map(a =>
  `<button class="tile" data-id="${a.id}" data-by="${a.by}" aria-label="Week ${a.week}: ${esc(a.title)}, ${esc(a.artist)}">${covers(a)}<b>${a.week}</b></button>`).join('');
const tileOf = a => wall.querySelector(`[data-id="${a.id}"]`);

who.innerHTML = ['Everyone', ...PEOPLE].map((n, i) => `<button aria-pressed="${!i}">${n}</button>`).join('');

function drawList() {
  $('listTitle').textContent = person ? `${person}’s picks` : 'The full list';
  let year = null;
  list.innerHTML = albums.filter(a => !person || a.by === person).map(a => {
    const head = years.length > 1 && a.year !== year ? `<li class="year">${a.year}</li>` : '';
    year = a.year;
    return `${head}<li data-id="${a.id}"${a.tint ? ` style="--tint:${a.tint}"` : ''}><button class="pick"><span class="thumb">${covers(a, ' loading="lazy"')}</span><span><span class="tt">${esc(a.title)}</span><span class="ar">${esc(a.artist)} · ${a.by}’s pick</span></span><span class="n">${a.week}</span></button><div class="links">${links(a)}</div></li>`;
  }).join('');
}

function setPerson(name) {
  person = name;
  [...who.children].forEach(b => b.setAttribute('aria-pressed', b.textContent === (name || 'Everyone')));
  wall.querySelectorAll('.tile').forEach(t => { t.disabled = !!name && t.dataset.by !== name; });
  drawList();
}

function drawArt(a) {
  art.innerHTML = covers(a);
  // The wall-sized cover shows at once; the sharp one replaces it when it arrives.
  art.querySelectorAll('img').forEach(img => {
    const big = new Image();
    big.src = bigCover(img.src);
    big.decode().then(() => { img.src = big.src; }).catch(() => {});
  });
}

function select(a) {
  if (current) tileOf(current).classList.remove('away');
  current = a;
  tileOf(a).classList.add('away');
  drawArt(a);
  list.querySelectorAll('li').forEach(li => {
    const on = li.dataset.id === a.id;
    li.classList.toggle('on', on);
    if (!on) { li.querySelector('.pick')?.removeAttribute('aria-current'); return; }
    const button = li.querySelector('.pick');
    button.setAttribute('aria-current', 'true');
    button.focus({ preventScroll: true });
    const l = list.getBoundingClientRect(), r = li.getBoundingClientRect();
    if (r.top < l.top || r.bottom > l.bottom) list.scrollTop += r.top - l.top - (l.height - r.height) / 2;
  });
}

// How the big art must be moved and scaled to sit exactly on its tile.
function onTile(a) {
  const t = tileOf(a).getBoundingClientRect(), s = art.getBoundingClientRect();
  return `translate(${t.left - s.left}px, ${t.top - s.top}px) scale(${t.width / s.width})`;
}
const narrow = () => innerWidth <= 760;
const offSide = () => narrow() ? 'translateY(100%)' : 'translateX(100%)';

function open(a) {
  if (closing) closing();
  if (person && a.by !== person) setPerson(null);
  view.showModal();
  document.body.classList.add('locked');
  select(a);
  if (calm.matches) return;
  const t = { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' };
  art.animate([{ transform: onTile(a) }, { transform: 'none' }], t);
  side.animate([{ transform: offSide() }, { transform: 'none' }], t);
  shade.animate([{ opacity: 0 }, { opacity: .96 }], t);
}

function close() {
  const a = current, tile = tileOf(a);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    closing = null;
    current = null;
    running.forEach(x => x.cancel());
    tile.classList.remove('away');
    document.body.classList.remove('locked');
    if (view.open) view.close();
    tile.focus({ preventScroll: true });
  };
  let running = [];
  tile.scrollIntoView({ block: 'nearest' });
  if (calm.matches || !view.open) return finish();
  const t = { duration: 300, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' };
  running = [
    art.animate([{ transform: 'none' }, { transform: onTile(a) }], t),
    side.animate([{ transform: 'none' }, { transform: offSide() }], t),
    shade.animate([{ opacity: .96 }, { opacity: 0 }], t),
  ];
  closing = finish;
  running[0].finished.then(finish, () => {});
}

// The address bar says which album is open, so albums can be shared and the back button works.
function sync() {
  const a = byId.get(location.hash.slice(1));
  if (a && (!current || closing)) open(a);
  else if (a && a !== current) select(a);
  else if (!a && current && !closing) close();
}
function leave() {
  if (!current || closing) return;
  if (cameFromWall) { cameFromWall = false; history.back(); }
  else { history.replaceState(null, '', location.pathname + location.search); sync(); }
}
function go(a) { history.replaceState(null, '', '#' + a.id); sync(); }

wall.addEventListener('click', e => {
  const tile = e.target.closest('.tile');
  if (!tile) return;
  cameFromWall = true;
  history.pushState(null, '', '#' + tile.dataset.id);
  sync();
});
who.addEventListener('click', e => {
  if (e.target.tagName === 'BUTTON') setPerson(PEOPLE.includes(e.target.textContent) ? e.target.textContent : null);
});
list.addEventListener('click', e => {
  const pick = e.target.closest('.pick');
  if (pick) go(byId.get(pick.parentElement.dataset.id));
});
view.addEventListener('keydown', e => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!step || !current) return;
  e.preventDefault();
  const ids = [...list.querySelectorAll('li[data-id]')].map(li => li.dataset.id);
  const next = byId.get(ids[ids.indexOf(current.id) + step]);
  if (next) go(next);
});
$('close').addEventListener('click', leave);
view.addEventListener('click', e => { if (e.target === shade) leave(); });
view.addEventListener('cancel', e => { e.preventDefault(); leave(); });
view.addEventListener('close', () => { if (current && !closing) leave(); });
addEventListener('popstate', sync);

setPerson(null);
sync();
