// ЗВУК: фон по местам, вещи, шаги, музыка. Файлов нет. Список звуков: review/sound.md
// Соседям (ctx.sound, звучит после первого нажатия):
//   play(name, { pos, gain, rate, delay })  разовый звук из точки pos ({x,y,z} или [x,y,z]); без pos звучит «в руках»
//   loop(name, { pos, gain })               тянется до вызова возвращённой функции
//   at(pos)                                 вход вместо a.destination; громкость, место и стены учтёт модуль
// Громкость: ctx.state.sound = { on, ambience, music, effects }, 0..1. Поменяли: ctx.emit('sound'). N: выключить и включить.
const { sin, cos, PI, abs, min, max, exp, hypot, random, floor, tanh } = Math, TAU = PI * 2;
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, S = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rr = (a, b) => a + random() * (b - a), wn = () => random() * 2 - 1, pick = a => a[random() * a.length | 0];
const IONKA = [439, 1.5, -357], BELL = [420, 45, -347]; // кофейня и монастырь в ботсаду
const DEF = { on: true, ambience: .5, music: .5, effects: .7 }, FULL = { ambience: .7, music: .5, effects: .7 }, MAXV = 24;

// == СИНТЕЗ ЗАГОТОВОК
let SR = 32000;
const flt = (f, q = .7) => { const g = Math.tan(PI * min(f, SR * .45) / SR), k = 1 / q, a = 1 / (1 + g * (g + k)); let u = 0, w = 0; return (x, low) => { const v = a * (u + g * (x - w)), l = w + g * v; u = 2 * v - u; w = 2 * l - w; return low ? l : v * k; }; };
const hit = (t, t0, d) => t < t0 ? 0 : exp(-(t - t0) / d) * min(1, (t - t0) * 2500);  // удар с затуханием d
const wander = (hz, a = 0, b = 1) => { let p = rr(a, b), q = rr(a, b), k = 0; return () => { k += hz / SR; if (k >= 1) { k -= 1; p = q; q = rr(a, b); } return p + (q - p) * k * k * (3 - 2 * k); }; };
const ring = fs => { const m = fs.map(([f, d, a]) => [f, d, a, rr(0, 6)]); return (t, t0 = 0) => { if (t < t0) return 0; let s = 0; for (const [f, d, a, p] of m) s += a * sin(TAU * f * (t - t0) + p) * exp(-(t - t0) / d); return s * min(1, (t - t0) * 1500); }; };
const seq = (n, f) => { const l = []; let t = 0; for (let i = 0; i < n; i++) { const e = f(i, t); l.push(e); t = e.t; } return l; };
// ноты птиц: [начало, длина, частота от, частота до, громкость, дрожь Гц, размах дрожи]
const notes = l => { const ph = l.map(() => 0); return t => { let s = 0; for (let i = 0; i < l.length; i++) { const [a, d, f0, f1, v = 1, w = 0, wd = 0] = l[i], k = (t - a) / d; if (k < 0 || k > 1) continue; ph[i] += TAU * (f0 + (f1 - f0) * k + wd * sin(TAU * w * t)) / SR; s += v * sin(ph[i]) * sin(PI * k) ** .7; } return s; }; };
// шаг: гул пятки, щелчок, шорох
const STEP = { wood: [88, .9, .045, 700, .5, .014, 2200, .05, .07], tile: [120, .5, .025, 1900, .55, .010, 3800, .08, .05], concrete: [100, .5, .03, 1300, .45, .014, 3000, .2, .09], asphalt: [85, .5, .03, 900, .28, .016, 2100, .14, .08], grass: [70, .4, .05, 480, .14, .03, 1400, .2, .16], ground: [75, .65, .045, 560, .22, .025, 1700, .15, .11], soft: [60, .8, .07, 300, .2, .03, 1100, .06, .1] };
const step = m => () => { const [f, A, d, cf, C, cd, sf, B, sd] = STEP[m], k = rr(.9, 1.12), a = flt(cf * k, 1.6), b = flt(sf * k, .8), toe = rr(.08, .12), g = wander(120, .2, 1); return t => { const n = wn(), h = t - toe; return A * sin(TAU * f * k * t * (1 - t)) * hit(t, 0, d) + 6 * C * a(n * (hit(t, 0, cd) + .45 * hit(t, toe, cd))) + 2.5 * B * g() * b(n * (S(0, .03, t) * S(sd * 2.4, sd * .5, t) + (h > 0 ? .6 * S(sd * 2, 0, h) : 0))) + .3 * A * sin(TAU * f * 1.4 * h) * hit(t, toe, d * .7); }; };
// скрип: рывки трения раскачивают доску
const creak = (r0, r1, fs, d) => () => { const f = fs.map(q => flt(q * rr(.92, 1.08), 14)), w = wander(9, .75, 1.3); let p = 0; return t => { const k = t / d; p += (r0 + (r1 - r0) * k) * w() / SR; let x = 0; if (p >= 1) { p -= 1; x = rr(.6, 1); } return f.reduce((s, q, i) => s + q(x * 20) / (1 + i * .5), 0) * sin(PI * cl(k)); }; };
// тембр голоса без слов: гул связок через форманты
const babble = (lo, hi, rate) => () => { let ph = 0, on = 1, left = 0, f1 = 500, f2 = 1400, A = flt(500, 4), B = flt(1400, 6), e = 0, tgt = 0; const f = wander(3, lo, hi); return () => { if ((left -= 1 / SR) < 0) { on = random() < .82; left = on ? rr(.7, 1.3) / rate : rr(.1, .6); tgt = on ? rr(.4, 1) : 0; f1 = rr(320, 760); f2 = rr(900, 2100); A = flt(f1, 4); B = flt(f2, 6); } e += (tgt - e) * 28 / SR; const h = f(); ph = (ph + h / SR) % 1; const x = (1 - 2 * ph) * e; return A(x) + .55 * B(x) + .05 * wn() * e; }; };
const flaps = (n, d, hz) => () => { const l = []; for (let i = 0; i < n; i++) { const a = rr(0, .35), h = hz * rr(.85, 1.15), e = a + d * rr(.5, 1); for (let t = a; t < e; t += 1 / h) l.push([t, rr(.4, 1) * (1 - (t - a) / d * .8), rr(.008, .016)]); } l.sort((a, b) => a[0] - b[0]); const A = flt(850, .9), B = flt(2300, .8); let i0 = 0; return t => { let e = 0; while (i0 < l.length && l[i0][0] < t - .12) i0++; for (let i = i0; i < l.length && l[i][0] <= t; i++) e += l[i][1] * hit(t, l[i][0], l[i][2]); const n = wn() * e; return A(n) + .7 * B(n); }; };
// стрекот: точное число повторов на петлю, поэтому шва нет
const chirr = (list, len) => () => { const l = list.map(([f, rep, pulses, pr, v]) => ({ f: Math.round(f * len) / len, r: len / Math.round(len / rep), pulses, pr, v, o: random() * rep })); return t => { let s = 0; for (const c of l) { const u = (t + c.o) % c.r, k = u * c.pr, i = floor(k); if (i < c.pulses) s += c.v * sin(TAU * c.f * t) * sin(PI * (k - i)) ** 2 * (.5 + .5 * i / c.pulses); } return s; }; };

// листва: много мелких независимых шорохов (в секунду, частоты, длина зерна), без сплошного шума
const rustle = (rate, f0, f1, d0, d1, top = 4800) => () => { const l = [], h1 = flt(300, .7), h2 = flt(300, .7), lp = flt(top, .6); return () => { if (random() < rate / SR) { const d = rr(d0, d1); l.push({ f: flt(f0 * (f1 / f0) ** random(), rr(.8, 2)), v: rr(.25, 1) ** 2, i: 0, n: d * SR | 0, a: rr(.08, .35) }); } let s = 0; for (let i = l.length; i--;) { const g = l[i], k = g.i++ / g.n; if (k >= 1) { l.splice(i, 1); continue; } s += g.f(wn()) * g.v * (k < g.a ? k / g.a : ((1 - k) / (1 - g.a)) ** 2); } s -= 1.4 * h1(s, 1); s -= 1.4 * h2(s, 1); return lp(s, 1); }; };

// мотор: f вспышек в секунду, гармоники [номер, громкость], шум на вспышку
const motor = (f, hs, hiss, body) => () => { const N = f * 2, j = Array.from({ length: N }, () => rr(.84, 1.1)), a = flt(body, 1), b = flt(body * 2.6, .8), l = hs.map(q => [...q, rr(0, 6)]); return t => { const k = t * f, i = floor(k) % N, n = wn(); let h = 0; for (const [m, v, p] of l) h += v * sin(TAU * f * m * t + p); return h * j[i] + hiss * (a(n) + .5 * b(n)) * exp(-(k - floor(k)) * 5) * j[i]; }; };

