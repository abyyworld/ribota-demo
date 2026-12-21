// Every sound in Pip's room, made here from noise and tones, so there is nothing to license. Cues follow the film's own clock.
let ctx, out, hiss, quietNow = false;
const now = () => ctx.currentTime;
export function wake() {                         // must run inside a click
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = quietNow ? 0 : 1; out.connect(ctx.destination);
  const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let v = 0;
  for (let i = 0; i < n; i++) { v = (v + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; } hiss = b;
  const room = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(); room.buffer = b; room.loop = true; low.frequency.value = 520; g.gain.setValueAtTime(0, now()); g.gain.linearRampToValueAtTime(.055, now() + 2);
  room.connect(low).connect(g).connect(out); room.start(); hum = g; music();
}
let hum = null, calm = false; const breathe = () => hum?.gain.setTargetAtTime(calm || document.hidden ? 0 : .055, now(), .6); document.addEventListener('visibilitychange', breathe);
export function rest(yes) { calm = yes; breathe(); }   // the quiet room is only heard while something is going on, so the browser tab does not show a loudspeaker for ever
export function mute(yes) { quietNow = yes; if (ctx) out.gain.setTargetAtTime(yes ? 0 : 1, now(), .05); }
function tone(f, { at = 0, long = 1.2, loud = .12, type = 'sine', attack = .006 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + at; o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + long); o.connect(g).connect(out); o.start(t); o.stop(t + long + .05);
}
const bell = (f, o = {}) => { tone(f, o); tone(f * 2.76, { ...o, loud: (o.loud || .12) * .28, long: (o.long || 1.2) * .45 }); };
const make = {
  motor(long = 1, pitch = 1) {                   // small joints turning
    const o = ctx.createOscillator(), p = ctx.createBiquadFilter(), g = ctx.createGain(), t = now(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95 * pitch, t); o.frequency.linearRampToValueAtTime(165 * pitch, t + long * .4); o.frequency.linearRampToValueAtTime(88 * pitch, t + long);
    p.type = 'bandpass'; p.frequency.value = 900; p.Q.value = 1.4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .12); g.gain.setValueAtTime(.05, t + long - .18); g.gain.linearRampToValueAtTime(0, t + long); o.connect(p).connect(g).connect(out); o.start(t); o.stop(t + long + .05);
  },
  knock(loud = .5) { const s = ctx.createBufferSource(), p = ctx.createBiquadFilter(), g = ctx.createGain(), t = now(); s.buffer = hiss; p.frequency.value = 900; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.001, t + .14); s.connect(p).connect(g).connect(out); s.start(t, Math.random() * 3, .2); tone(170, { long: .13, loud: loud * .3 }); },
  hand() { bell(523.25, { long: 2.2, loud: .16 }); bell(783.99, { at: .16, long: 2.6, loud: .16 }); },      // the one clear hit: Pip needs a person
  yes() { bell(659.25, { long: .9, loud: .1 }); bell(987.77, { at: .09, long: 1.2, loud: .1 }); },
  learned(i = 0) { bell([392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5][i % 8], { long: .9, loud: .06 }); },
  asks() { bell(349.23, { long: 1.3, loud: .08 }); },
  away() { tone(62, { long: 1.6, loud: .2, attack: .5 }); }
};
export const play = (name, ...a) => { if (ctx && !quietNow && ctx.state === 'running') make[name]?.(...a); };

/* Quiet music under the whole story: four warm chords and a few bell notes, made here, so there is nothing to license.
   It steps back while the phone rings or someone speaks. */
let bed = null, bedOn = true;
const CHORDS = [[174.61, 220, 261.63, 329.63], [146.83, 220, 261.63, 349.23], [116.54, 233.08, 293.66, 349.23], [130.81, 196, 261.63, 329.63]];   // Fmaj7, Dm, Bbmaj7, C
const NOTES = [523.25, 587.33, 659.25, 783.99, 880];
function music() {
  bed = ctx.createGain(); bed.gain.value = 0; bed.gain.linearRampToValueAtTime(.32, now() + 4); const soft = ctx.createBiquadFilter(); soft.frequency.value = 1300; bed.connect(soft).connect(out);
  let bar = 0, next = now() + .5;
  const pad = (f, t, long) => { for (const d of [-3, 3]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = d;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.022, t + 1.6); g.gain.setValueAtTime(.022, t + long - .4); g.gain.linearRampToValueAtTime(0, t + long + 1.8); o.connect(g).connect(bed); o.start(t); o.stop(t + long + 2); } };
  const pluck = (f, t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.035, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 2.4); o.connect(g).connect(bed); o.start(t); o.stop(t + 2.5); };
  const plan = () => {                         // a little ahead of time, so a busy page never makes it stutter
    while (next < now() + 6) { CHORDS[bar % 4].forEach(f => pad(f, next, 4)); for (let b = 0; b < 4; b++) if (Math.random() < .45) pluck(NOTES[Math.floor(Math.random() * NOTES.length)], next + b + (Math.random() < .3 ? .5 : 0)); next += 4; bar++; }
  };
  plan(); setInterval(() => ctx.state === 'running' && plan(), 2000);
}
export function duck(yes) { if (bed) bed.gain.setTargetAtTime(yes || !bedOn ? .06 : .32, now(), .5); }   // under the ring and the voice
