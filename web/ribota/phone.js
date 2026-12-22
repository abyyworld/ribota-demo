// The owner's phone. It rings when a robot is unsure, and you can talk to Pip with ready sentences. Only a person's tap answers or shares; nothing here decides by itself.
import * as own from './sound.js';
import { at, get, post as send_, events, query, ALONE } from './room.js';
import { forum } from './forum.js';
import { portrait } from './homes.js';

const { unlock } = own, desk = query.has('desk') && parent !== window;          // desk: this phone is shown on the big screen, which makes the sound
const { ring, quiet, hush, speak } = desk && parent.ribotaSound || own;

const $ = q => document.querySelector(q), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const store = sessionStorage, me = query.get('id') || store.getItem('ribota-phone') || Math.random().toString(36).slice(2, 12); if (!desk) store.setItem('ribota-phone', me);
const NAME = 'the owner', PIP = 'h03', dial = a => desk && parent.ribotaDial || (a.home === PIP ? 6500 : 3500);   // the big screen shows the problem first, then this phone rings
const LIVE = 650; let shownAt = 0; const tooSoon = () => performance.now() - shownAt < LIVE;        // a double tap must never land on the answer that appears under the same finger
const post = async (p, d) => { const r = await send_(p, d); if (!r.ok) throw Object.assign(new Error(), { status: r.status }); return r.json(); };
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
let joined = false, allowed = false, screen = 'start', ask = null, seen = {}, closed = new Set(), mine = null, homes = [], timer = null, inCall = false, run = 0, thread = [], posts = [], board = null, talk = [], said = new Set(), told = 'idle', keepIt = null, last = { home: PIP, own: true, keep: true };
const soon = (ms, f) => { const r = run; setTimeout(() => r === run && f(), ms); };

function show(name, pic, html, acts = []) {
  clearTimeout(timer); if (screen !== name) shownAt = performance.now(); screen = name; document.body.dataset.screen = name; if (desk) parent.postMessage({ ribota: name }, location.origin);
  document.querySelectorAll('#pic i').forEach(i => i.classList.toggle('on', i.dataset.p === pic));
  $('#sheet').innerHTML = html + (acts.length ? `<div class="acts">${acts.map(([label, cls], i) => `<button class="${cls}" data-i="${i}">${esc(label)}</button>`).join('')}</div>` : '');
  $('#sheet').querySelectorAll('[data-i]').forEach(b => { const f = acts[b.dataset.i][2]; if (f) b.onclick = () => { if (!tooSoon()) f(); }; });
  if (desk && ['ring', 'call', 'share'].includes(name)) { const f = $(name === 'ring' ? '#sheet button' : '#sheet h1'); f.tabIndex = name === 'ring' ? 0 : -1; f.focus({ preventScroll: true, focusVisible: false }); }   // the keyboard can pick up too, but a second press never answers by accident
}
const title = t => `<h1${t.length > 34 ? ' class="long"' : ''}>${esc(t)}</h1>`;

const start = () => show('start', 'idle', title('Pip is tidying while you are out.') + '<p>If it is not sure about something, it calls you and waits.</p>', [['Let Pip call me', 'solid', join]]);
function join() { unlock(); joined = true; show('check', 'idle', title('Now look at the big screen.') + '<p>Tap “Yes, it is mine” there. Then Pip knows whose phone this is.</p>'); post('/api/join', { name: NAME }).catch(() => {}); beat(); listen(); }
const tabs = (...first) => desk ? first : [...first, ['Messages', 'line half', chat], ['Forum', 'line half', readForum]];
const rest = () => ask ? hung() : show('rest', 'idle', title('Pip is tidying.') + '<p>Keep this page open. It rings when Pip is not sure.</p>', tabs());
const refused = () => show('refused', 'idle', title('This phone was not let in.') + '<p>Reset the big screen to try again.</p>');