// имя: [секунды, создать -> t => отсчёт, { sr, loop: шов сглажен, n: вариантов }]
const BANK = {
 // --- природа и город
 leaf: [13, rustle(70, 900, 2300, .14, .4, 2100), { loop: 1 }],
 crown: [17, rustle(40, 300, 900, .22, .55, 1100), { sr: 16000, loop: 1 }],
 city: [19, () => { const a = flt(130, .5), b = flt(360, .5), f = wander(.35, .85, 1), g = wander(.6, .8, 1); let r = 0; return () => { const n = wn(); r = r * .995 + n * .07; return a(r * 2.4, 1) * f() + b(n) * .22 * g(); }; }, { sr: 16000, loop: 1 }],
 cricket: [9, chirr([[4350, .62, 3, 28, 1], [4620, .71, 3, 30, .6], [4180, .9, 4, 27, .45], [4800, .53, 2, 31, .25]], 9)],
 hopper: [9, chirr([[7200, 1.5, 34, 42, .6], [6500, 2.25, 40, 36, .5], [8100, 3, 60, 47, .35]], 9)],
 tit: [1.5, () => notes([0, 1, 2, 3].flatMap(i => [[i * .34, .11, 4900, 4800, .8], [i * .34 + .14, .15, 3700, 3650, 1]])), { n: 2 }],
 sparrow: [1.1, () => notes(seq(4, (i, t) => { const n = [t + rr(.08, .2), rr(.05, .08), rr(3000, 3600), rr(4300, 5200), rr(.6, 1), 90, 260]; n.t = n[0] + n[1]; return n; })), { n: 3 }],
 finch: [2, () => notes([...Array.from({ length: 11 }, (_, i) => [i * .115 * (1 - i * .018), .075, 4900 - i * 190, 3900 - i * 130, .5 + i * .04]), [1.17, .1, 2700, 4300], [1.3, .22, 4200, 2500, 1]]), { n: 2 }],
 blackbird: [2.4, () => notes([...seq(6, (i, t) => { const f = pick([1760, 1980, 2210, 2350, 2640]), n = [t + rr(.03, .09), rr(.14, .32), f, f * pick([.84, 1, 1.12, 1.19]), rr(.7, 1), 7, 25]; n.t = n[0] + n[1]; return n; }), ...Array.from({ length: 5 }, (_, i) => [1.9 + i * .06, .05, rr(4000, 5600), rr(4500, 6200), .22])]), { n: 4 }],
 swift: [1, () => { const f = notes([[0, .85, 5300, 6300, 1, 95, 420], [.04, .8, 5900, 6800, .5, 88, 380]]); return t => f(t) * S(0, .25, t); }, { n: 2 }],
 // дача: лай, скулёж, мяуканье, мурлыканье, шипение. Гул связок через две полосы, как голос
 bark: [.34, () => { const f0 = rr(300, 360), a = flt(720, 2.2), b = flt(1500, 2.6), c = flt(2700, 2); let ph = 0; return t => { const k = t / .2, f = f0 * (1 + .5 * sin(PI * cl(k * 1.1))) * (k > 1 ? .7 : 1); ph += f / SR; const u = ph % 1, e = S(0, .012, t) * S(.24, .09, t), x = ((1 - 2 * u) + .7 * wn()) * e; return 2.4 * a(x) + 1.6 * b(x) + .6 * c(x) + .5 * sin(TAU * 95 * t) * hit(t, .005, .04); }; }, { n: 3 }],
 whine: [.9, () => { const f = notes([[0, .5, 820, 1150, .7, 9, 26], [.42, .45, 1150, 760, .5, 9, 30], [0, .5, 1640, 2300, .18], [.42, .45, 2300, 1520, .12]]); return t => f(t); }, { n: 2 }],
 meow: [.95, () => { const f0 = rr(520, 600), a = flt(900, 2.4), b = flt(1700, 3), c = flt(2900, 3), d = rr(.65, .85); let ph = 0; return t => { const k = cl(t / d), f = f0 * (.82 + .42 * sin(PI * k ** .7)) * (1 + .012 * sin(TAU * 6 * t)); ph += f / SR; const u = ph % 1, e = S(0, .07, t) * S(d, d * .55, t), x = (1 - 2 * u + .1 * wn()) * e, o = sin(PI * k); return (1.1 + o) * a(x) + (.3 + 1.5 * o) * b(x) + .3 * c(x); }; }, { n: 3 }],
 purr: [1.9, () => { const a = flt(190, 1), b = flt(520, .9); return t => { const inn = t < .95, k = (t * (inn ? 25 : 22.5)) % 1, e = S(0, .12, t) * S(1.9, 1.75, t) * (abs(t - .95) < .05 ? .4 : 1) * (inn ? .8 : 1), x = wn() * exp(-k * 7); return (3 * a(x) + 1.1 * b(x)) * e; }; }, { n: 2, sr: 16000 }],
 hiss: [.7, () => { const a = flt(4200, .7), b = flt(2300, 1); return t => { const n = wn(); return (a(n) + .5 * b(n)) * S(0, .06, t) * S(.7, .3, t); }; }],
 gnaw: [.42, () => { const f = [[1900, 3], [3100, 4], [850, 2.5]].map(([a, q]) => flt(a * rr(.85, 1.15), q)), l = Array.from({ length: 5 }, () => [rr(0, .3), rr(.3, 1)]); return t => { const n = wn(); let e = 0; for (const [a, v] of l) e += v * hit(t, a, .011); return e * (f[0](n) + .6 * f[1](n) + .9 * f[2](n)); }; }, { n: 3 }],
 chew: [.4, () => { const n = flt(520, 1.4), m = flt(1500, 3), g = wander(26, 0, 1), f = rr(330, 420); let ph = 0; return t => { const e = S(0, .06, t) * S(.36, .2, t); ph += f * (1 + .5 * t + .08 * g()) / SR; return e * (n(wn()) * g() * 1.6 + .5 * m(wn()) * g() * g() + .1 * sin(TAU * ph) * g()); }; }, { n: 3, sr: 16000 }],
 dig: [.24, () => { const a = flt(480, .8), b = flt(1700, .7), g = wander(90, .1, 1); return t => { const n = wn(); return S(0, .03, t) * S(.22, .06, t) * (1.3 * a(n) + .8 * g() * b(n)); }; }, { n: 3, sr: 16000 }],
 cuckoo: [.8, () => { const f = rr(.97, 1.03), l = notes([[0, .2, 655 * f, 640 * f, 1], [.33, .3, 530 * f, 518 * f, .9], [0, .2, 1310 * f, 1280 * f, .08], [.33, .3, 1060 * f, 1036 * f, .07]]); return t => l(t); }, { sr: 16000 }],
 rooster: [1.9, () => { const a = flt(950, 2.2), b = flt(1900, 2.6), c = flt(3000, 2.4), l = [[0, .16, 520, 660], [.2, .15, 600, 700], [.38, .28, 680, 860], [.68, 1.05, 880, 560]], k0 = rr(.95, 1.05); let ph = 0; return t => { const n = l.find(n => t >= n[0] && t < n[0] + n[1]); if (!n) return .6 * a(0) + b(0) + c(0); const k = (t - n[0]) / n[1], f = (n[2] + (n[3] - n[2]) * k) * k0 * (1 + .012 * sin(TAU * 9 * t)); ph += f / SR; const u = ph % 1, x = (1 - 2 * u + .12 * wn()) * S(0, .1, k) * S(1, .7, k); return .9 * a(x) + 1.3 * b(x) + .5 * c(x); }; }, { n: 2 }],
 bee: [2.4, () => { const a = flt(420, 1), b = flt(1100, 1.2), w = wander(3, .93, 1.07); let ph = 0; return t => { ph += 178 * w() / SR; const u = ph % 1, x = 1 - 2 * u; return a(x) + .4 * b(x); }; }, { sr: 16000, loop: 1 }],
 chop: [.5, () => { const f = rr(150, 185), a = ring([[f, .05, 1.1], [f * 2.3, .028, .7], [f * 4.4, .014, .4], [2300, .006, .25]]), n = flt(900, .7); return t => a(t) + 2.6 * n(wn(), 1) * hit(t, 0, .02); }, { n: 3 }],
 split: [.8, () => { const a = ring([[rr(230, 280), .05, 1], [rr(560, 700), .03, .8], [rr(1300, 1700), .014, .5]]), b = flt(1900, .8), l = Array.from({ length: 7 }, () => rr(0, .11)), n = flt(700, .7); return t => { let k = 0; for (const u of l) k += hit(t, u, .006); return a(t) + .6 * a(t, .03) + 1.8 * b(wn()) * k + 2.2 * n(wn(), 1) * hit(t, 0, .025); }; }, { n: 3 }],
 coo: [2.1, () => { const f = rr(290, 330), l = notes([[0, .28, f, f * 1.12, .6, 22, 12], [.36, .75, f * 1.12, f * 1.4, 1, 24, 18], [1.18, .5, f * 1.25, f * .95, .8, 20, 12]]), n = flt(400, 1); return t => l(t) * (.75 + .25 * sin(TAU * 22 * t)) + .06 * n(wn()); }, { n: 3, sr: 16000 }],
 flap: [2.2, flaps(14, 1.6, 9)], flapFew: [1.8, flaps(5, 1.4, 9)],
 kids: [1.8, () => { const l = seq(3, (i, t) => { const n = [t + rr(.04, .25), rr(.18, .42), rr(420, 620), rr(380, 780), rr(.5, 1)]; n.t = n[0] + n[1]; return n; }), a = notes(l), b = notes(l.map(n => [n[0], n[1], n[2] * 2, n[3] * 2, n[4] * .7])), c = notes(l.map(n => [n[0], n[1], n[2] * 3, n[3] * 3, n[4] * .35])); return t => a(t) + b(t) + c(t); }, { n: 4, sr: 16000 }],
 car: [6, () => { const a = flt(700, .5), b = flt(180, .8), c = wander(4, .8, 1); return t => { const n = wn(); return (a(n) + .8 * b(n)) * c() + .12 * sin(TAU * 62 * t) + .07 * sin(TAU * 124 * t); }; }, { sr: 16000, loop: 1 }],
 // --- белый бус: дизель на 40 вспышек в секунду, он же из салона, тормоза, сдвижная дверь
 van: [3, () => { const j = Array.from({ length: 120 }, () => rr(.75, 1.1)), a = flt(850, 1.2), b = flt(2100, 1), lo = flt(300, .7), hs = [[.5, .5], [1, 1], [1.5, .35], [2, .8], [3, .6], [4, .5], [5, .3], [6, .3], [8, .2], [11, .1]].map(q => [...q, rr(0, 6)]); return t => { const k = t * 40, i = floor(k) % 120, u = k - floor(k), n = wn(); let h = 0; for (const [m, v, p] of hs) h += v * sin(TAU * 40 * m * t + p); return h * .5 * j[i] + (a(n) * 1.3 + b(n) * .7) * exp(-u * 7) * j[i] + .3 * lo(n, 1); }; }, { sr: 16000, loop: 1 }],
 cabin: [4, () => { const n = flt(140, .6), m = flt(420, .8), w = wander(7, .7, 1); return t => { let h = 0; for (const [k, v] of [[1, 1], [2, .8], [3, .4], [4, .3], [5.5, .12]]) h += v * sin(TAU * 34 * k * t + k); return h * w() + 1.6 * n(wn(), 1) + .25 * m(wn()); }; }, { sr: 16000, loop: 1 }],
 brake: [1.3, () => { const a = flt(1150, 12), b = flt(1720, 14), c = flt(500, .7), w = wander(18, .4, 1); return t => { const n = wn(), e = S(0, .06, t) * S(1.25, .5, t); return (2.2 * a(n) + 1.3 * b(n)) * e * w() + .9 * c(n) * S(0, .04, t) * S(1.1, .3, t) + .5 * sin(TAU * 62 * t) * hit(t, 1, .06); }; }],
 slide: [.8, () => { const a = flt(480, .8), b = flt(1700, 1.5), g = wander(38, .2, 1); return t => { const n = wn(), e = S(0, .1, t) * S(.8, .6, t); return (1.5 * a(n) + .6 * b(n) * g()) * e * (.6 + .4 * abs(sin(TAU * 11 * t))); }; }],
 // --- Mini за рулём
 engLow: [2, motor(45, [[.5, .3], [1, 1], [1.5, .22], [2, .75], [3, .4], [4, .4], [6, .2], [8, .12]], 1, 700), { sr: 16000, loop: 1 }],
 engHigh: [2, motor(120, [[.5, .4], [1, 1], [1.5, .2], [2, .6], [3, .3], [4, .18], [5, .08]], .7, 1100), { sr: 16000, loop: 1 }],
 tyre: [5, () => { const a = flt(260, .6), b = flt(820, .6), w = wander(6, .8, 1); return () => { const n = wn(); return (a(n) + .6 * b(n)) * w(); }; }, { sr: 16000, loop: 1 }],
 gravel: [5, () => { const g = rustle(170, 700, 3400, .005, .025)(), a = flt(170, .7), w = wander(11, .3, 1); return () => g() * 3 + a(wn()) * w(); }, { loop: 1 }],
 squeal: [2, () => { const a = flt(860, 16), b = flt(1290, 18), c = flt(1010, 12), w = wander(13, .5, 1); return () => { const n = wn(); return (a(n) + .6 * b(n) + .5 * c(n)) * w(); }; }, { loop: 1 }],
 starter: [1.3, () => { const a = flt(1500, 1.5), m = motor(45, [[1, 1], [2, .6], [3, .4]], 1, 700)(); return t => { const e = S(0, .04, t) * S(.75, .68, t), k = .55 + .45 * sin(TAU * 9 * t); return e * k * (.5 * sin(TAU * 150 * t) + .3 * sin(TAU * 300 * t) + .8 * a(wn())) + m(t) * S(.62, .8, t) * S(1.3, .85, t); }; }],
 stall: [.8, () => { const a = flt(200, .7); return t => { let h = 0; for (const u of [0, .06, .14, .25, .4]) h += sin(TAU * 58 * (t - u)) * hit(t, u, .045) * (1 - u); return h + 1.5 * a(wn()) * S(0, .02, t) * S(.5, .1, t); }; }],
 horn: [.55, () => t => { let h = 0; for (const f of [415, 523]) for (const [k, v] of [[1, 1], [2, .5], [3, .45], [4, .2], [5, .15]]) h += v * sin(TAU * f * k * t); return h * S(0, .02, t) * S(.5, .42, t); }],
 static: [1.4, () => { const a = flt(1700, .6), w = wander(16, .1, 1); return t => a(wn()) * w() * S(0, .1, t) * S(1.4, .7, t) + .12 * sin(TAU * (900 + 700 * t) * t) * S(.2, .5, t) * S(1, .7, t); }],
 // --- меню
 uiMove: [.14, () => t => (sin(TAU * 740 * t) + .25 * sin(TAU * 1480 * t)) * hit(t, 0, .028)],
 uiOk: [.6, () => t => [[0, 587], [.07, 880], [.07, 1175]].reduce((s, [u, f], i) => s + (sin(TAU * f * (t - u)) + .2 * sin(TAU * 2 * f * (t - u))) * hit(t, u, .11) * (i === 2 ? .5 : 1), 0)],
 // --- дом
 fridge: [5, () => { const n = flt(320, .6); return t => .5 * sin(TAU * 50 * t) + sin(TAU * 100 * t + .6) * (.85 + .15 * sin(TAU * .4 * t)) + .35 * sin(TAU * 150 * t) + .3 * sin(TAU * 200 * t + 1) + .12 * sin(TAU * 300 * t) + .06 * sin(TAU * 400 * t) + .5 * n(wn()); }, { sr: 16000, loop: 1 }],
 aqua: [8, () => { const l = seq(70, (i, t) => { const f = rr(380, 1150), n = [t + rr(.01, .2), rr(.02, .055), f, f * rr(1.2, 1.7), rr(.15, 1) ** 2]; n.t = n[0]; return n; }).filter(n => n[0] < 8.2), a = notes(l), w = flt(1500, .5), g = wander(6, .3, 1); return t => a(t) + .1 * w(wn()) * g(); }, { loop: 1 }],
 clock: [2, () => { const a = ring([[2900, .006, 1], [4300, .004, .5], [900, .012, .5]]), b = ring([[2500, .006, .8], [3900, .004, .4], [760, .014, .6]]); return t => a(t) + b(t, 1); }],
 hum: [1, () => t => { let s = 0; for (const [k, a] of [[1, 1], [2, .5], [3, .4], [5, .22], [7, .12], [12, .05]]) s += a * sin(TAU * 100 * k * t + k); return s; }, { sr: 16000 }],
 tv: [11, babble(105, 185, 5), { sr: 16000, loop: 1 }],
 keys: [10, () => { const l = []; for (let t = .1; t < 9.7;) { const e = t + rr(.5, 2.4); for (; t < e && t < 9.7; t += rr(.07, .2)) l.push([t, rr(.4, 1), flt(rr(1700, 3200), 3), flt(rr(280, 420), 2)]); t += rr(.4, 1.6); } let i0 = 0; return t => { while (i0 < l.length && l[i0][0] < t - .2) i0++; let s = 0; const n = wn(); for (let i = i0; i < l.length && l[i][0] <= t; i++) { const [a, v, p, q] = l[i], x = n * v * (hit(t, a, .004) + .4 * hit(t, a + .055, .003)); s += p(x) * 2 + q(x) * 3; } return s; }; }],
 water: [4, () => { const a = flt(2300, .5), b = flt(700, 1.2), g = wander(22, .5, 1), h = wander(9, .1, 1); return () => { const n = wn(); return a(n) * g() + .8 * b(n) * h(); }; }, { loop: 1 }],
 gas: [4, () => { const a = flt(900, .5), b = flt(260, 1), g = wander(14, .6, 1); return () => { const n = wn(); return a(n) * .6 + b(n) * g(); }; }, { sr: 16000, loop: 1 }],
 pour: [1.7, () => { const a = flt(900, 3), b = flt(2600, .7), g = wander(24, .4, 1); let ph = 0; return t => { const n = wn(), f = 420 + 420 * t; ph += TAU * f * g() / SR; return (1.2 * a(n) + .5 * b(n) + .25 * sin(ph)) * g() * S(0, .08, t) * S(1.7, 1.45, t); }; }],
 gulp: [.55, () => { let ph = 0; const a = flt(700, 1); return t => { const u = t < .2 ? t / .2 : 0, k = t > .24 && t < .4 ? (t - .24) / .16 : 0; ph += TAU * (u ? 210 + 160 * u : 150 + 210 * k) / SR; return .9 * sin(ph) * (sin(PI * u) * .5 + sin(PI * k)) + .3 * a(wn()) * S(0, .05, t) * S(.2, .1, t); }; }, { n: 2 }],
 grind: [2.4, () => { const a = flt(1900, 1), b = flt(420, 1.2), g = wander(40, .5, 1); return t => { const n = wn(); return (a(n) * g() + 1.4 * b(n) + .3 * sin(TAU * 98 * t)) * S(0, .06, t) * S(2.3, 2.1, t); }; }],
 crackle: [7, () => { const a = flt(260, .6), g = wander(5, .5, 1), l = []; for (let t = .1; t < 6.8; t += rr(.03, .42)) l.push([t, rr(.15, 1) ** 2, rr(.002, .009), flt(rr(900, 3600), 2)]); return t => { const n = wn(); let s = 1.3 * a(n, 1) * g(); for (const [q, v, d, f] of l) if (t >= q && t < q + d * 9) s += 5 * v * f(n * hit(t, q, d)); return s; }; }, { loop: 1 }],
 sizzle: [5, () => { const a = flt(4200, .6), b = flt(2100, 1), g = wander(28, .25, 1), w = wander(1.4, .6, 1); return () => { const n = wn(); return (a(n) * g() + .4 * b(n) * g()) * w(); }; }, { loop: 1 }],
 thump: [.7, () => { const f = rr(48, 66), n = flt(160, 1); return t => sin(TAU * f * t) * hit(t, 0, .09) + 3 * n(wn()) * hit(t, 0, .05); }, { n: 3, sr: 16000 }],
 creak: [.55, creak(34, 62, [540, 980, 1640], .55), { n: 3 }],
 // --- действия
 ...Object.fromEntries(Object.keys(STEP).map(m => ['step:' + m, [.45, step(m), { n: 4 }]])),
 click: [.12, () => { const a = ring([[2400, .004, 1], [1150, .009, .8], [3900, .003, .4]]), b = ring([[1900, .004, .7], [820, .010, .6]]); return t => a(t) + b(t, .021); }, { n: 2 }],
 knob: [.2, () => { const a = ring([[1300, .008, 1], [2600, .005, .5], [420, .015, .5]]); return t => a(t) + .6 * a(t, .07); }],
 latch: [.25, () => { const a = ring([[950, .012, 1], [2100, .007, .7], [3300, .004, .4]]); return t => .6 * a(t) + a(t, .075); }],
 lock: [.8, () => { const a = ring([[3100, .009, .6], [1700, .014, 1], [640, .02, .7]]), n = flt(2600, 2); return t => a(t) + .7 * a(t, .13) + 1.1 * a(t, .34) + .8 * a(t, .47) + .25 * n(wn()) * (S(.02, .1, t) * S(.14, .1, t) + S(.36, .42, t) * S(.48, .42, t)); }],
 hinge: [.85, creak(26, 75, [610, 1080, 1910], .85), { n: 3 }],
 shut: [.6, () => { const a = ring([[950, .012, .5], [2100, .007, .35]]), n = flt(340, .7); return t => sin(TAU * (78 - 40 * t) * t) * hit(t, 0, .06) + 3 * n(wn(), 1) * hit(t, 0, .03) + a(t, .012) * .7; }, { n: 2 }],
 heavy: [1.1, () => { const a = ring([[1700, .02, .4], [640, .03, .5]]), n = flt(240, .7); return t => 1.2 * sin(TAU * (58 - 14 * t) * t) * hit(t, 0, .11) + 4 * n(wn(), 1) * hit(t, 0, .05) + a(t, .02) + .3 * a(t, .06); }],
 metal: [1.8, () => { const a = ring([[176, .28, 1], [412, .2, .6], [933, .13, .35], [2140, .06, .2], [3320, .03, .12]]), n = flt(300, .8); return t => a(t) + 3 * n(wn(), 1) * hit(t, 0, .05) + .3 * a(t, .09); }],
 iron: [1, creak(18, 58, [830, 1510, 2460], 1)],
 fridgeOpen: [.6, () => { const n = flt(420, .8), g = ring([[3400, .05, .12], [4150, .04, .1], [2700, .05, .08]]); return t => 4 * n(wn()) * S(0, .05, t) * S(.16, .05, t) + sin(TAU * 90 * t) * hit(t, .06, .04) + g(t, .1) + .6 * g(t, .19); }],
 fridgeShut: [.6, () => { const n = flt(280, .8), g = ring([[3400, .05, .14], [4150, .04, .1], [2700, .05, .1]]); return t => sin(TAU * 72 * t) * hit(t, 0, .06) + 3 * n(wn(), 1) * hit(t, 0, .035) + g(t, .02) + .5 * g(t, .08); }],
 kettle: [12.6, () => { const a = flt(520, .7), b = flt(1300, .8), c = flt(210, 1.5), g = wander(26, .1, 1), k = ring([[1300, .01, 1], [2700, .006, .6]]); return t => { const n = wn(), u = S(0, 8, t), o = S(12.3, 11.7, t); return (a(n) * (.12 + .8 * u) + b(n) * .35 * u + 2.2 * c(n) * g() * S(6, 10, t)) * o * .6 + .5 * k(t, .02) + .6 * k(t, 11.75); }; }],
 spark: [.9, () => { const a = ring([[2900, .005, 1], [5200, .003, .6]]), n = flt(300, .7); return t => .5 * (a(t) + a(t, .11) + a(t, .22)) + 3 * n(wn(), 1) * S(.24, .3, t) * S(.75, .33, t); }],
 match: [.9, () => { const n = flt(3300, .7), m = flt(700, .7), g = wander(60, .3, 1); return t => { const x = wn(); return n(x) * g() * S(0, .05, t) * S(.4, .1, t) + 1.6 * m(x) * S(.12, .2, t) * S(.8, .25, t); }; }],
 puff: [.45, () => { const n = flt(900, .6); return t => n(wn()) * S(0, .06, t) * S(.4, .1, t); }],
 cloth: [.5, () => { const n = flt(2100, .5), g = wander(30, .1, 1); return t => n(wn()) * g() * S(0, .08, t) * S(.5, .15, t); }, { n: 3 }],
 springs: [.8, () => { const a = creak(48, 26, [310, 720, 1240], .7)(), n = flt(180, .7), r = ring([[430, .12, .12], [655, .1, .1], [1010, .08, .06]]); return t => 2.4 * n(wn(), 1) * hit(t, 0, .08) + .5 * a(t) + r(t, .03); }, { n: 2 }],
 cafe: [12, () => { const v = [[100, 170, 4.6], [170, 260, 5], [120, 200, 4.2]].map(a => babble(...a)()), l = seq(9, (i, t) => { const n = { t: t + rr(.5, 2.1), g: ring([[rr(2300, 3400), .09, .5], [rr(4300, 5900), .05, .3], [rr(900, 1300), .03, .3]]), v: rr(.15, .5) }; return n; }); return t => { let s = 0; for (const f of v) s += f() * .8; for (const n of l) if (t > n.t && t < n.t + .5) s += n.v * n.g(t, n.t); return s; }; }, { loop: 1 }],
 bell: [6, () => { const a = ring([[131, 2.6, .5], [262, 2, 1], [314, 1.5, .7], [393, 1.1, .4], [524, .9, .5], [789, .5, .25], [1105, .3, .15]]); return t => a(t); }],
 shutter: [.55, () => { const a = ring([[2100, .006, 1], [900, .012, .7], [4400, .003, .5]]), n = flt(1800, .8); return t => a(t) + .8 * a(t, .062) + .5 * n(wn()) * S(.09, .13, t) * S(.42, .2, t) * (.6 + .4 * sin(TAU * 38 * t)); }],
 bars: [2.3, () => { const a = ring([[338, .3, .5], [905, .4, .35], [1735, .22, .25], [2810, .12, .15]]), n = flt(2200, .5), g = wander(14, 0, 1), s = creak(20, 46, [900, 1600, 2500], 2)(); return t => .6 * a(t, .25) + .4 * a(t, 1.25) + .45 * n(wn()) * g() * S(0, .2, t) * S(2.2, 1.6, t) + .3 * s(t); }],
};

