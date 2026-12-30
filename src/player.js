// Персонаж от первого лица: ходьба, столкновения, высота, взаимодействие, выключатели.
// Интерфейс (ui.js) общается с ним через ctx.player.
const BODY_R = 0.22, R = BODY_R;           // радиус
const HEIGHT = { denis: 1.65, vlados: 1.75, romanych: 1.7, danych: 1.9, natusha: 1.6, yarik: 1.73, tamara: 1.7, natasha: 1.75 }, BROW = 0.07; // рост героев, пока friend.js не дал ctx.heroes[герой] = { height, eye }; глаза ниже макушки на BROW
const LOW = 0.12;                          // порожек ниже этого не мешает
const STEP_UP = 0.5, STEP_DOWN = 0.35;     // подъём по договору; вниз «прилипаем» к ступеням
const WALK = 2.0, RUN = 4.3, G = 9.8, MAX_MOVE = 0.08;
const JUMP = 3.45, AIR_STEP = 0.14;         // прыжок около 0.6 м; в воздухе ступня «подтягивается» не больше чем на столько

export default function (ctx) {
  const { THREE, PLAN, camera, renderer } = ctx, { YF } = PLAN;
  addSwitches(ctx);
  { const h = ctx.query.get('hero') ?? ctx.state.hero; ctx.state.hero = HEIGHT[h] ? h : 'denis'; } // за кого играем; выбор меняет ui.js
  ctx.playerReady = true; ctx.groundAt ??= ctx.groundY; ctx.groundY ??= ctx.groundAt; // соседи зовут высоту земли двумя именами
  if (ctx.query.has('cam')) return;        // фиксированный ракурс: камера и ввод не наши

  const home = PLAN.ROOMS.find(r => r.id === 'common');
  const HOME = { x: 5.7, z: 4.4 }, START = PLAN.START; // начало пути: угол дома со стороны улицы
  const land0 = (x, z) => ctx.groundAt?.(x, z) ?? 0; // высота земли, склон из house.js
  let BODY, EYE;                           // рост и глаза нынешнего героя: столкновения, потолок и камера берут их отсюда
  const tall = (h, e) => { const q = ctx.heroes?.[ctx.state.hero]; BODY = h ?? q?.height ?? HEIGHT[ctx.state.hero]; EYE = e ?? (h ? h - BROW : q?.eye ?? BODY - BROW); };
  tall(); ctx.on('hero', () => tall());
  const el = renderer.domElement;
  const p = ctx.player = {
    x: HOME.x, y: YF, z: HOME.z, yaw: 0, pitch: -0.04, vy: 0, grounded: true, speed: 0,
    active: false, paused: false,          // active: вошли в квартиру; paused: открыта панель
    bob: true, sens: 1, spin: 1, turn: true,       // turn: камера крутится, пока палец отведён и держит
    touch: false, target: null,
    third: false,                         // V: вид со спины; нужна фигура ctx.heroFigure = { root, update(dt, { speed, grounded, crouch }) }
    crouch: 0,                            // 0..1: глаза плавно опускаются с 1.68 до 0.85 м (лаз в заборе); столкновения те же
    stick: { id: null, x0: 0, y0: 0, x: 0, y: 0, run: 0 }, // x, y: до 1; run: 0..1, палец за кольцом
    // За рулём (drive.js): { step(dt, { x, y, brake }), act(), view(), leave(), target, figure }; null: идём пешком.
    // step ставит p.x, y, z и камеру; act: E; view: V; leave: выйти немедленно; figure: фигуру героя показывает сам.
    sit: null, get free() { return free; },   // sit: сидит (sit.js) { yaw, h, k, fz, fy, up() }
    ride: null, brake: false,             // brake: держат кнопку на экране
    respawn, warp: put, act, leave, lock, pause, resume, jump, move: script, tall, get height() { return BODY; }, tap: null, locked: () => document.pointerLockElement === el,
  };

  // ---------- столкновения ----------
  let near = [];
  const gather = () => {
    near = [];
    for (const c of ctx.colliders) if (!c.off && c.x1 > p.x - 2 && c.x0 < p.x + 2 && c.z1 > p.z - 2 && c.z0 < p.z + 2) near.push(c);
  };
  // Сходим с мебели: её коробка ещё под нами, поэтому радиус тела для неё растёт плавно, а не выталкивает рывком
  const shed = new Map();
  const gap = (c, x, z) => Math.hypot(x - Math.max(c.x0, Math.min(x, c.x1)), z - Math.max(c.z0, Math.min(z, c.z1)));
  function shedding(dt) {
    for (const c of shed.keys()) if (!near.includes(c)) shed.delete(c);
    for (const c of near) {
      const d = gap(c, p.x, p.z);
      if (c.y1 <= p.y + LOW && c.y1 > p.y - 1) { if (d < R) shed.set(c, d); else shed.delete(c); }
      else if (shed.has(c)) {
        const was = shed.get(c); shed.set(c, Math.min(R, was + dt));
        if (resolve(p.x, p.z, p.y)[2] > 0.004) shed.set(c, was); // узкая щель у стены: стоим боком, не застреваем
        else if (was + dt >= R && d >= R) shed.delete(c);
      }
    }
  }
  const hits = (c, y) => !c.off && c.y1 > y + LOW && c.y0 < y + BODY;
  // самое глубокое пересечение круга с коробками: [глубина, nx, nz]
  function deepest(x, z, y, list) {
    let best = 0, nx = 0, nz = 0;
    for (const c of list) {
      if (!hits(c, y)) continue;
      const R = shed.get(c) ?? BODY_R;
      const qx = Math.max(c.x0, Math.min(x, c.x1)), qz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - qx, dz = z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        if (R - d > best) { best = R - d; nx = dx / d; nz = dz / d; }
      } else {                             // центр внутри: выходим через ближайшую грань
        const e = [[x - c.x0, -1, 0], [c.x1 - x, 1, 0], [z - c.z0, 0, -1], [c.z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        if (e[0] + R > best) { best = e[0] + R; nx = e[1]; nz = e[2]; }
      }
    }
    return [best, nx, nz];
  }
  function resolve(x, z, y) {
    let d = 0, nx, nz;
    for (let i = 0; i < 8; i++) {
      [d, nx, nz] = deepest(x, z, y, near);
      if (d < 1e-4) return [x, z, 0];
      x += nx * (d + 1e-5); z += nz * (d + 1e-5);
    }
    return [x, z, deepest(x, z, y, near)[0]];
  }
  function move(dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_MOVE)); dx /= n; dz /= n;
    for (let i = 0; i < n; i++) {
      // сначала обе оси сразу, в тесном углу пробуем их по отдельности
      for (const [sx, sz] of [[dx, dz], [dx, 0], [0, dz]]) {
        const [x, z, left] = resolve(p.x + sx, p.z + sz, p.y);
        if (ctx.artistsMotion && !ctx.artistsMotion.allow(p,x,z)) continue;
        if (left < 0.004 && Math.hypot(x - p.x, z - p.z) < MAX_MOVE * 2.5) { p.x = x; p.z = z; break; }
      }
      fall(0);
    }
  }

  // ---------- высота ----------
  let under = null;                        // поверхность, найденная последним scan
  function scan(x, z, top, pad, soft) {
    let h = -Infinity; under = null;
    for (const s of ctx.surfaces) {
      if (s.off || x < s.x0 - pad || x > s.x1 + pad || z < s.z0 - pad || z > s.z1 + pad) continue;
      const y = s.y ?? s.ya + (s.yb - s.ya) * Math.max(0, Math.min(1, (z - s.z0) / (s.z1 - s.z0)));
      if (y <= (s.bouncy ? soft : top) && y > h) { h = y; under = s; } // на кровать шагом не зайти, только прыжком
    }
    return h;
  }
  function ground(x, z, y) {
    const stair = ctx.artistsMotion?.height(x,z,y);
    if (stair != null) { under = null; return stair; }
    const soft = y + AIR_STEP;
    let h = Math.max(land0(x, z), scan(x, z, p.grounded ? y + STEP_UP : soft, 0, soft));
    // щель между соседними плоскостями не должна быть пропастью
    if (h < y - 0.05) { const was = under; h = Math.max(h, scan(x, z, y + 0.1, 0.14, soft)); under ??= was; }
    // верх любой коробки тоже держит: на стол, лавку или машину можно встать и без отдельной поверхности
    for (const c of near) if (!c.off && c.y1 <= y + LOW && c.y1 > h + LOW && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) { h = c.y1; under = null; }
    return h;
  }
  // потолок над головой: скошенный в квартире, крыша балкона как в shell.js
  const B = PLAN.BALCONY, inFlat = (x, z) => x > 1.10 && x < 10.18 && z > 0 && z < 12.62;
  const roof = (x, z) => p.y < YF - 1 ? Infinity : inFlat(x, z) ? YF + PLAN.ceilH(z)
    : x > B.x0 && x < B.x1 && z > B.z0 && z <= 0 ? YF + 2.44 + 0.36 * z / 1.05 : Infinity;
  function headroom() {                    // выше этой отметки ступни не поднять
    let top = roof(p.x, p.z) - BODY - 0.03;
    const home = ctx.artistsMotion;
    if (home?.inside(p)) {
      const q = home.local(p);
      top = home.height(p.x,p.z,p.y) + home.ceiling(q) - BODY;
    }
    for (const c of near) if (!c.off && c.y0 >= p.y + BODY - 0.12 && gap(c, p.x, p.z) < R) top = Math.min(top, c.y0 - BODY - 0.01);
    return top;
  }
  let dip = 0, dipV = 0, soft = 0, hop = false, since = 0; // просадка камеры и её скорость, мягкость, отскок, время без опоры
  function land(h) {
    const v = p.grounded ? 0 : -p.vy, b = +(under?.bouncy ?? 0);
    p.y = h; p.vy = 0; p.grounded = true; hop = false; since = 0;
    if (v < 0.6) return;
    soft = b ? 1 : 0; dipV -= Math.min(v, 6) * (b ? 0.45 : 0.22);
    if (b && v > 1.3) { p.vy = Math.min(v * 0.36 * b, 2.2); p.grounded = false; hop = true; } // пружинка
  }
  function fall(dt) {
    const h = ground(p.x, p.z, p.y);
    if (p.vy <= 0 && (h >= p.y || (p.grounded && p.y - h <= STEP_DOWN))) { land(h); return; }
    if (h > p.y) p.y = h;
    p.grounded = false;
    if (!dt) return;
    const v = p.vy; p.vy = Math.max(v - G * dt, -30); since += dt;
    p.y += (v + p.vy) / 2 * dt;
    if (p.vy > 0) { const top = Math.max(h, headroom()); if (p.y > top) { p.y = top; p.vy = 0; } }
    if (p.vy <= 0 && p.y <= h) land(h);
  }
  let wish = 0;                            // пробел нажат чуть раньше приземления: прыгнем, как только коснёмся
  function jump() { if (p.active && !p.paused && !p.ride) wish = 0.14; }
  function tryJump(dt) {
    if (ctx.artistsMotion?.lift.rider) { wish = 0; return; }
    if (wish <= 0) return;
    wish -= dt;
    if (p.sit) { p.sit.up?.(); return; }
    if (scripted) { if (scripted.held) scripted = null; return; } // пробел отпускает турник
    if (!(p.grounded || hop || (since < 0.1 && p.vy <= 0))) return;
    p.vy = JUMP * (under?.bouncy ? 1.1 : 1); p.grounded = false; hop = false; since = 1; wish = 0;
  }

  // Движение по сценарию (турник): ctx.player.move({ y, x, z, duration, hold }) -> Promise<true | false, если прервали>.
  // y: мировая высота ступней. hold: остаться висеть до следующего move, пробела или move(null). Ходьба на это время выключена.
  let scripted = null;
  function script(o) {
    if (p.sit && !o?.sit) { p.sit = null; p.crouch = 0; }
    scripted?.done(false); scripted = null;
    if (!o) return Promise.resolve(false);
    return new Promise(done => { scripted = { from: [p.x, p.y, p.z], to: [o.x ?? p.x, o.y ?? p.y, o.z ?? p.z], t: 0, dur: Math.max(o.duration ?? 0.6, 0.001), hold: !!o.hold, held: false, done }; });
  }
  function play(dt) {
    const a = scripted; if (a.held) return;
    a.t = Math.min(1, a.t + dt / a.dur); const k = a.t * a.t * (3 - 2 * a.t);
    [p.x, p.y, p.z] = a.from.map((v, i) => v + (a.to[i] - v) * k);
    p.vy = 0; p.grounded = false; since = 1; hop = false;
    if (a.t === 1) { if (a.hold) a.held = true; else scripted = null; a.done(true); }
  }

  // ---------- старт, квартира, спасение ----------
  const free = (x, z, y) => deepest(x, z, y, ctx.colliders)[0] < 1e-3;
  function findFree(cx, cz, y, max, ok) {
    for (let r = 0; r <= max; r += 0.1) {
      const n = r ? Math.ceil(r * 40) : 1;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
        if (ok(x, z) && free(x, z, y)) return { x, z };
      }
    }
    return null;
  }
  function put(x, y, z, yaw = p.yaw, pitch = p.pitch) {
    Object.assign(p, { x, y, z, yaw, pitch, vy: 0, grounded: true, crouch: 0 });
    shed.clear(); script(null); dip = dipV = wish = 0; hop = false;
    vx = vz = phase = sway = stuck = p.speed = 0; eyeY = y;
  }
  // respawn('start'): угол дома на улице; respawn('flat'): общая комната; без слова: последнее надёжное место
  const trail = [];                        // где недавно твёрдо стояли, не чаще чем через метр
  // выйти из машины немедленно: перед спасением, началом пути и сменой героя
  let leaving = false;
  function leave() {
    if (!p.ride || leaving) return; leaving = true;
    try { p.ride.leave?.(); } catch (e) { console.warn('[player] ride.leave', e); }
    p.ride = null; leaving = false;
  }
  function respawn(where) {
    leave();
    if (where === 'flat') {
      const s = findFree(HOME.x, HOME.z, YF, 2.6, (x, z) => x > home.x0 + R && x < home.x1 - R && z > home.z0 + R && z < home.z1 - R) || HOME;
      trail.length = 0; put(s.x, YF, s.z, 0, -0.04); return;
    }
    if (where !== 'start') while (trail.length) { const t = trail.pop(); if (free(t.x, t.z, t.y)) { put(t.x, t.y, t.z); return; } }
    const w = ctx.room?.slot ?? 0, sx = START.x + w * .7, sz = START.z + w * .7; // в комнате с друзьями встаём рядом, а не друг в друге
    const s = findFree(sx, sz, land0(sx, sz), 4, () => true) || START, y = land0(s.x, s.z), [lx, ly, lz] = START.look, dx = lx - s.x, dz = lz - s.z;
    trail.length = 0; put(s.x, y, s.z, Math.atan2(-dx, -dz), Math.atan2(ly - y - EYE, Math.hypot(dx, dz)));
    const D = ctx.doors?.entry; if (D?.to && !ctx.room?.on) { D.to = 0; D.box.off = D.wait = true; } // путь начинается с закрытой квартиры
  }
  function remember() {
    if (!p.active || !p.grounded || scripted || stuck || under?.bouncy) return;
    const t = trail.at(-1); if (t && Math.hypot(t.x - p.x, t.z - p.z, t.y - p.y) < 1) return;
    if (free(p.x, p.z, p.y)) { trail.push({ x: p.x, y: p.y, z: p.z }); if (trail.length > 12) trail.shift(); }
  }

  // ---------- ввод ----------
  const keys = new Set();
  const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    if (p.active && !p.paused && /^Arrow|^Space$/.test(e.code) && e.target?.tagName !== 'BUTTON') e.preventDefault();
    keys.add(e.code);
    if (e.code === 'KeyE' && !e.repeat) act();
    if (e.code === 'Space' && !e.repeat && e.target?.tagName !== 'BUTTON') jump();
    if (!e.repeat && /^(Key[WASD]|Arrow|Space)/.test(e.code)) lock(); // захват слетел: возвращаем с первым шагом
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (/^Meta/.test(e.code)) keys.clear(); // macOS не присылает keyup для клавиш, отпущенных при Cmd
  });
  const release = () => { keys.clear(); p.brake = false; p.stick.id = null; p.stick.x = p.stick.y = p.stick.run = 0; looks.clear(); taps.clear(); };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => document.hidden && release());
  p.release = release;

  // ---------- мышь: захват курсора, а при отказе обзор движением без кнопки ----------
  let refused = false, worked = false, asking = 0; // отказали в захвате; хоть раз получилось; когда просили
  const mouse = { in: false, x: 0, y: 0, fresh: true }; // курсор в режиме без захвата
  const freeLook = () => !p.chess && p.active && !p.paused && !p.touch && !p.locked();
  const deny = () => { refused = true; asking = 0; };
  function lock() {
    // после Esc Chrome около секунды отказывает: просто просим снова при следующем щелчке или шаге
    if (p.chess || !p.active || p.paused || p.touch || p.locked() || performance.now() - asking < 250) return;
    asking = performance.now();
    try { const q = el.requestPointerLock ? el.requestPointerLock() : deny(); q?.catch?.(deny); } catch { deny(); }
  }
  let letGo = false;                       // захват сняли мы сами, а не человек клавишей Esc
  const unlock = () => { letGo = true; document.exitPointerLock(); };
  document.addEventListener('pointerlockerror', deny);
  document.addEventListener('pointerlockchange', () => {
    refused = false; asking = 0; if (p.locked()) worked = true;
    mouse.fresh = true; mouse.in = false; ctx.emit('pointer');
    if (!p.locked()) {
      const ours = letGo; letGo = false;
      // Esc при захвате съедает браузер. Ждём чуть-чуть: при смене окна или вкладки фокуса уже не будет
      if (!ours) setTimeout(() => { if (p.active && !p.paused && !p.locked() && !document.hidden && document.hasFocus()) ctx.emit('escape'); }, 80);
    }
    if (p.locked() && (p.paused || p.chess)) unlock(); // захват пришёл, когда уже открыта карточка
  });
  // Доске нужен курсор, но время и события в комнате продолжаются.
  p.boardInput = on => {
    p.chess = on; release(); still(); mouse.in = false; mouse.fresh = true;
    if (on && p.locked()) unlock();
    if (!on) lock();
  };
  // Пауза для карточек и панелей: ходьба и обзор стоят, курсор свободен. why различает, кто попросил.
  const pauses = p.pauses = new Set();
  function pause(why = 'card') {
    pauses.add(why); p.paused = true; release(); mouse.in = false;
    if (p.locked()) unlock();
    document.body.classList.toggle('bare', hidden = false); // курсор нужен сразу, не ждём кадра
    ctx.emit('pointer');
  }
  function resume(why = 'card') {
    if (!pauses.delete(why) || pauses.size) return;
    p.paused = false; release(); mouse.fresh = true; lock(); ctx.emit('pointer');
  }

  const look = (dx, dy, k) => {
    p.yaw -= dx * k * p.sens;
    p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - dy * k * p.sens));
  };
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const looks = new Map(), taps = new Map(); // пальцы, которыми осматриваются; начала касаний
  const STICK = 56, EDGE = 1.5;            // ход джойстика, px; во столько раз дальше кольца можно увести палец
  document.addEventListener('mousemove', e => {
    if (!p.active || p.paused || !p.locked()) return;
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // скачок при захвате в Chrome
    look(e.movementX, e.movementY, 0.0021);
  });
  // Без захвата: поворот по смещению курсора, у края окна он продолжается сам (см. edge)
  document.addEventListener('pointermove', e => {
    if (p.chess || e.pointerType !== 'mouse' || !p.active || p.paused || p.locked()) return;
    if (p.touch) { p.touch = false; ctx.emit('pointer'); }
    if (e.target.closest?.('button')) { mouse.in = false; mouse.fresh = true; return; } // даём попасть по кнопке
    if (!mouse.fresh) look(e.clientX - mouse.x, e.clientY - mouse.y, 0.0038);
    Object.assign(mouse, { in: true, fresh: false, x: e.clientX, y: e.clientY });
  });
  const away = () => { mouse.in = false; mouse.fresh = true; };
  document.documentElement.addEventListener('mouseleave', away); addEventListener('blur', away);
  function edge(dt) {
    if (!mouse.in || !freeLook()) return;
    const push = (v, size) => { const m = clamp01(size * 0.12 / 130) * 130, a = v < m ? v / m - 1 : v > size - m ? 1 - (size - v) / m : 0; return a * Math.abs(a); };
    p.yaw -= push(mouse.x, innerWidth) * 2.6 * p.sens * dt;
    p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - push(mouse.y, innerHeight) * 1.3 * p.sens * dt));
  }
  // ---------- обзор пальцем ----------
  // Кадр едет за пальцем чуть быстрее, чем сам палец (GAIN), вверх и вниз спокойнее. Движение сглажено, после взмаха камера немного докатывается.
  // Палец отвели в сторону и держим: камера поворачивает сама. Разгоняется плавно, встаёт почти сразу, пока палец ещё быстро ведёт, не вмешивается.
  const GAIN = 0.0034, TILT = 0.72;        // радиан на px; доля для вертикали
  const HOLD = 64, FULL = 130, SPIN = 1.75; // px: мёртвая зона и полная скорость; радиан в секунду
  const BACK = 10;                         // px: на столько палец подался назад, и автоповорот или бег кончились
  const pend = { x: 0, y: 0 }, glide = { x: 0, y: 0 }; let spin = 0; // ещё не показанный поворот; докат, рад/с; скорость автоповорота
  const still = () => { pend.x = pend.y = glide.x = glide.y = spin = 0; };
  function drag(l, e) {
    let dx = e.clientX - l.x, dy = e.clientY - l.y; const ms = Math.max(4, e.timeStamp - l.t); l.x = e.clientX; l.y = e.clientY; l.t = e.timeStamp;
    if (Math.abs(dx) > 2.5 * Math.abs(dy)) dy *= .35; // ведём вбок: дрожь большого пальца не качает кадр
    // самая дальняя точка в эту сторону; палец подался от неё назад: стоп, новый отсчёт отсюда
    const side = Math.sign(l.x - l.x0); if (side !== l.side) { l.side = side; l.top = l.x; } else if ((l.x - l.top) * side > 0) l.top = l.x;
    if ((l.top - l.x) * side > BACK) { l.x0 = l.top = l.x; l.side = 0; spin = 0; }
    const v = Math.hypot(dx, dy) / ms, k = GAIN * (.85 + .55 * clamp01((v - .15) / 1.1)) * (p.target ? .8 : 1) * p.sens; // медленно точнее, взмах дальше; у предмета чуть спокойнее
    dx *= k; dy *= k * TILT; pend.x += dx; pend.y += dy;
    const m = Math.min(1, ms / 60); l.vx += (dx / ms * 1000 - l.vx) * m; l.vy += (dy / ms * 1000 - l.vy) * m; l.v = v;
  }
  function flick(l, t) { if (t - l.t > 60 || Math.hypot(l.vx, l.vy) < .7) return; const c = Math.min(1, 3 / Math.hypot(l.vx, l.vy)); glide.x = l.vx * c * .6; glide.y = l.vy * c * .4; }
  function turnByFinger(dt) {
    if (!p.active || p.paused) { still(); return; }
    let want = 0;
    if (p.turn) for (const l of looks.values()) {
      l.x0 = Math.max(l.x - FULL, Math.min(l.x + FULL, l.x0)); // точка отсчёта тянется за пальцем, назад долго вести не надо
      const o = l.x - l.x0, room = o > 0 ? innerWidth - 14 - l.x0 : l.x0 - 14; // у края экрана места меньше
      const hold = Math.max(28, Math.min(HOLD, room * .6)), far = Math.max(hold + 20, Math.min(FULL, room));
      const a = clamp01((Math.abs(o) - hold) / (far - hold)), busy = performance.now() - l.t < 70 && l.v > .3;
      if (!busy) want = Math.sign(o) * a * (.35 + .65 * a) * SPIN * p.spin;
    }
    if (want * spin < 0) spin = 0;
    spin += (want - spin) * (1 - Math.exp(-dt / (Math.abs(want) > Math.abs(spin) ? .22 : .06))); if (!want && Math.abs(spin) < .02) spin = 0;
    const f = 1 - Math.exp(-dt / .03), g = Math.exp(-dt / .13), x = pend.x * f, y = pend.y * f; pend.x -= x; pend.y -= y;
    p.yaw -= x + (spin + glide.x) * dt; p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - y - glide.y * dt));
    glide.x *= g; glide.y *= g;
  }
  // Одиночное касание трогает предмет сразу. Если под пальцем пусто, второе касание рядом: прыжок
  let blank = null;
  const tap = d => {
    const one = blank; blank = null;
    if (one && d.t - one.t < 380 && Math.hypot(d.x - one.x, d.y - one.y) < 60) { jump(); return; }
    if (p.tap?.() || d.touch && poke(d.x, d.y)) return;
    ctx.emit('click', d); if (d.touch && !p.paused) blank = d;
  }; // p.tap: реплика забирает щелчок себе
  // щелчок мышью: если захват слетел, первый щелчок его возвращает, остальные выбирают предмет под прицелом
  el.addEventListener('click', e => {
    if (!p.active || p.paused || p.touch || e.button !== 0) return;
    if (!p.locked()) { const back = worked && !refused; lock(); if (back) return; }
    tap({ x: innerWidth / 2, y: innerHeight / 2, touch: false });
  });

  el.addEventListener('pointerdown', e => {
    if (!p.active || p.paused) return;
    if (document.activeElement !== document.body) document.activeElement?.blur?.();
    const finger = e.pointerType !== 'mouse';
    if (finger !== p.touch) { p.touch = finger; ctx.emit('pointer'); }
    if (!finger) return;                   // перетаскивание только для пальцев
    glide.x = glide.y = 0;                 // новое касание останавливает докат
    taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); // время самого касания: на медленном телефоне обработка опаздывает
    try { el.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ }
    if (p.stick.id === null && e.clientX < innerWidth / 2 && e.clientY > innerHeight * (innerHeight > innerWidth ? .45 : .35)) { // ходим слева внизу, выше осматриваемся
      Object.assign(p.stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, top: 0, x: 0, y: 0, run: 0 });
    } else if (!looks.size) looks.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, t: e.timeStamp, v: 0, vx: 0, vy: 0 });
  });
  // палец лёг на кнопку поверх картинки: дальше им же можно осматриваться
  p.grab = e => {
    if (!p.active || p.paused || looks.size || e.pointerType === 'mouse') return;
    try { el.setPointerCapture(e.pointerId); } catch { return; }
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, t: e.timeStamp, v: 0, vx: 0, vy: 0 });
  };
  el.addEventListener('pointermove', e => {
    const s = p.stick, l = looks.get(e.pointerId);
    if (s.id === e.pointerId) {
      s.cx = e.clientX; s.cy = e.clientY;
      let x = (s.cx - s.x0) / STICK, y = (s.cy - s.y0) / STICK, d = Math.hypot(x, y); s.top = Math.max(s.top, d);
      if (s.top > 1.12 && s.top - d > BACK / STICK) { // бежали и потянули назад: сразу шаг, палец снова на кольце
        if (d > 1) { x /= d; y /= d; s.x0 = s.cx - x * STICK; s.y0 = s.cy - y * STICK; d = 1; }
        s.top = d;
      }
      s.run = clamp01((d - 1.12) / .3);     // внутри кольца шаг, вышли за кольцо: бег
      if (d > 1) { x /= d; y /= d; }
      if (d > EDGE) { s.x0 = e.clientX - x * STICK * EDGE; s.y0 = e.clientY - y * STICK * EDGE; } // ещё дальше: джойстик едет за пальцем, развернуться можно сразу
      s.top = Math.min(s.top, EDGE); s.x = x; s.y = y;
    } else if (l && !p.paused) {
      drag(l, e);
    }
  });
  const up = e => {
    if (p.stick.id === e.pointerId) { p.stick.id = null; p.stick.x = p.stick.y = p.stick.run = 0; }
    const l = looks.get(e.pointerId); if (l && e.type === 'pointerup') flick(l, e.timeStamp); looks.delete(e.pointerId);
    const t = taps.get(e.pointerId); taps.delete(e.pointerId); // короткое касание на месте: выбор предмета
    if (t && e.type === 'pointerup' && p.active && !p.paused && e.timeStamp - t.t < 350 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 12)
      tap({ x: e.clientX, y: e.clientY, touch: true, t: e.timeStamp });
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  // Страховка: браузер иногда теряет отпускание пальца, и герой бежал бы сам. Пальца на экране рядом нет: считаем отпущенным
  const lost = e => {
    const none = (x, y) => ![...e.touches].some(t => Math.hypot(t.clientX - x, t.clientY - y) < 90), s = p.stick;
    if (s.id !== null && none(s.cx, s.cy)) { s.id = null; s.x = s.y = s.run = 0; }
    for (const [id, l] of looks) if (none(l.x, l.y)) looks.delete(id);
  };
  for (const k of ['touchend', 'touchcancel']) document.addEventListener(k, lost, { capture: true, passive: true });
  el.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- взаимодействие ----------
  const v = new THREE.Vector3(), dir = new THREE.Vector3(), eyeAt = new THREE.Vector3(); // eyeAt: глаза героя, со спины камера не там
  // не даём нажимать сквозь стены: отрезок глаз -> предмет против коробок
  function blocked(a, b, skip) {
    const d = [b.x - a.x, b.y - a.y, b.z - a.z], o = [a.x, a.y, a.z], q = [b.x, b.y, b.z], len = Math.hypot(...d);
    for (const c of ctx.colliders) {
      if (c.off || skip?.(c)) continue;
      const lo = [c.x0, c.y0, c.z0], hi = [c.x1, c.y1, c.z1];
      if (q.every((k, i) => k >= lo[i] && k <= hi[i])) continue;    // сам предмет
      let t0 = 0, t1 = 1;
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) t1 = -1; continue; }
        const m = (lo[i] - o[i]) / d[i], n = (hi[i] - o[i]) / d[i];
        t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n));
      }
      if (t0 < t1 && t0 > 0 && (1 - t0) * len > 0.1) return true;
    }
    return false;
  }
  function pick() {
    camera.getWorldDirection(dir);
    const found = [];
    for (const it of ctx.interactables) {
      if (it.off) continue;
      v.copy(it.pos).sub(eyeAt); const d = v.length();
      if (d > (it.r ?? 1.8)) continue;
      const ang = d < 0.05 ? 0 : Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / d)));
      // aim: мелкий предмет. Взгляд прошёл не дальше aim метров от него: он главнее соседей, мимо: уступает всем
      const hit = it.aim && ang < 1 && Math.sin(ang) * d < it.aim;
      if (hit || ang < 0.62) found.push([ang + d * 0.04 + (hit ? -1 : it.aim ? 1 : 0), it]);
    }
    found.sort((a, b) => a[0] - b[0]);
    return found.find(f => !blocked(eyeAt, f[1].pos))?.[1] ?? null;
  }
  // касание прямо по предмету: дверь, выключатель, чайник. Берём ближайший к пальцу из тех, до кого дотягиваемся
  function poke(x, y) {
    if (p.ride) return false;
    let best = null, near = 38;
    for (const it of ctx.interactables) {
      if (it.off || v.copy(it.pos).sub(eyeAt).length() > (it.r ?? 1.8)) continue;
      v.copy(it.pos).project(camera); if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * innerWidth - x, (1 - v.y) / 2 * innerHeight - y);
      if (d < near && !blocked(eyeAt, it.pos)) { near = d; best = it; }
    }
    if (!best) return false;
    p.target = best; act(); return true;
  }
  function act() {
    if (!p.active || p.paused) return;
    if (p.ride) { try { p.ride.act?.(); } catch (e) { console.warn('[player] ride.act', e); } return; }
    if (!p.target) return;
    const q = p.target.pos; if (shownFig && q) { face = Math.atan2(p.x - q.x, p.z - q.z); ctx.heroFigure?.act?.(q); } // со спины: повернуться и протянуть руку
    try { p.target.act(); } catch (e) { console.warn('[player] действие', e); }
  }

  // спасаем застрявшего только на его стороне стены и на том же полу
  const eyeA = new THREE.Vector3(), eyeB = new THREE.Vector3();
  function sameSide(x, z) {
    const g = ground(x, z, p.y);
    if (Math.abs(g - p.y) > 0.3 || (p.y > YF - 0.05 && g < YF - 0.05)) return false;
    const inBox = c => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1;
    return !blocked(eyeA.set(p.x, p.y + 1, p.z), eyeB.set(x, p.y + 1, z), inBox);
  }

  // ---------- кадр ----------
  let vx = 0, vz = 0, eyeY = YF, stuck = 0, phase = 0, sway = 0, time = 0, hidden = false;
  const down = (...c) => c.some(k => keys.has(k));
  camera.rotation.order = 'YXZ';
  const fov = () => {                      // в портрете расширяем обзор, иначе видно узкую щель
    const a = innerWidth / innerHeight, h = 56 * Math.PI / 180;
    camera.fov = Math.min(88, Math.max(70, 2 * Math.atan(Math.tan(h / 2) / a) * 180 / Math.PI));
    camera.aspect = a; camera.updateProjectionMatrix();
  };
  addEventListener('resize', fov); fov();
  respawn('start');

  // ---------- вид со спины ----------
  // Луч от головы назад: ближайшая стена, перекрытие или земля. Возвращает, на сколько можно отъехать.
  function room(o, d, max) {
    const x0 = Math.min(o.x, o.x + d.x * max) - .2, x1 = Math.max(o.x, o.x + d.x * max) + .2, z0 = Math.min(o.z, o.z + d.z * max) - .2, z1 = Math.max(o.z, o.z + d.z * max) + .2, G = .14;
    let t = max;
    for (const c of ctx.colliders) {
      if (c.off || c.x1 < x0 || c.x0 > x1 || c.z1 < z0 || c.z0 > z1) continue;
      let a = 0, b = t;
      for (const [q, w, lo, hi] of [[o.x, d.x, c.x0, c.x1], [o.y, d.y, c.y0, c.y1], [o.z, d.z, c.z0, c.z1]]) {
        if (Math.abs(w) < 1e-6) { if (q < lo - G || q > hi + G) b = -1; continue; }
        const m = (lo - G - q) / w, n = (hi + G - q) / w; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n));
      }
      if (a < b && a > 0) t = a;             // a === 0: голова уже внутри запаса у стены, эту коробку пропускаем
    }
    for (const s of ctx.surfaces) {          // перекрытия и лестничные марши: плоскость y = A + B·z
      if (s.off || s.x1 < x0 || s.x0 > x1 || s.z1 < z0 || s.z0 > z1) continue;
      const B = s.y === undefined ? (s.yb - s.ya) / (s.z1 - s.z0) : 0, A = s.y ?? s.ya - B * s.z0, h = o.y - A - B * o.z, w = d.y - B * d.z;
      if (Math.abs(w) < 1e-4) continue;
      const k = (Math.sign(h) * G - h) / w, x = o.x + d.x * k, z = o.z + d.z * k;
      if (k > 0 && k < t && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) t = k;
    }
    for (let k = .3; k < t; k += .3) { const x = o.x + d.x * k, z = o.z + d.z * k, y = o.y + d.y * k; if (y < land0(x, z) + .25 || y > roof(x, z) - .12) { t = Math.max(0, k - .3); break; } }
    return t;
  }
  let back = 0, turnY = 0, face = null, shownFig = null; // насколько камера сейчас позади; куда смотрит фигура
  const behind = new THREE.Vector3();
  function follow(dt, eyeWas) {
    const fig = ctx.heroFigure, on = p.third && !!fig && p.active && !p.pauses.has('peephole') && !p.pauses.has('patrol');
    if (shownFig && shownFig !== fig?.root) { shownFig.visible = false; shownFig = null; }
    if (!on) { back = 0; if (shownFig) { shownFig.visible = false; shownFig = null; } return; }
    camera.getWorldDirection(dir); behind.copy(dir).negate();
    const far = inFlat(p.x, p.z) && p.y > YF - 1 ? 1.8 : p.y > land0(p.x, p.z) + 1 ? 2 : 3;
    behind.y += .52 / far; const len = behind.length(); behind.divideScalar(len); // чуть выше головы, чтобы она не закрывала прицел
    const reach = room(eyeAt, behind, ctx.artistsMotion?.cameraLimit(p,eyeAt,behind,far*len) ?? far*len);
    back = reach < back ? reach : back + (reach - back) * (1 - Math.exp(-dt * 5)); // к стене прижимаемся сразу, отъезжаем плавно
    camera.position.copy(eyeAt).addScaledVector(behind, back);
    if (Math.hypot(vx, vz) > .25) face = null; if (p.sit) face = p.sit.yaw - Math.PI;
    if (face !== null || Math.hypot(vx, vz) > .25) { const want = face ?? Math.atan2(-vx, -vz); let a = (want - turnY) % 6.28319; if (a > Math.PI) a -= 6.28319; if (a < -Math.PI) a += 6.28319; turnY += a * (1 - Math.exp(-dt * 11)); }
    shownFig = fig.root; shownFig.visible = back > .55; // камера почти в голове: фигуру не рисуем
    shownFig.position.set(p.x, eyeWas, p.z); shownFig.rotation.y = turnY;
    fig.update?.(dt, { speed: p.speed, grounded: p.grounded, crouch: p.sit ? 0 : duck, sit: p.sit });
  }
  const view = (on = !p.third) => { if (p.ride) { p.ride.view?.(); return; } if (!ctx.heroFigure) return; p.third = on; turnY = p.yaw; face = null; back = 0; try { sessionStorage.setItem('kvartira.view', on ? '1' : ''); } catch { /* закрыто */ } };
  p.view = view; try { p.third = sessionStorage.getItem('kvartira.view') === '1'; } catch { /* закрыто */ }
  addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && p.active && !p.paused && !e.ctrlKey && !e.metaKey && !e.altKey) view(); });

  let duck = 0, duckV = 0;
  let film = 1;                            // 1: кадр обложки, 0: глаза персонажа; между ними камера плывёт, без скачка
  let riding = false;
  function drive(dt) {                     // кадр за рулём: ввод отдаём машине, ходьба и камера выключены
    const fig = ctx.heroFigure?.root;
    if (!riding) { riding = true; script(null); p.crouch = duck = duckV = 0; shownFig = null; back = 0; if (fig) fig.visible = false; }
    if (!(Math.max(Math.abs(p.x), Math.abs(p.z), Math.abs(p.y)) < (ctx.worldLimit ?? 400))) { respawn(); return; }
    p.speed = 0; p.grounded = true; p.vy = wish = film = 0; // шаги молчат; скорость машины в ctx.drive.speed
    if (p.active && !p.paused) {
      let x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), y = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp');
      const s = p.stick, d = Math.hypot(s.x, s.y); if (s.id !== null && d > .12) { const k = (d - .12) / .88 / d; x = s.x * k; y = s.y * k; }
      p.ride.step(dt, { x, y, brake: down('Space') || p.brake });
    }
    if (fig && !p.ride?.figure) fig.visible = false;
    p.target = p.active && !p.paused ? p.ride?.target ?? null : null;
  }
  function onFoot() {                      // вышли: стоим там, где высадила машина
    riding = false; p.vy = 0; p.grounded = true; shed.clear(); dip = dipV = wish = 0; hop = false; p.brake = false;
    vx = vz = phase = sway = stuck = p.speed = 0; eyeY = p.y; if (ctx.heroFigure) ctx.heroFigure.root.visible = false; turnY = p.yaw; back = 0; face = null;
  }
  function update(dt) {
    time += dt; edge(dt); turnByFinger(dt);
    const bare = freeLook(); if (bare !== hidden) document.body.classList.toggle('bare', hidden = bare); // прячем курсор
    if (p.ride) drive(dt);
    if (p.ride) return;
    if (riding) onFoot();                  // и тогда, когда вышли прямо в этом кадре
    let mx = 0, mz = 0, run = false, finger = false, fast = 0; // fast: 0 шаг, 1 бег; на джойстике плавно, у самого края бег
    if (p.active && !p.paused && !scripted) {
      mx = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
      mz = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp');
      const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
      run = down('ShiftLeft', 'ShiftRight');
      const s = p.stick, d = Math.hypot(s.x, s.y);
      if (s.id !== null && d > 0.12) { const k = (d - 0.12) / 0.88 / d; const w = Math.min(1, k * d / .92) ** 1.35; // у центра можно идти совсем медленно
        let a = Math.atan2(s.x, -s.y); const A = Math.abs(a); if (A < .3) a *= A / .3; // почти прямо значит прямо
        mx = Math.sin(a) * w; mz = -Math.cos(a) * w; fast = s.run * clamp01(1.6 - A * .7); finger = true; } // бежим вперёд, спиной вперёд только шаг
    }
    if (p.sit && p.active && !p.paused && scripted?.held && (down('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight') || p.stick.id !== null && Math.hypot(p.stick.x, p.stick.y) > .5)) p.sit.up();
    const v0 = run ? RUN : WALK + (RUN - WALK) * fast, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
    const k = 1 - Math.exp(-dt * (mx || mz ? finger ? Math.hypot(mx, mz) * v0 < Math.hypot(vx, vz) ? 14 : 6.5 : 9 : p.touch ? 20 : 12)); // пальцем разгон мягче, а стоп быстрее
    vx += ((mx * cs + mz * sn) * v0 - vx) * k; vz += ((mz * cs - mx * sn) * v0 - vz) * k;
    if (Math.hypot(vx, vz) < 0.01) vx = vz = 0;

    // под миром, за его краем или испорченные координаты (NaN тоже не проходит сравнение)
    if (!(p.y > land0(p.x, p.z) - 0.6) || !(Math.max(Math.abs(p.x), Math.abs(p.z)) < (ctx.worldLimit ?? 400)) || !(Math.hypot(vx, vz) < 50)) respawn();
    gather(); shedding(dt); tryJump(dt);
    const x = p.x, z = p.z;
    if (scripted) { vx = vz = 0; if (!p.paused) play(dt); } else { move(vx * dt, vz * dt); fall(dt); }
    p.speed = dt ? Math.hypot(p.x - x, p.z - z) / dt : 0;

    // застряли (например, закрылась дверь)
    stuck = !scripted && deepest(p.x, p.z, p.y, near)[0] > 0.02 ? stuck + dt : 0;
    if (stuck > 0.4) {
      const s = findFree(p.x, p.z, p.y, 0.7, sameSide);
      if (s) { p.x = s.x; p.z = s.z; stuck = 0; } else respawn();
    }

    remember();

    // камера: ступени сглаживаем, шаг слегка покачивает
    eyeY = p.grounded ? eyeY + (p.y - eyeY) * (1 - Math.exp(-dt * 13)) : p.y;
    eyeY = Math.max(p.y - 0.4, Math.min(p.y + 0.4, eyeY));
    phase += p.speed * dt * Math.PI / 0.72; // один шаг около 0.72 м
    sway += ((p.bob && p.grounded ? Math.min(p.speed / WALK, 1.4) : 0) - sway) * (1 - Math.exp(-dt * 8));
    const side = Math.cos(phase) * 0.009 * sway, lift = Math.sin(phase * 2) * 0.014 * sway;
    const n = Math.ceil(dt / 0.008); for (let i = 0; i < n; i++) { dipV += (-dip * (soft ? 160 : 260) - dipV * (soft ? 9 : 26)) * dt / n; dip += dipV * dt / n; }
    dip = Math.max(-0.22, Math.min(0.08, dip)); // мягкое приземление, на кровати покачнёмся
    { const w = 9, to = Math.max(0, Math.min(p.sit?.seat.lie ? 2 : 1, p.crouch || 0)), e = Math.exp(-w * dt), d = duck - to, q = (duckV + w * d) * dt; duck = to + (d + q) * e; duckV = (duckV - w * q) * e; } // пружина без отскока: мягкие начало и конец
    const eye = Math.min(eyeY + EYE - (EYE - 0.85) * duck + lift + dip, roof(p.x, p.z) - 0.1); // на высокой мебели пригибаемся под потолком
    camera.position.set(p.x + side * cs, eye, p.z - side * sn);
    film = p.active ? Math.max(0, film - dt / 1.8) : 1;
    const w = film * film * (3 - 2 * film), slide = Math.sin(time * 0.13) * 0.7 * w; // на обложке камера медленно ходит вдоль дома и дышит по высоте
    camera.position.x += slide * cs; camera.position.z -= slide * sn; camera.position.y += (0.35 + Math.sin(time * 0.19) * 0.25) * w;
    camera.rotation.set(p.pitch, p.yaw + Math.sin(time * 0.13) * 0.03 * w, 0);
    eyeAt.copy(camera.position); if (!film) follow(dt, eyeY); else if (shownFig) { shownFig.visible = false; shownFig = null; }
    p.target = p.active && !p.paused && !p.chess ? pick() ?? p.sit?.stand ?? null : null;
  }
  ctx.updaters.push(update);
  update(0);
}

