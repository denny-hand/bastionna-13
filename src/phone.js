// Телефон (T): часы, приложение тревоги, звонок другу. Игра под ним идёт дальше, игрок стоит.
export default function phone(ctx) {
  const p = ctx.player, state = ctx.state; if (!p || ctx.query.has('cam')) return;
  const RU = { denis: 'Денис', vlados: 'Владос' }, mate = () => state.hero === 'vlados' ? 'denis' : 'vlados', pad = n => String(n).padStart(2, '0'), time = () => { const h = (state.hour % 24 + 24) % 24; return `${pad(h | 0)}:${pad(h % 1 * 60 | 0)}`; };
  const BELL = '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-6 6v4l-1.6 3h15.2L18 13V9a6 6 0 0 0-6-6zM9.8 19a2.3 2.3 0 0 0 4.4 0"/></svg>', CALL = '<svg viewBox="0 0 24 24"><path d="M6 3.5 9.2 4l1.3 4-2 1.7a12 12 0 0 0 5.800 5.800l1.700-2 4 1.300.5 3.200a2 2 0 0 1-2 2.300A16 16 0 0 1 3.700 5.500a2 2 0 0 1 2.300-2z"/></svg>';
  document.body.insertAdjacentHTML('beforeend', '<section id="phone" lang="uk" role="dialog" aria-label="Phone" hidden><div><header><time></time><span>Київ</span></header><main></main><button type="button" class="homebar" aria-label="Home"></button></div></section><button id="push" type="button" lang="uk" hidden></button>');
  const box = document.getElementById('phone'), body = box.firstElementChild, main = box.querySelector('main'), clock = box.querySelector('time'), push = document.getElementById('push');
  let page = '', timer = [], pushT;
  const later = (f, s) => timer.push(setTimeout(f, s * 1000)), stop = () => { timer.forEach(clearTimeout); timer = []; };
  function tone(f, t0, d, v = .05) { const a = ctx.audioCtx, o = ctx.sound?.out; if (!a || !o) return; const t = a.currentTime + t0, s = a.createOscillator(), g = a.createGain(); s.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.setValueAtTime(v, t + d - .03); g.gain.linearRampToValueAtTime(0, t + d); s.connect(g).connect(o); s.start(t); s.stop(t + d + .02); }
  const draw = {
    home() { body.className = ''; const on = ctx.alarm?.on; main.innerHTML = `<p class="clock">${time()}</p><p class="date" lang="ru">${on ? 'Воздушная тревога' : 'Тихо. Можно кофейку'}</p><div class="apps"><button data-go="alarm" class="app-alarm ${on ? 'on' : ''}">${BELL}Тривога</button>${ctx.room?.on ? '' : `<button data-go="call" lang="ru">${CALL}${RU[mate()]}</button>`}</div>`; },
    alarm() { const on = ctx.alarm?.on; body.className = `app-alarm ${on ? 'on' : ''}`; main.innerHTML = `<div class="ring">${BELL}</div><h3>${on ? 'Повітряна тривога' : 'Тривоги немає'}</h3><p>${on ? 'Пройдіть в укриття. Підвал: кут будинку, з боку двору.' : 'м. Київ. Стежимо за небом.'}</p>${on || ctx.room?.on ? '' : `<button class="wide" data-go="drill">Навчальна тривога</button>`}`; },
    call() { body.className = 'app-call'; const n = RU[mate()]; main.lang = 'ru'; main.innerHTML = `<div class="face">${n[0]}</div><h3>${n}</h3><p>Звоним…</p><button class="wide end" data-go="home">Сбросить</button>`; tone(425, .1, .9); tone(425, 2, .5);
      later(() => { const r = ctx.friend?.come?.() ?? 'busy', L = ctx.friend?.line?.(r === 'ok' ? 'call' : r === 'near' ? 'callNear' : 'callBusy') ?? 'Бегу!'; main.innerHTML = `<div class="face">${n[0]}</div><h3>${n}</h3><p>0:01</p><p class="said">${L}</p>`; ctx.voice?.(n, L); later(close, 2.3); }, 2.3); },
    drill() { if (!ctx.room?.on) ctx.alarm?.start?.(true); close(); },
  };
  function go(k) { stop(); page = k; draw[k](); clock.textContent = time(); }
  function open(k = 'home') { if (!box.hidden || !p.active || p.paused && !p.pauses.has('talk')) return; if (p.ride) return; ctx.talk?.close?.(); push.hidden = true; box.hidden = false; p.pause('phone'); go(k); }
  function close() { if (box.hidden) return; stop(); box.hidden = true; page = ''; if (box.contains(document.activeElement)) document.activeElement.blur(); p.resume('phone'); }
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.className === 'homebar') page === 'home' ? close() : go('home'); else if (b.dataset.go) go(b.dataset.go); });
  addEventListener('pointerdown', e => { if (!box.hidden && !box.contains(e.target)) { close(); e.stopPropagation(); } }, true);
  addEventListener('keydown', e => { if (box.hidden || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Tab|Enter|Space)$/.test(e.code)) { e.stopPropagation(); return; } e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyT')) close(); }, true);
  push.addEventListener('click', () => { push.hidden = true; open('alarm'); });
  // уведомление сверху экрана
  function notify(title, text, ok) { push.className = ok ? 'ok' : ''; push.innerHTML = `<b>${title}</b>${text}`; push.hidden = false; clearTimeout(pushT); pushT = setTimeout(() => { push.hidden = true; }, 7000); for (let i = 0; i < 3; i++) { tone(ok ? 660 : 880, i * .28, .1, .06); tone(ok ? 880 : 660, i * .28 + .11, .1, .06); } if (page === 'home' || page === 'alarm') go(page); }
  ctx.on('restart', close);
  ctx.phone = { open, close, notify, toggle: () => box.hidden ? open() : close(), get on() { return !box.hidden; } };
}
