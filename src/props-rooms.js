// Мебель и предметы: комнаты Дениса и Владоса, прихожая, коридорчик, санузел, кладовка.
// Внутри файла y отсчитывается от пола квартиры, вся группа поднята на YF.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { YF, LAMPS, ceilH } from './plan.js';
import { metal, indoor, asCloth, Batch, bakeShader, fit, once } from './materials.js';

const { sin, cos, PI, min, max, abs, sign, pow, sqrt } = Math, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
let sd = 41; const R = (a = 0, b = 1) => { sd = (sd * 48271) % 2147483647; return a + (b - a) * sd / 2147483647; };
const pick = a => a[Math.floor(R() * a.length)];
// складки ткани: сумма искривлённых синусов, примерно -1..1
const fold = (x, y, s = 0) => .5 * sin(x * 9 + 2.1 * sin(y * 4 + s) + s) + .3 * sin(y * 13 + 1.7 * sin(x * 7 - s)) + .2 * sin((x + y) * 23 + s * 3);

// ---------- построитель ----------
let cur = new THREE.Matrix4();
const V = a => new THREE.Vector3(...a), I = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const mat4 = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
function at(x, y, z, ry, f, rx = 0, rz = 0) { const o = cur; cur = o.clone().multiply(mat4(x, y, z, ry, rx, rz)); f(); cur = o; }
const tc = new THREE.Color(), va = new THREE.Vector3(), nm = new THREE.Matrix3();
// цвета деревянных деталей: такие детали уходят в отдельную склейку с текстурой волокон
const WOOD = new Set(['#573a2a', '#6b4834', '#463023', '#5a3322', '#6b4029', '#5f3725', '#5b3524', '#70452e', '#4c2c1c', '#4a2a18', '#a8692c', '#b87a38', '#b57236', '#8d6238', '#7d5430', '#a07a4c', '#8a6438', '#4b2a18', '#5a2a1a', '#b88d55', '#a8703a', '#d9be8e']); let woodBatch = null;
function put(b, g, m, c, L) { // c: цвет или функция (u, v, номер) -> цвет; L: размеры [вдоль u, вдоль v] в метрах
  if (woodBatch && WOOD.has(c)) b = woodBatch;
  const k = b.c.length, F = typeof c === 'function', k0 = k / 3; b.geo(g, cur.clone().multiply(m), F ? '#fff' : c);
  const uv = g.attributes.uv; if (F) for (let i = 0, j = k; j < b.c.length; i++, j += 3) { tc.set(c(uv.getX(i), uv.getY(i), i)); b.c[j] = tc.r; b.c[j + 1] = tc.g; b.c[j + 2] = tc.b; }
  for (let j = k; j < b.c.length; j++) b.c[j] = b.c[j] * .97 + .02; // чёрная ткань не проваливается в ноль
  const P = g.attributes.position, N = g.attributes.normal, ox = R(), oy = R();
  if (L) for (let i = 0; i < P.count; i++) { b.t[(k0 + i) * 2] = ox + uv.getY(i) * L[1]; b.t[(k0 + i) * 2 + 1] = oy + uv.getX(i) * L[0]; }
  else { nm.getNormalMatrix(m); let S3 = null; g.computeBoundingBox(); S3 = g.boundingBox.clone().applyMatrix4(m).getSize(new THREE.Vector3()).toArray(); const ax = S3.indexOf(max(...S3));
    for (let i = 0; i < P.count; i++) { const n = va.fromBufferAttribute(N, i).applyMatrix3(nm).toArray().map(abs), f = n.indexOf(max(...n)), q = [0, 1, 2].filter(a => a !== f); if (q[1] === ax) q.reverse(); const p3 = va.fromBufferAttribute(P, i).applyMatrix4(m).toArray(); b.t[(k0 + i) * 2] = ox + p3[q[0]]; b.t[(k0 + i) * 2 + 1] = oy + p3[q[1]]; } }
}
const UNIT = new THREE.BoxGeometry(1, 1, 1);
function box(b, x0, y0, z0, x1, y1, z1, c, r = 0, s = 1) {
  const m = new THREE.Matrix4().setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), w = x1 - x0, h = y1 - y0, d = z1 - z0;
  if (r) put(b, new RoundedBoxGeometry(w, h, d, s, min(r, w / 2.01, h / 2.01, d / 2.01)), m, c);
  else put(b, UNIT, m.scale(V([w, h, d])), c);
}
const cyl = (b, x, y0, y1, z, r0, r1, c, seg = 14) => put(b, new THREE.CylinderGeometry(r1, r0, y1 - y0, seg), mat4(x, (y0 + y1) / 2, z), c);
function rod(b, p, q, r, c, seg = 7, r2 = r) {
  const a = V(p), d = V(q).sub(a), L = d.length();
  const m = new THREE.Matrix4().compose(a.addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V([1, 1, 1]));
  put(b, new THREE.CylinderGeometry(r2, r, L, seg), m, c, [TAU * r, L]);
}
const tube = (b, pts, r, c, n = 16, seg = 6, closed = false) => put(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V), closed), n, r, seg, closed), I, c);
const ball = (b, x, y, z, rx, ry, rz, c, ws = 14, hs = 10) => put(b, new THREE.SphereGeometry(1, ws, hs), mat4(x, y, z).scale(V([rx, ry, rz])), c);
function surf(b, f, nu, nv, c, loop = false) { // f(u,v) -> [x,y,z]
  const p = [], uv = [], ix = [], W = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; ix.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals();
  if (loop) { const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * W, e = a + nu, n = new THREE.Vector3(N.getX(a) + N.getX(e), N.getY(a) + N.getY(e), N.getZ(a) + N.getZ(e)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(e, n.x, n.y, n.z); } }
  const len = (n, f2) => { let d = 0; for (let i = 0; i < n; i++) { const a = f2(i) * 3, e = f2(i + 1) * 3; d += Math.hypot(p[a] - p[e], p[a + 1] - p[e + 1], p[a + 2] - p[e + 2]); } return d; }, mj = nv >> 1, mi = nu >> 2;
  put(b, g, I, c, [len(nu, i => mj * W + i), len(nv, i => i * W + mi)]);
}
const se = (t, e) => { const c = cos(t), s = sin(t); return [sign(c) * pow(abs(c), 2 / e), sign(s) * pow(abs(s), 2 / e)]; };
// лофт по суперэллипсам: кольцо [y, cx, cz, rx, rz, e]; одинаковые соседние y дают плоский торец
function loft(b, rings, c, seg = 24) {
  const n = rings.length - 1;
  surf(b, (u, v) => { const r = rings[Math.round(v * n)], [a, d] = se(u * TAU, r[5] || 2); return [r[1] + a * r[3], r[0], r[2] + d * r[4]]; }, seg, n, c, true);
}
const pot = (b, x, y, z, r, h, c) => { loft(b, [[y, x, z, 0, 0], [y, x, z, r * .72, r * .72], [y + h, x, z, r, r], [y + h, x, z, r * .88, r * .88], [y + h * .85, x, z, r * .85, r * .85]], c, 16); cyl(b, x, y + h * .8, y + h * .86, z, r * .85, r * .85, '#3a2a1c', 12); };
// мягкий ком ткани (куртка, шапка, рюкзак): купол на сетке без полюсов, с заломами
function blob(b, x, y, z, rx, ry, rz, c, o = {}) {
  const { amp = .1, f = 1, s = R(0, 9), ry0 = 0, ws = 15 } = o;
  at(x, y - ry * .85, z, ry0, () => surf(b, (u, v) => {
    const a = u * 2 - 1, d = v * 2 - 1, X = a * sqrt(1 - d * d / 2), Z = d * sqrt(1 - a * a / 2), q = min(1, X * X + Z * Z);
    const n = fold(X * f * .55, Z * f * .55, s), k = 1 + amp * .8 * n, h = pow(1 - q, .42) * (1 + amp * (1.1 * n + 1.3 * (.5 - abs(fold(Z * f * .5 + 2, X * f * .4, s * 2)))));
    return [X * rx * k, h * ry * 1.75, Z * rz * k];
  }, ws, ws, c), o.rx, o.rz);
}
// покрывало: ложится на прямоугольник и свешивается; hang = [x-, x+, z-, z+]
function drape(b, x0, x1, z0, z1, top, hang, c, o = {}) {
  const { nu = 48, nv = 48, wr = .012, s = 1, r = .05, crown = .02 } = o, W = x1 - x0, D = z1 - z0;
  const e = (t, L) => { const d = t < 0 ? -t : t > L ? t - L : 0, a = min(d / r, PI / 2), out = r * sin(a), dr = r * (1 - cos(a)) + max(0, d - r * PI / 2); return [t < 0 ? -out : t > L ? L + out : t, dr]; };
  surf(b, (u, v) => {
    const su = lerp(-hang[0], W + hang[1], u), sv = lerp(-hang[2], D + hang[3], v), [px, dx] = e(su, W), [pz, dz] = e(sv, D), dr = max(dx, dz);
    const w = fold(su * 1.3, sv * 1.3, s) + 1.1 * pow(1 - min(1, abs(fold(su * .8 + 3, sv * .55 + su * .4, s + 2)) * 1.6), 3), k = smooth(.02, .2, dr) * .022;
    const cx = clamp(px / W), cz = clamp(pz / D);
    return [x0 + px + (dx > .02 ? sign(px - W / 2) * k * (1 + sin(sv * 26 + s)) : 0), top - dr + wr * w * (dr > .03 ? .3 : 1) + crown * sin(cx * PI) * sin(cz * PI), z0 + pz + (dz > .02 ? sign(pz - D / 2) * k * (1 + sin(su * 24 + s)) : 0)];
  }, nu, nv, c);
  return (x, z) => { const a = x - x0, d = z - z0; return top + wr * (fold(a * 1.3, d * 1.3, s) + 1.1 * pow(1 - min(1, abs(fold(a * .8 + 3, d * .55 + a * .4, s + 2)) * 1.6), 3)) + crown * sin(clamp(a / W) * PI) * sin(clamp(d / D) * PI); }; // высота ткани в точке
}
const pillow = (b, x, y, z, w, h, d, c, ry = 0, rx = 0) => at(x, y, z, ry, () => surf(b, (u, v) => {
  const [a, q] = se(u * TAU, 4.5), ph = v * PI, s = pow(sin(ph), .55), n = fold(a * s, q * s, x * 7) * .012;
  return [a * s * w / 2, cos(ph) * h / 2 * (1 - .55 * pow(max(abs(a * s), abs(q * s)), 3)) + n, q * s * d / 2];
}, 28, 14, c, true), rx);
// одежда на плечиках: крючок в (0,0,0), ширина по x, толщина по z
// zip: цвет молнии, puff: число стёганых валиков, hood: капюшон, hook: висит за ворот на крючке, складки глубже
function garment(b, hb, o = {}) {
  const { w = .2, len = .68, th = .036, c: c0 = '#2a2c31', nu = 14, nv = 7, sl = .5, sr = .8, hanger = '#1c1c1c', zip, puff = 0, hood = 0, hook = 0 } = o, s = R(0, 9);
  const dim = '#' + tc.set(typeof c0 === 'function' ? c0(.13, .1) : c0).multiplyScalar(.62).getHexString(), c = puff ? (u, v) => abs(sin(min(1, v / .94) * PI * puff)) < .3 ? dim : c0 : c0;
  if (hanger) { tube(hb, [[0, .035, 0], [.022, .022, 0], [.012, -.01, 0], [0, -.05, 0]], .0022, '#bbb', 7, 4); for (const q of [-1, 1]) rod(hb, [0, -.05, 0], [q * w * .9, -.105, 0], .006, hanger, 5); }
  const body = (u, v) => {
    const [a, d] = se(u * TAU, 2.4), k = min(1, v / .94), g = smooth(.08, .7, k), hw = k < .15 ? lerp(.055, w, pow(k / .15, .6)) : w * (1 + .1 * k);
    const f = .6 * sin(a * (hook ? 6 : 8) + s + 1.4 * sin(k * 3 + s)) + .4 * sin(a * 15 + s * 2 - k * 3), q = v > .95 ? .82 : 1;
    return [a * hw * q * (1 + .035 * sin(k * 8 + s)), -.055 - k * len + (v > .95 ? .02 : 0) + .016 * sin(a * 5 + s) * k, d * q * (th * (.65 + .5 * g) + (puff ? .02 * abs(sin(k * PI * puff)) - .006 : 0)) + f * g * th * (hook ? .24 : .3)];
  };
  surf(b, body, nu, nv, c, true);
  if (zip) tube(hb, [.08, .2, .35, .5, .65, .8, .93].map(v => { const p = body(.25, v); p[2] += .003; return p; }), .0028, zip, 12, 3);
  const k0 = typeof c === 'function' ? c(.13, .1) : c;
  tube(b, [[-.055, -.06, 0], [-.03, -.052, -.03], [.03, -.052, -.03], [.055, -.06, 0], [.02, -.088, th * .8], [-.02, -.088, th * .8]], hook ? .017 : .011, k0, hook ? 12 : 7, 4, true);
  if (hood) ball(b, 0, -.13, -th * .8, .1, .1, .045, k0, 12, 8);
  if (sl) for (const q of [-1, 1]) surf(b, (u, v) => {
    const e = v > .97, k = min(1, v / .94), t = u * TAU, r = sr * lerp(.06, .043, k) * lerp(.5, 1, smooth(0, .16, k)) * (1 + .1 * sin(k * 23 + s) * smooth(.1, .5, k) + .07 * sin(t * 3 + k * 8 + s) + (puff ? .16 * abs(sin(k * PI * puff * .8)) : 0)) * (e ? .6 : 1);
    return [q * (w * .9 + .03 * sin(min(1, k * 1.5) * PI / 2) - .02 * smooth(.6, 1, k)) + cos(t) * r * .85, -.095 - k * sl + (e ? .012 : 0), sin(t) * r + (hook ? .05 : .025) * smooth(.35, 1, k) + .006 * sin(k * 17 + s)];
  }, 7, hook ? 12 : 7, c, true);
}
const plaid = (a, d, l) => (u, v) => { const p = Math.round(u * 26) % 4 === 0, q = Math.round(v * 14) % 3 === 0; return p && q ? d : p || q ? a : l; };
// обувь: носок смотрит в +z, длина L
function shoe(b, x, z, ry, c, sole = '#e9e6de', o = {}) {
  const L = o.L || .29, H = o.h || .088, Z = t => (t - .5) * L, y0 = o.boot || H;
  const wd = t => L * lerp(.125, .172, smooth(.15, .7, t)) * (t < .14 ? sqrt(1 - pow((.14 - t) / .14, 2) * .95) : t > .7 ? sqrt(1 - pow((t - .7) / .3, 2) * .96) : 1), hd = t => lerp(H, .048, smooth(.3, .7, t)) * (t > .86 ? lerp(1, .74, (t - .86) / .14) : 1);
  const up = (x, t) => .02 + pow(max(0, 1 - pow(x / wd(t), 2)), .36) * (hd(t) - .02);
  at(x, 0, z, ry, () => {
    surf(b, (u, v) => { const t = .5 - .5 * cos(u * TAU), [y, k] = [[0, 0], [0, .97], [.024, 1.05], [.024, .85]][Math.round(v * 3)]; return [sign(sin(u * TAU) || 1) * wd(t) * k * (t < .001 || t > .999 ? 0 : 1), y, Z(t) * (k ? lerp(1, k, .5) : 1)]; }, 24, 3, sole);
    surf(b, (u, v) => { const t = lerp(.015, .985, v), a = u * PI; return v > .99 ? [0, .022, Z(1)] : [cos(a) * wd(t), .02 + pow(sin(a), .72) * (hd(t) - .02), Z(t)]; }, 10, 13, c);
    const zc = Z(.23), rx = L * .098, rz = L * .17, ck = typeof c === 'function' ? c(.5, .1) : c;
    if (o.boot) loft(b, [[.05, 0, zc, rx * 1.3, rz * 1.2, 2.3], [.12, 0, zc, rx * 1.42, rz * 1.16, 2.3], [y0 - .02, .004, zc - .004, rx * 1.6, rz * 1.24, 2.3], [y0, .004, zc - .004, rx * 1.72, rz * 1.32, 2.3], [y0, .004, zc - .004, rx * 1.45, rz * 1.1, 2.2], [y0 - .05, 0, zc, rx * .9, rz * .8, 2.2], [y0 - .05, 0, zc, 0, 0]], (u, v) => v > .7 ? '#121113' : ck, 14);
    else { ball(b, 0, H - .003, zc, rx, .006, rz, '#1d1b1c', 12, 5); tube(b, [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * TAU / 8; return [cos(a) * rx, H + .002 + .008 * max(0, -sin(a)), zc + sin(a) * rz]; }), .0065, ck, 16, 5, true); }
    if (o.lace) for (let i = 0; i < 4; i++) { const t = .46 + i * .065; rod(b, [-.019, up(.019, t) + .002, Z(t)], [.019, up(.019, t) + .002, Z(t + .02)], .0028, o.lace, 4); }
    if (o.holes) for (let i = 0; i < 9; i++) { const t = .6 + (i / 3 | 0) * .1, q = (i % 3 - 1) * (.024 - (i / 3 | 0) * .003); ball(b, q, up(q, t), Z(t), .005, .003, .005, '#6d6a66', 6, 4); }
  });
}
// кепка: козырёк смотрит в +z
const cap = (b, x, y, z, ry, c, c2) => at(x, y, z, ry, () => {
  surf(b, (u, v) => { const t = u * TAU, q = v * PI / 2; return [cos(t) * cos(q) * .088, pow(sin(q), .8) * .088 * (1 + .06 * sin(t * 2 + 1)), sin(t) * cos(q) * .1]; }, 20, 7, (u, v) => v > .9 ? c2 : c, true);
  surf(b, (u, v) => { const t = lerp(-1.15, 1.15, u), k = .096 + .085 * v * cos(t * .95); return [sin(t) * lerp(.088, .1, v), .014 + .006 * cos(t * 2) - .012 * v, cos(t) * k + .004]; }, 12, 4, c2);
}, -.05);
function slipper(b, x, z, ry, c, inner, fur = 0) {
  at(x, 0, z, ry, () => {
    loft(b, [[0, 0, 0, .046, .135, 2.5], [.022, 0, 0, .05, .14, 2.5], [.024, 0, 0, .042, .13, 2.5], [.02, 0, 0, 0, 0, 2.5]], (u, v) => v > .6 ? inner : c, 16);
    surf(b, (u, v) => { const t = u * PI, z0 = lerp(-.005, .136, v), k = v > .7 ? sqrt(max(0, 1 - pow((v - .7) / .3, 2))) : 1; return [cos(t) * (.052 + R(0, fur)) * lerp(.35, 1, k), .015 + sin(t) * (.055 + R(0, fur)) * lerp(.3, 1, k), z0 + R(-fur, fur)]; }, fur ? 20 : 12, fur ? 12 : 6, c);
    if (fur) for (let i = 0; i < 170; i++) { const t = R(.05, .95) * PI, zz = R(0, .12), k = zz > .09 ? sqrt(max(0, 1 - pow((zz - .09) / .04, 2))) : 1, x = cos(t) * .056 * lerp(.4, 1, k), y = .015 + sin(t) * .06 * lerp(.35, 1, k), l = R(.018, .032), a = R(-.6, .6); surf(b, (u, v) => [x + (u - .5) * .005 * (1 - v) + v * l * (cos(t) * .8 + a * .4), y + v * l * (sin(t) * .7 - .25), zz + v * l * a], 1, 1, i % 3 ? c : '#d3a9a8'); }
  });
}
function curtain(b, x0, x1, y0, y1, z, c, o = {}) { // tie: насколько низ сдвинут к краю
  const { p = 7, amp = .035, tie = 0, s = 1 } = o;
  surf(b, (u, v) => [lerp(x0, x1, u) + tie * smooth(0, 1, v) * (tie > 0 ? 1 - u : u) , lerp(y1, y0, v) + (v === 0 ? -.012 * (1 + cos(u * p * TAU)) : 0), z + amp * (.6 + .5 * v) * sin(u * p * TAU + .5 * sin(v * 3 + s)) + .01 * sin(u * 31 + v * 5)], p * 8, 6, c);
}

