// ДОРОГА В БОТСАД: проезд, лесенка, тропа вдоль забора, дырка и ближний кусок сада.
// Остальной сад: botsad-park.js, грузится вместе с тропой.
// Источники и догадки: review/botsad.md. Рельеф есть всегда, остальное строится порциями при подходе.
import * as THREE from 'three';
import { bakeShader, NOISE } from './materials.js';
import { hyp, fa, FENCE, DRIVE, STEPS, TRAIL, ALLEY, ROADS, ROWS, HOLE, FD, FN, TRACKS, EDGE_S, EDGE_W, DEM, B11, B11A, GARDEN, OUTER } from './botsad-near.js';

let sd = 1936; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647, rr = (a, b) => a + R() * (b - a), pick = a => a[R() * a.length | 0];
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const M = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
// точки через шаг: [x, z, ux, uz, пройдено]
function walk(p, st, from = 0) { const o = []; let s = from, a = 0; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], L = hyp(dx, dz); while (s <= a + L + 1e-6) { const t = (s - a) / L; o.push([p[i - 1][0] + dx * t, p[i - 1][1] + dz * t, dx / L, dz / L, s]); s += st; } a += L; } return o; }
function dist(p, x, z) { let b = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); b = Math.min(b, hyp(x - ax - dx * t, z - az - dz * t)); } return b; }
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

export default function (ctx) {
const { scene, Batch, mats, renderer } = ctx, old = ctx.groundY ?? ctx.groundAt ?? (() => 0);
const uTime = { value: 0 }, uC = { value: new THREE.Vector3() }; let park = null; ctx.worldLimit = Math.max(ctx.worldLimit ?? 0, 1500);

let land = null; scene.traverse(o => { if (o.name === 'house:land') land = o; });
const lines = k => land ? [...new Set(Array.from({ length: land.geometry.attributes.position.count }, (_, i) => +land.geometry.attributes.position.array[i * 3 + k].toFixed(4)))].sort((a, b) => a - b) : null;
const LX = lines(0), LZ = lines(2), snap = (l, v) => l ? l.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) : v;
// участок в форме Г: край лежит ровно на линиях сетки двора
const X0 = snap(LX, -59), XC = snap(LX, 58), X1 = snap(LX, 160), Z0 = snap(LZ, -320), ZC = snap(LZ, -62), Z1 = snap(LZ, -8);
const mine = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1 && (x > XC || z < ZC);
if (land) { const P = land.geometry.attributes.position.array, ix = land.geometry.index.array, o = []; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3]; if (!mine((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3)) o.push(ix[i], ix[i + 1], ix[i + 2]); } land.geometry.setIndex(o);
// пока сад виден, землю за двором рисует он: у двора остаётся только середина
const c = []; for (let i = 0; i < o.length; i += 3) { const [a, b, d] = [o[i] * 3, o[i + 1] * 3, o[i + 2] * 3], x = (P[a] + P[b] + P[d]) / 3, z = (P[a + 2] + P[b + 2] + P[d + 2]) / 3; if (x > -150 && x < 160 && z > -62 && z < 140 || x < -350) c.push(o[i], o[i + 1], o[i + 2]); } land.userData.cut = [land.geometry.index, new THREE.BufferAttribute(new (o.length ? land.geometry.index.array.constructor : Uint32Array)(c), 1)]; }
// край мира открываем только там, где дальше идёт наш маршрут
for (const c of ctx.colliders) if (c.world) { if (c.x0 > 50 && c.z1 > 0) c.z0 = Math.max(c.z0, -7); else if (c.z1 <= -60 && c.x1 > 40) c.x1 = 16; }

const bs = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], cl = (v, n) => v < 0 ? 0 : v > n ? n : v;
const dem = (x, z) => { const u = (x + 60) / 20, v = (z + 320) / 20, i = Math.floor(u), j = Math.floor(v), a = bs(u - i), b = bs(v - j); let h = 0; for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += DEM[cl(j + q - 1, 16)][cl(i + p - 1, 11)] * a[p] * b[q]; return h / 10; };
const base = (x, z) => { let h = old(x, z); if (!mine(x, z)) return h; if (park) h = lerp(park.F(x, z), h, inside(B11, x, z) ? 1 : S(22, 9, dist(B11, x, z)));
const corner = hyp(Math.max(0, x - XC), Math.max(0, ZC - z)), w = S(0, 13, corner) * S(0, 11, Z1 - z) * S(0, 42, X1 - x) * S(0, 16, z - Z0) * S(0, 34, x - X0) * (inside(B11, x, z) ? 0 : S(3, 15, dist(B11, x, z)));
return w ? lerp(h, dem(x, z) + .16 * Math.sin(x * .37 + z * .21) + .12 * Math.sin(x * .19 - z * .43), w) : h; };
const roads = []; function bench(p, r0, r1, fix) { const q = walk(p, 2), h = q.map((a, i) => fix ? fix(i / (q.length - 1)) : base(a[0], a[1])); for (let k = 0; !fix && k < 6; k++) for (let i = 1; i + 1 < h.length; i++) h[i] = (h[i - 1] + 2 * h[i] + h[i + 1]) / 4;
const xs = q.map(a => a[0]), zs = q.map(a => a[1]); roads.push({ q, h, r0, r1, bx: [Math.min(...xs) - r1, Math.max(...xs) + r1, Math.min(...zs) - r1, Math.max(...zs) + r1] }); }
const dy0 = old(XC, -19.2), top = dem(83.5, -24.9), lowY = Math.min(top - 2.3, dy0 + 2.6);
bench([[58, -18.7], ...DRIVE.slice(2)], 2.6, 7, t => lerp(dy0, lowY, S(0, .72, t))); bench(TRAIL, .8, 2.8); bench(STEPS, 1.1, 3, t => lerp(lowY, top, t));
bench(ALLEY, 3, 7); for (const r of ROADS) bench(r, 2.6, 7);
const land1 = (x, z) => { let y = base(x, z); for (const r of roads) { if (x < r.bx[0] || x > r.bx[1] || z < r.bx[2] || z > r.bx[3]) continue; let b = 1e9, h = 0; for (let i = 1; i < r.q.length; i++) { const a = r.q[i - 1], c = r.q[i], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = hyp(x - a[0] - dx * t, z - a[1] - dz * t); if (d < b) { b = d; h = lerp(r.h[i - 1], r.h[i], t); } } y = lerp(h, y, S(r.r0, r.r1, b)); }
return y - .17 * S(1.15, .2, hyp(x - HOLE.x, z - HOLE.z)); };
const span = (a, b, st) => { const o = []; for (let i = 0, n = Math.max(1, Math.round((b - a) / st)); i < n; i++) o.push(lerp(a, b, i / n)); return o; };
const GX = [...span(X0, -20, 3), ...span(-20, 17, 2), ...span(17, 24, .7), ...span(24, XC, 2), ...span(XC, 100, 2), ...span(100, X1, 3), X1], GZ = [...span(Z0, -302, 3), ...span(-302, -143, 2), ...span(-143, -135, .8), ...span(-135, ZC, 2), ...span(ZC, Z1, 2), Z1];
const W = GX.length, GH = new Float32Array(W * GZ.length), out = (x, z) => x < XC - 1e-4 && z > ZC + 1e-4;
function* fill() { for (let j = 0; j < GZ.length; j++) { const z = GZ[j]; GX.forEach((x, i) => { const edge = i === 0 || i === W - 1 || j === 0 || j === GZ.length - 1 || x <= XC + 1e-4 && z >= ZC - 1e-4; GH[j * W + i] = edge ? park ? park.F(x, z) : old(x, z) : land1(x, z); }); if (j % 4 === 3) yield; } } run(fill());
const seek = (a, v) => { let l = 0, h = a.length - 1; while (h - l > 1) { const m = (l + h) >> 1; a[m] <= v ? l = m : h = m; } return l; };
const gy = ctx.groundY = ctx.groundAt = (x, z) => { if (!mine(x, z)) return park ? park.F(x, z) : old(x, z); const i = seek(GX, x), j = seek(GZ, z), u = (x - GX[i]) / (GX[i + 1] - GX[i]), v = (z - GZ[j]) / (GZ[j + 1] - GZ[j]), k = j * W + i, a = GH[k], b = GH[k + 1], c = GH[k + W + 1], d = GH[k + W];
return v > u ? a + (d - a) * v + (c - d) * u : a + (b - a) * u + (c - b) * v; };

