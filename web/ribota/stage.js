// The big screen. The server decides everything; this page only shows it, and never answers or shares anything itself.
import { qrSvg } from './qr.js';
import { Film } from './film.js';
import { house, sheet } from './homes.js';
import { at, get, post, events, PHONE, PRIVATE, ALONE } from './room.js';
import { forum } from './forum.js';
import { hard } from './hard.js';
import * as call from './sound.js';
import * as foley from './foley.js';

const $ = q => document.querySelector(q), body = document.body, media = new URL('media/', import.meta.url).href, stage = $('main');
const film = new Film($('#film')), tall = () => stage.clientWidth / stage.clientHeight < .95;
const PIP = 'h03', ASKS = 3.4, STOPS = 4.4;       // Pip's home; seconds into "find" when the hand is over the car, and when it has clearly stopped
let homes = [], ask = null, linked = false, pending = '', run = 0, timers = [], answeredAt = 0, ready = false, shown = '', stopAt = null, lost = false, hung = false, begun = false, undone = false, scan = false, muted = false, quick = false, own = true, redo = false;   // quick: the same question again, without the whole opening
const mine = 'desk' + Math.random().toString(36).slice(2, 9);   // the phone on this screen
film.room = () => $('#desk').offsetLeft / stage.clientWidth;    // how much of the page the phone leaves free
window.ribotaFilm = film;                        // tools/browser/check.mjs reads which part is playing
window.ribotaSound = call;                       // the phone on this screen rings and speaks through it

/* ---------------------------------------------------------------- words */
const HELLO = ['When Pip isn’t sure,', 'it asks you.', 'You are out and Pip is at home. Give it a job, then keep your phone close.'];
function say(grey, black, text = '') {           // two lines: the first in grey, the second in black, and a sentence under them
  const key = [grey, black, text].join('|'); if (key === shown) return; const [g, b, p] = ['h1 .g', 'h1 .b', 'p'].map(q => $('#say ' + q)), on = grey && grey === b.textContent; shown = key;
  body.dataset.hello = grey === HELLO[0] ? 1 : 0; g.textContent = grey; b.textContent = black; p.textContent = text;
  for (const [e, c] of [[g, on ? 'pass' : 'in'], [b, 'in'], [p, 'in']]) { e.classList.remove('in', 'pass'); void e.offsetWidth; e.classList.add(c); }
}
const line = (black, text) => { const b = $('#say h1 .b').textContent, g = $('#say h1 .g').textContent; if (b !== black) say(/^[a-z]/.test(b) ? `${g} ${b}` : b, black, text); };   // Pip's thoughts follow each other: the last one turns grey
const later = (ms, f) => { const r = run; timers.push(setTimeout(() => r === run && f(), ms)); };   // only changes pictures and words, never decides
const calm = () => { timers.forEach(clearTimeout); timers = []; };
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

const TITLE = document.title;                    // while the phone rings the browser tab says who is calling
const note = t => { $('#true').textContent = t; $('#true').hidden = !t; };

/* ---------------------------------------------------------- the task */
/* What Pip was asked to do, and which step it is on, so a visitor always knows what is happening. */
function task(step, now = '') {
  const t = $('#task'); t.hidden = !step; if (!step) return;
  const k = step === 'done' ? 3 : ['tidy', 'ask', 'do'].indexOf(step);
  t.querySelectorAll('li').forEach((li, i) => { li.classList.toggle('done', i < k); li.classList.toggle('now', i === k); });
  t.querySelector('.status').textContent = now;
}