// == МУЗЫКА
// Своя. Доля:ноты MIDI. L левая рука, M мелодия
const TUNES = {
 start: { bpm: 52, L: '0:43,50,59 5:40,52,55 10:48,55,64 15:50,57 20:43,50,62', M: '2:71 3:74 3.5:78 6.5:76 8:71 11.5:72 12.5:71 13:67 16.5:69 18:66 21.5:71 23:67 24:62' },
 sunset: { bpm: 48, L: '0:41,48,57 6:45,52,60 12:46,53,62 18:36,48,55 24:41,48,57', M: '1.5:72 3:76 4.5:72 7.5:79 9:76 13.5:77 14.5:74 15.5:69 19.5:67 21:70 25:69 27:65 28.5:72' },
 home: { bpm: 54, L: '0:36,52,59 6:45,55,60 12:41,52,57 18:43,53,59 24:36,52,62', M: '2:67 3.5:71 4:74 8:72 9.5:67 14:76 15:69 16.5:72 20:71 21.5:69 26:67 27.5:64' },
 garden: { bpm: 46, L: '0:39,46,55 7:41,53,57 14:36,51,55 21:39,46,58', M: '2:77 3:74 5:70 9:72 10:69 11.5:77 16:75 17:74 19:67 23:70 24.5:65 26:74' },
 quiet: { bpm: 44, L: '0:45,52 8:41,48,60 16:43,55 23:45,52,59', M: '3:76 4.5:72 6:71 11:69 12.5:72 18:74 19.5:71 25.5:69 27:64' },
};
function space(rate, dur, tone) { // эхо
 const b = new AudioBuffer({ length: rate * dur | 0, sampleRate: rate, numberOfChannels: 2 });
 for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, k = tone * exp(-t * 1.6 / dur) + .02; l += (wn() - l) * k; d[i] = l * exp(-t * 6.2 / dur) * S(0, .012, t); } for (const t of [.011, .019, .031, .043, .061]) d[(t * rr(.85, 1.15) * rate) | 0] += rr(.25, .5) * exp(-t * 9); }
 return b;
}
async function record(name) { // пишется в стороне, игре стоит одного голоса
 const T = TUNES[name], sr = 24000, beat = 60 / T.bpm, ev = [];
 const read = (s, left) => s.split(' ').forEach(q => { const [b, n] = q.split(':'); n.split(',').forEach((m, i) => { if (!left && b > 4 && random() < .12) return; ev.push([+b * beat + rr(0, .04) + (left ? i * rr(.03, .11) : 0) + .1, +m + (!left && random() < .06 ? 12 : 0), (left ? .42 : .8) * rr(.7, 1)]); }); });
 read(T.L, 1); read(T.M);
 const end = max(...ev.map(e => e[0])) + 7.5, a = new OfflineAudioContext(2, sr * end | 0, sr), mk = n => a['create' + n](), gn = () => mk('Gain');
 const inn = gn(), lp = mk('BiquadFilter'), tape = a.createDelay(.1), sat = a.createWaveShaper(), rev = a.createConvolver(), wet = gn(), out = gn();
 lp.frequency.value = 2300; lp.Q.value = .3; tape.delayTime.value = .02; const cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = tanh((i / 128 - 1) * 1.4) / 1.4; sat.curve = cv; rev.normalize = true; rev.buffer = space(sr, 2.8, .35); wet.gain.value = .55;
 for (const [f, d] of [[.42, .0011], [.93, .0004], [6.3, .000035]]) { const o = mk('Oscillator'), g = gn(); o.frequency.value = f * rr(.9, 1.1); g.gain.value = d; o.connect(g).connect(tape.delayTime); o.start(); } // плёнка плывёт
 inn.connect(lp).connect(tape).connect(sat).connect(out); sat.connect(rev).connect(wet).connect(out); out.connect(a.destination);
 const hb = new AudioBuffer({ length: sr * 2, sampleRate: sr, numberOfChannels: 1 }), hd = hb.getChannelData(0); for (let i = 0; i < hd.length; i++) hd[i] = wn();
 { const h = mk('BufferSource'), g = gn(), f = mk('BiquadFilter'); h.buffer = hb; h.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .4; g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(.0035, 1.5); g.gain.setValueAtTime(.0035, end - 4); g.gain.linearRampToValueAtTime(0, end - .3); h.connect(f).connect(g).connect(out); h.start(); }
 for (const [t, m, v] of ev) { const f = 440 * 2 ** ((m - 69) / 12), p = a.createStereoPanner(); p.pan.value = cl((m - 62) / 40, -.5, .5); p.connect(inn);
 [1, .42, .17, .08, .035, .015].forEach((A, i) => { const n = i + 1, q = f * n * (1 + .0004 * n * n), life = 5.2 * 2 ** ((55 - m) / 22) / n ** .7; if (q > 5000) return; for (const s of n < 3 ? [-1, 1] : [0]) { const o = mk('Oscillator'), g = gn(), V = .15 * v * A * (n < 3 ? .5 : 1) * v ** (i * .4); o.frequency.value = q * (1 + s * .0004); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(V, t + .012); g.gain.setTargetAtTime(V * .45, t + .012, .12 + life * .06); g.gain.setTargetAtTime(0, t + .5, life * .3); o.connect(g).connect(p); o.start(t); o.stop(min(end, t + life * 2 + 1)); } });
 const h = mk('BufferSource'), hf = mk('BiquadFilter'), hg = gn(); h.buffer = hb; hf.type = 'lowpass'; hf.frequency.value = 420; hg.gain.setValueAtTime(.05 * v, t); hg.gain.setTargetAtTime(0, t, .018); h.connect(hf).connect(hg).connect(p); h.start(t, random()); h.stop(t + .15); } // войлок молоточка
 return a.startRendering();
}