function run(g) { let r; while (!(r = g.next()).done); return r.value; }
// холст рисуется сразу, а не копится до первого чтения
const flush = c => c.getImageData(0, 0, 1, 1);
// холст в видеокарту полосами, keep получает копию
function* send(t, keep) { const { width: w, height: h } = t.image, c = t.image.getContext('2d'), n = 2 ** 17 / w | 0, gl = renderer.getContext(), T = gl.TEXTURE_2D; if (!renderer.properties.get(t).__webglInit) { t.source.dataReady = false; renderer.initTexture(t); t.source.dataReady = true; } yield;
for (let y = 0; y < h; y += n) { const q = Math.min(n, h - y), d = c.getImageData(0, y, w, q).data; keep?.set(d, y * w * 4); renderer.state.bindTexture(T, renderer.properties.get(t).__webglTexture); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, t.flipY], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v); gl.texSubImage2D(T, 0, 0, t.flipY ? h - y - q : y, w, q, gl.RGBA, gl.UNSIGNED_BYTE, d); if (y + n >= h) gl.generateMipmap(T); renderer.state.unbindTexture(); yield; } return keep; }
const canvas = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const bake = (g, w, m, data) => bakeShader(renderer, g, { w, h: w, mx: m, my: m, data });
const MW = X1 - X0, MH = Z1 - Z0, CW = 1024, CH = Math.round(1024 * MH / MW);
const shade = (q, can, fill = 1.45) => { q.uniforms.uDM = { value: tMac }; q.uniforms.uDS = ctx.U.uSunD; q.uniforms.uTime = uTime; if (!/varying vec3 vB;/.test(q.vertexShader)) { q.vertexShader = q.vertexShader.replace('#include <common>', '$&\nvarying vec3 vB;').replace('#include <project_vertex>', `$&
{ vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
vB=(modelMatrix*wq).xyz; }`); q.fragmentShader = q.fragmentShader.replace('#include <common>', '$&\nvarying vec3 vB;'); }
q.fragmentShader = q.fragmentShader.replace('void main() {', `uniform sampler2D uDM; uniform vec3 uDS; ${/uniform float uTime/.test(q.fragmentShader) ? '' : 'uniform float uTime;'} float gDap=0., gOpen=1.;
#define DSH(a,b,c,d,e,f) max(getShadow(a,b,c,d,e,f)*gOpen,gDap)
float dapple(){ vec2 g=vB.xz-uDS.xz/max(uDS.y,.18)*vB.y; g+=.05*vec2(sin(uTime*.9+g.y*.4),cos(uTime*.7+g.x*.5)); float a=texture2D(uDM,g/9.).g, b=texture2D(uDM,g.yx/4.1+.37).g, c=texture2D(uDM,g/70.).r; return smoothstep(.60,.80,a*.62+b*.38+(c-.5)*.35)*.85; }
void main() {`)
.replace('#include <lights_fragment_begin>', `float gCan=${can}; gDap=dapple()*gCan;\n` + THREE.ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap', 'DSH( directionalShadowMap'))
.replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(${(fill * 1.06).toFixed(2)},${fill.toFixed(2)},${(fill * .74).toFixed(2)}),gCan);\n#include <aomap_fragment>`); };
const shaded = (m, key, can = '1.', fill) => { const b = m.onBeforeCompile; m.onBeforeCompile = (q, g) => { b?.call(m, q, g); shade(q, can, fill); }; m.customProgramCacheKey = () => 'botsad:' + key; return m; };
// у стыка с землёй двора подстилка сходит на нет
const edge = c => { c.globalCompositeOperation = 'source-over'; for (const [x0, z0, dx, dz, w, h] of [[XC, ZC, 9, 0, 9, Z1 - ZC], [X0, ZC, 0, -9, XC - X0 + 9, 9], [XC, Z1, 0, -7, MW, 7]]) { const g = c.createLinearGradient(x0, z0, x0 + dx, z0 + dz); g.addColorStop(.15, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x0, dz ? z0 + dz : z0, w, h); } };
// R асфальт, G голая земля, B подстилка
const mask = canvas(CW, CH, c => { const k = CW / MW; c.fillStyle = '#000'; c.fillRect(0, 0, CW, CH); c.setTransform(k, 0, 0, k, -X0 * k, -Z0 * k); c.globalCompositeOperation = 'lighter'; c.lineCap = c.lineJoin = 'round';
const path = p => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); }, line = (p, w, s, a = 1) => { c.globalAlpha = a; c.strokeStyle = s; c.lineWidth = w; path(p); c.stroke(); c.globalAlpha = 1; };
c.fillStyle = '#00f'; path([[125, 0], ...FENCE.slice(1), [-60, -205], [-60, 0]]); c.fill(); for (const r of ROWS) { line(r, 8, '#00f', .5); line(r, 5, '#00f', .5); }
for (const t of TRACKS) { line(t, 1.6, '#0f0', .28); line(t, .5, '#0f0', .7); } for (const p of [TRAIL, [...STEPS, TRAIL[1]]]) { line(p, 2.1, '#0f0', .28); line(p, .62, '#0f0', .72); }
line([[17.6, -137.6], [HOLE.x - FN[0] * .4, HOLE.z - FN[1] * .4], [HOLE.x + FN[0] * 1.6, HOLE.z + FN[1] * 1.6]], 1.25, '#0f0'); line([[34, -243], [47.5, -257], [27, -257], [37, -248]], 4, '#0f0', .25);
for (let i = 0; i < 260; i++) { c.globalAlpha = rr(.1, .4); c.fillStyle = '#0f0'; const x = rr(-20, 110), z = rr(-290, -20); c.beginPath(); c.ellipse(x, z, rr(.4, 2), rr(.3, 1.2), R() * 3, 0, 6.3); c.fill(); } c.globalAlpha = 1;
edge(c);
line([...DRIVE], 4.2, '#f00'); for (const r of [ALLEY, ...ROADS]) line(r, 4.6, '#f00'); }, false);
mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping; mask.flipY = false; mask.needsUpdate = true;
const tMac = bake('vec3 pattern(vec2 uv){ return vec3(fbm(uv*16.,vec2(16.),3),noise(uv*16.+5.,vec2(16.)),fbm(uv*16.+40.,vec2(16.),3)); }', 256, 1, true);
const tLit = bake(`vec3 pattern(vec2 uv){ vec3 c=mix(vec3(.17,.15,.11),vec3(.29,.26,.18),fbm(uv*9.,vec2(9.),5)); for(int i=0;i<3;i++){ float n=26.+float(i)*13.; vec2 q=uv*n+float(i)*3.7, id=floor(q); vec2 h=hash22(id,vec2(n)), h2=hash22(id+19.,vec2(n)); vec2 p=fract(q)-.5-(h-.5)*.5; float a=h2.x*6.28; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; float l=length(p*vec2(1.,2.1)); float on=step(.34,h2.y)*smoothstep(.33,.27,l);
vec3 lc=mix(vec3(.36,.30,.20),vec3(.50,.44,.30),h.x); lc=mix(lc,vec3(.30,.37,.16),step(.62,h.y)); lc*=.78+.4*smoothstep(.0,.05,abs(p.y)); c=mix(c*(1.-.35*step(.34,h2.y)*smoothstep(.42,.30,l)),lc,on); } return c; }`, 1024, 2.6);
const tDirt = bake('vec3 pattern(vec2 uv){ float n=fbm(uv*7.,vec2(7.),6); vec3 c=mix(vec3(.31,.255,.19),vec3(.53,.45,.345),n); vec3 v=voronoi(uv*34.,vec2(34.)); c=mix(c,vec3(.47,.42,.35)*(.7+.4*v.z),step(.90,v.z)*smoothstep(.26,.16,v.x)); return c*(.88+.22*hash21(floor(uv*380.))); }', 512, 2.4);
const bark = bake('vec3 pattern(vec2 uv){ vec2 w=vec2(noise(uv*vec2(5.,4.),vec2(5.,4.)),noise(uv*vec2(4.,5.)+9.,vec2(4.,5.)))-.5; vec2 q=uv+w*vec2(.07,.03); float a=abs(noise(q*vec2(12.,1.),vec2(12.,1.))-.5)*2., b=abs(noise(q*vec2(25.,2.)+3.,vec2(25.,2.))-.5)*2., n=fbm(uv*vec2(26.,14.),vec2(26.,14.),4); float e=smoothstep(.02,.34,a)*.7+smoothstep(.0,.3,b)*.3; vec3 c=mix(vec3(.19,.16,.13),vec3(.42,.37,.31),e*(.5+.65*n)); return mix(c,vec3(.34,.38,.23),.38*smoothstep(.58,.8,noise(uv*5.,vec2(5.)))); }', 512, 1), birch = bake('vec3 pattern(vec2 uv){ float n=noise(uv*vec2(5.,42.),vec2(5.,42.)), m=noise(uv*vec2(3.,9.)+4.,vec2(3.,9.)); vec3 c=vec3(.86,.85,.80)*(.86+.2*fbm(uv*12.,vec2(12.),3)); return mix(c,vec3(.13,.12,.11),smoothstep(.70,.80,n)*step(.42,m)); }', 256, 1);
const grassMap = land?.material.map ?? mats.grass.map, aspMap = mats.asphalt.map;
const wp = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '$&\nvarying vec3 vB;').replace('#include <project_vertex>', '$&\nvB=(modelMatrix*vec4(transformed,1.)).xyz;'); };
const landMat = (mask, [X0, Z0, MW, MH], { key, edge = '.35', vert }) => { const landM = new THREE.MeshStandardMaterial({ map: grassMap, roughness: 1 }); landM.onBeforeCompile = q => { Object.assign(q.uniforms, { uCp: uC, uMk: { value: mask }, uMc: { value: tMac }, uLt: { value: tLit }, uDt: { value: tDirt }, uAs: { value: aspMap } }); wp(q);
q.fragmentShader = q.fragmentShader.replace('#include <common>', '$&\nvarying vec3 vB; uniform vec3 uCp; uniform sampler2D uMk,uMc,uLt,uDt,uAs;').replace('#include <map_fragment>', `$&
{ vec2 g=vB.xz, w=g+512.; vec3 mk=texture2D(uMk,(g-vec2(${X0.toFixed(2)},${Z0.toFixed(2)}))/vec2(${MW.toFixed(2)},${MH.toFixed(2)})).rgb; float n1=texture2D(uMc,w*.9/16.).r, n2=texture2D(uMc,w*.13/16.).r, n3=texture2D(uMc,w*.05/16.).b;
vec3 c=diffuseColor.rgb; c=mix(c*(.75+.5*n2),mix(c,vec3(dot(c,vec3(.4,.5,.1)))*vec3(1.12,1.04,.62),.42)*(.6+.42*n2),smoothstep(24.,1.,length(max(vec2(g.x-58.,-62.-g.y),0.)))); c=mix(c,c*vec3(1.28,1.08,.72),smoothstep(.5,.72,n3));
vec3 lt=texture2D(uLt,g/2.6).rgb; lt=mix(lt,texture2D(uLt,g.yx/4.7+.3).rgb,.35); c=mix(c,lt*(.7+.6*n2),smoothstep(.42,.80,mk.b*.92+(n1-.5)*1.1+(n2-.5)*.9)*.9);
float n4=texture2D(uMc,w*1.7/16.).g, n5=texture2D(uMc,w*4.3/16.).r, ed=mk.g+(n1-.5)*.62+(n4-.5)*.34+(n5-.5)*.2, tr=smoothstep(.40,.62,ed); vec3 dt=mix(texture2D(uDt,g/2.4).rgb,texture2D(uDt,g.yx/5.3+.4).rgb,.4)*vec3(1.03,.97,.87)*(.62+.62*n2)*(.80+.34*n5); dt*=1.-.28*smoothstep(.62,.95,mk.g)*(.4+.6*n4);
dt=mix(dt,lt*1.08,smoothstep(.54,.66,n4*.55+n1*.5)*(1.-.55*smoothstep(.6,.95,mk.g))); c=mix(c,dt,tr);
vec3 as=texture2D(uAs,g/5.).rgb*vec3(.86,.90,.96)*(.74+.48*n2); as=mix(as,lt,smoothstep(.60,.72,n1*.5+n2*.6)*(.12+.63*mk.b)); c=mix(c,as,smoothstep(.40,.60,mk.r+(n1-.5)*${edge})); diffuseColor.rgb=c; gCanL=smoothstep(.2,.7,mk.b+mk.g*.25); gOpenL=1.-gCanL*.82*smoothstep(24.,42.,distance(vB,uCp)); }`).replace('#include <common>', '$&\nfloat gCanL=0., gOpenL=1.;'); vert?.(q); shade(q, 'gCanL'); q.fragmentShader = q.fragmentShader.replace('gDap=dapple()*gCan;', 'gDap=dapple()*gCan; gOpen=gOpenL;'); };
landM.customProgramCacheKey = () => 'botsad:land' + key; return landM; }, landM = landMat(mask, [X0, Z0, MW, MH], { key: '' });
// два меша одной формы: подробный рядом, грубый для вида издалека
function* terrain(si, sj, name) { const I = GX.map((_, i) => i).filter(i => i % si === 0 || i === W - 1 || Math.abs(GX[i] - XC) < 1e-3), J = GZ.map((_, j) => j).filter(j => j % sj === 0 || j === GZ.length - 1 || Math.abs(GZ[j] - ZC) < 1e-3), w = I.length, P = [], N = [], U = [], ix = [];
const H = (i, j) => GH[cl(j, GZ.length - 1) * W + cl(i, W - 1)];
for (const j of J) { if (j % 4 === 0) yield; for (const i of I) { const x = GX[i], z = GZ[j], a = cl(i - si, W - 1), b = cl(i + si, W - 1), c = cl(j - sj, GZ.length - 1), d = cl(j + sj, GZ.length - 1), n = V(-(H(b, j) - H(a, j)) / (GX[b] - GX[a]), 1, -(H(i, d) - H(i, c)) / (GZ[d] - GZ[c])).normalize(); P.push(x, H(i, j), z); N.push(n.x, n.y, n.z); U.push(x, z); } }
const has = (a, b) => a >= 0 && b >= 0 && a + 1 < w && b + 1 < J.length && !(GX[I[a + 1]] <= XC + 1e-3 && GZ[J[b]] >= ZC - 1e-3);
for (let j = 0; j + 1 < J.length; j++) { if (j % 8 === 0) yield; for (let i = 0; i + 1 < w; i++) { if (!has(i, j)) continue; const a = j * w + i, b = a + 1, d = a + w, c = d + 1; ix.push(a, d, c, a, c, b);
for (const [p, q, o] of [[a, b, has(i, j - 1)], [c, d, has(i, j + 1)], [d, a, has(i - 1, j)], [b, c, has(i + 1, j)]]) if (!o) { const k = P.length / 3; for (const [e, s] of [[p, 0], [q, 0], [q, 2.4], [p, 2.4]]) { P.push(P[e * 3], P[e * 3 + 1] - s, P[e * 3 + 2]); N.push(0, 1, 0); U.push(U[e * 2], U[e * 2 + 1]); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } } } yield;
const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(n, fa(a, s)); g.setIndex(ix);
const m = new THREE.Mesh(g, landM); m.name = 'botsad:' + name; m.receiveShadow = true; m.matrixAutoUpdate = m.visible = false; scene.add(m); yield; return m; }
let fine = run(terrain(1, 1, 'land')), coarse = run(terrain(5, 5, 'land-far')), maskD; coarse.visible = true;

// дальние деревья двора: поднимаем на новый рельеф, а вблизи заменяем своими
const moved = []; scene.traverse(o => { if (!o.isInstancedMesh || !o.material.isMeshLambertMaterial) return; const m = new THREE.Matrix4(), z0 = new THREE.Matrix4().makeScale(0, 0, 0), l = [];
for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const x = m.elements[12], z = m.elements[14]; if (!mine(x, z)) continue; m.elements[13] += gy(x, z) - old(x, z); o.setMatrixAt(i, m); l.push([i, m.clone(), z0]); }
if (l.length) { o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); moved.push([o, l]); } });

