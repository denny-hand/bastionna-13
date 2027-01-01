// СУПЕРМАРКЕТ в нашем доме: зал, кофейные аппараты, кассы самообслуживания, стакан в руке.
// Коробку, двери и вывеску делает house.js (ctx.shopShell). Общий вид по review/shop.md; место кофе у касс подтвердил Денис, план зала ДОГАДКА.
// Настоящих названий и знаков нет: на упаковках просто «молоко», «чай», «гречка».
// Соседям: ctx.shop (внизу файла), событие ctx.on('shop', { type }): brew, ready, take, scan, paid, sip, put, trash, give.
import * as THREE from 'three';
import { LEAN, once } from './materials.js';

const { sin, cos, PI, abs, min, max, floor, hypot, exp, random } = Math;
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4();
let seed = 13; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + R() * (b - a), pick = a => a[floor(R() * a.length)];
const GREEN = '#2f8f3e', YEL = '#f3c81f', WHITE = '#eceeec', STEEL = '#b9bec1', DARK = '#26282b', PRICE = 35;

// ================= АТЛАС: 8 x 8 клеток =================
const WHITE_CELL = 63, SIGNS = ['ОВОЧІ ТА ФРУКТИ', 'МОЛОЧНЕ', 'КОВБАСИ', "М'ЯСО", 'ХЛІБ', 'НАПОЇ', 'БАКАЛІЯ', 'КАВА З СОБОЮ'];
const BOX = [ // слово, фон, второй цвет, рисунок
  ['ЧАЙ', '#1f6b3a', '#f2d35b', 'leaf'], ['ЧАЙ', '#7b1f2a', '#f1e0b0', 'leaf'], ['КАВА', '#3a2418', '#d9a55a', 'bean'], ['КАВА', '#141414', '#c8453a', 'bean'], ['ПЕЧИВО', '#e9b23c', '#7a3b16', 'dots'], ['ПЕЧИВО', '#c2342f', '#ffe7b8', 'dots'], ['ВАФЛІ', '#f0d9a8', '#a14a1c', 'grid'], ['КРЕКЕР', '#e8732a', '#fff2cf', 'grid'],
  ['МАКАРОНИ', '#2d5fae', '#f7d774', 'wave'], ['СПАГЕТІ', '#c9302c', '#f7e1a0', 'lines'], ['ГРЕЧКА', '#f4ead2', '#8a5a2c', 'grain'], ['РИС', '#f6f6f2', '#2f73b8', 'grain'], ['ЦУКОР', '#fbfbfb', '#d23b3b', 'band'], ['СІЛЬ', '#e8f1f8', '#1e5fa5', 'band'], ['БОРОШНО', '#f3ede0', '#4c8a3f', 'band'], ['ВІВСЯНКА', '#f0dfb6', '#b05e22', 'grain'],
  ['ПЛАСТІВЦІ', '#f5c52c', '#d3402c', 'dots'], ['МЮСЛІ', '#7ab648', '#fdf3d6', 'dots'], ['ШОКОЛАД', '#4a2616', '#e4bd6a', 'grid'], ['ШОКОЛАД', '#6a3fa0', '#f5f0ff', 'wave'], ['ЦУКЕРКИ', '#d63a6a', '#ffe3a6', 'dots'], ['ЧИПСИ', '#e63b2e', '#ffd94a', 'wave'], ['ЧИПСИ', '#3c9a46', '#fff0a0', 'wave'], ['СУХАРИКИ', '#2b2b2b', '#f0b13a', 'lines'],
  ['МОЛОКО', '#fafcff', '#2a7bd0', 'wave'], ['КЕФІР', '#f7fbf5', '#3f9f56', 'wave'], ['СІК', '#f58a1f', '#fff3c0', 'fruit'], ['СІК', '#b3202c', '#ffe7c0', 'fruit'], ['СІК', '#5aa832', '#fdf6d0', 'fruit'], ['ПОРОШОК', '#1d56b8', '#ff8a2a', 'wave'], ['СЕРВЕТКИ', '#f2f6fa', '#e48bb2', 'dots'], ['МАСЛО', '#f8e27a', '#2f6fb2', 'band']];
const ROUND = [ // тело, этикетка, цвет слова, слово, крышка. Первые восемь бутылки, дальше банки
  ['#cfe6f3', '#2f80c8', '#fff', 'ВОДА', '#2f80c8'], ['#cdeedd', '#36a064', '#fff', 'ВОДА', '#36a064'], ['#5a2a16', '#c63a2c', '#fff', 'КВАС', '#c63a2c'], ['#f2b23a', '#f7f2dc', '#d8641e', 'ЛИМОНАД', '#e8732a'], ['#f3f6f8', '#3b86d0', '#fff', 'КЕФІР', '#3b86d0'], ['#e8c24a', '#f8f0c8', '#8a6a14', 'ОЛІЯ', '#e8c24a'], ['#26361f', '#efe6cc', '#5c1f2a', 'ВИНО', '#5c1f2a'], ['#4a1622', '#f3ecdc', '#7a1c2c', 'ВИНО', '#1d1d1d'],
  ['#c8322a', '#fbe7c8', '#a82018', 'ТОМАТИ', '#d8d8d8'], ['#4f8f3a', '#f3f3dc', '#2f6a26', 'ГОРОШОК', '#d8d8d8'], ['#e8b13c', '#fdf6dc', '#8a5a12', 'КУКУРУДЗА', '#d8d8d8'], ['#6b8f3f', '#e9f0d0', '#38561c', 'ОГІРКИ', '#4b8a3b'], ['#8c1f3a', '#fbe3ea', '#8c1f3a', 'ВАРЕННЯ', '#c8a94a'], ['#d8942a', '#fff1cc', '#8a4d0c', 'МЕД', '#e0b33c'], ['#f4f4f0', '#5aa2d8', '#fff', 'ЙОГУРТ', '#e7eef2'], ['#f4f1ea', '#e07a9a', '#fff', 'ЙОГУРТ', '#f0d8de']];
