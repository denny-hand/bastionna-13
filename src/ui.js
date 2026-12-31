// Интерфейс: обложка, настройки, план, подсказки, снимки, качество картинки.
const KEY = 'kvartira.settings', RUN = 'kvartira.run', LOAD = 'kvartira.load'; // RUN: где стоит игрок, на случай если браузер закроет вкладку; LOAD: игра ещё грузится
const NAME = { denis: 'Denis', vlados: 'Vlados', romanych: 'Romanych', danych: 'Danych', natusha: 'Natusha', yarik: 'Yarik', tamara: 'Tamara', natasha: 'Natasha' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  plan: svg('M4 3h16v18H4zM4 12h7M15 12h5M11 3v4M11 10v11'),
  photo: svg('M3 7h4l2-3h6l2 3h4v13H3zM12 9.5a3.7 3.7 0 1 0 0 7.4a3.7 3.7 0 0 0 0-7.4'),
  view: svg('M12 3.2a2.9 2.9 0 1 0 0 5.8a2.9 2.9 0 0 0 0-5.8M5.5 20c0-5 2.6-8 6.5-8s6.5 3 6.5 8'),
  set: svg('M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 0 0 0-4.4M9 14.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 0 0 0-4.4'),
  menu: svg('M4 7h16M4 12h16M4 17h16'),
  close: svg('M5 5l14 14M19 5L5 19'),
};

