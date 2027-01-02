// Экран в духе старых игр про город: мини-карта, часы, задания. Всё своё: рисунки кодом, шрифты системные.
// Живёт внутри #hud из ui.js, поэтому меню, глазок и снимок по P прячут его сами. Подробности: заметки player.md.
// Карта двора: © OpenStreetMap contributors, ODbL. Метры сцены; первая точка, дальше приращения. t r s p f h дороги, b дома, w g зелень, l ряды деревьев, x заборы.
const OSM = { t: '148 30 -5 0 -88 1 -87 1 -16 0 -48 0 -46 0 -19 0 -10 1 -11 3 -13 6 -15 6 -30 13|189 70 -7 -15 -8 -15 -5 -6 -7 -3 -7 -1|155 30 -7 0', r: '-210 4 4 -4 20 -23 18 -21 18 -21 28 -23 33 -15 26 3|148 30 8 4 5 6 2 5 5 9', s: '55 31 0 -4 0 -10 -5 -29 -53 -53 -26 -26 -21 -21|-145 126 7 -3 22 -9 26 -10 24 -8 16 -4 31 3|-89 -103 2 -10 5 -22 5 -24|47 55 -113 3 0 2 0 7 0 29|-98 -2 -11 -3 -7 -5 -34 -32 -32 33|42 -6 -66 0 -2 0 -5 6 -2 6 0 12 1 9 0 5|-63 -100 6 -51|50 -12 4 -5 7 -3 8 -1 22 2 11 3|14 -81 -17 16|-100 -44 2 42 2 18 0 4 0 12|-50 92 3 6 17 31 11 22 -1 5 -1 5 -1 5 -3 4 -3 4 -3 4 -62 29 -8 3 -7 4|-74 149 44 -20|86 152 1 -8 -6 -14 -3 -9 -7 -18 -5 -14 -7 -16 -6 -12 -6 -6|81 130 -3 1 -25 11 -46 22|53 142 -28 -62|59 73 -3 1 -14 5 -17 1 -27 -1|-147 3 31 -13', h: '-35 -86 6 -5|-60 -94 -3 -6|-172 -242 9 4 17 5 7 5 17 8 23 8 6 2 26 11 9 -2 20 10 15 10 19 15 11 14 10 15 8 19 7 12 16 26 6 15 15 21 12 12 3 7|84 -25 7 6|-42 -48 -5 -19 -3 -8|-66 58 -1 -18|2 -92 2 -8 9 -8 7 3 7 3 5 -4', f: '-35 -86 -15 11 -10 -19|194 41 -5 2 -7 -17 -9 -6 -11 -3 -11 -3 -8 3|-48 39 116 0 76 -2 5 2 5 6 11 28 2 7|143 17 -55 -1 -33 1 -80 1 -8 0 -15 0|48 11 -1 -14 -5 -3|-187 16 3 3 3 2 4 1 5 0 76 -2 48 -2|-50 -112 15 -16 4 4 21 20 12 12 12 11 18 19|143 17 0 9 0 4 1 5 0 2|-48 39 -19 1 -68 1 -4 0 -31 1 -3 0|-48 18 0 8 0 6 0 4 0 3|-135 41 1 28|-66 67 -68 2 0 5 18 40|-90 104 4 9 -2 1 -2 1 6 11 -25 11 8 22|-88 183 69 -32|-24 267 6 -1 51 -54 40 -39 3 -5 5 -8 2 -5 1 -7 -6 -17 -22 -57 -6 -13 -4 -4 -112 3|-25 18 1 -24', p: '308 -278 -25 7 -10 3 -7 2 -6 0 -11 -4 -12 -6 -14 -6 -16 0 -9 0 -29 4 -25 6 -13 4 -11 1 -8 2 -8 5 -37 26 -11 7 -9 5 -13 9 -20 9 17 25 15 29 15 29 5 10 8 9 42 46 43 47 8 7 11 6 9 -2 6 -10 6 -9 8 -7 7 -6 6 -3', b: '-42 -114 37 38 9 -8 -37 -38|-63 77 -1 -15 58 -2 0 16 -14 0 0 -3 -31 1 0 3|-132 63 0 -13 10 0 44 -1 0 13|98 60 15 38 -13 5 1 4 -6 2 -3 -7 6 -2 -11 -31 -7 3 -2 -7 6 -3 1 3|-64 9 20 0 0 -40 -21 1|61 12 56 0 0 -18 -56 0|18 190 9 9 50 -50 -9 -9|6 -64 37 38 9 -8 -38 -39|57 132 -14 -37 13 -4 13 37|11 158 15 -7 -20 -45 -15 6 4 10 3 -2 12 27 -3 1|7 72 0 -14 39 0 0 14|-125 -51 60 -4 -2 -14 -59 2|-84 -108 15 3 8 -50 -15 -2|-32 141 4 10 -55 26 -19 -40 24 -11 -2 -6 -4 2 -3 -7 37 -17 10 22 -35 16 2 3 -9 4 6 14 9 -4 2 3|-111 -76 0 -11 24 0 0 7 10 0 0 9 -21 0 0 -5|-39 -17 0 -13 7 0 0 13|-61 -63 4 4 7 -7 -5 -4|-65 -48 7 8 11 -10 -7 -7|-40 -70 7 11 7 -4 3 4 8 -5 -9 -16|-115 101 23 -9 2 3 -2 1 1 3 -21 8|126 82 4 10 -5 2 -4 -9|121 57 0 6 -8 0 -1 -5|87 134 10 -5 3 5 -11 5|-80 90 7 -2 1 3 -6 3', w: '-20 282 38 18 60 31 23 14 41 24 29 17 19 4 18 -4 12 -11 15 -22 -21 -15 -22 32 -22 -7 -12 -9 -4 -9 4 -10 6 -12 -4 -9 -12 -5 -6 4 1 9 -6 14 -8 5 -20 -10 -9 -6 5 -8 -2 -9 -29 -14 -10 -4 3 -14 11 -21 20 -18 21 -18 21 -16 21 -32 21 -51 3 -14 -15 -10 -10 -25 -10 -20 -9 -9 -9 -2 -25 0 -33 4 -6 6 4 5 29 -4 21 2 12 8 0 14 -9 18 -13 21 -14 9 1 16 -9 21 2 4 16 -16 4 -7 11 -13 5 -2 10 4 4 7 -8 19 -18 24 -34 37 -49 44 -22 18 -14 -11 -5 -3 -5 3 -7 6 -2 4|-113 160 9 -4 -8 -20 26 -11 -8 -15 -33 15|216 18 2 -4 3 -2 2 -4 2 -6 -3 -5 -2 -3 -1 -5 -1 -6 1 -3 -1 -3 -6 -8 -3 -5 -2 -3 -3 -1 -8 0 -6 3 -13 9 -7 2 -7 2 -3 -1 -5 -2 -2 -2 -38 -41 -21 -18 -7 -8 -1 -2 0 -2 3 -3 6 -2 6 1 9 7 12 12 6 4 3 2 2 0 0 -4 -3 -4 -3 -5 -13 -12 -8 -5 -2 -2 -5 -3 -4 -1 -3 2 -12 6 -3 2 -3 -2 -16 -22 -27 -52 -4 -8 -3 -7 -2 -2 -1 -1 -2 -1 -5 -1 -3 1 -4 2 -3 7 -2 2 2 7 2 6 2 6 5 7 29 50 10 15 2 6 8 7 23 28 10 9 -5 2 -4 3 0 4 15 15 4 3 6 -1 6 -5 5 4 14 16 -1 5 -3 5 2 6 4 5 5 1 13 -1 6 -1 -1 -5 3 -5 6 3 6 2 3 5 3 3 10 7 4 0 8 2 6 0 4 1|4 -193 -5 -4 -7 -2 -10 2 -5 6 -2 4 -7 -3 -21 -12 -8 -1 -35 -13 -44 -19 -40 -18 -35 -23 -19 -15 -6 4 -3 8 1 6 3 4 9 18 -7 19 -3 7 -3 22 -9 21 -2 5 6 12 4 6 7 4 15 -5 13 1 2 10 5 6 5 3 11 2 17 2 5 2 5 11 3 3 9 1 9 -5 16 2 5 6 15 1 6 -1 9 -4 9 7 -9 16 2 5 2 5 13 9 4 3 9 0 5 4 4 14 -1 15 6 10 8 20 19 3 41 -2 12 -2 9 1 16 5 12 -2 36 1 6 1 0 -5 -12 -9 -20 -19 -28 -37 -8 -11 -17 -29 -18 -31 -13 -19 -6 -10 -1 -5', l: '11 -199 36 65 23 43 76 77|22 -198 43 79 9 12 2 3 13 14 81 83', g: '69 -146 19 29 7 -5 -7 -12 -8 -11 -4 -5|-10 -182 14 -11 4 -3 15 27 8 15 11 19 10 19 7 12 6 10 3 5 16 16 13 15 15 15 -14 13 -8 -7 -43 -53 -33 -61 -20 -26|87 -116 -9 5 -28 -44 8 -5', x: '525 245 -67 -13 -14 -5 -6 -2 -8 -4 -7 -5 -19 -20 -55 -56 -21 -18 -10 -8 -13 -8 -37 -11 -43 -13 -16 -11 -4 -4 18 -10 -3 -11 -1 -2 9 -3 -5 -11 -2 -5 -6 2 -1 -1 -30 -17 -8 -1 -44 -5 -24 -26 -18 -14 -43 -53 -33 -61|-92 210 -1 -3 -2 -4 -15 -36 -1 -3 -2 -4 -14 -35 33 -15 3 -1 3 5 1 1 37 -17 3 0 12 0 26 54 8 20 -18 13 -42 21 -4 -9 -27 13|-64 9 0 6 -14 1 -15 0 -3 0 -6 1 -69 2 -7 -2 -10 -7 4 -31 31 -35 46 47|-93 16 -2 -49 17 0|-78 16 0 -49' };
const LINES = {}; for (const k in OSM) LINES[k] = OSM[k].split('|').map(s => { const n = s.split(' ').map(Number), o = [[n[0], n[1]]]; for (let i = 2; i < n.length; i += 2) o.push([o.at(-1)[0] + n[i], o.at(-1)[1] + n[i + 1]]); return o; });
const NORTH = [-0.755, -0.656];            // ось x смотрит на 139° от севера (light.js)
const C = { land: '#8d9a63', wood: '#6f8350', grass: '#a3ad72', road: '#d9cfb4', edge: '#6b6048', walk: '#c9bc97', trail: '#5b4a30', house: '#b9a07c', wall: '#4b3d2c', home: '#d2603f', fence: '#39402c', paper: '#fbfaf5', ink: '#241d2b', sun: '#f6b63c' };
const ROAD = [['h', 1.3], ['f', 2.2], ['p', 4.8], ['s', 4.4], ['r', 7], ['t', 10]]; // ширина, м
const COND = '"Avenir Next Condensed", "PT Sans Narrow", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif';
const TAU = Math.PI * 2;
const IONA = { x: 439, z: -357 };          // кофейня «Иона» в саду, пока точку у крыльца не даст ctx.botsad.iona

