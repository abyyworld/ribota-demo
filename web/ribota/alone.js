// The public page has no server, so this runs the same rules inside the visitor's own browser: nothing is sent anywhere.
// It mirrors handup/server.py for the toy cars. Nothing here answers or shares by itself: only a person's tap does.
const LOOK = 2000, wait = ms => new Promise(f => setTimeout(f, ms)), PIP = 'h03';
const clock = (m = 0) => new Date(Date.now() - m * 6e4).toTimeString().slice(0, 5), now = () => Date.now() / 1000;
export function serve(data) {                    // data: the homes, which of them have a game out, Pip's earlier messages and the forum, from tools/public.py
  const heard = new Set(), strict = h => !!h.rule, home = id => data.homes.find(h => h.id === id), reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
  let s, run = 0; const fresh = () => { s = { ask: null, rule: null, left: new Set(data.cars), phones: new Map(), box: null, n: 0, busy: false, chat: data.chat.map(([m, who, text]) => ({ who, text, clock: clock(m) })), forum: data.forum.map(p => structuredClone({ ...p, at: now() - p.ago * 60 })) }; run++; }; fresh();
  const tell = (kind, e = {}) => { const copy = JSON.stringify({ kind, ...e }); setTimeout(() => heard.forEach(f => f(JSON.parse(copy)))); }, phones = () => [...s.phones.values()].filter(Boolean).length;
  async function find(h) {
    const r = run, item = { kind: 'castle', label: `${h.game} left out on the floor` }; s.busy = true; tell('pick', { home: h.id, item }); await wait(LOOK); if (r !== run) return; s.busy = false; s.left.delete(h.id);
    if (s.rule && !strict(h)) return tell('act', { home: h.id, item, by: 'memory', why: s.rule.text });
    s.ask = { id: `a${run}-${++s.n}`, home: h.id, item, task: 'Put the toys away.', plan: 'leave them out and tidy around them', question: `${h.child} may still want to play with these ${h.game}. Put them away?`,
      why: s.rule ? `This home has its own rule: “${h.rule}”` : h.id === PIP ? 'Your little boy was playing here a moment ago.' : 'They look set out on purpose, not dropped.', options: [{ id: 'keep', label: 'Leave them' }, { id: 'other', label: 'Put them away' }] };
    tell('ask', { ask: s.ask }); line(h.id, 'robot', `My plan: ${s.ask.plan}. ${s.ask.question}`);
  }
  const line = (id, who, text) => { const e = { who, text, clock: clock() }; if (id !== PIP) return; s.chat = [...s.chat, e].slice(-30); tell('chat', { home: id, ...e }); };
  const add = p => { p = { id: `p${s.forum.length + 1}`, at: now(), kind: null, uses: 0, mine: true, replies: [], picks: [], who: 'You', ...p }; s.forum = [p, ...s.forum]; tell('forum', { post: p }); };
  async function learn(a) {
    const r = run, text = 'Toys a child is still playing with stay out.', choice = new Promise(f => { s.box = { ask: a.id, choose: f }; }); tell('share_ask', { ask: a.id, home: a.home, text });
    const said = await choice; if (r !== run) return;       // it waits here for as long as the person takes
    if (!said.share) { line(a.home, 'note', `Saved for this home only: ${text}`); return tell('learned', { homes: [], apart: [], local: true, why: 'Saved for this home only. It was not shared.' }); }
    tell('review', { ask: a.id, home: a.home }); await wait(3000); if (r !== run) return;
    s.rule = { text: said.text || text }; const cars = [...s.left].map(home);
    tell('learned', { rule: s.rule, homes: cars.filter(h => !strict(h)).map(h => h.id), apart: cars.filter(strict).map(h => ({ home: h.id, why: `This home has its own rule: ${h.rule}` })) });
    add({ tag: 'taught', text: s.rule.text, uses: cars.filter(h => !strict(h)).length });
  }
  const api = {
    state: () => reply({ homes: data.homes, ask: s.ask && structuredClone(s.ask), chat: { [PIP]: structuredClone(s.chat) }, forum: structuredClone(s.forum), talk: data.talk, model: { ok: false } }),
    phones: (b, q) => reply({ n: phones(), pending: '', you: s.phones.get(q.get('phone')) ?? null }),
    device: b => { s.phones.set(b.phone, b.ok); tell('phones', { count: phones() }); return reply({ ok: true, n: phones() }); },
    join: () => reply({ ok: true }),
    next: b => {
      if (!phones() || s.ask || s.busy) return reply({}, 409);
      const pool = data.homes.filter(h => b.only ? b.among.includes(h.id) : strict(h) === !!b.own_rule && h.id !== PIP), with_ = pool.filter(h => s.left.has(h.id)), from = with_.length ? with_ : pool.filter(h => data.cars.includes(h.id));
      const h = b.own_rule ? [...from].sort((x, y) => /ask/i.test(y.rule) - /ask/i.test(x.rule))[0] : from[Math.floor(from.length / 2)]; if (!h) return reply({}, 409); find(h); return reply({ ok: true, home: h.id });
    },
    accept: b => open(b, a => { a.on_call = 'the owner'; tell('call', { ask: a.id, home: a.home, who: 'the owner' }); }),
    missed: b => open(b, a => { a.missed = true; tell('missed', { ask: a.id, home: a.home }); }),
    call: b => open(b, a => { delete a.on_call; tell('hangup', { ask: a.id, home: a.home }); }),
    answer: b => open(b, a => {
      const option = a.options.find(o => o.id === b.option); if (!option) return; s.ask = null; tell('answer', { ask: a.id, home: a.home, option, who: 'the owner', heard: b.heard || '' });
      line(a.home, 'owner', b.heard || option.label); line(a.home, 'robot', `Understood. I will ${option.label[0].toLowerCase()}${option.label.slice(1)}.`);
      if (strict(home(a.home)) || option.id !== 'keep') tell('learned', { homes: [], apart: [], local: true, why: strict(home(a.home)) ? 'This home has its own rule, so the answer stays here.' : 'It ends a child’s game, so other homes will still be asked.' }); else learn(a);
    }),
    share: b => { if (s.box?.ask !== b.ask) return reply({}, 409); const f = s.box.choose; s.box = null; f({ share: b.share === true, text: String(b.text || '').trim().slice(0, 140) }); return reply({ ok: true }); },
    talk: b => { const t = data.talk.find(x => x.id === b.say), r = run; if (!t) return reply({}, 404); line(PIP, 'owner', t.say); wait(700).then(() => r === run && line(PIP, 'robot', t.reply)); return reply({ ok: true }); },
    pick: b => { const p = s.forum.find(x => x.id === b.post), text = p?.picks?.[b.pick]; if (!text) return reply({}, 404); p.picks = []; p.replies.push({ who: 'You', text: text + '.' }); tell('forum', { post: p }); return reply({ ok: true }); },
    use: b => { const p = s.forum.find(x => x.id === b.post && x.kind); if (!p) return reply({}, 404); if (!p.used) { p.used = true; p.uses++; line(PIP, 'note', `From the forum, for this home: ${p.text}`); tell('forum', { post: p }); } return reply({ ok: true }); },
    reset: () => { fresh(); tell('reset'); return reply({ ok: true }); }
  };
  function open(b, f) { const a = s.ask; if (!a || a.id !== b.ask) return reply({}, 409); f(a); return reply({ ok: true }); }
  return { call: async (path, body = {}) => { const u = new URL(path, 'http://x'), f = api[u.pathname.split('/').pop()]; return f ? f(body, u.searchParams) : reply({}, 404); }, listen: f => { heard.add(f); return () => heard.delete(f); } };
}