// меню: синтвейв на закате, 16 тактов. Хвост эха подмешан в начало, поэтому круг без шва
const NEON = { bpm: 84, chords: ['38:57,60,64,65', '34:58,62,65,69', '31:55,58,62,65', '33:57,62,64,67', '29:57,60,64,67', '36:55,60,62,67', '34:58,62,65,72', '33:57,61,64,67'], lead: '17:69 19.5:72 20.5:74 24:67 27:65 28:64 33:72 36:76 37.5:74 40:67 43.5:69 49:65 51.5:67 52.5:69 56:64 59:61' };
async function neon() {
 const sr = 24000, beat = 60 / NEON.bpm, len = 64 * beat, a = new OfflineAudioContext(2, (len + 7) * sr | 0, sr), mk = n => a['create' + n](), gn = (v, ...to) => { const g = mk('Gain'); g.gain.value = v; to.forEach(q => g.connect(q)); return g; }, hz = m => 440 * 2 ** ((m - 69) / 12);
 const out = gn(1, a.destination), rev = mk('Convolver'); rev.buffer = space(sr, 3, .4); rev.connect(gn(.5, out)); const send = v => gn(v, rev);
 const filt = (type, f, q, ...to) => { const n = mk('BiquadFilter'); n.type = type; n.frequency.value = f; n.Q.value = q; to.forEach(t => n.connect(t)); return n; };
 const lfo = (turns, depth, p) => { const o = mk('Oscillator'); o.frequency.value = turns / len; o.connect(gn(depth, p)); o.start(); };
 const note = (type, f, t, d, v, to, atk = .01, rel = .1, det = 0) => { const o = mk('Oscillator'), g = gn(0, to); o.type = type; o.frequency.value = f; o.detune.value = det; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.setValueAtTime(v, max(t + atk, t + d)); g.gain.setTargetAtTime(0, max(t + atk, t + d), rel); o.connect(g); o.start(t); o.stop(t + d + rel * 6 + atk); return o; };
 const wide = [-.6, .6].map(p => { const n = mk('StereoPanner'); n.pan.value = p; return n; }), padF = wide.map(p => { const f = filt('lowpass', 900, .5, p); lfo(2, 380, f.frequency); p.connect(out); p.connect(send(.5)); return f; });
 const bassF = filt('lowpass', 420, 1.5, out); lfo(4, 140, bassF.frequency);
 const arpP = mk('StereoPanner'); arpP.connect(out); lfo(8, .55, arpP.pan); const arpF = filt('lowpass', 1500, 2, arpP); lfo(3, 600, arpF.frequency); const echo = a.createDelay(1), fb = gn(.38, echo); echo.delayTime.value = beat * .75; arpF.connect(gn(.45, echo)); echo.connect(fb); echo.connect(arpP); echo.connect(send(.4));
 const leadF = filt('lowpass', 1700, .7, gn(1, out, echo), send(.7));
 const nb = new AudioBuffer({ length: sr, sampleRate: sr, numberOfChannels: 1 }), nd = nb.getChannelData(0); for (let i = 0; i < sr; i++) nd[i] = wn();
 const puff = (t, d, v, to) => { const s = mk('BufferSource'), g = gn(0, to); s.buffer = nb; g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t, d); s.connect(g); s.start(t, random() * .4); s.stop(t + d * 6); };
 const snF = filt('bandpass', 1500, .6, gn(.5, out), send(1)), hatF = filt('highpass', 6500, .5, out);
 NEON.chords.forEach((c, i) => { const [b, ns] = c.split(':'), root = +b, l = ns.split(',').map(Number), t0 = i * 8 * beat;
 l.forEach(m => [-9, 8].forEach((det, k) => note('sawtooth', hz(m), t0, 7.4 * beat, .03, padF[k], .7, .6, det)));
 for (let e = 0; e < 16; e++) note('sawtooth', hz(root + (e % 8 === 6 ? 12 : 0)), t0 + e * beat / 2, beat * .3, e % 2 ? .08 : .11, bassF, .006, .05);
 for (let e = 0; e < 32; e++) { if (e % 8 === 5) continue; const k = [0, 2, 1, 3, 2, 1, 3, 2][e % 8]; note('triangle', hz(l[k] + (e % 16 > 11 ? 12 : 0)), t0 + e * beat / 4, .04, .095 * (e % 4 ? .7 : 1), arpF, .004, .06); }
 for (let q = 0; q < 8; q++) { const t = t0 + q * beat, o = note('sine', 48, t, .05, .26, out, .003, .07); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(47, t + .07); if (q % 2) puff(t, .07, .16, snF); puff(t + beat / 2, .02, .035, hatF); } });
 NEON.lead.split(' ').forEach((q, i, l) => { const [b, m] = q.split(':').map(Number), n = l[i + 1] ? +l[i + 1].split(':')[0] : 63, d = min(3, n - b) * beat * .85; for (const det of [-5, 5]) { const o = note('sawtooth', hz(m), b * beat, d, .055, leadF, .06, .25, det), v = mk('Oscillator'); v.frequency.value = 5.2; v.connect(gn(7, o.detune)); v.start(b * beat + .4); v.stop(b * beat + d + 2); } });
 const r = await a.startRendering(), N = Math.round(len * sr), b = new AudioBuffer({ length: N, sampleRate: sr, numberOfChannels: 2 }); let e = 0;
 for (let c = 0; c < 2; c++) { const s = r.getChannelData(c), d = b.getChannelData(c); for (let i = 0; i < N; i++) d[i] = s[i]; for (let i = N; i < s.length; i++) d[i - N] += s[i]; for (let i = 0; i < N; i += 7) e += d[i] * d[i]; }
 const k = .1 / Math.sqrt(e / (N / 7) / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < N; i++) d[i] *= k; } return b;
}