const root = new THREE.Group(); root.name = 'botsad'; root.visible = false; scene.add(root);
const cols = [], grid = new Map(), ck = (x, z) => ((x + 640) >> 4) * 1000 + ((z + 1600) >> 4), hash = c => { const k = ck((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2); (grid.get(k) ?? grid.set(k, []).get(k)).push(c); }, col = (x, z, h, y0, y1) => cols.push({ x0: x - h, x1: x + h, z0: z - h, z1: z + h, y0, y1, botsad: true });
const wall = (p, up = 30, st = .3, h = .14) => { for (const [x, z] of walk(p, st)) { const g = gy(x, z); col(x, z, h, g - 3, g + up); } };
const add = (m, name, cast = false, recv = true, to = root) => { m.name = 'botsad:' + name; m.castShadow = cast; m.receiveShadow = recv; m.updateMatrix(); m.matrixAutoUpdate = false; to.add(m); return m; };
const geom = (P, N, U, C, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', fa(P, 3)); g.setAttribute('normal', fa(N, 3)); g.setAttribute('uv', fa(U, 2)); if (C) g.setAttribute('color', fa(C, 3)); g.setIndex(ix); return g; };
function* leaves(c, w, dens, a, b, h = w) { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgb(120,105,85)'; c.lineWidth = 2; for (let i = 0; i < 9; i++) { const t = R() * 6.28; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(t) * w * .4, h / 2 + Math.sin(t) * h * .4); c.stroke(); }
for (let i = 0; i < dens; i++) { if (i % 60 === 59) { flush(c); yield; } const t = R() * 6.28, r = Math.sqrt(R()) * w * .455, l = 135 + R() * 120 | 0; c.save(); c.translate(w / 2 + Math.cos(t) * r, h / 2 + Math.sin(t) * r); c.rotate(R() * 6.28); const lg = c.createLinearGradient(0, -b, 0, b); lg.addColorStop(0, `rgb(${l * .78 | 0},${l * .8 | 0},${l * .7 | 0})`); lg.addColorStop(.48, `rgb(${l},${l},${l * .9 | 0})`); lg.addColorStop(.52, `rgb(${l * .82 | 0},${l * .84 | 0},${l * .76 | 0})`); lg.addColorStop(1, `rgb(${l * .97 | 0},${l},${l * .88 | 0})`); c.fillStyle = lg; c.beginPath(); c.moveTo(-a, 0); c.quadraticCurveTo(-a * .2, -b * 1.5, a, 0); c.quadraticCurveTo(-a * .2, b * 1.5, -a, 0); c.fill(); c.strokeStyle = 'rgba(60,60,50,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-a, 0); c.lineTo(a, 0); c.stroke(); c.restore(); } }
function leafMat(map, key, wind = 1) { const m = new THREE.MeshLambertMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true });
m.onBeforeCompile = q => { q.uniforms.uTime = uTime; q.vertexShader = q.vertexShader.replace('#include <common>', '$&\nuniform float uTime;').replace('#include <begin_vertex>', `$&
#ifdef USE_INSTANCING
{ vec3 ip=instanceMatrix[3].xyz; float sc=length(instanceMatrix[0].xyz), ph=ip.x*.13+ip.z*.17, gu=${wind.toFixed(2)}*(.6+.4*sin(uTime*.31+ph*.6)), up=clamp(position.y+1.,0.,2.); transformed.xz+=vec2(sin(uTime*1.1+ph),cos(uTime*.83+ph*1.7))*.05*gu*up/sc; transformed+=sin(uTime*vec3(3.1,3.7,2.6)+position.zxy*9.+ph*5.+uv.x*2.)*.02*gu/vec3(sc,length(instanceMatrix[1].xyz),sc); }
#endif`);
q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
m.customProgramCacheKey = () => 'botsad:leaf' + key; const b0 = m.onBeforeCompile; m.onBeforeCompile = q => { b0(q); shade(q, '1.', 1.3); // вдали мип-уровни съедают листву: возвращаем плотность; у самых глаз карточка растворяется
q.fragmentShader = q.fragmentShader.replace('#include <alphatest_fragment>', `{ vec2 dx=dFdx(vMapUv*1024.), dy=dFdy(vMapUv*1024.); float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); diffuseColor.a*=1.+lod*.17; float nr=length(vViewPosition); if(nr<1.1&&fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))>smoothstep(.35,1.1,nr)) discard; }\n#include <alphatest_fragment>`); }; ctx.litLeaves?.(m); return m; }
function trunk(bend, br, reach, from = .42) { const P = [], N = [], U = [], ix = [], tube = (pt, rad, n, m, v0, v1) => { const k = P.length / 3; for (let j = 0; j <= m; j++) { const t = j / m, c = pt(t), r = rad(t); for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, f = typeof r === 'function' ? r(a) : r; P.push(c[0] + Math.cos(a) * f, c[1], c[2] + Math.sin(a) * f); N.push(Math.cos(a), .1, Math.sin(a)); U.push(i / n * 2, lerp(v0, v1, t)); } } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = k + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; ix.push(a, c, d, a, d, b); } };
const ax = t => [Math.sin(t * 2.2) * bend, t, Math.sin(t * 3.1 + 1) * bend * .6 - .84 * bend * .6]; tube(t => ax(t * t), t => a => (1 - .62 * t * t) * (1 + (t < .3 ? .55 * (1 - t / .3) ** 2 * (1 + .6 * Math.sin(a * 5 + 1)) : 0)), 8, 5, 0, 6);
for (let i = 0; i < br; i++) { const h = lerp(from, .92, i / br), a = i * 2.4 + rr(-.3, .3), o = ax(h), L = reach * rr(.7, 1.1) * (1.15 - h * .5); tube(t => [o[0] + Math.cos(a) * L * t, h + (.34 * t - .08 * t * t) * (1.2 - h * .4), o[2] + Math.sin(a) * L * t], t => .42 * (1 - .8 * t), 4, 2, 0, 3); } return geom(P, N, U, null, ix); }
const BH = 2, SP = 2.5 / 21, RL = .2, RT = 1.8; let bars = null, barAt = [1e9, 0];
function* barFence() { const B = { P: [], N: [], U: [], K: [], I: [] }, F = { P: [], N: [], U: [], I: [] }, list = [];
const G = b => { const g = geom(b.P, b.N, b.U, null, b.I); if (b.K) g.setAttribute('aK', fa(b.K, 2)); return g; };
const tube = (pts, w, h, K, sd = 4, hs) => { const n = pts.length, k0 = B.P.length / 3; for (let i = 0; i < n; i++) { const a = V(...pts[Math.max(0, i - 1)]), b = V(...pts[Math.min(n - 1, i + 1)]), d = b.sub(a).normalize(), e1 = Math.abs(d.y) > .7 ? V(FD[0], 0, FD[1]) : V(0, 1, 0), e2 = e1.clone().cross(d).normalize(), e3 = d.clone().cross(e2).normalize(); const k = K(i / (n - 1));
for (let j = 0; j <= sd; j++) { const an = (j + (sd === 4 ? .5 : 0)) / sd * 6.2832, c = Math.cos(an), q = Math.sin(an), m = sd === 4 ? 1.414 : 1, nn = e2.clone().multiplyScalar(c).addScaledVector(e3, q); B.P.push(pts[i][0] + (e2.x * c * w + e3.x * q * h) * m, pts[i][1] + (e2.y * c * w + e3.y * q * h) * m, pts[i][2] + (e2.z * c * w + e3.z * q * h) * m); B.N.push(nn.x, nn.y, nn.z); B.U.push(j / sd, hs ? hs[i] : 1); B.K.push(...k); } }
for (let i = 0; i + 1 < n; i++) for (let j = 0; j < sd; j++) { const a = k0 + i * (sd + 1) + j, b = a + 1, c = a + sd + 1, d = c + 1; B.I.push(a, b, d, a, d, c); } };
let s0 = 0; { let a = 0; for (let i = 1; i < FENCE.length; i++) { const L = hyp(FENCE[i][0] - FENCE[i - 1][0], FENCE[i][1] - FENCE[i - 1][1]); if (i === 4) s0 = a + hyp(HOLE.x - FENCE[3][0], HOLE.z - FENCE[3][1]) - .52; a += L; } }
const all = walk(FENCE, 2.5, s0 % 2.5), hi = all.findIndex(a => Math.abs(a[4] - s0) < .01), no = () => [0, 0];
for (let i = 0; i < all.length; i++) { if (i % 8 === 7) yield; const a = all[i], g = gy(a[0], a[1]), l = [rr(-.03, .03), rr(-.03, .03)]; tube([[a[0], g - .3, a[1]], [a[0] + l[0], g + BH + .06, a[1] + l[1]]], .032, .032, no, 4, [0, BH]); tube([[a[0] + l[0], g + BH + .06, a[1] + l[1]], [a[0] + l[0], g + BH + .075, a[1] + l[1]]], .036, .036, () => [1, 0], 4, [BH, BH]);
const b = all[i + 1]; if (!b) continue; const gb = gy(b[0], b[1]), at = (u, v, o = 0) => { const t = u / 2.5; return [lerp(a[0], b[0], t) + FN[0] * o, lerp(g, gb, t) + v, lerp(a[1], b[1], t) + FN[1] * o]; };
for (const v of [RL, RT]) tube(i === hi && v === RL ? [at(0, v), at(.3, v - .01), at(.5, v - .05, .015), at(.72, v - .015), at(2.5, v)] : [at(0, v), at(2.5, v)], .005, .02, i === hi && v === RL ? t => [.25, t > .1 && t < .9 ? 1 : 0] : no, 4, i === hi && v === RL ? [1, 1, 1, 1, 1] : [1, 1]);
const nx = -(b[1] - a[1]) / 2.5, nz = (b[0] - a[0]) / 2.5;
if (i !== hi) { for (let k = 0; k < 21; k++) { const p = at((k + .5) * SP, .06 + rr(-.015, .015)); list.push([p[0], p[1], p[2], rr(-.012, .012), rr(-.012, .012)]); }
const k = F.P.length / 3; for (const [u, v] of [[0, .06], [2.5, .06], [2.5, BH], [0, BH]]) { F.P.push(...at(u, v)); F.N.push(nx, 0, nz); F.U.push(u / SP, v); } F.I.push(k, k + 1, k + 2, k, k + 2, k + 3); continue; }
// ДЫРКА: двух прутьев нет, соседние разведены руками и чуть вдавлены
const bend = { 0: [-.02, 0], 1: [-.075, .02], 2: [-.16, .075], 5: [.175, .09], 6: [.105, .035], 7: [.04, .01] };
for (let k = 0; k < 21; k++) { const u = (k + .5) * SP; if (k === 3 || k === 4) { tube([at(u, RT + .03), at(u + .004, RT - (k === 3 ? .05 : .11), .008)], .007, .007, () => [1, 0], 6); if (k === 4) tube([at(u, RL - .06), at(u, RL + .025, .004)], .007, .007, () => [1, 0], 6); continue; }
const [du, dn] = bend[k] ?? [rr(-.006, .006), 0], pts = [], hs = [], n = bend[k] ? 14 : 2; for (let j = 0; j <= n; j++) { const t = j / n, v = .06 + t * (BH - .06), f = S(RL, .85, v) * S(RT, 1.05, v); pts.push(at(u + du * f + Math.sin(j * 1.9 + k) * .003 * f, v, dn * f)); hs.push(v); }
tube(pts, .0075, .0075, t => { const v = .06 + t * (BH - .06); return [0, k === 2 || k === 5 ? S(.45, .8, v) * S(1.62, 1.35, v) : k === 1 || k === 6 ? .5 * S(.8, 1, v) * S(1.4, 1.2, v) : 0]; }, 6, hs); }
const lay = [1.45, 1.8, 2.1, 2.5, 2.9].map((u, j) => { const p = at(u, 0, 1.05 + .16 * j + (j === 2 ? .12 : 0)); return [p[0], gy(p[0], p[2]) + .02, p[2]]; }); tube(lay, .0075, .0075, () => [.9, 0], 6); } yield;
const mk = (far, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .8, metalness: .1, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = q => { shade(q, '.75', 1.35); Object.assign(q.uniforms, { uC });
q.vertexShader = q.vertexShader.replace('#include <common>', '$&\nattribute vec2 aK; varying vec2 vK, vH;').replace('#include <begin_vertex>', '$&\nvK=aK; vH=uv;');
q.fragmentShader = q.fragmentShader.replace('#include <common>', '$&\nvarying vec2 vK, vH; uniform vec3 uC;').replace('#include <map_fragment>', `
float al=vB.x*.48+vB.z*.88, h=vH.y, n1=texture2D(uDM,vec2(al*.9,vB.y*.7)*.6).r, n2=texture2D(uDM,vec2(al*4.,vB.y*2.6)*.5).b, wd=max(smoothstep(.13,.0,abs(h-${RL})),smoothstep(.13,.0,abs(h-${RT}))), lo=smoothstep(.45,.0,h);
float ru=max(vK.x,smoothstep(.56,.68,n1*.62+n2*.42+wd*.24+lo*.16));
vec3 pc=mix(vec3(.105,.185,.135),vec3(.19,.27,.21),n1)*(.8+.4*n2), rc=mix(vec3(.13,.066,.034),vec3(.27,.135,.065),n2);
vec3 fc=mix(pc,rc,ru); fc=mix(fc,vec3(.42,.36,.29),smoothstep(.02,.10,abs(ru-.5)*-1.+.5)*.0); fc=mix(fc,vec3(.44,.42,.39),vK.y*.9); diffuseColor.rgb=fc; ${far ? `float dd=distance(vB.xz,uC.xz); { float fx=fwidth(vH.x), hw=${(.0075 / SP).toFixed(4)}, d=abs(fract(vH.x)-.5); float cov=mix(clamp((hw+fx*.5-d)/max(fx,1e-4),0.,1.),${(.015 / SP).toFixed(4)},smoothstep(.35,.9,fx)); diffuseColor.a=cov*smoothstep(8.,11.,dd); } if(diffuseColor.a<.01) discard;` : ''}`)
.replace('#include <roughnessmap_fragment>', '$&\nroughnessFactor=mix(mix(.62,.95,ru),.32,vK.y);').replace('#include <metalnessmap_fragment>', '$&\nmetalnessFactor=mix(.05,.55,vK.y);'); }; m.customProgramCacheKey = () => 'botsad:bar' + far; return m; };
E.bar = mk(0); E.barFar = mk(1, { transparent: true, depthWrite: false }); add(new THREE.Mesh(G(B), E.bar), 'rails', true); F.K = new Array(F.P.length / 3 * 2).fill(0); add(new THREE.Mesh(G(F), E.barFar), 'barsFar', false);
B.P = []; B.N = []; B.U = []; B.K = []; B.I = []; tube([[0, 0, 0], [0, BH - .06, 0]], .0075, .0075, no, 6, [.06, BH]); const near = new THREE.InstancedMesh(G(B), E.bar, 460); near.frustumCulled = false; near.count = 0; add(near, 'bars', true); bars = { near, list }; }
const barsStep = c => { if (!bars || hyp(c.x - barAt[0], c.z - barAt[1]) < 1.2) return; barAt = [c.x, c.z]; let n = 0; for (const b of park?.bars ? [...bars.list, ...park.bars] : bars.list) if (n < 460 && (b[0] - c.x) ** 2 + (b[2] - c.z) ** 2 < 180) bars.near.setMatrixAt(n++, M(b[0], b[1], b[2], 0, 1, 1, 1, b[3], b[4])); bars.near.count = n; bars.near.instanceMatrix.needsUpdate = true; };

let dark; function* mkDark() { dark = canvas(256, 256, () => {}); const w = 256, c = dark.image.getContext('2d'); c.fillStyle = 'rgb(70,75,60)'; c.fillRect(0, 0, w, w); for (let i = 0; i < 1700; i++) { if (i % 150 === 149) { flush(c); yield; } const l = 70 + R() * 185 * (i / 1700) | 0, x = R() * w, y = R() * w; for (const [ox, oy] of [[0, 0], [w, 0], [0, w], [-w, 0], [0, -w]]) if (Math.abs(x + ox - w / 2) < 136 && Math.abs(y + oy - w / 2) < 136) { c.fillStyle = `rgb(${l},${l},${l * .85 | 0})`; c.beginPath(); c.ellipse(x + ox, y + oy, 6.5, 3.4, i, 0, 6.3); c.fill(); } } dark.repeat.set(1 / .8, 1 / .8); yield* send(dark); }
const hedge = () => { const b = { P: [], N: [], U: [], C: [], I: [] }, cards = [], face = (p, n, uv, l) => { const k = b.P.length / 3; p.forEach((q, i) => { b.P.push(...q); b.N.push(...n); b.U.push(...uv[i]); const s = l[i]; b.C.push(.30 * s, .40 * s, .17 * s); }); b.I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
const line = (p, HH = 1.12, K = .27) => { const q = walk(p, 1), e = p[p.length - 1], l = q[q.length - 1]; if (hyp(e[0] - l[0], e[1] - l[1]) > .2) q.push([e[0], e[1], l[2], l[3], l[4] + 1]);
const R2 = q.map(a => { const g = gy(a[0], a[1]), w = K + rr(-.025, .025), t = HH + rr(-.03, .03); return { l: [a[0] + a[3] * w, a[1] - a[2] * w], r: [a[0] - a[3] * w, a[1] + a[2] * w], g, t: g + t, n: [a[3], 0, -a[2]], s: a[4] }; });
for (let i = 1; i < R2.length; i++) { const A = R2[i - 1], B2 = R2[i], P3 = (s, o, y) => [s[o][0], y, s[o][1]]; face([P3(B2, 'l', B2.g - .1), P3(A, 'l', A.g - .1), P3(A, 'l', A.t), P3(B2, 'l', B2.t)], A.n, [[B2.s, 0], [A.s, 0], [A.s, HH], [B2.s, HH]], [.45, .45, .95, .95]); face([P3(A, 'r', A.g - .1), P3(B2, 'r', B2.g - .1), P3(B2, 'r', B2.t), P3(A, 'r', A.t)], A.n.map(v => -v), [[A.s, 0], [B2.s, 0], [B2.s, HH], [A.s, HH]], [.45, .45, .95, .95]); face([P3(A, 'l', A.t), P3(A, 'r', A.t), P3(B2, 'r', B2.t), P3(B2, 'l', B2.t)], [0, 1, 0], [[A.s, 0], [A.s, .54], [B2.s, .54], [B2.s, 0]], [1, 1, 1, 1]);
for (let k = 0; k < 3; k++) { const t = R(), o = pick(['l', 'r']); cards.push([M(lerp(A[o][0], B2[o][0], t), lerp(A.t, B2.t, t) - rr(-.03, .3), lerp(A[o][1], B2[o][1], t), R() * 6, .34, .34, .34, rr(-1, 1)), new THREE.Color().setHSL(.27 + rr(-.016, .016), .42, rr(.26, .34))]); } }
for (const s of [0, R2.length - 1]) { const A = R2[s], d = s ? 1 : -1, o = d > 0 ? ['r', 'l'] : ['l', 'r']; face([[A[o[0]][0], A.g - .1, A[o[0]][1]], [A[o[1]][0], A.g - .1, A[o[1]][1]], [A[o[1]][0], A.t, A[o[1]][1]], [A[o[0]][0], A.t, A[o[0]][1]]], [-A.n[2] * d, 0, A.n[0] * d], [[0, 0], [.54, 0], [.54, HH], [0, HH]], [.45, .45, .95, .95]); }
};
return { line, cards, mesh: () => { const m = new THREE.Mesh(geom(b.P, b.N, b.U, b.C, b.I), new THREE.MeshLambertMaterial({ map: dark, vertexColors: true, side: THREE.DoubleSide })); m.material.color.setScalar(1.5); return m; } }; };
const E = {}; // общие материалы этой части

function* build() {
const leafB = canvas(512, 512, () => {}); yield* leaves(leafB.image.getContext('2d'), 512, 900, 11, 6); yield* send(leafB); yield* mkDark();
N.E = E; E.small = leafMat(leafB, 'a', .8);
const barkM = shaded(new THREE.MeshLambertMaterial({ map: bark, color: '#d3d8dc' }), 'bark', '1.', 1.5), birchM = shaded(new THREE.MeshLambertMaterial({ map: birch }), 'bark', '1.', 1.5); N.barkM = barkM; N.birchM = birchM; yield;
const paint = shaded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), 'hard', '.6'), rust = new Batch();

const cyl = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), rod = (a, b, r, c) => { const A = V(...a), D = V(...b).sub(A), L = D.length(); rust.geo(cyl, new THREE.Matrix4().compose(A.addScaledVector(D, .5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()), V(r, L, r)), c); };
yield* barFence();
yield;

