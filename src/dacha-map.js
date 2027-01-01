// ДАЧА, карта местности: дороги, поля, лес, тропинки и рельеф. Только числа, без three.js: по ним растёт зелень (dacha-land.js) и рисуется карта.
// Считает в метрах карты: +z север (посадка и поле), +x запад (лес), -z юг (магазины, станция, остановка). Двор считает иначе: карта = 20 - x, 8 - z, для него heightAt и kindAt.
// Взаимное положение мест снято с настоящей карты посёлка, расстояния сжаты, лишние одинаковые улочки выброшены. Названий улочек нет нарочно.
// Посадка идёт к улицам наискось, магазины, рельсы и трасса тоже, под другим углом. Поэтому север придуман ровным (flat) и скошен функцией warp, а юг живёт в своих осях (south): u вдоль улицы с магазинами на Киев, v от неё к трассе.
const { sin, cos, min, max, abs, hypot, floor, sqrt } = Math, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const MX = 20, MZ = 8, LAND = { x0: -270, x1: 318, z0: -372, z1: 300, s: 4 }, HOLE = { x0: -22, x1: 42, z0: -12, z1: 44 }; // вся земля и кусок, который рисует сам участок
export const LIM = { x0: -178, x1: 294, z1: 233 }, ROAD = 47, LANES = [168, 66, -46, -142]; // куда пускают на севере; дорога у посадки; четыре улицы вниз: у леса, левая, правая, крайняя
export const ROWS = [-36, -76, -116, -156], NROW = 47; // поперечные улицы ниже нашей (последняя не доходит до леса) и одна выше, только слева
const KX = -28, slope = x => x < KX ? .27 * (x - KX) : x < 172 ? .4 * (x - KX) : 80 + .06 * (x - 172), deep = x => 300 + 500 * ss(172, 215, x);
export const warp = (x, z) => { const k = slope(x); return z < ROAD ? z + k : ROAD + k + (z - ROAD) * (1 - k / deep(x)); }, flat = (x, z) => { const k = slope(x), d = z - ROAD - k; return d < 0 ? z - k : ROAD + d / (1 - k / deep(x)); };
// южные оси: начало в метрах двора там, где крайняя улица выходит к магазинам
export const S0 = { x: 162, z: 236, a: Math.atan(.25) }, CA = cos(S0.a), SA = sin(S0.a);
export const south = (u, v) => [S0.x + u * CA - v * SA, S0.z + u * SA + v * CA], unsouth = (x, z) => { x -= S0.x; z -= S0.z; return [x * CA + z * SA, z * CA - x * SA]; };
// юг: улица v=0, переезд u=88, велопаркинг u=-112..-76, лестница на платформу u=38; рельсы, платформы и трасса по v
export const SOUTH = { cross: [84, 92], bike: { u0: -112, u1: -76, v0: 31.8, v1: 37.2 }, stair: [36, 40], plat: [-60, 44], RZ: 45, near: [38.4, 41.7], far: [48.3, 51.6], road: 78.5, foot: [-72, -60], stop: [61, 66], shop: [-10.5, 11.2], lot: [-6.8, 17.75] }; // lot: место старой машины у магазина
const U = (u, v) => { const [x, z] = south(u, v); return [MX - x, MZ - z]; }, shopZ = x => MZ - S0.z - .25 * (MX - x - S0.x); // точка юга на карте; где улица с магазинами на этом x
// опушка: угол у посадки, поле вдаётся в лес, потом лес выступает и идёт ровно
const EDGE = [[36, 171], [57, 171], [75, 177], [94, 187], [110, 190], [127, 184], [148, 173], [172, 161], [196, 156], [232, 155], [330, 155]];
export const edge = z => { let i = 1; while (i < EDGE.length - 1 && z > EDGE[i][0]) i++; const [a, p] = EDGE[i - 1], [b, q] = EDGE[i]; return p + (q - p) * ss(a, b, z); };
export const along = (x, z) => (x - 133) * .515 + (z - 72.5) * .857, skew = (x, z) => x - .72 * (z - 72.5), east = z => -154 + .1 * (z - 47), top = x => 209 + .07 * (x - 155); // полоски косые; правый край поля; дорога за полем
const on = (a, L) => { const z = 72.5 + (L - (a - 133) * .515) / 1.228; return [a + .72 * (z - 72.5), z]; }, side = z => [edge(z) - 4.4, z], right = z => [east(z), z], FX = x => 151 + (x - 62) * 1.42, FZ = z => 47 + (z - 47) * 1.5; // лесные точки записаны мельче и растянуты
export const wood = (x, z) => [FX(x), warp(FX(x), FZ(z))];

