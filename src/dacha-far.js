// ДАЧА, дали в ролике поездки: поля лоскутами, посадки, сёла, опоры и холмы до горизонта. Едут мимо вместе с дорогой.
// far(ctx, mat, solid) → { set(город?), roll(путь), open(), close() }. mat: материалы dacha-trip.js, open и close меняют дымку и дальность камеры.
import * as THREE from 'three';
const { sin, cos, PI, random, max, min, floor } = Math, rr = (a, b) => a + random() * (b - a), P = 960, COPY = 3, X0 = 258;
const FIELD = ['#c4a557', '#b99a2c', '#cdbd2c', '#93a452', '#7f9047', '#a8925c', '#8a9a4c', '#c9b36a'];
// кольцо силуэтов у самого горизонта: f(номер, угол) даёт высоту
const ring = (root, R, f, n) => { const p = [], ix = []; for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, h = f(i, a); p.push(cos(a) * R, -14, sin(a) * R, cos(a) * R, h, sin(a) * R); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.matrixAutoUpdate = true; root.add(m); return m; };
const wave = (a, q) => sin(a * 5 + q) * .5 + sin(a * 11 + q * 2) * .3 + sin(a * 23 + q * 3) * .2, wood = i => (sin(i * 12.9) * 43758.5 % 1) * 2.6;
const deep = new THREE.Color(), haze = (ctx, base) => { const f = ctx.scene.fog?.color; if (f) { const L = min(1, (f.r + f.g + f.b) / 1.5); for (const [m, c, k] of base) { deep.set(c).multiplyScalar(L); m.material.color.copy(f).lerp(deep, k); } } };
// дальность камеры и дымка: в игре они обычные, в Глевахе и в поездке видно дальше
// Киев стоит в полутора километрах, и вдали проступали бы белые дома: пока видно дальше, его улицу не рисуем вовсе. Чужое visible не трогаем, убираем со слоя камеры
let usual = 0, kyiv = null; const see = (ctx, far, k) => { usual ||= ctx.camera.far; if (far && !kyiv) { kyiv = ctx.scene.children.filter(o => /^(house|botsad|alarm):/.test(o.name) && o.layers.isEnabled(0)); for (const o of kyiv) o.layers.disable(0); } else if (!far && kyiv) { for (const o of kyiv) o.layers.enable(0); kyiv = null; }
  far ||= usual; if (ctx.camera.far !== far) { ctx.camera.far = far; ctx.camera.updateProjectionMatrix(); } ctx.fogK = k; };

