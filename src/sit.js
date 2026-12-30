// ПОСИДЕТЬ И ПОКУРИТЬ: кресла, диван, стулья, лавки у дома, в укрытии и в саду. Сел: E на сиденье; встал: шаг, пробел или E.
// Соседям: ctx.sit { list, at(точка), free(кто, радиус), busy(место, кроме), smoke() }, ctx.myGear() биты вещей героя для фигуры.
// Место: { x, y пол, z, yaw куда лицом (0 это +z), h высота сиденья над полом, fz вынос ступней, fy подножка }. Позу рисует friend.js, комнате её рассылает room.js.
const { sin, cos, PI, hypot, abs, min, max, exp } = Math, wrap = a => a - 2 * PI * Math.round(a / (2 * PI)), cl = (v, a = 0, b = 1) => min(b, max(a, v)), ss = t => t * t * (3 - 2 * t);
export default function sit(ctx) {
  const { THREE, PLAN, camera, scene } = ctx, p = ctx.player, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); if (!p || ctx.query.has('cam')) return;
  const list = [], YF = PLAN.YF;
  function add(x, y, z, yaw, h, o = {}) { const s = { x, y, z, yaw, h, fz: .48, gone: false, ...o }; list.push(s); s.it = { pos: V(x, y + h + .14, z), r: 1.9, aim: .3, label: () => 'Sit down', act: () => down(s), get off() { return s.gone || !!p.sit || !p.grounded || busy(s); } }; ctx.interactables.push(s.it); return s; }
  const shift = (x, z, ry, dx, dz) => [x + cos(ry) * dx + sin(ry) * dz, z - sin(ry) * dx + cos(ry) * dz];
  const seat = (x, z, ry, h, dz, o) => { const [a, b] = shift(x, z, ry, 0, dz); return add(a, YF + (o?.up ?? 0), b, ry, h, o); };
  // квартира
  const vladChair = seat(6.14, 2.16, -.10, .47, .02); const denisChair = seat(6.32, 4.70, PI + .72, .48, .02);                   // два кресла
  const sofa = [];
  for (const u of [.66, .22, -.22, -.66]) { const [a, b] = shift(4.275, 3.70, PI / 2, u, .48); sofa.push(add(a, YF, b, PI / 2, .45, { fz: .56 })); }
  const oldChair = seat(6.80, 4.13, PI - .12, .455, -.02); seat(3.19, 1.02, PI / 2, .445, -.02);                // старый стул, табурет у стола
  seat(4.25, -.53, PI / 2, .40, .30, { up: .035, fz: .50 }); const bar = seat(8.25, 1.15, PI / 2, .67, 0, { fz: .24, fy: .29 }); // балкон; барный стул Владоса
  const D = ctx.seats?.denis; if (D) { const s = seat(8.86, 8.36, PI / 2 + .55, .485, 0); s.live = () => { const g = D.g; s.x = g.position.x; s.z = g.position.z; s.yaw = g.rotation.y; s.it.pos.set(s.x, YF + s.h + .14, s.z); }; }
  // укрытие: две лавки у дальней стены и одна сбоку
  for (const x of [38.7, 39.5, 40.3, 41.7, 42.6]) add(x, 60, 5.43, PI, .45); for (const z of [2.4, 3.2, 3.9]) add(37.72, 60, z, PI / 2, .45);
  // лавка у стены дома
  { const c = ctx.colliders.find(q => abs(q.y1 - .46) < .02 && abs(q.x1 - q.x0 - 1.6) < .05 && q.z1 < .1 && q.z0 > -1.2); if (c) for (const k of [.3, .7]) { const x = c.x0 + (c.x1 - c.x0) * k, z = (c.z0 + c.z1) / 2; add(x, ctx.groundAt?.(x, z - .5) ?? 0, z, PI, .46 - (ctx.groundAt?.(x, z - .5) ?? 0)); } }
  // сад: лавок много, берём ближайшую к игроку
  const park = [-.5, 0, .5].map(() => add(0, -99, 0, 0, .45, { gone: true, park: 1 })), iona = [-.5, .5].map(() => add(0, -99, 0, 0, .45, { gone: true }));
  function garden() { const B = ctx.botsad?.benches, I = ctx.botsad?.iona?.bench; let b = null, d = 5; if (B) for (const m of B) { const e = m.elements, q = hypot(e[12] - p.x, e[14] - p.z); if (q < d) { d = q; b = e; } }
    if (p.sit?.seat.park) return; park.forEach((s, i) => { s.gone = !b; if (!b) return; const ry = Math.atan2(b[8], b[10]), [x, z] = shift(b[12], b[14], ry, (i - 1) * .55, .02); set(s, x, b[13], z, ry, .455); });
    iona.forEach((s, i) => { s.gone = !I; if (!I) return; const [x, z] = shift(I.x, I.z, I.yaw, i ? .5 : -.5, 0), y = ctx.friend?.floor?.(x + sin(I.yaw) * .5, z + cos(I.yaw) * .5, I.y) ?? I.y - .5; set(s, x, y, z, I.yaw, I.y - y - .02); }); }
  const set = (s, x, y, z, yaw, h) => { Object.assign(s, { x, y, z, yaw, h }); s.it.pos.set(x, y + h + .14, z); };

  // ---------- занято ли место ----------
  function* people() { for (const o of ctx.room?.on ? ctx.room.others.values() : []) if (o.seen) yield o; for (const m of ctx.mates?.list.values() ?? []) if (m.on && m.vis) yield m; const f = ctx.friend; if (f && !f.gone) yield f.pos; }
  const radius = s => sofa.includes(s) ? .30 : .42;
  function busy(s, but) { if (s.gone || p.sit?.seat === s) return true; for (const q of people()) if (q !== but && (q.seat === s || hypot(q.x - s.x, q.z - s.z) < radius(s) && abs(q.y - s.y) < 1)) return true; return false; }
  const free = (m, r = 4.5) => list.filter(s => !s.gone && abs(s.y - m.y) < .6 && hypot(s.x - m.x, s.z - m.z) < r && !busy(s, m)).sort((a, b) => hypot(a.x - m.x, a.z - m.z) - hypot(b.x - m.x, b.z - m.z))[0] ?? null;
  const at = q => list.some(s => !s.gone && abs(q.y - s.y - s.h) < .14 && hypot(q.x - s.x, q.z - s.z) < Math.min(.34, radius(s)));

  // ---------- сесть и встать ----------
  const front = (s, d) => ({ x: s.x + sin(s.yaw) * d, z: s.z + cos(s.yaw) * d });
  const stand = { pos: V(), label: () => 'Stand up', act: () => p.sit?.up() };
  function down(s) { if (p.sit || busy(s)) return; const from = { x: p.x, y: p.y, z: p.z }, H = p.height ?? 1.75, eye = s.h + .79 * H / 1.75, E = ctx.heroes?.[ctx.state.hero]?.eye ?? H - .12;
    const q = p.sit = { seat: s, yaw: s.yaw, h: s.h, fz: s.fz, fy: s.fy, k: 0, to: 1, from, stand: null, up }; p.crouch = cl((E - eye) / (E - .85));
    if (s.lie) p.crouch = (E - .34) / (E - .85); p.move({ x: s.x, y: s.y, z: s.z, duration: s.lie ? 1.1 : .85, hold: true, sit: true }).then(ok => { if (ok && p.sit === q) { q.stand = stand; if (!told) { told = true; ctx.hint?.(p.touch ? 'Move to stand up' : 'F light a cigarette, move to stand up', 5); } } }); ctx.sound?.play?.('cloth', { pos: [s.x, s.y + .4, s.z], gain: .12 }); }
  // прилечь там, где стоишь (комната, Тамара)
  function nap() { if (p.sit || p.ride || !p.grounded || !p.active) return; down({ x: p.x, y: p.y, z: p.z, yaw: p.yaw + PI, h: .1, fz: .48, lie: 1 }); }
  let told = false;
  function up() { const q = p.sit; if (!q || !q.to || !q.stand) return; q.to = 0; q.stand = null; const s = q.seat; let t = null; for (const d of [.5, .62, .75, .88]) { const g = front(s, d); if (p.free(g.x, g.z, s.y)) { t = { ...g, y: s.y }; break; } } t ??= q.from; p.crouch = 0;
    p.move({ ...t, duration: .7, sit: true }).then(() => { if (p.sit === q) p.sit = null; }); }

  // ---------- сигарета: F или кнопка. Дым и огонёк со спины рисует фигура, от первого лица мы ----------
  let burn = 0, puffT = 0, wasOn = false; p.smoking = false;
  function smoke(on = !p.smoking) { p.smoking = !!on; burn = 240; puffT = 1.2; if (on) { ctx.sound?.play?.('latch', { gain: .08, rate: 2.2 }); if (ctx.state.hero === 'danych' || ctx.hint) ctx.hint?.(p.touch ? 'Tap the cigarette to put it out' : 'F to put it out', 3); } btn.setAttribute('aria-pressed', p.smoking); }
  ctx.myGear = () => (ctx.room?.gear ?? 0) | (p.smoking ? 2 : 0);
  addEventListener('keydown', e => { if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !p.active || p.paused || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return; smoke(); });
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'smoke'; btn.title = 'Cigarette (F)'; btn.setAttribute('aria-label', 'Cigarette'); btn.setAttribute('aria-pressed', 'false'); btn.hidden = true; btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 15h13v3.5H3zM18.5 15v3.5M21 15v3.5M18.5 12c0-3-3-2.5-3-5M21 12c0-4-2.5-4-2.5-7"/></svg>'; document.getElementById('tools')?.prepend(btn);
  btn.addEventListener('click', e => { e.stopPropagation(); btn.blur(); if (p.active && !p.paused) smoke(); });
  const cig = new THREE.Group(), M = c => new THREE.MeshBasicMaterial({ color: c }), rod = (r, l, z, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 10).rotateX(PI / 2), m); o.position.z = z; cig.add(o); return o; }, mats = [M('#c98f55'), M('#e9e6de'), M('#ff6a2a')];
  rod(.0022, .024, -.012, mats[0]); rod(.0022, .046, -.047, mats[1]); rod(.0021, .004, -.072, mats[2]); cig.name = 'smoke:cig'; cig.visible = false; scene.add(cig);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; { const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const map = new THREE.CanvasTexture(cv), puffs = Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#cfd2d6', transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.t = 9; s.v = V(); s.name = 'smoke:puff'; scene.add(s); return s; });
  const f = V(), r = V(), u = V(); let gardenT = 0, n = 0, gap = 0;
  ctx.updaters.push(dt => { if (dt <= 0) return; if ((gardenT -= dt) < 0) { gardenT = .4; garden(); for (const s of list) s.live?.(); }
    const q = p.sit; if (q) { const to = q.to ? 1 : 0, was = q.k; q.k = cl(q.k + (to ? dt / .85 : -dt / .7)); if (q.k < 1 && to) { const e = 1 - exp(-dt * 5); p.yaw += wrap(q.yaw + PI - p.yaw) * e; p.pitch += ((q.seat.lie ? .22 : -.06) - p.pitch) * e; } if (q.stand) { camera.getWorldDirection(f); stand.pos.copy(camera.position).addScaledVector(f, .6); } if (was && !p.active) q.k = to; }
    const show = p.active && !!q?.to || p.smoking; if (btn.hidden === show) btn.hidden = !show;
    if (p.smoking && ((burn -= dt) < 0 || !p.active)) smoke(false);
    const mine = p.smoking && p.active && !p.third && !p.ride && !p.pauses?.has('peephole') && !p.pauses?.has('patrol'); cig.visible = mine;
    if (mine) { camera.updateMatrixWorld(); camera.getWorldDirection(f); r.setFromMatrixColumn(camera.matrixWorld, 0); u.setFromMatrixColumn(camera.matrixWorld, 1); cig.position.copy(camera.position).addScaledVector(f, .075).addScaledVector(u, -.069).addScaledVector(r, .008); cig.quaternion.copy(camera.quaternion); const c = puffT; mats[2].color.setHSL(.045, 1, c < 1.1 && c > .3 ? .66 : .45);
      if ((puffT -= dt) < 0) { puffT = 5 + Math.random() * 3; n = 6; } if (n && puffT > 0) { const s = puffs.find(s => s.t > 2.6); if (s && (gap -= dt) < 0) { gap = .11; n--; s.t = 0; s.position.copy(camera.position).addScaledVector(f, .22).addScaledVector(u, -.075); s.v.copy(f).multiplyScalar(.55 + Math.random() * .25).addScaledVector(r, (Math.random() - .5) * .16).addScaledVector(u, .02 + Math.random() * .08); } } }
    for (const s of puffs) { if (s.t > 2.6) { s.visible = false; continue; } s.t += dt; s.v.multiplyScalar(exp(-dt * 1.5)); s.v.y += dt * .06; s.position.addScaledVector(s.v, dt); const k = s.t / 2.6; s.visible = !p.third; s.scale.setScalar(.03 + .30 * k); s.material.opacity = .30 * min(1, k * 12) * (1 - k) ** 1.4; } });
  ctx.sit = { bar, sofa, vladChair, denisChair, oldChair, nap, list, at, free, busy, front, down, smoke, add };
  ctx.on('restart', () => { if (p.smoking) smoke(false); });
}
