// МАНЕШКА: раз в пять минут приходит в гости, ложится отдохнуть на диван или на кровать Владоса и потом уходит.
// Её можно взять на руки, положить в другом месте или выкинуть с балкона: мультяшно, она отряхивается и потом приходит снова.
// Внешность: LOOKS.maneshka в friend-body.js, здесь юбка, длинная футболка, пучок и рисунки. В комнате с друзьями у каждого своя.
import * as THREE from 'three';
import { indoor } from './materials.js';
import { ID, BN } from './friend-body.js';

const EVERY = 300, FIRST = 60;            // секунд между приходами; первый приход после начала игры
const SAY = {
  came: ['Привет! Я прилягу на минутку.', 'Я не в гости, я полежать.', 'Всем привет. Где тут мягко?', 'Ой, ноги гудят. Я на минуточку.'],
  rest: ['Хорошо лежим.', 'Ещё пять минуточек.', 'Не обращайте внимания, я отдыхаю.', 'Как же тут мягко.'],
  held: ['Эй! Я же лежала!', 'О, меня несут. Удобно.', 'Куда мы идём?', 'Только не на балкон!'],
  put: ['Спасибо. Тут тоже неплохо.', 'Ладно, полежу здесь.', 'Мягче было на диване.'],
  fly: ['Я ещё верну-у-усь!', 'Ну зачем же та-а-ак!', 'Лечу-у-у!'],
  ok: ['Я цела! Сейчас отряхнусь и вернусь.', 'Мягкая посадка. Ждите, я поднимаюсь!', 'Ничего, тут тоже свежо. Скоро буду!'],
  bye: ['Отдохнула. Всем пока!', 'Ну всё, я побежала.', 'Спасибо за диван!'],
};
const { sin, cos, PI, hypot, atan2, min, max, abs, sign, random } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cl = (v, a = 0, b = 1) => min(b, max(a, v)), ss = t => t * t * (3 - 2 * t), rr = (a, b) => a + random() * (b - a), any = a => a[random() * a.length | 0], wrap = a => a - 2 * PI * Math.round(a / (2 * PI));

