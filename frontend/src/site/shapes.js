import { faceMesh } from './FaceMap';

/** One small shape for each service, as points in a ball of radius 1. The 3D stage builds them from gold grains; cards draw them as dots. All are worked out from maths. */
const TAU = Math.PI * 2; const RAD = Math.PI / 180; const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const dice = (seed) => { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const tilt = (p, x, y = 0) => { const [cx, sx, cy, sy] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y)]; const X = p[0] * cy + p[2] * sy; const Z = -p[0] * sy + p[2] * cy; return [X, p[1] * cx - Z * sx, p[1] * sx + Z * cx]; };
const ball = (r, x, y, z, R) => { const u = r() * 2 - 1; const a = r() * TAU; const q = Math.sqrt(1 - u * u); return [x + q * Math.cos(a) * R, y + u * R, z + q * Math.sin(a) * R]; };

const MAKE = {
  // Hairs growing from bulbs under the skin.
  hair(i, n, r) {
    if (i < n * 0.3) { const k = i / (n * 0.3); const a = i * GOLDEN; const d = Math.sqrt(k); return tilt([d * Math.cos(a), -0.2 + 0.03 * Math.sin(d * 9), d * Math.sin(a) * 0.62], 0.3); }
    const h = i % 7; const a = (h / 7) * TAU + 0.4; const [x, z] = h === 6 ? [0, 0] : [Math.cos(a) * 0.56, Math.sin(a) * 0.32]; if (r() < 0.2) { const b = ball(r, x, -0.72, z, 0.085); return tilt([b[0], -0.72 + (b[1] + 0.72) * 1.5, b[2]], 0.3); }
    const t = r(); const w = r() * TAU; const R = 0.026 * (1 - t * 0.6); const bend = Math.max(0, t - 0.25) ** 2; return tilt([x + bend * (0.42 + h * 0.035) + R * Math.cos(w), -0.66 + t * (1.42 + (h % 3) * 0.12), z + bend * 0.1 + R * Math.sin(w)], 0.3);
  },
  // A handpiece, its beam, and rings of light on the skin.
  laser(i, n, r) {
    const a = r() * TAU; const u = i / n; const lean = (d, R) => { const [x, y, z] = [R * Math.cos(a), d, R * Math.sin(a)]; return tilt([x * 0.82 + y * 0.57, -0.58 + y * 0.82 - x * 0.57, z], 0.3); };
    if (u < 0.36) { const d = 0.62 + r() * 1.02; const tip = Math.min(1, (d - 0.62) / 0.26); return lean(d, d > 0.98 && d < 1.03 ? 0.2 : 0.04 + tip * 0.115 + Math.max(0, d - 1.2) * 0.05); }
    if (u < 0.42) return lean(r() * 0.6, 0.007);
    if (u < 0.88) { const R = [0.12, 0.27, 0.44, 0.63, 0.84, 1][Math.floor(Math.sqrt(r()) * 6)]; return tilt([R * Math.cos(a), -0.58, R * Math.sin(a) * 0.8], 0.3); }
    const h = i % 11; const b = h * GOLDEN; const R = 0.35 + (h / 11) * 0.55; const y = r() * 0.2; return tilt([R * Math.cos(b) + y * 0.3, -0.57 + y, R * Math.sin(b) * 0.8], 0.3);
  },
  // The two twisted threads used for threading.
  removal(i, n, r) {
    const t = r() * 2 - 1; const s = i % 2 ? 1 : -1; const open = Math.max(0, Math.abs(t) - 0.36) / 0.64; const wide = 0.075 + open ** 1.25 * 0.5; const a = t * 21 * Math.max(0, 1 - open * 2) + (s > 0 ? 0 : Math.PI) + (open > 0 ? Math.sign(t) * 21 * 0 : 0);
    const mid = open > 0 ? [s * wide * Math.sign(t), t, 0] : [wide * Math.cos(a), t, wide * Math.sin(a)]; const ply = (Math.floor(r() * 3) / 3) * TAU + t * 46; const x = mid[0] + 0.032 * Math.cos(ply) + 0.009 * (r() - 0.5); const z = mid[2] + 0.032 * Math.sin(ply); const c = 0.42; return [x * Math.cos(c) - mid[1] * Math.sin(c), x * Math.sin(c) + mid[1] * Math.cos(c), z];
  },
  // Thin sheets, the top one lifting at its corner.
  peel(i, n) {
    const sheet = i % 4; const m = Math.floor(n / 4); const side = Math.ceil(Math.sqrt(m)); const j = Math.floor(i / 4); const u = ((j % side) / (side - 1)) * 2 - 1; const v = (Math.floor(j / side) / (side - 1)) * 2 - 1; let p = [u * 0.68, -0.42 + sheet * 0.27, v * 0.68];
    if (sheet === 3) { const d = (u - v) / Math.SQRT2 - 0.1; if (d > 0) { const R = 0.27; const th = (d * 0.68) / R; const back = d * 0.68 - R * Math.sin(th); p = [p[0] - back / Math.SQRT2, p[1] + R * (1 - Math.cos(th)), p[2] + back / Math.SQRT2]; } }
    return tilt(p, 0.36, -0.55);
  },
  facial(i, n, r) { const m = faceMesh(); for (let q = 0; ; q += 1) { const row = m[Math.min(m.length - 1, Math.floor(r() * m.length))]; const c = 8 + ((i * 0.61803399 + q * 0.3819) % 1) * (row.length - 17); const [a, b] = [row[Math.floor(c)], row[Math.floor(c) + 1]]; const f = c % 1; const light = Math.max(0, a[3] * -0.62 + a[4] * 0.42 + a[5] * 0.6); if (a[5] > -0.3 && (q > 60 || r() < 0.07 + light ** 2.6 * 1.25)) return tilt([0, 1, 2].map((k) => (a[k] + (b[k] - a[k]) * f) * 0.7 + (k === 1 ? 0.08 : 0)), 0.04, -0.98); } },
  // Skin drawn as lines: rough on one side, calm on the other.
  acne(i, n, r) { const rows = 26; const z = ((i % rows) / (rows - 1)) * 2 - 1; const x = r() * 2 - 1; const rough = Math.max(0, 0.45 - x) ** 1.3 * 0.12; const y = rough * (Math.sin(x * 11 + z * 4) * Math.cos(z * 8 - x * 3) + 0.55 * Math.sin(x * 19 - z * 13)) + 0.12 * Math.cos(x * 1.5) * Math.cos(z * 1.4); return tilt([x, y - 0.05, z * 0.74], 0.62, -0.32); },
  // A drop above its ripples.
  lift(i, n, r) {
    if (i < n * 0.55) { const k = (i + 0.5) / (n * 0.55); const u = 1 - 2 * k; const a = i * GOLDEN; const q = Math.sqrt(1 - u * u); const top = Math.max(0, u); return tilt([q * Math.cos(a) * 0.42 * (1 - top ** 1.6 * 0.62), 0.14 + u * 0.42 + top ** 3 * 0.4, q * Math.sin(a) * 0.42 * (1 - top ** 1.6 * 0.62)], 0.22); }
    const R = [0.18, 0.42, 0.7, 1][Math.floor(Math.sqrt(r()) * 4)]; const a = r() * TAU; const w = r() * TAU; return tilt([(R + 0.018 * Math.cos(w)) * Math.cos(a), -0.66 + 0.018 * Math.sin(w), (R + 0.018 * Math.cos(w)) * Math.sin(a) * 0.8], 0.22);
  },
  // A sun.
  glow(i, n, r) { if (i < n * 0.5) { const k = (i + 0.5) / (n * 0.5); const u = 1 - 2 * k; const a = i * GOLDEN; const q = Math.sqrt(1 - u * u); return [q * Math.cos(a) * 0.44, u * 0.44, q * Math.sin(a) * 0.44]; } const k = i % 24; const a = (k / 24) * TAU; const d = 0.56 + r() * (k % 2 ? 0.2 : 0.44); const w = r() * TAU; const R = 0.022 * (1.1 - d * 0.7); return tilt([Math.cos(a) * d - Math.sin(a) * R * Math.cos(w), Math.sin(a) * d + Math.cos(a) * R * Math.cos(w), R * Math.sin(w)], 0.1, 0.3); },
  // The compass of the logo, flat. Same sizes as the metal one, so one can turn into the other.
  compass(i, n, r) {
    const u = i / n; const w = r() * TAU; const arc = (R, from, to, T) => { const a = (from + r() * (to - from)) * RAD; return [(R + T * Math.cos(w)) * Math.cos(a), (R + T * Math.cos(w)) * Math.sin(a), T * Math.sin(w)]; };
    if (u < 0.36) return arc(1, 48, 327, 0.03); if (u < 0.42) { const p = arc(0.122, 0, 360, 0.028); return [p[0], p[1] + 1.13, p[2]]; } if (u < 0.62) return arc(0.85, ...[[52, 84], [96, 174], [187, 232], [240, 263], [277, 318]][i % 5], 0.024); if (u < 0.76) return arc(1.46, 0, 360, 0.012);
    const x = (r() * 2 - 1) * 0.7; const W = 0.165 * Math.cos((Math.PI / 2) * (x / 0.7)) ** 1.15; const y = x > 0.1 ? (r() * 2 - 1) * W : W * (r() < 0.5 ? 1 : -1); return [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2, 0.09];
  },
};
MAKE.more = MAKE.compass;
const kept = new Map();
export function points(key, n) { const id = `${key}${n}`; if (!kept.has(id)) { const r = dice(7 + key.length * 31); const f = MAKE[key] || MAKE.compass; const out = new Float32Array(n * 3); for (let i = 0; i < n; i += 1) out.set(f(i, n, r), i * 3); kept.set(id, out); } return kept.get(id); }
