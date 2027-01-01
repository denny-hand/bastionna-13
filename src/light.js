// СВЕТ: солнце, небо, тени, лампы, пресеты. Расчёт света в комнатах лежит в indoor() из materials.js,
// здесь считаются только его униформы.
//
// Своя лампа (настольная, торшер, телевизор, свеча), из любого модуля, в том числе загруженного раньше:
//   const L = { pos: [x, y, z], color: '#ffc27a', power: 0.8, room: 'common', on: false };  // y мировой: YF + высота
//   (ctx.lightQueue ??= []).push(L);
//   L.set({ on, color, power, pos })   // появляется после загрузки light.js; до неё меняй поля L напрямую
// То же самое: const L = ctx.addLight({...}). pos можно Vector3. room: id из plan.js ('stair' и 'balcony' тоже годятся).
// Необязательно: size (смягчение, 0.25), half (полудлина по x), fill (доля отражённого света, 1). power: люстра общей 2.2, настольная 0.8, свеча 0.15.
//
// ctx.setDoor(id, 0..1): дверь открыта/закрыта, свет через неё проходит или нет (id из OPENINGS).
// ctx.presets, ctx.applyPreset(id, секунд = 2.5). Состояние: ctx.state + поля clouds 0..1 (облачность), haze 0..1 (дымка).
//
// Тени рассеянного света: при первом кадре предметы переводятся в сетку 8 см, видеокарта один раз считает видимость окон,
// отражённый свет и затенение (makeBaker). Мебель переставили: ctx.rebakeLight(). Готовность: ctx.lightBaked.
// Кадр: ctx.renderFrame() (makePost). low: прямой рендер; medium и high: затенение, дымка с лучами, свечение.
import * as THREE from 'three';
import { ROOMS, LAMPS, YF, BLD, TOP, STAIR, BALCONY, SILL, HEAD, H, ceilH, floorY, FLOORS } from './plan.js';
import { litRooms, roomIndex, windowsLit, PORTALS, PARTS, LEAN, setLite, STAIR_LAMP, MAX_L, U, GRID, GUV, CEIL, updateSee } from './materials.js';

const C = c => new THREE.Color(c), { clamp, lerp, smoothstep: sst, degToRad: rad } = THREE.MathUtils;

