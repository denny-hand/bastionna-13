// ОБОЛОЧКА КВАРТИРЫ: стены с обоями, полы, скошенный потолок, двери, окна, батареи, трубы, остеклённый балкон.
// Размеры берутся из plan.js. Уточнения по фото собраны в FIX.
import * as THREE from 'three';
import { ROOMS, OPENINGS, WALLS, BALCONY, YF, SILL, HEAD, ceilH } from './plan.js';
import { metal, indoor, Batch, bakeShader, NOISE, fit, once } from './materials.js';

// ---------- поправки к плану по фото ----------
const FIX = {
  entry: { swing: -1, angle: 95, style: 'entry' },                    // полотно в глубине откоса, петли не видны изнутри: наружу (IMG_7475, IMG_8882)
  dKitchen: { angle: 138, style: 'arch' },                            // IMG_2075, IMG_3115
  dHall: { angle: 88, style: 'arch' },
  dVlad: { hinge: 1, angle: 158, style: 'flat' },                     // ответная планка на косяке у окна (IMG_9563)
  dBath: { angle: 95, style: 'arch' },
  dDenis: { angle: 92, style: 'flat' },
  dCloset: { angle: 95, style: 'flat' },
  oCorr: { u: [5.20, 6.61], v: [0, 9] },                              // проём до потолка и до средней стены (IMG_2899, VGEJ2473)
  dBalcony: { angle: 86, style: 'balcony' },
};
const OPS = OPENINGS.map(o => ({ ...o, ...FIX[o.id] }));
const op = id => OPS.find(o => o.id === id);
const FR = [0.20, 0.26];                                              // рама: отступ от наружной грани стены

const C = {
  ceil: '#f3f0e8', white: '#f1eee5', oldWhite: '#e9e3d3', door: '#f0ece2', cool: '#eff2f5', cream: '#e8e1cc', plastic: '#f7f7f5',
  kitchen: '#f1efe8', winDenis: '#e9e7e2', closet: '#ddd2bd', skirt: '#84919b', skirtDenis: '#1f1e1c', skirtHall: '#c39a62', iron: '#ece6d8',
  board: '#6b4a40', step: '#7f909c', chrome: '#aeb3b9', brass: '#a98a4c', black: '#3a3838',
};

// ---------- процедурные текстуры ----------
let sd = 1337; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const RR = (a, b) => a + (b - a) * R();
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
function tex(c, mx, my, srgb = true) {
  const t = once(new THREE.CanvasTexture(fit(c))); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / mx, 1 / my);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const specks = (g, w, h, n, a, s = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,255'},${R() * a})`; g.fillRect(R() * w, R() * h, 1 + R() * s, 1 + R() * s); } };
// рисует f со сдвигами, чтобы рисунок сходился на стыке тайла
const wrap = (g, w, h, f) => { for (const x of [-w, 0, w]) for (const y of [-h, 0, h]) { g.save(); g.translate(x, y); f(g); g.restore(); } };

function weave() { // прихожая: плетёная соломка
  const n = 16, c = 32, s = n * c, lines = [];
  for (let i = 0; i < n * n; i++) lines.push(Array.from({ length: 7 }, () => [R(), R()]));
  const draw = bump => canvas(s, s, g => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * c, y = j * c, hor = (i + j) % 2 === 0, L = lines[j * n + i], v = L[0][0];
      if (bump) { const gr = hor ? g.createLinearGradient(x, 0, x + c, 0) : g.createLinearGradient(0, y, 0, y + c);
        gr.addColorStop(0, '#444'); gr.addColorStop(.5, hor ? '#eee' : '#bbb'); gr.addColorStop(1, '#444'); g.fillStyle = gr; }
      else g.fillStyle = hor ? `hsl(${38 + v * 3} ${46 + v * 6}% ${69 + v * 4}%)` : `hsl(${36 + v * 3} ${40 + v * 6}% ${61 + v * 4}%)`;
      g.fillRect(x, y, c, c);
      for (const [a, b] of L) { g.fillStyle = bump ? `rgba(0,0,0,${b * .25})` : b < .5 ? 'rgba(110,80,40,.22)' : 'rgba(255,244,218,.24)';
        hor ? g.fillRect(x + 1, y + a * c, c - 2, 1.6) : g.fillRect(x + a * c, y + 1, 1.6, c - 2); }
      if (!bump) { g.fillStyle = 'rgba(95,68,32,.26)'; hor ? (g.fillRect(x, y, c, 1.5), g.fillRect(x, y + c - 1.5, c, 1.5)) : (g.fillRect(x, y, 1.5, c), g.fillRect(x + c - 1.5, y, 1.5, c)); }
    }
    g.fillStyle = bump ? '#000' : 'rgba(66,44,18,.62)';
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g.fillRect(i * c - 2, j * c - 2, 4, 4);
  });
  return [draw(false), draw(true), .19, .19];
}
// общая: кремовые, частый вертикальный рубчик с короткими поперечными штрихами (IMG_7260, IMG_6052)
const RIB = `float hgt(vec2 uv){
  float w=fbm(uv*vec2(20.,10.),vec2(20.,10.),3), x=uv.x*100.+(w-.5)*1.1, k=floor(x), f=fract(x); vec2 h=hash22(vec2(k,7.),vec2(100.,64.));
  float y=uv.y*7.+h.x*7., j=fract(y), on=step(.04,hash21(vec2(k,floor(y)),vec2(100.,7.)));
  float seg=on*smoothstep(.0,.05,j)*smoothstep(1.,.93-.2*h.y,j), rib=pow(sin(3.14159*f),.7)*mix(.55,1.,seg);
  float c=smoothstep(.60,.70,fbm(uv*vec2(16.,140.),vec2(16.,140.),2));
  return clamp(max(rib*.85,c*.75)+.10*(fbm(uv*vec2(128.,64.),vec2(128.,64.),2)-.5),0.,1.); }`;
const RIB_C = RIB + `vec3 pattern(vec2 uv){ return vec3(.937,.902,.839)*(.83+.20*hgt(uv)); }`;
const RIB_B = RIB + `vec3 pattern(vec2 uv){ return vec3(hgt(uv)); }`;
// комната Владоса: белая матовая краска, след валика (IMG_8545)
const ROLL_C = `vec3 pattern(vec2 uv){ return vec3(.925,.916,.893)*(.985+.03*fbm(uv*vec2(5.,3.),vec2(5.,3.),4)); }`;
const ROLL_B = `vec3 pattern(vec2 uv){ return vec3(smoothstep(.25,.75,fbm(uv*vec2(110.,96.),vec2(110.,96.),2))); }`;
// пол кухни: серо-голубая плитка 40 см с охристыми разводами (IMG_9269)
const STONE = `vec3 pattern(vec2 uv){
  vec2 q=uv*2., c=mod(floor(q),2.), f=fract(q), o=c*3.+c.yx*2., p=uv*8.; p+=.5*(vec2(fbm(uv*6.,vec2(6.),4),fbm(uv*6.+3.,vec2(6.),4))-.5);
  float a=fbm(p+o,vec2(8.),5), b=fbm(p*2.+o+1.,vec2(16.),5), k=fbm(p+o+5.,vec2(8.),6);
  vec3 col=mix(vec3(.545,.575,.615),vec3(.67,.68,.69),smoothstep(.25,.75,a)); col=mix(col,vec3(.635,.60,.535),.70*smoothstep(.38,.72,b));
  col=mix(col,vec3(.44,.45,.46),.55*smoothstep(.48,.78,k)); vec2 d=min(f,1.-f)*.40; float m=smoothstep(.0012,.0024,min(d.x,d.y)); return mix(vec3(.36,.36,.36),col,m); }`;
