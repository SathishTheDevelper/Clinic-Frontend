import { useEffect, useRef } from 'react';

/** A face made only from height lines, like a mountain on a map. The shape is worked out from maths: no photo, no real person. */
const ROWS = 128; const COLS = 96; const TOP = 1.36; const LOW = -1.62;
const g = (d, s) => Math.exp(-(d * d) / (2 * s * s)); const mix = (a, b, t) => a + (b - a) * t; const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const width = (y) => { const skull = 0.8 * Math.sqrt(Math.max(0, 1 - ((y - 0.32) / 1.05) ** 2)); if (y > 0) return skull; const jaw = mix(0.762, 0.3, Math.min(1, -y / 1.02) ** 2.1); return y > -1.0 ? jaw : mix(0.31, 0.43, st(-1.0, -1.12, y)) + Math.max(0, -1.3 - y) * 0.9; };
const depth = (y) => (y > 0.3 ? 0.86 * Math.sqrt(Math.max(0, 1 - ((y - 0.3) / 1.075) ** 2)) : y > -1 ? mix(0.86, 0.72, -(y - 0.3) / 1.3) : mix(0.72, 0.3, st(-0.98, -1.14, y)));
function bumps(x, y) {
  const ax = Math.abs(x); let z = 0;
  const n = y > -0.22 ? st(0.42, -0.16, y) : 0; z += 0.27 * n * g(x, 0.055 + 0.055 * n) * st(-0.24, -0.15, y); z += 0.09 * g(ax - 0.115, 0.05) * g(y + 0.15, 0.055);
  z -= 0.15 * g(ax - 0.31, 0.15) * g(y - 0.2, 0.095); z += 0.075 * g(ax - 0.31, 0.085) * g(y - 0.185, 0.05); z += 0.07 * g(ax - 0.3, 0.2) * g(y - 0.4, 0.07);
  z += 0.06 * g(ax - 0.46, 0.16) * g(y + 0.08, 0.14); z += 0.085 * g(x, 0.17) * g(y + 0.445, 0.038); z += 0.1 * g(x, 0.14) * g(y + 0.56, 0.05); z -= 0.045 * g(x, 0.2) * g(y + 0.497, 0.018); z -= 0.05 * g(x, 0.16) * g(y + 0.69, 0.055); z += 0.085 * g(x, 0.13) * g(y + 0.87, 0.09);
  return z;
}
const oval = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
function regionAt(x, y) {
  const ax = Math.abs(x); if (y > 0.84 + ax * ax * 0.25) return 'scalp'; if (y < -1.02) return 'neck'; if (oval(x, y, 0, 0.02, 0.17, 0.27)) return 'nose'; if (oval(ax, y, 0.32, 0.25, 0.23, 0.19)) return 'eyes'; if (oval(x, y, 0, -0.5, 0.29, 0.145)) return 'lips'; if (oval(x, y, 0, -0.86, 0.27, 0.17)) return 'chin'; if (y > 0.46 - ax * 0.1) return 'forehead'; if (y < -0.3 - (0.7 - ax) * 0.35) return 'jaw'; return 'face';
}
const FRONT = ['forehead', 'eyes', 'nose', 'face', 'lips', 'chin', 'jaw'];
function build() {
  const pts = []; for (let r = 0; r < ROWS; r += 1) { const y = mix(TOP, LOW, r / (ROWS - 1)); const w = width(y); const d = depth(y); const row = []; for (let c = 0; c < COLS; c += 1) { const th = mix(-1.75, 1.75, c / (COLS - 1)); const x = w * Math.sin(th); row.push([x, y, d * Math.cos(th) + (Math.cos(th) > 0 ? bumps(x, y) * Math.min(1, Math.cos(th) * 2.4) : 0), regionAt(x, y)]); } pts.push(row); }
  const out = pts.map((row, r) => row.map((p, c) => { const a = row[Math.max(0, c - 1)]; const b = row[Math.min(COLS - 1, c + 1)]; const u = pts[Math.max(0, r - 1)][c]; const v = pts[Math.min(ROWS - 1, r + 1)][c]; const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const f = [u[0] - v[0], u[1] - v[1], u[2] - v[2]]; const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; return [p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, p[3]]; }));
  return out;
}
let mesh;
export const faceMesh = () => (mesh ||= build());
export function FaceMap({ area, onPick, still, className = '' }) {
  const ref = useRef(null); const now = useRef({ area }); const pick = useRef(onPick); useEffect(() => { now.current.area = area; now.current.redraw?.(); pick.current = onPick; }, [area, onPick]);
  useEffect(() => {
    faceMesh(); const cv = ref.current; const cx = cv.getContext('2d'); const S = now.current; const calm = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches; let raf = 0; let seen = true; let W = 0; let H = 0; const aim = { x: 0, y: 0, on: false }; let yaw = -0.32; let pitch = 0.1; const glow = {}; const LV = 9; const t0 = performance.now(); let hover = null;
    const css = getComputedStyle(cv); const line = css.getPropertyValue('--face').trim() || '#f4c9ba'; const hot = css.getPropertyValue('--face-hot').trim() || '#ffffff'; let scr = [];
    const draw = (t) => {
      const s = (t - t0) / 1000; const ty = aim.on ? aim.x * 0.5 : Math.sin(s * 0.42 - 0.8) * 0.42; const tp = aim.on ? aim.y * 0.18 + 0.08 : 0.1 + Math.sin(s * 0.3) * 0.04; if (!calm) { yaw += (ty - yaw) * 0.05; pitch += (tp - pitch) * 0.05; }
      const full = S.area === 'face'; for (const k of new Set([...(full ? FRONT : [S.area]), hover, ...Object.keys(glow)])) if (k) { const to = full && FRONT.includes(k) ? 0.62 : k === S.area ? 1 : k === hover ? 0.55 : 0; glow[k] = calm ? to : (glow[k] || 0) + (to - (glow[k] || 0)) * 0.12; if (glow[k] < 0.01 && !to) delete glow[k]; }
      const k = Math.min(H / 3.02, W / 1.95); const ox = W / 2; const oy = H * 0.462; const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]; const lines = Array.from({ length: LV }, () => []); const hots = Array.from({ length: LV }, () => []); scr = []; const grow = calm ? 1 : Math.min(1, s / 1.5);
      for (let r = 0; r < ROWS; r += 1) { if (r / ROWS > grow) break; let px = 0; let py = 0; let was = false; for (let c = 0; c < COLS; c += 1) { const p = mesh[r][c]; const nx = p[3] * cy + p[5] * sy; const nz0 = -p[3] * sy + p[5] * cy; const nz = nz0 * cp + p[4] * sp; const X = p[0] * cy + p[2] * sy; const Z = -p[0] * sy + p[2] * cy; const x = ox + X * k; const y = oy - (p[1] * cp - Z * sp - 0.0) * k; const on = nz > 0.03;
        if (on && was) { const light = Math.max(0, nx * -0.5 + p[4] * 0.45 + nz * 0.74); const edge = r > ROWS - 22 ? (ROWS - r) / 22 : 1; const b = Math.min(LV - 1, Math.max(0, Math.round((0.06 + light ** 1.7 * 0.98) * edge * (LV - 1)))); lines[b].push(px, py, x, y); const h = glow[p[6]]; if (h) hots[Math.min(LV - 1, Math.round(h * (0.35 + light * 0.65) * (LV - 1)))].push(px, py, x, y); }
        if (on && r % 3 === 0 && c % 3 === 0) scr.push(x, y, p[6]); px = x; py = y; was = on; } }
      cx.clearRect(0, 0, W, H); cx.lineCap = 'round'; const paint = (set, col, w) => set.forEach((a, i) => { if (!a.length || !i) return; cx.globalAlpha = i / (LV - 1); cx.strokeStyle = col; cx.lineWidth = w; cx.beginPath(); for (let j = 0; j < a.length; j += 4) { cx.moveTo(a[j], a[j + 1]); cx.lineTo(a[j + 2], a[j + 3]); } cx.stroke(); }); const lw = Math.max(0.7, k / 240); paint(lines, line, lw); paint(hots, hot, lw * 1.9); cx.globalAlpha = 1;
    };
    const loop = (t) => { draw(t); if (!calm && seen) raf = requestAnimationFrame(loop); }; const size = () => { const b = cv.getBoundingClientRect(); const d = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!b.width) return; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); if (calm) draw(performance.now()); };
    S.redraw = () => { if (calm) draw(performance.now()); }; const ro = new ResizeObserver(size); ro.observe(cv); size(); const io = new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was && !calm) raf = requestAnimationFrame(loop); }); io.observe(cv); raf = requestAnimationFrame(loop);
    const near = (e) => { const b = cv.getBoundingClientRect(); const x = e.clientX - b.left; const y = e.clientY - b.top; let best = 26 * 26; let a = null; for (let i = 0; i < scr.length; i += 3) { const d = (scr[i] - x) ** 2 + (scr[i + 1] - y) ** 2; if (d < best) { best = d; a = scr[i + 2]; } } return a; };
    const move = (e) => { const b = cv.getBoundingClientRect(); aim.x = ((e.clientX - b.left) / b.width) * 2 - 1; aim.y = ((e.clientY - b.top) / b.height) * 2 - 1; aim.on = e.pointerType === 'mouse'; hover = aim.on ? near(e) : null; cv.style.cursor = hover ? 'pointer' : ''; S.redraw(); }; const out = () => { aim.on = false; hover = null; }; const hit = (e) => { const a = near(e); if (a) pick.current?.(a); };
    if (!still) { cv.addEventListener('pointermove', move); cv.addEventListener('pointerleave', out); cv.addEventListener('click', hit); }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerleave', out); cv.removeEventListener('click', hit); };
  }, [still]);
  return <canvas ref={ref} aria-hidden="true" className={`block ${className}`} />;
}