// k: track две колеи, trail тропинка, dirt накатанная дорога, asph асфальт; w: ширина. north: точки ровные, их скосит warp
const north = [
  { k: 'dirt', w: 4.4, p: [[317, 47], [290, 47], [230, 47.4], [168, 47], [110, 47.2], [66, 47], [10, 46.8], [-46, 47], [-100, 47.2], [-142, 47], [-174, 47], [-268, 47.4]] },
  { k: 'track', w: 4.4, p: [[164, 47], [166, 54], ...[64, 78, 92, 106, 120, 136, 152, 168, 186, 206, 230].map(side)] },                         // вдоль леса
  { k: 'track', w: 4.2, p: [47, 62, 84, 112, 140, 168, 190].map(right) }, { k: 'track', w: 4.2, p: [side(208), [110, top(110)], [40, top(40) + .6], [-50, top(-50) - .5], [-110, top(-110)], right(190)] }, // правый край и за полем: кругом можно обойти
  { k: 'trail', w: 1.8, p: [[66, 48], [66.9, 53], [65.6, 57], [66.3, 61.2]] }, { k: 'trail', w: 1.8, p: [[-46, 48], [-45.2, 53], [-46.7, 57], [-46, 61.3]] }, // протоптали через посадку: с наших улиц сразу в поле
  { k: 'trail', w: 1.7, p: [[167, 61.4], [70, 61.2], [-26, 61.4], [-90, 61.3], [-151, 61.2]] }, { k: 'track', w: 4, p: [[-26, 61.4], on(-30.5, -54), on(-31, 0), on(-30, 38), on(-30.5, 64), [68, top(68)]] }, { k: 'track', w: 3.8, p: [on(-30.5, 45), on(21, 46), side(119)] },
  // лес: большая дорожка дугой, две через опушку и мелкие между ними
  ...[{ k: 'track', w: 3.6, p: [[62, 47], [80, 49.5], [99, 54], [115, 63], [124, 78], [126, 94], [122, 112], [117, 134], [112, 153], [102, 172]] }, { k: 'trail', w: 1.7, p: [[86, 88], [96, 95], [110, 103], [122, 112], [136, 122], [150, 129], [162, 130]] }, { k: 'trail', w: 1.7, p: [[63, 143], [72, 149], [88, 154], [112, 153], [128, 159], [146, 163], [162, 162]] },
    { k: 'trail', w: 1.3, p: [[99, 54], [102, 68], [98, 82], [96, 95]] }, { k: 'trail', w: 1.5, p: [[124, 78], [138, 82], [147, 96], [145, 112], [136, 122]] }, { k: 'trail', w: 1.5, p: [[115, 63], [130, 61], [146, 60], [162, 62]] }, { k: 'trail', w: 1.3, p: [[146, 60], [151, 72], [150, 84], [147, 96]] },
    { k: 'trail', w: 1.5, p: [[136, 122], [140, 138], [135, 150], [128, 159]] }, { k: 'trail', w: 1.3, p: [[96, 95], [92, 110], [96, 126], [106, 136], [117, 134]] }, { k: 'trail', w: 1.2, p: [[96, 126], [86, 132], [80, 142], [72, 149]] }].map(P => ({ ...P, p: P.p.map(([x, z]) => [FX(x), FZ(z)]) })),
];
const lane = (x, z0) => ({ k: 'dirt', w: 4.6, s: 3, p: [[x, warp(x, 47)], [x + .25, lerp(warp(x, 47), z0, .3)], [x - .25, lerp(warp(x, 47), z0, .7)], [x, z0]] }), row = (z, a = 0) => ({ k: 'dirt', w: 4.4, s: 3, p: [[LANES[a], z], [LANES[a] * .4 - 30, z + .25], [LANES[3] * .5, z - .25], [LANES[3], z]] });
export const PATHS = [
  { k: 'track', w: 4.4, s: 2, p: [[41, 4.9], [66, 4.9], [116, 5.1], [168, 4.9]] }, { k: 'track', w: 4.4, s: 2, p: [[-21, 4.9], [-46, 4.9], [-94, 4.7], [-142, 4.9]] }, { k: 'dirt', w: 4.4, s: 3, p: [[168, NROW], [118, NROW + .2], [66, NROW]] },
  row(ROWS[0]), row(ROWS[1]), row(ROWS[2]), row(ROWS[3], 1), lane(168, ROWS[2]), ...LANES.slice(1).map(x => lane(x, shopZ(x) + 1.5)),
  { k: 'asph', w: 7.4, s: 3, p: [U(-336, 0), U(-221, 0), U(-60, 0), U(116, 0), U(262, 0)] }, { k: 'asph', w: 5.4, p: [U(88, 3), U(88, 39.6)] }, { k: 'asph', w: 5.4, p: [U(88, 50.4), U(88, 69)] }, { k: 'asph', w: 5.4, p: [U(88, -3), U(88.3, -20), U(88.3, -52), U(100, -58), U(210, -56)] },
  { k: 'dirt', w: 4, s: 2, p: [U(-68, 3), U(-68.3, 14), U(-68, 27), U(-69.5, 32), U(-75.4, 32.9)] }, { k: 'trail', w: 2.4, p: [U(-68, 30), U(-66.5, 38), U(-65, 45), U(-65, 52)] }, { k: 'dirt', w: 3, p: [U(38, 4), U(38, 35)] }, { k: 'trail', w: 1.8, p: [U(46.4, 50.1), U(60, 50.3), U(84, 50)] }, { k: 'trail', w: 1.8, p: [U(46.6, 39.7), U(58, 39.5), U(72, 39.8), U(85.6, 39.7)] },
  ...north.map(P => ({ ...P, p: P.p.map(([x, z]) => [x, warp(x, z)]) })),
];
// поляны: x, z, радиус, чем цветут
export const GLADES = [[109, 82, 8, 'bell'], [104, 118, 8, 'mix'], [136, 99, 9.5, 'camp'], [138, 70, 7, 'white'], [152, 146, 9, 'mix'], [90, 66, 5.5, 'mix'], [90, 143, 6, 'bell'], [126, 140, 6.5, 'white']].map(([x, z, ...q]) => [...wood(x, z), q[0] * 1.2, q[1]]);
export const CROPS = { 3: 'sun', 4: 'wheat', 5: 'rape', 6: 'meadow' }, STRIPS = [5, 4, 6, 5, 3, 4, 5, 6];