/* ------------------------------------------------------------- the call */
function incoming(a, fresh) {
  if (!joined || !a || closed.has(a.id)) return; seen[a.id] ??= fresh ? Date.now() : Date.now() - dial(a); if (!allowed) return;   // only a phone that was let in may ring, so the one on the big screen stays quiet while you use your own
  if (ask?.id === a.id || a.on_call) return;   // already ringing, on the call, or put away until you call back
  clearTimeout(incoming.t); incoming.t = setTimeout(() => { if (!closed.has(a.id)) { if (ask?.id === a.id) return; ask = a; a.missed ? hung('You missed the call.') : calling(); } }, Math.max(0, dial(a) - (Date.now() - seen[a.id])));
}
const own_ = a => a.home === PIP, home = a => homes.find(h => h.id === a.home), who = a => own_(a) ? 'Pip' : 'Another robot', it = a => own_(a) ? 'Pip' : 'the robot';
const where = a => own_(a) ? '' : `<p>This time you are the owner in another home: ${esc(home(a)?.name || 'a home with its own rule')}.</p>`;
const pic = (a, what) => { if (own_(a)) return what === 'away' ? 'clear' : what; const p = screen === 'ring' ? 'home2' : 'home'; $(`#pic i[data-p="${p}"]`).style.backgroundImage = `url(${portrait(what)})`; return p; };
function calling() {
  mine = null; show('ring', pic(ask, 'wait'), `${title(`${who(ask)} is calling.`)}${where(ask)}`, [['Answer', 'solid rings', pickUp], ['Not now', 'quiet', missed]]);
  ring(); timer = setTimeout(missed, 15000);     // nobody picked up: the robot keeps waiting, and you call back when you want
}
function pickUp() { if (!ask || screen === 'call') return; quiet(); inCall = true; post('/api/accept', { ask: ask.id, name: NAME }).catch(() => {}); question(); speak(`${ask.question}`); }
function missed() { quiet(); post('/api/missed', { ask: ask.id, name: NAME }).catch(() => {}); ask.missed = true; hung('You missed the call.'); }
function hangUp() { hush(); inCall = false; post('/api/call', { ask: ask.id, state: 'ended' }).catch(() => {}); hung(); }   // ends the call, decides nothing
function hung(t = 'The call ended.') {           // the question goes away with the call. It comes back only when you call back
  const a = ask, call = [`Call ${own_(a) ? 'Pip' : 'it'} back`, 'solid', pickUp];
  show('hung', pic(a, 'wait'), title(t) + `<p>${own_(a) ? 'Pip' : 'The robot'} stopped and is waiting. Nothing is decided.</p>`, own_(a) ? tabs(call) : [call]);
}
function question() {
  const a = ask, [keep, other] = a.options;
  show('call', pic(a, 'eyes'), `<p class="order">${own_(a) ? 'You said' : 'The order was'}: “${esc(a.task)}”</p>${title(a.question)}<p id="heard" role="status">${esc(a.why)}</p>`, [[keep.label, 'solid', () => answer(keep)], [other.label, 'line', () => answer(other)], ['Hang up', 'quiet', hangUp]]);
}
async function answer(option) {
  const a = ask; if (!a) return; document.querySelectorAll('.acts button').forEach(b => { b.disabled = true; }); hush();
  try { mine = { ask: a.id, label: option.label }; closed.add(a.id); await post('/api/answer', { ask: a.id, option: option.id, name: NAME }); if (own_(a)) { told = option.id === 'keep' ? 'kept' : 'away'; said.clear(); } inCall = false; ask = null; if (mine?.ask === a.id && !['share', 'done'].includes(screen)) { last = { home: a.home, own: own_(a), keep: option.id === 'keep' }; done(`You said: ${lower(option.label)}.`, own_(a) ? 'Pip is doing that now.' : 'The robot is doing that now.', false, pic(a, 'wait')); } }
  catch (e) { inCall = false; ask = null; if (e.status === 409) done('Somebody already answered.', 'That question is closed.'); else { closed.delete(a.id); mine = null; ask = a; question(); $('#heard').textContent = 'That did not go through. Please tap again.'; } }
}
/* ------------------------------------------- messages: you tap, Pip answers */
const fill = () => { const l = $('#thread'); if (!l) return; l.innerHTML = thread.map(m => `<li class="${m.who === 'owner' ? 'me' : m.who === 'robot' ? 'pip' : 'note'}">${esc(m.text)}</li>`).join(''); l.scrollTop = l.scrollHeight; };
const ready = () => { const now = ask && own_(ask) ? 'asked' : told, fits = talk.filter(t => (t.when === now || t.when === 'after' && ['kept', 'away'].includes(now)) && (t.id !== 'order' || desk && parent.document.body.dataset.on !== '1')), left = fits.filter(t => !said.has(t.id)); if (left.length) return left; said.clear(); return fits; };   // what you can say now. Once everything is said, it starts again
function chat() {                                // the same thread the calls are written into
  const a = ask && own_(ask) ? ask : null;
  show('chat', a ? 'wait' : 'idle', `<div class="top"><h1 tabindex="-1">Pip</h1>${desk ? '' : '<button class="quiet">Back</button>'}</div><ul id="thread" aria-label="Messages"></ul><div id="ready" role="group" aria-label="Say something"></div>`, a ? [[a.options[0].label, 'solid half', () => answer(a.options[0])], [a.options[1].label, 'line half', () => answer(a.options[1])]] : []);
  if (!desk) $('#sheet .top button').onclick = rest; chips(); fill();
}
function chips() {
  const box = $('#ready'); if (!box) return; box.innerHTML = ready().map(t => `<button class="chip" data-say="${t.id}">${esc(t.say)}</button>`).join('');
  box.onclick = async e => { const id = e.target.dataset.say; if (!id || tooSoon()) return; said.add(id); chips(); try { await post('/api/talk', { say: id }); if (id === 'order') parent.postMessage({ ribotaOrder: 1 }, location.origin); } catch { thread.push({ who: 'note', text: 'That did not go through. Please try again.' }); fill(); } };
}
const shut = () => (({ ring: missed, call: hangUp, share: () => keepIt?.() })[screen] || rest)();   // the cross on the phone: not now, hang up, or keep it private. Never a yes
function readForum() { show('forum', 'idle', '<div id="forum"></div>'); board = forum($('#forum'), send_, rest); board.set(posts); }