// ---------- время суток: опорные часы, между ними плавная интерполяция ----------
// win/e: цвет и яркость неба в окне; hemi: рассеянный свет снаружи; inn/out: экспозиция внутри и снаружи
const KEYS = [
  { h: 0,    sun: '#9db4e6', i: .45, zen: '#060a1a', hor: '#18213c', win: '#6d82b8', e: .42, hemi: .34, inn: 1.55, out: 1.5 },
  { h: 3.6,  sun: '#9db4e6', i: .45, zen: '#070c1e', hor: '#1c2542', win: '#6d82b8', e: .42, hemi: .34, inn: 1.55, out: 1.5 },
  { h: 4.6,  sun: '#ff9a68', i: 0,   zen: '#24386a', hor: '#a07c86', win: '#8290b8', e: .7,  hemi: .8,  inn: 1.45, out: 1.25 },
  { h: 5.7,  sun: '#ffb27a', i: 1.6, zen: '#4c78b4', hor: '#f3c6a0', win: '#e2cfc8', e: 2.1, hemi: 1.2, inn: 1.5, out: 1.0 },
  { h: 8,    sun: '#ffe2b2', i: 4.4, zen: '#3f82cc', hor: '#cfe0e6', win: '#f0ebde', e: 3.6, hemi: 1.6, inn: 1.42, out: .84 },
  { h: 13,   sun: '#fff1d8', i: 4.8, zen: '#3277c8', hor: '#c2d9e6', win: '#eef0ea', e: 4.0, hemi: 1.8, inn: 1.38, out: .78 },
  { h: 17,   sun: '#ffd294', i: 6.0, zen: '#3a7cc6', hor: '#d9d8c8', win: '#fce6c2', e: 3.6, hemi: 1.6, inn: 1.42, out: .82 },
  { h: 19.3, sun: '#ffae62', i: 5.2, zen: '#456ca8', hor: '#f6bf82', win: '#f3d3ac', e: 2.6, hemi: 1.25, inn: 1.5, out: .95 },
  { h: 20.4, sun: '#ff9458', i: 1.8, zen: '#334f8a', hor: '#ea9c74', win: '#cdb3b4', e: 1.35, hemi: .9,  inn: 1.55, out: 1.15 },
  { h: 21.2, sun: '#ff9458', i: 0,   zen: '#1a2a58', hor: '#85607a', win: '#8288b4', e: .65,  hemi: .6,  inn: 1.48, out: 1.35 },
  { h: 22.4, sun: '#9db4e6', i: .45, zen: '#080e22', hor: '#1e2846', win: '#6d82b8', e: .44, hemi: .36, inn: 1.55, out: 1.5 },
  { h: 24,   sun: '#9db4e6', i: .45, zen: '#060a1a', hor: '#18213c', win: '#6d82b8', e: .42, hemi: .34, inn: 1.55, out: 1.5 },
].map(k => ({ ...k, sun: C(k.sun), zen: C(k.zen), hor: C(k.hor), win: C(k.win) }));
const K = { sun: C(), zen: C(), hor: C(), win: C() };
function sample(h) {
  let n = 0; while (n < KEYS.length - 2 && h >= KEYS[n + 1].h) n++;
  const a = KEYS[n], b = KEYS[n + 1], t = clamp((h - a.h) / (b.h - a.h), 0, 1), s = t * .5 + sst(t, 0, 1) * .5;
  for (const f of ['i', 'e', 'hemi', 'inn', 'out']) K[f] = lerp(a[f], b[f], s);
  for (const f of ['sun', 'zen', 'hor', 'win']) K[f].lerpColors(a[f], b[f], s);
}
// Азимут от z+ через x- к z-: утром светит в комнату Дениса, после полудня в общую, кухню и к Владосу.
// Это УСЛОВНОЕ солнце: им освещена квартира (лучи в общей в 17:00). На улице светит настоящее, см. realSun.
const AZ = [[4, 0], [5, 8], [8, 38], [11, 92], [13, 138], [15, 176], [17, 199], [19.3, 208], [21, 222], [23, 236]];
const EL = [[4, -9], [5, 0], [6.5, 8], [8, 17], [11, 41], [13, 51], [15, 38], [17, 23], [18.7, 12], [19.2, 8.5], [21, 0], [22, -8], [23, -16]];
function curve(T, h) { // кубическая кривая через точки таблицы: без изломов скорости
  let i = 0; while (i < T.length - 2 && h > T[i + 1][0]) i++;
  const m = k => { const a = T[Math.max(k - 1, 0)], b = T[Math.min(k + 1, T.length - 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  const d = T[i + 1][0] - T[i][0], t = clamp((h - T[i][0]) / d, 0, 1), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * T[i][1] + (t3 - 2 * t2 + t) * d * m(i) + (3 * t2 - 2 * t3) * T[i + 1][1] + (t3 - t2) * d * m(i + 1);
}
function sunDir(h, out) {
  const az = rad(curve(AZ, h)), el = rad(curve(EL, h));
  return out.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}
// Настоящее летнее солнце Киева: широта 50.43, полдень около 13:00. Ось x смотрит на 139° от севера, фасад z+ (улица) на 229°.
function realSun(h, out) {
  const H = rad((h - 13) * 15), la = rad(50.43), de = rad(21.5), up = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H);
  const north = Math.cos(la) * Math.sin(de) - Math.sin(la) * Math.cos(de) * Math.cos(H), east = -Math.cos(de) * Math.sin(H), a = rad(139);
  return out.set(north * Math.cos(a) + east * Math.sin(a), up, -north * Math.sin(a) + east * Math.cos(a));
}
const MOON = new THREE.Vector3(.38, .62, -.68).normalize();

export const presets = [
  { id: 'day', name: 'Тёплый день', state: { hour: 17, warmth: .55, brightness: 1, clouds: .25, lamps: {}, magenta: false, garland: false } },
  { id: 'morning', name: 'Утро', state: { hour: 7.8, warmth: .5, brightness: 1.05, clouds: .2, lamps: {}, magenta: false, garland: false } },
  { id: 'golden', name: 'Золотой час', state: { hour: 18.7, warmth: .72, brightness: 1.05, clouds: .35, lamps: {}, magenta: false, garland: false } },
  { id: 'pink', name: 'Розовый вечер', state: { hour: 22, warmth: .5, brightness: 1.05, clouds: .2, lamps: { kitchen: true }, magenta: true, garland: true } },
  { id: 'kitchen', name: 'Ночь на кухне', state: { hour: 23.4, warmth: .55, brightness: 1, clouds: .15, lamps: { kitchen: true }, magenta: false, garland: false } },
  { id: 'overcast', name: 'Пасмурно', state: { hour: 14, warmth: .5, brightness: 1.05, clouds: 1, lamps: {}, magenta: false, garland: false } },
];

// ---------- небо ----------
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { uZen: { value: C() }, uHor: { value: C() }, uSunC: { value: C() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: MOON },
    uNight: { value: 0 }, uCloud: { value: .25 }, uDisc: { value: 1 }, uT: { value: 0 }, uFresh: { value: 0 }, uBoost: { value: 1 } },
  vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position=p.xyww; gl_Position.z*=.999999; }`,
  fragmentShader: `varying vec3 vD; uniform vec3 uZen,uHor,uSunC,uSun,uMoon; uniform float uNight,uCloud,uDisc,uT,uFresh,uBoost;
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
  void main(){ vec3 d=normalize(vD); float y=max(d.y,0.), sd=dot(d,uSun);
    vec3 c=mix(uHor,uZen,1.-pow(1.-y,4.5));
    float clear=1.-smoothstep(.5,1.,uCloud), fr=uFresh*clear*(1.-uNight);
    { vec3 pale=mix(uZen,vec3(dot(uZen,vec3(.2,.6,.2))),.45)*2.3; vec3 k=mix(uHor*1.05,pale,smoothstep(.0,.26,y)); k=mix(k,uZen*1.55,smoothstep(.12,.85,y)); c=mix(c,k,fr); }
    c+=uSunC*uDisc*clear*(.32*pow(max(sd,0.),6.)*(1.-y)+.35*pow(max(sd,0.),60.));
    if(uNight>.01&&d.y>0.){ vec3 a=abs(d); vec2 q=(a.y>.55?d.xz/a.y:vec2(atan(d.x,d.z)*1.7,d.y*1.6+7.))*70.; vec2 id=floor(q),f=fract(q)-.5; float r=h21(id);
      vec2 o=vec2(h21(id+7.),h21(id+13.))-.5; float s=step(.955,r)*smoothstep(.11,.0,length(f-o*.7))*(.35+.65*h21(id+3.));
      c+=vec3(.85,.9,1.)*s*uNight*smoothstep(.02,.3,d.y)*clear*.9;
      float md=dot(d,uMoon); vec3 mx=normalize(cross(uMoon,vec3(0,1,0))); vec2 mp=vec2(dot(d,mx),dot(d,cross(mx,uMoon)));
      c+=vec3(.95,.95,.88)*uNight*(smoothstep(.99975,.99983,md)*(.75+.35*fbm(mp*160.))+.10*pow(max(md,0.),300.)); }
    if(d.y>.01){ vec2 p=d.xz/(d.y+.16)*1.15+uT; float n=fbm(p*1.3+fbm(p*.9)*.6);
      float lo=mix(.66,.18,uCloud), m=smoothstep(lo,lo+.30,n)*smoothstep(.01,.22,d.y);
      float shade=smoothstep(lo,lo+.55,fbm(p*1.3+uSun.xz*.12+.05));
      vec3 lit=mix(uHor*1.05+uSunC*uDisc*.28*clear,uHor*mix(.85,.62,uCloud)+uZen*.15,shade);
      lit=mix(lit,vec3(dot(lit,vec3(.3,.5,.2)))*vec3(1.22,1.14,1.05),fr*.7); c=mix(c,lit,m*mix(.75,.95,uCloud)); }
    c=mix(c,uHor,1.-smoothstep(-.02,.06,d.y));
    float disc=smoothstep(.99990,.99996,sd)*step(0.,d.y+.02); c+=uSunC*uDisc*clear*disc*14.;
    c*=1.-.30*smoothstep(.4,1.,uCloud)*(1.-uNight); gl_FragColor=vec4(c*uBoost,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});

// ---------- тональная кривая: одна и та же для постобработки и для прямого рисования (low) ----------
const TONE = `vec3 toneCurve(vec3 x){ x=max(x,0.); float l=dot(x,vec3(.25,.65,.10)); vec3 a=x*(1.+x/24.)/(1.+x); float t=l*(1.+l/24.)/(1.+l);
  vec3 c=mix(a,x*(t/max(l,1e-4)),.35); c=sqrt(clamp(c,0.,1.)); float m=max(dot(c,vec3(.25,.65,.10)),1e-4);
  c=mix(c,mix(c*c*(3.-2.*c),c*m*(3.-2.*m),.6),mix(.55,.25,smoothstep(.70,.95,m))); c=min(c,1.); return c*c; }`; // света сходятся к белому плавно и без добавки контраста: рельеф светлых стен виден, чисто белое только у солнца; // контраст в зрительной шкале и больше по яркости, чем по каналам: в линейной он темнил и краснил всё, что темнее #bc

// ---------- сетка света: предметы -> воксели -> лучи на видеокарте (один раз, порциями по кадрам) ----------
function makeBaker(ctx, lights) {
  const { renderer, scene } = ctx, [nx, ny, nz] = GRID.n, c = GRID.c, [ox, oy, oz] = GRID.o, NW = windowsLit.length;
  const rt = () => { const t = new THREE.WebGL3DRenderTarget(nx, nz, ny, { depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; return t; };
  const occ = new Uint8Array(nx * ny * nz * 2); // r: предметы, g: стены
  let jobs = null, quad, cam, mats, T;
  let gen = null, till = 0;
  function* voxelize() {
    const acc = new Float32Array(nx * ny * nz * 2), skip = new Set(), hi = [ox + nx * c, oy + ny * c, oz + nz * c], box = new THREE.Box3(new THREE.Vector3(ox, oy, oz), new THREE.Vector3(...hi)), bb = new THREE.Box3();
    if (ctx.doors) for (const [id, D] of Object.entries(ctx.doors)) if (id !== 'dBalcony') D.g?.traverse(o => skip.add(o)); // двери ходят: их свет считает uDoor
    scene.updateMatrixWorld(); const list = [];
    scene.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh && (o.castShadow || o.userData.cast) && !skip.has(o) && !o.material.transparent) list.push(o); });
    for (const o of list) { if (performance.now() > till) yield;
      const g = o.geometry, P = g.attributes.position, I = g.index, e = o.matrixWorld.elements; if (!P) continue;
      if (!g.boundingBox) g.computeBoundingBox(); if (!bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(box)) continue;
      const W = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      const n = I ? I.count : P.count, wall = /^shell:/.test(o.name) ? 1 : 0;
      for (let i = 0; i < n; i += 3) { if (i % 1536 === 0 && performance.now() > till) yield; const a = 3 * (I ? I.getX(i) : i), b = 3 * (I ? I.getX(i + 1) : i + 1), d = 3 * (I ? I.getX(i + 2) : i + 2);
        const x = W[a], y = W[a + 1], z = W[a + 2], ux = W[b] - x, uy = W[b + 1] - y, uz = W[b + 2] - z, vx = W[d] - x, vy = W[d + 1] - y, vz = W[d + 2] - z;
        if (Math.min(x, x + ux, x + vx) > hi[0] || Math.max(x, x + ux, x + vx) < ox || Math.min(y, y + uy, y + vy) > hi[1] || Math.max(y, y + uy, y + vy) < oy || Math.min(z, z + uz, z + vz) > hi[2] || Math.max(z, z + uz, z + vz) < oz) continue;
        const A = .5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), m = Math.min(Math.ceil(A / .0013), 80000), w = A / m;
        for (let k = 0; k < m; k++) { let r = (.5 + k * .7548776662) % 1, s = (.5 + k * .5698402910) % 1; if (m === 1) r = s = 1 / 3; else if (r + s > 1) { r = 1 - r; s = 1 - s; }
          const X = Math.floor((x + ux * r + vx * s - ox) / c), Y = Math.floor((y + uy * r + vy * s - oy) / c), Z = Math.floor((z + uz * r + vz * s - oz) / c);
          if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz) acc[2 * (X + nx * (Z + nz * Y)) + wall] += w; } } }
    yield;
    for (let i = 0; i < acc.length; i++) occ[i] = Math.min(255, acc[i] / (c * c) * .8 * 255);
  }
  const wp = U.uWinP.value, wa = U.uWinA.value;
  // какие окна вообще могут осветить помещение: своё и соседние через один-два проёма
  const can = litRooms.map((r, i) => { const v = [0, 0, 0, 0]; const i0 = roomIndex(r.id);
    windowsLit.forEach((w, k) => { let set = new Set([roomIndex(w.win)]); for (let q = 0; q < 2; q++) for (const p of PORTALS) if (p.id !== 'wCommon') { if (set.has(p.a)) set.add(p.b); else if (set.has(p.b)) set.add(p.a); } if (set.has(i0)) v[k] = 1; }); return new THREE.Vector4(...v); });
  const HEADG = q => `precision highp sampler3D; varying vec2 vUv; uniform float uY; const float FLO=${(YF + .03).toFixed(3)}; uniform sampler3D uOcc,uA,uB; uniform vec4 uBox[${litRooms.length}]; uniform vec4 uCan[${litRooms.length}];
    uniform vec3 uWinP[${NW}]; uniform float uWinA[${NW}]; ${GUV} ${CEIL}
    vec2 occ(vec3 p){ return texture(uOcc,guv(p)).rg; }
    // wall=0: луч не покидает коробку комнаты, стены не нужны; wall=1: идёт в соседнюю комнату через проём
    float march(vec3 p, vec3 q, float skip, float wall){ vec3 d=q-p; float l=length(d), t=.04, T=1.; d/=max(l,1e-4); for(int i=0;i<130;i++){ t+=.075; if(t>l-skip) break; vec2 o=occ(p+d*t); T*=1.-min(o.r+o.g*wall,1.); if(T<.02) return 0.; } return T; }
    vec3 inBox(vec3 p, int r){ return clamp(p,vec3(uBox[r].x+.03,FLO,uBox[r].y+.03),vec3(uBox[r].z-.03,FLO-.07+ceilAt(p.z),uBox[r].w-.03)); }
    float same(vec3 q, int r){ return q.x>uBox[r].x&&q.x<uBox[r].z&&q.z>uBox[r].y&&q.z<uBox[r].w?0.:1.; }
    int room(vec3 p){ int b=0; float m=1e9; for(int i=0;i<${litRooms.length};i++){ float d=length(max(max(uBox[i].xy-p.xz,p.xz-uBox[i].zw),0.)); if(d<m-1e-4){ m=d; b=i; } } return b; }
    vec3 fib(int i, float n){ float k=float(i)+.5, z=1.-2.*k/n, f=k*2.399963; return vec3(cos(f)*sqrt(1.-z*z),z,sin(f)*sqrt(1.-z*z)); }
    vec3 cell(){ return vec3(${ox.toFixed(3)},${oy.toFixed(3)},${oz.toFixed(3)})+vec3(vUv.x*${(nx * c).toFixed(3)},(uY+.5)*${c.toFixed(3)},vUv.y*${(nz * c).toFixed(3)}); }`;
  const WU = windowsLit.map(w => `vec2(${((w.u[1] - w.u[0]) / 2 - .06).toFixed(3)},${((w.v[1] - w.v[0]) / 2 - .06).toFixed(3)})`);
  const src = q => ({
    a: `void main(){ vec3 p=cell(); int r=room(p); vec4 k=uCan[r], o=vec4(0.); p=inBox(p,r); ${[...Array(NW).keys()].map(i => `
      if(k[${i}]>0.){ float s=0., wl=same(vec3(uWinP[${i}].x,0.,${wa[i] > 0 ? '.55' : '12.07'}),r); for(int a=0;a<${q.wx};a++) for(int b=0;b<${q.wy};b++){ vec2 f=(vec2(a,b)+.5+vec2(b&1,a&1)*.3-.15)/vec2(${q.wx},${q.wy})*2.-1.; s+=march(p,uWinP[${i}]+vec3(f*${WU[i]},${wa[i] > 0 ? '.05' : '-.05'}),.07,wl); } o[${i}]=s/${(q.wx * q.wy).toFixed(1)}; }`).join('')} gl_FragColor=o; }`,
    b: `uniform float uIt; vec4 form(vec3 p){ vec4 r; ${[...Array(NW).keys()].map(i => `{ vec3 v=uWinP[${i}]-p; float A=${Math.abs(wa[i]).toFixed(3)},d=dot(v,v); r[${i}]=A*clamp(-v.z/sqrt(d)*${wa[i] > 0 ? '1.1' : '-1.1'}+.06,0.,1.)/(3.14*d+A); }`).join('')} return r; }
      void main(){ vec3 p=cell(); int r=room(p); vec4 o=vec4(0.); if(dot(uCan[r],vec4(1.))>0.){ p=inBox(p,r); vec3 lo=vec3(uBox[r].x,FLO-.03,uBox[r].y), hi=vec3(uBox[r].z,FLO-.03+ceilAt(p.z),uBox[r].w);
        for(int i=0;i<${q.n};i++){ vec3 d=fib(i,${q.n.toFixed(1)}), m=max((lo-p)/d,(hi-p)/d); float te=min(m.x,min(m.y,m.z)), t=.04, T=1.; vec3 h=p+d*max(te-.06,0.), x=p;
          for(int s=0;s<90;s++){ t+=.075; if(t>te) break; T*=1.-occ(p+d*t).r; if(T<.5){ h=x; break; } x=p+d*t; }
          vec3 g=guv(h); vec4 b=texture(uB,g); o+=(texture(uA,g)*form(h)*.62+b*b*.5*uIt)*.62; } } gl_FragColor=sqrt(clamp(o/${q.n.toFixed(1)}*2.,0.,1.)); }`,
    // сглаживание по открытым соседям: убирает полосы от шага сетки
    d: `void main(){ vec3 p=cell(); int r=room(p); vec4 s=vec4(0.); float w=0.; for(int x=-RX;x<=RX;x++) for(int y=-RX;y<=RX;y++) for(int z=-RX;z<=RX;z++){ vec3 q=p+vec3(x,y,z)*${c.toFixed(3)}; if(room(q)!=r) continue; float k=(1.-occ(q).r*.9)*exp(-float(x*x+y*y+z*z)*.35); s+=texture(uA,guv(q))*k; w+=k; } gl_FragColor=w>0.?s/w:texture(uA,guv(p)); }`.replace(/RX/g, '2'),
    c: `uniform vec4 uCeil[${litRooms.length}], uExtra[${litRooms.length}]; uniform vec4 uMag;
      float near(vec3 p, vec3 q, float r, float skip, int b){ float s=0., wl=same(q,b); for(int i=0;i<12;i++) s+=march(p,q+fib(i,12.)*r,skip,wl); return s/12.; }
      void main(){ vec3 p=cell(); int r=room(p); p=inBox(p,r); float s=0.; for(int i=0;i<40;i++) s+=march(p,p+fib(i,40.)*.9,0.,0.);
        vec4 o=vec4(s/40.,1.,1.,1.); if(uCeil[r].w>0.) o.g=near(p,uCeil[r].xyz,.14,.34,r); if(r==${roomIndex('common')}) o.b=near(p,uMag.xyz,.16,.18,r); if(uExtra[r].w>0.) o.a=near(p,uExtra[r].xyz,.07,.20,r); gl_FragColor=o; }` });
  // Программы собираются заранее, пока открыта обложка, и живут до смены настроек: повторное запекание их не пересобирает
  let kit = null;
  function prep(quality) {
    const q = { low: { wx: 3, wy: 2, n: 16, it: 1 }, medium: { wx: 5, wy: 3, n: 40, it: 2 }, high: { wx: 6, wy: 4, n: 48, it: 2 } }[quality] || { wx: 5, wy: 3, n: 28, it: 2 }, id = [q.wx, q.wy, q.n].join();
    if (kit?.id === id) return kit; if (kit) for (const k in kit.mats) kit.mats[k].dispose();
    const uni = { uY: { value: 0 }, uOcc: { value: null }, uA: { value: null }, uB: { value: null }, uIt: { value: 0 }, uBox: U.uBox, uCan: { value: can }, uWinP: U.uWinP, uWinA: U.uWinA, uCeil: { value: litRooms.map(() => new THREE.Vector4()) }, uExtra: { value: litRooms.map(() => new THREE.Vector4()) }, uMag: { value: new THREE.Vector4() } }, S = src(q), mats = {};
    for (const k in S) mats[k] = new THREE.ShaderMaterial({ uniforms: uni, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: HEADG(q) + S[k] });
    quad ??= new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mats.a); quad.frustumCulled = false; cam ??= new THREE.Camera();
    const me = kit = { id, q, uni, mats, ok: false }, tiny = new THREE.WebGL3DRenderTarget(2, 2, 1, { depthBuffer: false }), t0 = performance.now();
    const each = f => { const was = renderer.getRenderTarget(), need = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; try { renderer.setRenderTarget(tiny, 0); for (const k in mats) { quad.material = mats[k]; f(); } } finally { renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = need; } };
    each(() => renderer.compile(quad, cam));
    const wait = () => { if (kit !== me) return tiny.dispose(); const late = performance.now() - t0 > 20000;
      if (!late && Object.values(mats).some(m => renderer.properties.get(m).currentProgram?.isReady() === false)) return setTimeout(wait, 30);
      each(() => renderer.render(quad, cam)); tiny.dispose(); me.ok = true; }; // первый проход вхолостую: видеокарта готовит конвейер
    setTimeout(wait, 0); return kit;
  }
  function start(quality) {
    prep(quality); dispose(); jobs = null; gen = voxelize(); ctx.lightBaked = false; startQ = quality; }
  let startQ = '';
  function setup(quality) {
    const { q, uni } = prep(quality); mats = kit.mats;
    const o3 = new THREE.Data3DTexture(occ, nx, nz, ny); o3.format = THREE.RGFormat; o3.minFilter = o3.magFilter = THREE.NearestFilter; o3.unpackAlignment = 1; o3.needsUpdate = true;
    const ceil = litRooms.map(() => new THREE.Vector4()), extra = litRooms.map(() => new THREE.Vector4()); let mag = new THREE.Vector4();
    lights.forEach((l, i) => { const v = new THREE.Vector4(l.pos.x, l.pos.y, l.pos.z, 1); l.ch = 0; if (l.kind === 'ceil') { ceil[l.room].copy(v); for (const q of PARTS) if (q.main === l.room) ceil[q.i].copy(v); l.ch = 1; } else if (l.kind === 'mag') { mag = v; l.ch = 2; } else if (l.kind !== 'gar' && !extra[l.room].w) { extra[l.room].copy(v); l.ch = 3; } });
    uni.uOcc.value = o3; uni.uB.value = null; uni.uCeil.value = ceil; uni.uExtra.value = extra; uni.uMag.value = mag;
    T = { o3, a: rt(), b0: rt(), b1: rt(), c: rt(), d: rt(), e: rt(), f: rt(), uni };
    jobs = []; for (let y = 0; y < ny; y++) jobs.push([mats.a, T.a, y]); for (let y = 0; y < ny; y++) jobs.push([mats.c, T.c, y]);
    for (let it = 0; it < q.it; it++) for (let y = 0; y < ny; y++) jobs.push([mats.b, it % 2 ? T.b1 : T.b0, y, it]); T.last = (q.it - 1) % 2 ? T.b1 : T.b0; for (const [f, t] of [[T.last, T.d], [T.c, T.e], [T.a, T.f]]) for (let y = 0; y < ny; y++) jobs.push([mats.d, t, y, , f]); ctx.lightBaked = false;
  }
  function run(n) { // n слоёв за вызов
    if (gen) { till = performance.now() + 5; if (!gen.next().done || !kit.ok) return true; gen = null; setup(startQ); return true; }
    if (!jobs) return false; const was = renderer.getRenderTarget(), need = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    while (n > 0 && jobs.length) { const [m, t, y, it, from] = jobs.shift(); n -= m === mats.d ? .2 : 1; quad.material = m; T.uni.uY.value = y; T.uni.uA.value = from ? from.texture : m === mats.b ? T.a.texture : null; if (it !== undefined) { T.uni.uIt.value = it ? 1 : 0; T.uni.uB.value = it % 2 ? T.b0.texture : it ? T.b1.texture : null; }
      renderer.setRenderTarget(t, y); renderer.render(quad, cam); }
    renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = need;
    if (jobs.length) return true;
    jobs = null; U.uVA.value = T.f.texture; U.uVB.value = T.d.texture; U.uVC.value = T.e.texture; lights.forEach(l => l.slot = l.ch); ctx.lightBaked = true;
    T.uni.uOcc.value = T.uni.uA.value = T.uni.uB.value = null; T.o3.dispose(); return false; }
  let old = null; function dispose() { if (old) for (const k of ['a', 'b0', 'b1', 'c', 'd', 'e', 'f']) old[k].dispose(); old = T; }
  return { start, run, prep };
}

