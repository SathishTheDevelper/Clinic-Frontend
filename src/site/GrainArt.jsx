import { useEffect, useRef } from 'react';
import { points } from './shapes';

/** A service's shape drawn with dots. The dots come together once when it is first seen, then turn a little under the mouse. */
export function GrainArt({ shape, n = 1500, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; const cx = cv.getContext('2d'); const pts = points(shape, n); const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches; const colour = getComputedStyle(cv).color; const wide = shape === 'more' || shape === 'compass' ? 1.5 : 1.06; let [W, H, raf, from, last] = [0, 0, 0, 0, 0]; let [yaw, to] = [0, 0]; let come = calm ? 1 : 0; const area = cv.closest('a,button,section') || cv;
    const draw = () => {
      cx.clearRect(0, 0, W, H); cx.fillStyle = colour; const k = Math.min(W, H) / 2 / wide; const [c, s] = [Math.cos(yaw), Math.sin(yaw)]; const dot = Math.max(1.15, k / 66);
      for (let i = 0; i < n; i += 1) { const [x0, y0, z0] = [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]; const e = Math.min(1, Math.max(0, come * 1.6 - ((i * 0.618) % 1) * 0.6)); const o = 1 - (1 - e) ** 3; const far = 1 + (1 - o) * (0.5 + ((i * 0.37) % 1) * 1.6); const z = -x0 * s + z0 * c; const x = (x0 * c + z0 * s) * far; const y = y0 * far; const near = Math.min(1, Math.max(0, (z + 0.9) / 1.7)); cx.globalAlpha = o * (0.34 + near * 0.66); const d = dot * (0.75 + near * 0.8); cx.fillRect(W / 2 + x * k - d / 2, H / 2 - y * k - d / 2, d, d); }
    };
    const tick = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (from) come = calm ? 1 : Math.min(1, (t - from) / 1500); yaw += (to - yaw) * (1 - Math.exp(-7 * dt)); draw(); raf = come < 1 || Math.abs(to - yaw) > 0.002 ? requestAnimationFrame(tick) : 0; }; const wake = () => { if (!raf && from) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const ro = new ResizeObserver(() => { const d = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); if (from) draw(); }); ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !from) { from = performance.now(); wake(); } }, { threshold: 0.2 }); io.observe(cv);
    const move = (e) => { if (e.pointerType !== 'mouse' || calm) return; const b = area.getBoundingClientRect(); to = ((e.clientX - b.left) / b.width - 0.5) * 1.5; wake(); }; const out = () => { to = 0; wake(); }; area.addEventListener('pointermove', move); area.addEventListener('pointerleave', out);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); area.removeEventListener('pointermove', move); area.removeEventListener('pointerleave', out); };
  }, [shape, n]);
  return <canvas ref={ref} aria-hidden="true" className={`block ${className}`} />;
}