{ const n = 15, dx = STEPS[1][0] - STEPS[0][0], dz = STEPS[1][1] - STEPS[0][1], L = hyp(dx, dz), ry = -Math.atan2(dz, dx), bx = new THREE.BoxGeometry(1, 1, 1); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = STEPS[0][0] + dx * t, z = STEPS[0][1] + dz * t; rust.geo(bx, M(x, gy(x, z) - .02, z, ry + rr(-.03, .03), L / n * 1.02, .16, 1.5 + rr(-.08, .06), rr(-.02, .02), rr(-.015, .015)), pick(['#9b958a', '#a49e92', '#8f897e', '#a09a8c'])); }
const ox = -dz / L * .95, oz = dx / L * .95, top = t => { const x = STEPS[0][0] + dx * t + ox, z = STEPS[0][1] + dz * t + oz; return [x, gy(x, z), z]; }; for (const t of [.02, .5, .98]) { const q = top(t); rod([q[0], q[1] - .3, q[2]], [q[0], q[1] + .95, q[2]], .024, '#5b7f86'); } const q = top(.02), w = top(.5), e = top(.98); rod([q[0], q[1] + .95, q[2]], [w[0], w[1] + .95, w[2]], .022, '#5b7f86'); rod([w[0], w[1] + .95, w[2]], [e[0], e[1] + .95, e[2]], .022, '#5b7f86'); }
const kerb = (p, off) => { const q = walk(p, 1); for (let i = 1; i < q.length; i++) { const f = a => [a[0] - a[3] * off, a[1] + a[2] * off], A = f(q[i - 1]), B2 = f(q[i]); if (!inside(GARDEN, ...A) || dist(ALLEY, ...A) < 2.1 || ROADS.some(r => dist(r, ...A) < 2.1) || R() < .05) continue; const w = .07, nx = -q[i][3] * w, nz = q[i][2] * w, y0 = gy(...A) + .1, y1 = gy(...B2) + .1, c = pick(['#a39d90', '#969084', '#aaa496']); const a0 = [A[0] - nx, y0, A[1] - nz], a1 = [A[0] + nx, y0, A[1] + nz], b0 = [B2[0] - nx, y1, B2[1] - nz], b1 = [B2[0] + nx, y1, B2[1] + nz], d = v => [v[0], v[1] - .22, v[2]], n = [-q[i][3], 0, q[i][2]]; rust.quad(a0, a1, b1, b0, [0, 1, 0], c); rust.quad(a1, d(a1), d(b1), b1, n, c); rust.quad(b0, d(b0), d(a0), a0, n.map(v => -v), c); } };
for (const p of [ALLEY, ...ROADS]) for (const o of [-2.35, 2.35]) { yield; kerb(p, o); }
const tl = walk(TRAIL, 1); for (let i = 0; i < 74; i++) { if (i % 12 === 0) yield; const a = tl[8 + (R() * (tl.length - 12) | 0)], s = pick([-1, 1]), L = rr(.8, 1.9), th = rr(-.5, .5), n = 6; let p = null; for (let k = 0; k <= n; k++) { const t = k / n - .5, x = a[0] - a[3] * t * L * s + a[2] * (th * t + Math.sin(k * 1.7 + i) * .05), z = a[1] + a[2] * t * L * s + a[3] * (th * t + Math.sin(k * 1.7 + i) * .05), q = [x, gy(x, z) + .018 - Math.abs(t) * .07, z]; if (p) rod(p, q, .042 * (1.15 - k / n * .75), pick(['#5b4a39', '#6a5846', '#4f4032'])); p = q; } }
{ const x = 64.2, z = -113.4, g = gy(x, z), m = M(x, g, z, -1.02), bx = new THREE.BoxGeometry(1, 1, 1), G = '#3f6f63'; for (const o of [-.14, 0, .14]) rust.geo(bx, m.clone().multiply(M(0, .45, o, 0, 1.7, .035, .11)), G); for (const o of [.68, .84]) rust.geo(bx, m.clone().multiply(M(0, o, -.24 - (o - .68) * .3, 0, 1.7, .11, .03, -.15)), G); for (const s of [-.62, .62]) { rust.geo(bx, m.clone().multiply(M(s, .2, 0, 0, .06, .46, .36)), '#3a3d3c'); rust.geo(bx, m.clone().multiply(M(s, .66, -.22, 0, .05, .5, .04, -.15)), '#3a3d3c'); } col(x, z, .5, g - 1, g + .5); }
yield;

