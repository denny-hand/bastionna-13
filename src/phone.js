// Телефон (T): часы, приложение тревоги, звонок другу. Игра под ним идёт дальше, игрок стоит.
export default function phone(ctx) {
  const p = ctx.player, state = ctx.state; if (!p || ctx.query.has('cam')) return;
  const RU = { denis: 'Денис', vlados: 'Владос', romanych: 'Романыч', danych: 'Даныч', natusha: 'Натушка', yarik: 'Ярик', tamara: 'Тамара', natasha: 'Наташа' }, mate = () => state.hero === 'vlados' ? 'denis' : 'vlados', R = () => ctx.room?.on ? ctx.room : null, live = h => !!R()?.taken().includes(h), pad = n => String(n).padStart(2, '0'), time = () => { const h = (state.hour % 24 + 24) % 24; return `${pad(h | 0)}:${pad(h % 1 * 60 | 0)}`; };
  const BELL = '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-6 6v4l-1.6 3h15.2L18 13V9a6 6 0 0 0-6-6zM9.8 19a2.3 2.3 0 0 0 4.4 0"/></svg>', MAP = '<svg viewBox="0 0 24 24"><path d="M9 4 3.500 6.200v13.800L9 17.800l6 2.200 5.500-2.200V4L15 6.200zM9 4v13.800M15 6.200V20"/></svg>', CALL = '<svg viewBox="0 0 24 24"><path d="M6 3.5 9.2 4l1.3 4-2 1.7a12 12 0 0 0 5.800 5.800l1.700-2 4 1.300.5 3.200a2 2 0 0 1-2 2.300A16 16 0 0 1 3.700 5.500a2 2 0 0 1 2.300-2z"/></svg>';
  document.body.insertAdjacentHTML('beforeend', '<section id="phone" lang="uk" role="dialog" aria-label="Phone" hidden><div><header><time></time><span>Київ</span></header><main></main><button type="button" class="homebar" aria-label="Home"></button></div></section><button id="push" type="button" lang="uk" hidden></button>');
  const box = document.getElementById('phone'), body = box.firstElementChild, main = box.querySelector('main'), clock = box.querySelector('time'), push = document.getElementById('push');
  let page = '', timer = [], pushT, pushGo = 'alarm';
  const later = (f, s) => timer.push(setTimeout(f, s * 1000)), stop = () => { timer.forEach(clearTimeout); timer = []; };
  function tone(f, t0, d, v = .05) { const a = ctx.audioCtx, o = ctx.sound?.out; if (!a || !o) return; const t = a.currentTime + t0, s = a.createOscillator(), g = a.createGain(); s.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.setValueAtTime(v, t + d - .03); g.gain.linearRampToValueAtTime(0, t + d); s.connect(g).connect(o); s.start(t); s.stop(t + d + .02); }
  const draw = {
    home() { body.className = ''; const on = ctx.alarm?.on; main.innerHTML = `<p class="clock">${time()}</p><p class="date" lang="ru">${on ? 'Воздушная тревога' : 'Тихо. Можно кофейку'}</p><div class="apps"><button data-go="alarm" class="app-alarm ${on ? 'on' : ''}">${BELL}Тривога</button><button data-go="call" lang="ru">${CALL}Звонки</button><button data-go="map" class="app-map" lang="ru">${MAP}Карта</button></div>`; },
    // общая схема: Киев, Глеваха, где ты и где Mini; подробная карта открывается кнопкой
    map() { body.className = 'app-map'; main.lang = 'ru'; const da = ctx.dacha?.here; main.innerHTML = `<h3>Киев и Глеваха</h3><canvas class="scheme"></canvas><button class="wide" data-go="plan">${da ? 'Карта посёлка' : 'Карта района'}</button>`; import('./dacha-chart.js').then(m => { const cv = main.querySelector('.scheme'); if (cv) m.scheme(ctx, cv); }).catch(() => {}); },
    plan() { close(); ctx.openMap?.(); },
    alarm() { const on = ctx.alarm?.on; body.className = `app-alarm ${on ? 'on' : ''}`; main.innerHTML = `<div class="ring">${BELL}</div><h3>${on ? 'Повітряна тривога' : 'Тривоги немає'}</h3><p>${on ? 'Пройдіть в укриття. Підвал: кут будинку, з боку двору.' : 'м. Київ. Стежимо за небом.'}</p>${on ? '' : `<button class="wide" data-go="drill">Навчальна тривога</button>`}`; },
    // список: кто в сети, кто уже идёт
    call() { body.className = 'app-call'; main.lang = 'ru'; const say = h => live(h) ? ['в сети', 1] : ctx.room?.others?.get(h)?.npc ? ['гуляет с вами'] : (m => m ? [m.on ? 'рядом с тобой' : 'собирается'] : ['позвать'])(ctx.mates?.get(h));
      main.innerHTML = `<h3 class="who">Кому звоним?</h3><ul class="people">${Object.keys(RU).filter(h => h !== state.hero).map(h => { const [s, on] = say(h); return `<li><button data-call="${h}"><i>${RU[h][0]}</i><span>${RU[h]}<small class="${on ? 'on' : ''}">${s}</small></span></button></li>`; }).join('')}</ul>`; },
    dial() { const h = C.h, n = RU[h]; face(n, 'Звоним…'); tone(425, .1, .9); tone(425, 2, .5);
      if (live(h)) { C.live = true; R().ring(h, 'ring'); for (let i = 1; i < 6; i++) later(() => tone(425, 0, .9), i * 4); later(() => { R()?.ring(h, 'end'); hang('Не берёт трубку'); }, 24); return; }
      later(() => { if (ctx.friend && !ctx.friend.gone && h === mate()) { const r = ctx.friend.come?.() ?? 'busy', L = ctx.friend.line?.(r === 'ok' ? 'call' : r === 'near' ? 'callNear' : 'callBusy') ?? 'Бегу!'; face(n, '0:01', L); ctx.voice?.(n, L); return later(close, 2.3); }
        const M = ctx.mates, k = M?.can(h) ? M.call(h) : null; if (!k) return hang('Не берёт трубку'); const L = M.line(k, h); face(n, '0:01', L, k === 'hello' ? WISH(h) : null); ctx.voice?.(n, L); if (k !== 'hello') later(close, 2.6); }, 2.3); },
    // звонят нам: живой игрок из комнаты
    ring() { const n = RU[C.h]; face(n, 'Звонит тебе', '', [['Ответить', 'up'], ['Сбросить', 'no', 1]]); },
    drill() { ctx.alarm?.start?.(true); close(); },
  };
  let C = {}; // звонок: h кто на том конце, live живой, inn звонят нам
  const WISH = h => (h === 'danych' && state.hero !== 'natusha' ? ['Шо ты, дядька, на кофеёк?', 'Дядька, пошли в ботсадик!', 'Дядька, пошли в ионку!'] : ['Ну что, на кофеёк?', 'Пошли в ботсадик!', 'Пошли в ионку!']).concat('Просто приходи').map((s, i) => [s, 'w:' + ['coffee', 'garden', 'iona', 'come'][i]]).concat(h === 'natasha' ? [['Поможешь с машиной?', 'w:mini']] : []);
  // лицо, строка состояния, реплика и кнопки; имена и тексты только из наших списков
  function face(n, st, said, keys) { body.className = 'app-call'; main.lang = 'ru'; main.innerHTML = `<div class="face">${n[0]}</div><h3>${n}</h3><p>${st}</p>${said ? `<p class="said">${said}</p>` : ''}<div class="keys2">${(keys ?? []).map(([s, k, bad]) => `<button data-say="${k}" class="${bad ? 'end' : ''}">${s}</button>`).join('')}${C.inn && !C.up ? '' : '<button class="end" data-say="end">Сбросить</button>'}</div>`; }
  function hang(why) { stop(); const n = RU[C.h]; C = { h: C.h }; if (page !== 'dial' && page !== 'ring') return; face(n, why); tone(425, 0, .25); tone(425, .5, .25); later(close, 1.8); }
  const REPLY = { yes: 'now', soon: 'soon' }, own = k => ctx.mates?.line(k, state.hero) ?? 'Иду!';
  function press(k) { const h = C.h, r = R(), M = ctx.mates;
    if (k === 'end') { if (C.live) r?.ring(h, 'end'); C = {}; return close(); } if (k === 'no') { r?.ring(h, 'no'); C = {}; return close(); }
    if (k === 'up') { C.up = true; stop(); r?.ring(h, 'up'); return face(RU[h], 'На связи', 'Слушаю…'); }
    if (k.startsWith('w:')) { const w = k.slice(2); if (C.live) { r?.ring(h, 'ask', w); return face(RU[h], 'На связи', 'Думает…'); } stop(); const L = M?.order(h, w); if (!L) return hang('Связь пропала'); face(RU[h], '0:04', L); ctx.voice?.(RU[h], L); return later(close, 2.8); }
    if (REPLY[k] || k === 'cant') { r?.ring(h, k); C = {}; return close(); } }
  // сообщения живого звонка от room.js
  const ASK = { coffee: 'Ну что, на кофеёк?', garden: 'Пошли в ботсадик!', iona: 'Пошли в ионку!', come: 'Приходи ко мне!', mini: 'Поможешь с машиной?' };
  function signal(from, k, w) { const n = RU[from]; if (!n) return;
    if (k === 'ring') { if (C.live || page === 'dial' || !p.active) return void R()?.ring(from, 'busy'); C = { h: from, live: true, inn: true }; const at = C; if (page) go('ring'); else notifyCall(n); for (let i = 0; i < 8; i++) setTimeout(() => { if (C === at && !C.up) { tone(660, 0, .16, .06); tone(880, .2, .16, .06); tone(660, .4, .16, .06); } }, i * 2600); return; }
    if (from !== C.h || !C.live) return;
    if (k === 'end') { push.hidden = true; const inn = C.inn; if (inn && page !== 'ring') { C = {}; return; } return hang('Звонок окончен'); }
    if (C.inn) { if (k === 'ask' && C.up && ASK[w]) { face(n, 'На связи', ASK[w], [['Иду!', 'yes'], ['Собираюсь, могу опоздать', 'soon'], ['Не могу сейчас', 'cant']]); ctx.voice?.(n, ASK[w]); } return; }
    stop(); if (k === 'up') face(n, 'На связи', 'Алло?', WISH(from)); else if (k === 'busy') hang('Занято'); else if (k === 'no') hang('Звонок сброшен'); else { const L = k === 'cant' ? 'Сейчас не могу, давай позже.' : ctx.mates?.line(REPLY[k], from); if (!L) return; C = { h: from }; face(n, '0:07', L); ctx.voice?.(n, L); later(close, 3); } }
  function notifyCall(n) { push.className = 'call'; push.innerHTML = `<b>${n} звонит</b>Нажми сюда или T, чтобы ответить`; push.hidden = false; pushGo = 'ring'; clearTimeout(pushT); pushT = setTimeout(() => { push.hidden = true; }, 24000); }
  function sms(h, text) { const n = RU[h]; push.className = 'call'; push.innerHTML = `<b>${n}</b>${text}`; push.hidden = false; pushGo = 'call'; clearTimeout(pushT); pushT = setTimeout(() => { push.hidden = true; }, 7000); tone(880, 0, .1, .05); tone(1180, .14, .14, .05); }
  function go(k) { stop(); page = k; draw[k](); clock.textContent = time(); }
  function open(k = 'home') { if (!box.hidden || !p.active || p.paused && !p.pauses.has('talk')) return; if (p.ride) return; ctx.talk?.close?.(); push.hidden = true; box.hidden = false; p.pause('phone'); box.querySelector('header span').textContent = ctx.dacha?.here ? 'Глеваха' : 'Київ'; go(C.inn && !C.up ? 'ring' : k); }
  function close() { if (box.hidden) return; if (C.live) R()?.ring(C.h, C.inn && !C.up ? 'no' : 'end'); C = {}; stop(); box.hidden = true; page = ''; if (box.contains(document.activeElement)) document.activeElement.blur(); p.resume('phone'); }
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.className === 'homebar') page === 'home' ? close() : C.live ? close() : go('home'); else if (b.dataset.call) { if (!RU[b.dataset.call]) return; C = { h: b.dataset.call }; go('dial'); } else if (b.dataset.say) press(b.dataset.say); else if (b.dataset.go) go(b.dataset.go); });
  addEventListener('pointerdown', e => { if (!box.hidden && !box.contains(e.target)) { close(); e.stopPropagation(); } }, true);
  addEventListener('keydown', e => { if (box.hidden || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Tab|Enter|Space)$/.test(e.code)) { e.stopPropagation(); return; } e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyT')) close(); }, true);
  push.addEventListener('click', () => { push.hidden = true; open(pushGo); });
  // уведомление сверху экрана
  function notify(title, text, ok) { pushGo = 'alarm'; push.className = ok ? 'ok' : ''; push.innerHTML = `<b>${title}</b>${text}`; push.hidden = false; clearTimeout(pushT); pushT = setTimeout(() => { push.hidden = true; }, 7000); for (let i = 0; i < 3; i++) { tone(ok ? 660 : 880, i * .28, .1, .06); tone(ok ? 880 : 660, i * .28 + .11, .1, .06); } if (page === 'home' || page === 'alarm') go(page); }
  ctx.on('restart', close);
  ctx.on('room', () => { C = {}; push.hidden = true; close(); });
  ctx.phone = { open, close, notify, sms, signal, get page() { return page; }, toggle: () => box.hidden ? open() : close(), get on() { return !box.hidden; } };
}
