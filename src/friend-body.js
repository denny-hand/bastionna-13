// ТЕЛО ГЕРОЕВ: внешность, скелет и построение поверхности. Движения и поведение в friend.js
import * as THREE from 'three';

// ================= ВНЕШНОСТЬ (правится здесь) =================
// height рост, м; build полнота 0.9..1.15; hair: top/side/back толщина волос в м, line 0..1 залысины, wave 0 прямые .. 1 кудри
// beard: щетина или борода 0..1 (густота) и len (м); mustache то же; shoes уличная обувь, socks дома
// для чужих фигур ещё: long 1 длинный рукав, cap цвет кепки, spots цвет пятен на одежде, sole цвет подошвы
// С фотографий ничего не взято, только слова.
// Владос по описанию Дениса (27.12.2026): каре с пробором, синяя рубашка-куртка поверх чёрной футболки, красная кепка, зелёные кроксы. Denis пока догадка.
// bob каре; hat кепка, которую снимают (Figure.wear); tee расстёгнутая куртка поверх футболки; loose свободные брюки; crocs; ring серёжка; grin изгиб губ; smile улыбка в покое
export const LOOKS = {
  denis: { name: 'Denis', ru: 'Денис', height: 1.65, build: 1, skin: '#dcab8b', eyes: '#4d3626', hair: { color: '#38261b', top: .027, side: .007, back: .010, line: .35, wave: .45 },
    beard: { amount: 1.1, len: .005, color: '#2c1e16' }, mustache: { amount: 1, len: .003 }, long: 1, shirt: '#43202a', spots: '#582a2c', fleck: 3, collar: '#1a1a1d', pants: '#3b4a63', shoes: '#f0eee8', socks: '#54565c' },
  vlados: { name: 'Vlados', ru: 'Владос', height: 1.75, build: .92, skin: '#e8c3a8', eyes: '#6b7f86', hair: { color: '#ab835a', bob: 1 }, smile: .75, grin: 13, ring: '#dcb75c',
    beard: { amount: .62, len: .004, goat: 1, color: '#7f5c3c' }, mustache: { amount: .55, len: .0025 }, hat: '#c01a1f', long: 1, shirt: '#1f55c4', tee: '#17181b', buttons: '#1a1c24', pants: '#ddd3bd', loose: .012, shoes: '#3f9a4c', sole: '#57b163', crocs: 1, socks: '#e9e6df' },
  // только в комнате с друзьями (room.js); внешность по описанию Дениса
  romanych: { name: 'Romanych', ru: 'Романыч', height: 1.70, build: 1.0, skin: '#e0b59c', eyes: '#6d8496', hair: { color: '#211814', top: .024, side: .034, back: .030, line: 1, wave: .75, mane: 1 }, smile: .12,
    beard: { amount: 1.35, len: .010, color: '#1d1512' }, mustache: { amount: 1.25, len: .006 }, shirt: '#17181b', pants: '#3a3d45', shoes: '#e4e1d8', socks: '#2b2d33' },
  danych: { name: 'Danych', ru: 'Даныч', height: 1.90, build: .92, skin: '#dfb091', eyes: '#5d6f78', hair: { color: '#6e5138', top: .015, side: .005, back: .007, line: .3, wave: .2 }, smile: .35, ring: '#c9ccd0', shades: 1,
    beard: { amount: .32, len: .0012, color: '#553a26' }, mustache: { amount: 1.3, len: .004 }, long: 1, shirt: '#7a9dbd', tee: '#c4c2ca', buttons: '#3a4048', pants: '#25272b', shoes: '#1c1e22', sole: '#e9e7e1', socks: '#8fb0d8' },
};

// безымянный прохожий: от него собираются кассир и патруль, сам он никого не изображает
export const BASE = { name: 'Denis', ru: 'Денис', height: 1.80, build: 1, skin: '#d9a888', eyes: '#5b6a55', hair: { color: '#4a3324', top: .034, side: .014, back: .016, line: .2, wave: .25 },
    beard: { amount: 0, len: 0 }, mustache: { amount: 0, len: 0 }, shirt: '#e4e0d6', pants: '#3b4a63', shoes: '#f0eee8', socks: '#54565c' };
// ================= МЕЛОЧИ =================
const { sin, cos, PI, abs, min, max, sqrt, hypot, atan2, exp } = Math, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QN = () => new THREE.Quaternion(), wrap = a => a - TAU * Math.round(a / TAU);
const h3 = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function vn(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), a = (p, q, r) => h3(i + p, j + q, k + r);
  return lerp(lerp(lerp(a(0, 0, 0), a(1, 0, 0), u), lerp(a(0, 1, 0), a(1, 1, 0), u), v), lerp(lerp(a(0, 0, 1), a(1, 0, 1), u), lerp(a(0, 1, 1), a(1, 1, 1), u), v), w) * 2 - 1; }

// ================= СКЕЛЕТ (рост 1.75, лицом к +z, левая рука при x > 0) =================
const HY = 1.617, HS = .945, EX = .031 * HS, EY = HY + .012 * HS, EZ = .0705 * HS; // центр головы, её масштаб, глаза
export const BN = [['pelvis', -1, 0, .95, 0], ['spine', 0, 0, 1.06, -.005], ['chest', 1, 0, 1.22, -.012], ['neck', 2, 0, 1.478, -.02], ['head', 3, 0, 1.56, -.012],
  ['jaw', 4, 0, HY - .012, .01], ['lids', 4, 0, EY, EZ], ['brow', 4, 0, HY + .03, .08], ['eyeL', 4, EX, EY, EZ], ['eyeR', 4, -EX, EY, EZ]];
const LIMB = [['uarm', 2, .182, 1.412, -.012], ['farm', 0, .182, 1.13, -.012], ['hand', 1, .182, .868, -.012], ['fa', 2, .182, .778, -.012], ['fb', 3, .182, .738, -.012],
  ['thigh', 0, .09, .93, 0], ['shin', 5, .09, .50, 0], ['foot', 6, .09, .085, -.01], ['toe', 7, .09, .028, .108]];