const spots0 = [], tone = (h, s, l) => new THREE.Color().setHSL(h + rr(-.016, .016), s * rr(.85, 1.12), l * rr(.84, 1.16)), far = (x, z, d) => spots0.every(e => hyp(e[0] - x, e[1] - z) > d);
const tree = (x, z, h, r, l, a = pick([1, 1, 0, 2])) => { spots0.push([x, z]); park.tree(x, z, h, r, a, tone(.25, .46, l)); };
for (let i = 0, n = 0; i < 4000 && n < 118; i++) { if (i % 200 === 199) yield; const x = rr(-26, 106), z = rr(-186, -22); if (!inside(OUTER, x, z) || dist(TRAIL, x, z) < 1.75 || dist(FENCE, x, z) < 1 || dist(B11A, x, z) < 5.5 || dist(DRIVE, x, z) < 4 || dist(STEPS, x, z) < 2.2 || hyp(x - HOLE.x, z - HOLE.z) < 3 || !far(x, z, 3.6)) continue; tree(x, z, rr(9, 17), rr(2.6, 4.4), rr(.27, .36)); n++; }
for (const [x, z, h, r] of [[31, -118.5, 7, 2.6], [22.6, -153, 8, 3], [47, -96, 6.5, 2.4], [12, -176, 9, 3.4], [66, -168, 11, 4], [57, -186, 10, 3.8], [70, -206, 9, 3.4], [62, -152, 10, 3.6]]) tree(x, z, h, r, .36, 1); yield;
for (const row of ROWS) for (const a of walk(row, 5.1)) { if (R() < .06) continue; let x = a[0] + rr(-.3, .3), z = a[1] + rr(-.3, .3); if (!inside(GARDEN, x, z)) continue; let tx = 0, tz = 0, b = 1e9; for (const q of walk(ALLEY, 2)) { const d = hyp(q[0] - x, q[1] - z); if (d < b) { b = d; tx = (q[0] - x) / d; tz = (q[1] - z) / d; } } if (b < 3.5) { x -= tx * (3.5 - b); z -= tz * (3.5 - b); } if (ROADS.some(q => dist(q, x, z) < 3.3)) continue;
const le = rr(.03, .1); park.tree(x, z, rr(13, 16.5), rr(4, 4.9), 11, tone(.245, .5, .33), [tx * le, tz * le]); }
for (const a of walk([[1.5, -230.2], [3.6, -256.2], [4.9, -300]], 5.4)) { const x = a[0] + 1.6 + rr(-.3, .3), z = a[1] - 14; if (z > -300) park.tree(x, z, rr(12, 15), 2.3, 3, tone(.235, .48, .42)); }
park.tree(19.6, -229.5, 11.5, 5.4, 7, new THREE.Color('#8f9f3f'), [-.05, .08]); yield;

