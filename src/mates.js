// Друзья по звонку: если человека нет в сети, за него отвечает и приходит компьютерный герой.
// Звонит phone.js, в комнате положение рассылает room.js. Идёт по следам игрока, поэтому пройдёт везде, где прошёл он.
// Владоса (или Дениса) в одиночной игре ведёт friend.js, здесь остальные; в комнате здесь все, кого нет в сети.
const HERO = ['denis', 'vlados', 'romanych', 'danych', 'natusha', 'yarik'], COLOR = { denis: '#ffd27a', vlados: '#7db7ff', romanych: '#b9e07a', danych: '#ff9fb0', natusha: '#c9a2ff', yarik: '#7fe0d0' };
// реплики: ключ.герой, иначе общая. Свои слова Даныча от Дениса, остальное сочинено, можно править
export const LINES = {
  hello: ['Алло?', 'Да, слушаю!', 'О, привет!'], 'hello.danych': ['Шо, дядька?', 'Шо ты, дядька?', 'Да, дядька, слушаю.'], 'hello.vlados': ['Кофейку?', 'Алё, на связи!', 'О, привет! Чего?'],
  now: ['Иду!', 'Уже выхожу!', 'О, я как раз рядом. Бегу!'], 'now.danych': ['Шо, кофейку? Уже скачу!', 'Дядька, я рядом. Сейчас прискачу.', 'Лечу, дядька!'],
  soon: ['Собираюсь. Скоро буду.', 'Сейчас, только кроссовки найду.', 'Дай пять минут, соберусь.', 'Доделаю одну штуку и выхожу.'], 'soon.danych': ['Собираюсь, дядька. Скоро буду.', 'Докурю и выхожу.', 'Дядька, дай пять минут.'],
  going: ['Да иду я, иду!', 'Уже в пути!', 'Обуваюсь!'], 'going.danych': ['Дядька, ну иду же!', 'Скачу, дядька, скачу.'],
  near: ['Я же рядом стою.', 'Обернись.'], 'near.danych': ['Дядька, я тут стою.', 'Дядька, обернись.'],
  away: ['Я уже тут с ребятами гуляю, подтягивайся!'], 'away.danych': ['Дядька, я уже тут с пацанами. Подтягивайся.'],
  late: ['Чуть опаздываю. Но иду!', 'Ещё пять минут, честно.', 'Я почти вышел. Почти.'], 'late.danych': ['Дядька, опаздываю. Скоро буду.', 'Ещё пять минут, дядька. Встретил знакомого.'],
  came: ['Я тут! Ну что, куда идём?', 'Всё, я на месте.', 'Привет! Рад видеть.'], 'came.danych': ['Шо, дядьки!', 'Шо ты, дядька? Я на месте.'],
  cameLate: ['Опоздал, знаю. Зато пришёл!', 'Простите, задержался.'], 'cameLate.danych': ['Опоздал, дядька. Бывает.', 'Шо, дядька, заждался?'],
  coffee: ['Ну что, на кофеёк?', 'Веди, где тут капучино.'], 'coffee.danych': ['Шо ты, дядька, кофейку?', 'Ну шо, дядька, кофейку?'], garden: ['Пошли в ботсадик, я за.', 'В ботсадик? Через дырку, как всегда?'], 'garden.danych': ['Шо, дядька, в ботсадик?', 'Пошли в ботсадик, покурим там красиво.'],
  iona: ['Пошли в ионку, посидим.', 'Ну что, в ионку?'], 'iona.danych': ['Шо, дядька, в ионку?', 'Пошли в ионку, дядька. Посидим, покурим.'],
  how: ['Нормально. Кофейку бы ещё.', 'Хорошо, что вытащил погулять.', 'Работы много, но сегодня гуляем.'], 'how.danych': ['Шо я, дядька? Нормально я.', 'Стою, дышу. Красота.', 'Дядька, живём!'], 'how.romanych': ['Да потихоньку.', 'Нормально. Сам как?', 'Хорошо. Давно так не выходили.'],
  atGarden: ['Хорошо тут.', 'Вот ради этого и стоило выйти.', 'Тихо как.'], 'atGarden.danych': ['Приятное место. Покурю.', 'Дядька, ну красота же.'], atShop: ['Мне капучино!', 'Возьмём и на улицу?'], 'atShop.danych': ['Шо, дядька, по кофейку?'],
  cup: ['О, спасибо! То что надо.', 'Вот теперь день начался.'], 'cup.danych': ['Вот это, дядька, кофеёк.', 'Дядька, спасибо!'],
  chat: ['Куда дальше?', 'Может, в ионку?', 'Пошли в ботсадик?', 'Хороший район всё-таки.', 'Надо чаще так собираться.', 'Я бы ещё кофейку.'], 'chat.danych': ['Шо, дядька, куда дальше?', 'Дядька, а пошли в ионку.', 'Дядька, а красиво тут у вас.', 'Ещё кофейку, не?'],
  found: ['Догнал!', 'Вы чего так быстро?'], 'found.danych': ['Дядька, ну ты и скачешь!'],
  bye: ['Ладно, я домой. Звони!', 'Всё, побежал. До завтра!'], 'bye.danych': ['Шо, дядьки, я погнал домой.'], 'bye.vlados': ['Всё, я пошёл. Кофейку завтра?'],
};
// Натушка: свои реплики там, где общие в мужском роде, и немного про Даныча
Object.assign(LINES, {
  'hello.natusha': ['Привет! Да?', 'Алё, привет!', 'О, приветик!'], 'soon.natusha': ['Собираюсь! Скоро буду.', 'Дай пять минут, соберусь.', 'Сейчас, только сумку найду.'], 'late.natusha': ['Чуть опаздываю, но уже иду!', 'Ещё пять минут, честно.', 'Я почти вышла. Почти.'],
  'came.natusha': ['Приветик! Ну что, куда идём?', 'Всё, я на месте!', 'Привет! Рада видеть.'], 'cameLate.natusha': ['Опоздала, знаю. Зато пришла!', 'Простите, задержалась.'], 'coffee.natusha': ['Ну что, на кофеёк?', 'Я за капучино. Веди!'],
  'how.natusha': ['Хорошо! Погода какая, а?', 'Отлично. Кофейку бы ещё.', 'Хорошо, что вытащили погулять.'], 'atGarden.natusha': ['Как тут красиво!', 'Давайте закат подождём?', 'Обожаю это место.'], 'found.natusha': ['Догнала!', 'Вы чего так быстро?'],
  'chat.natusha': ['Куда дальше?', 'Может, в ионку?', 'Смотри, какое небо!', 'Надо чаще так собираться.', 'Я бы ещё кофейку.'], 'bye.natusha': ['Ладно, я домой. Звони!', 'Всё, побежала. До завтра!'],
  'pairChat.natusha': ['Даныч, не кури столько!', 'Даныч, иди медленнее, ты длинный!', 'Даныч, сфоткай меня тут!'], 'pairChat.danych': ['Натушка, кофейку?', 'Натушка, глянь, какая красота.'], 'pairBye.natusha': ['Мы домой. Пока-пока!', 'И я побежала. Пока!'],
  // Ярик, иногда на своём чёрном «Форде»
  'hello.yarik': ['Да, слушаю!', 'Здорово! Чего там?', 'О, привет!'], 'how.yarik': ['Нормально всё. Сам как?', 'Да хорошо. Кофейку бы.', 'Отлично, гуляем.'], 'bye.yarik': ['Ладно, я домой. Набирай!', 'Всё, давай, до связи!'],
  car: ['Завожу «Форд», скоро буду.', 'Уже за рулём, жди.', 'Сейчас на «Форде» подскочу.'], carLate: ['Стою в пробке. Скоро буду.', 'Заехал на заправку, чуть опоздаю.'], carCame: ['Припарковался! Куда идём?', 'Приехал. Кофейку?', 'Всё, «Форд» поставил. Пошли!'], carBye: ['Всё, я поехал. До завтра!', 'Ладно, мне ехать. Набирай!'],
  both: ['Мы с Натушкой собираемся. Скоро будем.', 'Натушка тоже идёт. Ждите нас.', 'Шо, вдвоём прискачем! Натушка уже обувается.'], bothLate: ['Мы с Натушкой опаздываем. Скоро будем.', 'Натушка сумку ищет. Ещё пять минут.'], bothCame: ['Шо, а вот и мы!', 'Мы на месте. Я и Натушка.'],
});
export default function mates(ctx) {
  const p = ctx.player, F = ctx.friend, { THREE, camera, state } = ctx; if (!p || !F?.guest || ctx.query.has('cam')) return;
  const { hypot, atan2, sin, cos, abs, min, max, PI, random } = Math, rr = (a, b) => a + random() * (b - a), wrap = a => atan2(sin(a), cos(a)), cl = v => min(1, max(0, v)), ru = h => ctx.heroes[h].ru, list = new Map(), bag = {}, v = new THREE.Vector3();
  // Натушке Даныч «дядька» не говорит
  const ok = (k, h) => h === 'danych' && state.hero === 'natusha' ? LINES[k].filter(s => !/дядьк/i.test(s)) : LINES[k];
  const line = (k, h) => { const own = k + '.' + h, key = LINES[own] && ok(own, h).length ? own : k; let b = bag[key]; if (b) b = bag[key] = b.filter(s => ok(key, h).includes(s)); if (!b?.length) b = bag[key] = [...ok(key, h)].sort(() => random() - .5); return b.pop(); };
  const M = ctx.mates = { list, line, call, order, drop, get: h => list.get(h), can, marks: () => [...list.values()].filter(m => m.on && m.vis).map(m => ({ x: m.x, z: m.z, icon: 'dot', color: COLOR[m.h], text: m.h === 'danych' ? 'Dn' : ctx.heroes[m.h].name[0], far: true, name: ctx.heroes[m.h].name })) };
  // кого ведём здесь: не себя, не живого игрока и не друга из friend.js
  function can(h) { if (!HERO.includes(h) || h === state.hero) return false; if (ctx.room?.on) return !ctx.room.taken().includes(h); return h !== (state.hero === 'denis' ? 'vlados' : 'denis'); }

  // ---------- звонок: что ответит и когда придёт ----------
  function call(h) { const m = list.get(h); if (ctx.room?.others?.get(h)?.npc) return 'away'; if (!m) return 'hello'; return !m.on ? 'going' : m.bye ? 'hello' : hypot(m.x - p.x, m.z - p.z) < 25 ? 'near' : 'going'; }
  function order(h, wish) { if (!can(h)) return null; if (!LINES[wish]) wish = null; /* «просто приходи» */ const old = list.get(h); if (old?.on) { old.bye = 0; old.wish = wish; old.till = rr(420, 640); return line('now', h); }
    const r = random(), late = r > .7, now = r < .35, m = old ?? { h, on: false, vis: false, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, talk: 0, ci: -1, still: 0, far: 0, hush: 0, gear: 0 }; Object.assign(m, { wish, late: false, eta: now ? rr(12, 25) : late ? rr(110, 170) : rr(40, 75), warn: late ? rr(45, 60) : 0, t: 0, till: rr(420, 640), said: {}, next: rr(50, 90) }); list.set(h, m);
    if (h === 'danych' && !old && can('natusha') && !list.has('natusha') && !ctx.room?.others?.get('natusha')?.npc && random() < .5) { list.set('natusha', { ...m, h: 'natusha', pair: true, warn: 0, eta: m.eta + 1.5, said: {}, next: rr(35, 60) }); m.pair = true; return line('both', h); }
    m.car = h === 'yarik' && random() < .6 && !!ctx.ford && F.zone(p.x, p.y, p.z) === 2 && ctx.ford.can(p); if (m.car) return line('car', h);
    return line(now ? 'now' : 'soon', h); }
  const duo = m => m.pair ? list.get(m.h === 'danych' ? 'natusha' : 'danych') : null; // Даныч и Натушка пришли вдвоём
  function drop(h) { const m = list.get(h); if (!m) return; if (h === 'yarik') m.away ? 0 : ctx.ford?.hide(); if (m.it) { const i = ctx.interactables.indexOf(m.it); if (i >= 0) ctx.interactables.splice(i, 1); } m.fig?.dispose(); list.delete(h); ctx.room?.npcOff?.(h); }
  const clearAll = () => { for (const h of [...list.keys()]) drop(h); crumbs.length = 0; };
  ctx.on('restart', clearAll); ctx.on('room', clearAll); ctx.on('hero', () => { for (const h of [...list.keys()]) if (!can(h)) drop(h); });

  // ---------- реплики ----------
  const quiet = () => !ctx.talk?.open && !(F.conv >= 0) && !F.talking && !p.paused;
  function tell(m, k, force) { if (!force && !quiet()) return false; const x = line(k, m.h); m.talk = min(4, .5 + x.length * .055); m.next = rr(60, 110); if (ctx.room?.on) { ctx.talk?.chat?.(ru(m.h), x); ctx.room.npcSay?.(m.h, x); } else ctx.talk?.say?.({ who: ru(m.h), text: x, time: 2 + x.length * .05 }); return true; }
  const once = (m, k) => { if (m.said[k] || !tell(m, k)) return; m.said[k] = 1; };
  async function chat(m) { if (m.bye) return; m.face = 6; m.talk = 1.5; const k = await ctx.talk.say({ who: ru(m.h), text: line('hello', m.h), options: ['Как ты?', 'На кофеёк?', 'Пошли в ботсадик', 'Пошли в ионку', 'Ладно, давай, пока!'].filter((s, i) => i !== (F.inGarden(m) ? 2 : 3)) }); if (!list.has(m.h)) return; if (k === 0) tell(m, 'how', 1); else if (k === 1) { m.wish = 'coffee'; tell(m, 'now', 1); } else if (k === 2) { const w = F.inGarden(m) ? 'iona' : 'garden'; m.wish = w; tell(m, w, 1); } else if (k === 3) leave(m); }
  function leave(m) { const o = duo(m); m.bye = 1; m.byeT = 0; m.goal = null; const D = m.driving && ctx.ford.state === 'park' && F.zone(m.x, m.y, m.z) === 2 ? ctx.ford.door() : null; m.toCar = D && hypot(D.x - m.x, D.z - m.z) < 45; if (m.toCar) { m.goal = D; m.byeP = F.path(m.x, m.y, m.z, D.x, D.z) ?? null; } tell(m, o?.bye && m.h === 'natusha' ? 'pairBye' : m.toCar ? 'carBye' : 'bye', 1); if (o?.on && !o.bye) o.till = 2.5; }

  // ---------- следы игрока и проходимость ----------
  const crumbs = []; let seq = 0, lx, ly, lz;
  function trace() { if (lx !== undefined && hypot(p.x - lx, p.z - lz, p.y - ly) > 7) crumbs.length = 0; lx = p.x; ly = p.y; lz = p.z; if (p.ride) return; const c = crumbs.at(-1); if (!c || hypot(c.x - p.x, c.z - p.z, (c.y - p.y) * 2) > .4) { crumbs.push({ i: seq++, x: p.x, y: p.y, z: p.z }); if (crumbs.length > 260) crumbs.shift(); } }
  const clear = (a, b, r = .24) => abs(a.y - b.y) < 1.2 && F.clearLine(a.x, a.z, b.x, b.z, a.y, r);
  const seenAt = (x, y, z) => { v.set(x, y + 1, z).applyMatrix4(camera.matrixWorldInverse); return v.z < 0 && abs(v.x) < -v.z * 1.5 && hypot(v.x, v.z) < 45; };
  // где появиться: на улице в стороне, откуда есть прямой путь; в квартире в прихожей; на лестнице и в машине ждём
  function place(m) { const z = F.zone(p.x, p.y, p.z); if (p.ride || ctx.alarm?.inside || z === 1 || p.paused && !p.pauses.has('talk')) return false; let q = null;
    if (z === 0) { q = { x: 2.0, y: ctx.PLAN.YF, z: 5.95 }; if (hypot(p.x - q.x, p.z - q.z) < 1) return false; ctx.sound?.play?.('latch', { pos: [q.x, q.y + 1, q.z], gain: .3 }); }
    else { for (const r of [19, 15, 11, 8]) { for (const a of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const x = p.x + sin(p.yaw + a) * r, w = p.z + cos(p.yaw + a) * r, y = F.floor(x, w, p.y + .3), o = { x, y, z: w }; if (abs(y - p.y) > 2 || F.zone(x, y, w) !== 2 || F.inGarden(o) !== F.inGarden(p) || !clear(o, p)) continue; q = o; break; } if (q) break; }
      if (!q) q = crumbs.findLast(c => hypot(c.x - p.x, c.z - p.z) > 6 && F.zone(c.x, c.y, c.z) === 2 && !seenAt(c.x, c.y, c.z)); if (!q) return false; }
    Object.assign(m, { x: q.x, y: q.y, z: q.z, yaw: atan2(-(p.x - q.x), -(p.z - q.z)), vx: 0, vz: 0, ci: -1, path: null, far: 0, stuck: 0 }); return true; }
  // на машине: сначала приезжает «Форд», потом Ярик выходит у водительской двери
  function drive(m) { if (m.driving) return ctx.ford.on ? true : (m.driving = m.car = false); if (F.zone(p.x, p.y, p.z) !== 2 || !ctx.ford.arrive(p, () => { if (list.get(m.h) !== m || m.on) return; const d = ctx.ford.door(); m.at = { x: d.x, y: F.floor(d.x, d.z, ctx.ford.y + .3), z: d.z }; if (!appear(m)) { m.driving = m.car = false; ctx.ford.leave(); } })) return m.car = false; m.driving = true; return true; }
  function appear(m) { if (m.at) { Object.assign(m, m.at, { yaw: PI, vx: 0, vz: 0, ci: -1, path: null, far: 0, stuck: 0, at: null }); } else if (!place(m)) return false; m.fig ??= F.guest(m.h); m.on = m.vis = true; m.gear = m.h === 'danych' ? (state.hour > 8 && state.hour < 19 ? 1 : 0) | (random() < .35 ? 4 : 0) : 0; m.greet = m.late ? 'cameLate' : m.driving ? 'carCame' : m.pair && m.h === 'danych' ? 'bothCame' : 'came'; m.it = { pos: new THREE.Vector3(), r: 2.1, off: true, label: () => `Talk to ${ctx.heroes[m.h].name}`, act: () => chat(m) }; ctx.interactables.push(m.it); return true; }

  // ---------- ходьба ----------
  function target(m, k) { if (m.seat) { const g = m.seatP[0]; return g ? { x: g[0], z: g[1], via: 1 } : { x: m.gate.x, z: m.gate.z, via: 1 }; } const d = hypot(p.x - m.x, p.z - m.z); if (m.bye) return m.goal; if (abs(p.y - m.y) < 1 && d < 40 && clear(m, p)) { m.ci = -1; m.path = null; return p; }
    if (m.path?.length) { while (m.path.length && hypot(m.path[0][0] - m.x, m.path[0][1] - m.z) < .35) m.path.shift(); if (m.path.length) return { x: m.path[0][0], z: m.path[0][1], via: 1 }; }
    if (m.ci < 0) { let best = null, bd = 9; for (const c of crumbs) { const e = hypot(c.x - m.x, c.z - m.z); if (abs(c.y - m.y) < 1 && e < bd && (e < .8 || clear(m, c))) { best = c; bd = e < 2 ? 2.01 : e; } } if (best) m.ci = best.i; }
    if (m.ci >= 0) { let c = crumbs.find(q => q.i >= m.ci); while (c && hypot(c.x - m.x, c.z - m.z) < .4) { m.ci = c.i + 1; const n = crumbs.find(q => q.i >= m.ci); if (!n) return null; c = n; } if (c) return { x: c.x, z: c.z, via: 1, crumb: c }; m.ci = -1; }
    if ((m.pt = (m.pt ?? 0) - k) <= 0) { m.pt = 1.5; if (F.zone(m.x, m.y, m.z) === F.zone(p.x, p.y, p.z) && F.zone(p.x, p.y, p.z) !== 1 && d < 60) m.path = F.path(m.x, m.y, m.z, p.x, p.z) ?? null; } return null; }
  function walk(m, dt, idx) { if ((m.tt = (m.tt ?? 0) - dt) <= 0 || !m.goto || m.goto.via && hypot(m.goto.x - m.x, m.goto.z - m.z) < .4) { m.tt = .25; m.goto = target(m, .25); } const g = m.goto, d = hypot(p.x - m.x, p.z - m.z), keep = 1.55 + idx * .5; let sp = 0;
    if (g) { const e = hypot(g.x - m.x, g.z - m.z), dir = !g.via && !m.bye; if (dir) { m.go = m.go ? e > keep : e > keep + .9; sp = m.go ? (e > 9 ? 4.2 : e > 4.5 ? 3 : max(1.2, min(2.6, (p.speed ?? 0) + .2))) : 0; } else sp = e < .15 && m.bye ? 0 : m.bye ? 1.5 : m.seat ? 1.3 : d < keep && abs(p.y - m.y) < 1 ? 0 : d > 9 ? 4.2 : d > 4 ? 3 : 1.6;
      if (sp) { let ax = (g.x - m.x) / (e || 1) * sp, az = (g.z - m.z) / (e || 1) * sp; for (const o of others(m)) { const q = hypot(m.x - o.x, m.z - o.z); if (q < .75 && q > .01 && abs(o.y - m.y) < 1) { ax += (m.x - o.x) / q * (0.75 - q) * 3; az += (m.z - o.z) / q * (.75 - q) * 3; } } const k = min(1, dt * 7); m.vx += (ax - m.vx) * k; m.vz += (az - m.vz) * k; } }
    if (!sp) { let ax = 0, az = 0; for (const o of others(m)) { const q = hypot(m.x - o.x, m.z - o.z), R = o === p ? 1.05 : .8; if (q < R && abs(o.y - m.y) < 1) { ax += q > .01 ? (m.x - o.x) / q : sin(m.yaw); az += q > .01 ? (m.z - o.z) / q : cos(m.yaw); } } const l = hypot(ax, az), k = min(1, dt * 9); if (l > .01) { ax *= .8 / l; az *= .8 / l; if (!clear(m, { x: m.x + ax * .35, y: m.y, z: m.z + az * .35 }, .2)) [ax, az] = clear(m, { x: m.x - az * .35, y: m.y, z: m.z + ax * .35 }, .2) ? [-az, ax] : [0, 0]; } m.vx += (ax - m.vx) * k; m.vz += (az - m.vz) * k; } // тесно: отступает
    const x0 = m.x, z0 = m.z; m.x += m.vx * dt; m.z += m.vz * dt; const y = F.floor(m.x, m.z, m.y); m.y += (y - m.y) * min(1, dt * 14); const v2 = hypot(m.vx, m.vz); m.speed = v2;
    const want = sp && v2 > .35 ? atan2(-m.vx, -m.vz) : d < 7 ? atan2(-(p.x - m.x), -(p.z - m.z)) : m.yaw; const turn = wrap(want - m.yaw); if (v2 > .35 || abs(turn) > .6 || m.turning) { m.turning = abs(turn) > .08; m.yaw += turn * min(1, dt * (v2 > .35 ? 8 : 4)); }
    m.still = v2 < .2 ? m.still + dt : 0; if (sp && hypot(m.x - x0, m.z - z0) < sp * dt * .25 || !g && d > 3.5) m.stuck = (m.stuck ?? 0) + dt; else m.stuck = max(0, (m.stuck ?? 0) - dt * 2);
    if (F.zone(m.x, m.y, m.z) !== 2) for (const k in ctx.doors ?? {}) { const D = ctx.doors[k]; if (k === 'dBalcony' || D.to || !D.box) continue; const b = D.box, dx = max(b.x0 - m.x, 0, m.x - b.x1), dz = max(b.z0 - m.z, 0, m.z - b.z1); if (v2 > .3 && hypot(dx, dz) < .7 && abs((b.y0 ?? m.y) - m.y) < 2) { D.to = 1; D.box.off = D.wait = true; } } }
  const others = m => [p, ...(!F.gone ? [F.pos] : []), ...[...list.values()].filter(o => o !== m && o.on)];
  const hole = m => { const h = ctx.botsad?.HOLE; return h && hypot(h.x - m.x, h.z - m.z) < 1.1; };

  const eye = new THREE.Vector3(); let sip = 0;
  ctx.on('shop', e => { if (e?.type !== 'ready') return; for (const m of list.values()) if (m.on && !m.cup && hypot(m.x - p.x, m.z - p.z) < 14) { m.cupIn = rr(3, 7); } });
  ctx.updaters.push(dt => { if (!list.size && !crumbs.length && !p.active || !p.active || dt <= 0) return; trace(); let idx = 0; sip += dt;
    for (const m of [...list.values()]) { if (!m.on) { m.t += dt; if (m.warn && m.t > m.warn) { m.warn = 0; m.late = true; ctx.phone?.sms?.(m.h, line(m.pair && m.h === 'danych' ? 'bothLate' : m.car ? 'carLate' : 'late', m.h)); } if (m.t < m.eta) continue; if (ctx.room?.others?.get(m.h)?.npc) { drop(m.h); continue; } m.eta = m.t + 1; if (m.car && drive(m)) continue; if (!appear(m)) { if (!m.wait && m.t > 30 && F.zone(p.x, p.y, p.z) !== 0) m.wait = 1; continue; } }
      const d = hypot(m.x - p.x, m.z - p.z), away = p.ride || ctx.alarm?.inside; m.talk -= dt; m.far = !m.bye && (d > 45 || m.stuck > 5) ? m.far + dt : 0;
      if (ctx.alarm?.inside) m.vis = false; else if (!m.vis && !away && !m.bye && place(m)) m.vis = true; else if (m.vis && p.ride && d > 60) m.vis = false; else if (m.vis && !away && m.far > 1.5 && (d > 45 || !seenAt(m.x, m.y, m.z) || m.stuck > 9) && place(m)) { m.far = 0; if (!m.greet) tell(m, 'found'); }
      if (m.bye) { m.byeT += dt; if (!m.goal) { const z = F.zone(m.x, m.y, m.z); let q = z === 0 ? { x: 2.0, z: 5.95 } : null; if (!q) for (const r of [24, 16, 10]) { for (let i = 0; i < 9 && !q; i++) { const a = p.yaw + (i % 2 ? 1 : -1) * i * .35, o = { x: m.x + sin(a) * r, z: m.z + cos(a) * r }; o.y = F.floor(o.x, o.z, m.y + .3); if (abs(o.y - m.y) < 2 && F.zone(o.x, o.y, o.z) === 2 && clear(m, o)) q = o; } if (q) break; } if (z === 0) { const w = F.path(m.x, m.y, m.z, q.x, q.z); if (w?.length) { m.byeP = w; } } m.goal = q ?? { x: m.x, z: m.z }; }
        if (m.byeP?.length) { m.goal = { x: m.byeP[0][0], z: m.byeP[0][1] }; if (hypot(m.goal.x - m.x, m.goal.z - m.z) < .3) { m.byeP.shift(); m.tt = 0; if (!m.byeP.length && m.toCar) m.goal = ctx.ford.door(); } }
        if (m.driving && !m.toCar && m.byeT > 6) { m.driving = false; ctx.ford.leave(); m.away = true; } if (m.toCar && (!m.byeP?.length && hypot(m.goal.x - m.x, m.goal.z - m.z) < .6 || m.byeT > 45)) { m.away = true; ctx.ford.leave(); drop(m.h); continue; } const there = !m.byeP?.length && hypot(m.goal.x - m.x, m.goal.z - m.z) < .4; if (m.byeT > 4 && (there && (F.zone(m.x, m.y, m.z) === 0 || !seenAt(m.x, m.y, m.z)) || d > 12 && !seenAt(m.x, m.y, m.z) || m.byeT > 40) && !m.toCar) { drop(m.h); continue; } }
      { // игрок сел: друг рядом тоже ищет, куда сесть
        const S = ctx.sit, up = !p.sit || !p.sit.to || m.bye || !m.vis || away; if (S && !up && !m.seat && !m.noSeat && !m.greet && d < 6 && m.still > .6) { const s = S.free(m); if (s) { m.seat = s; m.seatT = 0; const g = [.62, .8, .5].map(k => ({ ...S.front(s, k), y: s.y })).find(g => p.free(g.x, g.z, s.y)) ?? S.front(s, .62); m.gate = g; m.seatP = clear(m, { ...g, y: m.y }) ? [] : F.path(m.x, m.y, m.z, g.x, g.z) ?? []; m.tt = 0; } else m.noSeat = true; }
        if (!p.sit) m.noSeat = false; if (m.seat && !m.sit) { m.seatT += dt; if (up || m.seatT > 14) { m.seat = null; m.noSeat = !up; m.tt = 0; } else { while (m.seatP.length && hypot(m.seatP[0][0] - m.x, m.seatP[0][1] - m.z) < .3) { m.seatP.shift(); m.tt = 0; } if (!m.seatP.length && hypot(m.gate.x - m.x, m.gate.z - m.z) < .28) { const s = m.seat; m.sit = { h: s.h, fz: s.fz, fy: s.fy, yaw: s.yaw, k: 0 }; m.gate = { x: m.x, z: m.z }; m.vx = m.vz = 0; } } }
        if (m.sit) { const s = m.seat; m.sit.k = cl(m.sit.k + (up ? -dt / .8 : dt / .9)); const e = m.sit.k * m.sit.k * (3 - 2 * m.sit.k); m.x = m.gate.x + (s.x - m.gate.x) * e; m.z = m.gate.z + (s.z - m.gate.z) * e; m.y = s.y; m.yaw += wrap(s.yaw + PI - m.yaw) * min(1, dt * 6); m.speed = 0; m.still += dt; if (up && (m.sit.k <= 0 || !m.vis)) { m.sit = m.seat = null; m.tt = 0; } } }
      if (m.vis && !m.sit && !(p.ride && d < 8)) walk(m, min(dt, .05), idx++); m.it.pos.set(m.x, m.y + 1.3, m.z); m.it.off = !m.vis || !!m.bye || !!p.ride; if (m.vis && !m.bye && !p.ride) {
        if (m.greet && d < 4) { if (tell(m, m.greet)) { m.greet = null; m.next = m.wish ? 7 : 40; } } else if (!m.greet && (m.next -= dt) < 0 && d < 6) { if (m.wish && !m.said[m.wish]) once(m, m.wish); else tell(m, duo(m)?.on && random() < .35 ? 'pairChat' : 'chat'); if (m.next < 0) m.next = 5; }
        if (!m.greet && d < 8) { if (F.inGarden(m)) once(m, 'atGarden'); else if (ctx.shopShell && m.x > ctx.shopShell.x0 && m.x < ctx.shopShell.x1 && m.z > ctx.shopShell.z0 && m.z < ctx.shopShell.z1) once(m, 'atShop'); } if (m.cupIn && (m.cupIn -= dt) <= 0) { m.cupIn = 0; m.cup = 200; tell(m, 'cup'); } if (m.cup) m.cup = max(0, m.cup - dt); if ((m.till -= dt) < 0 && d < 8 && quiet()) leave(m); }
      if (m.h === 'danych') { const s = F.zone(m.x, m.y, m.z) === 2 && !m.cup && !(ctx.shopShell && m.z > ctx.shopShell.z0 && m.z < ctx.shopShell.z1 && m.x > ctx.shopShell.x0 && m.x < ctx.shopShell.x1); m.smoke = !s ? 0 : m.still > 7 ? 70 : max(0, (m.smoke ?? 0) - dt); m.gear = m.gear & 5 | (m.smoke > 0 ? 2 : 0); }
      const q = m.cup ? (sip % 17) : 0; m.crouch = (m.crouch ?? 0) + ((hole(m) ? 1 : 0) - (m.crouch ?? 0)) * min(1, dt * 8);
      m.fig.update(dt, { visible: m.vis, x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: 0, crouch: m.crouch, grounded: true, sit: m.sit, gear: m.gear, talk: m.talk > 0, cup: m.cup ? (q < .9 ? q / .9 : q < 1.7 ? 1 : max(0, 1 - (q - 1.7) / .9)) : undefined, look: d < 5 && m.speed < .5 ? eye.copy(camera.position) : null }); } });
}
