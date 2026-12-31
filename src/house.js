// ДОМ СНАРУЖИ, ПОДЪЕЗД, ДВОР, УЛИЦА, ДАЛЬНИЙ ФОН. Размеры только из plan.js.
// Двор: z<0 (сюда выходит балкон), улица: z>12.62 (сюда выходит окно Дениса).
import * as THREE from 'three';
import { bakeShader, NOISE, indoor, fit, once } from './materials.js';
import * as DIST from './district-data.js';
import { BLD, SECTIONS, STAIR, STOREY, PLINTH, FLOORS, FLOOR, YF, H, TOP, SILL, HEAD, OPENINGS, floorY, SHOP } from './plan.js';

// ---------- мелочи ----------
let sd = 1962; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
const rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
// четырёхугольник, который сам выбирает обход под нормаль
function q4(b, p, q, r, s, n, c) {
  const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2];
  const d = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2];
  d >= 0 ? b.quad(p, q, r, s, n, c) : b.quad(p, s, r, q, n, c);
}
const nrm = (p, q, r) => { const n = V(...q).sub(V(...p)).cross(V(...r).sub(V(...p))).normalize(); return [n.x, n.y, n.z]; };
// прямоугольник минус дырки -> список прямоугольников
function cut(u0, u1, v0, v1, holes) {
  const vs = [...new Set([v0, v1, ...holes.flatMap(h => [h.v0, h.v1])])].filter(v => v >= v0 && v <= v1).sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < vs.length; i++) {
    const a = vs[i], b = vs[i + 1]; if (b - a < 1e-4) continue;
    let u = u0; const row = holes.filter(h => h.v0 < b - 1e-4 && h.v1 > a + 1e-4).sort((p, q) => p.u0 - q.u0);
    for (const h of row) { if (h.u0 > u + 1e-4) out.push([u, h.u0, a, b]); u = Math.max(u, h.u1); }
    if (u < u1 - 1e-4) out.push([u, u1, a, b]);
  }
  return out;
}
// плоскость фасада: u вдоль, v вверх, d наружу
const faceZ = (z, s) => ({ P: (u, v, d = 0) => [u, v, z + s * d], n: [0, 0, s], un: [1, 0, 0] });
const faceX = (x, s) => ({ P: (u, v, d = 0) => [x + s * d, v, u], n: [s, 0, 0], un: [0, 0, 1] });
// фасад по двум точкам на карте [x, z]; c: точка внутри дома, от неё наружу; oy: высота нулевого этажа
const faceAB = (A, B, c, oy = 0) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, 0, (B[1] - A[1]) / L]; let n = [-u[2], 0, u[0]]; if ((A[0] - c[0]) * n[0] + (A[1] - c[1]) * n[2] < 0) n = [u[2], 0, -u[0]];
  return { P: (k, v, d = 0) => [A[0] + u[0] * k + n[0] * d, v + oy, A[1] + u[2] * k + n[2] * d], n, un: u, L, rot: true }; };