const bush = (x, z, r, l = rr(.25, .34), H = .27) => park.tree(x, z, r * rr(1.3, 1.75), r * rr(.95, 1.2), 9, tone(H, .44, l));
for (const [p, side] of [[EDGE_W, 1]]) for (const a of walk(p, .95)) for (const o of [.25, 1.7]) { const x = a[0] + a[3] * -o * side + rr(-.3, .3), z = a[1] + a[2] * o * side + rr(-.3, .3); if (dist(B11A, x, z) < 1) continue; if (o < 1 || R() < .45) bush(x, z, o < 1 ? rr(.95, 1.45) : rr(1.3, 2)); }
for (const a of [...walk([[103.5, -7.5], [106, -11], [110, -18.5]], .8), ...walk([[60.5, -6.6], [57.6, -6.8], [57.8, 6]], 1)]) bush(a[0], a[1], rr(.9, 1.4));
for (const a of walk([[-10, -171.5], [-13.5, -178.2]], .7)) bush(a[0], a[1], rr(.9, 1.4));
for (const a of walk(FENCE.slice(1, 7), .8)) { const d = hyp(a[0] - HOLE.x, a[1] - HOLE.z); for (const s of [-1, 1]) { if (R() > (s < 0 ? .3 : .46)) continue; const o = s * rr(.7, 1.6), x = a[0] - a[3] * o, z = a[1] + a[2] * o, r = rr(.5, 1.05); if (d < 2.3 || dist(TRAIL, x, z) < r * .8 + .55 || TRACKS.some(t => dist(t, x, z) < r + .4)) continue; bush(x, z, r); } }
for (const [u, o, r] of [[-1.55, -.75, .75], [2.05, -.7, .85], [-1.7, .95, .9], [2.15, 1.05, .95], [-2.5, -1.3, 1], [3.1, -1.4, .9], [-2.7, 1.7, 1.2], [3.2, 1.9, 1.1]]) bush(HOLE.x + FD[0] * u + FN[0] * o, HOLE.z + FD[1] * u + FN[1] * o, r, .3);
for (let i = 0, n = 0; i < 3000 && n < 150; i++) { if (i % 200 === 199) yield; const x = rr(-24, 104), z = rr(-184, -24), r = rr(.4, 1); if (!inside(OUTER, x, z) || dist(TRAIL, x, z) < r + .7 || dist(FENCE, x, z) < 1.4 || dist(DRIVE, x, z) < 3.4 || dist(STEPS, x, z) < 1.8 || dist(B11A, x, z) < 2.4 || hyp(x - HOLE.x, z - HOLE.z) < 3.4) continue; bush(x, z, r); n++; }
for (let i = 0; i < 60; i++) { const a = R() * 6.28, r = rr(22.5, 30), x = 37.2 + Math.cos(a) * r, z = -257.4 + Math.sin(a) * r; if (!inside(GARDEN, x, z) || ROADS.some(q => dist(q, x, z) < 3.4) || hyp(x - 19.6, z + 229.5) < 5) continue; bush(x, z, rr(.35, .7), rr(.22, .4), pick([.27, .3, .17, .02])); }
yield;

{ const w = hedge(); for (const p of park.map().hedges) { yield; if (!mine(...p[0]) || !inside(GARDEN, ...p[0])) continue; w.line(p); for (const [x, z] of walk(p, .4)) { const g = gy(x, z); col(x, z, .24, g - 1, g + 1.12); } } yield; add(w.mesh(), 'maze', true); yield; const cards = w.cards;
const cg = geom([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], new Array(12).fill(.9), [0, 1, 2, 0, 2, 3]); const l = new THREE.InstancedMesh(cg, E.small, cards.length); cards.forEach((e, i) => { l.setMatrixAt(i, e[0]); l.setColorAt(i, e[1]); }); l.computeBoundingSphere(); add(l, 'mazeLeaf'); } yield;
add(rust.mesh(paint), 'hard', true); yield;

