// ИГОРЁК: вечером стоит в общей комнате у окна с красным офисным креслом на плече, целится им, как из базуки.
// Подойти и нажать E: он рассказывает историю целиком (LINES), кресло с плеча не снимает. Внешность: friend-body.js, запись igorek.
// ctx.igorek.play() в консоли: начать сразу.
import * as THREE from 'three';
import { indoor } from './materials.js';

const SPOT = { x: 5.02, z: 1.30, yaw: -.70 }; // у окна между шторой и балконом, как в видео; проход на балкон свободен
// рассказ из видео: секунда от начала, кто говорит ('' это тот, за кого играют), слова
const G = 'Игорёк', LINES = [
  [.1, G, 'И Теробарона у меня спрашивает: а что за стул?'],
  [3.9, G, 'Я такой: а это у меня друзья хорошие. Мне подзадонатили.'],
  [10.7, G, 'Не знаю, мне что-то очень нравится, как я с ним выгляжу.'],
  [13.8, G, 'Скорее всего, я буду даже не сидеть на нём, а вот так.'],
], END = 17.7;
// движения по секундам видео: поворот тела, наклон кресла вверх, правая рука свободна, смотрит на игрока
const MOVES = [[0, .15, .62, 0, 1], [2.4, -.15, .32, 1, 0], [5.9, -.05, .40, 0, 0], [7.0, .10, .34, 0, 1], [8.3, -.05, .40, 0, 0], [10.4, -.45, .12, 0, 0], [11.3, .35, .30, 0, 1], [13.5, -.35, .12, 0, 0], [15.7, .35, .34, 0, 1], [17.2, .05, .42, 0, 0]];
const IDLE = ['Тихо. Целюсь.'];
const { sin, cos, PI, hypot, atan2, min, max, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cl = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = a => a - 2 * PI * Math.round(a / (2 * PI));

export default function igorek(ctx) {
  const { PLAN, state, camera } = ctx, Y = PLAN.YF, p = ctx.player, F = ctx.friend; if (!F?.guest || !p || ctx.query.has('cam')) return;
  const std = o => indoor(new THREE.MeshStandardMaterial(o)), mesh = (to, g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = true; to.add(o); return o; };
  const pipe = (to, pts, r, m, n = 24) => mesh(to, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => V(...q))), n, r, 7), m);
  let R = null, chair = null;

  // ---------- кресло: начало координат на полу под осью, перёд сиденья по +z ----------
  function makeChair() { const g = new THREE.Group(); g.name = 'igorek:chair'; const red = std({ color: '#c3202c', roughness: .85 }), blk = std({ color: '#17171a', roughness: .5 });
    for (let i = 0; i < 5; i++) { const a = i * PI * .4 + .3, c = cos(a), s = sin(a); pipe(g, [[c * .02, .115, s * .02], [c * .15, .125, s * .15], [c * .27, .085, s * .27]], .019, blk, 10); mesh(g, new THREE.CylinderGeometry(.027, .027, .034, 14).rotateX(PI / 2).rotateY(-a).translate(c * .285, .032, s * .285), blk); mesh(g, new THREE.CylinderGeometry(.008, .008, .05, 6).translate(c * .28, .065, s * .28), blk); }
    mesh(g, new THREE.CylinderGeometry(.036, .036, .06, 16).translate(0, .12, 0), blk); mesh(g, new THREE.CylinderGeometry(.026, .028, .17, 16).translate(0, .22, 0), blk); mesh(g, new THREE.CylinderGeometry(.015, .015, .12, 12).translate(0, .34, 0), std({ color: '#8d9096', roughness: .3, metalness: .6 })); mesh(g, new THREE.BoxGeometry(.17, .035, .22).translate(0, .41, 0), blk); pipe(g, [[.06, .405, .02], [.17, .40, .03], [.21, .395, .03]], .006, blk, 6);
    const pad = (w, h, d, m) => { const q = new THREE.SphereGeometry(1, 30, 20), a = q.attributes.position, f = (v, e) => Math.sign(v) * abs(v) ** e; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, f(x, .62) * w, f(y, .8) * h, f(z, .62) * d); } q.computeVertexNormals(); return mesh(g, q, m); };
    pad(.225, .036, .215, red).position.set(0, .462, .01); pad(.222, .014, .21, blk).position.set(0, .436, .01); { const b = pad(.205, .235, .030, red); b.position.set(0, .83, -.245); b.rotation.x = -.07; const k = pad(.195, .225, .014, red); k.position.set(0, .83, -.268); k.rotation.x = -.07; }
    pipe(g, [[0, .41, -.09], [0, .42, -.24], [0, .52, -.295], [0, .74, -.285]], .018, blk); for (const q of [-1, 1]) { pipe(g, [[q * .12, .425, .06], [q * .25, .44, .06], [q * .265, .56, .03], [q * .262, .645, .0]], .013, blk); mesh(g, new THREE.CapsuleGeometry(.021, .17, 4, 10).rotateX(PI / 2).translate(q * .262, .655, -.02), blk); }
    return g; }

  // ---------- фигура: кресло висит на груди и ходит вместе с ней, руки держатся за него ----------
  function build() { R = F.guest('igorek'); const f = R.fig; chair = makeChair(); f.b[2].add(chair); chair.scale.setScalar(1 / f.k);
    const bag = std({ color: '#8b7f78', roughness: .9 }), strap = std({ color: '#1c1c1f', roughness: .8 }), P = f.b[0], g = new THREE.SphereGeometry(1, 24, 14), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, x * .125, y * .050 - .02 * x * x, z * .036 - .055 * x * x); } g.computeVertexNormals(); mesh(P, g, bag).position.set(.015, .035, .150);
    mesh(P, new THREE.CylinderGeometry(.004, .004, .17, 6).rotateZ(PI / 2 + .03), strap).position.set(.015, .058, .178); mesh(P, new THREE.TorusGeometry(1, .075, 6, 40).rotateX(PI / 2).scale(.172, .16, .122), strap).position.set(0, .045, .002); }

  // t: секунда разговора, -1 просто стоит. up наклон кресла вверх, side в сторону, free правая рука опущена
  const m = { on: false, t: -1, n: 0, k: 0, clk: 0, talk: 0, yaw: SPOT.yaw, up: .35, side: 0, twist: 0, free: 0, at: 0 }, e1 = new THREE.Euler(0, 0, 0, 'YXZ'), qy = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), PI), w = V(), fr = V(), nr = V(), look = V();
  const reach = (i, at, d, n, curl) => { const f = R.fig, a = f.S.arms[i]?.key === 'chair' ? f.S.arms[i] : (f.S.arms[i] = { key: 'chair', p: V(), q: new THREE.Quaternion(), fade: .35 }); a.front = V(i ? -.5 : .5, -.5, .4).normalize(); a.curl = curl; a.curl2 = curl; a.p.copy(at); f.hand(i, d, n, a.q); };
  const hold = (i, x, y, z, ox, oy, oz) => { w.set(x, y, z).applyMatrix4(chair.matrixWorld); R.fig.root.worldToLocal(w); return w.add(fr.set(ox, oy, oz)); };
  function pose() { const f = R.fig; chair.quaternion.setFromEuler(e1.set(-PI / 2 - m.up, m.side, 0)).multiply(qy); w.set(0, -.462, 0).applyQuaternion(chair.quaternion).divideScalar(f.k); chair.position.set(.175, -.045, .185 ).add(w); f.root.updateMatrixWorld(true); f.S.twist = m.twist;
    reach(0, hold(0, 0, .20, 0, .02, -.075, -.05), fr.set(-.35, .45, .8).normalize(), nr.set(-.3, .85, -.4).normalize(), 1.0);
    if (m.free < .5) reach(1, hold(1, .262, .655, .02, -.03, .05, -.09), fr.set(.35, -.15, .9).normalize(), nr.set(.25, -.95, 0).normalize(), .95); else f.S.arms[1] = null; }

  // ---------- разговор ----------
  const hero = () => ctx.heroes?.[state.hero]?.ru ?? 'Денис', near = r => hypot(p.x - SPOT.x, p.z - SPOT.z) < r && abs(p.y - Y) < 1.6;
  const say = (who, text, next = 9) => { const time = max(1.2, min(next, 1.4 + text.length * .06)); ctx.talk?.say?.({ who: who || hero(), text, time }); if (who) m.talk = min(next, .4 + text.length * .06); };
  function play() { if (!m.on || m.t >= 0) return false; m.t = 0; m.n = m.k = 0; return true; }
  function stop() { m.t = -1; m.free = m.at = 0; }
  function step(dt) { m.clk += dt; m.talk -= dt; let yaw = SPOT.yaw, up = .36 + .03 * sin(m.clk * .5), at = near(2.6) ? 1 : 0, free = 0;
    if (m.t >= 0) { if (!near(7) || ctx.alarm?.on) stop(); else { m.t += dt; while (m.n < LINES.length && LINES[m.n][0] <= m.t) { const [t, who, text] = LINES[m.n++]; say(who, text, (LINES[m.n]?.[0] ?? END) - t); } while (m.k < MOVES.length - 1 && MOVES[m.k + 1][0] <= m.t) m.k++; const q = MOVES[m.k]; yaw += q[1]; up = q[2] + .02 * sin(m.clk * 1.3); free = q[3]; at = q[4]; if (m.t > END) stop(); } }
    const e = min(1, dt * 4.5); m.yaw += wrap(yaw - m.yaw) * e; m.up += (up - m.up) * e; m.free = free; m.at = at; m.side = .05 * sin(m.clk * .43); m.twist = .04 * sin(m.clk * .37); }

  const body = { x0: SPOT.x - .18, x1: SPOT.x + .18, z0: SPOT.z - .18, z1: SPOT.z + .18, y0: Y, y1: Y + 1.75, off: true }; ctx.colliders.push(body);
  const it = { pos: V(SPOT.x, Y + 1.25, SPOT.z), r: 2.3, aim: .3, label: () => 'Talk to Igorek', act: () => { if (!play()) say('Игорёк', IDLE[0]); }, get off() { return !m.on || m.t >= 0 || !!p.ride; } }; ctx.interactables.push(it);
  const evening = () => state.hour >= 16 || state.hour < 5, far = () => !near(4.5) || !p.active; let first = true; // приходит и уходит, пока никто не смотрит
  ctx.updaters.push(dt => { if (evening() !== m.on && (first || far()) && m.t < 0) { m.on = !m.on; body.off = !m.on; } first = false; if (!m.on && !R) return; if (!R) build(); const vis = m.on && near(14); if (!vis) return R.update(dt, { visible: false }); if (dt <= 0 || p.paused && p.active) return;
    body.off = near(.38); /* вплотную: не запирать игрока внутри */ step(dt); it.pos.set(SPOT.x, Y + 1.25, SPOT.z); w.set(SPOT.x + sin(m.yaw - .1) * 4, Y + 1.7, SPOT.z + cos(m.yaw - .1) * 4); look.copy(m.at ? camera.position : w);
    R.update(dt, { visible: true, x: SPOT.x, y: Y, z: SPOT.z, yaw: m.yaw + PI, pitch: 0, crouch: 0, grounded: true, talk: m.talk > 0, look }); pose(); });
  ctx.on('hero', stop); ctx.on('restart', stop);
  ctx.igorek = { m, play, LINES, it };
}