/* ------------------------------------------------------------ afterwards */
function shareIt(e) {
  show('share', 'after', `${title('Share it with other homes?')}<label>They would get this sentence. You can change it.<textarea rows="2" maxlength="140">${esc(e.text)}</textarea></label>`,
    [['Share it', 'solid', () => send(true)], ['Keep it private', 'line', () => send(false)]]);
  keepIt = () => send(false); const box = $('textarea'), yes = $('.acts .solid'); box.oninput = () => { yes.disabled = !box.value.trim(); };   // an empty sentence cannot be shared
  const send = async share => { const text = $('textarea').value; document.querySelectorAll('.acts button').forEach(b => { b.disabled = true; });
    try { await post('/api/share', { ask: e.ask, share, text }); if (screen === 'share') done(share ? 'You shared it.' : 'Kept private.', share ? 'Homes with their own rule are being checked first.' : 'Only your robot knows.', false); } catch { done('That question is closed.', 'Your answer stayed in your home.'); } };
}
function done(t, p, button = true, shown = pic(last, last.keep ? 'after' : 'away')) { show('done', shown, title(t) + `<p>${esc(p)}</p>`, button ? [['Done', 'solid', rest]] : []); }

const on = {
  ask: e => incoming(e.ask, true),
  phones: () => beat(),
  answer: e => { closed.add(e.ask); if (mine?.ask === e.ask) return; if (ask?.id === e.ask) { quiet(); hush(); ask = null; done('Somebody already answered.', `They said: ${lower(e.option.label)}.`); } },
  call: e => { if (ask?.id === e.ask && screen === 'ring') { quiet(); ask = null; rest(); } },
  share_ask: e => { if (mine?.ask === e.ask) soon(1600, () => shareIt(e)); },
  learned: e => { if (!mine) return; mine = null; soon(e.local ? 1600 : 600, () => e.local ? done(last.own ? 'This stays in your home.' : 'This stays in their home.', e.why) : done(`${e.homes.length} other ${e.homes.length === 1 ? 'home' : 'homes'} just learned that.`, `${e.apart.length ? `${e.apart.length} with their own rule still ask. ` : ''}These are demo homes.`)); },
  chat: e => { if (e.home === PIP) { thread.push({ who: e.who, text: e.text }); fill(); } },
  forum: e => { if (!e.post) return; posts = [e.post, ...posts.filter(p => p.id !== e.post.id)]; if (screen === 'forum') board.put(e.post); },
  reset: () => { if (!desk) return location.reload(); run++; clearTimeout(incoming.t); quiet(); hush(); ask = mine = null; seen = {}; closed = new Set(); inCall = allowed = false; told = 'idle'; said.clear(); rest(); }
};
async function beat() {                          // every four seconds: "this phone is still here"
  if (!joined) return;
  try {
    const s = await (await get('/api/state?phone=' + me)).json(); homes = s.homes; $('#true').textContent = ''; posts = s.forum || []; const first = !talk.length; talk = s.talk || []; if (first) chips(); const t = s.chat?.[PIP] || []; if (t.length !== thread.length || t.at(-1)?.text !== thread.at(-1)?.text) { thread = t; fill(); }
    const p = await (await get('/api/phones?phone=' + me)).json(); allowed = p.you === true;
    if (screen === 'check' && p.you === true) rest(); if (p.you === false && ['check', 'rest'].includes(screen)) refused();
    if (s.ask && p.you) incoming(s.ask, false);
  } catch { $('#true').textContent = 'Lost the big screen. Trying again.'; }
}
function listen() { events(e => on[e.kind]?.(e)); }
setInterval(beat, 4000); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && beat());
addEventListener('pagehide', () => {            // a page that closes hangs up and says goodbye, so the big screen does not wait for a phone that is gone
  if (ALONE) return; const tell = (path, data) => navigator.sendBeacon(at(path), new Blob([JSON.stringify(data)], { type: 'application/json' }));
  if (inCall && ask) tell('/api/call', { ask: ask.id, state: 'ended' }); if (joined) tell('/api/gone', { phone: me });
});
if (desk) { document.body.dataset.desk = 1; joined = true; rest(); beat(); listen(); addEventListener('keydown', e => { if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && (e.key === 'Escape' || !e.target.matches('textarea') && /^[a-z0-9]$/i.test(e.key))) parent.postMessage({ ribotaKey: e.key }, location.origin); });
  addEventListener('message', e => { if (e.origin === location.origin && e.source === parent) ({ back: pickUp, chat, close: shut })[e.data?.ribotaDo]?.(); });   // the buttons next to the phone on the big screen
} else start();   // the keys of the big screen also work while this phone has the keyboard
