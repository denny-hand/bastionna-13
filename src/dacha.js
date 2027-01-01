// ДАЧА: участок с домом, посёлок, поле и лес. Стоит далеко от города, собирается при первом приезде.
// Дорога туда и обратно: Mini, маршрутка или электричка, по пути живой ролик (dacha-trip.js), пропустить можно кнопкой.
// Mini обычно на Бастионной, а если приехать на нём, стоит у участка. Проверка: ?dacha, игра сразу начнётся у калитки, без Mini (?dacha=mini: с ним). Что где стоит и вся геометрия: dacha-yard.js.
// Домой можно и на старой машине: прямо со двора или просто выехав на трассу. Она остаётся в Киеве рядом с Mini, и на ней можно поехать назад. Вернулся на дачу чем-то другим, машина уже дома. А к магазину и обратно машина прыгает сразу; оставил её там и уехал поездом, она ждёт.
// Соседям: ctx.dacha { here, busy, go(чем), home(чем), x, z, mini, kia: 'kyiv' | 'dacha', kiaAt: где седан в Киеве } (x, z: угол участка на карте мира; чем: 'mini', 'bus', 'train', 'car').
import { GO, OLD } from './dacha-which.js';
import * as THREE from 'three';
export default function dacha(ctx) {
  const p = ctx.player, M = ctx.mini; if (!p) return;
  const X = -1200, Z = -1200, TX = -1200, TZ = 1200, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), inside = (x, z) => x > X - 300 && x < X + 300 && z > Z - 300 && z < Z + 400, road = (x, z) => Math.abs(x - TX) < 300 && Math.abs(z - TZ) < 300;
  const D = ctx.dacha = { here: false, x: X, z: Z, go: (by = 'mini') => ride('dacha', by), home: (by = 'mini') => ride('kyiv', by), yard: null, stop: null, mini: 'kyiv', kia: 'dacha', get kiaAt() { const c = !D.here && D.kia === 'kyiv' && D.yard?.ride.car; return c ? { x: X + c.x, z: Z + c.z, yaw: c.yaw } : null; }, get busy() { return busy; }, get trip() { return trip; } }; let busy = false, back = null, park = null, trip = null, call = null, run = 0;
  const alt = ctx.groundAt ?? (() => 0), kind = ctx.groundKind;
  ctx.groundY = ctx.groundAt = (x, z) => inside(x, z) ? D.yard?.ground(x - X, z - Z) ?? 0 : road(x, z) ? 0 : alt(x, z);
  ctx.groundKind = (x, z) => inside(x, z) ? D.yard?.kind(x - X, z - Z) ?? 'grass' : road(x, z) ? 'asphalt' : kind?.(x, z) ?? 'asphalt';

  // ---------- остановка на Бастионной: тротуар у дома, автобус подъезжает к свободному месту у бордюра ----------
  const STOP = D.stop = { x: 50.4, z: 19.2 }, street = (x, z) => alt(x, z); { const g = new THREE.Group(), y = street(STOP.x, STOP.z), b = new ctx.Batch(); b.geo(new THREE.CylinderGeometry(.035, .035, 2.7, 10), new THREE.Matrix4().makeTranslation(0, 1.35, 0), '#8b9094'); b.geo(new THREE.CylinderGeometry(.16, .2, .08, 14), new THREE.Matrix4().makeTranslation(0, .04, 0), '#77756f'); const m = b.mesh(ctx.mats?.paint ?? new THREE.MeshStandardMaterial({ vertexColors: true })); g.add(m);
    const c = document.createElement('canvas'); c.width = 256; c.height = 320; const q = c.getContext('2d'); q.fillStyle = '#23507e'; q.fillRect(0, 0, 256, 320); q.fillStyle = '#fff'; q.fillRect(28, 24, 200, 136); q.fillStyle = '#23507e'; q.fillRect(50, 46, 156, 58); for (const x of [78, 178]) { q.beginPath(); q.arc(x, 138, 17, 0, 7); q.fill(); } q.fillStyle = '#fff'; q.textAlign = 'center'; q.font = '700 44px sans-serif'; q.fillText('ГЛЕВАХА', 128, 222, 230); q.font = '600 25px sans-serif'; q.fillText('маршрутка', 128, 262); q.fillText('і до електрички', 128, 294, 226); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const sg = new THREE.MeshStandardMaterial({ map: t, roughness: .6 }); for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(.52, .65), sg); o.position.set(s * .042, 2.3, 0); o.rotation.y = s * Math.PI / 2; g.add(o); } g.position.set(STOP.x, y, STOP.z); g.name = 'dacha:stop'; ctx.scene.add(g); (ctx.colliders ??= []).push({ x0: STOP.x - .1, x1: STOP.x + .1, z0: STOP.z - .1, z1: STOP.z + .1, y0: y, y1: y + 2.6 }); }
  const free = () => !busy && !D.here && !p.ride && !p.sit;
  const cars = () => import('./dacha-cars.js'), HOW = ['Маршруткой.', 'Электричкой.', 'На Mini.', 'Потом.'];
  const st = { pos: V(STOP.x, street(STOP.x, STOP.z) + 1.5, STOP.z), r: 2, label: () => call && call.st !== 'away' ? call.st === 'stand' ? 'Take the minibus to the dacha' : 'The minibus is coming' : 'Go to the dacha from here', get off() { return !free() || call?.st === 'come'; },
    act: async () => { if (call?.st === 'stand') return D.go('bus'); const i = await ctx.talk.say({ text: 'Глеваха. Чем едем?', options: HOW.filter((_, k) => k !== 2 || M && ctx.drive && D.mini === 'kyiv') }); if (i === 1) return D.go('train'); if (i === 2 && M && ctx.drive && D.mini === 'kyiv') return D.go('mini'); if (i) return; if (!call) { const m = await cars(); call = m.busCall(ctx, { x: 49, z: 22.35, yaw: -Math.PI / 2, ground: street, from: 60 }); } call.come(); ctx.hint?.('The minibus is on its way', 3); } }; ctx.interactables.push(st);
  const dr = { pos: V(49, street(49, 21) + 1.3, 21.2), r: 2.2, label: () => 'Take the minibus to the dacha', act: () => D.go('bus'), get off() { return !free() || call?.st !== 'stand'; } }; ctx.interactables.push(dr);

  // ---------- Mini: стоит там, где его оставили ----------
  const rest = (x, z, yaw) => ctx.drive?.rest?.(x, z, yaw, true);
  const homePark = M && { x: M.x, z: M.z, yaw: M.yaw };
  function remember() {
    if (D.mini === 'kyiv' && Math.abs(M.x) < 1000 && Math.abs(M.z) < 1000) park = { x: M.x, z: M.z, yaw: M.yaw };
    park ??= homePark;
  }
  function mini(at) { if (!M || D.mini === at) return; D.mini = at; if (at === 'kyiv' && park) rest(park.x, park.z, park.yaw); }
  const hideMini = () => rest(-1440, 1440, 0); // в Киеве его нет, а на даче стоит его копия

  // ---------- старый седан: в Киеве стоит рядом с Mini, у бордюра ----------
  const sedan = () => D.yard?.ride.car, KZ = -7.35;
  const slot = () => { const P = D.mini === 'dacha' ? park : null, ok = x => !(P && Math.abs(P.x - x) < 2.3 && Math.abs(P.z - KZ) < 4.5) && !ctx.colliders.some(c => !c.off && c.x1 > x - 1.2 && c.x0 < x + 1.2 && c.z1 > KZ - 2.2 && c.z0 < KZ + 2.4 && c.y1 > street(x, KZ) + .25 && c.y0 < street(x, KZ) + 1.4); for (let i = 0; i < 60; i++) for (const s of [1, -1]) { const x = 2.9 + s * i * .4; if (ok(x)) return x; } return 2.9; };
  function city() { const c = sedan(); if (!c) return; const x = slot(); c.town(x, street(x, KZ), KZ, 0); }
  // друг уехал без меня: машина у всех стоит там, куда он её угнал. Чем угодно на дачу: она дома
  function moved(to, by) { const c = sedan(); if (to ? D.kia === 'dacha' : by !== 'car') return; D.kia = to ? 'dacha' : 'kyiv'; if (!c || busy || c.on) return; if (to) c.home(); else if (D.here) c.away(); else city(); ctx.shadowsDirty(); }
  // едут вместе: кто рядом, тому предложат. Каждый смотрит дорогу сам, соседи, собака и поезд у каждого свои
  const WAY = ['mini', 'bus', 'train', 'car']; let invited = false, pending = null, roster = '';
  // Первый пакет только приглашает. Переносим машину после прибытия любого из попутчиков.
  function syncMini() {
    if (!pending || busy || !M || ctx.drive?.on || ctx.drive?.busy) return;
    const at = pending; pending = null;
    if (at === D.mini) return;
    remember(); mini(at); if (at === 'dacha') hideMini();
    if (D.here) D.yard.car(at === 'dacha');
    ctx.shadowsDirty();
  }
  ctx.on('game', m => {
    const { k, d } = m;
    if (k !== 'go' || ![0, 1].includes(d[0]) || !WAY[d[1]]) return;
    if (d.length === 2) return invite(m);
    if (d.length !== 3 || !(d[2] === 1 || d[2] === 2 && d[1] === 0)) return;
    if (d[1] === 0) { pending = d[0] ? 'dacha' : 'kyiv'; syncMini(); }
    if (d[2] === 1) moved(!!d[0], WAY[d[1]]);
  });
  const invite = async ({ h, d }) => { const o = ctx.room?.others?.get(h), to = d[0] ? 'dacha' : 'kyiv'; if (!o || !p.active || p.paused || busy || p.ride || p.sit || ctx.talk?.asking || D.here === !!d[0] || Math.hypot(o.x - p.x, o.z - p.z) > 45) return;
    const i = await ctx.talk.say({ who: ctx.heroes?.[h]?.ru ?? h, text: d[0] ? 'Я в Глеваху. Поехали вместе?' : 'Я домой, в Киев. Поехали вместе?', options: ['Поехали!', 'Не сейчас.'] }); if (i || busy || D.here === !!d[0]) return; const by = WAY[d[1]]; invited = true; ride(to, by === 'car' && !sedan() ? 'bus' : by).finally(() => { invited = false; }); return true; };
  // Дачу собирают из больших черновиков (Batch). Готовой сетке они не нужны, а весят больше самой дачи, и телефон из-за них закрывал вкладку: отпускаем сразу, как деталь собрана.
  // На телефоне отпускаем и копии крупных сеток, когда они уже в видеокарте. Мелкие (мясо, свежие грядки) остаются: их перекрашивают на ходу.
  async function build() { if (D.yard) return; const B0 = ctx.Batch, geos = [], wipe = b => { for (const k of 'pntci') b[k] = []; }; let made = [];
    ctx.Batch = class extends B0 { constructor() { super(); made?.push(this); }
      mesh(mat, cast = true, receive = true) { if (this.g) { const m = new THREE.Mesh(this.g, mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; return m; } /* та же деталь ещё раз */
        const v = mat.vertexColors; mat.vertexColors = true; const m = super.mesh(mat, cast, receive); mat.vertexColors = v; if (made) { geos.push(this.g = m.geometry); wipe(this); } return m; } };
    try { const m = await (OLD ? import('./old/yard.js') : import('./dacha-yard.js')), y = await m.default(ctx, X, Z); await ctx.precompile?.(ctx.scene); D.yard = y; }
    finally { ctx.Batch = B0; made.forEach(wipe); made = null; }
    if (ctx.lean) for (const g of new Set(geos)) { if (g.attributes.position.count < 2000) continue; g.boundingSphere ?? g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) a?.onUpload(function () { this.array = new this.array.constructor(0); }); } }
  async function ride(to, by) {
    const T0 = to === 'dacha', kia = by === 'car' ? sedan() : null; if (busy || D.here === T0 || p.ride && !kia?.on || p.sit || by === 'car' && (!kia || T0 && D.kia !== 'kyiv' && !invited)) return; if (by === 'mini' && !(M && ctx.drive)) return;
    if (!invited) ctx.room?.on && ctx.room.game('go', [T0 ? 1 : 0, WAY.indexOf(by)]); invited = false; busy = true; const my = ++run, dead = () => my !== run; p.pause('place'); let fail = null;
    try {
      await ctx.fade?.(1); if (dead()) return; if (T0) back = { x: p.x, y: p.y, z: p.z, yaw: p.yaw }; else out(true, by);
      if (by === 'mini') remember(); if (T0) sedan()?.home(); /* уезжаем на дачу: машина или везёт нас, или уже дома */ call?.hide();
      try { trip ??= (await import('./dacha-trip.js')).default(ctx, TX, TZ); await trip.warm(() => new Promise(r => setTimeout(r))); } catch (e) { console.warn('[trip]', e); }
      if (dead()) return; let work = null;
      if (trip && !first) { document.documentElement.classList.add('away'); p.warp(TX, 0, TZ, Math.PI, 0); const max = D.yard?.max, end = trip.start({ by, to, car: kia, busy: max && (T0 || max.m.mode === 'on') }); ctx.emit('sound'); await ctx.precompile?.(trip.root); if (dead()) return; p.resume('place'); ctx.fade?.(0); if (T0) work = new Promise(r => setTimeout(r, 1500)).then(build).catch(e => { fail = e; }); const how = await end; if (dead() || how === 'abort') return; p.pause('place'); await ctx.fade?.(1); if (dead()) return; }
      else if (T0) work = build().catch(e => { fail = e; });
      await work; trip?.stop(); if (dead()) return; if (T0 && !D.yard) { console.warn('[dacha]', fail); ctx.hint?.('This place is broken for now', 4); if (by === 'mini') D.mini === 'dacha' ? hideMini() : rest(park.x, park.z, park.yaw); land(back); document.documentElement.classList.remove('away'); return; }
      if (T0) { if (by === 'mini') { D.mini = 'dacha'; hideMini(); } D.here = D.yard.root.visible = true; D.yard.car(D.mini === 'dacha'); document.documentElement.classList.add('away'); ctx.shadowBox = D.yard.shadow; const s = by === 'mini' || kia || first && !ctx.query.get('dacha') ? D.yard.start : D.yard.at[by]; p.warp(X + s.x, s.y ?? D.yard.ground(s.x, s.z), Z + s.z, s.yaw, s.pitch ?? 0);
        D.kia = 'dacha'; if (kia) { kia.home(); kia.beside(...(OLD ? [10.4, -14] : [2.7, -13])); } else if (by !== 'mini' && !(first && !ctx.query.get('dacha'))) { D.yard.town.velo?.ready(); setTimeout(() => D.here && ctx.hint?.(by === 'train' ? 'Your bike is at the bike parking, hook 13. Go straight on and jump off the platform' : 'Your bike is at the bike parking, hook 13, across the railway', 7), 1200); } }
      else { ctx.shadowBox = null; document.documentElement.classList.remove('away'); if (by === 'mini') { D.mini = 'kyiv'; rest(park.x, park.z, park.yaw); land(back && Math.hypot(back.x - M.x, back.z - M.z) < 8 ? back : beside()); } else if (!kia) land({ x: STOP.x - 1.2, z: STOP.z - .6, yaw: Math.PI / 2 });
        if (kia) D.kia = 'kyiv'; if (D.kia === 'kyiv') city(); if (kia) { land({ x: D.kiaAt.x, z: KZ + 3.4, yaw: Math.PI }); setTimeout(() => ctx.hint?.('The old car stays here, next to the Mini. Take it back to the dacha any time', 5), 1500); } }
      if (by === 'mini') pending = null;
      if (ctx.room?.on) ctx.room.game('go', [T0 ? 1 : 0, WAY.indexOf(by), 1]);
      ctx.shadowsDirty(); ctx.emit('sound');
      if (T0) try { if (!localStorage.getItem('dacha.seen')) { localStorage.setItem('dacha.seen', 1); setTimeout(() => D.here && !p.ride && ctx.hint?.(`${p.touch ? 'Tap the round map' : 'M opens the map'}: To do shows what there is to do here, Help shows who needs a hand`, 8), 9000); } } catch { /* закрыто */ }
    } finally { if (!dead()) { if (trip?.on) { trip.stop(); ctx.shadowBox = D.here ? D.yard.shadow : null; } await ctx.fade?.(0); p.resume('place'); busy = false; } } }
  const land = b => p.warp(b.x, b.y ?? street(b.x, b.z), b.z, b.yaw, 0), beside = () => { const s = Math.sin(M.yaw), c = Math.cos(M.yaw); return { x: M.x - s * 3, z: M.z - c * 3, yaw: M.yaw + Math.PI }; };
  function out(keep, by) { if (!D.here) return; D.yard.leave?.(by); D.yard.zoo?.leave(); D.yard.fly?.leave(); D.here = D.yard.root.visible = false; if (!keep) document.documentElement.classList.remove('away'); ctx.shadowBox = null; ctx.shadowsDirty(); }
  // начали заново или упали за край мира: поездка кончилась, Mini снова у дома
  function reset() { if (busy) { run++; busy = false; trip?.stop(); ctx.fade?.(0); p.resume('place'); } out(); ctx.shadowBox = null; document.documentElement.classList.remove('away'); call?.hide(); if (M && park) { D.mini = 'kyiv'; rest(park.x, park.z, park.yaw); park = null; } D.kia = 'dacha'; sedan()?.home(); }
  ctx.on('restart', reset);

  // багажник Mini дома
  const trunk = { pos: V(), r: 1.9, aim: .8, label: () => 'Drive to the dacha', act: () => D.go('mini'), get off() { return !free() || !!ctx.drive?.on || D.mini !== 'kyiv'; } }; if (M) ctx.interactables.push(trunk);
  // старый седан в Киеве: сесть можно с любой стороны, точка держится у ближнего борта
  const kiaDoor = { pos: V(0, -99, 0), r: 2, label: () => 'Drive the old car to the dacha', act: () => D.go('car'), get off() { return !free() || !D.kiaAt; } }; ctx.interactables.push(kiaDoor);
  let first = ctx.query.has('dacha') || !!GO;
  ctx.updaters.push(dt => {
    syncMini();
    // При входе в комнату обычный пакет парковки не передаёт координаты скрытой Mini.
    const next = ctx.room?.mode === 'host' ? ctx.room.taken().join(',') : '';
    if (next !== roster && next.includes(',')) ctx.room.game('go', [(pending ?? D.mini) === 'dacha' ? 1 : 0, 0, 2]);
    roster = next;
    if (M) trunk.pos.set(M.x - Math.sin(M.yaw) * 2, (M.y ?? 0) + .8, M.z - Math.cos(M.yaw) * 2);
    if (!trip?.on) { const a = D.kiaAt; if (a) { const c = sedan(), s = Math.sin(a.yaw), k = Math.cos(a.yaw), dx = p.x - a.x, dz = p.z - a.z, f = Math.max(-2.1, Math.min(2.1, dx * s + dz * k)), w = Math.max(-.9, Math.min(.9, dx * k - dz * s)); c.idle(); kiaDoor.pos.set(a.x + s * f + k * w, c.y + 1, a.z + k * f - s * w); } }
    if (first && p.active && !p.paused && !busy) { D.go(ctx.query.get('dacha') || 'bus').then(() => { first = false; }); }
    if (trip?.on) trip.step(dt); if (call && !D.here && !trip?.on) call.step(Math.min(dt, .05));
    if (!D.here) return; if (!inside(p.x, p.z)) return reset(); if (ctx.shadowBox !== D.yard.shadow) ctx.shadowBox = D.yard.shadow; D.yard.step(dt); });
}