export function atlas(size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d'), k = size / 2048; c.scale(k, k); c.fillStyle = '#fff'; c.fillRect(0, 0, 2048, 2048);
  const cell = (i, f) => { c.save(); c.translate(i % 8 * 256, floor(i / 8) * 256); c.beginPath(); c.rect(0, 0, 256, 256); c.clip(); f(); c.restore(); };
  const word = (t, x, y, w, px, col, font = 'Arial, sans-serif') => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${px}px ${font}`; const m = c.measureText(t).width; if (m > w) c.font = `bold ${px * w / m}px ${font}`; c.fillText(t, x, y); };
  const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  BOX.forEach(([t, a, b, kind], i) => cell(i, () => {
    c.fillStyle = a; c.fillRect(0, 0, 256, 256); const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgb(255 255 255 / .16)'); g.addColorStop(1, 'rgb(0 0 0 / .14)'); c.fillStyle = b; c.strokeStyle = b;
    if (kind === 'wave') { c.beginPath(); c.moveTo(0, 170); c.bezierCurveTo(80, 120, 150, 220, 256, 150); c.lineTo(256, 256); c.lineTo(0, 256); c.fill(); }
    if (kind === 'band') { c.fillRect(0, 70, 256, 70); c.fillRect(0, 214, 256, 22); }
    if (kind === 'lines') { c.lineWidth = 5; for (let x = 20; x < 250; x += 14) { c.beginPath(); c.moveTo(x, 150); c.lineTo(x + rr(-8, 8), 246); c.stroke(); } }
    if (kind === 'grid') for (let x = 0; x < 6; x++) for (let y = 0; y < 3; y++) c.fillRect(24 + x * 36, 150 + y * 32, 30, 26);
    if (kind === 'dots') for (let j = 0; j < 9; j++) { const x = rr(30, 226), y = rr(165, 235), r = rr(16, 26); dot(x, y, r, b); for (let n = 0; n < 4; n++) dot(x + rr(-10, 10), y + rr(-10, 10), 3, a); }
    if (kind === 'grain') { c.beginPath(); c.ellipse(128, 200, 90, 36, 0, 0, 7); c.fill(); c.fillStyle = a; for (let j = 0; j < 90; j++) { c.beginPath(); c.ellipse(128 + rr(-72, 72), 200 + rr(-24, 24), 6, 3, R() * 3, 0, 7); c.fill(); } }
    if (kind === 'fruit') { dot(96, 196, 40, b); dot(164, 190, 46, b); dot(96, 196, 32, a); c.fillStyle = '#4b9a3a'; c.beginPath(); c.ellipse(140, 140, 26, 10, -.5, 0, 7); c.fill(); }
    if (kind === 'leaf') for (let j = 0; j < 5; j++) { c.beginPath(); c.ellipse(60 + j * 34, 196 + (j % 2) * 14, 24, 10, -.7 + j * .3, 0, 7); c.fill(); }
    if (kind === 'bean') for (let j = 0; j < 9; j++) { const x = 40 + j % 5 * 42 + (j > 4 ? 20 : 0), y = j > 4 ? 222 : 184; c.fillStyle = b; c.beginPath(); c.ellipse(x, y, 17, 12, .5, 0, 7); c.fill(); c.strokeStyle = a; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 12, y - 6); c.quadraticCurveTo(x + 4, y - 2, x + 11, y + 7); c.stroke(); }
    const light = parseInt(a.slice(1, 3), 16) * .3 + parseInt(a.slice(3, 5), 16) * .59 + parseInt(a.slice(5), 16) * .11 > 150, ink = kind === 'band' ? a : light ? b : '#fff';
    word(t, 128, kind === 'band' ? 106 : 66, 220, 62, ink); if (kind !== 'band') { c.fillStyle = ink; c.fillRect(60, 104, 136, 5); word('500 г', 128, 126, 90, 20, ink); }
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  }));
  ROUND.forEach(([body, lab, ink, t, cap], i) => cell(32 + i, () => { const jar = i > 7; c.fillStyle = body; c.fillRect(0, 0, 256, 256); c.fillStyle = cap; c.fillRect(0, 0, 256, jar ? 34 : 22); c.fillStyle = lab; const y = jar ? 60 : 120, h = jar ? 160 : 92; c.fillRect(0, y, 256, h); word(t, 128, y + h / 2, 190, 48, ink); c.fillStyle = 'rgb(255 255 255 / .2)'; c.fillRect(56, 0, 14, 256); }));
  SIGNS.forEach((t, i) => { c.save(); c.translate(i % 4 * 512, 1536 + (i > 3 ? 128 : 0)); c.fillStyle = i === 7 ? '#2a1a12' : GREEN; c.fillRect(0, 0, 512, 128); word(t, 256, 68, 460, 66, '#fff'); c.restore(); });
  cell(56, () => { // шотландская клетка
    c.fillStyle = '#7dbb3c'; c.fillRect(0, 0, 256, 256); for (const [x, w, col] of [[0, 52, 'rgb(20 110 50 / .55)'], [128, 52, 'rgb(20 110 50 / .55)'], [84, 14, 'rgb(250 225 60 / .8)'], [212, 14, 'rgb(250 225 60 / .8)'], [24, 4, 'rgb(255 255 255 / .6)'], [152, 4, 'rgb(255 255 255 / .6)']]) { c.fillStyle = col; c.fillRect(x, 0, w, 256); c.fillRect(0, x, 256, w); } });
  cell(57, () => { c.fillStyle = '#23262a'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#8a6a44'; c.fillRect(0, 0, 256, 10); c.fillRect(0, 246, 256, 10); word('24.90', 128, 140, 210, 84, '#f3f1ea', '"Comic Sans MS", "Chalkboard SE", cursive'); word('кг', 205, 208, 60, 34, '#f3f1ea', '"Comic Sans MS", "Chalkboard SE", cursive'); });
  cell(58, () => { c.fillStyle = '#ffe14a'; c.fillRect(0, 0, 256, 256); word('39', 100, 130, 130, 150, '#1c1c1c'); word('90', 206, 92, 80, 64, '#1c1c1c'); c.fillStyle = '#1c1c1c'; for (let x = 30; x < 226; x += 6) c.fillRect(x, 222, 1 + (x * 7 % 4), 24); });
  cell(59, () => { c.fillStyle = '#d8281f'; c.fillRect(0, 0, 256, 256); word('19', 100, 130, 130, 150, '#fff'); word('50', 206, 92, 80, 64, '#fff'); });
  cell(60, () => { // плакат: чашка кофе
    c.fillStyle = '#17110d'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#f2ece0'; c.beginPath(); c.moveTo(74, 100); c.lineTo(182, 100); c.lineTo(168, 214); c.lineTo(88, 214); c.fill(); c.fillStyle = '#a5743f'; c.fillRect(80, 134, 96, 44); c.strokeStyle = 'rgb(255 255 255 / .5)'; c.lineWidth = 5; for (const x of [104, 128, 152]) { c.beginPath(); c.moveTo(x, 86); c.bezierCurveTo(x - 14, 66, x + 14, 50, x, 28); c.stroke(); } word('TO GO', 128, 236, 200, 28, '#e4b26a'); });
  cell(61, () => { // цены на кофе
    c.fillStyle = '#1b1c1e'; c.fillRect(0, 0, 256, 256); [['Еспресо', 25], ['Американо', 28], ['Капучино', PRICE], ['Лате', 38], ['Какао', 32]].forEach(([t, p], i) => { c.font = 'bold 28px Arial, sans-serif'; c.fillStyle = i === 2 ? '#ffd55a' : '#f2f0ea'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(t, 20, 36 + i * 46); c.textAlign = 'right'; c.fillText(p + ' ₴', 238, 36 + i * 46); }); });
  cell(62, () => { c.fillStyle = '#5a3a22'; c.fillRect(0, 0, 256, 256); for (let j = 0; j < 260; j++) { c.fillStyle = pick(['#2b170c', '#3d2212', '#4a2a17']); c.beginPath(); c.ellipse(R() * 256, R() * 256, 13, 9, R() * 3, 0, 7); c.fill(); } });
  return cv;
}
// прямоугольник клетки в uv: [u0, v0, u1, v1]
export const cellUV = (i, w = 1, h = 1, row = 0) => { const e = .004, x = i % 8 / 8, y = 1 - floor(i / 8) / 8 - row / 8; return [x + e, y - h / 8 + e, x + w / 8 - e, y - e]; };
export const signUV = i => { const e = .002, x = i % 4 / 4, y = .25 - (i > 3 ? 1 / 16 : 0); return [x + e, y - 1 / 16 + e, x + .25 - e, y - e]; };
const W0 = cellUV(WHITE_CELL).map((v, i, a) => i % 2 ? (a[1] + a[3]) / 2 : (a[0] + a[2]) / 2);

// ================= СБОРКА СЕТКИ: цвет, клетка атласа, блеск, свечение =================
const col = new THREE.Color(), t3 = V(), nm3 = new THREE.Matrix3();
export class Mesher {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.k = []; this.i = []; this.m = M4(); }
  at(x = 0, y = 0, z = 0, yaw = 0, pitch = 0) { this.m.makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).setPosition(x, y, z); return this; }
  quad(a, b, c, d, n, color, { uv = W0, g = 0, e = 0 } = {}) { const k = this.p.length / 3, [u0, v0, u1, v1] = uv, T = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; col.set(color); nm3.setFromMatrix4(this.m); const N = t3.set(...n).applyMatrix3(nm3).toArray();
    [a, b, c, d].forEach((q, j) => { this.p.push(...t3.set(...q).applyMatrix4(this.m).toArray()); this.n.push(...N); this.t.push(...T[j]); this.c.push(col.r, col.g, col.b); this.k.push(g, e); }); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this; }
  // o.f: рисунок на передней (+z) грани; o.no: пропустить нижнюю и заднюю
  box(x0, y0, z0, x1, y1, z1, color, o = {}) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], color, o.f ? { ...o, uv: o.f } : o); if (!o.no) { this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], color, o); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], color, o); }
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], color, o); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], color, o); return this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], color, o); }
  face(x0, y0, x1, y1, z, color, o) { return this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], color, o); }
  // тело вращения вокруг y: профиль [радиус, высота]
  lathe(pts, x, y, z, color, { s = 14, g = 0, e = 0 } = {}) { const G = new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), s), P = G.attributes.position, N = G.attributes.normal, k = this.p.length / 3; nm3.setFromMatrix4(this.m); col.set(color);
    for (let j = 0; j < P.count; j++) { this.p.push(...t3.fromBufferAttribute(P, j).add({ x, y, z }).applyMatrix4(this.m).toArray()); this.n.push(...t3.fromBufferAttribute(N, j).applyMatrix3(nm3).toArray()); this.t.push(W0[0], W0[1]); this.c.push(col.r, col.g, col.b); this.k.push(g, e); } for (const q of G.index.array) this.i.push(k + q); G.dispose(); return this; }
  geo() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.t, 2); f('color', this.c, 3); f('aK', this.k, 2); g.setIndex(this.i); return g; }
}

// ================= БУМАГА НА СТЕНАХ: плакаты, план эвакуации, наклейки =================
const PAPER = { coffee: [0, 0, 512, 690], bread: [512, 0, 512, 690], plan: [0, 700, 320, 214], cam: [330, 700, 214, 214], bill: [554, 700, 214, 214], bag: [778, 700, 246, 214], self: [0, 924, 1024, 100] };
const paperUV = k => { const [x, y, w, h] = PAPER[k]; return [(x + 1) / 1024, 1 - (y + h - 1) / 1024, (x + w - 1) / 1024, 1 - (y + 1) / 1024]; };
function papers() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const c = cv.getContext('2d');
  const at = (k, col, f) => { const [x, y, w, h] = PAPER[k]; c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.fillStyle = col; c.fillRect(0, 0, w, h); f(w, h); c.restore(); };
  const T = (t, x, y, px, col, w = 460) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${px}px Arial, sans-serif`; c.fillText(t, x, y, w); }, E = (x, y, a, b, col, q = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, q, 0, 7); c.fill(); };
  at('coffee', '#2a1a12', () => { E(256, 330, 250, 230, '#3d2618'); T('КАВА', 256, 70, 92, '#f6ecd8'); T('+ КРУАСАН', 256, 142, 50, '#ffd55a'); c.fillStyle = '#f6f1e6'; c.beginPath(); c.moveTo(90, 240); c.lineTo(250, 240); c.lineTo(228, 480); c.lineTo(112, 480); c.fill(); c.fillStyle = '#b07a44'; c.fillRect(102, 310, 137, 90); c.fillStyle = '#33241b'; c.fillRect(82, 222, 176, 24);
    for (let i = 0; i < 7; i++) { const a = -2.7 + i * .38; E(372 + cos(a) * 74, 452 + sin(a) * 62, 34 - abs(i - 3) * 5, 50 - abs(i - 3) * 6, i % 2 ? '#d08a3c' : '#e0a04e', a + 1.57); } E(256, 596, 128, 66, '#d8281f'); T('69 ₴', 256, 600, 78, '#fff'); });
  at('bread', '#f3ead6', () => { c.fillStyle = GREEN; c.fillRect(0, 0, 512, 170); T('СВІЖИЙ ХЛІБ', 256, 62, 62, '#fff'); T('щодня з 8:00', 256, 126, 40, '#ffe14a'); for (const [x, y, k] of [[170, 330, -.25], [340, 420, .2], [180, 520, -.1]]) { E(x, y + 14, 150, 62, '#cbbd9f', k); E(x, y, 146, 62, '#b8742f', k); E(x, y - 10, 126, 42, '#d99a4e', k); c.strokeStyle = '#f0cf95'; c.lineWidth = 9; for (const d of [-70, -20, 30, 80]) { c.beginPath(); c.moveTo(x + d - 14, y + 18 + d * k); c.lineTo(x + d + 14, y - 34 + d * k); c.stroke(); } } T('Випікаємо тут', 256, 640, 40, '#5a3a1c'); });
  at('plan', '#fbfbf8', (w, h) => { c.fillStyle = '#2f9e4b'; c.fillRect(0, 0, w, 30); T('ПЛАН ЕВАКУАЦІЇ', w / 2, 16, 20, '#fff'); c.strokeStyle = '#333'; c.lineWidth = 4; c.strokeRect(24, 46, 272, 120); c.strokeRect(24, 166, 272, 34); c.lineWidth = 2; for (let i = 0; i < 4; i++) c.strokeRect(66 + i * 52, 74, 22, 66); c.strokeStyle = '#2f9e4b'; c.lineWidth = 5; c.beginPath(); c.moveTo(48, 60); c.lineTo(48, 154); c.lineTo(152, 154); c.lineTo(152, 206); c.stroke(); E(250, 184, 6, 6, '#d8281f'); });
  at('cam', '#ffd92e', (w, h) => { c.fillStyle = '#1b1b1b'; c.fillRect(46, 58, 96, 46); c.fillRect(142, 68, 26, 26); c.fillRect(82, 104, 14, 26); T('ВЕДЕТЬСЯ', w / 2, 154, 28, '#1b1b1b', 190); T('ВІДЕОНАГЛЯД', w / 2, 186, 28, '#1b1b1b', 194); });
  at('bill', '#fdfdfb', (w, h) => { T('Збережіть', w / 2, 50, 36, '#22313a', 190); T('чек', w / 2, 92, 44, '#d8281f', 190); T('до виходу', w / 2, 134, 34, '#22313a', 190); c.fillStyle = '#9aa3a8'; for (let i = 0; i < 3; i++) c.fillRect(34, 164 + i * 14, 146 - i * 22, 5); });
  at('bag', '#e9f4e6', (w, h) => { T('ПАКЕТ', w / 2, 40, 42, '#236b34', 220); T('3 ₴', w * .28, 150, 40, '#1b1b1b'); T('8 ₴', w * .74, 150, 40, '#1b1b1b'); c.strokeStyle = '#236b34'; c.lineWidth = 5; for (const x of [.28, .74]) { c.strokeRect(w * x - 24, 82, 48, 46); c.beginPath(); c.arc(w * x, 82, 12, 3.14, 0); c.stroke(); } });
  at('self', GREEN, (w, h) => T('КАСИ САМООБСЛУГОВУВАННЯ', w / 2, 54, 62, '#fff', 960));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ================= СВЕТ ЗАЛА: холодные линии на потолке, считаются в шейдере =================