export default function far(ctx, mat, solid) {
  const root = new THREE.Group(), tiles = [], LEAN = !!ctx.lean; root.name = 'trip:far';
  const G = new ctx.Batch(), T = new ctx.Batch(), S = new ctx.Batch(), up = [0, 1, 0], tint = new THREE.Color();
  const tree = (x, z, h, i) => { const w = h * .27, u = i / 4 + .004, e = (i + 1) / 4 - .004, k = T.p.length / 3; tint.set(`hsl(80 12% ${rr(70, 92)}%)`); [[-w, -.6, u, .004], [w, -.6, e, .004], [w, h, e, .996], [-w, h, u, .996]].forEach(([d, y, a, b]) => { T.p.push(x + d * .35, y, z + d); T.n.push(0, .92, .38); T.c.push(tint.r, tint.g, tint.b); T.t.push(a, b); }); T.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const flat = (x0, x1, z0, z1, y, c) => G.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], up, c);
  flat(-X0, X0, 0, P, -.5, '#8c9c56'); // под кусками дороги, видно только за их концом
  const house = (x, z) => { const w = rr(7, 10), d = rr(8, 12), h = rr(2.8, 3.4), r = h + rr(2.4, 3.4), c = x + w / 2, W = ['#d8c39a', '#d9d2c1', '#c9a98a', '#b7c4bf'][random() * 4 | 0], R = ['#7a4438', '#8a4a3a', '#5c5650', '#4f6a58'][random() * 4 | 0]; S.box(x, -.5, z, x + w, h, z + d, W); S.quad([x - .3, h - .1, z], [x - .3, h - .1, z + d], [c, r, z + d], [c, r, z], [-.6, .8, 0], R); S.quad([x + w + .3, h - .1, z + d], [x + w + .3, h - .1, z], [c, r, z], [c, r, z + d], [.6, .8, 0], R); };
  for (const s of [-1, 1]) {
    // лоскуты полей: колонки от дороги вдаль, в каждой свои межи
    const cols = [X0, 410, 640, 980, 1420]; for (let i = 0; i + 1 < cols.length; i++) { const a = cols[i], b = cols[i + 1], n = [4, 3, 3, 2][i]; let z = 0; for (let k = 0; k < n; k++) { const e = k === n - 1 ? P : P * (k + rr(.75, 1.2)) / n; flat(min(s * a, s * b), max(s * a, s * b), z, e, -.45 + i * .02, FIELD[(i * 3 + k * 5 + (s > 0 ? 2 : 0) + (random() * 2 | 0)) % FIELD.length]); if (k && i < 3) for (let x = a + 6; x < b; x += 13) tree(s * x, z + rr(-2, 2), rr(8, 13), [0, 0, 1, 3][random() * 4 | 0]); z = e; }
      if (i) for (let q = 0; q < P; q += [0, 8, 10, 13, 18][i]) if (sin(q * .013 + i * 2 + s) > -.72) tree(s * (a + rr(-3, 3)), q + rr(-2, 2), rr(10, 15) * (1 + i * .07), i === 2 && q % 400 < 150 ? 2 : [0, 0, 1, 3][random() * 4 | 0]); }
    // сразу за ближним полем густая посадка: прячет шов
    for (let q = 0; q < P; q += 6.5) tree(s * (X0 + rr(-3, 6)), q + rr(-2, 2), rr(9, 15), [0, 0, 0, 1, 3][random() * 5 | 0]);
    // село, водонапорка и опоры
    const v = s > 0 ? 180 : 620; for (let i = 0; i < 26; i++) { const x = 300 + (i % 4) * 26 + rr(-5, 5), z = v + (i / 4 | 0) * 24 + rr(-5, 5); house(s > 0 ? x : -x - 9, z); if (i % 2) tree(s * (x + 14), z + 9, rr(6, 10), 0); } { const x = s * 325, z = v - 24; S.box(x - .7, 0, z - .7, x + .7, 13, z + .7, '#8f9496'); S.box(x - 2.2, 13, z - 2.2, x + 2.2, 18, z + 2.2, '#a9b2b4'); }
    if (s > 0) for (let q = 0; q < P; q += 120) { const x = 282, z = q + 30; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.quad([x + a * 2.6, 0, z + b * 2.6], [x + a * 2.2, 0, z + b * 2.6], [x + a * .3, 30, z + b * .4], [x + a * .6, 30, z + b * .4], [0, 0, b], '#7f888b'); for (const y of [20, 25]) { S.box(x - 6, y, z - .18, x + 6, y + .35, z + .18, '#7f888b'); for (const e of [-5.7, 5.7]) for (let k = 0; k < 6; k++) { const Y = t => y - .6 - 16 * t * (1 - t) * .28 * 1.2, a = k / 6, c = (k + 1) / 6; S.quad([x + e, Y(a), z + a * 120], [x + e, Y(c), z + c * 120], [x + e, Y(c) + .13, z + c * 120], [x + e, Y(a) + .13, z + a * 120], [-1, 0, 0], '#3a4043'); } } }
    if (s < 0) for (const [x, z] of [[-470, 250], [-478, 262], [-470, 274], [-478, 286]]) { S.geo(new THREE.CylinderGeometry(5, 5, 26, 12), new THREE.Matrix4().makeTranslation(x, 13, z), '#c9c8bf'); S.geo(new THREE.ConeGeometry(5.3, 3.5, 12), new THREE.Matrix4().makeTranslation(x, 27.6, z), '#9aa0a2'); } } // элеватор
  // дорога дальше последнего куска
  flat(-6.2, 2.4, 0, P, -.4, '#6b6d70'); flat(5, 13.2, 0, P, -.4, '#6b6d70');
  const parts = [[G, mat.soil], [T, mat.tree], [S, solid]].map(([b, m]) => b.mesh(m, false, false)); for (let i = 0; i < COPY; i++) { const g = new THREE.Group(); for (const q of parts) { const o = new THREE.Mesh(q.geometry, q.material); g.add(o); } root.add(g); tiles.push(g); }
  // кромка мира: холмы с лесом или городские крыши, цветом почти в дымку
  const hills = [ring(root, 1440, (i, a) => 27 + 17 * wave(a, 1) + wood(i), 720), ring(root, 1340, (i, a) => 15 + 11 * wave(a, 4) + wood(i), 720)]; let hh = 0; const town = ring(root, 1330, i => { if (i % 6 === 0) hh = random() < .3 ? 12 : [26, 30, 44, 52, 70][random() * 5 | 0]; return i % 6 === 5 ? 14 : hh; }, 900);
  const base = [[hills[0], '#7f96a4', .12], [hills[1], '#61795e', .2], [town, '#7d8894', .2]]; let on = false;
  const me = { root, set(city) { town.visible = city; hills[1].visible = !city; },
    roll(run) { const o = -(run % P) - P; tiles.forEach((g, i) => { g.position.z = o + i * P; }); haze(ctx, base); },
    open() { on = true; see(ctx, 1480, LEAN ? .55 : .5); /* дальше уже дом и дача: их в ролике не рисуем */ },
    close() { if (on) { on = false; see(ctx, 0, 1); } } };
  for (const m of [...hills, town]) m.renderOrder = -1; return me;
}