/* ------------------------------------------------------------ Pip itself */
/* Yellow light and dots mean one thing: Pip has stopped and somebody is being asked. While it works the page is calm. */
const mood = m => { film.dots = film.rings = m === 'asks' ? 1 : 0; film.sun = m === 'work' ? .16 : m === 'homes' ? .3 : 1; };
let spots = null; fetch(media + 'pip.json').then(r => r.json()).then(b => { spots = b; }).catch(() => {});   // film/daylight.py wrote where the red car and Pip's head are in every picture
const spot = () => { const n = film.now, rows = n && spots?.[n.part.name]; return rows?.[Math.min(rows.length - 1, Math.max(0, Math.round(film.time() * 24)))]; };
function placePip() {
  const s = spot(), b = $('#pip'); film.place = s && [s[0], s[1]]; const head = s && body.dataset.show === 'room' && film.spot([s[2], s[3]]); b.hidden = !head; if (!head) return;
  const w = film.view[2] * (film.now.part.name === 'hero' ? .30 : .2), top = head[1] - film.view[3] * .1; Object.assign(b.style, { left: head[0] - w / 2 + 'px', top: top + 'px', width: w + 'px', height: Math.min(stage.clientHeight - 130, film.view[1] + film.view[3] * .9) - top + 'px' });
}
function pipLine() {
  const part = film.now?.part.name;
  if (ask && inPip(ask)) return ask.on_call ? 'I am on the phone with you. I will wait for your answer.' : 'These cars look like Bob’s game. I would rather ask you than guess.';
  if (part === 'find') return 'Tidying up. Toys go in the basket.';
  if (part === 'leave') return 'Leaving Bob’s cars where they are. Only the ball goes in.';
  if (part === 'away') return 'Putting the cars in the basket, like you said.';
  if (part === 'after' || part === 'clear') return 'All done. Next time I will remember what you told me.';
  return begun ? 'Give me a moment.' : 'Hi, I am Pip. Give me a job. If I am not sure, I will call you first.';
}
function pipSays(text = pipLine()) {
  const s = spot(), head = s && film.spot([s[2], s[3]]), u = $('#bubble'); if (!head) return;
  u.textContent = text; u.hidden = false; u.style.animation = 'none'; void u.offsetWidth; u.style.animation = '';
  const w = stage.clientWidth, side = film.view[2] * .08; Object.assign(u.style, { left: Math.max(16, Math.min(head[0] + side, w - u.offsetWidth - 16)) + 'px', top: Math.max(84, head[1] - u.offsetHeight) + 'px' });
  foley.wake(); foley.play('learned', 2); clearTimeout(pipSays.t); pipSays.t = setTimeout(() => { u.hidden = true; }, 5200);
}
$('#pip').onclick = e => { e.stopPropagation(); pipSays(); };

/* What Pip thinks, second by second, in the big letters. The same in the replay and in your own story. */
const THINK = {
  find: [[.2, 'Toys go in the basket.'], [2.0, 'Here is a car.'], [3.7, 'Wait. They are lined up.'], [5.3, 'Is this a mess, or a game?']],
  leave: [[2.6, 'So only the ball goes in.'], [6.6, 'The cars stay where they are.']], away: [[2.6, 'One by one, into the basket.']]
};
function think(part, t) {
  const l = THINK[part], i = l ? l.findLastIndex(x => x[0] <= t) : -1; if (i < 0 || think.at === part + i) return; think.at = part + i;
  if (part === 'find' && !i) return say('“Put the toys away.”', l[0][1]); line(l[i][1]);
}

/* ------------------------------------------------------------- the replay */
/* Until somebody takes over, the page plays the story by itself. It only shows: it never asks the server anything and decides nothing. */
let touring = false;
const alone = () => ready && !begun && !ask && !linked && !scan && !quick && !film.still && !film.refused && body.dataset.show === 'room' && body.dataset.desk !== '1' && body.dataset.forum !== '1';
function tour(ms = 5200) { clearTimeout(tour.t); if (!touring) tour.t = setTimeout(() => { if (!alone() || touring) return; if (scrollY > innerHeight * .4 || document.hidden) return tour(2000); touring = true; body.dataset.tour = 1; $('#task .label').textContent = 'Replay'; touredTo.at = think.at = ''; film.hold = null; film.play('find', 1100); mood('work'); }, ms); }
function endTour(rest = true) { clearTimeout(tour.t); if (!touring) return; touring = false; delete body.dataset.mini; delete body.dataset.tour; task(null); $('#task .label').textContent = 'Your job for Pip'; if (rest) { film.play('hero', 900); mood('hello'); say(...HELLO); } }
function touredTo(part, t) {
  const here = (performance.now() - film.now.at) / 1000, p = film.parts;   // a loop starts its own clock again, this one does not
  if (part === 'find' && t >= STOPS) mood('asks');
  const step = part === 'find' ? (t < 3.7 ? 'tidy' : 'ask') : { wait: 'ask', leave: 'do', after: 'done' }[part]; if (!step) return;
  if (touredTo.at !== part + step) { touredTo.at = part + step; task(step, { tidy: 'Picking up the toys.', ask: part === 'wait' ? 'Calling the owner.' : 'Not sure about the cars.', do: 'The owner said: leave them.', done: 'Done. The game is still there.' }[step]);
    if (part === 'wait') say('Pip isn’t sure,', 'so it calls you.'); if (part === 'leave') { mood('work'); say('You said:', 'leave them.'); } if (part === 'after') say('The room is tidy.', 'The game is still there.'); }
  if (part === 'wait') { const m = here < .7 ? '' : here < 4.6 ? 'ring' : 'tap'; if (m && body.dataset.mini !== m) body.dataset.mini = m; if (here > 5.3 && p.leave.video) { delete body.dataset.mini; film.play('leave'); } }
  if (part === 'after' && here > 3.9) { endTour(); tour(6500); }
}
$('#mini').onclick = () => begin();

