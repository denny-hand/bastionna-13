// НАТАША: фигура. Скелет и сетка лежат в natasha-model.js, здесь её походка, осанка, материал и гаечный ключ.
// Загружается, только когда она нужна (friend.js, prepare). Общее со всеми героями берёт из класса Figure.
// Форма тела сделана на основе Human Base Meshes (Blender Studio, CC0), голова, волосы и одежда нарисованы кодом.
import * as THREE from 'three';
import { indoor } from './materials.js';
import { RIG, DATA } from './natasha-model.js';
import { inflate, unpack, join } from './natasha-mesh.js';

const { sin, cos, PI, abs, min, max, sqrt, hypot, atan2 } = Math, TAU = PI * 2, { BN, HELP, SKB, RIB, HB, L1, L2, T1, T2, ANK } = RIG, HIP = BN[0][3];
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QN = () => new THREE.Quaternion(), wrap = a => a - TAU * Math.round(a / TAU);
const X1 = V(1), Y1 = V(0, 1), Z1 = V(0, 0, 1), m4 = new THREE.Matrix4(), va = V(), qa = QN(), qb = QN(), eu = new THREE.Euler();
const TUCK = .22, FWD = .08, PX = 1 / 501 / (1.70 / 1.75); // осанка; пиксель, в которых вылеплена фигура
const HEAD = { k: 1.10 / (1.70 / 1.75), y: (978 - 144) * PX, z: -4 * PX }; // куда посажена голова
const BIND = RIG.BIND.map(e => new THREE.Matrix4().fromArray(e));

// рабочая джинса: сетка нитей, потёртости, строчка, карманы и пятна; считается по месту на фигуре (блеск больше 1.5 = джинса)
const DENIM = `float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(h31(i), h31(i + e.yxx), f.x), mix(h31(i + e.xyx), h31(i + e.yyx), f.x), f.y), mix(mix(h31(i + e.xxy), h31(i + e.yxy), f.x), mix(h31(i + e.xyy), h31(i + e.yyy), f.x), f.y), f.z); }
float fb(vec3 p) { return n3(p) * .5 + n3(p * 2.1 + 7.) * .3 + n3(p * 4.3 + 3.) * .2; }
float GW; float gg(float d, float w) { w = max(w, GW); return exp(-d * d / (w * w)); }
float net(vec2 u) { vec2 a = u * 1.6535; float k = 1. - smoothstep(.5, 1.5, max(length(fwidth(a)), 0.)); return ((abs(sin(a.x)) + abs(sin(a.y))) * .5 - .637 + .18 * sin((a.x + a.y) * 1.)) * k; }
vec3 denim(vec3 c) { vec3 p = vec3(vQ.x, 0., vQ.z) * ${(1 / PX).toFixed(3)}; p.y = 978. - vQ.y * ${(1 / PX).toFixed(3)}; GW = length(fwidth(p)) * .45; vec3 n = normalize(vM); float a = abs(p.x), w = smoothstep(.35, .65, abs(n.z) / (abs(n.x) + abs(n.z) + .001)), leg = step(379., p.y);
  float t = mix(net(vec2(p.z, p.y)), net(vec2(p.x, p.y)), w), slub = n3(vec3(p.x * .7, p.y * .05, p.z * .7)) - .5; c *= 1. + .95 * t + .22 * slub + .22 * (fb(p * .03) - .5);
  float wear = leg * smoothstep(.2, .8, n.z) * exp(-pow((p.y - 570.) / 75., 2.)) + leg * .7 * smoothstep(.2, .8, n.z) * exp(-pow((p.y - 672.) / 24., 2.)); c = mix(c, vec3(.15, .22, .33) * (1. + .8 * t), .34 * wear * (.6 + .8 * fb(p * .08)));
  float seam = 0., st = 0., dash = smoothstep(-.35, .1, sin(p.y * 1.5 + a * 1.1));
  float side = leg * smoothstep(.35, .6, n.x * sign(p.x)) * step(40., a), zs = p.z + mix(4., 14., smoothstep(520., 620., p.y)); seam += side * gg(zs, .7); st += side * gg(zs - 2.4, .5);
  if (n.z > .1 && p.y > 379. && p.y < 432. && a < 74.) { float q = a - 32. - 28. * pow(smoothstep(382., 434., p.y), 1.5); seam += gg(q, .7); st += gg(q - 2.4, .5) + gg(q - 4.4, .5); }
  if (n.z < -.1 && a > 12. && a < 66. && p.y > 415. && p.y < 480.) { float b = 15. - abs(a - 38.), q = max(-b, abs(p.y - 444.) - 16. - .3 * b * step(444., p.y)); seam += gg(q, .7); st += gg(q + 2.4, .5); if (q < -2.) st += gg(p.y - 435., .5); }
  if (n.z > .1 && p.y > 285. && p.y < 340. && a < 26.) { float b = 19. - a, q = max(-b, abs(p.y - 312.) - 16. - .18 * b * step(312., p.y)); seam += gg(q, .7); st += gg(q + 2.4, .5); if (q < -2.) st += gg(p.y - 301., .5) + gg(a - 5., .5) * step(312., p.y) * 0.; }
  c = mix(c, c * .35, clamp(seam, 0., 1.) * .85); c = mix(c, vec3(.42, .25, .09), clamp(st, 0., 1.) * dash * .75);
  float d = fb(p * .055 + 11.), zone = .35 + .5 * exp(-pow((p.y - 660.) / 60., 2.)) * smoothstep(-.3, .5, n.z) + .45 * exp(-pow((p.y - 500.) / 60., 2.)) * smoothstep(.2, .8, n.x * sign(p.x) + .3 * n.z) + .4 * step(p.y, 360.) + .4 * smoothstep(740., 830., p.y);
  c = mix(c, vec3(.052, .040, .028), .42 * smoothstep(.64 - .10 * zone, .90 - .10 * zone, d)); c = mix(c, vec3(.010, .010, .012), .38 * smoothstep(.74, .90, n3(p * .10 + 31.)) * smoothstep(.55, .72, n3(p * .03 + 5.)));
  return c; }`;