for (const s of [1, -1]) { const k = BN.length; LIMB.forEach(([n, p, x, y, z], i) => BN.push([n + (s > 0 ? 'L' : 'R'), i === 0 ? 2 : i === 5 ? 0 : k + p, x * s, y, z])); }
export const HB = BN.push(['hair', 4, 0, HY + .02, -.01]) - 1; // нижние пряди каре
export const ID = Object.fromEntries(BN.map((b, i) => [b[0], i])), L1 = .282, L2 = .262, T1 = .43, T2 = .415;

// ================= ПОВЕРХНОСТЬ =================
// голова: гладкое объединение эллипсоидов, вершины ищем лучами из центра
const el = (x, y, z, cx, cy, cz, a, b, c) => { const p = (x - cx) / a, q = (y - cy) / b, r = (z - cz) / c, k = sqrt(p * p + q * q + r * r); return (k - 1) * min(a, b, c) * (k > .6 ? 1 : .8); };
const sm = (a, b, k) => { const h = cl(.5 + .5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); }, cut = (a, b, k) => -sm(-a, b, k);
const cap = (x, y, z, a, b, r0, r1) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = cl(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - lerp(r0, r1, t); };
let GRIN = 4, WIDE = 1; // изгиб губ: больше, шире улыбка
function headD(x, y, z) { const ax = abs(x);
  let d = el(x, y, z, 0, .036, -.014, .075, .086, .093);
  d = sm(d, el(x, y, z, 0, -.030, .020, .057, .072, .066), .035); d = sm(d, el(x, y, z, 0, -.088, .056, .025, .022, .024), .030);   // лицо, подбородок
  d = sm(d, cap(ax, y, z, [.0495, -.042, -.004], [.022, -.084, .046], .0145, .013), .028);                                             // челюсть
  d = sm(d, el(ax, y, z, .039, -.016, .055, .020, .018, .020), .024);                                                                // скулы
  d = sm(d, cap(ax, y, z, [.010, .030, .081], [.045, .031, .066], .010, .008), .016);                                                // надбровье
  d = cut(d, el(ax, y, z, .031, .010, .096, .017, .0115, .017), .012);                                                               // глазницы
  d = sm(d, cap(x, y, z, [0, .022, .083], [0, -.018, .1035], .0066, .0108), .009); d = sm(d, el(ax, y, z, .0118, -.0215, .091, .0072, .0066, .0100), .006); // нос
  d = sm(d, el(x, y, z, 0, -.052, .070, .028, .021, .020), .016);
  const my = y + .0535 - GRIN * x * x; d = sm(d, el(x, my, z, 0, .0042, .0850, .0185 * WIDE, .0046, .0078), .0045); d = sm(d, el(x, my, z, 0, -.0062, .0845, .0160 * WIDE, .0058, .0082), .0045); // губы
  return cut(d, el(x, my, z, 0, -.0006, .097, .0215 * WIDE, .0013, .009), .0022); }
export function ray(dx, dy, dz) { let r = .035; for (let i = 0; i < 26; i++) { const d = headD(dx * r, dy * r, dz * r); r -= d * .85; if (abs(d) < .00015) break; } return r; }

