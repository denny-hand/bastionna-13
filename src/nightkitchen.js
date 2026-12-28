// НОЧЬ НА КУХНЕ: иногда ночью заходит Романыч, садится у стола, и они с Владосом по очереди тянут дымок из бутылки.
// Бутылка стоит на столе с 21 до 5, затянуться может любой герой (E). В комнате с друзьями Романыч сам не приходит, там он живой.
// ctx.nightKitchen.come() в консоли: позвать сразу.
import * as THREE from 'three';
import { indoor } from './materials.js';
import { ID } from './friend-body.js';

const CHANCE = .65, WAIT = [20, 50], STAY = [540, 780], AGAIN = 420; // как часто заходит ночью, через сколько секунд, сколько сидит, когда может зайти ещё
const DOSE = .075, ME = .45; // насколько одна затяжка накрывает Романыча (1 = в хлам) и игрока
const SAY = {
  came: ['Здорово, пацаны! Кухня свободна?', 'Ночь на дворе. Ну что, на кухню?', 'Я на часик. Бутылка на месте?'],
  sat: ['О, стоит, родимая.', 'Ну, кто первый?', 'Так, садимся.'],
  romanych: ['Кх-кх! Крепко.', 'Во-о-от. Хорошо сидим.', 'Слышите, как холодильник поёт?', 'Я сейчас такую мысль понял. Всё, забыл.', 'А есть чего поесть?'],
  vlados: ['Кхм! Ух.', 'Красиво дым пошёл. Прямо шейдер.', 'Мне бы сейчас кофейку. И печенья.', 'Тише, соседи спят.', 'О чём мы говорили?'],
  romanych2: ['Пацаны... а мы уже затягивались?', 'Хе-хе. Хе-хе-хе. Банка смешная.', 'Я рук не чувствую. А, вот они.', 'Часы на стене... они на меня смотрят.', 'Кто-нибудь, дайте хлеба. Просто хлеба.'],
  romanych3: ['Я... это... стул.', 'Всё. Я теперь часть кухни.', 'Сколько... сейчас... лет?', 'Не будите меня. Я не сплю.', 'Ммм... огурчики...'],
  woke: ['А? Я тут. Я всё слышал.', 'О! Мне снилась эта кухня.', 'Кто здесь? А, это я.'],
  chat2: ['Ты так быстро говоришь...', 'Погоди, я мысль держу. Уронил.', 'Мне так хорошо. Не трогай.'],
  bye2: ['Я пошёл... Где тут... дверь?', 'Пацаны, я вас люблю. Всё, домой.', 'Так. Ноги. Идём. По одной.'],
  me2: ['Стены дышат. Нормально.', 'Я сейчас очень медленный.', 'Так, всё, мне хватит. Ну ещё одну.'],
  me: ['Кх-кх! Ого.', 'Поплыло немножко.', 'Так, где тут печенье?', 'Хорошая у нас кухня.'],
  chat: ['Сижу, никого не трогаю.', 'Передавай по кругу.', 'Хорошо у вас тут ночью.'],
  phone: ['Так я же у вас на кухне сижу!', 'Обернись, я на кухне.'],
  bye: ['Ладно, пацаны, я домой. Спокойной!', 'Всё, меня накрыло, пошёл спать.', 'Хорошо посидели. Пока!'],
};
const { sin, cos, PI, hypot, atan2, min, max, abs, random } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cl = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, rr = (a, b) => a + random() * (b - a), any = a => a[random() * a.length | 0], wrap = a => a - 2 * PI * Math.round(a / (2 * PI));