const neg = a => a.map(v => -v);
const fq = (b, f, u0, u1, v0, v1, d, c) => q4(b, f.P(u0, v0, d), f.P(u1, v0, d), f.P(u1, v1, d), f.P(u0, v1, d), f.n, c);
function fb(b, f, u0, u1, v0, v1, d0, d1, c) {
  if (f.rot) { const P = f.P; fq(b, f, u0, u1, v0, v1, d1, c); q4(b, P(u0, v1, d0), P(u1, v1, d0), P(u1, v1, d1), P(u0, v1, d1), [0, 1, 0], c); q4(b, P(u0, v0, d0), P(u1, v0, d0), P(u1, v0, d1), P(u0, v0, d1), [0, -1, 0], c);
    for (const [u, n] of [[u0, neg(f.un)], [u1, f.un]]) q4(b, P(u, v0, d0), P(u, v0, d1), P(u, v1, d1), P(u, v1, d0), n, c); return; }
  const p = f.P(u0, v0, d0), q = f.P(u1, v1, d1), m = (i, g) => Math[g](p[i], q[i]);
  b.box(m(0, 'min'), m(1, 'min'), m(2, 'min'), m(0, 'max'), m(1, 'max'), m(2, 'max'), c);
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// сколько окон горит: вечер, глубокая ночь, утро
const nightAt = h => Math.max(smooth(19.6, 21.4, h) * (1 - .45 * smooth(23, 24, h)), (1 - smooth(4.6, 6.2, h)) * .55);

export default async function (ctx) {
  // сборка шагами: если шаг занял больше 20 мс, отдаём ход странице. Не таймером: в фоновой вкладке таймеры ждут по секунде
  const chan = new MessageChannel(); let until = performance.now() + 20;
  const tick = () => performance.now() < until ? null : new Promise(ok => { chan.port1.onmessage = () => { until = performance.now() + 20; ok(); }; chan.port2.postMessage(0); });
  const { mats, Batch, scene, colliders, surfaces } = ctx;
  const B = {}; for (const k of ['facade', 'red', 'ext', 'pane', 'paneLit', 'paint', 'glass', 'roof', 'far', 'white', 'bulb', 'stone', 'det', 'car']) B[k] = new Batch();
  const col = (x0, x1, y0, y1, z0, z1, o) => { const c = { x0, x1, y0, y1, z0, z1, ...o }; colliders.push(c); return c; };

  // ---------- свои материалы ----------
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = once(new THREE.CanvasTexture(fit(c))); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  // ---------- узоры на GLSL, запекаются один раз ----------
  const bake = async (glsl, w, h, mx, my, data) => { await tick(); return bakeShader(ctx.renderer, glsl, { w, h, mx, my, data }); };
  const BRICK = `vec3 brick(vec2 uv, vec2 n, vec2 sz, vec3 a, vec3 b, vec3 mort, float gap){ // n: кирпичей в тайле, sz: размер в метрах
    float row=floor(uv.y*n.y); vec2 q=vec2(uv.x*n.x+.5*mod(row,2.),uv.y*n.y), id=vec2(mod(floor(q.x),n.x),row), f=fract(q);
    float wob=(noise(uv*n*4.,n*4.)-.5)*.006; vec2 d=min(f,1.-f)*sz; float e=min(d.x,d.y)+wob; vec2 h=hash22(id,n);
    vec3 c=mix(a,b,h.x)*(.86+.24*h.y); if(h.y>.93) c*=.84;
    c*=.90+.20*fbm(uv*n*2.,n*2.,4); c*=1.-.25*step(.86,noise(uv*n*9.,n*9.));
    c*=.88+.12*smoothstep(gap,gap+.012,e); return mix(mort*(.85+.3*noise(uv*n*7.,n*7.)),c,smoothstep(gap-.002,gap+.002,e)); }`;
  const T = {
    facade: await bake(BRICK + 'vec3 pattern(vec2 uv){ return brick(uv,vec2(12.,18.),vec2(.25,.144),vec3(.73,.63,.47),vec3(.61,.52,.39),vec3(.38,.34,.28),.005); }', 1024, 1024, 3, 2.6),
    stone: await bake('vec3 pattern(vec2 uv){ vec2 q=uv*vec2(6.,8.)+.35*vec2(noise(uv*12.,vec2(12.)),noise(uv*12.+5.,vec2(12.))); vec3 v=voronoi(q,vec2(6.,8.)); vec3 c=mix(vec3(.42,.33,.27),vec3(.60,.50,.42),v.z)*(.72+.5*fbm(uv*24.,vec2(24.),4)); return mix(vec3(.30,.27,.24),c,smoothstep(.02,.09,v.y-v.x)); }', 512, 512, 2.4, 2.4),
    white: await bake(BRICK + 'vec3 pattern(vec2 uv){ vec3 c=brick(uv,vec2(8.,24.),vec2(.25,.0833),vec3(.88,.87,.83),vec3(.82,.81,.78),vec3(.62,.61,.58),.004); return mix(c,vec3(.60,.50,.42),.55*smoothstep(.86,.90,noise(uv*31.,vec2(31.)))); }', 512, 512, 2, 2),
    red: await bake(BRICK + 'vec3 pattern(vec2 uv){ return brick(uv,vec2(8.,24.),vec2(.25,.0833),vec3(.64,.33,.23),vec3(.52,.25,.18),vec3(.52,.46,.39),.005); }', 512, 512, 2, 2),
    asphalt: await bake(`vec3 pattern(vec2 uv){ vec3 v=voronoi(uv*230.,vec2(230.)); float g=mix(.45,.53,v.z)*(.92+.08*smoothstep(.0,.5,v.y-v.x)); g*=.90+.20*fbm(uv*5.,vec2(5.),5); g*=1.+.10*step(.985,hash21(floor(uv*420.))); return g*vec3(.97,1.,1.03); }`, 1024, 1024, 5, 5),
    sand: await bake('vec3 pattern(vec2 uv){ float n=fbm(uv*6.,vec2(6.),5), s=hash21(floor(uv*400.)); vec3 c=mix(vec3(.74,.64,.47),vec3(.85,.76,.60),n)*(.90+.16*s); vec3 v=voronoi(uv*46.,vec2(46.)); return c*(1.-.28*step(.86,v.z)*smoothstep(.22,.14,v.x)); }', 512, 512, 4, 4),
    grass: await bake(`float blade(vec2 uv, vec2 n, float k){ vec2 q=uv*n; q.x+=.6*sin(uv.y*6.2832*3.+k)+.8*noise(uv*24.,vec2(24.)); return noise(q+k*19.,n); }
      vec3 pattern(vec2 uv){ float b=.55*blade(uv,vec2(360.,90.),0.)+.45*blade(uv,vec2(480.,140.),1.), m=fbm(uv*4.,vec2(4.),4);
      vec3 c=mix(vec3(.25,.35,.13),vec3(.55,.66,.30),smoothstep(.2,.8,b)); c=mix(c,vec3(.60,.62,.34),.35*smoothstep(.55,.8,m)); vec3 v=voronoi(uv*26.,vec2(26.)); return mix(c*(.82+.3*m),vec3(.93,.90,.62),step(.93,v.z)*smoothstep(.10,.06,v.x)); }`, 1024, 1024, 5, 5),
    pave: await bake('vec3 pattern(vec2 uv){ vec2 n=vec2(8.), q=uv*n, f=fract(q), h=hash22(q,n); float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*.25; vec3 c=vec3(.66,.64,.60)*(.92+.13*h.x)*(.92+.15*fbm(uv*32.,vec2(32.),4)); return mix(vec3(.42,.41,.35),c,smoothstep(.003,.008,e+.004*(noise(uv*60.,vec2(60.))-.5))); }', 512, 512, 2, 2),
    slate: await bake('vec3 pattern(vec2 uv){ float w=.5-.5*cos(uv.x*6.2832*16.), row=fract(uv.y*2.), g=.55+.45*w; g*=mix(.55,1.,smoothstep(0.,.05,row)); g*=.80+.32*fbm(uv*vec2(8.,5.),vec2(8.,5.),5); return vec3(g)*mix(vec3(1.),vec3(.86,.95,.80),smoothstep(.6,.8,fbm(uv*7.+3.,vec2(7.),4))); }', 512, 512, 2.4, 3.2),
    // пятна для крупного масштаба: r, b облака, g потёки; 16 клеток шума на тайл
    mac: await bake('vec3 pattern(vec2 uv){ return vec3(fbm(uv*16.,vec2(16.),3),noise(uv*16.+5.,vec2(16.)),fbm(uv*16.+40.,vec2(16.),3)); }', 256, 256, 1, 1, true),
    // асфальт крупно, тайл 16 м: r длинные трещины, g тон заплатки (.5 обычный), b её шов
    wear: await bake(`vec3 pattern(vec2 uv){ vec2 w=.1*vec2(noise(uv*21.,vec2(21.)),noise(uv*21.+7.,vec2(21.))); vec3 c=voronoi(uv*5.+5.*w*.32,vec2(5.)); float cr=1.-smoothstep(.002,.009,c.y-c.x);
      vec2 pc=uv*vec2(4.,5.), id=floor(pc), f=fract(pc), h=hash22(id,vec2(4.,5.)), h2=hash22(id+31.,vec2(4.,5.)), lo=.08+.2*h2, hi=vec2(.55)+.38*h2.yx, d=min(f-lo,hi-f)*vec2(4.,3.2)+(noise(uv*90.,vec2(90.))-.5)*.1; float e=min(d.x,d.y), on=step(h.x,.24);
      return vec3(cr,.5+on*smoothstep(0.,.02,e)*mix(-.3,.2,step(.5,h.y)),on*(1.-smoothstep(0.,.04,abs(e)))); }`, 1024, 1024, 1, 1, true),
    // дальние дома: одно окно на тайл 3 x 2.8 м; разнообразие добавляет шейдер по номеру ячейки
    far: await bake('float bx(vec2 p, vec2 a, vec2 b){ vec2 s=step(a,p)*step(p,b); return s.x*s.y; } vec3 pattern(vec2 uv){ vec2 p=uv; vec3 c=vec3(.97)*(1.-.12*step(.965,p.y)-.08*step(.985,p.x)); c=mix(c,vec3(.95,.94,.91),bx(p,vec2(.20,.24),vec2(.80,.80))); float g=bx(p,vec2(.25,.29),vec2(.475,.75))+bx(p,vec2(.515,.29),vec2(.75,.75)); return mix(c,vec3(.40,.47,.51),g); }', 128, 128, 3, 2.8),
    farWin: await bake('float bx(vec2 p, vec2 a, vec2 b){ vec2 s=step(a,p)*step(p,b); return s.x*s.y; } vec3 pattern(vec2 p){ return vec3(bx(p,vec2(.25,.29),vec2(.475,.75))+bx(p,vec2(.515,.29),vec2(.75,.75))); }', 128, 128, 3, 2.8, true),
  };
  // ---------- вставки в шейдер материалов ----------
  const uTime = { value: 0 }, uOn = { value: 0 }, uMac = { value: T.mac }, uMask = { value: null }, uRoad = { value: null }, uAsp = { value: T.asphalt }, uPav = { value: T.pave }, uSnd = { value: T.sand }, uWear = { value: T.wear }, uDay = { value: 1 }, uLamp = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) };
  // оранжевые фонари двора и плафон нашего подъезда: свет считается в шейдере, без настоящих источников (IMG_7410)
  const LAMP = `vec3 lampLit(vec3 p, vec3 n){ float s=0.; for(int i=0;i<4;i++){ vec3 d=uLamp[i].xyz-p; float q=dot(d,d); s+=uLamp[i].w*max(0.,dot(n,d)*inversesqrt(q)*.8+.2)/(1.+q*(i==3?.55:.030))*(i==3?max(uOn,.55):uOn); } return vec3(1.,.56,.17)*s; }\n`;
  const LIT = ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*lampLit(vHP,normalize(vHN));'];
  function patch(m, key, frag, vert = '') { // frag: пары [якорь, код после него]
    m.onBeforeCompile = q => { Object.assign(q.uniforms, { uTime, uOn, uMac, uMask, uRoad, uAsp, uPav, uSnd, uWear, uDay, uLamp });
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP, vHN; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 hp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nhp=instanceMatrix*hp;\n#endif\nvHP=(modelMatrix*hp).xyz; vHN=normal;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP, vHN; uniform float uOn, uDay; uniform vec4 uLamp[4]; uniform sampler2D uMac;\n' + LAMP + NOISE);
      for (const [at, code] of frag) q.fragmentShader = q.fragmentShader.replace(at, at + '\n' + code); };
    m.customProgramCacheKey = () => 'house:' + key; m.needsUpdate = true; return m; }
  // крупные пятна по мировым координатам: узор не повторяется на длинной стене и на газоне
  const at = '#include <map_fragment>';
  const WALLFX = `vec2 wq=vec2(abs(vHN.x)>.5?vHP.z:vHP.x,vHP.y)+64.; float wn=texture2D(uMac,wq*.35/16.).r, ws=texture2D(uMac,vec2(wq.x*2.6,wq.y*.22)/16.).g;
    diffuseColor.rgb*=.86+.26*wn; diffuseColor.rgb*=1.-.16*smoothstep(.55,.85,ws); diffuseColor.rgb*=mix(.80,1.,smoothstep(.5,2.4,vHP.y+wn));`;
  for (const [k, fx] of [['facade', WALLFX], ['red', WALLFX]]) { mats[k].map?.dispose(); mats[k].map = T[k]; patch(mats[k], k, [[at, fx], LIT]); }
  // горящее окно: шторы складками, у каждого окна свой оттенок
  patch(mats.paneLit, 'lit', [['#include <emissivemap_fragment>', `vec2 pc=hash22(floor(vColor.rg*4096.)+floor(vec2(vHP.x*.4+vHP.z*.4+200.,vHP.y/2.85*2.)));
    float pu=vHP.x+vHP.z, fold=.80+.20*sin(pu*34.+3.*sin(pu*5.)); totalEmissiveRadiance*=mix(vec3(1.),vec3(1.,.80,.56),pc.x)*mix(1.,fold,step(.4,pc.y))*(.55+.45*pc.y);`]]);
  // краска подъезда: набел валиком на стенах, стёртая середина ступеней и грязь по краям
  const stairPaint = () => { const m = indoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 })), o = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (q, g) => { o.call(m, q, g); q.uniforms.uMac = uMac; q.uniforms.uWear = uWear; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvON=normal;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vON; uniform sampler2D uMac, uWear;').replace('#include <color_fragment>', `#include <color_fragment>
        vec2 kq=abs(vON.y)>.5?vWP.xz:vec2(abs(vON.x)>.5?vWP.z:vWP.x,vWP.y); vec3 k1=texture2D(uMac,kq*.09).rgb, k2=texture2D(uMac,kq*.55+.3).rgb;
        if(vON.y>.5){ float w=smoothstep(.42,.08,abs(abs(vWP.x)-.6)+(k2.r-.5)*.5); diffuseColor.rgb*=mix(.74,1.22,w)*(.72+.56*k2.b); }
        else if(abs(vON.y)<.1){ float st=texture2D(uMac,vec2(kq.x*.42,kq.y*.05)).g, cr=texture2D(uWear,kq*.11+.17).r; // пятна, потёки, волосяные трещины, затёртости от рук и плеч
          diffuseColor.rgb*=(.80+.34*k1.r)*(1.-.12*smoothstep(.55,.82,st)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.75,.68),smoothstep(.56,.76,k2.b*.6+k1.g*.5)*.55); diffuseColor.rgb*=1.-.38*cr*smoothstep(.42,.6,k1.b); }
        else if(vON.y<-.5) diffuseColor.rgb*=(.88+.2*k1.r)*(1.-.10*smoothstep(.6,.75,k2.r));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(abs(vON.y)<.1){ float h=texture2D(uMac,kq*.30).r*.012+texture2D(uMac,kq*1.3).b*.0035; vec3 dx=dFdx(vViewPosition), dy=dFdy(vViewPosition), r1=cross(dy,normal), r2=cross(normal,dx); float d=dot(dx,r1);
          normal=normalize(abs(d)*normal+sign(d)*(dFdx(h)*r1+dFdy(h)*r2)*1.6); }`); };
    m.customProgramCacheKey = () => key.call(m) + ':stairs'; return m; };
  const own = { paint: stairPaint(),
    bulb: new THREE.MeshBasicMaterial({ color: '#ffd59a' }), // плафон над нашей дверью горит всегда
    stone: patch(new THREE.MeshStandardMaterial({ map: T.stone, vertexColors: true, roughness: 1 }), 'stone', [[at, WALLFX], LIT]),
    white: patch(new THREE.MeshStandardMaterial({ map: T.white, vertexColors: true, roughness: .95 }), 'white', [[at, WALLFX], LIT]),
    // бетон, штукатурка, жесть: пятна и потёки по мировым координатам, чтобы крупные плоскости не были гладкими
    ext: patch(mats.ext.clone(), 'ext', [[at, `vec3 an=abs(vHN); vec2 eq=(an.y>.6?vHP.xz:vec2(an.x>an.z?vHP.z:vHP.x,vHP.y))+64.; float e1=texture2D(uMac,eq*.9/16.).r, e2=texture2D(uMac,eq*4.3/16.).b, e3=an.y>.6?.5:texture2D(uMac,vec2(eq.x*3.1,eq.y*.28)/16.).g;
      diffuseColor.rgb*=(.84+.26*e1)*(.93+.14*e2)*(1.-.15*smoothstep(.55,.85,e3)); diffuseColor.rgb*=1.-.16*smoothstep(.66,.8,e1*.6+e2*.4);`], LIT]),
    car: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }), 'car', [[at, 'float cg=1.-step(.004,distance(vColor.rgb,vec3(.0437,.0612,.0762)));'], ['#include <emissivemap_fragment>', `vec3 cv=normalize(vHP-cameraPosition), cn=normalize(cross(dFdx(vHP),dFdy(vHP))); if(dot(cn,cv)>0.) cn=-cn; float ch=length(vHN)-1.; /* высота над землёй: борт выпуклый, низ смотрит на асфальт, верх на небо */
      if(abs(cn.y)<.75) cn=normalize(cn+vec3(0.,mix(clamp((ch-.62)*1.25,-.6,.45),clamp((ch-1.02)*.9,-.1,.4),cg),0.)); vec3 cr=reflect(cv,cn);
      float cf=mix(.15,.38,cg)+mix(.65,.6,cg)*pow(1.-abs(dot(cv,cn)),4.), sil=.10+.26*texture2D(uMac,vec2(atan(cr.x,cr.z)*.7,.3)).r, up=smoothstep(sil-.03,sil+.04,cr.y), dn=smoothstep(.02,-.10,cr.y);
      vec3 sky=mix(vec3(.66,.72,.77),vec3(.20,.36,.62),smoothstep(.1,.85,cr.y)), env=mix(mix(vec3(.10,.115,.075),sky,up),vec3(.17,.17,.165),dn);
      diffuseColor.rgb*=1.-.22*texture2D(uMac,vHP.xz*.4+vHP.y*.7).r; totalEmissiveRadiance+=env*cf*uDay+vec3(1.,.6,.25)*uOn*.05*cf;`], LIT]),
    // стёкла соседей: отражают небо и кроны напротив, каждое окно чуть под своим углом
    pane: patch(mats.pane.clone(), 'pane', [['#include <emissivemap_fragment>', `vec3 wv=normalize(vHP-cameraPosition), wn=normalize(vHN); vec2 wt=hash22(floor(vec2(vHP.x+vHP.z,vHP.y)*vec2(.9,.7)+300.))-.5; wn=normalize(wn+.09*vec3(wt.x,wt.y,wt.x)); vec3 wr=reflect(wv,wn);
      float fr=.16+.84*pow(1.-abs(dot(wv,wn)),4.), tr=smoothstep(-.02,.10,wr.y-.16-.30*texture2D(uMac,vec2(atan(wr.x,wr.z)*.6,wr.y*.5)).r+.0); vec3 sk=mix(vec3(.62,.70,.76),vec3(.24,.40,.66),smoothstep(.05,.8,wr.y));
      totalEmissiveRadiance+=mix(vec3(.07,.09,.05),sk,tr)*fr*uDay;`]]),
    roof: new THREE.MeshStandardMaterial({ map: T.slate, vertexColors: true, roughness: .85 }),
    // дальние окна: цвет стекла, лоджии и свет зависят от номера ячейки; вечером зажигаются по одному
    far: patch(new THREE.MeshStandardMaterial({ map: T.far, vertexColors: true, roughness: .9, emissive: '#ffffff', emissiveMap: T.farWin, emissiveIntensity: .9 }), 'far', [
      [at, `vec2 fc=floor(vMapUv)+2048.; fc+=vec2(abs(vHN.x)>.5?911.:0.,vHN.x+vHN.z>0.?377.:0.); vec2 fh=hash22(fc), ff=fract(vMapUv); float side=step(abs(vHN.y),.5);
       diffuseColor.rgb*=1.-.22*step(.72,fh.x)*step(.24,ff.y)*step(ff.y,.8)*side; float lg=step(.5,hash21(vec2(floor(fc.x/2.),7.)))*step(ff.y,.24)*step(.08,ff.x)*step(ff.x,.92)*side; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*mix(vec3(.70,.74,.78),vec3(.86,.72,.56),fh.y),lg);`],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance*=step(fh.y,uOn*.42)*mix(vec3(1.,.66,.34),vec3(.86,.92,1.),step(.8,fh.x))*(.6+.6*fh.x)*side;']]),
  };
  const nightLights = () => { const k = nightAt(ctx.state.hour); mats.paneLit.emissiveIntensity = 1.35 * k; uOn.value = k; const h = ctx.state.hour; uDay.value = smooth(4.8, 7.5, h) * (1 - smooth(19, 21.4, h)); };
  ctx.updaters.push(dt => { uTime.value += dt; });
  ctx.on('state', nightLights); nightLights();

  await tick();
  // ================= РЕЛЬЕФ =================
  // Бастионная по OSM: у дома прямая, к западу и востоку плавно уходит в сторону склона. В игре ось проезжей части на z 27.3.
  const streetZ = ctx.streetZ = x => { const K = [[-485, 163], [-433, 141], [-370, 115], [-308, 89], [-240, 61], [-210, 48], [-182, 36.5], [-161, 30], [-130, 27.3], [126, 27.3], [150, 29], [172, 42], [192, 68], [213, 90], [248, 106], [304, 131], [352, 160], [422, 232], [500, 300]]; let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; const n = K.length, P = j => K[Math.max(0, Math.min(n - 1, j))], [a, b] = [P(i), P(i + 1)], m = j => P(j)[1] === 27.3 && (j === 8 || j === 9) ? 0 : (P(j + 1)[1] - P(j - 1)[1]) / (P(j + 1)[0] - P(j - 1)[0]), L = b[0] - a[0], t = Math.min(1, Math.max(0, (x - a[0]) / L)), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * L * m(i) + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * L * m(i + 1); };
  const poly = (a, k) => { let x = a[0], z = a[1]; const o = [[x / k, z / k]]; for (let i = 2; i < a.length; i += 2) o.push([(x += a[i]) / k, (z += a[i + 1]) / k]); return o; };
  const HOMES = DIST.BUILD.map(b => { const p = poly(b.slice(1), 1), X = p.map(q => q[0]), Z = p.map(q => q[1]); return { l: b[0], p, bb: [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)] }; });
  // Дальний силуэт западного угла за границей прежней выборки OSM.
  HOMES.push({ l: 9, p: [[-551.3, 127.8], [-541.4, 127.8], [-541.5, 146.8], [-541.5, 152.2], [-539.1, 152.3], [-535.3, 151.0], [-473.5, 131.1], [-470.9, 130.3], [-467.4, 141.1], [-470.1, 141.9], [-531.8, 161.8], [-551.5, 161.8], [-551.4, 146.8]], bb: [-552, -467, 127, 162] });
  const WAYS = [...DIST.ROADS.map(r => ({ w: r[0] / 10, p: poly(r.slice(1), 10) })).filter(r => r.w !== 13.4), { w: 13.4, p: Array.from({ length: 65 }, (_, i) => [-490 + i * 10, streetZ(-490 + i * 10)]) }];
  WAYS.push({ w: 3.6, p: [[-471.4, 36.6], [-468.1, 22.1]] }); // съезд в переулок
  const onRoad = (x, z, r) => WAYS.some(q => { for (let i = 1; i < q.p.length; i++) { const [a, b] = q.p[i - 1], dx = q.p[i][0] - a, dz = q.p[i][1] - b, t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - a - dx * t, z - b - dz * t) < q.w / 2 + r * .8) return true; } return false; });
  ctx.district = { ranges: [], homes: HOMES.map(b => b.p), ways: WAYS };
  // Двор у дома 0, за проездом склон вверх, улица спускается к кинотеатру (EU-DEM и контуры OSM, review/yard.md).
  const lerp = (a, b, t) => a + (b - a) * t, SLOPE = [[-500, -11], [-180, -10.8], [-100, -8.2], [-75, -6.6], [-44, -4], [-34, -3], [44, .2], [55, .7], [110, 2.4], [180, 4.9], [220, 5.7], [260, 6.5], [340, 5], [500, -2]];
  const streetY = x => { let i = 0; while (i < SLOPE.length - 2 && x > SLOPE[i + 1][0]) i++; const [a, b] = [SLOPE[i], SLOPE[i + 1]]; return lerp(a[1], b[1], Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))); };
  const HILL = { x: -33.5, z: -39.6, rx: 10.5, rz: 8 };                  // площадка сразу за подстанцией, выше по склону
  const slopeY = (x, z) => { const d = Math.max(0, -9.8 - z), m = Math.min(1.15, Math.max(.42, .62 + (x + 20) * .008));
    return m * (6.4 * (1 - Math.exp(-d / 20)) + .9 * smooth(0, 3.5, d)) - 3.4 * smooth(-25, -44, x) * (1 - smooth(30, 65, d)) + 1.7 * smooth(44.5, 51, x) * (1 - .6 * smooth(0, 10, d))
      + (.18 * Math.sin(x * .31 + z * .17) + .13 * Math.sin(x * .13 - z * .41)) * smooth(3, 12, d) + 2.8 * smooth(-49, -59, z) * Math.exp(-(((x + 2) / 24) ** 2)); };
  // откос 3 м с корнями над карманом стоянки (IMG_1599) и ровная площадка перед подстанцией
  const padY = slopeY(-34.4, -12), yardY = (x, z) => { let y = slopeY(x, z); const w = smooth(14, 19, x) * (1 - smooth(37, 43, x));
    if (w) y = lerp(y, lerp(lerp(3 * smooth(-13.6, -17.8, z), 1.45 * smooth(-13.6, -13.9, z) + 1.55 * smooth(-14, -18.4, z), smooth(26.2, 28, x)) + .06 * Math.max(0, -17.8 - z), y, smooth(-19, -31, z)), w);
    return lerp(padY, y, smooth(0, 5, Math.hypot(Math.max(-40.5 - x, 0, x + 31), Math.max(-30.5 - z, 0, z + 10.5)))); };
  const hillY = yardY(HILL.x, HILL.z) + .5;
  const nearY = (x, z) => { const over = x > BLD.x0 - 1e-6 && x < BLD.x1 + 1e-6, k = Math.hypot((x - HILL.x) / HILL.rx, (z - HILL.z) / HILL.rz), y = lerp(hillY, yardY(x, z), smooth(1, 1.7, k));
    return lerp(y, streetY(x), over && z <= 0 ? 0 : smooth(-5.5, 14.5, z)) - lerp(2.6, 6.8, smooth(-6, 8, x)) * smooth(43, 57, z) * (1 - smooth(120, 200, z)); }; // дома напротив стоят ниже: из окна их крыши видны сверху (IMG_1595)
  // дальше двора: высоты Copernicus и GEDTM30 (district-data.js), вдоль нашей улицы полотно ровное
  const DG = DIST.DEM, DR = DG.rows.map(r => { let h = 0; return r.map(d => (h += d) / 10); }), bs3 = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], cl3 = (v, n) => v < 0 ? 0 : v > n ? n : v;
  const farY = (x, z) => { const u = (x - DG.x0) / DG.st, v = (z - DG.z0) / DG.st, i = Math.floor(u), j = Math.floor(v), a = bs3(u - i), b = bs3(v - j); let h = 0; for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += DR[cl3(j + q - 1, DG.h - 1)][cl3(i + p - 1, DG.w - 1)] * a[p] * b[q]; return h; };
  const landY = (x, z) => { const k = smooth(0, 50, Math.hypot(Math.max(-44 - x, 0, x - 58), Math.max(-62 - z, 0, z - 45))), w = smooth(34, 12, Math.abs(z - streetZ(x))); return k ? lerp(nearY(x, z), w ? lerp(farY(x, z), streetY(x), w) : farY(x, z), k) : nearY(x, z); };
  const span = (a, b, st, ...more) => { const o = [...more]; for (let i = 0, n = Math.round((b - a) / st); i <= n; i++) { const v = lerp(a, b, i / n); if (!more.some(m => Math.abs(m - v) < st * .3)) o.push(v); } return o.sort((p, q) => p - q); };
  const GX = [-560, -500, -460, -420, -385, -350, -320, -290, -260, -230, -200, -175, -150, -135, -120, -110, -100, -92, -85, -75, -66, -59, -53, -48, ...span(-44, 58, 2, BLD.x0, BLD.x1, -34, 0), 62, 68, 76, 86, 98, 110, 120, 130, 145, 160, 180, 200, 225, 250, 280, 320, 360, 400, 450, 500, 560];
  const GZ = [-560, -500, -440, -380, -320, -290, -260, -230, -205, -180, -165, -150, -130, -114, -102, -92, -84, -77, -71, -66, ...span(-62, 36, 2, 0, BLD.z1, -9.7, -5.5, -13.6, -13.9, -14.7, -15.7, -16.8, -17.8), 40, 46, 54, 64, 76, 84, 92, 102, 112, 126, 140, 160, 180, 205, 230, 260, 290, 320, 360, 400, 450, 500, 560];
  ctx.shopOpen = true;
  const GH = GZ.map(z => GX.map(x => landY(x, z)));
  const seek = (a, v) => { let l = 0, h = a.length - 1; while (h - l > 1) { const m = (l + h) >> 1; a[m] <= v ? l = m : h = m; } return l; };
  ctx.landGrid = { GX, GZ, landY, seekIndex: seek, land: (x, z) => land(x, z) };
  // высота ровно по треугольникам сетки: ноги не тонут и не висят. Внутри дома 0
  // супермаркет: пристройка и зал за ней на первом этаже; y пола, z0 задняя стена, top верх проёмов в стене дома
  const inShop = (x, z) => x > SHOP.x0 && x < SHOP.x1 && z > SHOP.z0;
  // вход на DY0 выше двора (ролик 2019 года): крыльцо перед дверью и пол тамбура; у магазина площадка со ступенями на три стороны
  const DY0 = .6, SF = BLD.z1 + 2.7, SX0 = 14.6, SX1 = 19, SD = 1.4;
  const gy = ctx.groundY = ctx.groundAt = (x, z) => { if (x > BLD.x0 && x < BLD.x1 && z >= 0 && z <= BLD.z1) return inShop(x, z) ? SHOP.y : Math.abs(x) < 1.12 && z < 4.7 ? DY0 : 0;
    if (z < 0 && z > -2.06 && Math.abs(x) < 1.17) return DY0 * Math.min(1, (z + 2.06) / .9);
    if (z >= SF - .1 && z < SF + 3.2 && x > SX0 - 1.8 && x < SX1 + 1.8) { const d = Math.max(SX0 - x, x - SX1, z - SF - SD, 0); return Math.max(land(x, z), SHOP.y - d / 1.5 * .7); } return land(x, z); };
  const land = (x, z) => {
    const i = seek(GX, x), j = seek(GZ, z), u = Math.min(1, Math.max(0, (x - GX[i]) / (GX[i + 1] - GX[i]))), v = Math.min(1, Math.max(0, (z - GZ[j]) / (GZ[j + 1] - GZ[j]))), a = GH[j][i], b = GH[j][i + 1], c = GH[j + 1][i + 1], d = GH[j + 1][i];
    return v > u ? a + (d - a) * v + (c - d) * u : a + (b - a) * u + (c - b) * v; };

  await tick();
  // ================= ОКНА И БАЛКОНЫ =================
  const REV = '#b5996c', FR = ['#eeece4', '#eeece4', '#f3f2ee', '#8a5b38', '#cfc7b4'];
  const PANE = ['#50606a', '#64747c', '#42525c', '#8d9797', '#a9a699', '#5a6a66'];
  function win(f, u0, u1, v0, v1, o = {}) {
    const D = -.14, fr = o.fr || pick(FR), e = B.ext, w = u1 - u0, t = .055;
    q4(e, f.P(u0, v0), f.P(u0, v1), f.P(u0, v1, D), f.P(u0, v0, D), f.un, REV); q4(e, f.P(u1, v0), f.P(u1, v1), f.P(u1, v1, D), f.P(u1, v0, D), neg(f.un), REV);
    q4(e, f.P(u0, v1), f.P(u1, v1), f.P(u1, v1, D), f.P(u0, v1, D), [0, -1, 0], REV); q4(e, f.P(u0, v0), f.P(u1, v0), f.P(u1, v0, D), f.P(u0, v0, D), [0, 1, 0], '#8b8f90');
    if (!o.door) fb(e, f, u0 - .04, u1 + .04, v0 - .03, v0, 0, .07, '#8b8f90');
    const holes = [], n = o.door ? 1 : w > .95 ? 2 : 1;
    for (let i = 0; i < n; i++) holes.push({ u0: u0 + t + i * (w - t) / n, u1: u0 + (i + 1) * (w - t) / n, v0: v0 + (o.door ? .75 : t), v1: v1 - t });
    if (n === 2 && R() < .45) { const h = holes[0]; holes.push({ ...h, v0: h.v1 - .34 }); h.v1 -= .34 + t; } // форточка
    for (const [a, b, c, d] of cut(u0, u1, v0, v1, holes)) fq(e, f, a, b, c, d, D, fr);
    const on = o.lit ?? R() < .3; fq(on ? B.paneLit : B.pane, f, u0 + .02, u1 - .02, v0 + .02, v1 - .02, D - .035, pick(PANE));
    if (o.ray) { const c = '#3f4744', T3 = .009, ln = (a, b, p, q) => { const L = Math.hypot(p - a, q - b), nx = -(q - b) / L * T3, ny = (p - a) / L * T3; q4(e, f.P(a + nx, b + ny, .03), f.P(p + nx, q + ny, .03), f.P(p - nx, q - ny, .03), f.P(a - nx, b - ny, .03), f.n, c); }; // решётка «солнышко»
      for (const v of [v0 + .02, v1 - .02]) ln(u0, v, u1, v); for (const u of [u0 + .02, u1 - .02]) ln(u, v0, u, v1); let was = null;
      for (let i = 0; i <= 8; i++) { const a = i / 8 * 1.5708, k = Math.min(w / Math.max(.001, Math.cos(a)), (v1 - v0) / Math.max(.001, Math.sin(a))); ln(u0 + .3 * Math.cos(a), v0 + .3 * Math.sin(a), u0 + k * Math.cos(a), v0 + k * Math.sin(a)); for (const q of [.3, .75]) if (i) { const b = (i - 1) / 8 * 1.5708; ln(u0 + q * Math.cos(b), v0 + q * Math.sin(b), u0 + q * Math.cos(a), v0 + q * Math.sin(a)); } } }
    else if (o.bars) for (let i = 1; i < 8; i++) fb(e, f, u0 + i * w / 8 - .008, u0 + i * w / 8 + .008, v0, v1, -.03, -.014, '#d9d9d2');
  }
  const bar = (f, u, v0, v1, d, c, t = .012) => { const p = f.P(u, 0, d); // тонкий прут, 4 грани
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = [p[0] + (x || -1) * t, 0, p[2] + (z || -1) * t], b = [p[0] + (x || 1) * t, 0, p[2] + (z || 1) * t];
      q4(B.ext, [a[0], v0, a[2]], [b[0], v0, b[2]], [b[0], v1, b[2]], [a[0], v1, a[2]], [x, 0, z], c); } };
  // тип балкона: bars, sheet, wood, pvc, siding; g — остеклён
  function balcony(f, cu, y, o) {
    const e = B.ext, a = cu - 1.49, b = cu + 1.49, D = 1.02, r = y + 1.0, c = o.c || '#7fb0cf';
    fb(e, f, a, b, y - .17, y - .02, 0, D, '#9d978b'); fb(e, f, a - .01, b + .01, y - .1, y - .02, D, D + .015, '#77736a');
    const rail = (v, t, cc) => { fb(e, f, a, b, v - t, v, D - .05, D, cc); fb(e, f, a, a + .04, v - t, v, 0, D, cc); fb(e, f, b - .04, b, v - t, v, 0, D, cc); };
    if (o.k === 'bars') {
      const cc = o.c || '#4a4c4a'; rail(r, .05, cc); rail(y + .1, .03, cc);
      for (let i = 0; i <= 22; i++) bar(f, a + .02 + i * 2.94 / 22, y, r, D - .025, cc);
      for (let i = 1; i < 7; i++) { bar(f, a + .02, y, r, i * .145, cc); bar(f, b - .02, y, r, i * .145, cc); }
    } else {
      const planks = (P, n, dir) => { for (let i = 0; i < n; i++) P(i / n, (i + 1) / n, dir); };
      const shade = i => { const q = new THREE.Color(c); q.multiplyScalar(o.k === 'wood' ? rr(.78, 1.12) : i % 2 ? .93 : 1.03); return '#' + q.getHexString(); };
      if (o.k === 'siding') planks((p, q) => { const v0 = y - .12 + p * 1.1, v1 = y - .12 + q * 1.1, s = shade(0);
        fq(e, f, a, b, v0, v1 - .012, D + .02, s); fq(e, f, a, b, v1 - .012, v1, D + .02, '#a49c86');
        for (const [u, n] of [[a, neg(f.un)], [b, f.un]]) q4(e, f.P(u, v0), f.P(u, v0, D + .02), f.P(u, v1, D + .02), f.P(u, v1), n, s), q4(e, f.P(u + (n === f.un ? .004 : 0) * f.un[0], v1 - .016), f.P(u, v1 - .016, D + .02), f.P(u, v1, D + .02), f.P(u, v1), n, '#a49c86'); }, 8);
      else planks((p, q) => { const i = Math.round(p * 24), s = shade(i); fq(e, f, a + p * 2.98, a + q * 2.98, y - .05, r, D + .01 + (o.k === 'sheet' && i % 2 ? .015 : 0), s);
        if (i < 8) { const d0 = p * 3 * D, d1 = q * 3 * D; for (const [u, n] of [[a, neg(f.un)], [b, f.un]]) q4(e, f.P(u, y - .05, d0), f.P(u, y - .05, d1), f.P(u, r, d1), f.P(u, r, d0), n, s); } }, 24);
      // изнанка парапета, чтобы сверху балкон не был дырявым
      fq(e, { P: f.P, n: neg(f.n) }, a, b, y, r, D - .01, '#8d8472'); for (const [u, n] of [[a, f.un], [b, neg(f.un)]]) q4(e, f.P(u, y), f.P(u, y, D), f.P(u, r, D), f.P(u, r), n, '#8d8472');
      rail(r + .02, .05, o.k === 'wood' ? '#6b4326' : '#d8d5cb');
    }
    const top = y + STOREY - .2;
    if (o.g) {
      const cc = o.g, n = 4; fb(e, f, a, b, top - .1, top, D - .07, D + .01, cc); for (const u of [a, b - .06]) fb(e, f, u, u + .06, top - .1, top, 0, D, cc);
      for (let i = 0; i <= n; i++) fb(e, f, a + i * (2.98 - .07) / n, a + .07 + i * (2.98 - .07) / n, r, top, D - .07, D + .01, cc);
      for (const u of [a, b - .06]) fb(e, f, u, u + .06, r, top, .0, .06, cc);
      const pb = R() < .25 || o.lit ? B.paneLit : B.pane; for (let i = 0; i < n; i++) fq(pb, f, a + .03 + i * .728, a + .03 + (i + 1) * .728, r, top - .05, D - .035, o.pc || pick(PANE));
      for (const [u, nn] of [[a + .02, neg(f.un)], [b - .02, f.un]]) q4(B.pane, f.P(u, r, .02), f.P(u, r, D - .03), f.P(u, top, D - .03), f.P(u, top, .02), nn, '#5a6a70');
      if (o.side) for (const [u, nn, k] of [[a, neg(f.un), -1], [b, f.un, 1]]) { const w = u + k * .012 * f.un[0]; q4(e, f.P(w, r + .06, .1), f.P(w, r + .06, D - .1), f.P(w, top - .12, D - .1), f.P(w, top - .12, .1), nn, o.side); } // бок зашит светлым листом
    } else if (R() < .55) { // бельё или цветы на открытом балконе
      if (R() < .6) for (let i = 0, u = a + .3; i < 5; i++) { const w = rr(.25, .5); fq(e, f, u, u + w, y + 1.95 - rr(.5, .95), y + 1.95, D - .2, pick(['#f0ece2', '#b9443c', '#3f6fae', '#e0b04a', '#7a8f6a', '#d8d3c8'])); u += w + .06; }
      else { fb(e, f, a + .3, a + 1.6, r - .14, r + .04, D, D + .16, '#8a5a3c'); for (let i = 0; i < 9; i++) fb(e, f, a + .32 + i * .14, a + .42 + i * .14, r + .03, r + rr(.12, .25), D + .02, D + .13, pick(['#5f8a3a', '#77a045', '#c9453f', '#d8688c'])); }
    }
    if (o.roof) { const p = f.P(a - .06, top + .22, 0), q = f.P(b + .06, top + .22, 0), s = f.P(b + .06, top + .04, D + .16), t = f.P(a - .06, top + .04, D + .16), n = nrm(p, q, s);
      q4(B.roof, p, q, s, t, n[1] > 0 ? n : neg(n), o.roof); q4(B.roof, p, q, s, t, n[1] > 0 ? neg(n) : n, o.roof); }
  }
  // наборы, близкие к фото: голубая и зелёная жесть, вагонка, ПВХ, прутья
  const STY = [
    { k: 'bars' }, { k: 'sheet', c: '#6fa6c9' }, { k: 'wood', c: '#a8693a', g: '#6b4326' }, { k: 'pvc', c: '#eceae2', g: '#f2f1ec' }, { k: 'sheet', c: '#6e9d63' }, { k: 'bars', c: '#6d7f86' },
    { k: 'siding', c: '#e2d6b4', g: '#efece2' }, { k: 'sheet', c: '#b6bcbd', g: '#8a5b38' }, { k: 'bars', c: '#3f4a3e' }, { k: 'sheet', c: '#8fb7a6' }, { k: 'wood', c: '#8a4f2b' }, { k: 'sheet', c: '#8c5a50', g: '#9a7a58' }, { k: 'pvc', c: '#d9d6cc', g: '#e9e8e3' }];
  const style = n => { const s = { ...STY[Math.floor(R() * STY.length)] }; if (n === FLOORS && (s.g || R() < .6)) s.roof = pick(['#8d9296', '#5b6066', '#7f9aa8']); return s; };

  // перенести готовую склейку t в d со сдвигом
  const shift = (t, d, x, y, z) => { const k = d.p.length / 3; for (let i = 0; i < t.p.length; i += 3) d.p.push(t.p[i] + x, t.p[i + 1] + y, t.p[i + 2] + z); for (const q of ['n', 't', 'c']) for (const v of t[q]) d[q].push(v); for (const v of t.i) d.i.push(v + k); };

  await tick();
  // ================= НАШ ДОМ =================
  const X0 = BLD.x0, X1 = BLD.x1, Z1 = BLD.z1, yard = faceZ(0, -1), street = faceZ(Z1, 1), wallTop = TOP - .55;
  const SW = { u: .62, v0: .92, v1: 2.42 }, L1 = 1.85, stairY = n => floorY(n) + (n === 1 ? L1 : STOREY / 2);                 // лестничное окно от промежуточной площадки
  const real = (f, o) => ({ u0: o.u[0], u1: o.u[1], v0: YF + o.v[0], v1: YF + o.v[1] });
  const oy = [], os = [];
  for (const o of OPENINGS) if (o.win) (o.a[0] < 1 ? oy : os).push(real(0, o));
  const GAPS = SHOP.gaps.map(([u0, u1]) => ({ u0, u1, v0: SHOP.y, v1: SHOP.top })); os.push(...GAPS.map(h => ({ ...h, v0: 0 })));
  const SEED = [1962, 967062848, 689277072, 305417068, 268410628, 1903589132, 2123032902]; // начала случайных рядов: деревья и балконы не меняются, когда правишь вход
  const VID = { '1,3': { k: 'bars', c: '#8b9a9a' }, '1,4': 0, '1,5': 0, '1,2': { k: 'siding', c: '#cdbfae', g: '#f2f1ec' }, '-1,2': { k: 'bars', c: '#8a8d8c' }, '-1,3': { k: 'sheet', c: '#b9c6c9', g: '#8f9a9c' }, '-1,4': { k: 'sheet', c: '#4fa39a', g: '#7f8b8d' } }; // балконы нашей секции по ролику
  const hide = fn => { const k = { ...B }; for (const q in B) B[q] = new Batch(); fn(); Object.assign(B, k); };
  for (const [si, { ox, m }] of SECTIONS.entries()) { await tick(); sd = SEED[si];
    const home = ox === 0;
    const put = (list, f, cu, w, n, o) => { const up = n === 1 && f === yard ? .5 : 0, h = { u0: cu - w / 2, u1: cu + w / 2, v0: floorY(n) + SILL + up, v1: floorY(n) + HEAD + up * .62 }; if (up && home && cu > 1) return; list.push(h); win(f, h.u0, h.u1, h.v0, h.v1, { bars: n === 1 && !(home && f === yard) && R() < .5, ...(home && n === 1 && f === yard ? { fr: '#f3f2ee', lit: false } : {}), ...o }); };
    const balc = (list, f, cu, n) => { // окно с балконной дверью; на первом этаже просто широкое окно
      if (n === 1) return put(list, f, cu, 1.7, 1);
      const s = Math.sign(cu - ox) * 1, fr = pick(FR), a = cu - .97, d = s > 0 ? a + 1.17 : a, w = s > 0 ? a : a + .77;
      const hw = { u0: w, u1: w + 1.17, v0: floorY(n) + SILL, v1: floorY(n) + HEAD }, hd = { u0: d, u1: d + .77, v0: floorY(n) + .06, v1: floorY(n) + HEAD }, l = R() < .3;
      list.push(hw, hd); win(f, hw.u0, hw.u1, hw.v0, hw.v1, { fr, lit: l }); win(f, hd.u0, hd.u1, hd.v0, hd.v1, { fr, lit: l, door: 1 });
    };
    for (let n = 1; n <= FLOORS; n++) {
      const mine = home && n === FLOOR;
      for (const u of [-2.79, 2.79, 8.46]) if (!(mine && u > 0) && ox + m * u > X0 + .5 && ox + m * u < X1 - .5) put(oy, yard, ox + m * u, 1.18, n);
      for (const u of [-5.69, 5.69]) { const cu = ox + m * u; if (mine && u > 0) continue; balc(oy, yard, cu, n);
        if (n > 1) balcony(yard, cu, floorY(n), home && n === 5 ? { k: 'siding', c: '#e6d8b4', g: '#f0eee6', roof: '#9aa0a3', pc: '#bfc8c9', side: '#c3c8c8' } : home && VID[Math.sign(u) + ',' + n] ? VID[Math.sign(u) + ',' + n] : home && n === 4 && u > 0 ? { k: 'pvc', c: '#e6dcae', g: '#ece3bd', lit: 1 } : style(n)); }
      const shop = n === 1 && (x => x > SHOP.x0 - 1 && x < SHOP.x1 + 1);
      for (const u of [-6, -1.2, 2.6, 8.46]) { const cu = ox + m * u; if ((mine && u === 8.46) || (shop && shop(cu))) continue; put(os, street, cu, u === -1.2 || u === 2.6 ? .95 : 1.2, n); }
      for (const u of [-3.3, 5.7]) { const cu = ox + m * u; if (shop && shop(cu)) continue; balc(os, street, cu, n); if (n > 1) balcony(street, cu, floorY(n), style(n)); }
      if (n < FLOORS) { const L = stairY(n), h = { u0: ox - SW.u, u1: ox + SW.u, v0: L + SW.v0, v1: L + (n === 1 ? 2.2 : SW.v1) }; oy.push(h); if (!home) { const w = '#eeece4', k = (h.v1 - h.v0) / 3; fq(R() < .6 ? B.paneLit : B.pane, yard, h.u0, h.u1, h.v0, h.v1, -.17, '#6f858f'); for (let i = 0; i < 4; i++) fb(B.ext, yard, h.u0, h.u1, h.v0 + i * k - (i ? .06 : 0), h.v0 + i * k + (i ? 0 : .06), -.16, -.1, w); for (const u of [h.u0, h.u1 - .06]) fb(B.ext, yard, u, u + .06, h.v0, h.v1, -.16, -.1, w); } }
    }
    // вход: проём, козырёк, крыльцо
    const d = { u0: ox - .5, u1: ox + .5, v0: DY0, v1: 3.25 }, e = B.ext, y = yard; oy.push(d); if (!home) oy.push({ ...d, v1: 2.5 });
    if (!home) { fb(e, y, d.u0, d.u1, DY0, 2.5, -.2, -.14, pick(['#5a3a30', '#4d4a46', '#6b4630'])); fb(e, y, ox + .32, ox + .36, 1.5, 1.72, -.14, -.09, '#c8c4b8'); }
    for (const [u, n] of [[d.u0, [1, 0, 0]], [d.u1, [-1, 0, 0]]]) q4(e, [u, DY0, 0], [u, 3.25, 0], [u, 3.25, .2], [u, DY0, .2], n, REV); q4(e, [d.u0, 3.25, 0], [d.u1, 3.25, 0], [d.u1, 3.25, .3], [d.u0, 3.25, .3], [0, -1, 0], REV);
    // тёмная перемычка, над ней окно в белой раме на ширину двери, выше козырёк
    fb(e, y, d.u0, d.u1, 2.5, 2.74, -.2, .03, '#2d2927'); fb(e, y, d.u0, d.u1, 2.74, 2.78, -.1, .045, '#1f1c1b'); fq(B.pane, y, d.u0 + .05, d.u1 - .05, 2.8, 3.22, -.07, '#4a5a66'); for (const [a, b, v, w] of [[d.u0, d.u1, 2.78, 2.86], [d.u0, d.u1, 3.19, 3.25], [d.u0, d.u0 + .06, 2.78, 3.25], [d.u1 - .06, d.u1, 2.78, 3.25]]) fb(e, y, a, b, v, w, -.09, -.03, '#f1f0ea');
    { const r1 = ox > 5 && !SECTIONS.some(q => q.ox > 5 && q.ox < ox) ? .97 : 1.15; const w = home ? 1.34 : 1.2; fb(e, y, ox - w, ox + (home ? w : r1), 3.53, 3.62, 0, 1.0, '#4a443f'); fb(B.roof, y, ox - w - .03, ox + (home ? w : r1) + .02, 3.62, 3.65, 0, 1.03, '#35322f'); }
    e.geo(new THREE.SphereGeometry(.09, 8, 6), M(ox - .28, 3.36, -.16, 0, 1, .7, 1), '#8d9194'); fb(home ? B.bulb : B.paneLit, y, ox - .34, ox - .22, 3.28, 3.31, .1, .22, '#efe6c8'); // фонарь под козырьком
    // крыльцо: четыре подступенка, сбитые кромки, облезлые щёки
    if (home) { // верхний слой каждой ступени с обломанной кромкой, под ним видно тёмное нутро
      for (let i = 0; i < 4; i++) { const v = DY0 * (4 - i) / 4, z1 = i ? 1.16 + .3 * i : 1.16, back = i ? z1 - .34 : -.24; e.box(-1.17, -.2, -z1 + .035, 1.17, v - .045, -back, '#6f695f');
        for (const [a, b, dv] of [[-1.17, .012, 0], [.024, 1.17, .012]]) { const sh = new THREE.Shape(); sh.moveTo(b, back); sh.lineTo(a, back); let u = a, bite = 0, dp = 0; while (u < b) { if (bite <= 0 && R() < .16) { bite = 1 + Math.floor(R() * 4); dp = rr(.03, .11); } sh.lineTo(u, z1 - (bite > 0 ? dp * rr(.65, 1.1) : rr(0, .012))); bite--; u += rr(.025, .06); } sh.lineTo(b, z1 - rr(.01, .07));
          const g = new THREE.ExtrudeGeometry(sh, { depth: .062, bevelEnabled: false }); g.rotateX(-Math.PI / 2); e.geo(g, M(0, v - .062 - dv, 0), pick(['#9b968b', '#918c82', '#a19b8f', '#8a857b'])); }
        for (let k = 0; k < 5; k++) { const u = rr(-1.1, 1), t = rr(.02, .05); e.box(u, v - .15, -z1 - rr(.01, .1), u + t, v - .15 + t * .6, -z1 + .03, '#837d72'); } } // крошка на ступени ниже
      const P = [[0, 1.02], [.7, 1.0], [1.2, .92], [1.62, .72], [1.84, .44], [2.05, .42], [2.2, .26]], top = d => { let i = 0; while (i < 5 && d > P[i + 1][0]) i++; return lerp(P[i][1], P[i + 1][1], (d - P[i][0]) / (P[i + 1][0] - P[i][0])); };
      const blob = (d, v, a, h, x, sx, c) => { const q = new THREE.Shape(), n = 11, o = R(); for (let i = 0; i < n; i++) { const t = (i + o) / n * 6.2832, k = rr(.55, 1.1), D = Math.max(.02, Math.min(2.16, d + Math.cos(t) * a * k)), Y = Math.max(.01, Math.min(top(D) - .015, v + Math.sin(t) * h * k)); i ? q.lineTo(sx > 0 ? D : -D, Y) : q.moveTo(sx > 0 ? D : -D, Y); } const g = new THREE.ShapeGeometry(q); g.rotateY(sx * Math.PI / 2); e.geo(g, M(x, 0, 0), c); };
      for (const k of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(0, -.2); sh.lineTo(2.2, -.2); for (let d = 2.2; d > .02; d -= rr(.05, .11)) sh.lineTo(d, top(d) - (R() < .2 ? rr(.03, .09) : rr(0, .02))); sh.lineTo(0, 1.02); const g = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 1 }); g.rotateY(Math.PI / 2); e.geo(g, M(k > 0 ? 1.168 : -1.368, 0, 0), k > 0 ? '#a29b8d' : '#989184');
        for (const [x, sx, n] of [[k * 1.3825, k, 17], [k * 1.1535, -k, 9]]) for (let i = 0; i < n; i++) { const d = rr(.1, 2.1), v = rr(sx === k ? .08 : .45, top(d)); if (sx !== k && d > 1.1) continue; blob(d, v, rr(.05, .19), rr(.04, .13), x + sx * i * .0002, sx, pick(['#b8a676', '#b09c6a', '#bdad84', '#c4bca8', '#b5a57c', '#7d776c', '#8a8478'])); }
        col(k * 1.27 - .11, k * 1.27 + .11, 0, 1.4, -2.2, 0); } }
    else { for (let i = 0; i < 4; i++) { const v = DY0 * (4 - i) / 4, z1 = i ? 1.16 + .3 * i : 1.16; e.box(ox - 1.17, -.2, -z1, ox + 1.17, v, i ? -z1 + .32 : .24, ['#9a958a', '#8f8a80', '#969085', '#87837a'][i]); e.box(ox - 1.17, v - .15, -z1 - .001, ox + 1.17, v - .125, -z1 + .01, '#5f5a53'); }
      for (const k of [-1, 1]) { const sh = new THREE.Shape(); for (const q of [[0, -.2], [2.2, -.2], [2.2, .26], [1.84, .44], [1.62, .72], [1.2, .92], [0, 1.02]]) sh.lineTo(...q); const g = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }); g.rotateY(Math.PI / 2); e.geo(g, M(ox + (k > 0 ? 1.17 : -1.37), 0, 0), k > 0 ? '#a09a8e' : '#958f84'); col(ox + k * 1.27 - .11, ox + k * 1.27 + .11, 0, 1.4, -2.2, 0); } }
    if (!home) col(ox - 1.17, ox + 1.17, 0, DY0, -1.16, 0);
    // вентиляционные трубы на крыше
    for (const [u, z, w] of [[-3.1, 5.3, 1.5], [3.6, 5.3, 1.9], [6.6, 7.6, 1.3]]) { const x = ox + m * u; if (home && u === 3.6) { const e = B.ext, y = TOP + 1; e.box(x - 1.2, y - .8, 1.9, x + .9, y + 1.0, 3.7, '#4a443e'); for (let i = 0; i < 20; i++) { const a = x - 1.4 + i * .125, p = i % 2 * .05, q = .05 - p; q4(e, [a, y + 1.02 + p, 1.65], [a + .125, y + 1.02 + q, 1.65], [a + .125, y + 1.4 + q, 3.95], [a, y + 1.4 + p, 3.95], [0, 1, 0], '#6a6d6e'); q4(e, [a, y + .92, 1.65], [a + .125, y + .92, 1.65], [a + .125, y + 1.02 + q, 1.65], [a, y + 1.02 + p, 1.65], [0, 0, -1], '#5c5f60'); } continue; } /* низкая будка под шифером над нашим балконом */ B.red.box(x - w / 2, TOP + .9, z - .38, x + w / 2, TOP + 3.7, z + .38); B.roof.box(x - w / 2 - .14, TOP + 3.7, z - .5, x + w / 2 + .14, TOP + 3.78, z + .5, '#5a5d60'); }
    B.ext.box(ox + 1.9, TOP + 1.5, 4.5, ox + 1.94, TOP + 5.4, 4.54, '#55585a'); for (let i = 0; i < 4; i++) B.ext.box(ox + 1.42 + i * .06, TOP + 4.5 + i * .25, 4.51, ox + 2.42 - i * .06, TOP + 4.53 + i * .25, 4.53, '#55585a');
  }
  sd = SEED[4];
  // кирпичная пристроенная шахта у следующего подъезда: у нашего её нет, с балкона слева открытый вид, труба видна правее (SDZH4921): пояс посередине, бетонный низ, фонарь
  const SX = SECTIONS.map(q => q.ox).filter(x => x > 5).sort((a, b) => a - b)[0], SHAFT = [SX + 1, SX + 2.12]; { const [a, b] = SHAFT, c = '#e3cfba'; B.red.box(a, .5, -.92, b, TOP + 1.6, .02, c); B.red.box(a - .05, 8.3, -.98, b + .05, 8.5, .01, '#b9a290'); B.ext.box(a - .05, -.2, -.98, b + .05, .55, .02, '#8a857b'); B.ext.box(a - .1, TOP + 1.6, -1.03, b + .1, TOP + 1.72, .1, '#77736a');
    B.ext.box(a + .5, 3.62, -1.02, a + .56, 3.68, -.9, '#50565a'); B.ext.box(a + .5, 3.62, -1.5, a + .56, 3.67, -1.0, '#50565a'); B.ext.box(a + .42, 3.5, -1.72, a + .64, 3.62, -1.42, '#8b9194'); B.paneLit.box(a + .45, 3.48, -1.69, a + .61, 3.5, -1.45, '#efe6c8'); col(a - .05, b + .05, 0, 9, -.98, 0); }

  for (const [a, b, c, d] of cut(X0, X1, 0, wallTop, oy)) fq(B.facade, yard, a, b, c, d, 0);
  for (const [a, b, c, d] of cut(X0, X1, 0, wallTop, os)) fq(B.facade, street, a, b, c, d, 0);
  for (const f of [faceX(X0, -1), faceX(X1, 1)]) { // торцы: два столбца окон
    const hs = []; for (let n = 1; n <= FLOORS; n++) for (const [z, w] of [[3.6, .8], [8.6, 1.35]]) { const h = { u0: z - w / 2, u1: z + w / 2, v0: floorY(n) + SILL, v1: floorY(n) + HEAD }; hs.push(h); win(f, h.u0, h.u1, h.v0, h.v1, { bars: n === 1 }); }
    for (const [a, b, c, d] of cut(0, Z1, 0, wallTop, hs)) fq(B.facade, f, a, b, c, d, 0);
  }
  // карниз: два красных уступа и тёмный под свесом, цоколь
  const BB = B;
  for (const [y0, y1, o] of [[wallTop, wallTop + .16, .05], [wallTop + .16, wallTop + .34, .12], [wallTop + .34, TOP, .2]]) { const t = .4, B = { red: BB.ext }; // пояс по периметру: сплошная плита была видна внутри квартиры
    const c = o > .15 ? '#463c36' : o > .1 ? '#51433a' : '#5e4d41'; B.red.box(X0 - o, y0, -o, X1 + o, y1, t, c); B.red.box(X0 - o, y0, Z1 - t, X1 + o, y1, Z1 + o, c); B.red.box(X0 - o, y0, t, X0 + t, y1, Z1 - t, c); B.red.box(X1 - t, y0, t, X1 + o, y1, Z1 - t, c); } // кирпич под свесом тёмный от копоти (SDZH4921)
  { let x = X0 - .05; const e = B.ext, c = '#857f74'; for (const { ox } of SECTIONS) { e.box(x, 0, -.06, ox - .5, 1.6, .02, c); e.box(x, 1.6, -.09, ox - .5, 1.65, .02, '#6f6a62'); x = ox + .5; } e.box(x, 0, -.06, X1 + .05, 1.6, .02, c); e.box(x, 1.6, -.09, X1 + .05, 1.65, .02, '#6f6a62');
    // улица ниже двора: кирпич уходит вниз, бетонный цоколь идёт вдоль земли
    const left = faceX(X0, -1), right = faceX(X1, 1), base = (f, u0, u1, at) => { for (const [a, b, c, d] of cut(u0, u1, -4.6, 0, f === street ? GAPS : [])) fq(B.white, f, a, b, c, d, 0, '#c6bfb0'); for (const [a, b] of f === street ? [[u0, SHOP.x0], [SHOP.x1, u1]] : [[u0, u1]]) fb(e, f, a, b, -.03, .05, 0, .03, '#8f897d'); const n = Math.ceil((u1 - u0) / 2);
      for (let i = 0; i < n; i++) { const a = lerp(u0, u1, i / n), b = lerp(u0, u1, (i + 1) / n), p = at(a), q = at(b); q4(e, f.P(a, p - .6, .06), f.P(b, q - .6, .06), f.P(b, q + .55, .06), f.P(a, p + .55, .06), f.n, c); q4(e, f.P(a, p + .55, 0), f.P(b, q + .55, 0), f.P(b, q + .55, .06), f.P(a, p + .55, .06), [0, 1, 0], '#958f83'); } };
    base(street, X0 - .05, X1 + .05, u => u > SHOP.x0 && u < SHOP.x1 ? Math.min(-.9, gy(u, Z1 + .1)) : gy(u, Z1 + .1)); base(left, -.05, Z1 + .05, u => gy(X0 - .1, u)); base(right, -.05, Z1 + .05, u => gy(X1 + .1, u));
    for (const u of [-21.8, -18.2, -14.4, -10.6]) { fb(e, street, u - .5, u + .5, -1.16, -.56, .0, .03, '#a7a196'); fq(B.pane, street, u - .43, u + .43, -1.1, -.62, .035, '#3f4a50'); for (let i = 1; i < 6; i++) fb(e, street, u - .43 + i * .143, u - .42 + i * .143, -1.1, -.62, .035, .045, '#4a4f4c'); } }
  for (const x of [4.6, 26.4, 33.4]) { const h = gy(x + 1.2, Z1 + .6); q4(B.ext, [x, h + .72, Z1 + .06], [x + 2.4, h + .72, Z1 + .06], [x + 2.4, h + .12, Z1 + 1.2], [x, h + .12, Z1 + 1.2], [0, .88, .47], '#5b4438'); B.ext.box(x, h - .4, Z1 + .06, x + 2.4, h + .12, Z1 + 1.2, '#7d776c'); col(x, x + 2.4, h, h + .8, Z1, Z1 + 1.1); }
  // водостоки: углы и стыки секций
  const tube = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
  for (const x of [X0 + .22, -7.6, 9.99, 27.58, X1 - .22]) for (const [z, s] of [[0, -1], [Z1, 1]]) {
    const h = s > 0 ? gy(x, Z1 + .3) : 0, c = pick(['#c9ccd0', '#b4b8bb', '#d6d3cc']); B.ext.geo(tube, M(x, (TOP + h + .25) / 2, z + s * .13, 0, .065, TOP - h - .25, .065), c); B.ext.geo(tube, M(x, TOP - .02, z + s * .33, 0, .065, .52, .065, s * 1.1), c); B.ext.geo(tube, M(x, h + .2, z + s * .2, 0, .065, .26, .065, -s * .8), c); }
  // кондиционеры: под подоконниками или в простенках, мимо окон, балконов и водостоков
  for (const [f, x, y] of [[yard, 7.35, 3.83], [yard, 23.35, 6.68], [yard, 34.6, 9.53], [yard, -9.85, 3.83], [street, -0.1, 6.68], [street, 7.45, 3.83], [street, 25, 9.53], [street, -18.8, 6.68], [street, 41.85, 3.83]]) { fb(B.ext, f, x, x + .8, y, y + .55, .06, .36, '#e4e3dd'); fq(B.ext, f, x + .08, x + .5, y + .06, y + .49, .365, '#8f9190'); }
  // скатная крыша (вальмовая), свес, решётка снегозадержания
  function hip(b, x0, x1, z0, z1, y, h, hl, c) {
    const zc = (z0 + z1) / 2, A = [x0, y, z0], Bq = [x1, y, z0], C = [x1, y, z1], D = [x0, y, z1], E = [x0 + hl, y + h, zc], F = [x1 - hl, y + h, zc];
    for (const [p, q, r, s] of [[A, Bq, F, E], [D, C, F, E], [A, D, E, E], [Bq, C, F, F]]) { let n = nrm(p, q, r); if (n[1] < 0) n = neg(n); q4(b, p, q, r, s, n, c); }
  }
  const OV = .55; hip(B.roof, X0 - OV, X1 + OV, -OV, Z1 + OV, TOP + .06, 2.75, 6.4, '#4b4f53');
  B.ext.box(X0 - OV, TOP, -OV, X1 + OV, TOP + .06, Z1 + OV, '#3a3634');
  B.ext.box(X0 + .05, YF + H + .06, .05, X1 - .05, YF + H + .2, Z1 - .05, '#777');           // перекрытие над пятым этажом: даёт тень квартире
  for (const z of [-.3, Z1 + .3]) { const y = TOP + .15; for (let x = X0 - .3; x <= X1 + .3; x += 1.71) B.ext.box(x, y, z - .012, x + .025, y + .55, z + .012, '#3d4043'); for (const k of [.3, .54]) B.ext.box(X0 - .3, y + k, z - .01, X1 + .3, y + k + .02, z + .01, '#3d4043'); }
  // магазин: наклонный фриз в зелёно-жёлтую клетку, белые панели, мятный цоколь, две зелёные двери (review/shop.md)
  { const real = { e: B.ext, l: B.paneLit, p: B.pane, r: B.roof }, tmp = B.ext = new Batch(), tp = B.pane = new Batch(), tl = B.paneLit = new Batch(), tr = B.roof = new Batch(), DY = -.8, c0 = colliders.length; const { x0, x1 } = SHOP, z1 = SF, e = B.ext, f = faceZ(z1, 1), xc = 16.8, GN = '#2e8b45', MN = '#9fcfb4', wF = new Batch(), wG = new Batch(), DR = [[14.95, 16.15], [17.45, 18.65]], DH = 2.3;
    e.box(x0, -1.6, Z1 + .02, x1, .55, z1, '#8d8b86'); e.box(x0, 3.0, Z1 + .02, x1, 3.25, z1, '#eceae4'); for (const [a, b] of [[x0, 14.85], [18.75, x1]]) { e.box(a, .55, z1 - .1, b, 3, z1 - .02, '#ecebe5'); e.box(a, -1.6, z1 - .02, b, 1.1, z1 + .03, MN); e.box(a, 1.1, z1 - .02, b, 1.14, z1 + .045, '#7fb397'); }
    for (const [x, s] of [[x0, -1], [x1, 1]]) { const g = faceX(x, s); fb(e, g, Z1, z1, 1.1, 3, -.05, 0, '#e4e3dc'); fb(e, g, Z1, z1 + .03, -1.6, 1.1, -.05, .03, MN); }
    // проём: зелёные столбы, фрамуги, между дверями узкая панель с афишами
    for (const [a, b] of [[14.85, 14.95], [16.15, 16.25], [17.35, 17.45], [18.65, 18.75]]) e.box(a, .55, z1 - .12, b, 3, z1, GN); e.box(14.85, .55 + DH, z1 - .12, 18.75, .55 + DH + .08, z1, GN); e.box(16.25, .55, z1 - .08, 17.35, 1.1, z1 - .02, GN); e.box(16.25, 1.1, z1 - .09, 17.35, 1.16, z1 - .01, GN);
    fq(wF, f, 14.95, 18.65, .56, 3, -.13, '#5f7278'); wG.quad([16.25, 1.16, z1 - .06], [17.35, 1.16, z1 - .06], [17.35, 2.85, z1 - .06], [16.25, 2.85, z1 - .06], [0, 0, 1]);
    // фриз отвален назад, под ним тёмная подшивка; за ним кое-где синяя кровля
    const fr = [2.98, z1 + .42, 4.12, z1 + .12]; e.box(x0 - .3, 2.94, Z1, x1 + .3, 3.0, z1 + .4, '#6c6f6c'); q4(e, [x0 - .3, 4.12, z1 + .1], [x1 + .3, 4.12, z1 + .1], [x1 + .3, 4.2, Z1], [x0 - .3, 4.2, Z1], [0, 1, 0], '#3567bd'); for (const [x, s] of [[x0 - .3, -1], [x1 + .3, 1]]) q4(e, [x, 2.98, Z1], [x, 2.98, z1 + .42], [x, 4.12, z1 + .12], [x, 4.2, Z1], [s, 0, 0], '#2f8f4a');
    // площадка и ступени на три стороны: песочная плитка, тёмные подступенки
    for (let i = 5; i >= 0; i--) { const v = .55 - .7 * i / 6, q = .25 * i; e.box(SX0 - q, -1.9, z1, SX1 + q, v - .03, z1 + SD + q, '#5d564d'); e.box(SX0 - q - .02, v - .03, z1, SX1 + q + .02, v, z1 + SD + q + .02, i % 2 ? '#c9b48e' : '#cfbb97'); }
    for (const [x, z] of [[14.75, z1 + .28], [18.85, z1 + .28]]) { const g = new THREE.CylinderGeometry(.17, .14, .62, 10, 1, true); e.geo(g, M(x, .86, z), '#1f2122'); for (const v of [.62, .86, 1.16]) e.geo(g, M(x, v, z, 0, 1.06, .04, 1.06), '#33373a'); e.geo(new THREE.CircleGeometry(.15, 10), M(x, 1.08, z, 0, 1, 1, 1, -Math.PI / 2), '#dedbd2'); col(x - .17, x + .17, -.5, 1.3, z - .17, z + .17); }
    { const x = SX0 + .08; for (const z of [z1 + .15, z1 + SD - .05]) e.box(x - .02, .55, z - .02, x + .02, 1.45, z + .02, '#a7acae'); e.box(x - .025, 1.42, z1 + .1, x + .025, 1.47, z1 + SD, '#b9bec0'); col(x - .03, x + .03, .5, 1.5, z1 + .1, z1 + SD); }
    for (const [a, b, c, d, e2, g] of [[x0, DR[0][0], -1, 4, z1 - .12, z1], [DR[0][1], DR[1][0], -1, 4, z1 - .12, z1], [DR[1][1], x1, -1, 4, z1 - .12, z1], [x0, x0 + .06, -1, 4, Z1, z1], [x1 - .06, x1, -1, 4, Z1, z1], [x0, x1, 3, 4, Z1, z1]]) col(a, b, c, d, e2, g);
    const F = SHOP.y; surfaces.push({ x0, x1, z0: SHOP.z0, z1, y: F });
    // зал за стеной дома: голая коробка, отделку делает shop.js
    const H = new Batch(), T1 = Z1 - .51, zb = SHOP.z0, C2 = SHOP.ceil, up = v => v - DY, wl = '#ece8dc'; // всё строится с тем же сдвигом DY, что пристройка
    H.quad([x0, up(F) + .004, z1 - .02], [x1, up(F) + .004, z1 - .02], [x1, up(F) + .004, zb], [x0, up(F) + .004, zb], [0, 1, 0], '#b9b4a8'); H.quad([x0, up(C2), zb], [x1, up(C2), zb], [x1, up(C2), T1], [x0, up(C2), T1], [0, -1, 0], '#f3f1ea');
    fq(H, faceZ(zb, 1), x0, x1, up(F), up(C2), 0, wl); fq(H, faceX(x0, 1), zb, T1, up(F), up(C2), 0, wl); fq(H, faceX(x1, -1), zb, T1, up(F), up(C2), 0, wl);
    for (const [a, b, c, d] of cut(x0, x1, F, C2, GAPS)) fq(H, faceZ(T1, -1), a, b, up(c), up(d), 0, wl);
    for (const { u0, u1, v1 } of GAPS) { for (const [u, k] of [[u0, 1], [u1, -1]]) fq(H, faceX(u, k), T1, Z1, up(F), up(v1), 0, wl); H.quad([u0, up(v1), T1], [u1, up(v1), T1], [u1, up(v1), Z1], [u0, up(v1), Z1], [0, -1, 0], wl); }
    const ms = (b, m, nm, q = [0, 0, 0]) => { const k = b.mesh(m, false, false); k.name = 'house:shop-' + nm; k.position.set(q[0], q[1] + DY, q[2]); k.updateMatrix(); scene.add(k); return k; };
    const hall = ms(H, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#fff4e0', emissiveIntensity: .1 }), 'hall'), gls = Object.assign(mats.glass.clone(), { forceSinglePass: true }); gls.opacity = .16; gls.side = THREE.DoubleSide;
    const far = [ms(wF, own.pane, 'pane')], nearM = [ms(wG, gls, 'glass'), hall];
    // две двустворчатые двери: створки распахиваются внутрь, когда кто-то рядом
    const doors = DR.map(([a, b]) => { const h = (b - a) / 2, c = GN, t = .07, dc = col(a, b, -1, 3, z1 - .16, z1 - .04); const L = [1, -1].map(k => { const q = new Batch(), g = new Batch(), bx = (a, y0, b, y1, z = .022) => q.box(Math.min(a * k, b * k), y0, -z, Math.max(a * k, b * k), y1, z, c); bx(0, .01, t, DH); bx(h - t - .005, .01, h - .005, DH); bx(t, DH - t, h - t, DH); bx(t, .01, h - t, .3); q.box(k > 0 ? h - .12 : -h + .09, .85, .03, k > 0 ? h - .09 : -h + .12, 1.35, .07, '#d9dcdc');
      g.quad([t * k, .3, 0], [(h - t) * k, .3, 0], [(h - t) * k, DH - t, 0], [t * k, DH - t, 0], [0, 0, 1]); const at0 = [k > 0 ? a : b, .56, z1 - .08]; return [ms(q, mats.ext, 'door', at0), ms(g, gls, 'door-glass', at0)]; }); nearM.push(L[0][1], L[1][1]); return { x0: a, x1: b, x: (a + b) / 2, z: z1 - .1, open: 0, hold: 0, dc, L }; });
    const door = { x0: DR[0][0], x1: DR[1][1], z: z1 - .1, get open() { return Math.max(doors[0].open, doors[1].open); }, get hold() { return Math.max(doors[0].hold, doors[1].hold); }, set hold(v) { for (const d of doors) d.hold = v; } }; // hold: секунды, на которые дверь надо подержать открытой (для второго героя)
    const Q = ctx.shopShell = { x0, x1, z0: zb, z1: z1 - .16, floor: F, ceil: C2, annexCeil: 3 + DY, wall: { z0: T1, z1: Z1, top: SHOP.top, gaps: SHOP.gaps }, door, doors, hall, near: false }; for (const m of nearM) m.visible = false;
    ctx.updaters.push(dt => { const c = ctx.camera.position, q = ctx.player, n2 = c.y < 7 && Math.hypot(c.x - xc, c.z - z1) < (Q.near ? 28 : 26) && (c.z > Z1 || inShop(c.x, c.z)); if (n2 !== Q.near) { Q.near = n2; for (const m of nearM) m.visible = n2; for (const m of far) m.visible = !n2; }
      for (const d of doors) { if (d.hold > 0) d.hold -= dt; const want = d.hold > 0 || (q && q.y < 2 && Math.abs(q.x - d.x) < .95 && Math.abs(q.z - d.z) < 1.7), o = Math.min(1, Math.max(0, d.open + (want ? dt / .5 : -dt / .9))); if (o === d.open) continue; d.open = o; d.dc.off = o > .4; const a = o * o * (3 - 2 * o) * 1.5; d.L.forEach((l, i) => l.forEach(m => { m.rotation.y = i ? -a : a; m.updateMatrix(); })); } });
    // картинка фасада: сверху фриз с клеткой и вывеской, ниже две панели с едой и афиши
    { const t = canvas(2048, 1024, (c, W, H) => { const ball = (x, y, r, a, b, sy = 1) => { c.save(); c.translate(x, y); c.scale(1, sy); const g = c.createRadialGradient(-r * .35, -r * .4, r * .05, 0, 0, r); g.addColorStop(0, '#fff6e6'); g.addColorStop(.25, a); g.addColorStop(1, b); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fill(); c.restore(); };
        c.fillStyle = '#2f9e4b'; c.fillRect(0, 0, W, 210); const st = (p, w, col, al) => { c.globalAlpha = al; c.fillStyle = col; for (let x = p; x < W; x += 128) c.fillRect(x, 0, w, 210); for (let y = p; y < 210; y += 105) c.fillRect(0, y, W, w * .82); }; st(0, 44, '#0f6b34', .55); st(64, 40, '#f0d93a', .55); st(20, 6, '#fdf7c8', .85); st(82, 5, '#ffffff', .85); st(108, 4, '#0d5229', .7); c.globalAlpha = 1;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 150px Arial, sans-serif'; for (const x of [330, 1720]) { c.fillStyle = 'rgba(10,50,25,.6)'; c.fillText('24h', x + 7, 113); c.fillStyle = '#fbfbf6'; c.fillText('24h', x, 106); }
        c.fillStyle = 'rgba(10,50,25,.55)'; c.beginPath(); for (const q of [[1031, 14], [1161, 74], [1161, 206], [901, 206], [901, 74]]) c.lineTo(...q); c.fill(); c.fillStyle = '#fdfdf9'; c.beginPath(); for (const q of [[1024, 6], [1154, 66], [1154, 200], [894, 200], [894, 66]]) c.lineTo(...q); c.fill(); c.fillStyle = '#2f9e4b'; c.font = 'bold 52px Arial'; c.fillText('МАРКЕТ', 1024, 164, 230); c.fillStyle = '#e9b92e'; c.beginPath(); c.ellipse(1004, 92, 34, 15, -.6, 0, 6.3); c.fill(); c.fillStyle = '#2f9e4b'; c.beginPath(); c.ellipse(1046, 88, 34, 15, .6, 0, 6.3); c.fill();
        // слева мясо и колбасы, справа хлеб и фрукты
        for (const [X, k] of [[0, 0], [860, 1]]) { c.save(); c.beginPath(); c.rect(X, 230, 840, 430); c.clip(); const g = c.createLinearGradient(0, 230, 0, 660); g.addColorStop(0, '#fbfaf6'); g.addColorStop(1, '#ece8dd'); c.fillStyle = g; c.fillRect(X, 230, 840, 430);
          if (!k) { for (const [x, y, w, a] of [[230, 560, 190, -.12], [560, 590, 170, .1]]) { c.save(); c.translate(X + x, y); c.rotate(a); ball(0, 0, w, '#c8453a', '#7d1f1c', .5); c.strokeStyle = '#f3d9cf'; c.lineWidth = 9; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-w * .7 + i * w * .28, -w * .2); c.quadraticCurveTo(-w * .5 + i * w * .28, 0, -w * .75 + i * w * .28, w * .3); c.stroke(); } c.restore(); }
            c.lineCap = 'round'; for (const [x, y, q] of [[120, 390, .3], [330, 350, -.2], [560, 400, .25]]) { c.strokeStyle = '#7a2a1e'; c.lineWidth = 78; c.beginPath(); c.moveTo(X + x, y); c.quadraticCurveTo(X + x + 90, y + 200 * q, X + x + 190, y + 20); c.stroke(); c.strokeStyle = '#b4513c'; c.lineWidth = 50; c.stroke(); c.strokeStyle = 'rgba(255,220,200,.35)'; c.lineWidth = 12; c.stroke(); }
            for (let i = 0; i < 9; i++) { const x = X + 610 + i % 5 * 42, y = 470 + (i / 5 | 0) * 44; ball(x, y, 40, '#d8675a', '#a63a34'); c.fillStyle = '#f3dcd2'; for (let j = 0; j < 9; j++) c.fillRect(x + rr(-24, 20), y + rr(-24, 20), 6, 5); } for (let i = 0; i < 14; i++) ball(X + 60 + i * 56, 636, 22, '#5fae4c', '#2c6a2b', .6); }
          else { for (const [x, y, w] of [[190, 420, 150], [360, 520, 170], [130, 590, 130]]) { ball(X + x, y, w, '#dda052', '#8f5320', .52); c.strokeStyle = '#f3dcae'; c.lineWidth = 10; for (let i = -2; i < 3; i++) { c.beginPath(); c.moveTo(X + x + i * w * .3 - 16, y - w * .28); c.lineTo(X + x + i * w * .3 + 16, y - w * .02); c.stroke(); } }
            for (const [x, y, q, a, b] of [[560, 560, 78, '#e8463a', '#9a1d1b'], [690, 590, 72, '#f39a2c', '#b8590f'], [780, 520, 70, '#8fc24a', '#477a1f'], [640, 460, 66, '#f6c63a', '#c08312'], [530, 440, 56, '#f08a2a', '#b2520e'], [740, 410, 58, '#e2574a', '#97211d']]) ball(X + x, y, q, a, b); for (let i = 0; i < 26; i++) ball(X + 590 + i % 6 * 30 + rr(-8, 8), 352 + (i / 6 | 0) * 24, 17, '#8a4a9c', '#40184f'); }
          for (const [x, y] of k ? [[420, 320]] : [[740, 330]]) { ball(X + x, y, 66, '#e0352c', '#c4211c'); c.fillStyle = '#fff'; c.font = 'bold 34px Arial'; c.fillText('СВІЖЕ', X + x, y + 2); } c.restore(); }
        // афиши между дверями: кофе с собой
        c.fillStyle = '#17181a'; c.fillRect(1720, 230, 150, 400); c.fillStyle = '#f2ead9'; c.fillRect(1762, 360, 66, 96); c.fillStyle = '#7a4b2c'; c.fillRect(1758, 390, 74, 40); c.fillStyle = '#f2ead9'; c.font = 'bold 40px Arial'; c.fillText('КАВА', 1795, 290); c.font = 'bold 28px Arial'; c.fillText('to go', 1795, 520); c.fillStyle = '#f4d23c'; c.fillRect(1884, 230, 150, 190); c.fillStyle = '#c4211c'; c.font = 'bold 60px Arial'; c.fillText('-20%', 1959, 326, 136); c.fillStyle = '#f4f3ee'; c.fillRect(1884, 432, 150, 198); c.fillStyle = '#5d6063'; for (let y = 456; y < 620; y += 18) c.fillRect(1900, y, rr(70, 116), 5); });
      t.anisotropy = 8; const P = [], N = [], U = [], ix = [], q = (a, b, c, d, n, u0, v0, u1, v1) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); const A = u0 / 2048, Bb = u1 / 2048, C = 1 - v1 / 1024, D = 1 - v0 / 1024; U.push(A, C, Bb, C, Bb, D, A, D); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, flat = (a, b, v0, v1, z, ...u) => q([a, v0, z], [b, v0, z], [b, v1, z], [a, v1, z], [0, 0, 1], ...u);
      q([x0 - .3, fr[0], fr[1]], [x1 + .3, fr[0], fr[1]], [x1 + .3, fr[2], fr[3]], [x0 - .3, fr[2], fr[3]], [0, .25, .97], 0, 0, 2048, 210); flat(x0 + .02, 14.85, 1.14, 2.96, z1 - .015, 0, 230, 840, 660); flat(18.75, x1 - .02, 1.14, 2.96, z1 - .015, 860, 230, 1700, 660); flat(16.29, 16.78, 1.24, 2.55, z1 - .05, 1720, 230, 1870, 630); flat(16.84, 17.31, 1.24, 2.55, z1 - .05, 1884, 230, 2034, 630);
      const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(ix); const m = new THREE.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0, roughness: .6 }), k = new THREE.Mesh(g, m); k.position.y = DY; k.name = 'house:shop-sign'; k.receiveShadow = true; k.updateMatrix(); k.matrixAutoUpdate = false; scene.add(k);
      const lit = () => { m.emissiveIntensity = .45 * nightAt(ctx.state.hour); hall.material.emissiveIntensity = .1 + .5 * nightAt(ctx.state.hour); }; ctx.on('state', lit); lit(); }
    for (const [t, d] of [[tmp, real.e], [tp, real.p], [tl, real.l], [tr, real.r]]) shift(t, d, 0, DY, 0); B.ext = real.e; B.pane = real.p; B.paneLit = real.l; B.roof = real.r; for (const q of colliders.slice(c0)) { q.y0 += DY; q.y1 += DY; } }

  // коллайдеры дома: всё, кроме лестничной клетки и пятого этажа над YF
  const S = STAIR;
  col(X0, S.x0, 0, TOP, 0, Z1); col(S.x0, S.x1, 0, TOP, S.z1, Z1); col(S.x1, SHOP.x0, -1, SHOP.ceil, 0, Z1); col(SHOP.x1, X1, -1, SHOP.ceil, 0, Z1); col(SHOP.x0, SHOP.x1, -1, SHOP.ceil, 0, SHOP.z0); col(S.x1, X1, SHOP.ceil, YF - .1, 0, Z1);
  { const g = SHOP.gaps; for (const [a, b] of [[SHOP.x0, g[0][0]], [g[0][1], g[1][0]], [g[1][1], g[2][0]], [g[2][1], SHOP.x1]]) col(a, b, -1, SHOP.ceil, Z1 - .51, Z1); col(SHOP.x0, SHOP.x1, SHOP.top, SHOP.ceil, Z1 - .51, Z1); } col(10.18, X1, YF - .1, TOP, 0, Z1);

  await tick();
  // ================= ПОДЪЕЗД =================
  const K = B.paint, WALL = '#ead6ac', CEIL = '#f3eee0', RISE = '#a27a68', EDGE = '#b08977', TREAD = '#8b8779', RAIL = '#ebd0ba', HAND = '#dfbba4', LAND = '#966856';
  const GAP = .07, half = STOREY / 2, dz = S.zl - S.zm, top = YF + H, entry = OPENINGS.find(o => o.id === 'entry');
  const inF = faceZ(S.z0, 1), bkF = faceZ(S.z1, -1), lf = faceX(S.x0, 1), rt = faceX(S.x1, -1);
  { const holes = [{ u0: -.5, u1: .5, v0: DY0, v1: 2.5 }]; for (let n = 1; n < FLOORS; n++) { const L = stairY(n); holes.push({ u0: -SW.u, u1: SW.u, v0: L + SW.v0, v1: L + (n === 1 ? 2.2 : SW.v1), w: 1 }); }
    for (const [a, b, c, d] of cut(S.x0 - .12, S.x1 + .12, 0, top + .12, holes)) fq(K, inF, a, b, c, d, 0, WALL);
    for (const h of holes) { const p = (u, v, z) => [u, v, z], c = '#f2ede1'; // откосы на всю толщину стены
      q4(K, p(h.u0, h.v0, 0), p(h.u0, h.v1, 0), p(h.u0, h.v1, .51), p(h.u0, h.v0, .51), [1, 0, 0], c); q4(K, p(h.u1, h.v0, 0), p(h.u1, h.v1, 0), p(h.u1, h.v1, .51), p(h.u1, h.v0, .51), [-1, 0, 0], c);
      q4(K, p(h.u0, h.v1, 0), p(h.u1, h.v1, 0), p(h.u1, h.v1, .51), p(h.u0, h.v1, .51), [0, -1, 0], c); if (h.v0) q4(K, p(h.u0, h.v0, 0), p(h.u1, h.v0, 0), p(h.u1, h.v0, .51), p(h.u0, h.v0, .51), [0, 1, 0], c);
      if (h.w) { const z0 = .14, z1 = .2, w = '#eeece4', e = B.ext, k = (h.v1 - h.v0) / 3; e.box(h.u0, h.v0, z0, h.u1, h.v0 + .06, z1, w); for (let i = 1; i < 4; i++) e.box(h.u0, h.v0 + i * k - .06, z0, h.u1, h.v0 + i * k, z1, w); for (const u of [h.u0, h.u1 - .06]) e.box(u, h.v0, z0, u + .06, h.v1, z1, w);
        B.glass.quad([h.u0, h.v0, .17], [h.u1, h.v0, .17], [h.u1, h.v1, .17], [h.u0, h.v1, .17], [0, 0, 1]); } } }
  const E = .12; // стены заходят друг за друга, чтобы в углах не светило солнце
  fq(K, bkF, S.x0 - E, S.x1 + E, 0, top + E, 0, WALL); fq(K, lf, S.z0 - E, S.z1 + E, 0, top + E, 0, WALL);
  for (const [a, b, c, d] of cut(S.z0 - E, S.z1 + E, 0, top + E, [{ u0: entry.u[0], u1: entry.u[1], v0: YF, v1: YF + entry.v[1] }])) fq(K, rt, a, b, c, d, 0, WALL);
  q4(K, [S.x0 - E, top, S.z0 - E], [S.x1 + E, top, S.z0 - E], [S.x1 + E, top, S.z1 + E], [S.x0 - E, top, S.z1 + E], [0, -1, 0], CEIL);
  q4(K, [S.x0, DY0 + .004, 0], [S.x1, DY0 + .004, 0], [S.x1, DY0 + .004, S.zl], [S.x0, DY0 + .004, S.zl], [0, 1, 0], '#7f7a70');
  // стены подъезда на пятом этаже (ниже их закрывают большие коллайдеры дома)
  col(S.x1, 1.48, YF - .1, TOP, 0, entry.u[0]); col(S.x1, 1.48, YF - .1, TOP, entry.u[1], S.z1 + .1); col(S.x1, 1.48, YF + entry.v[1], TOP, entry.u[0], entry.u[1]);
  col(S.x0, -.5, 0, TOP, 0, S.z0); col(.5, S.x1, 0, TOP, 0, S.z0); col(-.5, .5, 2.5, TOP, 0, S.z0);

  // марш: ступени, косоур, перила. dir=+1 — вверх по +z
  function flight(x0, x1, zA, yA, zB, yB, risers, solid) {
    const t = risers - 1, d = (zB - zA) / t, h = (yB - yA) / risers, s = Math.sign(zB - zA), xi = Math.abs(x0) < Math.abs(x1) ? x0 : x1, ni = xi > 0 ? [-1, 0, 0] : [1, 0, 0];
    const line = z => yA + (z - zA) / (zB - zA) * (yB - yA), th = .2, low = z => solid ? 0 : line(z) - th + h / 2;
    for (let i = 0; i < risers; i++) { const z = zA + i * d, y = yA + i * h, zr = i === t ? z - s * .006 : z; for (const [a, b, c] of [[x0, x0 + .13, RISE], [x0 + .13, x1 - .13, i === t ? RISE : '#8a877e'], [x1 - .13, x1, RISE]]) q4(K, [a, y, zr], [b, y, zr], [b, y + h, zr], [a, y + h, zr], [0, 0, -s], c); if (i === t) break;
      const y1 = y + h, zz = z + d, e = .13; for (const [a, b, c] of [[x0, x0 + e, EDGE], [x0 + e, x1 - e, TREAD], [x1 - e, x1, EDGE]]) q4(K, [a, y1, z - s * .02], [b, y1, z - s * .02], [b, y1, zz], [a, y1, zz], [0, 1, 0], c);
      q4(K, [x0, y1 + .002, z - s * .02], [x1, y1 + .002, z - s * .02], [x1, y1 + .002, z + s * .025], [x0, y1 + .002, z + s * .025], [0, 1, 0], '#77736a'); // кромка ступени
      q4(K, [xi, low(z), z], [xi, low(zz), zz], [xi, y1, zz], [xi, y1, z], ni, RAIL); }
    if (!solid) { const n = nrm([x0, low(zA), zA], [x1, low(zA), zA], [x1, low(zB), zB]); q4(K, [x0, low(zA), zA], [x1, low(zA), zA], [x1, low(zB), zB], [x0, low(zB), zB], n[1] < 0 ? n : neg(n), CEIL); }
    surfaces.push(zA < zB ? { x0, x1, z0: zA, z1: zB, ya: yA, yb: yB } : { x0, x1, z0: zB, z1: zA, ya: yB, yb: yA });
    // перила по внутреннему краю
    const xr = xi + Math.sign(xi) * .03, N = Math.round(Math.abs(zB - zA) / .16);
    for (let i = 0; i <= N; i++) { const z = zA + (zB - zA) * i / N, y = line(z); K.box(xr - .011, y, z - .011, xr + .011, y + .88, z + .011, RAIL); }
    const beam = (dy, w, hh, c) => { const p = (x, z, v) => [x, line(z) + dy + v, z], a = xr - w, b = xr + w, n = nrm([0, yA, zA], [1, yA, zA], [1, yB, zB]), up = n[1] > 0 ? n : neg(n);
      q4(K, p(a, zA, hh), p(b, zA, hh), p(b, zB, hh), p(a, zB, hh), up, c); q4(K, p(a, zA, 0), p(b, zA, 0), p(b, zB, 0), p(a, zB, 0), neg(up), c);
      for (const [x, k] of [[a, -1], [b, 1]]) q4(K, p(x, zA, 0), p(x, zA, hh), p(x, zB, hh), p(x, zB, 0), [k, 0, 0], c); for (const [z, k] of [[zA, -s], [zB, s]]) q4(K, p(a, z, 0), p(b, z, 0), p(b, z, hh), p(a, z, hh), [0, 0, k], c); };
    beam(.88, .032, .05, HAND); beam(.16, .012, .03, RAIL);
  }
  const slab = (z0, z1, y) => { K.box(S.x0, y - .15, z0, S.x1, y, z1, CEIL); q4(K, [S.x0, y + .002, z0], [S.x1, y + .002, z0], [S.x1, y + .002, z1], [S.x0, y + .002, z1], [0, 1, 0], LAND); surfaces.push({ x0: S.x0, x1: S.x1, z0, z1, y }); };
  // лицом к окну: вниз с этажа слева (x<0, дальняя от нашей двери сторона), вверх справа (x>0), см. IMG_9370
  surfaces.push({ x0: S.x0, x1: S.x1, z0: S.z0, z1: S.zl, y: DY0 });
  const FLT = ctx.stairFlights = []; const go = (x0, x1, zA, yA, zB, yB, n, q) => { FLT.push({ x0, x1, zA, yA, zB, yB, n }); flight(x0, x1, zA, yA, zB, yB, n, q); }; // те же числа нужны другу
  go(S.x0, -GAP, S.zl - .6, DY0, S.zl, PLINTH, 2, true);
  K.box(S.x0, 0, S.zl + .001, S.x1, PLINTH - .15, S.zl + .05, RAIL);
  for (let n = 1; n <= FLOORS; n++) { const y = floorY(n); slab(S.zl, S.z1, y); if (n === FLOORS) break;
    const h = stairY(n); slab(S.z0, S.zm, h); go(GAP, S.x1, S.zl, y, S.zm, h, 10); go(S.x0, -GAP, S.zm, h, S.zl, y + STOREY, n === 1 ? 7 : 10); }
  // порог в проёме входной двери: пол между площадкой и прихожей
  surfaces.push({ x0: S.x1 - .02, x1: 1.5, z0: entry.u[0], z1: entry.u[1], y: YF });
  col(-GAP, GAP, 0, YF + 1, S.zm, S.zl);                                                      // перила между маршами
  col(0, S.x1, YF - .2, YF + 1, S.zl - .06, S.zl);                                            // ограждение площадки пятого этажа
  for (let i = 0; i <= 7; i++) { const x = S.x1 - .04 - i * .145; K.box(x - .011, YF, S.zl + .02, x + .011, YF + .93, S.zl + .042, RAIL); } K.box(0, YF + .9, S.zl, S.x1, YF + .95, S.zl + .064, HAND);
  // подвал под первым маршем: закрытая стенка с дверцей
  { const z = S.zm + .16; K.box(0, DY0, z, S.x1, 2.5, z + .06, WALL); K.box(.01, DY0, z, .07, .95, S.zl, WALL); K.box(.2, DY0 + .02, z - .03, .95, 2.3, z, '#7d8a86'); K.box(.26, 1.45, z - .06, .3, 1.57, z - .03, '#c9c4b6');
    col(0, S.x1, 0, 2.4, z - .03, z + .08); // только передняя стенка: сбоку держат перила, а сверху идёт марш
    q4(K, [.07, .95, z], [.07, 2.5, z], [.07, 2.5, z + .1], [.07, .95, S.zl], [-1, 0, 0], WALL); }
  // двери соседей, коврики, щитки, лампы, почтовые ящики
  for (let n = 1; n <= FLOORS; n++) { const y = floorY(n), c = [['#6b4630', '#7a3f35', '#4d5a55'], ['#5b3a2c', '#8a6038', '#6b4630'], ['#7d5a3e', '#514a46', '#63392f'], ['#5d3b30', '#86603f', '#3f4d5a'], ['#6b4630', '#7b4a2f', '#5a4038']][n - 1];
    const door = (f, u, cc, num) => { fb(K, f, u - .5, u + .5, y, y + 2.12, 0, .03, '#d9c39a'); fb(K, f, u - .43, u + .43, y, y + 2.05, .03, .06, cc); for (const [a, b] of [[.2, .9], [1.05, 1.9]]) fb(K, f, u - .3, u + .3, y + a, y + b, .06, .072, cc); fb(K, f, u + .32, u + .37, y + .95, y + 1.12, .06, .12, '#c9b26a'); fb(K, f, u - .035, u + .035, y + 1.5, y + 1.55, .072, .08, '#d8c27a'); };
    door(lf, 5.96, c[0]); door(bkF, 0, c[1]); if (n !== FLOOR) door(rt, 5.96, c[2]);
    K.box(-.32, y + .004, S.z1 - .55, .32, y + .018, S.z1 - .12, '#4c4a3e'); K.box(S.x0 + .12, y + .004, 5.66, S.x0 + .52, y + .018, 6.26, '#6a4a3c'); if (n === FLOOR) K.box(S.x1 - .52, y + .004, 5.66, S.x1 - .12, y + .018, 6.26, '#59614a');
    fb(K, rt, 5.0, 5.38, y + 1.3, y + 1.95, 0, .05, '#b9b6a6'); const cy = n === FLOOR ? top : y + STOREY - .15; K.box(-.13, cy - .09, 5.65, .13, cy, 5.91, '#fff6dc'); }
  for (let i = 0; i < 8; i++) fb(K, rt, .62 + (i % 4) * .28, .88 + (i % 4) * .28, 1.62 + (i >> 2) * .34, 1.92 + (i >> 2) * .34, 0, .12, i % 3 ? '#5f7f96' : '#6d8b9f');
  for (const u of [S.x0 + .1, S.x1 - .1]) K.geo(tube, M(u, top / 2, S.z0 + .05, 0, .022, top, .022), '#eadcc0'); // стояки по углам
  // цветы на промежуточных площадках; между четвёртым и пятым — как на IMG_9370/9371
  const leaf = (x, y, z, len, a, lean, c, b = K) => { const dx = Math.cos(a), dzz = Math.sin(a), w = .016, p = [x, y, z], m = [x + dx * lean * .5, y + len * .75, z + dzz * lean * .5], e = [x + dx * lean, y + len * .85, z + dzz * lean], sx = -dzz * w, sz = dx * w;
    for (const [P, Q] of [[p, m], [m, e]]) { const A = [P[0] + sx, P[1], P[2] + sz], C = [P[0] - sx, P[1], P[2] - sz], k = Q === e ? .2 : 1, D = [Q[0] - sx * k, Q[1], Q[2] - sz * k], E = [Q[0] + sx * k, Q[1], Q[2] + sz * k], n = nrm(A, C, D); q4(b, A, C, D, E, n, c); q4(b, A, C, D, E, neg(n), c); } };
  const potG = new THREE.CylinderGeometry(1, .75, 1, 9), GREEN = ['#3a5f31', '#4a7037', '#2b5130', '#5f7f42'];
  const pot = (x, y, z, r, c, k, len) => { K.geo(potG, M(x, y + r * .8, z, 0, r, r * 1.6, r), c); K.geo(potG, M(x, y + r * 1.6, z, 0, r * .9, .012, r * .9), '#3a2c22'); for (let i = 0; i < k; i++) { let a = rr(0, 6.28); if (Math.sin(a) < 0) a = -a * .5; leaf(x, y + r * 1.6, z, len * rr(.6, 1), a, len * rr(.2, .55), pick(GREEN)); } };
  await tick();
  for (let n = 1; n < FLOORS; n++) { const L = stairY(n), w = L + SW.v0, k = n === 4 ? 1 : .6;
    if (n > 1) { pot(-.3, w, .3, .07, '#b5653a', 9 * k + 3, .28); pot(.12, w, .3, .08, '#8a4f2e', 14, .3); pot(.45, w, .32, .055, '#e8e4da', 6, .18); }
    if (n !== 4) { if (n > 1) { pot(-.85, L, .7, .11, '#a9583a', 10, .55); col(-1.1, -.7, L, L + .5, .5, .84); } continue; }
    K.box(-1.08, L, .53, -.45, L + .62, .88, '#a9b0b3'); K.box(-1.09, L + .62, .52, -.44, L + .64, .9, '#dfe1dc'); { const ring = new THREE.RingGeometry(.022, .038, 10), dot = new THREE.CircleGeometry(.011, 6); // скатерть в кружок
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = -1.03 + i * .105, y = L + .28 + j * .1; for (const q of [ring, dot]) K.geo(q, M(x, y, .882), '#eceeea'); } }
    K.box(-1.02, L + .03, .88, -.5, L + .22, .886, '#4f9ccf');
    pot(-.92, L + .64, .7, .1, '#3a3836', 12, .5); pot(-.62, L + .64, .7, .1, '#b5653a', 16, .62); K.box(-.4, L, .53, .55, L + .4, .7, '#5b3a2c');
    pot(-.28, L + .4, .62, .08, '#8a4f2e', 14, .5); pot(0, L + .4, .62, .09, '#a65b38', 16, .55); pot(.32, L + .4, .62, .08, '#a65b38', 14, .55); for (const [x, r] of [[-.25, .09], [.02, .1], [.27, .08]]) pot(x, L, .8, r, '#e9e6de', 7, .3);
    K.box(.56, L + .42, .53, 1.06, L + .45, .88, '#d8d4c8'); K.box(.58, L, .54, .61, L + .42, .57, '#777'); K.box(1.02, L, .54, 1.05, L + .42, .57, '#777'); K.geo(potG, M(.85, L + .5, .7, 0, .15, .1, .12), '#24519c'); pot(.64, L + .45, .72, .055, '#b8b6ae', 5, .25);
    for (let i = 0; i < 3; i++) K.geo(potG, M(.68 + i * .14, L + .14, .72, 0, .055, .28, .055, Math.PI), pick(['#8fb3c4', '#a9c5cf', '#5b86ae']));
    // заросли: длинные листья дугой из каждого горшка, плети с подоконника
    for (const [x, y, z, k, len] of [[-.92, L + .8, .7, 16, .62], [-.62, L + .8, .72, 26, .74], [-.28, L + .53, .64, 22, .62], [0, L + .54, .66, 26, .66], [.32, L + .53, .66, 24, .66], [.64, L + .54, .74, 10, .4], [-.3, w + .11, .32, 14, .34], [.12, w + .12, .34, 18, .36]]) for (let i = 0; i < k; i++) { const a = rr(-.35, 3.5), q = len * rr(.55, 1.1); leaf(x + rr(-.05, .05), y, z, q * rr(.45, 1), a, q * rr(.5, 1.05), pick(GREEN)); }
    for (let i = 0; i < 20; i++) { let x = rr(-.58, .62), y = w + .03, z = .64 + rr(0, .07); const n = 5 + i % 7; for (let j = 0; j < n; j++) { leaf(x, y, z, -.1, rr(.2, 2.9), rr(.05, .1), '#6f8f4a'); leaf(x, y - .03, z, .03, rr(.2, 2.9), rr(.07, .12), pick(GREEN)); x += rr(-.03, .03); y -= rr(.05, .09); z += rr(0, .012); } }
    for (let i = 0; i < 60; i++) { const v = R(), x = .88 + rr(-.13, .13) * (1 - v * .5); leaf(x, w + .5 - v * .62, .53 + rr(0, .04), rr(-.07, .05), rr(.2, 2.9), rr(.05, .11), pick(GREEN)); }
    for (let i = 0; i < 16; i++) leaf(.86, w + .42 - i * .02, .53, rr(-.1, .22), rr(.3, 2.8), rr(.08, .2), pick(GREEN)); for (let i = 0; i < 12; i++) leaf(rr(-.1, .35), w - .02, .52, -rr(.2, .7), rr(.6, 2.4), rr(.03, .12), pick(GREEN)); // плющ и свисающая зелень
    fb(K, lf, 1.0, 1.32, L + 1.15, L + 1.75, 0, .02, '#7a3a24'); fb(K, lf, 1.03, 1.29, L + 1.18, L + 1.72, .02, .026, '#e9dcc4'); for (let i = 0; i < 5; i++) fb(K, lf, 1.07 + (i % 2) * .03, 1.25 - (i % 2) * .03, L + 1.22 + i * .1, L + 1.27 + i * .1, .026, .03, '#a8322a');
    col(S.x0, S.x1, L, L + 1.1, S.z0, .9); }
  // дверь подъезда
  const dl = new Batch(); dl.box(-1, .01, -.03, 0, 1.89, .03, '#26221f'); for (const [a, b, c, d] of [[-1, -.95, 0, 1.89], [-.05, 0, 0, 1.89], [-.95, -.05, 1.84, 1.89], [-.95, -.05, .01, .08]]) dl.box(a, c, -.045, b, d, .036, '#332e2b'); dl.box(-.93, .84, -.1, -.9, 1.08, -.07, '#8f8c85'); for (const v of [.86, 1.04]) dl.box(-.925, v, -.08, -.905, v + .02, -.03, '#8f8c85'); dl.box(-.95, .92, -.05, -.87, 1.0, -.04, '#6a665f');
  const leafM = dl.mesh(mats.ext); leafM.matrixAutoUpdate = true; leafM.position.set(.5, DY0, .035); leafM.name = 'house:door'; scene.add(leafM);
  const dcol = col(-.5, .5, DY0 - .1, 2.5, -.02, .1); let want = 0, ang = 0;
  ctx.interactables.push({ pos: V(0, 1.7, .1), r: 2, label: () => want ? 'Close the entrance door' : 'Open the entrance door', act: () => { want = want ? 0 : 1; dcol.off = !!want; } });
  ctx.updaters.push(dt => { const t = want * -1.75; // наружу, как на фото двора
    if (ang === t) return; ang += Math.sign(t - ang) * Math.min(Math.abs(t - ang), dt * 3.2); leafM.rotation.y = ang; ctx.shadowsDirty(); });

  sd = SEED[5];
  await tick();
  // ================= ЗЕМЛЯ: один меш по сетке рельефа, покрытие рисует карта-маска =================
  // Маска в метрах сцены: красный асфальт, зелёный плитка, синий утоптанная земля, чёрный трава. Линии проездов из review/yard-osm.json.
  const MK = { x: -92, z: -126, L: 204 }, lane = [[41.8, -5], [-25.8, -5.5], [-30.9, 0], [-33, 6.5], [-32.6, 17.9], [-32, 24]], up11 = [[54.9, 26], [54.9, 17.3], [50.1, -12.4], [-3.1, -64.9], [-29.1, -90.6], [-50.2, -112.2]];
  const TRAILS = [[[-2, -9.4], [-5.4, -14.5], [-3, -22.5], [-7, -29.5], [-16, -35.5], [-26, -39]], [[-24, -9.4], [-14, -17.5], [-3, -22.5], [10, -20], [19, -21.6], [31, -21], [41, -13.6], [42.6, -8.4]], [[10, -20], [6, -31], [-7, -29.5]], [[-26, -41], [-14, -50], [-4, -63]], [[31, -21], [35, -25.4]], [[22.3, -13.9], [22.1, -17], [22.6, -21.4]], [[-26, -7.4], [-29.4, -16], [-29.4, -29], [-31.4, -35]], [[-14, -17.5], [-24, -26], [-29.4, -31]]];
  const maskC = document.createElement('canvas'); maskC.width = maskC.height = 2048; const mc = maskC.getContext('2d', { willReadFrequently: true });
  { const k = 2048 / MK.L, box = (c, x0, x1, z0, z1) => { mc.fillStyle = c; mc.fillRect(x0, z0, x1 - x0, z1 - z0); }, line = (c, w, p, a = 1) => { mc.strokeStyle = c; mc.globalAlpha = a; mc.lineWidth = w; mc.lineJoin = mc.lineCap = 'round'; mc.beginPath(); p.forEach((q, i) => i ? mc.lineTo(...q) : mc.moveTo(...q)); mc.stroke(); mc.globalAlpha = 1; };
    const A = '#f00', PV = '#0f0', E = '#00f', G = '#000', spot = (x, z, a, b) => { for (const [q, al] of [[1.25, .45], [1, 1]]) { mc.fillStyle = E; mc.globalAlpha = al; mc.beginPath(); mc.ellipse(x, z, a * q, b * q, 0, 0, 6.2832); mc.fill(); } mc.globalAlpha = 1; };
    mc.fillStyle = G; mc.fillRect(0, 0, 2048, 2048); mc.setTransform(k, 0, 0, k, -MK.x * k, -MK.z * k);
    for (const t of TRAILS) { line(E, 2.2, t, .42); line(E, 1, t); } spot(HILL.x, HILL.z, 9.6, 6.6); spot(-3, -22.5, 3.6, 2.2); line(E, 1.5, [[47.7, 11], [46.8, -2.7], [41, -5.8]]);
    box(PV, MK.x, MK.x + MK.L, 15.4, 18.3); box(PV, MK.x, MK.x + MK.L, 36.2, 38.4); box(PV, X0 - 1, X1 + 1, Z1, Z1 + 1.1); box(PV, SHOP.x0 - .5, SHOP.x1 + .5, Z1, 15.6); box(PV, -65, -43, 9, 16);
    line(A, 5.2, lane); line(A, 4.6, up11); line(A, 4, [[50.1, -12.4], [54.4, -16.9], [61, -20.2], [68.9, -21], [90.7, -19.3], [101.8, -15.6]]); line(A, 4, [[13.5, -80.7], [-3.1, -64.9]]); line(A, 3.4, [[-41.6, -13], [-41.6, 14]]); mc.fillStyle = A; mc.beginPath(); for (const q of [[-33, 1], [-26, -7], [-30.6, -12], [-30.8, -17.2], [-44, -17.2], [-44, -10], [-35.4, -4]]) mc.lineTo(...q); mc.fill();
    mc.fillStyle = A; mc.beginPath(); for (const q of [[-41, -68], [-30, -56], [-14, -62], [-4, -66], [-22, -84]]) mc.lineTo(...q); mc.fill();    // стоянка на склоне
    box(A, X0 - 1, X1 + .5, -9.7, 0); box(A, 15.2, 34.4, -13.4, -9); box(G, 28, 34.4, -13.5, -11.7); box(A, MK.x, MK.x + MK.L, 20.6, 34); box(G, -13.4, -9.4, -1.5, -.1); box(G, 24.6, 30.4, -1.5, -.1); }
  await tick();
  // на точку один байт: 1 асфальт, 2 плитка, 4 земля, 8 любое покрытие. Все четыре канала занимали бы 17 МБ
  const maskD = new Uint8Array(2048 * 2048); for (let y = 0; y < 2048; y += 256) { const d = mc.getImageData(0, y, 2048, 256).data; for (let i = 0, o = y * 2048; i < d.length; i += 4, o++) maskD[o] = (d[i] > 127) | (d[i + 1] > 127) << 1 | (d[i + 2] > 127) << 2 | (d[i] + d[i + 1] + d[i + 2] > 150) << 3; }
  const bare = (x, z) => { const i = Math.round((x - MK.x) / MK.L * 2048), j = Math.round((z - MK.z) / MK.L * 2048); if (i < 0 || j < 0 || i > 2047 || j > 2047) return false; return (maskD[j * 2048 + i] & 8) > 0; };
  // покрытие под ногами для звука шагов: пороги и порядок те же, что в шейдере земли
  ctx.groundKind = (x, z) => { const i = Math.round((x - MK.x) / MK.L * 2048), j = Math.round((z - MK.z) / MK.L * 2048), m = maskD[j * 2048 + i]; if (i >= 0 && j >= 0 && i < 2048 && j < 2048) { if (inShop(x, z) && z < BLD.z1 + 2.7) return 'pave'; if (m & 1) return 'asphalt'; if (m & 2) return 'pave'; if (m & 4) return 'ground'; } return x > 15 && x < 42 && z > -25 && z < -14.2 ? 'ground' : 'grass'; };
  { const t = once(new THREE.CanvasTexture(fit(maskC))); t.flipY = false; t.anisotropy = 4; uMask.value = t;
    // дороги района: одна карта 1120 м, около метра на точку; тротуары только у Бастионной
    const r = canvas(1024, 1024, c => { const k = 1024 / 1120; c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.setTransform(k, 0, 0, k, 560 * k, 560 * k); c.lineCap = c.lineJoin = 'round'; const ln = (q, w, s) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); q.p.forEach((a, i) => i ? c.lineTo(...a) : c.moveTo(...a)); c.stroke(); };
      for (const q of WAYS) if (q.w > 13) ln(q, q.w + 9, '#0f0'); for (const q of WAYS) if (q.w > 13) ln(q, q.w + 4, '#000'); for (const q of WAYS) ln(q, q.w, '#f00'); }); r.flipY = false; r.wrapS = r.wrapT = THREE.ClampToEdgeWrapping; r.colorSpace = THREE.NoColorSpace; r.anisotropy = 8; r.needsUpdate = true; uRoad.value = r; ctx.roadMap = r; }
  const landM = patch(new THREE.MeshStandardMaterial({ map: T.grass, roughness: 1 }), 'land', [['#include <common>', 'uniform sampler2D uMask, uRoad, uAsp, uPav, uSnd, uWear;'], [at, `
    vec2 gp=vHP.xz, gq=gp+512.; vec2 mu=(gp-vec2(${MK.x}.,${MK.z}.))/${MK.L}.; vec3 mk=mix(texture2D(uRoad,(gp+560.)/1120.).rgb,texture2D(uMask,mu).rgb,step(abs(mu.x-.5),.5)*step(abs(mu.y-.5),.5)); float n1=texture2D(uMac,gq*.9/16.).r, n2=texture2D(uMac,gq*.13/16.).r, n3=texture2D(uMac,gq*.05/16.).b;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.4,.5,.1)))*vec3(1.12,1.04,.62),.42)*(.60+.42*n2); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.55,1.18,.80),smoothstep(2.6,.2,abs(gp.y+10.6)+n1*1.4)*step(-26.,gp.x)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.28,1.08,.72),smoothstep(.5,.72,n3));
    float bk=smoothstep(.05,.14,1.-normalize(vHN).y)*step(12.,gp.x)*smoothstep(44.,38.,gp.x); mk.b=max(mk.b,bk*(.30+.62*n1)); float dz=smoothstep(12.,16.5,gp.x+n1*3.)*smoothstep(46.,40.,gp.x)*smoothstep(-13.2,-13.9,gp.y)*smoothstep(-30.,-24.,gp.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.34)))*vec3(1.36,1.12,.86)*(.72+.55*n1),dz*(.80+.2*n2)); // сухой склон над мусоркой // голая земля откоса
    float we=smoothstep(.40,.62,mk.b+(n1-.5)*.8), wp=smoothstep(.42,.58,mk.g), wa=smoothstep(.40,.60,mk.r+(n1-.5)*.25);
    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(uSnd,gp/4.).rgb*mix(vec3(.60,.57,.55),vec3(.40,.38,.36),bk)*(.8+.4*n2),we);
    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(uPav,gp/2.).rgb*(.85+.3*n2),wp);
    { vec3 as=texture2D(uAsp,gp/5.).rgb*vec3(.70,.75,.82)*(.84+.36*n2), we2=texture2D(uWear,mat2(.996,.087,-.087,.996)*gq/16.).rgb;
      as*=1.+(we2.g-.5)*.5; as*=1.-.22*we2.b; as*=1.-.34*we2.r*smoothstep(.62,.8,n3+.35*n1); // заплатки со швом и трещины
      as*=1.-.28*smoothstep(.62,.8,n1*.6+n2*.5); as=mix(as,as*vec3(.80,.77,.70),(1.-smoothstep(0.,1.1,abs(gp.y)))); // пятна и грязь у стены
      as*=1.-.24*smoothstep(.66,.82,texture2D(uMac,gq*1.7/16.).b)*smoothstep(-4.6,-6.4,gp.y); // масло под машинами
      diffuseColor.rgb=mix(diffuseColor.rgb,as,wa); }`], LIT]);
  { const w = GX.length, P = [], N = [], U2 = [], ix = []; GZ.forEach((z, j) => GX.forEach((x, i) => { const h = GH[j][i], a = Math.max(0, i - 1), b = Math.min(w - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(GZ.length - 1, j + 1), n = V(-(GH[j][b] - GH[j][a]) / (GX[b] - GX[a]), 1, -(GH[d][i] - GH[c][i]) / (GZ[d] - GZ[c]));
      if (z > -8 && z < .1 && x > X0 && x < X1) n.set(0, 1, 0); n.normalize(); P.push(x, h, z); N.push(n.x, n.y, n.z); U2.push(x, z); }));
    for (let j = 0; j + 1 < GZ.length; j++) for (let i = 0; i + 1 < w; i++) { if (GX[i] > X0 - .01 && GX[i + 1] < X1 + .01 && GZ[j] > -.01 && GZ[j + 1] < Z1 + .01) continue; const a = j * w + i, b = a + 1, d = a + w, c = d + 1; ix.push(a, d, c, a, c, b); }
    const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['uv', U2, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(ix);
    const m = new THREE.Mesh(g, landM); m.name = 'house:land'; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }
  const drape = (x0, x1, z0, z1, c, up = .02) => q4(B.ext, [x0, gy(x0, z0) + up, z0], [x1, gy(x1, z0) + up, z0], [x1, gy(x1, z1) + up, z1], [x0, gy(x0, z1) + up, z1], [0, 1, 0], c);
  const curb = (x0, x1, z0, z1) => { const n = Math.ceil((x1 - x0) / 6), c = '#aba59a'; for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), p = gy(a, z0) + .1, q = gy(b, z0) + .1; q4(B.ext, [a, p, z0], [b, q, z0], [b, q, z1], [a, p, z1], [0, 1, 0], c); for (const [z, s] of [[z0, -1], [z1, 1]]) q4(B.ext, [a, p - .3, z], [b, q - .3, z], [b, q, z], [a, p, z], [0, 0, s], c); } };
  for (let x = -88; x < 110; x += 6) { drape(x, x + 2.6, 26.4, 26.54, '#e4e2da'); drape(x, x + 1.2, 23.3, 23.42, '#e4e2da'); drape(x + 2, x + 3.2, 30.4, 30.52, '#e4e2da'); } for (let x = -90; x < 110; x += 10) drape(x, x + 10, 32.05, 32.2, '#a34f3c');
  for (let i = 0; i < 9; i++) drape(-50.6, -45.8, 21.4 + i * 1.35, 22 + i * 1.35, '#e9e7df');      // зебра у кинотеатра
  for (const [a, b] of [[-90, -35.4], [-29.4, 52.2], [57.4, 110]]) curb(a, b, 20.45, 20.6); curb(-90, 110, 34, 34.15); for (const [a, b] of [[X0, -3.2], [-.8, 15.2], [34.4, 41.2]]) curb(a, b, -9.86, -9.7); curb(15.2, 17.8, -13.56, -13.4); curb(28, 34.4, -11.86, -11.7); curb(-43.6, -39.2, -17.34, -17.2);

  await tick();
  // ================= МАШИНЫ, ПЛОЩАДКА, МЕЛОЧИ ДВОРА =================
  const ext = (pts, w) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const q = new THREE.ExtrudeGeometry(s, { depth: w - .12, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 1, steps: 1 }); q.translate(0, 0, -(w - .12) / 2); return q; };
  // профиль с арками колёс; верх кабины и нос в плане уже
  const prof = (L, y0, top) => { const l = L / 2, w = l * .62, q = [[-l + .03, y0]]; for (const c of [-w, w]) for (let i = 0; i <= 6; i++) { const a = Math.PI * (1 - i / 6); q.push([c + Math.cos(a) * .37, Math.max(y0, .31 + Math.sin(a) * .37)]); } return [...q, [l - .03, y0], ...top]; };
  const slim = (g, f) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * f(P.getX(i), P.getY(i))); g.computeVertexNormals(); return g; }, nose = l => x => 1 - .13 * Math.abs(x / l) ** 5, tap = (a, b, k) => (x, y) => 1 - k * Math.min(1, Math.max(0, (y - a) / (b - a)));
  const mk = (L, w, y0, top, cab, cw, roof, belt, doors) => ({ L, w, body: slim(ext(prof(L, y0, top), w), nose(L / 2)), cab: slim(ext(cab, cw), tap(cab[0][1], cab[2][1], .17)), roof, belt, doors, cw });
  const CAR = {
    sedan: mk(4.4, 1.74, .24, [[2.17, .5], [2.12, .66], [1.9, .78], [1.02, .9], [-1.5, .95], [-2.1, .9], [-2.17, .6]], [[-1.62, .9], [1.12, .9], [.34, 1.38], [-.9, 1.38]], 1.56, [-.92, .36, 1.4], .9, [.82, -.12, -1.02]),
    hatch: mk(4, 1.72, .24, [[1.97, .5], [1.92, .68], [1.72, .82], [.92, .95], [-1.86, 1.0], [-1.97, .6]], [[-1.88, .95], [1.02, .95], [.28, 1.44], [-1.62, 1.44]], 1.55, [-1.62, .3, 1.46], .95, [.76, -.2, -1.0]),
    suv: mk(4.5, 1.84, .34, [[2.22, .6], [2.18, .9], [1.95, 1.02], [1.05, 1.12], [-2.16, 1.16], [-2.22, .7]], [[-2.12, 1.1], [1.16, 1.1], [.5, 1.66], [-1.9, 1.66]], 1.66, [-1.9, .5, 1.69], 1.1, [.86, -.16, -1.06]),
    van: mk(5, 1.9, .3, [[2.47, .55], [2.47, .78], [2.43, .94], [2.32, 1.05], [2.1, 1.11], [1.86, 1.16], [1.12, 1.96], [.9, 2.06], [-2.3, 2.08], [-2.46, 1.96], [-2.47, .6]], [[1.0, 1.98], [1.92, 1.06], [1.86, 1.02], [.95, 1.9]], 1.66, [-2.2, .86, 2.1], 1.06, [1.0, .05, -1.1]) };
  const wheel = new THREE.CylinderGeometry(.31, .31, .2, 12); wheel.rotateX(Math.PI / 2); const hub = new THREE.CylinderGeometry(.18, .18, .22, 8); hub.rotateX(Math.PI / 2); const box1 = new THREE.BoxGeometry(1, 1, 1);
  function car(x, z, ry, type, c, solid = true) { const T = CAR[type], h = gy(x, z), ca = Math.cos(ry), sa = -Math.sin(ry), m = M(x, h, z, ry).multiply(M(0, 0, 0, 0, 1, 1, 1, 0, Math.atan((gy(x + ca, z + sa) - gy(x - ca, z - sa)) / 2))), put = (b, q, l, cc) => (cc === c || cc === '#3b464e' ? B.car : b).geo(q, m.clone().multiply(l), cc), w = T.w, e = B.ext, l = T.L / 2, van = type === 'van', DK = '#1b1c1f', B1 = (x0, x1, y0, y1, z0, z1, cc, b = e) => put(b, box1, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0), cc);
    put(e, T.body, M(0, 0, 0), c); put(B.pane, T.cab, M(0, 0, 0), '#3b464e'); const [a, b, y] = T.roof, cw = T.cw / 2; B1(a, b, y - .03, y + .02, -cw * .84, cw * .84, c);
    const lean = (x0, y0, x1, y1, z0, z1, t, cc) => { for (const k of [-1, 1]) { const A = V(x0, y0, k * z0), D = V(x1, y1, k * z1).sub(A), L = D.length(); put(e, box1, new THREE.Matrix4().compose(A.addScaledVector(D, .5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()), V(t, L, .05)), cc); } }; // стойки
    if (!van) { const r0 = T.belt, k = cw * .84; lean(b + .74, r0, b + .02, y, cw, k, .07, c); lean(-.12, r0, -.16, y, cw + .005, k + .005, .09, DK); lean(a - .62 + (type === 'sedan' ? 0 : .38), r0, a, y, cw, k, type === 'sedan' ? .12 : .2, c); }
    else { const W = w / 2; for (const k of [-1, 1]) { const z0 = k * W - .012, z1 = k * W + .012; B1(.25, .98, 1.22, 1.78, z0, z1, '#3b464e', B.pane); B1(1.06, 1.36, 1.22, 1.6, z0, z1, '#3b464e', B.pane); B1(-1.05, .08, 1.26, 1.3, z0, z1, '#9b9d9c'); B1(-2.35, 1.2, .5, .56, z0, z1, '#a7a9a8'); B1(-2.49, -2.45, 1.3, 1.85, k > 0 ? .1 : -.75, k > 0 ? .75 : -.1, '#3b464e', B.pane); } }
    if (van) { B1(2.4, 2.545, .7, .93, -.5, .5, '#1d1e20'); for (const v of [.75, .81, .87]) B1(2.5, 2.555, v, v + .014, -.48, .48, '#5a5c5e'); // нос: лобовое стекло, решётка, фары с поворотниками, дворники
      const W0 = M(1.545, 1.615, 0, 0, .93, .02, 1.5, 0, -.824); put(B.pane, box1, W0, '#3b464e'); for (const k of [-1, 1]) { put(e, box1, M(1.79, 1.33, k * .33, 0, .03, .03, .6, 0, -.824), DK); B1(2.4, 2.55, .72, .93, k * .64 - .13, k * .64 + .13, '#c9d0d2'); B1(2.5, 2.558, .75, .9, k * .64 - .1, k * .64 + .1, '#f4f6f4'); B1(2.36, 2.52, .72, .93, k * .81 - .04, k * .81 + .04, '#c98a3a'); } }
    for (const x of T.doors) for (const k of [-1, 1]) B1(x - .008, x + .008, y - (van ? .15 : 1.0) - (van ? 1.45 : 0), van ? 1.98 : T.belt - .02, k * w / 2 - .01, k * w / 2 + .004, '#4a4c4e');
    if (!van) for (const k of [-1, 1]) { for (const x of [T.doors[1] + .1, T.doors[2] + .1]) B1(x, x + .17, T.belt - .16, T.belt - .13, k * w / 2 - .01, k * w / 2 + .022, '#55585a'); }
    for (const k of [-1, 1]) B1((van ? 1.36 : b + .5), (van ? 1.5 : b + .62), T.belt + .06, T.belt + (van ? .34 : .2), k * w / 2 - (k < 0 ? .2 : -.02), k * w / 2 + (k > 0 ? .2 : -.02), van ? DK : c); // зеркала
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const q = M(sx * l * .62, .31, sz * (w / 2 - .09)); put(e, wheel, q, DK); put(e, hub, q, '#a9acb0'); const x = sx * (l - .03), z = sz * (w / 2 - .34), hy = van ? .8 : T.belt - .26; if (sx < 0 && van) B1(x - .03, x + .01, .8, 1.25, z + sz * .1 - .05, z + sz * .1 + .05, '#a8241f'); else if (!van) B1(x - .06, x + .06, hy - .07, hy + .07, z - .19, z + .19, sx > 0 ? '#e9ebe6' : '#a8241f'); }
    B1(l - .06, l + .03, T.belt - .3, T.belt - .2, -.4, .4, DK); for (const k of [-1, 1]) { B1(k * l - .06, k * l + .06, .34, .5, -w / 2 + .14, w / 2 - .14, van || type === 'suv' ? '#2b2d2f' : c); B1(k * l + (k > 0 ? .06 : -.075), k * l + (k > 0 ? .075 : -.06), .37, .48, -.26, .26, '#e4e4e0'); }
    if (solid) { const s = Math.abs(Math.sin(ry)) > .7, hx = s ? w / 2 : l, hz = s ? l : w / 2; col(x - hx, x + hx, h - .3, h + 1.5, z - hz, z + hz); } }
  const CC = ['#c3c7c9', '#33373d', '#eceae4', '#6b1f22', '#2e3b52', '#8a8f93', '#e9e9e6', '#3c4a40', '#2b2d31', '#5f7f9c'];
  // во дворе носом к дому; против двери, x 0, стоит Mini Cooper (src/mini.js): x -4..4 не занимать
  const NOSE = -Math.PI / 2; for (const [x, z, t, c, a = NOSE] of [[-20.6, -7.3, 'hatch', '#8a8f93'], [-17.8, -7.2, 'sedan', '#eceae4'], [-9.4, -7.2, 'suv', '#33373d'], [12.8, -8.2, 'sedan', '#b9bcbb', 0], [30.4, -9, 'van', '#dfe0dc'], [33.2, -9.2, 'suv', '#1f2226'], [37.4, -7.3, 'hatch', '#c3c7c9'], [47.6, -7.3, 'sedan', '#6b1f22']]) car(x, z, a, t, c);
  // верхний проезд вдоль 11-А, под 45 градусов
  for (const [x, z, t, c] of [[39.6, -21.4, 'sedan', '#d9dbda'], [32.6, -28.2, 'hatch', '#eceae4'], [26.4, -34.4, 'sedan', '#8a8f93']]) { car(x, z, -.778, t, c, false); const g = gy(x, z); for (const k of [-1.3, 0, 1.3]) col(x + k * .71 - .9, x + k * .71 + .9, g - .5, g + 1.5, z + k * .70 - .9, z + k * .70 + .9); }
  for (const x of [-70, -61, -40.5, -22, -16.4, -10.6, -.6, 5.2, 24, 29.8, 35.4, 63, 80]) car(x, 21.75, R() < .8 ? Math.PI : 0, pick(['sedan', 'sedan', 'hatch', 'suv']), pick(CC));
  for (const x of [-64, -36, -20, -14.2, -8, 14, 20, 38, 44, 74]) car(x, 33, 0, x === -8 ? 'van' : pick(['sedan', 'hatch', 'suv']), x === -8 ? '#eceae4' : pick(CC));
  car(-41, 24.9, Math.PI, 'sedan', '#c9b13a', false); car(72, 28.4, 0, 'hatch', '#8c2323', false); for (const [x, z] of [[-28, -64], [-22, -67.5], [-16, -66]]) car(x, z, 0, pick(['sedan', 'hatch']), pick(CC), false);
  // площадка собрана вокруг (18.4, -21.5) и целиком переезжает на холмик
  { const keep = B.ext, t = B.ext = new Batch(), c0 = colliders.length, dx = HILL.x - 18.4, dz = HILL.z + 21.5;
  // полосатый столб: спираль двух-трёх цветов
  const pole = (x, z, h, cs, r = .1, y0 = 0, solid = true) => { const n = 8, k = Math.round(h / .13); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = [Math.cos(a), Math.sin(a)], q = [Math.cos(b), Math.sin(b)], v0 = y0 + j * h / k, v1 = y0 + (j + 1) * h / k;
      q4(B.ext, [x + p[0] * r, v0, z + p[1] * r], [x + q[0] * r, v0, z + q[1] * r], [x + q[0] * r, v1, z + q[1] * r], [x + p[0] * r, v1, z + p[1] * r], [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], j >= k - 2 ? cs[0] : cs[Math.floor((i + j) / 2) % cs.length]); }
    B.ext.geo(potG, M(x, y0 + h, z, 0, r, .03, r), cs[0]); if (solid) col(x - r, x + r, 0, h, z - r, z + r); };
  const RED = '#c8322b', YEL = '#eec22f', BLU = '#2f6db3', WHT = '#f1efe6', GRN = '#3d8f4b';
  const stick = (a, b, r, c) => { const A = V(...a), D = V(...b).sub(A), L = D.length(); B.ext.geo(tube, new THREE.Matrix4().compose(A.clone().addScaledVector(D, .5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()), V(r, L, r)), c); };
  const sandbox = (x, z, w, c1, c2) => { const e = B.ext; for (const s of [-1, 1]) { e.box(x - w, 0, z + s * w - .06, x + w, .32, z + s * w + .06, c1); e.box(x - w, .32, z + s * w - .12, x + w, .36, z + s * w + .12, c2); e.box(x + s * w - .06, 0, z - w, x + s * w + .06, .32, z + w, c1); e.box(x + s * w - .12, .32, z - w, x + s * w + .12, .36, z + w, c2); } e.box(x - w, 0, z - w, x + w, .16, z + w, '#dcc592'); };
  await tick();
  { // горка в зелёной песочнице с домиком-крышей
    const x = 13.6, z = -22; sandbox(x, z + 1, 1.7, GRN, YEL); for (const s of [-.45, .45]) { pole(x + s, z - .9, 2.3, [BLU, YEL, RED]); pole(x + s, z - 1.9, 2.3, [BLU, WHT]); }
    B.ext.box(x - .45, 1.42, z - 1.9, x + .45, 1.5, z - .9, '#a8743f'); q4(B.ext, [x - .33, 1.5, z - .9], [x + .33, 1.5, z - .9], [x + .33, .3, z + 1.8], [x - .33, .3, z + 1.8], [0, .91, .41], '#b9c0c6'); q4(B.ext, [x - .33, 1.45, z - .9], [x + .33, 1.45, z - .9], [x + .33, .25, z + 1.8], [x - .33, .25, z + 1.8], [0, -.91, -.41], '#8f979d');
    for (const s of [-.36, .36]) stick([x + s, 1.66, z - .9], [x + s, .46, z + 1.8], .05, RED); for (let i = 1; i < 6; i++) stick([x - .4, i * .25, z - 2.6 + i * .13], [x + .4, i * .25, z - 2.6 + i * .13], .025, YEL); for (const s of [-.4, .4]) stick([x + s, 0, z - 2.7], [x + s, 1.5, z - 1.9], .03, YEL);
    for (const s of [-1, 1]) { const a = [x, 3.05, z - 2.1], b = [x, 3.05, z - .7], c = [x + s * .8, 2.15, z - .7], d = [x + s * .8, 2.15, z - 2.1], n = nrm(a, b, c), u = n[1] > 0 ? n : neg(n); q4(B.ext, a, b, c, d, u, GRN); q4(B.ext, a, b, c, d, neg(u), YEL); stick([x, 3.05, z - .7], [x + s * .8, 2.15, z - .7], .05, YEL); }
    col(x - .5, x + .5, 0, 2.3, z - 2.7, z + 1.8); }
  { // красная песочница под навесом
    const x = 22.6, z = -19.5; sandbox(x, z, 1.6, RED, YEL); for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) pole(x + a, z + b, 2, [YEL, BLU, RED]); for (const s of [-1, 1]) { const a = [x - 1.6, 2.6, z], b = [x + 1.6, 2.6, z], c = [x + 1.6, 1.95, z + s * 1.7], d = [x - 1.6, 1.95, z + s * 1.7], n = nrm(a, b, c), u = n[1] > 0 ? n : neg(n); q4(B.ext, a, b, c, d, u, '#d9b57a'); q4(B.ext, a, b, c, d, neg(u), '#b08a55'); } }
  await tick();
  { // столбы с красной балкой, турник с лесенками, качели
    pole(16.8, -25.6, 1.4, [WHT, GRN]); pole(18.8, -25.6, 2.1, [WHT, RED, BLU]); pole(20.8, -25.6, 1.4, [WHT, BLU]); stick([16.8, 1.3, -25.6], [18.8, 1.95, -25.6], .07, RED); stick([18.8, 1.95, -25.6], [20.8, 1.3, -25.6], .07, RED);
    pole(24.6, -25, 2.9, [RED, YEL, BLU]); pole(26.2, -25, 2.9, [YEL, RED]); stick([24.6, 2.7, -25], [26.2, 2.7, -25], .04, BLU); for (const s of [25.15, 25.65]) stick([s, 2.7, -25], [s, .5, -25], .012, '#888'); B.ext.box(25.05, .46, -25.15, 25.75, .5, -24.85, YEL);
    const xs = [9.8, 10.5, 11.2, 11.9], z = -16.6, cs = [BLU, BLU, BLU, BLU]; for (let i = 0; i < 4; i++) { stick([xs[i], 0, z], [xs[i], 2.3, z], .04, cs[i]); stick([xs[i], 0, z - 1.6], [xs[i], 2.3, z - 1.6], .04, cs[i]); stick([xs[i], 2.3, z], [xs[i], 2.3, z - 1.6], .035, RED); } for (const q of [z, z - 1.6]) { stick([9.8, 2.3, q], [11.9, 2.3, q], .04, RED); for (let i = 1; i < 6; i++) stick([10.5, i * .38, q], [11.2, i * .38, q], .022, i % 2 ? YEL : BLU); } col(9.75, 11.95, 0, 2.3, z - .05, z + .05); col(9.75, 11.95, 0, 2.3, z - 1.65, z - 1.55);
    for (let i = 4; i < 16; i++) { const x = 9.2 + i * 1.18; if (i < 15) { stick([x, .75, -27.4], [x + .59, 1, -27.4], .02, BLU); stick([x + .59, 1, -27.4], [x + 1.18, .75, -27.4], .02, BLU); } stick([x, 0, -27.4], [x, .8, -27.4], .025, i % 2 ? YEL : BLU); } col(13.9, 27, 0, 1, -27.45, -27.35); }

    B.ext = keep; shift(t, keep, dx, hillY, dz); for (const q of colliders.slice(c0)) { q.x0 += dx; q.x1 += dx; q.z0 += dz; q.z1 += dz; q.y0 += hillY; q.y1 += hillY; } }
  const stick = (a, b, r, c) => { const A = V(...a), D = V(...b).sub(A), L = D.length(); B.ext.geo(tube, new THREE.Matrix4().compose(A.clone().addScaledVector(D, .5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()), V(r, L, r)), c); };
  const EXT = B.ext; B.ext = B.det; // мелочь у откоса отдельным мешем: издали её не рисуем
  // мусорка, сарай вплотную и подпорная стенка у подножия откоса (yard/IMG_5983, IMG_6781)
  const BIN = { x0: 17.8, x1: 22.2, z0: -13.3, z1: -10.7 };
  { const e = B.ext, { x0, x1, z0, z1 } = BIN, YL = '#c9a63c', rib = (a, b, c, d) => { const L = Math.hypot(c - a, d - b), n = Math.round(L / .2); for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, k = i % 2 * .03, X = [lerp(a, c, p), lerp(a, c, q)], Z = [lerp(b, d, p), lerp(b, d, q)], h = a === c; e.box(X[0] - (h ? .015 + k : 0), .07, Z[0] - (h ? 0 : .015 + k), X[1] + (h ? .015 - k : 0), 2, Z[1] + (h ? 0 : .015 - k), i % 2 ? '#707a7c' : '#8a9496'); } };
    rib(x0, z0, x1, z0); rib(x0, z0, x0, z1); rib(x1, z0, x1, z1); for (const [x, z] of [[x0, z0], [(x0 + x1) / 2, z0], [x1, z0], [x0, z1], [x1, z1]]) { stick([x, 0, z + .05], [x, 2.1, z + .05], .04, YL); } stick([x0, 2, z0 + .05], [x1, 2, z0 + .05], .025, YL); e.box(x0 + 1, 1.6, z0 + .03, x0 + 1.3, 1.84, z0 + .05, '#c9572e');
    col(x0, x1, -.2, 2, z0 - .06, z0 + .1); for (const x of [x0, x1]) col(x - .06, x + .06, -.2, 2, z0, z1 + .08);
    for (const [bx, bz, a] of [[19, -12.35, .05], [20.95, -12.3, -.07]]) { const P = (u, v, w) => { const c = Math.cos(a), k = Math.sin(a); return [bx + u * c + w * k, v, bz - u * k + w * c]; }, q = (A, C, D, E, c) => { const n = nrm(A, C, D); q4(e, A, C, D, E, n, c); q4(e, A, C, D, E, neg(n), c); }; // бак: низ уже верха
      const lo = [[-.56, .3, -.36], [.56, .3, -.36], [.56, .3, .36], [-.56, .3, .36]].map(p => P(...p)), hi = [[-.68, 1.2, -.52], [.68, 1.2, -.52], [.68, 1.2, .52], [-.68, 1.2, .52]].map(p => P(...p)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q(lo[i], lo[j], hi[j], hi[i], i % 2 ? '#646c70' : '#737c80'); stick(hi[i], hi[j], .035, '#8b9498'); } q(...lo, '#3c4144'); q(...hi.map(p => [p[0], 1.02, p[2]]), '#6b6358');
      for (const u of [-.45, .45]) for (const w of [-.3, .3]) { const p = P(u, .1, w); e.geo(wheel, M(p[0], .1, p[2], a + 1.57, .32, .32, .4), '#232426'); e.box(p[0] - .02, .16, p[2] - .02, p[0] + .02, .32, p[2] + .02, '#9aa0a2'); }
      for (const [u, w, l] of [[-.36, .5, .07], [-.24, .5, .1], [-.08, .5, .06]]) { const A = P(u, .72, .462), C = P(u + l, .72, .462), D = P(u + l, .9, .492), E = P(u, .9, .492); q(A, C, D, E, '#b79a3e'); }
      for (let i = 0; i < 9; i++) { const p = P(rr(-.45, .45), 1.06 + rr(0, .1), rr(-.32, .32)); e.geo(potG, M(...p, rr(0, 3), rr(.1, .2), rr(.12, .22), rr(.1, .18), rr(-.5, .5)), pick(['#e9e9ea', '#dfe3ea', '#3a3c40', '#b8a37e', '#7f97b5', '#f3f2ee'])); } col(bx - .75, bx + .75, 0, 1.25, bz - .6, bz + .6); }
    e.geo(new THREE.SphereGeometry(.3, 8, 6), M(16.6, .22, -12.7, .4, 1, .85, .8), '#eceef0'); e.geo(potG, M(16.62, .52, -12.68, 0, .07, .16, .07), '#dfe2e6'); for (let i = 0; i < 26; i++) { const x = rr(14, 24), z = rr(-13.2, -8.4); drape(x, x + rr(.03, .07), z, z + rr(.03, .06), pick(['#bfae62', '#b39d50', '#9c8445']), .012); }
    // сарай: белёный кирпич, крыша скатом вправо
    { const x = 22.7, z = -16.3, X = 26.9, z1 = -13.2, a = 2.75, b = 2.05, W = B.ext, WH = '#e9e7de'; W.box(x, -.4, z, X, b, z1, WH); for (let i = 0; i < 26; i++) { const u = rr(x + 1.5, X - .3), v = Math.pow(R(), 2) * 1.5 + .02, q = rr(.08, .3), t = rr(.04, .1); W.box(u, v, z1, u + q, v + t, z1 + .004, pick(['#c9c5b8', '#d8d5ca', '#b3aa9a', '#dad8cf'])); } for (const [Z, n] of [[z1, 1], [z, -1]]) q4(W, [x, b, Z], [X, b, Z], [X, b, Z], [x, a, Z], [0, 0, n], WH); q4(W, [x, b, z], [x, b, z1], [x, a, z1], [x, a, z], [-1, 0, 0], WH);
      const n = 26, y = t => lerp(a + .1, b + .02, t); for (let i = 0; i < n; i++) { const p = lerp(z - .3, z1 + .35, i / n), q = lerp(z - .3, z1 + .35, (i + 1) / n), u = i % 2 * .05, v = .05 - u; q4(e, [x - .3, y(-.07) + u, p], [x - .3, y(-.07) + v, q], [X + .3, y(1.07) + v, q], [X + .3, y(1.07) + u, p], nrm([x - .3, y(-.07) + u, p], [x - .3, y(-.07) + v, q], [X + .3, y(1.07) + v, q]), i % 2 ? '#a9aaa6' : '#b9bab5'); } e.quad([x - .3, y(-.07) - .03, z1 + .35], [x - .3, y(-.07) - .03, z - .3], [X + .3, y(1.07) - .03, z - .3], [X + .3, y(1.07) - .03, z1 + .35], [0, -1, 0], '#6d6a63');
      for (let i = 0; i < 40; i++) { const h = k => y(-.07 + k / 40 * 1.14), d = k => k % 2 * .06, X0 = x - .3 + i / 40 * (X - x + .6), X1 = X0 + (X - x + .6) / 40, Z = z1 + .36; q4(e, [X0, h(i) - .07 - d(i), Z], [X1, h(i + 1) - .07 - d(i + 1), Z], [X1, h(i + 1) + .05 - d(i + 1) * .6, Z], [X0, h(i) + .05 - d(i) * .6, Z], [0, 0, 1], i % 2 ? '#8f8f89' : '#a3a39d'); } // волна по краю шифера
      e.box(x + .25, 0, z1, x + 1.4, 2.1, z1 + .04, '#1f7a72'); for (let i = 0; i < 8; i++) e.box(x + .31 + i * .13, .06, z1 + .04, x + .42 + i * .13, 1.98, z1 + .055, i % 2 ? '#2a958a' : '#268a80'); e.box(x + 1.26, .98, z1 + .05, x + 1.32, 1.12, z1 + .1, '#33383a'); e.box(x + 2.2, 1.3, z1, x + 2.55, 1.6, z1 + .05, '#8a5a45'); e.geo(potG, M(X + .4, .14, z1 + .5, 0, .15, .28, .15), '#f1f1ee'); col(x, X, -.5, 3, z, z1); }
    // бурый бутовый камень держит склон
    B.stone.box(27.2, -.3, -13.95, 40.4, 1.5, -13.6); e.box(27.15, 1.5, -14, 40.45, 1.58, -13.55, '#8b8378'); col(27, 40.4, -.3, 1.58, -13.95, -13.6); }
  // старые деревья по бровке откоса: голые корни стекают вниз по земле
  const ROOTY = [[17.6, -18.1], [20.9, -17.7], [24.6, -18.4], [28.6, -18.6], [34.4, -18.4]];
  const tube4 = new THREE.CylinderGeometry(.85, 1, 1, 4, 1, true), root = (a, b, w, c) => { const A = V(...a), D = V(...b).sub(A), L = D.length(); B.ext.geo(tube4, new THREE.Matrix4().compose(A.addScaledVector(D, .5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()), V(w, L * 1.06, w)), c); };
  for (const [x, z] of ROOTY) for (let i = 0; i < 11; i++) { let a = 1.57 + (i - 5) * .42 + rr(-.12, .12), px = x + Math.cos(a) * .2, pz = z + Math.sin(a) * .2, py = gy(px, pz) + .3, w = rr(.07, .12); const n = 8 + (i % 4), L = rr(.26, .38) * (Math.sin(a) > .3 ? 1.1 : .75);
      for (let j = 1; j <= n; j++) { a += rr(-.62, .62); const qx = px + Math.cos(a) * L, qz = pz + Math.sin(a) * L; if (qz > (qx > 26.4 ? -14.6 : -13.9)) break; const qy = gy(qx, qz) + (j === n ? -.05 : rr(.02, .10)); root([px, py, pz], [qx, qy, qz], w, pick(['#756b60', '#847a6e', '#665c52'])); if (j === 2 && i % 2) { const b = a + rr(.5, .9) * (i % 4 ? 1 : -1), ex = qx + Math.cos(b) * L * 1.3, ez = qz + Math.sin(b) * L * 1.3; if (ez < -13.9) root([qx, qy, qz], [ex, gy(ex, ez) - .02, ez], w * .5, '#85776a'); } px = qx; py = qy; pz = qz; w *= .84; } }
  B.ext = EXT;
  // край стоянки за Mini: доски, обломки плит, сухие стебли (IMG_4622); тропинку x -3.2..-.8 не закрывать
  { const e = B.ext, plank = (x, z, l, w, a, c, y = .12) => e.geo(box1, M(x, gy(x, z) + y, z, a, l, .05, w, rr(-.03, .05), rr(-.03, .03)), c);
    for (const [x, z, l, w, a, c] of [[.55, -10.2, 2.6, .16, .05, '#6d5a47'], [2.85, -10.15, 2.1, .13, -.06, '#5c4c3d'], [1.75, -10.4, 1.7, .2, .16, '#7c6853'], [.05, -9.98, .9, .42, -.1, '#c0a98a'], [3.85, -10.3, .7, .5, .4, '#a39c90'], [-11.6, -10.3, 1.9, .15, .1, '#6d5a47'], [12.2, -10.2, .8, .55, -.3, '#a8a195']]) plank(x, z, l, w, a, c);
    for (let i = 0; i < 230; i++) { const x = rr(-22, 14.9); if (Math.abs(x + 2) < 1.2) continue; const z = rr(-11.6, -9.95); leaf(x, gy(x, z) - .02, z, rr(.12, .38), rr(0, 6.28), rr(.03, .14), pick(['#b9a765', '#a8984f', '#8f8d4a', '#c9b878']), e); } }
  // подстанция ТП 1971: белёный кирпич, серые железные двери, волнистый бирюзовый заборчик слева (IMG_5137, 5142, 5143)
  { const e = B.ext, W = B.white, x0 = -39.1, x1 = -31.7, z0 = -29.6, z1 = -17, g = gy(-35, -16.8), t = g + 3.35, f = faceZ(z1, 1), GR = '#7d8285';
    W.box(x0, g - 1.6, z0, x1, t, z1); e.box(x0 - .3, t, z0 - .3, x1 + .3, t + .16, z1 + .3, '#9b978d'); e.box(x0 - .22, t + .16, z0 - .22, x1 + .22, t + .2, z1 + .22, '#57575a'); e.box(x0 - .1, g - 1.6, z1 - .5, x0 + .62, g + .55, z1 + .16, '#8f8b82'); e.box(x0 - .16, g + .55, z1 - .5, x0 + .66, g + .72, z1 + .2, '#a19c92'); fb(e, f, x0 + 2.3, x1, g - 1, g + .16, 0, .07, '#8f8b82');
    const door = u => { fb(e, f, u - .84, u + .84, g, g + 2.95, 0, .05, '#6a6f72'); fb(e, f, u - .74, u + .74, g + .06, g + 2.86, .05, .085, GR); for (const v of [.5, 1.5, 2.5]) fb(e, f, u + .74, u + .84, g + v, g + v + .2, .05, .11, '#5b6063'); fb(e, f, u - .64, u - .6, g + 1.2, g + 1.42, .085, .13, '#4d5154'); fb(e, f, u - .84, u + .84, g - .1, g + .05, 0, .3, '#98938a'); }; door(-37.45); door(-33.1);
    for (const u of [-37.45, -33.1]) for (let i = 0; i < 6; i++) { const a = u - 1.1 + i * 2.2 / 6, b = a + 2.2 / 6, h = k => g + 3.06 + .03 * Math.sin(k * 5.3 + u), A = [a, h(a) + .1, z1], C = [b, h(b) + .1, z1], D = [b, h(b * 1.3) + .02, z1 + .72], E = [a, h(a * 1.3) + .02, z1 + .72], dn = q => [q[0], q[1] - .08, q[2]]; q4(e, A, C, D, E, [0, 1, 0], '#a09b90'); q4(e, dn(A), dn(C), dn(D), dn(E), [0, -1, 0], '#77736b'); q4(e, E, D, dn(D), dn(E), [0, 0, 1], '#8a857b'); if (!i) q4(e, A, E, dn(E), dn(A), [-1, 0, 0], '#8a857b'); if (i === 5) q4(e, C, D, dn(D), dn(C), [1, 0, 0], '#8a857b'); } // мятые бетонные козырьки (ролик, 0:11)
    fb(e, f, -35.6, -35.15, g + 1.5, g + 2, 0, .05, '#dcdad2'); for (const z of [-20.4, -26]) { const q = faceX(x1, 1); fb(e, q, z - .5, z + .5, t - 1, t - .45, 0, .04, '#6f7477'); for (let i = 0; i < 5; i++) fb(e, q, z - .46, z + .46, t - .96 + i * .1, t - .91 + i * .1, .04, .06, '#565b5e'); }
    const tx = canvas(512, 1024, (c, w, h) => { c.clearRect(0, 0, w, h); c.lineJoin = 'round'; c.fillStyle = '#e8b83a'; c.strokeStyle = '#26241f'; c.lineWidth = 9; c.beginPath(); c.moveTo(256, 120); c.lineTo(332, 256); c.lineTo(180, 256); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#26241f'; c.beginPath(); for (const q of [[266, 158], [238, 208], [256, 206], [244, 246], [276, 194], [258, 196]]) c.lineTo(...q); c.fill();
      c.fillStyle = '#17191a'; c.textAlign = 'center'; const st = (a, y, z, w) => { c.font = `bold ${z}px "Arial Narrow", Arial`; c.fillText(a, 256, y, w); }; st('ТП 1971', 372, 84, 260); st('РУ-10кВ', 480, 62, 190); st('ПрАТ «ДТЕК КИЇВСЬКІ', 570, 40, 360); st('ЕЛЕКТРОМЕРЕЖІ»', 620, 40, 300);
      c.globalCompositeOperation = 'destination-out'; for (let x = 134; x < 400; x += 31) c.fillRect(x, 300, 3, 340); for (let i = 0; i < 260; i++) { c.globalAlpha = rr(.1, .5); c.fillRect(R() * w, R() * h, rr(2, 9), rr(1, 4)); } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.8), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(-37.45, g + 1.46, z1 + .09); m.name = 'house:tp'; m.receiveShadow = true; scene.add(m); col(x0, x1, -8, t + .3, z0, z1);
    // заборчик: две волны из труб, трава и пионы за ним
    const TQ = '#3f9a92', X = [-43.4, -41.9, -40.4, -39.2]; for (const x of X) stick([x, gy(x, -17.6) - .1, -17.6], [x, gy(x, -17.6) + .74, -17.6], .028, TQ); for (let k = 0; k < 3; k++) for (const v of [.3, .68]) for (let i = 0; i < 6; i++) { const q = j => { const u = lerp(X[k], X[k + 1], j / 6); return [u, gy(u, -17.6) + v + .13 * Math.sin(j / 6 * Math.PI) * (v > .5 ? 1 : -1), -17.6]; }; stick(q(i), q(i + 1), .018, TQ); } col(-43.6, -39.1, g - 1, g + .8, -17.66, -17.54);
    for (let i = 0; i < 260; i++) { const x = rr(-43.4, -39.4), z = rr(-28, -17.8); leaf(x, gy(x, z) - .02, z, rr(.25, .7), rr(0, 6.28), rr(.05, .22), pick(GREEN), e); } for (let i = 0; i < 26; i++) { const x = rr(-43.2, -39.6), z = rr(-21, -18); e.geo(potG, M(x, gy(x, z) + rr(.45, .7), z, 0, .07, .08, .07), pick(['#e7a3bd', '#f0cfda', '#c95a86'])); } }
  // палисадник с низким металлическим заборчиком слева от трубы
  for (const [a, b, z] of [[-13.4, -9.4, -1.52], [24.6, 30.4, -1.52]]) { const c = '#5d7f6b', run = (p, q) => { for (const y of [.14, .5]) stick([p[0], y, p[1]], [q[0], y, q[1]], .014, c); const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / .16); for (let i = 0; i <= n; i++) { const x = lerp(p[0], q[0], i / n), w = lerp(p[1], q[1], i / n), t = i % 8 ? .008 : .02; B.ext.box(x - t, 0, w - t, x + t, i % 8 ? .56 : .66, w + t, c); } };
    run([a, z], [b, z]); run([a, z], [a, -.1]); run([b, z], [b, -.1]); col(a, b, 0, .6, z - .03, z + .03); col(a - .03, a + .03, 0, .6, z, 0); col(b - .03, b + .03, 0, .6, z, 0); }

  await tick();
  // ================= НАШ ВХОД ВБЛИЗИ =================
  { const e = B.ext, y = yard, G2 = '#d9a92c';
    for (let x = X0 + .3; x < X1; x += 4.1) fb(e, y, x - .02, x + .02, 3.33, 3.43, 0, .1, '#8d8a80'); stick([X0 + .2, 3.39, -.1], [SHAFT[0] - .02, 3.39, -.1], .028, G2); stick([SHAFT[1] + .04, 3.39, -.1], [X1 - .2, 3.39, -.1], .028, G2);
    for (const x of [-4.2, -9.6, 11.6]) { stick([x, 1.7, -.1], [x, 3.39, -.1], .022, G2); fb(e, y, x - .06, x + .06, 2.0, 2.12, .06, .16, '#b0482e'); } for (const [a, b] of [[[-.72, 3.39, -.1], [-.72, 3.24, -.1]], [[-.72, 3.24, -.1], [-.86, 3.18, -.1]], [[-.86, 3.18, -.1], [-.86, 2.45, -.1]], [[1.3, 3.39, -.1], [.9, 3.46, -.1]]]) stick(a, b, .024, G2); // газ: труба под вторым этажом, опуск справа от двери
    for (const [h, sg] of [[6.05, .16], [6.22, .22]]) for (let x = X0 + 1; x < X1 - 4; x += 8.6) { stick([x, h, -.05], [x + 4.3, h - sg, -.07], .011, '#2c2d2f'); stick([x + 4.3, h - sg, -.07], [x + 8.6, h, -.05], .011, '#2c2d2f'); }
    for (const u of [-.56, .5]) fb(e, y, u, u + .06, DY0, 2.5, -.03, .035, '#2b2725'); fb(e, y, -.5, .5, DY0, DY0 + .03, -.1, .06, '#6d675e');
    // розовая стена слева, синий ящик, домофон, кондиционер
    fb(e, y, .56, 1.37, 1.65, 3.3, 0, .012, '#cfa797'); fb(e, y, .56, 1.37, 1.65, 1.9, .012, .014, '#bb9789'); fb(e, y, .66, 1.1, 1.98, 2.28, .012, .09, '#2d55b4'); fb(e, y, .7, 1.06, 2.14, 2.17, .09, .093, '#7f9bdc'); fb(e, y, .58, .7, 1.68, 1.9, .012, .05, '#2a2725'); fb(e, y, .6, .68, 1.84, 1.87, .05, .054, '#8b9092');
    fb(e, y, .6, 1.34, 2.68, 3.18, .06, .36, '#dedcd4'); { const g = new THREE.CylinderGeometry(.19, .19, .012, 18); g.rotateX(Math.PI / 2); e.geo(g, M(1.08, 2.93, -.363), '#4a4c4c'); for (const q of [.06, .115, .17]) { const t = new THREE.TorusGeometry(q, .006, 4, 16); e.geo(t, M(1.08, 2.93, -.372), '#c8c7c0'); } for (let i = 0; i < 6; i++) fb(e, y, .64, .82, 2.78 + i * .06, 2.8 + i * .06, .36, .366, '#a9a8a0'); fb(e, y, .66, .7, 2.6, 2.68, 0, .34, '#77756e'); fb(e, y, 1.24, 1.28, 2.6, 2.68, 0, .34, '#77756e'); }
    // бирюзовые поручни на желтоватых стойках
    for (const k of [-1, 1]) { const u = k * 1.26, T = '#38a79c', Y = '#a8935a'; stick([u, .9, -.95], [u, 1.62, -.95], .02, Y); stick([u, .42, -1.86], [u, 1.12, -1.86], .02, Y); stick([u, 1.6, -.12], [u, 1.64, -.95], .028, T); stick([u, 1.64, -.95], [u, 1.12, -1.92], .028, T); stick([u, 1.13, -1.9], [u, .98, -2.0], .026, T); }
    // приямки подвальных окон под наклонными серыми козырьками
    for (const [a, b] of [[-3.62, -1.86], [-6.9, -4.5]]) { const D = .74; fb(e, y, a, b, 0, .17, .06, D, '#8b867c'); fb(e, y, a + .1, b - .1, .17, .175, .1, D - .08, '#5a564f'); fb(e, y, a + .22, b - .22, .3, 1.28, .06, .066, '#1a1b1d'); const n = b - a > 2 ? 3 : 2; for (let i = 0; i <= n; i++) { const u = lerp(a + .22, b - .26, i / n); fb(e, y, u, u + .04, .3, 1.28, .066, .085, '#4b4c4b'); } fb(e, y, a + .22, b - .22, .8, .84, .066, .085, '#4b4c4b'); fq(B.pane, y, a + .28, lerp(a, b, .38), .36, 1.22, .07, '#56636b');
      const P = (u, v, d) => y.P(u, v, d), c = '#8d8f8e', A = P(a - .12, 1.6, .05), Bq = P(b + .12, 1.6, .05), C = P(b + .12, 1.4, .82), E = P(a - .12, 1.4, .82); q4(e, A, Bq, C, E, [0, .97, -.25], c); q4(e, A, Bq, C, E, [0, -.97, .25], '#4d4c49'); fb(e, y, a - .12, b + .12, 1.36, 1.4, .8, .82, '#777a79'); for (let u = a + .5; u < b; u += .62) q4(e, P(u, 1.603, .05), P(u + .03, 1.603, .05), P(u + .03, 1.403, .82), P(u, 1.403, .82), [0, .97, -.25], '#6f7271'); for (const u of [a, b]) stick(P(u, 1.12, .06), P(u, 1.42, .72), .012, '#55524d');
      col(a - .1, b + .1, 0, 1.62, -.82, 0); }
    // мятный балкон первого этажа во всю длину секции
    { const a = 1.4, b = 9.75, D = 1.32, MT = ['#9ad4b8', '#a6dcc3', '#93cdb2', '#a0d8bd'], WH = '#eef0ec', L = faceX(a, -1), Rr = faceX(b, 1), z = q => -q; fb(e, y, a, b, 1.02, 1.14, 0, D, '#2b2a2a'); fq(e, { P: y.P, n: [0, 0, -1] }, a, b, 0, 1.02, .09, '#151414');
      for (let i = 0; i < 9; i++) { const u = a + .1 + i * (b - a - .3) / 8; fb(e, y, u, u + .1, 0, 1.03, D - .24, D - .14, '#26241f'); } for (const u of [2.0, 2.35, 3.9, 4.25, 4.6, 6.6, 7.9]) fb(e, y, u, u + rr(.18, .27), 0, rr(.8, 1.0), D - .42, D - .39, pick(['#7d5a3a', '#8b6a45', '#6a5a48', '#8c8573'])); for (let u = a + .15; u < b; u += .3) fb(e, y, u, u + .012, 0, 1.02, D - .2, D - .188, '#3a3a39');
      fb(e, y, a + .2, b - .2, 0, .05, D - .5, D - .42, '#57534c'); col(a, b, 0, 3.4, -D, 0);
      const pan = (f, u0, u1, d) => { let u = u0, i = 0; while (u < u1 - .01) { const v = Math.min(u1, u + 1.4); fq(e, f, u, v, 1.14, 1.93, d, MT[i++ % 4]); u = v; } fb(e, f, u0, u1, 1.9, 1.96, d, d + .03, WH); }; pan(y, a, b, D); pan(L, -D, 0, 0); pan(Rr, -D, 0, 0);
      const lat = (f, u0, u1, v0, v1, d) => { const c = '#dfe4df', n = 7, h = (v1 - v0) / n; for (let i = 1; i < n; i++) fq(e, f, u0, u1, v0 + i * h - .004, v0 + i * h + .004, d, c); for (let i = 0; i < n; i++) for (let u = u0 + (i % 2 ? .08 : .16); u < u1; u += .16) fq(e, f, u - .004, u + .004, v0 + i * h, v0 + (i + 1) * h, d, c); };
      const cell = (f, u0, u1, d, dark) => { fq(e, f, u0, u1, 1.98, 3.2, d - .05, dark ? '#4d5a5c' : pick(['#8fa9a4', '#9db3ac', '#86a3a6', '#a7b5ab'])); lat(f, u0 + .05, u1 - .05, 2.0, 3.18, d - .035); }, bar = (f, u, w, d) => fb(e, f, u, u + w, 1.95, 3.22, d - .06, d, WH);
      const cols = [a, 2.3, 3.0, 3.72, 4.02, 4.6, 5.18, 5.46, 6.02, 6.58, 6.86, 7.42, 7.98, 8.26, 8.8, 9.3, b]; for (let i = 0; i + 1 < cols.length; i++) { cell(y, cols[i], cols[i + 1], D); bar(y, cols[i], i % 3 ? .05 : .08, D); } bar(y, b - .08, .08, D); fb(e, y, a, b, 3.14, 3.24, D - .06, D, WH);
      { const f = y, u0 = 2.36, u1 = 2.96; fq(B.pane, f, u0, u1, 2.72, 3.12, D - .02, '#2d383d'); for (const v of [2.66, 3.1]) fb(e, f, u0 - .04, u1 + .04, v, v + .05, D - .03, D + .012, WH); fb(e, f, 2.63, 2.69, 1.98, 3.14, D - .03, D + .012, WH); }
      for (const f of [L, Rr]) { cell(f, -D, 0, 0); bar(f, -D, .08, .01); bar(f, -.66, .05, .01); bar(f, -.08, .08, .01); fb(e, f, -D, 0, 3.14, 3.24, -.05, .01, WH); }
      const N = 84, h = i => i % 2 * .045; for (let i = 0; i < N; i++) { const u0 = lerp(a - .14, b + .12, i / N), u1 = lerp(a - .14, b + .12, (i + 1) / N), p = [u0, 3.36 + h(i), -.02], q = [u1, 3.36 + h(i + 1), -.02], t = [u1, 3.2 + h(i + 1), -D - .2], w = [u0, 3.2 + h(i), -D - .2]; q4(e, p, q, t, w, [0, .99, -.1], i % 2 ? '#4a4744' : '#3a3735'); q4(e, p, q, t, w, [0, -1, 0], '#2a2826'); q4(e, w, t, [u1, 3.16 + h(i + 1), -D - .2], [u0, 3.16 + h(i), -D - .2], [0, 0, -1], '#2f2c2a'); } }
    // царапины и обрывки на двери, объявления справа, табличка на перемычке: одна картинка
    { const t = canvas(1024, 512, (c, W, H) => { c.clearRect(0, 0, W, H); c.lineCap = 'round'; for (let i = 0; i < 38; i++) { const x = 90 + R() * 120, y = 90 + R() * 190; c.strokeStyle = c.fillStyle = pick(['#d9d6cd', '#c9c5bb', '#eceae3', '#a9a59b']); c.globalAlpha = rr(.25, .9); if (i % 3) { c.lineWidth = rr(1, 5); c.beginPath(); c.moveTo(x, y); c.lineTo(x + rr(-26, 26), y + rr(-10, 26)); c.stroke(); } else c.fillRect(x, y, rr(4, 26), rr(3, 16)); }
        for (const [x, y, w, h] of [[84, 118, 44, 30], [150, 104, 52, 26], [120, 196, 30, 40], [172, 170, 34, 22], [96, 254, 26, 34]]) { c.globalAlpha = .9; c.fillStyle = '#e4e1d8'; c.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; c.lineTo(x + w / 2 + Math.cos(a) * w * rr(.32, .56), y + h / 2 + Math.sin(a) * h * rr(.32, .56)); } c.fill(); }
        c.globalAlpha = .16; c.fillStyle = '#cfc9bd'; for (let i = 0; i < 40; i++) c.fillRect(R() * 256, 330 + R() * 170, rr(1, 4), rr(10, 60));
        // объявления: клочья клея, листки разного размера, отрывные полоски снизу, часть оторвана
        for (let i = 0; i < 60; i++) { c.globalAlpha = rr(.35, .85); c.fillStyle = pick(['#dedacd', '#cfc8b4', '#e6dca8', '#efede4']); const x = 296 + R() * 330, y = 48 + R() * 344; c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(x + Math.cos(k) * rr(3, 13), y + Math.sin(k) * rr(2, 9)); c.fill(); }
        const sheet = (x, y, w, h, bg, strips) => { c.save(); c.translate(x, y); c.rotate(rr(-.09, .09)); c.globalAlpha = 1; c.fillStyle = 'rgba(40,34,26,.35)'; c.fillRect(1.5, 2, w, strips ? h * .72 : h); c.fillStyle = bg; const H1 = strips ? h * .7 : h; c.beginPath(); c.moveTo(0, 0); if (R() < .35) { c.lineTo(w * rr(.55, .8), 0); c.lineTo(w * .86, h * .1); c.lineTo(w, h * rr(.15, .3)); } else c.lineTo(w, 0); c.lineTo(w, H1); if (!strips && R() < .5) for (let k = 5; k > 0; k--) c.lineTo(w * k / 6, H1 - rr(0, h * .16)); c.lineTo(0, H1); c.fill();
          c.fillStyle = pick(['#23252a', '#23252a', '#8c2a24', '#27406e']); c.fillRect(w * .12, h * .09, w * rr(.5, .76), Math.max(2.5, h * .07)); c.fillStyle = '#55585e'; for (let q = h * .24; q < H1 - h * .08; q += Math.max(3.5, h * .075)) c.fillRect(w * .1, q, w * rr(.45, .8), Math.max(1, h * .02));
          if (strips) { const n = Math.max(5, Math.round(w / 7)), sw = w / n; for (let k = 0; k < n; k++) { if (R() < .38) continue; const L = h * rr(.27, .31); c.fillStyle = bg; c.fillRect(k * sw + .6, H1, sw - 1.2, L); c.fillStyle = '#6a6d72'; c.fillRect(k * sw + sw * .42, H1 + 3, Math.max(1, sw * .16), L - 7); } } c.restore(); }; // на полосках черта вместо номера
        const PAP = ['#f1efe8', '#f5f4ef', '#eae7dc', '#f0e59c', '#ecdc7e', '#e9e6db', '#dfe6ea']; for (let i = 0; i < 27; i++) { const big = i % 9 === 0, mid = i % 3 === 1, w = big ? rr(74, 88) : mid ? rr(44, 58) : rr(22, 36), h = w * rr(1.05, 1.45), a = R() * 6.283, q = Math.sqrt(R()); sheet(Math.min(632 - w, Math.max(294, 455 + Math.cos(a) * q * 165 - w / 2)), Math.min(392 - h, Math.max(46, 220 + Math.sin(a) * q * 172 - h / 2)), w, h, pick(PAP), R() < .55); }
        c.globalAlpha = 1; c.fillStyle = '#efeee8'; c.fillRect(720, 20, 290, 104); c.strokeStyle = '#c9c7bf'; c.strokeRect(720, 20, 290, 104); c.fillStyle = '#1d1c1b'; c.textAlign = 'center'; c.font = 'bold 38px Georgia, serif'; c.fillText('ЗАЧИНЯЙТЕ', 865, 64, 270); c.fillText('ДВЕРІ', 865, 108); // номер подъезда не пишем: какой он, неизвестно
        c.fillStyle = '#e9e7df'; c.fillRect(720, 150, 200, 280); c.fillStyle = '#77787a'; for (let q = 172; q < 420; q += 16) c.fillRect(738, q, rr(90, 165), 4); });
      t.anisotropy = 4; const mt = patch(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -2 }), 'papers', [LIT]), pl = list => { const P = [], N = [], U = [], ix = []; for (const [x0, x1, y0, y1, z, u0, v0, u1, v1] of list) { const k = P.length / 3; P.push(x1, y0, z, x0, y0, z, x0, y1, z, x1, y1, z); for (let i = 0; i < 4; i++) N.push(0, 0, -1); const a = u0 / 1024, b = u1 / 1024, c = 1 - v1 / 512, d = 1 - v0 / 512; U.push(a, c, b, c, b, d, a, d); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
        const g = new THREE.BufferGeometry(); for (const [n, a, q] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, q)); g.setIndex(ix); const m = new THREE.Mesh(g, mt); m.receiveShadow = true; return m; };
      const a = pl([[-1.44, -.66, 1.74, 2.55, -.012, 290, 40, 640, 400], [-.17, .17, 2.56, 2.68, -.034, 720, 20, 1010, 124], [-7.0, -6.62, 2.2, 2.75, -.012, 720, 150, 920, 430], ...[[-1.12, -.72, 1.95, 2.3, 300, 50, 470, 200], [-1.0, -.7, 1.76, 1.92, 470, 250, 630, 340]].map(([a, b, c, d, ...uv]) => [SECTIONS[0].ox + a, SECTIONS[0].ox + b, c, d, -.012, ...uv])]); a.name = 'house:papers'; scene.add(a); leafM.add(pl([[-.95, -.05, .08, 1.82, -.048, 0, 0, 256, 512]])); }
    // угловой подъезд рядом: та же схема, но проще и со своими деталями (догадка)
    { const q = SECTIONS[0].ox, T = '#5b7487', W = '#b9b7a6'; fb(e, y, q + .56, q + 1.9, 1.65, 3.3, 0, .012, W); fb(e, y, q + .56, q + 1.9, 1.65, 1.86, .012, .014, '#a3a190'); // побелённая стена слева от двери
      fb(e, y, q + .7, q + 1.02, 1.95, 2.4, .012, .07, '#8d9294'); fb(e, y, q + .74, q + .98, 2.0, 2.35, .07, .074, '#7b8082'); fb(e, y, q + .58, q + .66, 1.86, 2.04, .012, .04, '#2a2725');
      for (const k of [-1, 1]) { const u = q + k * 1.26; stick([u, .9, -.5], [u, 1.62, -.5], .018, T); stick([u, .42, -1.86], [u, 1.1, -1.86], .018, T); stick([u, 1.62, -.5], [u, 1.1, -1.9], .022, T); }
      // один приямок под ржавым листом
      const a = q - 4.1, b = q - 2.0, D = .7, P = (u, v, d) => y.P(u, v, d), A = P(a - .1, 1.58, .05), C = P(b + .1, 1.58, .05), E = P(b + .1, 1.42, .78), F = P(a - .1, 1.42, .78); fb(e, y, a, b, -.2, .2, .06, D, '#8f8a80'); fb(e, y, a + .1, b - .1, .2, .205, .1, D - .08, '#5a564f'); fb(e, y, a + .3, b - .3, .35, 1.2, .06, .066, '#1c1d1f'); for (let i = 0; i < 8; i++) fb(e, y, a + .34 + i * .19, a + .36 + i * .19, .35, 1.2, .07, .085, '#6a6f70');
      q4(e, A, C, E, F, [0, .97, -.25], '#8a6a55'); q4(e, A, C, E, F, [0, -.97, .25], '#4d4038'); col(a - .1, b + .1, 0, 1.6, -.78, 0);
      // лавка у стены
      const L0 = q + 1.75, L1 = q + 3.35; for (const u of [L0 + .15, L1 - .15]) e.box(u - .04, -.1, -.62, u + .04, .42, -.24, '#6e6a63'); for (const z of [-.62, -.48, -.34]) e.box(L0, .42, z, L1, .46, z + .11, '#7d5f42'); col(L0, L1, -.1, .46, -.64, -.2); }
    // люк, приямок подвала, щиток, бетонный край цоколя уже есть
    e.geo(new THREE.CylinderGeometry(.34, .34, .02, 20), M(-4.9, .008, -4.6), '#4f4e4a'); e.geo(new THREE.CylinderGeometry(.27, .27, .02, 20), M(-4.9, .014, -4.6), '#5f5d57');
    // трава в стыке стены и асфальта
    for (let i = 0; i < 210; i++) { const x = rr(-16, 14); if (x > -7 && x < 9.8) continue; leaf(x, 0, rr(-.13, -.07), rr(.05, .2), rr(3.3, 6.1), .02, pick(GREEN), e); }
    for (let i = 0; i < 30; i++) leaf(rr(...SHAFT), 0, -1.0, rr(.05, .16), rr(3.3, 6.1), .02, pick(GREEN), e); }

  sd = SEED[6];
  await tick();
  // ================= СОСЕДНИЕ ДОМА И ГОРИЗОНТ (контуры OpenStreetMap) =================
  const farBox = (x, z, w, d, h, c, roof) => { const g = Math.min(gy(x - w / 2, z), gy(x + w / 2, z), gy(x, z - d / 2), gy(x, z + d / 2)), t = g + h; B.far.box(x - w / 2, g - 1, z - d / 2, x + w / 2, t, z + d / 2, c); if (roof) hip(B.roof, x - w / 2 - .5, x + w / 2 + .5, z - d / 2 - .5, z + d / 2 + .5, t + .02, 3, Math.min(w, d) * .5, roof); else B.ext.box(x - w / 2 - .2, t, z - d / 2 - .2, x + w / 2 + .2, t + .7, z + d / 2 + .2, '#a7a59f'); };
  // пятиэтажка по четырём углам, AB длинная сторона; окна только на видимых сторонах, без вырезов: издалека хватает
  function five(q, seen, roof, pal = ['#8fb7a6', '#d9d6cc', '#6fa6c9', '#8c5a50', '#b6bcbd'], h = 5) { const c = [0, 1].map(i => (q[0][i] + q[2][i]) / 2), g = q.map(p => gy(...p)), oy = g.reduce((a, b) => a + b) / 4 + .1, T = .9 + h * STOREY, lo = Math.min(...g) - oy - 1;
    for (let k = 0; k < 4; k++) { const f = faceAB(q[k], q[(k + 1) % 4], c, oy), n = Math.round(f.L / 3.1), w = f.L / n; fq(B.facade, f, 0, f.L, lo, T, 0); fb(B.red, f, -.1, f.L + .1, T, T + .5, -.3, .15); if (!seen.includes(k)) continue; fb(B.ext, f, 0, f.L, lo, .5, 0, .05, '#857f74');
      for (let i = 0; i < n; i++) for (let j = 1; j <= h; j++) { if (n < 6 && i !== 1 && i !== n - 2) continue; const u = (i + .5) * w, y = floorY(j), bal = n > 6 && i % 4 === 1, W = bal ? .85 : .58, fr = pick(FR); fq(B.ext, f, u - W - .05, u + W + .05, y + SILL - .05, y + HEAD + .05, .015, fr); for (const s of [-1, 1]) fq(R() < .25 ? B.paneLit : B.pane, f, s < 0 ? u - W : u + .03, s < 0 ? u - .03 : u + W, y + SILL, y + HEAD, .03, pick(PANE));
        if (bal && j > 1) { const c2 = pick(pal); fb(B.ext, f, u - 1.45, u + 1.45, y - .12, y + 1, 0, 1, c2); if (R() < .6) { fb(B.pane, f, u - 1.42, u + 1.42, y + 1, y + 2.5, 0, .95, pick(PANE)); for (let m = 0; m < 5; m++) fb(B.ext, f, u - 1.45 + m * .71, u - 1.39 + m * .71, y + 1, y + 2.5, .9, 1, '#eceae2'); fb(B.ext, f, u - 1.45, u + 1.45, y + 2.45, y + 2.55, 0, 1, '#d8d5cb'); } } } }
    const out = q.map(p => [c[0] + (p[0] - c[0]) * 1.02 + Math.sign(p[0] - c[0]) * .3, oy + T + .52, c[1] + (p[1] - c[1]) * 1.02 + Math.sign(p[1] - c[1]) * .3]), mid = (a, b) => [(a[0] + b[0]) / 2, a[1] + 3, (a[2] + b[2]) / 2], m1 = mid(out[0], out[3]), m2 = mid(out[1], out[2]), e = (a, b, t) => a.map((v, i) => i === 1 ? v : lerp(v, b[i], t)), E1 = e(m1, m2, .12), E2 = e(m2, m1, .12);
    for (const [a, b, p, r] of [[out[0], out[1], E2, E1], [out[3], out[2], E2, E1], [out[0], out[3], E1, E1], [out[1], out[2], E2, E2]]) { let n = nrm(a, b, p); if (n[1] < 0) n = neg(n); q4(B.roof, a, b, p, r, n, roof); }
    for (let i = 1; i < 6; i++) { const p = e(E1, E2, i / 6); B.ext.box(p[0] - .35, p[1] - 1.4, p[2] - .3, p[0] + .35, p[1] + .6, p[2] + .3, '#57504b'); } return oy; }
  await tick();
  const PALE = ['#e6e4de', '#d9d6cc', '#eceae2', '#c9cdd0'], H11 = [[5.7, -64.4], [43, -25.9], [51.7, -34.2], [14.4, -72.8]];
  five(H11, [0, 1], '#8b9094'); five([[-41.8, -114.3], [-4.6, -76.1], [3.8, -84.3], [-33.4, -122.5]], [0, 1], '#85898c'); five([[6.7, 58], [45.5, 57.6], [45.7, 71.8], [6.8, 72.3]], [0, 3], '#8b9094', PALE); five([[-63.5, 61.8], [-6.5, 60.4], [-6.1, 75.9], [-63.1, 77.4]], [0, 1], '#9a9ea0', PALE);
  { const strip = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1); for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n); if (z > -63) col(x - .6, x + .6, 0, 30, z - .6, z + .6); } }; strip(H11[0], H11[1]); strip(H11[1], H11[2]); strip(H11[2], H11[3]); }
  farBox(89, 3.3, 55.7, 17.7, 32, '#cfc3a4');
  // остальной район: настоящие дома по контурам и этажам OSM (district-data.js)
  { const pal = ['#d6c08c', '#cfc3a4', '#b08a6c', '#e3b9a0', '#dccb9f', '#c9a37c', '#e2dccc'], tall = ['#e8dcb8', '#d9d4c6', '#dcd7c9', '#c9cdd0', '#d8c9a6'], tops = ['#8b8f92', '#85898c', '#a7a59f', '#8a7468'];
    for (const [n, b] of HOMES.entries()) {
      const farStart = B.far.i.length, roofStart = B.roof.i.length;
      const { p, l } = b, g = p.map(q => gy(...q)), T = Math.max(...g) * .4 + g.reduce((a, c) => a + c) / g.length * .6 + l * 2.95 + .8, lo = Math.min(...g) - 6, c = (l > 6 ? tall : pal)[n * 7 % (l > 6 ? 5 : 7)], cl2 = Math.sign(p.reduce((s, a, i) => { const q = p[(i + 1) % p.length]; return s + a[0] * q[1] - q[0] * a[1]; }, 0));
      p.forEach((a, i) => { const q = p[(i + 1) % p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), nx = (q[1] - a[1]) / L * cl2, nz = -(q[0] - a[0]) / L * cl2, [s, e] = cl2 > 0 ? [q, a] : [a, q], t = B.far, k = t.t.length; t.quad([s[0], lo, s[1]], [e[0], lo, e[1]], [e[0], T, e[1]], [s[0], T, s[1]], [nx, 0, nz], c); const w = Math.max(1, Math.round(L / 3)) * 3; const u = (n * 53 + i * 11) * 3; t.t.splice(k, 8, u, lo, u + w, lo, u + w, T, u, T); });
      const P2 = p.map(q => new THREE.Vector2(...q)), k = B.roof.p.length / 3, rc = new THREE.Color(tops[n % 4]); for (const q of p) { B.roof.p.push(q[0], T, q[1]); B.roof.n.push(0, 1, 0); B.roof.t.push(q[0], q[1]); B.roof.c.push(rc.r, rc.g, rc.b); } for (const f of THREE.ShapeUtils.triangulateShape(P2, [])) { const [a, d, e] = f.map(v => P2[v]), up = (d.y - a.y) * (e.x - a.x) - (d.x - a.x) * (e.y - a.y) > 0; B.roof.i.push(k + f[0], k + f[up ? 1 : 2], k + f[up ? 2 : 1]); }
      ctx.district.ranges.push({ far: [farStart, B.far.i.length], roof: [roofStart, B.roof.i.length], levels: l });
    }
  }
  // за улицей город мелкий, группами и в дымке: верх на 3-5 градусов выше глаз (IMG_1595); t: высота верха от нуля
  for (const [x, z, w, t, c] of [[190, 330, 18, 36, '#b3bac0'], [168, 336, 20, 41, '#aab3ba'], [118, 338, 17, 41, '#a9b2b9'], [98, 332, 15, 38, '#b6bcc0'], [54, 334, 30, 40, '#7d868d'], [30, 342, 44, 29, '#a3abb1'], [-22, 334, 18, 38, '#a7afb6'], [-42, 340, 16, 33, '#b4babe'], [-62, 334, 20, 39, '#a3acb3'], [-104, 338, 26, 35, '#bcc0c2'], [-126, 332, 22, 37, '#b9bdbf'], [-148, 340, 24, 34, '#bec1c1'], [-172, 330, 17, 40, '#b09a90'], [-206, 336, 26, 35, '#b4babe']]) farBox(x, z, w, 13, t - Math.min(gy(x - w / 2, z), gy(x + w / 2, z), gy(x, z - 6.5), gy(x, z + 6.5)), c);
  // бывший кинотеатр «Слава»: жёлтый, с пилястрами, портик на улицу (снимки с балкона и панорама улицы)
  await tick();
  { const x0 = -65, x1 = -44, z0 = -30.8, z1 = 9, e = B.ext, c = '#e6d29a', lowC = '#dfbf9c', W = '#f1ead2', T = 8, lo = -8, mid = 2.6; e.box(x0, mid, z0, x1, T, z1, c); e.box(x0, lo, z0, x1, mid, z1, lowC); e.box(x0 - .1, lo, z0 - .1, x1 + .1, -2.7, z1 + .1, '#8a8a86'); e.box(x0 - .4, T, z0 - .4, x1 + .4, T + .5, z1 + .4, '#ece2c2'); e.box(x0 - .14, mid - .2, z0 - .14, x1 + .14, mid + .2, z1 + .14, '#efe5c6');
    hip(B.roof, x0 - .7, x1 + .7, z0 - .7, z1 + .7, T + .5, 2.9, 7, '#8f979c'); e.box(-56, T + 2, -13, -53.4, T + 3.9, -10.4, '#9aa1a5'); for (const x of [x1 + .5, x0 - .5]) for (const y of [.75, 1.1]) e.box(x - .02, T + y - .02, z0, x + .02, T + y + .02, z1, '#4d5256');
    for (const [f, a, b, front] of [[faceX(x1, 1), z0, z1], [faceZ(z1, 1), x0, x1, 1], [faceZ(z0, -1), x0, x1]]) { const n = front ? 7 : Math.round((b - a) / 2.9), w = (b - a) / n; for (let i = 0; i < n; i++) { const u = a + (i + .5) * w; if (!(front && i > 0 && i < 6)) for (const [p, q] of [[-1.6, 1.5], [3.6, 6.4]]) { fb(e, f, u - .68, u + .68, p - .15, q + .15, 0, .06, W); fq(R() < .2 ? B.paneLit : B.pane, f, u - .52, u + .52, p, q, .08, '#4d4a48'); fb(e, f, u - .03, u + .03, p, q, .08, .1, '#7a4a35'); fb(e, f, u - .52, u + .52, q - 1, q - .94, .08, .1, '#7a4a35'); }
      else { fb(e, f, u - .62, u + .62, 3.8, 6, 0, .06, W); fq(B.pane, f, u - .48, u + .48, 3.95, 5.85, .08, '#6a4a3a'); if (i > 1 && i < 5) fq(i === 3 ? B.ext : B.pane, f, u - .7, u + .7, -2.6, i === 3 ? .3 : 1.6, .04, i === 3 ? '#8a5230' : '#4d4a48'); }
      fb(e, f, u - w / 2 - .2, u - w / 2 + .2, -2.7, T, 0, .13, W); } }
    for (const x of [-58.8, -56, -53, -50.2]) { e.geo(new THREE.CylinderGeometry(.27, .32, 4.9, 12), M(x, .05, z1 + 1.6), W); } e.box(-59.6, 2.5, z1, -49.4, 3.1, z1 + 2.1, '#ece2c2'); for (let i = 0; i < 5; i++) e.box(-59.6 - i * .1, -4.6, z1, -49.4 + i * .1, -2.45 - i * .26, z1 + 2.2 + i * .34, '#9a958b'); }
  // забор с кирпичными столбами между кинотеатром и проездом, служебные постройки на склоне
  await tick();
  { const run = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 2.4); for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n), g = gy(x, z); B.red.box(x - .2, g - .4, z - .2, x + .2, g + 1.75, z + .2); B.ext.box(x - .25, g + 1.75, z - .25, x + .25, g + 1.83, z + .25, '#a59f93'); if (i === n) break; const x2 = lerp(a[0], b[0], (i + 1) / n), z2 = lerp(a[1], b[1], (i + 1) / n), g2 = gy(x2, z2);
        for (const y of [.4, 1.5]) stick([x, g + y, z], [x2, g2 + y, z2], .02, '#39413f'); for (let j = 1; j < 14; j++) { const t = j / 14, X = lerp(x, x2, t), Z = lerp(z, z2, t), h = lerp(g, g2, t); B.ext.box(X - .009, h + .15, Z - .009, X + .009, h + 1.68, Z + .009, '#39413f'); } }
      const m = Math.ceil(L / 1.2); for (let i = 0; i <= m; i++) { const x = lerp(a[0], b[0], i / m), z = lerp(a[1], b[1], i / m), g = gy(x, z); col(x - .2 - .6 * Math.abs(b[0] - a[0]) / L, x + .2 + .6 * Math.abs(b[0] - a[0]) / L, g - 1, g + 1.8, z - .2 - .6 * Math.abs(b[1] - a[1]) / L, z + .2 + .6 * Math.abs(b[1] - a[1]) / L); } };
    run([-43.4, 11], [-36.4, 11]); run([-36.4, 11], [-35.2, -2]);
    const hut = (x0, x1, z0, z1, h, c, r) => { const g = [gy(x0, z0), gy(x1, z0), gy(x0, z1), gy(x1, z1)], t = g.reduce((a, b) => a + b) / 4 + h + .3; B.ext.box(x0, Math.min(...g) - .6, z0, x1, t, z1, c); hip(B.roof, x0 - .3, x1 + .3, z0 - .3, z1 + .3, t, .9, 1.6, r); col(x0, x1, -8, t + 1, z0, z1); return [t, Math.min(...g)]; };
    run([-43.3, -31], [-43.3, -47.6]); run([-43.3, -47.6], [-33.7, -48.4]);
    hut(-62, -49, -56, -42, 3, '#d8d2c2', '#85898c'); hut(-59, -52, -69, -60, 3, '#c9b79a', '#7b7f82'); hut(-37, -29, -75, -66, 3.4, '#cbb79a', '#7b7f82'); }
  // столбы: улица по фонарям OSM, один фонарь во дворе
  { const px = [-82, -44.7, -10.2, 25.1, 60.1, 96]; px.forEach((x, i) => { const z = 19.4, g = gy(x, z); stick([x, g - .2, z], [x, g + 9.2, z], .13, '#a9a59b'); stick([x, g + 8.9, z], [x, g + 9.4, z + 1.9], .04, '#8d9092'); B.ext.box(x - .13, g + 9.33, z + 1.55, x + .13, g + 9.45, z + 2.25, '#d9d9d2'); B.paneLit.box(x - .1, g + 9.28, z + 1.6, x + .1, g + 9.33, z + 2.2, '#e9e6d8'); if (Math.abs(x) < 62) col(x - .16, x + .16, g, g + 9, z - .16, z + .16);
      if (i) for (const y of [8.6, 8.1]) { const a = px[i - 1], h = gy(a, z), m = (a + x) / 2; stick([a, h + y, z], [m, (h + g) / 2 + y - .35, z], .012, '#33363a'); stick([m, (h + g) / 2 + y - .35, z], [x, g + y, z], .012, '#33363a'); } });
    [[-1.4, -10.3], [-27.3, -10.7], [30.2, -14.3]].forEach(([x, z], i) => { uLamp.value[i].set(x, gy(x, z) + 7.3, z + 1.5, 2.1); const g = gy(x, z); stick([x, g - .2, z], [x, g + 7.2, z], .11, '#8b9297'); stick([x, g + 7, z], [x, g + 7.5, z + 1.5], .035, '#8d9092'); B.ext.box(x - .12, g + 7.42, z + 1.2, x + .12, g + 7.54, z + 1.8, '#d9d9d2'); B.paneLit.box(x - .1, g + 7.38, z + 1.25, x + .1, g + 7.42, z + 1.75, '#ffb35a'); col(x - .14, x + .14, g - .3, g + 7, z - .14, z + .14); }); uLamp.value[3].set(0, 2.15, -.5, 2.2);
    for (const [a, b] of [[-27.3, -1.4], [-1.4, 30.2]]) for (const d of [0, .3]) { const m = (a + b) / 2, y = 6.9 - d, z = b > 0 ? -14.3 : -10.4, w = (z - 10.4) / 2; stick([a, gy(a, -10.4) + y, -10.4], [m, 6.5 - d, w], .011, '#2c2d2f'); stick([m, 6.5 - d, w], [b, gy(b, z) + y, z], .011, '#2c2d2f'); } }

  await tick();
  // ================= ДЕРЕВЬЯ =================
  const leafT = canvas(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < 360; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 59; c.save(); c.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); c.rotate(R() * 6.28); const l = 150 + R() * 105 | 0; c.fillStyle = `rgb(${l},${l},${l})`; c.beginPath(); c.ellipse(0, 0, 3.7, 1.8, 0, 0, 6.28); c.fill(); c.restore(); } });
  const leafMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(.42, .43, .42), map: leafT, alphaTest: .4, side: THREE.DoubleSide, vertexColors: true });
  // ветер: крона качается целиком, листья дрожат; фаза от места дерева
  // ночью листву не светим: за окном подъезда темно (IMG_9370). Только дерево у (10.2, -16.1) просвечивает, если смотреть со склона на окна, как на IMG_7967
  patch(leafMat, 'leaf', [['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.34,.36,.16)*uOn*smoothstep(4.2,2.6,distance(vHP.xz,vec2(10.2,-16.1)))*smoothstep(.1,.5,normalize(vHP-cameraPosition).z);']], `
    #ifdef USE_INSTANCING
    { vec3 ip=instanceMatrix[3].xyz; float sc=length(instanceMatrix[0].xyz), ph=ip.x*.13+ip.z*.17, gust=.6+.4*sin(uTime*.31+ph*.6), up=clamp(position.y+1.,0.,2.);
      vec2 sw=vec2(sin(uTime*1.1+ph),cos(uTime*.83+ph*1.7))*.045*gust*up; vec3 fl=sin(uTime*vec3(3.1,3.7,2.6)+position.zxy*9.+ph*5.+uv.x*2.)*.022*gust;
      transformed.xz+=sw/sc; transformed+=fl/vec3(sc,length(instanceMatrix[1].xyz),sc); }
    #endif`);
  { const base = leafMat.onBeforeCompile; leafMat.onBeforeCompile = q => { base(q); q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); }; }
  function crown(n, size, blobs, rep = 1) { // облако карточек с листвой, единичный радиус
    const p = [], nn = [], uv = [], c = [], ix = [], q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) { const [bx, by, bz, br] = blobs[i % blobs.length], a = R() * 6.2832, t = R() * 2 - 1, r = br * (.55 + .45 * Math.cbrt(R())), s = Math.sqrt(1 - t * t), o = V(bx + Math.cos(a) * s * r, by + t * r, bz + Math.sin(a) * s * r), N = o.clone().normalize().add(V(0, .35, 0)).normalize();
      q.setFromEuler(e.set(rr(-.9, .9), R() * 6.28, rr(-.6, .6))); const k = p.length / 3, l = Math.min(1, .5 + .32 * o.length() + .22 * o.y), z = size * rr(.8, 1.25);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const w = V(u * z / 2, v * z / 2, 0).applyQuaternion(q).add(o); p.push(w.x, w.y, w.z); nn.push(N.x, N.y, N.z); uv.push((u + 1) / 2 * rep, (v + 1) / 2 * rep); c.push(l, l, l); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const gm = new THREE.BufferGeometry(), f = (a, b, s) => gm.setAttribute(a, new THREE.Float32BufferAttribute(b, s)); f('position', p, 3); f('normal', nn, 3); f('uv', uv, 2); f('color', c, 3); gm.setIndex(ix); return gm; }
  const near = [], under = [], pops = [], bush = [], far = [], trunks = [];
  const hue = (h, l) => new THREE.Color().setHSL(h + rr(-.018, .018), rr(.42, .58), l * rr(.85, 1.15));
  const tree = (x, z, h, r, solid = true, l = .36, H = .245) => { const g = gy(x, z); near.push([M(x, g + h * .66, z, R() * 6.28, r * rr(.9, 1.14), h * .36, r * rr(.9, 1.14)), hue(H, l * .84)]); trunks.push(M(x, g - .15, z, R() * 6.28, h * .021, h * .66, h * .021)); if (solid) col(x - .2, x + .2, g - .5, g + 4, z - .2, z + .2); };
  const poplar = (x, z, h, w = .125) => { const g = gy(x, z); pops.push([M(x, g + h * .54, z, R() * 6.28, h * w, h * .47, h * w), hue(.255, w > .13 ? .25 : .29)]); trunks.push(M(x, g - .15, z, 0, h * .013, h * .5, h * .013)); if (Math.abs(x) < 60 && z > -62 && z < 40) col(x - .3, x + .3, g - .5, g + 5, z - .3, z + .3); };
  const shrub = (x, z, r, l = .33) => bush.push([M(x, gy(x, z) + r * .62, z, R() * 6.28, r, r * .85, r), hue(.25, l)]);
  // сухая верхушка второго тополя: голые прутья вверх и пара живых прядей (SDZH4921)
  const dryTop = (x, z, h) => { const g = gy(x, z) + h; for (let i = 0; i < 20; i++) { const a = i * 2.4, k = rr(.3, 1), L = rr(4, 7.6), p = [x + Math.cos(a) * .25, g - rr(0, 2), z + Math.sin(a) * .25], m = [x + Math.cos(a) * k * .8, g + L * .45, z + Math.sin(a) * k * .8], t = [x + Math.cos(a) * k * 2, g + L, z + Math.sin(a) * k * 2]; root(p, m, .07, '#8b857b'); root(m, t, .042, '#989187'); for (const q of [.3, .65]) { const b = a + rr(-1, 1), c = m.map((v, j) => lerp(v, t[j], q)); root(c, [c[0] + Math.cos(b) * .5, c[1] + rr(.7, 1.4), c[2] + Math.sin(b) * .5], .02, '#a3988a'); } }
    for (let i = 0; i < 12; i++) { const k = i < 8 ? 1 : -1, q = k > 0 ? i / 7 : (i - 8) / 5, dx = k * (.7 + q * 1.1) + rr(-.35, .35), dy = q * (k > 0 ? 6 : 2.6) + rr(-.3, .3), dz = rr(-.5, .5), s = rr(.34, .62) * (1.15 - q * .5); bush.push([M(x + dx, g + dy, z + dz, R() * 6.28, s * rr(.9, 1.5), s * rr(.9, 1.6), s * rr(.9, 1.5), rr(-.5, .5), rr(-.5, .5)), hue(.25, .30)]); if (i % 3 === 2) root([x + dx * .3, g - 1, z], [x + dx, g + dy + s, z + dz], .05, '#7d7263'); } };
  // склон напротив балкона: светлые кроны ниже глаз, над ними два пирамидальных тополя (IMG_4540, 4541, 4545)
  for (const [x, z, h, r, l] of [[-11.5, -13.6, 7.6, 3, .42], [-5.6, -17.4, 7.2, 2.7, .4], [2.4, -11.7, 6.6, 2.3, .46], [7.6, -17, 8.2, 3.3, .38], [-1, -17.6, 8, 3.2, .35], [-8.8, -16.6, 8.4, 3.3, .33], [5.2, -24.4, 9.6, 3.8, .36], [0, -26, 9.4, 3.6, .38], [12.6, -24.6, 10.4, 3.9, .37], [38.6, -18.4, 15.5, 4.2, .33], [44.6, -17.8, 16, 4.4, .32], [31.6, -23.4, 17, 4.4, .33], [17.4, -25, 15, 4, .34], [24.4, -24.6, 16.5, 4.2, .33], [46.4, -11, 11, 3.4, .35], [-16.6, -23.4, 8.4, 3.2, .38], [-21.4, -15.4, 7.6, 3, .36], [-27.4, -17.8, 8, 3, .36], [3.4, -26.8, 8.6, 3.3, .4], [12.4, -27.6, 9, 3.4, .37], [21.2, -30, 9, 3.4, .35], [-14.4, -32.6, 9, 3.4, .37], [-19.4, -28.4, 9, 3.2, .35], [-5, -41.6, 9.2, 3.5, .36], [-10, -45.6, 9, 3.3, .35], [-19.4, -42.4, 9.6, 3.6, .35], [9.4, -39.6, 9.4, 3.4, .36], [16.4, -42.4, 9.4, 3.4, .34], [-1.6, -52, 9, 3.4, .36], [7.2, -51, 9, 3.2, .35], [-15.6, -52.4, 9.6, 3.6, .34], [1.4, -44, 9, 3.4, .35], [-24.4, -53, 10, 3.8, .33], [-37.4, -52.6, 10, 3.8, .33], [53.6, -21.4, 9, 3, .34]]) tree(x, z, h * 1.04, r * 1.2, true, l);
  tree(10.2, -16.1, 8.8, 2.7, true, .36); // густое дерево слева от мусорки; правее линии от IMG_7967 (16.4, -21) к балкону, чтобы балкон был виден
  // подлесок: низкие кроны до земли, чтобы с балкона не было видно газона; тропы и проезды обходит
  const low = (x, z, r, h, l) => { for (let k = 0; k < 8; k++) if (bare(x + Math.cos(k * .785) * r * .62, z + Math.sin(k * .785) * r * .62)) return; under.push([M(x, gy(x, z) + h * .72, z, R() * 6.28, r, h, r), hue(.25, l)]); };
  for (const [x, z, h] of near.map(e => e[0].elements).filter(e => e[12] < 14 && e[14] < -12 && e[14] > -34).map(e => [e[12], e[14], e[0]])) { const a = R() * 6.28; for (const [k, r] of [[0, 2.6], [2.1, 2.1], [4.2, 1.9]]) low(x + Math.cos(a + k) * (k ? 2.6 : 0), z + Math.sin(a + k) * (k ? 2.6 : 0), r, rr(1.7, 2.5), rr(.25, .32)); }
  for (const [x, z, r, h] of [[15.6, -26.4, 3, 3.4], [20.4, -26, 2.8, 3.2], [25, -26.2, 3, 3.6], [29.8, -24.4, 2.6, 3], [36, -21.6, 2.4, 3], [43.6, -18.4, 3, 3.6], [47.4, -14.6, 2.6, 3.4]]) under.push([M(x, gy(x, z) + h * .72, z, R() * 6.28, r, h, r), hue(.25, .25)]);
  // ветки белой акации над Mini (IMG_4622)
  for (const [x0, y, z, q] of [[3.1, 3.5, -8.6, .75], [3.5, 3.1, -7.6, .6], [2.9, 3.9, -7.5, .7], [3.9, 3.6, -8.9, .5], [3.6, 2.9, -6.6, .42], [2.6, 3.4, -6.7, .55]]) { const x = x0 + .3; bush.push([M(x, y, z, R() * 6.28, q, q * .42, q, rr(-.2, .2), rr(-.3, .1)), hue(.225, .44)]); root([2.4, 3.4, -11.4], [x, y, z], .022, '#2f2a24'); }
  tree(-6.6, -23.8, 7.2, 1.5); near[near.length - 1][1].setHSL(.162, .68, .43).multiplyScalar(1.35); // ярко-жёлтая акация между тополями
  for (const [x, z, h, r] of [[-39.6, 5, 7.6, 2.7], [-27.2, -13.4, 7.4, 2.7]]) tree(x, z, h, r, true, .33); ROOTY.forEach(([x, z], i) => { tree(x, z, 16.5 + i % 3 * 1.1, 4.1 + i % 2 * .5, true, [.34, .36, .32][i % 3]); const m = trunks[trunks.length - 1]; m.multiply(M(0, 0, 0, 0, .84, 1, .84)); });
  // нижние ветви до самой земли: с балкона справа плотная стена зелени (SDZH4921); у первого дерева уже, чтобы с точки IMG_7967 был виден балкон
  ROOTY.forEach(([x, z], i) => { const g = gy(x, z), k = i ? 3.1 : 2; under.push([M(x + (i ? .3 : .9), g + 3.9, z + .5, i * 1.7, k, 2.9, k * .95), hue(.25, .27)]); for (const [dx, dz, w] of [[-1.6, -5.4, 2.5], [1.9, -5.9, 2.7]]) { const X = x + dx, Z = z + dz; if (i || dx > 0) under.push([M(X, gy(X, Z) + 2, Z, i + dx, w, 2.3, w * .8), hue(.25, .25)]); } });
  { const [x, z, h, r] = [-16.4, -11.6, 8.6, 3.5], g = gy(x, z); tree(x, z, h, r, true, .32); for (let i = 0; i < 90; i++) { const a = R() * 6.28, t = rr(-.15, .95), k = Math.sqrt(1 - t * t); B.ext.geo(potG, M(x + Math.cos(a) * k * r * .9, g + h * .66 + t * h * .33, z + Math.sin(a) * k * r * .9, 0, .04, .2, .04, Math.PI), pick(['#f6efe2', '#f1e6d6', '#efe0d2'])); } } // цветущий каштан
  for (let x = -57; x < 78; x += 7.4) { let q = x + rr(-.8, .8); if (Math.abs(q - 16.8) < 3) continue; /* не против входа в магазин */ if (![54.9, -32.4].some(k => Math.abs(q - k) < 4) && ![-44.7, -10.2, 25.1, 60.1].some(k => Math.abs(q - k) < .9)) tree(q, 19.35, rr(9, 11), rr(2.7, 3.3)); }
  for (let x = -62; x < 90; x += 6.9) { const h = rr(7.4, 13), k = rr(2.3, 4.1), X = x + rr(-2, 2), Z = rr(39.6, 45); tree(X, Z, h, k, false, .33); if (k > 2.9) under.push([M(X + rr(-2.4, 2.4), gy(X, Z) + h * .45, Z + 1.2, R() * 6.28, k * .7, h * .24, k * .7), hue(.25, .27)]); }
  for (const [x, z, h, w] of [[-12.8, -22.8, 22, .16], [-5.4, -27.2, 22.5, .115], [8.2, -35.4, 17.4, .12], [12.2, -35, 17.8, .12], [-20.6, -36.4, 20], [-69, -22, 19], [-70, -14, 20], [55, -42, 18], [-42.4, -58, 20]]) poplar(x, z, h, w);
  dryTop(-5.4, -27.2, 20.4);
  for (let i = 0; i < 24; i++) poplar(-120 + i * 6.5 + rr(-2, 2), 80 + (i % 4) * 9 + rr(-3, 3), rr(15, 20)); for (let i = 0; i < 12; i++) poplar(rr(20, 190), rr(-190, -90), rr(15, 20));
  for (let x = X0 + .5; x < X1; x += 1.5) if (!(x > SHOP.x0 - .8 && x < SHOP.x1 + .8) && ![5.8, 27.6, 34.6].some(k => Math.abs(k - x) < 1.9)) shrub(x + rr(-.3, .3), 14.6, rr(.45, .7));
  for (const [a, b] of [[3.9, 8.1], [-12.9, -9.8], [25.2, 30]]) for (let x = a; x <= b; x += .95) { shrub(x, -.85 + rr(-.15, .15), rr(.38, .58)); if (a === 3.9) bush.pop(); }
  for (let i = 0, n = 0; i < 900 && n < 104; i++) { const x = rr(-33, 48), z = -10.8 - 47 * R() ** 1.6; if (bare(x, z) || bare(x + .8, z) || bare(x - .8, z) || Math.hypot((x - HILL.x) / 11, (z - HILL.z) / 8.5) < 1 || (x > 13 && x < 41 && z > -19.6) || (x > 1.6 && x < 8.6 && z > -11.6) || (x < -30 && z < -15 && z > -31) || (x - 5.7) * .718 + (z + 64.4) * -.696 > -3) continue; shrub(x, z, rr(.7, 1.6), rr(.27, .36)); n++; }
  for (let z = 1.6; z < 12.4; z += 1.7) { shrub(X0 - 1.3, z, rr(.6, .95)); shrub(X1 + 1.6, z, rr(.8, 1.3)); }
  // дальняя зелень закрывает стык земли с горизонтом; дома и проезды обходит
  const BUSY = [[-44, 58, -62, 46], [-66, -43, -72, 17], [-126, -64, -88, -48], [-133, -77, 48, 64], [-64, 47, 55, 78], [60, 118, -8, 14], [-44, 5, -124, -58], [-82, -62, -158, -104], [47, 65, 88, 134], [86, 105, 60, 104], [-86, -34, 117, 157], [-18, 20, 84, 156], [-182, -118, -49, -31], ...HOMES.map(b => b.bb)];
  for (let i = 0; i < 3000 && far.length < 270; i++) { const a = R() * 6.2832, r = 46 + 200 * R() * R(), x = 6 + Math.cos(a) * r, z = -8 + Math.sin(a) * r, s = rr(3.4, 5.4) * (1 + r / 300); if ((z > 14 && z < 46) || BUSY.some(q => x > q[0] - s * .7 && x < q[1] + s * .7 && z > q[2] - s * .7 && z < q[3] + s * .7) || bare(x, z) || onRoad(x, z, s)) continue; far.push([M(x, gy(x, z) + s * .95, z, R() * 6.28, s, s * 1.15, s), hue(.25, r > 130 ? .34 : .31)]); }
  // дворы района зелёные: свои случайные числа, чтобы двор у дома не перетасовался
  { let s0 = 77; const Q = () => (s0 = (s0 * 48271) % 2147483647) / 2147483647, n0 = far.length; for (let i = 0; i < 4000 && far.length < n0 + 330; i++) { const x = -330 + 640 * Q(), z = -200 + 520 * Q(), s = 3.2 + 2.6 * Q(); if ((z < 50 && x > -72) || Math.hypot(x, z - 20) > 330 || BUSY.some(q => x > q[0] - s * .7 && x < q[1] + s * .7 && z > q[2] - s * .7 && z < q[3] + s * .7) || bare(x, z) || onRoad(x, z, s)) continue; far.push([M(x, gy(x, z) + s * .95, z, Q() * 6.28, s, s * 1.15, s), new THREE.Color().setHSL(.235 + .03 * Q(), .42 + .16 * Q(), .27 + .07 * Q())]); } }

  const inst = (gm, mat, list, cast) => { const m = new THREE.InstancedMesh(gm, mat, list.length); list.forEach((e, i) => { m.setMatrixAt(i, e[0] || e); if (e[1]) m.setColorAt(i, e[1]); }); m.castShadow = cast; m.receiveShadow = cast; m.matrixAutoUpdate = false; m.computeBoundingSphere(); scene.add(m); return m; };
  const sides = (gm, mat, list, name) => { const S = [[], []]; for (const e of list) S[+((e[0] || e).elements[14] > Z1)].push(e); S.forEach((l, i) => { if (l.length) inst(gm, mat, l, true).name = name + (i ? '-street' : ''); }); };
  await tick();
  sides(crown(160, .63, [[0, .1, 0, .6], [.74, -.18, .26, .38], [-.58, -.06, .56, .42], [.08, -.32, -.76, .38], [-.34, .72, -.12, .36], [.38, .5, .4, .36], [-.76, .14, -.44, .34], [.44, .34, -.5, .38]], 2), leafMat, near, 'house:near');
  await tick();
  sides(crown(150, .5, [[0, .75, 0, .22], [0, .5, 0, .4], [.1, .2, .1, .58], [-.1, -.1, 0, .68], [0, -.4, 0, .7], [0, -.7, 0, .5]]), leafMat, pops, 'house:pops'); sides(crown(76, .84, [[0, .1, 0, .6], [.7, -.18, .26, .4], [-.58, -.06, .56, .42], [.08, -.32, -.72, .4], [-.3, .66, -.1, .38], [-.72, .14, -.44, .36], [.44, .34, -.5, .38]]), leafMat, under, 'house:under');
  await tick();
  sides(crown(34, .95, [[0, 0, 0, .8]]), leafMat, bush, 'house:bush'); inst(crown(26, 1.13, [[0, 0, 0, .8]]), leafMat, far, false).name = 'house:trees-far';
  { const t = new Batch(), c = '#fff', cy = new THREE.CylinderGeometry(.55, 1, 1, 7, 1, true); t.geo(cy, M(0, .5, 0), c); const k = V(0, 1, 0); // ветки в единичной системе: x,z в радиусах ствола
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + .3, A = V(0, .55 + i * .07, 0), Bb = V(Math.cos(a) * 9, .98 + i * .06, Math.sin(a) * 9), sh = new THREE.CylinderGeometry(.12, .42, 1, 5, 1, true); sh.translate(0, .5, 0); const P = sh.attributes.position; for (let j = 0; j < P.count; j++) { const y = P.getY(j); P.setXYZ(j, P.getX(j) + A.x + (Bb.x - A.x) * y, A.y + (Bb.y - A.y) * y, P.getZ(j) + A.z + (Bb.z - A.z) * y); } t.geo(sh, new THREE.Matrix4(), c); }
    const m = t.mesh(mats.ext); sides(m.geometry, new THREE.MeshLambertMaterial({ color: '#8a7c6a' }), trunks, 'house:trunks'); }

  // табличка с адресом
  { const t = canvas(384, 432, (c, w, h) => { c.fillStyle = '#f3f3ef'; c.fillRect(0, 0, w, h); c.strokeStyle = '#cfcfc8'; c.lineWidth = 5; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#26282b'; c.textAlign = 'center'; c.font = 'bold 34px Arial'; c.letterSpacing = '4px'; c.fillText('ВУЛИЦЯ', w / 2, 92); c.font = 'bold 54px Arial'; c.fillText('БАСТІОННА', w / 2, 158, w - 36); c.letterSpacing = '0px'; c.font = 'bold 190px Arial'; c.fillText('13', w / 2, 350); });
    inst(new THREE.PlaneGeometry(.62, .7), new THREE.MeshStandardMaterial({ map: t, roughness: .5 }), [[M(X0 + 1.15, -.55, Z1 + .03)], [M(X1 + .03, 3.35, Z1 - 1.3, Math.PI / 2)]], false); B.ext.geo(tube, M(X0 + .62, -.9, Z1 + .09, 0, .045, 3.2, .045), '#8c4430'); }

  for (let i = 0; i < 13000; i++) R(); // здесь была надпись на торце; те же случайные числа, чтобы двор ниже не перетасовался

  await tick();
  // ================= ГОЛУБИ У МУСОРКИ (yard/IMG_5983) =================
  { const C = [BIN.x0 - .1, BIN.z1 + .75], e = B.ext, p = [], n = [], c = [], w = [], ix = [], tc = new THREE.Color();
    for (const [x, z, r] of [[0, .1, .3], [.2, .38, .22], [-.2, -.12, .18]]) e.geo(new THREE.CircleGeometry(1, 9), M(C[0] + x, .008, C[1] + z, 0, r, r * .8, 1, -Math.PI / 2), '#cbbd68'); for (let i = 0; i < 70; i++) { const x = C[0] + rr(-.6, .6), z = C[1] + rr(-.5, .8), t = rr(.008, .018); e.box(x, .004, z, x + t, .016, z + t, '#dccf7c'); }
    // клюв по +z; w: 0 тело, 1 крыло, 2 пятно тени
    const put = (g, m, col, k = 0) => { const q = g.clone().applyMatrix4(m), b = p.length / 3, P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); tc.set(col); c.push(tc.r, tc.g, tc.b); w.push(k); } for (const i of q.index.array) ix.push(b + i); };
    const sp = new THREE.SphereGeometry(1, 7, 5), bx = new THREE.BoxGeometry(1, 1, 1);
    put(sp, M(0, .105, 0, 0, .052, .055, .105, .2), '#8791a0'); put(sp, M(0, .165, .085, 0, .032, .05, .034, .3), '#4c6a63'); put(sp, M(0, .205, .112, 0, .024, .024, .03), '#5c6470'); put(bx, M(0, .2, .148, 0, .009, .009, .026), '#2d2b2b'); put(bx, M(0, .088, -.125, 0, .05, .01, .1, .12), '#3f444c'); for (const s of [-1, 1]) { put(bx, M(s * .02, .03, .012, 0, .007, .06, .007), '#b4574c');
      for (const [a, b, z, l, k] of [[.03, .17, .01, .13, '#949dab'], [.17, .31, -.012, .095, '#59606b'], [.05, .19, -.03, .022, '#23262b'], [.05, .17, -.062, .02, '#23262b']]) put(bx, M(s * (a + b) / 2, .13 + (k === '#23262b' ? .004 : 0), z, 0, b - a, .008, l), k, 1); }
    put(new THREE.CircleGeometry(1, 8), M(0, .005, -.01, 0, .07, .13, 1, -Math.PI / 2), '#2f2e2d', 2);
    const g = new THREE.BufferGeometry(), N0 = 38, bi = []; for (const [a, b, k] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['aW', w, 1]]) g.setAttribute(a, new THREE.Float32BufferAttribute(b, k)); g.setIndex(ix);
    const list = [], at2 = []; for (let i = 0, k = 0; i < N0 && k < 2000; k++) { const a = R() * 6.28, d = i < 33 ? .16 + .75 * Math.sqrt(R()) : rr(1.1, 1.9), x = C[0] + Math.cos(a) * d * .9, z = C[1] + .1 + Math.sin(a) * d; if (at2.some(q => Math.hypot(q[0] - x, q[1] - z) < .135) || (Math.abs(x - BIN.x0) < .16 && z < BIN.z1 + .2)) continue; const y = i < 33 ? Math.atan2(C[0] - x, C[1] + .1 - z) + rr(-.7, .7) : R() * 6.28; at2.push([x, z]); bi.push(x, z, y, R()); list.push([M(x, .003, z, y, rr(.92, 1.1)), new THREE.Color(pick(['#ffffff', '#e4e7ec', '#cfd2d8', '#8d9096', '#77797f', '#6c6e75', '#5f6168', '#a7a9b0', '#d9c8c2']))]); i++; }
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(bi), 4));
    const uB = { value: new THREE.Vector3(0, 0, 1) }, mat = new THREE.MeshLambertMaterial({ vertexColors: true }); // x время, y взлёт 0..1, z клюют ли
    mat.onBeforeCompile = q => { q.uniforms.uB = uB; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW; attribute vec4 aB; uniform vec3 uB;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph=aB.w, f=smoothstep(0.,1.,clamp(uB.y*1.6-ph*.6,0.,1.)), t=uB.x;
        if(aW<.5){ float k=uB.z*smoothstep(.15,.8,sin(t*(3.+3.*ph)+ph*40.))*(1.-f)*smoothstep(.03,.13,transformed.z)*step(.09,transformed.y); transformed.y-=k*.135; transformed.z+=k*.02; }
        else if(aW<1.5){ float s=sign(transformed.x), a=abs(transformed.x); vec3 fold=vec3(s*(.046+.012*a),.10+.05*(1.-a*2.)+(transformed.y-.13),transformed.z*.9-.02-a*.22), fly=vec3(transformed.x,transformed.y+a*sin(t*24.+ph*30.)*.95,transformed.z); transformed=mix(fold,fly,smoothstep(0.,.12,f)); }
        else transformed*=1.-smoothstep(0.,.15,f);
        float wob=uB.z*.22*sin(t*.9+ph*50.)*(1.-f), a=ph*6.2832+t*.62, r=4.6+2.6*fract(ph*7.); vec3 to=vec3(${C[0].toFixed(2)}+cos(a)*r,6.4+1.7*sin(ph*21.+t*.7),${(C[1] - 1).toFixed(2)}+sin(a)*r)-vec3(aB.x,0.,aB.y);
        float d=mod(-a-aB.z+3.14159,6.28318)-3.14159, y=mix(wob,d,f); transformed.xz=mat2(cos(y),-sin(y),sin(y),cos(y))*transformed.xz;
        to*=vec3(f,sqrt(f),f); transformed+=vec3(to.x*cos(aB.z)-to.z*sin(aB.z),to.y,to.x*sin(aB.z)+to.z*cos(aB.z)); }`); };
    mat.customProgramCacheKey = () => 'house:pigeon'; const m = inst(g, mat, list, false); m.name = 'house:pigeons'; m.boundingSphere = new THREE.Sphere(V(C[0], 4, C[1]), 12);
    let hold = 0; ctx.updaters.push(dt => { const q = ctx.player, k = ctx.camera.position, far2 = Math.hypot(k.x - C[0], k.z - C[1]), t = scene.getObjectByName('house:det'), H = ctx.state.hour; m.visible = far2 < 45 && H > 5.5 && H < 20.5; /* ночью стаи нет */ if (t) t.visible = far2 < 50; const low = ctx.quality === 'low'; if (low || far2 > 32) { uB.value.z = 0; if (low || !uB.value.y) { uB.value.y = 0; return; } } else uB.value.z = 1;
      const d = q && q.active !== false && q.y < 3 ? Math.hypot(q.x - C[0], q.z - C[1]) : 99; if (d < 3) hold = 7; else if (d > 4.5) hold -= dt; uB.value.x += dt; uB.value.y = Math.min(1, Math.max(0, uB.value.y + (hold > 0 ? dt / 1.5 : -dt / 4))); }); }

  await tick();
  // ================= ГРАНИЦА МИРА =================
  const W = { x0: -43.6, x1: 57, z0: -62, z1: 35 }; ctx.worldWalls = []; /* лево, право, зад, перёд */ for (const [a, b, c, d] of [[W.x0 - 2, W.x0, W.z0, W.z1], [W.x1, W.x1 + 2, W.z0, W.z1], [W.x0 - 2, W.x1 + 2, W.z0 - 2, W.z0], [W.x0 - 2, W.x1 + 2, W.z1, W.z1 + 2]]) ctx.worldWalls.push(col(a, b, -20, 60, c, d, { world: true }));

  await tick();
  // ================= СБОРКА =================
  { const o = own.car.onBeforeCompile, t = B.car; own.car.onBeforeCompile = q => { o(q); q.vertexShader = q.vertexShader.replace('vHN=normal;', 'vHN=normal*(1.+max(uv.y,0.));'); }; for (let i = 0; i < t.t.length / 2; i++) t.t[i * 2 + 1] = t.p[i * 3 + 1] - gy(t.p[i * 3], t.p[i * 3 + 2]); }
  const flat = { glass: 1, far: 1 };
  // со двора не видно того, что за домом у улицы, и наоборот: отрезок между двумя точками в пределах длины дома всегда упирается в дом
  const hid = [], stairHid = ['near', 'bush', 'trunks', 'pops', 'under']; let sideWas = 0;
  function visibleSides(c) { const k = c.x > BLD.x0 && c.x < BLD.x1 && Math.abs(c.x) < 1.12 && c.z > .3 && c.z < 6.6 && c.y < TOP ? 3 : c.y < 14 ? c.z < -.05 ? 1 : c.z > Z1 + .05 ? 2 : 0 : 0; if (k === sideWas) return; if ((k === 3) !== (sideWas === 3)) for (const n of stairHid) { const o = scene.getObjectByName('house:' + n + '-street'); if (o) o.visible = k !== 3; } sideWas = k; for (const [i, n] of hid) n.visible = i !== (k === 3 ? 1 : k); // 3: в подъезде видно только двор
    ctx.shadowsDirty?.(); }
  const split = m => { const g = m.geometry, P = g.attributes.position, I = g.index.array, S = [[], [], []], side = i => { const x = P.getX(i), z = P.getZ(i); return x <= BLD.x0 || x >= BLD.x1 ? 0 : z > Z1 ? 1 : z < 0 ? 2 : 0; }; for (let i = 0; i < I.length; i += 3) { const k = side(I[i]); S[k === side(I[i + 1]) && k === side(I[i + 2]) ? k : 0].push(I[i], I[i + 1], I[i + 2]); }
    S.forEach((ix, k) => { const q = new THREE.BufferGeometry(), b = new THREE.Box3(), v = V(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(ix); for (const i of ix) b.expandByPoint(v.fromBufferAttribute(P, i)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); if (!k) m.geometry = q; else { const n = m.clone(); n.geometry = q; n.name += k > 1 ? '-yard' : '-street'; scene.add(n); hid.push([k, n]); } }); };
  for (const k in B) if (B[k].i.length) { await tick(); const m = B[k].mesh(own[k === 'det' ? 'ext' : k] || mats[k], !flat[k], k !== 'glass'); m.name = 'house:' + k; if (k === 'glass') m.renderOrder = 2; scene.add(m); B[k].free(); if (k === 'ext' || k === 'car') { await tick(); split(m); } }

  // начинку квартиры снаружи не видно: пока игрок во дворе, на улице или ниже 4 этажа, не рисуем (слоем, visible остаётся хозяевам мешей)
  let inner = null, out = false;
  function visibility() {
    if (!ctx.ready) return;
    const c = (ctx.lobby?.rendering ? ctx.lobby.camera : ctx.camera).position;
    visibleSides(c);
    const o = c.x < BLD.x0 - .5 || c.x > BLD.x1 + .5 || c.z < -2.2 || c.z > Z1 + 1.5 || c.y < YF - 2.5; if (o === out) return; out = o;
    if (!inner) { inner = []; const b = new THREE.Box3(); scene.traverse(m => { if (!m.isMesh || m.isInstancedMesh || !m.geometry.attributes.position) return; let n = '', q = m; while (q && !n) { n = q.name; q = q.parent; } const g = m.geometry; if (/^(house|mini|botsad|shell)/.test(n) || (g.index || g.attributes.position).count < 2100) return; g.boundingBox || g.computeBoundingBox(); m.updateWorldMatrix(true, false); b.copy(g.boundingBox).applyMatrix4(m.matrixWorld); if (b.min.y > YF - .4 && b.max.y < YF + 3.2 && b.min.z > -.05 && b.max.z < Z1 + .1 && b.min.x > BLD.x0 && b.max.x < BLD.x1) inner.push(m); }); }
    for (const m of inner) o ? m.layers.disable(0) : m.layers.enable(0); if (!o) ctx.shadowsDirty();
  }
  ctx.updaters.push(visibility);
  ctx.on('lobbyLight', visibility);
}
