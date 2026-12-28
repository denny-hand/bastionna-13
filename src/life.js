// Быт: ночник Владоса на подоконнике, выключатель розового света на проводе, сон, злость из-за мониторов и верхнего света.
import * as THREE from 'three';
import { YF, SILL, HEAD, ROOMS, ceilH } from './plan.js';
import { Batch } from './materials.js';

export default function life(ctx) {
  const { scene, state, mats, interactables } = ctx, V = (x, y, z) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4();
  const B = new Batch(), at = (x, y, z, rx = 0, ry = 0, rz = 0) => M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, YF + y, z);
  const tube = (pts, r, c, n = 24) => B.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, 6), at(0, 0, 0), c);

  // ---------- маленькая лампа на подоконнике ----------
  const L = [8.62, SILL, .40], K = '#1a1a1d';
  B.geo(new THREE.CylinderGeometry(.048, .054, .016, 24), at(L[0], L[1] + .008, L[2]), K);
  tube([[L[0], L[1] + .016, L[2]], [L[0] + .012, L[1] + .10, L[2] - .008], [L[0] - .004, L[1] + .185, L[2]], [L[0] - .05, L[1] + .205, L[2] + .02]], .0045, K);
  const head = [L[0] - .066, L[1] + .185, L[2] + .026], tilt = [.25, 0, -.35];
  const cone = new THREE.CylinderGeometry(.018, .052, .07, 24, 1, true); B.geo(cone, at(...head, ...tilt), K); B.geo(new THREE.CylinderGeometry(.014, .018, .02, 16), at(head[0] - .015, head[1] + .043, head[2] - .008, ...tilt), K);
  tube([[L[0] + .05, L[1] + .006, L[2]], [L[0] + .12, L[1] + .004, L[2] + .03], [L[0] + .2, L[1] + .004, L[2] + .08], [L[0] + .21, L[1] - .08, L[2] + .125], [L[0] + .2, .12, L[2] + .13]], .0025, '#1b1b1d');
  const glow = new THREE.MeshBasicMaterial({ color: '#d8d2c4', side: THREE.DoubleSide }), g = new THREE.Group(); // нутро плафона и лампочка
  { const inn = new THREE.Mesh(new THREE.CylinderGeometry(.016, .050, .066, 24, 1, true), glow), ball = new THREE.Mesh(new THREE.SphereGeometry(.018, 14, 10), glow); g.add(inn, ball); g.position.set(head[0], YF + head[1], head[2]); g.rotation.set(...tilt); ball.position.y = -.012; scene.add(g); }
  const bulb = { pos: [head[0] - .02, YF + head[1] - .06, head[2] + .04], color: '#ffae5c', power: .5, room: 'vlad', size: .10, on: true }; (ctx.lightQueue ??= []).push(bulb);
  state.sillLamp ??= true;
  const lit = () => { glow.color.set(state.sillLamp ? '#ffd08a' : '#6d675c'); if (state.sillLamp) glow.color.multiplyScalar(1.7); if (bulb.on !== state.sillLamp) bulb.set ? bulb.set({ on: state.sillLamp }) : bulb.on = state.sillLamp; };
  ctx.on('state', lit); lit();
  interactables.push({ pos: V(L[0], YF + L[1] + .12, L[2]), r: 1.7, label: () => state.sillLamp ? 'Turn off the little lamp' : 'Turn on the little lamp', act: () => { state.sillLamp = !state.sillLamp; ctx.emit('state'); } });

  // ---------- розовый свет: провод с трубы, узелок и переключатель на высоте метра, слева от шторы за телевизором ----------
  const zp = .51 + .051, py = HEAD + Math.min(.18, (ceilH(.51) - HEAD) * .52), X = 6.735, W = '#ece8de', zs = .60;
  for (let i = 0; i < 4; i++) B.geo(new THREE.TorusGeometry(.0295, .0032, 6, 18), at(X - .008 + i * .006, py, zp, 0, Math.PI / 2 + (i % 2 ? .12 : -.1)), W);
  B.geo(new THREE.SphereGeometry(.010, 10, 8), at(X, py - .036, zp + .012), W); tube([[X, py - .036, zp + .014], [X + .022, py - .055, zp + .024], [X + .014, py - .085, zp + .02]], .0026, W, 10); // хвостик узелка
  tube([[X, py - .036, zp + .014], [X - .006, py - .3, zs], [X + .008, py - .7, zs + .004], [X, 1.05, zs]], .0028, W, 30);
  tube([[X - .02, py + .028, zp], [6.3, py + .03, zp], [5.95, py + .029, zp], [5.84, py + .02, zp + .02], [5.825, py - .2, .575], [5.82, 1.4, .56], [5.815, .72, .60], [5.76, .50, .74]], .0026, W, 60); // дальше по трубе к лампе
  B.geo(new THREE.CapsuleGeometry(.015, .045, 4, 12), at(X, 1.015, zs), '#f3f0e8'); const key = new THREE.Mesh(new THREE.BoxGeometry(.013, .022, .007), new THREE.MeshBasicMaterial({ color: '#c33' })); key.position.set(X, YF + 1.018, zs + .0145); scene.add(key);
  const pink = () => { key.rotation.x = state.magenta ? .28 : -.28; key.material.color.set(state.magenta ? '#ff4fb0' : '#a8433f'); }; ctx.on('state', pink); pink();
  interactables.push({ pos: V(X, YF + 1.02, zs), r: 1.7, label: () => state.magenta ? 'Turn off the pink light' : 'Turn on the pink light', act: () => { state.magenta = !state.magenta; ctx.emit('state'); ctx.sound?.play?.('latch', { pos: [X, YF + 1, zs], gain: .12, rate: 2.2 }); } });
  { const m = B.mesh(mats.paint, true, true); m.name = 'life'; scene.add(m); }
  if (ctx.query.has('cam') || !ctx.player) return;

  // ================= СОН =================
  const p = ctx.player, F = () => ctx.friend, hero = () => ctx.heroes?.[state.hero]?.ru ?? 'Денис', own = () => state.hero;
  const say = (text, time = 3) => ctx.talk?.say?.({ who: hero(), text, time }), any = a => a[Math.random() * a.length | 0], nap = s => new Promise(r => setTimeout(r, s * 1000));
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#07070a;opacity:0;pointer-events:none;z-index:4;transition:opacity .8s'; document.body.append(veil);
  ctx.fade = k => { veil.style.opacity = k; return nap(.85); };
  let asleep = false;
  async function sleep(x, z, top) {
    if (asleep || p.ride) return; if (ctx.room?.on) return void say('Какой сон, ребята пришли.'); if (ctx.alarm?.on) return void say('Тревога. Не до сна.');
    asleep = true; let run = 1; const eye = ctx.heroes?.[state.hero]?.eye ?? 1.65; ctx.on('restart', () => { run = 0; });
    try { p.move({ x, z, y: top + .32 - eye, duration: 1.3, hold: true }); await nap(1.7); await ctx.fade(1); if (!run) return;
      const h = state.hour, day = h >= 9 && h < 17; state.hour = day ? h + 2 : 8; if (!day) state.lamps = Object.fromEntries(Object.keys(state.lamps).map(k => [k, false])); state.preset = null; ctx.emit('state'); await nap(1.4);
      if (run) { p.warp(x, top, z); say(any(day ? ['Полчасика. Ну, два часа.', 'Вот теперь можно жить.', 'Поспал. Кофейку?'] : ['Доброе утро. Кофейку?', 'Выспался! Кажется, впервые за месяц.', 'Утро. Где моя кружка?'])); }
    } finally { asleep = false; ctx.fade(0); }
  }
  const beds = ctx.surfaces.filter(s => s.bouncy && s.y > YF && s.x1 - s.x0 > 1.2 && s.z1 - s.z0 > 1.5 && s.x0 > 7.2);
  for (const b of beds) { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; interactables.push({ pos: V(x, b.y + .08, z + (b.z0 < 5 ? .35 : 0)), r: 2, label: () => 'Lie down and sleep', act: () => sleep(x, z, b.y), get off() { return asleep; } }); }

  // ================= НЕ ТРОГАЙ МОЙ КОМП И НЕ ВКЛЮЧАЙ ЛЮСТРУ =================
  const text = i => { try { return typeof i.label === 'function' ? i.label() : i.label; } catch { return ''; } }, dom = (x, z) => ROOMS.find(r => x > r.x0 - .1 && x < r.x1 + .1 && z > r.z0 - .1 && z < r.z1 + .1), room = o => { const r = dom(o.x, o.z); return r?.part ?? r?.id; };
  const who = () => state.hero === 'vlados' ? 'denis' : 'vlados', home = f => f && !f.out && !f.hid && Math.abs(f.pos.y - YF) < .5, anger = { mon: 0, light: 0 };
  const screens = {}, late = []; // late: что он сделает через пару секунд
  const spy = (re, f) => { for (const i of interactables) if (re.test(text(i))) f(i, i.act); };
  spy(/^Turn (on|off) the monitors?$/, (i, act) => { const his = i.pos.z < 5 ? 'vlados' : 'denis'; screens[his] = { i, act, off: () => /^Turn on/.test(text(i)) };
    i.act = () => { act(); const f = F(); if (!screens[his].off()) return; if (his === own()) { if (Math.random() < .5) say(any(['Всё, на сегодня хватит.', 'Рендер подождёт.', 'Глаза отдыхают.'])); return; } if (his !== who()) { if (ctx.mates?.mad(his)) late.push({ t: 2.6, f: () => { if (screens[his].off()) screens[his].act(); } }); return; } if (home(f) && room(f.pos) === (his === 'vlados' ? 'vlad' : 'denis')) mad(f, his); }; });
  function mad(f, his) { f.mad(6); f.tell(anger.mon++ > 1 ? 'mad.mon2' : 'mad.mon'); late.push({ t: 2.6, f: () => { if (screens[his].off()) screens[his].act(); } }); }
  const lamps = {}; spy(/^Turn (on|off) the .*light$/, (i, act) => { const id = Object.keys(state.lamps).find(k => { const was = state.lamps[k]; state.lamps[k] = false; const a = text(i); state.lamps[k] = true; const b = text(i); state.lamps[k] = was; return a !== b; }); if (!id) return; i.act = () => { act(); lamps[id] = state.lamps[id]; }; });
  let slow = 0;
  ctx.updaters.push(dt => { if (!p.active || p.paused) return; for (let k = late.length; k--;) if ((late[k].t -= dt) <= 0) late.splice(k, 1)[0].f(); if ((slow += dt) < .5) return; slow = 0;
    const f = F(); if (!home(f) || f.talking || late.length || ctx.alarm?.on || ctx.patrol?.state === 'door') return; const r = room(f.pos), w = who();
    if (w === 'vlados' && /^(vlad|common)$/.test(r) && lamps[r] && state.lamps[r]) { f.mad(5); f.tell(anger.light++ > 1 ? 'mad.light2' : 'mad.light'); late.push({ t: 2.4, f: () => { lamps[r] = false; if (state.lamps[r]) { state.lamps[r] = false; ctx.emit('state'); } } }); return; }
    if (f.act === 'desk' && screens[w]?.off()) { f.mad(5); f.tell('mad.back'); late.push({ t: 1.8, f: () => { if (screens[w].off()) screens[w].act(); } }); } });
}
