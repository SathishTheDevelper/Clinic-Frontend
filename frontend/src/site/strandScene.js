import { COUNT, POINTS, sheet, toneOf } from './strandShapes';

const SEG = 96;
const VERT = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec2 at; // x: along the strand, y: which side
uniform sampler2D A, B; uniform vec2 res, mid, comb, pull; uniform float size, k, windA, windB, t, dpr, grow;
out float tone; out float power; out float side; out float along; out float wide; uniform float tones[${COUNT}];
float rnd(float n) { return fract(sin(n * 91.3 + 4.1) * 43758.5453); }
vec4 pick(sampler2D s, float u, float row) { return texture(s, vec2((u * ${POINTS - 1}. + .5) / ${POINTS}., row)); }
vec4 place(float u, float id, float row, float m) {
  vec4 a = pick(A, u, row), b = pick(B, u, row); vec4 p = mix(a, b, m); float fly = sin(m * 3.14159);
  p.xy += fly * vec2(sin(u * 5. + id * .021 + t * .5), cos(u * 4. + id * .034)) * (.16 + .2 * rnd(id));
  float w = mix(windA, windB, m) * u * u; p.x += w * (.075 * sin(t * .9 - u * 3.4 + p.y * 1.6) + .03 * sin(t * 1.7 - u * 7. + id * .09)); p.y += w * .05 * sin(t * .75 - u * 4. + id * .03);
  vec2 d = p.xy - comb; p.xy += pull * exp(-dot(d, d) * 9.) * u; return p;
}
void main() {
  float id = float(gl_InstanceID); float row = (id + .5) / ${COUNT}.; float m = clamp(k * 1.55 - rnd(id) * .4 - .15 * at.x, 0., 1.); m = m * m * (3. - 2. * m); float e = 1. / ${SEG}.;
  vec4 p = place(at.x, id, row, m); vec2 dir = place(min(1., at.x + e), id, row, m).xy - place(max(0., at.x - e), id, row, m).xy; vec2 n = normalize(vec2(-dir.y, dir.x) + 1e-6);
  wide = max(1.1 * dpr, p.z * size * .0062); vec2 px = mid + p.xy * vec2(size, -size) + n * vec2(1., -1.) * at.y * (wide * .5 + dpr * .6);
  gl_Position = vec4(px / res * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); tone = tones[gl_InstanceID]; power = p.w * step(at.x, grow * 1.5 - rnd(id + 3.) * .5); side = at.y * (wide * .5 + dpr * .6); along = at.x;
}`;
const FRAG = `#version 300 es
precision highp float; in float tone, power, side, along, wide; uniform vec3 low, midc, high; uniform float lift, dpr; out vec4 o;
void main() { float edge = clamp((wide * .5 - abs(side)) / dpr + .5, 0., 1.); vec3 c = tone < .4 ? mix(high, midc, tone / .4) : mix(midc, low, (tone - .4) / .6); vec3 lit = tone < .4 ? vec3(1., .86, .98) : mix(vec3(.96, .62, .93), vec3(.72, .42, .86), (tone - .4) / .6); c = mix(c, lit, lift); c += .09 * sin(along * 9. + tone * 5.) * (1. - lift * .5); float a = edge * power; o = vec4(c * a, a); }`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** All strands in one drawing. `keys` are the pictures in order; `draw` gets a number between them: 1.4 is on the way from picture 1 to picture 2. */
export const createStrands = (keys, deep, bright) => (canvas) => {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true }); if (!gl) throw new Error('No WebGL');
  const part = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }; const p = gl.createProgram(); gl.attachShader(p, part(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, part(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'Shader'); gl.useProgram(p);
  const u = (n) => gl.getUniformLocation(p, n); const at = Object.fromEntries(['A', 'B', 'res', 'mid', 'comb', 'pull', 'size', 'k', 'windA', 'windB', 't', 'dpr', 'grow', 'low', 'midc', 'high', 'lift'].map((n) => [n, u(n)]));
  const strip = new Float32Array((SEG + 1) * 4); for (let i = 0; i <= SEG; i += 1) strip.set([i / SEG, -1, i / SEG, 1], i * 4); const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, strip, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const pics = keys.map((key) => { const { data, wind } = sheet(key); const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, POINTS, COUNT, 0, gl.RGBA, gl.FLOAT, data); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v); return { tex, wind }; });
  gl.uniform1i(at.A, 0); gl.uniform1i(at.B, 1); gl.uniform1fv(u('tones'), Float32Array.from({ length: COUNT }, (_x, i) => toneOf(i / (COUNT - 1)))); gl.uniform3fv(at.low, mix(rgb(deep), [0, 0, 0], 0.08)); gl.uniform3fv(at.midc, rgb(bright)); gl.uniform3fv(at.high, mix(rgb(bright), [1, 0.72, 0.9], 0.36)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let [W, H, dpr] = [1, 1, 1]; const born = performance.now(); let last = null; const pull = [0, 0]; let lift = 0;
  return {
    resize(w, h) { dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.width = Math.round(w * dpr); H = canvas.height = Math.round(h * dpr); gl.viewport(0, 0, W, H); },
    draw({ x, y, size, pic, dark, dt, calm, pointer }) {
      const i = Math.min(pics.length - 1, Math.floor(pic)); const j = Math.min(pics.length - 1, i + 1); const t = calm ? 0 : (performance.now() - born) / 1000; lift = calm ? dark : lift + (dark - lift) * (1 - Math.exp(-6 * dt));
      // The mouse combs the strands: they follow its movement and fall back.
      const m = [(((pointer.x + 1) / 2) * window.innerWidth - x) / size, -((((pointer.y + 1) / 2) * window.innerHeight - canvas.getBoundingClientRect().top) - y) / size]; if (last && !calm) for (const q of [0, 1]) pull[q] += (Math.max(-0.5, Math.min(0.5, (m[q] - last[q]) * 9)) - pull[q]) * (1 - Math.exp(-4 * dt)); last = m;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pics[i].tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pics[j].tex);
      gl.uniform2f(at.res, W, H); gl.uniform2f(at.mid, x * dpr, y * dpr); gl.uniform1f(at.size, size * dpr); gl.uniform2f(at.comb, ...m); gl.uniform2f(at.pull, ...pull); gl.uniform1f(at.k, pic - i); gl.uniform1f(at.windA, calm ? 0 : pics[i].wind); gl.uniform1f(at.windB, calm ? 0 : pics[j].wind); gl.uniform1f(at.t, t); gl.uniform1f(at.dpr, dpr); gl.uniform1f(at.grow, calm ? 1 : Math.min(1, t / 2.1)); gl.uniform1f(at.lift, lift); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, COUNT);
    },
    dispose() { pics.forEach((q) => gl.deleteTexture(q.tex)); gl.deleteBuffer(buf); gl.deleteProgram(p); },
  };
};
