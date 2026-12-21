// The forum: what other homes ask and share. The same list on the big screen and on a phone. You answer with a tap, and only a tap answers or takes over a rule.
const TAG = { asked: 'Question', taught: 'Shared rule', tip: 'Tip' }, esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ago = at => { const m = Math.max(0, Math.round((Date.now() / 1000 - at) / 60)); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 120 ? 'an hour ago' : `${Math.floor(m / 60)} hours ago`; };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function forum(box, post, close) {
  box.innerHTML = `<div class="top"><h1 tabindex="-1">Forum</h1><button class="icon" data-close aria-label="Close the forum" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><p>What other homes ask and share. These homes are made up. An answer you share shows up here too.</p><ul></ul>`;
  const list = box.querySelector('ul'); let posts = [], was = '';
  const card = p => `<li data-id="${p.id}" class="${p.mine ? 'mine' : ''}"><p class="who"><b>${esc(p.who)}</b> ${TAG[p.tag] || ''}, ${ago(p.at)}</p><p class="text">${esc(p.text)}</p>
    ${p.replies.length ? `<div class="replies">${p.replies.map(r => `<p class="${r.who === 'You' ? 'you' : ''}"><b>${esc(r.who)}</b> ${esc(r.text)}</p>`).join('')}</div>` : ''}
    ${p.picks?.length ? `<div class="picks">${p.picks.map((t, i) => `<button class="chip" data-pick="${i}">${esc(t)}</button>`).join('')}</div>` : ''}
    ${p.tag === 'taught' ? `<div class="row"><span>${count(p.uses, 'home uses', 'homes use')} it</span>${p.kind ? p.used ? '<span class="used">Pip uses it</span>' : '<button class="chip" data-use>Use it for Pip</button>' : ''}</div>` : ''}</li>`;
  const paint = () => { list.innerHTML = posts.map(card).join(''); };
  box.onclick = e => {
    const b = e.target.closest('button'), id = b?.closest('li')?.dataset.id; if (!b) return; if ('close' in b.dataset) return close();
    b.disabled = true; post(...('use' in b.dataset ? ['/api/use', { post: id }] : ['/api/pick', { post: id, pick: +b.dataset.pick }])).then(r => { if (!r.ok) b.disabled = false; }, () => { b.disabled = false; });
  };
  return { set: all => { const s = JSON.stringify(all); if (all && s !== was) { was = s; posts = all; paint(); } }, put: p => { const i = posts.findIndex(x => x.id === p.id); if (i < 0) posts = [p, ...posts]; else posts = posts.map(x => x.id === p.id ? p : x); paint(); }, focus: () => box.querySelector('h1').focus({ preventScroll: true }) };
}