const NL = 6, VERT = `attribute vec2 aK; varying vec3 vP,vN,vC; varying vec2 vT,vK; uniform vec3 uO;
#ifdef USE_INSTANCING
attribute vec2 iCell;
#endif
void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vC=color; vT=uv; vK=aK;
#ifdef USE_INSTANCING
p=instanceMatrix*p; n=mat3(instanceMatrix)*n; vT=uv*.117+iCell;
#endif
#ifdef USE_INSTANCING_COLOR
vC*=instanceColor;
#endif
p=modelMatrix*p; vN=normalize(mat3(modelMatrix)*n); vP=p.xyz-uO; gl_Position=projectionMatrix*viewMatrix*p; }`;
const FRAG = `uniform sampler2D tA,tO; uniform vec4 uL[${NL}]; uniform vec2 uY; uniform vec4 uBox; uniform float uG,uW,uA; uniform vec3 uO; varying vec3 vP,vN,vC; varying vec2 vT,vK;
float h2(vec2 p);
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec3 N=normalize(vN), D=normalize(vP+uO-cameraPosition), base=texture2D(tA,vT).rgb*vC; vec3 c; float sp=0.;
  float gl=vK.x; if(gl>1.5){ // плитка 30 x 30, местами заменённая
    vec2 q=vP.xz/.3, w=fwidth(q)*.75, f=abs(fract(q)-.5), l=smoothstep(.5-.010-w,.5-.004+w*.2,f); vec2 id=floor(q); float far=clamp(max(w.x,w.y)*2.,0.,1.); base*=mix(1.,.93+.12*h2(id)-.13*step(.955,h2(id+7.)),1.-far); base*=1.-.30*max(l.x,l.y)*(1.-far); gl=.55; }
  if(gl<-.5){ gl=0.; float u=abs(N.x)>.5?vP.z+7.3:vP.x, h=vP.y-uY.x+2.83, n=vn(vec2(u*1.7,h*1.3)), fw=fwidth(u)+fwidth(h); // стена: разводы, грязь понизу, следы тележек, плинтус
    base*=.93+.09*n; base*=1.+.05*(vn(vec2(u,h)*70.)-.5)*smoothstep(.02,.004,fw);
    base*=mix(vec3(.80,.77,.71),vec3(1.),smoothstep(0.,.55,h+.35*(n-.5)));
    base*=1.-.30*smoothstep(.66,.9,vn(vec2(u*2.3,h*38.)))*smoothstep(.12,.2,h)*smoothstep(1.,.75,h)*smoothstep(.4,.7,vn(vec2(u*.9,4.)))*smoothstep(.04,.012,fw);
    if(h<.085) base=vec3(.30,.31,.31)*(h>.078?.55:1.); }
  if(vK.y>0.) c=base*vK.y; else {
    float E=.50+.13*N.y, side=step(uW,vP.z); vec3 r=reflect(D,N);
    for(int i=0;i<${NL};i++){ bool an=i==${NL - 1}; float y=an?uY.y:uY.x, k=(an?1.:0.)==side?1.:.12; vec2 a=uL[i].xy, b=uL[i].zw-a; float t=clamp(dot(vP.xz-a,b)/dot(b,b),0.,1.); vec2 q=a+b*t; vec3 L=vec3(q.x,y,q.y)-vP; float d=length(L);
      E+=k*max(dot(N,L)/d+.12,0.)*.62/(.45+d);
      if(gl>0.&&r.y>.02&&k>.5){ vec2 h=vP.xz+r.xz*(y-vP.y)/r.y; float u=clamp(dot(h-a,b)/dot(b,b),0.,1.), m=length(h-a-b*u); sp+=smoothstep(.34,.03,m); } }
    float ao=texture2D(tO,(vP.xz-uBox.xy)/uBox.zw).r, low=1.-smoothstep(0.,.45,vP.y-uY.x+2.85); E*=mix(1.,mix(.42,1.,ao),N.y>.5?step(.5,vK.x)*low:low*.7);
    c=base*E*vec3(.97,1.,1.02)*2.3; float fr=.04+.96*pow(1.-max(dot(-D,N),0.),5.); c+=gl*(sp*fr*3.2+fr*.35); }
  gl_FragColor=vec4(c*uG,uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default function (ctx) {
  const S = ctx.shopShell; if (!S) { console.warn('[shop] нет ctx.shopShell'); return; }
  const { scene, renderer } = ctx, F = S.floor, X0 = 11.2, OX = S.x0 - X0, X1 = S.x1 - OX, W = { ...S.wall, top: min(S.wall.top, 2.12), gaps: S.wall.gaps.map(q => q.map(x => x - OX)) }, DS = (S.doors ?? [S.door]).map(d => [d.x0 - OX, d.x1 - OX]), DX0 = DS[0][0], DX1 = DS[DS.length - 1][1], ZB = S.z0, ZF = 15.05, C1 = S.ceil, C2 = min(S.annexCeil, 2.14) - .015, EX = (S.door.x0 + S.door.x1) / 2;
  // Все числа x ниже: чертёж зала, где его левый угол стоит на 11.2. OX: сдвиг чертежа в мир (угол берём у house), root сдвинут на него целиком.
  // В мире считаются: столкновения (сдвигает wall), аппараты, кассы, стаканы, точки ctx.shop, EX.
  const root = new THREE.Group(); root.name = 'shop'; root.visible = false; root.position.x = OX; scene.add(root); const dyn = new THREE.Group(); dyn.name = 'shop:live'; scene.add(dyn);
  const GZ = [8.3, 10.7], GX = [13.6, 15.7, 17.8, 19.9], MX = [19.35, 20.05], KX = [19.2, 20.25, 21.3], CT = .82, CUPZ = 13.01, CX0 = 18.85, CX1 = 20.95, BIN = { x: 15.14, z: 12.84 };

  // ---------- столкновения: работают всегда, даже пока зал не собран ----------
  const wall = (x0, x1, z0, z1, h = 1.6, y0 = 0) => { const c = { x0: x0 + OX, x1: x1 + OX, y0: F + y0, y1: F + h, z0, z1 }; ctx.colliders.push(c); return c; };
  for (const x of GX) { wall(x - .4, x + .4, GZ[0], GZ[1], 1.7); wall(x - .4, x + .4, GZ[1], GZ[1] + .35, 1.7); }
  wall(X0, 19.05, ZB, 7.15, 2); wall(19.35, X1, ZB, 7.7, 1.25); wall(X0, 11.64, 8.2, 11.6, 1.9); wall(21.98, X1, 8.2, 11.6, 1.9);
  wall(CX0, CX1, W.z1, 13.2, CT); for (const x of MX) wall(x - .22, x + .22, W.z1, 13.12, 1.75); wall(19.24, 20.98, W.z0, W.z1, 2.6); wall(BIN.x - .18, BIN.x + .18, BIN.z - .16, BIN.z + .16, .75); wall(17.94, 18.58, 12.0, 13.52, .95); wall(18.78, 18.83, 14.35, ZF + .1, 1.15); if (DS[1]) wall(DS[0][1] + .08, DS[1][0] - .08, 14.76, ZF + .1, 1.25);
  wall(X0 + .1, 14.9, 14.35, ZF + .1, .95); wall(X0, 11.95, 12.75, 14.35, .95); wall(14.38, 14.92, 12.66, 13.06, .75);
  for (const x of KX) { wall(x - .24, x + .24, 14.58, ZF + .1, 1.35); wall(x + .24, x + .64, 14.6, ZF + .1, .72); }
  const gate = wall(DX0 - .02, DX1 + .02, 14.98, 15.06, 2.2); gate.off = true; // с неоплаченным кофе не выпускаем

  // ---------- материалы ----------
  const lamps = [12.45, 14.65, 16.75, 18.85, 21.1].map(x => new THREE.Vector4(x, 7, x, 11.7)); lamps.push(new THREE.Vector4(11.9, 13.95, 21.7, 13.95));
  const uni = { tA: { value: null }, tO: { value: null }, uL: { value: lamps }, uY: { value: new THREE.Vector2(C1 - .02, C2 - .02) }, uBox: { value: new THREE.Vector4(X0 - .2, ZB - .2, X1 - X0 + .4, 15.4 - ZB + .2) }, uG: { value: 1 }, uO: { value: new THREE.Vector3(OX, 0, 0) }, uW: { value: 12.365 }, uA: { value: 1 } };
  const mk = (o = {}, p = {}) => new THREE.ShaderMaterial({ uniforms: { ...uni, ...o }, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, ...p });
  const paintMat = () => { const m = mk({ uC: { value: new THREE.Color() } }); m.fragmentShader = 'uniform vec3 uC;' + FRAG.replace('texture2D(tA,vT).rgb*vC', 'uC'); return m; }, tint = (mesh, c) => { mesh.material.uniforms.uC.value.copy(c); mesh.matrixWorldNeedsUpdate = true; };
  const mat = mk(), live = document.createElement('canvas'); live.width = 1024; live.height = 640; const lc = live.getContext('2d'), liveT = new THREE.CanvasTexture(live); liveT.colorSpace = THREE.SRGBColorSpace; const matLive = mk({ tA: { value: liveT } });
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; uni.tO.value = white; uni.tA.value = white;
  const add = (g, m, name, parent = root) => { const k = new THREE.Mesh(g, m); k.name = 'shop:' + name; k.castShadow = k.receiveShadow = false; k.matrixAutoUpdate = false; parent.add(k); return k; };

  // ---------- экраны: [x, y, w, h] на общем холсте ----------
  const SCR = { m0: [0, 0, 256, 256], m1: [256, 0, 256, 256], t0: [512, 0, 128, 256], t1: [640, 0, 128, 256], t2: [768, 0, 128, 256], c0: [0, 256, 256, 384], c1: [256, 256, 256, 384], c2: [512, 256, 256, 384] };
  const scrUV = k => { const [x, y, w, h] = SCR[k]; return [(x + 1) / 1024, 1 - (y + h - 1) / 640, (x + w - 1) / 1024, 1 - (y + 1) / 640]; };
  const shown = {};
  function screen(k, key, bg, lines, bar) { // lines: [текст, y, размер, цвет]
    if (shown[k] === key) return; shown[k] = key; const [x, y, w, h] = SCR[k]; lc.save(); lc.translate(x, y); lc.beginPath(); lc.rect(0, 0, w, h); lc.clip(); lc.fillStyle = bg; lc.fillRect(0, 0, w, h); lc.textAlign = 'center'; lc.textBaseline = 'middle';
    for (const [t, ty, px, c] of lines) { lc.fillStyle = c; lc.font = `bold ${px}px Arial, sans-serif`; lc.fillText(t, w / 2, ty, w - 16); }
    if (bar !== undefined) { lc.fillStyle = 'rgb(255 255 255 / .2)'; lc.fillRect(28, h - 40, w - 56, 14); lc.fillStyle = '#ffd55a'; lc.fillRect(28, h - 40, (w - 56) * bar, 14); } lc.restore(); liveT.needsUpdate = true;
  }

  // ================= СБОРКА ЗАЛА (по шагу за кадр, когда игрок подошёл) =================
  const goods = { box: [], bottle: [], can: [], ball: [] }, q0 = new THREE.Quaternion(), s0 = V(), p0 = V(), Y = V(0, 1, 0), rnd = new THREE.Euler();
  const put = (kind, cell, x, y, z, sx, sy, sz, yaw, tint = '#fff', k = 1, tilt = 0) => { const m = M4().compose(p0.set(x, y, z), q0.setFromEuler(rnd.set(0, yaw, tilt, 'YXZ')), s0.set(sx, sy, sz)); goods[kind].push([m, cell, new THREE.Color(tint).multiplyScalar(k)]); };
  // ряд товара. o: начало, dir: вдоль полки, yaw: куда смотрит, list: что стоит
  function row(x, y, z, len, yaw, depth, room, list, k = 1) { const ux = cos(yaw), uz = -sin(yaw), nx = sin(yaw), nz = cos(yaw); let u = .03; if (!list.length) return;
    while (u < len - .06) { const [kind, cells, w, h, d] = pick(list), c = pick(cells), n = 2 + floor(R() * 5), H = min(h * rr(.94, 1.04), room - .02), D = min(d, depth);
      for (let i = 0; i < n && u + w < len; i++, u += w + .008) { if (R() < .045) continue; const back = R() < .12 ? .08 : .015, q = u + w / 2, off = -back - D / 2, a = yaw + rr(-.05, .05), sz = kind === 'box' ? D : w; const f = kind === 'box' ? off : -back - w / 2; put(kind, c, x + ux * q + nx * f, y, z + uz * q + nz * f, w, H, sz, a, '#fff', k * rr(.92, 1.03)); if (kind !== 'box' && depth > w * 2.1 && R() < .55) put(kind, c, x + ux * q + nx * (f - w - .01), y, z + uz * q + nz * (f - w - .01), w, H, sz, a, '#fff', k * .62); } u += .012; } }
  const b = (a, z = a) => Array.from({ length: z - a + 1 }, (_, i) => a + i), DRY = [['box', b(0, 3), .085, .15, .22], ['box', b(4, 7), .15, .2, .25], ['box', b(8, 15), .11, .22, .25], ['box', b(16, 17), .19, .27, .25], ['can', b(40, 45), .085, .115, 0], ['box', [30, 29], .2, .24, .25]], SWEET = [['box', b(18, 20), .1, .19, .2], ['box', b(21, 23), .18, .26, .16], ['box', b(4, 7), .15, .19, .25], ['can', [44, 45], .08, .12, 0]], MILK = [['box', [24, 25], .075, .21, .2], ['bottle', [36], .085, .24, 0], ['can', [46, 47], .075, .09, 0], ['box', [31], .11, .07, .2]], DRINK = [['bottle', [32, 33], .09, .29, 0], ['bottle', [34, 35], .09, .29, 0], ['box', b(26, 28), .08, .24, .2]], WINE = [['bottle', [38, 39], .078, .29, 0]], OIL = [['bottle', [37], .085, .28, 0], ...DRY];
  let G = new Mesher(), LV = new Mesher(), GL = new Mesher();
  const tags = (len, y, z) => { for (let u = .12; u < len - .05; u += .31 + (u * 7 % 1) * .12) G.face(u - .035, y - .012, u + .035, y + .034, z, '#fff', { uv: cellUV(u * 13 % 1 < .22 ? 59 : 58) }); };
  // полка: x вдоль, спиной к z = 0, лицом к +z
  function rack(x, z, yaw, len, dep, levels, lists, { c = WHITE, back = 1.6, k = 1 } = {}) { G.at(x, F, z, yaw).box(0, 0, 0, len, .13, dep, '#8f9494', { no: 1 }); G.face(0, 0, len, back, .012, c);
    levels.forEach((y, i) => { G.at(x, F, z, yaw).box(0, y - .026, 0, len, y, dep, c); G.box(0, y - .03, dep, len, y + .012, dep + .008, '#d9dcdc', { no: 1 }); tags(len, y - .012, dep + .0095); const top = i === levels.length - 1; const nx = sin(yaw) * (dep - .01), nz = cos(yaw) * (dep - .01); row(x + nx, F + y, z + nz, len, yaw, dep - .04, (levels[i + 1] ?? y + .33) - y - .03, lists[i % lists.length], k * (top ? 1 : .82)); }); G.at(); }
  const LV5 = [.15, .47, .79, 1.09, 1.38];

  const steps = [
    () => { const s = ctx.quality === 'low' || LEAN && ctx.quality !== 'high' ? 1024 : 2048, t = once(new THREE.CanvasTexture(atlas(s))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; uni.tA.value = t; },
    () => { // пол, стены, потолок
      const n = [0, 1, 0], y = F + .004, wl = '#cdcec8', WL = { g: -1 }; G.quad([X0, y, S.z1], [X1, y, S.z1], [X1, y, ZB], [X0, y, ZB], n, '#a8a498', { g: 2 });
      G.quad([X0, C1, ZB], [X1, C1, ZB], [X1, C1, W.z0], [X0, C1, W.z0], [0, -1, 0], '#d9dcda'); G.quad([X0, C2, W.z1], [X1, C2, W.z1], [X1, C2, S.z1], [X0, C2, S.z1], [0, -1, 0], '#d9dcda');
      for (let x = X0 + .6; x < X1; x += .6) { G.box(x - .008, C1 - .004, ZB, x + .008, C1, W.z0, '#aeb2b0'); G.box(x - .008, C2 - .004, W.z1, x + .008, C2, S.z1, '#aeb2b0'); } for (let z = ZB + .6; z < S.z1; z += .6) if (z < W.z0 || z > W.z1) { const h = z < W.z0 ? C1 : C2; G.box(X0, h - .004, z - .008, X1, h, z + .008, '#aeb2b0'); }
      for (const l of lamps) { const an = l.y === l.w, h = an ? C2 : C1; G.box(l.x - (an ? 0 : .07), h - .025, l.y - (an ? .07 : 0), l.z + (an ? 0 : .07), h - .001, l.w + (an ? .07 : 0), '#f4faff', { e: 4.2 }); }
      // стена с проёмами: лицо в зал и в пристройку; часть правого проёма закрыта, там кофе
      const gaps = W.gaps.map(q => [...q]), last = gaps[gaps.length - 1]; last[0] = 20.98; let u = X0; const seg = []; for (const [a, d] of gaps) { seg.push([u, a]); u = d; } seg.push([u, X1]);
      const face = (yaw, z, top) => { const f = (a, d, y0, y1) => yaw ? G.quad([d, y0, z], [a, y0, z], [a, y1, z], [d, y1, z], [0, 0, -1], wl, WL) : G.quad([a, y0, z], [d, y0, z], [d, y1, z], [a, y1, z], [0, 0, 1], wl, WL); for (const [a, d] of seg) f(a, d, F, min(top, W.top)); if (top > W.top) f(X0, X1, W.top, top); };
      face(0, W.z1 + .006, C2); face(1, W.z0 - .004, C1); const zb1 = W.z1 + .012, zb0 = W.z0 - .012; for (const [a, d] of gaps) { G.quad([a, F, zb1], [a, F, zb0], [a, W.top, zb0], [a, W.top, zb1], [1, 0, 0], wl, WL); G.quad([d, F, zb0], [d, F, zb1], [d, W.top, zb1], [d, W.top, zb0], [-1, 0, 0], wl, WL); G.quad([a, W.top, zb0], [d, W.top, zb0], [d, W.top, zb1], [a, W.top, zb1], [0, -1, 0], wl, WL); }
      const inner = [[X0 + .004, F, ZB + .004, X1 - .004, C1, W.z0]]; for (const [x0, y0, z0, x1, y1, z1] of inner) { G.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, 1], wl, WL); G.quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [1, 0, 0], wl, WL); G.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [-1, 0, 0], wl, WL); }
      for (const [a, d] of [[X0, DX0 - .02], ...DS.slice(1).map((q, i) => [DS[i][1] + .02, q[0] - .02]), [DX1 + .02, X1]]) G.quad([d, F, ZF + .06], [a, F, ZF + .06], [a, C2, ZF + .06], [d, C2, ZF + .06], [0, 0, -1], wl, WL); G.quad([X0 + .07, F, S.z1], [X0 + .07, F, W.z1], [X0 + .07, C2, W.z1], [X0 + .07, C2, S.z1], [1, 0, 0], wl, WL); G.quad([X1 - .07, F, W.z1], [X1 - .07, F, S.z1], [X1 - .07, C2, S.z1], [X1 - .07, C2, W.z1], [-1, 0, 0], wl, WL);
      // клетчатая полоса под потолком и таблички отделов
      const band = (x, z, yaw, len, y0, y1) => { G.at(x, 0, z, yaw); const st = (y1 - y0), n2 = Math.round(len / st); for (let i = 0; i < n2; i++) G.face(i * len / n2, y0, (i + 1) * len / n2, y1, 0, '#fff', { uv: cellUV(56) }); G.at(); };
      band(X0, ZB + .012, 0, X1 - X0, 2.24, C1 - .02); band(X0 + .012, W.z0, PI / 2, W.z0 - ZB, 2.24, C1 - .02); band(X1 - .012, ZB, -PI / 2, W.z0 - ZB, 2.24, C1 - .02); band(X1, W.z0 - .012, PI, X1 - X0, 2.24, C1 - .02);
      const sign = (i, x, y, z, yaw, w = 1.5) => { G.at(x, y, z, yaw).box(-w / 2, -w / 8, 0, w / 2, w / 8, .02, GREEN, { no: 1 }); G.face(-w / 2, -w / 8, w / 2, w / 8, .0215, '#fff', { uv: signUV(i) }); G.at(); };
      sign(1, 13.2, 2.38, ZB + .02, 0); sign(2, 17, 2.38, ZB + .02, 0); sign(3, 20.9, 2.38, ZB + .02, 0); sign(4, X0 + .02, 2.38, 9.8, PI / 2); sign(5, X1 - .02, 2.38, 9.8, -PI / 2); sign(0, 13.1, 1.72, ZF + .04, PI); sign(7, 19.9, 2.0, W.z1 + .02, 0, 1.4); for (const x of [14.65, 18.85]) { sign(6, x, 2.2, 10.9, 0, 1); for (const q of [-.4, .4]) G.box(x + q - .004, 2.3, 10.9, x + q + .004, C1, 10.908, STEEL); }
      for (const [a, d] of DS) G.box(a, F + .005, 13.9, d, F + .014, 14.95, '#3c3f42'); // коврики
      if (DS[1]) { const a = DS[0][1] + .1, d = DS[1][0] - .1; rack(d, ZF + .05, PI, d - a, .28, [.15, .5, .85], [[['box', [2, 3], .11, .19, .1]]], { c: '#1f2123', back: 1.2 }); G.at((a + d) / 2, F + 1.72, ZF + .05, PI).face(-.36, -.36, .36, .36, 0, '#fff', { uv: cellUV(60) }); G.at(); } // между дверями: кофе в пачках и плакат
      S.hall.material.visible = false;
    },
    () => { for (const x of GX) { for (const s of [1, -1]) rack(x, s > 0 ? GZ[1] : GZ[0], s * PI / 2, GZ[1] - GZ[0], .39, LV5, x === GX[0] ? [OIL, DRY] : x === GX[1] ? [DRY] : x === GX[2] ? (s > 0 ? [SWEET] : [DRY]) : [SWEET, DRY]); rack(x - .4, GZ[1], 0, .8, .34, LV5, [pick([SWEET, DRINK, DRY])]); } },
    () => { // холодильный стеллаж вдоль дальней стены
      const x0 = X0 + .06, x1 = 19.0, z = ZB + .02; rack(x0, z, 0, 3.6, .68, [.36, .74, 1.08, 1.41], [MILK], { back: 1.78, k: 1.25 }); rack(x0 + 3.6, z, 0, x1 - x0 - 3.6, .68, [.36, .74, 1.08, 1.41], [MILK, MILK, DRINK], { back: 1.78, k: 1.25 });
      G.box(x0, F + .13, z + .6, x1, F + .34, z + .71, '#e8eaea', { g: .2 }); G.box(x0, F + 1.76, z, x1, F + 2.0, z + .70, YEL, { g: .15 }); G.box(x0 + .05, F + 1.745, z + .5, x1 - .05, F + 1.759, z + .6, '#f6fbff', { e: 3.2 }); for (const x of [x0 - .03, x0 + 3.59, x1]) G.box(x, F, z, x + .03, F + 1.78, z + .69, '#e8eaea');
      for (let i = 0; i < 26; i++) { const x = rr(x0 + 3.9, x1 - .4); put('ball', WHITE_CELL, x, F + pick([.78, 1.12]), z + .45, .24, .06, .06, 1.57 + rr(-.1, .1), pick(['#a8483a', '#8c3a2c', '#c0705c']), 1.15); } // колбасы лежат перед рядами
      for (let i = 0; i < 9; i++) { const x = x0 + .4 + i * .82 + rr(-.1, .1), w = rr(.36, .55), h = rr(.18, .3); G.box(x, F + 2.0, z + .1, x + w, F + 2.0 + h, z + .5, pick(['#b98f5c', '#a87f50', '#c8a06c'])); }
      // мясная витрина: жёлтый низ, наклонное стекло
      const a = 19.35, d = X1 - .06, m = z + .98; G.box(a, F, m - .02, d, F + .55, m + .28, YEL, { g: .2 }); G.box(a, F + .55, m - .6, d, F + .78, m + .28, '#dfe3e3', { g: .3 }); G.box(a, F + 1.2, m - .6, d, F + 1.24, m - .1, STEEL, { g: .5 }); for (const x of [a, d - .03]) G.box(x, F + .55, m - .6, x + .03, F + 1.2, m + .2, '#cfd4d4'); G.box(a + .05, F + 1.185, m - .3, d - .05, F + 1.2, m - .2, '#fff3ee', { e: 3 }); GL.quad([a, F + .78, m + .27], [d, F + .78, m + .27], [d, F + 1.22, m - .1], [a, F + 1.22, m - .1], [0, .64, .77], '#cfe0e6', { g: 1 });
      for (let i = 0; i < 7; i++) { const x = a + .08 + i * .4; G.box(x, F + .78, m - .5, x + .36, F + .80, m + .22, '#eef0f0'); G.box(x + .12, F + .8, m + .19, x + .24, F + .87, m + .195, '#fff', { f: cellUV(58) }); for (let j = 0; j < 9; j++) put('ball', WHITE_CELL, x + rr(.07, .29), F + .82, m - .42 + j * .065, rr(.1, .16), rr(.05, .08), rr(.08, .12), R() * 3, pick([['#b03a34', '#a3302c'], ['#d98a7a', '#e0a08e'], ['#8c2a28', '#9c3a30']][i % 3]), 1.2); }
    },
    () => { // хлеб слева, вода и вино справа
      rack(X0 + .02, 11.6, PI / 2, 3.4, .4, [.2, .62, 1.04, 1.44], [[]], { c: '#c79a62', back: 1.85 });
      for (const y of [.2, .62, 1.04, 1.44]) for (let u = .14; u < 3.3; u += .165 + R() * .03) { const lng = R() < .2, c = pick(['#b5702f', '#a5602a', '#c98a44', '#8a4c22', '#d09a58']); put('ball', WHITE_CELL, X0 + .24, F + y + .055, 11.6 - u, lng ? .36 : .30, lng ? .07 : .15, lng ? .08 : .155, rr(-.1, .1), c, 1.25); }
      rack(X1 - .02, 8.2, -PI / 2, 3.4, .4, [.15, .5, .85, 1.2, 1.54], [DRINK, DRINK, WINE], { back: 1.9 });
    },
    () => { // овощи: зелёные ящики у окна, деревянные лотки у торца
      const V7 = [['#c8281e', .07, .065], ['#e58a1c', .078, .078], ['#c9a86a', .075, .055], ['#4f8f34', .05, .045, 3], ['#e8cf3a', .065, .055], ['#8fbf3f', .075, .075], ['#b8743a', .068, .065], ['#6a2f58', .085, .075, 1.6], ['#d8402c', .078, .074], ['#e8e0cc', .06, .055], ['#5b9a3c', .15, .14], ['#e07a24', .042, .04, 3.4]];
      const crate = (x, y, z, yaw, w, d, c, v) => { const [colr, s, h, L = 1] = v, t = .2; G.at(x, y, z, yaw, t); G.box(-w / 2, 0, -d / 2, w / 2, .015, d / 2, c); for (const q of [-1, 1]) { G.box(q * w / 2 - .008, 0, -d / 2, q * w / 2 + .008, .1, d / 2, c); G.box(-w / 2, 0, q * d / 2 - .008, w / 2, q > 0 ? .085 : .11, q * d / 2 + .008, c); } G.face(.02, .09, .2, .2, d / 2 + .012, '#fff', { uv: cellUV(57) }); const sx = s * L, m = G.m; for (let u = -w / 2 + sx / 2 + .01; u < w / 2 - sx / 2; u += sx * .96) for (let k = -d / 2 + s / 2 + .01; k < d / 2 - s / 2 + .01; k += s * .95) { t3.set(u + rr(-.008, .008), .055 + rr(0, .03), k).applyMatrix4(m); put('ball', WHITE_CELL, t3.x, t3.y, t3.z, sx, h * rr(.9, 1.08), s, yaw + rr(-.15, .15), colr, rr(.85, 1.1)); } G.at(); };
      let i = 0; for (const [z, y] of [[14.56, .50], [14.86, .68]]) { G.box(X0 + .12, F, z - .16, 14.88, F + y, ZF + .04, '#4a5a48', { no: 0 }); for (let x = X0 + .4; x < 14.7; x += .56) crate(x, F + y + .035, z - .02, PI, .53, .30, '#2f8a42', V7[i++ % V7.length]); }
      G.box(X0 + .08, F, 12.76, 11.9, F + .58, 14.3, '#a57a4a'); for (let z = 13.02; z < 14.2; z += .5) crate(11.6, F + .64, z, PI / 2, .46, .5, '#b98a55', V7[i++ % V7.length]);
      for (let j = 0; j < 6; j++) { const y = F + j * .1; G.at(14.65, y, 12.86); G.box(-.23, 0, -.15, .23, .015, .15, '#c8241f'); for (const q of [-1, 1]) { G.box(q * .23 - .008, 0, -.15, q * .23 + .008, .13, .15, '#d42a24', { g: .3 }); G.box(-.23, 0, q * .15 - .008, .23, .13, q * .15 + .008, '#d42a24', { g: .3 }); } } G.at();
    },
    () => { // кофе
      G.box(CX0, F, W.z1 + .01, CX1, F + CT - .03, 13.16, '#2d2a28', { g: .15 }); G.box(CX0 - .02, F + CT - .03, W.z1 + .01, CX1 + .02, F + CT, 13.2, '#8a6844', { g: .3 }); for (let x = CX0 + .7; x < CX1; x += .7) G.box(x - .002, F + .05, 13.16, x + .002, F + CT - .04, 13.162, '#111');
      MX.forEach((x, i) => { G.at(x, F + CT, 12.9); const k = { g: .35 }; G.box(-.21, 0, -.2, .21, .04, .22, DARK, k); G.box(-.21, .04, -.2, .21, .78, -.02, DARK, k); G.box(-.21, .4, -.02, .21, .78, .22, '#33363a', k); G.box(-.215, .38, -.03, .215, .4, .225, STEEL, { g: .8 }); for (const q of [-1, 1]) G.box(q * .2 - .01, .04, -.02, q * .2 + .01, .4, .16, '#1b1c1e', k); G.face(-.19, .04, .19, .38, -.018, '#4a4e52', { g: .3 }); G.box(-.15, .372, .02, .15, .379, .05, '#ffe9c8', { e: 3 });
        for (let j = 0; j < 9; j++) G.box(-.16 + j * .04, .04, 0, -.145 + j * .04, .046, .2, STEEL, { g: .6 }); for (const q of [-.018, .018]) G.lathe([[.00001, .30], [.007, .30], [.009, .38]], q, 0, .11, STEEL, { s: 8, g: .8 }); G.box(-.045, .345, .075, .045, .385, .145, '#15161a', k);
        G.lathe([[.13, .78], [.14, .96]], 0, 0, -.02, '#fff', { s: 16 }); G.quad([-.1, .95, .08], [.1, .95, .08], [.1, .95, -.12], [-.1, .95, -.12], [0, 1, 0], '#fff', { uv: cellUV(62) }); G.lathe([[.147, .95], [.147, .99], [.02, 1.0], [.00001, 1.0]], 0, 0, -.02, '#1a1b1d', { s: 16, g: .5 }); G.lathe([[.132, .785], [.1425, .945]], 0, 0, -.02, '#4a2d1a', { s: 16, g: .6 });
        LV.at(x, F + CT, 12.9).face(-.145, .455, .145, .745, .222, '#fff', { uv: scrUV('m' + i), e: 1.7 }); });
      G.at(); const y = F + CT; // стаканы стопками вверх дном, крышки, сахар, палочки
      for (const [x, n] of [[20.42, 9], [20.53, 6], [20.64, 11]]) for (let j = 0; j < n; j++) G.lathe([[.044, 0], [.043, .012], [.0425, .022]], x, y + j * .02, 12.75, j % 2 ? '#e9dfcb' : '#f4efe4', { s: 9 }).lathe(j === n - 1 ? [[.0425, 0], [.031, .094], [.00001, .094]] : [[.04, 0], [.039, .005]], x, y + j * .02 + .022, 12.75, '#f4efe4', { s: 12 });
      for (const x of [20.42, 20.53]) for (let j = 0; j < 12; j++) G.lathe([[.045, 0], [.045, .006], [.038, .010], [.00001, .010]], x, y + j * .009, 12.88, '#1f1d1c', { s: 9, g: .3 });
      G.box(20.60, y, 12.84, 20.88, y + .07, 13.02, '#6d4a2c'); for (let j = 0; j < 24; j++) { G.at(20.625 + j % 12 * .0215, y + .03, 12.885 + (j > 11 ? .085 : 0), 0, -.12).box(-.007, 0, -.004, .007, .09, .004, j % 3 ? '#f4f2ec' : '#c98a4a'); } G.at();
      G.lathe([[.034, 0], [.036, .09], [.032, .09], [.03, .01]], 20.78, y, 12.75, '#33363a'); for (let j = 0; j < 14; j++) { G.at(20.78 + rr(-.018, .018), y + .02, 12.75 + rr(-.018, .018), R() * 3, rr(-.15, .15)).box(-.003, 0, -.0008, .003, .14, .0008, '#d9b98a'); } G.at();
      G.box(20.44, y, 13.0, 20.56, y + .05, 13.12, '#f7f7f4'); G.box(20.43, y + .05, 12.99, 20.57, y + .053, 13.13, '#33363a');
      G.at(18.98, F + 1.32, W.z1 + .012).face(-.14, -.28, .14, .28, 0, '#fff', { uv: cellUV(61) }); G.at(20.67, F + 1.52, W.z1 + .012).face(-.24, -.24, .24, .24, 0, '#fff', { uv: cellUV(60) }); G.at();
      G.lathe([[.14, 0], [.165, .62], [.17, .66], [.155, .66], [.15, .5], [.00001, .5]], BIN.x, F, BIN.z, '#2a2c2e', { s: 18, g: .25 }); // урна
    },
    () => { // кассы самообслуживания: чёрная стойка, экран, металлический столик, терминал
      KX.forEach((x, i) => { const k = { g: .3 }; G.at(x, F, ZF + .02, PI); G.box(-.22, 0, .02, .22, .86, .46, '#1d1f22', k); G.box(-.64, .68, .04, -.22, .70, .44, STEEL, { g: .7 }); G.box(-.60, .70, .08, -.27, .712, .40, '#8f9698', { g: .8 }); G.box(-.60, 0, .2, -.56, .68, .24, STEEL, { g: .5 }); G.box(-.62, .70, .05, -.60, 1.1, .07, STEEL); G.box(-.26, .70, .05, -.24, 1.1, .07, STEEL); G.box(-.62, 1.09, .05, -.24, 1.105, .07, STEEL);
        G.box(-.13, .86, .16, .13, .866, .40, STEEL, { g: .7 }); G.quad([-.1, .8665, .38], [.1, .8665, .38], [.1, .8665, .19], [-.1, .8665, .19], [0, 1, 0], '#10181c', { g: 1 }); G.quad([-.08, .867, .287], [.08, .867, .287], [.08, .867, .283], [-.08, .867, .283], [0, 1, 0], '#ff3020', { e: 2.2 });
        G.box(-.03, .86, .08, .03, 1.06, .12, '#1d1f22'); G.at(x, F + 1.05, ZF - .1, PI, -.14); G.box(-.18, 0, -.02, .18, .5, .02, '#17181b', k); LV.at(x, F + 1.05, ZF - .1, PI, -.14).face(-.155, .025, .155, .475, .0215, '#fff', { uv: scrUV('c' + i), e: 1.7 }); G.box(-.18, .5, -.02, .18, .52, .02, GREEN, { e: 1.3 });
        G.at(x, F, ZF + .02, PI).box(.19, .86, .28, .22, .93, .31, STEEL); G.at(x - .2, F + .92, ZF - .30, PI, -.75); G.box(-.04, 0, -.015, .04, .17, .015, '#2b2e33', k); LV.at(x - .2, F + .92, ZF - .30, PI, -.75).face(-.032, .085, .032, .162, .0155, '#fff', { uv: scrUV('t' + i), e: 1.5 }); for (let j = 0; j < 12; j++) G.box(-.03 + j % 3 * .021, .012 + floor(j / 3) * .017, .015, -.013 + j % 3 * .021, .024 + floor(j / 3) * .017, .019, '#9aa0a6', { no: 1 }); });
      G.at(); { // обычная касса: тёмная лента, сладости с торца, жёлтая стрелка над ней; решётка отделяет самообслуживание от входа
        const a = 17.96, d = 18.56, k = { g: .4 }; G.box(a, F, 12.0, d, F + .74, 13.28, '#6a7075', k); G.box(a - .01, F + .74, 11.99, d + .01, F + .78, 13.29, STEEL, { g: .7 }); G.box(a + .06, F + .78, 12.5, d - .1, F + .786, 13.24, '#2b2d30', { g: .15 }); for (let z = 12.56; z < 13.2; z += .11) G.box(a + .06, F + .786, z, d - .1, F + .7865, z + .004, '#3c3f43'); G.box(a + .12, F + .78, 12.24, d - .16, F + .787, 12.46, '#10181c', { g: 1 }); G.box(a + .3, F + .787, 12.8, a + .34, F + .83, 13.0, '#d8281f', k);
        G.box(d - .08, F + .78, 12.12, d - .05, F + 1.18, 12.15, DARK); G.at(d - .1, F + 1.12, 12.14, -1.2).box(-.15, 0, -.015, .15, .22, .015, DARK, k).face(-.135, .015, .135, .205, .016, '#24465c', { e: .9 }); rack(a, 13.29, 0, .6, .22, [.16, .44, .72], [SWEET.slice(0, 1).concat([['can', [44, 45], .07, .1, 0]])], { back: .92 });
        for (const q of [0, PI]) { G.at(18.26, 1.88, 12.6 + (q ? -.012 : .012), q); G.face(-.34, -.05, .1, .05, 0, YEL); G.quad([.1, -.13, 0], [.34, 0, 0], [.34, 0, 0], [.1, .13, 0], [0, 0, 1], YEL); } G.at(); for (const x of [18.0, 18.32]) G.box(x - .003, 1.92, 12.597, x + .003, C2, 12.603, STEEL);
        const f = 18.805, y1 = F + 1.12; for (const z of [14.37, 15.03]) G.box(f - .02, F, z - .02, f + .02, y1, z + .02, '#e2e5e4', k); for (const y of [F + .12, y1 - .03]) G.box(f - .012, y, 14.37, f + .012, y + .025, 15.03, '#e2e5e4', k); for (let z = 14.43; z < 15.0; z += .055) G.box(f - .004, F + .12, z, f + .004, y1, z + .007, '#d5dad9'); for (let y = F + .22; y < y1 - .05; y += .11) G.box(f - .004, y, 14.37, f + .004, y + .007, 15.03, '#d5dad9'); }
      const g = '#36a24a', y = F + .0065, z = 13.9; G.quad([18.5, y, z + .05], [19.0, y, z + .05], [19.0, y, z - .05], [18.5, y, z - .05], [0, 1, 0], g); G.quad([19.0, y, z + .14], [19.22, y, z], [19.22, y, z], [19.0, y, z - .14], [0, 1, 0], g); // стрелка к кассам
    },
    () => { // стены у касс: плакаты, розетки, щиток, огнетушитель, камера
      const Q = new Mesher(), m = mk({ tA: { value: papers() } }), sheet = (k, x, y, z, yaw, h, roll = 0) => { const [, , a, b] = PAPER[k], w = h * a / b; for (const [M, d, e] of [[G, .002, .008], [Q, .004, 0]]) { M.at(x + sin(yaw) * d, F + y, z + cos(yaw) * d, yaw); M.quad([-w / 2 - e, -h / 2 - e - roll, 0], [w / 2 + e, -h / 2 - e + roll, 0], [w / 2 + e, h / 2 + e + roll, 0], [-w / 2 - e, h / 2 + e - roll, 0], [0, 0, 1], M === G ? '#b9bbb6' : '#e6e6e2', M === Q ? { uv: paperUV(k) } : {}); } G.at(); };
      const R0 = X1 - .07, zf = ZF + .06, R1 = -PI / 2;
      sheet('coffee', R0, 1.50, 13.55, R1, 1.05); sheet('plan', R0, 1.62, 14.44, R1, .26, .003); sheet('self', 20.55, 2.0, zf, PI, .19); sheet('bill', 19.72, 1.66, zf, PI, .22, .004); sheet('bag', 20.78, 1.66, zf, PI, .22, -.003); sheet('cam', 22.05, 1.72, zf, PI, .20); sheet('bread', X0 + .07, 1.62, 13.7, PI / 2, .85);
      const plate = (x, y, z, yaw, n) => { G.at(x, F + y, z, yaw); for (let i = 0; i < n; i++) { const u = i * .082; G.box(u - .04, -.04, 0, u + .04, .04, .011, '#e9e9e4', { g: .25 }); G.box(u - .021, -.021, .009, u + .021, .021, .0125, '#cfcfc9'); for (const q of [-.0095, .0095]) G.box(u + q - .0028, -.0028, .0124, u + q + .0028, .0028, .0131, '#1c1c1c'); } G.at(); };
      plate(R0, .32, 13.0, R1, 2); plate(R0, .32, 14.2, R1, 1); for (const x of KX) plate(x - .42, 1.22, zf, PI, 1); plate(21.86, .32, zf, PI, 2);
      G.at(18.98, F + 1.25, zf, PI); G.box(-.04, -.04, 0, .04, .04, .01, '#e9e9e4', { g: .25 }); G.box(-.024, -.03, .01, .024, .03, .015, '#f3f3ef', { g: .3 }); // выключатель у двери
      G.at(22.05, F + 1.32, zf, PI); G.box(-.15, -.2, 0, .15, .2, .085, '#b9bdbb', { g: .3 }); G.box(-.135, -.185, .085, .135, .185, .089, '#c6cac8', { g: .3 }); G.box(.10, -.02, .089, .12, .02, .098, '#55595a'); G.box(-.012, .2, .02, .012, C2 - F - 1.32, .04, '#d6d8d4'); G.at(); // щиток и короб с проводом
      { const x = R0 - .10, z = 14.82, h = .72; G.box(R0 - .02, F + h + .30, z - .03, R0, F + h + .40, z + .03, '#7d8284'); G.lathe([[.00001, 0], [.068, .004], [.07, .02], [.07, .36], [.05, .41], [.022, .43], [.022, .46]], x, F + h, z, '#c4241d', { s: 14, g: .5 }); G.box(x - .02, F + h + .45, z - .05, x + .02, F + h + .49, z + .06, '#1c1d1f', { g: .3 }); G.box(x - .085, F + h + .1, z - .012, x - .068, F + h + .42, z + .012, '#1c1d1f'); G.box(R0 - .005, F + 1.36, z - .09, R0, F + 1.54, z + .09, '#d8281f'); G.box(R0 - .007, F + 1.40, z - .02, R0 - .005, F + 1.49, z + .02, '#fff'); }
      G.lathe([[.00001, -.075], [.04, -.06], [.06, -.02], [.07, 0], [.075, .018]], 18.9, C2 - .02, 14.85, '#2a2d30', { s: 14, g: .8 }); // камера под потолком
      add(Q.geo(), m, 'papers');
    },
    () => { // тень у пола, сетки, товары
      const [bx, bz, bw, bh] = uni.uBox.value.toArray(), cv = document.createElement('canvas'); cv.width = 384; cv.height = 320; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 384, 320); c.setTransform(384 / bw, 0, 0, 320 / bh, -bx * 384 / bw, -bz * 320 / bh);
      const zone = ctx.colliders.filter(q => !q.off && q !== gate && q.y0 <= F && q.y1 > F + .3 && q.x1 - OX > bx && q.x0 - OX < bx + bw && q.z1 > bz && q.z0 < bz + bh); for (let e = .34; e >= 0; e -= .04) { c.fillStyle = `rgb(0 0 0 / ${e < .01 ? .5 : .085})`; for (const q of zone) { const r = e; c.beginPath(); c.roundRect(q.x0 - OX - r, q.z0 - r, q.x1 - q.x0 + 2 * r, q.z1 - q.z0 + 2 * r, r); c.fill(); } }
      const t = new THREE.CanvasTexture(cv); t.flipY = false; uni.tO.value = t;
      add(G.geo(), mat, 'hall'); add(LV.geo(), matLive, 'screens'); const gm = mk({ uA: { value: .16 } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); add(GL.geo(), gm, 'glass'); G = LV = GL = null;
      const B = new Mesher(), f = [0, 0, 1, 1], sd = [0, 0, .07, 1], tp = [.5, .97, .5, .97]; const o = { uv: f }; B.quad([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], [0, 0, 1], '#fff', o); B.quad([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], [1, 0, 0], '#ddd', { uv: sd }); B.quad([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], [-1, 0, 0], '#ddd', { uv: sd }); B.quad([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5], [0, 0, -1], '#ddd', { uv: sd }); B.quad([-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5], [0, 1, 0], '#fff', { uv: tp });
      const turn = (pts, n = 6) => { const Q = new Mesher().lathe(pts, 0, 0, 0, '#fff', { s: n, g: .3 }), H = pts[pts.length - 1][1]; for (let i = 0, j = 0; j <= n; j++) for (let k = 0; k < pts.length; k++, i++) { const a = j / n; Q.t[i * 2] = 1 - abs(((a + .75) % 1) * 2 - 1); Q.t[i * 2 + 1] = pts[k][1] / H; } return Q.geo(); };
      const ball = (() => { const s = new THREE.SphereGeometry(.5, 8, 4), Q = new Mesher(), P = s.attributes.position; for (let i = 0; i < P.count; i++) { Q.p.push(P.getX(i), P.getY(i), P.getZ(i)); Q.n.push(P.getX(i) * 2, P.getY(i) * 2, P.getZ(i) * 2); Q.t.push(.5, .5); const k = .72 + .28 * cl(P.getY(i) * 2 + .6); Q.c.push(k, k, k); Q.k.push(.25, 0); } Q.i = [...s.index.array]; return Q.geo(); })();
      const geos = { box: B.geo(), bottle: turn([[.5, 0], [.5, .62], [.2, .88], [.2, 1], [.00001, 1]]), can: turn([[.5, 0], [.5, .95], [.45, 1], [.00001, 1]]), ball };
      for (const n in goods) { const list = goods[n], m = new THREE.InstancedMesh(geos[n], mat, list.length), ic = new Float32Array(list.length * 2); list.forEach(([mx, cell, tint], i) => { m.setMatrixAt(i, mx); m.setColorAt(i, tint); const u = cellUV(cell); ic[i * 2] = u[0]; ic[i * 2 + 1] = u[1]; }); geos[n].setAttribute('iCell', new THREE.InstancedBufferAttribute(ic, 2)); m.name = 'shop:' + n; m.frustumCulled = false; m.matrixAutoUpdate = false; root.add(m); goods[n] = null; }
    },
  ];

  // ================= ЗВУКИ (через общий ctx.sound, без него тихо) =================
  const out = pos => { const a = ctx.audioCtx, n = ctx.sound?.at?.(pos); return a && n && a.state === 'running' ? [a, n] : null; };
  const env = (a, n, t, d, v) => { const g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.setValueAtTime(v, t + max(.02, d - .06)); g.gain.linearRampToValueAtTime(0, t + d); g.connect(n); return g; };
  const beep = (pos, fr, d = .12, at = 0, v = .12) => { const o = out(pos); if (!o) return; const [a, n] = o, t = a.currentTime + at, s = a.createOscillator(); s.frequency.value = fr; s.connect(env(a, n, t, d, v)); s.start(t); s.stop(t + d); };
  let nb; const noise = (pos, d, fr, q, v, at = 0, type = 'bandpass') => { const o = out(pos); if (!o) return; const [a, n] = o, t = a.currentTime + at; if (!nb) { nb = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const x = nb.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = random() * 2 - 1; } const s = a.createBufferSource(), f = a.createBiquadFilter(); s.buffer = nb; s.loop = true; f.type = type; f.frequency.value = fr; f.Q.value = q; s.connect(f); f.connect(env(a, n, t, d, v)); s.start(t); s.stop(t + d); };
  const motor = (pos, d, fr, v, at = 0) => { const o = out(pos); if (!o) return; const [a, n] = o, t = a.currentTime + at, s = a.createOscillator(), f = a.createBiquadFilter(); s.type = 'sawtooth'; s.frequency.setValueAtTime(fr * .7, t); s.frequency.linearRampToValueAtTime(fr, t + .2); f.type = 'lowpass'; f.frequency.value = fr * 5; s.connect(f); f.connect(env(a, n, t, d, v)); s.start(t); s.stop(t + d); };

  // ================= СТАКАН =================
  const CH = .112, cupGeo = lid => { const m = new Mesher(); m.lathe([[.00001, 0], [.030, 0], [.0425, CH], [.0445, CH + .002], [.0425, CH + .004], [.041, CH]], 0, 0, 0, '#f1ece1', { s: 24 }); m.lathe([[.0345, .034], [.0352, .034], [.0402, .082], [.0394, .082]], 0, 0, 0, '#a9783f', { s: 24 }); if (lid) m.lathe([[.0462, CH - .004], [.0462, CH + .006], [.041, CH + .008], [.0395, CH + .018]], 0, 0, 0, '#2f2926', { s: 24, g: .4 }).lathe([[.0395, CH + .018], [.036, CH + .018]], 0, 0, 0, '#6a5f58', { s: 24, g: .4 }).lathe([[.036, CH + .018], [.035, CH + .013], [.00001, CH + .013]], 0, 0, 0, '#453c38', { s: 24, g: .4 }); else m.lathe([[.041, CH], [.030, .004], [.00001, .004]], 0, 0, 0, '#d8d0c0', { s: 24 }); return m.geo(); };
  const cupMat = ctx.mats.ext, inFlat = p => p.y > ctx.PLAN.YF - .6 && p.x > 1.1 && p.x < 10.18 && p.z > -1.1 && p.z < 12.62, inHall = p => p.x > S.x0 && p.x < S.x1 && p.z > ZB && p.z < S.z1 && p.y > F - .2 && p.y < C1 + .1;
  const place = p => inHall(p) ? mat : inFlat(p) ? ctx.mats.paint : cupMat, cups = [], geoOpen = cupGeo(0), geoLid = cupGeo(1);
  const discGeo = new Mesher().lathe([[1, 0], [.86, .02], [.00001, .02]], 0, 0, 0, '#fff', { s: 20 }).geo();
  // where: machine, hand (hand: 0 правая, 1 левая), down, figure; sips: осталось глотков
  function newCup(pos) { if (cups.length > 7) { const old = cups.find(c => c.where === 'down') ?? cups[0]; drop(old); }
    const mesh = add(geoOpen, mat, 'cup', scene), foam = add(discGeo, paintMat(), 'coffee', mesh); foam.visible = false; mesh.position.copy(pos); const c = { mesh, foam, where: 'machine', hand: 0, paid: false, sips: 6, fill: 0, milk: 0, fig: null, anim: null, tilt: 0 };
    c.pick = { pos: V(), r: 1.7, aim: .13, off: true, label: () => 'Take the cup', act: () => take(c) }; ctx.interactables.push(c.pick); cups.push(c); return c; }
  function drop(c) { c.mesh.removeFromParent(); c.foam.material.dispose(); const i = cups.indexOf(c), j = ctx.interactables.indexOf(c.pick); if (i >= 0) cups.splice(i, 1); if (j >= 0) ctx.interactables.splice(j, 1); c.where = 'gone'; }
  const held = () => cups.filter(c => c.where === 'hand'), unpaid = () => held().filter(c => !c.paid), free = () => [0, 1].find(h => !held().some(c => c.hand === h));
  const tell = (type, cup) => ctx.emit('shop', { type, cup });
  function take(c) { const h = free(); if (h === undefined) return false; c.from = c.mesh.position.clone(); c.where = 'hand'; c.hand = h; c.t = 0; c.pick.off = true; if (c.mesh.geometry !== geoLid) { c.mesh.geometry = geoLid; c.foam.visible = false; noise(c.from, .05, 2400, 2, .25); } tell('take', c); return true; }
  const UP = V(0, 1, 0), cf = V(), cr = V(), cu = V(), goal = V(), qt = new THREE.Quaternion(), qy = new THREE.Quaternion(), bone = V();
  function setCup(c, pos, yaw, tilt = 0, axis = cr, size = 1) { c.mesh.position.copy(pos); c.mesh.scale.setScalar(size); c.mesh.quaternion.setFromAxisAngle(UP, yaw); if (tilt) c.mesh.quaternion.premultiply(qt.setFromAxisAngle(axis, tilt)); c.mesh.updateMatrix(); const m = place(pos); if (c.mesh.material !== m) c.mesh.material = m; }
  const handOf = (fig, left) => { const r = fig.root ?? fig; fig.__hand ??= {}; return fig.__hand[left] ??= r.getObjectByName(left ? 'handL' : 'handR'); };
  function inFigure(c, fig, left) { const b = handOf(fig, left); if (!b) return false; b.updateWorldMatrix(true, false); bone.set(left ? -.05 : .05, -.08, 0).applyMatrix4(b.matrixWorld); bone.y -= .055; setCup(c, bone, 0); return true; }

  // ================= АППАРАТЫ: стакан, помол, кофе, молоко =================
  const T = { grind: .7, pour: 3.0, milk: 6.6, end: 9.8 }, stream = add(new Mesher().lathe([[.0022, 0], [.003, 1]], -.018, 0, 0, '#fff', { s: 6 }).lathe([[.0022, 0], [.003, 1]], .018, 0, 0, '#fff', { s: 6 }).geo(), paintMat(), 'stream', dyn), stream2 = add(stream.geometry, paintMat(), 'stream', dyn); stream.visible = stream2.visible = false; const streams = [stream, stream2], brown = new THREE.Color('#5a3319'), cream = new THREE.Color('#f1e3cd'), tan = new THREE.Color('#c99a68'), tmpC = new THREE.Color();
  const machines = MX.map((x0, i) => { const x = x0 + OX, m = { i, x, pos: V(x, F + CT + .3, 13.12), t: -1, cup: null }; m.it = { pos: V(x, F + CT + .42, 13.16), r: 1.9, aim: .3, label: () => m.t >= 0 ? 'Wait for the coffee' : m.cup ? 'Take the cup' : held().length ? 'Get another cappuccino' : 'Get a cappuccino', act: () => { if (m.t >= 0) return; if (m.cup) { if (take(m.cup)) m.cup = null; } else brew(m); } }; ctx.interactables.push(m.it); return m; });
  function brew(m) { if (m.cup || m.t >= 0) return null; m.cup = newCup(V(20.53 + OX, F + CT + .13, 12.75)); m.cup.from = m.cup.mesh.position.clone(); m.t = 0; const p = m.pos; beep(p, 1250, .07); noise(p, .06, 900, 1.5, .3, .55); motor(p, 1.9, 105, .16, T.grind); noise(p, 1.9, 1500, .8, .10, T.grind); motor(p, 3.2, 52, .13, T.pour); noise(p, 3.4, 700, 1.1, .05, T.pour + .2); noise(p, 2.8, 5200, .9, .07, T.milk); motor(p, 2.8, 60, .07, T.milk); [0, .16].forEach(k => beep(p, 1560, .11, T.end + k)); tell('brew', m.cup); return m.cup; }
  function runMachine(m, dt) { const s = streams[m.i], c = m.cup; if (m.t < 0) { s.visible = false; if (root.visible) screen('m' + m.i, c ? 'r' : 'i', c ? '#12301c' : '#1a1410', c ? [['Cappuccino', 70, 34, '#fff'], ['Ready', 135, 54, '#7fe08a'], ['Take your cup', 205, 24, '#cfe8d2']] : [['Cappuccino', 74, 40, '#ffd55a'], [`${PRICE} ₴`, 132, 48, '#fff'], ['Press to start', 205, 26, '#d8cbb8']]); return; }
    m.t += dt; const t = m.t, base = V(m.x, F + CT + .047, CUPZ), k = ss(0, .6, t); goal.lerpVectors(c.from, base, k); goal.y += sin(PI * k) * .09; goal.z += sin(PI * k) * .12; setCup(c, goal, 0, (1 - k) * PI, V(1, 0, 0));
    const pour = t > T.pour && t < T.milk - .3, milk = t > T.milk && t < T.end - .35; c.milk = ss(T.milk, T.end - .4, t); c.fill = .5 * cl((t - T.pour) / 3.2) + .45 * cl((t - T.milk) / 2.8); c.foam.visible = c.fill > .01; if (c.foam.visible) { const h = lerp(.008, CH - .006, c.fill), r = lerp(.0305, .0408, h / CH); c.foam.matrix.makeScale(r, r * .1, r).setPosition(0, h, 0); tint(c.foam, tmpC.copy(brown).lerp(tan, ss(0, .3, c.milk)).lerp(cream, c.milk)); s.level = h; }
    s.visible = pour || milk; if (s.visible) { const y0 = base.y + s.level; s.matrix.makeScale(milk ? 1 : .8, F + CT + .30 - y0, milk ? 1.4 : .8).setPosition(m.x, y0, CUPZ); tint(s, milk ? cream : brown); }
    const bar = cl(t / T.end); screen('m' + m.i, 'w' + floor(bar * 40), '#1a1410', [['Cappuccino', 60, 32, '#ffd55a'], [t < T.pour ? 'Grinding' : t < T.milk ? 'Pouring coffee' : 'Adding foam', 125, 30, '#fff']], bar);
    if (t > T.end) { m.t = -1; c.fill = .95; tell('ready', c); } }

  // ================= КАССЫ: скан, карта, «Approved» =================
  const card = add((() => { const m = new Mesher(); m.box(-.0428, -.027, -.0005, .0428, .027, .0005, '#3d6f8f', { g: .5 }); m.box(-.030, -.004, .0004, -.018, .006, .0009, '#d8b45a', { g: .8 }); for (const [r, x] of [[.004, .020], [.007, .022], [.010, .024]]) m.box(x + r * .4, -r * .7, .0004, x + r * .4 + .001, r * .7, .0008, '#dfeaf0'); return m.geo(); })(), mat, 'card', dyn); card.visible = false;
  const kassa = KX.map((x0, i) => { const x = x0 + OX, k = { i, x, st: 'idle', t: 0, n: 0, scan: V(x, F + .90, ZF - .27), term: V(x - .2, F + 1.03, ZF - .40) }; k.it = { pos: V(x, F + 1.12, 14.52), r: 1.7, aim: .4, get off() { return !(k.st === 'due' || (k.st === 'idle' && unpaid().length)); }, label: () => k.st === 'due' ? 'Pay by card' : unpaid().length > 1 ? 'Scan both cups' : 'Scan the cup', act: () => { if (k.st === 'idle') { k.st = 'scan'; k.t = 0; k.list = unpaid(); k.n = 0; } else if (k.st === 'due') { k.st = 'pay'; k.t = 0; } } }; ctx.interactables.push(k.it); return k; });
  function runKassa(k, dt) { k.t += dt; const sum = (k.n * PRICE).toFixed(2), far = ctx.player && hypot(ctx.player.x - k.x, ctx.player.z - 14.1) > 3; const go = (st, t = 0) => { k.st = st; k.t = t; };
    if (k.st === 'scan') { const j = floor(k.t / 1.1); k.list.forEach((c, i) => { c.scan = i === j ? sin(PI * cl((k.t - i * 1.1) / 1.1)) : 0; c.scanAt = k.scan; }); const n = floor((k.t + .55) / 1.1); if (n > k.n && n <= k.list.length) { k.n = n; beep(k.scan, 2050, .1, 0, .16); tell('scan', k.list[n - 1]); } if (k.t > k.list.length * 1.1) { k.list.forEach(c => { c.scan = 0; }); go('due'); } }
    else if (k.st === 'due' && (far || !k.list.some(c => c.where === 'hand'))) { k.n = 0; go('idle'); }
    else if (k.st === 'pay') { if (k.t > 1 && !k.beeped) { k.beeped = true; beep(k.term, 1900, .09, 0, .14); beep(k.term, 2500, .2, .14, .14); } if (k.t > 1.25) { if (!k.done) { k.done = true; k.list.forEach(c => { c.paid = true; }); tell('paid', k.list[0]); } } if (k.t > 2.1) { k.beeped = k.done = false; go('ok'); } }
    else if (k.st === 'ok' && k.t > 3) { k.n = 0; go('idle'); }
    const ok = k.st === 'ok' || (k.st === 'pay' && k.t > 1.2);
    if (root.visible) { screen('c' + k.i, k.st + k.n + ok, ok ? '#123a22' : k.st === 'idle' ? '#0f2a3d' : '#f3f5f4', ok ? [['Approved', 150, 52, '#7fe08a'], ['Thank you!', 220, 32, '#fff']] : k.st === 'idle' ? [['Self-checkout', 80, 34, '#fff'], ['Scan your item', 200, 32, '#ffd55a'], ['Card only', 330, 24, '#a8c4d4']] : [['Your items', 40, 28, '#30363a'], ...Array.from({ length: k.n }, (_, j) => [`Cappuccino   ${PRICE.toFixed(2)}`, 100 + j * 42, 26, '#30363a']), [`Total ${sum} ₴`, 250, 38, '#111'], [k.st === 'scan' ? 'Scanning' : k.st === 'pay' ? 'Hold your card' : 'Pay by card', 330, 32, '#1d7a38']]);
      screen('t' + k.i, k.st + k.n + ok, ok ? '#1b7a38' : '#dfe9ee', ok ? [['✓', 90, 90, '#fff'], ['Approved', 190, 28, '#fff']] : k.n && k.st !== 'scan' ? [[sum, 90, 40, '#111'], ['Tap card', 180, 28, '#1d5fa5']] : [['Ready', 128, 32, '#456']]); }
    if (k.st === 'pay') { const u = ss(0, .8, k.t) * (1 - ss(1.35, 2.05, k.t)); card.visible = true; goal.copy(camP).addScaledVector(cf, .34).addScaledVector(cu, -.24).addScaledVector(cr, .06); card.position.lerpVectors(goal, k.term, u); card.quaternion.setFromRotationMatrix(M4().lookAt(camP, k.term, UP)); card.updateMatrix(); } else if (!kassa.some(q => q.st === 'pay')) card.visible = false; }

  // ================= В РУКЕ: глоток, поставить, выбросить, отдать другу =================
  const camP = V(); let still = 0, look = 0, sip = null, warned = 0;
  const aimAt = { pos: V(), r: 2, aim: .001, off: true, label: () => 'Put the cup down', act: () => { const c = held()[0]; if (!c) return; c.where = 'down'; c.mesh.visible = true; c.t = 0; c.from = c.mesh.position.clone(); c.to = aimAt.spot.clone(); c.pick.pos.copy(c.to).y += .07; noise(c.to, .05, 500, 1.2, .3, .3); tell('put', c); } };
  const sipIt = { pos: V(), r: 2, aim: .001, off: true, label: () => 'Sip the cappuccino', act: () => { const c = held().find(q => q.sips); if (!c || sip) return; sip = { c, t: 0 }; noise(null, .5, 1700, 2.5, .07, .45); tell('sip', c); } };
  const bins = [{ x: BIN.x + OX, y: F + .66, z: BIN.z }], binIt = { pos: V(), r: 1.8, aim: .22, off: true, label: () => 'Throw the cup away', act: () => { const c = held().sort((a, b2) => a.sips - b2.sips)[0]; if (!c) return; noise(binIt.pos, .16, 420, .9, .4); tell('trash', c); drop(c); } };
  const pal = () => { const o = ctx.friend, r = o?.root ?? o?.fig?.root ?? scene.children.find(q => q.name === 'friend' && q !== ctx.heroFigure?.root); return r?.visible ? r : null; };
  const giveIt = { pos: V(), r: 1.9, aim: .5, off: true, label: () => 'Give a coffee to your friend', act: () => { const c = held().filter(q => q.paid).pop(); if (c) give(ctx.friend?.fig ?? pal(), c); } };
  ctx.interactables.push(aimAt, sipIt, binIt, giveIt);
  function give(fig, c = held().filter(q => q.paid).pop()) { if (!fig || !c) return null; c.where = 'figure'; c.fig = fig; c.pick.off = true; if (c.mesh.geometry !== geoLid) { c.mesh.geometry = geoLid; c.foam.visible = false; } tell('give', c); return c; }
  // куда смотрит игрок: верх стола, лавки, прилавка
  function findSpot(p) { let best = null, bt = 1.75; if (cf.y > -.12) return null; for (const c of ctx.colliders) { if (c.off || c.y1 < p.y + .3 || c.y1 > p.y + 1.2 || c.x0 > camP.x + 2 || c.x1 < camP.x - 2 || c.z0 > camP.z + 2 || c.z1 < camP.z - 2) continue; const t = (c.y1 - camP.y) / cf.y, x = camP.x + cf.x * t, z = camP.z + cf.z * t; if (t > .3 && t < bt && x > c.x0 + .05 && x < c.x1 - .05 && z > c.z0 + .05 && z < c.z1 - .05) { bt = t; best = V(x, c.y1 + .002, z); } } return best && ctx.sit?.at(best) ? null : best; }

  function hands(dt) { const p = ctx.player, H = held(), cam = ctx.camera; camP.copy(cam.position); cam.getWorldDirection(cf); cr.crossVectors(cf, UP).normalize(); cu.crossVectors(cr, cf);
    if (sip) { sip.t += dt; if (sip.t > 1.7 || sip.c.where !== 'hand') { if (sip.c.where === 'hand') sip.c.sips--; sip = null; } }
    const on = p?.active && !p.paused, yaw = Math.atan2(-cf.x, -cf.z), bob = p?.speed > .3 ? sin(performance.now() * .008) * .006 : sin(performance.now() * .0015) * .002;
    for (const c of p ? H : []) { const s = c.hand ? -1 : 1, d = sip?.c === c ? ss(0, .45, sip.t) * (1 - ss(1.15, 1.7, sip.t)) : 0; c.t = min(1, (c.t ?? 1) + dt / .45); const e = ss(0, 1, c.t);
      if (p?.third && ctx.heroFigure?.root?.visible) { if (inFigure(c, ctx.heroFigure, c.hand === 1)) { c.mesh.visible = true; if (c.scan) { goal.lerpVectors(c.mesh.position, c.scanAt, c.scan); setCup(c, goal, yaw); } continue; } }
      c.mesh.visible = p.active && !p.pauses?.has('peephole'); const near = .72; // ближе и мельче: выглядит так же, но не протыкает стену
      goal.copy(camP).addScaledVector(cf, near * lerp(.40, .17, d)).addScaledVector(cr, near * s * lerp(.205, .0, d)).addScaledVector(cu, near * (lerp(-.255, -.135, d) + bob)); if (e < 1) goal.lerpVectors(c.from, goal, e); if (c.scan) goal.lerp(c.scanAt, c.scan); setCup(c, goal, yaw, d * .75 * ss(.35, .7, sip?.t ?? 0), cr, lerp(1, near, e * (1 - (c.scan || 0)))); }
    for (const c of cups) { if (c.where === 'down') { if (c.t < 1) { c.t = min(1, c.t + dt / .35); goal.lerpVectors(c.from, c.to, ss(0, 1, c.t)); setCup(c, goal, 0); } c.pick.off = !on || free() === undefined; } else if (c.where === 'figure') { const r = c.fig.root ?? c.fig; c.mesh.visible = r.visible && r.parent !== null; if (c.mesh.visible) inFigure(c, c.fig, false); } }
    for (const m of machines) m.it.off = !on || (free() === undefined && m.t < 0);
    if (!on || !H.length) { aimAt.off = sipIt.off = binIt.off = giveIt.off = true; gate.off = true; still = 0; return; }
    const due = H.some(c => !c.paid); gate.off = !(due && p.z < 14.9 && p.y < 1); if (due && !gate.off && p.z > 14.55 && p.x > OX + DX0 - .3 && p.x < OX + DX1 + .3 && performance.now() > warned) { warned = performance.now() + 6000; ctx.talk?.say({ who: 'Касса', text: 'Сначала оплатите кофе.', time: 3 }); beep(V(EX, 1, 15), 420, .18, 0, .1); }
    still = p.speed < .2 ? still + dt : 0; sipIt.off = !(still > .8 && !sip && !due && H.some(c => c.sips)); if (!sipIt.off) sipIt.pos.copy(camP).addScaledVector(cf, .45).addScaledVector(cu, -.14);
    if ((look -= dt) < 0) { look = .12; const s = findSpot(p); aimAt.spot = s; aimAt.off = !s || due; if (s) aimAt.pos.copy(s).addScaledVector(cu, .05); let bd = 2.2; binIt.off = true; for (const b2 of bins) { const d = hypot(b2.x - p.x, b2.z - p.z); if (d < bd && abs(b2.y - p.y) < 1.5) { bd = d; binIt.pos.set(b2.x, b2.y + .06, b2.z); binIt.off = false; } } }
    const f = pal(); giveIt.off = !(f && H.some(c => c.paid) && !cups.some(c => c.where === 'figure') && hypot(f.position.x - p.x, f.position.z - p.z) < 2.2 && abs(f.position.y - p.y) < 1); if (!giveIt.off) giveIt.pos.copy(f.position).y += 1.25; }

  // ================= КАДР =================
  let built = 0, inside = 0;
  ctx.updaters.push(dt => { const c = ctx.camera.position, near = S.near || (c.y < 8 && hypot(c.x - EX, c.z - 15) < 34 && c.z > ZB);
    if (built < steps.length && near) { try { steps[built](); } catch (e) { console.warn('[shop] шаг ' + built, e); } ctx.shop.ready = ++built === steps.length; }
    root.visible = ctx.shop.ready && S.near; const busy = cups.length || root.visible; if (!busy) return;
    const want = inHall(c) ? 1 : 0, day = 1 - ss(17.5, 20.5, ctx.state.hour) * 1 - (ctx.state.hour < 7 ? 1 : 0); inside += (want - inside) * min(1, dt * 4); uni.uG.value = lerp(lerp(.8, .55, cl(day)), 1, inside) / renderer.toneMappingExposure;
    hands(dt); for (const m of machines) runMachine(m, dt); for (const k of kassa) runKassa(k, dt); });

  // ================= ОТСЕВ: из зала улица видна только через две двери =================
  // Прячем на время кадра и сразу возвращаем: visible у мешей чужое. Квартира, двор и ботсад за глухой стеной, их не видно никогда.
  const camera = ctx.camera, sm = renderer.shadowMap, INNER = /^(shell|common|props-rooms|botsad|light:stair|entry$|d[A-Z])/, MINE = /^house:shop-(hall|glass|door|pane)/, kinds = new Map(), box = new THREE.Box3(), v4 = new THREE.Vector4();
  const kind = o => { let k = kinds.get(o); if (k === undefined) { const n = o.name; k = INNER.test(n) ? 1 : n === 'mini' ? 3 : !/^house/.test(n) || MINE.test(n) ? 0 : box.setFromObject(o).isEmpty() ? 2 : box.max.z < S.z1 - .1 ? 1 : 2; kinds.set(o, k); } return k; }; // 0 не трогать, 1 не видно, 2 видно через двери, 3 ездит
  const DR = [DX0 - .1 + OX, DX1 + .1 + OX, F - .05, F + 2.5], doorSeen = () => { if (camera.position.z > S.z1 - .5) return true; const out = [0, 0, 0, 0, 0]; for (let i = 0; i < 4; i++) { v4.set(DR[i & 1], DR[2 + (i >> 1)], S.z1, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); const { x, y, w } = v4; out[0] += x > w; out[1] += x < -w; out[2] += y > w; out[3] += y < -w; out[4] += w < 0; } return !out.includes(4); };
  const frame = ctx.renderFrame, hidden = []; let late = false, shotHour = null;
  ctx.renderFrame = () => {
    if (!root.visible || !inHall(camera.position)) { if (late) { late = false; sm.needsUpdate = true; } shotHour = null; return frame(); }
    // тени улицы из зала почти не видны: пересчёт откладываем до выхода, кроме первого кадра и заметной смены часа
    const shot = sm.needsUpdate && (shotHour === null || abs(ctx.state.hour - shotHour) > .5); if (sm.needsUpdate) { late = true; sm.needsUpdate = shot; } if (shot || shotHour === null) shotHour = ctx.state.hour;
    camera.updateMatrixWorld(); const seen = shot || doorSeen(); for (const o of scene.children) { if (!o.visible) continue; const k = kind(o); if (k === 1 || k === 2 && !seen || k === 3 && (!seen || o.position.z < S.z1 - 2)) { o.visible = false; hidden.push(o); } }
    try { frame(); } finally { for (const o of hidden) o.visible = true; hidden.length = 0; }
  };

  // ================= СОСЕДЯМ =================
  const IN = (DS[DS.length - 1][0] + DX1) / 2 + OX, spot = (x0, z, l0, ly, lz, x = x0 + OX, lx = l0 + OX) => ({ x, y: F, z, look: V(lx, ly, lz), yaw: Math.atan2(lx - x, lz - z) });
  ctx.shop = {
    ready: false, floor: F, price: PRICE,
    machine: MX.map(x => spot(x, 13.68, x, F + 1.1, 13)),          // где стоять у аппарата; look: куда смотреть
    checkout: KX.map(x => spot(x, 14.12, x, F + 1.2, ZF - .1)),    // где стоять у кассы
    wait: spot(16.8, 13.7, 19.4, F + 1.2, 13.4),                   // где другу подождать, не мешая
    doors: DS.map(([a, d]) => (a + d) / 2 + OX),                   // середины дверей по x
    entry: { x: IN, y: F, z: 14.4 }, exit: { x: IN, y: ctx.groundY(IN, 17.6), z: 17.6 }, // через дверь у кофе
    // покупка сейчас: сколько стаканов в руках, сколько не оплачено, что делают аппараты
    get state() { return { held: held().length, unpaid: unpaid().length, brewing: machines.filter(m => m.t >= 0).length, ready: machines.filter(m => m.cup && m.t < 0).length, paying: kassa.some(k => k.st !== 'idle'), friendHasCup: cups.some(c => c.where === 'figure') }; },
    get cups() { return cups; },
    brew: i => brew(machines[i ?? machines.findIndex(m => !m.cup)] ?? machines[0]), // друг сам нажимает: вернёт стакан, готов через 9.8 с (событие ready)
    collect(cup, fig, paid = true) { const m = machines.find(q => q.cup === cup); if (!m || m.t >= 0) return null; m.cup = null; cup.paid = paid; return give(fig, cup); }, // друг забирает свой стакан из аппарата
    give,                                                          // give(figure): отдать оплаченный стакан; figure: { root } с костью handR
    drop, addBin: q => bins.push(q),                               // убрать стакан; своя урна {x, y, z}
  };
}