function fern() { // комната Дениса: белая краска поверх тиснения волной, вертикальными полосами (IMG_8371, IMG_8289)
  const s = 1024, m = .60, cols = 5, cw = s / cols, rows = 60, L = [];
  for (let j = 0; j < rows; j++) { const p = [R() * 6.28, R() * 6.28, R() * 6.28]; L.push({ y: (j + RR(-.25, .25)) * s / rows, p, a: Array.from({ length: 40 }, () => R()) }); }
  const yAt = (l, x) => { const u = x / cw, d = Math.abs(u - Math.round(u)) * 2; const k = 2 * Math.PI * x / s;
    return l.y - 26 * (1 - (1 - d) ** 2.4) + 3.2 * Math.sin(k * 9 + l.p[0]) + 2.4 * Math.sin(k * 17 + l.p[1]) + 1.6 * Math.sin(k * 31 + l.p[2]); };
  const draw = bump => canvas(s, s, g => {
    g.fillStyle = bump ? '#666' : '#e9e7e2'; g.fillRect(0, 0, s, s); g.lineCap = 'round';
    for (const oy of [-s, 0, s]) for (const l of L) for (let k = 0; k < 40; k++) { if (l.a[k] < .13) continue;
      const x0 = k * s / 40, x1 = x0 + s / 40 + 3;
      for (const [off, st, lw] of bump ? [[0, `rgba(255,255,255,${.35 + l.a[k] * .55})`, 8]] : [[5, `rgba(92,88,82,${.07 + l.a[k] * .17})`, 4.5], [-1, `rgba(255,254,251,${.2 + l.a[k] * .4})`, 6]]) {
        g.strokeStyle = st; g.lineWidth = lw; g.beginPath();
        for (let q = 0; q <= 4; q++) { const x = x0 + (x1 - x0) * q / 4, y = yAt(l, x) + off + oy; q ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
    if (!bump) for (let c = 0; c < cols; c++) { const g1 = g.createLinearGradient(c * cw, 0, (c + 1) * cw, 0); g1.addColorStop(0, 'rgba(80,76,70,.08)'); g1.addColorStop(.12, 'rgba(80,76,70,.015)'); g1.addColorStop(.5, 'rgba(80,76,70,0)'); g1.addColorStop(1, 'rgba(80,76,70,.035)'); g.fillStyle = g1; g.fillRect(c * cw, 0, cw, s); }
  });
  return [draw(false), draw(true), m, m];
}
function herring() { // паркет «ёлочкой»: плашка 7x42 см, ряды вдоль z
  const W = .07, L = .42, m = 4 * L * Math.SQRT2, s = 2048, k = s / m, na = 24, nb = 4, tone = {};
  for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) for (const t of 'hv') { const v = R(), d = R();
    tone[t + a + '_' + b] = { c: `hsl(${32 + v * 5} ${38 + R() * 9}% ${(d < .13 ? 53 : d > .87 ? 69 : 61) + v * 6}%)`, g: Array.from({ length: 9 }, () => [R(), RR(-.004, .004), R()]) }; }
  return [canvas(s, s, g => {
    g.fillStyle = '#6d431c'; g.fillRect(0, 0, s, s); g.scale(k, k); g.rotate(Math.PI / 4); const e = .0007;
    for (let a = -40; a < 80; a++) for (let b = -8; b < 8; b++) {
      const ox = a * W + b * L, oy = a * W - b * L, X = (ox - oy) / Math.SQRT2, Y = (ox + oy) / Math.SQRT2;
      if (X < -1 || X > m + 1 || Y < -1 || Y > m + 1) continue;
      const key = ((a % na) + na) % na + '_' + ((b % nb) + nb) % nb;
      for (const t of 'hv') { const T = tone[t + key], hz = t === 'h', x = hz ? ox : ox + L, y = hz ? oy : oy + W - L, w = hz ? L : W, h = hz ? W : L;
        g.fillStyle = T.c; g.fillRect(x + e, y + e, w - 2 * e, h - 2 * e); g.lineWidth = .0011;
        for (const [q, d, al] of T.g) { g.strokeStyle = `rgba(92,48,12,${al * .22})`; g.beginPath(); const r = .004 + q * (W - .008);
          hz ? (g.moveTo(x + e, y + r), g.quadraticCurveTo(x + L / 2, y + r + d, x + L - e, y + r)) : (g.moveTo(x + r, y + e), g.quadraticCurveTo(x + r + d, y + L / 2, x + r, y + L - e)); g.stroke(); } }
    }
  }), null, m, m];
}
function mosaic() { // прихожая: ламинат под квадратный паркет (IMG_0044)
  const s = 1024, n = 4, q = s / n;
  return [canvas(s, s, g => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const hz = (i + j) % 2, w = q / 4, x = i * q + (hz ? 0 : k * w), y = j * q + (hz ? k * w : 0), a = hz ? q : w, b = hz ? w : q;
    g.fillStyle = `hsl(${29 + R() * 5} ${36 + R() * 8}% ${39 + R() * 9}%)`; g.fillRect(x, y, a, b);
    for (let l = 0; l < 8; l++) { g.fillStyle = `rgba(60,30,8,${R() * .2})`; const r = R(); hz ? g.fillRect(x, y + r * b, a, 1.5) : g.fillRect(x + r * a, y, 1.5, b); }
    g.strokeStyle = 'rgba(45,22,6,.45)'; g.lineWidth = 1.5; g.strokeRect(x, y, a, b); } }), null, 1.0, 1.0];
}
function marble(px, m, base, spots, inlay) { // линолеум балкона
  const n = 2, q = px / n;
  return [canvas(px, px, g => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    g.save(); g.beginPath(); g.rect(i * q, j * q, q, q); g.clip(); g.fillStyle = base; g.fillRect(i * q, j * q, q, q);
    for (let k = 0; k < 260; k++) { g.save(); g.translate((i + R()) * q, (j + R()) * q); g.rotate(-.7 + R() * .5); g.fillStyle = spots[R() * spots.length | 0]; g.globalAlpha = RR(.05, .22);
      g.beginPath(); g.ellipse(0, 0, RR(8, 60) * px / 1024, RR(3, 20) * px / 1024, 0, 0, 7); g.fill(); g.restore(); }
    if (inlay) { g.strokeStyle = inlay; for (const [d, w] of [[.05, 3], [.09, 2], [.13, 3], [.30, 2]]) { g.lineWidth = w; g.strokeRect((i + d) * q, (j + d) * q, q * (1 - 2 * d), q * (1 - 2 * d)); }
      g.beginPath(); for (const t of [.3, .7]) { g.moveTo((i + t) * q, j * q); g.lineTo((i + t) * q, (j + .13) * q); g.moveTo((i + t) * q, (j + .87) * q); g.lineTo((i + t) * q, (j + 1) * q); g.moveTo(i * q, (j + t) * q); g.lineTo((i + .13) * q, (j + t) * q); g.moveTo((i + .87) * q, (j + t) * q); g.lineTo((i + 1) * q, (j + t) * q); } g.stroke(); }
    g.restore(); }
    for (let k = 0; k < 420; k++) { g.globalAlpha = RR(.15, .55); g.fillStyle = '#39372f'; g.beginPath(); g.arc(R() * px, R() * px, R() ** 3 * 5 + .8, 0, 7); g.fill(); } g.globalAlpha = 1; }), null, m, m]; // сор и потёртости
}
const BW = .09;
// 8 досок по 9 см вдоль v: вагонка с чёрными потёками и посеревшие рамы (IMG_9274, IMG_5983.MOV, SDZH4921.MOV)
const WOOD = old => `vec3 pattern(vec2 uv){
  float x=uv.x*8., b=floor(x), f=fract(x), h=hash21(vec2(b,3.),vec2(8.,16.)); vec2 o=vec2(b*5.,b*3.);
  float w=fbm(uv*vec2(24.,5.)+o,vec2(24.,5.),4), g=fbm(uv*vec2(160.,6.)+o,vec2(160.,6.),3), t=fbm(uv*vec2(40.,3.)+o+9.,vec2(40.,3.),4);
  float ky=fract(h*7.3+uv.y)-.5; vec2 kp=vec2(f-(.3+.4*h),ky*16.); float kd=length(kp*vec2(1.,.62));
  float ring=.5+.5*sin((f*3.2+w*7.+.9*exp(-kd*kd*5.))*6.28318);
  ${old ? `vec3 c=mix(vec3(.36,.25,.17),vec3(.50,.45,.39),smoothstep(.35,.68,t))*(.90+.2*h); c*=1.-.30*smoothstep(.45,.95,ring)*smoothstep(.3,.6,g); c*=1.-.35*smoothstep(.58,.74,g);`
        : `vec3 c=mix(vec3(.60,.34,.16),vec3(.71,.44,.22),h*.6+w*.4); c*=1.-.34*smoothstep(.45,.95,ring)*smoothstep(.28,.6,g);
  c=mix(c,vec3(.17,.10,.06),.68*smoothstep(.57,.74,t)*smoothstep(.38,.62,g));`}
  c=mix(vec3(.24,.13,.07),c,smoothstep(.07,.15,kd)); return c*mix(.30,1.,smoothstep(.0,.035,min(f,1.-f))); }`;
function mesh() { // просечная сетка экрана
  const w = 64, h = 64; return [canvas(w, h, g => { g.clearRect(0, 0, w, h); g.strokeStyle = '#e9e2d0'; g.lineWidth = 11;
    for (const d of [-64, 0, 64]) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + w, h); g.moveTo(d + w, 0); g.lineTo(d, h); g.stroke(); } }), null, .030, .016];
}
function leather() { // дерматин
  const s = 512, st = Array.from({ length: 700 }, () => [R() * s, R() * s, RR(-26, 26), RR(-9, 9), RR(1, 3), R()]);
  const draw = bump => canvas(s, s, g => { g.fillStyle = bump ? '#888' : '#fff'; g.fillRect(0, 0, s, s);
    wrap(g, s, s, g => { for (const [x, y, a, b, t, v] of st) { g.lineWidth = t; g.strokeStyle = bump ? (v < .6 ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.35)') : 'rgba(0,0,0,.10)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + a / 2, y + b, x + a, y); g.stroke(); } }); });
  return [draw(false), draw(true), .5, .5];
}
// крашеный кирпич балкона: крупный, 26 x 15 см, краска местами затекла в швы. Цвет краски задаёт вершинный цвет (IMG_9274, IMG_5983.MOV)
const BRICK = `vec3 pattern(vec2 uv){
  vec2 q=uv*4.; float row=floor(q.y); q.x+=.5*mod(row,2.); vec2 c=vec2(mod(floor(q.x),4.),row), f=fract(q);
  float r=hash21(c,vec2(4.)), n=fbm(uv*12.,vec2(12.),4), g=fbm(uv*64.,vec2(64.),3), p=fbm(uv*5.+3.,vec2(5.),4);
  vec2 d=min(f,1.-f)*vec2(.26,.15)+(n-.5)*.005; float e=min(d.x,d.y), m=smoothstep(.003,.0075,e);
  vec3 b=vec3(.95,.94,.92)*(.88+.10*r+.10*(g-.5))*(1.-.10*smoothstep(.52,.70,p)); b*=.95+.05*smoothstep(.006,.018,e);
  return b*mix(mix(.62,.92,smoothstep(.40,.60,p)),1.,m); }`;
