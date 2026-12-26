import { ACESFilmicToneMapping, BufferGeometry, CatmullRomCurve3, DirectionalLight, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SphereGeometry, TorusGeometry, TubeGeometry, VSMShadowMap, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const RAD = Math.PI / 180; const ease = (t) => t * t * (3 - 2 * t); const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)); const FOV = 20; const DIST = 12;

/** A gold compass. Loose rings in 3D at first; as `align` goes to 1 they settle flat, into the shape of a compass drawn on paper. */
export function createCompass(canvas, colour) {
  const gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.12; gl.shadowMap.enabled = true; gl.shadowMap.type = VSMShadowMap;
  const scene = new Scene(); const cam = new PerspectiveCamera(FOV, 1, 0.1, 60); cam.position.z = DIST; const pm = new PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.03); scene.environment = env.texture;
  const gold = new MeshStandardMaterial({ color: colour, metalness: 1, roughness: 0.2, envMapIntensity: 1.25 }); const facet = new MeshStandardMaterial({ color: colour, metalness: 1, roughness: 0.28, flatShading: true, envMapIntensity: 1.35 });
  const sun = new DirectionalLight('#fff3d8', 2.6); sun.castShadow = true; const small = Math.min(window.innerWidth, window.innerHeight) < 700; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = 8; sun.shadow.blurSamples = small ? 10 : 16; sun.shadow.bias = -0.0004; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 20 }); scene.add(sun, sun.target);
  const root = new Group(); const outer = new Group(); const inner = new Group(); const needle = new Group(); root.add(outer, inner, needle); scene.add(root);
  const paper = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ color: '#5b3a0c', opacity: 0.3 })); paper.receiveShadow = true; scene.add(paper);
  const add = (g, geo, m = gold) => { const o = new Mesh(geo, m); o.castShadow = true; g.add(o); return o; }; const dot = (g, x, y, r) => add(g, new SphereGeometry(r, 16, 12)).position.set(x, y, 0);
  const arc = (g, r, tube, from, to) => { const o = add(g, new TorusGeometry(r, tube, 14, Math.ceil((to - from) / 2) + 6, (to - from) * RAD)); o.rotation.z = from * RAD; for (const a of [from, to]) dot(g, r * Math.cos(a * RAD), r * Math.sin(a * RAD), tube); };
  const bar = (g, deg, a, b, tube) => { const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)]; add(g, new TubeGeometry(new CatmullRomCurve3([new Vector3(c * a, s * a, 0), new Vector3(c * b, s * b, 0)]), 1, tube, 12)); dot(g, c * a, s * a, tube); dot(g, c * b, s * b, tube); };
  const T = 0.03; arc(outer, 1, T, 48, 327); bar(outer, 90, 0.66, 1, T); bar(outer, 180, 0.68, 1.17, T); bar(outer, 270, 0.66, 1.16, T); const loop = add(outer, new TorusGeometry(0.122, 0.028, 14, 48)); loop.position.y = 1.13;
  for (const [a, b] of [[52, 84], [96, 174], [187, 232], [240, 263], [277, 318]]) arc(inner, 0.85, 0.024, a, b); bar(inner, 135, 0.7, 0.84, 0.022);
  // Needle: a solid cut blade in front, an open leaf behind, like the logo.
  const L = 0.7; const W = 0.165; const wide = (x) => W * Math.cos((Math.PI / 2) * (x / L)) ** 1.15; const N = 26; const pos = []; const tri = (...v) => v.forEach((p) => pos.push(...p));
  for (let i = 0; i < N; i += 1) { const x = 0.1 + ((L - 0.1) * i) / N; const X = 0.1 + ((L - 0.1) * (i + 1)) / N; const [w, w2] = [wide(x), wide(Math.min(X, L - 1e-4))]; for (const y of [1, -1]) for (const z of [1, -1]) { const a = [x, 0, z * w * 0.42]; const b = [X, 0, z * w2 * 0.42]; const c = [x, y * w, 0]; const d = [X, y * w2, 0]; if (y * z > 0) { tri(a, b, d); tri(a, d, c); } else { tri(a, d, b); tri(a, c, d); } } }
  const blade = new BufferGeometry(); blade.setAttribute('position', new Float32BufferAttribute(pos, 3)); blade.computeVertexNormals(); add(needle, blade, facet);
  for (const y of [1, -1]) add(needle, new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 24 }, (_x, i) => { const x = -L + (L * 1.12 * i) / 23; return new Vector3(x, y * wide(Math.max(x, -L + 1e-4)), 0); })), 60, 0.014, 10)); add(needle, new TubeGeometry(new CatmullRomCurve3([new Vector3(-L, 0, 0), new Vector3(-0.1, 0, 0)]), 1, 0.01, 8)); add(needle, new TorusGeometry(0.1, 0.02, 12, 40)); add(needle, new SphereGeometry(0.052, 24, 16));

  let W0 = 1; let H0 = 1; let ang = 2.6; let vel = 0; const born = performance.now();
  return {
    resize(w, h) { W0 = w; H0 = h; gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    /** x, y, size in canvas pixels. aim: angle in radians the needle should point to. */
    draw({ x, y, size, align, aim, dt, tilt, calm }) {
      const now = (performance.now() - born) / 1000; const t = calm ? 0 : now; const u = (2 * DIST * Math.tan((FOV / 2) * RAD)) / H0; const k = ease(clamp(align)); const free = 1 - k; const show = calm ? 1 : 1 - (1 - clamp(now / 1.7)) ** 4; const s = (size / 2 / 1.22) * u * (0.55 + 0.45 * show);
      root.position.set((x - W0 / 2) * u, (H0 / 2 - y) * u, 0); root.scale.setScalar(s); const turn = (1 - show) * 3;
      root.rotation.set(tilt.y * 0.16 + free * -0.1, tilt.x * 0.22, 0); outer.rotation.set(free * (-0.62 + 0.1 * Math.sin(t * 0.5)), free * (0.6 + 0.16 * Math.sin(t * 0.37)) + turn, 0); inner.rotation.set(free * (1.02 + 0.22 * Math.sin(t * 0.43)) + k * Math.PI * 2, free * (-0.5 + 0.2 * Math.cos(t * 0.31)) - turn, 0); needle.rotation.set(free * -0.3, free * 0.42 + turn * 0.6, 0); needle.position.z = 0.09;
      let d = aim - ang; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; if (calm) ang += d; else { const to = ang + d; for (let i = Math.max(1, Math.min(60, Math.round(dt * 120))); i > 0; i -= 1) { const h = Math.min(dt, 0.5) / Math.max(1, Math.min(60, Math.round(dt * 120))); vel += ((to - ang) * 95 - vel * 7) * h; ang += vel * h; } } needle.rotation.z = ang;
      paper.position.z = -s * (0.34 + free * 0.7); sun.target.position.copy(root.position); sun.position.set(root.position.x - 2.4, root.position.y + 3.4, 6.5); paper.material.opacity = 0.3 * show; gl.render(scene, cam); return !calm;
    },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); }); [gold, facet, paper.material].forEach((m) => m.dispose()); env.dispose(); pm.dispose(); gl.dispose(); },
  };
}