// ================= ОДЕЖДА И РИСУНКИ =================
// полотно вокруг обеих ног: кольца идут вдоль ног, поэтому юбка сгибается вместе с ними. rows: [место, запас]; место -0.2 пояс, 0 таз, .5 колени, 1 щиколотки
const SEG = 30;
class Cloth {
  constructor(fig, mat, color, rows, flare) {
    this.fig = fig; this.rows = rows; this.flare = flare; const n = rows.length, I = [], C = [], c = new THREE.Color(color), g = this.g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) for (let j = 0; j < SEG; j++) { const k = i === n - 2 ? .75 : .93 + .14 * abs(sin(j * 2.3)) + .05 * sin(i * 1.7); C.push(c.r * k, c.g * k, c.b * k); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * SEG + j, b = i * SEG + (j + 1) % SEG; I.push(a, b, a + SEG, b, b + SEG, a + SEG); }
    this.P = new Float32Array(n * SEG * 3); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * SEG * 2), 2)); g.setIndex(I);
    const m = this.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.name = 'maneshka:cloth'; fig.root.add(m);
    this.v = Array.from({ length: 14 }, () => V());
  }
  // root.matrixWorld уже свежая; считаем в координатах фигуры
  update(inv) { const b = this.fig.b, [hl, kl, al, hr, kr, ar, pv, X, L, R, c, d, T, Z] = this.v, at = (o, i) => o.setFromMatrixPosition(b[i].matrixWorld).applyMatrix4(inv);
    at(hl, ID.thighL); at(kl, ID.shinL); at(al, ID.footL); at(hr, ID.thighR); at(kr, ID.shinR); at(ar, ID.footR); at(pv, ID.spine); X.subVectors(hl, hr).normalize();
    const leg = (o, h, k, a, s) => s < .5 ? o.lerpVectors(h, k, s * 2) : o.lerpVectors(k, a, s * 2 - 1), dirAt = s => { leg(L, hl, kl, al, max(0, s - .16)); leg(R, hr, kr, ar, max(0, s - .16)); c.addVectors(L, R); leg(L, hl, kl, al, min(1, s + .16)); leg(R, hr, kr, ar, min(1, s + .16)); return T.addVectors(L, R).sub(c).normalize(); };
    this.rows.forEach(([s, r], i) => { dirAt(max(0, s)); if (s < 0) { const up = V().addVectors(hl, hr).multiplyScalar(.5).sub(pv).normalize(); T.lerp(up, min(1, -s * 5)).normalize(); }
      leg(L, hl, kl, al, max(0, s)); leg(R, hr, kr, ar, max(0, s)); if (s < 0) { L.addScaledVector(T, s); R.addScaledVector(T, s); } c.addVectors(L, R).multiplyScalar(.5); d.subVectors(L, R).multiplyScalar(.5); Z.crossVectors(X, T).normalize().negate();
      for (let j = 0; j < SEG; j++) { const a = j / SEG * PI * 2, ca = cos(a), sa = sin(a), ux = X.x * ca + Z.x * sa, uy = X.y * ca + Z.y * sa, uz = X.z * ca + Z.z * sa, q = cl((ux * d.x + uy * d.y + uz * d.z) * 24, -1, 1), rr = r * (1 + this.flare * max(0, s) * (sin(a * 7 + 1) * .6 + sin(a * 11) * .4)), o = (i * SEG + j) * 3;
        this.P[o] = c.x + d.x * q + ux * rr; this.P[o + 1] = c.y + d.y * q + uy * rr; this.P[o + 2] = c.z + d.z * q + uz * rr; } });
    this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals(); }
}
// рисунки: слева татуировки на предплечья, справа вверху знак на шею, справа внизу розовый принт на спину. Всё придумано, не срисовано
function ink() { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#33373f'; g.lineWidth = 6;
  const line = (...p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); }, ring = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2, k = i % 2 ? r * .42 : r; g.lineTo(x + cos(a) * k, y + sin(a) * k); } g.closePath(); g.stroke(); };
  star(60, 60, 34); line([120, 40], [230, 74]); line([124, 60], [214, 88]); for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(66 + cos(i * PI / 3) * 24, 180 + sin(i * PI / 3) * 24, 17, 10, i * PI / 3, 0, 7); g.stroke(); } ring(66, 180, 9);
  ring(180, 176, 36); ring(168, 168, 5); ring(192, 168, 5); g.beginPath(); g.arc(180, 180, 17, .3, 2.8); g.stroke(); for (let i = 0; i < 4; i++) line([24, 262 + i * 15], [112, 254 + i * 15]); line([140, 330], [170, 250], [200, 330], [150, 290], [224, 282]);
  g.beginPath(); g.moveTo(20, 400); g.bezierCurveTo(70, 340, 120, 460, 176, 386); g.bezierCurveTo(200, 360, 236, 380, 230, 420); g.stroke(); for (let i = 0; i < 5; i++) line([44 + i * 34, 402 - (i % 2) * 12], [56 + i * 34, 436]); star(200, 474, 22); ring(60, 474, 16); line([90, 474], [160, 474]);
  g.lineWidth = 9; for (let i = 0; i < 4; i++) { const w = [46, 66, 60, 34][i]; line([384 - w, 70 + i * 30], [384 + w, 70 + i * 30]); } g.lineWidth = 6; g.beginPath(); g.ellipse(384, 114, 84, 72, 0, 0, 7); g.stroke();
  g.fillStyle = '#ec9ccb'; for (const s of [-1, 1]) { const p = (x, y) => [384 + s * x, 256 + y]; for (const q of [[[4, 14], [26, 84], [84, 30], [58, 104], [122, 96], [66, 140], [112, 196], [48, 166], [30, 246], [4, 176]], [[10, 60], [40, 6], [32, 80]], [[70, 180], [104, 240], [44, 206]]]) { g.beginPath(); q.forEach((e, i) => i ? g.lineTo(...p(...e)) : g.moveTo(...p(...e))); g.closePath(); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// лист на теле: f(u, v) -> точка в координатах скелета; кость держит его на месте
function sheet(fig, bone, mat, nu, nv, f, uv) { const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position, T = g.attributes.uv, [, , bx, by, bz] = BN[bone];
  for (let i = 0; i < P.count; i++) { const u = T.getX(i), v = T.getY(i), q = f(u, v); P.setXYZ(i, q[0] - bx, q[1] - by, q[2] - bz); T.setXY(i, uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])); }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = 'maneshka:ink'; m.receiveShadow = true; fig.b[bone].add(m); }