// тропа сглажена: точки через шаг s
export const curve = (P, s = 1) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)], n = max(1, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / s)); for (let j = 0; j < n; j++) { const t = j / n, f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); o.push([f(0), f(1)]); } } o.push(P.at(-1)); return o; };

// расстояние до края ближайшей дороги (внутри меньше нуля), сетка через метр
const NX = LAND.x1 - LAND.x0 + 1, NZ = LAND.z1 - LAND.z0 + 1; let far = null;
function bake() { far = new Float32Array(NX * NZ).fill(9); for (const P of PATHS) { const r = P.w / 2 + 6, q = curve(P.p, .6); for (const [x, z] of q) for (let j = max(0, Math.ceil(z - r - LAND.z0)); j <= min(NZ - 1, z + r - LAND.z0); j++) for (let i = max(0, Math.ceil(x - r - LAND.x0)); i <= min(NX - 1, x + r - LAND.x0); i++) { const d = hypot(i + LAND.x0 - x, j + LAND.z0 - z) - P.w / 2; if (d < far[j * NX + i]) far[j * NX + i] = d; } } }
export function toPath(x, z) { if (!far) bake(); const u = min(NX - 1.001, max(0, x - LAND.x0)), v = min(NZ - 1.001, max(0, z - LAND.z0)), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * NX + i; return (far[k] * (1 - a) + far[k + 1] * a) * (1 - b) + (far[k + NX] * (1 - a) + far[k + NX + 1] * a) * b; }
export const glade = (x, z) => { let m = 9, g = null; for (const q of GLADES) { const d = hypot(x - q[0], z - q[1]) / q[2] + .12 * sin(x * .9 + q[0]) * sin(z * .8); if (d < m) { m = d; g = q; } } return [m, g]; };