// трава вокруг игрока: поле инстансов едет за камерой, высоту и густоту читает из карты
{ const GN = 64, d = new Float32Array(GN * GN * 4), mc = maskD, uO = { value: new THREE.Vector2(1e6, 0) };
const T = new THREE.DataTexture(d, GN, GN, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true;
E.field = c => { const ox = Math.floor(c.x) - 32, oz = Math.floor(c.z) - 32; if (Math.max(Math.abs(ox - uO.value.x), Math.abs(oz - uO.value.y)) < 6) return; uO.value.set(ox, oz);
for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = ox + i, z = oz + j, k = (j * GN + i) * 4; if (!mine(x, z)) { park.grass(x, z, d, k); if (x > -150 && x < 160 && z > -62 && z < 140) d[k + 1] = x > 46 && z < -30 && !inside(B11A, x, z) && dist(B11A, x, z) > 1 ? .7 : 0; continue; } const p = (Math.min(CH - 1, (z - Z0) / MH * CH | 0) * CW + Math.min(CW - 1, (x - X0) / MW * CW | 0)) * 4, r = mc[p] / 255, g = mc[p + 1] / 255, b = mc[p + 2] / 255; d[k] = gy(x, z); d[k + 1] = out(x, z) ? 0 : Math.max(0, 1 - 1.5 * g) * (r > .1 ? 0 : 1) * lerp(1, .34, b); d[k + 2] = b; d[k + 3] = hyp(x - 37.2, z + 257.4) < 21 ? .35 : 1; } T.needsUpdate = true; };
const blades = canvas(256, 128, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < 84; i++) { const x = rr(30, w - 30), l = rr(.35, .98) * h, b = rr(-46, 46), g = 120 + R() * 135 | 0; c.fillStyle = `rgb(${g},${g},${g * .8 | 0})`; c.beginPath(); c.moveTo(x - 2.6, h); c.quadraticCurveTo(x - 1.5 + b * .2, h - l * .6, x + b, h - l); c.quadraticCurveTo(x + 2 + b * .2, h - l * .55, x + 2.6, h); c.fill(); if (R() < .07) { c.fillStyle = pick(['#fff', '#ffe9a0', '#fff']); c.beginPath(); c.arc(x + b, h - l, 4, 0, 6.3); c.fill(); } } }); blades.wrapT = THREE.ClampToEdgeWrapping;
yield* send(blades); const g = new THREE.InstancedBufferGeometry(), P = [], U = [], N = [], I = []; for (let q = 0; q < 2; q++) { const a = q * 1.57, k = q * 4; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(Math.cos(a) * u * .36, v, Math.sin(a) * u * .36); U.push((u + 1) / 2, v); N.push(0, 1, 0); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
g.setAttribute('position', fa(P, 3)); g.setAttribute('uv', fa(U, 2)); g.setAttribute('normal', fa(N, 3)); g.setIndex(I); const n = 5000, L = 42, A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([R() * L, R() * L, R(), R()], i * 4); g.setAttribute('aO', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
const m = new THREE.MeshLambertMaterial({ map: blades, alphaTest: .35, side: THREE.DoubleSide });
m.onBeforeCompile = q => { Object.assign(q.uniforms, { uC, uO, uTime, uH: { value: T } }); q.vertexShader = q.vertexShader.replace('#include <common>', `$&\nattribute vec4 aO; uniform vec3 uC; uniform vec2 uO; uniform float uTime; uniform highp sampler2D uH; varying vec3 vT;
vec4 fld(vec2 p){ vec2 q=clamp(p-uO,vec2(0.),vec2(62.99)), i=floor(q), f=q-i; ivec2 k=ivec2(i); return mix(mix(texelFetch(uH,k,0),texelFetch(uH,k+ivec2(1,0),0),f.x),mix(texelFetch(uH,k+ivec2(0,1),0),texelFetch(uH,k+ivec2(1,1),0),f.x),f.y); }`)
.replace('#include <begin_vertex>', `vec2 w=uC.xz+mod(aO.xy-uC.xz,${L}.)-${L / 2}.; vec4 F=fld(w); float dd=distance(w,uC.xz), on=step(aO.z,F.y)*smoothstep(${L / 2}.,${L / 2 - 7}.,dd), big=mix(.55,1.25,fract(aO.w*7.3))*mix(1.,.72,F.z)*F.w; float a=aO.w*6.283, c=cos(a), s=sin(a);
vec3 transformed=vec3(position.x*c-position.z*s,position.y*.33*big,position.x*s+position.z*c)*on; transformed.xz*=mix(.8,1.2,aO.z); transformed.xz+=position.y*position.y*vec2(sin(uTime*1.7+w.x*.5+w.y*.3),cos(uTime*1.3+w.y*.4))*.06*on; transformed+=vec3(w.x,F.x-.03,w.y); if(on<.01) transformed=vec3(0.,-999.,0.);
vT=mix(vec3(.36,.46,.16),vec3(.44,.49,.19),fract(aO.w*13.7))*mix(vec3(1.),vec3(.62,.72,.60),F.z)*mix(.55,1.1,position.y);`);
q.fragmentShader = q.fragmentShader.replace('#include <common>', '$&\nvarying vec3 vT;').replace('#include <map_fragment>', '$&\ndiffuseColor.rgb*=vT*1.35;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); shade(q, '.8', 1.3); };
m.customProgramCacheKey = () => 'botsad:grass'; const e = E.grass = add(new THREE.Mesh(g, m), 'grass'); e.frustumCulled = false; const lod = () => g.instanceCount = ctx.quality === 'low' ? 3000 : 6000; ctx.on('quality', lod); lod(); } yield;

for (const w of [FENCE, EDGE_S, EDGE_W]) { wall(w); yield; }
// у дырки одна коробка: сквозь соседние мелкие подсказка не читалась бы
for (let i = cols.length; i--;) { const c = cols[i], x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2; if (c.y1 - c.y0 > 20 && hyp(x - HOLE.x, z - HOLE.z) < .75) cols.splice(i, 1); }
{ const g = gy(HOLE.x, HOLE.z); cols.push({ x0: HOLE.x - .44, x1: HOLE.x + .44, z0: HOLE.z - .7, z1: HOLE.z + .7, y0: g - 3, y1: g + 30, botsad: true }); }
yield; cols.forEach(hash); yield;
}

// ДЫРКА: пролезть по E в обе стороны
const pl = () => ctx.player; let busy = false, turn = null;
const sideOf = p => (p.x - HOLE.x) * FN[0] + (p.z - HOLE.z) * FN[1];
async function squeeze() { const p = pl(); if (!p || busy) return; busy = true; const s = sideOf(p) > 0 ? 1 : -1, P = o => { const x = HOLE.x + FN[0] * o * s, z = HOLE.z + FN[1] * o * s; return { x, z, y: gy(x, z) }; };
turn = { yaw: Math.atan2(FN[0] * s, FN[1] * s), pitch: -.22, k: 0 }; p.crouch = .55;
let ok = await p.move({ ...P(.95), duration: .6 }); if (ok) ok = await p.move({ ...P(.1), duration: .75 }); if (ok) { turn.pitch = .02; ok = await p.move({ ...P(-.8), duration: .7 }); } p.crouch = 0; if (ok) await p.move({ ...P(-1.35), duration: .45 }); turn = null; busy = false; }
const spots = [-1, 1].map(s => { const x = HOLE.x + FN[0] * s * .5, z = HOLE.z + FN[1] * s * .5, it = { pos: V(x, gy(x, z) + 1.05, z), r: 2.5, label: () => 'Squeeze through the hole', act: squeeze, off: true, s }; ctx.interactables.push(it); return it; });

// ЧЕГО НЕ ВИДНО С ТРОПЫ
// в глубине не рисуем мелочь двора, у дома и в саду дальний от нас отрезок своей зелени
let yard = null; const hid = new Map(); function hide(on) { if (!on) { for (const [o, v] of hid) o.visible = v; hid.clear(); return; }
yard ??= scene.children.filter(o => /^house:(near|bush|trunks|paint|under|pops|det|stone|shop.*|bulb|white|title|tp|.*-street)(-|$)/.test(o.name) || /^house:.*-street$/.test(o.name) || o.name === 'house:trees-far'); for (const o of yard) { hid.set(o, o.visible); o.visible = false; } }
let cut = null; function hideFlat(on) { if (!on) { for (const o of cut) o.layers.enable(0); cut = null; return; } cut = []; const b = new THREE.Box3(); scene.traverse(o => { if (!o.isMesh || !(o.layers.mask & 1)) return; let q = o, n = ''; while (q && !n) { n = q.name; q = q.parent; } if (/^(house|mini|botsad|shell(?!:gloss))/.test(n)) return; b.setFromObject(o); if (b.min.x > .9 && b.max.x < 10.5 && b.min.z > -1.4 && b.max.z < 12.9 && b.min.y > ctx.PLAN.YF - .4) { o.layers.disable(0); cut.push(o); } }); }
const plot = [X0, Z0, X1, Z1, XC, ZC], dRect = (x, z, a, b, c, d) => hyp(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d));
const N = { old, S, lerp, M, V, inside, dist, walk, uTime, uC, shade, shaded, tMac, trunk, canvas, leaves, send, flush, leafMat, landMat, geom, hash, gy, plot, inPlot: mine, FENCE, hedge, add0: add, barsReset: () => { barAt[0] = 1e9; },
own: (x, z) => mine(x, z) && (inside(GARDEN, x, z) || inside(OUTER, x, z) || inside(B11, x, z) || inside(B11A, x, z) || dist(B11, x, z) < 6 || dist(B11A, x, z) < 6 || dist(DRIVE, x, z) < 5 || dist(FENCE, x, z) < 1.6) };
let mod = null; const load = () => mod ??= import('./botsad-park.js').then(m => { const d = m.mapData(), own = ctx.botsad.map; ctx.botsad.GARDEN = d.garden; ctx.botsad.map = { ...d, tracks: [...d.tracks, ...TRACKS], places: [...own.places, ...d.places] }; ctx.emit('map'); return m; });
function* all() { yield* park.relief(); yield* fill(); const f = yield* terrain(1, 1, 'land'), c0 = yield* terrain(5, 5, 'land-far'); for (const m of [fine, coarse]) { m.geometry.dispose(); scene.remove(m); } fine = f; coarse = c0; coarse.visible = true; HOLE.bar.y = gy(HOLE.x, HOLE.z) + 1.22; yield;
{ const m = park.map(), c = mask.image.getContext('2d'), k = CW / MW, L = (p, w, s) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); }; c.setTransform(k, 0, 0, k, -X0 * k, -Z0 * k); c.globalCompositeOperation = 'lighten'; c.lineCap = c.lineJoin = 'round'; for (const a of m.areas) if (a.kind === 'wood' || a.kind === 'scrub') { c.fillStyle = a.kind === 'wood' ? '#0000d0' : '#000070'; c.beginPath(); a.p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.fill(); flush(c); yield; }
const far0 = p => { const q = p[p.length >> 1]; return dist(TRAIL, ...q) > 2 && TRACKS.every(t => dist(t, ...q) > 2); }; edge(c); c.globalCompositeOperation = 'lighten'; L(DRIVE, 4.2, '#f00'); for (const p of m.tracks) if (far0(p)) { L(p, 1.8, '#004800'); L(p, .7, '#00b800'); } flush(c); yield; for (const [i, p] of m.roads.entries()) { if (p.some(q => park.inRing(...q))) L(p, m.roadW[i] + .4, '#f00'); if (i % 12 === 0) { flush(c); yield; } } maskD = yield* send(mask, new Uint8ClampedArray(CW * CH * 4)); }
yield* park.maps(); yield* build(); yield* park.build(); yield* prep(); }
// всё готовим до показа по одному предмету: шейдеры (и теней), буферы, текстуры
function* wait(p) { let r = 0; const f = () => { r = 1; }; p.then(f, f); while (!r) yield 1; }
const prog = m => renderer.properties.get(m).currentProgram;
function* prep() { const l = [fine, ...root.children, ...park.root.children], sm = renderer.shadowMap, w = [], ds = [];
for (const m of l) { const a = m.material; w.push(ctx.precompile(m)); yield 1; if (!m.castShadow) continue; // three берёт для теней свой материал глубины без тумана
const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: a.map, alphaTest: a.alphaTest, side: [1, 0, 2][a.side] }), f = scene.fog; scene.fog = null; try { w.push(ctx.precompile(Object.create(m, { material: { value: d } }), false)); } finally { scene.fog = f; } ds.push(d); yield 1; }
yield* wait(Promise.all(w)); for (const m of [...l.map(o => o.material), ...ds]) { const p = prog(m); if (!p) continue; p.getUniforms(); yield 1; p.getAttributes(); yield 1; }
const sc = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(1, 1), no = new THREE.MeshBasicMaterial({ visible: false });
for (const m of l) { const a = m.material, v = m.visible, c = m.frustumCulled, o = renderer.getRenderTarget(), n = sm.needsUpdate; if (a.map) renderer.initTexture(a.map); m.geometry.computeBoundingBox(); yield 1;
m.material = no; m.visible = true; m.frustumCulled = sm.needsUpdate = false; sc.children = [m]; try { renderer.setRenderTarget(rt); renderer.render(sc, ctx.camera); } finally { renderer.setRenderTarget(o); sm.needsUpdate = n; m.material = a; m.visible = v; m.frustumCulled = c; } yield 1; }
rt.dispose(); }
const kind0 = ctx.groundKind; ctx.groundKind = (x, z) => { const h = kind0?.(x, z) ?? 'grass', d = p => dist(p, x, z); if (!park || h !== 'grass' || !mine(x, z) && !park.inRing(x, z)) return h; return d(STEPS) < 1 ? 'pave' : d(TRAIL) < .7 || TRACKS.some(t => d(t) < .6) ? 'ground' : park.kind(x, z); };
// вокруг игрока держим только ближние препятствия
let sAt = [1e9, 0]; const stream = (f, on) => { if (on && hyp(f.x - sAt[0], f.z - sAt[1]) < 10) return; let k = 0; for (const c of ctx.colliders) if (!c.botsad) ctx.colliders[k++] = c; ctx.colliders.length = k; sAt = [1e9, 0]; if (!on) return; sAt = [f.x, f.z]; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const l = grid.get(ck(f.x + i * 16, f.z + j * 16)); if (l) for (const c of l) ctx.colliders.push(c); } };
// дом целиком не виден из глубины сада: снимаем слой, хозяева своей видимостью управляют сами
let gone = null; const hideHouse = on => { if (on) { gone = scene.children.filter(o => /^(house|mini)/.test(o.name)); const l = []; for (const o of gone) o.traverse(m => { if (m.layers.mask & 1) { m.layers.disable(0); l.push(m); } }); gone = l; } else { for (const o of gone) o.layers.enable(0); gone = null; } park.cut(true, !on); };

