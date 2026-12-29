/* Every picture of the Strands design is drawn by the same strands. A shape answers: where is strand `s` (0 to 1) at the point `t` (0 is its root, 1 its tip)?
   The answer is [x, y, width, strength], with y pointing up and the middle of the picture at 0. */
export const COUNT = 460; export const POINTS = 72;
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** A smooth line through points. */
function curve(p) {
  return (t) => { const n = p.length - 1; const f = Math.min(n - 1e-6, Math.max(0, t * n)); const i = Math.floor(f); const u = f - i; const [a, b, c, d] = [p[i - 1] || p[i], p[i], p[i + 1], p[i + 2] || p[i + 1]];
    return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); };
}

/* 1. The mark: one lock of hair and four petals. The face is the empty place between them. Points are read from the logo picture. */
const L = (p) => curve(p.map(([x, y]) => [(x - 500) / 290, (468 - y) / 290]));
const patch = (a, b, c, d) => ({ a: L(a), b: L(b), c: c && L(c), d: d && L(d) });
const PETALS = [
  { n: 0.2, tone: 0, ...patch([[370, 235], [395, 190], [445, 163], [500, 210], [540, 275], [550, 325]], [[372, 237], [410, 250], [436, 290], [446, 340], [485, 385]]) },
  { n: 0.2, tone: 0.36, ...patch([[375, 240], [357, 300], [318, 365], [265, 425], [241, 480], [240, 540], [254, 585], [278, 618]], [[375, 240], [398, 290], [399, 345], [375, 400], [320, 455], [291, 505], [280, 560], [278, 618]]) },
  { n: 0.32, tone: 0.42, ...patch([[495, 392], [550, 342], [630, 315], [700, 322], [762, 348]], [[540, 565], [590, 562], [650, 545], [715, 490], [755, 410], [762, 348]], [[495, 392], [531, 414], [527, 434], [509, 462], [524, 485], [520, 500], [531, 515], [522, 535], [529, 551], [540, 565]]) },
  { n: 0.17, tone: 0.75, ...patch([[540, 573], [595, 570], [652, 552]], [[518, 688], [560, 708], [620, 715], [705, 692]], [[540, 573], [538, 600], [518, 614], [518, 688]], [[652, 552], [690, 620], [705, 692]]) },
  { n: 0.11, tone: 1, ...patch([[368, 685], [405, 650], [455, 625], [510, 618]], [[368, 685], [402, 735], [440, 770], [490, 710], [510, 618]]) },
];
const inPatch = ({ a, b, c, d }, u, t) => { const A = a(t); const B = b(t); const p = [lerp(A[0], B[0], u), lerp(A[1], B[1], u)]; for (const [side, k, e] of [[c, 1 - t, 0], [d, t, 1]]) if (side) { const q = side(u); const [A0, B0] = [a(e), b(e)]; p[0] += k * (q[0] - lerp(A0[0], B0[0], u)); p[1] += k * (q[1] - lerp(A0[1], B0[1], u)); } return p; };
const petalAt = (s) => { let from = 0; for (const p of PETALS) { if (s < from + p.n || p === PETALS.at(-1)) return [p, Math.min(1, (s - from) / p.n)]; from += p.n; } return null; };
/** 0 is the light orchid of the logo, 1 its darkest plum. A strand keeps its colour in every picture. */
export const toneOf = (s) => petalAt(s)[0].tone;
const mark = (s, t) => { const [p, u] = petalAt(s); return [...inPatch(p, u, t), 1.15, 1]; };

/* 2. Skin: a face, engraved with lines that follow its shape. */
const FACE = curve([[-0.16, 1.08], [0.2, 0.97], [0.4, 0.66], [0.45, 0.4], [0.47, 0.3], [0.425, 0.2], [0.49, 0.06], [0.585, -0.075], [0.56, -0.13], [0.462, -0.155], [0.508, -0.235], [0.47, -0.275], [0.495, -0.325], [0.437, -0.385], [0.465, -0.47], [0.42, -0.565], [0.29, -0.62], [0.1, -0.68], [0.05, -0.86], [0.09, -1.1], [0.3, -1.32]]);
const BACK = curve([[-0.16, 1.08], [-0.58, 0.86], [-0.76, 0.34], [-0.56, -0.16], [-0.5, -0.5], [-0.62, -0.95], [-1.1, -1.36]]);
const DETAIL = [curve([[0.17, 0.33], [0.27, 0.385], [0.41, 0.345]]), curve([[0.2, 0.17], [0.28, 0.125], [0.385, 0.15]]), curve([[0.35, -0.29], [0.41, -0.268], [0.47, -0.276]])];
const FINE = 14; // a few strands draw the brow, the closed eye and the lips
const face = (s, t, i) => {
  if (i >= COUNT - FINE) { const k = i - COUNT + FINE; const g = k < 5 ? 0 : k < 11 ? 1 : 2; const p = DETAIL[g](t); const h = ((k % 5) - 2) * 0.007; return [p[0] + h * 0.6, p[1] + h * (g === 1 ? 0.6 : 1.3), 1.9 * Math.sin(Math.PI * (0.12 + t * 0.8)), 1]; }
  const u = (1 - (s * COUNT) / (COUNT - FINE)) ** 1.35; // the last strands are the darkest and lie on top
  const a = FACE(t); const b = BACK(t); const bulge = Math.sin(Math.PI * u) * 0.1 * Math.sin(Math.PI * t); return [lerp(a[0], b[0], u) + bulge, lerp(a[1], b[1], u), lerp(0.95, 0.5, u ** 0.5), lerp(0.95, 0.5, u) * Math.min(1, (1 - t) * 6)];
};