// ---------- выключатели: по одному на комнату, у двери ----------
// Шесть штук нарисованы в shell.js по фотографиям, на них вешаем только действие: [ось нормали, плоскость стены, сторона, u, высота]
const DRAWN = {
  common: ['x', 4.26, 1, 4.98, 0.92], hall: ['z', 5.35, 1, 3.03, 0.95], kitchen: ['x', 4.14, -1, 1.36, 1.40],
  denis: ['z', 6.99, 1, 8.42, 0.95], vlad: ['x', 7.24, 1, 1.22, 0.95], bath: ['z', 5.35, 1, 3.125, 0.95],
};
// Остальные рисуем сами: [проём, сторона стены, край проёма, высота]
const OWN = { closet: ['dCloset', -1, 1, 0.95] };
const OUTSIDE = { bath: 'bathroom ', closet: 'closet ' }; // выключатель снаружи: уточняем, чей свет
function addSwitches(ctx) {
  const { PLAN, THREE } = ctx, b = new ctx.Batch();
  for (const { room } of PLAN.LAMPS) {
    let sw = DRAWN[room];
    if (!sw && OWN[room]) {
      const [id, side, end, h] = OWN[room], o = PLAN.OPENINGS.find(q => q.id === id);
      if (o) sw = [o.axis, o.a[side > 0 ? 1 : 0], side, o.u[end] + (end ? 0.15 : -0.15), h];
    }
    if (!sw) continue;
    const [axis, a, side, u, h] = sw, y = PLAN.YF + h;
    const box = (hu, hv, d0, d1, c) => {
      const n0 = Math.min(a + side * d0, a + side * d1), n1 = Math.max(a + side * d0, a + side * d1);
      if (axis === 'x') b.box(n0, y - hv, u - hu, n1, y + hv, u + hu, c); else b.box(u - hu, y - hv, n0, u + hu, y + hv, n1, c);
    };
    if (!DRAWN[room]) { box(0.041, 0.041, 0, 0.010, '#f1eee4'); box(0.024, 0.028, 0.010, 0.015, '#fdfcf6'); }
    ctx.interactables.push({
      pos: axis === 'x' ? new THREE.Vector3(a + side * 0.02, y, u) : new THREE.Vector3(u, y, a + side * 0.02),
      r: 1.6,
      label: () => `Turn ${ctx.state.lamps[room] ? 'off' : 'on'} the ${OUTSIDE[room] ?? ''}light`,
      act: () => { ctx.state.lamps[room] = !ctx.state.lamps[room]; ctx.emit('state'); },
    });
  }
  ctx.scene.add(b.mesh(ctx.mats.paint, false, true));
}