let gen = null, begun, ready = false, shown = false, near = false, deepIn = false, box = null, bx = 1e9, bz = 1e9;
const swap = on => { if (land?.userData.cut) land.geometry.setIndex(land.userData.cut[+on]); };
const queue = []; function show(on) { near = on; if (on && !shown) { shown = true; for (const m of [...root.children, ...park.root.children]) { m.visible = false; queue.push(m); } } root.visible = fine.visible = on; coarse.visible = !on; park.root.visible = on; swap(on); deepIn = false; if (!on) stream(null, false); if (gone) hideHouse(false); for (const [o, l] of moved) { for (const [i, a, b] of l) o.setMatrixAt(i, on ? b : a); o.instanceMatrix.needsUpdate = true; } if (!on) { hide(false); if (cut) hideFlat(false); } if (!on && box) { box = ctx.shadowBox = null; bx = 1e9; } ctx.shadowsDirty(); }
const zone = (p, m) => p.y < 40 && (p.x > 24 - m && p.z < 4 + m && p.x < 165 || p.z < -44 + m && p.x > -44) && !(p.x < 24 - m && p.z > -44 + m);
const step = ms => { const t = performance.now(); while (performance.now() - t < ms) { const r = gen.next(); if (r.done) { gen = null; ready = true; } if (r.done || r.value) return; } };
ctx.updaters.push(dt => { uTime.value += dt; const p = pl() ?? ctx.camera.position, foot = pl() ? p : { x: p.x, z: p.z, y: 0 };
const fixed = !pl(), want = (zone(foot, near ? 9 : 0) || park?.inRing(foot.x, foot.z)) && !(foot.y > 6 && foot.z > -8 && foot.x < 45);
if (!ready) { if ((want || pl() && foot.y < 2) && !begun) begun = load().then(m => { park = m.default(ctx, N); ctx.botsad.park = park; gen = all(); }); if (gen) step(fixed ? 1e4 : 3); if (!ready) return; }
if (want !== near) show(want); if (!near) return;
if (queue.length) { queue.shift().visible = true; if (fixed) while (queue.length) queue.shift().visible = true; if (!queue.length) ctx.shadowsDirty(); }
uC.value.copy(ctx.camera.position); park.step(); for (const m of queue) m.visible = false; barsStep(ctx.camera.position); E.field(ctx.camera.position); stream(foot, true);
const din = dRect(foot.x, foot.z, -30, -305, 112, -5) > (deepIn ? 60 : 70); if (din !== deepIn) { deepIn = din; root.visible = fine.visible = !din; coarse.visible = din; for (const o of [E.grass, bars.near]) (din ? park.root : root).add(o); } const gn = hyp(foot.x - 20, foot.z + 30) > (gone ? 235 : 250); if (gn !== !!gone) hideHouse(gn);
const deep = foot.z < (hid.size ? -74 : -80) || foot.x > (hid.size ? 122 : 128); if (deep !== !!hid.size) hide(deep); const away = foot.z < (cut ? -56 : -62) || foot.x > (cut ? 42 : 46); if (away !== !!cut) hideFlat(away);
// рамка теней едет за игроком шагами по 16 м
const go = foot.x > 50 || foot.z < -62; if (!go) { if (box) { box = ctx.shadowBox = null; bx = 1e9; } } else if (hyp(foot.x - bx, foot.z - bz) > 16) { const f = fixed ? null : V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), x = bx = foot.x, z = bz = foot.z, cx = x + (f ? f.x * 9 : 0), cz = z + (f ? f.z * 9 : 0), g = gy(cx, cz); box = ctx.shadowBox = [cx - 40, g - 6, cz - 40, cx + 40, g + 19, cz + 40]; }
const d = sideOf(foot), close = hyp(foot.x - HOLE.x, foot.z - HOLE.z) < 4; for (const s of spots) s.off = busy || !!ctx.friend?.crossing || !close || Math.sign(d) !== s.s;
if (turn && pl()) { turn.k = Math.min(1, turn.k + dt * 1.4); const w = 1 - Math.exp(-dt * 7 * turn.k); let a = (turn.yaw - p.yaw) % 6.28319; if (a > Math.PI) a -= 6.28319; if (a < -Math.PI) a += 6.28319; p.yaw += a * w; p.pitch += (turn.pitch - p.pitch) * w; } });
// ДЛЯ СОСЕДЕЙ: доступно сразу, до постройки (friend.js, hud.js)
HOLE.n = FN; HOLE.bar = { x: HOLE.x - FD[0] * .38 + FN[0] * .075, y: gy(HOLE.x, HOLE.z) + 1.22, z: HOLE.z - FD[1] * .38 + FN[1] * .075 };
const off = o => [+(HOLE.x + FN[0] * o).toFixed(2), +(HOLE.z + FN[1] * o).toFixed(2)], outer = off(-1.35), inner = off(1.35), X = ALLEY[ALLEY.length - 1];
const route = [[40, -4, 1.5], [46, -9, 1.5], [50.1, -12.4, 1.6], [54.4, -16.9, 1.6], [61, -20.2, 1.6], [68.9, -21, 1.6], [89.6, -20.2, 1], [83.5, -24.9, .55], ...TRAIL.slice(1, 10).map(q => [...q, .7]), [17.5, -137.6, .6], [...outer, .4]];
const walks = [[inner, [23.4, -141.4], [29, -147], [35.4, -156], [40, -161.4], ALLEY[6], X], [[23.4, -141.4], [30, -132], [44, -108], [56, -90], [66, -80], ALLEY[2]], [ALLEY[2], ALLEY[3], ALLEY[4], ALLEY[5], ALLEY[6]], [X, [33.8, -213.1], [46.9, -221.7], [66.7, -234.4], [92, -252.2]], [X, [9.3, -223.2], [6.6, -236.5], [8.6, -256], [10.4, -276]], [[29, -147], [20, -163], [9, -182], [3, -197], [14.5, -203.7]]];
const at = (x, z, tx, tz, up, kind) => ({ x, z, look: [tx, gy(tx, tz) + up, tz], kind });
const stops = [at(27.6, -145.4, 52, -166, 5, 'view'), at(62.6, -113.2, 45.9, -149.8, 4, 'alley'), at(24.4, -225, 19.6, -229.5, 5, 'tree'), at(27, -232.5, 37, -257, .6, 'maze'), at(30.8, -178.6, 60.7, -120.6, 5, 'alley')];
const map = { roads: [ALLEY, ...ROADS], tracks: [TRAIL, ...TRACKS], hedges: [], steps: [STEPS], fence: [FENCE],
places: [{ x: 49, z: -144, name: 'Linden Alley' }, { x: 37, z: -257, name: 'Hedge Maze' }, { x: 4, z: -262, name: 'Birch Alley' }, { x: 19.6, z: -229.5, name: 'Old Willow' }] };
const blocked = (x, z, r = .25) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (grid.get(ck(x + i * 16, z + j * 16))?.some(c => x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1)) return true; return false; };
ctx.botsad = { HOLE, TRAIL, GARDEN, FENCE, root, route, outer, inner, walks, stops, map, blocked, busy: () => busy, loadMap: load, get iona() { return park?.iona; }, get benches() { return park?.benches; }, ready: () => ready && !queue.length };
}
