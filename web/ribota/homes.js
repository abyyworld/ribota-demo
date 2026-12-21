// The homes, drawn in the same dots as Pip. Grey: its robot has not met this yet. Black: it knows the answer. Yellow: it is asking a person.
const SHAPE = ['......#......', '.....###.....', '....#####....', '...#######...', '..#########..', '.###########.', '#############', '..#########..', '..##..r..##..', '..##.rrr.##..', '..##.rrr.##..', '..##.r.r.##..', '..##t...t##..'], N = SHAPE.length;
const DOTS = SHAPE.flatMap((row, y) => [...row].flatMap((c, x) => c === '.' ? [] : [[x, y, c]]));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), css = c => `rgb(${c.map(Math.round)})`, GREY = [160, 168, 176], INK = [21, 23, 26], HOT = [255, 176, 5], RED = [222, 48, 26], PALE = [203, 209, 215];
export const RATIO = 1;

// s: know 0..1, asks 0..1, far 0..1, toys 0..1, grow
export function house(g, x, y, size, s, t = 0) {
  const p = size / N, wall = css(mix(mix(GREY, INK, s.know), PALE, s.far)), bot = css(mix(mix(mix(GREY, INK, s.know), PALE, s.far), HOT, s.asks)), full = p * (.27 + .15 * Math.max(s.know, s.asks) - .06 * s.far);
  if (s.asks > .02) for (let q = 0; q < 2; q++) {                                             // it rings
    const w = (t / 2400 + q / 2) % 1, rad = size * (.5 + w * .42), n = 40; g.fillStyle = css(HOT); g.globalAlpha = (1 - w) * s.asks;
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; g.beginPath(); g.arc(x + size / 2 + Math.cos(a) * rad, y + size * .54 + Math.sin(a) * rad, p * .26 * (1 - w * .5), 0, 7); g.fill(); } g.globalAlpha = 1; }
  for (const [cx, cy, c] of DOTS) {
    if (c === 't' && s.toys < .02) continue; g.fillStyle = c === 't' ? css(mix(RED, PALE, s.far)) : c === 'r' ? bot : wall;
    const wave = s.wave > 0 && s.wave < 1 ? Math.max(0, 1 - Math.abs(cy / N - (1 - s.wave * 1.4)) * 5) : 0; g.beginPath(); g.arc(x + (cx + .5) * p, y + (cy + .5) * p, (c === 't' ? p * .46 * s.toys : full) + wave * p * .14, 0, 7); g.fill();
  }
}

export function sheet(canvas) {                   // keeps a canvas as sharp as the screen
  const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight); return g;
}

const memo = {};
export function portrait(what) {                 // one home as a picture, for the phone
  return memo[what] ??= (() => { const c = document.createElement('canvas'), W = c.width = 780, H = c.height = 780, g = c.getContext('2d'); g.fillStyle = '#edf0f3'; g.fillRect(0, 0, W, H); house(g, 210, 190, 360, { know: 1, asks: what === 'wait' || what === 'eyes' ? 1 : 0, far: 0, toys: what === 'away' ? 0 : 1 }, 700); return c.toDataURL('image/png'); })();
}
