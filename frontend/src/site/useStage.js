import { useEffect, useRef, useState } from 'react';

/** A section that stays in place while the visitor scrolls. `at` is how many screens have been scrolled; each step takes `every` screens after `start`. */
export function useStage({ still, load, steps, start, every, layout, frame }) {
  const box = useRef(null); const canvas = useRef(null); const [live, setLive] = useState(false); const [step, setStep] = useState(-1); const now = useRef({}); useEffect(() => { Object.assign(now.current, { steps, start, every, layout, frame }); now.current.kick?.(); });
  useEffect(() => {
    if (still) return undefined; const N = now.current; const cv = canvas.current; const pin = cv.parentElement; const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches; let gone = false; let scene; let raf = 0; let seen = true; let cur = null; let last = 0; let was = -1; const p = { x: 0, y: 0, tx: 0, ty: 0 };
    const measure = () => { const at = (parseFloat(getComputedStyle(pin).top) - box.current.getBoundingClientRect().top) / pin.clientHeight; const i = N.steps && at >= N.start - 0.3 ? Math.min(N.steps - 1, Math.max(0, Math.floor((at - N.start) / N.every))) : -1; if (i !== was) { was = i; setStep(i); } N.layout?.(at); return at; };
    const tick = () => { const at = measure(); const t = performance.now(); const dt = Math.min(0.5, (t - last) / 1000); last = t; cur = cur === null || calm ? at : cur + (at - cur) * (1 - Math.exp(-6 * dt)); const f = calm ? 0 : 1 - Math.exp(-3.5 * dt); p.x += (p.tx - p.x) * f; p.y += (p.ty - p.y) * f; if (scene) N.frame(scene, { at: cur, dt, calm, step: was, pointer: p, w: pin.clientWidth, h: pin.clientHeight }); if (scene && !calm && seen && !gone) raf = requestAnimationFrame(tick); };
    const kick = () => { if (!scene) measure(); else if (calm) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } }; N.kick = kick; const move = (e) => { if (e.pointerType === 'mouse') { p.tx = (e.clientX / window.innerWidth) * 2 - 1; p.ty = (e.clientY / window.innerHeight) * 2 - 1; } };
    document.addEventListener('scroll', kick, { passive: true, capture: true }); window.addEventListener('pointermove', move, { passive: true }); measure(); let ro;
    const io = new IntersectionObserver(([e]) => { const before = seen; seen = e.isIntersecting; if (seen && !before && scene && !calm) { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick); } }); io.observe(box.current);
    load().then((create) => { if (gone) return; scene = create(cv); const fit = () => { scene.resize(pin.clientWidth, pin.clientHeight); kick(); }; ro = new ResizeObserver(fit); ro.observe(pin); fit(); setLive(true); last = performance.now(); raf = requestAnimationFrame(tick); }).catch(() => { /* No WebGL: the page works without the picture. */ });
    return () => { gone = true; cancelAnimationFrame(raf); io.disconnect(); ro?.disconnect(); document.removeEventListener('scroll', kick, { capture: true }); window.removeEventListener('pointermove', move); scene?.dispose(); };
  }, [still, load]);
  const go = (i) => { const pin = canvas.current.parentElement; window.scrollTo({ top: window.scrollY + box.current.getBoundingClientRect().top - parseFloat(getComputedStyle(pin).top) + (start + (i + 0.4) * every) * pin.clientHeight }); };
  return { box, canvas, live, step, go, height: `calc((100svh - var(--bar)) * ${1 + (steps ? start + steps * every : 0)})` };
}
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