export default function (ctx) {
  const p = ctx.player;
  if (!p || ctx.query.has('cam')) return;
  ctx.uiReady = true;
  const { renderer, state, PLAN } = ctx, root = document.documentElement, $ = id => document.getElementById(id);
  const cover = $('cover'), enter = $('enter');

  // ---------- сохранённые настройки ----------
  const PACE = { stop: 0, normal: 1 / 120, fast: 1 / 30 }; // игровых часов в секунду: обычно минута за 2 секунды, сутки за 48 минут
  const opts = { pace: 'normal', quality: 'mid', sens: 1, bob: true, turn: true, spin: 1, been: false, patrol: true, raids: true, hero: state.hero }; // been: уже был в квартире
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* хранилище закрыто */ }
  const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : undefined;
  // На телефоне начинаем с Medium: лучи и свечение. Слабый телефон (мало памяти) получает Low. Выбор, сделанный руками, помним (picked).
  const lean = !!ctx.lean; opts.picked = saved.picked === true; if (lean) opts.quality = navigator.deviceMemory < 4 || saved.weak ? 'low' : 'mid';
  if (['low', 'mid', 'high'].includes(saved.quality) && (!lean || opts.picked)) opts.quality = saved.quality;
  // Прошлый раз оборвался сам: вкладку убил браузер или пропала графика. Свежую запись предлагаем продолжить.
  // bg: оборвалось в фоне, это обычное дело; иначе не хватило памяти, поэтому дальше самая лёгкая картинка.
  let back = null; try { back = JSON.parse(localStorage.getItem(RUN)); localStorage.removeItem(RUN); } catch { /* закрыто */ }
  if (!back || ![back.x, back.y, back.z, back.yaw, back.pitch, back.t].every(Number.isFinite) || Date.now() - back.t > 18e5 || ctx.query.has('place')) back = null;
  // Упала ещё на загрузке: отметка осталась, в этот раз грузимся на Low, иначе телефон падал бы по кругу. Ушли сами или свернули: отметку убираем.
  let broke = false; const loaded = () => { try { localStorage.removeItem(LOAD); } catch { /* закрыто */ } };
  if (lean) { try { broke = Date.now() - (+localStorage.getItem(LOAD) || 0) < 6e5; localStorage.setItem(LOAD, Date.now()); } catch { /* закрыто */ } addEventListener('pagehide', loaded); document.addEventListener('visibilitychange', () => document.hidden && loaded()); }
  const frail = lean && (broke || !!back && !back.bg); if (frail) { opts.quality = 'low'; opts.picked = false; opts.weak = true; } else if (saved.weak === true) opts.weak = true;
  opts.taught = saved.taught === true;
  opts.spin = num(saved.spin, 0.4, 2) ?? 1;
  if (typeof saved.turn === 'boolean') opts.turn = saved.turn;
  opts.sens = num(saved.sens, 0.3, 2.5) ?? 1;
  if (typeof saved.bob === 'boolean') opts.bob = saved.bob;
  opts.been = saved.been === true;
  if (typeof saved.patrol === 'boolean') opts.patrol = saved.patrol;
  if (typeof saved.raids === 'boolean') opts.raids = saved.raids;
  if (Object.hasOwn(PACE, saved.pace)) opts.pace = saved.pace;
  state.pace = ctx.query.has('t') ? 0 : PACE[opts.pace];   // ход времени, читает light.js; ?t в ссылке держит час
  state.raids = opts.raids;                // воздушная тревога, читает alarm.js
  state.patrol = opts.patrol;              // белый бус на улице, читает patrol.js
  // громкость: sound.js при загрузке заводит свой объект, поэтому ссылку не храним, каждый раз берём state.sound и меняем поля
  const snd = () => state.sound, LOUD = { ambience: .5, music: .5, effects: .7 }, heard = saved.sound || {}; if (!heard.v && heard.ambience === .7) delete heard.ambience;  // .7 до версии 2: прежняя заводская громкость, не выбор игрока
  state.sound ??= {}; snd().on = typeof heard.on === 'boolean' ? heard.on : snd().on ?? true;
  for (const k in LOUD) snd()[k] = num(heard[k], 0, 1) ?? snd()[k] ?? LOUD[k];
  if (NAME[saved.hero] && !ctx.query.has('hero')) state.hero = opts.hero = saved.hero;
  p.tall();
  if (!ctx.query.has('preset')) {          // ?t и ?preset в ссылке главнее сохранённого
    if (!ctx.query.has('t')) state.hour = num(saved.hour, 0, 24) ?? state.hour;
    if (state.hour > 20.3 || state.hour < 5.5) state.lamps.kitchen = true;   // вернулись ночью: дома горит кухня
    state.warmth = num(saved.warmth, 0, 1) ?? state.warmth;
    state.brightness = num(saved.brightness, 0.4, 1.6) ?? state.brightness;
    state.haze = num(saved.haze, 0, 1) ?? state.haze ?? 0.6;
    if ('clouds' in state) state.clouds = num(saved.clouds, 0, 1) ?? state.clouds;
  }
  let saveT;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...opts, sound: { v: 2, on: snd().on, ambience: snd().ambience, music: snd().music, effects: snd().effects }, hour: state.hour, warmth: state.warmth, brightness: state.brightness, clouds: state.clouds, haze: state.haze })); } catch { /* не страшно */ }
  }, 300); };
  p.sens = opts.sens; p.bob = opts.bob; p.turn = opts.turn; p.spin = opts.spin;

  // ---------- разметка ----------
  document.body.insertAdjacentHTML('beforeend', `
  <div id="hud" hidden>
    <button id="menubtn" type="button" aria-label="Menu"><kbd class="for-mouse">Esc</kbd><span class="for-touch">${ICON.menu}</span>Menu</button>
    <div id="dot"></div><div id="place" role="status"></div>
    <div id="tools">
      <button type="button" data-do="phone" title="Phone (T)" aria-label="Phone"><svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18.6h3"/></svg></button>
      <button type="button" data-do="plan" title="Floor plan (M)" aria-label="Floor plan">${ICON.plan}</button>
      <button type="button" data-do="view" class="view" title="View from behind (V)" aria-label="View from behind">${ICON.view}</button>
      <button type="button" data-do="photo" title="Take a photo (P)" aria-label="Take a photo">${ICON.photo}</button>
      <button type="button" data-do="set" title="Settings (O)" aria-label="Settings">${ICON.set}</button>
    </div>
    <button id="brake" type="button" class="for-touch">Brake</button>
    <div id="stick" class="for-touch"><b></b></div>
    <div id="tip">Move the mouse to look around. Near the screen edge you keep turning</div>
    <button id="ask" type="button" hidden></button>
    <section id="talk" lang="ru" role="group" aria-live="polite" hidden><ol></ol><div></div></section>
  </div>
  <div id="shade" hidden></div>
  <section id="menu" role="dialog" aria-label="Menu" hidden><h2>bastionna 13</h2><figure><canvas id="menumap"></canvas></figure><nav>
    <button type="button" data-go="resume">Continue</button><button type="button" data-go="plan">Map</button>
    <button type="button" data-go="light">Time &amp; light</button><button type="button" data-go="set">Settings</button>
    <button type="button" data-go="help">Controls</button><button type="button" data-go="full" hidden>Full screen</button><button type="button" data-go="start">Back to the start</button>
    <button type="button" data-go="flat" hidden>Straight to the flat</button>
    <button type="button" data-go="hero">Change hero</button><button type="button" data-go="wear" hidden></button><button type="button" data-go="nap" hidden>Take a nap</button><button type="button" data-go="room" hidden>Leave the room</button>
    <button type="button" data-go="cover">Title screen</button></nav>
    <a id="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Map data © OpenStreetMap contributors. Terrain: Copernicus DEM © DLR, Airbus; GEDTM30</a></section>
  <section id="help" class="sheet" role="dialog" aria-label="Controls" hidden><header><h2>Controls</h2><button type="button" class="close" aria-label="Close controls">${ICON.close}</button></header><div class="body"></div></section>
  <section id="plan" class="sheet" role="dialog" aria-label="Floor plan" hidden><canvas></canvas><button type="button" class="close" aria-label="Close plan">${ICON.close}</button></section>
  <section id="bigmap" role="dialog" aria-label="Map" hidden><canvas></canvas><header><h2>Map</h2><button type="button" class="close" aria-label="Close map">${ICON.close}</button></header>
    <div class="mapkeys"><button type="button" data-map="in" aria-label="Zoom in">+</button><button type="button" data-map="out" aria-label="Zoom out">−</button><button type="button" data-map="me">Where am I</button><button type="button" data-map="plan">Floor plan</button></div><footer></footer></section>
  <section id="set" class="sheet" role="dialog" aria-label="Settings" hidden>
    <header><h2 id="setTitle">Settings</h2><button type="button" class="close" aria-label="Close settings">${ICON.close}</button></header>
    <div class="body"><div data-part="light">
      <div class="row"><label for="hour">Time of day<output id="hourOut"></output></label><input id="hour" type="range" min="0" max="24" step="0.25"></div>
      <fieldset class="row"><legend>Time speed</legend><div class="chips" id="pace">
        <button type="button" data-pace="stop">Stopped</button><button type="button" data-pace="normal">Normal</button><button type="button" data-pace="fast">Fast</button></div></fieldset>
      <div class="row chips" id="presets" hidden></div>
      <div class="row"><label for="warmth">Light warmth</label><input id="warmth" type="range" min="0" max="1" step="0.02"></div>
      <div class="row"><label for="brightness">Brightness</label><input id="brightness" type="range" min="0.4" max="1.6" step="0.02"></div>
      <div class="row"><label for="haze">Haze</label><input id="haze" type="range" min="0" max="1" step="0.02"></div>
      </div><div data-part="set">
      <fieldset class="row"><legend>Picture quality</legend><div class="chips" id="quality">
        <button type="button" data-q="low">Low</button><button type="button" data-q="mid">Medium</button><button type="button" data-q="high">High</button></div></fieldset>
      <div class="row"><label for="sens">Look sensitivity</label><input id="sens" type="range" min="0.3" max="2.5" step="0.05"></div>
      <label class="check for-touch"><input id="turn" type="checkbox">Keep turning while I hold</label>
      <div class="row for-touch"><label for="spin">Turning speed while I hold</label><input id="spin" type="range" min="0.4" max="2" step="0.05"></div>
      <label class="check"><input id="bob" type="checkbox">Head bob when walking</label>
      <label class="check"><input id="patrol" type="checkbox">Patrol</label>
      <label class="check"><input id="raids" type="checkbox">Air raid alerts</label>
      <label class="check"><input id="snd" type="checkbox">Sound</label>
      <div class="row vol"><label for="ambience">Ambience</label><input id="ambience" type="range" min="0" max="1" step="0.05"></div>
      <div class="row vol"><label for="music">Music</label><input id="music" type="range" min="0" max="1" step="0.05"></div>
      <div class="row vol"><label for="effects">Effects</label><input id="effects" type="range" min="0" max="1" step="0.05"></div>
      </div>
    </div>
  </section>`);
  const hud = $('hud'), ask = $('ask'), dot = $('dot'), place = $('place'), tip = $('tip'), stick = $('stick'), knob = stick.firstElementChild;
  const bigBox = $('bigmap'), planBox = $('plan'), setBox = $('set'), menu = $('menu'), helpBox = $('help'), shade = $('shade'), all = [...menu.querySelectorAll('button')];
  let items = all.filter(b => !b.hidden);
  helpBox.lastElementChild.append(...[...cover.querySelectorAll('.keys')].map(k => k.cloneNode(true)));

  // ---------- качество ----------
  const QUALITY = lean ? { low: frail ? 1 : 1.4, mid: 1.4, high: 1.75 } : { low: 1, mid: 1.25, high: 1.5 }; // плотность пикселей; размером теней управляет light.js
  const LEVELS = ['low', 'medium', 'high'], LEVEL_OF = { low: 0, mid: 1, high: 2 };
  let level = 1, scale = 1, frames = [], trial = null, calm = 0; // level: лучи и затенение в light.js, scale: доля разрешения
  // Смена размера холста останавливает игру: браузер ждёт видеокарту (замер: 35–380 мс). Поэтому, если light.js умеет ctx.renderScale
  // (доля внутренней картинки, холст прежний), снижаем её, а холст трогаем только при выборе качества и на low, где рисуем прямо в него.
  const inner = () => 'renderScale' in ctx && opts.quality !== 'low' && level > 0;
  const full = () => Math.min(devicePixelRatio || 1, QUALITY[opts.quality]), ratio = () => Math.max(0.5, full() * scale);
  const fitRatio = () => { if (inner()) { ctx.renderScale = ratio() / full(); setRatio(full()); } else { if ('renderScale' in ctx) ctx.renderScale = 1; setRatio(ratio()); } };
  const setRatio = v => { if (renderer.getPixelRatio() === v) return; renderer.setPixelRatio(v); ctx.emit('resize'); };
  const setLevel = n => { level = n; if (ctx.quality === LEVELS[n]) return; ctx.quality = LEVELS[n]; ctx.emit('quality'); frames = []; calm = performance.now() + 2000; }; // шейдеры собираются заново: эти кадры не в счёт
  function setQuality(q) {
    opts.quality = q; scale = 1; trial = null; frames = []; calm = 0;
    setLevel(LEVEL_OF[q]); fitRatio();
  }
  // Кадр долго дольше 18 мс: сначала уменьшаем разрешение, это незаметно и без остановки. Свет упрощаем в последнюю очередь:
  // смена качества пересобирает шейдеры, поэтому вариант готовится в фоне (ctx.prepareQuality). Если ничего не помогает
  // (телефон в режиме экономии держит 30 кадров сам), возвращаем разрешение и ждём минуту.
  let preparing = false;
  const ease = async () => { preparing = true; const n = level - 1, q = opts.quality; try { await ctx.prepareQuality?.(LEVELS[n]); } catch {} preparing = false; if (q === opts.quality && level === n + 1) { scale = Math.max(scale, .82); setLevel(n); fitRatio(); } };
  let last = 0, crawl = 0;
  function watch(now) {
    const ms = now - last; last = now;
    if (ms > 250 || document.hidden || document.body.classList.contains('shooting')) { frames = []; return; }
    if (now < calm || preparing) return;
    frames.push(ms);
    if (frames.length < 40 || frames.reduce((a, b) => a + b, 0) < 1800) return;
    const avg = [...frames].sort((a, b) => a - b)[frames.length >> 1]; frames = [];
    const canDrop = scale > 0.6 && ratio() > 0.6;
    if (lean && level > 0 && avg > 42 && !canDrop && ++crawl === 2) ctx.hint?.('Running slowly? Menu, Settings, Low', 7);
    if (trial) {
      if (avg < trial.ms * 0.92) trial = null;
      else if (trial.n >= 3 || !canDrop) { scale = trial.scale; trial = null; calm = now + 60000; fitRatio(); return; }
    }
    if (avg > 18 && canDrop) {
      trial = trial ? { ...trial, n: trial.n + 1 } : { ms: avg, scale, n: 1 };
      scale *= 0.82; fitRatio();
    } else if (avg > 28 && level > 0 && !lean) ease(); // на телефоне второй набор шейдеров может не влезть в память
  }
  addEventListener('resize', () => { fitRatio(); layoutCover(); if (!planBox.hidden) drawPlan(); });

  // ---------- панель настроек ----------
  const time = h => { const m = Math.round(h * 60) % 1440; return `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  function sync() {
    for (const k of ['hour', 'warmth', 'brightness', 'haze']) if (document.activeElement !== $(k) || +$(k).value !== state[k]) $(k).value = state[k];
    $('hourOut').textContent = time(state.hour); $('hour').setAttribute('aria-valuetext', time(state.hour));
    $('sens').value = opts.sens; $('bob').checked = opts.bob; $('turn').checked = opts.turn; $('spin').value = opts.spin; $('spin').disabled = !opts.turn; $('patrol').checked = state.patrol !== false; $('raids').checked = state.raids !== false; $('snd').checked = snd().on; for (const k in LOUD) { $(k).value = snd()[k]; $(k).disabled = !snd().on; }
    for (const b of $('presets').children) b.setAttribute('aria-pressed', b.dataset.id === String(state.preset));
    for (const b of $('pace').children) b.setAttribute('aria-pressed', PACE[b.dataset.pace] === state.pace);
    for (const b of $('quality').children) b.setAttribute('aria-pressed', b.dataset.q === opts.quality);
  }
  let emitting = 0;
  const changed = () => { emitting ||= requestAnimationFrame(() => { emitting = 0; ctx.emit('state'); }); };
  for (const k of ['hour', 'warmth', 'brightness', 'haze']) $(k).addEventListener('input', e => { state[k] = +e.target.value; $('hourOut').textContent = time(state.hour); changed(); });
  $('sens').addEventListener('input', e => { p.sens = opts.sens = +e.target.value; save(); });
  $('bob').addEventListener('change', e => { p.bob = opts.bob = e.target.checked; save(); });
  $('turn').addEventListener('change', e => { p.turn = opts.turn = e.target.checked; $('spin').disabled = !opts.turn; save(); });
  $('spin').addEventListener('input', e => { p.spin = opts.spin = +e.target.value; save(); });
  $('raids').addEventListener('change', e => { state.raids = opts.raids = e.target.checked; save(); });
  $('patrol').addEventListener('change', e => { state.patrol = opts.patrol = e.target.checked; save(); });
  $('snd').addEventListener('change', e => { snd().on = e.target.checked; ctx.emit('sound'); });
  for (const k in LOUD) $(k).addEventListener('input', e => { snd()[k] = +e.target.value; ctx.emit('sound'); });
  ctx.on('sound', () => { if (!setBox.hidden) sync(); save(); }); // сюда же приходит клавиша N из sound.js
  $('pace').addEventListener('click', e => { const k = e.target.dataset.pace; if (k) { state.pace = PACE[opts.pace = k]; sync(); save(); } });
  ctx.on('room', on => { if (!on) state.pace = PACE[opts.pace]; });   // в комнате ход времени общий, дома снова свой
  $('quality').addEventListener('click', e => { const q = e.target.dataset.q; if (q) { opts.picked = true; delete opts.weak; setQuality(q); sync(); save(); } });
  ctx.on('state', () => { if (!setBox.hidden) sync(); save(); });

  // пресеты света: массив [{id,name}] или словарь {id: {name}}
  const presets = $('presets'), PRESET = { day: 'Warm day', morning: 'Morning', golden: 'Golden hour', pink: 'Pink evening', kitchen: 'Night in the kitchen', overcast: 'Overcast' };
  function fillPresets() {
    const src = ctx.presets; if (!src || !ctx.applyPreset || presets.children.length) return;
    const list = Array.isArray(src) ? src.map((v, i) => [v.id ?? v.key ?? i, v]) : Object.entries(src);
    for (const [id, v] of list) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id;
      b.textContent = PRESET[id] ?? (typeof v === 'string' ? v : v.name ?? v.label ?? v.title ?? id);
      b.onclick = () => { ctx.applyPreset(id); sync(); save(); };
      presets.append(b);
    }
    presets.hidden = !presets.children.length;
  }

  // ---------- листы ----------
  // Листы открываются из игры (M, O, кнопки) или из меню; тогда после закрытия возвращаемся в меню.
  const boxes = [planBox, setBox, helpBox, bigBox];
  let page = null, item = 0;                // лист, открытый из меню; выбранный пункт
  function show(box, on, view = 'all') {
    if (on === !box.hidden) return;
    if (on) for (const b of boxes) if (b !== box && !b.hidden) show(b, false);
    box.hidden = !on;
    p.release();
    if (box === setBox) {
      if (on) { setBox.dataset.view = view; $('setTitle').textContent = view === 'light' ? 'Time & light' : 'Settings'; fillPresets(); sync(); p.pause('settings'); } else p.resume('settings');
    } else if (box === bigBox) { if (on) p.pause('map'); else p.resume('map'); ctx.emit('bigmap', on); }
    else if (on && box === planBox) drawPlan();
    if (box.contains(document.activeElement)) document.activeElement.blur();
    if (on && !p.locked() && !p.touch) box.querySelector('.close').focus({ preventScroll: true, focusVisible: false });
    if (!on && page === box) { page = null; showMenu(true); }
  }
  for (const b of boxes) b.querySelector('.close').addEventListener('click', () => show(b, false));

  // ---------- меню паузы ----------
  const pickItem = n => { item = (n + items.length) % items.length; items.forEach((b, k) => b.classList.toggle('sel', k === item && !p.touch)); if (!p.touch) items[item].focus({ preventScroll: true }); };
  function showMenu(on) {
    menu.hidden = !on; shade.hidden = !on; root.classList.toggle('menu', on || !!page);
    ctx.emit('menu', on);
    if (on) pickItem(item); else if (menu.contains(document.activeElement)) document.activeElement.blur();
  }
  function openMenu() { known();
    if (!p.active || [...p.pauses].some(w => w !== 'talk' && w !== 'patrol')) return; // поверх вопроса и сцены в бусе меню открывается, поверх снимка нет
    for (const b of boxes) show(b, false);
    item = 0; p.pause('menu'); showMenu(true);
  }
  function closeMenu() { page = null; showMenu(false); p.resume('menu'); }
  const openPage = (box, view) => { page = box; showMenu(false); show(box, true, view); shade.hidden = view === 'light'; }; // свет настраиваем по живой картинке
  const GO = {
    resume: closeMenu, light: () => openPage(setBox, 'light'), set: () => openPage(setBox, 'set'), plan: () => openPage(ctx.hud?.map ? bigBox : planBox), help: () => openPage(helpBox),
    // 'restart': путь начат заново из меню; сцены бросают своё и снимают паузу
    start: () => { talk.close(); ctx.emit('restart'); p.respawn('start'); closeMenu(); }, flat: () => { talk.close(); ctx.emit('restart'); p.respawn('flat'); closeMenu(); }, cover: goOut,
    hero: () => { goOut(); $('who').querySelector(':checked')?.focus({ preventScroll: true }); },
    wear: () => { ctx.room?.extras()[0]?.act(); closeMenu(); }, nap: () => { closeMenu(); ctx.sit?.nap(); },
    room: () => { closeMenu(); ctx.room?.leave(); },
    full: () => { closeMenu(); (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen({ navigationUI: 'hide' }))?.catch?.(() => {}); },
  };
  for (const b of all) {
    b.addEventListener('click', () => { item = items.indexOf(b); GO[b.dataset.go](); });
    b.addEventListener('pointermove', e => { const n = items.indexOf(b); if (e.pointerType === 'mouse' && item !== n) pickItem(n); });
  }
  // «Straight to the flat» появляется, когда человек один раз дошёл сам
  const known = () => { const go = k => all.find(b => b.dataset.go === k), r = !!ctx.room?.on; go('hero').hidden = r; go('full').hidden = !lean || !document.fullscreenEnabled; go('full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; const x = ctx.room?.extras?.() ?? []; go('wear').hidden = !x.length; go('wear').textContent = x[0]?.menu ?? ''; go('nap').hidden = state.hero !== 'tamara'; go('room').hidden = !r; go('flat').hidden = !opts.been; items = all.filter(b => !b.hidden); };
  known();
  // ---------- за кого играем ----------
  // «моя» комната у каждого своя; эти имена читают план, подпись места и подсказки у дверей
  function naming() {
    for (const [id, door, who] of [['denis', 'dDenis', 'denis'], ['vlad', 'dVlad', 'vlados']]) {
      const mine = state.hero === who, r = PLAN.ROOMS.find(q => q.id === id), d = PLAN.OPENINGS.find(q => q.id === door);
      if (r) r.name = mine ? 'My room' : `${NAME[who]}'s room`; if (d) d.name = mine ? 'the door to my room' : `${NAME[who]}'s door`;
    }
  }
  function heroShown() {
    naming();
    for (const r of $('who').querySelectorAll('input')) r.checked = r.value === state.hero;
  }
  function setHero(h) {
    if (h === state.hero) return;
    p.leave();                             // за рулём героя не меняем: сначала выходит
    talk.close(); state.hero = opts.hero = h; heroShown(); ctx.emit('hero'); save();
  }
  $('who').addEventListener('change', e => ctx.room?.on ? ctx.room.pick(e.target.value) : setHero(e.target.value));
  // комната: герой на время, в настройки не пишем; null возвращает своего
  ctx.setHero = h => { h ??= opts.hero; if (h !== state.hero) { p.leave(); talk.close(); state.hero = h; ctx.emit('hero'); } heroShown(); };
  ctx.on('room', known);
  // ---------- реплики ----------
  // ctx.talk.say({ who, text, options, time }) -> Promise<номер варианта | 0, реплика закрыта | -1, прервана>.
  // bg: 'кто': фоновая болтовня. Показывается одна, только когда на экране тихо, и не чаще раза в 14 секунд; иначе молча пропускается (-1).
  // Имя с плюсом ('duo+', 'cards+') это беседа: следующая реплика паузы не ждёт. Важные слова (без bg) фон перебивают, он их нет. Заранее спросить: talk.free('кто').
  // options (до 4): вопрос, игрок стоит. time: слова на ходу, уходят сами. Без обоих: закрывается по E, щелчку, касанию.
  const talkBox = $('talk'), answers = talkBox.querySelector('div'), log = talkBox.querySelector('ol'), RU = Object.fromEntries(['denis', 'vlados', 'romanych', 'danych', 'natusha', 'yarik', 'tamara', 'natasha'].map((k, i) => [k, ['Денис', 'Владос', 'Романыч', 'Даныч', 'Натушка', 'Ярик', 'Тамара', 'Наташа'][i]]));
  // переписка облачками: герой игрока справа, остальные слева; остаются последние реплики
  let fadeT; const wipe = () => { clearTimeout(fadeT); talkBox.hidden = true; log.replaceChildren(); };
  function bubble(who, text) { ctx.voice?.(who, text); const li = document.createElement('li'), was = log.lastElementChild; li.dataset.who = who; if (who === RU[state.hero]) li.className = 'me'; if (who) { const b = document.createElement('b'); b.textContent = who; li.append(b); li.classList.toggle('more', was?.dataset.who === who); } li.append(text); log.append(li); while (log.children.length > 4) log.firstElementChild.remove(); }
  // слова в мужском роде, когда играют за Натушку или Тамару: и свои, и обращённые к ним
  const HER = [['Выспался!', 'Выспалась!'], ['Поспал.', 'Поспала.'], ['за кофе шёл', 'за кофе шла'], ['Я думал, это', 'Я думала, это'], ['Ты первый,', 'Ты первая,'], ['дорогой гость', 'дорогая гостья'], ['Живой!', 'Живая!'], ['гонщик', 'гонщица'], ['Молодой человек', 'Девушка'], ['Ушёл. Ну', 'Ушла. Ну'], ['Рендер подождёт', 'Работа подождёт']], her = s => /^(natusha|tamara|natasha)$/.test(state.hero) ? HER.reduce((q, [a, b]) => q.replace(a, b), s) : s;
  let hushT = 0, holder = '', line = null, freeT;                  // { done, n, left, at }: n вариантов, left секунд осталось
  function endLine(v) {
    if (!line) return;
    const { done, bg } = line; line = null; answers.replaceChildren(); talkBox.dataset.kind = 'done'; hushT = performance.now() + 14000; clearTimeout(fadeT); fadeT = setTimeout(wipe, v < 0 ? 900 : bg ? 700 : 4500); hud.classList.remove('asking');
    if (talkBox.contains(document.activeElement)) document.activeElement.blur();
    clearTimeout(freeT);                   // ждём чуть-чуть: следующий вопрос может прийти сразу, курсор не должен мигать
    if (v < 0) p.resume('talk'); else freeT = setTimeout(() => p.resume('talk'), 120);
    done(v);
  }
  const talk = ctx.talk = {
    chat(who, text) { if (holder) wipe(); holder = ''; hushT = performance.now() + 14000; clearTimeout(fadeT); bubble(who, text); talkBox.hidden = false; if (!line) { talkBox.dataset.kind = 'pass'; fadeT = setTimeout(wipe, 5000 + text.length * 60); } }, // слова живых игроков (room.js)
    get open() { return !!line; },
    get asking() { return !!line && !line.bg; },
    free: key => key.endsWith('+') && holder === key ? !line || !!line.bg : !line && talkBox.hidden && !tip.classList.contains('on') && performance.now() > hushT,
    close: () => endLine(-1),
    say({ who = '', text = '', options = [], time = 0, bg = '' }) {
      if (bg && !talk.free(bg)) return Promise.resolve(-1);
      const asked = p.pauses.has('talk'); text = her(text); if (line) { const { done } = line; line = null; done(-1); }
      if (!p.active) { wipe(); hud.classList.remove('asking'); clearTimeout(freeT); if (asked) p.resume('talk'); return Promise.resolve(-1); }
      const opt = options.slice(0, 4);
      clearTimeout(fadeT); if (bg || holder) log.replaceChildren(); holder = bg; bubble(who, text);
      answers.replaceChildren(...opt.map((t, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<kbd class="for-mouse">${i + 1}</kbd>`; b.append(t);
        b.onclick = () => answer(i); return b;
      }));
      talkBox.dataset.kind = opt.length ? 'ask' : time ? 'pass' : 'line';
      hud.classList.toggle('asking', !!opt.length); talkBox.hidden = false;
      clearTimeout(freeT); if (opt.length) p.pause('talk'); else if (asked) p.resume('talk');
      return new Promise(done => { line = { done, opt, n: opt.length, left: opt.length ? 0 : time, bg, at: performance.now() }; });
    },
  };
  const fresh = () => performance.now() - line.at < 200; // нажатие, которым начали разговор, реплику не закрывает
  const answer = i => { if (line && i < line.n && !fresh()) { bubble(RU[state.hero], line.opt[i]); endLine(i); } };
  const halted = () => [...p.pauses].some(w => w !== 'patrol'); // в сцене patrol.js игрок стоит, но реплики идут и закрываются
  const waits = () => !!line && !line.n && !line.left;   // реплика ждёт E или щелчка
  p.tap = () => { if (!waits() || fresh()) return false; endLine(0); return true; };
  talkBox.addEventListener('click', () => p.tap());
  renderer.domElement.addEventListener('click', () => { if (p.paused && !halted()) p.tap(); }); // без паузы щелчок передаёт player.js
  addEventListener('keydown', e => {
    if (e.code !== 'KeyE' || !waits() || halted() || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation(); if (!e.repeat) p.tap();
  }, true);

  $('menubtn').addEventListener('click', openMenu);
  // Одно нажатие Esc может прийти дважды: снятием захвата и клавишей
  let lastEsc = -1e9;
  function escape() {
    const now = performance.now(); if (now - lastEsc < 200) return; lastEsc = now;
    const open = boxes.find(b => !b.hidden);
    if (open) show(open, false); else if (!menu.hidden) closeMenu(); else openMenu();
  }
  ctx.on('escape', escape);

  // M: большая карта из hud.js, без него план квартиры
  const openMap = ctx.openMap = () => planBox.hidden ? show(ctx.hud?.map ? bigBox : planBox, ctx.hud?.map ? bigBox.hidden : true) : show(planBox, false);
  bigBox.querySelector('[data-map=plan]').addEventListener('click', () => { if (page === bigBox) page = planBox; show(planBox, true); shade.hidden = !page; });
  const DO = { phone: () => ctx.phone?.toggle(), plan: openMap, view: () => p.view(), set: () => show(setBox, setBox.hidden), photo: shoot };
  $('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.blur(); DO[b.dataset.do](); } });
  // Второй палец. Пока один лежит на джойстике, браузер не присылает click от другого, и кнопки на ходу молчали.
  // Поэтому на касании нажимаем сами, когда палец поднят над той же кнопкой, а запоздалый click гасим.
  let held = null, fired = -1e9; const ups = []; // ups: когда поднимались последние пальцы. При рывке кадра click опаздывает на секунды, узнаём его по этому времени
  const pressed = e => { fired = performance.now(); ups.push(e.timeStamp); if (ups.length > 12) ups.shift(); };
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const b = e.target.closest?.('#hud button, #hud #talk, #radar'); if (b && b.id !== 'brake') held = { b, id: e.pointerId, x: e.clientX, y: e.clientY };
    if (b === ask || b === talkBox) p.grab?.(e); }); // повели палец прямо с кнопки действия или с реплики: это осмотр, а не нажатие
  for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, e => {
    if (held?.id !== e.pointerId) return; const { b, x, y } = held; held = null; if ((b === ask || b === talkBox) && Math.hypot(e.clientX - x, e.clientY - y) > 14) { pressed(e); return; } if (k !== 'pointerup' || !b.isConnected || b.disabled) return;
    const r = b.getBoundingClientRect(); if (e.clientX < r.left - 12 || e.clientX > r.right + 12 || e.clientY < r.top - 12 || e.clientY > r.bottom + 12) return;
    pressed(e); b.click();
  });
  document.addEventListener('click', e => { if (e.isTrusted && e.detail > 0 && (performance.now() - fired < 450 || ups.some(t => Math.abs(e.timeStamp - t) < 40))) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  if (lean) for (const k of ['gesturestart', 'dblclick']) document.addEventListener(k, e => e.preventDefault()); // щипок и двойное касание не увеличивают страницу
  $('brake').addEventListener('pointerdown', e => { e.preventDefault(); if (p.paused) return; p.brake = true; try { $('brake').setPointerCapture(e.pointerId); } catch { /* отпущен */ } });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) $('brake').addEventListener(k, () => { p.brake = false; });
  $('brake').addEventListener('contextmenu', e => e.preventDefault());
  ask.addEventListener('click', () => { ask.blur(); p.act(); });
  addEventListener('keydown', e => {
    if (!p.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!menu.hidden) {
      const step = { ArrowDown: 1, ArrowRight: 1, KeyS: 1, ArrowUp: -1, ArrowLeft: -1, KeyW: -1 }[e.code];
      if (step) { e.preventDefault(); pickItem(item + step); return; }
      if (e.code === 'Tab') { e.preventDefault(); pickItem(item + (e.shiftKey ? -1 : 1)); return; }
      if (/Enter$/.test(e.code) && !menu.contains(document.activeElement)) { e.preventDefault(); items[item].click(); return; }
    }
    if (e.repeat) return;
    if (e.code === 'Escape') { e.preventDefault(); escape(); return; }
    if (e.code === 'KeyM' && page === bigBox) { show(bigBox, false); return; }
    if (root.classList.contains('menu')) return;
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (digit && line?.n && boxes.every(b => b.hidden)) { answer(digit[1] - 1); return; }
    if (e.code === 'KeyT') DO.phone(); else if (e.code === 'KeyM') DO.plan(); else if (e.code === 'KeyO') DO.set(); else if (e.code === 'KeyP') DO.photo();
  });

  // ---------- снимок ----------
  let shooting = false;
  const draw = () => ctx.renderFrame ? ctx.renderFrame() : renderer.render(ctx.scene, ctx.camera); // свой кадр light.js: с дымкой
  function shoot() {
    if (shooting) return; shooting = true;
    document.body.classList.add('shooting'); ctx.emit('shoot');
    const rs = ctx.renderScale; if (rs) ctx.renderScale = 1; // снимок в полном разрешении
    const before = renderer.getPixelRatio(), wanted = Math.max(before, Math.min(devicePixelRatio || 1, 2));
    setRatio(wanted); draw();
    const done = () => { document.body.classList.remove('shooting'); shooting = false; };
    renderer.domElement.toBlob(blob => {
      if (!blob) { done(); return; }
      const d = new Date(), z = n => String(n).padStart(2, '0');
      const name = `bastionna-13-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.jpg`;
      const url = URL.createObjectURL(blob), file = new File([blob], name, { type: 'image/jpeg' });
      const flash = document.createElement('div'); flash.id = 'flash';
      const card = document.createElement('figure'); card.id = 'print';
      card.innerHTML = '<img alt=""><figcaption>Photo saved</figcaption>'; card.firstChild.src = url;
      document.body.append(flash, card);
      const download = () => { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); };
      // на телефоне системное окно «Поделиться» умеет класть снимок в «Фото»
      if (p.touch && navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') download(); });
      else download();
      setTimeout(() => { flash.remove(); card.remove(); done(); }, 3000);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, 'image/jpeg', 0.93);
    if (rs) ctx.renderScale = rs;
    setRatio(before); draw();
  }

  // ---------- где мы ----------
  const S = PLAN.STAIR, B = PLAN.BALCONY, D = PLAN.BLD;
  const inside = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  function where() {
    const { x, y, z } = p; if (ctx.dacha?.here) return 'Dacha'; if (ctx.hud?.inGarden()) return 'Botanical garden';
    if (Math.abs(y - PLAN.YF) < 0.6) {
      const r = PLAN.ROOMS.find(q => inside(q, x, z));
      if (r && !opts.been) { opts.been = true; known(); save(); }
      if (r) return PLAN.ROOMS.find(q => q.id === r.part)?.name ?? r.name;
      if (inside(B, x, z)) return B.name;
      if (inside({ x0: S.x0, x1: S.x1 + 0.4, z0: S.zl - 0.2, z1: S.z1 }, x, z)) return 'Fifth floor';
    }
    if (x > S.x0 - 0.3 && x < S.x1 + 0.3 && z > S.z0 && z < S.z1 + 0.3) return 'Stairwell';
    if (y < (ctx.groundAt?.(x, z) ?? 0) + 1.2 && (z < D.z0 - 0.3 || z > D.z1 + 0.3 || x < D.x0 || x > D.x1)) return z > D.z1 ? 'Street' : 'Courtyard';
    return null;
  }
  let here = null, placeT;
  function announce(name) {
    here = name; place.textContent = name; place.classList.add('on');
    clearTimeout(placeT); placeT = setTimeout(() => place.classList.remove('on'), 2600);
  }

  // ---------- план ----------
  const canvas = planBox.querySelector('canvas'), g = canvas.getContext('2d'), base = document.createElement('canvas');
  const css = getComputedStyle(root), INK = css.getPropertyValue('--ink').trim(), SOFT = css.getPropertyValue('--ink-soft').trim(),
    PAPER = css.getPropertyValue('--paper').trim(), PENCIL = css.getPropertyValue('--pencil').trim();
  const F = (px, st = '') => `${st} ${px}px "PT Sans","Trebuchet MS","Segoe UI",Roboto,sans-serif`, FI = px => `italic ${px}px "PT Serif",Georgia,"Noto Serif",serif`;
  const m2 = n => n.toFixed(2), m1 = n => (n + 1e-9).toFixed(1);
  const X0 = 1.10, X1 = 10.18, Z0 = B.z0 - 0.1, Z1 = D.z1;
  let map = null; // {k, ox, oy, w, h, dpr}
  const px = x => map.ox + (x - X0) * map.k, py = z => map.oy + (z - Z0) * map.k;

  function drawPlan() {
    const aw = innerWidth - 52, ah = innerHeight - 52, low = ah < 520 && aw > ah * 1.2, side = low ? 230 : 0;
    const k = Math.min((aw - 16 - side) / (X1 - X0), (ah - 16) / (Z1 - Z0), 58), dpr = Math.min(devicePixelRatio || 1, 3);
    const w = Math.round((X1 - X0) * k + 16 + side), h = Math.round((Z1 - Z0) * k + 16);
    map = { k, ox: 8, oy: 8, w, h, dpr };
    for (const c of [canvas, base]) { c.width = w * dpr; c.height = h * dpr; }
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    const c = base.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rect = (x0, z0, x1, z1) => c.fillRect(px(x0), py(z0), (x1 - x0) * k, (z1 - z0) * k);
    c.fillStyle = PAPER; c.fillRect(0, 0, w, h);
    // стены: наружные достраиваем вокруг комнат, внутренние берём из WALLS
    const R = PLAN.ROOMS, xs = Math.min(...R.map(r => r.x0));
    c.fillStyle = INK;
    for (const r of R) {
      if (r.z0 < 1) rect(r.x0 - (r.x0 === xs ? xs - X0 : 0.12), 0, r.x1 + 0.12, r.z0);
      if (r.z1 > D.z1 - 1) rect(r.x0 - 0.12, r.z1, r.x1 + 0.38, D.z1);
      if (r.x0 === xs) rect(X0, r.z0 - (r.z0 < 1 ? r.z0 : 0.1), xs, r.z1 + (r.z1 > 6 ? 0.38 : 0.1));
    }
    for (const q of PLAN.WALLS) q.axis === 'x' ? rect(q.a[0], q.u[0] - (q.u[0] < 1 ? 0.51 : 0), q.a[1], q.u[1] + (q.u[1] > 12 ? 0.51 : 0)) : rect(q.u[0], q.a[0], q.u[1], q.a[1]);
    // балкон
    c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(px(B.x0), py(B.z0), (B.x1 - B.x0) * k, (B.z1 - B.z0) * k);
    // проёмы
    for (const o of PLAN.OPENINGS) {
      if (o.join) continue;
      const X = o.axis === 'x', [a0, a1] = o.a, [u0, u1] = o.u;
      c.fillStyle = PAPER; X ? rect(a0, u0, a1, u1) : rect(u0, a0, u1, a1);
      c.strokeStyle = INK; c.lineWidth = 1;
      if (o.win && !o.door) {
        for (const t of [0, 0.35, 0.65, 1]) { const a = a0 + (a1 - a0) * t; c.beginPath(); c.moveTo(px(u0), py(a)); c.lineTo(px(u1), py(a)); c.stroke(); }
      } else if (o.door) {
        const L = u1 - u0, hu = o.hinge ? u1 : u0, du = o.hinge ? -1 : 1, s = o.swing > 0 ? 1 : -1, a = s > 0 ? a1 : a0;
        const P = (q, u) => X ? [px(q), py(u)] : [px(u), py(q)];
        c.beginPath(); c.moveTo(...P(a, hu)); c.lineTo(...P(a + s * L, hu));
        for (let i = 1; i <= 12; i++) { const f = i / 12 * Math.PI / 2; c.lineTo(...P(a + s * L * Math.cos(f), hu + du * L * Math.sin(f))); }
        c.globalAlpha = 0.45; c.stroke(); c.globalAlpha = 1;
      }
    }
    // подписи; что не помещается, получает номер и строку в легенде
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const legend = [], big = clamp(k * 0.36, 11, 16);
    const put = (q, x, y) => { c.strokeStyle = PAPER; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeText(q, x, y); c.fillText(q, x, y); }; // дуги дверей не режут буквы
    const lines = r => [r.name, `${m2(r.x1 - r.x0)} × ${m2(r.z1 - r.z0)} m`, `${m1(PLAN.area(r.id))} m²`];
    for (const r of R) {
      const rw = (r.x1 - r.x0) * k, rh = (r.z1 - r.z0) * k, cx = px((r.x0 + r.x1) / 2), cy = py((r.z0 + r.z1) / 2);
      if (r.part) {
        c.font = F(11); const t = `${m2(r.x1 - r.x0)} × ${m2(r.z1 - r.z0)}`;
        const tw = c.measureText(t).width, turn = tw > rw - 4;
        if (tw < (turn ? rh : rw) - 4 && (turn ? rw : rh) > 14) { c.save(); c.translate(cx, cy); if (turn) c.rotate(-Math.PI / 2); c.fillStyle = SOFT; c.fillText(t, 0, 0); c.restore(); }
        continue;
      }
      const t = lines(r); let rows = [t[0]], s = big;
      const wide = () => { c.font = F(s, 'bold'); let m = Math.max(...rows.map(q => c.measureText(q).width)); c.font = F(s * 0.88); return Math.max(m, c.measureText(t[1]).width); };
      while (s > 11 && (wide() > rw - 8 || (rows.length + 2) * s * 1.3 > rh - 4)) s -= 0.5;
      if (wide() > rw - 8 && t[0].includes(' ')) rows = t[0].split(/ (?=\S+$)/);
      if (wide() > rw - 8 || (rows.length + 2) * s * 1.3 > rh - 4) {
        legend.push(r); c.fillStyle = INK; c.font = F(clamp(k * 0.5, 13, 20), 'bold'); c.fillText(legend.length, cx, cy); continue;
      }
      const all = [...rows, t[1], t[2]];
      all.forEach((q, i) => { c.font = i < rows.length ? F(s, 'bold') : F(s * 0.88); c.fillStyle = i < rows.length ? INK : SOFT; put(q, cx, cy + (i - (all.length - 1) / 2) * s * 1.3); });
    }
    c.fillStyle = SOFT; c.font = F(Math.max(11, big * 0.82)); c.fillText(B.name, px((B.x0 + B.x1) / 2), py((B.z0 + B.z1) / 2));
    // пустое место соседней квартиры отдано заголовку и легенде
    const lx = low ? px(X1) + 18 : px(X0) + 4; let ly = low ? py(0) + 14 : py(7.75);
    c.textAlign = 'left'; c.fillStyle = INK; c.font = FI(clamp(k * 0.62, 20, 30)); c.fillText('Floor plan', lx, ly);
    ly += clamp(k * 0.7, 23, 32); c.fillStyle = SOFT; c.font = F(clamp(k * 0.36, 12, 16)); c.fillText(`${m1(PLAN.totalArea())} m² without the balcony`, lx, ly);
    const fs = clamp(k * 0.32, 11.5, 14); ly += fs * 2.1;
    legend.forEach((r, i) => {
      const t = lines(r);
      c.fillStyle = INK; c.font = F(fs, 'bold'); c.fillText(`${i + 1}  ${t[0]}`, lx, ly);
      c.fillStyle = SOFT; c.font = F(fs); c.fillText(`${t[1]}, ${t[2]}`, lx + fs * 1.15, ly + fs * 1.2); ly += fs * 2.7;
    });
    drawMe();
  }
  function drawMe() {
    const { dpr, w, h } = map; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = clamp(px(p.x), 9, w - 9), y = clamp(py(p.z), 9, h - 9);
    g.save(); g.translate(x, y); g.rotate(-p.yaw);
    g.fillStyle = PENCIL; g.globalAlpha = 0.18; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 30, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.fill();
    g.globalAlpha = 1; g.strokeStyle = PAPER; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); g.stroke(); g.restore();
  }

  // ---------- обложка: живой кадр внутри фотографии ----------
  const shot = cover.querySelector('.shot');
  function layoutCover() {
    if (p.active || ctx.lobby) return;
    const w = innerWidth, h = innerHeight, r = shot.getBoundingClientRect();
    ctx.camera.setViewOffset(w, h, w / 2 - (r.left + r.right) / 2, h / 2 - (r.top + r.bottom) / 2, w, h);
  }
  let entering = null, inT = [];
  function goIn() {
    if (p.active) return; const to = back; resumed();
    const v = ctx.camera.view; entering = ctx.lobby ? null : { t: 0, x: v?.offsetX ?? 0, y: v?.offsetY ?? 0 };
    p.active = true; ctx.emit('cover', false); p.touch = root.classList.contains('touch');
    if (to) { p.touch = true; p.warp(to.x, to.y, to.z, to.yaw, to.pitch); }
    p.tall(); cover.classList.add('gone'); hud.hidden = false; enter.blur(); p.lock();
    if (p.touch && !opts.taught) { opts.taught = true; save(); setTimeout(() => p.active && hint('Left thumb walks, right thumb looks around. Double tap to jump', 7), 1600); }
    inT = [setTimeout(() => { cover.hidden = true; }, 950), setTimeout(() => { here = null; }, 900)];
  }
  function goOut() {                        // обратно на обложку: снова угол дома, путь с начала
    inT.forEach(clearTimeout); entering = null; page = null;
    talk.close(); p.active = false; forget(); showMenu(false); ctx.emit('restart'); p.resume('menu'); p.respawn('start');
    hud.hidden = true; ask.hidden = true; label = null; place.classList.remove('on');
    cover.hidden = false; cover.classList.add('still'); cover.classList.remove('gone'); layoutCover(); ctx.emit('cover', true);
    requestAnimationFrame(() => cover.classList.remove('still'));
    if (!p.touch) enter.focus({ preventScroll: true, focusVisible: false });
  }
  enter.addEventListener('click', goIn);
  // «Continue» после обрыва: кнопка входа возвращает на место, рядом можно начать сначала
  const anew = document.createElement('button'); anew.id = 'anew'; anew.className = 'quiet'; anew.type = 'button'; anew.textContent = 'Start from the beginning'; anew.hidden = !back; enter.after(anew);
  function resumed() { back = null; anew.hidden = true; enter.textContent = 'Start'; }
  if (back) enter.textContent = 'Continue';
  anew.addEventListener('click', () => { resumed(); goIn(); });

  let tipT, tipped = false, drove = false;
  const LOOK = tip.textContent, hint = (text, s) => { clearTimeout(tipT); tip.textContent = text; tip.classList.add('on'); tipT = setTimeout(() => tip.classList.remove('on'), s * 1000); }; ctx.hint = hint;
  const pointer = () => {
    root.classList.toggle('touch', p.touch);
    clearTimeout(tipT); tip.classList.remove('on');
    if (!tipped && p.active && !p.touch && !p.locked() && !p.paused) tipT = setTimeout(() => {
      if (p.locked() || p.paused || p.touch || p.ride) return;
      tipped = true; hint(LOOK, 5);
    }, 700);
  };
  ctx.on('pointer', pointer);

  // ---------- если браузер закрыл вкладку или отобрал графику ----------
  // Раз в две секунды пишем, где стоим. Вышли сами (меню, перезагрузка, закрыли страницу): запись убираем.
  let lost = false, kept = null, shownAt = -1e9;
  const note = () => { if (!kept || !p.active) return; try { localStorage.setItem(RUN, JSON.stringify({ ...kept, bg: document.hidden || performance.now() - shownAt < 4000, t: Date.now() })); } catch { /* закрыто */ } };
  const forget = () => { kept = null; if (!lost) try { localStorage.removeItem(RUN); } catch { /* закрыто */ } };
  if (lean) {
    setInterval(() => { if (lost || document.hidden || !p.active) return;
      const home = ctx.artistsMotion;
      if (home?.inside(p)) {
        // При Continue этажи ещё не построены. Возвращаемся на землю лицом к двери.
        const { x, y, z } = home.wait;
        if (!p.free(x, z, y)) return forget();
        const [dx, , dz] = ctx.artistsEntry.position;
        kept = { x, y, z, yaw: Math.atan2(x - dx, z - dz), pitch: 0 };
      } else if (!p.ride && !p.sit && p.grounded && !ctx.places?.here && !ctx.dacha?.here && !p.pauses.has('patrol') && !p.pauses.has('place') && p.free(p.x, p.z, p.y)) kept = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch };
      note(); }, 2000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) shownAt = performance.now(); if (!lost) note(); });
    addEventListener('pagehide', e => { if (!e.persisted) forget(); });
  }
  renderer.domElement.addEventListener('webglcontextlost', () => {
    note(); lost = true; let again = 0; try { again = +sessionStorage.getItem('kvartira.lost') || 0; sessionStorage.setItem('kvartira.lost', Date.now()); } catch { again = Date.now(); }
    if (lean && Date.now() - again > 60000) { location.reload(); return; } // один раз открываем заново сами, на обложке будет Continue
    window.coverFail?.('The browser stopped the graphics, most likely it ran out of memory. Close some tabs and try again.', true);
  });

  // ---------- кадр ----------
  let shown = 0, label = null, stickOn = null, riding = false;
  ctx.updaters.push(dt => {
    if (shown < 3 && ctx.ready && ++shown === 3) { // первые кадры отрисованы, шейдеры собраны
      cover.className = 'ready'; setTimeout(loaded, 3000); enter.disabled = false; ctx.emit('cover', true); enter.focus({ preventScroll: true, focusVisible: false });
    }
    if (!p.active) return;
    watch(performance.now());
    if (entering) {
      entering.t = Math.min(1, entering.t + dt / 0.9); const e = (1 - entering.t) ** 2;
      if (entering.t < 1) ctx.camera.setViewOffset(innerWidth, innerHeight, entering.x * e, entering.y * e, innerWidth, innerHeight);
      else { ctx.camera.clearViewOffset(); entering = null; }
    }
    if (riding !== !!p.ride) {
      riding = !!p.ride; root.classList.toggle('riding', riding); $('brake').textContent = p.ride?.hit ?? 'Brake'; root.classList.toggle('gaming', !!p.ride?.hit);
      if (!riding) { if (tip.textContent !== LOOK) tip.classList.remove('on'); } else if (!drove && !p.touch && !p.ride.film) { drove = !ctx.drive?.seat; hint(p.ride.tip ?? (drove ? 'W S drive, A D steer, Space handbrake, V view, E get out' : 'V view, E get out'), drove ? 8 : 4); }
    }
    // подсказка
    if (line?.left && !halted() && (line.left -= dt) <= 0) endLine(0);
    const t = p.target && !waits() ? (typeof p.target.label === 'function' ? p.target.label() : p.target.label) : riding && !p.ride.film && p.touch && !p.paused && !line ? p.ride.out ?? 'Get out' : null, text = t && `${p.touch ? '' : 'E'}|${t}`;
    ask.classList.toggle('off', riding && !p.target); // на ходу и там, где не выйти, кнопка бледная
    if (text !== label) {
      label = text; ask.hidden = !t; dot.classList.toggle('on', !!t);
      if (t) { ask.textContent = t; if (!p.touch) ask.insertAdjacentHTML('afterbegin', '<kbd>E</kbd>: '); }
    }
    if (!entering) { const w = where(); if (w && w !== here) announce(w); }
    // кружок джойстика стоит на месте в углу, двигается только ручка: направление считается от точки, где лёг палец
    const s = p.stick, on = s.id !== null;
    if (on !== stickOn) { stickOn = on; stick.classList.toggle('on', on); if (!on) { knob.style.transform = ''; stick.classList.remove('run'); } }
    if (on) stick.classList.toggle('run', s.run > .3);
    if (on) knob.style.transform = `translate(${s.x * (36 + s.run * 16)}px,${s.y * (36 + s.run * 16)}px)`;
    if (!planBox.hidden) drawMe();
  });

  heroShown(); setQuality(opts.quality); fillPresets(); sync(); layoutCover();
  const preset = state.preset; ctx.emit('state'); state.preset = preset;
}
