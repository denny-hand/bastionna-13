// Голоса: смешное бормотание, пока идёт реплика. Каждый слог это гудок с двумя формантами своей гласной, согласные щёлкают и шипят.
export default function voice(ctx) {
  const F = { а: [760, 1250], я: [700, 1500], о: [480, 880], ё: [470, 1250], у: [320, 680], ю: [320, 1150], э: [560, 1750], е: [480, 1850], и: [300, 2250], ы: [330, 1500], і: [300, 2250], ї: [300, 2300], є: [480, 1850] };
  const WHO = { Денис: { f: 138, k: 1, v: .9, d: .088 }, Владос: { f: 222, k: 1.17, v: .75, d: .080 }, Романыч: { f: 112, k: .93, v: .95, d: .094 }, Даныч: { f: 164, k: 1.06, v: .85, d: .082 }, Натушка: { f: 248, k: 1.2, v: .72, d: .078 }, Ярик: { f: 124, k: .96, v: .95, d: .086 }, Тамара: { f: 230, k: 1.15, v: .78, d: .076 }, Наташа: { f: 196, k: 1.12, v: .74, d: .092 }, Касса: { f: 262, k: 1.2, v: .6, d: .076 } }, REST = { f: 84, k: .86, v: 1, d: .098, dry: 1 }; // остальные это военные: низко и сухо
  let end = 0, last = null, noise = null;
  function parse(text) { // слоги, паузы и интонация
    const out = [], t = text.toLowerCase(); let c = ''; for (const s of t) { if (F[s]) { out.push({ v: s, c }); c = ''; } else if (/[а-яґ]/.test(s)) c += s; else if (/[.,!?…:;]/.test(s)) { if (out.length) out.at(-1).gap = s === ',' ? .07 : .15; if (out.length) out.at(-1).mark = s; c = ''; } else if (s === ' ' && out.length) out.at(-1).gap = Math.max(out.at(-1).gap ?? 0, .018); } return out; }
  ctx.voice = (who, text) => {
    const a = ctx.audioCtx, to = ctx.sound?.out; if (!a || !to || a.state !== 'running' || ctx.sound.on === false || !text) return; const P = WHO[who] ?? REST, S = parse(text), me = who === (ctx.heroes?.[ctx.state.hero]?.ru ?? 'Денис');
    if (!noise) { noise = a.createBuffer(1, a.sampleRate * .3, a.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    // новая реплика ждёт хвост прежней не больше полусекунды, дальше перебивает
    let t = a.currentTime + .03; if (end > t) { const w = Math.min(end - t, .5); t += w; last?.gain.setTargetAtTime(0, t - .02, .012); }
    const g = a.createGain(); g.gain.value = .16 * P.v * (me ? .8 : 1); g.connect(to); last = g; const list = S.slice(0, me ? 16 : 30), n = list.length;
    list.forEach((s, i) => { const [f1, f2] = F[s.v], close = list[i].mark, h = ((s.v.charCodeAt(0) * 7 + (s.c.charCodeAt(0) || 3) * 13 + i * 5) % 11) / 11 - .5, fall = 1 - .10 * i / Math.max(1, n), up = close === '?' ? 1.32 : close === '!' ? 1.16 : 1, f = P.f * fall * (1 + h * (P.dry ? .10 : .30)) * up, d = P.d * (close ? 1.5 : 1) * (.9 + Math.random() * .25);
      if (s.c) { const q = a.createBufferSource(), b = a.createBiquadFilter(), e = a.createGain(), his = /[сшщзжчцхф]/.test(s.c); q.buffer = noise; b.type = his ? 'highpass' : 'bandpass'; b.frequency.value = his ? 3600 : 900 * P.k; e.gain.setValueAtTime(his ? .10 : .22, t); e.gain.exponentialRampToValueAtTime(.001, t + (his ? .045 : .02)); q.connect(b).connect(e).connect(g); q.start(t, Math.random() * .2); q.stop(t + .05); t += his ? .028 : .012; }
      const o = a.createOscillator(), e = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .94, t); o.frequency.linearRampToValueAtTime(f * (close === '?' ? 1.22 : 1.03), t + d * .5); o.frequency.linearRampToValueAtTime(f * (close === '?' ? 1.4 : .92), t + d);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + .010); e.gain.setValueAtTime(1, t + d * .6); e.gain.linearRampToValueAtTime(0, t + d); for (const [q, w, Q] of [[f1, 1, 5], [f2, .55, 8]]) { const b = a.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = q * P.k; b.Q.value = Q; const m = a.createGain(); m.gain.value = w * 1.6; o.connect(b).connect(m).connect(e); } e.connect(g); o.start(t); o.stop(t + d + .02);
      t += d * .92 + (s.gap ?? 0); });
    end = t; };
}