// звериные тропки: на карте их нет, человек замечает только примятую полоску без кустов. beast: метры до ближайшей
export const BEAST = [[[86, 88], [79, 95], [82, 106], [76, 117], [83, 127], [80, 142]], [[102, 68], [109, 82], [118, 88], [122, 99], [133, 99], [147, 96]], [[96, 95], [104, 107], [104, 118], [110, 126], [126, 140], [135, 150]], [[124, 78], [130, 71], [138, 70], [143, 65], [156, 71], [161, 84], [156, 97], [160, 112], [150, 129]], [[88, 154], [98, 146], [97, 137], [90, 143], [84, 137]], [[140, 138], [150, 140], [152, 146], [158, 152], [146, 163]], [[80, 57], [87, 64], [90, 66], [96, 75], [89, 80], [86, 88]]].map((P, k) => curve(P.map(([x, z], i) => wood(x + 1.6 * sin(i * 2.7 + k), z + 1.4 * sin(i * 1.9 + k * 2))), 1));
const near = new Map(); for (const P of BEAST) for (const p of P) { const k = floor(p[0] / 4) + ',' + floor(p[1] / 4); (near.get(k) ?? near.set(k, []).get(k)).push(p); }
export const beast = (x, z) => { let m = 4; const a = floor(x / 4), b = floor(z / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of near.get((a + i) + ',' + (b + j)) ?? []) { const d = hypot(p[0] - x, p[1] - z); if (d < m) m = d; } return m; };

// что растёт: 0 трава, 1 лес, 2 поляна, 3 подсолнухи, 4 пшеница, 5 рапс, 6 луг, 7 посадка, 9 дачи
export function zone(x, zz) {
  const z = flat(x, zz); if (z < 44.2) return 9; if (z < 51.5) return 0;
  const e = edge(z), r = east(z); if (x > e) return glade(x, zz)[0] < 1 ? 2 : 1;
  if (z < 59.4 && x < 160 && x > r + 3.4) return 7; if (z < 63.4 && x > r + 3 && z < 70) return 0; if (x < r - 3) return 7; if (x < r + 2.8 || x > e - 7.4) return 0;
  const t = top(x), L = along(x, z), a = skew(x, z); if (abs(z - t) < 2.8) return 0; if (z > t) return z > 233 ? 7 : 4;
  if (abs(a + 30.5) < 3) return 0; if (a > -30.5) return L < 42.4 ? 3 : L > 47.6 ? 4 : 0; const q = (L + 122) / 27, i = floor(q); return (q - i) * 27 < 1.6 ? 0 : STRIPS[min(7, max(0, i))]; }

// рельеф: у домов ровно, дальше мягкие бугры. Высота берётся с той же сетки, что и рисуется
const raw = (x, z) => { const A = ss(58, 96, flat(x, z)); if (!A) return 0; const f = ss(-4, 16, x - edge(flat(x, z))); return A * ((.95 + .7 * f) * sin(x * .038 + .6) * cos(z * .043) + (.3 + .45 * f) * sin(x * .083 + z * .061) + .3 * f * sin(x * .19) * sin(z * .17)); };
const S = LAND.s, GX = (LAND.x1 - LAND.x0) / S + 1, GZ = (LAND.z1 - LAND.z0) / S + 1; let hs = null;
export function height(x, z) { if (z < 16 || z < 134 && flat(x, z) < 52) return 0; if (!hs) { hs = new Float32Array(GX * GZ); for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) hs[j * GX + i] = raw(LAND.x0 + i * S, LAND.z0 + j * S); }
  const u = min(GX - 1.001, max(0, (x - LAND.x0) / S)), v = min(GZ - 1.001, max(0, (z - LAND.z0) / S)), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * GX + i, p = hs[k], q = hs[k + 1], r = hs[k + GX], t = hs[k + GX + 1]; return a + b < 1 ? p + (q - p) * a + (r - p) * b : t + (r - t) * (1 - a) + (q - t) * (1 - b); }
export const kind = (x, z) => toPath(x, z) < 0 ? unsouth(MX - x, MZ - z)[1] > -4 ? 'asphalt' : 'ground' : 'grass', heightAt = (x, z) => height(MX - x, MZ - z), kindAt = (x, z) => kind(MX - x, MZ - z);