const CSS = `
#radar { position: absolute; left: calc(22px + var(--l)); bottom: calc(22px + var(--b)); width: 178px; height: 178px; filter: drop-shadow(0 2px 5px rgb(20 14 26 / .5)); }
#radar canvas { display: block; width: 100%; height: 100%; }
#score { position: absolute; top: calc(16px + var(--t)); right: calc(22px + var(--r)); text-align: right; color: #fff; }
#clock { font: 800 46px/.9 ${COND}; font-variant-numeric: tabular-nums; letter-spacing: .01em; -webkit-text-stroke: 6px ${C.ink}; paint-order: stroke fill; }
.hudded #tools { display: none; }
.hudded #menubtn { background: none; box-shadow: none; color: #fff; font: 700 19px/1 ${COND}; -webkit-text-stroke: 4px ${C.ink}; paint-order: stroke fill; }
.hudded #menubtn kbd { border-color: #fff; background: rgb(36 29 43 / .75); -webkit-text-stroke: 0; font-size: 15px; padding: 3px 6px; }
.hudded #place { left: auto; right: calc(26px + var(--r)); top: auto; bottom: calc(24px + var(--b)); padding: 0; background: none; box-shadow: none; color: #fff; font: italic 34px/1.1 var(--serif); -webkit-text-stroke: 5px ${C.ink}; paint-order: stroke fill; transform: translateX(14px); }
.hudded #place.on { transform: none; }
.touch.hudded #radar { left: calc(12px + var(--l)); top: calc(12px + var(--t)); bottom: auto; width: 104px; height: 104px; pointer-events: auto; }
.touch.hudded #menubtn { left: calc(126px + var(--l)); top: calc(14px + var(--t)); height: 46px; width: 46px; padding: 0; justify-content: center; font-size: 0; -webkit-text-stroke: 0; }
.touch.hudded #tools { display: grid; grid-template: 46px 46px / repeat(4, 46px); gap: 8px; right: auto; left: calc(126px + var(--l)); top: calc(14px + var(--t)); } .touch.hudded #tools button { width: 46px; height: 46px; grid-row: 2; } .touch.hudded #tools [data-do=phone] { grid-area: 1 / 2; }
html:not(.figure):not(.riding).hudded #tools [data-do=view], .touch.hudded #tools button:not([data-do=phone]):not([data-do=photo]):not([data-do=view]):not(.smoke):not(.chat) { display: none; }
.touch.hudded #score { right: calc(14px + var(--r)); } .touch.hudded #clock { font-size: 36px; }
.touch.hudded #place { right: calc(14px + var(--r)); bottom: auto; top: calc(128px + var(--t)); font-size: 25px; }
@media (orientation: portrait) { .touch.hudded #place { top: calc(98px + var(--t)); font-size: 22px; } }
@media (max-height: 480px) { .touch.hudded #task { left: calc(50% + 40px); top: calc(14px + var(--t)); bottom: auto; max-width: calc(100vw - 420px); font-size: 21px; } }
#task { position: absolute; left: 50%; bottom: calc(26px + var(--b)); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 480px); text-align: center; color: ${C.sun}; font: 800 30px/1.15 ${COND}; -webkit-text-stroke: 5px ${C.ink}; paint-order: stroke fill; text-wrap: balance; }
.asking #task, .away #task:not(.here) { visibility: hidden; } #task.opt { color: #fff; } #task.opt::after { content: " (optional)"; font-weight: 600; font-size: .72em; }
#done { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); width: max-content; max-width: 86vw; text-align: center; color: #fff; font: italic 400 clamp(32px, 5vw, 58px)/1.15 var(--serif); -webkit-text-stroke: 6px ${C.ink}; paint-order: stroke fill; opacity: 0; transition: opacity .7s; } #done.on { opacity: 1; }
#speed { position: absolute; left: calc(22px + var(--l)); bottom: calc(208px + var(--b)); width: 178px; text-align: center; color: #fff; font: 800 34px/1 ${COND}; font-variant-numeric: tabular-nums; -webkit-text-stroke: 5px ${C.ink}; paint-order: stroke fill; } #speed small { font-size: .6em; }
.touch #speed { left: auto; bottom: auto; right: calc(14px + var(--r)); top: calc(62px + var(--t)); width: auto; text-align: right; font-size: 28px; }
#alarm { position: absolute; left: 50%; top: 20%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 32px); text-align: center; color: #ff8f7a; font: 800 36px/1.1 ${COND}; -webkit-text-stroke: 6px ${C.ink}; paint-order: stroke fill; text-wrap: balance; } #alarm.safe { color: #b9e07a; }
.touch #alarm { font-size: 27px; -webkit-text-stroke-width: 5px; } @media (orientation: portrait) { .touch #alarm { top: 33%; } } @media (max-height: 480px) { .touch #alarm { top: 58%; } }
.hudded #tip { bottom: calc(74px + var(--b)); }
@media (max-width: 760px) { html:not(.touch) .asking #radar, html:not(.touch) .asking #speed, html:not(.touch) .asking #place { visibility: hidden; } .hudded #place { bottom: calc(212px + var(--b)); } .hudded #tip { bottom: calc(262px + var(--b)); max-width: calc(100vw - 32px); white-space: normal; text-align: center; } #task { max-width: calc(100vw - 240px); left: calc(50% + 100px); font-size: 24px; } }
@media (orientation: portrait) { .touch.hudded #task { left: calc(16px + var(--l)); transform: none; text-align: left; max-width: calc(100vw - 32px); bottom: auto; top: calc(130px + var(--t)); font-size: 21px; } }
#bigmap { position: fixed; inset: 0; z-index: 8; background: ${C.land}; color: ${C.ink}; touch-action: none; } #bigmap canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; } #bigmap canvas:active { cursor: grabbing; }
.shooting #bigmap { visibility: hidden; }
#bigmap header { position: absolute; left: calc(20px + var(--l)); right: calc(20px + var(--r)); top: calc(14px + var(--t)); display: flex; justify-content: space-between; align-items: center; pointer-events: none; }
#bigmap h2 { margin: 0; color: #fff; font: 800 46px/1 ${COND}; -webkit-text-stroke: 6px ${C.ink}; paint-order: stroke fill; }
#bigmap button { white-space: nowrap; pointer-events: auto; min-width: 48px; height: 48px; padding: 0 16px; border: 0; border-radius: 3px; background: ${C.ink}; color: #fff; font: 700 19px/1 ${COND}; } #bigmap .close { padding: 0; } #bigmap button:hover { background: #4a3a58; } #bigmap :focus-visible { outline-color: ${C.sun}; }
.mapkeys { position: absolute; right: calc(20px + var(--r)); bottom: calc(20px + var(--b)); display: flex; gap: 6px; } .mapkeys [data-map=in], .mapkeys [data-map=out] { padding: 0; font-size: 28px; }
#bigmap footer { position: absolute; left: calc(20px + var(--l)); bottom: calc(20px + var(--b)); padding: 9px 14px; border-radius: 3px; background: rgb(251 250 245 / .9); font-size: 15px; line-height: 1.5; max-width: calc(100vw - 420px); } #bigmap footer span { display: inline-block; margin-right: 14px; white-space: nowrap; } #bigmap footer canvas { display: inline-block; position: static; width: 20px; height: 20px; vertical-align: -5px; margin-right: 4px; cursor: auto; } #bigmap footer small { display: block; font-size: 12px; }
@media (max-width: 860px) { #bigmap footer { max-width: none; right: calc(20px + var(--r)); bottom: calc(78px + var(--b)); font-size: 14px; padding: 7px 10px; } .mapkeys { left: calc(20px + var(--l)); justify-content: flex-end; } }
@media (max-height: 480px) { #bigmap footer span { display: none; } #bigmap footer { right: auto; bottom: calc(20px + var(--b)); } }
.hudded #set, .hudded #help { --ink: #fff; --paper: #2d2138; --ink-soft: #cfc6d6; --rule: rgb(255 255 255 / .28); --pencil: #5fe6e4; border: 2px solid #5fe6e4; border-radius: 6px; background: linear-gradient(160deg, rgb(32 18 78 / .96), rgb(84 30 104 / .96)); color: #fff; padding: 16px 14px; filter: none; }
.hudded #set::before, .hudded #help::before { display: none; } .hudded #set h2, .hudded #help h2 { font: 800 32px/1.1 ${COND}; } .hudded #set .check input { accent-color: #5fe6e4; }
.hudded .chips button[aria-pressed=true] { background: #5fe6e4; border-color: #5fe6e4; color: #180a38; }
.nohud #hud > :not(#talk) { opacity: 0 !important; pointer-events: none; }
`;