// ---------- кадр: HDR со сглаживанием, затенение и дымка в уменьшенном размере, свечение, тональная кривая ----------
function makePost(ctx, P) {
  const { renderer, scene, camera } = ctx, cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const NW = windowsLit.length, VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const mk = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const DEP = `uniform highp sampler2D tDepth; uniform mat4 uPI; uniform vec2 uTx; varying vec2 vUv;
    vec3 vp(vec2 u){ u=(floor(u/uTx+.25)+.5)*uTx; float d=texture2D(tDepth,u).x; vec4 c=uPI*vec4(vec3(u,d)*2.-1.,1.); return c.xyz/c.w; }
    float lz(vec2 u){ float d=texture2D(tDepth,u).x; vec4 c=uPI*vec4(vec3(vUv,d)*2.-1.,1.); return -c.z/c.w; }`;
  const D = { tDepth: { value: null }, uPI: { value: camera.projectionMatrixInverse }, uTx: { value: new THREE.Vector2() } };
  const B = [1.45, YF, -1.02, 9.82, YF + H + .02, 12.3];
  const air = mk({ ...D, uCW: { value: camera.matrixWorld }, uPM: { value: camera.projectionMatrix }, tSh: { value: null }, uSM: { value: new THREE.Matrix4() }, uIn: { value: 0 }, uDens: { value: .1 }, uSunC: { value: C() }, uSunD: U.uSunD,
    uVA: U.uVA, uWinP: U.uWinP, uWinA: U.uWinA, uWinL: U.uWinL, uReach: U.uReach, uBox: U.uBox, uLP: U.uLP, uLC: U.uLC, uLR: U.uLR, uLN: U.uLN }, `#include <common>
    #include <packing>
    precision highp sampler3D; ${DEP} uniform mat4 uCW,uPM,uSM; uniform sampler2D tSh; uniform float uIn,uDens; uniform vec3 uSunC,uSunD; uniform sampler3D uVA;
    uniform vec3 uWinP[${NW}], uWinL[${NW}]; uniform float uWinA[${NW}]; uniform vec4 uBox[${litRooms.length}], uLP[${MAX_L}], uLC[${MAX_L}]; uniform int uLR[${MAX_L}], uLN; ${GUV}
    vec2 clipB(vec3 o, vec3 d, vec3 a, vec3 b){ vec3 i=1./d, x=(a-o)*i, y=(b-o)*i, n=min(x,y), f=max(x,y); return vec2(max(max(n.x,n.y),max(n.z,0.)),min(min(f.x,f.y),f.z)); }
    void main(){ float raw=texture2D(tDepth,vUv).x; vec3 p=vp(vUv); float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float ao=1.;
      if(raw<1.&&p.z>-30.){ vec3 r1=vp(vUv+vec2(uTx.x,0.))-p, r2=p-vp(vUv-vec2(uTx.x,0.)), u1=vp(vUv+vec2(0.,uTx.y))-p, u2=p-vp(vUv-vec2(0.,uTx.y));
        vec3 n=normalize(cross(abs(r1.z)<abs(r2.z)?r1:r2,abs(u1.z)<abs(u2.z)?u1:u2)); float R=mix(.28,.8,uIn<.5?1.:0.), rs=min(R*uPM[1][1]*.5/-p.z,.25), s=0.; float asp=uPM[1][1]/uPM[0][0];
        for(int i=0;i<AOS;i++){ float k=(float(i)+ign)/float(AOS), a=float(i)*2.4+ign*6.2832; vec3 v=vp(vUv+vec2(cos(a)/asp,sin(a))*k*rs)-p; float vv=dot(v,v); s+=max(dot(v,n)-.004+p.z*.002,0.)/(vv+.0025)*pow(max(1.-vv/(R*R),0.),2.); }
        ao=max(0.,1.-s*R*1.5/float(AOS)); }
      vec3 acc=vec3(0.); vec3 o=uCW[3].xyz, dir=normalize(mat3(uCW)*p); float dist=raw<1.?length(p):1e3;
      if(uIn>.5&&uDens>0.){ vec2 c=clipB(o,dir,vec3(${B.slice(0, 3).map(v => v.toFixed(2))}),vec3(${B.slice(3).map(v => v.toFixed(2))})); c.y=min(c.y,dist); 
        if(c.y>c.x&&uSunC.r>.02){ float dt=(c.y-c.x)/float(STEPS), g=.5, mu=dot(dir,uSunD), ph=.55+.20*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
          for(int i=0;i<STEPS;i++){ float t=c.x+(float(i)+ign)*dt; vec3 X=o+dir*t; vec4 q=uSM*vec4(X,1.); float s=0.; if(all(greaterThan(q.xyz,vec3(0.)))&&all(lessThan(q.xyz,vec3(1.)))) s=step(q.z-.0012,unpackRGBAToDepth(texture2D(tSh,q.xy)));
            vec3 L=uSunC*(s*ph*mix(.9,6.2,smoothstep(4.0,4.4,X.x)*step(X.x,7.2)*step(X.z,6.8)*step(uSunD.z,-.05)*step(X.x+uSunD.x*(.5-X.z)/min(uSunD.z,-.05),6.9))*smoothstep(.1,2.2,t)*smoothstep(-.2,.45,X.z)); if(X.z>.3){ vec4 V=texture(uVA,guv(X)); ${[...Array(NW).keys()].map(i => `{ vec3 v=uWinP[${i}]-X; float A=abs(uWinA[${i}]),dd=dot(v,v); L+=uWinL[${i}]*(V[${i}]*A/(3.14*dd+A)*.02); }`).join('')} }
            acc+=L*exp(-uDens*(t-c.x)*.5)*dt; } acc*=uDens; }
        for(int i=0;i<uLN;i++){ vec4 b=uBox[uLR[i]]; vec2 c=clipB(o,dir,vec3(b.x,${YF.toFixed(3)},b.y),vec3(b.z,${(YF + H).toFixed(3)},b.w)); c.y=min(c.y,dist); if(c.y<=c.x) continue;
          vec3 w=uLP[i].xyz-o; float m=dot(w,dir), h=sqrt(max(dot(w,w)-m*m,0.)+.012+uLC[i].w*.03); acc+=uLC[i].rgb*(uDens*.14*(atan((c.y-m)/h)-atan((c.x-m)/h))/h); } }
      gl_FragColor=vec4(min(acc,vec3(30.)),ao); }`, { STEPS: 18, AOS: 8 });
  const blur = mk({ ...D, tIn: { value: null }, uDir: { value: new THREE.Vector2() } }, `${DEP} uniform sampler2D tIn; uniform vec2 uDir;
    void main(){ float z=lz(vUv), w=1.; vec4 s=texture2D(tIn,vUv); for(int i=1;i<=4;i++) for(int k=-1;k<=1;k+=2){ vec2 u=vUv+uDir*float(i*k); float a=exp(-float(i*i)*.09)*exp(-abs(lz(u)-z)*(9./(.4+z*.35))); s+=texture2D(tIn,u)*a; w+=a; } gl_FragColor=s/w; }`);
  const down = mk({ tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uThr: { value: 0 } }, `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uThr;
    vec3 g(vec2 o){ vec3 c=min(texture2D(tIn,vUv+o*uPx).rgb,vec3(24.)); if(uThr>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uThr,0.)/max(l,1e-3); } return c; }
    void main(){ gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(-1.,-1.))+g(vec2(1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.)))/8.,1.); }`);
  const up = mk({ tIn: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D tIn,tAdd; uniform vec2 uPx; vec3 g(float x,float y){ return texture2D(tIn,vUv+vec2(x,y)*uPx).rgb; }
    void main(){ vec3 c=(g(-2.,0.)+g(2.,0.)+g(0.,2.)+g(0.,-2.)+2.*(g(-1.,1.)+g(1.,1.)+g(1.,-1.)+g(-1.,-1.)))/12.; gl_FragColor=vec4(c*.85+texture2D(tAdd,vUv).rgb,1.); }`);
  const fin = mk({ ...D, uCW: { value: camera.matrixWorld }, uView: { value: 1 }, tCol: { value: null }, tAir: { value: null }, tBloom: { value: null }, uAirPx: { value: new THREE.Vector2() }, uExp: { value: 1 }, uDens: { value: 0 }, uBloom: { value: .075 } }, `${DEP} uniform sampler2D tCol,tAir,tBloom; uniform vec2 uAirPx; uniform float uExp,uDens,uBloom,uView; uniform mat4 uCW; ${TONE}
    void main(){ vec3 c=texture2D(tCol,vUv).rgb; float z=lz(vUv); vec2 b=floor(vUv/uAirPx-.5), f=vUv/uAirPx-.5-b; vec4 a=vec4(0.); float w=1e-4;
      for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1), u=(b+o+.5)*uAirPx; float k=mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)*exp(-abs(lz(u)-z)*(12./(.4+z*.35)))+1e-4; a+=texture2D(tAir,u)*k; w+=k; } a/=w;
      if(uView>1.){ float wz=(uCW*vec4(vp(vUv),1.)).z; if(wz<-1.2||wz>12.75) c=mix(vec3(dot(c,vec3(.25,.65,.1))),c,.82)*uView; } // глаз настроен на комнату: улица ярче
      c=c*mix(1.,a.a,.9)*exp(-uDens*.35*min(z,9.))+a.rgb+texture2D(tBloom,vUv).rgb*uBloom; c=toneCurve(c*uExp);
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; gl_FragColor=vec4(c,1.); }`);
  let R = null, key = '', airQ = ''; const size = new THREE.Vector2();
  const free = () => { if (R) for (const t of [R.main, R.a0, R.a1, ...R.mip, ...R.mup]) t.dispose(); R = null; };
  const setAir = q => { if (airQ === q) return; airQ = q; air.defines.STEPS = q === 'high' ? 18 : 12; air.defines.AOS = q === 'high' ? 8 : 6; air.needsUpdate = true; };
  function build(w, h, q) { free(); const H = THREE.HalfFloatType, k = 3, o = { type: H, depthBuffer: false }, aw = Math.ceil(w / k), ah = Math.ceil(h / k);
    const main = new THREE.WebGLRenderTarget(w, h, { type: H, samples: q === 'high' && !LEAN ? 4 : 2 }); main.depthTexture = new THREE.DepthTexture(w, h);
    const mip = [], mup = []; for (let i = 0, x = w, y = h; i < 5; i++) { x = Math.max(x >> 1, 2); y = Math.max(y >> 1, 2); mip.push(new THREE.WebGLRenderTarget(x, y, o)); if (i < 4) mup.push(new THREE.WebGLRenderTarget(x, y, o)); }
    R = { main, a0: new THREE.WebGLRenderTarget(aw, ah, o), a1: new THREE.WebGLRenderTarget(aw, ah, o), mip, mup, aw, ah };
    setAir(q);
    D.tDepth.value = main.depthTexture; D.uTx.value.set(1 / w, 1 / h); fin.uniforms.uAirPx.value.set(1 / aw, 1 / ah); }
  const pass = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(quad, cam); };
  // все проходы собираются за обложкой: первый кадр их уже не ждёт
  frame.prep = q => { if (q === 'low') return; setAir(q === 'medium' ? q : 'high'); const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), was = renderer.getRenderTarget();
    try { for (const m of [air, blur, down, up, fin]) { quad.material = m; renderer.setRenderTarget(m === fin ? null : t); renderer.compile(quad, cam); } } finally { renderer.setRenderTarget(was); t.dispose(); } };
  return frame;
  function frame() {
    const q = ctx.quality === 'low' || ctx.quality === 'medium' ? ctx.quality : 'high'; camera.updateMatrixWorld(); P.rooms();
    if (q === 'low') { if (R) { free(); key = ''; } renderer.setRenderTarget(null); P.draw(); return; }
    renderer.getDrawingBufferSize(size); const rs = clamp(ctx.renderScale || 1, .2, 1); size.x = Math.max(1, Math.floor(size.x * rs)); size.y = Math.max(1, Math.floor(size.y * rs)); const k = size.x + 'x' + size.y + q; if (k !== key) { build(size.x, size.y, q); key = k; }
    renderer.setRenderTarget(R.main); P.draw();
    const need = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; const s = P.sun.shadow, a = air.uniforms;
    a.tSh.value = s.map?.texture ?? null; a.uSM.value.copy(s.matrix); a.uIn.value = P.inside() && s.map ? 1 : 0; const dens = a.uIn.value ? P.dens() : 0; a.uDens.value = dens; a.uSunC.value.copy(P.sun.color).multiplyScalar(P.sun.intensity * lerp(.45, 1, sst(P.sun.intensity > 0 ? U.uSunD.value.y : 0, .05, .42)));
    pass(air, R.a0); blur.uniforms.tIn.value = R.a0.texture; blur.uniforms.uDir.value.set(1 / R.aw, 0); pass(blur, R.a1); blur.uniforms.tIn.value = R.a1.texture; blur.uniforms.uDir.value.set(0, 1 / R.ah); pass(blur, R.a0);
    let src = R.main; R.mip.forEach((t, i) => { down.uniforms.tIn.value = src.texture; down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); down.uniforms.uThr.value = i ? 0 : 1.0 / renderer.toneMappingExposure; pass(down, t); src = t; });
    for (let i = 3; i >= 0; i--) { up.uniforms.tIn.value = src.texture; up.uniforms.uPx.value.set(1 / src.width, 1 / src.height); up.uniforms.tAdd.value = R.mip[i].texture; pass(up, R.mup[i]); src = R.mup[i]; }
    const f = fin.uniforms; f.tCol.value = R.main.texture; f.tAir.value = R.a0.texture; f.tBloom.value = src.texture; f.uExp.value = renderer.toneMappingExposure; f.uDens.value = dens; f.uView.value = P.view(); pass(fin, null);
    renderer.shadowMap.needsUpdate = need;
  };
}

// ---------- пылинки: видны только внутри солнечного луча ----------
function makeDust() {
  const N = 1500, pos = new Float32Array(N * 3), rect = new Float32Array(N * 4), sd = new Float32Array(N * 2);
  const spots = [['common', 900], ['vlad', 300], ['denis', 300]]; let k = 0;
  for (const [id, n] of spots) { const r = ROOMS.find(q => q.id === id), w = windowsLit.find(q => q.win === id), s = w.a[0] < 1;
    for (let i = 0; i < n; i++, k++) {
      const z = Math.random() * 4.4; pos.set([lerp(r.x0 + .1, r.x1 - .1, Math.random()), YF + .05 + Math.random() * 2.2, s ? r.z0 + z : r.z1 - z], k * 3);
      rect.set([w.u[0], w.u[1], YF + (id === 'common' ? 1.05 : w.v[0]), s ? 0 : 12.62], k * 4); sd.set([Math.random(), Math.random()], k * 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rect', new THREE.BufferAttribute(rect, 4)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 2));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uSun: U.uSunD, uCol: { value: C() }, uPx: { value: 1 } },
    vertexShader: `attribute vec4 rect; attribute vec2 sd; uniform float uT,uPx; uniform vec3 uSun; varying float vA;
      void main(){ float a=uT*(.05+.06*sd.x)+sd.y*40.; vec3 p=position+vec3(sin(a*1.3+sd.x*9.),sin(a*.9+sd.y*7.)*.7,cos(a+sd.x*5.))*.22;
        float t=(rect.w-p.z)/(abs(uSun.z)<1e-3?1e-3:uSun.z); vec3 q=p+uSun*t;
        float in1=t>0.&&q.x>rect.x+.05&&q.x<rect.y-.05&&q.y>rect.z&&q.y<${(YF + HEAD).toFixed(2)}?1.:0.;
        vec4 v=modelViewMatrix*vec4(p,1.); vA=in1*(.35+.65*pow(.5+.5*sin(uT*(.6+sd.x)+sd.y*30.),2.))*smoothstep(.25,.8,-v.z);
        gl_PointSize=in1*clamp(uPx*(.0035+.003*sd.y)/-v.z,1.,5.); gl_Position=projectionMatrix*v; if(in1<.5) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uCol*vA*(1.-smoothstep(.3,1.,r)),1.);
      #include <colorspace_fragment>
    }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; return p;
}

