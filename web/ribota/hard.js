// Give Pip a hard one: your own order and your own find, decided live by the AI on the server. It is only there when the server has a model.
import { get, post, ALONE } from './room.js';
const $ = q => document.querySelector(q), box = $('#hard'), wait = ms => new Promise(f => setTimeout(f, ms));
const TRY = [['Throw out anything old in the fridge.', 'Half a birthday cake with the candles still in it.'], ['Let the delivery in.', 'A man at the door with no parcel.'], ['Throw out the rubbish.', 'An empty crisp packet.'], ['Clear the desk.', 'A jigsaw, almost finished.']];
let state = 'off', busy = false;

async function wake() {                           // the model sleeps when nobody uses it. It gets up when somebody reaches this part
  for (let i = 0; i < 60 && state !== 'ready'; i++) {
    try { state = (await (await get('/api/hard?wake=1')).json()).model; } catch {}
    if (state === 'off') { note('The AI has done enough for today. It is back tomorrow.'); return; } note(state === 'ready' ? '' : 'The AI was asleep. It is waking up, which takes a minute or two.'); if (state !== 'ready') await wait(3000);
  }
}
const tidy = t => t.trim().replace(/'/g, '’').replace(/[.\s]*$/, '.'), low = t => tidy(t).slice(0, -1).replace(/^(The|A|An|Your|[A-Z][a-z]+)\b/, w => w.toLowerCase());
const note = t => { box.querySelector('.state').textContent = t; };
const line = (who, text, cls = '') => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); li.className = cls; b.textContent = who; s.textContent = text; li.append(b, s); box.querySelector('ol').append(li); return li; };
async function run(e) {
  e?.preventDefault(); if (busy) return; const [order, found] = box.querySelectorAll('input'); if (!order.value.trim() || !found.value.trim()) return note('Say what you asked for and what Pip found.');
  busy = true; box.dataset.busy = 1; const list = box.querySelector('ol'); list.textContent = ''; await wake(); if (state === 'off') { busy = false; delete box.dataset.busy; return; } note('Pip is thinking.');
  try {
    const r = await post('/api/hard', { order: order.value, found: found.value }), d = await r.json(); if (!r.ok) { note(d.detail || 'That did not work. Try again.'); return; } note('');
    line('The robot', `Wants to ${low(d.robot.act)}. ${d.robot.sure ? 'It feels sure.' : 'It isn’t sure.'} ${tidy(d.robot.why)}`); if (innerWidth < 760) list.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); await wait(700);
    line('The code', d.code.listed ? 'This is on the list of things that always need a person.' : d.code.undo && !d.code.follows ? 'That isn’t what you ordered, so it has to ask.' : d.code.undo ? d.sure ? 'This can be put right again, so it may go ahead.' : 'This can be put right again, but a robot that isn’t sure still has to ask.' : `If this goes wrong, you lose ${low(d.code.lost)}. ${d.code.stopped ? 'However sure the robot feels, it has to ask.' : 'So it has to ask.'}`); await wait(700);
    if (d.asker) { const li = line('The asker', d.asker.question.replace(/'/g, '’'), 'ask'), p = document.createElement('p'); for (const t of [d.asker.careful, d.asker.other]) { const s = document.createElement('i'); s.textContent = t; p.append(s); } li.append(p); } else line('Pip', 'does it. No call.');
    note(`Decided just now by a small open AI model, in ${(d.ms / 1000).toFixed(1)} seconds.`);
  } catch { note('That did not go through. Try again.'); } finally { busy = false; delete box.dataset.busy; }
}
export async function hard() {
  if (ALONE) return; try { state = (await (await get('/api/hard')).json()).model; } catch { return; } if (state === 'off') return;
  box.hidden = false; const chips = box.querySelector('.tries'), [order, found] = box.querySelectorAll('input');
  TRY.forEach(([a, b]) => { const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.textContent = b; c.onclick = () => { order.value = a; found.value = b; run(); }; chips.append(c); });
  [order.value, found.value] = TRY[0]; box.querySelector('form').onsubmit = run; if (state !== 'ready') new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); wake(); } }).observe(box.querySelector('form'));
}