export default function (ctx) {
  const p = ctx.player, hud = document.getElementById('hud');
  if (!p || !hud || ctx.query.has('cam')) return;
  const { PLAN, state } = ctx, { YF, STAIR: S, BLD: D, BALCONY: B } = PLAN, root = document.documentElement;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); root.classList.add('hudded');
  hud.insertAdjacentHTML('beforeend', `<div id="radar" role="img" aria-label="Mini-map"><canvas></canvas></div>
    <div id="score"><div id="clock" aria-label="Time"></div></div><div id="task" role="status" hidden></div><div id="done" role="status"></div><div id="alarm" role="alert" hidden></div><div id="speed" hidden><b></b> <small>km/h</small></div>`);
  const $ = s => hud.querySelector(s), radar = $('#radar canvas'), g = radar.getContext('2d'), clock = $('#clock'), taskBox = $('#task'), doneBox = $('#done');

  // ---------- карта местности: одни и те же краски на мини-карте и на большой ----------
  const trace = (c, l, close) => { c.beginPath(); l.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); if (close) c.closePath(); };
  // холст уже переведён в метры сцены; m: сколько метров в одной точке экрана
  // Сад рисуем из ctx.botsad.map, своей копии здесь нет: { roads, tracks, steps, buildings, water, lawns, hedges, garden, places: [{ x, z, name }] }, линии [[x, z], …];
  // roadW: ширина дорог по порядку roads; areas: [{ name, kind, p: [[x, z], …] }].
  const MORE = { s: 'roads', h: 'tracks', f: 'steps', b: 'buildings', g: 'lawns', a: 'water' };
  const park = () => ctx.botsad?.map?.garden ?? ctx.botsad?.GARDEN; // граница сада целиком, если есть, иначе ближний кусок
  const span = new WeakMap(), bounds = l => { let b = span.get(l); if (!b) { b = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of l) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } span.set(l, b); } return b; };
  // R: [x0, z0, x1, z1], что попадёт на холст; остальное не рисуем
  const DA = () => ctx.dacha?.here ? ctx.dacha.yard?.chart : null; // на даче своя карта: dacha-chart.js
  function paintLand(c, m, R = [-1e9, -1e9, 1e9, 1e9]) {
    const da = DA(); if (da) return da.paint(c, m);
    const M = ctx.botsad?.map, seen = l => { const b = bounds(l); return b[2] > R[0] - 12 && b[0] < R[2] + 12 && b[3] > R[1] - 12 && b[1] < R[3] + 12; };
    const all = (k, f) => { for (const l of LINES[k] || []) if (seen(l)) f(l); (M?.[MORE[k]] || []).forEach((l, i) => { if (seen(l)) f(l, k === 's' ? M.roadW?.[i] : 0); }); }, fill = (k, col) => all(k, l => { c.fillStyle = col; trace(c, l, true); c.fill(); });
    c.lineJoin = c.lineCap = 'round';
    c.fillStyle = C.land; c.fillRect(-2000, -2000, 4000, 4000);
    fill('w', C.wood); if (park()) { c.fillStyle = C.wood; trace(c, park(), true); c.fill(); } fill('g', C.grass);
    for (const a of M?.areas || []) if (seen(a.p)) { c.fillStyle = /water|pond|lake/.test(a.kind) ? '#8fb9c9' : /wood|scrub|forest/.test(a.kind) ? '#64784a' : C.grass; trace(c, a.p, true); c.fill(); }
    fill('a', '#8fb9c9');
    const DS = ctx.district; for (const [e, s] of [[1, C.edge], [0, C.road]]) for (const q of DS?.ways || []) if (seen(q.p)) { c.strokeStyle = s; c.lineWidth = Math.max(q.w, 1.6 * m) + e * 2.4 * m; trace(c, q.p); c.stroke(); }
    if (ctx.westRoute && seen(ctx.westRoute)) {
      c.save(); c.strokeStyle = '#146799'; c.lineWidth = 2 * m;
      c.setLineDash([5 * m, 3 * m]); trace(c, ctx.westRoute); c.stroke(); c.restore();
    }
    all('l', l => { c.strokeStyle = '#55693b'; c.lineWidth = 4; c.setLineDash([.1, 7]); trace(c, l); c.stroke(); c.setLineDash([]); });
    for (const [k, w] of ROAD) if (k !== 'h') all(k, (l, own) => { c.strokeStyle = C.edge; c.lineWidth = (own || w) + 2.4 * m; trace(c, l); c.stroke(); });
    for (const [k, w] of ROAD) all(k, (l, own) => { c.strokeStyle = k === 'h' ? C.trail : k === 'f' ? C.walk : C.road; c.lineWidth = Math.max(own || w, 1.6 * m); if (k === 'h') c.setLineDash([2.2, 2.6]); trace(c, l); c.stroke(); c.setLineDash([]); });
    for (const l of M?.hedges || []) if (seen(l)) { c.strokeStyle = '#46592f'; c.lineWidth = Math.max(1, 1.2 * m); trace(c, l); c.stroke(); }
    all('x', l => { c.strokeStyle = C.fence; c.lineWidth = 1.6 * m; trace(c, l); c.stroke(); });
    const house = (l, col) => { c.fillStyle = col; c.strokeStyle = C.wall; c.lineWidth = 1.5 * m; trace(c, l, true); c.fill(); c.stroke(); };
    for (const l of DS?.homes || []) if (seen(l)) house(l, C.house); all('b', l => house(l, C.house)); house([[D.x0, D.z0], [D.x1, D.z0], [D.x1, D.z1], [D.x0, D.z1]], C.home);
  }
  const layer = (x0, z0, x1, z1, k, draw) => { const cv = document.createElement('canvas'); cv.width = (x1 - x0) * k; cv.height = (z1 - z0) * k; const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, -x0 * k, -z0 * k); draw(c, 1 / k, [x0, z0, x1, z1]); return { cv, x0, z0, k }; };
  function paintFlat(c, whole) {
    const box = (r, col) => { c.fillStyle = col; c.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0); };
    if (whole) {
      box({ x0: 1.1, x1: 10.18, z0: 0, z1: D.z1 }, C.wall); box(B, C.walk);
      for (const r of PLAN.ROOMS) box(r, r.floor === 'tile' ? '#cfd3c4' : '#d8b98a');
      for (const o of PLAN.OPENINGS) if (!o.win || o.door) { c.fillStyle = o.join ? '#cfd3c4' : '#efe3c6'; o.axis === 'x' ? c.fillRect(o.a[0] - .02, o.u[0], o.a[1] - o.a[0] + .04, o.u[1] - o.u[0]) : c.fillRect(o.u[0], o.a[0] - .02, o.u[1] - o.u[0], o.a[1] - o.a[0] + .04); }
        else { c.fillStyle = '#a9cfe4'; o.axis === 'x' ? c.fillRect(o.a[0], o.u[0], o.a[1] - o.a[0], o.u[1] - o.u[0]) : c.fillRect(o.u[0], o.a[0], o.u[1] - o.u[0], o.a[1] - o.a[0]); }
    }
    c.fillStyle = C.wall; c.fillRect(S.x0 - .38, S.z0 - .51, S.x1 - S.x0 + .76, S.z1 - S.z0 + .9); box(S, C.walk);
    c.strokeStyle = '#8d7f60'; c.lineWidth = .05; for (let z = S.zm; z <= S.zl; z += .3) { c.beginPath(); c.moveTo(S.x0, z); c.lineTo(S.x1, z); c.stroke(); }
    c.fillStyle = C.wall; c.fillRect(-.06, S.zm, .12, S.zl - S.zm);
    if (whole) { const e = PLAN.OPENINGS[0]; c.fillStyle = '#efe3c6'; c.fillRect(e.a[0] - .02, e.u[0], e.a[1] - e.a[0] + .04, e.u[1] - e.u[0]); }
  }
  // Лист местности 420 м вокруг игрока. Следующий рисуем заранее, по плитке за кадр, и подменяем готовым.
  let land = null, next = null, stale = false; const CUT = 6;
  function sheet() { const cx = Math.round(p.x / 50) * 50, cz = Math.round(p.z / 50) * 50; stale = false; next = Object.assign(layer(cx - 210, cz - 210, cx + 210, cz + 210, 3, () => {}), { cx, cz, i: 0 }); }
  function tile() {
    const n = next, c = n.cv.getContext('2d'), a = 420 / CUT, x = n.x0 + n.i % CUT * a, z = n.z0 + Math.floor(n.i / CUT) * a;
    c.save(); c.beginPath(); c.rect(x, z, a, a); c.clip(); paintLand(c, 1 / n.k, [x, z, x + a, z + a]); c.restore();
    if (++n.i === CUT * CUT) { land = n; next = null; key = ''; }
  }
  const sheetNow = () => { sheet(); while (next) tile(); };
  const flat = layer(-3, -3, 12, 15, 32, c => paintFlat(c, true)), stair = layer(-3, -3, 3, 9, 32, c => paintFlat(c, false));

  // ---------- отметки ----------
  const mid = b => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
  const ICON = {
    home(c) { c.moveTo(-6, 0); c.lineTo(0, -6.5); c.lineTo(6, 0); c.lineTo(4.3, 0); c.lineTo(4.3, 5.5); c.lineTo(-4.3, 5.5); c.lineTo(-4.3, 0); c.closePath(); },
    car(c) { c.moveTo(-7, 3); c.lineTo(-7, 0); c.lineTo(-4.6, -.8); c.lineTo(-3, -4.4); c.lineTo(3.4, -4.4); c.lineTo(5.2, -.6); c.lineTo(7, .2); c.lineTo(7, 3); c.closePath(); c.moveTo(-1.9, 3.4); c.arc(-3.8, 3.4, 1.9, 0, TAU); c.moveTo(5.7, 3.4); c.arc(3.8, 3.4, 1.9, 0, TAU); },
    van(c) { c.moveTo(-7.5, 3.4); c.lineTo(-7.5, -4.6); c.lineTo(3.6, -4.6); c.lineTo(6.4, -1); c.lineTo(7.5, -.4); c.lineTo(7.5, 3.4); c.closePath(); c.moveTo(-2.3, 3.8); c.arc(-4.2, 3.8, 1.9, 0, TAU); c.moveTo(6, 3.8); c.arc(4.1, 3.8, 1.9, 0, TAU); },
    stop(c) { c.moveTo(-6, 5); c.lineTo(-6, -5); c.quadraticCurveTo(-6, -7.4, -3.6, -7.4); c.lineTo(3.6, -7.4); c.quadraticCurveTo(6, -7.4, 6, -5); c.lineTo(6, 5); c.closePath(); c.rect(-5, 5, 2.6, 2.4); c.rect(2.4, 5, 2.6, 2.4); c.moveTo(-4.4, -5); c.lineTo(-4.4, .4); c.lineTo(4.4, .4); c.lineTo(4.4, -5); c.closePath(); c.moveTo(-2.4, 2.9); c.arc(-3.5, 2.9, 1.1, 0, TAU, true); c.moveTo(4.6, 2.9); c.arc(3.5, 2.9, 1.1, 0, TAU, true); },
    cup(c) { c.moveTo(-5, -3.6); c.lineTo(5, -3.6); c.lineTo(3.6, 7); c.lineTo(-3.6, 7); c.closePath(); c.moveTo(-6, -7); c.lineTo(6, -7); c.lineTo(6, -5); c.lineTo(-6, -5); c.closePath(); },
    hole(c) { c.moveTo(-7, 6); c.lineTo(-7, -5); c.lineTo(-4.4, -5); c.lineTo(-4.4, 6); c.closePath(); c.moveTo(7, 6); c.lineTo(7, -5); c.lineTo(4.4, -5); c.lineTo(4.4, 6); c.closePath(); c.moveTo(2, 0); c.arc(0, 0, 2, 0, TAU); },
    dot(c) { c.arc(0, 0, 6.5, 0, TAU); },
    rail(c) { c.moveTo(-4.8, 4); c.lineTo(-4.8, -4); c.quadraticCurveTo(-4.8, -7, 0, -7); c.quadraticCurveTo(4.8, -7, 4.8, -4); c.lineTo(4.8, 4); c.closePath(); c.moveTo(-3.6, 4.6); c.lineTo(-6, 7.4); c.lineTo(-3.8, 7.4); c.lineTo(-1.8, 4.6); c.closePath(); c.moveTo(3.6, 4.6); c.lineTo(6, 7.4); c.lineTo(3.8, 7.4); c.lineTo(1.8, 4.6); c.closePath(); c.rect(-3, -4.6, 6, 3.4); },
    bike(c) { for (const x of [-4.6, 4.6]) { c.moveTo(x + 3.2, 2.6); c.arc(x, 2.6, 3.2, 0, TAU); } c.moveTo(-4.6, 2.6); c.lineTo(-1.8, -3); c.lineTo(3, -3); c.lineTo(4.6, 2.6); c.lineTo(3.4, 2.6); c.lineTo(2, -1.4); c.lineTo(-.6, 3.2); c.closePath(); c.rect(-3.4, -5, 3.6, 1.5); c.rect(2, -5.6, 3.4, 1.4); },
    bag(c) { c.moveTo(-5.6, -2.6); c.lineTo(5.6, -2.6); c.lineTo(6.6, 6.8); c.lineTo(-6.6, 6.8); c.closePath(); c.moveTo(-3.4, -2.6); c.arc(0, -2.8, 3.4, Math.PI, 0); c.lineTo(1.8, -2.6); c.arc(0, -2.8, 1.8, 0, Math.PI, true); c.closePath(); },
    bread(c) { c.moveTo(-7, 1.5); c.bezierCurveTo(-7, -6.5, 7, -6.5, 7, 1.5); c.quadraticCurveTo(7, 5, 3.6, 5); c.lineTo(-3.6, 5); c.quadraticCurveTo(-7, 5, -7, 1.5); c.closePath(); },
    cross(c) { c.moveTo(-2.3, -6.8); c.lineTo(2.3, -6.8); c.lineTo(2.3, -2.3); c.lineTo(6.8, -2.3); c.lineTo(6.8, 2.3); c.lineTo(2.3, 2.3); c.lineTo(2.3, 6.8); c.lineTo(-2.3, 6.8); c.lineTo(-2.3, 2.3); c.lineTo(-6.8, 2.3); c.lineTo(-6.8, -2.3); c.lineTo(-2.3, -2.3); c.closePath(); },
    tent(c) { c.moveTo(-7.4, -1); c.lineTo(-5, -6); c.lineTo(5, -6); c.lineTo(7.4, -1); c.lineTo(5.6, -1); c.lineTo(5.6, 6); c.lineTo(-5.6, 6); c.lineTo(-5.6, -1); c.closePath(); },
    stair(c) { c.moveTo(-6.5, 6); c.lineTo(-6.5, 2.4); c.lineTo(-2.2, 2.4); c.lineTo(-2.2, -1.2); c.lineTo(2.2, -1.2); c.lineTo(2.2, -5); c.lineTo(6.5, -5); c.lineTo(6.5, 6); c.closePath(); },
    tree(c) { c.moveTo(0, -8); c.lineTo(5.4, -.4); c.lineTo(3, -.4); c.lineTo(6.4, 4.6); c.lineTo(1.3, 4.6); c.lineTo(1.3, 7.6); c.lineTo(-1.3, 7.6); c.lineTo(-1.3, 4.6); c.lineTo(-6.4, 4.6); c.lineTo(-3, -.4); c.lineTo(-5.4, -.4); c.closePath(); },
    sun(c) { for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, r = i % 2 ? 4.6 : 7.4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); },
    paw(c) { c.moveTo(4, 3.4); c.ellipse(0, 3, 4.2, 3.6, 0, 0, TAU); for (const [x, y] of [[-5, -1.2], [-1.9, -4.4], [1.9, -4.4], [5, -1.2]]) { c.moveTo(x + 1.7, y); c.ellipse(x, y, 1.7, 2.3, 0, 0, TAU); } },
    cock(c) { c.moveTo(-1.8, 3.4); c.lineTo(-5.4, -6.4); c.lineTo(5.4, -6.4); c.lineTo(1.8, 3.4); c.closePath(); c.moveTo(2.4, 5); c.arc(0, 5, 2.4, 0, TAU); },
    fire(c) { c.moveTo(0, -8); c.bezierCurveTo(1.5, -4, 5.6, -2.4, 5.6, 2.2); c.bezierCurveTo(5.6, 8.8, -5.6, 8.8, -5.6, 2.2); c.bezierCurveTo(-5.6, -.4, -4, -2, -3.2, -3.6); c.bezierCurveTo(-2.4, -2.4, -1.6, -2, -1.2, -2); c.bezierCurveTo(-1.6, -4.4, -1, -6.6, 0, -8); c.closePath(); },
    cards(c) { c.moveTo(-6.6, -4.4); c.lineTo(-.4, -6.6); c.lineTo(3.4, 4.4); c.lineTo(-2.8, 6.6); c.closePath(); c.moveTo(1.4, -7); c.lineTo(7, -5.6); c.lineTo(4.8, 3.4); c.closePath(); },
    eye(c) { c.moveTo(-7.6, 0); c.quadraticCurveTo(0, -8.4, 7.6, 0); c.quadraticCurveTo(0, 8.4, -7.6, 0); c.closePath(); c.moveTo(2.5, 0); c.arc(0, 0, 2.5, 0, TAU, true); },
    flag(c) { c.rect(-5.4, -7.2, 1.7, 14.6); c.moveTo(-3, -7); c.lineTo(6.6, -3.4); c.lineTo(-3, .4); c.closePath(); },
    ask(c) { c.moveTo(-2, -7.4); c.lineTo(2, -7.4); c.lineTo(1.3, 2.2); c.lineTo(-1.3, 2.2); c.closePath(); c.moveTo(2, 5.6); c.arc(0, 5.6, 2, 0, TAU); },
    goal(c) { c.moveTo(0, -8); c.lineTo(7, 0); c.lineTo(0, 8); c.lineTo(-7, 0); c.closePath(); },
    pin(c) { c.moveTo(0, 8); c.bezierCurveTo(-2, 3, -6, 1, -6, -3); c.arc(0, -3, 6, Math.PI, 0); c.bezierCurveTo(6, 1, 2, 3, 0, 8); c.closePath(); c.moveTo(2, -3); c.arc(0, -3, 2, 0, TAU, true); },
  };
  let pin = null, task = null;             // своя метка; задание { text, x, z, y }, координаты числом или функцией
  const goal = () => { if (!task || ctx.dacha?.here && !task.dacha) return null; const q = typeof task.x === 'function' ? task.x() : task.at?.() ?? task; return q && isFinite(q.x) && isFinite(q.z) ? q : null; };
  const xz = q => ({ x: q.x, z: q.z }), shopAt = () => { const d = ctx.shopShell?.door; return ctx.shop?.pos ? xz(ctx.shop.pos) : d ? { x: (d.x0 + d.x1) / 2, z: d.z } : { x: (PLAN.SHOP.x0 + PLAN.SHOP.x1) / 2, z: D.z1 }; };
  // метка: { x, z, icon, color, text? }; кто её видит, решает список ниже
  const near = q => q && Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < 1500 ? q : null; // метка, поставленная на другой карте, не видна
  const marks = (big, k) => DA() ? [...DA().marks(big, k), ...(ctx.room?.on ? ctx.room.marks() : []).filter(near), near(pin) && { ...pin, icon: 'pin', color: '#ff8fa3', far: true, name: pin.name ?? 'Your marker' }].filter(Boolean) : [
    { x: -435, z: -17, icon: 'home', color: '#f2ce92', name: "Artists' House", label: 1 },
    { x: -264, z: 16, icon: 'home', color: '#b9e07a', name: 'School 133', label: 1 },
    { x: -373.6, z: 100.6, icon: 'cup', color: '#ffd9a0', name: 'Espresso bar', label: 1 },
    { x: 0, z: .3, icon: 'home', color: '#fff', far: true, name: 'Home' },
    ctx.mini?.box && !ctx.drive?.on && { ...(isFinite(ctx.mini.x) && isFinite(ctx.mini.z) ? xz(ctx.mini) : mid(ctx.mini.box)), icon: 'car', color: '#8fd0c4', name: 'Mini' },
    ctx.dacha?.kiaAt && { ...ctx.dacha.kiaAt, icon: 'car', color: '#cfd6dc', name: 'Old car' },
    { ...shopAt(), icon: 'cup', color: '#ffd9a0', name: 'Supermarket' },
    { ...xz(ctx.botsad?.iona ?? IONA), icon: 'cup', color: '#b9e07a', name: 'Iona', label: 1 },
    ctx.dacha?.stop && { ...ctx.dacha.stop, icon: 'stop', color: '#8fc4ff', name: 'Bus to Hlevakha', label: 1 },
    ctx.botsad?.HOLE && { ...ctx.botsad.HOLE, icon: 'hole', color: '#e6e0d2', name: 'Hole in the fence' },
    ...(ctx.room?.on ? ctx.room.marks() : []).filter(near), ...(ctx.mates?.marks() ?? []),
    ctx.friend?.pos && !ctx.friend.gone && { x: ctx.friend.pos.x, z: ctx.friend.pos.z, icon: 'dot', color: '#7db7ff', text: state.hero === 'vlados' ? 'D' : 'V', far: true, name: state.hero === 'vlados' ? 'Denis' : 'Vlados' },
    ctx.patrol?.near && { ...xz(ctx.patrol.pos), icon: 'van', color: '#fff', far: true, name: 'White van' },
    near(pin) && { ...pin, icon: 'pin', color: '#ff8fa3', far: true, name: 'Your marker' },
    (q => q && { x: q.x, z: q.z, icon: 'goal', color: C.sun, far: true, name: 'Where to go' })(goal()),
  ].filter(Boolean);
  function icon(c, m, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); ICON[m.icon](c);
    c.lineJoin = 'round'; c.strokeStyle = C.ink; c.lineWidth = 3.4; c.stroke(); c.fillStyle = m.color; c.fill();
    if (m.text) { c.fillStyle = C.ink; c.font = `800 10px ${COND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(m.text, 0, .6); }
    c.restore();
  }

  // ---------- мини-карта ----------
  let size = 0, dpr = 1, key = '', zoom = 0;
  function fit() { const w = radar.clientWidth; dpr = Math.min(devicePixelRatio || 1, 2); if (!w || size === w && radar.width === Math.round(w * dpr)) return; size = w; radar.width = radar.height = Math.round(w * dpr); key = ''; }
  const inFlat = () => Math.abs(p.y - YF) < 1.2 && p.x > 1.1 && p.x < 10.2 && p.z > -1.1 && p.z < D.z1;
  const inStair = () => p.x > S.x0 - .3 && p.x < S.x1 + .4 && p.z > S.z0 - .3 && p.z < S.z1 + .3;
  function drawRadar(dt) {
    fit(); if (!size) return;
    const v = ctx.drive?.on ? Math.abs(ctx.drive.speed) : p.speed, home = inFlat(), up = !home && inStair(), want = home || up ? size / 9.5 : size / (v > 9 ? 165 : v > 3 ? 125 : 95); // точек экрана на метр
    zoom = !zoom || (zoom > 8) !== (want > 8) ? want : zoom + (want - zoom) * Math.min(1, dt * 2);
    const M = marks(), k2 = [p.x.toFixed(2), p.z.toFixed(2), p.yaw.toFixed(3), zoom.toFixed(2), home, up && Math.round((p.y - PLAN.PLINTH) / PLAN.STOREY), ...M.map(m => m.x.toFixed(1) + m.z.toFixed(1) + (m.text ?? ''))].join();
    if (k2 === key) return; key = k2;
    const L = home ? flat : up ? (Math.abs(p.y - YF) < .7 ? flat : stair) : land, r = size / 2, R = r - 7, s = zoom / L.k, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size); g.save(); g.translate(r, r);
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.save(); g.clip();
    g.fillStyle = L === land ? C.land : '#3a3040'; g.fillRect(-r, -r, size, size);
    g.rotate(p.yaw); g.scale(s, s); g.drawImage(L.cv, -(p.x - L.x0) * L.k, -(p.z - L.z0) * L.k); g.restore();
    g.lineWidth = 7; g.strokeStyle = C.ink; g.beginPath(); g.arc(0, 0, R + 1, 0, TAU); g.stroke();
    g.lineWidth = 1.6; g.strokeStyle = C.paper; g.beginPath(); g.arc(0, 0, R - 2, 0, TAU); g.stroke();
    const at = (x, z) => [x * cs - z * sn, x * sn + z * cs], e = R - 5, f = size / 178;
    const [nx, nz] = at(...(DA() ? [0, -1] : NORTH)); g.fillStyle = C.ink; g.beginPath(); g.arc(nx * (R - 1), nz * (R - 1), 9.5 * Math.max(f, .8), 0, TAU); g.fill();
    g.fillStyle = C.paper; g.font = `800 ${14 * Math.max(f, .8)}px ${COND}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx * (R - 1), nz * (R - 1) + .8);
    for (const m of M) { let [x, y] = at((m.x - p.x) * zoom, (m.z - p.z) * zoom); const d = Math.hypot(x, y); if (d > e) { if (!m.far && (DA() || d > e * 3)) continue; x *= e / d; y *= e / d; } if ((home || up) && !/dot|goal|pin/.test(m.icon)) continue; icon(g, m, x, y, Math.max(f, .8)); }
    g.scale(f, f); g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 8); g.lineTo(0, 4.5); g.lineTo(-7, 8); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = C.ink; g.stroke(); g.fillStyle = '#fff'; g.fill();
    if (up) { const n = Math.max(1, Math.min(PLAN.FLOORS, Math.round((p.y - PLAN.PLINTH) / PLAN.STOREY) + 1)); g.font = `800 20px ${COND}`; g.lineWidth = 5; g.strokeText('Floor ' + n, 0, 56); g.fillText('Floor ' + n, 0, 56); }
    g.restore();
  }

  // точка внутри многоугольника
  const within = (l, x, z) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > z) !== (l[j][1] > z) && x < (l[j][0] - l[i][0]) * (z - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };

  // ---------- задания ----------
  // task({ text, x, z, y }): строка внизу и жёлтая метка; x, z нет — только строка; at: () => ({ x, y, z }) — цель движется. task(null): убрать.
  // optional: true — строка белая и с пометкой: шаг можно пропустить.
  // done(text): спокойное сообщение посередине, задание снимается. Гулять можно и без них.
  let doneT;
  function setTask(o) { task = o?.text ? { ...o } : null; taskBox.hidden = !task; taskBox.textContent = task?.text ?? ''; taskBox.classList.toggle('opt', !!task?.optional); taskBox.classList.toggle('here', !!task?.dacha); key = ''; }
  function done(text) { setTask(null); doneBox.textContent = text; doneBox.classList.add('on'); clearTimeout(doneT); doneT = setTimeout(() => doneBox.classList.remove('on'), 4200); }
  // белый бус (patrol.js): что делать прямо сейчас
  const ALARM = { stop: 'They spotted you. Run to the yard!', chase: 'They spotted you. Run to the yard!', wait: 'Safe here' }, alarmBox = $('#alarm'), speedBox = $('#speed');
  const alarm = s => { const t = ctx.patrol?.mine === false ? '' : ALARM[s] ?? ''; if (alarmBox.textContent !== t) alarmBox.textContent = t; alarmBox.classList.toggle('safe', s === 'wait'); alarmBox.hidden = !t; };
  ctx.on('patrol', alarm); ctx.on('patrolMine', () => alarm(ctx.patrol?.state)); alarm(ctx.patrol?.state);
  // метка в самом мире: янтарная стрелка вниз над целью и над своей меткой
  const T = ctx.THREE, cone = new T.Mesh(new T.ConeGeometry(.24, .5, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color: C.sun, fog: false })); cone.name = 'hud:goal'; cone.visible = false; ctx.scene.add(cone);
  ctx.on('shoot', () => { cone.visible = false; }); // в снимок по P метка не попадает
  let turn = 0;
  function sign(dt) {
    const q = p.active && !p.pauses.has('talk') && !p.pauses.has('patrol') && !document.body.classList.contains('nohud') ? goal() ?? near(pin) : null; cone.visible = !!q; if (!q) return;
    turn += dt; const d = Math.hypot(q.x - p.x, q.z - p.z), y = q.y ?? (inFlat() && d < 12 ? YF : ctx.groundAt?.(q.x, q.z) ?? 0);
    cone.position.set(q.x, y + 2.25 + Math.sin(turn * 2.4) * .09, q.z); cone.rotation.y = turn * 1.3; cone.scale.setScalar(d < 4 ? Math.max(.3, d / 4) : Math.max(1, Math.min(6, d / 14))); if (d < 1.2) cone.visible = false; // вблизи меньше, вплотную не нужна
  }
  const goalTick = () => { if (pin && Math.hypot(pin.x - p.x, pin.z - p.z) < (DA() ? 4 : 2)) { pin = null; key = ''; } }; // дошли до своей метки

  // ---------- большая карта ----------
  // Перетаскивание, колесо, щипок, стрелки и + −; щелчок ставит свою метку, щелчок по ней убирает. Крупно видна планировка квартиры.
  const box = document.getElementById('bigmap'), cv = box?.querySelector('canvas'), bc = cv?.getContext('2d');
  const PLACES = [[10, 31, 'Bastionna Street'], [-54, -11, 'Old cinema'], [95, 84, 'Kindergarten'], [-66, 138, 'School'], [-72, -131, 'House of Artists'], [190, -235, 'Botanical garden', 1]];
  const view = { x: 0, z: 0, k: 3 }; let W = 0, H = 0, ask = 0, pile = [];
  const big = !!box, draw = () => { ask ||= requestAnimationFrame(() => { ask = 0; paintBig(); }); };
  const sx = x => W / 2 + (x - view.x) * view.k, sz = z => H / 2 + (z - view.z) * view.k;
  function word(c, t, x, y, px, it) { c.font = it ? `italic ${px}px "PT Serif", Georgia, serif` : `700 ${px}px ${COND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = px / 4; c.strokeStyle = 'rgb(251 250 245 / .85)'; c.strokeText(t, x, y); c.fillStyle = C.ink; c.fillText(t, x, y); }
  function arrow(c, x, y, s) { c.save(); c.translate(x, y); c.rotate(-p.yaw); c.scale(s, s); c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 8); c.lineTo(0, 4.5); c.lineTo(-7, 8); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); c.fillStyle = '#fff'; c.fill(); c.restore(); }
  function paintBig() {
    if (box.hidden) return;
    const d = Math.min(devicePixelRatio || 1, 2), k = view.k, c = bc; W = box.clientWidth; H = box.clientHeight;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    c.setTransform(k * d, 0, 0, k * d, sx(0) * d, sz(0) * d); paintLand(c, 1 / k, [view.x - W / 2 / k, view.z - H / 2 / k, view.x + W / 2 / k, view.z + H / 2 / k]); const da = DA(); if (k > 9 && !da) paintFlat(c, true); c.setTransform(d, 0, 0, d, 0, 0);
    const put = [], free = (x, y, a, b) => { if (put.some(q => Math.abs(q[0] - x) < q[2] + a && Math.abs(q[1] - y) < q[3] + b)) return false; put.push([x, y, a, b]); return true; }; // на даче подписи не лезут друг на друга
    if (da) put.push([sx(p.x), sz(p.z), 13, 13]);
    else if (k > 24) { for (const r of PLAN.ROOMS) if (!r.part) word(c, r.name, sx((r.x0 + r.x1) / 2), sz((r.z0 + r.z1) / 2), Math.min(20, k * .42)); word(c, B.name, sx((B.x0 + B.x1) / 2), sz((B.z0 + B.z1) / 2), Math.min(18, k * .4)); }
    else for (const [x, z, t, main] of [...PLACES, ...(ctx.botsad?.map?.places || []).map(q => [q.x, q.z, q.name])]) if (k > 1.25 || main) word(c, t, sx(x), sz(z), main ? 24 : 17, main);
    if (da) { const q = []; pile = []; for (const m of marks(1, k)) { const X = sx(m.x), Y = sz(m.z), o = m.icon !== 'home' && q.find(o => Math.abs(sx(o.x) - X) < 24 && Math.abs(sz(o.z) - Y) < 24 && o.icon !== 'pin' && m.icon !== 'pin'); /* значки в куче: рисуем один и число */ if (o) { let P = pile.find(P => P.o === o); if (!P) pile.push(P = { o, L: [o] }); P.L.push(m); } else { q.push(m); put.push([X, Y, 12, 12]); } } for (const m of q) icon(c, m, sx(m.x), sz(m.z), 1.4); for (const m of q) { const Y = sz(m.z) + 24, t = 15; c.font = `700 ${t}px ${COND}`; const w2 = c.measureText(m.name).width / 2 + 3, X0 = sx(m.x), X = X0 > 0 && X0 < W ? Math.max(w2 + 4, Math.min(W - w2 - 4, X0)) : X0; if (free(X, Y, w2, 9)) word(c, m.name, X, Y, t); } for (const { o, L } of pile) { const X = sx(o.x) + 11, Y = sz(o.z) - 10; c.fillStyle = C.ink; c.beginPath(); c.arc(X, Y, 9, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.font = `800 13px ${COND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(L.length, X, Y + .8); } for (const [x, z, t, a, b] of da.words) if (k >= a && k < (b ?? 99) && free(sx(x), sz(z), t.length * 4 + 4, 9)) word(c, t, sx(x), sz(z), a ? 13 : 17, !a); }
    else for (const m of marks()) { if (k > 9 && m.icon === 'home' && !m.label) continue; icon(c, m, sx(m.x), sz(m.z), 1.5); if (m.label) word(c, m.name, sx(m.x), sz(m.z) + 24, 17); }
    arrow(c, sx(p.x), sz(p.z), 1.6);
    const n = [W - 46, 104 + (parseFloat(getComputedStyle(box).getPropertyValue('--t')) || 0)]; c.fillStyle = C.ink; c.beginPath(); c.arc(n[0], n[1], 21, 0, TAU); c.fill(); // компас: север не вверху, дом стоит ровно
    c.save(); c.translate(...n); c.rotate(da ? 0 : Math.atan2(NORTH[0], -NORTH[1])); c.fillStyle = C.sun; c.beginPath(); c.moveTo(0, -19); c.lineTo(5, -9); c.lineTo(-5, -9); c.closePath(); c.fill(); c.restore();
    c.fillStyle = '#fff'; c.font = `800 17px ${COND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', n[0], n[1] + 1);
  }
  function legend() {
    const f = box.querySelector('footer'), da = DA(), pic = m => { const q = document.createElement('canvas'); q.width = q.height = 40; const c = q.getContext('2d'); icon(c, m, 20, 20, 2); return q; };
    f.replaceChildren(...da ? da.groups().filter(g => g.n).map(g => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', g.on); b.append(pic(g), g.name, Object.assign(document.createElement('b'), { textContent: g.n })); b.onclick = () => { da.toggle(g.id); if (!g.on) show(g.all()); key = ''; legend(); draw(); }; return b; }) : marks().map(m => { const s = document.createElement('span'); s.append(pic(m), m.name); return s; }));
    const s = document.createElement('small'); s.textContent = `${p.touch ? 'Tap' : 'Click'} to set or remove your marker. ${da ? '' : '© OpenStreetMap contributors'}`; f.append(s);
  }
  const city = { x0: -480, x1: 480, z0: -480, z1: 480 }; // дальше ничего не нарисовано
  let edge = city; const spread = () => { edge = DA()?.edge ?? city; if (edge !== city) return; const M = ctx.botsad?.map; for (const l of [park(), ...(M?.roads || []), ...(M?.steps || []), ...(M?.buildings || [])]) if (l) { const b = bounds(l); edge.x0 = Math.min(edge.x0, b[0]); edge.z0 = Math.min(edge.z0, b[1]); edge.x1 = Math.max(edge.x1, b[2]); edge.z1 = Math.max(edge.z1, b[3]); } };
  const keep = () => { view.x = Math.max(edge.x0, Math.min(edge.x1, view.x)); view.z = Math.max(edge.z0, Math.min(edge.z1, view.z)); draw(); };
  function zoomAt(f, X = W / 2, Y = H / 2) { const k = Math.max(.45, Math.min(70, view.k * f)), x = view.x + (X - W / 2) / view.k, z = view.z + (Y - H / 2) / view.k; view.k = k; view.x = x - (X - W / 2) / k; view.z = z - (Y - H / 2) / k; keep(); }
  // открыли раздел, а его метки за краем: отъезжаем ровно настолько, чтобы было видно
  function show(L, must) { const X = [p.x, ...L.map(m => m.x)], Z = [p.z, ...L.map(m => m.z)], a = Math.min(...X), b = Math.max(...X), u = Math.min(...Z), v = Math.max(...Z), low = H < 480 ? 112 : 190, top = H < 480 ? 76 : 100; if (!must && L.every(m => sx(m.x) > 30 && sx(m.x) < W - 30 && sz(m.z) > top && sz(m.z) < H - low)) return; view.k = Math.max(.45, Math.min(6, (W - 90) / Math.max(20, b - a), (H - top - low) / Math.max(20, v - u))); view.x = (a + b) / 2; view.z = (u + v) / 2 + (low - top) / 2 / view.k; keep(); }
  const me = () => { view.x = p.x; view.z = p.z; view.k = DA() ? 2 : inFlat() ? Math.min(46, innerWidth / 10, innerHeight / 14) : 3.4; keep(); };
  function tapMap(X, Y) {
    const x = view.x + (X - W / 2) / view.k, z = view.z + (Y - H / 2) / view.k; if (DA()?.tap(x, z, 14 / view.k)) return;
    const hit = DA() ? marks(1, view.k).filter(m => m.icon !== 'pin').map(m => [Math.hypot(sx(m.x) - X, sz(m.z) - Y), m]).sort((a, b) => a[0] - b[0])[0] : null; // попал в значок: метка встаёт точно на него
    const heap = hit?.[0] < 24 && pile.find(P => P.L.some(m => m.x === hit[1].x && m.z === hit[1].z)); if (heap && view.k < 6) { zoomAt(Math.max(1.6, Math.min(6 / view.k, 40 / (view.k * Math.max(1, ...heap.L.map(m => Math.hypot(m.x - heap.o.x, m.z - heap.o.z)))))), X, Y); return; } // куча значков: приближаем, пока не разойдутся
    pin = pin && Math.hypot(sx(pin.x) - X, sz(pin.z) - Y) < 22 ? null : hit?.[0] < 24 ? { x: hit[1].x, z: hit[1].z, name: hit[1].name } : { x, z }; key = ''; legend(); draw();
  }
  if (big) {
    ctx.on('bigmap', on => { if (on) { W = box.clientWidth; H = box.clientHeight; spread(); const da = DA(); box.classList.toggle('da', !!da); if (da) show(da.marks(1), 1); else me(); legend(); ctx.botsad?.loadMap?.()?.catch?.(() => {}); } }); // сад целиком; придёт событие 'map'
    ctx.on('map', () => { next = null; stale = true; spread(); draw(); });
    const F = new Map(); let gone = 0;
    cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; try { cv.setPointerCapture(e.pointerId); } catch { /* отпущен */ } if (!F.size) gone = 0; F.set(e.pointerId, [e.clientX, e.clientY]); });
    cv.addEventListener('pointermove', e => {
      const a = F.get(e.pointerId); if (!a) return; const o = [...F].find(q => q[0] !== e.pointerId)?.[1], dx = e.clientX - a[0], dy = e.clientY - a[1]; gone += Math.hypot(dx, dy) + (o ? 99 : 0);
      if (o) { const was = Math.hypot(a[0] - o[0], a[1] - o[1]), now = Math.hypot(e.clientX - o[0], e.clientY - o[1]); view.x -= dx / 2 / view.k; view.z -= dy / 2 / view.k; if (was > 8) zoomAt(now / was, (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); }
      else if (gone > 6) { view.x -= dx / view.k; view.z -= dy / view.k; keep(); }
      a[0] = e.clientX; a[1] = e.clientY;
    });
    const up = e => { if (F.delete(e.pointerId) && !F.size && gone <= 6 && e.type === 'pointerup') tapMap(e.clientX, e.clientY); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * .0025), e.clientX, e.clientY); }, { passive: false });
    box.querySelector('.mapkeys').addEventListener('click', e => { const q = e.target.dataset.map; if (q === 'in') zoomAt(1.5); else if (q === 'out') zoomAt(1 / 1.5); else if (q === 'me') me(); });
    addEventListener('keydown', e => {
      if (box.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
      if (s) { e.preventDefault(); view.x += s[0] * 60 / view.k; view.z += s[1] * 60 / view.k; keep(); }
      else if (/^(Equal|NumpadAdd)$/.test(e.code)) zoomAt(1.3); else if (/^(Minus|NumpadSubtract)$/.test(e.code)) zoomAt(1 / 1.3);
    });
    addEventListener('resize', draw); $('#radar').addEventListener('click', () => { if (p.active && !p.paused) ctx.openMap?.(); });
  }

  // ---------- карта на экране паузы ----------
  ctx.on('menu', on => {
    const cv = document.getElementById('menumap'); if (!on || !cv?.clientWidth) return;
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2), da = DA(), k = h / (da ? 330 : 210); spread(); cv.width = w * d; cv.height = h * d;
    const c = cv.getContext('2d'), cx = da ? p.x : Math.max(-60, Math.min(edge.x1, p.x)), cz = da ? p.z : Math.max(edge.z0, Math.min(20, p.z - 30));
    c.setTransform(k * d, 0, 0, k * d, (w / 2 - cx * k) * d, (h / 2 - cz * k) * d); paintLand(c, 1 / k); c.setTransform(d, 0, 0, d, 0, 0);
    const X = x => w / 2 + (x - cx) * k, Y = z => h / 2 + (z - cz) * k;
    for (const m of marks()) icon(c, m, X(m.x), Y(m.z), 1.3);
    c.save(); c.translate(X(p.x), Y(p.z)); c.rotate(-p.yaw); c.scale(1.3, 1.3); c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 8); c.lineTo(0, 4.5); c.lineTo(-7, 8); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); c.fillStyle = C.sun; c.fill(); c.restore();
  });

  addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && p.active && !p.paused && !e.ctrlKey && !e.metaKey && !e.altKey) document.body.classList.toggle('nohud'); });
  addEventListener('resize', () => { key = ''; });

  sheetNow();
  let wait = 0, shownTime = '', shownGo = '';
  ctx.updaters.push(dt => {
    root.classList.toggle('figure', !!ctx.heroFigure); sign(dt);
    if (next) tile(); else if (stale || Math.abs(p.x - land.cx) > 90 || Math.abs(p.z - land.cz) > 90) sheet(); // и за обложкой тоже
    if (!p.active || (wait += dt) < .05) return;
    const m = Math.round(state.hour * 60) % 1440, t = `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    if (t !== shownTime) clock.textContent = shownTime = t;
    const go = ctx.drive?.on ? String(Math.round(Math.abs(ctx.drive.speed) * 3.6)) : ''; if (go !== shownGo) { shownGo = go; speedBox.hidden = !go; speedBox.firstChild.textContent = go; }
    goalTick(); if (!document.body.classList.contains('nohud')) drawRadar(wait); wait = 0;
  });
  ctx.hud = { task: setTask, done, get goal() { return task; }, map: big, inGarden: () => !!park() && within(park(), p.x, p.z) };
}