// == МОДУЛЬ
export default function (ctx) {
 const { PLAN } = ctx, { YF, ROOMS, OPENINGS, BALCONY, STAIR, BLD } = PLAN, st = ctx.state;
 const cfg = st.sound = Object.assign(st.sound ?? {}, { ...DEF, ...st.sound });

 // заготовки: порциями по 3 мс, важное первым
 const bank = {}, queue = Object.keys(BANK).flatMap(k => Array.from({ length: BANK[k][2]?.n ?? 1 }, () => k)); let bakeMs = 0;
 const ready = (async () => { let t0 = performance.now(); const rest = () => new Promise(r => setTimeout(r, 12));
 queue.sort((a, b) => (/^(ui|leaf|crown|city|step:asphalt)/.test(b) ? 1 : 0) - (/^(ui|leaf|crown|city|step:asphalt)/.test(a) ? 1 : 0));
 for (const k of queue) { const [dur, make, o = {}] = BANK[k], sr = o.sr ?? 32000, N = dur * sr | 0, X = o.loop ? sr * .5 | 0 : 0, d = new Float32Array(N + X); SR = sr; const f = make();
 for (let i = 0; i < d.length;) { const e = min(d.length, i + 600); SR = sr; for (; i < e; i++) d[i] = f(i / sr); const now = performance.now(); if (now - t0 > 3) { bakeMs += now - t0; await rest(); t0 = performance.now(); } }
 for (let i = 0; i < X; i++) { const q = i / X * PI / 2; d[i] = d[i] * sin(q) + d[N + i] * cos(q); }  // шов петли
 let pk = 1e-6, e = 0; for (let i = 0; i < N; i++) { const v = abs(d[i]); if (v > pk) pk = v; e += v * v; }
 const b = new AudioBuffer({ length: N, sampleRate: sr, numberOfChannels: 1 }), c = b.getChannelData(0), g = o.loop || dur > 8 ? min(.1 / Math.sqrt(e / N), .98 / pk) : .9 / pk, F = X || k === 'clock' || k === 'hum' || k === 'cricket' || k === 'hopper' ? 0 : min(N, sr * .02 | 0); // фон по средней громкости, удары по пику
 for (let i = 0; i < N; i++) c[i] = d[i] * g * (N - i < F ? (N - i) / F : 1);
 (bank[k] ??= []).push(b); } bakeMs += performance.now() - t0; })();

 // карта помещений: звук идёт через проёмы
 const inR = (r, x, z, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
 const Q = ctx.shopShell, atHome = () => !/out|stair|shop/.test(here);
 function nodeAt(x, y, z) {
 if (Q && y < 3 && y > -1 && inR(Q, x, z)) return 'shop';
 if (y > YF - .7 && y < YF + 3.1) { for (const m of [0, .3]) for (const r of ROOMS) if (inR(r, x, z, m)) return r.part ?? r.id; if (inR(BALCONY, x, z, .1)) return 'balcony'; if (z > -.1 && z < .6 && x > 5.8 && x < 6.8) return 'common'; if (x > 7.1 && x < 9.9 && z > 6.5 && z < 7.1) return 'corr'; }
 return x > STAIR.x0 - .15 && x < STAIR.x1 + .35 && z > .05 && z < STAIR.z1 + .2 ? 'stair' : 'out';
 }
 const EDGES = []; let porch = null; const porchOpen = () => { porch ??= ctx.interactables.find(i => /the entrance door$/.test(txt(i))) ?? null; return porch && /^Close/.test(txt(porch)) ? 1 : 0; };
 const txt = i => { try { return typeof i.label === 'function' ? i.label() : i.label ?? ''; } catch { return ''; } };
 for (const o of OPENINGS) { if (o.join) continue; const u = (o.u[0] + o.u[1]) / 2, x = o.axis === 'x', y = YF + 1.1, s = q => x ? nodeAt(q, y, u) : nodeAt(u, y, q), a = s(o.a[0] - .25), b = s(o.a[1] + .25); if (a === b) continue;
 const w = o.win && !o.door; EDGES.push({ a, b, p: x ? [(o.a[0] + o.a[1]) / 2, y, u] : [u, y, (o.a[0] + o.a[1]) / 2], t: () => { if (w) return .17; if (!o.door) return .97; const k = ctx.doors?.[o.id]?.k ?? o.open ?? 0; return lerp(o.id === 'entry' ? .07 : .17, .94, k); } }); }
 EDGES.push({ a: 'balcony', b: 'out', p: [(BALCONY.x0 + BALCONY.x1) / 2, YF + 1.5, BALCONY.z0], t: () => .8 }, { a: 'stair', b: 'out', p: [0, 1.5, 0], t: () => lerp(.2, .8, porchOpen() / (1 + max(0, P.foot - 1) * .25)) });
 const gates = Q ? (Q.doors ?? [Q.door]).map(d => ({ d, p: [(d.x0 + d.x1) / 2, 1, Q.z1], was: 0 })) : [];
 for (const g of gates) EDGES.push({ a: 'shop', b: 'out', p: g.p, t: () => lerp(.22, .9, g.d.open) });
 const path = {}, first = {}; let exitP = null, here = 'out';
 function spread() {
 for (const k in path) delete path[k]; for (const k in first) delete first[k]; path[here] = 1; exitP = null;
 for (let n = 0; n < 6; n++) { let ch = false; for (const e of EDGES) { const t = e.t(); for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { const g = (path[a] ?? 0) * t; if (g > (path[b] ?? 0) + 1e-4) { path[b] = g; first[b] = a === here ? e : first[a]; if (b === 'out') exitP = e.p; ch = true; } } } if (!ch) break; }
 const flat = atHome(), low = (k, v) => { path[k] = max(path[k] ?? 0, v); }; low('out', flat ? .07 : .1); low('stair', .03); if (flat) for (const r of ROOMS) if (!r.part) low(r.id, .05); low('next', flat ? .3 : .02);
 }
 const cut = g => 520 * 34 ** min(1, g);   // стена съедает верх

 // граф
 let A = null, N = null, live = new Set(), T = 0, dead = false; const P = { x: 0, y: 0, z: 0, foot: 0 };
 const to = (p, v, k = .25) => { if (p.was !== undefined && abs(v - p.was) <= abs(p.was) * .012) return; p.was = v; p.setTargetAtTime(v, A.currentTime, k); };
 function boot(a) {
 A = a; live = new Set(); N = {}; deck = null; for (const b of Object.values(beds)) b.src = b.g = null; for (const q of Object.values(points)) q.v = null; ins.clear();
 const G = (v, ...o) => { const g = A.createGain(); g.gain.value = v; o.forEach(q => g.connect(q)); return g; };
 const post = G(.41, A.destination), lim = A.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 16; lim.attack.value = .003; lim.release.value = .22; lim.connect(post);
 N.main = G(0, lim); N.game = G(where ? 0 : 1, N.main); N.menu = G(1, N.main); N.ui = G(1, N.main); N.amb = G(1, N.game); N.mus = G(1, N.game); N.fx = G(1, N.game); N.car = A.createBiquadFilter(); N.car.frequency.value = 16000; N.car.Q.value = .3; N.car.connect(N.fx);
 N.echo = A.createConvolver(); N.echo.buffer = space(A.sampleRate, 1.9, .5); N.echo.connect(G(.9, N.game)); N.echoFx = G(0, N.echo); N.fx.connect(N.echoFx); N.echoAmb = G(0, N.echo); N.amb.connect(N.echoAmb);
 N.pan = A.createStereoPanner(); N.pan.connect(N.amb); N.wall = A.createBiquadFilter(); N.wall.frequency.value = 18000; N.wall.Q.value = .3; N.wall.connect(N.pan); N.out = G(0, N.wall);
 volumes(.01);
 }
 let duck = 1;
 const vol = k => (cl(cfg[k]) / FULL[k]) ** 1.6;
 function volumes(k = .15) { if (!N) return; to(N.amb.gain, vol('ambience') * muffle(), k); to(N.mus.gain, vol('music') * duck, k); to(N.menu.gain, vol('music') * duck, k); to(N.ui.gain, vol('effects') * duck, k); to(N.fx.gain, vol('effects') * duck, k); to(N.main.gain, cfg.on && !document.hidden ? 1 : 0, k); }
 // начальное меню (src/title.js): своя музыка, игра под ней молчит
 let where = ctx.title?.where ?? null, disc = null, deck = null, cutting = false;
 function menu(now) { where = now !== undefined ? now : ctx.title?.where !== undefined ? ctx.title.where : where;
 if (where && disc === null && !cutting) { cutting = true; neon().then(b => { disc = b; }, e => { console.warn('[sound] меню', e.message); disc = false; }).finally(() => { cutting = false; if (disc) menu(); }); }
 if (!N) return; to(N.game.gain, where ? 0 : 1, .3);
 if (!where) { if (deck) { deck.g.gain.setTargetAtTime(0, A.currentTime, .22); deck.s.stop(A.currentTime + 1.4); deck = null; } return; }
 if (deck || !disc || !cfg.on || cfg.music < .01) return;
 const s = A.createBufferSource(), g = A.createGain(); s.buffer = disc; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(.42, A.currentTime, .25); s.connect(g).connect(N.menu); s.start(); s.onended = () => g.disconnect(); deck = { s, g }; }
 ctx.on('title', w => { menu(w ?? null); }); ctx.on('titleMove', () => voice('uiMove', { bus: 'ui', gain: .07 })); ctx.on('titleOk', () => voice('uiOk', { bus: 'ui', gain: .1 }));
 let nap = 0; function wake() { if (!A?.suspend || A.constructor.name === 'OfflineAudioContext') return; clearTimeout(nap); const on = cfg.on && !document.hidden; if (on && A.state !== 'running') A.resume().catch(() => {}); volumes(on ? .3 : .12); if (!on) quiet?.pause(); if (!on) nap = setTimeout(() => A.suspend().catch(() => {}), 700); }
 // Айфон: беззвучный режим глушит Web Audio, пока страница не назовёт себя проигрывателем. До iOS 16.4 то же делает тихий зацикленный <audio>. В чужой рамке (iframe) назвать себя нельзя, там тоже нужен он
 const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; let quiet = null;
 function aloud(e) { if (navigator.audioSession) { try { if (navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {} if (window.top === window) return; } if (!IOS || !/^(touchend|click|pointerup)$/.test(e?.type)) return;
  if (!quiet) { const n = 4000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), s = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); }); s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); quiet = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); quiet.loop = true; quiet.setAttribute('playsinline', ''); }
  if (quiet.paused && cfg.on && !document.hidden) quiet.play().catch(() => {}); }
 function gesture(e) { if (dead) return; aloud(e); if (!A) { const C = window.AudioContext || window.webkitAudioContext; if (!C) { dead = true; return; } try { boot(ctx.audioCtx ??= new C()); } catch (e) { dead = true; console.warn('[sound]', e.message); return; } } if (A.state !== 'running') wake(); if (where || ctx.title?.where) menu(); }
 for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(e, gesture, true);
 document.addEventListener('visibilitychange', () => A && wake()); ctx.on('sound', () => A && wake());
 addEventListener('keydown', e => { if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName) && e.target.type !== 'range') return; cfg.on = !cfg.on; ctx.emit('sound'); });

 // голоса из точки
 const xyz = p => Array.isArray(p) ? p : [p.x, p.y, p.z], far = p => hypot(p[0] - P.x, p[1] - P.y, p[2] - P.z);
 function blockedByHouse(p) {
 const a = here === 'out' ? [P.x, P.z] : exitP ? [exitP[0], exitP[2] + (exitP[2] < 6 ? -.8 : .8)] : [P.x, P.z]; let t0 = 0, t1 = 1; for (const [o, d, lo, hi] of [[a[0], p[0] - a[0], BLD.x0, BLD.x1], [a[1], p[2] - a[1], BLD.z0, BLD.z1]]) { if (abs(d) < 1e-6) { if (o <= lo || o >= hi) return false; continue; } const m = (lo - o) / d, n = (hi - o) / d; t0 = max(t0, min(m, n)); t1 = min(t1, max(m, n)); } return t0 < t1; }
 // дача: стены дома глушат то, что по другую сторону; открытая дверь впускает двор
 const yard = () => ctx.dacha?.here ? ctx.dacha.yard : null;
 const through = v => { const D = yard(); if (D) return D.inside(P.x, P.y, P.z) === D.inside(...v.p) ? 1 : D.airy() ? .62 : .34; const n = v.node ?? nodeAt(...v.p), g = path[n] ?? .04; return n === 'out' && v.p[1] < 14 && blockedByHouse(v.p) ? g * .3 : g; };
 const setP = (n, p) => { if (n.positionX) p.forEach((v, i) => { n['position' + 'XYZ'[i]].value = v; }); else n.setPosition(...p); };
 function chain(v) {
 v.g = A.createGain(); v.lp = A.createBiquadFilter(); v.lp.Q.value = .3; v.pn = A.createPanner(); v.pn.panningModel = 'equalpower'; v.pn.distanceModel = 'inverse'; v.pn.refDistance = v.ref; v.pn.rolloffFactor = 1;
 setP(v.pn, v.p); const t = through(v); v.lp.frequency.value = cut(t); v.g.connect(v.lp).connect(v.pn).connect(N[v.bus]); return t; }
 const heard = v => { const d = far(v.p); return v.gain * through(v) * v.ref / max(v.ref, d); };
 const buf = n => bank[n] && pick(bank[n]);
 function voice(name, o = {}) {
 const b = buf(name); if (!A || !N || !b || !cfg.on || live.size >= (o.bus === 'amb' && !(o.loop && !o.to) ? 16 : MAXV)) return null;
 const v = { name, p: o.pos ? xyz(o.pos) : null, gain: o.gain ?? .3, ref: o.ref ?? 1.4, bus: o.bus ?? 'fx', node: o.node, loop: !!o.loop, to: o.to, on: true };
 if (v.p && !v.loop && heard(v) < .0012) return null;
 const s = v.src = A.createBufferSource(), t = A.currentTime + (o.delay ?? 0); s.buffer = b; s.loop = v.loop; s.playbackRate.value = o.rate ?? 1;
 if (v.p) { const w = chain(v); v.g.gain.value = 0; v.g.gain.setTargetAtTime(v.gain * w, t, v.loop ? .25 : .001); s.connect(v.g); if (v.to) { ['X', 'Y', 'Z'].forEach((c, i) => v.pn['position' + c]?.linearRampToValueAtTime(xyz(v.to)[i], t + o.time)); v.t0 = t; v.time = o.time; v.from = v.p; } }
 else { v.g = A.createGain(); v.g.gain.value = v.gain; s.connect(v.g).connect(N[v.bus]); }
  if (v.loop) s.start(t, random() * b.duration); else s.start(t); if (o.time && v.loop) s.stop(t + o.time + .5);
 live.add(v); s.onended = () => { live.delete(v); v.on = false; for (const n of [v.g, v.lp, v.pn]) n?.disconnect(); }; return v;
 }
 const quit = (v, k = .15) => { if (!v?.on) return; v.on = false; to(v.g.gain, 0, k); try { v.src.stop(A.currentTime + k * 6); } catch { /* уже молчит */ } };
 function update(v) { if (!v.p || !v.on) return; if (v.to) { const k = cl((A.currentTime - v.t0) / v.time), q = xyz(v.to); v.p = v.from.map((a, i) => a + (q[i] - a) * k); } const w = through(v), e = v.to && v.loop ? S(0, .15, (A.currentTime - v.t0) / v.time) * S(1, .85, (A.currentTime - v.t0) / v.time) : 1; to(v.g.gain, v.gain * w * e, .12); to(v.lp.frequency, cut(w), .12); }
 const sky = (n, o) => hum(n, { node: 'out', ...o }), hum = (n, o) => voice(n, { bus: 'amb', ...o }), play = (name, o) => { const v = voice(name, o); return () => quit(v); };
 // постоянные источники: далёкие не держим
 const points = {}; function point(id, name, pos, o = {}) { return points[id] = { name, o: { bus: 'amb', ...o, pos, loop: true }, want: 0, v: null }; }
 function points1() { for (const q of Object.values(points)) { const t = { p: xyz(q.o.pos), node: q.o.node, gain: q.want * (q.o.gain ?? .3), ref: q.o.ref ?? 1.4 }, h = q.want ? heard(t) : 0; if (q.v && !q.v.on) q.v = null; if (q.v) { if (h < .0014) { quit(q.v, .3); q.v = null; } else { q.v.gain = t.gain; if (q.v.pn && far(t.p) !== far(q.v.p)) { q.v.p = t.p; const n = q.v.pn; if (n.positionX) t.p.forEach((c, i) => n['position' + 'XYZ'[i]].setTargetAtTime(c, A.currentTime, .06)); else n.setPosition(...t.p); } } /* источник едет: звук едет с ним */ } else if (h > .002) q.v = voice(q.name, { ...q.o, gain: t.gain }); } }
 let nLoop = 0; const loop = (name, o = {}) => { const id = 'guest' + nLoop++; point(id, name, o.pos ?? [P.x, P.y, P.z], { bus: 'fx', ...o }).want = 1; return () => { const q = points[id]; if (q) { quit(q.v); delete points[id]; } }; };
 // вход для соседей
 const ins = new Map(); function at(pos) { gesture(); if (!N) return null; if (!pos) return N.fx; const p = xyz(pos), k = p.map(v => v.toFixed(1)).join(); let v = ins.get(k); if (!v) { v = { p, gain: /^(out|stair|shop)$/.test(nodeAt(...p)) ? 1 : 2.4, ref: 1.4, bus: 'fx', on: true }; const t = chain(v); v.g.gain.value = t * v.gain; ins.set(k, v); } return v.g; }

 // фон улицы
 const beds = { leafL: { n: 'leaf', pan: -.65 }, leafR: { n: 'leaf', pan: .65, rate: .93 }, crownL: { n: 'crown', pan: -.35, rate: 1.04 }, crownR: { n: 'crown', pan: .35, rate: .92 }, cityL: { n: 'city', pan: -.6 }, cityR: { n: 'city', pan: .6, rate: .95 }, cricketL: { n: 'cricket', pan: -.5 }, cricketR: { n: 'cricket', pan: .6, rate: .96 }, hopper: { n: 'hopper', pan: .2 } };
 function setBed(id, v, k = .5) { const b = beds[id]; if (v < .0008) { if (b.src) { to(b.g.gain, 0, .4); b.src.stop(A.currentTime + 2.5); live.delete(b); b.src = null; } return; }
 if (!b.src) { const f = buf(b.n); if (!f) return; b.src = A.createBufferSource(); b.src.buffer = f; b.src.loop = true; b.src.playbackRate.value = b.rate ?? 1; b.g = A.createGain(); b.g.gain.value = 0; const p = A.createStereoPanner(); p.pan.value = b.pan; b.src.connect(b.g).connect(p).connect(N.out); b.src.start(0, random() * f.duration); live.add(b); }
 to(b.g.gain, v, k); }
 // ветер: у каждого слоя своя неровная огибающая, порывы редкие, мягко набегают, долго спадают и проходят сбоку набок
 const airs = {}, gusts = []; let nextGust = rr(6, 20);
 function windy(id, pan, dt) { const e = airs[id] ??= { a: 1, b: 1, k: 1, d: 1 }; if ((e.k += dt / e.d) >= 1) { e.k = 0; e.a = e.b; e.b = rr(.85, 1.15); e.d = .5 * 24 ** random(); }
 let g = lerp(e.a, e.b, S(0, 1, e.k)); for (const q of gusts) { const t = T - q.t - (pan * q.dir + 1) * q.pass; if (t > 0) g += q.v * (1 - exp(-t / q.up)) * exp(-t / q.down); } return g; }
 function blow(c, dt) { if ((nextGust -= dt) < 0) { nextGust = 9 - 24 * Math.log(1 - random() * .95) * (1.2 - .5 * c); const dir = pick([-1, 1]); for (let i = 0, t = T, n = random() < .3 ? 2 : 1; i < n; i++, t += rr(1, 2.6)) gusts.push({ t, dir, v: rr(.25, .7) / (i + 1), up: rr(.9, 2), down: rr(3, 7), pass: rr(.4, 1.1) }); } while (gusts[0] && T - gusts[0].t > 30) gusts.shift(); }
 let G = 0, tone = 0; const LEAF = .07, CROWN = .08;
 // двор дачи летом: ветер то есть, то нет, листва отвечает порывам, вокруг птицы, вдали петух, кукушка и собака, у цветов шмель
 function yardAir(dt, D) {
 const h = st.hour, c = st.clouds ?? .25, x = P.x, z = P.z, night = max(S(20.2, 22, h), S(5.4, 4.2, h)), day = 1 - night, dawn = 1 + .8 * S(9.5, 6, h), inn = D.inside(x, P.y, z), g = inn ? D.airy() ? .6 : .32 : 1; G = 1;
 blow(c, dt); for (const [id, v] of [['leafL', .085], ['leafR', .085], ['crownL', .1], ['crownR', .1]]) setBed(id, v * (.42 + 2.1 * max(0, windy(id, beds[id].pan, dt) - .95)) * (1 - .4 * night), .15);
 setBed('cityL', 0); setBed('cityR', 0); setBed('cricketL', .06 * night); setBed('cricketR', .05 * night); setBed('hopper', .028 * S(9.5, 11.5, h) * S(20.5, 19, h) * (1 - .6 * c));
 to(N.out.gain, g, .4); to(N.wall.frequency, inn ? D.airy() ? 5200 : 1300 : 18000, .4); to(N.pan.pan, 0, .2); if (tone) { tone = 0; to(N.echoFx.gain, 0, .3); to(N.echoAmb.gain, 0, .3); }
 points.icebox.want = inn ? 1 : 0; const may = r => random() < r * dt / 60, round = (a, b, y0, y1) => { const q = random() * TAU, r = rr(a, b); return [x + cos(q) * r, rr(y0, y1), z + sin(q) * r]; };
 if (may(13 * day * dawn)) sky(pick(['tit', 'sparrow', 'sparrow', 'finch', 'finch', 'blackbird']), { pos: round(10, 28, 3, 9), gain: rr(.1, .2), ref: 5, rate: rr(.93, 1.07) });
 if (may(3 * day)) { const p = round(14, 26, 5, 9); for (let i = 0, n = pick([1, 2, 3]); i < n; i++) sky('coo', { pos: p, gain: .3, ref: 6, rate: .97, delay: i * 2.4 }); }
 if (may(1.6 * day * S(16, 18, h) + .5 * day)) { const a = round(20, 34, 16, 26); for (let i = 0; i < 2; i++) sky('swift', { pos: a, to: [2 * x - a[0], a[1], 2 * z - a[2]], time: 2.6, gain: .12, ref: 8, rate: rr(.95, 1.08), delay: i * .3 }); }
 if (may(.35 * day * dawn)) { const p = round(60, 80, 8, 12); for (let i = 0, n = 3 + random() * 6 | 0; i < n; i++) sky('cuckoo', { pos: p, gain: .5, ref: 14, delay: i * 1.35 }); }
 if (may(.4 * day * dawn)) sky('rooster', { pos: round(50, 75, 1, 2), gain: .42, ref: 12, rate: rr(.94, 1.04) });
 if (may(.45)) { const p = round(45, 70, 1, 2); for (let i = 0, n = 2 + random() * 5 | 0; i < n; i++) sky('bark', { pos: p, gain: .4, ref: 12, rate: .82, delay: i * rr(.38, .6) }); }
 if (!inn && may(1.8 * day * S(8, 10, h))) { const s = pick([-1, 1]), y = rr(.8, 1.6); sky('bee', { pos: [x - s * 5, y, z + rr(-2, 2)], to: [x + s * 6, y + .5, z + rr(-2, 2)], time: rr(3, 5), loop: true, gain: .12, ref: 1, rate: rr(.85, 1.2) }); }
 }
 function outside(dt) {
 { const D = yard(); if (D) return yardAir(dt, D); points.icebox.want = 0; }
 const h = st.hour, c = st.clouds ?? .25, x = P.x, z = P.z, night = max(S(20.2, 22, h), S(5.4, 4.2, h)), day = 1 - night;
 G = max(S(-46, -88, z), S(BLD.x1 + 11, BLD.x1 + 31, x) * S(16, -4, z)); const street = S(12, 17, z) * (1 - G), trees = .55 + .35 * S(10, -10, z) + .4 * G, wind = (.85 + .45 * c) * (1 - .35 * night);
 blow(c, dt); for (const [id, v] of [['leafL', LEAF], ['leafR', LEAF], ['crownL', CROWN], ['crownR', CROWN]]) setBed(id, v * trees * wind * windy(id, beds[id].pan, dt), .12);
 const city = (.55 + .3 * street) * (1 - .8 * G) * lerp(1, .5, night) * (1 + .2 * (S(7, 8, h) * S(10, 9, h) + S(17, 18, h) * S(20, 19, h))); setBed('cityL', .15 * city); setBed('cityR', .15 * city);
 const cr = night * (.55 + .5 * G) * (1 - .5 * street); setBed('cricketL', .055 * cr); setBed('cricketR', .045 * cr); setBed('hopper', .02 * S(10, 12, h) * S(20.5, 19, h) * (1 - .7 * c) * (.35 + .65 * G) * (1 - street));
 const w = path.out ?? 1; let g = here === 'out' ? 1 : w, pan = 0; if (here !== 'out' && first.out) { const q = first.out.p, dx = q[0] - x, dz = q[2] - z, d = hypot(dx, dz), a = ctx.player?.yaw ?? 0; g *= lerp(1, .5, S(.5, 5.5, d)); pan = max(-1, min(1, (dx * cos(a) - dz * sin(a)) / max(d, .4))) * (1 - w) * .7 * S(.2, 1.2, d); }
 const mf = muffle(); if (mf !== locked) { locked = mf; volumes(.2); } to(N.out.gain, mf < .3 ? g * .6 : g, .4); to(N.wall.frequency, mf < 1 ? mf < .3 ? 700 : 2200 : here === 'out' ? 18000 : cut(w), .4); to(N.pan.pan, pan, .15);
 const e = here === 'stair' ? .55 : here === 'bath' ? .1 : 0; if (e !== tone) { tone = e; to(N.echoFx.gain, e, .3); to(N.echoAmb.gain, e * .5, .3); }
 const may = r => random() < r * dt / 60, around = (a, b, y0, y1) => { const q = random() * TAU, r = rr(a, b); return [x + cos(q) * r, max(0, P.foot < 6 ? P.foot : 0) + rr(y0, y1), z + sin(q) * r]; };
 const bird = S(4.2, 5.4, h) * S(21, 20, h) * (1 - .45 * c), dawn = 1 + .9 * S(9.5, 6, h), near = lerp(1, .62, G);
 if (may((9 + 12 * G) * bird * dawn * (1 - .5 * street))) { const d = around(9 * near, 30 * near, 3, 9); if (d[2] < 0 || d[2] > 13 || d[0] < BLD.x0) sky(pick(['tit', 'sparrow', 'sparrow', 'finch', G > .4 ? 'blackbird' : 'tit']), { pos: d, gain: rr(.06, .14), ref: 5, rate: rr(.94, 1.06) }); }
 if (may((5 * S(18, 19.5, h) * S(21.8, 21, h) + 3 * S(4, 5, h) * S(8, 6.5, h)) * (1 + G))) sky('blackbird', { pos: around(14, 32, 6, 13), gain: .11, ref: 6, rate: rr(.92, 1.04) });
 if (may((9 * S(16.5, 18.5, h) * S(21.6, 20.8, h) + 1.5 * day) * (1 - .7 * c) * (1 - .5 * G))) { const a = around(20, 34, 16, 26), b = [2 * x - a[0] + rr(-15, 15), a[1] + 3, 2 * z - a[2]]; for (let i = 0; i < 2 + random() * 2; i++) sky('swift', { pos: a, to: b, time: 2.6, gain: .13, ref: 8, rate: rr(.95, 1.08), delay: i * rr(.2, .4) }); }
 if (may(lerp(5, .7, night) * (1 - .8 * G))) { const s = pick([-1, 1]), y = -2; sky('car', { pos: [-s * 80 + x * .3, y, 27 + s * 3], to: [s * 80 + x * .3, y, 27 + s * 3], time: rr(11, 17), loop: 1, gain: .5, ref: 7, rate: rr(.88, 1.15) }); }
 if (may(2.2 * S(9.5, 11, h) * S(21, 19.5, h) * (1 - .6 * c) * (1 - .6 * G))) for (let i = 0; i < 1 + random() * 2; i++) sky('kids', { pos: [-33 + rr(-6, 6), 5, -40 + rr(-5, 5)], gain: .5, ref: 5, rate: rr(.95, 1.2), delay: i * rr(.5, 1.3) });
 for (const f of flocks()) if (f.day() && far(f.p) < 34 && !f.up && may(7)) sky('coo', { pos: f.p, gain: .24, ref: 2.6, rate: rr(.92, 1.08) });
 }

 // фон квартиры и подъезда
 const C = [3.8, YF + 1, 3.3]; // холодильник в нише
 point('fridge', 'fridge', C, { gain: .13, ref: .9 }); point('clock', 'clock', [4.1, YF + 1.93, 1.02], { gain: .05, ref: 1 }); point('aqua', 'aqua', [5.69, YF + 1.1, 6.35], { gain: .14, ref: .9 }); point('gas', 'gas', [2.4, YF + .95, .9], { gain: .22, ref: 1, bus: 'fx' }); point('tv', 'tv', [6.7, YF + .9, 1.3], { gain: .5, ref: 1.1, bus: 'fx' });
 point('icebox', 'fridge', [-1200 + 3.75, 1.2, -1200 - 9.35], { gain: .1, ref: .9 }); // холодильник на даче
 for (let i = 0; i < 2; i++) point('lamp' + i, 'hum', [0, i ? 3.3 : YF + 2.44, 5.78], { gain: .012, ref: 1.2, node: 'stair' });
 const find = re => ctx.interactables.find(i => re.test(txt(i))); const got = {}; const watch = (k, re, on) => { const i = got[k] ??= find(re); return i && on.test(txt(i)) ? i : null; };
 if (Q) { [.2, .8].forEach((k, i) => point('cold' + i, 'fridge', [lerp(Q.x0, Q.x1, k), 1, Q.z0 + .6], { gain: .14, ref: 1.8, rate: 1.06 - i * .1 })); point('tubes', 'hum', [lerp(Q.x0, Q.x1, .5), 2.4, 10], { gain: .008, ref: 2.5 }); }
 point('cafe', 'cafe', IONKA, { gain: .5, ref: 3.5, node: 'out' });
 let cool = 1, coolT = 40;
 function home(dt) {
 const near = hypot(P.x - IONKA[0], P.z - IONKA[2]) < 90, hh = st.hour; points.cafe.want = near && hh > 8.5 && hh < 21 ? 1 : 0; if (near) IONKA[1] = (ctx.groundAt?.(IONKA[0], IONKA[2]) ?? 0) + 1.5;
 if (hh > 7 && hh < 20 && random() < (.04 + .22 * G) * dt / 60) for (let i = 0, n = pick([1, 3, 3, 5]); i < n; i++) voice('bell', { pos: BELL, node: 'out', gain: .35, ref: 110, delay: i * 3.1 + rr(0, .15), bus: 'amb' });
 const h = st.hour, flat = atHome(), may = r => random() < r * dt / 60;
 if ((coolT -= dt) < 0) { cool = cool ? 0 : 1; coolT = cool ? rr(70, 130) : rr(45, 90); if (flat) hum('thump', { pos: C, gain: .05, rate: 1.4 }); }
 if (Q) { points.cold0.want = points.cold1.want = points.tubes.want = 1; for (const g of gates) { const o = g.d.open, v = { pos: g.p, node: here, ref: 1.8 }; if (o && !g.was) { voice('latch', { ...v, gain: .07, rate: .8 }); voice('puff', { ...v, gain: .05, rate: .7 }); } if (!o && g.was) voice('shut', { ...v, gain: .13, rate: 1.15 }); g.was = o; } }
 points.fridge.want = cool; points.clock.want = points.aqua.want = 1; points.lamp0.want = points.lamp1.want = h > 19 || h < 7 ? 1 : .25;
 const g = watch('gas', /burners$/, /^Turn off/), t = watch('tv', /the TV$/, /^(Change|Turn off)/); points.gas.want = g ? 1 : 0; points.tv.want = t ? 1 : 0; for (const [k, i] of [['gas', g], ['tv', t]]) if (i) points[k].o.pos = [i.pos.x, i.pos.y, i.pos.z];
 if (flat) { const day = S(6.5, 8, h) * S(23.8, 22.5, h), wall = () => [rr(1, 10), YF + rr(-2.8, 1), pick([rr(.5, 6), rr(7, 12)])];
 if (may(1.1 * day)) { const p = wall(), n = 2 + random() * 5 | 0; for (let i = 0; i < n; i++) hum('thump', { pos: p, node: 'next', gain: .5, ref: 2, delay: i * rr(.5, .62), rate: rr(.9, 1.1) }); }
 if (may(.5 * day)) hum('tv', { pos: wall(), node: 'next', gain: .5, ref: 2.5, rate: rr(.88, 1.12) });
 if (may(1.3)) hum('creak', { pos: [P.x + rr(-3, 3), YF, P.z + rr(-3, 3)], node: here, gain: .03, rate: rr(.7, .95) }); }
 if (here === 'stair' && may(1.6)) hum(pick(['shut', 'heavy', 'latch']), { pos: [rr(-1, 1), rr(1, 13), 5.5], node: 'stair', gain: .12, ref: 3, rate: rr(.8, 1) });
 }

 // белый бус с патрулём (src/patrol.js): мотор, тормоза, дверь, шаги двоих
 let van = null, cabin = null, rev = .7, was = 0, locked = 1; const feet = [], nowCaught = () => ctx.patrol?.state === 'caught', muffle = () => nowCaught() ? .25 : ctx.alarm?.inside ? .1 : ctx.drive?.on && ctx.drive.inside ? .45 : 1;
 function patrol(dt) { const q = ctx.patrol, inn = nowCaught(); 
 if (cabin && !cabin.on) cabin = null; if (inn && !cabin) { cabin = voice('cabin', { gain: 0, loop: true }); if (cabin) to(cabin.g.gain, .34, .3); } if (!inn && cabin) { quit(cabin, .25); cabin = null; }
 if (van && !van.on) van = null; if (!q?.near || inn) { if (van) quit(van, .25); van = null; return; }
 const v = abs(q.speed ?? 0), p = [q.pos.x, (q.pos.y ?? 0) + .8, q.pos.z]; van ??= voice('van', { pos: p, gain: .46, ref: 7, loop: true }); if (!van) return;
 van.p = p; const n = van.pn, t = A.currentTime; if (n.positionX) p.forEach((c, i) => n['position' + 'XYZ'[i]].setTargetAtTime(c, t, .06)); else n.setPosition(...p);
 const g = [0, 4, 8, 14.5, 21, 40], i = max(0, g.findIndex((_, j) => v < (g[j + 1] ?? 1e9))), up = v - was > .02 ? 1 : 0; was = v; rev += (lerp(i ? 1 : .68, 1.5, cl((v - g[i]) / (g[i + 1] - g[i]))) - rev) * min(1, dt * 7);
 to(van.src.playbackRate, rev, .08); van.gain = .46 + .14 * S(0, 6, v) + .1 * up; }
 function march(dt) { const l = ctx.patrol?.team; if (!l) return; l.forEach((m, i) => { const f = feet[i] ??= { x: m.x, z: m.z, d: .4 }, d = hypot(m.x - f.x, m.z - f.z); f.x = m.x; f.z = m.z; if (!m.out || d > 1.5) { f.d = .4; return; }
 if ((f.d += d / lerp(.75, 1.35, S(1.6, 4, d / max(dt, .004)))) < 1) return; f.d %= 1; const k = floorAt(m.x, m.y, m.z); voice('step:' + k, { pos: [m.x, m.y + .1, m.z], gain: LOUD[k] * 2 * rr(.75, 1.15), ref: 2.2, rate: rr(.84, .94) }); }); }
 ctx.on('patrol', s => { if (s === 'stop' && ctx.patrol) voice('brake', { pos: ctx.patrol.pos, gain: .2, ref: 6 }); });
 ctx.on('patrolDoor', e => { const p = e?.pos ?? ctx.patrol?.pos; if (!p) return; const inn = nowCaught(), o = { pos: inn ? null : [p.x, (p.y ?? 0) + 1, p.z], ref: 4 }; if (e.open) voice('latch', { ...o, gain: .22, rate: .75 }); voice('slide', { ...o, gain: .24, delay: e.open ? .1 : 0 }); voice(e.open ? 'thump' : 'heavy', { ...o, gain: e.open ? .2 : .4, delay: e.open ? .75 : .62, rate: 1.25 }); });

 // Mini за рулём (src/drive.js): мотор, шины, удар, радио
 const car = {}; let carT = -9, radio = null, tuning = false, radioT = 3, station = '';
 function part(id, name, g, rate) { let v = car[id]; if (v && !v.on) v = null; if (g < .003) { if (v) quit(v, .1); car[id] = null; return; } v ??= voice(name, { gain: 0, loop: true, bus: 'car' }); car[id] = v; if (!v) return; to(v.g.gain, g, .07); if (rate) to(v.src.playbackRate, rate, .05); }
 let kiaOn = false; const kia = () => { const c = ctx.dacha?.here && !ctx.dacha.trip?.on && ctx.dacha.yard?.ride?.car, on = !!c?.on; if (on && !kiaOn) { carT = T; voice('starter', { gain: .2, bus: 'car', delay: .3 }); } else if (!on && kiaOn && ctx.dacha?.here) voice('stall', { gain: .16, bus: 'car' }); kiaOn = on; return on ? c : null; }; // старый седан на даче: dacha-ride.js
 function driving(dt) { const old = kia(), d = ctx.drive?.on ? ctx.drive : old ? old.motor : ctx.drive, on = !!d?.on;
 if (!on) { for (const k in car) if (car[k]) { quit(car[k], .08); car[k] = null; } if (radio) { to(radio.g.gain, 0, .1); radio.s.stop(A.currentTime + .6); radio = null; } radioT = 3; return; }
 const v = abs(d.speed ?? 0), n = cl(d.rpm ?? 0), gas = cl(d.gas ?? 0), slip = cl(d.slip ?? 0), f = lerp(28, 165, n), hi = S(.28, .55, n), e = (.24 + .2 * gas + .22 * n) * S(.75, 1.2, T - carT), soft = /ground|grass/.test(d.kind), go = S(.3, 16, v);
 to(N.car.frequency, d.inside ? 1500 : 16000, .15);
 part('lo', 'engLow', e * cos(hi * PI / 2) * 1.05, f / 45); part('hi', 'engHigh', e * sin(hi * PI / 2) * .8, f / 120);
 part('tyre', 'tyre', go * (soft ? .16 : d.kind === 'pave' ? .4 : .3), .75 + .025 * min(v, 25)); part('gravel', 'gravel', S(.2, 9, v) * (d.kind === 'ground' ? .42 : soft ? .22 : 0) * (1 + slip), .75 + .02 * min(v, 25));
 part('squeal', 'squeal', soft ? 0 : S(.25, .9, slip) * S(1, 4, v) * .3, .92 + .16 * slip);
 if (radio) to(radio.g.gain, d.inside ? .2 : .06, .3); else if (!old && !tuning && !M.v && !M.busy && cfg.music > .01 && (radioT -= dt) < 0) { tuning = true; station = pick(Object.keys(TUNES).filter(k => k !== station)); voice('static', { bus: 'mus', gain: d.inside ? .05 : .015 });
 record(station).then(b => { if (!ctx.drive?.on || !N) return; const s = A.createBufferSource(), h = A.createBiquadFilter(), l = A.createBiquadFilter(), g = A.createGain(); h.type = 'highpass'; h.frequency.value = 330; l.frequency.value = 2600; g.gain.value = 0; s.buffer = b; s.playbackRate.value = 1.12; s.connect(h).connect(l).connect(g).connect(N.mus); s.start(); live.add(s); radio = { s, g }; s.onended = () => { g.disconnect(); live.delete(s); if (radio?.s === s) { radio = null; radioT = rr(2, 6); } }; }).catch(x => { console.warn('[sound] радио', x.message); radioT = 60; }).finally(() => { tuning = false; }); } }
 ctx.on('drive', e => { const o = (g, x) => ({ gain: g, bus: 'car', ...x }); if (e === 'in') { carT = T; voice('shut', o(.22, { rate: 1.1 })); voice('starter', o(.2, { delay: .35 })); } else if (e === 'out') { voice('stall', o(.16)); voice('latch', o(.1, { delay: .5 })); voice('shut', o(.22, { delay: .95, rate: 1.1 })); }
 else if (e === 'bump') { const h = cl(ctx.drive?.hit ?? .4); if (h < .03) return; voice('thump', o(.12 + .4 * h, { rate: 1.1 })); voice('shut', o(.05 + .16 * h, { rate: .75 })); if (h > .5) voice('metal', o(.1 * h, { rate: 1.3 })); } else if (e === 'horn') voice('horn', o(.14)); });

 // шаги, прыжки
 let gone = 0, foot = 0, air = false, vy = 0, scr = false;
 const bounce = () => ctx.surfaces.find(s => s.bouncy && !s.off && P.x > s.x0 && P.x < s.x1 && P.z > s.z0 && P.z < s.z1 && abs((s.y ?? 0) - P.foot) < .25);
 const KIND = { wood: 'wood', pave: 'concrete', ground: 'ground', grass: 'grass', asphalt: 'asphalt' };
 function floorAt(x, y, z) { const n = nodeAt(x, y + .1, z); if (n === 'stair') return 'concrete'; if (/balcony|shop/.test(n)) return 'tile'; if (n !== 'out') return ROOMS.find(r => r.id === n)?.floor === 'tile' ? 'tile' : 'wood';
 return KIND[ctx.groundKind?.(x, z)] ?? 'ground'; }
 const LOUD = { wood: .11, tile: .1, concrete: .13, asphalt: .078, grass: .064, ground: .075, soft: .1 }, SOFT = /asphalt|grass|ground/;
 function walkSound(p, k = 1) { const m = bounce() ? 'soft' : floorAt(p.x, p.y, p.z), s = foot = 1 - foot, side = (s ? .12 : -.12); voice('step:' + m, { pos: [p.x + cos(p.yaw) * side, p.y + .6, p.z - sin(p.yaw) * side], node: here, gain: LOUD[m] * k * (SOFT.test(m) ? rr(.7, 1.2) : rr(.8, 1.1)), ref: 1.5, rate: rr(.93, 1.07) }); if (m === 'wood' && random() < .1) voice('creak', { pos: [p.x, p.y, p.z], node: here, gain: .035, rate: rr(.8, 1.1) }); }
 function legs(p, dt) {
 if (!p.active) return; if (ctx.drive?.on) { gone = .55; air = false; return; }
 if (p.grounded) { if (p.speed > .25 && p.speed < 8) { gone += p.speed * dt / .72; if (gone >= 1) { gone %= 1; walkSound(p, p.speed > 3 ? 1.5 : 1); } } else gone = .55; }
 if (air && p.grounded) { const v = -vy; if (v > 1) { if (bounce()) voice('springs', { gain: .07 * min(2.2, v / 2) }); else { walkSound(p, 1 + v * .3); walkSound(p, .6 + v * .3); voice('thump', { gain: .03 * min(v, 7), rate: 1.5 }); } } }
 if (!air && !p.grounded && p.vy > 1.5) { if (bounce()) voice('springs', { gain: .05, rate: 1.2 }); else walkSound(p, .8); voice('cloth', { gain: .035 }); }
 air = !p.grounded; vy = p.vy;
 }

 // двери
 const DK = {}, mid = id => { const e = OPENINGS.find(o => o.id === id); const u = (e.u[0] + e.u[1]) / 2, a = (e.a[0] + e.a[1]) / 2; return e.axis === 'x' ? [a, YF + 1, u] : [u, YF + 1, a]; };
 function doors() { for (const id in ctx.doors ?? {}) { const D = ctx.doors[id], q = DK[id] ??= { to: D.to, k: D.k, p: mid(id) }, big = id === 'entry';
 const node = far(q.p) < 3 ? here : nodeAt(q.p[0] + .4, YF + 1, q.p[2] + .3), o = g => ({ pos: q.p, node, gain: g, rate: rr(.95, 1.05) });
 if (D.to !== q.to) { q.to = D.to; if (big && D.to) voice('lock', o(.13)); else voice('latch', o(id === 'dBalcony' ? .13 : .1)); if (random() < .75) voice('hinge', { ...o(big ? .05 : .03), delay: big && D.to ? .4 : .08 }); }
 if (D.k !== q.k) { if (!D.k) { voice(big ? 'heavy' : 'shut', o(big ? .3 : .17)); if (big) voice('lock', { ...o(.09), delay: .35 }); } q.k = D.k; } } }

 // действия по E: по подписи или по полю sound: 'имя' у предмета
 const ACT = [[/^Put the kettle/, 'kettle', .3], [/^Open the fridge/, 'fridgeOpen', .16], [/^Close the fridge/, 'fridgeShut', .2], [/^Light the burners/, 'spark', .14], [/^Turn off the burners/, 'knob', .1], [/^Light the candles/, 'match', .1], [/^Blow out/, 'puff', .1], [/the TV$|the channel$/, 'click', .06], [/^(Hang|Bring back)/, 'cloth', .12], [/^Squeeze/, 'bars', .16], [/^Open the entrance/, 'iron', .16], [/^Close the entrance/, 'metal', .3, .45], [/peephole/, 'knob', .06], [/(light|lamp|garland|monitors?)$/, 'click', .12], [/^(Raise|Lower) the desk/, 'knob', .07], [/^Pick up the intercom/, 'knob', .1]];
 const own = it => { const l = txt(it); if (it.sound) return voice(it.sound, { pos: it.pos, node: here }); for (const [re, n, g, d] of ACT) if (re.test(l)) { if (n === 'iron') voice('latch', { pos: it.pos, node: here, gain: .16 }); voice(n, { pos: it.pos, node: here, gain: g, delay: d, rate: rr(.97, 1.03) }); return; } };
 function hook(it) { if (!it || it.heard) return; it.heard = true; const f = it.act; it.act = function (...a) { try { own(it); } catch (e) { console.warn('[sound]', e.message); } return f.apply(this, a); }; }

 // голуби: взлёт
 let birds = null; function flocks() { if (birds) return birds; const l = []; if (ctx.mini?.box) { l.push({ mini: true, up: 0, get p() { const b = ctx.mini.box; return [(b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2]; }, r: 3.6, n: 'flapFew', day: () => 1 }); } let m = null; ctx.scene?.traverse?.(o => { if (o.name === 'house:pigeons') m = o; }); if (m?.boundingSphere) { const c = m.boundingSphere.center; l.push({ p: [c.x, .2, c.z], r: 3, n: 'flap', day: () => st.hour > 5.5 && st.hour < 20.5 }); } return ctx.ready ? birds = l : l; }
 function pigeons(dt) { for (const f of flocks()) { if (f.mini && (ctx.drive?.on || ctx.drive?.busy)) { f.up = 24; continue; } const d = far(f.p); if (!f.up && d < f.r + .6 && f.day()) { f.up = 24; voice(f.n, { pos: f.p, to: [f.p[0] + rr(-6, 6), f.p[1] + 7, f.p[2] - 9], time: 2, node: 'out', gain: .34, ref: 2.4 }); } else if (f.up && d > 6) f.up = max(0, f.up - dt); } }

 // музыка: редко и ненавязчиво
 const M = { v: null, busy: false, last: -1e9, seen: {}, count: 0, idle: 0 };
 async function tune(name, gap = 210) { // gap: секунд тишины после прошлой пьесы
 if (!A || M.busy || M.v || !cfg.on || cfg.music < .01 || T - M.last < gap) return false; M.busy = true;
 try { const b = await record(name), s = A.createBufferSource(), g = A.createGain(); g.gain.value = .4; s.buffer = b; s.connect(g).connect(N.mus); s.start(A.currentTime + .1); M.v = s; M.name = name; M.count++; live.add(s); s.onended = () => { g.disconnect(); live.delete(s); M.v = null; M.last = T; M.idle = rr(330, 520); }; } catch (e) { console.warn('[sound] музыка', e.message); M.last = T; } finally { M.busy = false; } return true; }
 let inside = false, outT = 1e9, inT = 0;
 function mood(dt) { const p = ctx.player; if (!p?.active || ctx.drive?.on || where) return; const flat = atHome(), h = st.hour, due = async (k, name, gap) => { if (M.seen[k] || M.busy) return; if (await tune(name, gap)) M.seen[k] = 1; };
 inT += dt; if (inT > 2.5) due('start', 'start', 0);
 if (flat) { if (!inside && outT > 90) M.seen.home = 0; inside = true; outT = 0; if (M.seen.home === 0) due('home', 'home', 120); } else { inside = false; outT += dt; }
 if (h > 18.4 && h < 21) { if (M.seen.start) due('sunset', 'sunset', 150); } else if (h > 9 && h < 17) M.seen.sunset = 0;
 const H = ctx.botsad?.HOLE; if (H && hypot(P.x - H.x, P.z - H.z) < 6) due('hole', 'garden', 90);
 if (M.seen.start && !M.v && (M.idle -= dt) < 0) tune(G > .5 ? 'garden' : 'quiet', 300).then(ok => { if (!ok) M.idle = 40; }); }

 // кадр
 let slow = 0, cost = 0, frames = 0;
 function sense() { const p = ctx.player, c = ctx.camera; if (p) { P.x = p.x; P.z = p.z; P.foot = p.y; P.y = p.y + 1.65; } else { P.x = c.position.x; P.y = c.position.y; P.z = c.position.z; P.foot = P.y - 1.65; } const w = ctx.drive; if (w?.on && w.x !== undefined) { P.x = w.x; P.z = w.z; P.foot = w.y; P.y = w.y + 1.2; } here = nodeAt(P.x, P.foot, P.z);
 const l = A.listener, e = c.matrixWorld.elements, q = [P.x, P.y, P.z, -e[8], -e[9], -e[10], e[4], e[5], e[6]]; if (l.positionX) ['position', 'forward', 'up'].forEach((n, i) => { for (let j = 0; j < 3; j++) { const a = l[n + 'XYZ'[j]], v = q[i * 3 + j]; if (abs(v - (a.was ?? 1e9)) > .004) { a.was = v; a.setTargetAtTime(v, A.currentTime, .04); } } }); else { l.setPosition(...q.slice(0, 3)); l.setOrientation(...q.slice(3)); } }
 function tick(dt) { T += dt; if (!N || !cfg.on || A.state !== 'running' && !A.fake) return; const t0 = performance.now(), p = ctx.player;
 if (p) { legs(p, dt); hook(p.target); } march(dt); doors();
 if ((slow += dt) > .08) { menu(); sense(); spread(); outside(slow); home(slow); points1(); pigeons(slow); patrol(slow); driving(slow); mood(slow); for (const v of live) if (v.p) update(v); for (const v of ins.values()) { const w = through(v); to(v.g.gain, w * v.gain, .15); to(v.lp.frequency, cut(w), .15); }
 const s = document.body.classList.contains('shooting'); if (s && !scr) voice('shutter', { gain: .22 }); scr = s; slow = 0; }
 cost += performance.now() - t0; frames++; }
 let fails = 0; ctx.updaters.push(dt => { if (fails > 5) return; try { tick(dt); } catch (e) { fails++; console.warn('[sound]', e.message); } });
 ctx.sound = {
 get voiceOut() { return N?.main; }, get voiceVolume() { return vol('effects'); }, nodeAt,
 duck(on) { duck = on ? .68 : 1; volumes(on ? .08 : .3); },
 play, loop, at, tune, ready, get out() { gesture(); return N?.fx ?? null; }, get on() { return cfg.on; }, set on(v) { cfg.on = !!v; ctx.emit('sound'); },
 debug: { neon, boot, tick, bank, live: () => live, path, first, record, flocks, where: () => here, cost: () => ({ ms: cost / max(1, frames), bakeMs, voices: live.size, tunes: M.count }), } };
}
