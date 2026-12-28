import { ACESFilmicToneMapping, BufferAttribute, CanvasTexture, CatmullRomCurve3, Color, DirectionalLight, DoubleSide, Euler, Group, Mesh, MeshPhysicalMaterial, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Quaternion, SRGBColorSpace, Scene, SphereGeometry, TubeGeometry, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, smooth } from './useStage';

const FOV = 24; const DIST = 11; const TAU = Math.PI * 2;
/* The wings of the logo: on each side two long petals above and two short ones below. `a` is the angle from straight up. */
const WING = [{ a: 0.42, len: 1.42, w: 0.36, y: 0.1, warm: 0 }, { a: 0.98, len: 1.3, w: 0.36, y: 0.08, warm: 0 }, { a: 1.72, len: 0.98, w: 0.27, y: -0.04, warm: 1 }, { a: 2.22, len: 0.9, w: 0.27, y: -0.1, warm: 1 }];

/** One petal, pointed at both ends, growing up from 0. */
function petal() {
  const g = new PlaneGeometry(1, 1, 18, 44); const p = g.attributes.position; const uv = g.attributes.uv; const v = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 1) { const u = p.getX(i) * 2; const t = p.getY(i) + 0.5; const w = Math.sin(Math.PI * t ** 0.92) ** 0.86; p.setXYZ(i, u * w, t, 0.13 * u * u * w + 0.1 * Math.sin(t * Math.PI) - 0.12 * t * t); v.set([(u * w + 1) / 2, t], i * 2); }
  uv.copy(new BufferAttribute(v, 2)); g.computeVertexNormals(); return g;
}
/** Colour from light to deep across the petal, as in the logo, with fine veins. */
function skin(light, deep) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768; const x = c.getContext('2d'); const f = x.createLinearGradient(40, 560, 470, 200); f.addColorStop(0, light); f.addColorStop(1, deep); x.fillStyle = f; x.fillRect(0, 0, 512, 768); x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.26)';
  x.lineWidth = 3; x.beginPath(); x.moveTo(256, 768); x.lineTo(256, 20); x.stroke(); x.lineWidth = 1.4; for (let i = 0; i < 13; i += 1) for (const s of [-1, 1]) { const y = 740 - i * 52; x.beginPath(); x.moveTo(256, y); x.quadraticCurveTo(256 + s * 120, y - 60, 256 + s * 250, y - 190); x.stroke(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
const hex = (c) => `#${c.getHexString()}`; const tint = (c, k) => hex(new Color(c).lerp(new Color('#ffffff'), k)); const Z = new Vector3(0, 0, 1); const Y = new Vector3(0, 1, 0); const X = new Vector3(1, 0, 0);
const rand = (() => { let s = 11; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

/** A butterfly made of eight petals. Its wings can open into a flower that turns one petal at a time towards the words. */
export const createButterfly = (cool, warm) => (canvas) => {
  const gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 0.98; const scene = new Scene(); const cam = new PerspectiveCamera(FOV, 1, 0.1, 60); cam.position.z = DIST; const pm = new PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.32; const sun = new DirectionalLight('#fff6ee', 1.75); sun.position.set(-3, 5, 7); const back = new DirectionalLight('#d8f4ff', 1.6); back.position.set(4, 2, -5); scene.add(sun, back);
  const geo = petal(); const maps = [skin(tint(cool, 0.12), hex(new Color(cool).lerp(new Color('#00577c'), 0.75))), skin(tint(warm, 0.08), hex(new Color(warm).multiplyScalar(0.6)))];
  const cloth = (w, o = {}) => new MeshPhysicalMaterial({ map: maps[w], side: DoubleSide, transparent: true, opacity: 0.92, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, iridescence: 0.35, iridescenceIOR: 1.25, emissiveMap: maps[w], emissive: new Color('#ffffff'), emissiveIntensity: 0.26, ...o });
  const root = new Group(); scene.add(root); const dark = new MeshPhysicalMaterial({ color: new Color(warm).multiplyScalar(0.5), roughness: 0.3, clearcoat: 1 });
  // Around the flower the petals go teal, pink, teal, pink, so each one can be told from its neighbours.
  const cools = [0, 4, 1, 5]; const warms = [2, 6, 3, 7]; const order = Array.from({ length: 8 }, (_x, i) => (i % 2 ? warms : cools)[i >> 1]);
  const petals = [-1, 1].flatMap((side) => WING.map((w) => { const m = new Mesh(geo, cloth(w.warm)); root.add(m); return { ...w, side, m, on: 0 }; })); petals.forEach((p, i) => { p.slot = order.indexOf(i); });
  const body = new Mesh(new SphereGeometry(1, 28, 20), dark); root.add(body); const feelers = new Group(); for (const s of [-1, 1]) { feelers.add(new Mesh(new TubeGeometry(new CatmullRomCurve3([[0, 0.3, 0.04], [s * 0.1, 0.62, 0.1], [s * 0.3, 0.86, 0.12], [s * 0.42, 0.84, 0.1]].map((v) => new Vector3(...v))), 40, 0.013, 8), dark)); const k = new Mesh(new SphereGeometry(0.034, 14, 10), dark); k.position.set(s * 0.42, 0.84, 0.1); feelers.add(k); } root.add(feelers);
  const seed = new MeshPhysicalMaterial({ color: '#f2b23e', roughness: 0.4, clearcoat: 0.6 }); const heart = new Group(); const dot = new SphereGeometry(0.036, 12, 10); for (let i = 0; i < 34; i += 1) { const r = 0.2 * Math.sqrt(i / 34); const a = i * 2.39996; const m = new Mesh(dot, seed); m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.26 - r * r * 1.6); heart.add(m); } root.add(heart);
  // A few small ones that drift around the big one.
  const small = Array.from({ length: 7 }, (_x, i) => { const g = new Group(); const mats = [cloth(i % 2, { opacity: 0.94 }), cloth(1 - (i % 2), { opacity: 0.94 })]; const wings = [-1, 1].map((side) => { const w = new Group(); WING.forEach((k) => { const m = new Mesh(geo, mats[k.warm]); m.scale.set(k.w, k.len, 1); m.rotation.z = -side * k.a; w.add(m); }); w.userData.side = side; g.add(w); return w; }); scene.add(g); return { g, wings, x: rand(), y: rand(), size: 0.09 + rand() * 0.09, k: rand() * TAU, speed: 0.7 + rand() * 0.6 }; });

  let [W, H, spin, beat, flap] = [1, 1, 0, 0, 0]; let first = true; const born = performance.now(); const [q1, q2, q3] = [new Quaternion(), new Quaternion(), new Quaternion()]; const [v1, v2] = [new Vector3(), new Vector3()]; const e = new Euler();
  return {
    resize(w, h) { W = w; H = h; gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    /** bloom: 0 is a butterfly, 1 is a flower. aim: the angle, from straight up, where the chosen petal points. */
    draw({ x, y, size, bloom, travel, step, aim, dt, calm, pointer }) {
      const t = calm ? 0 : (performance.now() - born) / 1000; const intro = calm ? 1 : 1 - (1 - clamp(t / 2.2)) ** 3; const u = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) / H; const fly = Math.sin(travel * Math.PI); const b = smooth(bloom); const rate = calm ? 1 : 1 - Math.exp(-5 * dt);
      beat += dt * (2 + (1 - intro) * 13 + fly * 9); flap = calm ? 0.45 : 0.34 + (0.24 + 0.4 * Math.max(fly, 1 - intro)) * Math.sin(beat);
      const px = x - (1 - intro) * W * 0.55; const py = y + (1 - intro) * H * 0.5 * Math.cos(intro * 3) - fly * H * 0.13; const s = (size / 2.55) * u * (0.35 + 0.65 * intro) * (1 - fly * 0.22) * (1 - b * 0.1); root.position.set((px - W / 2) * u, (H / 2 - py) * u + (calm ? 0 : Math.sin(t * 1.1) * 0.05 * (1 - b)), 0); root.scale.setScalar(s);
      const goal = aim - (Math.max(0, step) / 8) * TAU; if (first || calm) spin = goal; else spin += (goal - spin) * (1 - Math.exp(-3.6 * dt)); first = false;
      e.set((-0.5 + pointer.y * 0.16) * (1 - b) + (-0.34 + pointer.y * 0.1) * b, (0.2 + pointer.x * 0.3 + (1 - intro) * 0.9) * (1 - b) + pointer.x * 0.14 * b, (-0.34 - fly * -0.75) * (1 - b)); root.quaternion.setFromEuler(e);
      petals.forEach((p) => {
        const on = step >= 0 && p.slot === step; p.on += ((on ? 1 : 0) - p.on) * rate; const lag = clamp(b * 1.5 - p.slot * 0.0625); const k = smooth(lag);
        q1.setFromAxisAngle(Y, -p.side * flap).multiply(q3.setFromAxisAngle(Z, -p.side * p.a)); const a = (p.slot / 8) * TAU + spin; q2.setFromAxisAngle(Z, -a).multiply(q3.setFromAxisAngle(X, 0.3 - p.on * 0.22 + (calm ? 0 : Math.sin(t * 1.2 + p.slot) * 0.03))); p.m.quaternion.copy(q1).slerp(q2, k);
        v1.set(p.side * 0.05, p.y, 0.002 * p.a); v2.set(Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0.03 * (p.slot % 2) + p.on * 0.16); p.m.position.copy(v1).lerp(v2, k); const len = p.len + (1.12 + p.on * 0.34 - p.len) * k; const wide = p.w + (0.34 + p.on * 0.07 - p.w) * k; p.m.scale.set(wide, len, 1); p.m.material.opacity = 0.92 - (step >= 0 ? 0.22 * (1 - p.on) * k : 0) + 0.08 * p.on; p.m.renderOrder = p.on > 0.5 ? 9 : p.slot % 2;
      });
      body.scale.set(0.075 + 0.07 * b, 0.42 - 0.27 * b, 0.085 + 0.02 * b); body.position.y = 0.02 * (1 - b); feelers.scale.setScalar(Math.max(0.001, 1 - b * 1.4)); feelers.visible = b < 0.7; heart.scale.setScalar(Math.max(0.001, smooth(b * 1.6 - 0.6))); heart.visible = b > 0.38;
      const wide = W * u; const high = H * u; small.forEach((o, i) => { const c = t * 0.16 * o.speed + o.k; const show = smooth(clamp(t / 1.4 - i * 0.16)) * (1 - smooth(travel * 1.6)); o.g.visible = show > 0.12; o.g.position.set((W < 700 ? o.x - 0.5 : 0.08 + o.x * 0.4) * wide * 0.96 + Math.sin(c * 2.1) * 0.5, (W < 700 ? -0.42 + o.y * 0.34 : o.y - 0.5) * high * 0.9 + Math.sin(c * 3.2 + 1) * 0.26, -1.4); o.g.scale.setScalar(Math.max(0.001, (calm ? 1 : show) * o.size * (W < 700 ? 0.75 : 1))); o.g.rotation.set(-0.7, 0.3, Math.cos(c * 2.1) * -0.9); const f = 0.35 + 0.62 * Math.sin(t * 9 * o.speed + o.k); o.wings.forEach((w) => { w.rotation.y = -w.userData.side * (calm ? 0.4 : f); }); });
      gl.render(scene, cam);
    },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); maps.forEach((m) => m.dispose()); env.dispose(); pm.dispose(); gl.dispose(); },
  };
};