function dress(ctx, fig) {
  const cloth = indoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide })), draw = indoor(new THREE.MeshStandardMaterial({ map: ink(), alphaTest: .45, roughness: .8, side: THREE.DoubleSide }));
  const skirt = new Cloth(fig, cloth, '#17171a', [[-.10, .070], [-.04, .098], [.04, .106], [.16, .106], [.30, .100], [.42, .098], [.54, .101], [.66, .107], [.78, .114], [.89, .121], [.985, .127], [.97, .115]], .10);
  const tee = new Cloth(fig, cloth, '#26262b', [[-.18, .066], [-.13, .090], [-.07, .104], [0, .114], [.08, .118], [.17, .121], [.25, .123], [.33, .125], [.32, .112]], .05);
  // пучок низко на затылке, пара выбившихся прядей
  const B = new ctx.Batch(), [, , hx, hy, hz] = BN[ID.head], at = (x, y, z, sx, sy, sz, rx = 0) => new THREE.Matrix4().compose(V(x - hx, y - hy, z - hz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), V(sx, sy, sz)), H = '#1c1512';
  B.geo(new THREE.SphereGeometry(1, 20, 14), at(0, 1.603, -.128, .043, .037, .034), H); B.geo(new THREE.TorusGeometry(.030, .013, 10, 22), at(0, 1.603, -.141, 1.05, .92, 1), '#251c17'); B.geo(new THREE.SphereGeometry(1, 14, 10), at(.006, 1.583, -.150, .018, .015, .015), H);
  const hair = (...p) => B.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => V(q[0] - hx, q[1] - hy, q[2] - hz))), 12, .0022, 5), new THREE.Matrix4(), H);
  for (const s of [-1, 1]) { hair([s * .066, 1.660, .034], [s * .078, 1.625, .036], [s * .077, 1.585, .026], [s * .070, 1.556, .024]); hair([s * .030, 1.600, -.145], [s * .050, 1.575, -.150], [s * .052, 1.545, -.140]); }
  const m = B.mesh(ctx.mats.paint, false, true); m.matrixAutoUpdate = true; m.name = 'maneshka:bun'; fig.b[ID.head].add(m);
  // предплечья, шея, спина
  const ARM = [[1.10, .0390, .0428], [1.075, .0400, .0436], [1.03, .0376, .0414], [.99, .0345, .0386], [.95, .0304, .0350], [.92, .0266, .0312]], arm = y => { let i = 1; while (i < ARM.length - 1 && ARM[i][0] > y) i++; const a = ARM[i - 1], b = ARM[i], t = cl((a[0] - y) / (a[0] - b[0])); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  for (const s of [1, -1]) sheet(fig, ID[s > 0 ? 'farmL' : 'farmR'], draw, 22, 10, (u, v) => { const y = .925 + v * .17, [a, b] = arm(y), t = -2.3 + u * 4.6; return [s * (.182 + cos(t) * a), y, -.012 + sin(t) * b]; }, s > 0 ? [0, 0, .5, 1] : [.5, 1, 0, 0]);
  sheet(fig, ID.neck, draw, 10, 4, (u, v) => { const t = .75 - u * .95; return [cos(t) * .0530, 1.497 + v * .046, -.013 + sin(t) * .0565]; }, [.5, .5, 1, 1]);
  sheet(fig, ID.chest, draw, 14, 10, (u, v) => { const x = (.5 - u) * .22, y = 1.15 + v * .24, w = y > 1.33 ? .186 : .176, z = y > 1.25 ? .119 - (y - 1.25) * .10 : .113 + (y - 1.15) * .06; return [x, y, -(z + .006) * max(0, 1 - (abs(x) / w) ** 2.35) ** (1 / 2.35)]; }, [.5, 0, 1, .5]);
  const inv = new THREE.Matrix4(); return () => { fig.root.updateMatrixWorld(true); inv.copy(fig.root.matrixWorld).invert(); skirt.update(inv); tee.update(inv); };
}