// ---------- картинки ----------
const SPINES = [['#7b2d26', '#ecd9a4', 'РАССКАЗЫ'], ['#2e4a3e', '#e5dfc6', 'Травы'], ['#d8cba8', '#4a3526', 'ГОРОД'], ['#33415c', '#e8e4d6', 'Море'], ['#b98a3e', '#2a1d10', 'АТЛАС'], ['#e6e0d2', '#9a2f28', 'Письма'], ['#4a3526', '#d9b45e', 'СКАЗКИ'], ['#1f2226', '#f0c23a', 'Код'], ['#8aa0a8', '#1c2a30', 'ФИЗИКА'], ['#c4553a', '#fff1dc', 'Кухня'], ['#efece4', '#22252a', 'ШРИФТ'], ['#5b4a72', '#ece3f2', 'Стихи']];
function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'); g.scale(2, 2);
  // карта на стене: придуманная местность с дорогами
  g.save(); g.beginPath(); g.rect(512, 0, 512, 512); g.clip(); g.fillStyle = '#cfd0a6'; g.fillRect(512, 0, 512, 512);
  for (let i = 0; i < 60; i++) { g.fillStyle = pick(['#b7c795', '#c6cf9f', '#dcd5a9', '#a9bf8d', '#d8cfa0', '#bcd0b4']) + '99'; g.beginPath(); g.ellipse(512 + R(0, 512), R(0, 512), R(14, 60), R(10, 38), R(0, 3), 0, 7); g.fill(); }
  const road = (n, col, w, sp) => { g.strokeStyle = col; g.lineWidth = w; for (let i = 0; i < n; i++) { let x = R(512, 1024), y = R(0, 512), a = R(0, 7); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { a += R(-.5, .5); g.lineTo(x += cos(a) * sp, y += sin(a) * sp); } g.stroke(); } };
  g.lineJoin = 'round'; g.strokeStyle = '#7fb0bd'; g.lineWidth = 12; g.beginPath(); g.moveTo(800, 0); g.bezierCurveTo(700, 130, 860, 250, 790, 330); g.bezierCurveTo(740, 400, 850, 450, 830, 512); g.stroke(); road(9, '#8db9c4', 2, 22); road(90, '#a59b80', .8, 14); road(34, '#e9dfae', 2.4, 26);
  const hub = [742, 236]; for (let i = 0; i < 11; i++) { const a = i * .571 + .2; g.beginPath(); g.moveTo(...hub); g.bezierCurveTo(hub[0] + cos(a) * 90, hub[1] + sin(a) * 90, hub[0] + cos(a + .25) * 190, hub[1] + sin(a + .25) * 190, hub[0] + cos(a + .1) * 400, hub[1] + sin(a + .1) * 400); for (const [k, w] of [['#8d4a34', 4.4], ['#e08a4a', 2.6]]) { g.strokeStyle = k; g.lineWidth = w; g.stroke(); } } g.strokeStyle = '#c4553a'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(...hub, 44, 38, .2, 0, 7); g.stroke(); g.fillStyle = '#c9a48e'; g.beginPath(); g.ellipse(...hub, 26, 22, .4, 0, 7); g.fill();
  for (let i = 0; i < 70; i++) { const x = R(520, 1000), y = R(16, 500); g.fillStyle = '#b9745a'; g.beginPath(); g.arc(x, y, R(1.2, 3), 0, 7); g.fill(); g.fillStyle = '#4b4a42'; g.fillRect(x + 4, y - 1, R(8, 22), 1.6); } g.strokeStyle = '#8b8a6a44'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { g.strokeRect(512, i * 85, 512, .1); g.strokeRect(512 + i * 85, 0, .1, 512); } g.fillStyle = '#4f8fa8'; g.fillRect(512, 0, 512, 7); g.fillStyle = '#efead2'; g.fillRect(520, 440, 92, 62); g.restore();
  let q = g.createLinearGradient(0, 0, 512, 512); q.addColorStop(0, '#c9d3d2'); q.addColorStop(.45, '#aebbbb'); q.addColorStop(.5, '#dbe3e1'); q.addColorStop(.62, '#b7c3c2'); q.addColorStop(1, '#939f9f'); g.fillStyle = q; g.fillRect(0, 0, 512, 512);
  g.fillStyle = 'rgba(255,255,255,.16)'; for (const [x, w] of [[60, 50], [150, 14], [330, 80]]) { g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 170, 0); g.lineTo(x + 170 + w, 0); g.lineTo(x + w, 512); g.fill(); }
  // электросчётчик
  g.fillStyle = '#eef0f0'; g.fillRect(0, 512, 256, 384); g.fillStyle = '#7f868a'; g.fillRect(50, 560, 156, 100); g.fillStyle = '#cfd4d4'; g.fillRect(70, 580, 116, 60); g.fillStyle = '#39413b'; g.fillRect(88, 590, 80, 20);
  g.fillStyle = '#f2c414'; g.strokeStyle = '#222'; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 690); g.lineTo(168, 760); g.lineTo(88, 760); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#222'; g.beginPath(); g.moveTo(133, 706); g.lineTo(116, 734); g.lineTo(127, 734); g.lineTo(121, 754); g.lineTo(141, 726); g.lineTo(130, 726); g.fill();
  // холст на мольберте и заглушка в рамке
  g.fillStyle = '#e9e2d0'; g.fillRect(256, 512, 384, 512); for (const [cl, x, y, a, b, r] of [['#c4472f', 380, 620, 70, 70, 0], ['#d9a736', 520, 760, 90, 40, .6], ['#2f6b78', 400, 860, 110, 50, -.4], ['#33415c', 540, 640, 30, 90, .3], ['#7fa08a', 340, 760, 40, 80, .2]]) { g.fillStyle = cl; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); }
  g.strokeStyle = '#1f1f24'; g.lineWidth = 5; g.beginPath(); g.moveTo(300, 960); g.bezierCurveTo(360, 700, 520, 940, 600, 560); g.stroke();
  // снимок в рамке: придуманный пейзаж; ниже корешки книг
  g.save(); g.beginPath(); g.rect(640, 512, 384, 384); g.clip(); q = g.createLinearGradient(0, 512, 0, 800); q.addColorStop(0, '#8fb3c4'); q.addColorStop(1, '#f1d9b0'); g.fillStyle = q; g.fillRect(640, 512, 384, 384); g.fillStyle = '#fbf0cf'; g.beginPath(); g.arc(900, 660, 26, 0, 7); g.fill();
  [['#8fa3a0', 700, 40, .011], ['#64807a', 745, 30, .017], ['#3f5d4c', 800, 22, .026]].forEach(([k, y, a, f], i) => { g.fillStyle = k; g.beginPath(); g.moveTo(640, 896); for (let x = 640; x <= 1024; x += 6) g.lineTo(x, y + a * sin(x * f + i * 2) + a * .4 * sin(x * f * 2.7)); g.lineTo(1024, 896); g.fill(); }); g.restore();
  SPINES.forEach(([k, ink, name], i) => { const x = 640 + i * 32; g.fillStyle = k; g.fillRect(x, 896, 32, 128); g.fillStyle = ink; g.fillRect(x, 906, 32, 2); g.fillRect(x, 1012, 32, 2); g.save(); g.translate(x + 16, 959); g.rotate(-PI / 2); g.font = `${i % 3 ? '600' : 'italic'} 15px ${i % 2 ? 'Georgia, serif' : 'system-ui, sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 0, 1, 96); g.restore(); });
  const t = once(new THREE.CanvasTexture(fit(c))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const PIC = { mirror: [0, 0, 512, 512], map: [512, 0, 512, 512], meter: [0, 512, 256, 384], art: [256, 512, 384, 512], photo: [640, 512, 384, 384] };
function decal(b, w, h, r, S = 1024) { // лицом в +z, центр в начале координат
  const k = [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]].map(p => V(p).applyMatrix4(cur).toArray()), n = V([0, 0, 1]).transformDirection(cur).toArray();
  b.quad(...k, n); const [x, y, a, d] = r; b.t.splice(-8, 8, x / S, 1 - (y + d) / S, (x + a) / S, 1 - (y + d) / S, (x + a) / S, 1 - y / S, x / S, 1 - y / S);
}
// экраны: один холст 2048, координаты в пикселях; целая часть u: 0 картинка, 2 системный блок, 3 светодиод
const SCR = { nuke: [0, 0, 2048, 860], comfy: [0, 860, 1024, 586], gallery: [1024, 860, 1024, 586], laptop: [0, 1446, 960, 600] };
function screens() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'), rc = (k, x, y, w, h, r = 0) => { g.fillStyle = k; g.beginPath(); r ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
  const txt = (t, x, y, k = '#ddd', z = 13, al = 'left') => { g.fillStyle = k; g.font = `500 ${z}px system-ui, sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const bars = (x, y, w, n, k = '#8a8a8a', st = 14) => { for (let i = 0; i < n; i++) { let q = x; while (q < x + w * (.55 + .4 * ((i * 7) % 5) / 5)) { const l = 8 + (i * 13 + q * 3) % 26; rc(k, q, y + i * st, l, 4, 2); q += l + 6; } } };
  const zone = (r, f) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); g.translate(r[0], r[1]); f(r[2], r[3]); g.restore(); };
  // придуманный кадр: планета над горами
  const shot = (x, y, w, h, i = 0) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const P = [['#101a3a', '#d9653b', '#ffd9a0'], ['#0c2b33', '#3fa39a', '#eafff2'], ['#2a1240', '#c0467f', '#ffc7d8'], ['#1b2233', '#6f86b8', '#f2f4ff']][i % 4], q = g.createLinearGradient(0, y, 0, y + h * .8); q.addColorStop(0, P[0]); q.addColorStop(.75, P[1]); q.addColorStop(1, P[2]); g.fillStyle = q; g.fillRect(x, y, w, h);
    const px = x + w * (.3 + .13 * (i % 4)), py = y + h * .38, pr = h * (.2 + .03 * (i % 3)), o = g.createRadialGradient(px - pr * .4, py - pr * .4, pr * .1, px, py, pr); o.addColorStop(0, P[2]); o.addColorStop(1, P[1]); g.fillStyle = o; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill(); g.strokeStyle = P[2]; g.lineWidth = h * .012; g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * .35, -.3, 0, 7); g.stroke();
    ['55', '99', 'ff'].forEach((a, k) => { g.fillStyle = P[0] + a; g.beginPath(); g.moveTo(x, y + h); for (let t = 0; t <= 40; t++) g.lineTo(x + w * t / 40, y + h * (.66 + k * .11 - .09 * abs(sin(t * (.33 + .1 * k) + i * 2 + k)) - .03 * sin(t * 1.7 + k + i))); g.lineTo(x + w, y + h); g.fill(); }); g.restore(); };
  // Nuke: сверху просмотрщик, снизу граф, справа свойства
  zone(SCR.nuke, (W, H) => { rc('#2b2b2b', 0, 0, W, H); rc('#383838', 0, 0, W, 26); bars(16, 11, 420, 1, '#b5b5b5'); rc('#323232', 0, 26, 44, H); for (let i = 0; i < 14; i++) rc(['#6d8fb5', '#b59a5a', '#7da36c', '#a86f6f', '#9a86b8'][i % 5], 11, 42 + i * 34, 22, 20, 4);
    rc('#111', 52, 52, 1328, 372); shot(330, 66, 772, 326, 0); g.strokeStyle = '#8a8a8a'; g.lineWidth = 1.5; g.strokeRect(330, 66, 772, 326); txt('2048 x 858', 1108, 384, '#9a9a9a', 12); rc('#3a3a3a', 52, 30, 1328, 22); bars(66, 39, 330, 1, '#c0c0c0');
    rc('#363636', 52, 396, 1328, 34); for (let i = 0; i <= 60; i++) rc('#8d8d8d', 70 + i * 21.4, 402, 1.5, i % 5 ? 7 : 14); rc('#c98a2c', 70, 422, 700, 4);
    rc('#262626', 52, 438, 1328, H); rc('#3b4a52', 90, 470, 330, 232, 4); txt('BG', 102, 488, '#cfe0e8', 18); rc('#4b3f52', 450, 462, 370, 262, 4); txt('PLANET', 462, 480, '#e4d6ec', 18); rc('#3f4a38', 1010, 470, 250, 214, 4); txt('FX', 1022, 488, '#dcebd0', 18);
    const N = {}, node = (id, t, x, y, k, w = 92, th = -1) => { N[id] = [x, y, w, th >= 0 ? 74 : 24]; }, D = [];
    const add = (...a) => { node(...a); D.push(a); }; add('r1', 'Read1', 200, 520, '#8f8f86', 92, 3); add('g1', 'Grade1', 200, 624, '#7aa9ff'.replace('7aa9ff', '6f97c9')); add('b1', 'Blur1', 200, 670, '#c98545');
    add('r2', 'Read2', 560, 512, '#8f8f86', 92, 0); add('k1', 'Keyer1', 560, 612, '#5fae5a'); add('c1', 'ColorCorrect1', 560, 652, '#6f97c9', 116); add('t1', 'Transform1', 560, 692, '#9a7fc4', 104); add('ro', 'Roto1', 730, 612, '#4f9a6a'); add('m1', 'Merge1', 560, 748, '#4d6fd0');
    add('r3', 'Read3', 1130, 520, '#8f8f86', 92, 2); add('d1', 'Defocus1', 1130, 620, '#c98545', 100); add('gl', 'Glow1', 1130, 660, '#c98545'); add('m2', 'Merge2', 880, 776, '#4d6fd0'); add('gr', 'Grain1', 880, 816, '#a9a05a'); add('w', 'Write1', 1050, 816, '#d9c23a'); add('v', 'Viewer1', 700, 816, '#707070');
    const wire = (a, b, side = 0) => { const p = N[a], q = N[b]; let x0 = p[0], y0 = p[1] + p[3], x1 = q[0] + side * q[2] / 2, y1 = q[1] + (side ? 12 : 0); if (abs(p[1] - q[1]) < 5) { y0 = p[1] + 12; x0 += sign(q[0] - p[0]) * p[2] / 2; } g.strokeStyle = '#d8d8d8'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x0, y0); if (side && abs(x1 - x0) > 40) g.lineTo(x0, y1); g.lineTo(x1, y1); g.stroke(); const an = side && abs(x1 - x0) > 40 ? (x1 > x0 ? 0 : PI) : Math.atan2(y1 - y0, x1 - x0); g.save(); g.translate(x1, y1); g.rotate(an); g.fillStyle = '#eee'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-10, -5); g.lineTo(-10, 5); g.fill(); g.restore(); };
    [['r1', 'g1'], ['g1', 'b1'], ['r2', 'k1'], ['k1', 'c1'], ['c1', 't1'], ['t1', 'm1'], ['b1', 'm1', -1], ['ro', 'k1', 1], ['r3', 'd1'], ['d1', 'gl'], ['m1', 'm2', -1], ['gl', 'm2', 1], ['m2', 'gr'], ['gr', 'w', -1], ['gr', 'v', 1]].forEach(a => wire(...a));
    for (const [id, t, x, y, k, w = 92, th = -1] of D) { const h = N[id][3]; rc('#111', x - w / 2 - 1.5, y - 1.5, w + 3, h + 3, 4); rc(k, x - w / 2, y, w, h, 3); if (th >= 0) shot(x - w / 2 + 5, y + 20, w - 10, 48, th); txt(t, x, y + (th >= 0 ? 10 : 12), '#101010', 14, 'center'); }
    rc('#333', 1392, 26, W, H); ['Grade1', 'Merge2', 'Glow1'].forEach((t, i) => { const y = 38 + i * 272; rc('#3f3f3f', 1404, y, 628, 258, 4); rc(['#6f97c9', '#4d6fd0', '#c98545'][i], 1404, y, 628, 26, 4); txt(t, 1418, y + 13, '#fff', 16); for (let j = 0; j < 6; j++) { const Y = y + 48 + j * 34; bars(1424, Y + 6, 90, 1, '#bdbdbd'); rc('#262626', 1540, Y, 74, 18, 2); bars(1548, Y + 7, 44, 1, '#dcdcdc'); rc('#565656', 1630, Y + 8, 370, 3); rc('#e8a23a', 1630 + 370 * (.15 + ((i * 3 + j * 5) % 8) / 10), Y, 7, 18, 2); } }); });
  // ComfyUI: граф узлов
  zone(SCR.comfy, (W, H) => { rc('#1f1f21', 0, 0, W, H); for (let x = 0; x < W; x += 20) rc(x % 100 ? '#262629' : '#303034', x, 0, 1, H); for (let y = 0; y < H; y += 20) rc(y % 100 ? '#262629' : '#303034', 0, y, W, 1);
    const K = { m: '#b39ddb', c: '#ffd500', v: '#ff6e6e', l: '#ff9cf9', o: '#ffa931', i: '#64b5f6' }, L = [['Load Checkpoint', 24, 150, 178, 96, '#353538', '', 'mcv'], ['CLIP Text Encode', 250, 60, 196, 118, '#2f4a34', 'c', 'o'], ['CLIP Text Encode', 250, 216, 196, 118, '#55302f', 'c', 'o'], ['Empty Latent', 250, 386, 196, 92, '#353538', '', 'l'], ['KSampler', 500, 120, 190, 250, '#353538', 'mool', 'l'], ['VAE Decode', 500, 436, 160, 64, '#353538', 'lv', 'i'], ['Save Image', 736, 110, 268, 330, '#353538', 'i', '']];
    const inp = (n, k) => [L[n][1], L[n][2] + 40 + k * 19], out = (n, k) => [L[n][1] + L[n][3], L[n][2] + 40 + k * 19];
    for (const [a, i, b, j, k] of [[0, 0, 4, 0, 'm'], [0, 1, 1, 0, 'c'], [0, 1, 2, 0, 'c'], [0, 2, 5, 1, 'v'], [1, 0, 4, 1, 'o'], [2, 0, 4, 2, 'o'], [3, 0, 4, 3, 'l'], [4, 0, 5, 0, 'l'], [5, 0, 6, 0, 'i']]) { const [x, y] = out(a, i), [X, Y] = inp(b, j), d = max(50, abs(X - x) * .5); for (const [w, q] of [[7, '#0009'], [4, K[k]]]) { g.strokeStyle = q; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + d, y, X - d, Y, X, Y); g.stroke(); } }
    L.forEach(([t, x, y, w, h, k, a, b], n) => { rc('#0007', x + 4, y + 5, w, h, 9); rc(k, x, y, w, h, 9); g.fillStyle = '#0004'; g.fillRect(x, y + 25, w, 2); txt(t, x + 12, y + 14, '#e6e6e6', 15); [...a].forEach((q, i) => { rc(K[q], x - 5, y + 35 + i * 19, 10, 10, 5); bars(x + 12, y + 38 + i * 19, 34, 1, '#aaa'); }); [...b].forEach((q, i) => { rc(K[q], x + w - 5, y + 35 + i * 19, 10, 10, 5); rc('#aaa', x + w - 46, y + 38 + i * 19, 34, 4, 2); });
      if (n === 1 || n === 2) { rc('#1b1b1d', x + 10, y + 56, w - 20, h - 66, 4); bars(x + 18, y + 66, w - 50, 3, '#c9c9c9'); } if (n === 4) for (let i = 0; i < 6; i++) { rc('#222225', x + 10, y + 118 + i * 21, w - 20, 17, 8); bars(x + 20, y + 125 + i * 21, 50, 1, '#8f8f8f'); rc('#ddd', x + w - 52, y + 125 + i * 21, 28, 4, 2); } if (n === 3) for (let i = 0; i < 2; i++) rc('#222225', x + 10, y + 52 + i * 19, w - 20, 15, 7); if (n === 0) rc('#222225', x + 10, y + 74, w - 60, 15, 7); if (n === 6) { shot(x + 12, y + 58, w - 24, w - 24, 0); bars(x + 12, y + h - 16, 120, 1, '#aaa'); } });
    rc('#2a2a2d', W - 130, H - 104, 116, 90, 8); rc('#2f6fe0', W - 120, H - 94, 96, 26, 6); txt('Queue', W - 72, H - 81, '#fff', 15, 'center'); bars(W - 118, H - 56, 80, 3, '#999'); });
  // второй монитор: результаты
  zone(SCR.gallery, (W, H) => { rc('#18181a', 0, 0, W, H); rc('#242427', 0, 0, W, 34); bars(16, 15, 200, 1, '#bbb'); shot(16, 48, 640, 440, 0); g.strokeStyle = '#2f6fe0'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const x = 672 + (i % 2) * 172, y = 48 + (i >> 1) * 132; shot(x, y, 162, 122, i); if (!i) g.strokeRect(x, y, 162, 122); } bars(16, 508, 560, 4, '#7f7f86'); });
  // ноутбук: консоль рендера
  zone(SCR.laptop, (W, H) => { rc('#0d0f14', 0, 0, W, H); rc('#1c1f27', 0, 0, W, 30); for (let i = 0; i < 24; i++) { rc('#5fae5a', 22, 52 + i * 22, 10, 5, 2); bars(42, 52 + i * 22, 300 + (i * 67) % 420, 1, i % 6 === 4 ? '#e0b24a' : '#8c95a8'); } });
  const t = once(new THREE.CanvasTexture(fit(c))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const SCREEN = `varying vec2 vUv; uniform float uT; uniform int uMode; uniform sampler2D uMap;
vec3 rig(vec2 p){ vec3 c=vec3(.006,.007,.010); for(int i=0;i<3;i++){ vec2 q=(p-vec2(.20,.19+.31*float(i)))*vec2(.95,1.); float r=length(q), a=atan(q.y,q.x)+uT*3.; vec3 k=.5+.5*cos(uT*.35+float(i)*.9+vec3(0.,2.1,4.2)); k=mix(k,vec3(.25,.45,1.),.55); c+=k*(.75*smoothstep(.016,.0,abs(r-.125))+.16*step(r,.12)*(.4+.6*abs(sin(a*3.5)))+.05/(1.+60.*r*r)); }
  if(p.x>.42&&p.x<.95&&p.y>.40&&p.y<.50) c=vec3(.03,.032,.04)+vec3(.12,.3,.8)*step(.485,p.y); if(abs(p.x-.66)<.02&&p.y>.62&&p.y<.86||abs(p.x-.72)<.02&&p.y>.62&&p.y<.86) c+=vec3(.12,.22,.6)*smoothstep(.62,.86,p.y); return c; }
void main(){ float id=floor(vUv.x); vec2 p=vec2(vUv.x-id,vUv.y), q=vec2(p.x,1.-p.y)*2048.; vec3 c;
  if(id>2.5) c=vec3(.1,1.,.25)*(.35+1.4*step(.12,fract(uT*.7))); else if(id>1.5) c=rig(p); else if(uMode==0) c=vec3(.0025); else { c=texture2D(uMap,vUv).rgb*1.15;
    float f=70.+700.*fract(uT*.06); if(abs(q.x-f)<2.&&q.y>398.&&q.y<428.) c=vec3(1.,.35,.05); // бегунок на шкале кадров
    vec2 n=q-vec2(500.,980.); if(n.y>0.&&n.y<250.&&n.x>-1.&&n.x<191.){ if(min(min(n.x+1.,191.-n.x),min(n.y,250.-n.y))<3.) c=vec3(.1,.75,.2); if(n.y<6.&&n.x<190.*fract(uT*.11)) c=vec3(.2,1.,.35); } }
  gl_FragColor=vec4(c*1.1,1.);
#include <colorspace_fragment>
}`;
// вогнутый экран: полоса из n граней, края ближе к зрителю
function curved(b, w, h, rad, r, n = 14, S = 2048) { const at2 = u => { const a = (u - .5) * w / rad; return [rad * sin(a), rad * (1 - cos(a))]; }; for (let i = 0; i < n; i++) { const [x0, z0] = at2(i / n), [x1, z1] = at2((i + 1) / n), k = [[x0, -h / 2, z0], [x1, -h / 2, z1], [x1, h / 2, z1], [x0, h / 2, z0]].map(p => V(p).applyMatrix4(cur).toArray()), m = V([-(z1 - z0), 0, x1 - x0]).transformDirection(cur).toArray(), u0 = (r[0] + r[2] * i / n) / S, u1 = (r[0] + r[2] * (i + 1) / n) / S, v0 = 1 - (r[1] + r[3]) / S, v1 = 1 - r[1] / S; b.quad(...k, m); b.t.splice(-8, 8, u0, v0, u1, v0, u1, v1, u0, v1); } }

export default function (ctx) {
  const { colliders, surfaces, interactables, updaters, state } = ctx;
  const std = o => indoor(new THREE.MeshStandardMaterial(o)), D2 = THREE.DoubleSide;
  const bake = (glsl, o) => bakeShader(ctx.renderer, glsl, o);
  const LINEN = `float weave(vec2 q){ vec2 f=abs(fract(q)-.5)*2., c=floor(q); float o=mod(c.x+c.y,2.); return mix(1.-f.x*f.x*.8,1.-f.y*f.y*.8,o); }`;
  const tCloth = bake(LINEN + `vec3 pattern(vec2 uv){ float w=weave(uv*128.); float n=fbm(uv*vec2(5.,9.),vec2(5.,9.),5), t=noise(uv*vec2(8.,128.),vec2(8.,128.))*.5+noise(uv*vec2(128.,8.),vec2(128.,8.))*.5; return vec3(.86+.08*w+.10*n+.07*(t-.5)); }`, { w: 512, h: 512, mx: .32, my: .32 });
  // рельеф: нитка плюс мелкие заломы
  const tCrease = bake(LINEN + `float rg(vec2 p,vec2 k){ return 1.-abs(2.*fbm(p,k,4)-1.); } vec3 pattern(vec2 uv){ vec2 w=vec2(noise(uv*3.,vec2(3.)),noise(uv*3.+9.,vec2(3.)))*.5; float a=pow(rg(uv*vec2(4.,3.)+w,vec2(4.,3.)),5.), b=pow(rg(uv*vec2(7.,9.)+w*2.,vec2(7.,9.)),6.); return vec3(.15+.5*a+.28*b+.03*weave(uv*256.)); }`, { w: 512, h: 512, mx: .9, my: .9, data: true });
  const tWood = bake(`vec3 pattern(vec2 uv){ float w=fbm(uv*vec2(3.,5.),vec2(3.,5.),4), g=fbm(uv*vec2(4.,70.)+vec2(0.,0.),vec2(4.,70.),4), r=.5+.5*sin(6.28318*(uv.y*7.+w*2.6)); float p=smoothstep(.62,.8,noise(uv*vec2(24.,220.),vec2(24.,220.))); float v=.90+.20*g+.17*r*w*1.6-.13*p; return vec3(v,v*.985,v*.96); }`, { w: 1024, h: 512, mx: 1.1, my: .5 });
  const tRug = bake(`vec3 pattern(vec2 uv){ float y=uv.y*7.5; y+=.05*(noise(uv*vec2(10.,20.),vec2(10.,20.))-.5); float f=fract(y); vec3 a=vec3(.80,.76,.69), b=vec3(.55,.51,.46), c=vec3(.68,.63,.56); vec3 k=a; k=mix(k,b,smoothstep(.0,.02,f)*(1.-smoothstep(.2,.22,f))); k=mix(k,c,smoothstep(.32,.34,f)*(1.-smoothstep(.42,.44,f))); k=mix(k,b,smoothstep(.52,.54,f)*(1.-smoothstep(.57,.59,f)));
    vec2 q=uv*vec2(90.,180.); float t=abs(fract(q.y)-.5)*2., o=noise(vec2(q.x,floor(q.y)),vec2(90.,180.)); return k*(.80+.12*(1.-t*t)+.16*o+.08*noise(uv*vec2(160.,40.),vec2(160.,40.))); }`, { w: 512, h: 1024 });
  const mSoft = std({ vertexColors: true, roughness: .95, side: D2, map: tCloth, bumpMap: tCrease, bumpScale: 2.2 }), mWood = std({ vertexColors: true, roughness: .5, side: D2, map: tWood }), mRug = std({ map: tRug, roughness: .97, side: D2 }), mGloss = metal(std({ vertexColors: true, roughness: .28, side: D2 }), ['#b9c0c4', '#8d9499', '#c6cacd', '#b4b9bd', '#a9b0b4', '#b9bcc0', '#b98a4a'], c => c.multiplyScalar(.97).addScalar(.02));
  const P = new Batch(), S = new Batch(), G = new Batch(), T = new Batch(), A = new Batch(), X = new Batch(), sh = new Batch(), C = new Batch(), W = new Batch(), K9 = new Batch(), cn = new Batch(); woodBatch = W;
  const glow = {}; for (const l of LAMPS) if (!['kitchen', 'common'].includes(l.room)) glow[l.room] = { b: new Batch(), l };
  const root = new THREE.Group(); root.name = 'props-rooms'; root.position.y = YF; ctx.scene.add(root);
  const col = (x0, x1, z0, z1, h, y = 0) => colliders.push({ x0, x1, z0, z1, y0: YF + y, y1: YF + h });
  const use = (x, y, z, label, act, r = 1.6) => interactables.push({ pos: new THREE.Vector3(x, YF + y, z), r, label: typeof label === 'function' ? label : () => label, act });
  const top = (x0, x1, z0, z1, h, bouncy = 0) => { const o = { x0, x1, z0, z1, y: YF + h, bouncy }; surfaces.push(o); return o; }; // сюда можно запрыгнуть
  const crumple = (x, y, z, r, c = '#e9e6dc') => ball(S, x, y + r * .8, z, r, r * .8, r * .9, c, 7, 5), sheet = (b, x, y, z, a, c = '#efece3', w = .105, h = .148) => at(x, y, z, a, () => box(b, -w, 0, -h, w, .0012, h, c));
  const WHITE = '#eeece6', DARK = '#1b1b1d', BED = '#573a2a';

  // общие предметы
  const mug = (x, y, z, c, b = G) => { loft(b, [[y, x, z, 0, 0], [y, x, z, .037, .037], [y + .09, x, z, .04, .04], [y + .09, x, z, .035, .035], [y + .02, x, z, .033, .033], [y + .02, x, z, 0, 0]], c, 16); put(b, new THREE.TorusGeometry(.024, .006, 5, 10, PI), mat4(x + .038, y + .047, z, 0, 0, -PI / 2), c); };
  // книги: разный рост и глубина, последняя прислонена к соседней
  const books = (x0, y, z, n, along = 'x', hm = .235) => { let t = 0; at(...(along === 'x' ? [x0, y, z, 0] : [z, y, x0 + n * .034, PI / 2]), () => { for (let i = 0; i < n; i++) { const w = R(.018, .04), h = R(hm * .7, hm), k = Math.floor(R() * 12), lean = i === n - 1 && n > 3 ? .17 : 0, d = R(0, .014);
    at(t + h * sin(lean) + .0005, 0, d, 0, () => { box(P, 0, 0, 0, w - .001, h, .14, SPINES[k][0]); at((w - .001) / 2, h / 2, .1405, 0, () => decal(A, w - .003, h - .002, [640 + k * 32, 896, 32, 128])); }, 0, lean); t += w; } }); return x0 + t; };
  const jar = (x, y, z, r, h, c) => { loft(G, [[y, x, z, 0, 0], [y, x, z, r, r], [y + h * .72, x, z, r, r], [y + h * .85, x, z, r * .5, r * .5], [y + h, x, z, r * .5, r * .5], [y + h, x, z, 0, 0]], c, 12); };
  const stems = (x, y, z, n, h, sp, c = '#b39a6a', puff = '#c9b384') => { for (let i = 0; i < n; i++) { const a = R(0, TAU), k = R(.3, 1) * sp, hh = h * R(.7, 1), q = [min(9.78, x + cos(a) * k), y + hh, z + sin(a) * k]; tube(P, [[x, y, z], [x + cos(a) * k * .3, y + hh * .55, z + sin(a) * k * .3], q], .0016, c, 6, 3); if (puff) for (let j = 0; j < 4; j++) ball(S, q[0] - cos(a) * j * .006, q[1] - j * .025, q[2] - sin(a) * j * .006, .008 + j * .002, .02, .008 + j * .002, puff, 6, 4); } };
  const leaves = (x, y, z, n, L, w, c, c2, droop = .5) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + R(0, .4), l = L * R(.7, 1), d = droop * R(.6, 1.2); surf(S, (u, v) => { const t = v * l, hw = w * sin(PI * min(1, v * .9 + .12)) * (u - .5) * 2, o = d * t * v * 1.3 + .02; return [min(9.792, x + cos(a) * o - sin(a) * hw), y + t * (1 - d * v * .5), z + sin(a) * o + cos(a) * hw]; }, 4, 7, u => abs(u - .5) > .4 ? c2 : c); } };
  const frame = (w, h, c, pic, d = .02, f = .025) => { decal(A, w, h, PIC[pic]); for (const q of [-1, 1]) { box(P, q * (w / 2 + f / 2) - f / 2, -h / 2 - f, -d, q * (w / 2 + f / 2) + f / 2, h / 2 + f, d * .5, c); box(P, -w / 2, q * (h / 2 + f / 2) - f / 2, -d, w / 2, q * (h / 2 + f / 2) + f / 2, d * .5, c); } box(P, -w / 2, -h / 2, -d, w / 2, h / 2, -.002, c); };
  const railFrame = (L, H, c = WHITE) => { for (const q of [-1, 1]) { tube(P, [[q * (L / 2 - .05), H, 0], [q * (L / 2 - .01), H - .02, 0], [q * L / 2, H - .08, 0], [q * L / 2, H * .5, 0], [q * L / 2, .05, 0]], .0125, c, 14, 7); rod(P, [q * L / 2, .05, -.2], [q * L / 2, .05, .2], .011, c); } rod(P, [-L / 2 + .04, H, 0], [L / 2 - .04, H, 0], .0125, c, 8); rod(P, [-L / 2, .09, 0], [L / 2, .09, 0], .01, c); };
  const dome = (r, rad = .13) => { const { b, l } = glow[r], y = ceilH(l.z); cyl(G, l.x, y - .025, y, l.z, rad * .8, rad * .8, '#d8d4c8', 20); loft(b, [[y - .02, l.x, l.z, rad * .75, rad * .75], [y - .02, l.x, l.z, rad, rad], [y - .05, l.x, l.z, rad * .97, rad * .97], [y - .09, l.x, l.z, rad * .75, rad * .75], [y - .115, l.x, l.z, rad * .35, rad * .35], [y - .12, l.x, l.z, 0, 0]], '#fff', 24); };

  // ================= КОМНАТА ДЕНИСА =================
  { // кровать изголовьем к окну: IMG_7133, IMG_7137
    const x0 = 7.64, x1 = 9.36, z0 = 9.85, z1 = 11.88, xm = (x0 + x1) / 2;
    const board = (z, h, face) => { box(P, x0 + .04, .16, z, x1 - .04, h, z + .04, BED, .006); box(P, x0, h - .005, z - .015, x1, h + .035, z + .055, '#6b4834', .012);
      for (const x of [x0 + .03, x1 - .03]) { box(P, x - .03, .08, z - .01, x + .03, h, z + .05, BED, .008); ball(P, x, .045, z + .02, .034, .045, .034, BED, 12, 8); }
      for (let i = 0; i < 3; i++) { const a = lerp(x0 + .1, x1 - .1, i / 3) + .02, e = lerp(x0 + .1, x1 - .1, (i + 1) / 3) - .02, zf = face < 0 ? z - .008 : z + .04; box(P, a, .22, zf, e, h - .06, zf + .008, '#6b4834', .004); box(P, a + .035, .255, face < 0 ? z - .012 : z + .046, e - .035, h - .095, (face < 0 ? z - .012 : z + .046) + .006, '#463023'); } };
    board(z0, .5, -1); board(z1, .71, -1); // изголовье ниже окна: IMG_7132
    for (const x of [x0 + .02, x1 - .05]) box(P, x, .18, z0 + .04, x + .03, .34, z1, BED, .005);
    box(S, x0 + .05, .3, z0 + .05, x1 - .05, .5, z1 - .01, '#e6e2da', .05, 3);
    drape(S, x0 + .05, x1 - .05, 11.05, z1 - .03, .512, [.14, .14, .0, 0], '#eceae6', { nu: 34, nv: 18, wr: .016, s: 3 });
    drape(S, x0 + .05, x1 - .05, z0 + .06, 11.27, .552, [.21, .2, 0, 0], '#4e342b', { nu: 46, nv: 40, wr: .016, s: 5, crown: .035 });
    surf(S, (u, v) => { const x = lerp(x0 + .02, x1 - .02, u), t = v * PI; return [x, .57 + .035 * sin(t) + .008 * sin(x * 21), 11.26 + .05 * cos(t) + .015 * sin(x * 9)]; }, 40, 6, '#593d33'); // подвёрнутый край
    pillow(S, xm - .4, .6, 11.6, .68, .17, .46, '#f1efea', .06, .2); pillow(S, xm + .4, .6, 11.61, .68, .16, .46, '#e9e8e6', -.09, .22);
    col(x0, x1, z0, z1 - .02, .57); col(x0, x1, z1 - .02, z1 + .05, .75); top(x0, x1, z0, z1 - .02, .57, 1);
    blob(S, 8.98, .615, 10.42, .23, .05, .19, '#3d4a5c', { amp: .22, f: 1.4, ry0: .7, ws: 26 }); at(8.12, .598, 10.78, .5, () => { for (const q of [-1, 1]) at(q * .066, 0, 0, 0, () => box(P, -.065, 0, -.095, .065, .012, .095, '#efe9da'), 0, q * .1); });
    books(11.54, .165, 7.33, 6, 'z');
    for (const [a, b] of [[7.27, 7.6], [9.42, 9.77]]) { box(P, a, .42, 11.5, b, .45, 11.85, WHITE, .004); for (const x of [a + .02, b - .02]) for (const z of [11.52, 11.83]) box(P, x - .012, 0, z - .012, x + .012, .42, z + .012, WHITE); box(P, a, .15, 11.5, b, .165, 11.85, WHITE); col(a, b, 11.5, 11.85, .5); }
    loft(G, [[.45, 9.6, 11.68, 0, 0], [.45, 9.6, 11.68, .045, .045], [.5, 9.6, 11.68, .06, .06], [.56, 9.6, 11.68, .03, .03], [.6, 9.6, 11.68, .012, .012]], '#e8e2d6', 16); rod(P, [9.518, .6, 11.68], [9.682, .6, 11.68], .0025, '#8d8878', 5); loft(S, [[.59, 9.6, 11.68, .085, .085], [.71, 9.6, 11.68, .055, .055]], '#e4dcc8', 20);
    box(P, 7.33, .45, 11.6, 7.5, .475, 11.74, '#33415c'); mug(7.45, .475, 11.66, '#9fb7ae');
  }
  const DZ = -.5; at(0, 0, DZ, 0, () => { // стол у вешалки (Денис), изогнутый монитор, ноутбук на кронштейне: IMG_8480, IMG_9045
    box(G, 9.18, .715, 8.25, 9.78, .75, 9.45, WHITE, .004); for (const x of [9.24, 9.72]) for (const z of [8.32, 9.38]) cyl(P, x, 0, .715, z, .02, .02, WHITE, 14);
    at(9.6, .75, 8.74, -PI / 2 + .04, () => { const rad = 1.9, w = .83, n = 14; box(G, -.13, 0, -.12, .13, .012, .09, '#4c4f53', .004); box(G, -.03, .01, -.06, .03, .34, -.04, '#8a8d91', .005); box(P, -.09, .24, -.045, .09, .38, -.018, DARK);
      for (let i = 0; i < n; i++) { const a = ((i + .5) / n - .5) * w / rad; at(rad * sin(a), .315, rad * (1 - cos(a)), -a, () => box(G, -w / n / 2 - .0006, -.185, -.02, w / n / 2 + .0006, .185, .004, '#121315')); } at(0, .32, .0052, 0, () => curved(X, .806, .34, rad, SCR.nuke)); });
    // кронштейн и ноутбук
    box(G, 9.63, .75, 9.2, 9.73, .775, 9.3, '#17181a', .005); rod(G, [9.68, .77, 9.25], [9.68, .86, 9.25], .017, '#17181a', 12); rod(G, [9.68, .85, 9.25], [9.66, 1.09, 9.3], .019, '#1c1d20', 10); rod(G, [9.66, 1.09, 9.3], [9.52, .985, 9.38], .016, '#1c1d20', 10); ball(G, 9.66, 1.09, 9.3, .024, .024, .024, '#17181a', 12, 8);
    at(9.44, 1.0, 9.38, -PI / 2 - .3, () => { box(P, -.15, -.02, -.1, .15, -.008, .11, '#17181a'); box(G, -.18, -.008, -.125, .18, .01, .125, '#1d1e22', .004); for (let j = 0; j < 5; j++) box(P, -.155, .01, -.09 + j * .026, .155, .0125, -.07 + j * .026, '#0c0d10'); box(G, -.05, .0101, .055, .05, .0112, .112, '#2b2d32'); at(0, .009, -.122, 0, () => { box(G, -.18, 0, -.008, .18, .24, 0, '#17181b', .003); at(0, .125, .0012, 0, () => decal(X, .335, .21, SCR.laptop, 2048)); }, -.22); }, .12);
    at(9.33, .75, 8.7, -PI / 2 + .06, () => { box(P, -.22, 0, -.07, .22, .016, .07, '#141416', .005); for (let j = 0; j < 5; j++) for (let i = 0; i < 17; i++) box(P, -.208 + i * .0246, .016, -.06 + j * .0245, -.187 + i * .0246, .0215, -.04 + j * .0245, '#26272b'); });
    at(9.33, .75, 9.1, .08, () => { box(P, -.1, 0, -.12, .1, .003, .12, '#1c1c1f'); at(0, .003, .01, 0, () => surf(G, (u, v) => { const [a, d] = se(u * TAU, 2.3), q = v * PI / 2; return [a * cos(q) * .052, sin(q) * .032, d * cos(q) * .03]; }, 14, 6, '#17171a', true)); });
    mug(9.32, .75, 8.34, '#d9aaa0'); box(P, 9.66, .75, 8.29, 9.72, .782, 8.52, '#ece9e2', .006); at(9.47, .7505, 8.34, .3, () => box(P, -.035, 0, -.07, .035, .008, .07, '#222'));
    for (const p of [[[9.66, .98, 8.74], [9.71, .86, 8.7], [9.66, .757, 8.6], [9.56, .756, 8.45], [9.6, .757, 8.38], [9.69, .765, 8.42]], [[9.66, .98, 8.77], [9.72, .85, 8.84], [9.68, .757, 8.95], [9.52, .756, 9.02], [9.57, .757, 9.12], [9.74, .757, 9.1], [9.786, .7, 9.08]], [[9.42, .757, 8.78], [9.46, .757, 8.92], [9.6, .757, 8.98], [9.74, .757, 8.9], [9.787, .7, 8.88]]]) tube(P, p, .0025, '#131315', 34, 4);
    at(9.32, .769, 9.33, 1.3, () => { tube(P, [[-.08, .03, 0], [-.07, .13, 0], [0, .17, 0], [.07, .13, 0], [.08, .03, 0]], .008, DARK, 16, 6); for (const q of [-1, 1]) put(S, new THREE.TorusGeometry(.03, .016, 8, 14), mat4(q * .075, .04, 0, PI / 2), '#202022'); }, 1.35);
    for (const [a, b, d] of [[8.6, 9.1, .3], [8.75, 9.3, .42], [8.9, 8.7, .25]]) tube(P, [[9.7, .72, a], [9.68, .72 - d, lerp(a, b, .4)], [9.72, .1, b], [9.7, .015, b + .1]], .0035, '#161616', 18, 5);
    for (let i = 0; i < 7; i++) { const x = 9.6 + R(-.05, .06), z = 8.8 + i * .06, r = R(.045, .085), y = .045 + i * .012; tube(P, [0, 1, 2, 3, 4, 5].map(j => { const a = j * TAU / 6 + i; return [x + cos(a) * r * .8, y + .022 * sin(a * 2 + i), z + sin(a) * r]; }), .0036, i % 3 ? '#161618' : '#dedbd3', 20, 4, true); } box(P, 9.66, .001, 8.8, 9.72, .04, 8.96, '#1c1c1f', .006); // клубок проводов и блок питания: IMG_8480
    box(P, 9.6, 0, 8.7, 9.66, .035, 9.05, '#ece9e2', .006); box(P, 9.52, 0, 8.86, 9.58, .035, 8.99, '#151517', .006); tube(P, [[9.63, .02, 8.7], [9.4, .01, 8.5], [9.5, .008, 8.37], [9.74, .02, 8.3]], .004, '#e2dfd8', 20, 5);
    col(9.18, 9.79, 8.25 + DZ, 9.45 + DZ, .75); top(9.18, 9.79, 8.25 + DZ, 9.45 + DZ, .75); sheet(P, 9.36, .7503, 8.46, .3); crumple(9.4, 0, 9.32, .03); crumple(9.3, 0, 8.36, .026);
  });
  const lampAt = [9.6, 9.28]; { // торшер
    const [x, z] = lampAt; for (const a of [.4, .4 + PI / 2]) rod(P, [x - cos(a) * .17, .012, z - sin(a) * .17], [x + cos(a) * .17, .012, z + sin(a) * .17], .009, DARK); rod(P, [x, 0, z], [x, 1.42, z], .008, DARK, 8);
    tube(P, [[x, 1.2, z], [x + .03, .8, z + .02], [x + .05, .3, z - .05], [x + .1, .02, z - .15]], .003, '#111', 14, 5);
    for (const a of [0, TAU / 3, TAU * 2 / 3]) rod(P, [x, 1.418, z], [x + cos(a) * .16, 1.418, z + sin(a) * .16], .0025, DARK, 5);
    surf(sh, (u, v) => { const t = u * TAU; return [x + cos(t) * lerp(.165, .15, v), lerp(1.36, 1.62, v), z + sin(t) * lerp(.165, .15, v)]; }, 32, 1, '#fff', true); col(x - .1, x + .1, z - .1, z + .1, 1.6);
  }
  // сетчатое офисное кресло: своя группа, его двигает friend.js; начало координат в центре на полу, перёд сиденья по +z
  const chS = new Batch(), chG = new Batch(), chair = new THREE.Group(); {
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5, c = cos(a), s = sin(a); rod(chG, [0, .11, 0], [c * .29, .075, s * .29], .022, '#151517', 7, .014); ball(chG, c * .29, .03, s * .29, .022, .03, .03, '#0e0e10', 10, 8); }
    cyl(chG, 0, .1, .42, 0, .026, .02, '#1c1c1f', 12); box(chG, -.1, .4, -.1, .1, .43, .12, '#151517', .01);
    surf(chS, (u, v) => { const [a, d] = se(u * TAU, 3.4), ph = v * PI, q = pow(sin(ph), .45); return [a * q * .245, .465 + cos(ph) * .038 + .02 * d * d * q - (d > 0 ? .025 * pow(d * q, 3) : 0), d * q * .235]; }, 28, 12, '#1d1d20', true);
    tube(chG, [[0, .4, -.1], [0, .43, -.27], [0, .62, -.29], [0, .75, -.265]], .02, '#161618', 12, 7);
    surf(chS, (u, v) => { const a = lerp(-1, 1, u), y = lerp(.58, 1.02, v); return [a * lerp(.2, .225, sin(v * PI)), y, -.25 + .055 * a * a - .05 * sin(v * 2.4)]; }, 14, 14, (u, v) => (Math.round(u * 14) + Math.round(v * 14)) % 2 ? '#2b2b30' : '#1a1a1d');
    tube(chG, [[-.2, .58, -.2], [-.23, .8, -.235], [-.2, 1.02, -.225], [0, 1.035, -.28], [.2, 1.02, -.225], [.23, .8, -.235], [.2, .58, -.2], [0, .57, -.255]], .013, '#111113', 40, 6, true);
    for (const q of [-1, 1]) tube(chG, [[q * .22, .43, -.1], [q * .3, .52, -.16], [q * .31, .64, -.1], [q * .3, .67, .06], [q * .3, .56, .14], [q * .22, .43, .08]], .014, '#161618', 22, 6);
  } chair.position.set(8.86, 0, 8.36); chair.rotation.y = PI / 2 + .55;
  { const c = { x0: 8.64, x1: 9.08, z0: 8.14, z1: 8.58, y0: YF, y1: YF + .95 }; colliders.push(c); (ctx.seats ??= {}).denis = { g: chair, box: c, y: .5 }; }
  { // рейл с одеждой справа от двери, полка с сухоцветами: IMG_7132, IMG_7137
    at(9.05, 0, 7.27, 0, () => { railFrame(1.16, 1.6);
      // розовая вельветовая рубашка, чёрный жилет и дальше вразнобой: IMG_7132, IMG_8371
      const pk = u => Math.round(u * 40) % 2 ? '#8f6470' : '#a3757f', L = [[pk, .82, .54, { nu: 30 }], ['#2b2d33', .62, 0, { puff: 6, zip: '#6d7076', th: .044 }], ['#dedbd4', .74, .3], ['#8a8b8c', .72, .52, { hood: 1, zip: '#c9c9c4' }], [plaid('#6d7078', '#2b2d35', '#dad7cf'), .78, .5], [pk, .7, .5, { nu: 30 }], ['#34363c', .8, .55], ['#9a9a98', .68, .5, { hood: 1 }], ['#c8c4ba', .8, .52], ['#26282e', .7, .5, { zip: '#8a8d92' }], ['#42503f', .82, .54], ['#1f2a40', .66, .46], ['#e4e1da', .72, .3], ['#303238', .84, .56]];
      L.forEach(([c, len, sl, o], i) => at(-.51 + i * 1.02 / (L.length - 1), 1.578, 0, PI / 2 + (i === 1 ? .3 : R(-.24, .24)), () => garment(S, P, { c, len, sl, w: R(.185, .2), sr: .72, hanger: pick(['#1c1c1c', '#1c1c1c', '#e8e6e0', '#a4552e']), ...o }), 0, R(-.05, .05)));
      for (const [x, a, c] of [[-.47, .75, '#17171a'], [-.36, -.6, '#e8e6e0'], [-.2, .5, '#c4622e'], [.33, -.55, '#17171a']]) at(x, 1.592, 0, PI / 2 + a, () => { tube(P, [[0, .03, 0], [.022, .018, 0], [.012, -.012, 0], [0, -.04, 0]], .0022, '#bbb', 7, 4); for (const q of [-1, 1]) rod(P, [0, -.035, 0], [q * .19, -.075, 0], .006, c, 5); rod(P, [-.19, -.075, 0], [.19, -.075, 0], .004, c, 5); }); }); // пустые вешалки
    blob(S, 8.75, .2, 7.27, .17, .12, .17, '#1e1f22', { amp: .16 }); blob(S, 9.13, .19, 7.25, .2, .1, .16, '#2b2c30', { amp: .2 }); box(P, 9.32, .1, 7.08, 9.6, .3, 7.44, '#26262a', .012); loft(G, [[.1, 8.95, 7.42, .1, .1], [.32, 8.95, 7.42, .13, .13], [.32, 8.95, 7.42, .125, .125], [.12, 8.95, 7.42, .095, .095]], '#1b1b1d', 18);
    col(8.45, 9.65, 7.05, 7.5, 1.6);
    box(P, 8.5, 1.83, 6.991, 9.4, 1.87, 7.2, WHITE, .004); const y = 1.87;
    jar(8.6, y, 7.1, .04, .12, '#cfdcda'); stems(8.6, y + .1, 7.1, 9, .34, .1);
    at(8.79, y + .09, 7.035, 0, () => { for (const [r, z, c] of [[.09, 0, '#b9c0c4'], [.078, .004, '#ddd6c0'], [.052, .006, '#a8432f'], [.044, .008, '#e9e2cc']]) put(G, new THREE.CylinderGeometry(r, r, .03, 30), mat4(0, 0, z, 0, PI / 2), c); }, -.13); // большая круглая жестянка
    at(8.71, y + .036, 7.14, .1, () => { put(G, new THREE.CylinderGeometry(.036, .036, .022, 22), mat4(0, 0, 0, 0, PI / 2), '#e9e7e0'); put(P, new THREE.CylinderGeometry(.03, .03, .023, 20), mat4(0, 0, .0006, 0, PI / 2), '#f7f5ee'); rod(P, [0, 0, .0128], [.014, .012, .0128], .0016, '#222', 4); rod(P, [0, 0, .0128], [-.004, .022, .0128], .0013, '#222', 4); });
    box(G, 8.9, y, 7.08, 8.98, y + .06, 7.16, DARK, .01); jar(9.03, y, 7.09, .022, .08, '#8a6a4a'); for (let i = 0; i < 6; i++) rod(P, [9.03, y + .05, 7.09], [9.03 + R(-.04, .04), y + .25, 7.09 + R(-.03, .03)], .0016, '#2a2320', 4); cyl(G, 9.11, y, y + .02, 7.15, .026, .026, '#8a6a35'); cyl(P, 9.11, y + .02, y + .08, 7.15, .009, .009, '#efe8d8', 8); cyl(G, 9.375, y, y + .075, 7.13, .022, .022, '#a8322a', 16); cyl(G, 9.375, y + .075, y + .085, 7.13, .023, .023, '#b9c0c4', 16);
    at(9.21, y + .171, 7.045, 0, () => { const c = '#8a6a3c'; box(P, -.115, -.15, -.008, .115, .15, 0, '#e6dfcc'); for (const q of [-1, 1]) { box(P, q * .125 - .0125, -.17, -.014, q * .125 + .0125, .17, .014, c, .003); box(P, -.113, q * .16 - .0125, -.014, .113, q * .16 + .0125, .014, c, .003); } // рама с граблями и лопаткой
      rod(P, [.045, -.11, .006], [.045, .085, .006], .005, '#4b2a18', 6); box(P, .002, .082, .002, .088, .092, .01, '#26262a'); for (let i = 0; i < 7; i++) rod(P, [.005 + i * .0133, .085, .006], [.005 + i * .0133, .055, .011], .0018, '#26262a', 4); rod(P, [-.045, .02, .006], [-.045, .11, .006], .0065, '#4b2a18', 6); ball(P, -.045, -.03, .004, .02, .05, .005, '#2b2b2f', 10, 8); }, -.1);
    rod(P, [8.33, 0, 7.05], [8.31, 1.25, 7.02], .011, '#d9dde0'); box(P, 8.24, 0, 7.02, 8.42, .05, 7.09, '#2d63b4', .01); box(P, 8.25, .045, 7.03, 8.41, .06, 7.08, '#ecebe7');
  }
  at(0, .012, 0, 0, () => { slipper(S, 8.36, 9.5, .5, '#3a3d42', '#77736b'); slipper(S, 8.5, 9.4, 1.1, '#3a3d42', '#77736b'); }); // на коврике
  const K9uv = [];
  { // полосатый коврик, складной стул с горчичной курткой, карта
    // коврик перед кроватью, бахромой к торшеру: IMG_8480
    surf(K9, (u, v) => { const x = lerp(7.93, 9.22, v), z = lerp(9.05, 9.75, u); K9uv.push(v, u * .47); return [x, .007 + .003 * sin(x * 17 + z * 4) + .004 * smooth(.9, 1, u), z + .008 * sin(x * 9)]; }, 6, 24, '#fff'); K9.t = K9uv;
    for (const [x, q] of [[7.93, -1], [9.22, 1]]) for (let i = 0; i < 34; i++) { const z = 9.055 + i * .0208; rod(P, [x, .006, z], [x + q * R(.035, .055), .004, z + R(-.01, .01)], .0018, '#d8d0c0', 3); }
    at(7.614, 0, 9.46, PI / 2, () => { const k = '#17181b', w = .23; // лицом в +x
      for (const q of [-1, 1]) { rod(G, [q * w, .02, .2], [-q * w * .9, .42, .2], .009, k); rod(G, [q * w, .02, -.2], [-q * w * .9, .42, -.2], .009, k); rod(G, [q * w, .02, .2], [q * w, .42, -.2], .009, k); rod(G, [q * w, .02, -.2], [q * w, .42, .2], .009, k); rod(G, [q * w, .4, -.18], [q * w * 1.05, .84, -.27], .009, k); tube(S, [[q * (w + .02), .6, -.25], [q * (w + .05), .58, 0], [q * (w + .02), .58, .2]], .02, k, 8, 6); rod(G, [q * w, .4, .18], [q * w, .58, .2], .009, k); }
      surf(S, (u, v) => { const a = lerp(-1, 1, u); return [a * w, .41 - .05 * (1 - a * a) * sin(v * PI), lerp(-.2, .2, v)]; }, 10, 8, '#2459a8'); surf(S, (u, v) => { const a = lerp(-1, 1, u); return [a * w * 1.02, lerp(.5, .84, v), lerp(-.2, -.27, v) - .03 * (1 - a * a)]; }, 10, 5, '#2459a8');
      blob(S, 0, .42, .02, .22, .07, .19, '#8d9db0', { amp: .2 });
      // мягкая горчичная куртка перекинута через спинку, рукава свисают: IMG_7132
      const pth = new THREE.CatmullRomCurve3([[0, .5, -.325], [0, .76, -.315], [0, .9, -.27], [0, .8, -.19], [0, .58, -.14], [0, .515, .02], [0, .51, .17], [0, .43, .265], [0, .26, .275]].map(V));
      surf(S, (u, v) => { const a = u * 2 - 1, p = pth.getPoint(v), n = .6 * fold(a * .45, v * .9, 4) + .4 * sin(a * 7 + v * 9), k = .022 * smooth(0, .12, v); return [a * (.25 + .03 * sin(v * 5)) + .012 * sin(v * 11), p.y + n * k + .02 * (1 - a * a) * smooth(.4, .6, v) - .05 * pow(abs(a), 5), max(-.345, p.z + n * k * .8)]; }, 22, 34, '#b48a26');
      blob(S, .02, .55, .05, .2, .035, .15, '#b78c2a', { amp: .1, f: .8, s: 4, ws: 20 });
      for (const q of [-1, 1]) { const sl = new THREE.CatmullRomCurve3([[q * .14, .82, -.225], [q * .24, .735, -.15], [q * .3, .655, -.03], [q * .345, .52, .03], [q * .345, .36, .05]].map(V)); // рукава легли через подлокотники
        surf(S, (u, v) => { const t = u * TAU, p = sl.getPoint(v), d = sl.getTangent(v), l = Math.hypot(d.x, d.y) || 1, w = lerp(.075, .055, v) * (1 + .07 * sin(v * 17 + q)), h = lerp(.034, .026, v) * (1 + .25 * sin(v * 21 + t)), e = v > .99 ? .5 : 1; return [p.x - d.y / l * sin(t) * h * e, p.y + d.x / l * sin(t) * h * e, p.z + cos(t) * w * e]; }, 12, 20, '#bd9230', true); }
    }); col(7.27, 7.86, 9.2, 9.72, .85);
    // высокое зеркало без рамы прислонено между рейлом и столом: IMG_7132
    at(9.735, 0, 7.61, -PI / 2, () => { box(P, -.13, 0, -.006, .13, 1.45, -.001, '#8f9a98'); at(0, .725, 0, 0, () => decal(A, .26, 1.45, PIC.mirror)); }, -.036);
    // карта от 0,64 до 1,83 м, булавки и чёрные нитки: IMG_8371
    at(7.252, 1.235, 8.85, PI / 2, () => { decal(A, .84, 1.19, PIC.map); const pins = [[-.04, .04], [.02, .27], [.13, .33], [-.14, .2], [.2, .12], [.09, -.04], [-.1, -.09], [.17, -.17], [-.22, .06], [.02, .44], [.27, .28]];
      pins.forEach(([x, y], i) => { rod(P, [x, y, 0], [x, y, .012], .0008, '#c9c9c4', 4); ball(P, x, y, .014, .0045, .0045, .0045, pick(['#c8281f', '#e3b51f', '#2a62b8', '#f0eee8', '#2c8a3d']), 8, 6); if (i) for (const j of i % 3 ? [0] : [0, i - 1]) rod(P, [pins[j][0], pins[j][1], .009], [x, y, .009], .0014, '#141416', 3); }); });
  }
  { // зелёный эмалевый плафон: IMG_8289, IMG_8371 (люстра с цветками с IMG_7133 к этому времени снята)
    const { b, l } = glow.denis, y = ceilH(l.z), g = '#7fa79b', br = '#8f6a3a'; cyl(G, l.x, y - .035, y, l.z, .045, .055, '#2a2320', 20); rod(P, [l.x, y - .19, l.z], [l.x, y - .03, l.z], .0035, '#17130f', 6); loft(G, [[y - .24, l.x, l.z, .026, .026], [y - .2, l.x, l.z, .026, .026], [y - .185, l.x, l.z, .012, .012], [y - .185, l.x, l.z, 0, 0]], br, 16); rod(P, [l.x, y - .318, l.z], [l.x, y - .186, l.z], .0125, '#d9d4c6', 10);
    loft(G, [[.235, .03], [.245, .05], [.275, .06], [.3, .072], [.32, .1], [.35, .132], [.385, .15], [.42, .158]].map(([d, q]) => [y - d, l.x, l.z, q, q]), g, 36); loft(b, [[.415, .15], [.385, .142], [.35, .122], [.325, .09], [.3, .06], [.29, .012]].map(([d, q]) => [y - d, l.x, l.z, q, q]), '#fff', 28); ball(b, l.x, y - .35, l.z, .03, .038, .03, '#fff', 14, 10); }
  at(0, 0, -.5, 0, () => { // полка над столом с сухоцветом: IMG_8371
    box(P, 9.6, 1.78, 8.7, 9.795, 1.815, 9.35, WHITE, .004); box(P, 9.62, 1.815, 9.05, 9.77, 1.845, 9.33, '#8d6238', .003); jar(9.71, 1.815, 8.86, .032, .15, '#d3ddda'); leaves(9.71, 1.95, 8.86, 11, .3, .014, '#8c8a5c', '#6d6a44', .75); stems(9.71, 1.94, 8.86, 5, .36, .08); box(G, 9.65, 1.845, 9.18, 9.74, 1.9, 9.31, '#26262a', .016, 2); rod(G, [9.65, 1.873, 9.23], [9.628, 1.873, 9.23], .02, '#101012', 14);
    at(9.66, 1.815, 8.985, -PI / 2, () => { const k = '#d9b27a', b = (a, c, r) => rod(P, a, c, r, k, 8); ball(P, 0, .03, 0, .03, .03, .024, k, 10, 8); ball(P, 0, .1, -.008, .032, .042, .024, k, 10, 8); rod(P, [0, .05, 0], [0, .16, -.008], .009, k, 6); ball(P, 0, .182, -.004, .019, .027, .021, k, 10, 8); for (const q of [-1, 1]) { b([q * .018, .025, .01], [q * .032, .016, .085], .011); b([q * .032, .016, .085], [q * .036, -.075, .1], .008); ball(P, q * .037, -.082, .112, .01, .008, .02, k, 8, 6); b([q * .033, .125, -.008], [q * .058, .06, .02], .008); b([q * .058, .06, .02], [q * .035, .03, .07], .007); } }); // деревянный человечек: IMG_8371
    jar(9.7, 1.815, 8.78, .022, .07, '#8a6a4a'); for (let i = 0; i < 6; i++) rod(P, [9.7, 1.85, 8.78], [9.7 + R(-.04, .04), 2.04, 8.78 + R(-.05, .05)], .0016, '#2a2320', 4); });
  // карнизная доска от shell; штор к этому времени нет (IMG_7133)

  // ================= КОМНАТА ВЛАДОСА =================
  { // два матраса рядом в дальнем углу, тёмно-зелёный плед: IMG_8545
    const z0 = 3.02, z1 = 4.97; for (const [a, b, i] of [[7.28, 8.19, 0], [8.2, 9.12, 1]]) box(S, a, .001, z0, b, .21, z1, i ? '#ece7e2' : '#e9e6e8', .045, 3);
    for (let i = 0; i < 26; i++) if (i % 2) box(P, 8.24 + i * .033, .05, z0 - .003, 8.255 + i * .033, .18, z0 + .002, '#cf9a96'); for (let i = 0; i < 30; i++) box(P, 7.32 + i * .028, .035, z0 - .003, 7.334 + i * .028, .049, z0 + .002, '#7d2430');
    drape(S, 8.55, 9.12, z0 + .04, z1 - .03, .217, [0, .1, 0, 0], (u, v) => { const n = sin(u * 26 + 2 * sin(v * 9)) * sin(v * 74); return n > .8 ? '#a3604f' : n > .5 ? '#cfa792' : n < -.86 ? '#93a07c' : '#dbcdb8'; }, { nu: 24, nv: 60, wr: .008, s: 8, crown: .005 }); // простыня с цветами
    const bl = drape(S, 7.29, 8.8, z0 + .02, z1 - .12, .25, [0, .03, .07, 0], '#36452f', { nu: 38, nv: 42, wr: .034, s: 2, crown: .02 });
    blob(S, 8.72, .278, 3.32, .32, .06, .24, '#3b2a30', { amp: .22, f: 1.4, ry0: .5, ws: 24 }); surf(S, (u, v) => { const t = u * TAU, r = .055 - .012 * v; return [8.95 + .12 * v + cos(t) * r, .27 - .205 * smooth(.35, .9, v) + sin(t) * r * .45, 3.2 - .3 * smooth(0, .55, v) + .012 * sin(v * 11) + sin(t) * r * .4]; }, 10, 14, '#17181d', true);
    { const b = new Batch(), g = new THREE.Group(); cap(b, 0, 0, 0, 0, '#c01a1f', '#96121a'); g.add(b.mesh(mSoft)); g.name = 'vlad-cap'; g.position.set(8.28, bl(8.28, 3.42) - .004, 3.42); g.rotation.y = -2.1; root.add(g); ctx.vladCap = g; } // красная кепка Владоса: friend прячет её (visible), когда он в кепке
    { const y = max(bl(7.72, 3.42), bl(7.79, 3.56), bl(7.72, 3.56), bl(7.79, 3.42), bl(7.755, 3.49)), w = (x, z) => [x, max(bl(x, z), bl(x + .02, z), bl(x, z + .02), bl(x - .02, z)) + .012, z]; box(G, 7.72, y + .001, 3.42, 7.79, y + .01, 3.56, '#121317', .004); tube(P, [[7.755, y + .005, 3.42], w(7.74, 3.38), w(7.73, 3.34), w(7.7, 3.31), w(7.65, 3.29), w(7.6, 3.29), w(7.55, 3.31), w(7.5, 3.35), w(7.47, 3.41), w(7.44, 3.48), w(7.42, 3.54), w(7.4, 3.6)], .003, '#e9e7e2', 24, 5); }
    col(7.26, 9.14, z0, z1, .25); top(7.26, 9.14, z0, z1, .25, .7);
    const W = '#eceae4'; shoe(S, 9.03, 2.68, .35, W, W, { L: .27, h: .08, holes: 1 }); shoe(S, 8.87, 2.7, .15, W, W, { L: .27, h: .08, holes: 1 }); slipper(S, 8.62, 2.78, .25, '#b98a8a', '#8a6f70', .009); slipper(S, 8.46, 2.72, .1, '#b98a8a', '#8a6f70', .009); slipper(S, 8.18, 2.74, -.15, '#77726c', '#a39d94'); slipper(S, 8.06, 2.79, -.3, '#77726c', '#a39d94');
  }
  const hog = [9.472, 1.2, 3.88]; { // рейл с рубашками и рюкзак-ёжик
    at(9.522, 0, 4.36, PI / 2, () => { railFrame(1.1, 1.62); const st = (a, b) => u => Math.round(u * 48) % 4 ? a : b;
      [st('#4b1f2c', '#b9857a'), '#2a2c33', st('#4b1f2c', '#b9857a'), '#8c1620', '#e6e2da', '#94683e', '#a87a48', '#d79aa8', '#5a3a22', '#8c1620', '#4a4f48', '#2a2e33', plaid('#77766e', '#3b3c39', '#a9a699')].forEach((c, i, a) => at(.43 - i * .92 / (a.length - 1), 1.6, 0, PI / 2 + R(-.18, .18), () => garment(S, P, { c, nu: typeof c === 'function' ? 48 : 14, nv: 7, len: R(.62, .84), w: R(.185, .2), sr: .72, sl: R(.42, .56), hanger: pick(['#17171a', '#17171a', '#29a7b0', '#c9d32a']) }))); });
    box(P, 9.4, .1, 3.9, 9.7, .115, 4.8, WHITE); blob(S, 9.55, .1915, 4.1, .16, .09, .16, '#8e8c88', { amp: .2 }); blob(S, 9.55, .2, 4.5, .17, .1, .2, '#1b1b1f', { amp: .2 }); col(9.32, 9.78, 3.78, 4.95, 1.6);
    const [x, y, z] = hog; at(x, y, z - .19, PI + .5, () => { // ёжик: мордочка наружу, сзади иголки
      ball(S, 0, 0, 0, .1, .135, .07, '#a77747', 18, 14); ball(S, 0, .1, .02, .075, .07, .07, '#b98a55', 16, 12); ball(S, 0, .085, .09, .03, .026, .05, '#c49a66', 12, 8); ball(G, 0, .09, .14, .012, .011, .011, '#1a1310', 8, 6); for (const q of [-1, 1]) { ball(G, q * .03, .12, .08, .008, .009, .006, '#120d0a', 8, 6); ball(S, q * .055, .15, .01, .02, .022, .012, '#8d6238', 8, 6); ball(S, q * .09, -.03, .04, .025, .045, .025, '#a77747', 8, 6); ball(S, q * .05, -.14, .035, .032, .035, .04, '#b98a55', 8, 6); tube(P, [[q * .05, .12, -.05], [q * .05, .3, -.1], [.033 + q * .019, .41, -.15], [.033 + q * .019, .428, -.172]], .009, '#d9d3c4', 10, 5); }
      for (let i = 0; i < 90; i++) { const a = R(-2.6, 2.6), h = R(-.1, .17), r = lerp(.095, .06, abs(h) / .17), dx = sin(a), dz = -abs(cos(a)) + .15; rod(P, [dx * r * .9, h, dz * .05], [dx * (r + .03), h + R(-.01, .025), dz * .06 - .035], .005, pick(['#3a2718', '#5a3f28', '#2a1c12']), 4, .001); } });
  }
  { // табурет с сансевиерией, этажерка, стул: IMG_8545, IMG_6965
    const w = '#26272b'; box(P, 9.32, .42, 3.14, 9.72, .445, 3.48, w, .005); box(P, 9.32, 0, 3.14, 9.72, .42, 3.16, w); box(P, 9.32, 0, 3.46, 9.72, .42, 3.48, w); box(P, 9.34, .2, 3.16, 9.72, .215, 3.46, w); col(9.32, 9.72, 3.14, 3.48, .5); books(9.36, .215, 3.2, 6, 'x', .196);
    pot(S, 9.6, .445, 3.25, .065, .1, '#a8512c'); leaves(9.6, .53, 3.25, 9, .34, .026, '#3f6b3a', '#c2bd5a', .16); pot(S, 9.42, .445, 3.4, .05, .12, '#ecebe6'); leaves(9.42, .55, 3.4, 14, .17, .007, '#6f9b4a', '#b9c98a', 1.1);
    for (const x of [9.46, 9.77]) for (const z of [2.74, 3.08]) box(P, x - .01, 0, z - .01, x + .01, 1.0, z + .01, WHITE); box(P, 9.45, 1.0, 2.73, 9.78, 1.015, 3.09, WHITE); for (let i = 0; i < 4; i++) box(S, 9.46, .08 + i * .23, 2.755, 9.77, .28 + i * .23, 3.065, '#3a3d44', .014, 2); blob(S, 9.6, 1.05, 2.9, .12, .05, .14, '#6d7a80', { amp: .2 }); col(9.44, 9.79, 2.72, 3.1, 1.05);
  }
  // подъёмный стол, два монитора, системный блок, барный стул: со слов Дениса, фото нет.
  // dk, dx едут вместе со столешницей (y=0 её верх), dc это провода от пола до столешницы, они тянутся по высоте
  const bar = { G: new Batch(), P: new Batch(), S: new Batch() };
  const dk = new Batch(), dx = new Batch(), dc = new Batch(), LOW = .74, HIGH = 1.11, BLK = '#1a1b1e'; {
    for (const z of [1.09, 1.93]) { box(P, 9.14, 0, z - .035, 9.74, .03, z + .035, BLK, .008); box(P, 9.42, .03, z - .04, 9.5, .6, z + .04, BLK, .006); box(dk, 9.43, -.66, z - .031, 9.49, -.062, z + .031, '#3a3c41'); }
    box(dk, 9.41, -.062, 1.03, 9.51, -.028, 1.99, BLK); box(dk, 9.1, -.028, .8, 9.78, 0, 2.2, '#202125', .006, 2);
    box(dk, 9.098, -.05, 1.9, 9.17, -.028, 2.03, '#0f1012', .004); box(dk, 9.0965, -.044, 1.945, 9.099, -.033, 1.975, '#cfe6ea'); for (const z of [1.915, 1.93, 1.99, 2.005]) box(dk, 9.096, -.042, z - .004, 9.099, -.035, z + .004, '#8c9094'); // пульт
    box(dk, 9.14, 0, 1.12, 9.44, .003, 1.98, '#3b3e45', .001);
    for (const [z, a, id] of [[1.17, .15, 0], [1.81, -.15, 1]]) { at(9.6, 0, z, -PI / 2 + a, () => { box(dk, -.12, 0, -.09, .12, .01, .09, BLK, .004); box(dk, -.025, .01, -.045, .025, .44, -.02, BLK, .005); box(dk, -.3, .26, -.02, .3, .62, .012, '#121315', .005); at(0, .442, .0132, 0, () => decal(dx, .585, .335, id ? SCR.gallery : SCR.comfy, 2048)); });
      tube(dk, [[9.655, .34, z], [9.72, .16, z + .03], [9.74, .012, z + .06], [9.788, .004, z + .08], [9.789, -.1, z + .07]], .0035, '#0d0d0f', 18, 5); }
    at(9.29, .003, 1.4, -PI / 2 + .05, () => { box(dk, -.18, 0, -.065, .18, .016, .065, '#111214', .004); for (let j = 0; j < 5; j++) for (let i = 0; i < 14; i++) box(dk, -.168 + i * .0242, .016, -.057 + j * .0232, -.148 + i * .0242, .022, -.038 + j * .0232, (i + j) % 11 ? '#2c2e33' : '#7d5bd0'); });
    at(9.28, .003, 1.76, .1, () => surf(dk, (u, v) => { const [a, d] = se(u * TAU, 2.3), q = v * PI / 2; return [a * cos(q) * .052, sin(q) * .032, d * cos(q) * .03]; }, 14, 6, '#17171a', true)); tube(dk, [[9.33, .012, 1.76], [9.42, .008, 1.73], [9.54, .006, 1.79], [9.7, .006, 1.7]], .002, '#0d0d0f', 16, 4);
    mug(9.24, 0, .93, '#e8e6e0', dk); cyl(dk, 9.36, 0, .115, .9, .03, .034, '#9fb6bd', 14); at(9.27, 0, 2.09, .25, () => { box(dk, -.075, 0, -.05, .075, .014, .05, '#c8452f', .002); rod(dk, [-.06, .0175, .02], [.07, .0175, -.02], .0035, '#d9a736', 6); }); at(9.5, 0, .88, .4, () => box(dk, -.036, 0, -.075, .036, .009, .075, '#0e0f11', .003));
    at(9.43, 0, 2.13, .3, () => { tube(dk, [[-.075, .035, 0], [-.07, .13, 0], [0, .172, 0], [.07, .13, 0], [.075, .035, 0]], .008, '#e6e4de', 16, 6); for (const q of [-1, 1]) put(dk, new THREE.TorusGeometry(.024, .014, 7, 12), mat4(q * .075, .038, 0, PI / 2), '#cfccc4'); });
    for (const [dz, k] of [[0, '#0d0d0f'], [.02, '#25262a'], [-.02, '#0d0d0f']]) tube(dc, [[9.74, .965, 1.5 + dz * 4], [9.72, .7, 1.52 + dz * 3], [9.755, .4, 1.5 - dz * 2], [9.735, .1, 1.52 + dz], [9.7, .037, 1.5 + dz]], .004, k, 22, 5);
    box(P, 9.665, 0, 1.36, 9.725, .038, 1.66, '#e6e4de', .006); tube(P, [[9.7, .025, 1.655], [9.72, .02, 1.7], [9.762, .008, 1.82], [9.762, .008, 2.0], [9.762, .008, 2.15], [9.765, .012, 2.24], [9.77, .06, 2.3]], .004, '#dedbd4', 24, 5);
    box(P, 9.31, .012, .815, 9.73, .45, 1.008, '#141518', .008); for (const x of [9.35, 9.69]) box(P, x - .02, 0, .83, x + .02, .012, .99, '#0b0b0c'); at(9.52, .23, 1.0095, 0, () => decal(X, .39, .41, [2 * 2048 + 1, 0, 2046, 2048], 2048)); for (let i = 0; i < 9; i++) box(P, 9.307, .06 + i * .04, .84, 9.311, .075 + i * .04, .985, '#2b2d32');
    tube(P, [[9.728, .3, .9], [9.765, .25, .95], [9.765, .03, 1.1], [9.75, .008, 1.25], [9.7, .03, 1.37]], .004, '#0d0d0f', 20, 5);
    { const { G, P, S } = bar;
    const [x, z] = [8.25, 1.15], CR = '#8d9499'; loft(G, [[0, x, z, .205, .205], [.008, x, z, .205, .205], [.02, x, z, .16, .16], [.034, x, z, .06, .06], [.05, x, z, .034, .034], [.34, x, z, .034, .034], [.34, x, z, .024, .024], [.6, x, z, .024, .024]], CR, 32); cyl(P, x, .59, .612, z, .07, .1, '#1c1c1f', 18);
    put(G, new THREE.TorusGeometry(.12, .009, 8, 28), mat4(x - .1, .27, z, 0, PI / 2), CR); loft(P, [[.61, x, z, 0, 0], [.612, x, z, .165, .165], [.655, x, z, .17, .17], [.675, x, z, .145, .145], [.689, x, z, 0, 0]], '#1c1c1f', 24); rod(P, [x, .6, z + .05], [x + .02, .585, z + .19], .006, '#17181a', 6);
    surf(S, (u, v) => { const t = u * TAU, a = v * PI * .56, l = .006 * sin(t * 5 + 1) * v; return [x + cos(t) * (.198 * sin(a) + l), .63 + .062 * pow(max(0, cos(a)), .6) - .05 * smooth(.8, 1, v), z + sin(t) * (.198 * sin(a) + l)]; }, 40, 12, '#f1eee8', true); // бархатная накидка с ворсом по краю
    for (let i = 0; i < 420; i++) { const t = R(0, TAU), a = sqrt(R()) * PI * .54, r = .198 * sin(a), y = .63 + .062 * pow(max(0, cos(a)), .6) - .02 * smooth(1.3, 1.7, a), k = .55 * sin(a); surf(S, (u, v) => [x + cos(t) * (r - .003 + v * .02 * k) - sin(t) * (u - .5) * .011 * (1 - v), y - .003 + v * (.017 - .02 * k), z + sin(t) * (r - .003 + v * .02 * k) + cos(t) * (u - .5) * .011 * (1 - v)], 1, 1, i % 3 ? '#f6f4ef' : '#e4e0d8'); }
    col(x - .19, x + .19, z - .19, z + .19, .68); top(x - .17, x + .17, z - .17, z + .17, .68);
    }
    at(9.788, 1.6, 2.47, -PI / 2, () => frame(.36, .48, '#1b1b1d', 'art', .01, .016)); loft(G, [[0, 9.58, 2.4, 0, 0], [0, 9.58, 2.4, .09, .09], [.27, 9.58, 2.4, .115, .115], [.27, 9.58, 2.4, .11, .11], [.012, 9.58, 2.4, .086, .086], [.012, 9.58, 2.4, 0, 0]], '#d9d8d4', 20); for (const [a, b, c] of [[9.55, .012, 2.38], [9.61, .012, 2.42], [9.548, .012, 2.437]]) crumple(a, b, c, .032); crumple(9.32, 0, 2.42, .03);
    blob(S, 7.52, .1615, 1.0, .17, .19, .13, '#2b2e35', { amp: .1 }); tube(S, [[7.42, .3, 1.12], [7.4, .2, 1.19], [7.44, .03, 1.2], [7.47, .012, 1.3], [7.55, .012, 1.24]], .011, '#17181b', 16, 5);
  }
  const lift = new THREE.Group(), wires = new THREE.Group(), deskC = { x0: 9.1, x1: 9.79, z0: .8, z1: 2.2, y0: YF, y1: YF + HIGH }, deskS = top(9.1, 9.79, .8, 2.2, HIGH); colliders.push(deskC);
  {
    const y1 = ceilH(.6) - .13; rod(P, [7.241, y1 - .008, .64], [9.799, y1 - .008, .64], .007, '#d9d6ce', 8); curtain(C, 7.32, 7.72, .06, y1, .64, '#0f333d', { p: 6, amp: .03 }); curtain(C, 9.14, 9.66, .06, y1, .64, '#0f333d', { p: 6, amp: .035, s: 3 }); curtain(T, 7.72, 8.12, .1, y1, .62, '#ffffff', { p: 6, amp: .02 });
    const { b, l } = glow.vlad, yc = ceilH(l.z); cyl(G, l.x, yc - .03, yc, l.z, .05, .05, WHITE); rod(P, [l.x, yc - .3, l.z], [l.x, yc, l.z], .004, '#ddd'); ball(b, l.x, yc - .42, l.z, .15, .135, .15, '#fff', 24, 16);
  }

  // ================= ПРИХОЖАЯ =================
  { // реечная вешалка на стене z=6.61: IMG_6109, IMG_0044
    const c = '#a8692c', c2 = '#b87a38', z = 6.61, a = 1.62, e = 3.1; for (const x of [a + .1, (a + e) / 2, e - .1]) box(P, x - .025, .72, z - .022, x + .025, 1.86, z - .002, c); for (let i = 0; i < 19; i++) box(P, a, .76 + i * .055, z - .036, e, .785 + i * .055, z - .022, i % 3 ? c2 : c); for (const y of [1.2, 1.78]) { box(P, a, y, z - .05, e, y + .09, z - .02, c2, .004); for (let i = 0; i < 8; i++) { const x = a + .1 + i * .183; tube(G, [[x, y + .05, z - .05], [x, y + .02, z - .1], [x, y + .055, z - .13]], .005, '#c9a24c', 8, 5); tube(G, [[x, y + .06, z - .05], [x, y + .09, z - .08], [x, y + .13, z - .085]], .004, '#c9a24c', 6, 5); } }
    for (const x of [a + .14, (a + e) / 2, e - .14]) { box(P, x - .014, 1.932, z - .29, x + .014, 1.959, z - .002, c); rod(P, [x, 1.86, z - .02], [x, 1.934, z - .1], .009, c, 5); } for (let i = 0; i < 5; i++) rod(P, [a + .06, 1.97, z - .04 - i * .058], [e - .06, 1.97, z - .04 - i * .058], .011, c2, 8); // полка для шапок сразу над крючками: IMG_0044, IMG_6109
    // куртки за ворот на крючках, каждая своей длины; дальше к общей место свободно, видно букву «М»: IMG_0044, IMG_4115
    [[1.86, { c: '#d3c6a8', len: .84, puff: 6, zip: '#efe9da', th: .07, nv: 25 }], [2.02, { c: '#323b58', len: .7, puff: 7, hood: 1, zip: '#8d929a', th: .065, nv: 22 }], [2.18, { c: '#27355a', len: .74, zip: '#11131a', hood: 1 }], [2.33, { c: '#2e3036', len: .8, zip: '#b9bcc0' }], [2.48, { c: (u, v) => (Math.round(u * 32) + Math.round(v * 18)) % 2 ? '#5d5f63' : '#7b7d80', len: 1.0 }]].forEach(([x, o], i) => at(x, 1.862, z - .175, [.7, .65, .6, .48, .3][i], () => garment(S, G, { nu: 26, nv: 14, w: .125, th: .062, sl: .56, sr: .95, hanger: 0, hook: 1, ...o })));
    at(2.82, 1.2, z - .15, -.2, () => { surf(S, (u, v) => { const [p, d] = se(u * TAU, 3), k = v * v; return [p * .15 * (1 + .04 * sin(v * 7)), -.2 - v * .36, d * (.014 + .035 * k) + .012 * sin(p * 9 + v * 4)]; }, 20, 8, '#e6decb', true); for (const q of [-1, 1]) tube(S, [[-.08, -.2, q * .012], [-.05, -.06, q * .01], [0, .045, .01], [.05, -.06, q * .01], [.08, -.2, q * .012]], .006, '#ddd4bf', 12, 5); }); // светлая сумка
    at(1.79, .76, z - .155, 0, () => { const g = '#59645a'; loft(S, [[0, 0, 0, 0, 0, 3], [0, 0, 0, .13, .07, 3.2], [.06, 0, 0, .145, .085, 3.2], [.28, 0, 0, .14, .08, 3], [.38, 0, .01, .1, .055, 2.6], [.41, 0, .015, 0, 0]], g, 24); loft(S, [[.04, 0, -.075, 0, 0, 3], [.04, 0, -.075, .1, .03, 3], [.2, 0, -.075, .1, .032, 3], [.215, 0, -.07, 0, 0]], '#475047', 18); tube(P, [[-.1, .213, -.105], [0, .218, -.108], [.1, .213, -.105]], .003, '#c9b04a', 8, 4); tube(S, [[-.03, .4, .02], [-.02, .47, .03], [.02, .47, .03], [.03, .4, .02]], .007, '#2f352f', 8, 5); }); // рюкзак
    cap(S, 2.47, 1.981, 6.46, PI + .5, '#b8261f', '#8f1a16'); blob(S, 2.8, 2.0215, 6.455, .12, .05, .09, '#23262e', { amp: .15 }); blob(S, 2.1, 2.017, 6.455, .14, .045, .085, '#6d6a60', { amp: .2 }); col(1.62, 3.1, 6.36, 6.61, 2.05, .7);
    { const k = '#26262a', RW = (u, v) => v > .22 && v < .72 ? '#ece8e2' : '#9c1f2a', wh = (u, v) => v < .1 ? '#2f5f4a' : '#eeece6'; // ботинки, шлёпанцы, белые кроссовки, красно-белые: IMG_0044
      shoe(S, 2.06, 6.4, PI - .25, k, '#5a4836', { boot: .17, lace: '#8a8378' }); shoe(S, 2.21, 6.38, PI + .3, k, '#5a4836', { boot: .165, lace: '#8a8378' }); slipper(S, 2.37, 6.36, PI - .3, '#2b2c31', '#6a6c74'); slipper(S, 2.5, 6.4, PI + .15, '#2b2c31', '#6a6c74'); shoe(S, 2.64, 6.36, PI - .5, wh, '#f2f1ec', { lace: '#d8d5cd' }); shoe(S, 2.79, 6.42, PI + .1, wh, '#f2f1ec', { lace: '#d8d5cd' }); shoe(S, 2.95, 6.4, PI + .2, RW, '#efece6', { lace: '#17171a' }); shoe(S, 3.09, 6.41, PI - .1, RW, '#efece6', { lace: '#17171a' }); }
    loft(S, [[0, 1.57, 6.52, .055, .055], [.62, 1.57, 6.52, .055, .055], [.62, 1.57, 6.52, .035, .035], [.6, 1.57, 6.52, .012, .012]], '#6fae3c', 20); // коврик для йоги
  }
  { // щиток, зеркало в бамбуке, буква М, домофон: IMG_0082, IMG_2840, IMG_3807, IMG_9269
    box(P, 3.2, 1.5, 6.52, 3.5, 1.95, 6.609, '#eceeee', .006); at(3.35, 1.725, 6.5195, PI, () => decal(A, .27, .405, PIC.meter)); box(P, 3.205, 1.51, 6.516, 3.21, 1.94, 6.522, '#b9bdbd');
    at(3.9, 1.47, 6.6, PI, () => { for (const q of [-1, 1]) box(P, q * .214 - .005, -.31, -.008, q * .214 + .005, .31, .008, '#a8823f'); decal(A, .42, .62, PIC.mirror); box(P, -.21, -.31, -.008, .21, .31, -.001, '#9aa3a0'); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) rod(P, [-.235, q * (.315 + i * .013), .006], [.235, q * (.315 + i * .013), .006], .0075, i % 2 ? '#b98540' : '#a56f2e', 7); });
    at(4.125, 1.62, 6.33, -PI / 2, () => { cur.scale(V([.88, .88, 1])); const c = '#f1e6cf', w = .062, d = .016; for (const [x0, y0, x1, y1] of [[-.15, -.2, -.15, .2], [.15, -.2, .15, .2], [-.15, .19, 0, -.06], [.15, .19, 0, -.06]]) { const L = Math.hypot(x1 - x0, y1 - y0) + .02; at((x0 + x1) / 2, (y0 + y1) / 2, .006 + (x0 !== x1 ? .001 : 0), 0, () => box(P, -w / 2, -L / 2, -d, w / 2, L / 2, d, c, .002), 0, -Math.atan2(x1 - x0, y1 - y0)); } for (let i = 0; i < 7; i++) tube(P, [[.12, .1, .02], [.02 - i * .02, .24 + i * .01, .05], [-.05 - i * .025, .27 - i * .02, .04]], .0018, '#b89a62', 8, 3); }, 0, .5);
    at(1.31, 1.47, 5.5215, 0, () => { box(G, -.045, -.11, 0, .045, .11, .025, '#e9e7e0', .008, 2); box(G, -.026, -.105, .025, .026, .105, .055, '#f1efe9', .018, 3); tube(P, [[0, -.1, .035], [.03, -.22, .04], [.0, -.3, .03], [-.03, -.22, .03], [-.02, -.11, .02]], .004, '#eceae4', 20, 5); tube(P, [[0, .11, .01], [.002, .3, .004], [-.002, .5, .004], [-.005, .562, .006], [-.05, .572, .008], [-.12, .57, .01]], .003, '#eceae4', 16, 4); }); // на правом откосе ниши: IMG_8883
    for (const x of [1.66, 1.74, 1.82]) tube(G, [[x, 1.56, 5.352], [x, 1.52, 5.385], [x, 1.55, 5.4]], .003, '#b98a4a', 8, 5); for (const [x, dy] of [[1.74, 0], [1.752, .012], [1.728, .006]]) { rod(G, [x, 1.524 - dy, 5.386], [x + (x - 1.74), 1.43 - dy, 5.38], .004, '#b9bcc0', 6); } box(P, 1.725, 1.4, 5.374, 1.757, 1.45, 5.386, '#1a1a1c', .005); // ключница: IMG_8883
    dome('hall'); blob(S, 3.88, .119, 6.42, .15, .14, .12, '#c9b58e', { amp: .12 }); tube(S, [[3.8, .2, 6.42], [3.82, .32, 6.43], [3.9, .33, 6.42], [3.96, .19, 6.42]], .008, '#b8a27a', 12, 5); // сумка для продуктов
  }
  // ================= КОРИДОРЧИК =================
  const tbar = [7.62, 2.2]; { // турник враспор между стенами над дверью Дениса: IMG_2899
    const [x, y] = tbar, k = '#141416'; rod(G, [x, y, 5.15], [x, y, 5.93], .0155, '#c6cacd', 16); rod(G, [x, y, 5.86], [x, y, 6.59], .019, '#b4b9bd', 16); rod(G, [x, y, 5.84], [x, y, 5.9], .024, k, 16);
    for (const [a, b] of [[5.131, 5.155], [6.585, 6.609]]) rod(P, [x, y, a], [x, y, b], .034, k, 20); for (const [a, b] of [[5.22, 5.5], [6.2, 6.48]]) rod(S, [x, y, a], [x, y, b], .0245, k, 14); }
  // найденный дорожный конус, из которого сделали светильник: IMG_4794; стоит в прихожей (Денис) и горит по умолчанию
  const cone = [3.5, 6.4], coneUv = []; at(cone[0], 0, cone[1], .12, () => {
    box(P, -.165, 0, -.165, .165, .018, .165, '#17150f', .008); box(P, -.158, .016, -.158, .158, .034, .158, '#d98a12', .01, 2);
    const pr = [[.034, .092], [.05, .088], [.5, .043], [.508, .038], [.51, 0]];
    surf(cn, (u, v) => { const [y, q] = pr[Math.round(v * 4)], t = u * TAU; coneUv.push(u, min(1, (y - .034) / .47)); return [cos(t) * q, y, sin(t) * q]; }, 36, 4, '#fff', true); });
  tube(P, [[3.6, .012, 6.555], [3.7, .006, 6.575], [3.85, .006, 6.58], [4.0, .006, 6.575], [4.115, .02, 6.58]], .0035, '#15130f', 24, 5); col(cone[0] - .17, cone[0] + .17, cone[1] - .17, cone[1] + .17, .5);
  // ================= КЛАДОВКА =================
  { const x0 = 8.765, x1 = 9.785, z0 = 6.315, z1 = 6.592, c = '#a07a4c', K = '#b98f5c', TY = [.62, 1.03, 1.44, 1.85]; // полки по правой от входа стене (Денис)
    for (const y of TY) box(P, x0, y, z0, x1, y + .022, z1, c); for (const x of [x0, x1 - .03]) for (const z of [z0, z1 - .03]) box(P, x, z > 6.5 ? .08 : 0, z, x + .03, 2.12, z + .028, '#8a6438');
    const it = (i, x, w, h, k, d = .25, a = 0) => at(x, TY[i] + .0222, 6.45, a, () => { box(P, -w / 2, 0, -d / 2, w / 2, h, d / 2, k, .004); if (k === K) { box(P, -.03, h - .0005, -d / 2, .03, h + .0008, d / 2, '#d9c08c'); box(P, w * .12, h * .3, -d / 2 - .001, w * .38, h * .62, -d / 2 + .001, '#e9e2cf'); } });
    it(0, 9.0, .36, .27, K); it(0, 9.36, .28, .19, '#d8d3c6', .24, .06); at(9.36, TY[0] + .213, 6.45, -.08, () => box(P, -.12, 0, -.1, .12, .13, .1, '#8c3b2c', .004)); for (let i = 0; i < 5; i++) { const x = 8.85 + i * .1; cyl(G, x, TY[1] + .022, TY[1] + .165, 6.43 + (i % 2) * .03, .042, .042, pick(['#9a4a2a', '#7f8a3c', '#c98a34', '#b9c4bc']), 14); cyl(G, x, TY[1] + .165, TY[1] + .18, 6.43 + (i % 2) * .03, .044, .044, '#c9b04a', 14); }
    it(1, 9.55, .36, .26, K, .25, -.05); at(9.73, TY[0] + .022, 6.51, PI, () => books(0, 0, 0, 4)); it(2, 9.02, .4, .28, '#5f7f9b', .26); it(2, 9.42, .3, .2, K, .24, .07); blob(S, 9.67, TY[2] + .022 + .06, 6.45, .085, .07, .1, '#a8a294', { amp: .18 });
    loft(P, [[TY[3] + .022, 9.05, 6.45, 0, 0], [TY[3] + .022, 9.05, 6.45, .1, .09], [TY[3] + .17, 9.05, 6.45, .17, .125], [TY[3] + .17, 9.05, 6.45, .163, .118], [TY[3] + .03, 9.05, 6.45, .095, .085], [TY[3] + .03, 9.05, 6.45, 0, 0]], '#2f63b0', 26); it(3, 9.47, .42, .2, K, .25, -.04); // синий таз: IMG_6116
    at(9.06, 0, 6.45, PI, () => { box(G, -.23, .06, -.12, .23, .575, .12, '#26486b', .05, 3); for (let i = 0; i < 6; i++) box(P, -.17 + i * .064, .1, .118, -.15 + i * .064, .54, .125, '#1f3c5a', .003); for (const q of [-1, 1]) cyl(P, q * .17, 0, .062, 0, .025, .025, '#151515', 10); tube(P, [[-.07, .565, 0], [-.06, .584, 0], [.06, .584, 0], [.07, .565, 0]], .007, '#151515', 10, 6); }); // чемодан
    at(9.53, 0, 6.42, PI / 2, () => { loft(G, [[.05, 0, 0, .1, .15, 3], [.08, 0, 0, .14, .19, 3], [.2, 0, 0, .14, .19, 2.8], [.27, 0, -.02, .1, .13, 2.5], [.29, 0, -.02, 0, 0]], '#a3262a', 26); for (const q of [-1, 1]) at(q * .135, .075, -.08, 0, () => put(P, new THREE.CylinderGeometry(.075, .075, .025, 18), mat4(0, 0, 0, 0, 0, PI / 2), '#1a1a1c')); tube(P, [[0, .2, .16], [.02, .31, .17], [.04, .36, .02], [-.02, .32, -.1], [-.07, .285, -.04], [-.04, .3, .06]], .017, '#2a2a2d', 30, 7); }); // пылесос
    col(8.75, 9.8, 6.3, 6.61, 2.12);
    const { b, l } = glow.closet, y = ceilH(l.z); rod(P, [l.x, y - .3, l.z], [l.x, y, l.z], .003, '#222', 5); cyl(P, l.x, y - .35, y - .3, l.z, .018, .016, '#1c1c1c', 10); ball(b, l.x, y - .385, l.z, .03, .038, .03, '#fff', 14, 10); }

  // ================= САНУЗЕЛ (фото нет, по чертежу) =================
  const W2 = '#f2f3f0', CH = '#b9c0c4';
  { const cx = 2.235, cz = 3.475, rx = .75, rz = .355; // ванна вдоль стены кухни
    loft(G, [[.0, cx, cz, rx - .02, rz - .02, 14], [.52, cx, cz, rx - .01, rz - .01, 14], [.55, cx, cz, rx, rz, 14], [.575, cx, cz, rx, rz, 14], [.58, cx, cz, rx - .02, rz - .02, 12], [.575, cx, cz, rx - .07, rz - .06, 6], [.5, cx, cz, rx - .09, rz - .075, 5], [.25, cx + .01, cz, rx - .14, rz - .1, 4], [.17, cx + .02, cz, rx - .22, rz - .15, 3.4], [.155, cx + .02, cz, 0, 0]], W2, 64); cyl(G, 1.78, .16, .1705, cz, .025, .025, CH);
    for (const [a, b, c, d] of [[1.48, 1.58, 3.11, 3.84], [2.9, 2.99, 3.11, 3.84], [1.48, 2.99, 3.11, 3.2], [1.48, 2.99, 3.76, 3.84]]) { col(a, b, c, d, .58); top(a, b, c, d, .58); } top(1.58, 2.9, 3.2, 3.76, .17);
    at(1.485, .78, cz, PI / 2, () => { rod(G, [-.09, 0, .04], [.09, 0, .04], .022, CH, 12); for (const q of [-1, 1]) { rod(G, [q * .075, 0, 0], [q * .075, 0, .05], .014, CH, 10); ball(G, q * .12, 0, .04, .028, .028, .028, CH, 12, 8); } tube(G, [[0, 0, .05], [0, .015, .12], [0, 0, .19], [0, -.035, .2]], .012, CH, 14, 8); });
    rod(G, [1.52, 1.0, 3.3], [1.52, 1.95, 3.3], .009, CH, 8); tube(G, [[1.52, 1.86, 3.3], [1.58, 1.92, 3.33], [1.66, 1.88, 3.36]], .012, CH, 10, 8); at(1.68, 1.86, 3.365, 0, () => cyl(G, 0, -.02, .015, 0, .055, .02, CH, 20), 0, .5); tube(G, [[1.53, .76, 3.5], [1.6, .6, 3.5], [1.6, .75, 3.36], [1.55, 1.3, 3.31], [1.55, 1.84, 3.31]], .0065, '#a9b0b4', 40, 6);
    rod(G, [1.482, 2.02, 3.88], [3.06, 2.02, 3.88], .011, CH, 8); rod(G, [3.06, 2.02, 3.885], [3.06, 2.02, 3.112], .011, CH, 8); ball(G, 3.06, 2.02, 3.88, .013, .013, .013, CH, 10, 8); curtain(C, 2.5, 2.96, .38, 2.018, 3.88, u => (u * 14 % 1) < .25 ? '#9fbcb6' : '#e4ebe7', { p: 8, amp: .028 });
    for (const [x, c, h] of [[2.55, '#4f8f8a', .19], [2.64, '#e8e3d2', .16], [2.72, '#c4794a', .2]]) jar(x, .581, 3.152, .024, h, c); }
  // умывальник прямо у двери, на стенке короба x=3.30 (Денис)
  const SK = [4.6024, 0, 9.105, PI], SKX = V([.88, 1, 1]), tap = [3.09, .93, 4.935]; at(...SK, () => { cur.scale(SKX); // раковина и зеркало; размеры как у стены x=1.48
    const z = 4.17; loft(G, [[0, 1.66, z, .1, .1, 2.4], [.05, 1.66, z, .085, .085, 2.4], [.6, 1.66, z, .075, .075, 2.4], [.72, 1.68, z, .1, .1, 2.4]], W2, 24); loft(G, [[.68, 1.69, z, .1, .12, 2.6], [.76, 1.7, z, .19, .21, 3], [.83, 1.7, z, .22, .25, 3.4], [.85, 1.7, z, .22, .25, 3.4], [.85, 1.7, z, .205, .235, 3.4], [.82, 1.73, z, .15, .19, 2.6], [.74, 1.73, z, .1, .13, 2.3], [.725, 1.73, z, 0, 0]], W2, 36);
    cyl(G, 1.54, .85, .92, z, .02, .018, CH, 14); tube(G, [[1.54, .9, z], [1.58, .965, z], [1.65, .965, z], [1.68, .93, z]], .01, CH, 14, 8); rod(G, [1.54, .93, z], [1.51, .985, z], .007, CH); col(2.91, 3.3, 4.685, 5.185, .86);
    at(1.488, 1.5, z, PI / 2, () => { decal(A, .44, .58, PIC.mirror); box(P, -.23, -.3, -.006, .23, .3, -.001, '#d5dad8'); }); box(G, 1.485, 1.12, z - .24, 1.59, 1.132, z + .24, '#cfdcdb', .003); cyl(G, 1.54, 1.132, 1.23, z + .12, .03, .033, '#bcd0d2', 14); for (const [a, c] of [[.02, '#2f7fb8'], [-.015, '#d8574a']]) { rod(P, [1.54, 1.14, z + .12], [1.54 + a, 1.31, z + .12 + a], .0035, c, 5); } box(P, 1.51, 1.132, z - .16, 1.56, 1.15, z - .06, '#e9e2c9', .006, 2); });
  const wc = [1.8, .6, 4.83]; { // унитаз бачком к стене x=1.48
    const z = 4.83; loft(G, [[0, 1.86, z, .17, .1, 2.6], [.04, 1.86, z, .16, .09, 2.6], [.18, 1.88, z, .15, .085, 2.4], [.3, 1.91, z, .2, .145, 2.4], [.385, 1.92, z, .225, .18, 2.4], [.4, 1.92, z, .225, .18, 2.4], [.4, 1.94, z, .15, .12, 2.2], [.3, 1.93, z, .11, .085, 2.2], [.24, 1.92, z, 0, 0]], W2, 32);
    surf(G, (u, v) => { const t = u * TAU, q = v * TAU; return [1.925 + cos(t) * (.188 + .038 * cos(q)), .412 + .012 * sin(q), z + sin(t) * (.15 + .034 * cos(q))]; }, 34, 6, '#f7f7f4', true); box(G, 1.481, .38, z - .17, 1.702, .76, z + .17, W2, .03, 3); box(G, 1.481, .76, z - .18, 1.71, .79, z + .18, W2, .012, 2); cyl(G, 1.59, .79, .8, z, .025, .025, CH, 16);
    at(1.73, .43, z, PI / 2, () => surf(G, (u, v) => { const [a, d] = se(u * TAU, 2.5); return [a * .178 * v, .2 + d * .205 * v, -.012 * v]; }, 28, 3, '#f7f7f4'), -.02); col(1.48, 2.15, z - .19, z + .19, .8);
    at(1.485, .72, 5.17, PI / 2, () => { rod(G, [.07, .02, -.004], [.07, .02, .064], .005, CH); rod(G, [-.03, .02, .06], [.07, .02, .06], .005, CH); put(S, new THREE.CylinderGeometry(.052, .052, .095, 20), mat4(.02, 0, .062, 0, 0, PI / 2), '#f3f0e8'); }); }
  { // полотенца между ванной и унитазом
    rod(G, [1.555, 1.35, 4.05], [1.555, 1.35, 4.65], .008, CH); for (const z of [4.05, 4.65]) rod(G, [1.555, 1.35, z], [1.481, 1.35, z], .008, CH); for (const [z0, z1, c, h] of [[4.08, 4.36, '#7fa6a0', .62], [4.4, 4.62, '#d9b98f', .5]]) surf(S, (u, v) => { const t = v * 2 - 1, y = 1.364 - abs(t) * h; return [1.555 + (t < 0 ? -1 : 1) * .02 * min(1, abs(t) * 10) + .006 * sin(u * 16), y, lerp(z0, z1, u) + .006 * sin(v * 9)]; }, 16, 18, (u, v) => abs(abs(v * 2 - 1) - .85) < .06 ? '#f0ece2' : c);
    // стиральная машина в нише справа от ванны (Денис)
    at(3.86, 0, 4.17, -PI / 2, () => { cur.scale(V([1, 1, 1.09])); box(G, -.298, .012, -.25, .298, .845, .25, '#f1f2f0', .012, 2); for (const q of [-1, 1]) for (const e of [-1, 1]) cyl(P, q * .24, 0, .014, e * .2, .022, .022, '#222', 10);
      box(P, -.28, .725, .25, .28, .83, .2525, '#e2e4e3'); box(P, -.265, .74, .2525, -.09, .815, .256, '#dfe2e1', .001); box(G, .06, .752, .2525, .25, .805, .2545, '#15181b'); box(P, .08, .77, .2545, .13, .788, .2552, '#9fe0e6'); put(G, new THREE.CylinderGeometry(.03, .033, .024, 20), mat4(-.015, .778, .262, 0, PI / 2), '#c4c9cb'); box(P, -.27, .03, .25, .27, .1, .252, '#e2e4e3');
      put(G, new THREE.TorusGeometry(.178, .024, 7, 30), mat4(0, .41, .258), '#b8bec1'); at(0, .41, .25, 0, () => surf(G, (u, v) => { const t = u * TAU, r = .165 * v; return [cos(t) * r, sin(t) * r, .034 * sqrt(max(0, 1 - v * v * .9))]; }, 26, 5, '#2a3338', true)); box(G, .165, .38, .275, .19, .44, .29, '#f1f2f0', .004);
      for (const [x, h, c] of [[.23, .24, '#2f6fb0'], [.14, .19, '#e9e4da']]) { box(G, x - .035, .845, -.02, x + .035, .845 + h, .08, c, .014, 2); cyl(P, x, .845 + h, .875 + h, .03, .018, .018, '#e8763a', 12); } for (const [i, c] of [[0, '#7fa6a0'], [1, '#e8e1d2'], [2, '#c98f7a']]) at(-.13, .845 + i * .038, .06, .06 * (i - 1), () => box(S, -.13, 0, -.1, .13, .038, .1, c, .015, 3)); });
    col(3.58, 4.14, 3.86, 4.48, .85);
    at(-1.08, 0, .16, 0, () => {
    loft(S, [[0, 2.8, 4.06, .13, .13], [.5, 2.8, 4.06, .16, .16], [.5, 2.8, 4.06, .15, .15], [.44, 2.8, 4.06, .14, .14], [.44, 2.8, 4.06, 0, 0]], (u, v) => (Math.round(u * 24)) % 2 ? '#b08a56' : '#c4a06c', 24); blob(S, 2.8, .498, 4.06, .115, .07, .115, '#d3d6d8', { amp: .2 }); }); col(1.56, 1.88, 4.06, 4.38, .52);
    surf(S, (u, v) => { const [a, d] = se(u * TAU, 6), q = 1 - v; return [2.36 + a * .2 * q, .004 + .014 * smooth(0, .12, v), 4.2 + d * .3 * q]; }, 28, 6, '#86a7a3', true); dome('bath'); }

  // ---------- меши ----------
  const mAtlas = std({ map: atlas(), roughness: .6 });
  const mScr = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uMode: { value: 1 }, uMap: { value: screens() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SCREEN }), lampM = c => std({ color: '#efe6d2', roughness: .5, side: D2, emissive: c, emissiveIntensity: 0 });
  const add = (b, m, cast = true, rec = true) => { const o = b.mesh(m, cast, rec); root.add(o); return o; };
  chair.add(chS.mesh(mSoft), chG.mesh(mGloss)); root.add(chair);
  const stool = new THREE.Group();
  stool.add(bar.G.mesh(mGloss), bar.P.mesh(ctx.mats.paint), bar.S.mesh(mSoft)); root.add(stool);
  add(P, ctx.mats.paint); add(S, mSoft); add(G, mGloss); add(T, ctx.mats.cloth, false); add(C, asCloth(std({ vertexColors: true, roughness: .95, side: D2, map: tCloth }))); add(W, mWood); add(K9, mRug, false);
  // полосы снизу вверх: оранжевая, чёрная, оранжевая, чёрная, верхушка; чёрная краска местами стёрта и просвечивает
  const CONE = e => `vec3 pattern(vec2 uv){ float y=uv.y, k=max(smoothstep(.235,.245,y)*(1.-smoothstep(.395,.405,y)),smoothstep(.565,.575,y)*(1.-smoothstep(.735,.745,y)));
    float worn=smoothstep(.60,.78,fbm(uv*vec2(14.,26.),vec2(14.,26.),4))*(y<.5?.5:.2); k*=1.-worn; vec3 o=mix(vec3(1.,.50,.05),vec3(1.,.66,.16),.5+.5*cos((y-.45)*5.)); return ${e ? 'mix(o*(.80+.20*cos((y-.45)*4.)),vec3(.05,.02,.0),k)' : 'mix(vec3(.91,.50,.08),vec3(.09,.075,.06),k)'}; }`;
  const mCone = std({ map: bake(CONE(0), { w: 256, h: 512 }), emissive: '#fff', emissiveMap: bake(CONE(1), { w: 256, h: 512 }), emissiveIntensity: .95, roughness: .55, side: D2 }); cn.t = coneUv; add(cn, mCone, false); woodBatch = null; add(A, mAtlas, false); add(X, mScr, false, false);
  const mScr2 = mScr.clone(); mScr2.uniforms.uMap = mScr.uniforms.uMap; for (const [b, m, g, sh2] of [[dk, std({ vertexColors: true, roughness: .55, side: D2 }), lift, true], [dx, mScr2, lift, false], [dc, ctx.mats.paint, wires, false]]) g.add(b.mesh(m, sh2, sh2)); root.add(lift, wires); lift.position.y = wires.scale.y = HIGH; // Владос работал стоя
  for (const r in glow) { glow[r].m = lampM(glow[r].l.c); add(glow[r].b, glow[r].m, false); }
  const mShade = lampM('#ffc98a'); add(sh, mShade, false);
  // свет торшера считает light.js
  const fl = { pos: [lampAt[0], YF + 1.5, lampAt[1]], color: '#ffc98a', power: .75, room: 'denis', size: .16, shade: true, on: false }; (ctx.lightQueue ??= []).push(fl);
  let coneOn = true; const cl = { pos: [cone[0], YF + .3, cone[1]], color: '#ff9a2e', power: .5, room: 'hall', size: .16, fill: .45, on: true }; (ctx.lightQueue ??= []).push(cl);
  // вода
  const mWater = new THREE.MeshStandardMaterial({ color: '#cfe8f2', transparent: true, opacity: .5, roughness: .05, depthWrite: false }), water = f => { const b = new Batch(); f(b); const m = add(b, mWater, false, false); m.visible = false; return m; };
  const wSink = water(b => at(...SK, () => cur.scale(SKX) && cyl(b, 1.683, .735, .93, 4.17, .006, .008, '#fff', 8))), wBath = water(b => { for (let i = 0; i < 22; i++) { const a = i * 2.4, r = .045 * sqrt(i / 22); rod(b, [1.7 + cos(a) * r, 1.84, 3.37 + sin(a) * r], [1.86 + cos(a) * r * 3, .17, 3.45 + sin(a) * r * 3], .0022, '#fff', 4); } });
  // запотевание зеркала в прихожей
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; { const g = fc.getContext('2d'), q = g.createRadialGradient(64, 64, 8, 64, 64, 62); q.addColorStop(0, 'rgba(240,246,246,.95)'); q.addColorStop(1, 'rgba(240,246,246,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(64, 88); g.bezierCurveTo(20, 58, 46, 32, 64, 52); g.bezierCurveTo(82, 32, 108, 58, 64, 88); g.stroke(); }
  const fog = new THREE.Mesh(new THREE.PlaneGeometry(.34, .34), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fc), transparent: true, opacity: 0, depthWrite: false })); fog.rotation.y = PI; fog.position.set(3.9, 1.54, 6.594); fog.visible = false; root.add(fog); let fogT = 0;

  // самодельная камера на глазке: плата едет с полотном, провод у петель идёт петлёй на косяк и к потолку
  const ed = ctx.doors?.entry; if (ed?.peep) { const k = new Batch(), ld = new Batch(), [px, py, pz] = ed.peep.in.toArray(), T0 = '#141416';
    const GOLD = '#c9a24c', tape = (x, y, z, w, a) => at(x, y, z, 0, () => { const L = (pz + z - .0504) / sin(.8); box(k, -w / 2, -.0085, 0, w / 2, .0085, .0006, T0); for (const q of [-1, 1]) at(q * w / 2, 0, 0, q * .8, () => box(k, q > 0 ? 0 : -L, -.0085, 0, q > 0 ? L : 0, .0085, .0006, T0)); }, 0, a);
    at(px, py, pz, 0, () => {
      // модуль камеры прижат к линзе, от него шлейф к голой плате под глазком
      put(k, new THREE.CylinderGeometry(.0065, .0065, .006, 18), mat4(0, 0, .004, 0, PI / 2), T0); box(k, -.0075, -.0075, .0045, .0075, .0075, .008, '#8f9498'); box(k, -.0055, -.0055, .008, .0055, .0055, .0084, '#5b6064'); box(k, -.0045, -.0175, .0084, .0045, -.004, .0088, '#c47a2a');
      box(k, -.017, -.064, .004, .017, -.009, .0056, '#15303f'); box(k, -.012, -.058, pz > .055 ? -.0088 : 0, .012, -.022, .004, '#3a3a3c');
      box(k, -.009, -.02, .0056, .009, -.0155, .0084, '#e9e6dc'); box(k, -.0095, -.02, .0056, .0095, -.0185, .0088, '#17181a');
      box(k, -.0088, -.0465, .0056, .0088, -.0225, .0086, '#c3c7ca'); box(k, -.0078, -.0455, .0086, .0078, -.0235, .0089, '#d6d9db'); for (let i = 0; i < 3; i++) box(k, -.0055, -.029 - i * .0045, .0089, .0055 - i * .002, -.0275 - i * .0045, .00905, '#83888c'); // экранированный чип
      box(k, -.0088, -.0545, .0056, .0088, -.0475, .0062, '#101113'); for (let i = 0; i < 6; i++) { box(k, -.0075 + i * .0026, -.0535, .0062, -.0068 + i * .0026, -.0485, .0064, GOLD); if (i < 5) box(k, -.0075 + i * .0026, i % 2 ? -.0492 : -.0535, .0062, -.0042 + i * .0026, i % 2 ? -.0485 : -.0528, .0064, GOLD); } // антенна дорожкой
      box(k, .0098, -.017, .0056, .0148, -.012, .0072, '#f3f1e6'); cyl(k, .0123, 0, .0001, 0, .0001, .0001, T0, 3); box(k, .0112, -.0156, .0072, .0134, -.0134, .0076, '#f2cf3a'); for (const [x, y, c] of [[-.0125, -.0135, '#b98a52'], [-.0125, -.0165, '#17181a'], [-.0098, -.0125, '#b98a52'], [.0055, -.0605, '#17181a'], [.001, -.0605, '#b98a52']]) box(k, x - .0012, y - .0008, .0056, x + .0012, y + .0008, .0068, c);
      for (const q of [-1, 1]) { box(k, q * .0145 - .0013, -.058, .0056, q * .0145 + .0013, -.0225, .0082, T0); for (let i = 0; i < 8; i++) { const y = -.025 - i * .0043; box(k, q * .0145 - .0004, y - .0004, .0082, q * .0145 + .0004, y + .0004, .0142, GOLD); } }
      at(-.006, -.0605, .0058, 0, () => decal(ld, .0038, .0038, [3 * 2048 + 1, 0, 2046, 2048], 2048));
      // плата питания ниже и пучок цветных проводов к ней
      at(.05, -.098, -.002, 0, () => { box(k, -.0105, -.0145, -.0062, .0105, .0145, 0, '#3a3a3c'); box(k, -.0115, -.0155, 0, .0115, .0155, .0016, '#1f4f8f'); box(k, -.0045, -.0175, .0016, .0045, -.0105, .0046, '#c3c7ca'); box(k, -.004, -.006, .0016, .003, .001, .0036, T0); box(k, .0045, -.004, .0016, .009, .0035, .0052, '#5d6166'); for (let i = 0; i < 6; i++) ball(k, -.0085 + i * .0034, .0125, .0018, .0013, .0013, .001, '#cfd2d4', 6, 4); }, 0, -.18);
      ['#c8281f', '#17181a', '#e3b51f', '#2c8a3d', '#e9e6dc', '#2a62b8'].forEach((c, i) => { const n = i < 4 ? 1 : -1, y = -.025 - (i < 4 ? i * 2 : 5 + (i - 4) * 2) * .0043, x = n * .0145; box(k, x - .0012, y - .0012, .0095, x + .0012, y + .0012, .0205, T0); const e = [.0416 + i * .0034, -.0842 - i * .0006];
        tube(k, [[x, y, .02], [x + n * .003, y - .001, .027 + (i % 3) * .002], n > 0 ? [.032 + i * .005, y - .004 + (i % 2) * .012, .022 - i * .002] : [-.022 - (i - 4) * .006, -.082 - (i - 4) * .007, .014], n > 0 ? [.047 + i * .004, -.058 - (i % 2) * .006, .01 + (i % 3) * .003] : [.012, -.096 - (i - 4) * .007, .002 + (i - 4) * .003], [e[0], e[1] + (n > 0 ? .008 : -.004), .006], [e[0], e[1], .001]], .0011, c, 26, 5); });
      for (const [x, y, r] of [[-.0175, -.014, .0062], [.0178, -.0105, .0068], [.0085, .0055, .0045], [-.0172, -.061, .0058]]) ball(k, x, y, .002, r, r * .85, r * .7, '#e6dfc8', 9, 6); tape(0, -.0675, .0062, .046, .07); tape(.049, -.112, .003, .034, -.1); });
    // кабель питания вверх по полотну к петлям
    tube(k, [[px + .052, py - .113, pz + .002], [px + .056, py - .128, pz - .004], [px + .082, py - .118, pz - .0062], [px + .084, py - .05, pz - .0062], [px + .05, py + .04, pz - .0062], [px + .005, py + .11, pz - .0062], [px - .03, py + .2, pz - .0062], [px - .1, py + .36, pz - .0062], [px - .27, py + .47, pz - .0062], [.06, 1.984, pz + .002], [.022, 1.99, pz + .003]], .0022, '#e8e6df', 100, 5); for (const [x, y, a] of [[px + .083, py - .06, 1.6], [px - .012, py + .15, 1.95], [px - .1, py + .36, 2.3], [px - .27, py + .47, 2.8]]) at(x, y, pz - .0068, 0, () => { box(k, -.0065, -.018, 0, .0065, .018, .0032, T0); }, 0, a);
    const mk = k.mesh(ctx.mats.paint), ml = ld.mesh(mScr, false, false); mk.name = 'props-rooms-eye'; ed.g.add(mk, ml);
    const J = [1.24, 2.03, 6.394], jb = new Batch(); tube(jb, [J, [1.4, 2.04, 6.394], [1.478, 2.045, 6.39], [1.4845, 2.1, 6.385], [1.4835, 2.3, 6.38], [1.4835, ceilH(6.38) - .045, 6.385]], .0022, '#e8e6df', 30, 5); add(jb, ctx.mats.paint, false);
    // петля у петель тянется за полотном
    const slack = () => { ed.g.updateWorldMatrix(true, false); const w = ed.g.localToWorld(V([.022, 1.99, pz + .003])).toArray(); w[1] -= YF; const m = [0, 1, 2].map(i => (w[i] + J[i]) / 2), b = new Batch(); tube(b, [w, [m[0], min(w[1], J[1]) - .05, min(m[2], 6.385)], J], .0022, '#e8e6df', 12, 5); return b; };
    const loop = add(slack(), ctx.mats.paint, false); let k0 = ed.k; updaters.push(() => { if (ed.k === k0) return; k0 = ed.k; const n = slack().mesh(ctx.mats.paint).geometry; loop.geometry.dispose(); loop.geometry = n; }); }

  // ---------- состояние ламп ----------
  state.floorLamp ??= true;
  const sync = () => { for (const r in glow) glow[r].m.emissiveIntensity = ctx.lobby?.rendering && (r === 'denis' || r === 'vlad') || state.lamps[r] ? 1.6 : 0; mShade.emissiveIntensity = state.floorLamp ? 1.1 : 0; if (fl.on !== !!state.floorLamp) fl.set ? fl.set({ on: !!state.floorLamp }) : fl.on = !!state.floorLamp; }; ctx.on('state', sync); sync();
  let scr = 1; const showScr = () => { mScr.uniforms.uMode.value = scr; }; updaters.push(dt => { mScr2.uniforms.uT.value = mScr.uniforms.uT.value += dt; });

  // ---------- звук ----------
  const audio = () => { const a = ctx.audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); if (a.state === 'suspended') a.resume(); return a; };
  const out = (a, p) => (p ? ctx.sound?.at(p) : ctx.sound?.out) ?? a.destination, W3 = (x, y, z) => ({ x, y: YF + y, z }); // общий выход: громкость, стены, клавиша N
  const note = (f, t0, d = 1.2, v = .12, type = 'triangle', p) => { const a = audio(), t = a.currentTime + t0, g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + d); g.connect(out(a, p)); for (const [k, m, q] of [[1, 1, type], [2, .25, 'sine']]) { const o = a.createOscillator(), w = a.createGain(); o.type = q; o.frequency.value = f * k; w.gain.value = m; o.connect(w).connect(g); o.start(t); o.stop(t + d + .05); } };
  const noise = (d, f0, f1, v, p) => { const a = audio(), n = a.createBufferSource(), B = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), c = B.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; n.buffer = B; n.loop = true; const q = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime; q.type = 'bandpass'; q.Q.value = .6; q.frequency.setValueAtTime(f0, t); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .15); n.connect(q).connect(g).connect(out(a, p)); n.start();
    if (d) { q.frequency.linearRampToValueAtTime(f1, t + d); g.gain.linearRampToValueAtTime(.0001, t + d); n.stop(t + d + .1); } return () => { const e = a.currentTime; g.gain.cancelScheduledValues(e); g.gain.setValueAtTime(v, e); g.gain.linearRampToValueAtTime(.0001, e + .25); n.stop(e + .3); }; };

  // ---------- предметы для занятий героев: ctx.tools ----------
  // can, wrench, brush: начало в точке хвата, ручка вдоль X, верх +y, userData.tip = рабочий конец; box: начало на полу; easel: { g, x, z, yaw, stand, canvas, progress(0..1) }, y от пола
  { woodBatch = null; const tools = ctx.tools = {}, tool = (name, tip, f, parent = root) => { const b = new Batch(), g = new THREE.Group(); f(b); g.add(b.mesh(mGloss)); g.name = 'tool-' + name; g.visible = false; g.userData.tip = tip; parent.add(g); return tools[name] = g; }, CH = '#b9c0c4';
    tool('can', [0, -.045, .27], b => { const c = '#4f7f6a'; // лейка 1,5 л: перекладина ручки вдоль X, носик к +z
      loft(b, [[-.225, 0, 0, 0, 0], [-.225, 0, 0, .066, .066], [-.215, 0, 0, .069, .069], [-.08, 0, 0, .064, .064], [-.074, 0, 0, .067, .067], [-.074, 0, 0, .06, .06], [-.21, 0, 0, .06, .06], [-.21, 0, 0, 0, 0]], c, 20);
      tube(b, [[-.062, -.085, 0], [-.066, -.03, 0], [-.045, 0, 0], [0, .002, 0], [.045, 0, 0], [.066, -.03, 0], [.062, -.085, 0]], .0075, c, 20, 8); tube(b, [[0, -.195, .055], [0, -.17, .11], [0, -.1, .18], [0, -.055, .25]], .011, c, 14, 9);
      rod(b, [0, -.062, .24], [0, -.045, .27], .012, '#b98a4a', 14, .028); rod(b, [0, -.078, .055], [0, -.115, .165], .004, c, 6); });
    const ringY = (r0, r1, x, a0, a1, h) => { const p = new THREE.Shape(); p.absarc(0, 0, r1, a0, a1, false); p.absarc(0, 0, r0, a1, a0, true); return [new THREE.ExtrudeGeometry(p, { depth: h, bevelEnabled: false, curveSegments: 18 }), mat4(x, h / 2, 0, 0, PI / 2)]; };
    tool('wrench', [.158, 0, .012], b => { box(b, -.125, -.0045, -.0095, .1, .0045, .0095, CH, .003); box(b, -.085, -.0052, -.0045, .06, .0052, .0045, '#8d9499'); // разводной ключ, зев на +X
      put(b, ...ringY(.006, .0125, -.128, 0, TAU, .009)); const jaw = (p, h, c) => { const q = new THREE.Shape(); p.forEach(([x, z], i) => i ? q.lineTo(x, -z) : q.moveTo(x, -z)); put(b, new THREE.ExtrudeGeometry(q, { depth: h, bevelEnabled: false }), mat4(0, -h / 2, 0, 0, -PI / 2), c); };
      jaw([[.085, -.0095], [.105, -.026], [.16, -.021], [.165, -.006], [.128, -.004], [.124, .02], [.108, .026], [.085, .0095]], .013, CH); jaw([[.127, .011], [.166, .013], [.158, .027], [.126, .031], [.108, .027], [.108, .02], [.126, .02]], .011, '#a9b0b4'); // губка на +z двигается червяком
      rod(b, [.103, 0, .004], [.121, 0, .004], .0072, '#8d9499', 12); for (let i = 0; i < 4; i++) rod(b, [.1045 + i * .0045, 0, .004], [.106 + i * .0045, 0, .004], .0082, CH, 12); });
    tool('brush', [.112, 0, 0], b => { rod(b, [-.15, 0, 0], [-.03, 0, 0], .0022, '#a8482e', 8, .0048); rod(b, [-.03, 0, 0], [.055, 0, 0], .0048, '#a8482e', 8, .0036); rod(b, [.055, 0, 0], [.085, 0, 0], .0042, CH, 10, .0048); // ворс на +X
      at(.085, 0, 0, 0, () => { put(b, new THREE.SphereGeometry(1, 10, 8), mat4(.007, 0, 0).scale(V([.02, .0045, .0058])), (u, v) => '#c98a4a'); ball(b, .019, 0, 0, .0095, .003, .0042, '#3d6f9e', 8, 6); }); });
    tool('box', [0, .245, 0], b => { const c = '#a8261f', d = '#7d1a16'; box(b, -.21, .006, -.1, .21, .15, .1, c, .006); box(b, -.214, .152, -.104, .214, .19, .104, c, .008, 2); box(b, -.212, .147, -.102, .212, .155, .102, d); for (const q of [-1, 1]) { box(b, q * .17 - .015, 0, -.095, q * .17 + .015, .008, .095, '#1b1b1d'); box(b, q * .13 - .017, .125, .098, q * .13 + .017, .175, .108, CH, .003); rod(b, [q * .085, .188, 0], [q * .085, .232, 0], .005, CH, 8); }
      rod(b, [-.095, .234, 0], [.095, .234, 0], .0105, '#1b1b1d', 12); for (let i = 0; i < 3; i++) box(b, -.19, .035 + i * .028, .0995, .19, .039 + i * .028, .102, d); }, ctx.scene).position.set(9.3, YF, 2.6);

    // мольберт: лицом к −x, между столом Владоса и комодом; художник стоит на stand
    const X0 = 9.56, Z0 = 2.47, CW = .4, CH2 = .5, K = .1325, fz = y => .2 - K * y, cy = 1.18, cz = fz(cy) + .022, E = new Batch(), g = new THREE.Group(), w = '#b58a56', w2 = '#a47a48';
    for (const q of [-1, 1]) { rod(E, [q * .2, 0, .2], [q * .03, 1.64, fz(1.64)], .0125, w, 6); ball(E, q * .2, .008, .2, .014, .008, .014, '#2a2420', 6, 4); } rod(E, [0, 0, -.2], [0, 1.6, fz(1.6) - .02], .0125, w2, 6); rod(E, [-.165, .32, fz(.32)], [.165, .32, fz(.32)], .009, w2, 6);
    at(0, 0, .2, 0, () => { box(E, -.016, .6, -.012, .016, 1.62, .006, w); box(E, -.24, .905, -.006, .24, .923, .075, w); box(E, -.24, .923, .067, .24, .938, .075, w2); box(E, -.045, 1.437, .004, .045, 1.462, .045, w2); box(E, -CW / 2, .928, .012, CW / 2, 1.432, .032, '#e4ddcc'); // холст на подрамнике
      for (const [x, c] of [[-.2, '#3d6f9e'], [-.165, '#d9a441'], [-.13, '#a8482e']]) { rod(E, [x, .932, .036], [x + .004, .932, .062], .006, '#d9d9d6', 8, .007); rod(E, [x + .004, .932, .062], [x + .005, .932, .066], .004, c, 6); }
      cyl(E, .2, .923, .975, .05, .017, .018, '#8a9aa0', 10); for (const [a, c] of [[-.012, '#a8482e'], [.006, '#2f5f4a'], [.014, '#c9a05a']]) rod(E, [.2, .93, .05], [.2 + a, 1.07, .05 + a * .4], .0028, c, 5); }, -Math.atan(K));
    { const pl = new THREE.Shape(); pl.absellipse(0, 0, .115, .08, 0, TAU, false); const h = new THREE.Path(); h.absellipse(.075, -.035, .014, .011, 0, TAU, true); pl.holes.push(h); put(E, new THREE.ExtrudeGeometry(pl, { depth: .005, bevelEnabled: false, curveSegments: 12 }), mat4(-.03, .941, .245, .12, -PI / 2), '#a8703a'); // палитра с красками на лотке
      ['#f1ece0', '#e3b04a', '#d9683a', '#a8322a', '#5b3f86', '#2f4f8f', '#2f6b4f'].forEach((c, i) => { const a = 2.7 - i * .42; ball(E, -.03 + cos(a) * .085, .9475, .245 - sin(a) * .055, .012, .004, .010, c, 8, 5); }); }
    const cv = document.createElement('canvas'), W0 = 512, H0 = 640, BASE = 676; cv.width = W0; cv.height = BASE; const q = cv.getContext('2d'); for (let i = 0; i < E.t.length; i += 2) { E.t[i] = .5; E.t[i + 1] = .02; }
    at(0, 0, .2, 0, () => at(0, 1.18, .0326, 0, () => { const k = E.t.length; put(E, new THREE.PlaneGeometry(CW - .004, CH2), I, '#fff'); const v0 = 1 - H0 / BASE; E.t.splice(k, 8, 0, 1, 1, 1, 0, v0, 1, v0); }), -Math.atan(K));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    // придуманный вечер над крышами: мазки крупные, потом мелкие
    let r1 = 7; const rnd = () => (r1 = r1 * 48271 % 2147483647) / 2147483647, mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), HS = [[0, .19, .60], [.17, .34, .53], [.33, .47, .63], [.62, .8, .57], [.78, 1, .5]], TR = [[.52, .36, .05], [.585, .44, .042], [.1, .66, .07]];
    const see = (x, y) => { // цвет картины в точке 0..1
      const t = pow(x - .5, 2) + pow((y - .5) * 1.25, 2); let c = y < .3 ? mix3([44, 58, 104], [120, 104, 150], y / .3) : mix3([120, 104, 150], [246, 176, 110], min(1, (y - .3) / .28)); if (sin(x * 11 + y * 34) > .72 && y < .42) c = mix3(c, [236, 160, 150], .55); if (t < .0065) c = [255, 226, 150];
      for (const [a, b, h] of HS) if (x > a && x < b && y > h) { c = mix3([84, 62, 92], [58, 50, 82], (x - a) / (b - a)); const u = (x - a) * 22 % 1, v = (y - h) * 17 % 1; if (y < .8 && u > .35 && u < .75 && v > .35 && v < .75) c = sin(Math.floor((x - a) * 22) * 7.7 + Math.floor((y - h) * 17) * 3.3 + h * 40) > .1 ? [250, 200, 104] : [44, 42, 74]; }
      for (const [a, h, k] of TR) if (y > h && abs(x - a) < k * pow(min(1, (y - h) * 3.2), .6)) c = mix3([38, 74, 70], [70, 112, 78], .5 + .5 * sin(y * 60 + x * 40)); if (y > .86 + .02 * sin(x * 9)) c = mix3([64, 84, 70], [172, 128, 90], pow(1 - min(1, abs(x - .45 - (1 - y) * .5) * 5), 2)); return c; };
    const DB = []; for (let i = 0; i < 2600; i++) { const f = i / 2600, x = rnd(), y = rnd(), l = lerp(46, 7, pow(f, .55)), c = see(x, y).map(v => clamp(v + (rnd() - .5) * 26, 0, 255) | 0); DB.push([x * W0, y * H0, l * (.7 + rnd() * .6), l * .36, y > .86 ? (rnd() - .5) * .3 : f > .45 && y > .5 ? PI / 2 + (rnd() - .5) * .5 : (rnd() - .5) * .9, `rgb(${c})`]); }
    let done = -1; const progress = k => { const n = Math.round(clamp(k) * DB.length); if (n === done || abs(n - done) < 9 && n && n < DB.length) return;
      if (n < done || done < 0) { done = 0; q.fillStyle = '#fff'; q.fillRect(0, 0, W0, BASE); q.fillStyle = '#ece4d2'; q.fillRect(0, 0, W0, H0); q.strokeStyle = '#8a8378'; q.lineWidth = 1.6; q.beginPath(); for (const [a, b, h] of HS) { q.moveTo(a * W0, H0 * .86); q.lineTo(a * W0, h * H0); q.lineTo(b * W0, h * H0 - 2); q.lineTo(b * W0, H0 * .86); } for (const [a, h, m] of TR) { q.moveTo(a * W0, h * H0); q.quadraticCurveTo((a - m * 2) * W0, (h + .3) * H0, a * W0, H0 * .86); q.quadraticCurveTo((a + m * 2) * W0, (h + .3) * H0, a * W0, h * H0); } q.moveTo(W0 * .57, H0 * .5); q.arc(W0 * .5, H0 * .5, W0 * .07, 0, 7); q.stroke(); }
      q.save(); q.beginPath(); q.rect(0, 0, W0, H0); q.clip(); for (let i = done; i < n; i++) { const [x, y, l, h, a, c] = DB[i]; q.save(); q.translate(x, y); q.rotate(a); q.globalAlpha = .86; q.fillStyle = c; q.beginPath(); q.ellipse(0, 0, l, h, 0, 0, 7); q.fill(); q.restore(); } q.restore(); done = n; tex.needsUpdate = true; };
    progress(0); const em = E.mesh(std({ vertexColors: true, map: tex, roughness: .72 })); g.add(em); g.name = 'easel'; g.position.set(X0, 0, Z0); g.rotation.y = -PI / 2; root.add(g);
    colliders.push({ x0: 9.24, x1: 9.79, z0: 2.25, z1: 2.69, y0: YF, y1: YF + 1.64 });
    tools.easel = { g, x: X0, z: Z0, yaw: -PI / 2, stand: { x: 8.85, z: 2.44, yaw: PI / 2 }, canvas: { x: X0 - cz, y: cy, z: Z0, w: CW, h: CH2, tilt: Math.atan(K) }, progress }; }

  // ---------- взаимодействие ----------
  use(9.5, 1.05, 8.74 + DZ, () => scr ? 'Turn off the monitor' : 'Turn on the monitor', () => { scr = 1 - scr; showScr(); });
  use(lampAt[0], 1.4, lampAt[1], () => state.floorLamp ? 'Turn off the floor lamp' : 'Turn on the floor lamp', () => { state.floorLamp = !state.floorLamp; ctx.emit('state'); });
  use(cone[0], .45, cone[1], () => coneOn ? 'Turn off the cone lamp' : 'Turn on the cone lamp', () => { coneOn = !coneOn; mCone.emissiveIntensity = coneOn ? .95 : 0; cl.set ? cl.set({ on: coneOn }) : cl.on = coneOn; }, 1.8);
  // подъёмный стол: едет столешница со всем, что на ней, вместе с коллайдером и поверхностью
  let saved;
  // Смена игрока может переставить рабочее кресло, пока открыто меню.
  ctx.on('hero', () => queueMicrotask(() => {
    if (!ctx.lobby?.rendering || !saved) return;
    const s = ctx.lobby.spots.denis;
    saved[0].copy(chair.position); saved[1] = chair.rotation.y;
    chair.position.set(s.x, 0, s.z); chair.rotation.y = s.yaw; chair.updateMatrix();
  }));
  ctx.on('lobbyLight', view => {
    sync();
    if (view) {
      saved = [chair.position.clone(), chair.rotation.y, lift.position.y];
      const { denis, vlados } = ctx.lobby.spots;
      chair.position.set(denis.x, 0, denis.z); chair.rotation.y = denis.yaw;
      stool.position.set(vlados.x - ctx.sit.bar.x, 0, vlados.z - ctx.sit.bar.z);
      lift.position.y = wires.scale.y = HIGH; deskC.y1 = YF + HIGH;
      mScr.uniforms.uMode.value = 1;
    } else if (saved) {
      chair.position.copy(saved[0]); chair.rotation.y = saved[1]; stool.position.set(0, 0, 0);
      lift.position.y = wires.scale.y = saved[2]; deskC.y1 = YF + saved[2]; showScr();
    }
    for (const g of [chair, stool, lift, wires]) g.updateMatrix();
  });
  let goal = HIGH, frameN = 0; const upBtn = { pos: new THREE.Vector3(9.12, YF + HIGH - .02, 2.04), r: 1.6, label: () => goal === LOW ? 'Raise the desk' : 'Lower the desk', act: () => { goal = goal === LOW ? HIGH : LOW; noise(abs(goal - lift.position.y) / .13, 190, 190, .05, W3(9.44, .6, 1.5)); } }, scr2 = { pos: new THREE.Vector3(9.55, YF + HIGH + .44, 1.5), r: 1.6, label: () => mScr2.uniforms.uMode.value ? 'Turn off the monitors' : 'Turn on the monitors', act: () => { const u = mScr2.uniforms.uMode; u.value = u.value ? 0 : 1; } }; interactables.push(upBtn, scr2);
  updaters.push(dt => { const h = lift.position.y; if (h === goal) return; const n = h < goal ? min(goal, h + dt * .13) : max(goal, h - dt * .13); lift.position.y = wires.scale.y = n; deskC.y1 = deskS.y = YF + n; upBtn.pos.y = YF + n - .02; scr2.pos.y = YF + n + .44; if (n === goal || ++frameN % 5 === 0) ctx.shadowsDirty(); });
  // турник: повиснуть и трижды подтянуться; пробел прерывает
  let hang = false; use(tbar[0], tbar[1] - .12, 5.87, 'Do a pull-up', async () => { const p = ctx.player; if (!p?.move || hang) return; hang = true; const go = (h, duration, o) => p.move({ y: YF + h, duration, hold: true, ...o });
    try { noise(.4, 500, 300, .03, W3(tbar[0], tbar[1], 5.87)); let ok = await go(.09, .45, { x: p.x < tbar[0] ? 7.44 : 7.82, z: 5.87 }); for (let i = 0; ok && i < 3; i++) ok = await go(.64, .85) && await go(.09, .7); if (ok) p.move(null); } finally { hang = false; } }, 1.7);
  let wash = null; use(3.54, .6, 4.17, () => wash ? 'Stop the wash' : 'Start the wash', () => { if (wash) { wash(); wash = null; } else wash = noise(0, 240, 240, .07, W3(3.7, .5, 4.17)); }, 1.7);
  const flow = (m, x, y, z, on, off, f, v) => { let stop = null; use(x, y, z, () => m.visible ? off : on, () => { m.visible = !m.visible; if (m.visible) stop = noise(0, f, f, v, W3(x, y, z)); else stop?.(); }, 1.6); };
  flow(wSink, ...tap, 'Turn on the tap', 'Turn off the tap', 2600, .05); flow(wBath, 1.75, 1.1, 3.45, 'Turn on the shower', 'Turn off the shower', 1700, .09);
  use(...wc, 'Flush', () => noise(4.5, 900, 260, .22, W3(...wc)), 1.7);
  use(3.9, 1.5, 6.55, 'Breathe on the mirror', () => { fogT = 5; fog.visible = true; }, 1.2);
  use(1.31, 1.45, 5.56, 'Pick up the intercom', () => { for (let i = 0; i < 3; i++) note(425, i * .5, .35, .05, 'sine', W3(1.31, 1.45, 5.56)); }, 1.1);
  use(...hog, 'Pet the hedgehog', () => { note(880, 0, .12, .06, 'sine', W3(...hog)); note(1320, .1, .2, .06, 'sine', W3(...hog)); }, 1.8);
  updaters.push(dt => { if (fogT > 0) { fogT -= dt; fog.material.opacity = .85 * smooth(0, 3, fogT) * smooth(5, 4.4, fogT); if (fogT <= 0) fog.visible = false; } });
  ctx.shadowsDirty();
}