export function build(look, q, hat) {               // q: 1 вблизи, .5 вдали; hat: снимаемая кепка на голове
  GRIN = look.grin ?? 4; WIDE = look.grin ? 1.32 : 1;
  const P = [], C = [], UV = [], SI = [], SW = [], X = [], IX = [], NR = [], col = new THREE.Color(), seams = [];
  const rgb = h => { col.set(h); return [col.r, col.g, col.b]; }, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), dark = (a, k) => a.map(v => v * k);
  // сетка: f(u, v, ряд) -> [x, y, z]; w(x, y, z) -> [[кость, вес], ...]; c(x, y, z, u, v) -> rgb
  function grid(nu, nv, f, w, c, o = {}) { const k = P.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v); P.push(...p);
      const W = (typeof w === 'number' ? [[w, 1]] : w(...p)).filter(e => e[1] > .001).sort((a, b) => b[1] - a[1]).slice(0, 4), s = W.reduce((a, e) => a + e[1], 0);
      for (let n = 0; n < 4; n++) { SI.push(W[n]?.[0] ?? 0); SW.push((W[n]?.[1] ?? 0) / s); }
      C.push(...(typeof c === 'function' ? c(...p, u, v) : c)); UV.push(...(o.cloth ? [u * o.cloth, p[1] * (o.vy ?? 1)] : [0, 0])); X.push(o.shoe ? 1 : 0, o.rough ?? .92); }
    const R = nu + 1, T = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.keep && !o.keep(i / nu, j / nv, 1 / nu, 1 / nv)) continue; const a = k + j * R + i, t = [a, a + 1, a + R, a + 1, a + R + 1, a + R]; T.push(...t); }
    // лицевая сторона: наружу от середины детали (для век и бровей от центра головы)
    const m = o.ref ?? [0, 1, 2].map(n => { let a = 0; for (let i = k; i < P.length / 3; i++) a += P[i * 3 + n]; return a / (P.length / 3 - k); }); let vol = 0;
    for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [0, 1, 2].map(n => [0, 1, 2].map(q => P[T[i + n] * 3 + q] - m[q])); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    if (vol < 0 !== !!o.flip) for (let i = 0; i < T.length; i += 3) IX.push(T[i], T[i + 2], T[i + 1]); else for (const t of T) IX.push(t);
    if (!o.open) for (let j = 0; j <= nv; j++) seams.push(k + j * R, k + j * R + nu); if (o.pole) for (const j of [0, nv]) for (let i = 1; i <= nu; i++) seams.push(k + j * R, k + j * R + i); return k; }
  // труба по точкам [x, y, z, полуширина, полуглубина]
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  function tube(pts, nu, per, w, c, o = {}) { const n = pts.length - 1, nv = max(n, Math.round(n * per)), at = v => { const s = v * n, i = min(n - 1, Math.floor(s)), t = s - i, g = k => pts[cl(k, 0, n)]; return pts[0].map((_, k) => cr(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], t)); };
    const T = V(), N = V(), B = V(), front = o.front ?? [0, 0, 1], e = 2 / (o.sq ?? 2);
    return grid(nu, nv, (u, v) => { const p = at(v), a = at(max(0, v - .02)), b = at(min(1, v + .02)); T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); N.set(...front).addScaledVector(T, -T.dot(N.set(...front))).normalize(); B.crossVectors(N, T);
      const m = o.gap ? cl((u * nu - 1) / (nu - 2)) : u, lap = o.gap && (u <= 0 || u >= 1), g = o.gap?.(p[1]), t = o.gap ? PI / 2 + g + m * (TAU - 2 * g) + (lap ? (u ? -.25 : .25) : 0) : u * TAU, ca = cos(t), sa = sin(t), x = Math.sign(ca) * abs(ca) ** e * max(0, p[3]), z = Math.sign(sa) * abs(sa) ** e * max(0, p[4]), k = (lap ? .93 : 1) + (o.wr ? o.wr * ss(1.47, 1.42, p[1]) * (vn(ca * 2.1 + 9, p[1] * 17 + sa * 1.7, sa * 2.1 + (o.seed ?? 0)) + .5 * vn(ca * 4, p[1] * 38, sa * 4 + 3)) : 0);
      return [p[0] + (B.x * x + N.x * z) * k, p[1] + (B.y * x + N.y * z) * k, p[2] + (B.z * x + N.z * z) * k]; }, w, c, o); }
  const n = v => max(4, Math.round(v * (q < 1 ? .58 : 1))), sk = rgb(look.skin), hc = rgb(look.hair.color), F = look.build ?? 1, shirt = rgb(look.shirt), tee = look.tee ? rgb(look.tee) : shirt, bc = look.beard.color ? rgb(look.beard.color) : dark(hc, .9), loose = look.loose ?? 0, pants = rgb(look.pants), cap = look.cap && rgb(look.cap), spot = look.spots && rgb(look.spots), tint = (c, x, y, z) => spot && vn(x * 13 * (look.fleck ?? 1) + 3, y * 10 * (look.fleck ?? 1), z * 13 * (look.fleck ?? 1) + 5) > .1 ? spot : c, capped = (x, y, z) => cap && Math.asin(y / (hypot(x, y, z) || 1)) > .34 + .10 * z / (hypot(x, z) || 1);
  // расстёгнутая рубашка-куртка: полотно вокруг торса, воротник, карманы с клапанами, пуговицы
  function jacket() { const J = [[0, .858, .002, .188, .132], [0, .863, .002, .195, .139], [0, .95, .004, .190, .132], [0, 1.05, .004, .183, .126], [0, 1.15, .003, .184, .127], [0, 1.25, .004, .194, .132], [0, 1.33, 0, .199, .128], [0, 1.39, -.006, .194, .114], [0, 1.434, -.012, .168, .099], [0, 1.462, -.016, .118, .085], [0, 1.482, -.018, .080, .073]];
    const gap = y => y > 1.40 ? lerp(.20, .52, ss(1.40, 1.48, y)) : lerp(.42, .20, ss(.84, 1.34, y)), sh = (x, y, z, k = 1) => dark(shirt, k * (.95 + .09 * vn(x * 8, y * 7, z * 8)));
    tube(J, n(30), 1.3, trunk, (x, y, z) => sh(x, y, z, y < .861 ? .8 : 1), { gap, open: 1, cloth: 1.1, sq: 2.35, wr: .03, seed: 7 });
    const at = y => { let i = 1; while (i < J.length - 1 && J[i][1] < y) i++; const t = (y - J[i - 1][1]) / (J[i][1] - J[i - 1][1]); return J[i].map((v, k) => lerp(J[i - 1][k], v, t)); }, zAt = (x, y) => { const p = at(y); return p[2] + p[4] * max(0, 1 - (abs(x) / p[3]) ** 2.35) ** (1 / 2.35); }, BK = [0, 1.2, -.3];
    // отложной воротник: стойка внутри, отворот наружу, спереди острые концы
    for (const f of [0, 1]) grid(n(20), 4, (u, v) => { const a = lerp(.40, TAU - .40, u), f = ss(.2, 1, cos(a)), K = [[.062, .058, 1.468], [.069, .065, 1.502], [.077, .072, 1.505], [.098, .088, 1.474 - .012 * f], [.118 - .012 * f, .100 + .012 * f, 1.446 - .034 * f]][Math.round(v * 4)]; return [sin(a) * (K[0] - f * .002), K[2] + .008 * (1 - f) * (v > .1 ? 1 : 0), -.018 + cos(a) * (K[1] - f * .002) + .010 * f * v]; }, (x, y, z) => y > 1.47 ? [[2, .75], [3, .25]] : trunk(x, y, z), (x, y, z, u, v) => sh(x, y, z, f ? .6 : v < .2 ? .7 : v > .9 ? .86 : 1.06), { open: 1, cloth: .5, flip: f, ref: [0, 1.40, -.02] });
    const patch = (x0, x1, y0, y1, o, c, tip = 0) => grid(4, q < 1 ? 2 : 3, (u, v) => { const x = lerp(x0, x1, u), e = u <= 0 || u >= 1 || v <= 0 || v >= 1, y = lerp(y0 - tip * (1 - abs(u * 2 - 1)), y1, v); return [x, y, zAt(x, y) + (e ? .001 : o)]; }, trunk, c, { open: 1, cloth: .08, ref: BK });
    const dot = (x, y, o, r = .0062) => grid(6, 1, (u, v) => [x + cos(u * TAU) * r * (1 - v), y + sin(u * TAU) * r * (1 - v), zAt(x, y) + o], trunk, rgb(look.buttons), { rough: .4, ref: BK });
    for (const s of [1, -1]) { patch(s * .078, s * .150, 1.235, 1.325, .007, (x, y, z, u, v) => sh(x, y, z, u <= 0 || u >= 1 || v <= 0 ? .62 : 1.02)); patch(s * .074, s * .154, 1.312, 1.345, .013, (x, y, z, u, v) => sh(x, y, z, v <= 0 ? .6 : 1.12), .012); if (q >= 1) dot(s * .114, 1.312, .0155); }
    if (q >= 1) for (let i = 0; i < 5; i++) { const y = .92 + i * .098, p = at(y), t = PI / 2 + gap(y) + .085, c = cos(t); dot(-(abs(c) ** (2 / 2.35)) * p[3], y, .004); } }
  const zone = (y, a, b, up, dn) => { const t = ss(a, b, y); return [[up, t], [dn, 1 - t]]; };

  // ---------- футболка ----------
  const trunk = (x, y, z) => { const a = ss(.92, 1.10, y), b = ss(1.08, 1.27, y), g = (1 - ss(.86, .99, y)) * ss(.02, .10, abs(x)) * ss(-.04, .06, z) * .6, h = ss(.10, .20, abs(x)) * ss(1.30, 1.40, y) * .35, L = x > 0 ? ID.uarmL : ID.uarmR; return [[x > 0 ? ID.thighL : ID.thighR, g], [0, max(0, 1 - a - g)], [1, a * (1 - b)], [2, b * (1 - h)], [L, b * h]]; };
  tube([[0, .868, .004, .176, .118], [0, .872, .004, .183 * F, .125 * F], [0, .95, .006, .178 * F, .122 * F], [0, 1.05, .004, .165 * F, .112 * F], [0, 1.15, .003, .169 * F, .113 * F], [0, 1.25, .004, .181, .119], [0, 1.33, .000, .187, .116], [0, 1.39, -.006, .184, .102], [0, 1.430, -.012, .160, .088], [0, 1.458, -.016, .112, .076], [0, 1.480, -.018, .072, .065], [0, 1.488, -.018, .0655, .061], [0, 1.488, -.018, .060, .056], [0, 1.466, -.018, .058, .053]],
    n(24), 1.35, trunk, (x, y, z) => look.collar && y > 1.45 ? rgb(look.collar) : dark(tint(tee, x, y, z), y > 1.476 ? .86 : .97 + .05 * vn(x * 9, y * 9, z * 9)), { cloth: 1.05, sq: 2.35, wr: .018 });
  if (look.tee) jacket();
  for (const s of [1, -1]) { const S = s > 0 ? 'L' : 'R', A = ID['uarm' + S], FA = ID['farm' + S], H = ID['hand' + S], X0 = .182 * s, Z = -.012;
    const sleeve = (x, y) => { const t = ss(.11, .20, abs(x)) * (1 - .35 * ss(1.38, 1.46, y)); return [[A, t], [2, 1 - t]]; };
    tube([[.085 * s, 1.392, Z, .02, .02], [.125 * s, 1.388, Z, .043, .056], [.160 * s, 1.380, Z, .053, .064], [.184 * s, 1.345, Z, .056, .066], [.187 * s, 1.29, Z, .055, .064], [.187 * s, 1.215, Z, .055, .063], [.187 * s, 1.185, Z, .057, .064], [.187 * s, 1.182, Z, .052, .059], [.186 * s, 1.20, Z, .044, .050]].map(q => look.long && q[1] < 1.25 ? (look.tee ? [q[0], q[1], q[2], .045, .049] : [q[0], q[1], q[2], .0515, .0555]) : q),
      n(13), 1.2, sleeve, (x, y, z) => dark(tint(shirt, x, y, z), y < 1.193 && !look.long ? .84 : .97 + .05 * vn(x * 9, y * 9, z * 9)), { cloth: .38, wr: .03, seed: s * 5 });
    // ---------- рука ----------
    tube([[X0, 1.25, Z, .042, .046], [X0, 1.18, Z, .040, .044], [X0, 1.13, Z - .003, .0365, .040], [X0, 1.075, Z + .001, .0385, .042], [X0, .99, Z, .033, .037], [X0, .915, Z, .0245, .029], [X0, .872, Z, .0195, .0275], [X0, .848, Z, .0170, .0325], [X0, .812, Z, .0155, .0395], [X0, .785, Z, .0140, .0405], [X0, .768, Z, .0105, .038], [X0, .766, Z, 0, 0]].map(q => look.long && q[1] > .9 ? look.tee ? [q[0], q[1], q[2], q[3] + .0165, q[4] + .0175] : [q[0], q[1], q[2], q[3] + .010, q[4] + .010] : q),
      n(12), 1.35, (x, y) => y > 1 ? zone(y, 1.09, 1.17, A, FA) : zone(y, .845, .895, FA, H), (x, y, z) => look.long && y > .89 ? dark(tint(shirt, x, y, z), y < .925 ? .8 : 1) : mix(sk, [.75, .33, .24], y < .80 ? .10 : y > 1.1 && y < 1.15 ? .06 : 0), { rough: .62 });
    const nail = mix(sk, [.95, .72, .66], .45);
    [[.0305, .073], [.0105, .081], [-.0100, .075], [-.0290, .060]].forEach(([z, L], i) => { const x = X0 - s * .001, r = i === 3 ? .0074 : .0085, y0 = .780;
      tube([[x, y0 + .012, Z + z * .96, r, r], [x, y0 - .012, Z + z, r, r], [x, y0 - L * .5, Z + z * 1.02, r * .97, r * .97], [x, y0 - L * .85, Z + z * 1.02, r * .84, r * .84], [x, y0 - L * .97, Z + z * 1.02, r * .55, r * .55], [x, y0 - L, Z + z * 1.02, 0, 0]], n(6), 1, (a, y) => { const t = ss(.728, .748, y), k = ss(.772, .79, y); return [[H, k], [ID['fa' + S], t * (1 - k)], [ID['fb' + S], (1 - t) * (1 - k)]]; }, (a, y) => y < y0 - L * .8 && (a - x) * s > .002 ? nail : mix(sk, [.75, .33, .24], .10), { rough: .6 }); });
    tube([[X0, .842, Z + .018, .012, .014], [X0 - s * .006, .822, Z + .036, .0125, .0135], [X0 - s * .013, .800, Z + .050, .0105, .0105], [X0 - s * .019, .780, Z + .058, .0098, .0098], [X0 - s * .023, .764, Z + .062, .0065, .0065], [X0 - s * .024, .761, Z + .063, 0, 0]], n(8), 1.2, H, mix(sk, [.75, .33, .24], .10), { rough: .6 });
    // ---------- нога ----------
    const TH = ID['thigh' + S], SH = ID['shin' + S], FT = ID['foot' + S], lx = .09 * s;
    tube([[lx * .80, .965, .002, .040, .05], [lx * .92, .935, .002, .082 * F, .100 * F], [lx, .85, .000, .086 * F, .103 * F], [lx, .74, .002, .078 * F, .092 * F], [lx, .62, .004, .067, .077], [lx, .50, .004, .060, .068], [lx, .40, -.004, .059, .068], [lx, .26, -.006, .055, .063], [lx, .13, -.004, .053, .061], [lx, .075, .000, .056, .066], [lx, .060, .002, .056, .067], [lx, .064, .002, .046, .055], [lx, .10, 0, .038, .045]].map(q => { const k = loose * ss(.80, .5, q[1]); return [q[0], q[1], q[2], q[3] + k, q[4] + k * 1.2]; }),
      n(13), 1.35, (x, y) => y > .75 ? zone(y, .86, .99, 0, TH) : zone(y, .43, .57, TH, SH), (x, y, z) => dark((look.fleck ? c => c : tint)(pants, x, y, z), y < .078 && y > .064 ? .78 : .95 + .07 * vn(x * 11, y * 7, z * 11) + (z > .05 && y > .55 && y < .8 ? .07 : 0)), { cloth: .42, wr: .03, seed: s * 3 });
    // стопа: кольца по z, подошва плоская
    const sole = rgb(look.sole ?? '#e9e6df'), sh = rgb(look.shoes), R = [[-.074, 0, .045, .02], [-.070, .020, .070, .012], [-.055, .032, .096, .004], [-.015, .036, .112, 0], [.03, .037, .100, 0], [.075, .042, .078, 0], [.12, .0465, .060, 0], [.155, .043, .050, .003], [.18, .031, .040, .010], [.192, .012, .028, .016], [.194, 0, .022, .02]];
    grid(n(13), n(12), (u, v) => { const m = R.length - 1, t = v * m, i = min(m - 1, Math.floor(t)), g = k => R[cl(k, 0, m)], a = [0, 1, 2, 3].map(k => cr(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], t - i)), p = u * TAU, c = cos(p), d = sin(p), y0 = max(0, a[3]), h = max(.001, a[2] - y0); if (look.crocs) { const w = ss(.02, .10, a[0]); a[1] *= 1.06 + .14 * w; a[2] *= 1 + .14 * w; }
      const x = Math.sign(c) * abs(c) ** (d < 0 ? .55 : .85) * max(0, a[1]) * (d > 0 ? 1 - .25 * d : 1), y = d < 0 ? y0 + h * .30 * (1 - abs(d) ** .7) : y0 + h * (.30 + .70 * d ** .9); return [lx + x + s * .006 * ss(.05, .16, a[0]) * -1, y, a[0]]; },
      (x, y, z) => { const t = ss(.09, .125, z); return [[ID['toe' + S], t], [FT, 1 - t]]; }, (x, y, z) => look.crocs ? y < .024 ? sole : z > .055 && z < .15 && y > .045 && (Math.round(z * 62) + Math.round((x - lx) * 62)) % 2 ? dark(sh, .38) : z < .03 && y > .05 && y < .075 ? dark(sh, .8) : sh : y < .020 ? sole : y < .025 ? dark(sole, .6) : z > .035 && z < .10 && abs(x - lx) < .016 && y > .06 ? dark(sole, Math.round(z * 150) % 2 ? .95 : .7) : sh, { shoe: 1, rough: .75, pole: 1 });
    // дырочки на носке: высоту берём с самой обуви
    if (look.crocs && q >= 1) { const top = (x, z) => { let b = 9, y = .05; for (let i = P.length / 3 - (n(13) + 1) * (n(12) + 1), e = P.length / 3; i < e; i++) { if (P[i * 3 + 1] < .03) continue; const d = hypot(P[i * 3] - x, P[i * 3 + 2] - z); if (d < b) { b = d; y = P[i * 3 + 1]; } } return y; }, H = [];
      for (const [x, z] of [[-.018, .085], [.018, .085], [0, .105], [-.030, .108], [.030, .108], [-.016, .128], [.016, .128]]) H.push([lx + x, top(lx + x, z) + .0015, z]);
      for (const [x, y, z] of H) grid(5, 1, (u, v) => [x + cos(u * TAU) * .0052 * (1 - v), y + sin(u * TAU) * .0025 * (1 - v) * -1 + .001 * v, z + sin(u * TAU) * .0052 * (1 - v)], z > .11 ? ID['toe' + S] : FT, dark(sh, .22), { shoe: 1, rough: .9, ref: [x, y - .1, z] }); } }
  // таз под футболкой
  tube([[0, 1.00, .002, .150 * F, .098 * F], [0, .93, .002, .170 * F, .115 * F], [0, .87, .000, .172 * F, .118 * F], ...(look.loose ? [[0, .83, -.010, .150, .088], [0, .80, -.014, .085, .060], [0, .79, -.014, 0, 0]] : [[0, .82, .000, .150, .105], [0, .785, 0, .09, .07], [0, .775, 0, 0, 0]])], n(22), 1.2, (x, y) => { const t = (1 - ss(.80, .93, y)) * ss(.03, .13, abs(x)) * .6; return [[0, 1 - t], [x > 0 ? ID.thighL : ID.thighR, t]]; }, dark(pants, .96), { cloth: 1, sq: 2.3, wr: .012 });
  // ---------- шея и голова ----------
  tube([[0, 1.440, -.022, .074, .062], [0, 1.475, -.020, .057, .056], [0, 1.51, -.014, .0500, .053], [0, 1.555, -.006, .0490, .054], [0, 1.60, -.002, .049, .053]], n(18), 1.6, (x, y) => { const a = ss(1.45, 1.50, y), b = ss(1.52, 1.58, y); return [[2, 1 - a], [3, a * (1 - b)], [4, b]]; }, (x, y, z) => dark(sk, z > 0 && y > 1.5 ? .93 : 1), { rough: .62 });
  const lip = mix(sk, [.56, .17, .15], .55), red = [.72, .26, .19], bd = look.beard, ms = look.mustache;
  const dir = (u, v) => { const t = u * 2 - 1, a = PI * (.29 * t + .71 * t * t * t), e = (v < .15 ? lerp(-90, -50, v / .15) : v < .84 ? lerp(-50, 20, (v - .15) / .69) : lerp(20, 90, (v - .84) / .16)) * PI / 180; return [sin(a) * cos(e), sin(e), cos(a) * cos(e), a, e]; };
  const hairy = (x, y, z) => { // [борода, усы] в точке головы
    const ax = abs(x), j = ss(-.028, -.045, y - .45 * max(0, .05 - z)) * ss(.0, .022, abs(hypot(x / 1.3, (y + .054) * 1.15)) - .006) * ss(-.055, -.02, z) * (bd.goat ? ss(.036, .020, ax) * ss(-.058, -.070, y) : 1), m = ss(.030, .022, ax) * ss(-.050, -.0465, y - .06 * ax) * ss(-.030, -.034, y); return [j, m]; };
  grid(n(look.hair.bob ? 40 : 50), n(look.hair.bob ? 34 : 44), (u, v) => { const [x, y, z] = dir(u, v), r = ray(x, y, z), [j, m] = hairy(x * r, y * r, z * r), fz = 1 + .35 * vn(x * 60, y * 60, z * 60), k = (r + (j * bd.len + m * ms.len) * fz) * HS; return [x * k, HY + y * k, z * k]; },
    (x, y, z) => { const t = ss(HY - .048, HY - .062, y) * ss(.01, .05, z); return [[5, t], [4, 1 - t]]; },
    (x, y, z) => { x /= HS; y = (y - HY) / HS; z /= HS; const ax = abs(x), my = y + .0535 - GRIN * x * x; let c = mix(sk, red, .16 * exp(-((ax - .042) ** 2 + (y + .024) ** 2) / .0005) + .14 * exp(-(x * x + (y + .018) ** 2) / .00025) * (z > .08 ? 1 : 0));
      c = mix(c, lip, ss(.0215, .0175, ax / WIDE) * ss(.0105, .0075, my) * ss(-.0145, -.011, my) * (z > .06 ? .8 : 0)); if (abs(my + .0006) < .0013 && ax < .0195 * WIDE && z > .06) c = dark(lip, .35);
      c = dark(c, 1 - .22 * exp(-((ax - .031) ** 2 / .0002 + (y - .012) ** 2 / .00016)) * (z > .04 ? 1 : 0)); const [j, m] = hairy(x, y, z), g = .75 + .5 * h3(x * 900, y * 900, z * 900); return mix(c, bc, cl((j * bd.amount + m * ms.amount) * g)); }, { rough: .6, pole: 1 });
  if (look.grin) grid(10, 2, (u, v) => { const x = lerp(-.0245, .0245, u) , y = -.0538 + GRIN * x * x + (v - .5) * .0034 * (1 - .75 * (u * 2 - 1) ** 2), l = hypot(x, y, .086), d = [x / l, y / l, sqrt(1 - (x * x + y * y) / l / l)], R = ray(...d) + .0016; return [d[0] * R * HS, HY + d[1] * R * HS, d[2] * R * HS]; }, (x, y) => [[5, .5], [4, .5]], dark(lip, .42), { open: 1, rough: .5, ref: [0, HY, 0] });
  // уши
  for (const s of look.hair.bob ? [1] : [1, -1]) grid(n(11), n(7), (u, v) => { const a = u * TAU, r = sin(v * PI), o = cos(v * PI) * s, x = o * .0085 - s * .005 * r * r * (o * s > 0 ? 1 : 0), y = sin(a) * r * .0305 * (sin(a) < 0 ? .95 : 1), z = cos(a) * r * (.0165 + .003 * sin(a)); return [(s * .0745 + x + s * max(0, -z) * .45) * HS, HY + (.000 + y) * HS, (-.006 + z - y * .15) * HS]; }, 4, (x, y, z, u, v) => { const r = sin(v * PI); return mix(sk, red, r < .75 && (x * s > 0) ? .34 : .16); }, { rough: .6, pole: 1 });
  if (look.ring) grid(n(12), 5, (u, v) => { const a = u * TAU, b = v * TAU, k = .0085 + .0014 * cos(b); return [(.0795 + .0014 * sin(b)) * HS, HY + (-.0365 + cos(a) * k) * HS, (-.003 + sin(a) * k) * HS]; }, 4, rgb(look.ring), { rough: .28 });
  // глаза, веки, брови
  const iris = rgb(look.eyes); for (const s of [1, -1]) { const E = [EX * s, EY, EZ], r = .0122 * HS, B = s > 0 ? ID.eyeL : ID.eyeR;
    const zr = [0, .13, .15, .40, .44, .50, .62, 1.1, 1.6]; grid(n(12), zr.length - 1, (u, v) => { const a = zr[Math.round(v * (zr.length - 1))], t = u * TAU, k = r * (a < .45 ? 1.02 : 1); return [E[0] + cos(t) * sin(a) * k, E[1] + sin(t) * sin(a) * k, E[2] + cos(a) * k]; }, B, (x, y, z, u, v) => { const a = zr[Math.round(v * (zr.length - 1))]; return a < .14 ? [.012, .01, .01] : a < .42 ? dark(iris, a > .3 ? .8 : 1.15) : a < .47 ? dark(iris, .3) : mix([.80, .78, .74], red, a > 1 ? .2 : .04); }, { rough: .16 });
    const lid = (e0, e1, k, bone, c) => grid(n(10), 4, (u, v) => { const a = lerp(-1.25, 1.25, u), e = lerp(e0(u), e1, v), R = r * k; return [E[0] + sin(a) * cos(e) * R * 1.12, E[1] + sin(e) * R, E[2] + cos(a) * cos(e) * R]; }, bone, (x, y, z, u, v) => v < .1 ? c : mix(sk, red, .14), { open: 1, rough: .6, ref: E });
    lid(u => .29 - .34 * (2 * u - 1) ** 2, 1.45, 1.12, ID.lids, dark(hc, .35)); lid(u => -.39 + .33 * (2 * u - 1) ** 2, -1.4, 1.09, 4, mix(sk, red, .35));
    grid(n(9), 3, (u, v) => { const x = lerp(.0125, .0510, u), y = .0325 + .0055 * sin(u * PI * .8) + (look.grin ? .002 : -.003) * u + (v - .5) * lerp(.0080, .0035, u) * (.5 + .5 * sin(PI * cl(u * 1.2 + .15))), l = hypot(x, y, .078), d = [x / l, y / l, sqrt(max(0, 1 - (x * x + y * y) / l / l))], R = ray(...d) + .0018 + .0022 * sin(v * PI); return [d[0] * R * HS * s, HY + d[1] * R * HS, d[2] * R * HS]; }, ID.brow, (x, y, z) => dark(hc, .75 + .3 * h3(x * 3e3, y * 3e3, 1)), { open: 1, ref: [0, HY, 0] }); }
  // ---------- каре: по черепу до висков, ниже прямые пряди до подбородка; слева заправлено за ухо, справа свободно ----------
  function bob() { const E0 = .10, SB = .44, EC = (a) => .39 + .09 * cos(a), top = a => hat ? EC(a) + .06 : PI / 2;
    const edge = (e, y, L) => { let a = e > .84 ? 0 : 1.0 * cl((.84 - e) / .56) ** .62; if (L) a = lerp(a, 1.86, ss(.42, .16, e)); else a = lerp(a, .98, ss(.3, .1, e)) + .10 * ss(-.03, -.1, y); return a; };
    const pt = (a, s, inn = 0) => { const c = cos(a), S = sin(a), bk = ss(.1, -.8, c), thk = .0165 + .004 * bk + (S < 0 ? .005 * abs(S) : 0) - inn, f = s >= SB ? (s - SB) / (1 - SB) : 0, e = lerp(E0, top(a), f), d = [S * cos(e), sin(e), c * cos(e)], x0 = d[0], pr = d[2] > -.35 ? .011 * exp(-((x0 / .10) ** 2)) * ss(.7, 1.0, e) : 0, r = ray(...d) + thk + .007 * ss(.5, 1.1, e) * (1 - ss(1.45, 1.57, e) * .3) - pr + .0016 * vn(a * 14, e * 2, 3); let x = d[0] * r, y = d[1] * r, z = d[2] * r;
      if (s < SB) { const t = 1 - s / SB, w = .0035 * vn(a * 9, t * 2, 5) * t; y = lerp(y, -.112 - .006 * bk + .004 * vn(a * 16, 1, 2), t); const k = 1 + .10 * sin(t * PI * .62) - .07 * t * t; x = x * k + S * w; z = (z < 0 ? z * (k - .20 * t * t) : z * k) + c * w; } return [x * HS, HY + y * HS, z * HS]; };
    const wt = (x, y) => { const w = ss(.01, -.085, (y - HY) / HS) * .95; return [[HB, w], [4, 1 - w]]; }, U = n(40), shade = (a, y, k) => dark(hc, cl(k * (.98 + .20 * vn(a * 17, y * 5, 1) + .15 * vn(a * 43, y * 9, 4)), .4, 1.35));
    const ang = (u, s) => { const m = cl((u * U - 1) / (U - 2)), t = m * 2 - 1, f = s >= SB ? (s - SB) / (1 - SB) : 0, e = lerp(E0, top(0), f), y = s < SB ? lerp(.01, -.11, 1 - s / SB) : .02, lap = u <= 0 || u >= 1; return [PI - t * (PI - edge(e, y, t > 0)), lap, t]; };
    grid(U, n(hat ? 15 : 22), (u, v) => { const s = v ** .92, [a0, lap, t] = ang(u, s), a = a0 + (lap ? Math.sign(t) * .10 : 0); return pt(a, s, lap ? .013 : 0); }, wt, (x, y, z, u, v) => { const [a] = ang(u, v ** .92), Y = (y - HY) / HS, p = !hat && abs(x) < .004 && z > -.02 && Y > .07 ? .55 : 1; return shade(a, y, p * (1.04 - .16 * ss(-.05, -.115, Y)) * (hat && v > .93 ? .6 : 1)); }, { open: 1, rough: .5, ref: [0, HY, 0] });
    grid(n(22), 3, (u, v) => { const s = v * SB * .95, [a] = ang(.06 + .88 * u, s); return pt(a, s, .011); }, wt, dark(hc, .48), { open: 1, rough: .8, flip: 1, ref: [0, HY, 0] });
    if (!hat) return; const h = rgb(look.hat); // кепка: купол с шестью швами, козырёк
    grid(n(26), n(8), (u, v) => { const a = u * TAU, f = cl((v * n(8) - 1) / (n(8) - 1)), e = lerp(EC(a), PI / 2, f), d = [sin(a) * cos(e), sin(e), cos(a) * cos(e)], r = ray(...d) + (v <= 0 ? .012 : .0245 + .006 * sin(f * PI) + .004 * f - .0012 * exp(-((wrap(a * 6) / .5) ** 2))); return [d[0] * r * HS, HY + d[1] * r * HS, d[2] * r * HS]; }, 4, (x, y, z, u, v) => dark(h, v < .13 ? .78 : (.97 + .05 * vn(x * 30, y * 30, z * 30)) * (abs(wrap(u * TAU * 6)) < .4 ? .86 : 1)), { rough: .85, ref: [0, HY, 0] });
    for (const f of [0, 1]) grid(n(14), 4, (u, v) => { const a = lerp(-1.0, 1.0, u), e = EC(a) + .035, d = [sin(a) * cos(e), sin(e), cos(a) * cos(e)], r = ray(...d) + .020, o = .072 * v * max(0, cos(a * 1.57)) ** .7; return [d[0] * r * HS * (1 + .06 * v), HY + (d[1] * r - .020 * v * v - .010 * v * (a * a) - f * .004) * HS, (d[2] * r + o) * HS]; }, 4, dark(h, f ? .5 : .84), { open: 1, rough: .85, flip: f, ref: [0, HY - .3, 0] }); }
  // ---------- волосы: оболочка над линией роста ----------
  if (look.hair.bob) bob(); else {
  const hr = look.hair, line = a => { a = abs(a) * 180 / PI; const K = hr.mane ? [[0, 57], [22, 53], [38, 40], [50, 18], [58, 0], [70, -6], [88, -4], [104, -14], [122, -34], [180, -42]] : [[0, 46 + 8 * hr.line], [28, 47 + 10 * hr.line], [48, 38 + 8 * hr.line], [60, 16], [70, 2], [80, -10], [84, 8], [97, 12], [112, -4], [130, -24], [180, -33]]; for (let i = 1; i < K.length; i++) if (a <= K[i][0]) return lerp(K[i - 1][1], K[i][1], ss(0, 1, (a - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))) * PI / 180; return -.55; };
  const thick = (d) => { const m = d[4] - line(d[3]), up = ss(.35, 1.0, d[4]), bk = ss(1.7, 2.6, abs(d[3])), t = lerp(lerp(hr.side, hr.back, bk), hr.top, up), front = 1 + .35 * ss(.9, .2, abs(d[3])) * up * ss(1.45, .9, d[4]); if (hr.mane) return [m, t * (1 - .5 * exp(-((d[0] / .035) ** 2)) * ss(-.5, 0, d[2]) * up)]; return [m, t * front]; }; // mane: пробор посередине, волны до ушей
  grid(n(44), n(20), (u, v) => { const t = u * 2 - 1, a = PI * (.7 * t + .3 * t * t * t), e = lerp(cap ? min(line(a) - .05, .36 + .10 * cos(a)) : line(a) - .05, PI / 2, v ** .85), d = [sin(a) * cos(e), sin(e), cos(a) * cos(e), a, e], [m, k] = thick(d), w = hr.wave, f = 13 + 22 * w;
      const st = .5 + .5 * vn(d[0] * 26 + 3, d[1] * 9, d[2] * 26), cu = vn(d[0] * f, d[1] * f + 7, d[2] * f), r = ray(d[0], d[1], d[2]) + (capped(...d) ? .019 : m < 0 ? -.002 : k * ss(-.02, hr.mane ? .13 : .30, m) * lerp(.80 + .28 * st, .85 + .45 * cu, w) + .0012); return [d[0] * r * HS, HY + d[1] * r * HS, d[2] * r * HS]; }, 4,
    (x, y, z) => { if (capped(x, y - HY, z)) return dark(cap, .96 + .06 * vn(x * 30, y * 30, z * 30)); const a = vn(x * 210, y * 34, z * 210), b = vn(x * 60 + 5, y * 20, z * 60); return dark(hc, cl(.92 + .28 * a + .22 * b, .5, 1.45)); }, { rough: .72, ref: [0, HY, 0] }); }

  if (cap) grid(n(16), 4, (u, v) => { const a = lerp(-1.0, 1.0, u), e = .455 - .05 * v, d = [sin(a) * cos(e), sin(e), cos(a) * cos(e)], r = ray(...d) + .0185, o = .062 * v * cos(a * 1.35); return [d[0] * r * HS, HY + (d[1] * r - .016 * v * v) * HS, (d[2] * r + o) * HS]; }, 4, dark(cap, .8), { open: 1, ref: [0, HY - .3, 0] });
  const g = new THREE.BufferGeometry(), at = (k, a, s, T = Float32Array) => g.setAttribute(k, new THREE.BufferAttribute(new T(a), s));
  at('position', P, 3); at('color', C, 3); at('uv', UV, 2); at('skinIndex', SI, 4, Uint8Array); at('skinWeight', SW, 4); at('aX', X, 2); g.setIndex(IX); g.computeVertexNormals();
  const N = g.attributes.normal.array; for (let i = 0; i < seams.length; i += 2) { const a = seams[i] * 3, b = seams[i + 1] * 3; if (hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) > 1e-5) continue; const v = [0, 1, 2].map(k => N[a + k] + N[b + k]), l = hypot(...v) || 1; for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = v[k] / l; }
  return g;
}