/* --------------------------------------------------------------- phone */
function paintGo() {                            // the first click is part of the story: you give Pip the order
  body.dataset.on = begun || linked || ask ? 1 : 0;
  $('#go').hidden = !ready || linked || begun || quick; $('#go .quiet').hidden = ALONE; $('#go .solid').textContent = ask ? 'Answer here' : 'Put the toys away';
  $('#back').hidden = !(begun && ask && hung && body.dataset.desk !== '1'); $('#back button').textContent = bot() === 'Pip' ? 'Call Pip back' : 'Call the robot back';
}
let phoneUp = false, wish = '';                 // wish: something you asked of the phone before it was there
const tell = what => !phoneUp ? void (wish = what) : $('#desk iframe').contentWindow.postMessage({ ribotaDo: what }, location.origin);   // to the phone on this screen
const shut = () => { if (body.dataset.desk !== '1') return; tell('close'); clearTimeout(panel.t); panel.t = setTimeout(() => panel(false), 900); };   // the phone hangs up, keeps it private or just goes away, and tells us. If it does not, it goes away anyway
const write = () => { if (!lost) { board(false); panel(true); tell('chat'); } };
function board(open = body.dataset.forum !== '1') { body.dataset.forum = open ? 1 : 0; $('#forum').inert = !open; open ? endTour() : tour(); if (open) { $('#board').classList.remove('new'); talks.focus(); } else if ($('#forum').contains(document.activeElement)) document.activeElement.blur(); }
function paintJoin(state) {
  const j = $('#join');
  if (pending) {
    j.hidden = false; j.innerHTML = `<p>A phone wants to be Pip's owner. Is it yours?</p><div class="row"><button class="solid">Yes, it is mine</button><button class="quiet">No</button></div>`;
    const id = pending; j.querySelector('.solid').onclick = () => trust(id, true); j.querySelector('.quiet').onclick = () => trust(id, false); return;
  }
  if (state?.phone_url) paintJoin.url = state.phone_url;
  paintGo(); if (linked || !ready || !scan) { j.hidden = true; return; }
  j.hidden = false; j.innerHTML = `${qrSvg(paintJoin.url, '#15171a')}<p>Scan to be Pip's owner.</p>`;
}
async function trust(id, ok) { pending = ''; const r = await (await post('/api/device', { phone: id, ok })).json(); linked = r.n > 0; paintJoin(); if (linked && !ask) say('Pip has your number.', 'It only calls when it isn’t sure.'); }
async function watchPhones() {
  try {
    const p = await (await get('/api/phones')).json(), was = linked; linked = p.n > 0; if (p.pending !== pending || was !== linked) { pending = p.pending; paintJoin(); }
    if (ask && was && !linked && !lost) { lost = true; say('The phone went away.', 'Nothing is decided.', `${bot()} stays where it stopped.`); }
    paintGo(); if (ask && linked && lost) { lost = false; waiting(); }
  } catch {}
}