/* 3. Hair: the same head, with long hair that moves in the wind. */
const OUT = curve([[0.35, 0.76], [0.1, 1.05], [-0.38, 1.1], [-0.84, 0.78], [-1, 0.18], [-0.86, -0.38], [-1.16, -0.92], [-1.8, -1.3]]); const IN = curve([[0.17, 0.3], [0.02, 0.34], [-0.12, 0.1], [-0.08, -0.22], [-0.22, -0.55], [-0.14, -0.95], [-0.46, -1.35], [-1, -1.75]]);
const hair = (_s, at, i) => {
  const t = i % 12 ? 0.09 * rnd(i + 21) + at * (1 - 0.09 * rnd(i + 21)) : at; // uneven roots make a soft hairline
  if (i % 12 === 0) { const p = FACE(0.075 + t * 0.925); const k = (i / 12) % 4; return [p[0] - k * 0.007, p[1], 1.2, (0.95 - k * 0.12) * Math.min(1, (1 - t) * 6)]; }
  const u = rnd(i); const a = OUT(t); const b = IN(t); const w = t ** 1.4; const lock = Math.floor(u * 9); return [lerp(a[0], b[0], u) + w * (0.07 * Math.sin(t * 8 + lock * 1.9) + 0.05 * (rnd(i + 7) - 0.5)), lerp(a[1], b[1], u) + w * 0.09 * Math.sin(t * 6 + lock * 2.7), lerp(1.5, 0.75, t), (0.92 - 0.4 * rnd(i + 3)) * Math.min(1, (1 - t) * 5, 0.15 + at * 14)];
};

/* 4. Nail: five fingers, each with an almond nail. */
const HAND = [[-0.98, -0.62, 0.62, 0.17, 1.2], [-0.47, 0.42, 0.17, 0.158, 2.05], [-0.08, 0.72, 0.03, 0.163, 2.3], [0.31, 0.52, -0.1, 0.155, 2.15], [0.68, 0.06, -0.25, 0.135, 1.75]];
const nail = (_s, t, i) => {
  const [x, y, lean, w, long] = HAND[i % 5]; const j = Math.floor(i / 5); const half = COUNT / 10; const isNail = j >= half; const u = ((j % half) / (half - 1)) * 2 - 1; // nails come last, so they lie on the fingers
  let q; let r;
  if (isNail) { const v = lerp(-0.42 + 0.1 * u * u, 0.26, t); q = u * w * 0.76 * Math.sin(Math.PI * (0.13 + 0.87 * t)) ** 0.62; r = v; } else { const top = -0.04; const d = (1 - t) * long; const round = Math.min(1, d / 0.24); q = u * w * Math.sqrt(1 - (1 - round) ** 2) * (1 + 0.1 * Math.exp(-(((d - 0.72) / 0.16) ** 2))); r = top - d; }
  const c = Math.cos(lean); const n = Math.sin(lean); return [x + q * c - r * n, y - 0.12 + q * n + r * c, isNail ? 1.5 : 0.95, isNail ? 1 : 0.42 * Math.min(1, t * 7)];
};

/* 5. Laser: straight beams meet at one point and spread softly under the skin. */
const laser = (_s, t, i) => {
  const u = rnd(i + 40) * 2 - 1; const f = [0.05, -0.28];
  if (t < 0.6) { const k = t / 0.6; return [lerp(u * 1.25 + 0.05, f[0], k), lerp(1.75, f[1], k), lerp(1.3, 0.9, k), lerp(0.25, 1, k)]; }
  const k = (t - 0.6) / 0.4; const a = (rnd(i + 90) * 0.94 + 0.03) * Math.PI; const far = 0.55 + 0.75 * rnd(i + 5); return [f[0] + Math.cos(a) * far * 0.95 * k, f[1] - Math.sin(a) * far * (1 - (1 - k) ** 1.7), lerp(0.9, 0.5, k), lerp(1, 0.08, k)];
};

const SHAPES = { mark: [mark, 0.12], skin: [face, 0.1], hair: [hair, 1], nail: [nail, 0.05], laser: [laser, 0.06] };
/** The picture as numbers for the graphics card: one row for each strand. `wind` is how much the picture moves. */
export function sheet(key) {
  const [f, wind] = SHAPES[key] || SHAPES.mark; const out = new Float32Array(COUNT * POINTS * 4);
  for (let i = 0; i < COUNT; i += 1) for (let j = 0; j < POINTS; j += 1) out.set(f(i / (COUNT - 1), j / (POINTS - 1), i), (i * POINTS + j) * 4);
  return { data: out, wind };
}
/** Outline of one petal for a flat drawing. */
export const outline = (k, n = 26) => { const p = PETALS[k]; const at = (f, r) => Array.from({ length: n }, (_x, i) => f(r ? 1 - i / (n - 1) : i / (n - 1))); const d = p.d ? at(p.d) : []; const c = p.c ? at(p.c, true) : []; return `M${[...at(p.a), ...d, ...at(p.b, true), ...c].map(([x, y]) => `${x.toFixed(3)} ${(-y).toFixed(3)}`).join('L')}Z`; };
/** A family of hair lines for page tops. */
export const lock = (u, n = 90) => { const a = OUT; const b = IN; return `M${Array.from({ length: n }, (_x, i) => { const t = i / (n - 1); const [p, q] = [a(t), b(t)]; return `${(lerp(p[0], q[0], u) + t * 0.06 * Math.sin(t * 8 + u * 9)).toFixed(3)} ${(-lerp(p[1], q[1], u)).toFixed(3)}`; }).join('L')}`; };
