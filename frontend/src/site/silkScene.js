import { Color, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } from 'three';

const FRAG = `precision highp float; varying vec2 v; uniform float t, k, turn; uniform vec2 r, m; uniform vec3 deep, mid, shine;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h(vec2 p){ p=rot(-.55+turn*.35)*p; p.x+=.32*sin(p.y*1.35+t*.22)+.16*sin(p.y*2.9-t*.17+turn); p.y+=.18*sin(p.x*1.9+t*.13);
 float a=sin(p.x*3.1+sin(p.y*1.1+t*.12)*1.25+turn*1.6); float b=sin(p.x*6.7+p.y*1.7-t*.19); float c=sin(p.x*13.+p.y*3.1+sin(p.y*4.)*.6); return .3*a+.115*b+.022*c; }
void main(){ vec2 p=(v-.5)*r/min(r.x,r.y)*2.1; vec2 q=(m*.5)*r/min(r.x,r.y)*2.1; float d=length(p-q); p+=normalize(p-q+1e-4)*.16*exp(-d*d*2.2);
 float e=.006; float z=h(p); vec3 n=normalize(vec3(-(h(p+vec2(e,0.))-z)/e,-(h(p+vec2(0.,e))-z)/e,1.25));
 vec3 l=normalize(vec3(-.55+m.x*.35,.65-m.y*.2,.75)); vec3 e2=vec3(0.,0.,1.); vec3 f=normalize(l+e2); float dif=clamp(dot(n,l),0.,1.); float tn=dot(normalize(vec3(n.z,0.,-n.x)),f); float sp=pow(sqrt(max(0.,1.-tn*tn)),46.)*smoothstep(0.,.5,dif); float edge=pow(1.-n.z,2.2);
 vec3 c=mix(deep,mid,smoothstep(.05,.95,dif)); c+=shine*sp*.52; c+=shine*edge*.2*dif; c*=.72+.28*smoothstep(-.42,.3,z); c=mix(c,deep*.75,k); gl_FragColor=vec4(pow(c,vec3(.4545)),1.); }`;
/** Moving silk, drawn by the graphics card. */
export const createSilk = (gold) => (canvas) => {
  const gl = new WebGLRenderer({ canvas, powerPreference: 'high-performance' }); const scene = new Scene(); const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); const u = { t: { value: 0 }, k: { value: 0 }, turn: { value: 0 }, r: { value: new Vector2(1, 1) }, m: { value: new Vector2() }, deep: { value: new Color('#04211a') }, mid: { value: new Color('#14785a') }, shine: { value: new Color(gold) } }; const mat = new ShaderMaterial({ uniforms: u, fragmentShader: FRAG, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', depthTest: false }); const geo = new PlaneGeometry(2, 2); scene.add(new Mesh(geo, mat)); let time = 3;
  return { resize(w, h) { gl.setPixelRatio(Math.min(w < 700 ? 1.5 : 1.25, window.devicePixelRatio || 1)); gl.setSize(w, h, false); u.r.value.set(w, h); }, draw({ at, dt, calm, pointer, dim }) { if (!calm) time += dt * 1.6; u.t.value = time; u.turn.value = at * 0.9; u.k.value = dim; u.m.value.set(pointer.x, -pointer.y); gl.render(scene, cam); }, dispose() { geo.dispose(); mat.dispose(); gl.dispose(); } };
};