/* The phone on this screen. It is the same phone page, loaded with the film, joined by the click, and it slides in only when it is needed. */
async function begin() {
  if (begun) return; endTour(false); begun = true; call.unlock(); foley.wake(); film.wake(); paintGo(); scan = false; scrollTo(0, 0); think.at = '';
  task('tidy', 'Pip is looking at the toys.');
  if (!ask) { quick ? say('Same cars.', 'Pip asks again.', 'Give the other answer this time.') : say('“Put the toys away.”', 'Pip is on it.'); if (!quick && film.now?.part.name !== 'find') { film.play('find', 1000); film.holdAt(.05); } mood(quick ? 'asks' : 'work'); }
  await post('/api/device', { phone: mine, ok: true, quiet: true }); paintJoin();
  if (ask) return;
  const r = run; for (let i = 0; i < 24 && r === run && !ask; i++) { const a = await post('/api/next', { kind: 'castle', among: [PIP], only: true }); if (a.ok) break; await new Promise(f => setTimeout(f, 400)); }
}
function panel(open) { if (open) endTour(); body.dataset.desk = open ? 1 : 0; if (open) board(false); else tour(); paintGo(); film.lean = open && body.dataset.show === 'room' ? 1 : 0; $('#desk').inert = !open; if (!open && document.activeElement === $('#desk iframe')) { $('#desk iframe').blur(); focus(); } }   // the keys work again once the phone is gone
function fit() { const w = $('#glass').clientWidth - 20, h = $('#glass').clientHeight - 20, k = w / 352, f = $('#desk iframe'); Object.assign(f.style, Math.abs(k - 1) > .02 && !tall() && stage.clientHeight > 620 ? { width: w / k + 'px', height: h / k + 'px', transform: `scale(${k})` } : { width: '', height: '', transform: '' }); }   // the whole phone grows and shrinks with the screen
addEventListener('resize', fit);
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data) return; if (!phoneUp) { phoneUp = true; if (wish) return tell(wish); }
  if (e.data.ribotaOrder) { if (!begun && !ask) later(1200, () => { panel(false); begin(); }); return; } if (e.data.ribotaKey) return key(e.data.ribotaKey); if (!e.data.ribota) return; clearTimeout(panel.t); const s = e.data.ribota; body.dataset.ring = s === 'ring' ? 1 : 0; document.title = s === 'ring' ? `${bot()} is calling you` : TITLE; body.dataset.talk = ['ring', 'call', 'share'].includes(s) ? 0 : 1; foley.duck(['ring', 'call'].includes(s)); if (s === 'hung') hung = true; else if (s === 'call') hung = false;
  if (s === 'share') panel.t = setTimeout(() => panel(true), body.dataset.show === 'room' ? Math.max(0, 9600 - (performance.now() - answeredAt)) : 0);   // first watch Pip do what you said
  else if (['ring', 'call', 'chat'].includes(s)) panel(true); else panel.t = setTimeout(() => panel(false), s === 'done' ? 1300 : s === 'hung' ? 700 : 300);   // hanging up puts the phone away
});