export default function nightKitchen(ctx) {
  const { PLAN, state, camera, scene } = ctx, Y = PLAN.YF, p = ctx.player, F = ctx.friend; if (!F?.guest) return;
  const night = () => state.hour >= 21 || state.hour < 5, TABLE = V(3.465, Y + .758, 1.40), HALL = [2.0, 5.95], OUT = [.62, 5.95];

  // ---------- бутылка: мутный пластик, вода на дне, дым внутри, огонёк сверху ----------
  const G = new THREE.Group(); G.name = 'night:bottle'; scene.add(G); const lathe = q => new THREE.LatheGeometry(q.map(e => new THREE.Vector2(...e)), 24);
  const part = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; G.add(o); return o; }, std = o => indoor(new THREE.MeshStandardMaterial(o));
  part(lathe([[0, .004], [.030, 0], [.036, .012], [.036, .065], [.033, .075], [.036, .085], [.036, .150], [.030, .178], [.014, .205], [.014, .228], [.0165, .229], [.0165, .236], [.012, .236]]), std({ color: '#8fc4b4', transparent: true, opacity: .42, roughness: .15, side: THREE.DoubleSide, depthWrite: false }));
  part(new THREE.CylinderGeometry(.033, .031, .055, 20).translate(0, .032, 0), std({ color: '#7d8a5a', transparent: true, opacity: .75, roughness: .2 }));
  part(new THREE.CylinderGeometry(.0365, .0365, .045, 24, 1, true).translate(0, .117, 0), std({ color: '#c8452e', roughness: .6 })); // выцветшая этикетка без надписей
  part(new THREE.CylinderGeometry(.0045, .0045, .075, 10).rotateZ(-.75).translate(.050, .100, 0), std({ color: '#b9bcc0', roughness: .35 })); part(lathe([[.004, 0], [.012, .010], [.013, .018], [.010, .013], [0, .010]]).translate(.076, .124, 0), std({ color: '#c9ccd0', roughness: .4, side: THREE.DoubleSide }));
  const fogM = new THREE.MeshBasicMaterial({ color: '#a9aca8', transparent: true, opacity: 0, depthWrite: false }), emberM = new THREE.MeshBasicMaterial({ color: '#2a1a14' }); part(new THREE.CylinderGeometry(.027, .033, .115, 18).translate(0, .120, 0), fogM); part(new THREE.SphereGeometry(.0085, 10, 6).scale(1, .5, 1).translate(.076, .138, 0), emberM);
  G.position.copy(TABLE); G.rotation.y = 2.4; G.visible = night(); let fog = 0, glow = 0;
  if (ctx.query.has('cam') || !p) return;

  // ---------- дым ----------
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; { const g = cv.getContext('2d'); for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 6 + (i * 7 % 30), x = 64 + cos(a) * d, y = 64 + sin(a) * d, r = 22 + i % 5 * 3, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.24)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } }
  const map = new THREE.CanvasTexture(cv), puffs = Array.from({ length: 42 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#7d8381', transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.name = 'night:smoke'; s.v = V(); s.t = 9; scene.add(s); return s; }); let pi = 0;
  const puff = (at, dir, big = 1) => { const s = puffs[pi++ % puffs.length]; s.position.copy(at); s.v.copy(dir).multiplyScalar(rr(.35, .6)).add(V(rr(-.06, .06), rr(.0, .08), rr(-.06, .06))); s.t = 0; s.len = rr(4.5, 7.5); s.big = big * rr(.8, 1.25); s.material.rotation = rr(0, 6.28); s.visible = true; };
  const smoke = dt => { for (const s of puffs) { if (!s.visible) continue; s.t += dt; const k = s.t / s.len; if (k >= 1) { s.visible = false; continue; } s.v.multiplyScalar(1 - min(1, dt * 1.1)); s.position.addScaledVector(s.v, dt); s.position.y = min(Y + 2.55, s.position.y + dt * .07); s.scale.setScalar((.07 + .62 * k ** .6) * s.big); s.material.opacity = .95 * ss(0, .06, k) * (1 - k) ** 1.4; s.material.rotation += dt * .12; } };

  // накурено: чем больше выдохнули, тем гуще сизая пелена на кухне; выветривается минуты за четыре
  let air = 0; const cloud = Array.from({ length: 9 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#8d9391', transparent: true, depthWrite: false, opacity: 0 })); s.name = 'night:haze'; s.visible = false; s.home = V(2.65 + i % 3 * .55, Y + 1.45 + (i * 5 % 7) * .11, 1.15 + (i / 3 | 0) * .5); s.scale.setScalar(1.3 + i % 4 * .2); scene.add(s); return s; }); let ct = 0;
  const foggy = dt => { air = max(0, air - dt / 240); ct += dt; cloud.forEach((s, i) => { s.visible = air > .02; if (!s.visible) return; s.position.copy(s.home); s.position.x += sin(ct * .11 + i * 2) * .16; s.position.y += sin(ct * .17 + i) * .06; s.material.rotation = ct * (i % 2 ? .03 : -.025) + i; s.material.opacity = air * .42 * cl((camera.position.distanceTo(s.position) - .35) / .8); }); };

  // ---------- затяжка: кто держит бутылку. t: 0 тянется, 1 подносит, 2.6 опускает, выдох, 4.8 конец ----------
  let hit = null, stopW = null; const HIT = 4.9, B = V(), W1 = V(), D = V(), fr = V(), nr = V(), up = V(0, 1, 0), qh = new THREE.Quaternion(), qt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 2.4, 0));
  const say = (who, k, force) => { if (!force && (ctx.talk?.open || F.talking || p.paused)) return 0; const text = any(SAY[k]); ctx.talk?.say?.({ who: ctx.heroes[who].ru, text, time: 2 + text.length * .05 }); return .6 + text.length * .055; };
  const drop = () => { const a = hit?.fig?.()?.S.arms; if (a?.[1]?.key === 'bong') a[1] = null; stopW?.(); stopW = null; hit = null; };
  const take = (who, fig) => { if (hit) return false; hit = { who, fig, t: 0, n: 0 }; return true; }; // fig(): фигура или null, если это сам игрок
  function grip(f, u) { const h = f.P[4], S = f.S, a = S.arms[1]?.key === 'bong' ? S.arms[1] : (S.arms[1] = { key: 'bong', p: V(), q: new THREE.Quaternion(), curl: .95, curl2: .85, front: V(.35, .6, .5), fade: .5 }); // бутылка у рта или у груди
    B.set(h.x - .07 * (1 - u), h.y - .285 - .24 * (1 - u), h.z + .150 + .13 * (1 - u)); fr.set(.72, 0, .69); nr.crossVectors(up, fr).normalize(); a.p.copy(B).addScaledVector(up, .10).addScaledVector(nr, -.050).addScaledVector(fr, -.070); f.hand(1, fr, nr, a.q); return f.root.localToWorld(B); }
  function hitStep(dt) { fog = max(0, fog - dt * .22); glow = max(0, glow - dt * 1.6); if (hit) { const h = hit; h.t += dt; const t = h.t, u = ss(.55, 1.2, t) * (1 - ss(2.7, 3.3, t)), w = ss(0, .55, t) * (1 - ss(3.4, 4.0, t)), f = h.fig?.(); if (h.fig && !f) return drop();
      if (f) { f.root.updateMatrixWorld(true); if (t < 4.0) W1.copy(grip(f, u)); else if (f.S.arms[1]?.key === 'bong') f.S.arms[1] = null; } else { camera.getWorldDirection(D); W1.set(.02, -.330 - .16 * (1 - u), -.215 - .10 * (1 - u)).applyMatrix4(camera.matrixWorld); }
      G.position.lerpVectors(TABLE, W1, w); G.position.y += sin(w * PI) * .06; qh.copy(qt); if (!f && w > 0) qh.slerp(camera.quaternion, w); G.quaternion.copy(qh);
      if (t > 1.15 && t < 2.6) { stopW ??= ctx.sound?.loop?.('water', { pos: G.position.toArray(), gain: .16, rate: .55 }) ?? null; fog = min(1, fog + dt * .95); glow = min(1, glow + dt * 4); } else if (stopW) { stopW(); stopW = null; }
      if (t > 3.1 && t < 4.6 && t - 3.1 > h.n * (h.who === 'romanych' ? .11 - .04 * m.st : .11)) { h.n++; if (f) { D.set(0, -.12, 1).transformDirection(f.b[ID.head].matrixWorld); W1.set(0, .008, .125).applyMatrix4(f.b[ID.head].matrixWorld); puff(W1, D, h.who === 'romanych' ? 1 + .5 * m.st : 1); } else { W1.copy(camera.position).addScaledVector(D, .32); W1.y -= .13; puff(W1, D.clone().multiplyScalar(1.5), .8); } if (h.n === 1) { air = min(1, air + .09); if (h.who === 'romanych') m.st = min(1, m.st + DOSE); } if (h.n === 1) ctx.sound?.play?.('puff', { pos: W1.toArray(), gain: .2, rate: .6 }); }
      if (t > HIT) { const who = h.who, me = !h.fig; drop(); if (me) { high = min(2, high + ME); say(who, high > 1.1 ? 'me2' : 'me', 1); } else if (random() < .75 && hypot(p.x - TABLE.x, p.z - TABLE.z) < 6) { const s = say(who, who === 'romanych' ? 'romanych' + stage() : who); if (who === 'romanych') m.talk = s; } } }
    else { G.position.copy(TABLE); G.quaternion.copy(qt); }
    fogM.opacity = fog * .7; emberM.color.setRGB(.05 + 1.6 * glow, .03 + .42 * glow, .02 + .08 * glow); }

  // ---------- голова поплыла: мягкая дымка по краям, проходит сама ----------
  let high = 0, ht = 0; const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(120,160,120,.10) 25%,rgba(80,110,95,.55) 75%,rgba(50,60,80,.85))'; document.body.append(veil);
  function haze(dt) { if (high <= 0 && !ht) return; high = max(0, high - dt / 45); ht = high > 0 ? ht + dt : 0; veil.style.opacity = (min(1, high * .75) * (.62 + .22 * sin(ht * .9))).toFixed(3); }

  const it = { pos: V(TABLE.x, TABLE.y + .13, TABLE.z), r: 1.9, aim: .16, label: () => 'Take a hit', act: () => { if (take(state.hero, null)) turn = max(turn, 9); }, get off() { return !G.visible || !!hit || !!p.ride; } }; ctx.interactables.push(it);

  // ночной табурет для игрока: стоит у стола, пока там бутылка
  const ST = new THREE.Group(); ST.name = 'night:stool'; ST.position.set(3.30, Y, 1.82); ST.rotation.y = 2.78; scene.add(ST); { const w = std({ color: '#eceae3', roughness: .55 }), b = (x, y, z, a, h, d, m = w) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; ST.add(o); }; b(0, .436, 0, .33, .022, .33); b(0, .455, 0, .30, .016, .30, std({ color: '#b9b7b1', roughness: .9 })); for (const i of [-1, 1]) { for (const j of [-1, 1]) b(i * .14, .213, j * .14, .034, .426, .034); b(i * .14, .39, 0, .02, .06, .25); b(0, .39, i * .14, .25, .06, .02); } }
  const stBox = { x0: 3.13, x1: 3.47, z0: 1.65, z1: 1.99, y0: Y, y1: Y + .465, off: true }, stSeat = ctx.sit?.add(3.30, Y, 1.82, 2.78, .455); ctx.colliders.push(stBox);
  const stool = () => { const on = G.visible || p.sit?.seat === stSeat; ST.visible = on; stBox.off = !on; if (stSeat) stSeat.gone = !on; };

  // ================= РОМАНЫЧ =================
  const m = { mode: 'off', t: 0, x: 0, y: Y, z: 0, yaw: 0, path: [], talk: 0, sit: null, st: 0, nap: 0, napAt: 0, clk: 0, lid: 0, bow: 0 }; let R = null, seat = null, was = false, turn = 6, last = '', plan = -1, look = V();
  const stage = () => m.st > .72 ? '3' : m.st > .36 ? '2' : ''; // стадии: бодрый, поплыл, в хлам
  const go = (mode, t = 0) => { m.mode = mode; m.t = t; }, here = (r = 7) => hypot(p.x - m.x, p.z - m.z) < r && abs(p.y - Y) < 2, inFlat = () => F.zone(p.x, p.y, p.z) === 0 && !p.ride;
  const door = open => { const d = ctx.doors?.entry; if (!d) return true; if (open) { d.to = 1; d.box.off = d.wait = true; return d.k > .85; } d.to = 0; d.wait = true; return true; };
  const mine = () => ctx.sit?.list.find(s => hypot(s.x - 3.19, s.z - 1.02) < .1), free = g => g.find(q => p.free(q[0], q[1], Y) && hypot(q[0] - p.x, q[1] - p.z) > .5);
  const usable = () => !ctx.room?.on && state.hero !== 'romanych' && !ctx.mates?.list.has('romanych') && !ctx.alarm?.on && ctx.patrol?.state !== 'door';
  const route = (a, x, z) => [...(F.path(a.x, a.y, a.z, x, z) ?? []).map(q => [q[0], q[1]]), [x, z]];
  function hide() { if (hit?.who === 'romanych') drop(); if (seat) seat.gone = false; seat = null; m.sit = null; if (m.mode === 'exit' || m.mode === 'enter' || m.mode === 'knock') door(false); go('off'); R?.update(0, { visible: false }); vlad = 0; }
  function walk(dt) { const w = m.path; while (w.length && hypot(w[0][0] - m.x, w[0][1] - m.z) < (w.length > 1 ? .22 : .06)) w.shift(); if (!w.length) return true; const dx = w[0][0] - m.x, dz = w[0][1] - m.z, d = hypot(dx, dz), a = p.x - m.x, b = p.z - m.z, e = hypot(a, b), block = e < .62 && abs(p.y - m.y) < 1 && (a * dx + b * dz) / d > e * .45; m.wait = block ? (m.wait ?? 0) + dt : max(0, (m.wait ?? 0) - dt * .4);
    const s = block && m.wait < 2.5 ? 0 : min(1.25 - .55 * m.st, d / dt); m.x += dx / d * s * dt; m.z += dz / d * s * dt; m.yaw += wrap(atan2(-dx, -dz) - m.yaw) * min(1, dt * 8);
    for (const k in ctx.doors ?? {}) { const q = ctx.doors[k], c = q.box; if (k === 'dBalcony' || k === 'entry' || q.to || !c) continue; if (hypot(max(c.x0 - m.x, 0, m.x - c.x1), max(c.z0 - m.z, 0, m.z - c.z1)) < .7) { q.to = 1; c.off = q.wait = true; } } return false; }
  function leave() { if (hit?.who === 'romanych') drop(); if (here()) m.talk = say('romanych', stage() ? 'bye2' : 'bye'); vlad = 0; if (m.sit) go('rise'); else { m.path = route(m, ...HALL); go('leave'); } }
  function step(dt) { m.t -= dt; switch (m.mode) {
    case 'off': if (plan >= 0 && (plan -= dt) < 0) { if (usable() && inFlat()) { Object.assign(m, { x: OUT[0], z: OUT[1], y: Y, yaw: -PI / 2, sit: null, wait: 0, st: 0, nap: 0, napAt: 0, lid: 0, bow: 0 }); door(true); go('knock', 5); return true; } plan = night() ? 5 : -1; } return false;
    case 'knock': if (door(true) || m.t < 0) { m.path = [HALL]; go('enter'); } return true;
    case 'enter': if (walk(dt)) { door(false); if (here()) m.talk = say('romanych', 'came'); if (!state.lamps.kitchen) { state.lamps.kitchen = true; ctx.emit('state'); } const s = mine(); seat = s && !s.gone && p.sit?.seat !== s ? s : null; if (seat) seat.gone = true; m.gate = free(seat ? [[2.75, 1.05], [2.80, 1.60], [2.85, 1.35]] : [[3.10, 1.62], [2.80, 1.60], [2.75, 1.05]]) ?? [2.80, 1.60]; m.path = route(m, ...m.gate); go('walk'); } return true;
    case 'walk': if (walk(dt)) { if (seat) m.sit = { h: seat.h, fz: seat.fz, yaw: seat.yaw, k: 0 }; m.till = rr(...STAY); turn = 5; last = 'vlados'; vlad = 1; go('sit'); if (here()) m.talk = say('romanych', 'sat'); } return true;
    case 'sit': case 'rise': { const s = m.sit; if (s) { s.k = cl(s.k + (m.mode === 'sit' ? dt / .9 : -dt / .8)); const e = ss(0, 1, s.k); m.x = m.gate[0] + (seat.x - m.gate[0]) * e; m.z = m.gate[1] + (seat.z - m.gate[1]) * e; m.yaw += wrap(s.yaw + PI - m.yaw) * min(1, dt * 6); } else m.yaw += wrap(atan2(-(TABLE.x - m.x), -(TABLE.z - m.z)) - m.yaw) * min(1, dt * 5);
      if (m.mode === 'rise' && (!s || s.k <= 0)) { m.sit = null; if (seat) seat.gone = false; seat = null; m.path = route(m, ...HALL); go('leave'); return true; } if (m.mode === 'sit' && ((m.till -= dt) < 0 || ctx.alarm?.on || state.hour >= 5.5 && state.hour < 20.5) && !hit) leave(); return true; }
    case 'leave': if (walk(dt)) { door(true); m.path = [OUT]; go('exit', 3); } return true;
    case 'exit': if (!door(true) && m.t > 0) return true; if (walk(dt)) { plan = night() ? AGAIN : -1; hide(); return false; } return true; } return false; }

  // как выглядит накуренный: веки падают, улыбка, сутулится и клюёт носом, а в хлам иногда залипает на несколько секунд
  function stoned(dt) { m.clk += dt; const f = R.fig, k = m.st, sat = m.mode === 'sit' && (!m.sit || m.sit.k >= 1), busy = hit?.who === 'romanych'; if (sat && stage() === '3' && !busy) { if (m.nap > 0) { if ((m.nap -= dt) <= 0) { m.napAt = rr(25, 45); if (here()) m.talk = say('romanych', 'woke'); } } else if ((m.napAt -= dt) < 0) m.nap = rr(7, 12); } else m.nap = 0;
    const z = m.nap > 0, e = min(1, dt * 2.2); m.lid += ((z ? 1 : k * .52 + .10 * k * sin(m.clk * .7)) - m.lid) * e; m.bow += ((z ? .62 : busy ? 0 : k * (.20 + .10 * sin(m.clk * .45))) - m.bow) * e; f.S.smile = .12 + .85 * k; f.S.twist = busy ? 0 : k * .16 * sin(m.clk * .33); }
  const sway = () => m.mode === 'leave' || m.mode === 'exit' ? m.st * .09 * sin(m.clk * 2.1) : 0;

  // ---------- Владос, если за него не играют: подходит к столу, потом возвращается к делам ----------
  let vlad = 0, there = 0; /* there: ещё у стола, сам гаснет, если его отвлекли другим делом */ const A = F.pos, vfig = () => there > 0 && !F.gone ? F.fig : null, canV = () => state.hero !== 'vlados' && !F.gone && !F.out && !F.talking && !F.crossing && F.zone(A.x, A.y, A.z) === 0 && !ctx.alarm?.on;
  function* join() { try { yield* F.acts.standUp(); const g = free([[2.78, 1.62], [2.62, 1.55], [2.80, 1.95]].filter(q => m.sit || m.mode === 'off' || hypot(q[0] - m.x, q[1] - m.z) > .5)) ?? [2.78, 1.62], w = route(A, ...g); let slow = 0;
      while (w.length && vlad) { const dt = yield, dx = w[0][0] - A.x, dz = w[0][1] - A.z, d = hypot(dx, dz); if (d < (w.length > 1 ? .2 : .08)) { w.shift(); continue; } const s = w.length > 1 ? 1.05 : min(1.05, d * 2.6 + .12); A.vx = dx / d * s; A.vz = dz / d * s; A.moving = true; slow = (A.real ?? 1) < .12 ? slow + dt : 0; if (slow > 1.2) { A.ghost = 1.5; slow = 0; } }
      A.moving = false; while (vlad) { there = .4; A.face = atan2(TABLE.x - A.x, TABLE.z - 0.1 - A.z); A.look = look.set(TABLE.x, TABLE.y + (hit ? .55 : .2), TABLE.z); yield; } } finally { there = 0; if (hit?.who === 'vlados' && hit.fig) drop(); }
    yield* F.acts.life(); }
  let asked = false, solo = 0;
  function round(dt) { if (vlad && !asked && canV()) { asked = true; F.start(join()); } if (!vlad) asked = false;
    // играют за Романыча: Владос сам подходит, когда тот ночью на кухне
    if (state.hero === 'romanych' && !ctx.room?.on) { solo -= dt; const near = night() && inFlat() && hypot(p.x - TABLE.x, p.z - TABLE.z) < 1.9 && p.x < 4.14; if (near && !vlad && solo < 0) { vlad = 1; solo = 150; turn = 9; } else if (vlad && (solo < 0 || !night() || !inFlat())) { vlad = 0; solo = 240; } }
    if (hit || !G.visible || (turn -= dt) > 0) return; const rom = m.mode === 'sit' && (!m.sit || m.sit.k >= 1) && m.till > 6 && m.nap <= 0, vl = !!vfig() && !F.talking, who = rom && (last !== 'romanych' || !vl || random() < .3) ? 'romanych' : vl ? 'vlados' : null; if (!who) { turn = 2; return; } last = who; turn = rr(6, 11); take(who, who === 'romanych' ? () => m.mode === 'sit' ? R?.fig : null : vfig); }

  const talk = { pos: V(), r: 2.0, aim: .3, off: true, label: () => 'Talk to Romanych', act: () => { m.nap = 0; m.talk = say('romanych', stage() ? 'chat2' : 'chat', 1); } }; ctx.interactables.push(talk);
  if (ctx.mates) { const { call, order } = ctx.mates, busy = h => h === 'romanych' && m.mode !== 'off' && m.mode !== 'exit' && m.mode !== 'leave'; ctx.mates.call = h => busy(h) ? 'near' : call(h); ctx.mates.order = (h, w) => { if (busy(h)) return any(SAY.phone); if (h === 'romanych' && m.mode !== 'off') hide(); return order(h, w); }; }
  ctx.updaters.push(dt => { const n = night() || m.mode === 'sit' || !!hit; if (G.visible !== n) G.visible = n; stool(); smoke(dt); foggy(dt); there -= dt; if (!p.active || p.paused || dt <= 0) return; haze(dt);
    if (night() !== was) { was = night(); plan = was && random() < CHANCE ? rr(...WAIT) : -1; } if (m.mode !== 'off' && (state.hero === 'romanych' || ctx.room?.on)) hide(); const on = step(dt); round(dt); talk.off = !on || m.mode !== 'sit' || !!hit || !!p.ride;
    if (on) { if (!R) { R = F.guest('romanych'); for (const [k, g] of [['nap', () => m.lid], ['bend', () => m.bow]]) Object.defineProperty(R.fig.S, k, { get: g, set() {} }); } /* веки и спину ведёт stoned(), а не общая поза гостя */ m.talk -= dt; stoned(dt); const w = sway(), d = hypot(p.x - m.x, p.z - m.z); talk.pos.set(m.x, Y + (m.sit ? 1.1 : 1.45), m.z); R.update(dt, { visible: d < 40 && abs(p.y - Y) < 16, x: m.x + cos(m.yaw) * w, y: m.y, z: m.z - sin(m.yaw) * w, yaw: m.yaw, pitch: m.nap > 0 ? -.9 : -.35 * m.st, crouch: 0, grounded: true, sit: m.sit, talk: m.talk > 0, look: hit?.who === 'romanych' || m.nap > 0 ? null : d < 3.5 && m.mode === 'sit' ? look.copy(camera.position) : null }); }
    hitStep(dt); });
  ctx.on('restart', () => { hide(); drop(); high = air = 0; veil.style.opacity = 0; was = false; }); ctx.on('hero', () => { if (hit && !hit.fig) drop(); vlad = 0; });
  ctx.nightKitchen = { m, come: () => { if (m.mode === 'off') plan = 0; }, get hit() { return hit; }, get there() { return there > 0; }, bottle: G, it, get air() { return air; } };
}
