// Ringing and the robot's voice. The first tap turns sound on. A ring in an <audio> element still plays when an iPhone is set to silent.
let on = false, buzz = null, bell = null, silent = false;
export function silence(yes) { silent = yes; if (yes) { bell?.pause(); hush(); } }

function make() {                                // two tones beating, 1.1 s on, 0.9 s off: made here, no file
  const sr = 22050, n = sr * 2, pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) { const t = i / sr, k = t < 1.1 ? Math.min(1, t * 40, (1.1 - t) * 40) : 0; pcm[i] = k * (Math.sin(6.2832 * 440 * t) + Math.sin(6.2832 * 480 * t)) * .5 * (.6 + .4 * Math.sin(6.2832 * 20 * t)) * 30000; }
  const b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true); new Int16Array(b, 44).set(pcm);
  bell = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); bell.loop = true; bell.setAttribute('playsinline', '');
}
export function unlock() {                       // must run inside a tap
  on = true; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  try { if (!bell) make(); bell.muted = true; bell.play().then(() => { if (!buzz) bell.pause(); bell.currentTime = 0; bell.muted = false; }).catch(() => { bell.muted = false; }); } catch {}
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); speechSynthesis.getVoices(); } catch {}
  try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {}
}
export function ring() {
  quiet(); if (on && bell && !silent) { bell.muted = false; bell.currentTime = 0; bell.play().catch(() => {}); }
  const go = () => { try { navigator.vibrate?.([350, 180, 350]); } catch {} }; go(); buzz = setInterval(go, 2000);
}
export function quiet() { clearInterval(buzz); buzz = null; bell?.pause(); try { navigator.vibrate?.(0); } catch {} }
export const hush = () => { try { speechSynthesis.cancel(); } catch {} };
export function speak(text) {
  if (!on || silent || !('speechSynthesis' in window)) return; hush();
  const all = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)), u = window.__line = new SpeechSynthesisUtterance(text);
  const v = [/google uk english female/i, /serena/i, /martha/i, /\bkate\b/i, /samantha/i].map(p => all.find(x => p.test(x.name))).find(Boolean) || all.find(x => /en[-_]GB/i.test(x.lang)) || all[0];
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
  speechSynthesis.speak(u);
}