// ================= ПОВЕДЕНИЕ =================
export default function maneshka(ctx) {
  const p = ctx.player, F = ctx.friend; if (!p || !F?.guest || ctx.query.has('cam')) return;
  const { camera, PLAN } = ctx, Y = PLAN.YF, HALL = { x: 2.0, z: 5.95 }, OUTSIDE = { x: .62, z: 5.95 }, BAL = PLAN.BALCONY;
  const SPOTS = [ // куда ложится: середина тела, высота, лицом куда, откуда подойти
    { id: 'sofa', x: 4.80, z: 3.70, y: Y + .43, yaw: PI / 2, gates: [[5.45, 3.7], [5.45, 3.2], [5.5, 2.7], [5.45, 4.2]] },
    { id: 'bed', x: 8.20, z: 3.98, y: Y + .25, yaw: -PI / 2, gates: [[8.3, 2.70], [7.8, 2.70], [8.8, 2.70], [9.45, 3.3]] } ];
  const m = { mode: 'off', t: FIRST, x: 0, y: 0, z: 0, yaw: 0, k: 0, path: [], spin: 0, talk: 0, spot: null }; let G = null, dress1 = null, next = null, sofa = null;
  const say = (k, force) => { if (!force && (ctx.talk?.open || F.talking || p.paused)) return; const text = any(SAY[k]); m.talk = .6 + text.length * .055; ctx.talk?.say?.({ who: ctx.heroes.maneshka.ru, text, time: 2 + text.length * .05 }); };
  const near = (r = 9) => hypot(p.x - m.x, p.z - m.z) < r && abs(p.y - m.y) < 2.5, go = (mode, t = 0) => { m.mode = mode; m.t = t; }, sound = (n, gain, o) => ctx.sound?.play?.(n, { pos: [m.x, m.y + .5, m.z], gain, ...o });
  const seats = on => { sofa ??= ctx.sit?.list.filter(s => abs(s.y - Y) < .1 && s.x < 4.95 && abs(s.z - 3.7) < 1.1 && s.x > 4.2) ?? []; for (const s of sofa) s.gone = on; }; // пока лежит, на диван не садятся
  const door = open => { const D = ctx.doors?.entry; if (!D) return true; if (open) { D.to = 1; D.box.off = D.wait = true; return D.k > .85; } D.to = 0; D.wait = true; return true; };
  const crowd = () => { const a = [p]; if (!F.gone) a.push(F.pos); for (const q of ctx.mates?.list.values() ?? []) if (q.on && q.vis) a.push(q); return a; };
  const taken = s => crowd().some(q => abs(q.y - Y) < 1.2 && hypot(q.x - s.x, q.z - s.z) < 1.05);
  const route = (x, z) => F.path(m.x, m.y, m.z, x, z);
  function choose() { for (const s of [...SPOTS].sort(() => random() - .5)) { if (taken(s)) continue; for (const [x, z] of s.gates) { if (!p.free(x, z, Y)) continue; const w = route(x, z); if (w) { m.spot = s; m.path = [...w.map(q => [q[0], q[1]]), [x, z]]; return true; } } } return false; }
  function hide(t) { seats(false); m.k = 0; m.spin = 0; m.spot = null; go('off', t); G?.update(0, { visible: false }); }
  // шаг по дорожке; true, когда дошла
  function walk(dt, speed) { const w = m.path; while (w.length && hypot(w[0][0] - m.x, w[0][1] - m.z) < (w.length > 1 ? .22 : .06)) w.shift(); if (!w.length) return true;
    const dx = w[0][0] - m.x, dz = w[0][1] - m.z, d = hypot(dx, dz), ux = dx / d, uz = dz / d, block = crowd().some(q => { const a = q.x - m.x, b = q.z - m.z, e = hypot(a, b); return e < .62 && abs(q.y - m.y) < 1 && a * ux + b * uz > e * .45; });
    m.wait = block ? (m.wait ?? 0) + dt : max(0, (m.wait ?? 0) - dt * .4); const s = block && m.wait < 2.5 ? 0 : min(speed, d / dt); m.x += ux * s * dt; m.z += uz * s * dt; m.yaw += wrap(atan2(-ux, -uz) - m.yaw) * min(1, dt * 8); const fl = m.x < 1.6 && m.y > Y - 1 ? Y : F.floor(m.x, m.z, m.y); /* на пороге пол всегда ровный */ m.y += (fl - m.y) * min(1, dt * 14);
    if (m.y > Y - 1) for (const k in ctx.doors ?? {}) { const D = ctx.doors[k], b = D.box; if (k === 'dBalcony' || k === 'entry' || D.to || !b) continue; if (hypot(max(b.x0 - m.x, 0, m.x - b.x1), max(b.z0 - m.z, 0, m.z - b.z1)) < .7) { D.to = 1; b.off = D.wait = true; } }
    return false; }
  const ready = () => !ctx.alarm?.on && ctx.patrol?.state !== 'door' && !document.querySelector('dialog[open]');
  function leave() { m.path = [...(route(HALL.x, HALL.z) ?? []).map(q => [q[0], q[1]]), [HALL.x, HALL.z]]; m.wait = 0; go('leave'); if (near()) say('bye'); }
  const eyes = () => p.y + (ctx.heroes?.[ctx.state.hero]?.eye ?? 1.65);

  // ---------- взять, положить, выкинуть ----------
  const onBalcony = () => p.z < .1 && p.z > BAL.z0 - .1 && p.x > BAL.x0 && p.x < BAL.x1 && abs(p.y - Y) < .6;
  function grab() { if (p.sit || p.ride) return; seats(false); m.spot = null; m.path = []; m.spin = 0; go('held'); sound('cloth', .14); say('held', 1); }
  function put() { const s = SPOTS.find(q => hypot(q.x - p.x, q.z - p.z) < 1.75 && !taken(q)); if (s) { Object.assign(m, { x: s.x, z: s.z, y: s.y, lay: s.yaw, spot: s, from: null }); if (s.id === 'sofa') seats(true); }
    else { let q = null; for (const d of [.75, .55, .35, 0]) { const x = p.x - sin(p.yaw) * d, z = p.z - cos(p.yaw) * d; if (p.free(x, z, p.y)) { q = { x, z }; break; } } q ??= { x: p.x, z: p.z }; Object.assign(m, q, { y: F.floor(q.x, q.z, p.y + .2), lay: p.yaw, spot: null, from: null }); }
    m.k = 1; go('rest', rr(30, 60)); sound('cloth', .12); say('put', 1); }
  function toss() { Object.assign(m, { x: cl(p.x, BAL.x0 + .5, BAL.x1 - .5), z: BAL.z0 - .35, y: eyes() - .35, lay: p.yaw, vx: 0, vy: 2.6, vz: -3.4, spin: 0, k: 1 }); go('fly'); sound('cloth', .2); say('fly', 1); }
  const it = { pos: V(), r: 2.1, off: true, label: () => m.mode !== 'held' ? 'Pick up Maneshka' : onBalcony() ? 'Throw Maneshka off the balcony' : 'Put Maneshka down', act: () => m.mode !== 'held' ? grab() : onBalcony() ? toss() : put() }; ctx.interactables.push(it);

  const dir = V(), look = V(), c = V(), q0 = new THREE.Quaternion(), ax = V(1, 0, 0);
  function step(dt) {
    m.t -= dt; const at = m.spot;
    switch (m.mode) {
      case 'off': if (m.t > 0) return false; if (!ready()) { m.t = 8; return false; } Object.assign(m, { ...OUTSIDE, y: Y, yaw: -PI / 2, k: 0, spin: 0, path: [], wait: 0 }); next = EVERY; go('knock', 6); door(true); return true;
      case 'knock': if (door(true) || m.t < 0) { m.path = [[HALL.x, HALL.z]]; go('enter'); } return true;
      case 'enter': if (walk(dt, 1.15)) { door(false); if (near()) say('came'); if (choose()) go('walk'); else go('think', 6); } return true;
      case 'think': if (m.t < 0) { m.tries = (m.tries ?? 0) + 1; if (choose()) go('walk'); else if (m.tries > 5) { m.tries = 0; leave(); } else m.t = 6; } return true;
      case 'walk': if (at && taken(at)) { if (!choose()) go('think', 4); return true; } if (walk(dt, 1.2)) { m.from = { x: m.x, y: m.y, z: m.z }; m.lay = at.yaw; if (at.id === 'sofa') seats(true); go('rest', rr(80, 150)); } return true;
      case 'rest': if (m.k < 1) { m.k = min(1, m.k + dt / 1.8); if (m.from) { const e = ss(m.k); m.x = m.from.x + (at.x - m.from.x) * e; m.z = m.from.z + (at.z - m.from.z) * e; m.y = m.from.y + (at.y - m.from.y) * min(1, e * 1.6); m.yaw += wrap(m.lay - PI - m.yaw) * min(1, dt * 6); } }
        if ((m.chat = (m.chat ?? 30) - dt) < 0) { m.chat = rr(35, 70); if (near(4)) say('rest'); } if (m.t < 0) { if (random() < .3) m.t = rr(30, 60); else { let w = null; if (at) for (const [x, z] of at.gates) if (p.free(x, z, Y) && (w = { x, z })) break; m.from = { x: m.x, y: m.y, z: m.z }; m.to = w ? { ...w, y: Y } : { x: m.x, z: m.z, y: F.floor(m.x, m.z, m.y) }; go('up'); } } return true;
      case 'up': { m.k = max(0, m.k - dt / 1.5); const e = ss(1 - m.k); m.x = m.from.x + (m.to.x - m.from.x) * e; m.z = m.from.z + (m.to.z - m.from.z) * e; m.y = m.from.y + (m.to.y - m.from.y) * e; m.yaw = m.lay - PI; if (m.k <= 0) { seats(false); m.spot = null; const z = F.zone(m.x, m.y, m.z); if (z === 0) leave(); else if (z === 2) street(); else { hide(60); return false; } } return true; }
      case 'leave': if (walk(dt, 1.25)) { door(true); m.path = [[OUTSIDE.x, OUTSIDE.z]]; go('exit', 3); } return true;
      case 'exit': if (!door(true) && m.t > 0) return true; if (walk(dt, 1.2)) { door(false); hide(max(45, next)); return false; } return true;
      case 'held': { if (p.ride || ctx.alarm?.inside || !p.active) { hide(60); return false; } m.k = min(1, m.k + dt * 5); m.x = p.x - sin(p.yaw) * .60; m.z = p.z - cos(p.yaw) * .60; m.y = eyes() - .82 + sin(performance.now() / 260) * .008 * min(1, p.speed ?? 0); m.lay = p.yaw; return true; }
      case 'fly': { m.vy -= 7.5 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; m.spin -= dt * 4.6; const g = F.floor(m.x, m.z, min(m.y, 3)); if (m.y <= g) { m.y = g; sound('thump', .5, { rate: .8 }); if (m.vy < -4 && !m.hop) { m.hop = 1; m.vy = 2.4; m.vz *= .35; } else { m.hop = 0; m.spin = 0; go('down', 2.2); } } return true; }
      case 'down': if (m.t < 0) { say('ok', 1); m.from = { x: m.x, y: m.y, z: m.z }; m.to = m.from; go('up'); } return true;
      case 'street': if (walk(dt, 1.7) || m.t < 0) { hide(max(45, next)); return false; } return true;
    } return false; }
  // после полёта отряхнулась и идёт обратно к подъезду
  function street() { const w = route(0, -1.2); m.path = w?.length ? w.map(q => [q[0], q[1]]) : [[0, -1.2]]; go('street', 40); }

  ctx.updaters.push(dt => { if (!p.active || p.paused && m.mode !== 'fly' || dt <= 0) return; if (next !== null) next -= dt; const on = step(dt); it.off = true; if (!on) return;
    if (!G) { G = F.guest('maneshka'); dress1 = dress(ctx, G.fig); }
    m.talk -= dt; const far = hypot(p.x - m.x, p.z - m.z), vis = far < 70, held = m.mode === 'held', lie = m.k > .01 ? { k: m.k, yaw: m.lay } : null;
    G.update(dt, { visible: vis, x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: 0, crouch: 0, grounded: true, lie, talk: m.talk > 0, look: !lie && far < 4 ? look.copy(camera.position) : null }); if (!vis) return;
    if (held || m.mode === 'fly') { const S = G.fig.S; S.nap = 0; G.fig.shadow && (G.fig.shadow.visible = false); }
    if (m.spin) { const r = G.root; c.set(m.x, m.y + .17, m.z); q0.setFromAxisAngle(ax, m.spin); r.position.sub(c).applyQuaternion(q0).add(c); r.quaternion.premultiply(q0); }
    dress1(); it.off = !!p.sit || !!p.ride || m.mode === 'fly' || m.mode === 'up' || m.mode === 'knock' || m.mode === 'exit';
    if (held) { camera.getWorldDirection(dir); if (!onBalcony()) { dir.y -= .38; dir.normalize(); } it.pos.set(p.x, eyes(), p.z).addScaledVector(dir, .55); } else it.pos.set(m.x, m.y + (m.k > .5 ? .22 : 1.15), m.z); });
  ctx.on('restart', () => { door(false); hide(FIRST); }); ctx.on('room', () => { if (m.mode !== 'off') hide(FIRST); });
  ctx.maneshka = { m, come: () => { if (m.mode === 'off') m.t = 0; }, get state() { return m.mode; } }; // ctx.maneshka.come() в консоли: позвать сразу
}