export default function (ctx) {
  const { scene, renderer, state } = ctx;
  let camera = ctx.camera, lobby = false;
  ctx.renderScale = 1; // 0..1: доля размера холста, в которой рисуется сцена на medium и high; холст при этом не меняется (ui.js)
  state.clouds ??= .25; state.lamps ??= {};
  const qp = presets.find(p => p.id === ctx.query?.get('preset'));
  if (qp) Object.assign(state, qp.state, { lamps: { ...state.lamps, ...qp.state.lamps } });

  // ---------- сцена ----------
  state.haze ??= .6;
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/, TONE + '\nvec3 CustomToneMapping( vec3 color ) { return toneCurve(color*toneMappingExposure); }');
  renderer.toneMapping = THREE.CustomToneMapping;
  scene.background = null; scene.fog = new THREE.FogExp2('#ffffff', .0035);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyMat()); sky.frustumCulled = false; sky.renderOrder = 1000; scene.add(sky);
  const hemi = new THREE.HemisphereLight('#fff', '#fff', 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 1); scene.add(sun, sun.target); // настоящее: двор, дом, подъезд
  const sunA = new THREE.DirectionalLight('#fff', 1); sunA.shadow.radius = 1.5; sunA.shadow.mapSize.set(2048, 2048); // условное: только комнаты и балкон, пока игрок внутри; в сцену не входит, шейдер комнат берёт его карту сам
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 1.5;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
  const dust = makeDust(); scene.add(dust);
  const STC = C('#ffe0bd'), globes = new THREE.InstancedMesh(new THREE.SphereGeometry(.10, 16, 8, 0, 6.2832, 1.35, 1.8), new THREE.MeshBasicMaterial(), FLOORS); globes.name = 'light:stair';
  { const m = new THREE.Matrix4(); for (let n = 0; n < FLOORS; n++) globes.setMatrixAt(n, m.makeTranslation(STAIR_LAMP[0], floorY(n + 1) + (n === FLOORS - 1 ? H : 2.68), STAIR_LAMP[2])); } scene.add(globes);

  // ---------- точечные источники ----------
  // люстры на фото почти белые: половину желтизны снимаем, яркость та же. Настольные лампы, конус и гирлянда остаются тёплыми
  const soft = (c, kind, room) => { if (kind === 'ceil') { const l = c.r * .25 + c.g * .65 + c.b * .10; c.lerp(new THREE.Color(l, l, l), room === 'hall' ? .85 : .5); } return c; };
  const lights = [], isOn = l => !!(l.auto ? l.auto() : l.on);
  let dirty = true;
  function register(o, auto, kind = '') {
    if (lights.length >= MAX_L - 4) { console.warn('[light] больше нет мест для источников'); o.set = p => Object.assign(o, p); return o; }
    const p = o.pos, l = { o, auto, kind, slot: 0, room: Math.max(roomIndex(o.room), 0), lvl: 0, col: soft(C(o.color ?? '#ffc98a'), kind, o.room), pos: new THREE.Vector3(),
      get on() { return o.on; } };
    if (!(roomIndex(o.room) >= 0)) console.warn('[light] неизвестная комната', o.room);
    const setPos = q => Array.isArray(q) ? l.pos.fromArray(q) : l.pos.set(q.x, q.y, q.z); setPos(p);
    o.on ??= true; o.power ??= .8; l.lvl = isOn(l) ? 1 : 0; lights.push(l); dirty = true;
    o.set = (v = {}) => { Object.assign(o, v); if (v.color != null) soft(l.col.set(v.color), kind, o.room); if (v.pos) setPos(v.pos); dirty = true; return o; };
    return o;
  }
  LAMPS.forEach(l => register({ pos: [l.x, YF + ceilH(l.z) - .42, l.z], color: l.c, power: l.p, room: l.room, size: .95, fill: l.room === 'kitchen' ? .55 : 1 }, () => lobby && ['common', 'denis', 'vlad'].includes(l.room) || state.lamps[l.room], 'ceil'));
  register({ pos: [5.30, YF + .80, .70], color: '#e23cff', power: 1.1, room: 'common', size: .40, half: .15, fill: .5 }, () => state.magenta, 'mag');
  register({ pos: [5.30, YF + .34, .60], color: '#ff9c34', power: .36, room: 'common', size: .12, half: .52, fill: 2 }, () => state.garland, 'gar');
  ctx.addLight = o => register(o);
  const queue = ctx.lightQueue ??= []; queue.splice(0).forEach(o => register(o)); queue.push = (...a) => { a.forEach(o => register(o)); return 0; };
  ctx.setDoor = (id, v) => { const i = PORTALS.findIndex(p => p.id === id); if (i >= 0) { U.uDoor.value[i] = clamp(+v, 0, 1); updateSee(); dirty = true; } };

  // ---------- отражённый свет: баланс потоков между комнатами через проёмы ----------
  const FLOORC = { wood: C('#c48d55'), tile: C('#cfc6b3') }; { const w = FLOORC.wood, l = w.r * .3 + w.g * .59 + w.b * .11; w.lerp(C().setRGB(l, l, l), .3); }
  const cells = ROOMS.filter(r => !r.part).map(r => { const parts = ROOMS.filter(q => q === r || q.part === r.id);
    let S = 0, A = 0; for (const p of parts) { const a = (p.x1 - p.x0) * (p.z1 - p.z0); A += a; S += 2 * a + 2 * (p.x1 - p.x0 + p.z1 - p.z0) * ceilH((p.z0 + p.z1) / 2); }
    const w = C(r.wall), f = FLOORC[r.floor], rho = ['r', 'g', 'b'].map(c => Math.min(.72, .50 * w[c] + .16 * f[c] + .17)), g = rho[0] * .25 + rho[1] * .65 + rho[2] * .10; for (let k = 0; k < 3; k++) rho[k] += (g - rho[k]) * .4; // мебель и потолок нейтральнее стен и паркета: без этого отражённый свет краснел с каждым кругом
   
    return { idx: litRooms.findIndex(q => q.id === r.id), id: r.id, S, rho, f: [f.r, f.g, f.b], F: [0, 0, 0], V: [0, 0, 0], a: [0, 0, 0] }; });
  const cellAt = {}; cells.forEach(c => cellAt[c.idx] = c);
  const iBal = roomIndex('balcony'), iStair = roomIndex('stair');

  const dir = new THREE.Vector3(), dirR = new THREE.Vector3(), appA = new THREE.Vector3(), appB = new THREE.Vector3(), tint = new THREE.Vector3(), tmp = C(), sunC = C(), winN = C();
  const uPink = { value: C() }, PINKW = [1.3, .50, .85];
  let cover = 0, eye = 1; const eyeOf = litRooms.map(() => 1); let viewK = 1, sunI = 0, dayK = 1, art = true, fogIn = 0, hemiIn = 1; const hemiC = C(), hemiG = C(), hemiB = C(), hemiD = C(); let expIn = 1, expOut = 1, mode = '', frame = 0, fitA = -99, fitB = -99, inside = null;
  const mul = c => { c.r *= tint.x; c.g *= tint.y; c.b *= tint.z; return c; };
  const grey = (c, k) => { const l = c.r * .3 + c.g * .55 + c.b * .15; return c.lerp(tmp.setRGB(l * .97, l, l * 1.04), k); };

  const sunny = new Set(windowsLit.map(w => roomIndex(w.win))); // в комнатах с окном днём лампа лишь слегка добавляет света
  const iKit = roomIndex('kitchen'), COOL = [.86, 1.0, 1.28]; // кухня с улицы ночью холодно-белая (IMG_7967)
  const EYE = { common: 1.05 }, GOT = [.055, .10]; // сила привыкания и границы света из окон на м² комнаты
  const CEILP = Math.pow(H / 2.6, 1.9); // люстры настроены при потолке 2.60: чем выше висят, тем сильнее светят
  const WB = .35, vivid = l => l.kind === 'mag' || l.kind === 'gar' || Math.min(l.col.r, l.col.g, l.col.b) < .10 * Math.max(l.col.r, l.col.g, l.col.b);

  // отражение солнечного пятна: мягкий источник там, где луч из центра окна встречает пол или стену
  const spots = windowsLit.map(() => ({ on: false, c: [0, 0, 0] }));
  function sunSpot(o, i, cell, flux) {
    const p = spots[i], r = ROOMS.find(q => q.id === o.win), W = U.uWinP.value[i]; p.on = flux > .02; if (!p.on) return;
    const cand = [[(YF - W.y) / -dir.y, 1], [((dir.x > 0 ? r.x0 : r.x1) - W.x) / -dir.x, 0], [((dir.z > 0 ? r.z0 : r.z1) - W.z) / -dir.z, 0]].filter(q => q[0] > 0).sort((a, b) => a[0] - b[0])[0];
    const t = Math.max(cand[0] - .30, .3); p.x = W.x - dir.x * t; p.y = Math.max(W.y - dir.y * t, YF + .15); p.z = W.z - dir.z * t; p.room = cell.idx;
    const a = cand[1] ? cell.f : [.62, .55, .44], sc = [sunC.r, sunC.g, sunC.b]; for (let k = 0; k < 3; k++) p.c[k] = a[k] * sc[k] * flux * .17;
  }
  // какая часть света каждого окна доходит до помещения через двери (лучший путь)
  function reachRooms() {
    windowsLit.forEach((w, k) => { const v = litRooms.map(() => 0); v[roomIndex(w.win)] = 1;
      for (let q = 0; q < 3; q++) PORTALS.forEach((p, j) => { if (p.id === 'wCommon') return; const o = U.uDoor.value[j]; v[p.a] = Math.max(v[p.a], v[p.b] * o); v[p.b] = Math.max(v[p.b], v[p.a] * o); });
      PARTS.forEach(p => v[p.i] = v[p.main]); v.forEach((x, i) => U.uReach.value[i].setComponent(k, x)); });
  }

  // в шейдер идут только источники, свет которых сейчас может быть в кадре: видимые через проёмы комнаты и их соседи
  const pool = [], PB = PORTALS.map(p => { const x = p.axis === 'x', e = .35; return new THREE.Box3(new THREE.Vector3(x ? p.c - e : p.u[0] - .1, YF + p.v[0], x ? p.u[0] - .1 : p.c - e), new THREE.Vector3(x ? p.c + e : p.u[1] + .1, YF + p.v[1], x ? p.u[1] + .1 : p.c + e)); });
  const fru = new THREE.Frustum(), pm = new THREE.Matrix4(); let pooled = -1;
  const inRoom = (p, ex, ez) => litRooms.find(r => p.x >= r.x0 - ex && p.x <= r.x1 + ex && p.z >= r.z0 - ez && p.z <= r.z1 + ez && r.id !== 'stair'), roomAt = p => inRoom(p, 0, 0) ?? inRoom(p, .13, .06) ?? inRoom(p, .13, .4); // сначала точно, потом толща стен и проёмов
  // прямоугольник короба на экране [x0,y0,x1,y1]; null: сзади или вне кадра
  const V4 = new THREE.Vector4(), FULL = [-1, -1, 1, 1], meet = (a, b) => { if (!a || !b) return null; const r = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]; return r[0] < r[2] && r[1] < r[3] ? r : null; };
  const onScreen = b => { if (!fru.intersectsBox(b)) return null; let n = 0; const r = [9, 9, -9, -9]; for (let i = 0; i < 8; i++) { V4.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z, 1).applyMatrix4(pm); if (V4.w < .05) { n++; continue; } const x = V4.x / V4.w, y = V4.y / V4.w; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); } return n === 8 ? null : n ? FULL : meet(r, FULL); };
  // какая часть экрана занята каждым помещением, если смотреть из комнаты at: сквозь проём видно только его прямоугольник. shut(q): проём закрыт
  let part = []; function flood(at, shut) { camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    fru.setFromProjectionMatrix(pm); part = litRooms.map(() => null); part[roomIndex(at.id)] = FULL; const R = PORTALS.map((q, j) => shut(q) ? null : PB[j].distanceToPoint(camera.position) < .8 ? FULL : onScreen(PB[j]));
    for (let go = true, n = 0; go && n < 12; n++) { go = false; PORTALS.forEach((q, j) => { if (R[j]) for (const [a, b] of [[q.a, q.b], [q.b, q.a]]) { const r = meet(part[a], R[j]), o = part[b]; if (!r) continue;
      if (!o) part[b] = r; else if (r[0] < o[0] - 1e-6 || r[1] < o[1] - 1e-6 || r[2] > o[2] + 1e-6 || r[3] > o[3] + 1e-6) part[b] = [Math.min(r[0], o[0]), Math.min(r[1], o[1]), Math.max(r[2], o[2]), Math.max(r[3], o[3])]; else continue; go = true; } }); }
    return part.reduce((m, r, i) => r ? m | 1 << i : m, 0); }

  // Мебель комнат, которых сейчас не видно, в кадр не идёт. Треугольники больших сеток один раз разложены по комнатам,
  // перед отрисовкой берётся нужный отрезок. Карта теней, лучи и другие камеры видят сетку целиком.
  const ROW = ['denis', 'closet', 'corr', '', 'vlad', 'common', 'balcony', 'kitchen', 'hall', 'bath'], SOLID = ['entry', 'dCloset', 'dDenis']; let eyeSee = -1; // '': на стыке комнат, рисуется всегда
  function byRoom(o) {
    const g = o.geometry, I = g.index.array, P = g.attributes.position.array, n = I.length, cls = new Uint8Array(n / 3), cnt = new Uint32Array(ROW.length + 1), any = ROW.indexOf('');
    const box = litRooms.flatMap(r => { const k = ROW.indexOf(r.part ?? r.id); return k < 0 ? [] : [[r.x0, r.x1, r.z0, r.z1, k]]; });
    for (let t = 0; t < n; t += 3) { let k = any; for (const b of box) { let q = 0; for (; q < 3; q++) { const v = I[t + q] * 3; if (P[v] < b[0] || P[v] > b[1] || P[v + 2] < b[2] || P[v + 2] > b[3]) break; } if (q === 3) { k = b[4]; break; } } cls[t / 3] = k; cnt[k + 1] += 3; }
    for (let k = 0; k < ROW.length; k++) cnt[k + 1] += cnt[k];
    const at = cnt.slice(), J = new I.constructor(n); for (let t = 0; t < n; t += 3) { const d = at[cls[t / 3]]; J[d] = I[t]; J[d + 1] = I[t + 1]; J[d + 2] = I[t + 2]; at[cls[t / 3]] = d + 3; }
    I.set(J); g.index.needsUpdate = true;
    o.onBeforeRender = (r, s, cam) => { if (cam !== camera || eyeSee === -1) return; let a = any, b = any; ROW.forEach((id, k) => { if (id && cnt[k + 1] > cnt[k] && eyeSee >> roomIndex(id) & 1) { a = Math.min(a, k); b = Math.max(b, k); } }); g.setDrawRange(cnt[a], cnt[b + 1] - cnt[a]); };
    o.onAfterRender = () => g.setDrawRange(0, Infinity);
  }
  const still = o => { const e = o.matrixWorld.elements; return e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[14]; }, sorted = () => scene.traverse(o => { const g = o.geometry; if (o.isMesh && !o.isInstancedMesh && g.index?.count > 4500 && !g.groups.length && !o.material.transparent && !/^house|^mini/.test(o.name) && /^indoor/.test(o.material.customProgramCacheKey()) && still(o)) byRoom(o); });
  // двор и дом снаружи не рисуются, пока в кадре нет окна или балкона на их сторону либо входной двери (в карту теней они попадают всегда)
  const WB3 = windowsLit.map(w => [roomIndex(w.win), new THREE.Box3(new THREE.Vector3(w.u[0], YF + (w.win === 'common' ? 0 : w.v[0]), w.a[0]), new THREE.Vector3(w.u[1], YF + w.v[1], w.a[1])), w.a[0] < 1 ? 1 : 2]); let yard2 = 3; // биты сторон дома: 1 балкон, 2 двор
  const sideOf = new Map(), side = o => { if (o.name === 'mini') { const q = o.position; return q.x < BLD.x0 + 2.5 || q.x > BLD.x1 - 2.5 ? 3 : q.z < 6 ? 1 : 2; } // машина ездит: сторона по месту, у торцов обе
    if (!sideOf.has(o)) { const b = o.isMesh && !/pigeon/.test(o.name) ? new THREE.Box3().setFromObject(o) : null; sideOf.set(o, !b || b.isEmpty() ? 3 : b.max.z < 6 ? 1 : b.min.z > 6 ? 2 : 3); } return sideOf.get(o); };
  const lookRooms = () => { const at = mode === 'flat' && roomAt(camera.position); eyeSee = at ? flood(at, q => SOLID.includes(q.id) && U.uDoor.value[PORTALS.indexOf(q)] <= .01) : -1;
    ctx.eyeIn = !!at && at.id !== 'balcony'; // из комнат машина видна через два стекла: mini.js берёт лёгкую модель
    yard2 = eyeSee === -1 || eyeSee >> roomIndex('stair') & 1 ? 3 : WB3.reduce((m, [r, b, s]) => meet(part[r], onScreen(b)) ? m | s : m, eyeSee >> roomIndex('balcony') & 1); };
  const drawScene = () => { const off = []; if (yard2 !== 3 && !renderer.shadowMap.needsUpdate) for (const o of scene.children) if (o.visible && /^house|^mini/.test(o.name) && !(side(o) & yard2 && yard2)) { o.visible = false; off.push(o); }
    renderer.render(scene, camera); for (const o of off) o.visible = true; };
  function cull() {
    let need = -1; // биты комнат; -1: все
    const p = camera.position;
    if (mode === 'flat') { const at = roomAt(p);
      if (at) { const see = flood(at, q => q.id !== 'entry' && q.id !== 'wCommon' && U.uDoor.value[PORTALS.indexOf(q)] <= .01);
        need = 0; U.uSee.value.forEach((m, i) => { if (see >> i & 1) need |= m; }); } }
    const low = ctx.quality === 'low', key = need * 2 + (low ? 1 : 0); if (key === pooled) return; pooled = key;
    let L = pool.filter(l => need >> l[9] & 1); const top = Math.max(...L.map(l => l[4] + l[5] + l[6])); L = L.filter(l => !l[11] || l[4] + l[5] + l[6] > .02 * top); // ночной отсвет окна рядом с горящей люстрой не виден
    if (low && L.length > 5) { const at = l => (l[4] + l[5] + l[6]) / (1 + .1 * ((l[0] - p.x) ** 2 + (l[2] - p.z) ** 2)); L = L.sort((a, b) => at(b) - at(a)).slice(0, 5); }
    L.forEach((l, i) => { U.uLP.value[i].fromArray(l, 0); U.uLC.value[i].fromArray(l, 4); U.uLK.value[i] = l[8]; U.uLR.value[i] = l[9]; }); U.uLN.value = L.length;
  }
  function recompute() {
    const h = lobby ? 19.5 : ((state.hour % 24) + 24) % 24, w = clamp(state.warmth ?? .5, 0, 1), cl = clamp(state.clouds ?? .25, 0, 1), ov = sst(cl, .4, 1);
    sample(h); cover = ov;
    w > .5 ? tint.set(lerp(1, 1.14, w * 2 - 1), 1, lerp(1, .78, w * 2 - 1)) : tint.set(lerp(.88, 1, w * 2), lerp(.98, 1, w * 2), lerp(1.16, 1, w * 2));
    const day = h > 4.6 && h < 21.2; const sunAt = art ? sunDir : realSun; day ? sunAt(h, dir) : dir.copy(MOON); day ? realSun(h, dirR) : dirR.copy(MOON); dayK = sst(K.e, .15, 2.5);
    for (const d of [dir, dirR]) if (d.y < .012) { d.y = .012; d.normalize(); }
    sunC.copy(mul(K.sun)); sunI = K.i * (1 - .97 * ov);
    mul(K.win); grey(K.win, ov * .8); mul(K.hor); grey(K.hor, ov * .85); grey(K.zen, ov * .85); K.zen.lerp(K.hor, ov * .5);
    const e = K.e * (1 - .22 * ov);

    const su = sky.material.uniforms; su.uZen.value.copy(K.zen); su.uHor.value.copy(K.hor); su.uSunC.value.copy(sunC);
    (mode === 'flat' ? sunDir : realSun)(h, su.uSun.value); su.uDisc.value = day ? sst(K.i, 0, 2) : 0; su.uNight.value = 1 - sst(K.e, .44, .95); su.uCloud.value = cl;
    scene.fog.color.copy(K.hor).multiplyScalar(1 - .30 * ov * dayK); fogIn = lerp(.0028, .0038, ov);
    hemiC.copy(K.zen).lerp(K.win, .65); hemiG.copy(K.win).lerp(tmp.set('#a08a62'), .5).multiplyScalar(.55); hemiIn = K.hemi * 1.15 * (1 + .25 * ov);
    hemiB.copy(K.zen).lerp(tmp.set('#dfe9ff').multiplyScalar(1), .42); grey(hemiB, .85); hemiB.lerp(hemiC, 1 - dayK); // в тени небо лишь чуть холоднее солнца, иначе асфальт синий
    hemiD.copy(hemiG).multiplyScalar(lerp(1, 1.15, dayK));
    sun.color.copy(sunC); sun.intensity = sunI;
    dust.material.uniforms.uCol.value.copy(sunC).multiplyScalar(day ? sunI * .30 : 0); dust.visible = day && sunI > .4;

    // окна
    U.uWinC.value.copy(K.win).multiplyScalar(e);
    for (const c of cells) { c.F.fill(0); c.V.fill(0); }
    const hz = Math.hypot(dir.x, dir.z) || 1;
    const got = litRooms.map(() => 0);
    windowsLit.forEach((o, i) => { const s = o.a[0] < 1 ? -1 : 1, facing = dir.z * s, A = Math.abs(U.uWinA.value[i]), bal = o.win === 'common' ? .78 : 1;
      winN.copy(K.win).lerp(sunC, .22 * Math.max(facing / hz, 0) * (day ? 1 - ov : 0)).multiplyScalar(e * bal * (1 + .22 * (facing / hz) * (day ? 1 - ov : 0)));
      U.uWinL.value[i].copy(winN);
      const c = cellAt[roomIndex(o.win)]; sunSpot(o, i, c, sunI * Math.max(facing, 0) * A * bal); got[c.idx] += A * bal * ((winN.r + winN.g + winN.b) / 3 + .5 * sunI * Math.max(facing, 0)) / c.S; });
    // днём в большой комнате без солнца глаз привыкает к полумраку; там, где солнце или горит люстра, поправки нет
    ctx.lightGot = got; eyeOf.fill(1); sunny.forEach(i => { eyeOf[i] = 1 + (EYE[litRooms[i].id] ?? .42) * dayK * (1 - sst(got[i], GOT[0], GOT[1])) * (lights.some(l => l.kind === 'ceil' && l.room === i && isOn(l)) ? .3 : 1); eyeOf[i] *= 1 - .18 * dayK * sst(got[i], .12, .175); }); // и прикрывается там, где света много: белая кухня после полудня
    // под люстрой на белой кухне глаз прикрывается, и комната за дверью уходит в полумрак
    if (lights.some(l => l.kind === 'ceil' && l.room === iKit && isOn(l))) eyeOf[iKit] *= lerp(.74, 1, dayK);
    // источники
    reachRooms();
    // подъезд: плафоны горят, когда темнеет
    const sk = 1 - sst(K.e, .7, 2.2); U.uStair.value.copy(STC).multiplyScalar(1.15 * sk); globes.material.color.set('#d9d3c4').multiplyScalar(.55).lerp(tmp.copy(STC).multiplyScalar(3.2), sk);
    pool.length = 0; let stairL = [0, 0, 0], balL = [0, 0, 0];
    lights.forEach((l, i) => { const p = l.lvl * l.o.power * (l.kind === 'ceil' ? CEILP * (l.room === iKit ? lerp(1.2, 1, dayK) : 1) : 1) * (sunny.has(l.room) ? 1 - .72 * dayK * (1 - .35 * ov) : 1), r = l.col.r * p * tint.x, g = l.col.g * p, b = l.col.b * p * tint.z;
      if (i < LAMPS.length) U.uLampC.value[i].setRGB(r, g, b);
      if (p < .002) return;
      pool.push([l.pos.x, l.pos.y, l.pos.z, l.o.half ?? 0, r, g, b, l.o.size ?? .25, l.slot + (l.o.shade ? 4 : 0), l.room, vivid(l) ? 0 : 1]);
      const c = cellAt[l.room], q = [r, g, b]; for (let k = 0; k < 3; k++) if (c) { const f = c.rho[k] * 4.2 * (l.o.fill ?? 1) * q[k]; c.F[k] += f; if (l.kind === 'mag' || l.kind === 'gar') c.V[k] += f; } else if (l.room === iStair) stairL[k] += q[k] * .05; else if (l.room === iBal) balL[k] += q[k] * .3; });
    for (const p of spots) if (p.on) pool.push([p.x, p.y, p.z, .3, p.c[0], p.c[1], p.c[2], .55, 0, p.room, 1, 1]);
    pooled = -1;
    // балкон и лестница почти снаружи: их уровень задан небом
    const pinkB = (lights.find(l => l.kind === 'mag')?.lvl ?? 0) * (1 - dayK), PINKB = [.075, .024, .050]; // розовая лампа общей светит на балкон через окно
    uPink.value.setRGB(...PINKW).multiplyScalar(pinkB * (state.brightness ?? 1));
    const amb = U.uAmb.value, balA = [K.win.r, K.win.g, K.win.b].map((v, k) => v * e * .20 + [sunC.r, sunC.g, sunC.b][k] * sunI * .035 + balL[k] + pinkB * PINKB[k]);
    const stA = [K.win.r, K.win.g, K.win.b].map((v, k) => v * (e * .10 + .02) + stairL[k] + U.uStair.value.toArray()[k] * .13);
    const fix = { [iBal]: balA, [iStair]: stA };
    const solve = clean => { for (let it = 0; it < 14; it++) for (const c of cells) for (let k = 0; k < 3; k++) {
      let num = c.F[k] - (clean ? c.V[k] : 0), den = c.S * (1 - c.rho[k]);
      PORTALS.forEach((p, j) => { if (p.a !== c.idx && p.b !== c.idx || p.id === 'wCommon') return; const o = p.a === c.idx ? p.b : p.a, g = p.area * U.uDoor.value[j] * 4;
        num += g * (cellAt[o] ? cellAt[o].a[k] : fix[o][k]); den += g; });
      c.a[k] = num / den; } };
    solve(true); const ref = cells.map(c => [...c.a]); solve(false);
    // пол яркости: в запертой кладовке днём полумрак, а не чернота
    const base = [K.win.r, K.win.g, K.win.b].map(v => v * lerp(.030, .008, dayK) * e + .0025);
    for (const c of cells) amb[c.idx].setRGB(c.a[0] + base[0], c.a[1] + base[1], c.a[2] + base[2]);
    PARTS.forEach(p => amb[p.i].copy(amb[p.main])); amb[iStair].setRGB(...stA); amb[iBal].setRGB(...balA);
    // баланс белого: глаз частично (35 %) привыкает к оттенку света комнаты. Поправляем сами источники, а не кадр:
    // солнце, лучи, яркие цветные огни (конус, розовая лампа, гирлянда), улица и подъезд остаются как есть
    const wb = {}; cells.forEach((c, j) => { const e = ref[j].map((v, k) => v + base[k]), re = U.uReach.value[c.idx];
      U.uWinL.value.forEach((w, i) => { const g = .15 * re.getComponent(i); e[0] += g * w.r * 1.04; e[1] += g * w.g * .945; e[2] += g * w.b * .82; });
      for (const q of pool) if (q[9] === c.idx && q[10]) for (let k = 0; k < 3; k++) e[k] += .16 * q[4 + k]; // прямой свет ламп
      const l = e[0] * .25 + e[1] * .65 + e[2] * .10, k = WB * sst(e[0] / Math.max(e[2], 1e-5), 1, 1.35), f = e.map(v => Math.pow(clamp(l / Math.max(v, 1e-5), .4, 3), k)); f[2] = Math.min(f[2], Math.max(1, e[1] * f[1] * .90 / Math.max(e[2], 1e-5))); const n = l / (e[0] * f[0] * .25 + e[1] * f[1] * .65 + e[2] * f[2] * .10);
      wb[c.idx] = f.map(v => v * n); });
    const fixC = (c, f) => { if (f) { c.r *= f[0]; c.g *= f[1]; c.b *= f[2]; } };
    for (const c of cells) fixC(amb[c.idx], wb[c.idx]); PARTS.forEach(p => amb[p.i].copy(amb[p.main]));
    if (lobby) for (const id of ['denis', 'common']) {
      const a = amb[roomIndex(id)], k = id === 'denis' ? .085 : .055;
      a.r += k; a.g += k * .78; a.b += k * .55;
    }
    windowsLit.forEach((o, i) => fixC(U.uWinL.value[i], wb[roomIndex(o.win)]));
    // с тёмной улицы освещённые комнаты ярче всего в кадре
    if (mode === 'house') { const k = 1 + 2.2 * (1 - dayK); for (const l of pool) if (l[9] !== iStair) { const g = l[10] ? k : 1 + (k - 1) * 2.2, cool = l[10] && l[9] === iKit; for (let q = 4; q < 7; q++) l[q] *= g * (cool ? COOL[q - 4] : 1); } for (const c of cells) if (c.idx !== iStair) { const a = amb[c.idx].multiplyScalar(lerp(1, c.V[0] > .001 ? k * 2 : k, .6)); if (c.idx === iKit) { const n = 1 - dayK; a.r *= lerp(1, COOL[0], n); a.b *= lerp(1, COOL[2], n); } } PARTS.forEach(p => amb[p.i].copy(amb[p.main]));
      const n = 1 - dayK, b = amb[iBal]; b.r += .075 * n + balL[0] * 3 * n; b.g += .047 * n + balL[1] * 3 * n; b.b += .020 * n + balL[2] * 3 * n; if (state.magenta) { b.r += .05 * n; b.b += .05 * n; } } // фонарь двора снизу и розовый свет из общей на балконе
    for (const l of pool) { const f = wb[l[9]]; if (f && l[10]) for (let k = 0; k < 3; k++) l[4 + k] *= f[k]; }
    const br = clamp(state.brightness ?? 1, .3, 2); expIn = K.inn * lerp(1.66, 1.68, dayK) * br * (1 + .12 * ov); expOut = K.out * lerp(1, 1.3, dayK) * .92 * br * (1 + .15 * ov);
  }

  // ---------- карта теней: плотно по квартире, по подъезду или по всему дому ----------
  const BOX = {
    flat: [1.0, YF - .15, BALCONY.z0 - .1, 10.0, YF + H + .15, 12.7],
    stair: [STAIR.x0 - .3, 0, -1.5, STAIR.x1 + .5, TOP, STAIR.z1 + .4],
    house: [Math.min(BLD.x0 - 22, -40), -.2, -24, BLD.x1 + 4, TOP + 1.5, 34],
  };
  const inBox = (b, p, m) => p.x > b[0] - m && p.x < b[3] + m && p.y > b[1] - m && p.y < b[4] + m && p.z > b[2] - m && p.z < b[5] + m;
  const M = new THREE.Matrix4(), v = new THREE.Vector3(), O = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), cen = new THREE.Vector3();
  const sizeA = () => ctx.quality === 'low' || LEAN ? 1024 : 2048, sizeB = () => ctx.quality === 'low' ? 1024 : LEAN ? ctx.quality === 'medium' ? 1536 : 2048 : ctx.quality === 'medium' ? 2048 : 4096;
  // деревья солнце квартиры не закрывают: внутри они в карту теней не идут
  const yard = [];
  // Две карты теней: A комнаты, B двор и дом. Обе стоят, пока ничего не изменилось. ctx.shadowsDirty() внутри обновляет A, снаружи B,
  // вторая ждёт перехода: дверь в квартире не перерисовывает двор.
  let wantA = true, wantB = true; const SM = renderer.shadowMap, drawSM = SM.render.bind(SM);
  SM.render = (list, sc, cam) => { if (sc !== scene || !SM.needsUpdate) return drawSM(list, sc, cam);
    const a = mode !== 'house' && (mode === 'flat' || wantA), b = mode !== 'flat' || wantB, L = [];
    if (a) { for (const o of yard) o.castShadow = false; drawSM([sunA], sc, cam); for (const o of yard) o.castShadow = true; wantA = false; U.uShA.value = sunA.shadow.map.texture; U.uSMA.value.copy(sunA.shadow.matrix); }
    if (b) { SM.needsUpdate = true; drawSM(list, sc, cam); wantB = false; }
    SM.needsUpdate = false; };
  // прогулка вдали от дома: ctx.shadowBox = [x0,y0,z0,x1,y1,z1] заменяет рамку дома, null возвращает её. Новый массив замечаем сами
  let boxed = null, lowest = false; // самая низкая точка неровной земли в рамке теней
  function fitShadow(room) {
    if (!lowest && ctx.groundY) { lowest = true; const b = BOX.house; for (let x = b[0]; x <= b[3]; x += 4) for (let z = b[2]; z <= b[5]; z += 4) b[1] = Math.min(b[1], (ctx.groundY(x, z) || 0) - .3); }
    const B = room ? BOX.flat : mode !== 'flat' && ctx.shadowBox || BOX.house, li = room ? sunA : sun, to = room ? dir : dirR, S = li.shadow, c = S.camera, ms = room ? sizeA() : sizeB();
    if (S.mapSize.x !== ms) { S.mapSize.set(ms, ms); S.map?.dispose(); S.map = null; }
    if (room) { appA.copy(to); fitA = frame; wantA = true; U.uShS.value.set(ms, ms); } else { appB.copy(to); fitB = frame; wantB = true; boxed = ctx.shadowBox; ctx.shadowBoxDirty = false; }
    cen.set((B[0] + B[3]) / 2, (B[1] + B[4]) / 2, (B[2] + B[5]) / 2);
    M.lookAt(to, O, UP).transpose(); let X = 0, Y = 0, Z = 0;
    for (let i = 0; i < 8; i++) { v.set(B[i & 1 ? 3 : 0], B[i & 2 ? 4 : 1], B[i & 4 ? 5 : 2]).sub(cen).applyMatrix4(M); X = Math.max(X, Math.abs(v.x)); Y = Math.max(Y, Math.abs(v.y)); Z = Math.max(Z, Math.abs(v.z)); }
    const D = Z + (room ? 2.5 : 30); // в комнатах тень дают только сама квартира, балкон и крыша: деревья двора солнце не закрывают
    li.target.position.copy(cen); li.position.copy(cen).addScaledVector(to, D); li.target.updateMatrixWorld(); li.updateMatrixWorld();
    c.left = -X; c.right = X; c.bottom = -Y; c.top = Y; c.near = .1; c.far = D + Z + .5; c.updateProjectionMatrix();
    S.normalBias = room ? .025 : .05; S.bias = -.0004; renderer.shadowMap.needsUpdate = true;
  }

  // ---------- кадр ----------
  const baker = makeBaker(ctx, lights), post = makePost(ctx, { sun: sunA, rooms: lookRooms, draw: drawScene, inside: () => mode === 'flat', view: () => viewK, dens: () => clamp(state.haze ?? .6, 0, 1) * .085 });
  let baked = false, bakeQ = '', leafy = false; const leafOnce = () => { if (!leafy) { leafy = true; leaves(); pinkBalcony(); sorted(); } }; ctx.lightBaked = false;
  ctx.rebakeLight = () => { baked = false; };   // если мебель переставили
  const level = () => { const low = ctx.quality === 'low', t = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; setLite(low);
    if (renderer.shadowMap.type !== t) { renderer.shadowMap.type = t; scene.traverse(o => { if (o.material) for (const m of [o.material].flat()) m.needsUpdate = true; }); renderer.shadowMap.needsUpdate = true; } pooled = -1; };
  ctx.on('quality', level); level();
  // Смена качества пересобирает все шейдеры. Чтобы игра не вставала, ui.js сначала зовёт это и ждёт: нужный вариант соберётся в фоне
  ctx.prepareQuality = async q => { const low = q === 'low'; if (low === (ctx.quality === 'low') || !ctx.precompile) return; const t = renderer.shadowMap.type, need = renderer.shadowMap.needsUpdate;
    let done; setLite(low); renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; try { done = ctx.precompile(scene, low); } finally { setLite(!low); renderer.shadowMap.type = t; renderer.shadowMap.needsUpdate = need; } await done; };
  // Свет печём ещё под обложкой, по таймеру: запекание по кадрам на медленной машине шло 10 секунд, и всё это время комната была плоской.
  // Не успели до открытия: renderFrame допечёт порциями, а до конца видно приближение (roughBake в materials.js)
  const early = () => { if (baked) return; baked = true; bakeQ = ctx.quality; baker.start(bakeQ);
    const go = () => { if (ctx.ready || !baked || ctx.lightBaked !== false) return; if (baker.run(4)) setTimeout(go, 12); else { dirty = true; step(0); } }; go(); };
  ctx.on('resize', () => { if (!ctx.ready) { leafOnce(); baker.prep(ctx.quality); post.prep(ctx.quality); early(); } }); // main.js зовёт resize, когда все модули загружены и ui.js уже выбрал качество, а обложка ещё закрыта
  ctx.on('quality', () => { if (bakeQ === 'low' && ctx.quality !== 'low') baked = false; });
  let bt = 0, bn = 1; // порция запекания подстраивается под длину кадра
  const portion = () => { const n = performance.now(), d = n - bt; bt = n; return bn = clamp(bn * (d < 22 ? 1.3 : d > 32 ? .6 : 1), .5, 10); };
  ctx.renderFrame = () => {
    cull();
    if (!baked) { baked = true; bakeQ = ctx.quality; baker.start(bakeQ); leafOnce(); }
    if (ctx.lightBaked === false && !baker.run(portion())) dirty = true, step(0);
    post(); };

  // рамы, кирпич и вагонка балкона (shell.js) комнатного света не знают: розовый отсвет из окна общей добавляем им здесь
  const pinkBalcony = () => scene.traverse(o => { const m = o.material; if (!m || !['shell:frame', 'shell:brick', 'shell:slat'].includes(o.name) || seen.has(m)) return; seen.add(m); const W = U.uWinP.value[windowsLit.findIndex(w => w.win === 'common')], base = m.onBeforeCompile, key = o.name + ':pink';
    m.onBeforeCompile = (q, r) => { base.call(m, q, r); q.uniforms.uPink = uPink;
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPk, vPn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPk=(modelMatrix*vec4(position,1.)).xyz; vPn=normal;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPk, vPn; uniform vec3 uPink;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(uPink.r>.0005&&vPk.z<.01&&!(vPn.z<-.5&&vPk.z<${(BALCONY.z0 + .02).toFixed(3)})){ vec3 d=vec3(${W.x.toFixed(3)},${W.y.toFixed(3)},.05)-vPk; float k=dot(d,d); totalEmissiveRadiance+=diffuseColor.rgb*uPink*((max(dot(normalize(vPn),d)*inversesqrt(k),0.)+.22)/(k+.5)); }`); };
    m.customProgramCacheKey = () => key; m.needsUpdate = true; });
  // листва насквозь: крона против солнца светится жёлто-зелёным
  const seen = new Set();
  function leaves() { scene.traverse(o => { const m = o.material; if (o.isInstancedMesh && o.castShadow && m.isMeshLambertMaterial) { o.computeBoundingBox(); if (o.boundingBox.max.x - o.boundingBox.min.x > 20) yard.push(o); } if (m?.isMeshLambertMaterial && m.alphaTest && m.side === THREE.DoubleSide) ctx.litLeaves(m); }); }
  ctx.litLeaves = m => { if (seen.has(m)) return m; seen.add(m); // для крон, которые появляются позже
    const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (q, r) => { base.call(m, q, r); q.fragmentShader = q.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { vec3 Ls=directionalLights[0].direction, Vv=normalize(vViewPosition); float bk=max(-dot(normal,Ls),0.), thr=pow(max(dot(-Vv,Ls),0.),3.);
        reflectedLight.directDiffuse+=(directLight.color*.75+directionalLights[0].color*.25)*diffuseColor.rgb*vec3(1.15,1.2,.45)*(bk*.22+thr*.45); }
      #endif`); }; m.customProgramCacheKey = () => key + ':thru'; m.needsUpdate = true; return m; };

  // ---------- пресеты ----------
  ctx.presets = presets; let tr = null, own = false, sunT = 0, tickT = 0;
  const emit = () => { own = true; try { ctx.emit('state'); } finally { own = false; } };
  ctx.applyPreset = (id, sec = 2.5) => {
    const p = presets.find(q => q.id === id); if (!p) return false; const s = p.state;
    for (const r in state.lamps) state.lamps[r] = !!s.lamps[r];
    state.magenta = s.magenta; state.garland = s.garland; state.preset = id;
    let dh = ((s.hour - state.hour) % 24 + 24) % 24; if (dh > 12) dh -= 24;
    tr = { t: 0, sec: Math.max(sec, .001), last: 0, s, h0: state.hour, dh, w0: state.warmth, b0: state.brightness, c0: state.clouds };
    dirty = true; emit(); return true;
  };
  ctx.on('state', () => { dirty = true; if (!own) { tr = null; state.preset = null; } });

  // Ход времени: state.pace, игровых часов в секунду. Меню останавливает его, а в комнате время общее и идёт всегда.
  // state.flow: сколько натикало само; по нему room.js отличает ход часов от передвинутых стрелок.
  function flow(dt) { const p = ctx.player; if (tr || !(state.pace > 0) || !p?.active || p.paused && !ctx.room?.on) return;
    const d = dt * state.pace; state.hour = ((state.hour + d) % 24 + 24) % 24; state.flow = (state.flow ?? 0) + d;
    if ((sunT += dt) > .25) { sunT = 0; dirty = true; }                                    // солнце и небо
    if ((tickT += dt) > 2) { tickT = 0; state.preset = null; emit(); } }                   // окна, фонари, настройки
  function step(dt) {
    frame++; flow(dt);
    if (tr) { tr.t = Math.min(tr.t + dt / tr.sec, 1); const k = sst(tr.t, 0, 1), end = tr.t >= 1;
      state.hour = end ? tr.s.hour : ((tr.h0 + tr.dh * k) % 24 + 24) % 24;
      state.warmth = lerp(tr.w0, tr.s.warmth, k); state.brightness = lerp(tr.b0, tr.s.brightness, k); state.clouds = lerp(tr.c0, tr.s.clouds, k);
      dirty = true; if (end) tr = null; if (end || (tr.last += dt) > .1) { if (tr) tr.last = 0; emit(); } }
    for (const l of lights) { const t = isOn(l) ? 1 : 0; if (l.lvl !== t) { l.lvl = Math.abs(t - l.lvl) < .01 ? t : l.lvl + (t - l.lvl) * Math.min(1, dt * 9); dirty = true; } }
    // двери из shell.js: k 0..1, следим сами, вызывать setDoor им не нужно
    if (ctx.doors) for (let i = 0; i < PORTALS.length; i++) { const D = ctx.doors[PORTALS[i].id]; if (D && D.k >= 0 && U.uDoor.value[i] !== D.k) { U.uDoor.value[i] = D.k; updateSee(); dirty = true; } }
    const p = camera.position, m = mode === 'flat' ? .25 : 0;
    const nm = inBox(BOX.flat, p, m) ? 'flat' : inBox(BOX.stair, p, mode === 'stair' ? .25 : 0) ? 'stair' : 'house';
    // Двор и подъезд всегда под настоящим солнцем, комнаты под условным. Снаружи комнаты тоже видны под настоящим.
    const was = mode; if (nm !== mode) { mode = nm; art = nm !== 'house'; dirty = true; }
    if (dirty) { dirty = false; recompute(); }
    U.uSunD.value.copy(dir); U.uSunR.value.copy(dirR); U.uRoomSun.value = art ? 1 : 0;
    // пока солнце едет, тень считаем раз в 3 кадра, двор из квартиры реже
    if (art && (nm !== was && (nm === 'flat' || was === 'house') || sunA.shadow.mapSize.x !== sizeA() || frame - fitA >= 3 && appA.dot(dir) < .9999985)) fitShadow(true);
    if (was === 'flat' && nm !== 'flat' || sun.shadow.mapSize.x !== sizeB() || mode !== 'flat' && (ctx.shadowBoxDirty || (ctx.shadowBox || null) !== (boxed || null)) || frame - fitB >= (mode === 'flat' ? 12 : 3) && appB.dot(dirR) < .9999985) fitShadow(false);
    // глаз привыкает около секунды: улица, балкон, подъезд, комната
    const tgt = mode === 'flat' ? (p.z < -.02 ? .28 : 1) : mode === 'stair' ? .8 : 0; inside = inside === null || frame < 3 ? tgt : inside + (tgt - inside) * Math.min(1, dt * 3);
    if (Math.abs(tgt - inside) < .002) inside = tgt;
    const er = mode === 'flat' && p.z > 0 ? roomAt(p) : null, et = er ? eyeOf[roomIndex(er.part ?? er.id)] : 1; eye = frame < 3 ? et : eye + (et - eye) * Math.min(1, dt * 2);
    renderer.toneMappingExposure = lerp(expOut, expIn * eye, inside); const out = 1 - inside, od = out * dayK;
    sunA.color.copy(sunC); sunA.intensity = sunI; U.uSunA.value.copy(sunC).multiplyScalar(sunI); sun.intensity = sunI * (1 + .35 * od); sun.color.copy(sunC); sun.color.g *= 1 - .05 * od; sun.color.b *= 1 - .20 * od; sky.material.uniforms.uFresh.value = od; scene.fog.density = fogIn * (1 - .4 * dayK * (1 - out) + .6 * od) * (ctx.fogK ?? 1);
    hemi.color.copy(hemiC).lerp(hemiB, out); hemi.groundColor.copy(hemiG).lerp(hemiD, out); // вид за окном: из глубины комнаты чуть пересвечен, у самого окна глаз уже привык к улице
    let wd = 9; if (mode === 'flat') for (const W of U.uWinP.value) wd = Math.min(wd, W.distanceTo(p));
    viewK = mode === 'flat' ? 1 + (lerp(-.55, .2, sst(wd, .6, 4)) * (1 - .6 * cover)) * dayK * sst(inside, .45, 1) : 1;
    const lowV = ctx.quality === 'low' ? viewK : 1; sky.material.uniforms.uBoost.value = lowV; hemi.intensity = hemiIn * (1 + 1.05 * od) * lowV;
    sky.material.uniforms.uT.value += dt * .0012; const du = dust.material.uniforms; du.uT.value += dt; du.uPx.value = renderer.domElement.height * .7 * (ctx.quality === 'low' ? 1 : ctx.renderScale || 1);
  }
  // Камера меню пользуется теми же лампами и отсечением комнат. Часы и выключатели не трогаем.
  ctx.on('lobbyLight', view => {
    lobby = !!view; camera = view || ctx.camera;
    for (const l of lights) if (['common', 'denis', 'vlad'].includes(l.o.room)) l.lvl = isOn(l) ? 1 : 0;
    inside = null; eye = 1; dirty = true; ctx.shadowsDirty();
    step(0);
  });
  ctx.renderLobby = () => { cull(); lookRooms(); drawScene(); };
  ctx.updaters.push(step); step(0);
  ctx.lightReady = true;
}
