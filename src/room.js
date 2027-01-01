import voicechat from './voicechat.js';

// КОМНАТА: игра вшестером. Хост это вкладка одного из игроков, остальные соединяются с ней напрямую (WebRTC).
// Чтобы браузеры нашли друг друга, нужен посредник PeerJS; он подгружается на готовой обложке.
// Слово-пароль никуда не уходит: из него считаются адрес комнаты и ответ на загадку хоста.
// Общее для всех: где кто стоит, сидит и куда смотрит, кофе и сигарета в руке, чат, время суток, лампы, двери, Mini, белый бус и тревога.
// Mini: положение шлёт тот, кто за рулём. Бус и тревогу ведёт хост. Квесты друга и касса магазина у каждого свои.
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const VER = 8, HEROES = ['denis', 'vlados', 'romanych', 'danych', 'natusha', 'yarik', 'tamara', 'natasha'], COLOR = { denis: '#ffd27a', vlados: '#7db7ff', romanych: '#b9e07a', danych: '#ff9fb0', natusha: '#c9a2ff', yarik: '#7fe0d0', tamara: '#ff8a5c', natasha: '#f2dc9b' }, MIN = 5, SAYMAX = 160;
const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : null;
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export default function room(ctx) {
  const p = ctx.player, state = ctx.state, { camera, THREE } = ctx, $ = id => document.getElementById(id); if (!p || !ctx.uiReady || ctx.query.has('cam')) return;
  const name = h => ctx.heroes?.[h]?.name ?? h, ru = h => ctx.heroes?.[h]?.ru ?? h, now = () => performance.now();
  let voice;
  let peer = null, mode = '', me = '', word = '', link = null, retry = 0, tries = 0;  // mode: '' | 'wait' | 'host' | 'join'
  const guests = new Set(), taken = new Map(), others = new Map();                      // taken: герой -> соединение (у хоста; null это он сам)
  const R = ctx.room = { get on() { return mode === 'host' || mode === 'join'; }, get mode() { return mode; }, get me() { return me; }, get slot() { return R.on ? [0, 1.3, -1.3, 2.6, -2.6, 3.9, -3.9, 5.2][HEROES.indexOf(me)] ?? 0 : 0; }, taken: () => [...taken.keys()], pick, leave: () => stop(''), host: w => open(w, true), join: w => open(w, false), others,
    marks: () => [...others.values()].filter(o => o.seen).map(o => ({ x: o.x, z: o.z, icon: 'dot', color: COLOR[o.h], text: o.h === 'danych' ? 'Dn' : name(o.h)[0], far: true, name: name(o.h) })) };

  // ---------- Mini на всех ----------
  // поза в пакете p: 0 идёт, больше нуля сидит (высота сиденья), -1 за рулём, -2..-4 пассажир
  const V = { q: [], off: null, by: null, parked: true }, idx = h => HEROES.indexOf(h), ridersOf = () => [...others.values()].filter(o => o.seen && o.pose < 0);
  R.car = { at: i => ridersOf().filter(o => o.pose === -1 - i).sort((a, b) => idx(a.h) - idx(b.h))[0]?.h ?? null, driver: () => R.car.at(0), seats: () => new Set(ridersOf().map(o => -1 - o.pose)), first: h => idx(h) < idx(me), sync };
  function wheel(h, d) { const t = d[5], lag = now() - t; if (V.by !== h) { V.by = h; V.off = null; V.q.length = 0; } if (V.off === null || lag < V.off || lag > V.off + 3000) V.off = lag; else V.off += Math.min(.5, (lag - V.off) * .01); const b = V.q.at(-1); if (b && t <= b.t) return; V.q.push({ t, x: d[0], z: d[1], yaw: d[2], speed: d[3], steer: d[4], end: !!d[6] }); if (V.q.length > 30) V.q.shift(); V.parked = false; V.at = now(); }
  function sync(dt) { const D = ctx.drive, q = V.q; if (!D || V.parked || D.on && !D.seat) return; const t = now(), at = t - V.off - 160; while (q.length > 1 && q[1].t <= at) q.shift(); const a = q[0]; if (!a) return; const b = q[1] ?? a, k = b === a ? 1 : Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t)));
    if (a.end && q.length < 2 || t - V.at > 2500 && !(V.by && others.get(V.by)?.seen && others.get(V.by).pose === -1)) { const l = q.at(-1); V.parked = true; q.length = 0; D.rest(l.x, l.z, l.yaw); return; }
    const L = (u, v) => u + (v - u) * k, ahead = b === a ? Math.min(.25, Math.max(0, (at - a.t) / 1000)) * a.speed : 0; D.follow({ x: L(a.x, b.x) + Math.sin(a.yaw) * ahead, z: L(a.z, b.z) + Math.cos(a.yaw) * ahead, yaw: a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * k, speed: L(a.speed, b.speed), steer: L(a.steer, b.steer) }, dt); }
  const vec = (d, n) => Array.isArray(d) && d.length === n && d.every(v => typeof v === 'number' && isFinite(v)) && d;
  const carNow = () => { const D = ctx.drive; return D ? [r2(D.x), r2(D.z), r3(D.yaw)] : null; };
  // бус и тревога: говорит хост
  R.got = h => { if (mode === 'host') send(taken.get(h), { t: 'got' }); }; R.knock = () => { if (mode === 'host') all({ t: 'knock' }); };
  R.alarm = (on, drill) => { if (mode === 'host') all({ t: 'a', on: !!on, drill: !!drill }); else if (mode === 'join' && on) { if (!ctx.alarm?.on) send(link, { t: 'a', on: true, drill: true }); } };

  // ---------- обложка ----------
  const enter = $('enter');
  enter.insertAdjacentHTML('afterend', `<button id="together" type="button">Play with friends</button>
    <form id="room" hidden autocomplete="off"><label for="word">Room password</label><input id="word" type="text" maxlength="40" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="At least ${MIN} characters">
    <div><button type="button" data-r="host">Host</button><button type="submit" data-r="join">Join</button><button type="button" data-r="back" class="quiet">Back</button></div></form>
    <p id="roomline" role="status" hidden><span></span><button type="button" class="quiet">Leave the room</button></p>`);
  const form = $('room'), field = $('word'), line = $('roomline'), text = line.firstElementChild, quit = line.lastElementChild, together = $('together');
  const paint = (msg, bad) => { const busy = mode === 'wait'; form.hidden = R.on || form.dataset.open !== '1'; together.hidden = R.on || !form.hidden; for (const b of form.querySelectorAll('button:not(.quiet)')) b.disabled = busy; field.disabled = busy;
    enter.hidden = !R.on && !form.hidden; $('who').hidden = !R.on && !form.hidden; document.documentElement.classList.toggle('room', R.on); quit.hidden = !R.on;
    const message = $('publicMessage');
    message.textContent = !R.on && form.hidden ? msg ?? '' : '';
    message.classList.toggle('bad', !!bad);
    if (!R.on && form.hidden) msg = '';
    if (R.on && !msg) msg = `${mode === 'host' ? 'Your room is open. Keep this tab open' : 'You are in the room'}. ${taken.size} of ${HEROES.length} here`; text.textContent = msg ?? ''; line.hidden = !msg; line.classList.toggle('bad', !!bad);
    for (const r of $('who').querySelectorAll('input')) { const l = r.closest('label'), h = r.value; l.hidden = false; r.disabled = R.on && taken.has(h) && h !== me; if (R.on) r.checked = h === me; } publicMenu(); };
  together.addEventListener('click', () => { form.dataset.open = '1'; paint(); field.focus(); });
  form.addEventListener('click', e => { const k = e.target.dataset?.r; if (k === 'host') open(field.value, true); if (k === 'back') { stop(''); form.dataset.open = ''; paint(); } });
  form.addEventListener('submit', e => { e.preventDefault(); if (mode !== 'wait') open(field.value, false); });
  for (const t of ['keydown', 'keyup']) form.addEventListener(t, e => e.stopPropagation());
  quit.addEventListener('click', () => stop(''));

  // Открытые комнаты: адреса не пересекаются с адресами по паролю.
  const slots = Array.from({ length: 6 }, (_, i) => 'bastionna13-open-' + VER + '-' + i);
  const valid = r => Array.isArray(r) && r.length > 0 && r.length <= HEROES.length &&
    new Set(r).size === r.length && [...r].every(h => HEROES.includes(h));
  const panel = $('publicRooms'), list = $('roomList'), status = $('roomStatus'), choices = $('choices'), cancel = $('cancelRoom');
  let selected = null, publicRoom = false, wanted = '', scan = null, visible = false, deadline;
  const button = (box, click) => {
    const b = document.createElement('button'); b.type = 'button'; b.onclick = click; box.append(b); return b;
  };
  const rows = slots.map(id => {
    const b = button(list, () => { selected = id; paint(); choose(b.roster); });
    b.hidden = true; return b;
  });
  function choose(r) {
    choices.replaceChildren();
    for (const h of HEROES) {
      const b = button(choices, () => open('', false, selected, h));
      b.textContent = name(h); b.disabled = r.includes(h); b.dataset.hero = h;
      if (b.disabled) b.setAttribute('aria-label', name(h) + ', taken');
    }
    const first = choices.querySelector(':enabled');
    if ($('publicMessage').textContent) first?.setAttribute('aria-describedby', 'publicMessage');
    first?.focus();
  }
  choices.onkeydown = e => {
    if (!/^Arrow/.test(e.code)) return;
    e.preventDefault(); const free = [...choices.querySelectorAll(':enabled')];
    free[(free.indexOf(e.target) + (/Left|Up/.test(e.code) ? -1 : 1) + free.length) % free.length]?.focus();
  };
  $('createRoom').onclick = () => open('', true, slots[0]);
  cancel.onclick = () => { stop(''); enter.focus(); };
  function publicMenu() {
    const picking = !!selected, busy = publicRoom && mode === 'wait';
    panel.hidden = R.on || !form.hidden;
    if (picking || busy) together.hidden = enter.hidden = $('who').hidden = true;
    $('browseRooms').hidden = picking || busy;
    $('pickRoom').hidden = !picking || busy;
    cancel.hidden = !picking && !busy;
    if (busy) cancel.focus();
    refresh();
  }
  function showRooms(results) {
    let found = false;
    rows.forEach((b, i) => {
      const r = results?.[i]; b.roster = r; b.hidden = !r;
      if (!r) return;
      found = true; const free = HEROES.length - r.length;
      b.disabled = !free;
      const label = 'Room ' + (i + 1) + ' · ' + r.map(name).join(', ') + ' · ' + (free ? 'Join' : 'Full');
      if (b.textContent !== label) b.textContent = label;
    });
    const s = found ? '' : results === undefined ? 'Searching…' : results?.every(r => r === null) ? 'No open rooms' : 'Room list unavailable';
    if (status.textContent !== s) status.textContent = s;
  }

  // Один посредник на всю обложку. В каждом круге ждём все шесть ответов.
  function endScan() {
    const s = scan; if (!s) return; scan = null;
    clearTimeout(s.timer); for (const finish of s.pending.values()) finish();
    s.peer?.destroy();
  }
  function refresh() {
    if (!visible || document.hidden || p.active || mode || selected || !form.hidden) return endScan();
    if (scan) return;
    if (navigator.onLine === false) return showRooms(null);
    showRooms();
    const s = scan = { pending: new Map() };
    function failed() {
      if (scan !== s) return;
      endScan(); showRooms(null);
      const pause = scan = { pending: new Map() };
      pause.timer = setTimeout(() => { if (scan === pause) { scan = null; refresh(); } }, 30000);
    }
    function probe(id) {
      return new Promise(resolve => {
        let c;
        const timer = setTimeout(() => finish(), 4500);
        function finish(r) {
          if (s.pending.get(id) !== finish) return;
          s.pending.delete(id); clearTimeout(timer); c?.close(); resolve(r);
        }
        s.pending.set(id, finish);
        try {
          c = s.peer.connect(id, { label: 'list', serialization: 'json' });
          c.on('data', m => finish(m?.v === VER && valid(m.r) ? m.r : undefined));
          c.on('close', () => finish()); c.on('error', () => finish());
        } catch { finish(); }
      });
    }
    async function round() {
      if (scan !== s) return;
      clearTimeout(s.timer);
      const results = await Promise.all(slots.map(probe));
      if (scan !== s) return;
      showRooms(results); s.timer = setTimeout(round, 12000);
    }
    s.timer = setTimeout(failed, 12000);
    lib().then(() => {
      if (scan !== s) return;
      const P = s.peer = new window.Peer({ debug: 0 });
      P.on('open', round); P.on('disconnected', failed); P.on('close', failed);
      P.on('connection', c => c.close()); P.on('call', c => c.close());
      P.on('error', e => {
        if (e?.type !== 'peer-unavailable') return failed();
        // PeerJS пишет адрес отсутствующего узла в конце сообщения.
        const id = slots.find(k => typeof e.message === 'string' && e.message.endsWith(k));
        s.pending.get(id)?.(null);
      });
    }).catch(failed);
  }
  ctx.on('cover', on => { visible = on; refresh(); });
  document.addEventListener('visibilitychange', refresh);
  addEventListener('offline', () => { endScan(); showRooms(null); });
  addEventListener('online', refresh);
  addEventListener('pagehide', () => { endScan(); if (mode) stop('', true); });
  addEventListener('pageshow', e => { if (e.persisted) paint(); else refresh(); });

  // Опрос не попадает в гости и никогда не получает состояние игры.
  const probes = new Map();
  function answer(c) {
    if (probes.size >= 12) return c.close();
    function done() {
      if (!probes.has(c)) return;
      clearTimeout(probes.get(c)); probes.delete(c); c.close();
    }
    probes.set(c, setTimeout(done, 5000));
    c.on('error', done); c.on('close', done);
    c.on('open', () => {
      if (!probes.has(c)) return;
      send(c, { v: VER, r: R.taken() });
      if (probes.has(c)) { clearTimeout(probes.get(c)); probes.set(c, setTimeout(done, 600)); }
    });
  }

  // ---------- соединение ----------
  let libP = null; const lib = () => libP ??= new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = () => ok(); s.onerror = () => { libP = null; s.remove(); no(new Error('lib')); }; document.head.append(s); });
  let turn = 0;                            // номер попытки: ответы от прошлой не слушаем
  async function open(w, host, slot, hero) {
    if (!slot) {
      w = String(w ?? '').normalize('NFC').trim().toLowerCase(); if ([...w].length < MIN) return paint(`The password needs at least ${MIN} characters`, true);
      if (!crypto?.subtle) return paint('Rooms only work on the https address of the site', true);
    }
    stop('', true); const my = ++turn; mode = 'wait'; word = w; tries = 0;
    publicRoom = !!slot; wanted = hero; selected = host ? null : slot;
    paint(host ? 'Opening the room' : 'Looking for the room');
    const t = deadline = setTimeout(() => { if (my === turn && mode === 'wait') stop(host ? 'The server that connects players does not answer. Try again' : 'Could not connect. The room may be closed, or your network blocks direct connections', false, true); }, 20000);
    let id, P;
    try {
      const [hash] = await Promise.all([slot ? null : hex('bastionna13/room/' + w), lib()]);
      if (my !== turn) return;
      id = slot || 'bastionna13-' + hash.slice(0, 32);
      P = peer = host ? new window.Peer(id, { debug: 0 }) : new window.Peer({ debug: 0 });
    } catch { if (my === turn) stop('Could not reach the server that connects players. Try again', false, true); return; }
    P.on('open', () => { if (my !== turn) return; tries = 0; if (host) { if (mode !== 'wait') return; clearTimeout(t); mode = 'host'; claim(null, HEROES.includes(state.hero) ? state.hero : 'denis'); start(); } else if (!link) try { call(P, id, my, t); } catch { stop('Could not connect to the room', false, true); } });
    P.on('call', c => my === turn && voice ? voice.answer(c) : c.close());
    P.on('connection', c => { if (my !== turn || !host || mode !== 'host') return c.close();
      if (c.label === 'list') return slot ? answer(c) : c.close();
      if ((c.label === 'public') !== !!slot) return c.close();
      greet(c); });
    P.on('disconnected', () => { if (my !== turn || P.destroyed) return; clearTimeout(retry); if (R.on) retry = setTimeout(() => { if (my === turn && !P.destroyed && P.disconnected) try { P.reconnect(); } catch { /* в следующий раз */ } }, Math.min(30000, 2000 * 2 ** tries++)); });  // игра идёт напрямую и без посредника, он нужен новым гостям
    P.on('error', e => { if (my !== turn) return; const k = e?.type;
      if (slot && mode === 'wait') {
        if (host && k === 'unavailable-id') {
          const next = slots[slots.indexOf(slot) + 1];
          return next ? open('', true, next) : stop('All open room slots are in use. Try again later', false, true);
        }
        return stop(k === 'peer-unavailable' ? 'This room has closed' : 'Could not connect. Try again', false, true);
      }
      if (k === 'unavailable-id' && mode === 'wait') stop('A room with this password is already open. Press Join instead', false, true); else if (k === 'peer-unavailable' && mode === 'wait') stop('No open room with this password. Ask the host to open it first', false, true); else if (mode === 'wait') stop('Could not reach the server that connects players. Try again', false, true); });
  }
  const send = (c, m) => { if (c?.open) try { c.send(m); } catch { /* закрывается */ } };
  const all = (m, but) => { for (const c of guests) if (c !== but && c.hero) send(c, m); };

  R.chess = d => mode === 'host' ? all({ t: 'chess', d }) : send(link, { t: 'chess', d });
  // гость
  function call(P, id, my, t) { const c = link = P.connect(id, { ...(publicRoom ? { label: 'public' } : {}), reliable: true, serialization: 'json' }); c.last = now();
    if (publicRoom) c.on('open', () => { if (my === turn) send(c, { t: 'join', voice: true, v: VER, hero: wanted }); });
    c.on('error', () => { if (my === turn) stop('Lost the connection to the host', false, true); });
    c.on('data', async m => { if (my !== turn || !m || typeof m !== 'object') return; c.last = now();
      if (publicRoom && mode === 'wait' && m.t === 'taken' && valid(m.r) && m.r.includes(wanted) && m.r.length < HEROES.length) {
        const id = selected; stop('', true); selected = id; paint('That hero was just taken. Choose another', true); choose(m.r); return;
      }
      if (!publicRoom && mode === 'wait' && m.t === 'nonce' && typeof m.n === 'string' && /^[0-9a-f]{16,32}$/.test(m.n)) { if (m.v !== VER) return stop('The host has another version of the game. Both should reload the page', false, true); const h = await hex(`bastionna13/key/${word}/${m.n}`); if (my === turn) send(c, { t: 'key', voice: true, h, hero: HEROES.includes(state.hero) ? state.hero : 'denis' }); }
      else if (m.t === 'full') stop('The room is full', false, true);
      else if (m.t === 'you' && valid(m.r) && m.r.includes(m.h) && (!publicRoom || mode !== 'wait' || m.h === wanted)) { const first = mode === 'wait'; me = m.h; if (first) { clearTimeout(t); selected = null; mode = 'join'; } roster(m.r); if (first) { meet(m.w); start(); const v = vec(m.v, 3); if (v && Math.abs(v[0]) < 1000 && Math.abs(v[1]) < 1000) ctx.drive?.rest(v[0], v[1], v[2], true); } else { ctx.setHero(me, true); seat(); paint(); } }
      else if (R.on) hear(m, null); });
    c.on('close', () => { if (my === turn) stop(R.on || publicRoom ? 'The room is closed' : 'The room did not let you in. Check the password', false, true); });
  }
  const roster = r => { if (!valid(r) || !r.includes(me)) return; const was = R.on ? new Set(taken.keys()) : null; taken.clear(); for (const h of r) if (HEROES.includes(h)) taken.set(h, null); for (const [h, o] of [...others]) if (o.npc ? taken.has(h) : !taken.has(h) || h === me) drop(h); cull(); if (was) for (const h of taken.keys()) if (!was.has(h) && h !== me) note(`${name(h)} is here`); if (was) for (const h of was) if (!taken.has(h) && h !== me) note(`${name(h)} left`); paint(); };

  // хост
  function greet(c) { if (guests.size >= 8) return void c.close(); guests.add(c); c.last = now(); c.n = 0; c.t0 = now(); const n = publicRoom ? null : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16)).join('');
    if (!publicRoom) c.on('open', () => send(c, { t: 'nonce', n, v: VER }));
    c.wait = setTimeout(() => { if (!c.hero) { c.bye(); c.close(); } }, 15000);
    const bye = () => { if (!guests.delete(c)) return; clearTimeout(c.wait); if (c.hero) { ctx.chess?.release(c.hero); taken.delete(c.hero); drop(c.hero); note(`${name(c.hero)} left`); tellAll(); } }; c.bye = bye; c.on('close', bye); c.on('error', () => { bye(); c.close(); });
    c.on('data', async m => { if (!m || typeof m !== 'object' || !guests.has(c)) return; c.last = now(); if (now() - c.t0 > 1000) { c.t0 = now(); c.n = 0; } if (++c.n > 80) return void c.close();
      if (c.hero) return hear(m, c); if (c.busy) return;
      if (publicRoom) {
        if (m.t !== 'join' || m.v !== VER || !HEROES.includes(m.hero)) return c.close();
        c.busy = true;
      } else {
        if (m.t !== 'key') return;
        c.busy = true; const h = await hex(`bastionna13/key/${word}/${n}`); if (m.h !== h || !guests.has(c)) return void c.close();
      }
      const want = HEROES.includes(m.hero) && !taken.has(m.hero) ? m.hero : publicRoom ? null : HEROES.find(q => !taken.has(q));
      if (!want) {
        send(c, publicRoom && taken.size < HEROES.length ? { t: 'taken', r: R.taken() } : { t: 'full' });
        clearTimeout(c.wait); c.wait = setTimeout(() => { bye(); c.close(); }, 500); return;
      }
      if (c.peer === peer.id || [...taken.values()].some(other => other?.peer === c.peer)) return c.close();
      c.voice = m.voice === true;
      clearTimeout(c.wait); claim(c, want); send(c, { t: 'you', h: want, r: R.taken(), w: world(), v: carNow() }); if (ctx.chess) send(c, { t: 'board', d: ctx.chess.snapshot() }); note(`${name(want)} is here`); tellAll(c); }); }
  function claim(c, h) { if (!HEROES.includes(h) || taken.has(h)) return false; const old = c ? c.hero : me; if (old) { ctx.chess?.release(old); taken.delete(old); drop(old); } if (others.get(h)?.npc) drop(h); taken.set(h, c); if (c) c.hero = h; else me = h; cull(); return true; }
  const cull = () => { for (const h of [...ctx.mates?.list.keys() ?? []]) if (taken.has(h)) ctx.mates.drop(h); }; // пришёл живой человек, компьютерный уходит
  function tellAll(but) {
    all({ t: 'r', r: R.taken() }, but);
    const players = [...taken].map(([hero, c]) => ({ hero, id: c ? c.peer : peer.id, voice: !c || c.voice }));
    voice.roster(players);
    all({ t: 'voice', players }); paint();
  }
  function pick(h) { if (!R.on || h === me) return; if (mode === 'host') { if (claim(null, h)) { ctx.setHero(me, true); seat(); tellAll(); } else paint(); } else { send(link, { t: 'pick', h }); paint(); } }

  // ---------- сообщения: чужому не верим, берём только знакомые поля ----------
  function hear(m, c) { if (typeof m.t !== 'string' || m.t.length > 8) return; const h = c ? c.hero : m.h;
    if (m.t === 'board' && !c) ctx.chess?.receive(m.d, true);
    else if (m.t === 'chess') {
      if (!c) ctx.chess?.receive(m.d, false);
      else if (now() - (c.chessAt ?? -1000) >= 100) { c.chessAt = now(); ctx.chess?.request(h, m.d); }
    }
    else if (m.t === 'p') { const d = m.d; if (!HEROES.includes(h) || h === me || !vec(d, 11)) return; place(h, d); if (c) all({ t: 'p', h, d }, c); }
    else if (m.t === 'c') { if (typeof m.x !== 'string' || !HEROES.includes(h) || h === me) return; if (c) { if (now() - (c.said ?? -1e9) < 400) return; c.said = now(); } const x = clean(m.x); if (!x) return; heard(h, x); if (c) all({ t: 'c', h, x }, c); }
    else if (m.t === 'v') { const d = vec(m.d, 7); if (!d || !HEROES.includes(h) || h === me || Math.abs(d[0]) > 1000 || Math.abs(d[1]) > 1000 || Math.abs(d[3]) > 40) return; if (c && !(others.get(h)?.pose === -1 || d[6] && V.by === h)) return; const D = ctx.drive; if (D?.on && !D.seat && idx(me) < idx(h)) return; if (c) { const o = R.car.driver(); if (o && o !== h && idx(o) < idx(h)) return; } wheel(h, d); if (c) all({ t: 'v', h, d }, c); }
    else if (m.t === 'b' && !c) { const d = vec(m.d, 18); if (d && d[0] >= 1 && d[0] <= 5 && Math.abs(d[2]) < 1000 && Math.abs(d[3]) < 1000) { d[0] |= 0; ctx.patrol?.remote?.(d); } }
    else if (m.t === 'got' && !c) ctx.patrol?.got?.();
    else if (m.t === 'knock' && !c) ctx.patrol?.visit?.();
    else if (m.t === 'a') { if (c) { if (m.on !== true || ctx.alarm?.on || now() - (c.drill ?? -1e9) < 8000) return; c.drill = now(); ctx.alarm?.start?.(true); } else if (m.on) ctx.alarm?.start?.(!!m.drill, true); else ctx.alarm?.stop?.(); }
    // живая Наташа чинит Mini
    else if (m.t === 'h') { const d = vec(m.d, 8); if (!d || h !== 'natasha' || h === me || d.some(v => Math.abs(v) > 1000)) return; if (c) all({ t: 'h', h, d }, c); ctx.repair?.remote(d); }
    // компьютерные друзья: ведёт тот, кто позвал; живого игрока подменить нельзя
    else if (/^n[pcofh]$/.test(m.t)) { const n = c ? m.h : m.n; if (!HEROES.includes(n) || taken.has(n) || ctx.mates?.get(n)?.on) return; const o = others.get(n); if (o && o.by !== (c ?? 0)) return;
      if (m.t === 'nf') { const d = m.d; if (n !== 'yarik' || !Array.isArray(d) || d.length !== 4 || !d.every(v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1000)) return; if (c) { if (carBy !== c && now() - carHeard < 5000) return; carBy = c; carHeard = now(); all({ t: 'nf', n, d }, c); } ctx.ford?.remote?.(d); return; }
      if (m.t === 'nh') { const d = vec(m.d, 8); if (n !== 'natasha' || !o || !d || d.some(v => Math.abs(v) > 1000)) return; if (c) all({ t: 'nh', n, d }, c); ctx.repair?.remote(d); return; }
      if (m.t === 'np') { const d = m.d; if (!vec(d, 11)) return; place(n, d, c ?? 0); if (c) all({ t: 'np', n, d }, c); }
      else if (m.t === 'no') { if (o) drop(n); if (c) all({ t: 'no', n }, c); }
      else if (o && typeof m.x === 'string') { if (c) { if (now() - (c.nsaid ?? -1e9) < 400) return; c.nsaid = now(); } const x = clean(m.x); if (!x) return; heard(n, x); if (c) all({ t: 'nc', n, x }, c); } }
    else if (m.t === 'call') { if (!CALLS.includes(m.k)) return; const w = WISHES.includes(m.w) ? m.w : undefined; if (!c) { if (HEROES.includes(m.from)) ctx.phone?.signal?.(m.from, m.k, w); return; } if (m.k === 'ring') { if (now() - (c.rang ?? -1e9) < 1500) return; c.rang = now(); } if (m.to === me) ctx.phone?.signal?.(c.hero, m.k, w); else send(taken.get(m.to), { t: 'call', from: c.hero, k: m.k, w }); }
    else if (m.t === 'w') { const w = apply(m.w); if (c && w) all({ t: 'w', w }, c); }
    else if (m.t === 'off') { if (HEROES.includes(h)) { hide(h); if (c) all({ t: 'off', h }, c); } }
    else if (m.t === 'pick' && c) { if (claim(c, m.h)) { send(c, { t: 'you', h: c.hero, r: R.taken() }); tellAll(c); } else send(c, { t: 'r', r: R.taken() }); }
    else if (m.t === 'voice' && !c) voice.roster(m.players);
    // игры на даче, велосипед и машина там же, приглашение поехать вместе: короткое имя и список чисел, разбирают их сами игры
    else if (m.t === 'g') { const d = m.d; if (!HEROES.includes(h) || h === me || !PLAY.includes(m.k) || !Array.isArray(d) || d.length > 260 || !d.every(v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 5000)) return; if (c) all({ t: 'g', h, k: m.k, d }, c); ctx.emit('game', { h, k: m.k, d }); }
    else if (m.t === 'r' && !c) roster(m.r); }
  const PLAY = ['tv', 'tvs', 'bm', 'bh', 'bf', 'rd', 'go', 'gr', 'cf', 'th', 'dk', 'gd', 'rc', 'hs']; R.game = (k, d) => { if (!R.on) return; mode === 'host' ? all({ t: 'g', h: me, k, d }) : send(link, { t: 'g', k, d }); };
  const CALLS = ['ring', 'up', 'no', 'ask', 'yes', 'soon', 'cant', 'end', 'busy'], WISHES = ['coffee', 'garden', 'iona', 'come', 'mini'];
  R.ring = (to, k, w) => { if (!R.on || !taken.has(to) || to === me) return; if (mode === 'host') send(taken.get(to), { t: 'call', from: me, k, w }); else send(link, { t: 'call', to, k, w }); };
  let carBy = null, carHeard = -1e9, carAt = 0, carWas = '', fixAt = 0, fixWas = '';
  const npc = (t, h, o) => mode === 'host' ? all({ t, n: h, ...o }) : send(link, { t, h, ...o }); R.npcSay = (h, x) => { if (R.on) npc('nc', h, { x }); }; R.npcOff = h => { if (R.on) npc('no', h); };
  const clean = s => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, SAYMAX);

  // ---------- вошли, вышли ----------
  const seat = () => { if (!p.active) p.respawn('start'); };
  function start() {
    voice = ctx.voicechat = voicechat(ctx, peer, name);
    if (mode === 'host') voice.roster([{ hero: me, id: peer.id, voice: true }]);
    if (ctx.drive?.on) ctx.drive.getOut(true); known = known0(); V.q.length = 0; V.by = null; V.parked = true; ctx.friend?.bench?.(true); ctx.setHero(me, true); seat(); ctx.emit('room', true); paint(); enter.focus({ preventScroll: true }); }
  function stop(msg, quiet, bad) { const was = R.on, inside = p.active; turn++; clearTimeout(retry); clearTimeout(deadline);
    voice?.close(); voice = ctx.voicechat = null;
    for (const timer of probes.values()) clearTimeout(timer);
    probes.clear(); selected = null; publicRoom = false; word = '';
    const P = peer; peer = null; link = null; mode = ''; for (const c of guests) clearTimeout(c.wait); guests.clear(); taken.clear(); for (const h of [...others.keys()]) drop(h); me = ''; known = null; V.q.length = 0; V.parked = true; shut();
    try { P?.destroy(); } catch { /* уже закрыт */ }
    if (was) { ctx.setHero(null, true); ctx.friend?.bench?.(false); ctx.emit('room', false); if (inside && msg) note(msg, 6); } if (!quiet) paint(msg, bad); }

  // ---------- общий мир: время, лампы, двери ----------
  // Часы у всех идут сами, поэтому шлём только передвинутые стрелки, а хозяин раз в 10 секунд сверяет время.
  // known.hour хранит час без натикавшего (фазу): пока часы просто идут, она стоит.
  const off24 = (a, b) => ((a - b) % 24 + 36) % 24 - 12, phase = h => h - (state.flow ?? 0); let syncT = 0;
  let known = null; const FLAGS = ['magenta', 'garland', 'sillLamp', 'floorLamp'];
  function world() { const w = { hour: (state.hour % 24 + 24) % 24, pace: state.pace ?? 0, clouds: Math.round((state.clouds ?? 0) * 100) / 100 }; for (const k of FLAGS) w[k] = !!state[k]; for (const k in state.lamps) w['l.' + k] = !!state.lamps[k]; for (const k in ctx.doors ?? {}) w['d.' + k] = !!ctx.doors[k].to; return w; }
  function apply(w) { if (!w || typeof w !== 'object') return null; const cur = world(), out = {}; let lit = false, n = 0; for (const k in cur) { if (!Object.hasOwn(w, k)) continue; const v = typeof cur[k] === 'number' ? num(w[k], 0, k === 'hour' ? 24 : 1) : typeof w[k] === 'boolean' ? w[k] : null; if (v === null) continue; out[k] = v; n++; if (k === 'hour' ? Math.abs(off24(v, cur[k])) < .03 : v === cur[k]) continue;
      if (k[1] === '.') { const id = k.slice(2); if (k[0] === 'l') { state.lamps[id] = v; lit = true; } else { const D = ctx.doors[id]; D.to = v ? 1 : 0; D.box.off = true; D.wait = true; } } else { state[k] = v; lit = true; } }
    if (lit) { state.preset = null; ctx.emit('state'); } if (known) for (const k in out) known[k] = k === 'hour' ? phase(state.hour) : out[k]; return n ? out : null; }
  const known0 = () => { const w = world(); w.hour = phase(w.hour); return w; };
  const meet = w => { known = known0(); apply(w); };
  function watch() { const w = world(), d = {}, ph = phase(w.hour), moved = Math.abs(off24(ph, known.hour)) > .03; let n = 0; for (const k in w) if (k === 'hour' ? moved || mode === 'host' && w.pace > 0 && performance.now() - syncT > 10000 : w[k] !== known[k]) { d[k] = w[k]; n++; } if ('hour' in d) syncT = performance.now(); w.hour = moved ? ph : known.hour; known = w; if (n) mode === 'host' ? all({ t: 'w', w: d }) : send(link, { t: 'w', w: d }); }

  // ---------- где я: 12 раз в секунду; стою, раз в секунду ----------
  let drove = false, carSent = '', carSentAt = 0, aAt = 0, sipAt = -1e9; ctx.on('shop', e => { if (e?.type === 'sip') sipAt = now(); });
  const cupBits = t => { const c = ctx.shop?.cups?.find(c => c.where === 'hand'); return c ? 16 | (t - sipAt < 1700 ? 32 : 0) | (c.hand ? 64 : 0) : 0; };
  let last = '', sentAt = 0, wAt = 0, live = false; const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
  setInterval(() => { if (!R.on) return; const t = now();
    if (p.active) { const lie = !!p.sit?.seat.lie && p.sit.k > .01, d = [r2(p.x), r2(p.y), r2(p.z), r3(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))), r2(p.pitch), p.sit ? 0 : r2(p.crouch ?? 0), (p.grounded || p.sit ? 1 : 0) | ctx.myGear() << 1 | cupBits(t) | (lie ? 128 : 0)], z = ctx.drive?.on ? [-1 - ctx.drive.seat, 1, 0] : lie ? [0, r2(p.sit.k), r3(p.sit.yaw)] : p.sit?.k > .01 ? [r2(p.sit.h), r2(p.sit.k), r3(p.sit.yaw)] : [0, 0, 0], s = d.join() + z.join(); if (s !== last || t - sentAt > 900) { last = s; sentAt = t; const m = { t: 'p', d: [...d, Math.round(t), ...z] }; if (mode === 'host') all({ ...m, h: me }); else send(link, m); } live = true; }
    else if (live || t - sentAt > 900) { live = false; sentAt = t; mode === 'host' ? all({ t: 'off', h: me }) : send(link, { t: 'off' }); }
    { const D = ctx.drive, own = !!D?.on && !D.seat; if (own || drove) { const d = [r2(D.x), r2(D.z), r3(D.yaw), own && !p.paused ? r2(D.speed) : 0, r2(D.steer ?? 0), Math.round(t), own ? 0 : 1], s = d.slice(0, 5).join(); if (s !== carSent || !own || t - carSentAt > 700) { carSent = s; carSentAt = t; mode === 'host' ? all({ t: 'v', h: me, d }) : send(link, { t: 'v', d }); } drove = own; } }
    if (mode === 'host') { const d = ctx.patrol?.wire?.(); if (d) all({ t: 'b', d }); if (ctx.alarm?.on && t - aAt > 4000) { aAt = t; all({ t: 'a', on: true }); } }
    for (const m of ctx.mates?.list.values() ?? []) if (m.on && m.vis && p.active) { const d = [r2(m.x), r2(m.y), r2(m.z), r3(m.yaw), 0, r2(m.crouch ?? 0), 1 | m.gear << 1 | (m.cup ? 16 : 0) | (m.nap?.k > .01 ? 128 : 0)], z = m.nap?.k > .01 ? [0, r2(m.nap.k), r3(m.nap.yaw)] : m.sit ? [r2(m.sit.h), r2(m.sit.k), r3(m.sit.yaw)] : [0, (m.work ?? 0) / 10, 0], s = d.join() + z.join(); if (s !== m.sent || t - (m.sentAt ?? 0) > 900) { m.sent = s; m.sentAt = t; npc('np', m.h, { d: [...d, Math.round(t), ...z] }); } }
    { const d = ctx.ford?.wire(), s = d?.join() ?? ''; if (d && !taken.has('yarik') && (s !== carWas || t - carAt > 1500)) { carWas = s; carAt = t; npc('nf', 'yarik', { d }); } }
    { const d = ctx.repair?.wire(), s = d?.join() ?? ''; if (d && (me === 'natasha' || ctx.mates?.get('natasha')?.on) && (s !== fixWas || t - fixAt > 1500)) { fixWas = s; fixAt = t; me !== 'natasha' ? npc('nh', 'natasha', { d }) : mode === 'host' ? all({ t: 'h', h: me, d }) : send(link, { t: 'h', d }); } }
    if (t - wAt > 240) { wAt = t; watch(); }
    if (mode === 'join' && t - link.last > 20000) stop('Lost the connection to the host', false, true); else if (mode === 'host') for (const c of [...guests]) if (c.hero && t - c.last > 20000) { c.close(); c.bye(); } }, 80);

  // ---------- остальные игроки ----------
  const tags = document.createElement('div'); tags.id = 'tags'; $('hud').prepend(tags); const v3 = new THREE.Vector3();
  function place(h, d, by) { let o = others.get(h); if (!o) { const el = document.createElement('span'); el.textContent = name(h); el.style.color = COLOR[h]; el.hidden = true; tags.append(el); others.set(h, o = { h, el, q: [], off: null, fig: ctx.friend?.guest?.(h), x: 0, y: 0, z: 0, seen: false, talk: 0, npc: by !== undefined, by }); }
    const at = now(), sent = d[7], lag = at - sent; if (o.off === null || lag < o.off || lag > o.off + 3000) o.off = lag; else o.off += Math.min(.5, (lag - o.off) * .01); const s = { t: sent, x: num(d[0], -2000, 2000), y: num(d[1], -100, 200), z: num(d[2], -2000, 2000), yaw: d[3], pitch: num(d[4], -1.6, 1.6), c: num(d[5], 0, 1), g: !!(d[6] & 1), gear: d[6] >> 1 & (h === 'danych' ? 7 : h === 'tamara' || h === 'natasha' ? 6 : 2), cup: !!(d[6] & 16), sip: !!(d[6] & 32), side: d[6] & 64 ? 0 : 1, lie: !!(d[6] & 128), pose: d[8] < 0 ? Math.max(-4, Math.round(d[8])) : num(d[8], 0, 1.2), k: num(d[9], 0, 1), body: d[10] }; o.pose = s.pose; const b = o.q.at(-1); if (b && s.t <= b.t) { if (b.t - s.t > 3000) o.q.length = 0; else return; } o.q.push(s); if (o.q.length > 30) o.q.shift(); o.seen = true; o.at = at; }
  function hide(h) { const o = others.get(h); if (o) { o.seen = false; o.q.length = 0; } }
  function drop(h) { const o = others.get(h); if (!o) return; o.el.remove(); o.fig?.dispose(); others.delete(h); }
  const seatM = [0, 1, 2, 3].map(() => new THREE.Matrix4());
  ctx.updaters.push(dt => { if (!R.on) return; const t = now(); if (!(ctx.drive?.on && !p.paused)) sync(dt);
    for (const o of others.values()) { if (o.seen && t - o.at > 6000) { o.seen = false; if (o.npc) { drop(o.h); continue; } } const q = o.q; if (!o.seen || !q.length || ctx.dacha?.trip?.on) { o.fig?.update(dt, { visible: false }); o.el.hidden = true; continue; }
      const at = t - o.off - 160; while (q.length > 2 && q[1].t <= at) q.shift(); const a = q[0], b = q[1] ?? a, far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 4, k = b === a ? 1 : b.t - a.t > 700 ? Math.max(0, Math.min(1, (at - b.t + 90) / 90)) : Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t))), m = far ? (k >= 1 ? 1 : 0) : k, L = (u, v) => u + (v - u) * m; // стоял и пошёл: старый снимок не растягиваем
      o.x = L(a.x, b.x); o.y = L(a.y, b.y); o.z = L(a.z, b.z); const dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)); o.yaw = a.yaw + dy * m; o.talk -= dt; o.crouch = L(a.c, b.c); o.sipT = b.sip && !o.sipOn ? 0 : (o.sipT ?? 9) + dt; o.sipOn = b.sip; const u = o.sipT, cup = !b.cup ? undefined : u < 1.75 ? (u < .5 ? u / .5 : u < 1.2 ? 1 : Math.max(0, 1 - (u - 1.2) / .55)) : 0, i = -1 - b.pose, D = ctx.drive;
      const car = i >= 0 && D?.seatM ? { m: D.seatM(i, seatM[i]), wheel: !i, back: i > 1, steer: D.steer } : null, h = b.pose > 0 ? b.pose : a.pose, sit = !car && h > 0 ? { h, k: L(a.k, b.k), yaw: b.pose > 0 ? b.body : a.body, ...(h > .6 ? { fz: .24, fy: .29 } : null) } : null; const lie = !car && (a.lie || b.lie) ? { k: L(a.lie ? a.k : 0, b.lie ? b.k : 0), yaw: b.lie ? b.body : a.body } : null; if (car) { o.x = D.x; o.y = D.y + .1; o.z = D.z; }
      const ride = ctx.dacha?.here && ctx.dacha.yard?.ride.rider(o.h), on2 = ride?.kind === 'bike' ? { h: .88, k: 1, yaw: ride.yaw, fz: .1, fy: .3 } : null; if (ride) { o.x = ride.wx; o.z = ride.wz; o.y = ride.y; }
      o.fig?.update(dt, { car: ride?.seat ?? car, sit: on2 ?? sit, lie, visible: !(ctx.dacha?.yard?.tv?.on && Math.hypot(o.x - p.x, o.z - p.z) < 3.5), x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: L(a.pitch, b.pitch), crouch: L(a.c, b.c), grounded: b.g, gear: b.gear, talk: o.talk > 0, cup, side: b.side, work: o.h !== 'natasha' || b.lie || b.pose ? 0 : o.npc ? Math.min(5, Math.round(b.k * 10)) : ctx.repair?.theirs });
      v3.set(o.x, o.y + (ctx.heroes[o.h]?.height ?? 1.8) * (1 - .35 * b.c) * (lie ? 1 - .75 * lie.k : 1) + .22, o.z); const d = v3.distanceTo(camera.position); v3.project(camera); const on = v3.z < 1 && d < 90 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1; o.el.hidden = !on; if (on) { o.el.style.transform = `translate(-50%,-100%) translate(${((v3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v3.y) / 2 * innerHeight).toFixed(1)}px) scale(${Math.max(.62, 1 - d / 90).toFixed(2)})`; o.el.style.opacity = d > 60 ? (90 - d) / 30 : 1; } } });

  // ---------- чат: Enter, на телефоне кнопка ----------
  $('hud').insertAdjacentHTML('beforeend', `<form id="say" lang="ru" hidden autocomplete="off"><input type="text" maxlength="${SAYMAX}" aria-label="Message" enterkeyhint="send"><button type="submit">Send</button></form><div id="notes" role="status"></div>`);
  $('tools').insertAdjacentHTML('afterbegin', '<button type="button" class="chat" title="Chat (Enter)" aria-label="Chat"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H11l-5 4v-4H4z"/></svg></button>');
  // быстрые фразы и вещи героя: над строкой чата
  const PHRASES = { danych: ['Шо ты, дядька, кофейку?', 'Шо, дядька?', 'Шо, дядьки, я погнал домой'], natusha: ['Привет!', 'Кофейку?', 'Пошли в ионку!'], tamara: ['Ромчик, пожалуйста!', 'Кофейку?', 'Всё, я спать, я побежала!'], natasha: ['Привет.', 'Кофе?', 'Что с машиной?'] }; const things = { danych: 1, tamara: 0, natasha: 0 }; Object.defineProperty(R, 'gear', { get: () => things[R.on ? me : state.hero] ?? 0 });
  // что герой может надеть и снять: чат в комнате и меню в одиночной игре
  R.extras = () => { const h = R.on ? me : state.hero; return ({ danych: [['Glasses', 1, ['Put on the glasses', 'Take off the glasses']], ['Beanie', 4]], tamara: [['Overalls', 4, ['Change into overalls', 'Change into shorts']]], natasha: [['Overalls', 4, ['Change into overalls', 'Change into day clothes']]] }[h] ?? []).map(([s, bit, m]) => ({ s, on: !!(things[h] & bit), menu: m?.[things[h] & bit ? 1 : 0], act: () => { things[h] ^= bit; } })); };
  const quick = document.createElement('div'); quick.className = 'quick'; $('say').append(quick);
  function chips() { quick.replaceChildren(); const add = (s, f, on) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; if (on !== undefined) { b.lang = 'en'; b.setAttribute('aria-pressed', on); } b.addEventListener('pointerdown', e => e.preventDefault()); b.addEventListener('click', f); quick.append(b); };
    for (const s of PHRASES[me] ?? ['Кофейку!']) add(s, () => { shut(); speak(s); }); R.extras().forEach(x => add(x.s, () => { x.act(); shut(); }, x.on)); if (me === 'tamara') add('Nap', () => { shut(); ctx.sit?.nap(); }); add('Cigarette', () => { shut(); ctx.sit?.smoke(); }, !!p.smoking); }
  const say = $('say'), box = say.firstElementChild, notes = $('notes');
  function write() { if (!R.on || !p.active || p.paused || !say.hidden) return; chips(); say.hidden = false; p.pause('chat'); box.value = ''; box.focus(); }
  function shut() { if (say.hidden) return; say.hidden = true; box.blur(); p.resume('chat'); }
  const speak = s => { const x = clean(String(s)); if (!x || !R.on) return; ctx.talk?.chat?.(ru(me), x); mode === 'host' ? all({ t: 'c', h: me, x }) : send(link, { t: 'c', x }); }; R.say = speak;
  function heard(h, x) { const o = others.get(h); if (o) o.talk = Math.min(4, .5 + x.length * .055); if (p.active) ctx.talk?.chat?.(ru(h), x); }
  say.addEventListener('submit', e => { e.preventDefault(); const x = box.value; shut(); speak(x); });
  for (const t of ['keydown', 'keyup']) say.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') { e.preventDefault(); shut(); } });
  box.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== box && !say.contains(document.activeElement)) shut(); }, 150));
  $('tools').querySelector('.chat').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.blur(); write(); });
  addEventListener('keydown', e => { if (e.code !== 'Enter' && e.code !== 'NumpadEnter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !R.on || !p.active || p.paused) return; e.preventDefault(); write(); });
  function note(msg, s = 3.5) { const el = document.createElement('p'); el.textContent = msg; notes.append(el); while (notes.children.length > 3) notes.firstElementChild.remove(); setTimeout(() => el.remove(), s * 1000); }
  ctx.on('restart', shut); paint();
}