function material(inside) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); if (inside) indoor(m); const old = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => { old.call(m, s, r);
    s.vertexShader = 'attribute vec2 aX; varying float vR; varying vec3 vQ, vM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vR=aX.y; vQ=position; vM=normal;');
    s.fragmentShader = 'varying float vR; varying vec3 vQ, vM;' + DENIM + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if(vR>1.5) diffuseColor.rgb=denim(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=vR>1.5?1.:vR;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n if(vR>1.5) material.specularColor*=.15;'); };
  m.customProgramCacheKey = () => (inside ? key.call(m) : 'out') + ':natasha'; return m; }

function wrench() { const u = PX, D = 5, geo = [], ex = sh => new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: true, bevelSize: 1.1, bevelThickness: 1.1, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -D / 2);
  const jaw = new THREE.Shape(), r = 21; for (let i = 0; i <= 26; i++) { const a = .52 + i / 26 * (2 * Math.PI - 1.04), x = Math.cos(a) * r, y = Math.sin(a) * r; i ? jaw.lineTo(x, y) : jaw.moveTo(x, y); } jaw.lineTo(-1, -10.5); jaw.lineTo(-6.5, 0); jaw.lineTo(-1, 10.5); jaw.closePath(); geo.push(ex(jaw).rotateZ(.26).translate(138, 0, 0));
  const ring = new THREE.Shape(); ring.absarc(0, 0, 15.5, 0, 2 * Math.PI, false); const hole = new THREE.Path(); for (let i = 0; i <= 12; i++) { const a = -i / 12 * 2 * Math.PI, k = i % 2 ? 8.4 : 9.6; i ? hole.lineTo(Math.cos(a) * k, Math.sin(a) * k) : hole.moveTo(k, 0); } ring.holes.push(hole); geo.push(ex(ring).translate(-66, 0, 0));
  const bar = new THREE.Shape(); bar.moveTo(-53, -5.2); bar.lineTo(121, -7.4); bar.lineTo(121, 7.4); bar.lineTo(-53, 5.2); bar.closePath(); geo.push(ex(bar).scale(1, 1, .8));
  const P = [], N = [], C = [], X = []; for (const g of geo) { const e = g.index ? g.toNonIndexed() : g, p = e.attributes.position, n = e.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) * u, p.getY(i) * u, p.getZ(i) * u); N.push(n.getX(i), n.getY(i), n.getZ(i)); const k = .85 + .25 * Math.sin(p.getX(i) * .31) * Math.sin(p.getY(i) * .5 + 1); C.push(.36 * k, .37 * k, .39 * k); X.push(0, .34); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aX', new THREE.Float32BufferAttribute(X, 2)); g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))); return g; }

