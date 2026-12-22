// One canvas draws everything behind the words: the yellow light, Pip, and Pip made of dots.
// Every film picture holds the colours on top and, below, how see-through they are, so the light can move behind Pip.
// film.json lists the parts. A part is a video or, until it is here, a still. Loops wait for a person for as long as it takes.

const again = async (f, tries = 4) => { for (;;) try { return await f(); } catch (e) { if (!--tries) throw e; await new Promise(ok => setTimeout(ok, 700)); } };
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const ease = (now, to, speed, dt) => Math.abs(to - now) < .002 ? to : now + (to - now) * (1 - Math.exp(-speed * dt));

const LOOK = `precision highp float;
uniform vec2 r, car; uniform float t, d, z, sun, dots, k, rings, scrolled, wide, gone, soft; uniform vec4 boxA, boxB; uniform sampler2D A, B;
const vec3 DAY = vec3(.929, .941, .953), INK = vec3(.082, .090, .102), SUN = vec3(1., .80, .22), HOT = vec3(1., .69, .02);
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float silk(vec2 px) {                              // a slow ribbon of light that keeps away from the words
  vec2 p = px / r.y * 1.15; p.y -= scrolled * .5; vec2 q = p + .75 * vec2(n(p * 1.1 + t * .1), n(p * 1.1 + 7. - t * .08));
  float a = n(q * 1.25 + vec2(t * .05, 0.)), b = n(q * 2. + 9.), v = pow(1. - abs(a * 2. - 1.), 3.6) * (.55 + .6 * b); vec2 f = px / r;
  return v * mix(1. - .86 * smoothstep(.32, .2, f.y), mix(.12, 1., smoothstep(.36, .68, f.x)), wide);
}
vec4 look(sampler2D s, vec4 b, vec2 px) {          // colour over the page colour, and how much of it there is
  vec2 u = (px - b.xy) / b.zw; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return vec4(DAY, 0.);
  float a = texture2D(s, vec2(u.x, .5 + clamp(u.y * .5, .001, .499))).r; a *= smoothstep(0., .05, u.x) * smoothstep(1., .985, u.x);
  vec3 c = texture2D(s, vec2(u.x, clamp(u.y * .5, .001, .499))).rgb; float q = smoothstep(.05, .30, a) * clamp((a - .05) / .95, 0., 1.) / max(a, .001); return vec4(DAY + (c - DAY) * q, a * q);   // the faint end of a shadow fades out instead of stopping
}
vec4 film(vec2 px, float key) { return k >= 1. ? look(A, boxA, px) : key < k ? look(A, boxA, px) : look(B, boxB, px); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, r.y - gl_FragCoord.y), cell = (floor(px / z) + .5) * z; float off = length(px - cell);
  float light = smoothstep(.02, .95, silk(px)) * sun; vec3 page = mix(DAY, mix(SUN, vec3(1., .93, .66), .35), light * .9);
  float grain = z * .36 * smoothstep(.05, .8, silk(cell)) * sun; page = mix(page, HOT, .75 * (1. - smoothstep(grain - .7 * d, grain + .7 * d, off)) * step(.4 * d, grain));
  float far = distance(cell, car) / r.y, wave = 0.;
  if (rings > 0.) { float w = fract(t / 2.4) * 1.25, w2 = fract(t / 2.4 + .5) * 1.25; wave = (smoothstep(.10, 0., abs(far - w)) * (1. - w / 1.25) + smoothstep(.10, 0., abs(far - w2)) * (1. - w2 / 1.25)) * rings;
    float ring = z * .40 * wave; page = mix(page, HOT, (1. - smoothstep(ring - .7 * d, ring + .7 * d, off)) * step(.5 * d, ring)); }
  float turn = h(cell) * .55 + .45 * clamp(cell.x / r.x, 0., 1.), key = turn; vec4 c = film(px, key), s = film(cell, key);
  float low = soft > 0. ? smoothstep(r.y - soft, r.y - soft * 1.9, px.y) : 1.; c.a *= low; s.a *= low;
  vec3 real = mix(page, c.rgb + (1. - c.a) * (page - DAY), step(.003, c.a));
  vec3 own = s.a > .05 ? clamp((s.rgb - (1. - s.a) * DAY) / s.a, 0., 1.) : DAY; float dark = 1. - dot(own, vec3(.3, .59, .11)), red = step(.42, own.r) * step(own.g * 1.75, own.r), body = smoothstep(.45, .9, s.a);
  float rad = z * mix(.34 * s.a, mix(clamp(.13 + .40 * pow(dark, .8), .16, .47), .44, red), body) * (1. - gone) + z * .1 * wave * body;
  vec3 tint = mix(mix(INK, vec3(.89, .20, .09), red), HOT, clamp(wave * 1.6, 0., 1.) * (1. - red) * body); vec3 dotted = mix(page, tint, (1. - smoothstep(rad - .6 * d, rad + .6 * d, off)) * step(.35 * d, rad) * mix(.55, 1., body));
  float on = clamp(dots * 1.7 - far * .55, 0., 1.); on = smoothstep(.15, .85, on + (turn - .5) * .25 * step(.001, dots) * step(dots, .999)); if (dots >= .999) on = 1.; if (dots <= .001) on = 0.;
  gl_FragColor = vec4(mix(real, dotted, on), 1.);
}`;

