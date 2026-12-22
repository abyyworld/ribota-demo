// One door to the server. Each visitor has a room of their own there, so strangers never answer each other's robots; on your own computer there is one room.
// The public page has no server at all: it runs the same rules in the browser (alone.js), and the phone on the screen shares them.
const q = new URLSearchParams(location.search), local = /^(localhost|[\d.]+|\[?::1\]?)$/.test(location.hostname), name = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
export const ALONE = !!document.querySelector('meta[name="ribota-alone"]'), PRIVATE = ALONE || !local, query = q;
let room = q.get('room') || '', inside = null;
if (!ALONE && !room && !local && !location.pathname.startsWith('/phone')) { room = sessionStorage.getItem('ribota-room') || name(); sessionStorage.setItem('ribota-room', room); }
if (ALONE) inside = (parent !== window && parent.ribotaServer) || (window.ribotaServer = (await import('./alone.js')).serve(await (await fetch(new URL('alone.json', import.meta.url))).json()));
export const at = path => room ? `${path}${path.includes('?') ? '&' : '?'}room=${room}` : path;
export const PHONE = ALONE ? 'phone.html' : '/phone';
export const get = path => inside ? inside.call(path) : fetch(at(path));
export const post = (path, data = {}) => inside ? inside.call(path, data) : fetch(at(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
export function events(tell, lost = () => {}) {
  if (inside) { const stop = inside.listen(tell); addEventListener('pagehide', stop); return; }
  const es = new EventSource(at('/api/events')); es.onmessage = m => tell(JSON.parse(m.data)); es.onerror = () => lost(es);
}
