// РЕМОНТ MINI: Наташа в робе открывает капот и работает ключом, игрок подаёт ключ, светит и заводит. Зовёт её mates.js (желание mini).
// Ездить можно в любой момент: сел за руль, ремонт просто прекращается. Сама машина и без ремонта всегда на ходу.
// Соседям: ctx.repair { on, ask, start(), step(m, dt, tell), stop(), wire(), remote(d) }. В комнате ведёт тот, кто позвал, остальным состояние шлёт room.js.
import * as THREE from 'three';
const { sin, cos, PI, min, max, hypot, atan2, abs } = Math, cl = v => min(1, max(0, v));
export default function repair(ctx) {
  const M = ctx.mini, p = ctx.player, F = ctx.friend; if (!M?.hood || !p || !F || ctx.query.has('cam')) return;
  const D = () => ctx.drive, local = (a, b) => ({ x: M.x + cos(M.yaw) * a + sin(M.yaw) * b, z: M.z - sin(M.yaw) * a + cos(M.yaw) * b }), sound = (n, o) => ctx.sound?.play?.(n, { pos: M.hoodAt, ...o });
  const R = ctx.repair = { get on() { return !!J || !!me || shown.hood > 0; }, get ask() { return J?.ask ?? ''; }, start, step, stop, wire, remote, get mine() { return me?.work ?? 0; }, get theirs() { return far ? shown.work : 0; } };
  let J = null, held = false, me = null; // J: ремонт, который ведёт друг из mates.js; me: чинит сам игрок за Наташу
  // то, что видят все: капот, фонарик, мотор, ящик с ключом
  const OFF = { hood: 0, light: 0, run: 0, box: 0, x: 0, z: 0, yaw: 0, work: 0 }, shown = { ...OFF }; let k = 0, t = 0, hum = null, far = 0, tail = 0;

  // ---------- вещи: ящик, ключ на тринадцать, свет фонарика ----------
  let kit = null, small = null, glow = null;
  function build() { const I = new THREE.Matrix4(), B = new ctx.Batch(), K = new ctx.Batch(); B.box(-.22, 0, -.11, .22, .16, .11, '#8f2f26'); B.box(-.225, .15, -.115, .225, .175, .115, '#6f231c'); for (const x of [-.12, .12]) B.box(x - .012, .17, -.012, x + .012, .235, .012, '#2a2b2e'); B.box(-.14, .225, -.014, .14, .25, .014, '#2a2b2e'); for (const x of [-.13, .13]) B.box(x - .018, .11, .11, x + .018, .165, .122, '#b9bdc1');
    K.box(-.075, 0, -.008, .075, .007, .008, '#aeb3b8'); for (const x of [-.085, .085]) K.geo(new THREE.TorusGeometry(.013, .0055, 6, 12, x < 0 ? 4.6 : 2 * PI).rotateZ(x < 0 ? .85 + PI : 0).rotateX(PI / 2).translate(x, .004, 0), I, '#aeb3b8');
    kit = new THREE.Group(); kit.name = 'repair:kit'; const a = B.mesh(ctx.mats.ext, true, true); small = K.mesh(ctx.mats.ext, false, true); small.position.set(0, .178, .065); small.rotation.y = .25; small.matrixAutoUpdate = true; kit.add(a, small);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,244,214,.95)'); q.addColorStop(.35, 'rgba(255,236,190,.4)'); q.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 })); glow.name = 'repair:light'; glow.scale.setScalar(.75); glow.visible = false; ctx.scene.add(kit, glow); }
  function show(dt) { t += dt; const s = shown; if (k !== s.hood) { k += min(dt / .9, abs(s.hood - k)) * Math.sign(s.hood - k); M.hood(k * k * (3 - 2 * k)); ctx.shadowsDirty(); }
    if (s.box && !kit) build(); if (kit) { if (kit.visible !== !!s.box) ctx.shadowsDirty(); kit.visible = !!s.box; small.visible = s.box === 1; if (s.box) { kit.position.set(s.x, ctx.groundY(s.x, s.z), s.z); kit.rotation.y = s.yaw; }
      const o = glow.material; o.opacity += ((s.light ? .5 + .06 * sin(t * 7) : 0) - o.opacity) * min(1, dt * 8); glow.visible = o.opacity > .01; glow.position.copy(M.hoodAt); glow.position.y += .1; }
    const run = s.run && !D()?.on && !D()?.busy; if (run) { M.lean?.(sin(t * 71) * .0016, sin(t * 53) * .0022); if (!hum) { hum = ctx.sound?.loop?.('engLow', { pos: M, gain: .35 }) ?? (() => {}); M.lights?.({ head: true }); } } else if (hum) { hum(); hum = null; if (!D()?.on && !D()?.busy) { M.lean?.(0, 0); M.lights?.({}); } } }

  // ---------- ход ремонта ----------
  // где встать: перед капотом, иначе у крыла
  function site(m) { for (const [a, b, dir] of [[0, 2.2, PI], [1.2, 1.22, -PI / 2], [-1.2, 1.22, PI / 2]]) { const q = local(a, b), y = ctx.groundY(q.x, q.z); if (!p.free(q.x, q.z, y) || F.zone(q.x, y, q.z) !== 2) continue; const way = F.clearLine(m.x, m.z, q.x, q.z, m.y, .24) ? [] : F.path(m.x, m.y, m.z, q.x, q.z); if (way) return { ...q, y, way: [...way, [q.x, q.z]], face: M.yaw + dir }; } return null; }
  const crate = s => { const f = s.face, at = sd => ({ x: s.x + cos(f) * sd - sin(f) * .15, z: s.z - sin(f) * sd - cos(f) * .15 }), q = [.75, -.75, 1.05, -1.05].map(at).find(q => p.free(q.x, q.z, s.y)) ?? at(.75); return { box: 1, x: q.x, z: q.z, yaw: f + .3 }; };
  const parked = () => !D()?.on && !D()?.busy, moved = () => hypot(M.x - J.mx, M.z - J.mz) > .05;
  const go = s => { J.at = s; J.t = 0; J.ask = ''; J.nudged = false; }, say = key => { J.say = key; J.sayT = 0; };
  function end(m) { if (!J) return; if (m) { m.fix = null; m.work = 0; m.tt = 0; } J = null; held = false; Object.assign(shown, OFF); tail = 1.5; }
  function stop() { end(J?.m); }
  function start() { if (J?.ask === 'start') { go('crank'); sound('starter', { gain: .6 }); sound('stall', { gain: .5, delay: 1.25 }); } }
  // просьба: ждём игрока, через время напомнит, потом справится сама
  const ask = (what, next) => { J.ask = J.say ? '' : what; if (J.t > 28 && !J.nudged) { J.nudged = true; say('fixNudge'); } if (J.t > 75) { say('fixSelf'); next(); } };
  // m из mates.js; true: Наташа занята ремонтом, за игроком не идёт
  function step(m, dt, tell) {
    if (!J) { if (m.wish !== 'mini' || m.greet || m.bye || !m.vis || m.sit) return false; m.fixT = (m.fixT ?? 0) - dt; if (m.fixT > 0) return false; m.fixT = 1.2;
      const near = hypot(M.x - m.x, M.z - m.z) < 16 && F.zone(m.x, m.y, m.z) === 2 && abs(M.y - m.y) < 2.5, s = near && parked() && !p.ride ? site(m) : null;
      if (!s) { m.fixW = (m.fixW ?? 20) + 1.2; if (m.fixW > 40 && tell(m, near && parked() && !p.ride ? 'fixTight' : 'fixWhere')) m.fixW = 0; return false; }
      if (F.act === 'mini') { F.next('desk'); return false; } // Денис сам под капотом: уступает
      J = { m, s, mx: M.x, mz: M.z, at: 'go', t: 0, ask: '' }; m.fix = { way: s.way }; m.till = max(m.till, 300); m.tt = 0; say('fixGo'); }
    if (J.m !== m) { stop(); return false; }
    const d = hypot(p.x - M.x, p.z - M.z); J.t += dt; m.till = max(m.till, 60); J.away = d > 28 ? (J.away ?? 0) + dt : 0;
    if (!parked() || moved() || m.bye || !m.vis || ctx.alarm?.inside || J.away > 12) { const k = !parked() || moved() ? 'fixDrive' : null; m.wish = null; end(m); if (k && m.vis && !m.bye) tell(m, k, 1); return false; }
    if (J.say && !(ctx.room?.on && performance.now() - (m.saidAt ?? 0) < 1900)) { /* в комнате реплики не ждут друг друга сами, а частые теряются */ J.sayT += dt; if (tell(m, J.say, J.sayT > 6)) { J.say = ''; J.t = 0; } }
    const s = J.s, S = shown, next = { go() { const w = m.fix.way; while (w.length && hypot(w[0][0] - m.x, w[0][1] - m.z) < (w.length > 1 ? .35 : .14)) { w.shift(); m.tt = 0; } if (J.t > 25 && w.length) { m.wish = null; end(m); return; } if (!w.length) { m.fix.face = s.face; Object.assign(S, crate(s)); if (J.say || J.t < .6) return; go('open'); } else J.t = max(J.t, .01); },
      open() { m.work = 1; if (J.t > .5) { if (!S.hood) sound('latch', { gain: .4 }); S.hood = 1; } if (J.t > 1.6) { m.work = 3; if (!J.saw) { J.saw = 1; say('fixLook'); } else if (!J.say && J.t > 2.6) { go('first'); } } },
      first() { m.work = 2; tick(dt); if (J.t > 5) { go('key'); say('fixKey'); } },
      key() { m.work = 3; ask('key', () => { S.box = 2; held = false; go('second'); }); },
      second() { m.work = 2; tick(dt); if (J.t > 5) { go('lamp'); say('fixLight'); } },
      lamp() { m.work = 3; ask('lamp', () => { S.light = 1; go('third'); }); },
      third() { m.work = 2; tick(dt); if (J.t > 4.5) { S.light = 0; go('ready'); say('fixStart'); } },
      ready() { m.work = 3; ask('start', () => { J.ask = 'start'; start(); }); },
      crank() { m.work = 3; if (J.t > 2.4) { go('knock'); say('fixKnock'); } },
      knock() { m.work = J.say || J.t < 1 ? 3 : 4; if (!J.say && J.t > 1.55 && !J.hit) { J.hit = 1; sound('metal', { gain: .5 }); } if (!J.say && J.t > 2.4) { sound('starter', { gain: .6 }); go('fire'); } },
      fire() { m.work = 3; if (J.t > 1) { S.run = 1; go('hum'); } },
      hum() { m.work = 3; if (J.t > 2.2) { m.work = 5; if (S.hood) S.hood = 0; if (J.t > 3.1 && !J.shut) { J.shut = 1; sound('shut', { gain: .4 }); } if (J.t > 3.6) { go('done'); say('fixDone'); } } },
      done() { m.work = 0; m.fix.face = undefined; if (!J.say && J.t > 3.5) { S.run = 0; m.wish = null; m.next = 25; m.till = max(m.till, 240); end(m); } } };
    next[J.at](); return !!J; }
  let beat = 0; function tick(dt) { if ((beat -= dt) < 0) { beat = .9 + Math.random() * .8; sound(Math.random() < .5 ? 'click' : 'latch', { gain: .22 }); } }

  // ---------- что может сделать игрок ----------
  const spot = (off, label, act, pos) => { const it = { pos: new THREE.Vector3(), r: 2.6, aim: .45, get off() { const o = off(); if (!o) pos(it.pos); return o; }, label: () => label, act }; ctx.interactables.push(it); };
  spot(() => J?.ask !== 'key' || held, 'Take the wrench', () => { held = true; shown.box = 2; ctx.sound?.play?.('click', { gain: .4 }); }, v => v.set(shown.x, ctx.groundY(shown.x, shown.z) + .25, shown.z));
  spot(() => J?.ask !== 'key' || !held, 'Hand over the wrench', () => { held = false; go('second'); say('fixThanks'); }, v => v.set(J.m.x, J.m.y + 1.1, J.m.z));
  spot(() => J?.ask !== 'lamp', 'Hold the light', () => { shown.light = 1; go('third'); say('fixBright'); ctx.sound?.play?.('click', { gain: .4 }); }, v => v.copy(M.hoodAt).setY(M.hoodAt.y + .3));

  // за Наташу играет человек: у капота одно действие, дальше всё само, отойти или поехать можно в любой момент
  const mine = () => ctx.state.hero === 'natasha' && !J && !me && !far && !shown.hood && !F.fig?.wk && F.act !== 'mini' && parked() && !p.ride && !p.sit, robe = () => !!(ctx.myGear?.() & 4), over = v => v.copy(M.hoodAt).setY(M.hoodAt.y + .3);
  spot(() => !mine() || robe(), 'Change into overalls', () => ctx.room?.extras?.()[0]?.act(), over);
  spot(() => !mine() || !robe(), 'Fix the Mini', () => { me = { t: 0, work: 1, x: M.x, z: M.z }; }, over);
  function myStep(dt) { const t = me.t += dt, quit = !parked() || p.ride || ctx.state.hero !== 'natasha' || !p.active || ctx.alarm?.inside || hypot(M.x - me.x, M.z - me.z) > .05 || hypot(p.x - M.hoodAt.x, p.z - M.hoodAt.z) > 3.2;
    if (quit || t > 10) { me = null; Object.assign(shown, OFF); tail = 1.5; return; } if (t > .5 && t < 8 && !shown.hood) { shown.hood = 1; sound('latch', { gain: .4 }); } me.work = t < 1.6 ? 1 : t < 7.4 ? 2 : t < 9 ? 5 : 0; if (me.work === 2) tick(dt); if (t > 8 && shown.hood) shown.hood = 0; if (t > 8.8 && !me.shut) { me.shut = 1; sound('shut', { gain: .4 }); } shown.work = me.work; }

  // ---------- комната ----------
  const r2 = v => Math.round(v * 100) / 100;
  function wire() { return J || me || tail > 0 ? [shown.hood, shown.light, shown.run, shown.box, r2(shown.x), r2(shown.z), r2(shown.yaw), shown.work] : null; }
  function remote(d) { if (J || me) return; far = performance.now(); Object.assign(shown, { hood: d[0] ? 1 : 0, light: d[1] ? 1 : 0, run: d[2] ? 1 : 0, box: d[3] === 1 || d[3] === 2 ? d[3] : 0, x: d[4], z: d[5], yaw: d[6], work: d[7] }); }
  ctx.updaters.push(dt => { if (dt <= 0) return; if (J && ctx.mates?.get('natasha') !== J.m) stop(); if (me) myStep(dt); else if (!J && tail > 0) tail -= dt; if (far && performance.now() - far > 5000) { far = 0; Object.assign(shown, OFF); } if (far && !parked()) shown.hood = shown.run = 0; show(min(dt, .05)); });
  const reset = () => { stop(); me = null; far = 0; Object.assign(shown, OFF); }; ctx.on('restart', reset); ctx.on('room', reset);
}