/* --------------------------------------------------------------- homes */
const across = () => tall() ? 6 : 9;
const rect = (i, W = stage.clientWidth, H = stage.clientHeight) => {   // nine across and four down, or six by six on a phone, under the words
  const low = H <= 620, n = across(), m = 36 / n, x0 = tall() ? 14 : 48, top = tall() ? 226 : low ? 100 : Math.max(H * .28, 132 + Math.max(34, Math.min(64, W * .039)) * 2.04 + Math.max(17, Math.min(21, W * .013)) * 1.4), bottom = H - (tall() ? 224 : low ? 80 : 132), w = (W - x0 * 2) / n, h = (bottom - top) / m; return { left: x0 + (i % n) * w, top: top + Math.floor(i / n) * h, width: w, height: h };
};
const cell = id => $(`#homes [data-id="${id}"]`), look = {};      // look: how each home is drawn right now, always moving a little towards how it should be
const pose = (el, name) => { el.dataset.p = name; };
function buildHomes() {
  const g = $('#homes .grid'); g.innerHTML = homes.map(h => `<div data-id="${h.id}" data-p="${h.id === PIP ? 'after' : 'clear'}" class="${h.id === PIP ? 'know' : 'far'}" title="${h.people.replace(/"/g, '')}${h.rule ? `. Its own rule: ${h.rule.replace(/"/g, '')}` : ''}">${h.name}</div>`).join('');
  homes.forEach(h => { look[h.id] = { know: h.id === PIP ? 1 : 0, asks: 0, far: h.id === PIP ? 0 : 1, toys: h.id === PIP ? 1 : 0, wave: 1, grow: 0 }; }); layHomes();
}
function layHomes() { homes.forEach((h, i) => { const r = rect(i), c = cell(h.id); if (c) Object.assign(c.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height - 4 + 'px' }); }); }
addEventListener('resize', layHomes);
function drawHomes(ms) {
  requestAnimationFrame(drawHomes); if (body.dataset.show !== 'homes' || !$('#homes .grid div')) return; const g = sheet($('#homes canvas')), dt = Math.min(.05, (ms - (drawHomes.at || ms)) / 1000), k = film.still ? 1 : 1 - Math.exp(-5 * dt); drawHomes.at = ms;
  const order = homes.map((h, i) => i).sort((a, b) => (cell(homes[a].id)?.classList.contains('now') || 0) - (cell(homes[b].id)?.classList.contains('now') || 0));
  for (const i of order) {
    const h = homes[i], c = cell(h.id), s = look[h.id], is = n => c.classList.contains(n) ? 1 : 0, p = c.dataset.p, r = rect(i), size = Math.min(r.width * (tall() ? .76 : .66), (r.height - (tall() || stage.clientHeight <= 620 ? 6 : 26)) * .9);
    for (const [n, v] of [['know', is('know') || is('asks')], ['asks', is('asks')], ['far', is('far')], ['toys', h.game && p !== 'clear' && p !== 'away' && !is('far') ? 1 : 0], ['grow', 1 + is('now') * .16]]) s[n] += (v - s[n]) * k;
    if (s.wave < 1) s.wave = Math.min(1, s.wave + dt * 1.3); const z = size * s.grow; house(g, r.left + (r.width - z) / 2, r.top + (r.height - (tall() || stage.clientHeight <= 620 ? 0 : 22)) / 2 - z / 2, z, s, film.still ? 700 : ms);
  }
}
requestAnimationFrame(drawHomes);
const pick = id => { document.querySelectorAll('#homes .now').forEach(c => c.classList.remove('now')); const c = id && cell(id); if (c) { c.classList.remove('far'); c.classList.add('now'); } return c; };   // the home the story is about comes forward
const learns = c => { c.classList.remove('far', 'asks'); c.classList.add('know'); pose(c, 'after'); look[c.dataset.id].wave = 0; };
function offer(all, again = 'Start again') { const n = $('#next'); n.hidden = all === null; foley.rest(all !== null); n.querySelectorAll('[data-go]').forEach(b => { b.hidden = !all && b.dataset.go !== 'reset'; }); const r = n.querySelector('[data-go=reset]'); r.className = all ? 'quiet' : 'solid'; r.textContent = again; }
function pullBack() { if (body.dataset.show === 'homes') return; body.dataset.show = 'homes'; film.gone = 1; film.dots = 1; film.rings = 0; film.sun = .3; film.lean = 0; buildHomes(); foley.play('away'); }   // Pip's dots go out like lights, and the street comes up
const just = (n, m) => ['You answered once.', `${n} other ${n === 1 ? 'home' : 'homes'} just learned it.`, `${m ? `The yellow ${m === 1 ? 'one has its own rule, so it still asks' : 'ones have their own rules, so they still ask'}. ` : ''}Pale ones have no toys out. All 36 homes are made up.`];
function spread(e) {
  pullBack(); const at_ = id => homes.findIndex(h => h.id === id), p = at_(PIP), c = across(), far = i => Math.hypot(i % c - p % c, Math.floor(i / c) - Math.floor(p / c)), wait = film.still ? 0 : 900;
  for (const id of [...e.homes, ...e.apart.map(a => a.home)]) cell(id)?.classList.remove('far'); look[PIP].wave = 0;
  [...e.homes].sort((a, b) => far(at_(a)) - far(at_(b))).forEach((id, k) => later(wait + far(at_(id)) * 260, () => { learns(cell(id)); foley.play('learned', k); }));
  for (const a of e.apart) later(wait + 300 + far(at_(a.home)) * 260, () => { foley.play('asks'); const c = cell(a.home); c.classList.add('asks'); c.title = a.why; pose(c, 'wait'); });
  say(...just(e.homes.length, e.apart.length)); later(film.still ? 0 : 3600, () => offer(true));
}

/* --------------------------------------------------------------- story */
const inPip = a => a?.home === PIP && a.item?.kind === 'castle';
const nameOf = id => homes.find(h => h.id === id)?.name || 'This home';
const bot = () => !ask || ask.home === PIP ? 'Pip' : 'Their robot';
function open() { body.dataset.show = 'room'; film.gone = 0; film.release(); film.hold = null; film.play('hero', 700); mood('hello'); shown = ''; opening(); }
function opening() { say(...HELLO); task(null); tour(); }
function find() { endTour(false); body.dataset.show = 'room'; film.gone = 0; film.release(); film.holdAt(ASKS); think.at = ''; if (film.now?.part.name !== 'find') film.play('find', 1000); mood('work'); task('tidy', 'Picking up the toys.'); }
const ended = () => say('The call ended.', 'Nothing is decided.', `${bot()} stays where it stopped.`);
function waiting() {                             // Pip has stopped and nobody has answered yet
  if (!ask) return;
  if (inPip(ask)) { mood('asks'); task('ask', ask.on_call ? 'On the phone with you.' : hung || ask.missed ? 'Waiting. Nothing is decided.' : 'Not sure about Bob’s cars. Calling you.'); }
  if (ask.on_call) say('You are on the phone.', `${bot()} is waiting for you.`);
  else if (hung && !ask.missed) ended();
  else if (ask.missed) say('You did not pick up.', 'Nothing is decided.', `${bot()} stays where it stopped.`);
  else if (inPip(ask)) { if (film.now?.part.name !== 'find' || film.time() > 6.2) say('Pip isn’t sure,', 'so it is calling you.'); }
  else say('This home has its own rule,', 'so its robot still asks.', `${nameOf(ask.home)} told it: “${homes.find(h => h.id === ask.home)?.rule || 'Ask me first.'}”`);
}
function asked(a) {
  endTour(false); ask = a; lost = hung = false; offer(null); paintGo();
  if (inPip(a)) {
    film.release();
    if (!['find', 'wait'].includes(film.now?.part.name)) { body.dataset.show = 'room'; film.gone = 0; film.play('wait', 900); waiting(); } else stopAt = STOPS;
    later(window.ribotaDial || 6500, () => ask?.id === a.id && !a.on_call && !a.missed && say('Pip isn’t sure,', 'so it is calling you.'));
  } else {
    const was = body.dataset.show === 'homes'; pullBack(); later(was ? 0 : 900, () => { const c = pick(a.home); c.classList.add('asks'); pose(c, 'wait'); }); waiting();
    later(3500, () => ask?.id === a.id && !a.on_call && !a.missed && say('Now you are the owner here.', 'Their robot is calling you.', `${nameOf(a.home)}. Their rule: “${homes.find(h => h.id === a.home)?.rule || 'Ask me first.'}”`));
  }
}
const CUES = { find: [[.15, 'motor', 1.5], [1.9, 'motor', 1.2, 1.15], [3.8, 'motor', .5, 1.3], [4.4, 'hand']], leave: [[.2, 'motor', 1.3], [2.6, 'motor', 1.1, 1.2], [3.9, 'knock', .3], [5.4, 'motor', 1.2], [6.9, 'knock', .6]], away: [[.2, 'motor', 1.3], [2.4, 'motor', 1.1, 1.2], [4.6, 'motor', 1.2], [6.2, 'knock', .6]] };
let heard = { part: '', t: 0 };
film.ontime = (part, t) => {
  placePip(); if (touring) touredTo(part, t); if (touring || begun || ask) think(part, t);
  if (part === 'away') { if (t >= 7.2 && !film.still) film.dots = 1; if (t >= 7.2) line('A few minutes later.'); }   // Pip turns into dots for a moment while every other toy goes in
  if (part === 'clear' && heard.part === 'away') { film.dots = 0; say('All put away.', 'Every toy is in the basket.'); }
  if (part === 'after' && heard.part === 'leave' && begun) say('The room is tidy.', 'The game is still there.');
  if ((part === 'after' || part === 'clear') && heard.part !== part && begun && !ask) task('done', part === 'after' ? 'Done. The cars stayed where Bob left them.' : 'Done. Everything is in the basket.');
  if (part !== heard.part || t < heard.t) heard = { part, t: -1 };
  for (const [when, ...cue] of CUES[part] || []) if (when > heard.t && when <= t) foley.play(...cue);
  heard.t = t;
  if (stopAt !== null && (part !== 'find' || t >= stopAt)) { stopAt = null; waiting(); } };

const on = {
  reset: () => { endTour(false); run++; calm(); task(null); $('#bubble').hidden = true; begun = false; scan = false; offer(null); clearTimeout(panel.t); panel(false); scrollTo(0, 0); board(false); ask = null; linked = lost = hung = false; stopAt = null; redo = false; window.ribotaDial = quick ? 2500 : 0; if (!quick) { open(); sync(); return; } body.dataset.show = 'room'; film.gone = 0; film.release(); film.play('wait', 900); mood('asks'); sync().then(begin); },
  device: e => { if (e.phone.startsWith('desk')) return; pending = e.phone; paintJoin(); },
  phones: e => { linked = e.count > 0; if (linked) pending = ''; paintJoin(); },
  pick: e => { if (e.home === PIP && e.item.kind === 'castle' && !ask && !quick) { calm(); find(); } },
  ask: e => asked(e.ask),
  call: e => { if (ask?.id === e.ask) { ask.on_call = e.who; ask.missed = hung = false; stopAt = null; paintGo(); waiting(); } },
  hangup: e => { if (ask?.id === e.ask) { ask.on_call = null; hung = true; ended(); if (inPip(ask)) task('ask', 'Waiting. Nothing is decided.'); paintGo(); } },
  missed: e => { if (ask?.id === e.ask) { ask.missed = hung = true; waiting(); paintGo(); } },
  forum: e => { if (e.post) { talks.put(e.post); if (body.dataset.forum !== '1') $('#board').classList.add('new'); } },
  answer: e => {
    const a = ask; ask = null; stopAt = null; lost = quick = hung = false; paintGo(); undone = e.option.id !== 'keep'; own = a?.home === PIP; answeredAt = performance.now(); calm(); foley.play('yes'); const pip = inPip({ home: e.home, item: a?.item }), keep = e.option.id === 'keep';
    say('You said:', `${lower(e.option.label)}.`, pip ? '' : 'Their robot does that now.');
    if (pip) { mood('work'); think.at = ''; film.release(); film.play(keep ? 'leave' : 'away', film.now?.part.name === 'wait' ? 0 : 500); task('do', keep ? 'Leaving the cars. Tidying around them.' : 'Putting the cars in the basket.'); }
    else { const c = cell(e.home); if (c) { c.classList.remove('asks'); c.classList.add('know'); look[e.home].wave = 0; pose(c, keep ? 'after' : 'away'); } }
  },
  share_ask: () => later(Math.max(0, 9500 - (performance.now() - answeredAt)), () => say('Should other homes', 'learn this too?', 'It is your choice, on your phone.')),
  review: () => { calm(); say('You shared it.', 'Each home is checked first.', 'A home with its own rule keeps it.'); },
  learned: e => {
    const wait = Math.max(0, (!e.local ? 2200 : body.dataset.show !== 'room' ? 2600 : undone ? 11200 : 8800) - (performance.now() - answeredAt)); calm();   // first Pip finishes what you asked for
    later(wait, () => { if (!e.local) return spread(e); say(own ? 'This stays in your home.' : 'This stays in their home.', 'Nobody else gets it.', e.why); redo = own && undone && begun; later(1800, () => offer(body.dataset.show === 'homes', redo ? 'Try the other answer' : undefined)); });
  },
  act: e => {                                    // another robot met the same thing and used the answer instead of ringing
    if (e.by !== 'memory' || e.item.kind !== 'castle' || body.dataset.show !== 'homes') return;
    const c = cell(e.home); if (!c) return; learns(c);
    if (on.next === e.home) { say(nameOf(e.home) + '.', 'Their robot did not need to ask.', `It used your answer: “${e.why}”`); on.next = null; foley.play('learned', 4); later(2600, () => offer(true)); }
  }
};

async function sync() {
  const s = await (await get('/api/state')).json(); homes = s.homes; ask = s.ask; linked = false; talks.set(s.forum || []);
  note(''); paintJoin(s); if (ask) asked(ask); await watchPhones(); return s;
}
function listen() {
  events(e => on[e.kind]?.(e), es => { note('Lost the server. Trying again.'); es.close(); setTimeout(async () => { try { await sync(); listen(); } catch { es.onerror(); } }, 1500); });
}

/* ------------------------------------------------------------ controls */
const desk = () => !begun ? begin() : ask && hung ? tell('back') : body.dataset.desk === '1' ? panel(false) : write();
async function again(own) {                      // the same toys in front of another robot. What it does is its own decision
  if ($('#next').hidden || body.dataset.show !== 'homes') return; calm(); offer(null); for (let i = 0; i < 12; i++) { const r = await post('/api/next', { kind: 'castle', own_rule: own }); if (r.ok) { const { home } = await r.json(); if (!own) on.next = home; pose(pick(home), 'wait'); say('Another home, the same toys.', 'What does its robot do?', `${nameOf(home)}. Their robot is looking.`); foley.play('motor', .6); return; } await new Promise(f => setTimeout(f, 400)); }
  offer(true);
}
function hushAll() { muted = !muted; foley.mute(muted); call.silence(muted); $('#hush').setAttribute('aria-pressed', !muted); }
$('#go .solid').onclick = begin; $('#go .quiet').onclick = () => { scan = !scan; scan ? endTour() : tour(); foley.wake(); paintJoin(); }; $('#hush').onclick = hushAll; $('#back button').onclick = () => tell('back'); $('#write').onclick = write; $('#board').onclick = () => board(); $('#away').onclick = shut;
addEventListener('click', e => { if (body.dataset.forum === '1' && !e.target.closest('#forum, #board')) board(false); else if (body.dataset.desk === '1' && body.dataset.talk === '1' && e.target.closest('main > canvas, #homes, #say')) shut(); });   // a click beside it closes it, but never in the middle of a call
const talks = forum($('#forum'), post, () => board(false));
$('#next').onclick = e => ({ other: () => again(false), rule: () => again(true), reset: () => { if (redo) { quick = true; } post('/api/reset'); } })[e.target.dataset.go]?.();
addEventListener('keydown', e => { if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !e.target.matches?.('input,textarea') && scrollY <= innerHeight / 2) key(e.key); });
function key(k) {
  if (k === 'Escape') return body.dataset.forum === '1' ? board(false) : shut();
  ({ r: () => { quick = false; post('/api/reset'); }, c: () => board(), f: desk, m: hushAll, q: () => ALONE || $('#go .quiet').click(), 1: () => again(false), 2: () => again(true) })[k.toLowerCase()]?.();
}

/* ------------------------------------------------- the pictures further down */
const watch = (el, paint) => { let on = false; const go = ms => { if (!on) return; paint(ms); if (!film.still) requestAnimationFrame(go); }; new IntersectionObserver(e => { const was = on; on = e[0].isIntersecting; if (on && !was) requestAnimationFrame(go); }, { rootMargin: '80px' }).observe(el); if (film.still) addEventListener('resize', () => requestAnimationFrame(go)); };
function dotsOf(image) {                         // the moment Pip stopped, read into dots. Yellow rings go out from its hand
  const o = document.createElement('canvas'), W = o.width = 128, H = o.height = 80, x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; const h = image.naturalHeight / 2; x.drawImage(image, 0, 0, image.naturalWidth, h, 0, 0, W, H); const c = x.getImageData(0, 0, W, H).data; x.drawImage(image, 0, h, image.naturalWidth, h, 0, 0, W, H); const m = x.getImageData(0, 0, W, H).data, dots = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, a = m[k] / 255; if (a < .1) continue; const [r, g, b] = [0, 1, 2].map(q => (c[k + q] - (1 - a) * [237, 240, 243][q]) / a / 255), l = r * .3 + g * .59 + b * .11, red = a > .6 && r > .42 && r > g * 1.75; dots.push([i, j, a < .6 ? .2 * a : red ? .45 : Math.min(.48, Math.max(.16, .13 + .4 * Math.pow(Math.max(0, 1 - l), .8))), red, a < .6]); }
  const s = spots?.wait?.[48] || [.6, .85], box = { x: .10, w: .90, y: .17, h: .83 }; watch($('#dots'), ms => { const cv = $('#dots'), q = sheet(cv), p = cv.clientWidth / (W * box.w), cy = s[1] * H, cx = s[0] * W, up = Math.max(0, H * box.y); const w = film.still ? 9 : ms / 2600 % 1;
    for (const [i, j, r, red, faint] of dots) { if (i < W * box.x || j < up) continue; const near = Math.max(0, 1 - Math.abs(Math.hypot(i - cx, j - cy) - w * 92) / 7) * (1 - w); q.fillStyle = red ? '#e2331a' : near > .14 && !faint ? '#ffb005' : faint ? '#9aa2aa' : '#15171a'; q.beginPath(); q.arc((i - W * box.x + .5) * p, (j - up + .5) * p, (r + near * .12) * p, 0, 7); q.fill(); } });
}
function street() {                              // the result of the demo as a small film: one home learns, then the others
  const cv = $('#street'), n = () => tall() ? 6 : 9, pip = homes.findIndex(h => h.id === PIP); watch(cv, ms => {
    const g = sheet(cv), c = n(), m = 36 / c, cw = cv.clientWidth / c, ch = cv.clientHeight / m, z = Math.min(cw, ch) * .74, t = film.still ? 9 : ms / 1000 % 10, out = Math.max(0, Math.min(1, (10 - t) / .7));
    homes.forEach((h, i) => { const far = Math.hypot(i % c - pip % c, Math.floor(i / c) - Math.floor(pip / c)), at_ = i === pip ? .8 : 2 + far * .34, k = Math.max(0, Math.min(1, (t - at_) / .5)) * out, own = h.rule && h.game, knows = h.game && !own; house(g, i % c * cw + (cw - z) / 2, Math.floor(i / c) * ch + (ch - z) / 2, z, { know: knows || own ? k : 0, asks: own ? k : i === pip && t < 2 ? Math.min(1, t * 2) * (t < 1.4 ? 1 : Math.max(0, (2 - t) / .6)) : 0, far: h.game ? 0 : 1, toys: h.game ? 1 : 0, wave: knows ? Math.max(0, Math.min(1, (t - at_) / .8)) : 1 }, film.still ? 700 : ms); }); });
}
/* --------------------------------------------------------------- start */
(async () => {
  body.dataset.hello = 1; mood('hello'); say(...HELLO);
  await film.load(media + 'film.json', ['hero', 'find'], k => { if (!film.now) film.play('hero'); });
  const frozen = location.hash.match(/at=(\w+),([\d.]+)/);
  if (frozen) { await film.rest; film.freeze(frozen[1], +frozen[2]); mood(/dots/.test(location.hash) ? 'asks' : 'work'); return; }
  fit(); if (PRIVATE) await post('/api/reset'); $('#desk iframe').src = at(`${PHONE}?desk=1&id=${mine}`); ready = true; await sync(); street(); hard(); listen(); tour(4200); setInterval(watchPhones, 2500);
  await film.rest; dotsOf(film.parts.wait.image);
})();