export async function load(ctx, Figure) {
  const S = await inflate(DATA), P = {}; Object.keys(RIG.parts).forEach((k, i) => { P[k] = unpack(RIG.parts[k], S.slice(i * 5, i * 5 + 5), RIG.box); });
  const sets = [join([P.head, P.day, P.shoe]), join([P.head, P.work, P.shoe])], own = { in: material(true), out: material(false) }, tool = wrench();
  class Natasha extends Figure {
    constructor(look, foot) { super(ctx, { ...look, height: 1.67, alt: {}, rig: BN, sets }, own, foot); // 1.67: масштаб сетки, с кроссовками и волосами выходит рост из LOOKS
      this.own = own; this.lod = ctx.lean ? 3 : 1; this.day = true; const w = new THREE.Matrix4().makeScale(this.k, this.k, this.k); this.mesh.skeleton.boneInverses = BIND.map(b => w.clone().multiply(b).invert()); this.hip = HIP;
      const k = this.key = new THREE.Mesh(tool, own.out); k.name = 'friend:key'; k.position.set(13 * PX, -47 * PX, 0); k.visible = false; this.b[21].add(k); }
    wear(day) { super.wear(day); this.day = day; }
    // сигарета: голова у неё своего размера и на другой высоте
    makeGear(c) { const g = super.makeGear(c), s = HEAD.k; g.cig.position.set(.013 * s - BN[4][2], HEAD.y + (1.5655 - 1.617) * s - BN[4][3], .080 * s + HEAD.z - BN[4][4]); return g; }
    pose(dt, vx, vz) { const a = this.S.arms[1]; this.key.visible = !this.day && !this.nokey && a?.key !== 'cup' && a?.key !== 'wheel' && !this.S.nap; this.key.material = this.mesh.material; this.body(dt, vx, vz);
      // дыхание: рёбра чуть шире на вдохе, плечи следом; после бега отдышится
      const e = this.inh, go = hypot(vx, vz) > 2.4 ? 1 : 0; this.puff = (this.puff ?? 0) + (go - (this.puff ?? 0)) * min(1, dt * (go ? .5 : .16)); const R = this.b[RIB]; R.quaternion.identity(); R.position.set(0, .003 * e, .002 * e); R.scale.set(1 + .022 * e, 1 + .006 * e, 1 + .045 * e); for (const i of [10, 19]) this.b[i].position.copy(this.off[i]).y += .006 * e;
      // подол: перед идёт за ногой, что впереди, зад за той, что сзади
      if (this.day) { const pit = [15, 24].map(j => { va.set(0, -1, 0).applyQuaternion(this.b[j].quaternion); return atan2(va.z, -va.y); }), lap = ss(.8, 1.4, min(...pit)); SKB.forEach(([b, j], i) => { const me = i % 2, o = 1 - me, front = i < 2, away = front ? pit[o] - pit[me] : pit[me] - pit[o], B = this.b[b]; B.position.copy(this.off[j]); B.quaternion.copy(this.b[j].quaternion).slerp(this.b[me ? 15 : 24].quaternion, .8 * ss(0, .5, away)); if (front) B.quaternion.premultiply(qa.setFromAxisAngle(X1, -.02 * lap)); B.scale.set(1, 1, 1 + .05 * lap); }); }
      // колени и таз на сгибе
      for (const [h, j] of HELP) this.b[h].quaternion.identity().slerp(this.b[j].quaternion, .5);
      for (const i of [2, 3]) { const [h, j] = HELP[i], o = this.b[h], b = min(1, 2 * Math.acos(min(1, abs(this.b[j].quaternion.w))) / 1.7), q = b * b * (3 - 2 * b); o.position.copy(this.off[j]); o.position.z += .016 * q; o.position.y -= .006 * q; o.scale.set(1 + .06 * q, 1, 1 + .12 * q); } }
    dispose() { this.sets = []; super.dispose(); } // сетки общие, остаются до следующего раза
    spot(f) { const r = this.root, F = this.S.feet, i = f.s > 0 ? 0 : 1, lx = F ? F[i][0] : f.s * (this.gait ? .036 : .095), lz = F ? F[i][1] : i ? .012 : -.012, c = cos(r.rotation.y), s = sin(r.rotation.y), k = this.k; return [r.position.x + (lx * c + lz * s) * k, r.position.z + (-lx * s + lz * c) * k]; }
    steps(dt, vx, vz) { const r = this.root, sp = hypot(vx, vz), yaw = r.rotation.y, run = ss(2.4, 3.4, sp), y = r.position.y;
      const go = sp > .16 && !this.S.feet; this.gait = go;
      if (go) { const cyc = lerp(.64 + .58 * sp, 1.06 + .42 * sp, run) * this.k, T = cyc / sp, sw = lerp(.41, .62, run); if (!this.was) { // первой идёт отставшая нога
          const d = this.f.map(f => (f.x - r.position.x) * vx + (f.z - r.position.z) * vz); this.ph = d[0] < d[1] ? 0 : .5; }
        this.ph = (this.ph + dt / T) % 1; this.f.forEach((f, i) => { const q = (this.ph + i * .5) % 1;
          if (q < sw) { if (!f.sw) { f.sw = true; f.from = [f.x, f.y, f.z, f.yaw]; } const t = q / sw, left = (sw - q) * T, st = (1 - sw) * T, o = this.spot(f); let tx = o[0] + vx * (left + st * .5), tz = o[1] + vz * (left + st * .5); const g = this.foot(tx, tz, y, 1); if (g.z !== undefined) tz = g.z; const ty = g.y, e = t * t * (3 - 2 * t);
            f.x = lerp(f.from[0], tx, e); f.z = lerp(f.from[2], tz, e); f.y = lerp(f.from[1], ty, ty > f.from[1] ? min(1, e * 1.5) : e * e) + sin(PI * t) * (lerp(.035, .25, run) + .10 * min(1, abs(ty - f.from[1]) / .15)); f.yaw = f.from[3] + wrap(yaw + f.s * .04 - f.from[3]) * e; f.want = lerp(lerp(.75, 1.1, run), -.30, ss(0, .75, t)); f.up = 1; }
          else { if (f.sw) { f.sw = false; f.y = this.foot(f.x, f.z, y).y; this.onStep?.(f); } const d = ((r.position.x - f.x) * sin(yaw) + (r.position.z - f.z) * cos(yaw)) / this.k; f.want = ss(.10, .42, d) * .95; f.up = 0; } f.k = 1; }); }
      else { const busy = this.f.some(f => f.k < 1); this.f.forEach((f, i) => { const o = this.spot(f); if (f.sw) { f.sw = false; f.k = 0; f.from = [f.x, f.y, f.z, f.yaw]; } const far = hypot(o[0] - f.x, o[1] - f.z), dy = abs(wrap(yaw + f.s * .16 - f.yaw));
          if (f.k >= 1 && !busy && (far > .07 || dy > .42) && !(i && this.f[0].k < 1)) { f.k = 0; f.from = [f.x, f.y, f.z, f.yaw]; }
          if (f.k < 1) { f.k = min(1, f.k + dt / .34); const e = ss(0, 1, f.k), g = this.foot(o[0], o[1], y), ty = g.y; f.x = lerp(f.from[0], o[0], e); f.z = lerp(f.from[2], o[1], e); f.y = lerp(f.from[1], ty, e) + sin(PI * f.k) * .05; f.yaw = f.from[3] + wrap(yaw + f.s * .16 - f.from[3]) * e; } f.want = 0; f.up = f.k < 1 ? 1 : 0; }); }
      this.was = go; for (const f of this.f) f.th += (f.want - f.th) * min(1, dt * 16); return sp; }
    body(dt, vx, vz) { this.smoke(dt); const S = this.S, r = this.root, Q = this.Q, P = this.P, k = this.k, yaw = r.rotation.y; this.t += dt; const t = this.t, sp = this.steps(dt, vx, vz), run = ss(2.4, 3.4, sp), W = this.w;
      for (const n of ['bend', 'crouch', 'stretch', 'nod']) W[n] += (S[n] - W[n]) * min(1, dt * 7); W.sit = S.sit; this.spd += (sp - this.spd) * min(1, dt * 8);
      const A = min(1, this.spd / 1.25), cy = this.ph * TAU, inv = m4.clone().compose(r.position, r.quaternion.setFromAxisAngle(Y1, yaw), r.scale).invert(), sit = ss(0, 1, W.sit), hump = sin(PI * cl(W.sit)) * (W.sit < 1 ? 1 : 0);
      // стопы в координатах фигуры
      const an = this.an ??= [V(), V()], fq = this.fq ??= [QN(), QN()]; this.f.forEach((f, i) => { const th = f.th, c = cos(th), s = sin(th), py = th > 0 ? .112 : -.045, ax = -py * c + ANK * s + py, ay = ANK * c + py * s; const fy = f.yaw - yaw; an[i].set(f.x, f.y, f.z).applyMatrix4(inv); an[i].x += sin(fy) * (ax - .01); an[i].z += cos(fy) * (ax - .01); an[i].y += ay; fq[i].setFromEuler(eu.set(th, fy, 0, 'YXZ')); });
      // таз: не выше, чем достают ноги
      const gu = cos(cy - lerp(1.29, 1.95, run)), pr = this.gait ? -gu * lerp(.125, .075, run) * A : 0; this.f.forEach((f, i) => { if (this.gait && f.up) { const q = (this.ph + i * .5) % 1 / lerp(.41, .62, run); an[i].x += f.s * .05 * sin(PI * cl(q)); } });
      const sway = this.gait ? -gu * lerp(.036, .014, run) * A : sin(t * .5) * .008 * (1 - sit); let hy = HIP - .004 - .035 * run - W.crouch * .40 + sin(t * 1.4) * .0015; const tu = TUCK * (1 - sit) * (1 - .35 * run), crZ = -W.crouch * .10 + tu * FWD; // таз подвёрнут, грудная клетка над ним
      for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, dx = an[i].x - sway - s * .09, dz = an[i].z - crZ, m = (T1 + T2) * .997; hy = min(hy, an[i].y + run * .16 * this.f[i].up + sqrt(max(.01, m * m - dx * dx - dz * dz)) + .02); }
      this.hip += (hy - this.hip) * min(1, dt * (hy < this.hip ? 26 : 14)); const seatY = S.seat / k + .114;
      P[0].set(sway * (1 - sit), lerp(this.hip, seatY, sit) + hump * .02, lerp(crZ - W.bend * .10, S.seatZ, sit) - hump * .02);
      // корпус
      const tw = this.gait ? -cos(cy - lerp(2.83, 3.9, run)) * lerp(.17, .13, run) * A : 0, lean = .03 * A + .10 * run, br = (this.bp = ((this.bp ?? 0) + dt * lerp(.25, .62, max(run, this.puff ?? 0))) % 1, this.inh = this.bp < .42 ? ss(0, .42, this.bp) : 1 - ss(.42, .95, this.bp), .008 - this.inh * .024), hum = hump * .50, b = W.bend, c = W.crouch; const sw2 = S.twist;
      const rot = (i, x, y, z) => { const p = BN[i][1]; Q[i].setFromEuler(eu.set(x, y, z, 'YXZ')); if (p >= 0) Q[i].premultiply(Q[p]); };
      const joint = i => { const p = BN[i][1]; P[i].copy(this.off[i]).applyQuaternion(Q[p]).add(P[p]); };
      rot(0, -tu + lean * .4 + b * .45 + c * .50 + hum * .5 - sit * .10, tw * .8, pr); joint(1); rot(1, tu * .72 + lean * .3 + b * .35 + c * .22 + hum * .35 + sit * .06 - W.stretch * .10, -tw * .7 + sw2 * .4, -pr * .62); joint(2); rot(2, tu * .28 + lean * .3 + b * .30 + c * .10 + br + hum * .15 + sit * .07 - W.stretch * .16, -tw * 1.0 + sw2 * .6, -pr * .55); joint(3);
      // взгляд: сначала глаза, за ними голова, немного плечи
      const l = this.lk; let ty = 0, tp = .02 + b * .35; if (S.look) { const d = va.copy(S.look).applyMatrix4(inv).sub(P[3]); d.y -= .12; ty = atan2(d.x, d.z) - (S.twist ?? 0); tp = -atan2(d.y, hypot(d.x, d.z)); if (abs(ty) > 2.2) ty = Math.sign(l.y || ty) * 1.2; }
      l.jt -= dt; if (l.jt < 0) { l.jt = .5 + Math.random() * 1.9; l.jx = (Math.random() - .5) * .10; l.jy = (Math.random() - .5) * .06; } const hyw = cl(ty, -1.15, 1.15), hp = cl(tp, -.75, .85); l.y += (hyw * .9 - l.y) * min(1, dt * 5.5); l.p += (hp * .85 - l.p) * min(1, dt * 5.5); l.ey += (cl(ty - l.y + l.jx, -.55, .55) - l.ey) * min(1, dt * 22); l.ep += (cl(tp - l.p + l.jy, -.35, .35) - l.ep) * min(1, dt * 22);
      const down = lean + b * 1.10 + c * .82 + hum + sit * .03 - W.stretch * .10, nod = S.talk * sin(t * 5.1) * .03 + W.nod; rot(3, (l.p - down) * .45 + W.stretch * -.12, l.y * .40, 0); joint(4); rot(4, (l.p - down) * .55 + nod, l.y * .60, (S.nap ?? 0) * .46 + sin(t * .7) * .015 + l.y * -.05 + S.talk * sin(t * 2.3) * .03);
      this.jaw += ((S.talk ? max(0, sin(t * 17) * .6 + sin(t * 11.3) * .5) * .075 : 0) - this.jaw) * min(1, dt * 24); this.blink -= dt; if (this.blink < -.16) this.blink = 1.5 + Math.random() * 4; const bl = max(S.nap ?? 0, this.blink < 0 ? sin(PI * -this.blink / .16) : 0);
      rot(5, this.jaw - S.smile * .03, 0, 0); rot(6, bl * .92 + l.ep * .55 + S.smile * .07 + W.stretch * .7, 0, 0); rot(7, 0, 0, 0); rot(8, l.ep, l.ey, 0); rot(9, l.ep, l.ey, 0); for (let i = 5; i < 10; i++) joint(i);
      { const h = this.hs ??= { p: [0, 0, 0], v: [0, 0, 0], y: 0, s: 0 }, yw = yaw + l.y, dy = wrap(yw - h.y) / (dt || 1), ds = (sp - h.s) / (dt || 1), g = this.gait ? A : 0, F = [sin(cy * 2) * g * 5 - cl(ds, -6, 6) * 1.6, -cl(dy, -5, 5) * 7, sin(cy + .4) * g * 6]; h.y = yw; h.s = sp; const d = min(dt, .04); for (let i = 0; i < 3; i++) { h.v[i] += (F[i] - h.p[i] * 95 - h.v[i] * 7) * d; h.p[i] = cl(h.p[i] + h.v[i] * d, -.22, .22); } Q[HB].setFromEuler(eu.set(h.p[0] * .35, h.p[1] * .35, h.p[2] * .35, 'YXZ')); /* волосы свисают вниз, как бы ни наклонилась голова */ }
      // ноги
      for (let i = 0; i < 2; i++) { const o = 10 + i * 9, s = i ? -1 : 1; joint(o + 5); const fr = this.fr ??= V(); fr.set(sin(this.f[i].yaw - yaw) * .5 + s * (.05 + .30 * W.crouch - .16 * sit), .12 + 1.1 * sit, 1).normalize(); this.bendS = 1; const e = this.ik(P[o + 5], an[i], fr, T1, T2, Q[o + 5], Q[o + 6], P[o + 6]); P[o + 7].copy(e); Q[o + 7].copy(fq[i]); Q[o + 8].copy(fq[i]); const f = this.f[i]; if (f.th > 0) Q[o + 8].multiply(qa.setFromAxisAngle(X1, -f.th * (f.up ? .5 : 1))); }
      // руки
      for (let i = 0; i < 2; i++) { const o = 10 + i * 9, s = i ? -1 : 1, a = S.arms[i], K = this.arm[i], key = a?.key ?? 'swing'; joint(o); if (key !== K.key) { K.key = key; K.t = this.snap ? 1 : 0; K.d = a?.fade ?? .45; K.from.forEach((q, j) => q.copy(this.b[o + j].quaternion)); }
        let curl = .28, curl2 = .35; if (a) { this.bendS = -1; const e = this.ik(P[o], a.p, a.front ?? va.set(-s * .25, .55, .8).clone().normalize(), L1, L2, Q[o], Q[o + 1], P[o + 1]); P[o + 2].copy(e); Q[o + 2].copy(a.q ?? Q[o + 1]); curl = a.curl ?? .3; curl2 = a.curl2 ?? curl; }
        else { const ph = cy + (i ? PI : 0) + PI * .62, am = this.gait ? lerp(.42, .58, run) * A : 0, sg = this.gait ? -cos(ph) * am - .04 : -.03 + sin(t * 1.1 + i) * .008, bend = lerp(.24, 1.30, run) + (this.gait ? max(0, -sg) * .55 : 0) + sit * 1.25;
          Q[o].copy(Q[2]).multiply(qa.setFromEuler(eu.set(sg - sit * .25 - down * .9, 0, s * (.215 + .02 * run - .05 * sit + (this.gait ? .035 * A : 0) + (this.day && !i ? .07 * (1 - sit) : 0)), 'ZXY'))); Q[o + 1].copy(Q[o]).multiply(qa.setFromEuler(eu.set(-bend, s * -.25, 0))); Q[o + 2].copy(Q[o + 1]).multiply(qa.setFromEuler(eu.set(-.05, 0, s * -.06))); if (run > .3) curl = curl2 = 1; if (this.key.visible && i) { curl = 1.25; curl2 = 1.35; } }
        for (let j = 3; j < 5; j++) Q[o + j].copy(Q[o + j - 1]).multiply(qa.setFromAxisAngle(Z1, -s * (j === 3 ? curl : curl2))); }
      // в кости: повороты относительно родителя
      for (let i = 0; i < BN.length; i++) { const p = BN[i][1], q = this.b[i].quaternion; p < 0 ? q.copy(Q[i]) : q.copy(qb.copy(Q[p]).invert().multiply(Q[i])); }
      for (let i = 0; i < 2; i++) { const K = this.arm[i]; if (K.t < 1) { K.t = min(1, K.t + dt / K.d); const e = ss(0, 1, K.t); for (let j = 0; j < 5; j++) { const q = this.b[10 + i * 9 + j].quaternion; q.copy(qa.copy(K.from[j]).slerp(q, e)); } } }
      this.b[0].position.copy(P[0]); this.b[7].position.y = this.off[7].y + S.smile * .0015 + W.stretch * -.001 + (S.talk ? max(0, sin(t * 1.9)) * .002 : 0);
    }
  }
  const o = new THREE.SkinnedMesh(sets[0][1], own.in), b = new THREE.Bone(); o.add(b); o.bind(new THREE.Skeleton(BN.map(() => b))); const q = o.clone(); q.material = own.out; const g = new THREE.Group(); g.add(o, q); await ctx.precompile?.(g); // шейдеры заранее, иначе игра запнётся при её появлении
  return Natasha; }