export class Film {
  constructor(canvas) {
    Object.assign(this, { canvas, parts: {}, now: null, old: null, hold: null, lean: 0, leaning: 0, dots: 0, dotted: 0, rings: 0, ringing: 0, sun: 1, sunny: 1, gone: 0, going: 0, seen: true, room: () => 1, onclip: () => {}, ontime: () => {}, place: null });
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.paint(canvas);
    new IntersectionObserver(e => { this.seen = e[0].isIntersecting; }).observe(canvas);
    const tick = ms => { this.draw(ms); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }

  paint(c) {
    const g = this.g = c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!g) return;
    const make = (kind, text) => { const s = g.createShader(kind); g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s)); return s; }, p = g.createProgram();
    g.attachShader(p, make(g.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0, 1); }')); g.attachShader(p, make(g.FRAGMENT_SHADER, LOOK)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const at = {}; this.set = (n, ...v) => { at[n] ??= g.getUniformLocation(p, n); g[`uniform${v.length}f`](at[n], ...v); }; g.uniform1i(g.getUniformLocation(p, 'A'), 0); g.uniform1i(g.getUniformLocation(p, 'B'), 1);
    this.tex = [0, 1].map(i => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, 1, 2, 0, g.RGB, g.UNSIGNED_BYTE, new Uint8Array([237, 240, 243, 0, 0, 0, 0, 0])); return t; });
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.g = null; }); c.addEventListener('webglcontextrestored', () => { this.paint(c); this.fresh = null; });
  }

  async load(url, first, progress = () => {}) { // one picture is enough to look at, the first parts are enough to start, the endings arrive while you watch
    const { parts } = await (await again(() => fetch(url))).json(), base = new URL('.', url).href, names = Object.keys(parts), pictures = {}; let done = 0;
    for (const n of names) this.parts[n] = { ...parts[n], name: n, image: null, video: null };
    const picture = n => pictures[n] ??= again(() => load(base + parts[n].still)).then(i => { this.parts[n].image = i; }), whole = n => Promise.all([picture(n), this.still || !parts[n].video ? 0 : this.clip(this.parts[n], base + parts[n].video).catch(() => {})]);
    await picture(first[0]); progress(0);
    await Promise.all(first.map(async n => { await whole(n); progress(++done / first.length); }));
    this.rest = (async () => { await Promise.all(names.map(n => picture(n).catch(() => {}))); for (const n of names) if (!first.includes(n)) await whole(n).catch(() => {}); })();
  }

  async clip(part, url) {                        // the whole file is kept in memory, so the wifi can drop
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.loop = !!part.loop;
    v.src = URL.createObjectURL(await again(async () => { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.blob(); }));
    await new Promise((ok, no) => { v.oncanplaythrough = ok; v.onerror = no; v.load(); });
    v.onended = () => this.now?.part === part && this.ended(part); part.video = v; this.onclip(part);
    if (this.now?.part === part) this.play(part.name, 0);   // it was showing as a picture until now
  }

  time() { const n = this.now; return !n ? 0 : n.part.video ? n.part.video.currentTime : (performance.now() - n.at) / 1000; }

  play(name, dissolve = 0) {                     // the parts follow each other without a cut. Where they don't, Pip turns into dots, the dots change, and Pip is back
    const part = this.parts[name]; if (!part) return;
    clearTimeout(this.timer); const last = this.now?.part.video;
    if (this.now && dissolve && !this.still && this.source(this.now.part)) { this.old = { part: this.now.part, frozen: this.grab(this.now.part) }; this.freshOld = true; this.mixAt = performance.now(); this.mix = dissolve; } else this.old = null;
    if (last) { last.pause(); if (last !== part.video) last.currentTime = 0; }   // rewound now, so it never shows its old end when it plays again
    this.now = { part, at: performance.now() }; this.fresh = null;
    if (part.video) { if (part.video.currentTime) part.video.currentTime = 0; this.roll(part); }
    else if (!part.loop) this.timer = setTimeout(() => this.ended(part), part.seconds * 1000);
  }

  // A phone saving its battery may refuse to play until somebody taps. If it still refuses then, the story goes on in pictures.
  roll(part) { part.video.play().catch(e => { if (e.name !== 'NotAllowedError' || this.now?.part !== part) return; if (!this.woken) { this.refused = true; return; } for (const p of Object.values(this.parts)) p.video = null; this.play(part.name); }); }
  wake() { this.woken = true; if (this.refused) for (const { video: v } of Object.values(this.parts)) v?.play().then(() => { if (this.now?.part.video !== v) { v.pause(); v.currentTime = 0; } }).catch(() => {}); }   // must run inside a click

  ended(part) { if (part.then) this.play(part.then); }
  holdAt(seconds) { this.hold = seconds; }     // Pip's hand stays above the car until the robot has really made up its mind
  release() { this.hold = null; if (this.now?.part.video?.paused && !this.frozen) this.roll(this.now.part); }
  freeze(name, seconds) { this.frozen = true; const part = this.parts[name]; this.now = { part, at: performance.now() }; this.old = null; this.fresh = null; if (part.video) { part.video.pause(); part.video.onseeked = () => { this.fresh = null; }; part.video.currentTime = seconds; } }   // for pictures: #at=find,3.4

  source(part) { return part.video || part.image; }   // a part only gets its video once all of it is here
  grab(part) { const s = this.source(part), c = document.createElement('canvas'); c.width = s.videoWidth || s.naturalWidth; c.height = s.videoHeight || s.naturalHeight; c.getContext('2d').drawImage(s, 0, 0); return c; }

  box(part, W, H) {                              // where the 16:10 picture lies on the page, in CSS pixels
    const close = part.name === 'hero', tall = W / H < .95, low = Math.min(1, H / 700);
    if (tall) { const h = close ? Math.min(H * .74, W * 1.62) : Math.min(H * .66, W * 1.44), w = h * 1.6; return [W * (close ? .60 : .60) - w * (close ? .745 : .655), H - h - (close ? 78 : 36) * low + (close ? h * .06 : 0), w, h]; }
    const h = Math.max(H, W * .56), w = h * 1.6, right = Math.max(0, W - w) * .35; return [W - w - right - this.leaning * Math.max(0, W * .655 + (w - W) * .1 - W * (this.room() - .16)), (H - h) * .85, w, h];
  }
  spot(q) { const b = this.view; return b && q ? [b[0] + q[0] * b[2], b[1] + q[1] * b[3]] : null; }   // a place in the picture as a place on the page

  draw(ms) {
    const n = this.now, g = this.g; if (!n || !this.source(n.part)) return;
    const v = n.part.video, time = this.time(); if (this.hold !== null && v && !v.paused && time >= this.hold) v.pause();
    this.ontime(n.part.name, time); if (!g || !this.seen) return;
    const gap = ms - (this.last || ms); if (gap < 400) this.pace = (this.pace || 16) * .97 + gap * .03; if (this.pace > 30 && (this.fine ??= 1) > .5) { this.fine *= .8; this.pace = 16; }   // a slow computer gets fewer pixels, not fewer pictures
    const dt = Math.min(.05, gap / 1000), c = this.canvas, W = c.clientWidth, H = c.clientHeight; this.last = ms; if (!W || !H) return;
    const go = (a, b, s) => { this[a] = this.still ? this[b] : ease(this[a], this[b], s, dt); }; go('leaning', 'lean', 4.5); go('dotted', 'dots', 3); go('ringing', 'rings', 4); go('sunny', 'sun', 1.6); go('going', 'gone', 3.4);
    const d = Math.min(devicePixelRatio || 1, W > 1500 ? 1.25 : 1.6) * (this.fine || 1), w = Math.round(W * d), hh = Math.round(H * d); if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; g.viewport(0, 0, w, hh); }
    const up = (i, s) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, this.tex[i]); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, s); };
    if (this.old && this.freshOld) { up(1, this.old.frozen); this.freshOld = false; }
    const s = this.source(n.part); if (this.fresh !== s || v && !v.paused || v?.currentTime !== this.shownAt) { if (!v || v.readyState >= 2) { up(0, s); this.fresh = s; this.shownAt = v?.currentTime; } }
    const k = this.old ? Math.min(1, (performance.now() - this.mixAt) / this.mix) : 1; if (k >= 1) this.old = null; const via = k < 1 ? Math.min(1, Math.min(k, 1 - k) * 3.2) : 0;
    const box = this.view = this.box(n.part, W, H), was = this.old ? this.box(this.old.part, W, H) : box, at = this.spot(this.place) || [W * .6, H * .8], cut = Math.min(1, Math.max(0, (k - .3) / .4)), px = x => x * d;
    this.set('r', w, hh); this.set('d', d); this.set('t', this.still ? 20 : 20 + ms / 1000); this.set('z', Math.max(6, Math.min(9, W / 160)) * d); this.set('sun', this.sunny); this.set('dots', Math.max(this.dotted, via)); this.set('k', this.old ? cut : 1); this.set('rings', this.still ? 0 : this.ringing);
    this.set('scrolled', 0); this.set('wide', W / H < .95 ? 0 : 1); this.set('gone', this.going); this.set('soft', W / H < .95 ? px(n.part.name === 'hero' ? 74 : 34) : px(this.fade || 0)); this.set('car', at[0] * d, at[1] * d); this.set('boxA', ...box.map(px)); this.set('boxB', ...was.map(px));
    if (this.still) { const now = [w, hh, n.part.name, box, this.dotted, this.sunny, this.going, at].join(); if (now === this.same && !this.old) return; this.same = now; }   // nothing moves, so nothing is drawn again
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
}