// То же для самой Глевахи: за землёй карты лежат поля лоскутами, а по кругу холмы, они идут за игроком. root: группа участка, box: земля карты [x0, x1, z0, z1] в метрах от угла участка.
// vista(ctx, root, box) → { step(x, z), leave() }. Дальние деревья и посадки сажает dacha-land.js вместе с остальными.
export function vista(ctx, root, [x0, x1, z0, z1]) {
  const G = new ctx.Batch(), g = new THREE.Group(), LEAN = !!ctx.lean, E = 1180; g.name = 'dacha:vista'; root.add(g);
  const cut = (a, b, n) => { const r = [a]; for (let i = 1; i < n; i++) r.push(a + (b - a) * (i + rr(-.2, .2)) / n); return [...r, b]; }, xs = [...cut(x0 - E, x0 - 6, 5), ...cut(x0 + 170, x1 - 170, 2), ...cut(x1 + 6, x1 + E, 5)], zs = [...cut(z0 - E, z0 - 6, 5), ...cut(z0 + 200, z1 - 200, 2), ...cut(z1 + 6, z1 + E, 5)];
  const out = (a, b, c, d) => b <= x0 || a >= x1 || d <= z0 || c >= z1; let i = 0; // поле рисуем, только если оно целиком за землёй карты; под всем лежит луг
  for (const [a, b, c, d] of [[x0 - E, x0, z0 - E, z1 + E], [x1, x1 + E, z0 - E, z1 + E], [x0, x1, z0 - E, z0], [x0, x1, z1, z1 + E]]) G.quad([a, -.3, d], [b, -.3, d], [b, -.3, c], [a, -.3, c], [0, 1, 0], '#7f9150');
  for (let j = 0; j + 1 < zs.length; j++) for (let k = 0; k + 1 < xs.length; k++) { const [a, b, c, d] = [xs[k], xs[k + 1], zs[j], zs[j + 1]]; if (out(a, b, c, d)) G.quad([a, .1, d], [b, .1, d], [b, .1, c], [a, .1, c], [0, 1, 0], FIELD[(i++ * 5 + j * 3) % FIELD.length]); }
  const land = G.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false, false); land.name = 'dacha:vista-land'; g.add(land);
  const hills = [ring(g, 1080, (i, a) => 24 + 15 * wave(a, 2) + wood(i), 540), ring(g, 1010, (i, a) => 13 + 9 * wave(a, 5) + wood(i), 540)], base = [[hills[0], '#7f96a4', .14], [hills[1], '#61795e', .22]]; for (const m of hills) { m.renderOrder = -1; m.name = 'dacha:vista-hills'; }
  return { step(x, z) { see(ctx, 1100, LEAN ? .55 : .5); for (const m of hills) m.position.set(x, 0, z); haze(ctx, base); }, leave() { see(ctx, 0, 1); } };
}