const mat = (T, o = {}, bump = 0) => { const [c, b, mx, my] = T;
  return new THREE.MeshStandardMaterial({ map: tex(c, mx, my), roughness: .9, ...(b && bump ? { bumpMap: tex(b, mx, my, false), bumpScale: bump } : {}), ...o }); };

// ---------- геометрия ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const va = V(), vb = V();
// четырёхугольник с автоматическим обходом: лицом туда, куда смотрит n
function face(b, p, n, col) {
  va.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]); vb.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]);
  va.cross(vb); if (va.x * n[0] + va.y * n[1] + va.z * n[2] < 0) p = [p[3], p[2], p[1], p[0]];
  b.quad(...p, n, col);
}
// точка на стене: axis/c — плоскость, u — вдоль, y от пола квартиры, d — вынос по нормали
const P = (axis, c, u, y) => axis === 'x' ? [c, YF + y, u] : [u, YF + y, c];
const NV = (axis, s) => axis === 'x' ? [s, 0, 0] : [0, 0, s];
function wbox(b, axis, c, s, d0, d1, u0, u1, y0, y1, col) { // брусок на стене
  const a = c + s * d0, e = c + s * d1, lo = Math.min(a, e), hi = Math.max(a, e);
  axis === 'x' ? b.box(lo, YF + y0, u0, hi, YF + y1, u1, col) : b.box(u0, YF + y0, lo, u1, YF + y1, hi, col);
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = V(0, 1, 0);
function cyl(b, p, q, r, col, seg = 10) {
  const d = V(...q).sub(V(...p)), l = d.length(); q4.setFromUnitVectors(UP, d.normalize());
  m4.compose(V((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), q4, V(1, 1, 1)); b.geo(new THREE.CylinderGeometry(r, r, l, seg), m4, col);
}
const ball = (b, x, y, z, sx, sy, sz, col) => { m4.compose(V(x, y, z), q4.identity(), V(sx, sy, sz)); b.geo(new THREE.SphereGeometry(1, 14, 10), m4, col); };

export default function (ctx) {
  const { scene, mats, colliders, surfaces, interactables, updaters } = ctx;
  const vc = { vertexColors: true };
  const bake = (col, bump, scale, m, o = {}, my = m) => new THREE.MeshStandardMaterial({ roughness: .9, ...o, map: bakeShader(ctx.renderer, col, { w: 1024, h: 1024, mx: m, my }),
    ...(bump ? { bumpMap: bakeShader(ctx.renderer, bump, { w: 1024, h: 1024, mx: m, my, data: true }), bumpScale: scale } : {}) });
  const M = {
    hall: indoor(mat(weave(), { roughness: .75 }, .0016)), common: indoor(bake(RIB_C, RIB_B, .0060, .5)),
    denis: indoor(mat(fern(), { roughness: .75 }, .0034)), vlad: indoor(bake(ROLL_C, ROLL_B, .0004, .5, { roughness: .96 })),
    paint: mats.paint, gloss: indoor(new THREE.MeshStandardMaterial({ ...vc, roughness: .38 })), wtile: mats.wtile,
    herring: indoor(mat(herring(), { ...vc, roughness: .36 })), mosaic: indoor(mat(mosaic(), { roughness: .45 })),
    ktile: indoor(bake(STONE, null, 0, .80, { roughness: .35 })),
    btile: mats.tile, screen: indoor(mat(mesh(), { transparent: true, side: THREE.DoubleSide, depthWrite: false })),
    slat: bake(WOOD(false), null, 0, 8 * BW, { roughness: .62 }, 1.44), frame: bake(WOOD(true), null, 0, 8 * BW, { roughness: .85 }, 1.44), lino: mat(marble(1024, .84, '#c3d1ce', ['#a3b2ae', '#d9eef3', '#afbfbd', '#cedede', '#8f9e99', '#777a6d'], 'rgba(84,96,96,.75)'), { roughness: .5 }),
    ext: mats.ext.clone(), glass: mats.glass,
    brick: new THREE.MeshStandardMaterial({ roughness: .9, vertexColors: true, map: bakeShader(ctx.renderer, BRICK, { w: 1024, h: 1024, mx: 1.04, my: .60 }) }),
  };
  metal(M.gloss, [C.chrome]);
  { // ночью наружные грани балкона освещают фонари двора, внутренние нет (IMG_7967). Фонари, формула и часы те же, что lampLit и nightAt в house.js
    const on = { value: 0 }, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, { x0, x1, z0 } = BALCONY;
    M.ext.onBeforeCompile = q => { q.uniforms.uYard = on;
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vYP, vYN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvYP=position; vYN=normal;');
      const w = op('wCommon'), f = v => v.toFixed(3); // сколы и грязь на белой рамке подоконника
      q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if(vYP.z<-.005&&vYP.z>-.24&&vYP.x>${f(w.u[0] - .035)}&&vYP.x<${f(w.u[1] + .01)}&&abs(vYP.y-${f(YF + SILL - .025)})<.045&&vColor.b>.6){ vec2 c=vec2(vYP.x+vYP.z*.8,vYP.y*1.3+vYP.z)+8.;
          float a=fbm(c*38.,vec2(4096.),4), g=fbm(c*130.,vec2(4096.),2), k=smoothstep(.685,.71,a*.75+g*.25);
          diffuseColor.rgb*=mix(1.,.72,smoothstep(.50,.72,a))*(.93+.12*g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.155,.11)*(.7+.6*g),k); }`)
        .replace('#include <common>', '#include <common>\nvarying vec3 vYP, vYN; uniform float uYard;\n' + NOISE).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(uYard>0.&&vYP.z<.01&&(vYP.z<${(z0 + .01).toFixed(3)}||vYP.x<${(x0 + .005).toFixed(3)}||vYP.x>${(x1 - .005).toFixed(3)})){ vec3 L[3]=vec3[3](vec3(-1.4,7.56,-8.8),vec3(-27.3,7.18,-9.2),vec3(30.2,8.80,-12.8)), n=normalize(vYN); float s=0.;
          for(int i=0;i<3;i++){ vec3 d=L[i]-vYP; float k=dot(d,d); s+=2.1*max(0.,dot(n,d)*inversesqrt(k)*.8+.2)/(1.+k*.030); } totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.68,.22)*s*uYard; }`); };
    M.ext.customProgramCacheKey = () => 'shell:ext';
    const lit = () => { const h = ctx.state.hour; on.value = Math.max(sm(19.6, 21.4, h) * (1 - .45 * sm(23, 24, h)), (1 - sm(4.6, 6.2, h)) * .55); }; ctx.on('state', lit); lit(); }
  const leatherMat = indoor(mat(leather(), { ...vc, roughness: .42 }, .0018));
  const B = Object.fromEntries(Object.keys(M).map(k => [k, new Batch()]));

  // ---- отделка помещений ----
  const FIN = { // стены: [материал, цвет]; пол; плинтус
    kitchen: { w: ['paint', C.kitchen], f: 'ktile', sk: '#d6d3ca' }, bath: { w: ['wtile'], f: 'btile' },
    hall: { w: ['hall'], f: 'mosaic', sk: C.skirtHall },
    common: { w: ['common'], f: 'herring', sk: C.skirt }, corr: { w: ['common'], f: 'herring', sk: C.skirt },
    closet: { w: ['paint', C.closet], f: 'herring', sk: C.skirt }, vlad: { w: ['vlad'], f: 'herring', sk: C.skirt },
    denis: { w: ['denis'], f: 'herring', sk: C.skirtDenis, win: ['paint', C.winDenis] },
  };
  const TINT = { common: '#f3dcc0', corr: '#f3dcc0', closet: '#d9bf9f', vlad: '#fff0dc', denis: '#fff2dd' };
  const room = id => ROOMS.find(r => r.id === id);
  const sides = r => [['x', r.x0, 1, r.z0, r.z1], ['x', r.x1, -1, r.z0, r.z1], ['z', r.z0, 1, r.x0, r.x1], ['z', r.z1, -1, r.x0, r.x1]];
  const near = (a, b) => Math.abs(a - b) < 1e-3;
  const top = (axis, c, u) => ceilH(axis === 'x' ? u : c);
  const facadeZ = r => near(r.z0, .51) ? [r.z0, 1] : near(r.z1, 12.11) ? [r.z1, -1] : null;

  function corniceRun(axis, c, s, u0, u1) {
    const pr = [[0, -.052], [.012, -.052], [.018, -.040], [.040, -.016], [.050, -.012], [.050, 0]];
    for (let i = 0; i < pr.length - 1; i++) { const [d0, h0] = pr[i], [d1, h1] = pr[i + 1], nd = h1 - h0, nh = d1 - d0, l = Math.hypot(nd, nh);
      const at = (d, h, u) => P(axis, c + s * d, u, ceilH(axis === 'x' ? u : c + s * d) + h), n = NV(axis, s * nd / l); n[1] = -nh / l;
      face(B.gloss, [at(d0, h0, u0), at(d0, h0, u1), at(d1, h1, u1), at(d1, h1, u0)], n, C.white); }
  }
  for (const r of ROOMS) {
    const id = r.part ?? r.id, f = FIN[id], fz = facadeZ(r);
    B[f.f].quad([r.x0, YF, r.z1], [r.x1, YF, r.z1], [r.x1, YF, r.z0], [r.x0, YF, r.z0], [0, 1, 0], TINT[id]);
    B.paint.quad([r.x0, YF + ceilH(r.z0), r.z0], [r.x1, YF + ceilH(r.z0), r.z0], [r.x1, YF + ceilH(r.z1), r.z1], [r.x0, YF + ceilH(r.z1), r.z1], [0, -1, 0], C.ceil);
    for (const [axis, c, s, a, b] of sides(r)) {
      const isF = fz && axis === 'z' && near(c, fz[0]), [mk, col] = isF && f.win || f.w, W = B[mk], n = NV(axis, s);
      const cut = OPS.filter(o => o.axis === axis && (near(o.a[0], c) || near(o.a[1], c)) && o.u[0] < b - .01 && o.u[1] > a + .01).sort((p, q) => p.u[0] - q.u[0]);
      const q = (u0, u1, y0, y1) => { if (u1 - u0 > 1e-4) face(W, [P(axis, c, u0, y0), P(axis, c, u1, y0), P(axis, c, u1, y1 ?? top(axis, c, u1)), P(axis, c, u0, y1 ?? top(axis, c, u0))], n, col); };
      let u = a; const solid = [], high = []; let hs = a;            // solid — где плинтус, high — где карниз
      for (const o of cut) {
        const u0 = Math.max(a, o.u[0]), u1 = Math.min(b, o.u[1]); q(u, u0, 0);
        if (o.v[0] > 0) q(u0, u1, 0, o.v[0]);
        if (o.v[1] < top(axis, c, u0) - .01) q(u0, u1, o.v[1]); else { high.push([hs, u0]); hs = u1; }
        if (o.v[0] < .1) { const cs = o.join || o.id === 'oCorr' || o.win || o.id === 'entry' ? 0 : .09; solid.push([u, u0 - cs]); u = u1 + cs; q(u1, u, 0); } else { solid.push([u, u1]); u = u1; }
      }
      q(u, b, 0); solid.push([u, b]); high.push([hs, b]);
      if (f.sk) for (const [p, e] of solid) if (e - p > .02) { wbox(B.gloss, axis, c, s, 0, .016, p, e, 0, .062, f.sk); wbox(B.gloss, axis, c, s, 0, .010, p, e, .062, .078, f.sk); }
      if (!isF && !['closet', 'bath', 'kitchen'].includes(id)) for (const [p, e] of high) if (e - p > .02) corniceRun(axis, c, s, p, e);
    }
  }

  // ---- откосы, наличники, пороги ----
  const jamb = (b, o, a0, a1, col, y0 = o.v[0], y1 = o.v[1], which = 'lrt') => { const ax = o.axis, [u0, u1] = o.u, pt = (a, u, y) => P(ax, a, u, y), nu = s => ax === 'x' ? [0, 0, s] : [s, 0, 0];
    if (which.includes('l')) face(b, [pt(a0, u0, y0), pt(a1, u0, y0), pt(a1, u0, y1), pt(a0, u0, y1)], nu(1), col);
    if (which.includes('r')) face(b, [pt(a0, u1, y0), pt(a1, u1, y0), pt(a1, u1, y1), pt(a0, u1, y1)], nu(-1), col);
    if (which.includes('t')) face(b, [pt(a0, u0, y1), pt(a1, u0, y1), pt(a1, u1, y1), pt(a0, u1, y1)], [0, -1, 0], col); };
  const flr = (b, o, a0, a1, y, col) => face(b, [P(o.axis, a0, o.u[0], y), P(o.axis, a1, o.u[0], y), P(o.axis, a1, o.u[1], y), P(o.axis, a0, o.u[1], y)], [0, 1, 0], col);
  function casing(o, c, s, col) { // наличник с двумя валиками
    const [u0, u1] = o.u, t = o.v[1], w = .085;
    for (const [i, e, d] of [[0, w, .013], [.006, .022, .020], [w - .030, w, .025]]) {
      wbox(B.gloss, o.axis, c, s, 0, d, u0 - e, u0 - i, 0, t + e, col); wbox(B.gloss, o.axis, c, s, 0, d, u1 + i, u1 + e, 0, t + e, col); wbox(B.gloss, o.axis, c, s, 0, d, u0 - i, u1 + i, t + i, t + e, col); }
  }
  for (const id of ['dKitchen', 'dHall', 'dVlad', 'dBath', 'dDenis', 'dCloset']) {
    const o = op(id), old = id === 'dVlad' || id === 'dDenis' || id === 'dCloset', col = old ? C.oldWhite : C.white, [a0, a1] = o.a;
    jamb(B.gloss, o, a0, a1, col); casing(o, a0, -1, col); casing(o, a1, 1, col);
    // притвор: полотно упирается в рейку, щели нет
    const s = o.swing, c = s > 0 ? a1 : a0, d0 = -.042, d1 = -.058, [u0, u1] = o.u, t = o.v[1];
    for (const [p, e, y0, y1] of [[u0, u0 + .014, 0, t], [u1 - .014, u1, 0, t], [u0 + .014, u1 - .014, t - .014, t]]) wbox(B.gloss, o.axis, c, s, d1, d0, p, e, y0, y1, col);
    if (id === 'dKitchen') { flr(B.ktile, o, a0, a1 - .03, 0); wbox(B.gloss, 'x', a1, 1, -.03, .006, u0, u1, -.01, .006, '#a87b48'); }
    else if (id === 'dHall') { flr(B.mosaic, o, a0, a1 - .03, 0); wbox(B.gloss, 'x', a1, 1, -.03, .006, u0, u1, -.01, .006, '#a87b48'); }
    else if (id === 'dBath') wbox(B.gloss, 'z', a0, 1, -.004, a1 - a0 + .004, u0, u1, -.01, .012, '#b4915f');
    else flr(B.herring, o, a0, a1, 0, TINT.corr);
  }
  { const o = op('oCorr'), [a0, a1] = o.a, [u0, u1] = o.u; // проём коридорчика до потолка
    flr(B.herring, o, a0, a1, 0, TINT.corr);
    face(B.common, [P('x', a0, u0, 0), P('x', a1, u0, 0), P('x', a1, u0, ceilH(u0)), P('x', a0, u0, ceilH(u0))], [0, 0, 1]);
    face(B.common, [P('x', a0, u1, 0), P('x', a1, u1, 0), P('x', a1, u1, ceilH(u1)), P('x', a0, u1, ceilH(u1))], [0, 0, -1]);
    face(B.paint, [P('x', a0, u0, ceilH(u0)), P('x', a1, u0, ceilH(u0)), P('x', a1, u1, ceilH(u1)), P('x', a0, u1, ceilH(u1))], [0, -1, 0], C.ceil);
    corniceRun('z', u1, -1, a0, a1); wbox(B.gloss, 'z', u1, -1, 0, .016, a0, a1, 0, .062, C.skirt); wbox(B.gloss, 'z', u1, -1, 0, .010, a0, a1, .062, .078, C.skirt); wbox(B.gloss, 'z', u0, 1, 0, .016, a0 - .016, a1 + .016, 0, .062, C.skirt); wbox(B.gloss, 'z', u0, 1, 0, .010, a0 - .010, a1 + .010, .062, .078, C.skirt); }
  { const o = op('entry'), [a0, a1] = o.a, [u0, u1] = o.u; // входная: глубокий откос в обоях
    jamb(B.hall, o, a0 + .05, a1); jamb(B.gloss, o, a0, a0 + .05, '#2c1a1c'); flr(B.mosaic, o, a0, a1, 0);
    for (const [u, s] of [[u0, 1], [u1, -1]]) wbox(B.gloss, 'z', u, s, 0, .014, a0 + .075, a1, 0, .062, C.skirtHall);
    for (const [p, e, y0, y1] of [[u0, u0 + .02, 0, o.v[1]], [u1 - .02, u1, 0, o.v[1]], [u0 + .02, u1 - .02, o.v[1] - .02, o.v[1]]]) wbox(B.gloss, 'x', a0, 1, .056, .074, p, e, y0, y1, '#3a2024'); }

  // ---- окна ----
  // вид изнутри: z фасада, s — куда смотрит комната
  const sill = (o, z, s, out, col, e0 = .05, e1 = .05) => { const [u0, u1] = o.u, y = o.v[0];
    wbox(B.gloss, 'z', z, s, FR[1] - .51, 0, u0, u1, y - .05, y, col); wbox(B.gloss, 'z', z, s, 0, out, u0 - e0, u1 + e1, y - .05, y, col); };
  const bar = (o, z0, z1, a, b, y0, y1, col) => wbox(B.gloss, 'z', 0, 1, z0, z1, a, b, y0, y1, col);
  const frame = (z0, z1, a, b, y0, y1, t, col) => { bar(0, z0, z1, a, a + t, y0, y1, col); bar(0, z0, z1, b - t, b, y0, y1, col); bar(0, z0, z1, a + t, b - t, y0, y0 + t, col); bar(0, z0, z1, a + t, b - t, y1 - t, y1, col); };
  const pane = (z, a, b, y0, y1) => face(B.glass, [[a, YF + y0, z], [b, YF + y0, z], [b, YF + y1, z], [a, YF + y1, z]], [0, 0, z > 6 ? -1 : 1]);   // лицом в комнату
  for (const id of ['wKitchen', 'wVlad', 'wDenis']) { // белый пластик: глухая слева, створка справа (если смотреть изнутри)
    const o = op(id), front = o.a[0] < 1, z = front ? o.a[1] : o.a[0], s = front ? 1 : -1, zo = front ? o.a[0] : o.a[1], [u0, u1] = o.u, [y0, y1] = o.v;
    const f0 = zo + s * FR[0], f1 = zo + s * FR[1], lo = Math.min(f0, f1), hi = Math.max(f0, f1), mid = (u0 + u1) / 2, t = .055;
    jamb(B.paint, o, Math.min(f1, z), Math.max(f1, z), C.white); sill(o, z, s, id === 'wKitchen' ? .07 : .06, C.plastic);
    frame(lo, hi, u0, u1, y0, y1, t, C.plastic); bar(0, lo, hi, mid - .032, mid + .032, y0 + t, y1 - t, C.plastic);
    const [a, b] = front ? [mid + .010, u1 - .030] : [u0 + .030, mid - .010]; // створка
    const s0 = f1, s1 = f1 + s * .016; frame(Math.min(s0, s1) - (s > 0 ? .03 : 0), Math.max(s0, s1) + (s > 0 ? 0 : .03), a, b, y0 + .030, y1 - .030, .062, C.plastic);
    frame(Math.min(s0, s1 - s * .012), Math.max(s0, s1 - s * .012), a + .062, b - .062, y0 + .092, y1 - .092, .006, '#5d6063');
    const hx = front ? a + .031 : b - .031, hy = (y0 + y1) / 2; // ручка со стороны импоста
    wbox(B.gloss, 'z', s1, s, 0, .012, hx - .014, hx + .014, hy - .035, hy + .035, C.plastic); wbox(B.gloss, 'z', s1, s, .012, .045, hx - .008, hx + .008, hy - .008, hy + .008, C.plastic); wbox(B.gloss, 'z', s1, s, .032, .046, hx - .010, hx + .010, hy - .12, hy + .010, C.plastic);
    pane((lo + hi) / 2, front ? u0 + t : mid + .032, front ? mid - .032 : u1 - t, y0 + t, y1 - t); pane((lo + hi) / 2, a + .062, b - .062, y0 + .092, y1 - .092);
  }
  { // общая: старые деревянные рамы
    const w = op('wCommon'), d = op('dBalcony'), [u0, u1] = w.u, [d0, d1] = d.u, [y0, y1] = w.v, z = .51, [f0, f1] = FR, col = C.oldWhite, B2 = B.paint;
    jamb(B2, w, f1, z, C.white, y0, y1, 'lt'); jamb(B2, d, f1, z, C.white, d.v[0], y1, 'rt');
    face(B2, [P('z', f1, u1, d.v[0]), P('z', z, u1, d.v[0]), P('z', z, u1, y0), P('z', f1, u1, y0)], [1, 0, 0], C.white); // торец подоконной стенки
    sill(w, z, 1, .13, C.oldWhite, .06, .015);
    const mid = u0 + (u1 - u0) * .475, t = .05, T = .075, fy = y1 - .43;
    frame(f0, f1, u0, u1, y0, y1, t, col); bar(0, f0, f1, mid - .03, mid + .03, y0 + t, y1 - t, col); bar(0, f0, f1, mid + .03, u1 - t, fy - .025, fy + .025, col);
    const sash = (a, b, p, q) => { frame(f1, f1 + .018, a, b, p, q, T, col); frame(f1 + .018, f1 + .024, a + T - .016, b - T + .016, p + T - .016, q - T + .016, .010, col); pane(f1 - .01, a + T, b - T, p + T, q - T); };
    sash(u0 + .022, mid - .006, y0 + .025, y1 - .025); sash(mid + .006, u1 - .022, y0 + .025, fy - .006); sash(mid + .006, u1 - .022, fy + .006, y1 - .025);
    for (const y of [y0 + .22, fy - .2, fy + .1, y1 - .1]) cyl(B.gloss, [u1 - .020, YF + y - .04, f1 + .022], [u1 - .020, YF + y + .04, f1 + .022], .007, col, 6); // петли
    for (const y of [y0 + .35, y1 - .30]) ball(B.gloss, mid - .035, YF + y, f1 + .026, .012, .016, .010, col);
    // коробка балконной двери и крашеный порожек (IMG_4794)
    bar(0, f0, f1, d0, d0 + .035, d.v[0], y1, col); bar(0, f0, f1, d1 - .035, d1, d.v[0], y1, col); bar(0, f0, f1, d0 + .035, d1 - .035, y1 - .035, y1, col);
    flr(B.gloss, d, .0, z, d.v[0], C.step); wbox(B.gloss, 'z', z, 1, 0, .07, d0, d1, 0, .032, C.step); wbox(B.gloss, 'z', 0, 1, .19, .27, d0 + .035, d1 - .035, d.v[0], d.v[0] + .03, C.step);
  }

  const BF = .035, bal = BALCONY; // пол балкона над полом квартиры
  // ---- наружные откосы наших окон и отливы (наружная грань стены за house.js) ----
  { const c = op('wCommon'), d = op('dBalcony'), rev = '#b5996c', lite = '#ece2c8', small = k => { for (let i = k + 1; i < B.brick.t.length; i += 2) B.brick.t[i] *= 2; }; // откосы: кирпич вдвое ниже, бледный, охры на нём нет (IMG_1679, IMG_4539, SDZH4921.MOV)
    let bk = B.brick.t.length
    for (const o of [op('wKitchen'), op('wVlad'), op('wDenis'), c, d]) { const front = o.a[0] < 1, s = front ? 1 : -1, zo = front ? 0 : o.a[1], z0 = Math.min(zo, zo + s * FR[0]), z1 = Math.max(zo, zo + s * FR[0]);
      jamb(o === c || o === d ? B.brick : B.ext, o, z0, z1, o === c || o === d ? lite : rev, o.v[0], o.v[1], o === c ? 'lt' : o === d ? 'rt' : 'lrt');
      if (o === d || o === c) continue; const [u0, u1] = o.u, y = o.v[0];
      face(B.ext, [P('z', z0, u0, y), P('z', z0, u1, y), P('z', z1, u1, y), P('z', z1, u0, y)], [0, 1, 0], '#8b8f90'); wbox(B.ext, 'z', zo, -s, 0, .05, u0, u1, y - .025, y, '#8b8f90'); }
    face(B.brick, [P('z', 0, d.u[0], d.v[0]), P('z', FR[0], d.u[0], d.v[0]), P('z', FR[0], d.u[0], SILL), P('z', 0, d.u[0], SILL)], [1, 0, 0], lite); small(bk);
    // подоконник-столик со стороны балкона: белая рамка, коричневая доска (IMG_1679, IMG_4539)
    const [u0, u1] = c.u, a = u0 - .03, b = u1 + .005, y = SILL, zo = -.23, w = '#eaece8', e = B.ext, bx = (x0, y0, z0, x1, y1, z1, k) => e.box(x0, YF + y0, z0, x1, YF + y1, z1, k);
    bx(u0, y - .035, 0, u1, y, FR[0], '#80614e'); bx(a + .032, y - .035, zo + .032, b - .032, y, 0, '#80614e');
    // рамка: старый штапик в несколько слоёв краски, край неровный (IMG_9274, SDZH4921.MOV). Сколы рисует шейдер ext
    const rim = (p, q, inn) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / .035), prof = [[.044, -.001], [.041, .009], [.021, .010], [.017, .004], [.004, .002], [0, -.008], [.001, -.055]];
      const ring = []; for (let i = 0; i <= n; i++) { const t = i / n, e = i === 0 || i === n ? 0 : 1; ring.push(prof.map(([d, h], k) => { const o = d + e * (R() - .5) * (k > 3 ? .0035 : .0015); return [p[0] + (q[0] - p[0]) * t + inn[0] * o + (i === 0 ? 1 : i === n ? -1 : 0) * (q[0] - p[0]) / L * (inn[2] ? d : 0), YF + y + h + e * (R() - .5) * .0015, p[1] + (q[1] - p[1]) * t + inn[1] * o]; })); }
      for (let i = 0; i < n; i++) for (let k = 0; k < prof.length - 1; k++) { const dd = prof[k + 1][0] - prof[k][0], dh = prof[k + 1][1] - prof[k][1], l = Math.hypot(dd, dh); face(e, [ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], ring[i][k + 1]], [inn[0] * dh / l, -dd / l, inn[1] * dh / l], w); } };
    rim([a, zo], [b, zo], [0, 1, 1]); rim([a, zo], [a, -.012], [1, 0]); rim([b, zo], [b, -.012], [-1, 0]);
    bx(a + .032, y - .055, zo + .032, b - .032, y - .035, -.012, w); for (const x of [a + .16, b - .20]) { bx(x, y - .075, -.20, x + .035, y - .055, -.012, w); bx(x, y - .27, -.035, x + .035, y - .075, -.012, w); }
    colliders.push({ x0: a, x1: b, y0: YF + y - .3, y1: YF + y, z0: zo, z1: 0 });
    // порог: полоса рыжей плитки (IMG_4794)
    for (let i = 0; i < 6; i++) { const q = (d.u[1] - d.u[0]) / 6, x = d.u[0] + i * q; bx(x + .002, d.v[0] - .004, .004, x + q - .002, d.v[0] + .006, .186, i % 2 ? '#c07350' : '#b8694a'); } bx(d.u[0], BF, -.012, d.u[1], d.v[0], .004, '#b8694a'); }

  // ---- трубы, карнизные доски ----
  const gap = z => ceilH(z) - HEAD;
  for (const id of ['kitchen', 'common', 'vlad', 'denis']) {
    const r = room(id), [z, s] = facadeZ(r), k = id === 'kitchen', rad = k ? .036 : .026, g = gap(z), zp = z + s * (rad + .025), y = HEAD + Math.min(.18, g * .52), dark = id === 'denis' || id === 'vlad' ? '#745046' : C.board;
    cyl(B.gloss, [r.x0, YF + y, zp], [r.x1, YF + y, zp], rad, C.iron, 14);
    if (!k) { const bh = Math.min(.10, g * .62), y1 = ceilH(z + s * .20) + .002; wbox(B.gloss, 'z', z, s, .165, .187, r.x0, r.x1, y1 - bh, y1, dark); }
  }
  // ---- чугунные батареи ----
  const riser = (x, z, s, side) => cyl(B.gloss, [x, YF, z + s * .055], [x, YF + ceilH(z), z + s * .055], .0135, C.iron, 10);
  function radiator(x0, n, z, s, riserX) {
    const w = .096, y0 = .08, h = .56, zc = z + s * .095, cap = new THREE.CapsuleGeometry(.5, 3.2, 3, 8);
    for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * w;
      for (const dz of [-.034, .034]) { m4.compose(V(x, YF + y0 + h / 2, zc + dz), q4.identity(), V(.058, h / 4.2, .058)); B.gloss.geo(cap, m4, C.iron); }
      for (const y of [y0 + .055, y0 + h - .055]) B.gloss.box(x - .022, YF + y - .035, zc - .045, x + .022, YF + y + .035, zc + .045, C.iron); }
    const x1 = x0 + n * w; for (const y of [y0 + .055, y0 + h - .055]) { cyl(B.gloss, [x0, YF + y, zc], [x1, YF + y, zc], .026, C.iron, 10);
      const e = riserX < x0 ? x0 : x1; cyl(B.gloss, [riserX, YF + y, z + s * .055], [e, YF + y, z + s * .055], .0125, C.iron, 8); cyl(B.gloss, [e, YF + y, z + s * .055], [e, YF + y, zc], .0125, C.iron, 8); }
    riser(riserX, z, s); const zz = [z, z + s * .17].sort((a, b) => a - b);
    colliders.push({ x0, x1, y0: YF, y1: YF + SILL, z0: zz[0], z1: zz[1] });
  }
  { const k = room('kitchen'), c = room('common'), v = room('vlad'), d = room('denis'), mid = o => (o.u[0] + o.u[1]) / 2;
    radiator(mid(op('wKitchen')) - .15, 7, .51, 1, k.x1 - .13); radiator(op('wCommon').u[0] + .10, 10, .51, 1, c.x0 + .06);
    radiator(mid(op('wVlad')) - .40, 8, .51, 1, v.x1 - .07); radiator(mid(op('wDenis')) - .42, 8, 12.11, -1, d.x1 - .07); }
  { // перфорированный экран под окном общей: две створки в белой раме (IMG_2071, IMG_4794)
    const [u0, u1] = op('wCommon').u, a = u0 + .03, b = u1 - .03, m = (a + b) / 2, z = .51 + .175, y0 = .07, y1 = SILL - .073, col = C.oldWhite;
    for (const [p, q] of [[a, m - .004], [m + .004, b]]) { frame(z, z + .018, p, q, y0, y1, .028, col); face(B.screen, [P('z', z + .009, p + .028, y0 + .028), P('z', z + .009, q - .028, y0 + .028), P('z', z + .009, q - .028, y1 - .028), P('z', z + .009, p + .028, y1 - .028)], [0, 0, 1]); }
    bar(0, .51, z + .018, a, b, y1, y1 + .02, col); for (const x of [a, b - .018]) bar(0, .51, z, x, x + .018, 0, y1, col);
    colliders.push({ x0: a, x1: b, y0: YF, y1: YF + SILL, z0: .51, z1: z + .02 });
  }
  // ---- выключатели у проёмов (IMG_3133, IMG_0044, IMG_6549) ----
  for (const [ax, c, s, u, y] of [['x', 4.26, 1, 4.98, .92], ['z', 5.35, 1, 3.03, .95], ['z', 5.35, 1, 3.125, .95], ['x', 4.14, -1, 1.36, 1.40], ['z', 6.99, 1, 8.42, .95], ['x', 7.24, 1, 1.22, .95]]) {
    wbox(B.gloss, ax, c, s, 0, .009, u - .040, u + .040, y - .040, y + .040, C.plastic); wbox(B.gloss, ax, c, s, .009, .014, u - .026, u - .001, y - .026, y + .026, C.white); wbox(B.gloss, ax, c, s, .009, .014, u + .001, u + .026, y - .026, y + .026, C.white); }

  // ---- остеклённый балкон ----
  {
    const { x0, x1, z0 } = bal, t = .045, pr = .95, zi = z0 + t, roof = z => 2.52 + .36 * z / 1.05, S = B.slat, F = B.frame, E = B.ext, dark = '#6b3d1f';
    const beam = (a0, b0, c0, a1, b1, c1, tint) => { // брус с волокном вдоль длинной стороны: берём середину одной доски
      const k = F.t.length, d = [a1 - a0, b1 - b0, c1 - c0], L = d.indexOf(Math.max(...d)), lo = [a0, b0, c0]; F.box(a0, YF + b0, c0, a1, YF + b1, c1);
      lo[1] += YF; const oth = [0, 1, 2].filter(i => i !== L), seed = Math.floor(R() * 8) * BW + .014;
      for (let v = 0; v * 2 + k < F.t.length; v++) { const p = v + k / 2, g = i => F.p[p * 3 + i] - lo[i]; F.t[k + v * 2] = seed + Math.min(.06, (g(oth[0]) + g(oth[1])) * .5); F.t[k + v * 2 + 1] = F.p[p * 3 + L]; } };
    B.lino.quad([x0, YF + BF, 0], [x1, YF + BF, 0], [x1, YF + BF, z0], [x0, YF + BF, z0], [0, 1, 0]);
    // вагонка изнутри, лист снаружи
    face(S, [[x0 + t, YF + BF, zi], [x1 - t, YF + BF, zi], [x1 - t, YF + pr, zi], [x0 + t, YF + pr, zi]], [0, 0, 1]);
    for (const [x, n] of [[x0 + t, 1], [x1 - t, -1]]) face(S, [[x, YF + BF, zi], [x, YF + BF, 0], [x, YF + pr, 0], [x, YF + pr, zi]], [n, 0, 0]);
    const sheet = '#c9b06f'; face(E, [[x0, YF - .02, z0], [x1, YF - .02, z0], [x1, YF + pr, z0], [x0, YF + pr, z0]], [0, 0, -1], sheet);
    for (const [x, n] of [[x0, -1], [x1, 1]]) face(E, [[x, YF - .02, z0], [x, YF - .02, 0], [x, YF + pr, 0], [x, YF + pr, z0]], [n, 0, 0], sheet);
    face(E, [[x0, YF - .02, z0], [x1, YF - .02, z0], [x1, YF - .02, 0], [x0, YF - .02, 0]], [0, -1, 0], '#6f6a62'); // низ плиты: без него снизу видно балкон насквозь
    // стена фасада: кирпич под охрой поверх стены house.js, с вырезами под окно и дверь
    { const w = op('wCommon'), d = op('dBalcony'), z = -.012, hi = roof(0), ochre = '#dcb581', q = (a, b, y0, y1) => face(B.brick, [[a, YF + y0, z], [b, YF + y0, z], [b, YF + y1, z], [a, YF + y1, z]], [0, 0, -1], ochre);
      q(x0, w.u[0], BF, hi); q(d.u[1], x1, BF, hi); q(w.u[0], d.u[1], w.v[1], hi); q(w.u[0], w.u[1], BF, w.v[0]);
      const edge = (p, n) => face(B.brick, p.map(([x, y, zz]) => [x, YF + y, zz]), n, ochre);
      edge([[w.u[0], w.v[0], z], [w.u[0], w.v[0], 0], [w.u[0], w.v[1], 0], [w.u[0], w.v[1], z]], [1, 0, 0]); edge([[d.u[1], BF, z], [d.u[1], BF, 0], [d.u[1], d.v[1], 0], [d.u[1], d.v[1], z]], [-1, 0, 0]); edge([[d.u[0], BF, z], [d.u[0], BF, 0], [d.u[0], w.v[0], 0], [d.u[0], w.v[0], z]], [1, 0, 0]); edge([[w.u[0], w.v[1], z], [d.u[1], w.v[1], z], [d.u[1], w.v[1], 0], [w.u[0], w.v[1], 0]], [0, -1, 0]); }
    for (const [p, e] of [[x0 + t, op('dBalcony').u[0]], [op('dBalcony').u[1], x1 - t]]) beam(p, BF, -.030, e, BF + .04, -.012);
    for (const x of [x0 + t, x1 - t - .018]) beam(x, BF, zi + .018, x + .018, BF + .035, -.03);
    beam(x0 + t, roof(0) - .085, -.055, x1 - t, roof(-.055), -.012);   // прижимной брус под крышей
    // подоконный брус, плинтус
    beam(x0 - .01, pr, z0 - .015, x1 + .01, pr + .04, zi + .03); for (const x of [x0 - .01, x1 - t - .02]) beam(x, pr, zi + .03, x + t + .03, pr + .04, 0);
    beam(x0 + t, BF, zi, x1 - t, BF + .035, zi + .018);
    // стойки и рамы фасада: четыре секции
    const yt = roof(z0) - .075, yb = pr + .04, n = 4, W = x1 - x0;
    beam(x0, yt, z0, x1, yt + .075, zi + .02);
    for (let i = 0; i <= n; i++) { const c = x0 + W * i / n, a = i === 0 ? x0 : i === n ? x1 - .07 : c - .04; beam(a, yb, z0, a + (i % n ? .08 : .07), yt, zi + .02); }
    const winF = (p, q, z, h0, h1) => { const f = .045; beam(p, h0, z, p + f, h1, z + .035); beam(q - f, h0, z, q, h1, z + .035); beam(p + f, h0, z, q - f, h0 + f, z + .035); beam(p + f, h1 - f, z, q - f, h1, z + .035); pane(z + .017, p + f, q - f, h0 + f, h1 - f); };
    for (let i = 0; i < n; i++) winF(x0 + W * i / n + (i ? .04 : .07), x0 + W * (i + 1) / n - (i === n - 1 ? .07 : .04), z0 + .008, yb, yt);
    // торцы: окно, над ним зашивка под скат
    const ye = 2.02;
    for (const [x, s] of [[x0, 1], [x1, -1]]) { const X = d => Math.min(x + s * d[0], x + s * d[1]), Y = d => Math.max(x + s * d[0], x + s * d[1]), b = (d, y0, y1, a, c) => beam(X(d), y0, a, Y(d), y1, c);
      b([0, .065], yb, ye, -.07, 0); b([0, .065], ye, ye + .07, zi + .02, 0); b([.01, .045], yb, yb + .045, zi + .02, -.07); b([.01, .045], ye - .045, ye, zi + .02, -.07); b([.01, .045], yb + .045, ye - .045, zi + .02, zi + .06); b([.01, .045], yb + .045, ye - .045, -.11, -.07);
      const g = x + s * .028; face(B.glass, [[g, YF + yb + .045, zi + .06], [g, YF + yb + .045, -.11], [g, YF + ye - .045, -.11], [g, YF + ye - .045, zi + .06]], [s, 0, 0]);
      for (const [d, m, tone] of [[.03, s, '#33261d'], [.01, -s, sheet]]) face(E, [[x + s * d, YF + ye + .07, z0], [x + s * d, YF + ye + .07, 0], [x + s * d, YF + roof(0), 0], [x + s * d, YF + roof(z0), z0]], [m, 0, 0], tone); }
    // односкатная крыша: серый лист на балках
    const soot = '#2c211a', ov = .14, zr = z0 - ov, ra = x0 - .06, rb = x1 + .06, h = .02;
    face(E, [[ra, YF + roof(0), 0], [rb, YF + roof(0), 0], [rb, YF + roof(zr), zr], [ra, YF + roof(zr), zr]], [0, -1, 0], soot);
    face(E, [[ra, YF + roof(0) + h, 0], [rb, YF + roof(0) + h, 0], [rb, YF + roof(zr) + h, zr], [ra, YF + roof(zr) + h, zr]], [0, 1, 0], '#77756f');
    face(E, [[ra, YF + roof(zr), zr], [rb, YF + roof(zr), zr], [rb, YF + roof(zr) + h, zr], [ra, YF + roof(zr) + h, zr]], [0, 0, -1], '#6d6b66');
    for (const [x, m] of [[ra, -1], [rb, 1]]) face(E, [[x, YF + roof(0), 0], [x, YF + roof(0) + h, 0], [x, YF + roof(zr) + h, zr], [x, YF + roof(zr), zr]], [m, 0, 0], '#6d6b66');
    for (let i = 0; i <= 4; i++) { const x = x0 + .05 + (W - .16) * i / 4, w = .06, dh = .075; // стропила, как и весь потолок, почти чёрные (SDZH4921.MOV)
      const A = (u, z, d) => [x + u, YF + roof(z) - d, z], za = zi + .02;
      face(E, [A(0, 0, dh), A(w, 0, dh), A(w, za, dh), A(0, za, dh)], [0, -1, 0], '#3b2d23'); for (const [u, m] of [[0, -1], [w, 1]]) face(E, [A(u, 0, 0), A(u, za, 0), A(u, za, dh), A(u, 0, dh)], [m, 0, 0], '#3b2d23'); }
    // петля на стойке и белый провод из-под подоконника (IMG_9274)
    { const c = x0 + W / 4, z = zi + .02, y = YF + 1.12, k = '#b3b5b2'; for (const q of [-1, 1]) E.box(c + (q < 0 ? -.031 : .003), y, z, c + (q < 0 ? -.003 : .031), y + .095, z + .003, k); cyl(E, [c, y, z + .003], [c, y + .095, z + .003], .0045, k, 8);
      const u = op('wCommon').u[0] - .04, pts = [[u + .02, 2.38, -.017], [u - .01, 1.7, -.017], [u - .03, 1.15, -.017], [u - .01, .86, -.017], [u, .70, -.017], [u - .02, .52, -.018], [u - .05, .34, -.020], [u - .06, .20, -.024], [u - .09, .10, -.034], [u - .15, BF + .004, -.050], [x0 + t + .03, BF + .004, -.045]];
      const line = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], YF + p[1], p[2])), false, 'centripetal').getPoints(34).map(p => p.toArray()); for (let i = 1; i < line.length; i++) cyl(E, line[i - 1], line[i], .003, '#e9e5d8', 5); }
    colliders.push({ x0: x0 - .05, x1: x1 + .05, y0: YF, y1: YF + 2.5, z0: z0 - .05, z1: zi + .02 }, { x0: x0 - .05, x1: x0 + .06, y0: YF, y1: YF + 2.5, z0, z1: 0 }, { x0: x1 - .06, x1: x1 + .05, y0: YF, y1: YF + 2.5, z0, z1: 0 });
    surfaces.push({ x0, x1, z0, z1: 0, y: YF + BF });
  }

  // ---------- двери ----------
  // замкнутый контур с миттером, профиль [отступ внутрь, высота]
  function moulding(b, pts, prof, zf, s, col) {
    const n = pts.length, off = pts.map((p, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n]; let e = [p[0] - a[0], p[1] - a[1]], f = [c[0] - p[0], c[1] - p[1]]; const le = Math.hypot(...e), lf = Math.hypot(...f);
      const n1 = [-e[1] / le, e[0] / le], n2 = [-f[1] / lf, f[0] / lf], k = 1 + n1[0] * n2[0] + n1[1] * n2[1]; return [(n1[0] + n2[0]) / k, (n1[1] + n2[1]) / k]; });
    const at = (i, [d, h]) => [pts[i][0] + off[i][0] * d, pts[i][1] + off[i][1] * d, zf + s * h];
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, dd = prof[j + 1][0] - prof[j][0], dh = prof[j + 1][1] - prof[j][1], l = Math.hypot(dd, dh);
      const mx = (off[i][0] + off[k][0]) / 2, my = (off[i][1] + off[k][1]) / 2, ml = Math.hypot(mx, my) || 1;
      face(b, [at(i, prof[j]), at(k, prof[j]), at(k, prof[j + 1]), at(i, prof[j + 1])], [-mx / ml * dh / l, -my / ml * dh / l, s * dd / l], col); }
  }
  const PROF = [[0, 0], [.005, .007], [.013, .008], [.020, .004], [.028, .0035], [.036, 0]], PROF2 = [[.052, 0], [.060, .0035], [.072, .0035], [.078, 0]];
  const rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];
  function arch(a, b, c, d, rise) { const p = [[a, c], [b, c]], n = 24; for (let i = 0; i <= n; i++) { const t = 1 - 2 * i / n, q = Math.min(1, Math.abs(t) / .86); p.push([(a + b) / 2 + t * (b - a) / 2, d - rise + rise * (.5 + .5 * Math.cos(Math.PI * q))]); } return p; }
  function knob(b, x, y, z, s, col) { cyl(b, [x, y, z], [x, y, z + s * .008], .030, col, 18); cyl(b, [x, y, z + s * .008], [x, y, z + s * .035], .011, col, 10); ball(b, x, y, z + s * .050, .027, .027, .022, col); }

  const doors = [], PEEP = 1.50; // высота глазка от низа полотна
  for (const o of OPS.filter(o => o.door)) {
    const live = OPENINGS.find(q => q.id === o.id) ?? o; // имя двери меняется вместе с героем
    const isB = o.style === 'balcony', a = isB ? [FR[0] + .015, FR[1] + .012] : o.a, m = isB ? .037 : .003; // зазор до коробки
    const w = o.u[1] - o.u[0] - 2 * m, h = o.v[1] - o.v[0] - (isB ? .072 : .008), t = isB ? .055 : o.style === 'entry' ? .05 : .04, s = o.swing, x = o.axis === 'x';
    const dir = o.hinge ? -1 : 1, d = x ? [0, dir] : [dir, 0], n = x ? [s, 0] : [0, s], f0 = Math.atan2(-d[1], d[0]), f1 = Math.atan2(-n[1], n[0]), sg = Math.sign(Math.sin(f1 - f0));
    const zs = Math.sign(Math.sin(f0) * n[0] + Math.cos(f0) * n[1]), hu = o.hinge ? o.u[1] - m : o.u[0] + m, hc = s > 0 ? a[1] : a[0]; // zs: где у полотна сторона открывания
    const b = new Batch(), za = zs > 0 ? -t : 0, zb = zs > 0 ? 0 : t, col = o.style === 'arch' ? C.door : o.id === 'dVlad' ? C.cool : C.cream, sideZ = [[zb, 1], [za, -1]]; let glass = null;
    if (o.style === 'balcony') {
      const f = .095, gy = h * .375, gt = h - f, wc = C.oldWhite; // стекло сверху, филёнка снизу
      b.box(0, 0, za, f, h, zb, wc); b.box(w - f, 0, za, w, h, zb, wc); b.box(f, 0, za, w - f, .12, zb, wc); b.box(f, gy - .05, za, w - f, gy + .05, zb, wc); b.box(f, gt, za, w - f, h, zb, wc);
      b.box(f, .12, za + .018, w - f, gy - .05, zb - .018, wc);
      const ext = zs > 0 ? [za, -1] : [zb, 1], inn = zs > 0 ? [zb, 1] : [za, -1]; // снаружи рейка (IMG_4794, IMG_7706), внутри гладко
      for (let i = 0, k = 16; i < k; i++) { const p = f + (w - 2 * f) * i / k, q = p + (w - 2 * f) / k - .006, e = [ext[0] - ext[1] * .018, ext[0] - ext[1] * .008].sort((p, q) => p - q); b.box(p, .12, e[0], q, gy - .05, e[1], wc); }
      moulding(b, rect(f, w - f, .12, gy - .05), [[0, 0], [.014, -.016]], inn[0], inn[1], wc);
      for (const [z, q] of [ext, inn]) moulding(b, rect(f, w - f, gy + .05, gt), [[0, 0], [.012, -.016]], z, q, wc);
      const hz = inn[0]; cyl(b, [w - .045, 1.02, hz], [w - .045, 1.02, hz + inn[1] * .035], .009, wc, 8); cyl(b, [w - .045, 1.02, hz + inn[1] * .035], [w - .14, 1.035, hz + inn[1] * .035], .009, wc, 8);
      glass = new Batch(); const gz = (za + zb) / 2; glass.quad([f, gy + .05, gz], [w - f, gy + .05, gz], [w - f, gt, gz], [f, gt, gz], [0, 0, 1]);
    } else if (o.style === 'entry') {
      const red = '#7c4f68'; // сливово-бордовая (IMG_8883)
      b.box(0, 0, za, w, h, zb, red);
      for (const [z, q] of sideZ) { moulding(b, rect(.012, w - .012, .012, h - .012), [[0, 0], [.004, .006], [.020, .007], [.026, .001]], z, q, red);
        const e = [z, z + q * .010].sort((p, r) => p - r); b.box(w - .078, .93, e[0], w - .042, 1.13, e[1], C.black);
        cyl(b, [w - .060, 1.05, z + q * .01], [w - .060, 1.05, z + q * .045], .010, C.black, 8); cyl(b, [w - .060, 1.05, z + q * .045], [w - .175, 1.05, z + q * .045], .009, C.black, 8);
        cyl(b, [w / 2, PEEP, z], [w / 2, PEEP, z + q * .003], .0145, '#d2d2cf', 24); cyl(b, [w / 2, PEEP, z + q * .003], [w / 2, PEEP, z + q * .009], .0105, '#d2d2cf', 24); ball(b, w / 2, PEEP, z + q * .008, .0075, .0075, .0025, '#0b0d10'); b.box(w - .085, 1.36, e[0], w - .045, 1.42, e[1], C.chrome); }
    } else {
      b.box(0, 0, za, w, h, zb, col);
      if (o.style === 'arch') for (const [z, q] of sideZ) { const e = .105;
        const up = arch(e, w - e, .80, h - .125, .075), dn = rect(e, w - e, .125, .675); for (const p of [PROF, PROF2]) { moulding(b, up, p, z, q, col); moulding(b, dn, p, z, q, col); } }
      const kc = o.style === 'arch' || o.id === 'dVlad' ? C.chrome : C.brass; for (const [z, q] of sideZ) knob(b, w - .062, .98, z, q, kc);
      if (o.id === 'dDenis') { const [z, q] = zs > 0 ? sideZ[0] : sideZ[1], e = [z, z + q * .012].sort((p, r) => p - r); b.box(w - .11, 1.17, e[0], w - .03, 1.20, e[1], C.black); } // шпингалет (IMG_7136)
    }
    if (!isB) for (const y of [.25, h - .27]) cyl(b, [0, y - .045, zs > 0 ? .004 : -.004], [0, y + .045, zs > 0 ? .004 : -.004], .006, o.style === 'entry' ? C.black : C.chrome, 8);
    const g = new THREE.Group(); g.name = o.id; g.position.set(x ? hc : hu, YF + o.v[0] + (isB ? .034 : .004), x ? hu : hc); g.add(b.mesh(o.style === 'entry' ? leatherMat : M.gloss));
    if (glass) g.add(glass.mesh(M.glass, false, false)); scene.add(g);
    const c0 = isB ? FR : a, box = { y0: YF, y1: YF + o.v[1], off: !!o.open }; Object.assign(box, x ? { x0: c0[0], x1: c0[1], z0: o.u[0], z1: o.u[1] } : { z0: c0[0], z1: c0[1], x0: o.u[0], x1: o.u[1] });
    if (!x && c0[1] - c0[0] > .2) { box.z0 = s > 0 ? c0[1] - .06 : c0[0]; box.z1 = box.z0 + .06; } if (x && c0[1] - c0[0] > .2) { box.x0 = s > 0 ? c0[1] - .06 : c0[0]; box.x1 = box.x0 + .06; }
    colliders.push(box);
    const D = { g, box, k: o.open ? 1 : 0, to: o.open ? 1 : 0, wait: false, set(k) { const e = k * k * (3 - 2 * k); g.rotation.y = f0 + sg * o.angle * Math.PI / 180 * e; } }; D.set(D.k); doors.push(D);
    if (o.style === 'entry') { const f = sideZ.map(([z, q]) => V(w / 2, PEEP, z + q * .009)); D.peep = zs > 0 ? { out: f[0], in: f[1] } : { out: f[1], in: f[0] }; } // линзы глазка в координатах полотна D.g: снаружи и в прихожей
    interactables.push({ pos: V(x ? (box.x0 + box.x1) / 2 : (o.u[0] + o.u[1]) / 2, YF + 1.1, x ? (o.u[0] + o.u[1]) / 2 : (box.z0 + box.z1) / 2), r: 1.5, label: () => `${D.to ? 'Close' : 'Open'} ${live.name}`, act: () => { D.to = D.to ? 0 : 1; D.box.off = true; D.wait = true; } });
  }
  const inside = (b, p) => p.x > b.x0 - .35 && p.x < b.x1 + .35 && p.z > b.z0 - .35 && p.z < b.z1 + .35 && Math.abs(p.y - (b.y0 + b.y1) / 2) < 1.4;
  updaters.push(dt => { for (const D of doors) {
    if (D.k !== D.to) { D.k = D.to > D.k ? Math.min(D.to, D.k + dt / .85) : Math.max(D.to, D.k - dt / .85); D.set(D.k); ctx.setDoor?.(D.g.name, D.k); ctx.shadowsDirty(); }
    else if (D.wait && (D.to || !inside(D.box, ctx.camera.position))) { D.box.off = !!D.to; D.wait = false; } // не запираем человека внутри створа
  } });
  ctx.doors = Object.fromEntries(doors.map(D => [D.g.name, D]));

  // ---------- столкновения и пол ----------
  const W2 = [...WALLS, { axis: 'z', a: [0, .51], u: [1.10, 10.18] }, { axis: 'z', a: [12.11, 12.62], u: [7.12, 10.18] }, { axis: 'x', a: [1.10, 1.48], u: [0, 6.99] }];
  for (const w of W2) { let u = w.u[0];
    const cut = OPS.filter(o => !o.join && o.v[0] < .1 && o.axis === w.axis && o.a[0] >= w.a[0] - .001 && o.a[1] <= w.a[1] + .001 && o.u[0] >= w.u[0] - .001 && o.u[1] <= w.u[1] + .001).sort((p, q) => p.u[0] - q.u[0]);
    const add = (p, q, y0 = 0) => { if (q - p > .005) colliders.push({ y0: YF + y0, y1: YF + 2.7, ...(w.axis === 'x' ? { x0: w.a[0], x1: w.a[1], z0: p, z1: q } : { z0: w.a[0], z1: w.a[1], x0: p, x1: q }) }); };
    for (const o of cut) { add(u, o.u[0]); if (o.v[1] < 2.6) add(o.u[0], o.u[1], o.v[1]); u = o.u[1]; } add(u, w.u[1]); }
  const eb = op('dBalcony');
  surfaces.push({ x0: 1.10, x1: 9.80, z0: .51, z1: 6.99, y: YF }, { x0: 7.12, x1: 9.80, z0: 6.99, z1: 12.11, y: YF }, { x0: eb.u[0], x1: eb.u[1], z0: 0, z1: .51, y: YF + eb.v[0] });

  for (const k in B) if (B[k].i.length) { const cast = k !== 'glass' && k !== 'screen', m = B[k].mesh(M[k], cast, k !== 'glass'); m.name = 'shell:' + k; scene.add(m); B[k].free(); }
}
