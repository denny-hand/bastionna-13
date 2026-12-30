// Мебель и предметы общей комнаты, кухни и балкона. Высоты y от пола квартиры, размеры в метрах.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { YF, SILL, LAMPS, ceilH } from './plan.js';
import { metal, indoor, asCloth, Batch, bakeShader, NOISE, LEAN, fit, once } from './materials.js';

const PI = Math.PI, HP = PI / 2;
let seed = 4242; const R = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const v = seed / 2147483647; return b === undefined ? v * a : a + v * (b - a); };
const pick = a => a[Math.floor(R() * a.length)];

// ---------- склейка с uv: по местным координатам детали или по ячейке атласа ----------
const V = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color();
class SB extends Batch {
  add(g, m, color = '#fff', o = {}) {
    if (o.tri) g = g.index ? g.toNonIndexed() : g;
    const k = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv; C.set(color); N3.getNormalMatrix(m);
    for (let j = 0; j < P.count; j++) {
      V.fromBufferAttribute(P, j).applyMatrix4(m); this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(N, j).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z); this.c.push(C.r, C.g, C.b);
      if (o.cell) { const c = o.cell; this.t.push(c[0] + T.getX(j) * c[2], c[1] + T.getY(j) * c[3]); }
      else if (o.uv) this.t.push(T.getX(j), T.getY(j));
      else if (!o.tri) this.t.push(P.getX(j), P.getZ(j));
    }
    if (o.tri) for (let j = 0; j < P.count; j += 3) { // проекция по нормали треугольника, без растяжек
      let nx = 0, ny = 0, nz = 0; for (let q = 0; q < 3; q++) { nx += N.getX(j + q); ny += N.getY(j + q); nz += N.getZ(j + q); }
      nx = Math.abs(nx); ny = Math.abs(ny); nz = Math.abs(nz);
      for (let q = 0; q < 3; q++) { const x = P.getX(j + q), y = P.getY(j + q), z = P.getZ(j + q);
        const [u, v] = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y]; this.t.push(...(o.swap ? [v, u] : [u, v])); }
    }
    if (g.index) for (const q of g.index.array) this.i.push(k + q); else for (let j = 0; j < P.count; j++) this.i.push(k + j);
  }
}

// ---------- canvas ----------
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = once(new THREE.CanvasTexture(fit(c))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const blob = (g, pts, fill, stroke, lw = 3) => { g.beginPath(); const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; i ? g.quadraticCurveTo(a[0], a[1], mx, my) : g.moveTo(mx, my); }
  { const a = pts[0], b = pts[1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const DRAW = {
  // картина над столом: упрощённая вариация по композиции, 1000x1000 (IMG_7879, IMG_4208)
  art(g) {
    const K = '#17130f', gr = (x0, y0, x1, y1, ...c) => { const G = g.createLinearGradient(x0, y0, x1, y1); c.forEach((q, i) => G.addColorStop(i / (c.length - 1), q)); return G; };
    const sp = (pts, f, k = K, lw = 4) => { const n = pts.length; g.beginPath(); for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n], z = pts[(i + n - 1) % n], t = .16; if (!i) g.moveTo(...a); g.bezierCurveTo(a[0] + (b[0] - z[0]) * t, a[1] + (b[1] - z[1]) * t, b[0] - (c[0] - a[0]) * t, b[1] - (c[1] - a[1]) * t, ...b); } g.closePath(); if (f) { g.fillStyle = f; g.fill(); } if (k) { g.strokeStyle = k; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } };
    const ln = (pts, lw = 4, k = K) => { g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else if (pts.length === 4) g.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); else g.lineTo(...pts[1]); g.strokeStyle = k; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); };
    g.fillStyle = gr(0, 0, 900, 1000, '#3f7472', '#38686e', '#2f5668'); g.fillRect(0, 0, 1000, 1000);
    g.fillStyle = gr(0, 0, 0, 330, '#cf3220', '#d23a27'); g.beginPath(); g.ellipse(398, -17, 401, 336, 0, 0, 7); g.fill();
    for (const [x, y, k, a] of [[109, 55, 1.9, 0.6], [289, 50, 0.9, 0.5], [235, 91, 0.9, 0.3], [172, 167, 2, 0.35], [294, 201, 1.1, 0.6], [277, 283, 1.7, 0.25], [488, 60, 1.4, -0.9], [544, 149, 0.9, -0.5], [451, 201, 0.9, -1.1], [525, 204, 0.9, -0.6], [423, 283, 1, -0.7], [717, 46, 1.4, -1]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.fillStyle = '#1c1010'; g.beginPath(); g.moveTo(-30, -6); g.quadraticCurveTo(-8, -8, 0, -4); g.quadraticCurveTo(4, -20, -2, -27); g.quadraticCurveTo(12, -16, 9, -3); g.quadraticCurveTo(24, -2, 34, 6); g.quadraticCurveTo(16, 5, 6, 6); g.lineTo(-2, 20); g.lineTo(-1, 6); g.quadraticCurveTo(-14, 0, -30, -6); g.fill(); g.restore(); }
    g.beginPath(); g.moveTo(534, 84); g.bezierCurveTo(600, 10, 690, 12, 684, 66); g.bezierCurveTo(680, 110, 640, 132, 600, 125); g.bezierCurveTo(650, 112, 664, 66, 634, 50); g.bezierCurveTo(600, 40, 565, 58, 534, 84); g.fillStyle = '#ece9e2'; g.fill(); g.strokeStyle = K; g.lineWidth = 3; g.stroke();
    // зелёный плащ-лист с лиловой тенью
    const leafP = [[340, 321], [381, 420], [434, 516], [511, 565], [588, 623], [646, 720], [637, 855], [627, 1010], [511, 1010], [472, 913], [453, 778], [385, 642], [345, 478]];
    g.save(); g.filter = 'blur(14px)'; sp(leafP, null, '#46305f', 46); g.restore(); sp(leafP, gr(340, 320, 640, 900, '#2f7f69', '#2f8a72', '#1f5f63'), '#173f3c', 3);
    const cape = [[704, 661], [791, 698], [897, 731], [1006, 731], [1023, 1010], [839, 1010], [801, 865], [743, 758]]; sp(cape, gr(700, 700, 1000, 960, '#2f8a72', '#3a9077', '#3a2f63'), null); ln([[719, 676], [839, 734], [1006, 731]], 16, '#2b2456');
    // лицо в углу
    sp([[-5, 603], [86, 689], [192, 750], [289, 808], [364, 814], [381, 845], [455, 876], [461, 1010], [260, 1039], [-11, 1019]], gr(0, 700, 480, 960, '#bda873', '#d3a680', '#cf9a78'));
    sp([[47, 822], [105, 787], [183, 791], [269, 828], [343, 877], [250, 883], [154, 877], [81, 860]], gr(50, 800, 340, 870, '#4f7fa8', '#6f9cc0', '#517ea6')); ln([[47, 822], [154, 758], [343, 877]], 9); ln([[47, 706], [76, 702], [120, 720]], 6);
    sp([[177, 940], [231, 934], [289, 950], [353, 994], [289, 1010], [187, 985]], '#1a1114', K, 4); sp([[184, 940], [260, 938], [341, 986], [329, 996], [260, 967], [186, 955]], '#ece2c4', K, 2); for (let i = 0; i < 6; i++) ln([[196 + i * 23, 942 + i * 6], [194 + i * 23, 954 + i * 7]], 2); sp([[260, 934], [281, 926], [320, 967], [293, 957]], '#c9382c', K, 3);
    ln([[389, 925], [395, 952], [387, 992]], 4); ln([[410, 886], [439, 894]], 7); ln([[281, 903], [318, 899], [341, 886]], 3); ln([[177, 944], [168, 976], [159, 1000]], 4);
    // волосы-крыло: жёлтое в чёрную полосу, сходится к заколке
    const T = [[412, 676]][0], hair = gr(0, 480, 420, 800, '#dccb22', '#d6c01c', '#c9b11c'); sp([[-5, 516], [38, 480], [96, 466], [163, 484], [240, 542], [318, 621], [412, 676], [395, 720], [381, 778], [361, 812], [289, 807], [192, 749], [76, 679], [-5, 598]], hair);
    for (const [a, b, c, w] of [[[0, 535], [120, 460], [280, 580], 4], [[8, 566], [130, 480], [270, 610], 3], [[-4, 598], [150, 500], [260, 640], 11], [[40, 640], [180, 560], [300, 660], 3], [[78, 680], [200, 620], [310, 670], 12], [[130, 705], [230, 650], [330, 680], 3], [[175, 730], [270, 690], [350, 690], 3], [[215, 752], [300, 720], [370, 700], 4], [[284, 806], [330, 730], [390, 712], 17], [[318, 806], [360, 750], [398, 716], 3], [[348, 812], [385, 760], [404, 716], 5]]) ln([a, b, c, T], w);
    sp([[407, 683], [432, 690], [482, 778], [480, 874], [490, 1010], [453, 1010], [459, 876], [424, 855], [385, 828], [376, 797]], hair, K, 3); for (const [x, y, w] of [[395, 850, 4], [418, 860, 14], [436, 868, 4], [452, 870, 9], [464, 1000, 4], [478, 1000, 8], [488, 1000, 4]]) ln([T, [440, 760], [x, y]], w);
    for (const L of [[[424, 690], [482, 778], [569, 843], [666, 903], [772, 956], [868, 1000], [791, 992], [666, 947], [569, 874], [482, 802]], [[453, 739], [511, 826], [588, 903], [646, 956], [694, 1010], [637, 1010], [569, 932], [511, 865]], [[472, 787], [511, 894], [574, 1010], [554, 1010], [496, 903]]]) sp(L, hair, K, 3); ln([[588, 869], [685, 934], [839, 988]], 11); ln([[598, 918], [646, 956], [685, 1000]], 10); sp([[416, 647], [430, 654], [438, 642], [449, 661], [438, 676], [418, 673]], '#cf3a2c', K, 3);
    // фигура
    const skin = gr(640, 220, 720, 800, '#a35f38', '#b9764a', '#d2a273', '#d8ab7c');
    sp([[912, 226], [970, 275], [992, 352], [996, 478], [975, 570], [922, 676], [886, 739], [888, 778], [839, 807], [844, 720], [878, 618], [915, 507], [922, 429], [899, 352]], gr(900, 250, 880, 780, '#a5633c', '#c48a5c', '#d8c293'));
    sp([[830, 787], [883, 770], [994, 763], [941, 812], [977, 816], [957, 886], [940, 878], [940, 845], [912, 855], [839, 841], [826, 816]], '#d9cba0'); ln([[936, 840], [948, 816], [984, 778]], 3); g.beginPath(); g.arc(908, 826, 8, 0, 7); g.lineWidth = 3; g.stroke();
    sp([[810, 191], [737, 225], [639, 274], [552, 322], [505, 363], [488, 400], [487, 499], [511, 541], [530, 526], [548, 386], [637, 347], [680, 328], [658, 410], [637, 468], [609, 526], [646, 576], [709, 637], [743, 596], [791, 541], [844, 460], [905, 391], [922, 304], [897, 217]], skin);
    sp([[410, 451], [424, 439], [439, 445], [451, 437], [468, 478], [486, 502], [513, 540], [482, 538], [443, 514], [420, 480]], '#d9c79c'); ln([[424, 443], [438, 468], [458, 489]], 3); ln([[439, 445], [453, 468], [467, 485]], 3); ln([[667, 335], [690, 331], [706, 329]], 8); ln([[902, 342], [899, 371], [909, 400]], 4); ln([[777, 410], [801, 402], [816, 383]], 5); ln([[716, 598], [725, 590], [731, 580]], 4);
    g.beginPath(); g.ellipse(846, 117, 75, 74, 0, 0, 7); g.fillStyle = gr(790, 60, 900, 180, '#7a2f38', '#8f4a2e', '#6d2436'); g.fill(); g.strokeStyle = K; g.lineWidth = 4; g.stroke(); g.save(); g.translate(826, 126); g.rotate(-.95); g.beginPath(); g.ellipse(0, 0, 26, 5, 0, 0, 7); g.fillStyle = K; g.fill(); g.restore();
    // рука, закрывающая лицо, часы и зелёный рукав
    sp([[758, 162], [768, 128], [777, 163], [816, 177], [855, 175], [892, 144], [925, 103], [931, 143], [939, 167], [931, 211], [887, 249], [858, 293], [797, 256], [807, 211], [787, 180]], gr(780, 140, 930, 290, '#d9d8ad', '#c3cf9a')); ln([[926, 143], [907, 177], [879, 196]], 4); ln([[935, 172], [917, 201], [888, 225]], 4); ln([[838, 237], [846, 225], [851, 219]], 3);
    sp([[780, 265], [826, 300], [791, 381], [749, 478], [687, 557], [638, 619], [600, 654], [546, 646], [477, 621], [416, 567], [387, 509], [380, 485], [395, 489], [436, 551], [492, 576], [553, 571], [611, 522], [658, 441], [716, 350]], gr(800, 280, 480, 640, '#93b862', '#6fa34f', '#3f7a3c', '#356a3a')); ln([[826, 300], [762, 478], [687, 557], [600, 654]], 11); ln([[600, 654], [550, 652], [477, 621]], 8); ln([[352, 408], [356, 449], [383, 474]], 5, '#1d4a2c');
    sp([[795, 241], [851, 250], [863, 283], [847, 307], [793, 268]], '#2f5aa8'); g.beginPath(); g.arc(828, 262, 17, 0, 7); g.fillStyle = '#3aa0a0'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#16264d'; g.stroke(); ln([[820, 258], [828, 264], [838, 256]], 3);
    // шорты и нога
    sp([[584, 840], [608, 802], [666, 766], [709, 747], [747, 764], [791, 845], [820, 923], [844, 1000], [781, 985], [685, 934], [603, 882]], gr(600, 780, 830, 950, '#d8a274', '#cf7a52', '#c25f3e')); sp([[598, 886], [646, 928], [714, 1000], [611, 1010], [608, 952]], '#d3a070', K, 3);
    sp([[534, 650], [603, 656], [642, 619], [662, 586], [712, 636], [702, 673], [729, 712], [654, 750], [588, 805], [575, 837], [561, 758]], gr(540, 620, 720, 820, '#9c4a93', '#b0479a', '#8a2f78')); sp([[552, 547], [611, 495], [608, 522], [567, 565]], '#8d3f83', K, 2); ln([[581, 661], [588, 700], [604, 763]], 7, '#d2402f'); ln([[603, 656], [623, 690], [638, 739]], 7, '#d2402f');
    sp([[582, 808], [646, 747], [693, 708], [739, 727], [747, 764], [687, 749], [627, 783], [581, 841]], '#15110f'); ln([[712, 638], [743, 646], [768, 656]], 6, '#a04386');
    // звезда, цветок, перья
    const star = (x, y, r0, n, c, q = .4, a0 = 0) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + i * PI / n, R0 = i % 2 ? r0 * q : r0; g.lineTo(x + Math.cos(a) * R0, y + Math.sin(a) * R0); } g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = K; g.lineWidth = 3; g.stroke(); };
    ln([[839, 538], [883, 671], [928, 814]], 6, '#8a7a34'); star(796, 483, 36, 8, '#b6b23a', .42); for (let i = 0; i < 6; i++) { g.save(); g.translate(838, 531); g.rotate(i * 1.047 + .25); sp([[4, 0], [26, -9], [56, 0], [26, 9]], i === 1 ? '#c04030' : '#b7b545', K, 3); g.restore(); } g.beginPath(); g.arc(838, 531, 9, 0, 7); g.fillStyle = '#e6d23a'; g.fill();
    const feather = (pts, a, b) => { sp(pts, '#6c7335', K, 3); for (const o of [-6, 0, 6]) ln([[a[0] + o, a[1]], [(a[0] + b[0]) / 2 + o, (a[1] + b[1]) / 2 + o], b], 2, '#2d3315'); }; feather([[990, 347], [986, 420], [946, 460], [903, 474], [946, 429], [957, 391]], [980, 360], [905, 473]); feather([[1001, 149], [997, 206], [976, 250], [951, 275], [966, 215]], [998, 160], [952, 274]); feather([[930, 571], [946, 608], [926, 661], [895, 689], [892, 642], [913, 603]], [935, 580], [898, 685]);
    // башмачки-самолётики и жёлтые звёзды слева
    for (const [x, y, k, a] of [[88, 268, .6, -.25], [186, 402, 1, -.5], [262, 432, 1.25, -.95]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); sp([[-8, -16], [44, -20], [50, 12], [-8, 18]], '#3b8f86', K, 3); for (let i = 0; i < 3; i++) ln([[-6, -10 + i * 6], [44, -14 + i * 6]], 2); sp([[-56, 14], [-30, -10], [-6, -17], [-6, 19], [-34, 24]], '#14100f', K, 2); g.restore(); }
    for (const [x, y, k, n] of [[58, 392, 1, 3], [250, 376, .5, 1], [298, 505, 1, 2]]) for (let i = 0; i < n; i++) star(x + (i - 1) * 20 * k, y - (i - 1) * 24 * k, 27 * k, 5, '#e2cf25', .45, i + .4); ln([[20, 440], [24, 462], [8, 480]], 4); ln([[300, 528], [312, 552], [306, 572]], 4); ln([[212, 432], [240, 444], [268, 446]], 5, '#e2cf25');
    // мазки: короткие штрихи цвета холста, по направлению формы, чуть светлее и темнее
    const D = g.getImageData(0, 0, 1000, 1000).data; g.lineCap = 'round'; for (let i = 0; i < 17000; i++) { const x = R(1000), y = R(1000), q = (Math.floor(y) * 1000 + Math.floor(x)) * 4, k = R(-.11, .12), c = [0, 1, 2].map(j => Math.max(0, Math.min(255, D[q + j] * (1 + k) + k * 40))), a = Math.sin(x / 170) + Math.cos(y / 140) * 1.3, l = R(5, 17), same = [.5, 1, 1.35, -.3].every(t => { const e = (Math.floor(Math.max(0, Math.min(999, y + Math.sin(a) * l * t))) * 1000 + Math.floor(Math.max(0, Math.min(999, x + Math.cos(a) * l * t)))) * 4; return Math.abs(D[e] - D[q]) + Math.abs(D[e + 1] - D[q + 1]) + Math.abs(D[e + 2] - D[q + 2]) < 40; }); if (!same) continue; // через контур мазок не идёт
      g.strokeStyle = `rgba(${c.map(Math.round)},.34)`; g.lineWidth = R(2, 7); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.035)'; for (let i = 0; i < 1000; i += 4) { g.fillRect(i, 0, 1, 1000); g.fillRect(0, i, 1000, 1); }
  },
  // «Звёздная ночь» по памяти: вихри штрихами
  starry(g) {
    g.fillStyle = '#1d3566'; g.fillRect(0, 0, 512, 512); g.lineCap = 'round';
    const sw = [[230, 170, 80], [330, 220, 55], [440, 80, 50], [70, 80, 28], [140, 60, 20], [60, 190, 24], [360, 70, 20], [180, 270, 18]];
    for (let i = 0; i < 5200; i++) { const x = R(512), y = R(380); let a = Math.sin(y / 60 + x / 120) * .5, l = 34 + R(22), d0 = 1e9;
      for (const [cx, cy, r] of sw) { const d = Math.hypot(x - cx, y - cy) / r; if (d < 2 && d < d0) { d0 = d; a = Math.atan2(y - cy, x - cx) + HP + .25; l = 72 - d * 20; } }
      g.strokeStyle = d0 < .45 ? `hsl(${46 + R(10)} 80% ${l}%)` : `hsl(${205 + R(22)} ${45 + R(20)}% ${l}%)`; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13); g.stroke(); }
    blob(g, [[0, 400], [120, 380], [260, 370], [400, 310], [512, 300], [512, 512], [0, 512]], '#22406f');
    for (let i = 0; i < 26; i++) { const x = 150 + R(350), y = 420 + R(70); g.fillStyle = pick(['#1a2f50', '#30557e', '#24405f']); g.fillRect(x, y, 26, 20); g.fillStyle = '#e8c650'; if (R() < .5) g.fillRect(x + 8, y + 7, 6, 6); }
    g.fillStyle = '#142440'; g.beginPath(); g.moveTo(296, 330); g.lineTo(306, 450); g.lineTo(286, 450); g.fill();
    for (let i = 0; i < 70; i++) { g.strokeStyle = pick(['#152218', '#22301c', '#0f1a18']); g.lineWidth = 7; const x = 95 + R(-34, 34); g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + R(-26, 26), 330, 100 + R(-8, 8), 110 + R(170)); g.stroke(); }
  },
  // коврик: лоскутная «португальская плитка» 9x6, десять разных узоров (IMG_6549, IMG_6052)
  rug(g, w, h) { const N = '#625e84', L = '#8f8fbd', RD = '#b04658', O = '#b48a4c', G = '#878c79', D = '#453f50', BG = '#cbc8cb'; g.fillStyle = BG; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    const pet = (n, r0, r1, a, c, o = 0, x = 0, y = 0) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const t = o + i * PI * 2 / n, r = (r0 + r1) / 2; g.beginPath(); g.ellipse(x + Math.cos(t) * r, y + Math.sin(t) * r, (r1 - r0) / 2, a, t, 0, 7); g.fill(); } };
    const arc = (x, y, r, a, b, l, c) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); }, dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }, ln = (p, l, c) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); };
    const four = f => { for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * HP); f(); g.restore(); } }, curl = (x, y, r, s, l, c) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (let i = 0; i <= 14; i++) { const t = i / 14 * 7.5, q = r * (1 - i / 17); g.lineTo(x + Math.cos(t * s) * q, y + Math.sin(t * s) * q); } g.stroke(); };
    const fill = () => { four(() => { curl(40, 14, 7, 1, 1.6, G); curl(40, -14, 7, -1, 1.6, N); pet(3, 0, 13, 2.6, G, PI * 1.25 - .6, 50, 50); pet(3, 0, 9, 2, N, PI - .6, 50, 0); dot(27, 40, 1.8, O); dot(40, 27, 1.8, RD); }); };
    const oct = () => { for (const [r, l] of [[40, 1.4], [30, 1.4]]) ln(Array.from({ length: 9 }, (_, i) => [Math.cos((i + .5) * PI / 4) * r * 1.12, Math.sin((i + .5) * PI / 4) * r * 1.12]), l, N); for (let i = 0; i < 40; i++) { const t = i * PI / 20; g.save(); g.rotate(t); g.translate(37, 0); g.rotate(.7); g.fillStyle = D; g.fillRect(-3.4, -.9, 6.8, 1.9); g.restore(); } four(() => { g.save(); g.rotate(PI / 4); pet(3, 0, 11, 2.4, N, PI - .7 + .0, 62, 0); g.restore(); }); };
    const wavy = c => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 80; i++) { const t = i * PI / 40, r = 41 + 5 * Math.cos(t * 4) + 3 * Math.sin(t * 16); g.lineTo(Math.cos(t) * r, Math.sin(t) * r); } g.stroke(); };
    const T = [
      () => oct(), () => { oct(); pet(4, 5, 24, 4, D, PI / 4); pet(4, 5, 15, 1.8, N); dot(0, 0, 2.5, D); },
      () => { wavy(N); pet(8, 9, 22, 5, N); pet(8, 12, 19, 2.6, BG); ln([[0, -8], [8, 0], [0, 8], [-8, 0], [0, -8]], 2, D); dot(0, 0, 3, O); four(() => curl(42, 42, 8, 1, 2, N)); },
      () => { const z = [[0, -46], [12, -34], [32, -34], [32, -12], [46, 0], [32, 12], [32, 34], [12, 34], [0, 46], [-12, 34], [-32, 34], [-32, 12], [-46, 0], [-32, -12], [-32, -34], [-12, -34], [0, -46]]; ln(z, 6, G); ln(z, 1.6, O); pet(14, 5, 29, 3.3, L); pet(14, 12, 27, 1.2, N, .22); pet(7, 2, 10, 2.4, RD); four(() => pet(3, 0, 12, 3, N, PI + .4, 48, 48)); },
      () => { pet(7, 2, 19, 6, RD); pet(7, 4, 13, 2.4, '#cf7f86', .4); dot(0, 0, 3.4, O); for (let i = 0; i < 7; i++) { const t = i * .9; pet(3, 0, 13, 3.6, i % 2 ? N : G, t - .6, Math.cos(t) * 33, Math.sin(t) * 33); } ln([[-46, 40], [-20, 30], [10, 40], [44, 30]], 2, O); },
      () => { four(() => { curl(25, 25, 14, 1, 2.6, O); pet(2, 0, 11, 2.8, G, .3, 40, 8); }); pet(5, 2, 13, 4.4, RD, -HP); pet(3, 0, 12, 3.4, O, 1.1, 0, 22); dot(0, 0, 2.6, D); },
      () => { for (const q of [-1, 1]) { g.save(); g.scale(q, 1); for (let i = 0; i < 5; i++) { const t = -1.25 + i * .5; g.fillStyle = i % 2 ? N : L; g.beginPath(); g.moveTo(2, 40); g.quadraticCurveTo(10 + Math.cos(t) * 20, 26 + Math.sin(t) * 14, 4 + Math.cos(t) * 46, 10 + Math.sin(t) * 44); g.quadraticCurveTo(4 + Math.cos(t) * 20, 34 + Math.sin(t) * 20, 2, 40); g.fill(); g.strokeStyle = N; g.lineWidth = 1; g.stroke(); } curl(34, 34, 9, 1, 2.2, N); g.restore(); } g.strokeStyle = N; g.beginPath(); g.moveTo(0, 28); g.bezierCurveTo(-34, 0, -16, -32, 0, -16); g.bezierCurveTo(16, -32, 34, 0, 0, 28); g.fillStyle = '#b9b5c6'; g.fill(); g.lineWidth = 2; g.stroke(); g.save(); g.clip(); for (let i = -6; i < 7; i++) { ln([[i * 6 - 24, -30], [i * 6 + 24, 30]], 1, N); ln([[i * 6 + 24, -30], [i * 6 - 24, 30]], 1, N); } g.restore(); pet(3, 0, 13, 3, O, -2.2, 0, -30); },
      () => { g.fillStyle = '#c0a873'; g.beginPath(); g.ellipse(0, -10, 27, 20, 0, 0, 7); g.fill(); arc(0, -10, 20, 0, 7, 1.6, O); arc(0, -10, 11, 0, 7, 1.6, G); pet(5, 2, 20, 4.6, N, .3, 0, 18); pet(5, 3, 12, 2, L, .9, 0, 18); for (const q of [-1, 1]) { curl(q * 36, 24, 10, q, 2.2, G); pet(3, 0, 12, 3, G, q > 0 ? 0 : PI, q * 28, -34); } },
      () => { pet(8, 4, 34, 5, G, .39); pet(8, 8, 28, 2, D, .39); pet(8, 3, 16, 3, O); dot(0, 0, 4, RD); four(() => pet(3, 0, 13, 3.4, N, PI + .1, 47, 47)); },
      () => { for (const [r, l, c] of [[42, 5, N], [34, 1.8, D], [27, 4, G]]) arc(0, 20, r, PI, PI * 2, l, c); pet(5, 2, 20, 5, '#7d3a4c', PI + .3, 0, 20); dot(0, 14, 5, O); pet(5, 2, 13, 3, L, .5, -30, 36); pet(5, 2, 13, 3, RD, .5, 30, 36); for (const x of [-38, 38]) pet(3, 0, 13, 3, N, HP, x, -46); }];
    const a = w / 9, b = h / 6; for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { const k = (i * 3 + j * 4 + (i * j) % 2) % 10; g.save(); g.beginPath(); g.rect(i * a, j * b, a, b); g.clip(); g.translate((i + .5) * a, (j + .5) * b); g.scale(a / 100, b / 100); if (k !== 7 && k !== 9) g.rotate(HP * ((i + j) % 4)); else g.rotate(-HP); g.fillStyle = `rgba(${pick(['255,252,246', '150,146,170', '190,180,160'])},.16)`; g.fillRect(-50, -50, 100, 100); if (k > 2) fill(); T[k](); g.restore(); }
    g.strokeStyle = 'rgba(110,104,120,.35)'; g.lineWidth = 1; for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(i * a, 0); g.lineTo(i * a, h); g.stroke(); } for (let j = 1; j < 6; j++) { g.beginPath(); g.moveTo(0, j * b); g.lineTo(w, j * b); g.stroke(); } g.strokeStyle = '#6a6472'; g.lineWidth = 7; g.strokeRect(0, 0, w, h); },
  // эмаль холодильника: верхняя дверца 500x1000 на .58x1.065 м, разводы и подтёки умеренно
  fridge(g, w, h, low) { g.fillStyle = '#e9ebe9'; g.fillRect(0, 0, w, h); const smear = (x, y, a, b, r, c, n = 5) => { g.save(); g.translate(x, y); g.rotate(r); for (let i = 0; i < n; i++) { const G = g.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, `rgba(${c},.034)`); G.addColorStop(.6, `rgba(${c},.02)`); G.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(R(-a, a) * .4, R(-b, b) * .4); g.scale(a * R(.5, 1), b * R(.5, 1)); g.fillStyle = G; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); } g.restore(); };
    const drip = (x, y, L, c, a = .3) => { let q = x; for (let t = 0; t < L; t += 3) { q += R(-.35, .35); g.fillStyle = `rgba(${c},${a * (.35 + .65 * t / L)})`; g.fillRect(q - .9, y + t, 1.9, 3.2); } g.fillStyle = `rgba(${c},${a * 1.3})`; g.beginPath(); g.ellipse(q, y + L, 2.4, 4, 0, 0, 7); g.fill(); g.strokeStyle = `rgba(${c},${a * .7})`; g.lineWidth = .8; g.stroke(); };
    const tea = '136,98,48', dirt = '92,84,72', print = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); g.ellipse(0, 0, 7.5, 10.5, 0, 0, 7); g.clip(); g.fillStyle = 'rgba(92,84,72,.05)'; g.fillRect(-9, -12, 18, 24); g.strokeStyle = 'rgba(80,72,62,.15)'; g.lineWidth = .8; for (let i = 1; i < 9; i++) { g.beginPath(); g.ellipse(1, 3, i * 1.5, i * 1.9, .2, 0, 7); g.stroke(); } g.restore(); };
    // желтизна у уплотнителя
    for (const [x0, y0, x1, y1] of [[0, 0, 26, 0], [w, 0, w - 26, 0], [0, 0, 0, 20], [0, h, 0, h - 34]]) { const G = g.createLinearGradient(x0, y0, x1, y1); G.addColorStop(0, 'rgba(188,158,82,.42)'); G.addColorStop(.3, 'rgba(196,172,110,.18)'); G.addColorStop(1, 'rgba(196,172,110,0)'); g.fillStyle = G; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < (low ? 16 : 22); i++) smear(R(w), R(h), R(50, 130), R(24, 60), R(-.6, .6), pick([dirt, tea, '120,124,126'])); for (let i = 0; i < 26; i++) { const x = R(w), y = R(low ? 0 : h * .6, h), r = R(20, 60), t = R(6); g.strokeStyle = `rgba(110,108,100,${R(.04, .10)})`; g.lineWidth = R(3, 9); g.beginPath(); g.arc(x, y, r, t, t + R(.6, 1.6)); g.stroke(); }
    if (low) { for (const [x, y, L] of [[62, 0, 150], [118, 0, 60], [w - 90, 0, 210], [w - 130, 0, 90], [250, 30, 70]]) drip(x, y, L, tea, .34); for (let i = 0; i < 40; i++) { const x = R(w), y = h - R(70) * R(); g.strokeStyle = `rgba(60,56,52,${R(.08, .28)})`; g.lineWidth = R(.8, 2.4); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-22, 22), y + R(-6, 6)); g.stroke(); } smear(w / 2, h, w * .6, 40, 0, dirt, 7); }
    else { for (const [x, y, L] of [[70, 700, 190], [96, 730, 80], [330, 690, 230], [345, 720, 110], [452, 640, 150], [210, 760, 120], [484, 20, 260], [14, 40, 180]]) drip(x, y, L, tea, .30); for (let i = 0; i < 9; i++) smear(R(20, w - 20), h - R(20, 110), R(34, 70), R(24, 44), R(-.7, .7), dirt, 6); for (let i = 0; i < 15; i++) print(i < 9 ? R(18, 120) : R(300, w - 20), h - R(16, 130), R(-.8, .8)); for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(${tea},${R(.2, .5)})`; g.beginPath(); g.arc(R(260, 430), R(690, 850), R(.7, 2.4), 0, 7); g.fill(); }
      g.shadowColor = 'rgba(24,22,30,.45)'; g.shadowBlur = 6; g.shadowOffsetX = 1; g.shadowOffsetY = 3; const k = .0005 * w / .568, ky = .0005 * h / 1.053; g.translate(-.006 / .568 * w, -.005 / 1.053 * h); g.fillStyle = '#d8d5cd'; for (const s of SHEETS) { g.save(); g.scale(k, ky); g.translate(s[1], s[2]); g.rotate(s[5]); g.fillRect(3, 3, s[3] - 6, s[4] - 6); g.restore(); } for (const m of MAGS) { g.beginPath(); g.arc(m[0] * k, m[1] * V86 * ky, m[2] * k * .85, 0, 7); g.fill(); } } },
  clock(g, w) { const c = w / 2; g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, w); g.fillStyle = '#b9bcb8'; g.font = '26px Helvetica,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i * PI / 6; g.fillText(i, c + Math.sin(a) * 92, c - Math.cos(a) * 92); } },
  seize(g, w, h) { g.fillStyle = '#c3bdb0'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2f0ea'; g.fillRect(20, 24, 56, 34); g.fillStyle = '#d8b43a'; g.fillRect(58, 30, 14, 12); g.fillStyle = '#343230'; g.textAlign = 'center'; g.save(); g.translate(w / 2, h * .42); g.rotate(-.13);
    g.font = '52px "Marker Felt","Segoe Print",cursive'; g.fillText('SEIZE', 4, 0); g.font = '40px "Marker Felt","Segoe Print",cursive'; g.fillText('the', 14, 46); g.font = '54px "Marker Felt","Segoe Print",cursive'; g.fillText('DAY', -4, 100); g.font = '34px Arial'; g.fillText('♡', 78, 78); g.restore(); },
  mug(g, w, h) { g.fillStyle = '#f7f5f0'; g.fillRect(0, 0, w, h); for (const x of [w * .25, w * .75]) { g.textAlign = 'center'; g.fillStyle = '#17161a'; g.font = 'bold 46px "American Typewriter","Courier New",serif'; g.fillText('I', x - 30, 56); g.fillText('GIRLS', x, 106); g.fillStyle = '#c8202c'; g.font = '54px Arial'; g.fillText('♥', x + 14, 58); } },
  requiem(g, w, h) { const G = g.createLinearGradient(0, 0, w, h); G.addColorStop(0, '#3b434b'); G.addColorStop(1, '#262c33'); g.fillStyle = G; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = '#c9ccc9'; g.font = `${w * .085}px Georgia,serif`; g.fillText('М О Ц А Р Т', w / 2, h * .24); g.fillStyle = '#e4e4de'; g.font = `${w * .185}px "Times New Roman",Georgia,serif`; g.fillText('REQUIEM', w / 2, h * .56, w * .92); g.fillStyle = '#8b9196'; for (const [y, k] of [[.74, .5], [.79, .38], [.84, .44]]) g.fillRect(w * (.5 - k / 2), h * y, w * k, 2); g.strokeStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.arc(w / 2, h / 2, w * .44, 0, 7); g.stroke(); },
  chess(g, w) { const s = w / 9; g.fillStyle = '#6b3216'; g.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#5d2c14' : '#dcae6c'; g.fillRect(s / 2 + i * s, s / 2 + j * s, s, s); } },
  snapA(g, w, h) { g.fillStyle = '#dfe6e4'; g.fillRect(0, 0, w, h); [['#c4574a', 14, 30], ['#5f9fc0', 48, 44], ['#d8b06a', 78, 32]].forEach(([c, x, a]) => { g.fillStyle = c; g.fillRect(x, 62 - a, 22, a); g.beginPath(); g.moveTo(x - 2, 62 - a); g.lineTo(x + 11, 46 - a); g.lineTo(x + 24, 62 - a); g.fill(); }); g.fillStyle = '#54606a'; g.fillRect(12, 66, 98, 4); },
  snapB(g, w, h) { const G = g.createLinearGradient(0, 0, 0, h); G.addColorStop(0, '#d58aa0'); G.addColorStop(1, '#4b2d45'); g.fillStyle = G; g.fillRect(0, 0, w, h); g.fillStyle = '#f3d9a0'; g.beginPath(); g.arc(w * .65, h * .45, 11, 0, 7); g.fill(); g.fillStyle = '#2d2036'; g.fillRect(0, h * .72, w, h); },
  oven(g, w, h) { g.fillStyle = '#d5d7d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#17181b'; g.beginPath(); g.roundRect(9, 66, w - 18, 134, 6); g.fill(); { const G = g.createLinearGradient(0, 70, w, 200); G.addColorStop(0, '#2c2f35'); G.addColorStop(.35, '#191b1f'); G.addColorStop(1, '#121316'); g.fillStyle = G; g.fillRect(22, 78, w - 44, 104); } g.fillStyle = '#101114'; g.beginPath(); g.ellipse(w / 2, 28, 30, 18, 0, 0, 7); g.fill(); g.fillStyle = '#ff3b1e'; g.font = 'bold 15px monospace'; g.textAlign = 'center'; g.fillText('17:00', w / 2, 33); g.fillStyle = '#8e9294'; for (const x of [58, 86, w - 86, w - 58]) { g.beginPath(); g.arc(x, 28, 8, 0, 7); g.fill(); } g.fillStyle = '#e8e8e8'; g.font = '10px Arial'; g.fillText('GEFEST', w / 2, 192); },
  snapC(g, w, h) { g.fillStyle = '#eceae4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a2a2c'; g.lineWidth = 2; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.strokeRect(5 + i * 37, 6 + j * 52, 32, 46); g.beginPath(); g.arc(21 + i * 37, 27 + j * 52, 10 + 2 * i, j, 5 + j); g.stroke(); } },
  white(g, w, h) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); },
};

// ---------- узоры формулами: запекаются один раз (цвет sRGB, uv 0..1, v вверх) ----------
const GL_WOOD = `
float woodRing(vec2 q){ return .5+.5*sin(6.2832*(q.x*5.+1.6*fbm(vec2(q.x*7.,q.y*1.3)+3.,vec2(700.),4))); }
vec3 veneer(vec2 q){ float n=noise(vec2(q.x*150.,q.y*5.),vec2(3000.)), g=noise(vec2(q.x*420.,q.y*14.),vec2(9000.));
  return mix(vec3(.50,.32,.165),vec3(.70,.49,.275),.55*woodRing(q)+.45*n)*(.90+.14*g); }`;
const GL_CELLS = {
  // ворс коврика поверх рисунка с холста
  rug: `vec3 rugP(vec3 c,vec2 q){ vec2 t=q*vec2(420.,260.); float k=mod(floor(t.x)+floor(t.y),2.); c=mix(c,vec3(dot(c,vec3(.3,.55,.15)))*vec3(1.03,1.,.95),.38); return c*(.86+.08*k+.10*hash21(floor(t)))+.012; }`,
  // клетка: полосы основы и утка, переплетённые саржей
  tartan: `vec3 tS(float x){ x=fract(x*4.); vec3 c=vec3(.90,.87,.80); if(x<.45)c=vec3(.68,.15,.17); if(abs(x-.23)<.02)c=vec3(.93,.91,.85); if(abs(x-.525)<.04)c=vec3(.12,.18,.34); if(x>.61&&x<.78)c=vec3(.13,.25,.18); if(abs(x-.865)<.02)c=vec3(.88,.70,.20); return c; }
    vec3 twill(vec3 a,vec3 b,vec2 uv,float n){ vec2 t=floor(uv*n); return mix(a,b,step(2.,mod(t.x+t.y,4.)))*(.92+.12*hash21(t)); }
    vec3 tartanP(vec2 uv){ return twill(tS(uv.x),tS(uv.y),uv,256.); }`,
  // ковровая ткань складного кресла (IMG_9274)
  kilim: `vec3 kilimP(vec2 uv){ vec2 g=uv*vec2(9.,14.), i=floor(g), f=fract(g); f.x=abs(f.x-.5)*2.; vec3 N=vec3(.09,.10,.14), c=N; float k=mod(i.y,3.); if(k<1.) c=f.y<1.-f.x?vec3(.66,.62,.55):vec3(.34,.12,.12); else if(k<2.){ float d=f.x+abs(f.y-.5)*2.; c=d<.35?vec3(.58,.44,.24):d<.8?vec3(.15,.21,.36):N; } else c=mod(floor(uv.x*36.),4.)<1.?vec3(.45,.17,.15):N;
    c=mix(N,c,smoothstep(.03,.06,min(f.y,1.-f.y))); return c*(.86+.18*hash21(floor(uv*vec2(200.)))); }`,
  // кремовый плед с чёрной «ёлочкой» (IMG_4208, IMG_9435)
  throwC: `vec3 throwCP(vec2 uv){ vec2 t=floor(uv*180.); vec3 c=vec3(.88,.84,.76)*(.90+.10*mod(t.x+t.y,2.))*(.94+.10*hash21(t)); float u=min(uv.x,1.-uv.x), z=abs(fract(uv.x*42.)-.5);
    float band=step(.055,u)*step(u,.225), h=step(.46,fract(uv.y*46.+z*2.)); c=mix(c,vec3(.13,.12,.13),band*h*.9); c=mix(c,vec3(.15,.14,.15),step(abs(u-.035),.004)*step(.35,fract(uv.y*60.))+step(abs(u-.247),.004)*step(.35,fract(uv.y*60.))); return c; }`,
  // белая глянцевая плитка фартука: едва заметные прожилки и пара вставок с розеткой (IMG_3410, цвет со слов Дениса)
  marble: `vec3 marbleP(vec2 uv){ vec2 g=uv*vec2(10.,2.), i=floor(g), f=fract(g); vec2 q=f*vec2(1.,1.35)+hash22(i)*40.; float n=fbm(q*3.+2.*fbm(q*3.,vec2(900.),3),vec2(900.),4);
    vec3 c=vec3(.955,.940,.910)*(.965+.045*n)*(.985+.025*hash21(i)); if(hash21(i+5.)<.12){ vec2 m=(f-.5)*vec2(.183,.27); float r=length(m), a=atan(m.y,m.x), b=max(abs(m.x),abs(m.y)); c*=1.-.07*smoothstep(.0025,.001,abs(b-.045))-.07*smoothstep(.002,-.002,r-.026-.009*cos(a*8.))*smoothstep(-.002,.002,r-.012); }
    vec2 e=min(f,1.-f)*vec2(.183,.27); float gr=smoothstep(.0010,.0026,min(e.x,e.y)); return mix(vec3(.82,.805,.77),c,gr); }`,
  // филёнка стенки: шпон и фрезерованный контур с вогнутыми верхними углами
  drawer: `vec3 drawerP(vec2 uv,vec2 sz){ vec3 c=veneer((uv*sz).yx*vec2(1.,.8)+8.); vec2 e=min(uv,1.-uv)*sz; return c*(.45+.55*smoothstep(.001,.004,min(e.x,e.y))); }`,
  // резная арка нижней дверцы: плечики с завитком и пологий свод
  arch: `vec3 archP(vec2 uv,vec2 sz){ vec2 m=(uv-.5)*sz, b=sz*.5-vec2(.045,.05); vec3 c=veneer(uv*sz+3.); float x=abs(m.x)/b.x, top=b.y-.085+.085*sqrt(max(0.,1.-x*x/.36))*step(x,.6)-.012*step(.6,x)+.012*smoothstep(.60,.68,x)*smoothstep(.84,.74,x);
    float d=max(max(abs(m.x)-b.x,-m.y-b.y),(m.y-top)*.72), cu=abs(length(vec2(abs(m.x)-b.x*.72,m.y-b.y+.055))-.017); d=abs(d)<cu?d:mix(cu,d,.0); vec3 L=vec3(.86,.62,.34), D=vec3(.22,.10,.035);
    c=mix(c,D,.62*smoothstep(.0055,.0015,abs(d))); c=mix(c,L,.45*smoothstep(.003,.001,abs(d-.006))); c=mix(c,D,.35*smoothstep(.003,.001,abs(d+.016))); vec2 e=sz*.5-abs(m); return c*(.45+.55*smoothstep(.001,.004,min(e.x,e.y))); }`,
  door: `vec3 doorP(vec2 uv,vec2 sz,float arch,float s){ vec2 m=(uv-.5)*sz, b=sz*.5-min(sz.x,sz.y)*.13; vec3 c=veneer(uv*sz+s); vec2 q=abs(m)-b; float d=length(max(q,0.))+min(max(q.x,q.y),0.);
    if(arch>.5&&m.y>0.) d=max(d,min(sz.x,sz.y)*.15-length(vec2(abs(m.x),m.y)-b));
    #define LN(o,w,k,a) c=mix(c,k,a*smoothstep(w,w*.4,abs(d+o)))
    vec3 L=vec3(.88,.66,.38), D=vec3(.20,.09,.03); LN(0.,.0035,L,.75); LN(.006,.004,D,.65); LN(.020,.003,L,.45); LN(.027,.0045,D,.7);
    c*=1.+.07*smoothstep(-.03,-.05,d); vec2 e=sz*.5-abs(m); c*=.45+.55*smoothstep(.001,.004,min(e.x,e.y)); return c; }`,
};
const GL_TWEED = `vec3 pattern(vec2 uv){ vec2 n=vec2(28.), p=uv*n, i=floor(p), f=fract(p); float k=mod(i.x+i.y,2.), h=hash21(i+3.,n); vec3 c=mix(vec3(.76,.63,.40),vec3(.90,.78,.53),.55*k+.45*hash21(i+11.,n));
  c=h<.06?vec3(.62,.49,.29):h<.20?vec3(.96,.87,.66):c; vec2 e=k>.5?f.yx:f; return c*(.70+.34*sin(3.1416*e.x))*(.93+.10*sin(e.y*12.566)); }`;
// полотно: нити основы и утка разной толщины, редкие узелки
const GL_LINEN = `vec3 pattern(vec2 uv){ vec2 n=vec2(64.), p=uv*n; p+=.35*vec2(noise(uv*vec2(8.,24.),vec2(8.,24.)),noise(uv*vec2(24.,8.),vec2(24.,8.))); vec2 i=floor(p), f=fract(p); float k=mod(i.x+i.y,2.), a=hash21(vec2(k>.5?i.x:i.y+50.,3.)); vec2 e=k>.5?f:f.yx;
  float t=sin(3.1416*e.x)*(.75+.25*sin(3.1416*e.y)); return vec3((.66+.36*t)*(.955+.05*a)+.05*step(.985,hash21(i))); }`;
const GL_GRAIN = `vec3 pattern(vec2 uv){ float w=fbm(vec2(uv.x*12.,uv.y*2.),vec2(12.,2.),5), r=.5+.5*sin(6.2832*(uv.x*5.+w*2.)), n=noise(vec2(uv.x*90.,uv.y*4.),vec2(90.,4.)), g=noise(vec2(uv.x*240.,uv.y*9.),vec2(240.,9.)); return mix(vec3(.68,.61,.55),vec3(.94,.91,.87),.45*r+.4*n+.15*g); }`;
// стёганое покрывало: веточки с листьями видны рельефом, цвет почти ровный (IMG_6050, IMG_4091)
const GL_QUILT = `float lf(vec2 p,vec2 o,float a,float L,float w){ p-=o; float c=cos(a),s=sin(a); p=vec2(c*p.x+s*p.y,c*p.y-s*p.x); float t=clamp(p.x/L,0.,1.); return abs(max(abs(p.y)-w*sin(3.1416*pow(t,.75)),max(-p.x,p.x-L))); }
  float sprig(vec2 p,float k){ p=fract(p+.5)-.5; float c=cos(k),s=sin(k); p=vec2(c*p.x+s*p.y,c*p.y-s*p.x); float y=.10*sin(p.x*7.), d=abs(p.x)<.40?abs(p.y-y):1.;
    for(int i=0;i<6;i++){ float x=-.34+float(i)*.125, m=i%2==0?1.:-1.; d=min(d,lf(p,vec2(x,.10*sin(x*7.)),m*(.95-.08*float(i)),.23,.052)); } return min(d,lf(p,vec2(.38,.05),.25,.13,.04)); }
  float quilt(vec2 uv){ vec2 w=uv+.012*vec2(sin(uv.y*18.85),sin(uv.x*12.566)); float d=min(sprig(w*2.,.5),sprig(w*2.+.5,-1.1));
    float n=fbm(vec2(uv.x*26.,uv.y*9.),vec2(26.,9.),4); return smoothstep(0.,.05,d)*.62+.38*n; }`;
const GL_QUILT_H = GL_QUILT + ' vec3 pattern(vec2 uv){ return vec3(quilt(uv)); }', GL_QUILT_C = GL_QUILT + ' vec3 pattern(vec2 uv){ return vec3(.90+.08*quilt(uv)+.02*noise(uv*90.,vec2(90.))); }';
function atlas(renderer) {
  const W = 2048, cells = {}, list = [['rug', 1000, 560, DRAW.rug], ['starry', 512, 512, DRAW.starry],
    ['tartan', 512, 512], ['kilim', 256, 256], ['throwC', 512, 512],
    ['seize', 220, 270, DRAW.seize], ['marble', 1000, 270], ['clock', 256, 256, DRAW.clock], ['oven', 256, 220, DRAW.oven], ['snapC', 80, 110, DRAW.snapC], ['chess', 256, 256, DRAW.chess],
    ['doorS', 230, 210], ['doorL', 230, 270], ['requiem', 300, 300, DRAW.requiem], ['drawer', 460, 90], ['mug', 320, 130, DRAW.mug], ['snapA', 120, 80, DRAW.snapA], ['snapB', 120, 80, DRAW.snapB], ['white', 32, 32, DRAW.white]];
  const t = canvasTex(W, W, g => { let x = 0, y = 0, rh = 0; g.fillStyle = '#888'; g.fillRect(0, 0, W, W);
    for (const [n, w, h, d] of list) { if (x + w > W) { x = 0; y += rh + 6; rh = 0; } g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); d?.(g, w, h); g.restore();
      const e = n === 'white' ? 12 : 1.5; cells[n] = [(x + e) / W, 1 - (y + h - e) / W, (w - 2 * e) / W, (h - 2 * e) / W]; x += w + 6; rh = Math.max(rh, h); }
    if (y + rh > W) console.warn('[props-common] атлас переполнен', y + rh); });
  // canvas с надписями служит основой, узоры дорисовывает шейдер: получается один общий атлас
  t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  const f = v => v.toFixed(6), at = (n, call) => { const c = cells[n]; return `{ vec2 q=(uv-vec2(${f(c[0])},${f(c[1])}))/vec2(${f(c[2])},${f(c[3])}), k=${f(4 / W)}/vec2(${f(c[2])},${f(c[3])}); if(all(greaterThan(q,-k))&&all(lessThan(q,1.+k))) return ${call}; }`; };
  const map = bakeShader(renderer, `uniform sampler2D src; ${GL_WOOD} ${Object.values(GL_CELLS).join('\n')}
    vec3 pattern(vec2 uv){ ${at('rug', 'rugP(texture2D(src,uv).rgb,q)')} ${at('tartan', 'tartanP(q)')} ${at('kilim', 'kilimP(q)')} ${at('throwC', 'throwCP(q)')} ${at('marble', 'marbleP(q)')}
      ${at('doorS', 'doorP(q,vec2(.45,.405),0.,1.)')} ${at('doorL', 'archP(q,vec2(.45,.485))')} ${at('drawer', 'drawerP(q,vec2(.90,.16))')}
      return texture2D(src,uv).rgb; }`, { w: W, h: W, uniforms: { src: { value: t } } });
  t.dispose(); return { t: map, cells };
}

// ---------- дверца холодильника по видео 23.06.2023 ----------
// Единица листа 0.5 мм. Лист: [имя, x, y, w, h, поворот, px на единицу, отгиб углов в мм: лв, пв, лн, пн]. Порядок снизу вверх.
const SHEETS = [
  ['blank', 734, 78, 296, 200, 0, 1, 0, 2, 2, 4], ['scrawl', 540, 4, 200, 182, .01, 1.4, 0, 0, 3, 2], ['mask', 374, 6, 176, 190, 0, 1.6, 0, 0, 2, 2], ['pear', 6, 18, 198, 196, .02, 2, 1, 0, 9, 4], ['cloth', 200, 4, 186, 176, 0, 2, 2, 0, 0, 2],
  ['colour', 946, 2, 208, 204, .01, 1.4, 2, 3, 1, 3], ['plaque', 718, 3, 180, 100, -.02, 1.6, 0, 1, 2, 1], ['brows', 6, 300, 182, 188, .01, 2, 2, 1, 3, 8], ['man', 196, 180, 180, 174, .02, 2.8, 1, 2, 5, 7], ['polaroid', 366, 262, 106, 166, .02, 2, 1, 1, 6, 3],
  ['leaves', 464, 374, 200, 208, .01, 1.4, 0, 1, 3, 2], ['ovals', 656, 322, 204, 196, .04, 1.4, 11, 0, 4, 2], ['sea', 474, 242, 184, 134, .01, 2, 0, 1, 0, 2], ['lines', 850, 304, 190, 172, .02, 1.4, 1, 2, 8, 4], ['scrap', 412, 436, 54, 96, .03, 2, 1, 2, 2, 3], ['stripe', 604, 512, 156, 186, 0, 1, 0, 1, 2, 3], ['ticket', 446, 580, 150, 80, -.03, 1.4, 1, 3, 3, 9],
  ['bust', 878, 462, 184, 200, 0, 1.4, 1, 2, 7, 3], ['sticker', 184, 386, 131, 102, .03, 3, 0, 0, 0, 1], ['yellow', 1036, 236, 104, 102, -.02, 2, 0, 0, 0, 0], ['meadow', 46, 590, 398, 256, -.015, 1.5, 2, 0, 3, 2], ['bits', 500, 716, 226, 190, .01, 1.4, 0, 0, 3, 2], ['hill', 726, 672, 382, 216, .01, 1.8, 0, 0, 6, 9],
  ['tissue', 60, 916, 420, 230, .01, 1, 5, 1, 3, 2], ['portrait', 474, 908, 326, 322, .02, 1.8, 2, 1, 1, 9], ['fold', 908, 896, 196, 200, -.10, 1.5, 3, 5, 12, 6]];
const V86 = .86; // кадр снят снизу вверх, по вертикали растянут
// магниты: x, y (в кадре, до сжатия), радиус, цвет; вид: g зеркальный, v прозрачный
const MAGS = [[54, 74, 28, '#1f46a8'], [176, 58, 30, '#e8cf1c'], [228, 215, 20, '#2350c4'], [362, 24, 23, '#1f7f45'], [500, 38, 30, '#cc2a2a'], [638, 62, 31, '#8f55a8', 'v'], [872, 140, 23, '#e6da55'], [390, 224, 42, '#ffd26a', 'g'], [404, 318, 36, '#9a52b0', 'v'], [34, 352, 19, '#1c6a40'], [163, 358, 22, '#d02626'], [1012, 356, 23, '#e8cf1c'], [820, 384, 31, '#0f5a44'], [558, 458, 13, '#26262a'], [699, 573, 20, '#2350d8'],
  [905, 566, 31, '#d62a2a'], [444, 646, 21, '#1f3f9c'], [134, 694, 31, '#ecdf22'], [252, 664, 27, '#1f8a4a'], [498, 843, 30, '#ee8a12'], [668, 838, 29, '#e2c226', 'v'], [770, 797, 31, '#ecc81a'], [1096, 774, 34, '#ecc81a'], [446, 932, 27, '#e4e8ea', 'g'], [436, 1055, 28, '#ece021'], [127, 1136, 26, '#ece021'], [486, 1110, 28, '#a3203f'], [976, 1046, 31, '#d02a2a'], [706, 1078, 15, '#f2f2ee'], [130, 1300, 24, '#1f37c8'], [440, 1310, 25, '#d02a2a']];
const PAPER = {}; { // рисунки: карандаш, тушь, цветные мелки
  const pl = (g, pts, w = 1.1, a = .75, c = '70,66,64', j = .6) => { for (let k = 0; k < 2; k++) { g.beginPath(); const p = pts.map(q => [q[0] + R(-j, j), q[1] + R(-j, j)]); g.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); g.lineTo(...p.at(-1)); const soft = c === '70,66,64' || c === '62,58,56'; g.strokeStyle = soft ? `rgba(104,99,96,${a * (k ? .34 : .62)})` : `rgba(${c},${a * (k ? .6 : 1)})`; g.lineWidth = w * (soft ? (k ? 1.9 : 1.15) : 1); g.lineCap = 'round'; g.stroke(); } };
  const hatch = (g, poly, ang, step, a = .4, w = 1, c = '70,66,64') => { g.save(); g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.clip(); const X = poly.map(p => p[0]), Y = poly.map(p => p[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, r = Math.hypot(Math.max(...X) - cx, Math.max(...Y) - cy) + 4, dx = Math.cos(ang), dy = Math.sin(ang);
    for (let t = -r; t < r; t += step * R(.6, 1.4)) { const b = R(-.05, .05); const soft = c === '70,66,64'; g.strokeStyle = `rgba(${soft ? '108,103,100' : c},${a * R(.6, 1.2) * (soft ? .72 : 1)})`; g.lineWidth = w * (soft ? 1.7 : 1); g.beginPath(); g.moveTo(cx - dy * t - dx * r, cy + dx * t - dy * r); g.lineTo(cx - dy * (t + b * r) + dx * r, cy + dx * (t + b * r) + dy * r); g.stroke(); } g.restore(); };
  const el = (x, y, a, b, r = 0, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * PI * 2, u = Math.cos(t) * a, v = Math.sin(t) * b; return [x + u * Math.cos(r) - v * Math.sin(r), y + u * Math.sin(r) + v * Math.cos(r)]; });
  const scrib = (g, x, y, w, a = .4, c = '70,66,64') => { const p = []; for (let i = 0; i < w / 3; i++) p.push([x + i * 3, y + R(-3, 3) * (R() < .15 ? 0 : 1)]); pl(g, p, .8, a, c, .2); }; // «почерк», который нельзя прочесть
  const map = (pts, x0, y0, k) => pts.map(p => [(p[0] - x0) / k, (p[1] - y0) / k]);
  Object.assign(PAPER, {
    blank(g, w, h) { for (let i = 0; i < 5; i++) scrib(g, 30, 60 + i * 24, R(60, 150), .16); },
    scrawl(g) { for (let i = 0; i < 26; i++) { const x = R(20, 150), y = R(20, 160); pl(g, [[x, y], [x + 16, y - R(9)], [x + R(24, 46), y - R(4, 20)]], 1, .24); } hatch(g, [[70, 120], [180, 80], [186, 130], [90, 160]], -.35, 5, .2); },
    mask(g) { for (const q of [-1, 1]) { hatch(g, el(78 + q * 24, 78, 13, 7, q * .2), .2, 1.5, .4); pl(g, [[78 + q * 38, 66], [78 + q * 24, 60], [78 + q * 10, 66]], 1.6, .35); hatch(g, el(78 + q * 34, 112, 9, 14, -q * .4), 1, 2.4, .16); } hatch(g, [[74, 82], [82, 82], [88, 108], [68, 108]], 1.3, 2.4, .22); pl(g, [[50, 118], [64, 132], [78, 135], [92, 132], [108, 116]], 2, .4); pl(g, [[62, 123], [78, 127], [94, 122]], 1, .3); pl(g, [[34, 60], [34, 110], [54, 150], [78, 162], [104, 150], [122, 108], [120, 60]], 1, .25); },
    pear(g, w, h) { const m = p => map(p, -20, 60, 2.05); pl(g, m([[196, 130], [190, 215], [212, 300], [205, 370], [150, 425], [110, 400], [98, 350], [130, 290], [150, 225], [148, 150]]), 1, .6); pl(g, m([[130, 135], [165, 128], [215, 112], [250, 90]]), 1, .6); for (const [x, y] of [[165, 118], [200, 104], [225, 92], [243, 86]]) pl(g, m(el(x, y, 9, 13, .5, 7)), .8, .6);
      pl(g, m(el(258, 366, 20, 40, .2)), 1, .65); pl(g, m([[262, 328], [268, 304], [286, 294], [283, 320], [272, 332]]), 1, .65); pl(g, m([[10, 432], [120, 440], [335, 422]]), 1, .5); for (const [x, y, r] of [[52, 474, .7], [74, 470, .6], [180, 474, .5]]) { pl(g, m(el(x, y, 11, 30, r)), 1, .6); pl(g, m([[x - 4, y + 10], [x + 4, y - 12]]), 1, .5); } hatch(g, m([[214, 482], [226, 450], [246, 474]]), .6, 1.6, .7); pl(g, m([[214, 482], [226, 450], [246, 474], [214, 482]]), 1, .7); },
    cloth(g, w, h) { const D = (p, a, s, t) => { g.fillStyle = `rgba(78,74,72,${t * .8})`; g.save(); g.filter = 'blur(3px)'; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.fill(); g.restore(); hatch(g, p, a, s, t, 1.6); hatch(g, p, a + .5, s * 1.6, t * .7, 1.4); }; hatch(g, [[20, 30], [150, 10], [170, 120], [40, 170]], 1.1, 3, .16); for (const [q, a, t] of [[[[126, 8], [178, 4], [180, 44], [134, 62]], -.4, .34], [[[112, 88], [140, 80], [182, 128], [150, 168]], .9, .22], [[[4, 20], [30, 24], [50, 90], [30, 150]], 1.3, .14]]) D(q, a, 2, t);
      const A = [[24, 26], [44, 18], [74, 26], [84, 60], [76, 100], [82, 176], [40, 176], [58, 120], [56, 84], [36, 62]], Bq = [[84, 70], [108, 20], [126, 8], [130, 40], [112, 66], [140, 60], [172, 32], [178, 58], [140, 84], [112, 92], [122, 120], [148, 168], [128, 158], [104, 116], [98, 92], [78, 150], [72, 120]]; D(A, 1.2, 1.5, .5); D(Bq, -.9, 1.7, .42);
      for (const L of [[[32, 54], [50, 56], [68, 74], [50, 76], [34, 64]], [[80, 92], [96, 58], [120, 26], [106, 72]]]) { g.fillStyle = 'rgba(240,238,232,.85)'; g.beginPath(); L.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.fill(); hatch(g, L, 1, 3, .25); pl(g, [...L, L[0]], 1.2, .8); } for (const q of [A, Bq]) for (let i = 0; i < q.length; i++) pl(g, [q[i], q[(i + 1) % q.length]], 1.2, .4); },
    colour(g, w, h) { const q = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach((v, i) => i ? g.lineTo(...v) : g.moveTo(...v)); g.fill(); }; g.save(); g.beginPath(); g.rect(12, 12, w - 24, h - 26); g.clip(); q('#cfc4cf', [0, 0], [w, 0], [w, h], [0, h]); q('#d79a55', [0, 34], [w, 46], [w, 62], [0, 48]); q('#e9dfd2', [0, 0], [w, 0], [w, 46], [0, 34]); q('#c98672', [70, 66], [120, 40], [150, 70], [140, 130], [90, 120]); q('#e0a37e', [110, 60], [166, 62], [176, 110], [140, 128]); q('#a67f9d', [30, 90], [86, 84], [104, 160], [40, 176]); q('#c7a0b4', [54, 110], [96, 104], [90, 150]); q('#2f3158', [196, 62], [196, 196], [112, 150], [150, 132], [168, 110]);
      for (let i = 0; i < 90; i++) { g.strokeStyle = pick(['rgba(255,240,230,.22)', 'rgba(70,40,80,.18)']); g.lineWidth = 2; const x = R(w), y = R(h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-14, 14), y + R(-9, 9)); g.stroke(); } g.restore(); },
    plaque(g, w, h) { g.fillStyle = '#2b211d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a6a4e'; g.lineWidth = 1.4; for (const y of [12, h - 12]) for (let x = 10; x < w - 8; x += 9) { g.beginPath(); g.arc(x, y, 3.4, 0, 5); g.stroke(); } g.fillStyle = '#cfc8b4'; g.beginPath(); g.roundRect(24, 28, w - 48, 40, 9); g.fill(); g.fillStyle = '#6d5f50'; for (let i = 0; i < 13; i++) g.fillRect(34 + i * 9, 38, 5, 20); g.fillStyle = '#7c5038'; g.fillRect(60, 74, 60, 7); },
    brows(g, w, h) { const m = p => p.map(q => [q[0] * w / 322, (q[1] - 690) * h / 490]); const br = (p, t) => { for (let i = 0; i < 4; i++) pl(g, m(p).map(q => [q[0], q[1] + i * t]), 2, .6); }; br([[56, 790], [80, 764], [112, 768], [132, 802]], 1); br([[176, 798], [196, 780], [240, 768], [290, 790]], .8); pl(g, m([[176, 798], [156, 850], [152, 892], [134, 932], [154, 914]]), 1.8, .75);
      for (const [x, y, r] of [[92, 826, .12], [204, 860, .1]]) { hatch(g, m(el(x, y, 25, 13, r)), .3, 1.2, .8); pl(g, m([[x - 24, y - 20], [x, y - 25], [x + 24, y - 10]]), 1, .6); } for (const [x, y] of [[73, 900], [205, 945]]) { hatch(g, m(el(x, y, 10, 12)), .8, 1.3, .6); pl(g, m(el(x, y, 10, 12)), 1, .5); }
      const M = m([[94, 985], [122, 968], [148, 972], [154, 1012], [138, 1012], [142, 1056], [126, 1034], [92, 1034], [108, 1012]]); hatch(g, M, 1.1, 1.1, .85); hatch(g, M, .3, 1.6, .5); pl(g, m([[52, 750], [34, 850], [30, 930], [48, 1050], [76, 1110], [140, 1122], [160, 1072]]), 1, .4); pl(g, m([[250, 870], [236, 950], [190, 1036]]), 1, .35); pl(g, m([[34, 810], [22, 830], [26, 890], [36, 880]]), 1, .4); },
    man(g) { const m = p => map(p, 328, 424, 2.93), L = (p, w = 1.1, a = .85) => pl(g, m(p), w, a, '62,58,56', .35), H = (p, ...o) => hatch(g, m(p), ...o);
      H([[486, 492], [490, 470], [514, 458], [540, 464], [554, 490], [552, 516], [540, 500], [536, 480], [512, 474], [498, 484], [494, 508]], 1, 1.1, .75); L([[488, 488], [494, 520], [506, 540], [520, 544], [538, 534], [552, 514], [554, 488], [540, 464], [514, 458], [492, 470], [488, 488]]); L([[500, 488], [508, 484], [514, 488]]); L([[522, 487], [530, 483], [538, 487]]); for (const x of [508, 530]) { L(el(x, 494, 4, 2.4, 0, 7)); L([[x - 5, 501], [x, 504], [x + 5, 501]], .7, .5); } L([[518, 490], [513, 508], [517, 513], [524, 510]]); L([[507, 528], [517, 520], [529, 528]], 1.3); L([[504, 512], [508, 520]], .7, .5); L([[552, 498], [560, 502], [556, 518], [549, 516]]);
      H([[524, 552], [546, 536], [572, 528], [574, 560], [548, 586]], -.8, 1.4, .55); L([[524, 552], [548, 586], [574, 560], [572, 530], [552, 518]]); L([[524, 544], [524, 552]]); L([[572, 530], [604, 540], [628, 562], [644, 598], [590, 610], [592, 582], [604, 560]], 1.3); H([[592, 610], [598, 570], [612, 556], [606, 606]], 1.2, 1.5, .45); L([[524, 552], [504, 574], [498, 608], [510, 616]], 1.3); L([[508, 612], [510, 660], [514, 700], [522, 722]], 1.3); L([[604, 612], [614, 652], [604, 728]], 1.4); L([[644, 600], [656, 636], [642, 690], [628, 736]], 1.3); L([[606, 612], [612, 650], [606, 690], [604, 732]]); L([[524, 684], [548, 692], [576, 690]], .8, .45);
      const T = [[512, 720], [606, 727], [600, 786], [562, 790], [554, 852], [603, 868], [596, 926], [520, 916]]; H(T, 1.45, 1, .65); H(T, 1.1, 2, .45); for (let i = 0; i < T.length - 1; i++) L([T[i], T[i + 1]], 1.2); L([[556, 760], [554, 860], [552, 920]], 1.2);
      L([[606, 732], [592, 756], [596, 780], [608, 772], [612, 784], [620, 772], [626, 784], [634, 768], [630, 736]]); const Bg = [[562, 790], [645, 794], [652, 866], [554, 852]]; g.fillStyle = '#f1eee6'; g.beginPath(); m(Bg).forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.fill(); H(Bg, -.45, 1.3, .6); H([[562, 790], [645, 794], [646, 804], [560, 800]], .1, .9, .8); for (let i = 0; i < 4; i++) L([Bg[i], Bg[(i + 1) % 4]], 1.7, .95); L([[582, 791], [590, 778], [626, 780], [632, 793]], 1.6, .95); L([[455, 612], [461, 614]], 1, .6); },
    polaroid(g, w, h) { const G = g.createLinearGradient(0, 8, 0, 124); G.addColorStop(0, '#0d120b'); G.addColorStop(.4, '#33481a'); G.addColorStop(1, '#1b260f'); g.fillStyle = G; g.fillRect(8, 8, w - 16, 118); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${pick(['90,120,40', '20,30,10'])},.25)`; g.lineWidth = 2; const x = R(8, w - 8), y = R(20, 80); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-2, 2), y + 22); g.stroke(); }
      g.save(); g.beginPath(); g.rect(8, 8, w - 16, 118); g.clip(); g.fillStyle = '#0c0b0c'; for (const [x, y, s] of [[26, 74, 1], [58, 70, 1.1], [88, 78, .9]]) { g.beginPath(); g.ellipse(x, y, 8 * s, 10 * s, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + 46 * s, 20 * s, 36 * s, 0, 0, 7); g.fill(); } g.restore(); }, // только силуэты
    leaves(g) { for (const [x, y, r] of [[26, 46, .4], [118, 30, -.3], [140, 52, .9], [168, 46, .2]]) { hatch(g, el(x, y, 10, 20, r), r + 1, 1.8, .38); pl(g, el(x, y, 10, 20, r), 1, .35); } pl(g, [[104, 44], [108, 90], [102, 128], [92, 150]], 1.6, .5); pl(g, [[106, 80], [130, 60], [142, 44]], 1, .4); scrib(g, 20, 172, 50, .3); scrib(g, 110, 186, 60, .25); },
    ovals(g) { pl(g, el(96, 84, 40, 54, .3), 1, .4); pl(g, el(100, 90, 24, 36, .2), 1, .3); for (const [x, y] of [[104, 160], [124, 166], [140, 156]]) pl(g, el(x, y, 13, 8, R(-.6, .6)), 1, .5); hatch(g, [[104, 60], [136, 70], [130, 120], [112, 130]], .8, 3.4, .2); },
    sea(g, w, h) { g.fillStyle = '#c7b98f'; g.fillRect(0, 0, w, h); g.save(); g.beginPath(); g.rect(5, 5, w - 10, h - 10); g.clip(); const G = g.createLinearGradient(0, 0, w, h); G.addColorStop(0, '#3a5682'); G.addColorStop(.5, '#4a5c92'); G.addColorStop(1, '#262e58'); g.fillStyle = G; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const x = R(w), y = R(h), k = Math.exp(-(((x - 100 - y * .18) / 24) ** 2)) * (y > 24 ? 1 : .2); g.strokeStyle = `hsla(${R(214, 240)} ${38 - k * 20}% ${R(24, 40) + k * 38}% / .5)`; g.lineWidth = R(1, 3); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-3, 7), y + R(5, 14)); g.stroke(); } for (let i = 0; i < 60; i++) { g.fillStyle = pick(['#b58f5a', '#8f6f55', '#6f77b0']); g.fillRect(R(12, w - 40), h - R(8, 24), 4, 2.4); } g.restore(); },
    lines(g, w) { for (let i = 0; i < 7; i++) scrib(g, 16, 26 + i * 19, w - R(36, 80), .3, '70,80,120'); },
    scrap(g) { for (let i = 0; i < 3; i++) pl(g, [[12, 16], [26, 10], [38, 22], [34, 34], [22, 28], [30, 44]], 2.4, .85, '24,22,24', .8); hatch(g, el(30, 66, 8, 14), 1, 1.6, .4); },
    stripe(g, w, h) { hatch(g, el(90, 60, 26, 34, .4), .9, 3, .25); pl(g, [[40, 110], [80, 96], [120, 118]], 1, .3); },
    ticket(g, w, h) { g.fillStyle = 'rgba(150,120,90,.30)'; g.fillRect(0, h - 9, w, 9); g.fillStyle = '#c3a78c'; g.beginPath(); g.moveTo(w, h); g.lineTo(w - 30, h); g.lineTo(w, h - 34); g.fill(); scrib(g, 14, 30, 70, .2); },
    bust(g) { pl(g, el(92, 62, 26, 34, .1), 1.1, .4); pl(g, [[66, 50], [80, 24], [112, 28], [120, 56]], 1.4, .45, '150,80,80'); pl(g, [[78, 60], [86, 57]], 1, .5); pl(g, [[98, 58], [107, 60]], 1, .5); pl(g, [[90, 62], [86, 76], [93, 78]], 1, .4); pl(g, [[82, 86], [92, 88], [100, 84]], 1.2, .45); pl(g, [[78, 94], [70, 120], [36, 138], [22, 186]], 1, .4); pl(g, [[108, 92], [116, 118], [150, 136], [164, 190]], 1, .4); hatch(g, [[116, 120], [150, 138], [160, 190], [130, 190]], 1.2, 3.4, .22); },
    sticker(g, w, h) { g.fillStyle = '#0e0e10'; g.fillRect(0, 0, w, h); g.save(); g.beginPath(); g.rect(2, 2, w - 4, h - 4); g.clip(); for (let i = 0; i < 420; i++) { const c = pick([32, 46, 70, 84, 96, 110, 122]), y = R(18, 90); g.fillStyle = `rgba(236,236,232,${R(.2, .75)})`; g.fillRect(c + R(-3, 3) + (y - 50) * .06, y, R(.4, 1.3), R(1, 5)); }
      const W = (a, b, l = .7) => { g.strokeStyle = '#f0f0ec'; g.lineWidth = l; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2.5, ...b); g.stroke(); }; for (const [a, b] of [[[0, 24], [130, 58]], [[0, 30], [130, 64]], [[0, 38], [130, 50]], [[0, 50], [130, 80]], [[0, 56], [130, 86]], [[0, 66], [130, 74]], [[30, 34], [130, 92]], [[0, 74], [70, 88]], [[0, 44], [44, 22]]]) W(a, b); for (const x of [29, 42]) { g.fillStyle = '#f0f0ec'; g.fillRect(x, 20, 1.7, 80); g.fillRect(x + 3, 20, .8, 80); } for (const y of [30, 36, 58]) W([18, y + 4], [56, y - 4], 1.5); W([31, 34], [43, 52], 1); W([43, 34], [31, 52], 1);
      const T = (t, x, y, tw, bg, fg) => { g.font = 'bold 11px "Courier New",monospace'; const k = tw / g.measureText(t).width; g.save(); g.translate(x, y); g.fillStyle = bg; g.fillRect(-2, -9.2, tw + 4, 12); g.scale(k, 1); g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, 0, 0); g.strokeStyle = fg; g.lineWidth = .35; g.strokeText(t, 0, 0); g.restore(); }; T('ПОСМОТРИ НА НЕБО', 24, 14, 102, '#f1f0ea', '#111'); T('DIE ANDERE!', 60, 95, 62, '#0e0e10', '#f1f0ea'); g.restore(); },
    yellow(g, w, h) { g.fillStyle = '#e6e01c'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1814'; blob(g, [[8, 20], [22, 10], [40, 12], [48, 26], [60, 38], [66, 52], [50, 60], [36, 50], [24, 52], [16, 40]], '#1b1814'); g.fillStyle = '#3b3410'; for (const [x, y, a] of [[8, 68, 82], [8, 79, 64], [8, 89, 78]]) for (let i = 0; i < a; i += 7) g.fillRect(x + i, y, 5, 5); },
    meadow(g, w, h) { g.fillStyle = '#c5d2d2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { g.strokeStyle = 'rgba(150,180,190,.25)'; g.lineWidth = 2; const x = R(w), y = R(150); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18, y + R(-3, 3)); g.stroke(); } g.fillStyle = '#a4d468'; g.fillRect(0, 152, w, h); for (let i = 0; i < 1100; i++) { g.strokeStyle = pick(['rgba(122,192,54,.5)', 'rgba(160,218,96,.5)', 'rgba(96,164,50,.4)']); g.lineWidth = 2.4; const x = R(w), y = R(148, h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(4, 14), y - R(4, 16)); g.stroke(); }
      for (const x of [112, 154]) { hatch(g, el(x, 88, 15, 14), .9, 1.8, .55, 1.6, '214,110,110'); for (const d of [-6, 0, 6]) pl(g, [[x + d, 102], [x + d * 1.2, 116]], 1.2, .5, '200,110,110'); } hatch(g, [[22, 6], [52, 0], [56, 36], [30, 44]], 1.4, 2.4, .5, 2, '206,92,66');
      const bush = el(314, 86, 32, 26); hatch(g, bush, .7, 2.4, .6, 1.8, '46,110,96'); hatch(g, bush, 2, 3, .5, 1.6, '46,110,96'); pl(g, [[314, 60], [308, 46], [318, 40], [322, 56]], 1.6, .6, '46,110,96'); hatch(g, [[288, 108], [342, 108], [352, 160], [280, 160]], 1.4, 3, .5, 1.4, '80,96,100'); for (const [x, y, r] of [[246, 146, 17], [240, 136, 26], [262, 158, 12]]) pl(g, el(x, y, r, r * .8), 1.4, .6, '80,84,90'); pl(g, [[262, 150], [300, 162], [340, 152]], 1.4, .5, '80,84,90'); },
    bits(g) { pl(g, el(76, 78, 16, 10, .3), 1, .5); hatch(g, el(76, 78, 6, 5), 1, 1.5, .6); pl(g, el(140, 108, 24, 30, .4), 1, .32); hatch(g, el(150, 104, 14, 20), .8, 2.8, .3); pl(g, [[130, 140], [150, 150], [168, 140]], 1.2, .4); scrib(g, 24, 162, 70, .3); },
    hill(g, w, h) { const c = '84,84,112', L = (p, a = .6) => pl(g, p, 1.1, a, c); // высокий человек, шатёр, сидящая фигура
      L(el(96, 40, 9, 11)); L([[88, 52], [78, 66], [76, 110], [82, 128]]); L([[104, 52], [118, 66], [122, 112], [114, 126]]); L([[84, 70], [86, 128], [82, 196], [74, 204], [90, 204]]); L([[112, 70], [112, 128], [114, 196], [124, 202], [106, 204]]); L([[98, 130], [98, 194]]); L([[66, 60], [68, 160]]); hatch(g, [[86, 124], [112, 124], [114, 192], [98, 192], [96, 140], [94, 192], [84, 192]], 1.5, 3, .35, 1, c);
      L([[140, 142], [150, 90], [186, 42], [222, 26], [262, 44], [296, 84], [312, 130]]); L([[140, 142], [160, 168], [210, 176], [250, 168]]); L([[196, 160], [200, 104], [216, 84], [234, 106], [238, 164]]); for (let i = 0; i < 5; i++) L([[152 + i * 9, 146 - i * 14], [170 + i * 9, 122 - i * 14], [186 + i * 7, 116 - i * 13]], .4); hatch(g, [[144, 140], [160, 100], [196, 110], [194, 164], [160, 166]], .5, 4, .3, 1, c); L([[216, 100], [216, 124]], .7);
      L(el(334, 64, 11, 12)); hatch(g, el(334, 58, 11, 9), .6, 1.7, .6, 1.2, '120,90,170'); L([[326, 76], [316, 108], [320, 146], [306, 176], [322, 180]]); L([[342, 76], [354, 100], [366, 128], [350, 146], [362, 178]]); L([[320, 120], [340, 128], [358, 118]]); hatch(g, [[320, 110], [352, 106], [356, 146], [322, 148]], 1, 3, .4, 1, c); },
    tissue(g, w, h) { for (let i = 0; i < 46; i++) { const y = R(16, h), x = R(w * .7), l = R(60, 170); pl(g, [[x, y], [x + l * .3, y + R(-8, 8)], [x + l * .7, y + R(-8, 8)], [x + l, y + R(-6, 10)]], R(1, 5), R(.05, .13), '96,98,100', 1); } for (let i = 0; i < 14; i++) pl(g, [[R(w), 0], [R(w), h * .5], [R(w), h]], 3, .10, '255,255,255'); },
    portrait(g, w, h) { const c = '52,54,84', L = (p, a = .85, l = 1.4) => pl(g, p, l, a, c, .4); g.save(); g.translate(188, 128); // нарисованный усач с высокой причёской
      const hair = [[-44, 6], [-46, -30], [-30, -62], [6, -70], [38, -58], [46, -28], [42, 6], [36, -20], [14, -34], [-20, -32], [-36, -18]]; g.fillStyle = 'rgba(70,72,104,.55)'; blob(g, hair, 'rgba(70,72,104,.5)'); hatch(g, hair, 1.3, 1.5, .8, 1.2, c); L([...hair, hair[0]]); L([[-40, -4], [-38, 34], [-22, 62], [0, 72], [22, 62], [36, 34], [40, -4]]); for (const q of [-1, 1]) { L([[q * 41, 4], [q * 49, 0], [q * 48, 20], [q * 39, 26]], .7); L([[q * 30, 2], [q * 18, -4], [q * 7, 3]], .9, 3); L([[q * 28, 13], [q * 18, 8], [q * 9, 14], [q * 18, 17], [q * 28, 13]]); g.fillStyle = `rgba(${c},.9)`; g.beginPath(); g.arc(q * 18, 13, 3, 0, 7); g.fill(); L([[q * 2, 44], [q * 11, 41], [q * 19, 47]], .9, 2.8); L([[q * 20, 64], [q * 24, 84], [q * 52, 98], [q * 60, 180]], .7); } L([[-3, 12], [-7, 32], [0, 36], [8, 31]]); L([[-10, 52], [0, 54], [10, 51]]); hatch(g, [[-50, 98], [50, 98], [54, 180], [-54, 180]], 1.2, 5, .35, 1.2, c); L([[-22, 84], [0, 112], [22, 84]], .6); g.restore();
      for (let i = 0; i < 10; i++) scrib(g, 14, 60 + i * 17, R(60, 104), .32, c); for (let i = 0; i < 8; i++) scrib(g, 250, 90 + i * 19, R(40, 62), .26, c); },
    fold(g, w, h) { const G = g.createLinearGradient(40, 0, 110, 40); G.addColorStop(0, 'rgba(255,255,255,0)'); G.addColorStop(1, 'rgba(176,170,146,.55)'); g.fillStyle = G; g.fillRect(0, 0, w, h); for (const [x, y, r] of [[82, 60, .4], [104, 92, .8], [126, 128, .3], [92, 128, 1.1], [146, 152, .7]]) { hatch(g, el(x, y, 20, 30, r), r + .8, 2.2, .45); pl(g, el(x, y, 20, 30, r), 1, .4); } pl(g, [[70, 30], [90, 80], [120, 130], [160, 176]], 1.6, .5); },
  });
}
// бумага: цвет основы
const TINT = { tissue: '#e4e3de', polaroid: '#f1efe8', fold: '#ebe8da', stripe: '#dfe0dc', ticket: '#efeae0' };
const paperTex = () => { const W = 2048, cell = {}, ord = SHEETS.map((s, i) => [i, Math.ceil(s[3] * s[6]), Math.ceil(s[4] * s[6])]).sort((a, b) => b[2] - a[2]); let H = 0;
  const pos = []; { let x = 0, y = 0, rh = 0; for (const [i, w, h] of ord) { if (x + w > W) { x = 0; y += rh + 4; rh = 0; } pos[i] = [x, y]; x += w + 4; rh = Math.max(rh, h); } H = y + rh; } const HH = Math.ceil(H / 256) * 256;
  const t = canvasTex(W, HH, g => SHEETS.forEach(([n, X, Y, w, h, rot, k], i) => { const [x, y] = pos[i]; cell[n] = [(x + 1.5) / W, 1 - (y + h * k - 1.5) / HH, (w * k - 3) / W, (h * k - 3) / HH];
    g.save(); g.beginPath(); g.rect(x, y, w * k + 2, h * k + 2); g.clip(); g.translate(x, y); g.scale(k, k); g.fillStyle = TINT[n] ?? '#f1eee6'; g.fillRect(-2, -2, w + 4, h + 4); PAPER[n](g, w, h); g.fillStyle = 'rgba(120,104,70,.05)'; for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(R(w), R(h), R(6, 26), 0, 7); g.fill(); }
    // тени верхних листов и магнитов
    g.rotate(-rot); g.shadowColor = 'rgba(24,22,30,.50)'; g.shadowBlur = 13 * k; g.shadowOffsetX = 3 * k; g.shadowOffsetY = 8 * k; for (let j = i + 1; j < SHEETS.length; j++) { const s = SHEETS[j]; g.save(); g.translate(s[1] - X, s[2] - Y); g.rotate(s[5]); g.fillStyle = '#d8d5cd'; g.fillRect(2, 2, s[3] - 4, s[4] - 4); g.restore(); } for (const m of MAGS) { g.fillStyle = '#8a8780'; g.beginPath(); g.arc(m[0] - X, m[1] * V86 - Y, m[2] * .9, 0, 7); g.fill(); } g.restore(); }));
  return { t, cell }; };

export default function (ctx) {
  const { mats, scene, state } = ctx, { t: AT, cells: CELL } = atlas(ctx.renderer);
  const std = o => new THREE.MeshStandardMaterial({ roughness: .85, vertexColors: true, ...o });
  // крупный отдельный холст: картина и дверца холодильника, чтобы читались вблизи
  const A2 = canvasTex(2048, 1024, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 2048, 1024); for (const [n, x, w, h] of [['art', 8, 1000, 1000], ['fridge', 1020, 500, 1000], ['frz', 1530, 500, 500]]) { g.save(); if (n !== 'art') { g.translate(x, 8); g.beginPath(); g.rect(0, 0, w, h); g.clip(); DRAW.fridge(g, w, h, n === 'frz'); } else { const c = document.createElement('canvas'); c.width = w; c.height = h; DRAW.art(c.getContext('2d', { willReadFrequently: true })); g.drawImage(c, x, 8); } g.restore(); } });
  { const f = (x, w, h) => [(x + 1.5) / 2048, 1 - (8 + h - 1.5) / 1024, (w - 3) / 2048, (h - 3) / 1024]; CELL.art = f(8, 1000, 1000); CELL.fridge = f(1020, 500, 1000); CELL.frz = f(1530, 500, 500); CELL.w2 = [1700 / 2048, .08, 100 / 2048, .3]; }
  // ---------- материалы ----------
  const bk = (glsl, w, m) => bakeShader(ctx.renderer, glsl, { w, h: w, mx: m, my: m });
  const tweed = bk(GL_TWEED, 512, .16), grain = bk(GL_GRAIN, 512, .5), linen = bk(GL_LINEN, 512, .12), quiltT = bk(GL_QUILT_C, 512, .46), quiltH = bk(GL_QUILT_H, 1024, .46);
  // листья: жилка, боковые прожилки, светлый край и пятна. Зелёная краска значит лист, uv: поперёк и вдоль; остальное в этой сетке не меняется
  const leafy2 = m => { const b0 = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = (q, r) => { b0.call(m, q, r); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLf=uv;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLf; bool gLeaf=false;').replace(/#ifdef CLOTH\s+wr=max\(abs\(wr\),\.45\);\s+#endif/g, 'if(gLeaf) wr=max(abs(wr),.55);').replace(/#if defined\(CLOTH\) && NUM_DIR_LIGHTS > 0\s+reflectedLight/, '#if NUM_DIR_LIGHTS > 0\n if(gLeaf) reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.5,1.15,.5)*(.55*g*max(-dot(normal,directLight.direction),0.));\n #endif\n #if defined(CLOTH) && NUM_DIR_LIGHTS > 0\n reflectedLight').replace('#include <color_fragment>', `#include <color_fragment>
      gLeaf=vColor.g>vColor.r*1.06&&vColor.g>vColor.b*1.25;
      if(gLeaf){ float a=abs(vLf.x-.5), w=fwidth(vLf.x)+.01, fw=1.-smoothstep(.10,.45,fwidth(vLf.y*9.)); float mid=smoothstep(.05+w,.0,a), sv=abs(fract(vLf.y*9.-a*3.2)-.5)*2.;
        diffuseColor.rgb*=mix(1.,.80+.24*smoothstep(.0,.35,1.-sv)+.10*sin(vLf.y*5.+a*7.+vWP.x*40.),fw); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+vec3(.03,.035,.01),mid*.55*fw+.22*smoothstep(.38,.5,a)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.02,.65),.5*smoothstep(.72,1.,vLf.y)); }`); };
    m.customProgramCacheKey = () => key.call(m) + ':vein'; return m; };
  const M = {
    tweed: indoor(std({ map: tweed, roughness: 1 })), wood: indoor(std({ map: grain, roughness: .5 })), shiny: metal(indoor(std({ roughness: .28 })), ['#c9cccd', '#b9bcbe', '#a9acae', '#9fa2a4', '#9a9d9f', '#c3c6c8', '#8f9294', '#c4c8ca', '#a8772c', '#a89b80']),
    print: indoor(std({ map: AT, side: 2 })), big: indoor(std({ map: A2, side: 2, roughness: .7 })), leaf: leafy2(indoor(std({ side: 2, roughness: .9 }))), linen: asCloth(indoor(std({ map: linen, bumpMap: linen, bumpScale: 1.2, side: 2, roughness: .95 }))),
    quilt: indoor(std({ map: quiltT, bumpMap: quiltH, bumpScale: 3.2, side: 2, roughness: .95 })),
    tile: indoor(std({ map: AT, roughness: .16 })),
    glass: indoor(std({ roughness: .08, transparent: true, opacity: .26, depthWrite: false })), cloth: asCloth(indoor(std({ side: 2, roughness: .95 }))),
  };
  const B = Object.fromEntries(['paint', 'tweed', 'wood', 'shiny', 'print', 'leaf', 'quilt', 'tile', 'glass', 'cloth', 'linen'].map(k => [k, new SB()]));
  // ---------- стек преобразований и примитивы ----------
  let top = new THREE.Matrix4().makeTranslation(0, YF, 0);
  const mtx = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
  const at = (x, y, z, ry, fn, rx = 0, rz = 0, s = 1) => { const o = top; top = o.clone().multiply(mtx(x, y, z, rx, ry, rz, s)); fn(); top = o; };
  const wp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(top);
  const TRI = new Set([B.tweed, B.wood]);
  const put = (b, g, x, y, z, c, r = [0, 0, 0], s = 1, o) => b.add(g, top.clone().multiply(mtx(x, y, z, ...r, s)), c, o ?? (TRI.has(b) ? { tri: 1 } : b === B.print ? { cell: CELL.white } : {}));
  const box = (b, x0, y0, z0, x1, y1, z1, c, swap) => put(b, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c, undefined, 1, swap ? { tri: 1, swap: 1 } : undefined);
  const rb = (b, x0, y0, z0, x1, y1, z1, r, c, seg = 2, rot) => put(b, new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, seg, r), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c, rot);
  const sg = n => Math.max(5, Math.round(n * .68));
  const cyl = (b, x, y, z, rt, r0, h, c, seg = 14, open = false) => put(b, new THREE.CylinderGeometry(rt, r0, h, Math.max(rt, r0) > .027 && Math.max(rt, r0) < .1 ? seg + 2 : sg(seg), 1, open), x, y + h / 2, z, c);
  const lathe = (b, x, y, z, pts, c, seg = 14, s) => put(b, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), sg(seg)), x, y, z, c, undefined, s);
  const ball = (b, x, y, z, r, c, s = 1, seg = 10) => put(b, new THREE.SphereGeometry(r, sg(seg) + 1, Math.ceil(seg * .5)), x, y, z, c, undefined, s);
  const up = new THREE.Vector3(0, 1, 0);
  const rod = (b, p, q, r, c, r2 = r, seg = 5) => { const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), L = d.length();
    b.add(new THREE.CylinderGeometry(r2, r, L, seg), top.clone().multiply(new THREE.Matrix4().compose(a.addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, 1, 1))), c, TRI.has(b) ? { tri: 1 } : b === B.print ? { cell: CELL.white } : {}); };
  const tube = (b, pts, r, c, n = 16, seg = 5) => put(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), sg(n), r, seg > 4 ? seg - 1 : seg), 0, 0, 0, c);
  const pic = (cell, x, y, z, w, h, r, b = B.print, c = '#fff') => put(b, new THREE.PlaneGeometry(w, h), x, y, z, c, r, 1, { cell: CELL[cell] });
  // боковина мягкой мебели: силуэт (z,y), выдавленный по x со скруглением
  const side = (b, pts, x, t, c, bev = .03) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? (p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p));
    const g = toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: t - 2 * bev, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: 5 }), .9); put(b, g, x + t / 2 - bev, 0, 0, c, [0, -HP, 0]); };
  const surf = (b, nu, nv, f, c, o) => { const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position, T = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { const u = T.getX(i), v = T.getY(i), q = f(u, v); P.setXYZ(i, ...q); if (q.length > 3) T.setXY(i, q[3], q[4]); } g.computeVertexNormals(); put(b, g, 0, 0, 0, c, undefined, 1, o); };
  // накинутая ткань: профиль [z,y], ширина по x
  const drape = (b, prof, x0, x1, c, o, wob = .008, nu = 22) => { const cv = new THREE.CatmullRomCurve3(prof.map(p => new THREE.Vector3(0, p[1], p[0])), false, 'catmullrom', .25), L = cv.getLength(), ph = R(9);
    surf(b, nu, o?.nv ?? Math.round(L * 13), (u, v) => { const p = cv.getPointAt(1 - v), tg = cv.getTangentAt(1 - v), k = wob * (Math.sin(u * 17 + v * 9 + ph) + .6 * Math.sin(u * 41 + v * 23) + .5 * Math.sin(v * 31 + u * 6)), x = x0 + (x1 - x0) * u;
      return [x + wob * Math.sin(v * 13 + ph), p.y + Math.abs(tg.z) * (k + wob), p.z + tg.y * -1 * (k + wob), ...(o?.cell ? [u, v] : [x, v * L])]; }, c, o ?? { uv: 1 }); };
  const pillow = (b, w, h, d, c) => { const g = new THREE.SphereGeometry(1, 48, 22), P = g.attributes.position, T = g.attributes.uv, sg = Math.sign;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 / Math.max(Math.abs(x) + 1e-6, Math.abs(z) + 1e-6) * Math.hypot(x, z), X = x * (1 + (k - 1) * .82), Z = z * (1 + (k - 1) * .82), e = Math.max(Math.abs(X), Math.abs(Z)), f = (1 - Math.min(1, e) ** 4) * .9 + .1;
      const cn = Math.min(Math.abs(X), Math.abs(Z)) / (e + 1e-4), wr = .24 * Math.sin(X * 7 + Z * 4 + 1.5 * Math.sin(Z * 5)) * (1 - e * .6) + .34 * Math.sin((Math.abs(X) - Math.abs(Z)) * 26 + X * 3) * cn ** 3 * e * (1 - e * .4) + .05 * Math.sin(Math.atan2(Z, X) * 22) * e; T.setXY(i, X * w / 2, Z * d / 2 + (y < 0 ? .5 : 0)); P.setXYZ(i, X * w / 2 * (1 - .05 * Math.abs(Z)), sg(y) * Math.abs(y) ** .75 * h / 2 * f * (1 + wr), Z * d / 2 * (1 - .05 * Math.abs(X))); } g.computeVertexNormals(); put(b, g, 0, 0, 0, c, undefined, 1, { uv: 1 }); };
  // коробка до верхней поверхности; на всё, что ниже 1.1 м, можно запрыгнуть
  const col = (x0, x1, y0, y1, z0, z1) => { const c = { x0, x1, y0: YF + y0, y1: YF + y1, z0, z1 }; ctx.colliders.push(c); if (!y0 && y1 < 1.1) ctx.surfaces.push({ x0, x1, z0, z1, y: YF + y1 }); return c; };
  const act = (p, label, fn, r = 1.6) => ctx.interactables.push({ pos: p.isVector3 ? p : new THREE.Vector3(p[0], YF + p[1], p[2]), r, label, act: fn });
  const glowT = canvasTex(128, 128, g => { const G = g.createRadialGradient(64, 64, 2, 64, 64, 64); G.addColorStop(0, 'rgba(255,255,255,1)'); G.addColorStop(.25, 'rgba(255,255,255,.45)'); G.addColorStop(.6, 'rgba(255,255,255,.1)'); G.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = G; g.fillRect(0, 0, 128, 128); });
  const light = (pos, color, power, room, o = {}) => { const L = { pos: pos.isVector3 ? pos.toArray() : [pos[0], YF + pos[1], pos[2]], color, power, room, on: false, ...o }; (ctx.lightQueue ??= []).push(L); return v => L.set ? L.set(v) : Object.assign(L, v); };
  const lampMat = (color, em, o = {}) => indoor(new THREE.MeshStandardMaterial({ color, emissive: em, emissiveIntensity: 0, roughness: .4, side: 2, ...o }));
  const one = (b, mat, cast = false) => { const m = b.mesh(mat, cast, true); scene.add(m); return m; };

  // ---------- растения ----------
  const ribbon = (p0, dir, len, w, bend, c, seg = 5, lo = -9) => { const [dx, dz] = [Math.cos(dir), Math.sin(dir)], rise = R(.55, 1);
    surf(B.leaf, 1, seg, (u, v) => { const s = v * len, h = Math.max(lo, s * rise - bend * s * s / len * 1.6), r = s * (1 - rise * .45), ww = w * (1 - v ** 2) * (u - .5); return [p0[0] + dx * r - dz * ww, p0[1] + h, p0[2] + dz * r + dx * ww]; }, c, { uv: 1 }); };
  const pot = (x, y, z, r, h, c, b = B.paint) => { lathe(b, x, y, z, [[0, 0], [r * .74, 0], [r * .95, h * .82], [r * 1.06, h * .82], [r * 1.06, h], [r * .92, h], [r * .9, h * .9], [0, h * .9]], c, 14); cyl(b, x, y + h * .86, z, r * .9, r * .9, h * .05, '#2d2119', 10); };
  const spider = (x, y, z, r, h, c, n = 20, len = .26, cols = ['#7fa04a', '#94b05c', '#5f8a3a']) => { pot(x, y, z, r, h, c); for (let i = 0; i < n; i++) ribbon([x, y + h * .9, z], i * 2.4 + R(.5), len * R(.6, 1.1), .016, R(.5, .9), pick(cols), 5, -h * .9 + .004); };
  const aloe = (x, y, z, r, h, c, n = 11, len = .16) => { pot(x, y, z, r, h, c); for (let i = 0; i < n; i++) ribbon([x, y + h * .9, z], i * 2.4, len * R(.8, 1.1), .026, R(-.05, .25), pick(['#4f7d57', '#5f8f64', '#42704c']), 3, -h * .9 + .004); };
  const leafy = (x, y, z, n, r, H, cols) => { for (let i = 0; i < n; i++) { const a = R(7), q = Math.sqrt(R()) * r, h = R(H), s = R(.045, .085), t = R(-.5, .5); surf(B.leaf, 2, 2, (u, v) => { const w = (u - .5) * s * .75 * Math.sin(Math.max(v, .08) * PI * .95 + .1); return [x + Math.cos(a) * (q + v * s) - Math.sin(a) * w, y + h + v * s * t - v * v * .02 + Math.abs(u - .5) * .012, z + Math.sin(a) * (q + v * s) + Math.cos(a) * w]; }, pick(cols), { uv: 1 }); if (h > .045 || i % 3 === 0) rod(B.leaf, [x, y, z], [x + Math.cos(a) * q, y + h, z + Math.sin(a) * q], .0022, '#5b6b35', .0015, 3); } };
  const fern = (x, y, z, n, len, cols) => { for (let i = 0; i < n; i++) { const a = i * 2.4, rise = R(.6, 1.1), L = len * R(.75, 1.1), P = t => [x + Math.cos(a) * L * t * .8, y + L * (rise * t - .8 * t * t), z + Math.sin(a) * L * t * .8], c = pick(cols); for (let j = 0; j < 3; j++) rod(B.leaf, P(j / 3), P((j + 1) / 3), .0022, c, .0018, 3);
    for (let k = 1; k < 13; k++) { const t = k / 13, [px, py, pz] = P(t), s = .045 * Math.sin(t * PI * .9 + .25); for (const m of [-1, 1]) surf(B.leaf, 1, 1, (u, v) => [px - Math.sin(a) * m * v * s + Math.cos(a) * (u * .014 + v * .012), py - v * .008, pz + Math.cos(a) * m * v * s + Math.sin(a) * (u * .014 + v * .012)], c, { uv: 1 }); } } };
  const dry = (x, y, z, n, len, spread, c = ['#8a7350', '#a48b62', '#6e5a3e']) => { for (let i = 0; i < n; i++) { const a = R(7), s = R(.15, 1) * spread, L = len * R(.6, 1), k = pick(c), P = t => [x + Math.cos(a) * s * t * t, y + L * t * (1 - .12 * t * s / spread), z + Math.sin(a) * s * .4 * t * t]; for (let j = 0; j < 4; j++) rod(B.leaf, P(j / 4), P((j + 1) / 4), .0018, k, .0014, 3); if (i % 2) { const e = P(1), d = P(.86); rod(B.leaf, d, e, .006, '#a08058', .002, 4); } } };
  const mug = (x, y, z, c, a = 0, b = B.shiny, r = .04, h = .09) => { cyl(b, x, y, z, r, r * .92, h, c, 16); cyl(b, x, y + h * .93, z, r * .88, r * .88, h * .075, '#4a2f1c', 12); at(x, y + h * .5, z, a, () => put(b, new THREE.TorusGeometry(h * .28, .006, 5, 10, PI), r * .95, 0, 0, c, [0, 0, -HP])); };
  const bottle = (x, y, z, r, h, c, b = B.shiny) => lathe(b, x, y, z, [[0, 0], [r, 0], [r, h * .6], [r * .85, h * .68], [r * .36, h * .8], [r * .34, h * .97], [r * .42, h * .97], [r * .42, h], [0, h]], c, 12);
  const jar = (x, y, z, r, h, lid, fill) => { cyl(B.glass, x, y, z, r, r, h, '#dfeae6', 14); if (fill) cyl(B.paint, x, y + .004, z, r * .9, r * .9, h * .7, fill, 12); if (lid) cyl(B.shiny, x, y + h, z, r * .9, r * .9, .015, lid, 14); };
  const book = (x0, y, z, w, h, d, c, lean = 0) => at(x0, y, z, 0, () => { box(B.paint, 0, 0, 0, w, h, d, c); box(B.paint, .002, .003, -.001, w - .002, h + .001, d - .006, '#e6dcc4'); if (w > .018) box(B.paint, w * .2, h * R(.55, .75), d, w * .8, h * .85, d + .001, R() < .5 ? '#d9c27a' : '#efe8d6'); }, 0, lean);
  const BK = ['#e9e2cf', '#d6c9a8', '#efe9dc', '#24432f', '#2f5d3c', '#8d2f28', '#c66a2c', '#23395d', '#7fa2b8', '#5b3a26', '#c9a86a', '#6b1f2a', '#dcd6c6', '#3a3a40', '#b7c4c0'];
  const books = (x0, x1, y, z, hm, lo = .72) => { let x = x0; while (x < x1 - .05) { const w = R(.012, .036), h = hm * R(lo, .97), ln = R() < .2 ? R(.06, .24) : 0, W = w * Math.cos(ln) + h * Math.sin(ln); if (x + W > x1) break; book(x, y + w * Math.sin(ln), z + (R() < .3 ? R(.02) : 0), w, h, R(.13, .17), pick(BK), -ln); x += W + (R() < .1 ? R(.01, .03) : .0015); } };
  const frame = (x, y, z, w, h, cell, c, ry = 0) => at(x, y, z, ry, () => { const t = .022; box(B.paint, -w / 2, 0, 0, w / 2, t, .016, c); box(B.paint, -w / 2, h - t, 0, w / 2, h, .016, c); box(B.paint, -w / 2, t, 0, -w / 2 + t, h - t, .016, c); box(B.paint, w / 2 - t, t, 0, w / 2, h - t, .016, c); pic(cell, 0, h / 2, .008, w - 2 * t, h - 2 * t); }, -.14);

  const toyDog = () => { const d = '#3a2418', o = '#cf7a2c', b = B.paint; ball(b, 0, .055, 0, .046, d, [1, 1.15, .9]); ball(b, 0, .055, .022, .032, o, [.9, 1.1, .7]); ball(b, 0, .135, .005, .043, d); ball(b, 0, .125, .034, .027, o, [1.1, .85, .9]); ball(b, 0, .134, .06, .009, '#17100c'); for (const q of [-1, 1]) { ball(b, q * .048, .125, 0, .024, q < 0 ? o : d, [.55, 1.5, .9]); ball(b, q * .034, .016, .04, .02, o); ball(b, q * .048, .06, .02, .015, d, [.8, 1.7, .9]); ball(b, q * .015, .15, .04, .005, '#0c0a08', 1, 6); } };

  // =====================================================================  ОБЩАЯ
  const DK = '#4a2c1b', MD = '#8c5a33';
  // ---------- стенка ----------
  const photo = new SB(); let mirAt;
  at(5.69, 0, 6.605, PI, () => {
    const X = [-1.42, -.475, .475, 1.42], F = .42, S = B.wood;
    box(S, X[0], .0, 0, X[3], 2.32, .012, '#5a3723'); box(S, X[0], 0, .012, X[3], .08, F - .03, '#2c150c');
    X.forEach((x, i) => { const a = i === 0 ? x : i === 3 ? x - .036 : x - .022; box(S, a, 0, .012, a + (i % 3 ? .044 : .036), 2.32, F + .025, DK); });
    const sh = (i, y, d = F - .02, c = MD) => box(S, X[i] + .02, y, .012, X[i + 1] - .02, y + .02, d, c, 1);
    for (let i = 0; i < 3; i++) {
      sh(i, 1.86); sh(i, 2.30, F); sh(i, .58, F); const m = (X[i] + X[i + 1]) / 2, a = X[i] + .024, b = X[i + 1] - .024;
      box(S, a, 1.885, F - .02, b, 2.295, F, MD); // антресоли
      for (const s of [-1, 1]) { pic('doorS', m + s * (b - a) / 4, 2.09, F + .002, (b - a) / 2 - .006, .405); put(B.shiny, new THREE.TorusGeometry(.013, .0025, 4, 10), m + s * .045, 1.99, F + .006, '#a89b80', [0, 0, 0], [.8, 1.3, 1]); }
      if (i === 1) continue;
      box(S, a, .085, F - .02, b, .575, F, MD); for (const s of [-1, 1]) { pic('doorL', m + s * (b - a) / 4, .33, F + .002, (b - a) / 2 - .006, .485); put(B.shiny, new THREE.TorusGeometry(.013, .0025, 4, 10), m + s * .03, .5, F + .006, '#a89b80', [0, 0, 0], [.8, 1.3, 1]); }
      sh(i, 1.56); for (const y of [.86, 1.08, 1.32]) sh(i, y, F - .06, '#6c4528');
      for (const s of [-1, 1]) { const x0 = s < 0 ? a : m + .002, x1 = s < 0 ? m - .002 : b, f = .045, O = '#a8743f'; // витрины
        box(S, x0, .605, F - .018, x0 + f, 1.555, F + .004, O); box(S, x1 - f, .605, F - .018, x1, 1.555, F + .004, O); box(S, x0 + f, .605, F - .018, x1 - f, .605 + f, F + .004, O, 1); box(S, x0 + f, 1.555 - f, F - .018, x1 - f, 1.555, F + .004, O, 1);
        box(B.glass, x0 + f, .65, F - .008, x1 - f, 1.51, F - .004, '#2b322e'); const e = '#b9beb6', q = .022, ax = x0 + f + q, bx = x1 - f - q;
        for (const [p, r] of [[ax, ax + .003], [bx - .003, bx]]) box(B.paint, p, .72, F - .003, r, 1.44, F - .002, e); box(B.paint, ax + .05, .672, F - .003, bx - .05, .675, F - .002, e); box(B.paint, ax + .05, 1.487, F - .003, bx - .05, 1.49, F - .002, e);
        for (const [cx, cy] of [[ax + .025, .697], [bx - .025, .697], [ax + .025, 1.465], [bx - .025, 1.465]]) put(B.paint, new THREE.TorusGeometry(.022, .0018, 3, 12), cx, cy, F - .003, e);
        ball(B.shiny, m + s * .022, 1.08, F + .012, .009, '#a89b80'); }
      // витрины почти пустые: пара коробок, банка, белые провода (IMG_6549, IMG_9435)
      if (i === 0) { box(B.paint, a + .10, .60, .12, a + .30, .70, .28, '#d8d2c4'); box(B.paint, a + .56, .88, .14, a + .70, .97, .26, '#a98f66'); lathe(B.shiny, a + .22, 1.10, .2, [[0, 0], [.03, 0], [.045, .05], [.03, .10], [.022, .13]], '#d9dcd8', 12); rb(B.leaf, a + .50, 1.34, .1, a + .74, 1.40, .3, .02, '#8f8d86', 2); }
      else { box(B.paint, a + .50, .60, .1, a + .76, .72, .3, '#b3a58c'); box(B.paint, a + .53, .72, .12, a + .72, .78, .28, '#e6e2d8'); rb(B.paint, a + .12, .88, .16, a + .20, .99, .24, .006, '#eceae4', 1); box(B.paint, a + .08, 1.10, .14, a + .30, 1.125, .30, '#5b6470'); tube(B.paint, [[a + .20, .885, .20], [a + .30, .884, .26], [a + .42, .884, .18], [a + .36, .884, .12], [a + .25, .884, .16], [a + .40, .884, .24], [a + .54, .884, .22]], .0035, '#ece9e2', 30, 4); }
    }
    rb(B.leaf, -1.2, 1.582, .08, -.75, 1.66, .34, .035, '#b49a4c'); box(B.paint, .8, 1.582, .1, 1.1, 1.64, .33, '#6d6a66'); // сложенные вещи в верхних нишах
    // середина: ящики, книги, откидная дверца, книги с фоторамками, полка
    const a = X[1] + .024, b = X[2] - .024;
    for (let k = 0; k < 3; k++) { const y = .085 + k * .165; box(S, a, y, F - .02, b, y + .16, F, MD); pic('drawer', 0, y + .08, F + .002, b - a, .16); for (const x of [-.27, .27]) if (k === 1) for (const q of [-.045, .045]) box(B.paint, x + q - .003, y + .087, F + .002, x + q + .003, y + .093, F + .0028, '#1c0f08'); else { tube(B.shiny, [[x - .045, y + .092, F + .004], [x - .036, y + .066, F + .018], [x, y + .058, F + .022], [x + .036, y + .066, F + .018], [x + .045, y + .092, F + .004]], .006, '#5b4a2c', 10, 5); for (const q of [-.045, .045]) ball(B.shiny, x + q, y + .092, F + .004, .013, '#5b4a2c', [1, 1.2, .5], 8); } }
    sh(1, .90, F - .02); sh(1, 1.33, F - .02); sh(1, 1.665, F - .06, '#6b2c1c');
    books(a + .01, .20, .60, .16, .27); for (let k = 0; k < 4; k++) box(B.paint, .24, .601 + k * .022, .12, .41, .62 + k * .022, .32, pick(BK));
    books(a + .02, b - .02, 1.352, .10, .28, .66);
    frame(-.24, 1.352, .33, .20, .1402, 'snapA', '#c8a878', .06); at(-.24, 1.352, .33, .06, () => put(photo, new THREE.PlaneGeometry(.156, .0962), 0, .0701, .0092, '#fff', undefined, 1, { uv: 1 }), -.14); frame(.27, 1.352, .33, .20, .145, 'snapB', '#5a1a1c', -.08); frame(.03, 1.352, .33, .12, .165, 'snapC', '#1d1c1e', 0);
    book(a + .02, 1.686, .1, .02, .165, .13, '#2c4c80'); book(a + .045, 1.686, .1, .035, .165, .13, '#c3c6c6'); at(-.02, 1.686, .22, .12, toyDog, 0, 0, .84); box(B.paint, .2, 1.686, .1, .4, 1.70, .3, '#e8e6e0');
    // открытая ниша: зеркальная стенка, аквариум с лампой и фильтром, провода (IMG_9435)
    mirAt = wp((a + b) / 2, 1.125, .0185); const g = '#a9d0c6'; for (const q of [[-.24, .925, .08, -.236, 1.15, .30], [.236, .925, .08, .24, 1.15, .30], [-.236, .925, .08, .236, 1.15, .084], [-.236, .925, .296, .236, 1.15, .30]]) box(B.glass, ...q, g); box(B.paint, -.235, .921, .085, .235, .932, .295, '#6d8272');
    box(B.glass, -.244, 1.1505, .076, .244, 1.155, .304, g); const K = '#1f2024'; rb(B.paint, -.17, 1.156, .12, .15, 1.180, .165, .008, K, 1); rb(B.paint, -.10, 1.156, .20, .19, 1.186, .235, .012, K, 2); rb(B.paint, .16, 1.02, .10, .20, 1.13, .14, .008, K, 1); tube(B.paint, [[.18, 1.13, .12], [.185, 1.16, .10], [.215, 1.19, .09], [.25, 1.16, .11], [.262, 1.02, .13], [.28, .94, .15]], .004, K, 16, 4);
    rb(B.shiny, .33, .921, .22, .41, .947, .29, .006, '#efefec', 1); tube(B.paint, [[.36, .94, .22], [.38, .93, .14], [.32, .93, .08], [.28, .935, .14], [.34, .938, .19], [.42, .93, .12], [.36, .945, .07], [.30, .94, .10], [.26, .98, .20], [.262, 1.12, .22], [.22, 1.18, .218], [.18, 1.172, .218]], .0035, K, 46, 4); tube(B.paint, [[.41, .935, .27], [.43, .927, .20], [.39, .94, .13], [.31, .945, .11], [.29, .93, .19], [.35, .926, .33], [.42, .926, .34]], .003, '#e4e2dc', 30, 4); rb(B.paint, .29, .921, .20, .32, .945, .25, .006, '#a0315c', 1);
    books(a + .01, -.27, .92, .10, .27, .8);
  });
  col(4.26, 7.12, 0, 2.32, 6.165, 6.61);

  // ---------- мягкая мебель: лицом к +z ----------
  const TW = '#ffffff', leg = (x, z) => { cyl(B.shiny, x, .035, z, .012, .012, .07, '#8f9294', 6); put(B.shiny, new THREE.CylinderGeometry(.024, .024, .02, 10), x, .024, z, '#55585a', [0, 0, HP]); };
  const armchair = (x, z, ry) => at(x, 0, z, ry, () => {
    const s = [[-.33, .09], [.36, .09], [.405, .44], [.41, .60, .31, .605], [.02, .60], [-.13, .62, -.17, .80], [-.20, .97, -.30, .965], [-.41, .96, -.40, .82]];
    side(B.tweed, s, -.325, .13, TW); side(B.tweed, s, .325, .13, TW);
    rb(B.tweed, -.28, .09, -.32, .28, .33, .36, .03, TW); rb(B.tweed, -.262, .30, -.24, .262, .48, .385, .06, TW, 2);
    rb(B.tweed, -.272, .36, -.37, .272, .97, -.20, .07, TW, 2, [-.17, 0, 0]); rb(B.tweed, -.25, .46, -.265, .25, .92, -.155, .05, TW, 2, [-.17, 0, 0]);
    for (const a of [-.28, .28]) for (const b of [-.28, .31]) leg(a, b);
  });
  armchair(6.14, 2.16, -.10); col(5.82, 6.46, 0, .49, 1.86, 2.56); col(5.76, 6.16, 0, .98, 1.73, 1.99); col(6.16, 6.56, 0, .98, 1.77, 2.03); col(5.71, 5.90, 0, .605, 1.79, 2.53); col(6.36, 6.57, 0, .605, 1.84, 2.60);
  armchair(6.32, 4.70, PI + .72); col(5.94, 6.74, 0, .51, 4.28, 5.12); col(6.30, 6.55, 0, .98, 4.95, 5.14); col(6.52, 6.76, 0, .98, 4.72, 4.97);
  at(6.32, 0, 4.70, PI + .72, () => { // кремовый плед с чёрной каймой (IMG_4208, IMG_9435)
    const pr = [[-.02, .615], [-.105, .74], [-.175, .985], [-.30, 1.012], [-.425, .94], [-.42, .70], [-.41, .42]]; drape(B.print, [[.435, .24], [.43, .44], [.36, .505], [.05, .505], [-.10, .515]], -.255, .255, '#fff', { cell: CELL.throwC }, .006, 14); drape(B.print, pr, -.33, .37, '#fff', { cell: CELL.throwC }, .009);
    for (let i = 0; i < 44; i++) { const x = -.33 + i * .016; rod(B.leaf, [x, .45, -.413], [x + R(-.006, .006), .36, -.422 + R(.006)], .002, '#e4dccb', .001, 3); }
  });
  at(6.14, 0, 2.16, -.10, () => { // светлый плед закрывает кресло целиком, до пола (IMG_4208)
    const c = '#e6dac8', wv = (a, b) => .008 * Math.sin(a * 9 + b * 5) + .005 * Math.sin(a * 21 - b * 13), sec = new THREE.CatmullRomCurve3([[-.475, .025], [-.455, .30], [-.425, .56], [-.375, .635], [-.285, .632], [-.245, .57], [-.20, .505], [0, .492], [.20, .505], [.245, .57], [.285, .632], [.375, .635], [.425, .56], [.455, .30], [.475, .025]].map(q => new THREE.Vector3(q[0], q[1], 0)), false, 'catmullrom', .3);
    surf(B.linen, 46, 22, (u, v) => { const p = sec.getPointAt(u), f = Math.max(0, (.62 - v) / .62), z = v > .62 ? .43 - (v - .62) / .38 * .60 : .43 + .035 * Math.sin(f * PI * .5) + .014 * Math.sin(u * 60 + f * 2) * f, low = Math.abs(p.x) > .44 ? .012 * Math.sin(v * 34) : 0, ax = Math.abs(p.x), y = v > .62 ? p.y + (ax > .25 && ax < .45 ? .26 * Math.max(0, (.04 - z) / .21) ** 1.2 * Math.min(1, (ax - .25) / .03) : 0) : .02 + (p.y - .02) * (1 - f) ** 1.05;
      return [p.x + Math.sign(p.x) * low + wv(v * 3, u * 4), Math.max(.012, y + wv(u * 5, v * 6) * (v > .62 ? 1 : 1 - f)), z, u * 2.1, v * 1.35]; }, c, { uv: 1 });
    drape(B.linen, [[-.03, .515], [-.085, .60], [-.11, .74], [-.175, .985], [-.30, 1.015], [-.435, .95], [-.455, .60], [-.47, .03]], -.42, .42, c, { uv: 1, nv: 26 }, .012, 24);
    for (const q of [-1, 1]) surf(B.linen, 8, 14, (u, v) => { const y = .03 + .945 * v, zf = -.12 - .10 * Math.max(0, v - .6) / .4, zb = -.455 + .10 * Math.max(0, v - .85) / .15; return [q * (.455 - .05 * v * v + .010 * Math.sin(u * 14 + v * 4)), y, zb + (zf - zb) * u, u * .4, y]; }, c, { uv: 1 }); });
  at(5.62, .008, 4.02, .5, () => { for (const q of [-1, 1]) at(0, 0, 0, 0, () => box(B.paint, q < 0 ? -.145 : .001, 0, -.10, q < 0 ? -.001 : .145, .004, .10, '#e9e4d8'), 0, q * .05); box(B.paint, -.125, .012, -.07, -.03, .0125, .01, '#b5573f'); }); // раскрытый журнал
  // диван под зелёным стёганым покрывалом
  at(4.275, 0, 3.70, HP, () => {
    const L = 1.03, s = [[.03, .08], [.84, .08], [.875, .42], [.88, .60, .78, .605], [.36, .59], [.25, .60, .20, .74], [.16, .93, .09, .93], [.02, .93, .02, .84]];
    side(B.tweed, s, -L + .06, .12, TW); side(B.tweed, s, L - .06, .12, TW); rb(B.tweed, -L + .1, .09, .05, L - .1, .30, .85, .03, TW); rb(B.tweed, -L + .1, .26, .10, L - .1, .42, .875, .05, TW);
    rb(B.tweed, -L + .1, .36, .06, L - .1, .90, .23, .07, TW, 2, [-.2, 0, 0]); for (const a of [-.9, .9]) for (const b of [.12, .78]) leg(a, b);
    drape(B.quilt, [[.012, .74], [.024, .945], [.13, .972], [.225, .905], [.29, .66], [.345, .485], [.43, .45], [.80, .45], [.885, .425], [.906, .39], [.909, .315]], -L + .125, L - .125, '#c0ded2', undefined, .009, 26);
    at(-.95, .68, .48, HP, () => pillow(B.linen, .36, .16, .17, '#c0474f'), .30, .04); // маленькая красная, у двери в прихожую (IMG_6052)
  });
  col(4.26, 5.17, 0, .47, 2.67, 4.73); col(4.26, 4.50, 0, .95, 2.67, 4.73); for (const z of [2.67, 4.61]) col(4.50, 5.16, 0, .605, z, z + .12);
  // буква «А» над диваном и выключатель
  at(4.263, 1.78, 4.05, HP, () => { const k = '#1c1b1d'; rod(B.paint, [-.045, 0, .01], [-.004, .13, .01], .011, k, .011, 4); rod(B.paint, [.045, 0, .01], [.004, .13, .01], .011, k, .011, 4); rod(B.paint, [-.03, .045, .01], [.03, .045, .01], .009, k, .009, 4); });

  // ---------- столы ----------
  const taper = (b, x, z, h, c, r = .024, k = .035) => rod(b, [x + Math.sign(x) * k, 0, z + Math.sign(z) * k * .7], [x, h, z], r * .55, c, r, 8);
  const RT = '#a85c30';
  at(5.98, 0, 3.22, 0, () => { // журнальный столик
    rb(B.wood, -.24, .465, -.50, .24, .49, .50, .008, RT, 2); box(B.wood, -.18, .42, -.40, .18, .465, .40, '#7a4424'); for (const x of [-.17, .17]) for (const z of [-.38, .38]) taper(B.wood, x, z, .43, '#5c3420');
    at(0, .49, -.34, HP, () => rb(B.wood, -.15, 0, -.22, .15, .022, .22, .006, '#b98a55', 1)); // разделочная доска
    mug(.17, .49, .42, '#e7b9b4', 0); cyl(B.glass, .078, .49, .42, .033, .029, .10, '#dfe9e6', 12);
    at(-.17, .49, .412, .06, () => { box(B.paint, -.05, 0, -.075, .05, .015, .075, '#2b4c86'); }); at(-.17, .505, .412, -.06, () => box(B.paint, -.045, 0, -.065, .045, .012, .065, '#d9d1bd'));
    for (const [x, z, a, c] of [[-.073, .378, .02, '#f4f1e8'], [.004, .399, -.06, '#a8303a'], [-.065, .459, 1.57, '#f4f1e8']]) at(x, .4902, z, a, () => box(B.paint, -.028, 0, -.043, .028, .0008, .043, c)); // карты
  });
  col(5.74, 6.22, 0, .49, 2.72, 3.72);
  let deskL, deskBulb;
  at(7.115, 0, 3.40, -HP, () => { // тёмный стол у стены
    const c = '#4a2e1f'; rb(B.wood, -.56, .725, .01, .56, .75, .61, .006, c, 1); box(B.wood, -.49, .64, .06, .49, .725, .56, '#402719', 1); for (const x of [-.47, .47]) for (const z of [-.23, .23]) at(0, 0, .31, 0, () => taper(B.wood, x, z, .66, '#402719', .028, .025));
    at(-.20, .75, .36, 1.45, () => { box(B.paint, -.18, 0, -.18, .18, .022, .18, '#5c2a14'); pic('chess', 0, .0225, 0, .36, .36, [-HP, 0, 0]);
      const s = .04, pc = (i, j, h, c, t) => { const x = (i - 3.5) * s, z = (j - 3.5) * s; lathe(B.shiny, x, .023, z, [[0, 0], [.0145, 0], [.0145, .005], [.007, .011], [.005, h * .62], [.0095, h * .7], [.004, h * .76], [.0085, h * .88], [0, h]], c, 7); if (t) box(B.shiny, x - .002, .023 + h - .002, z - .002, x + .002, .023 + h + .009, z + .002, c); };
      const H = [.05, .056, .062, .07, .075, .062, .056, .05]; for (let i = 0; i < 8; i++) { pc(i, 0, H[i], '#241712', i === 4); pc(i, i === 3 ? 3 : 1, .042, '#241712'); pc(i, 7, H[i], '#d9ab68', i === 4); pc(i, i === 4 ? 4 : 6, .042, '#d9ab68'); } });
    pot(-.36, .75, .12, .05, .09, '#8f4a2c'); for (const [a, l] of [[-.4, .3], [2.6, .34], [1.1, .2]]) ribbon([-.36, .83, .12], a, l, .10, .7, '#4d7a45', 5, -.055);
    rb(B.shiny, .06, .75, .16, .11, .79, .42, .012, '#efefec', 1); for (const z of [.21, .28, .35]) cyl(B.paint, .085, .79, z, .016, .016, .002, '#b9b9b4', 10);
    tube(B.paint, [[.085, .80, .28], [.10, .86, .27], [.2, .76, .36], [.36, .757, .40], [.44, .757, .37], [.43, .757, .11], [.2, .757, .08]], .003, '#f2f2ee', 26, 4); tube(B.paint, [[.085, .80, .35], [.07, .83, .42], [.03, .757, .50], [.07, .757, .57]], .003, '#1b1b1d', 12, 4);
    lathe(B.shiny, .40, .75, .46, [[0, .008], [.04, .01], [.075, .05], [.08, .05], [.045, .003], [0, 0]], '#7a1d1c', 18); ball(B.shiny, .24, .785, .50, .036, '#a9b84a', [1, .92, 1]); mug(.50, .75, .30, '#b9887a', 2);
    // лампа на шарнирах
    const K = '#17171a'; cyl(B.shiny, .30, .75, .22, .085, .09, .022, K, 20); rod(B.shiny, [.30, .77, .22], [.30, .81, .22], .012, K); const p1 = [.44, 1.06, .20], p2 = [.13, 1.20, .27];
    for (const d of [-.012, .012]) { rod(B.shiny, [.30, .81, .22 + d], [p1[0], p1[1], p1[2] + d], .0045, K); rod(B.shiny, [p1[0], p1[1], p1[2] + d], [p2[0], p2[1], p2[2] + d], .0045, K); } ball(B.shiny, ...p1, .016, K); ball(B.shiny, ...p2, .015, K);
    const hd = b => at(p2[0] - .05, p2[1] - .02, p2[2], 0, b, .12, .55);
    hd(() => { lathe(B.shiny, 0, -.10, 0, [[.082, 0], [.078, .035], [.055, .075], [.03, .09], [.03, .15], [.018, .158], [0, .158]], K, 20); lathe(B.shiny, 0, -.10, 0, [[0, .085], [.05, .072], [.076, .035], [.08, 0]], '#d8d5cc', 20); const bb = new SB(); ball(bb, 0, -.065, 0, .028, '#fff', 1, 12); deskBulb = one(bb, lampMat('#fff6e0', '#ffd9a0')); });
    deskL = light(wp(.04, 1.08, .25), '#ffc983', .8, 'common');
    act(wp(.2, .95, .4), () => state.deskLamp ? 'Turn off the desk lamp' : 'Turn on the desk lamp', () => { state.deskLamp = !state.deskLamp; ctx.emit('state'); }, 1.5);
    for (const [x, z, a] of [[-.42, .47, .3], [.12, .52, -.25]]) at(x, .7502, z, a, () => box(B.paint, -.07, 0, -.05, .07, .0008, .05, '#efece2')); mug(-.05, .75, .13, '#e9e6de', 1.1);
    tube(B.paint, [[.085, .795, .21], [.04, .80, .20], [.018, .757, .27], [.02, .757, .52], [.02, .757, .60], [.02, .72, .626], [.02, .4, .645], [.04, .05, .645], [.12, .009, .66], [.33, .007, .60], [.40, .006, .30], [.52, .008, .10], [.62, .022, .045], [.68, .12, .03], [.70, .32, .02]], .003, '#1b1b1d', 60, 4); // провод до розетки
    // выключатель и розетка у стола
    box(B.paint, .62, .28, 0, .78, .36, .01, '#eceae4');
  });
  col(6.50, 7.12, 0, .75, 2.84, 3.96);
  at(6.80, 0, 4.13, PI - .12, () => { // старый стул
    const c = '#5a3620'; rb(B.leaf, -.20, .43, -.19, .20, .475, .20, .02, '#7a6641', 2); rb(B.wood, -.21, .39, -.20, .21, .435, .21, .012, c, 1); for (const x of [-.18, .18]) { rod(B.wood, [x * 1.05, 0, .19], [x, .40, .18], .012, c, .02); tube(B.wood, [[x, 0, -.25], [x, .42, -.18], [x, .66, -.20], [x * .97, .88, -.27]], .016, c, 10, 7); }
    for (const [y, z, r] of [[.87, -.265, .017], [.70, -.212, .011], [.60, -.196, .011]]) tube(B.wood, [[-.18, y, z], [0, y + .012, z - .035], [.18, y, z]], r, c, 10, 6);
  });
  col(6.59, 7.02, 0, .475, 3.94, 4.36); col(6.56, 7.02, 0, .90, 4.32, 4.42);
  // картина: две эпохи на одном гвозде
  const arts = ['art', 'starry'].map(k => { const b = new SB(); at(7.118, 1.71, 3.40, -HP, () => { const w = k === 'art' ? .98 : .92, h = k === 'art' ? .98 : .66, y = k === 'art' ? 0 : .06; put(b, new THREE.BoxGeometry(w, h, .04), 0, y, .023, k === 'art' ? '#d9d4c6' : '#1b2c50', undefined, 1, { cell: k === 'art' ? CELL.w2 : CELL.white }); pic(k, 0, y, .0435, w, h, undefined, b); }); const m = one(b, k === 'art' ? M.big : M.print, false); m.visible = k === 'art'; return m; });
  act([7.0, 1.7, 3.4], () => arts[0].visible ? 'Hang The Starry Night' : 'Bring back the red sun painting', () => arts.forEach(m => { m.visible = !m.visible; }), 1.3);
  // ковёр
  surf(B.print, 14, 10, (u, v) => [5.30 + u * .95, .005 + .0015 * Math.sin(u * 19) * Math.sin(v * 13), 4.25 - v * 1.50, v, u], '#fff', { cell: CELL.rug });

  // ---------- угол с телевизором ----------
  // экран: лабиринт, едок и помехи считаются в кадре
  const live = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, ...uniforms }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float t; ${NOISE} ${frag}`, ...o });
  const FX = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2 };
  const tvMat = live(`uniform int mode; uniform int score; uniform vec3 pac; uniform vec3 gh[3]; uniform int maze[11];
    const int DG[10]=int[10](31599,11415,29671,29647,23497,31183,31215,29257,31727,31695);
    bool wall(ivec2 c){ if(c.x<0||c.y<0||c.x>14||c.y>10) return false; return (maze[c.y]>>c.x&1)==1; }
    void main(){ vec2 e=vUv-.5; e*=1.+.10*dot(e,e); vec2 uv=e+.5; vec3 c=vec3(0.); float in1=step(abs(e.x),.492)*step(abs(e.y),.49);
      if(mode==1){ vec2 p=vec2(uv.x*192.-3.,(1.-uv.y)*144.-19.)/9.6; ivec2 i=ivec2(floor(p)); vec2 f=fract(p)-.5;
        if(p.x>0.&&p.y>0.&&i.x<15&&i.y<11){ if(wall(i)){ float d=9.; if(wall(i+ivec2(1,0))) d=min(d,length(f-vec2(clamp(f.x,0.,.5),0.))); if(wall(i-ivec2(1,0))) d=min(d,length(f-vec2(clamp(f.x,-.5,0.),0.))); if(wall(i+ivec2(0,1))) d=min(d,length(f-vec2(0.,clamp(f.y,0.,.5)))); if(wall(i-ivec2(0,1))) d=min(d,length(f-vec2(0.,clamp(f.y,-.5,0.)))); c=vec3(.16,.38,1.)*smoothstep(.20,.10,abs(d-.02)); }
          else c=vec3(1.,.78,.62)*step(length(f),.12); }
        vec2 q=p-pac.xy; float mo=.1+.6*abs(sin(t*14.)), an=abs(mod(atan(q.y,q.x)-pac.z+3.1416,6.2832)-3.1416); if(length(q)<.46) c=an>mo?vec3(1.,.87,.17):vec3(0.);
        for(int k=0;k<3;k++){ vec2 g=p-gh[k].xy; if(abs(g.x)<.44&&g.y<.45&&(g.y>0.||length(g)<.44)&&(g.y<.3||fract(g.x*3.4)<.72)){ c=k==0?vec3(1.,.23,.19):k==1?vec3(1.,.62,.82):vec3(.31,.89,1.); vec2 y=vec2(abs(g.x)-.18,g.y+.08); if(length(y)<.13) c=vec3(1.); } }
        vec2 h=vec2(uv.x*192.-153.,(1.-uv.y)*144.); for(int r=0;r<2;r++){ vec2 s=(h-vec2(0.,34.+float(r)*16.))/1.7; int n=int(floor(s.x/4.)); if(s.y>=0.&&s.y<5.&&n>=0&&n<5){ int v=r==0?12180:score; for(int k=4;k>n;k--) v/=10; ivec2 b=ivec2(int(floor(mod(s.x,4.))),int(floor(s.y))); if(b.x<3&&(DG[v%10]>>(14-b.y*3-b.x)&1)==1) c=r==0?vec3(1.,.55,.17):vec3(1.); } }
        vec2 l=h-vec2(4.,112.); float n=clamp(floor(l.x/11.+.5),0.,2.); l.x-=n*11.; if(length(l)<4.&&!(l.x>0.&&abs(l.y)<l.x*.6)) c=vec3(1.,.87,.17); }
      if(mode==2){ vec2 g=floor(uv*vec2(200.,144.)); float n=hash21(g+floor(t*24.)*vec2(17.,31.)); c=vec3(n)*vec3(.85,.88,1.)*(.8+.35*smoothstep(.12,.0,abs(fract(uv.y+t*.22)-.5))); }
      c*=in1*(.78+.22*sin(uv.y*905.))*(1.-1.1*dot(e,e)); c=pow(c,vec3(2.2))*(mode==1?3.2:2.); c+=vec3(.006,.007,.008)+.03*smoothstep(.16,.0,length(e-vec2(-.26,.24)));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { mode: { value: 0 }, score: { value: 0 }, pac: { value: new THREE.Vector3() }, gh: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, maze: { value: Array(11).fill(0) } });
  let tvMode = 0, tvMesh, tvL;
  at(6.843, 0, 1.072, -.436, () => at(0, 0, -.193, 0, () => { // в углу под углом 25° (IMG_4208, IMG_9474)
    const c = '#8e5a2c', F = .40; rb(B.wood, -.205, .06, 0, .205, .60, F, .006, '#74441f', 1); box(B.wood, -.19, 0, .02, .19, .06, F - .02, '#4b2413', 1); box(B.wood, -.19, .47, F, .055, .585, F + .008, c, 1); box(B.wood, .062, .47, F, .19, .585, F + .008, c, 1); box(B.wood, -.19, .075, F, .19, .46, F + .008, c, 1);
    for (const [x, y] of [[-.07, .53], [.126, .53], [.13, .27]]) { ball(B.shiny, x, y, F + .015, .008, '#8d8a80'); rod(B.shiny, [x - .018, y - .016, F + .014], [x + .018, y - .016, F + .014], .003, '#8d8a80'); }
    const K = '#1a1a1e', y0 = .605; rb(B.shiny, -.212, y0, .22, .212, y0 + .39, .42, .02, K, 2); rb(B.paint, -.17, y0 + .02, .03, .17, y0 + .33, .24, .05, '#141417', 2); rb(B.shiny, -.20, y0 + .005, .415, .20, y0 + .055, .43, .006, '#26262b', 1); for (let i = 0; i < 5; i++) ball(B.shiny, -.05 + i * .022, y0 + .03, .431, .005, '#55555c', 1, 6);
    surf(B.shiny, 6, 6, (u, v) => { const x = (u - .5) * .356, y = (v - .5) * .284; return [x, y0 + .215 + y, .4215]; }, '#0b0c0f');
    const g = new THREE.PlaneGeometry(.345, .272, 10, 8), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, .006 * (1 - (P.getX(i) / .18) ** 2) + .005 * (1 - (P.getY(i) / .14) ** 2)); g.computeVertexNormals();
    tvMesh = new THREE.Mesh(g, tvMat); tvMesh.position.copy(wp(0, y0 + .215, .424)); tvMesh.rotation.y = -.436; tvMesh.scale.set(.94, 1, .9); scene.add(tvMesh); tvL = light(wp(0, .82, .62), '#7f9cff', .28, 'common');
    const T = y0 + .39; aloe(-.15, T, .30, .042, .075, '#8f4a2c', 9, .17); aloe(-.03, T, .29, .046, .085, '#6b7078', 9, .11); leafy(.06, T + .08, .30, 14, .04, .07, ['#4f8a45', '#6aa052']); pot(.06, T, .30, .038, .075, '#e9e7e0'); spider(.155, T, .30, .042, .08, '#8f4a2c', 20, .24);
    act(wp(0, .8, .5), () => ['Turn on the TV', 'Change the channel', 'Turn off the TV'][tvMode], () => { tvMode = (tvMode + 1) % 3; tvDraw(); }, 1.7);
  }, 0, 0, [.94, 1, .9]));
  col(6.60, 7.10, 0, 1.0, 1.06, 1.18); col(6.74, 7.10, 0, 1.0, .82, 1.06); col(6.68, 7.05, 0, 1.0, 1.18, 1.24); col(6.83, 7.0, 0, 1.0, 1.24, 1.32);
  // пушистый зелёный коврик с джойстиком
  surf(B.leaf, 14, 7, (u, v) => { const a = u * PI * 2, r = v ** .8; return [6.36 + Math.cos(a) * r * .23, .012 + .018 * (1 - v ** 6) + .008 * R() * (v < .97 ? 1 : 0), 1.30 + Math.sin(a) * r * .16]; }, '#94a83c');
  at(6.38, .036, 1.30, .3, () => { rb(B.paint, -.06, 0, -.026, .06, .012, .026, .004, '#cfccc4', 1); box(B.paint, -.052, .012, -.018, .052, .0135, .018, '#2a2a2e'); for (const x of [.026, .042]) cyl(B.paint, x, .0135, .004, .006, .006, .003, '#c22a2a', 8); });
  tube(B.paint, [[6.42, .03, 1.28], [6.47, .006, 1.18], [6.53, .006, 1.06], [6.64, .006, .93], [6.72, .006, .78], [6.80, .02, .72]], .003, '#1b1b1d', 16, 4);

  // кадры телевизора: лабиринт с едоком точек и помехи
  const MZ = ['###############', '#......#......#', '#.##.#.#.#.##.#', '#.#..#...#..#.#', '#...##.#.##...#', '#.#....#....#.#', '#.##.#.#.#.##.#', '#......#......#', '#.##.#...#.##.#', '#....#.#.#....#', '###############'];
  const LOOP = (() => { const w = [[1, 1], [6, 1], [6, 3], [8, 3], [8, 1], [13, 1], [13, 4], [11, 4], [11, 5], [8, 5], [8, 7], [13, 7], [13, 9], [10, 9], [10, 7], [8, 7], [8, 8], [6, 8], [6, 7], [4, 7], [4, 9], [1, 9], [1, 1]], o = []; for (let i = 0; i < w.length - 1; i++) { let [x, y] = w[i]; const [a, b] = w[i + 1]; while (x !== a || y !== b) { o.push([x, y]); x += Math.sign(a - x); y += Math.sign(b - y); } } return o; })();
  tvMat.uniforms.maze.value = MZ.map(r => [...r].reduce((a, ch, i) => a | (ch === '#' ? 1 << i : 0), 0));
  let tvT = 0; const where = (o, v) => { const n = LOOP.length, t = ((tvT * 6 + o) % n + n) % n, i = Math.floor(t), a = LOOP[i], b = LOOP[(i + 1) % n], f = t - i; v.set(a[0] + (b[0] - a[0]) * f + .5, a[1] + (b[1] - a[1]) * f + .5, Math.atan2(b[1] - a[1], b[0] - a[0])); };
  function tvDraw() { tvMat.uniforms.mode.value = tvMode; tvL({ on: tvMode > 0, color: tvMode === 2 ? '#c9d4ff' : '#6f8cff' }); }
  function tvTick(dt) { tvT += dt; const u = tvMat.uniforms; u.t.value = tvT % 600; u.score.value = Math.floor(tvT * 60) % 99999; where(0, u.pac.value); u.gh.value.forEach((v, k) => where(-4 - k * 3, v)); }

  // ---------- окно: карниз, шторы, подоконник, полка ----------
  const cy = ceilH(.65) - .012; // карнизная доска и труба: shell.js
  const curtain = (x, w, y0, hang) => surf(B.cloth, 84, 7, (u, v) => { const y = y0 + (cy - y0) * v, sq = 1 - .22 * Math.sin(v * PI * .9) * hang, a = u * PI * 2 * 5.5; return [x + (u - .5) * w * sq + .008 * Math.sin(v * 9 + u * 5), y, .632 + (.026 + .014 * (1 - v)) * Math.sin(a + .5 * Math.sin(v * 5)) + .008 * Math.sin(a * 2.3 + v * 4)]; }, '#a3923f');
  const stripes = f => { const n = B.cloth.c.length, m = B.cloth.p.length; f(); const K = ['#a89a6c', '#6d5c3a', '#b5a87e', '#857348'].map(h => new THREE.Color(h)), w = 85; for (let i = 0; i < (B.cloth.c.length - n) / 3; i++) { const k = K[Math.floor((i % w) / 5.4) % 4]; B.cloth.c.splice(n + i * 3, 3, k.r, k.g, k.b); } }; // песочно-оливковая полоса (IMG_4208)
  stripes(() => curtain(4.47, .34, .05, 1)); stripes(() => curtain(6.93, .32, .03, .6));
  { const s = SILL, z = .47; spider(4.86, s, z, .06, .11, '#26272a', 22, .20); jar(5.10, s, z, .035, .12); dry(5.10, s + .03, z, 34, .95, .35); at(5.27, 0, z, 0, () => { lathe(B.paint, 0, s, 0, [[0, 0], [.05, 0], [.05, .01], [.035, .012], [.048, .06], [.042, .06], [0, .05]], '#d2cec4', 14); leafy(0, s + .055, 0, 14, .03, .05, ['#6f8f62', '#83a070']); });
    aloe(5.44, s, z, .058, .11, '#2b2c30', 14, .2); pot(5.60, s, z, .048, .09, '#6b7078'); leafy(5.60, s + .08, z, 16, .05, .10, ['#5c8d45', '#79a657']);
    at(5.75, s, z + .04, 0, () => { const c = '#ddd4c0', b = B.paint; ball(b, 0, .042, 0, .034, c, [1, 1.05, .9]); ball(b, 0, .092, .004, .03, c); for (const q of [-1, 1]) { ball(b, q * .044, .097, -.004, .028, c, [1, 1.1, .35]); ball(b, q * .027, .014, .026, .015, c, [1, .9, 1.4]); ball(b, q * .038, .042, .012, .014, c, [.8, 1.6, .9]); } tube(b, [[0, .09, .03], [0, .07, .044], [0, .05, .042], [.004, .04, .05]], .008, c, 8, 6); }); }
  let magMat, garMat, candL, eggMat;
  at(5.30, 0, .74, 0, () => {
    const c = '#6b4227', y1 = .43; box(B.wood, -.46, y1, 0, .46, y1 + .02, .32, c, 1); box(B.wood, -.46, .10, 0, .46, .12, .31, c, 1); for (const x of [-.45, .432]) box(B.wood, x, 0, 0, x + .018, y1, .31, c); box(B.wood, -.13, .12, .004, .13, y1, .012, '#5a2c14');
    for (let i = 0; i < 6; i++) at(-.30 + R(-.015, .015), y1 + .02 + i * .006, .17, R(-.2, .2), () => box(B.paint, -.13, 0, -.1, .13, .0055, .1, pick(['#e9e4d8', '#b8b2a4', '#3a4b5a', '#efece4', '#8c4a3a'])));
    pot(-.06, y1 + .02, .17, .065, .12, '#26272a'); fern(-.06, y1 + .13, .17, 13, .24, ['#4f8a3c', '#67a04c', '#3f7634']);
    at(.19, y1 + .021, .02, .04, () => { box(B.paint, -.155, 0, -.002, .155, .31, .002, '#20262c'); pic('requiem', 0, .155, .0026, .31, .31); }, -.045); // пластинка у экрана батареи (IMG_4091)
    at(.19, y1 + .02, .19, .5, () => { const c = '#ece8de', b = B.shiny; ball(b, 0, .055, 0, .034, c, [1, .95, 1.35]); ball(b, 0, .078, .048, .024, c); for (const q of [-1, 1]) { ball(b, q * .024, .08, .040, .02, c, [.35, 1.1, .9], 8); for (const z of [-.024, .026]) cyl(b, q * .018, 0, z, .011, .012, .04, c, 8); } tube(b, [[0, .078, .066], [0, .055, .082], [0, .035, .083], [0, .028, .094]], .007, c, 10, 6); }); // белый слоник
    // розовая лампа
    cyl(B.paint, .35, y1 + .02, .12, .042, .05, .075, '#c9c4c4', 16); const mb = new SB(); lathe(mb, .35, y1 + .095, .12, [[.042, 0], [.05, .04], [.046, .085], [.02, .11], [0, .113]], '#fff', 16); magMat = lampMat('#8a4a6c', '#ff1fae'); one(mb, magMat);
    act(wp(.35, .5, .3), () => state.magenta ? 'Turn off the pink lamp' : 'Turn on the pink lamp', () => { state.magenta = !state.magenta; ctx.emit('state'); }, 1.3);
    // старые плёночные фотоаппараты и журналы
    for (const [x, r] of [[-.29, .1], [.27, -.2]]) at(x, .12, .2, r, () => { rb(B.paint, -.07, 0, -.022, .07, .075, .022, .008, '#1d1c1d', 1); box(B.shiny, -.066, .06, -.018, .066, .082, .018, '#a7a59f'); rb(B.shiny, -.02, .08, -.016, .02, .098, .016, .004, '#a7a59f', 1); put(B.shiny, new THREE.CylinderGeometry(.027, .03, .04, 16), 0, .038, .04, '#2a2a2c', [HP, 0, 0]); put(B.shiny, new THREE.CylinderGeometry(.02, .02, .002, 14), 0, .038, .061, '#5b6f80', [HP, 0, 0]); tube(B.paint, [[-.07, .06, 0], [-.11, .02, .04], [-.04, .004, .09], [.06, .004, .085], [.11, .02, .04], [.07, .06, 0]], .003, '#2b1c14', 14, 4); });
    for (let i = 0; i < 5; i++) box(B.paint, -.11, .12 + i * .012, .05, .11, .131 + i * .012, .26, pick(BK));
    // гирлянда по полу и за батареей
    const gb = new SB(); for (let i = 0; i < 64; i++) { const t = i / 63, w = t < .2 ? [-.60 + R(.03), .64 * (1 - t / .2) + .03, -.02] : t > .8 ? [.56 + R(.03), .64 * ((t - .8) / .2) + .03, -.02] : [-.6 + (t - .2) / .6 * 1.16, .03 + .02 * Math.sin(i * 1.7), .02 + .05 * Math.sin(i * 2.3)]; put(gb, new THREE.OctahedronGeometry(.012, 0), ...w, '#fff'); } garMat = lampMat('#e9dcc0', '#ffc65c'); one(gb, garMat);
    tube(B.paint, [[-.6, .66, -.02], [-.59, .3, -.02], [-.58, .03, -.02], [-.2, .025, .04], [.2, .025, -.01], [.56, .03, -.02], [.57, .4, -.02], [.575, .66, -.02]], .0018, '#cdbf9a', 40, 3);
    act(wp(-.45, .15, .35), () => state.garland ? 'Turn off the garland' : 'Light the garland', () => { state.garland = !state.garland; ctx.emit('state'); }, 1.3);
  });
  col(4.84, 5.76, 0, .45, .70, 1.06);
  // глиняный подсвечник-яйцо на журнальном столике и красная свеча
  let candle = false, flame;
  at(5.85, .49, 3.63, .7, () => {
    const p = []; for (let i = 0; i <= 22; i++) { const t = i / 22, r = .052 * Math.sin(Math.min(1, t * .93 + .16) * PI) ** .62 * (1 - .2 * t) + (i % 2 ? .0016 : 0); p.push([Math.max(r, .006), t * .145]); } p.unshift([0, 0]); lathe(B.paint, 0, 0, 0, p, '#6a5148', 20);
    const eb = new SB(); for (const [a, y] of [[0, .062], [.42, .062], [-.42, .062], [0, .087], [0, .037]]) put(eb, new THREE.SphereGeometry(.0085, 8, 6), Math.sin(a) * .047, y, Math.cos(a) * .047, '#fff', undefined, [1, 1, .5]); eggMat = lampMat('#1a100c', '#ff8a1e'); one(eb, eggMat);
    cyl(B.paint, .21, 0, .03, .030, .031, .12, '#b3201f', 18); rod(B.paint, [.21, .118, .03], [.21, .13, .03], .0015, '#1b1512');
    flame = new THREE.Mesh(new THREE.PlaneGeometry(.034, .062).translate(0, .025, 0), live(`void main(){ vec2 p=vec2((vUv.x-.5)*2.,vUv.y); p.x+=.30*p.y*p.y*(noise(vec2(t*3.1,p.y*1.5-t*2.2),vec2(4096.))-.5)*2.; float h=.86+.12*noise(vec2(t*5.,3.),vec2(4096.)), y=(p.y-.08)/h, w=.42*sqrt(max(y,0.))*pow(max(1.-y,0.),.75)*1.7;
        float b=smoothstep(w,w*.35,abs(p.x))*step(0.,y)*step(y,1.), core=smoothstep(.0,.45,y); vec3 c=mix(vec3(.10,.22,.9),mix(vec3(1.,.42,.06),vec3(1.,.83,.42),smoothstep(w,.0,abs(p.x))),core)*b*(core*2.2+.5); c+=vec3(1.,.45,.10)*.10*exp(-7.*length(vec2(p.x,p.y-.42)));
        gl_FragColor=vec4(c*smoothstep(1.,.75,abs(vUv.x-.5)*2.)*smoothstep(1.,.9,vUv.y)*smoothstep(0.,.06,vUv.y),1.);
        #include <colorspace_fragment>
      }`, {}, FX)); flame.position.copy(wp(.21, .128, .03)); flame.visible = false; scene.add(flame);
    candL = light(wp(.12, .20, .03), '#ff9a3c', .16, 'common', { size: .15 });
    act(wp(.1, .1, .03), () => candle ? 'Blow out the candles' : 'Light the candles', () => { candle = !candle; flame.visible = candle; candL({ on: candle }); eggMat.emissiveIntensity = candle ? 2.4 : 0; }, 1.3);
  });
  // ---------- люстра: латунь и три ламповых стекла ----------
  const LC = LAMPS.find(l => l.room === 'common'), LK = LAMPS.find(l => l.room === 'kitchen'); let comMat, kitMat;
  at(LC.x, ceilH(LC.z), LC.z, .5, () => {
    const G = '#a8772c', cb = new SB(); lathe(B.shiny, 0, -.05, 0, [[0, .05], [.05, .05], [.045, .03], [.012, 0], [0, 0]], G, 16); for (let i = 0; i < 6; i++) put(B.shiny, new THREE.TorusGeometry(.011, .0028, 4, 8), 0, -.062 - i * .019, 0, G, [0, i % 2 ? HP : 0, 0], [.75, 1.1, 1]);
    lathe(B.shiny, 0, -.46, 0, [[0, 0], [.012, .008], [.02, .03], [.01, .05], [.03, .075], [.036, .11], [.016, .14], [.01, .2], [.018, .24], [.007, .28], [0, .285]], G, 14);
    for (let k = 0; k < 3; k++) at(0, 0, 0, k * PI * 2 / 3, () => { tube(B.shiny, [[.02, -.37, 0], [.08, -.43, 0], [.15, -.42, 0], [.19, -.37, 0]], .006, G, 14, 6); lathe(B.shiny, .19, -.42, 0, [[0, 0], [.012, .01], [.03, .035], [.034, .06], [.022, .08], [.03, .095], [.03, .1], [0, .1]], G, 14);
      lathe(cb, .19, -.32, 0, [[.026, 0], [.05, .03], [.056, .055], [.046, .085], [.028, .105], [.028, .125], [.04, .15], [.047, .165]], '#fff', 18); ball(cb, .19, -.268, 0, .022, '#fff', [1, 1.3, 1], 8); });
    comMat = lampMat('#f4ead6', '#ffc27a', { transparent: true, opacity: .72, depthWrite: false }); one(cb, comMat);
  });

  // =====================================================================  КУХНЯ
  const W = '#e6e6e1', GAP = '#4c4b47', TOP = .88, UB = 1.42, UT = 2.66;
  // верх шкафов идёт вдоль скошенного потолка, щель 3 см
  const fit = fn => { const n = [B.shiny, B.paint].map(b => b.p.length); fn(); [B.shiny, B.paint].forEach((b, i) => { for (let k = n[i]; k < b.p.length; k += 3) if (b.p[k + 1] > YF + UT - .012) b.p[k + 1] += ceilH(b.p[k + 2]) - .03 - UT; }); };
  const front = (x0, y0, x1, y1, z, c = W) => { box(B.shiny, x0 + .0022, y0 + .0022, z, x1 - .0022, y1 - .0022, z + .018, c); };
  let flames, burn = false, hobL; const pump = { on: 0 };
  at(1.485, 0, 2.41, HP, () => { // стена плиты: x вправо к окну, z от стены
    const D = .56; box(B.paint, 0, .0, .0, 1.88, .08, D - .05, '#cfcfca'); box(B.paint, 0, .08, 0, 1.23, .845, D, GAP); front(0, .09, .63, .46, D); front(0, .463, .63, .84, D);
    box(B.shiny, .63, .09, D, 1.23, .20, D + .018, W); box(B.paint, .64, .20, D - .1, 1.22, .24, D + .004, '#25262a'); box(B.shiny, .632, .245, D - .05, 1.228, .84, D + .016, '#d5d7d8'); pic('oven', .93, .543, D + .0175, .592, .592); tube(B.shiny, [[.68, .665, D + .016], [.69, .67, D + .05], [1.17, .67, D + .05], [1.18, .665, D + .016]], .009, '#e2e4e5', 14, 6);
    rb(B.shiny, -.595, .845, 0, 1.23, TOP, D + .035, .004, '#eeeeea', 1);
    // фартук и верх
    pic('marble', .315, 1.15, .004, 1.83, .54, undefined, B.tile); fit(() => { box(B.paint, -.6, UB, 0, 1.23, UT, .30, GAP); front(-.27, UB, .13, UT, .30); front(.13, UB, .55, UT, .30); front(.55, UB, 1.23, UT, .30); });
    // варочная панель
    const h = TOP; rb(B.shiny, .65, h, .05, 1.21, h + .008, .53, .003, '#dfe1e2', 1); const br = [[.79, .17], [1.07, .17], [.79, .40], [1.07, .40]];
    for (const [x, z] of br) { cyl(B.paint, x, h + .008, z, .035, .042, .012, '#1b1b1d', 16); for (let k = 0; k < 4; k++) at(x, h + .032, z, k * HP + PI / 4, () => { box(B.paint, .02, -.004, -.004, .105, .004, .004, '#161618'); box(B.paint, .097, -.024, -.004, .105, .004, .004, '#161618'); }); put(B.paint, new THREE.TorusGeometry(.10, .004, 4, 20), x, h + .03, z, '#161618', [HP, 0, 0]); }
    for (let i = 0; i < 4; i++) cyl(B.shiny, .90 + i * .035, h + .008, .505, .011, .012, .014, '#9a9d9f', 10);
    const pan = (x, z, r, c, a) => { lathe(B.paint, x, h + .037, z, [[0, 0], [r * .8, 0], [r, .042], [r * .96, .042], [r * .78, .005], [0, .005]], c, 22); at(x, h + .07, z, a, () => rod(B.paint, [r * .95, 0, 0], [r + .17, .02, 0], .009, '#1c1c1e', .012)); }; pan(.79, .17, .115, '#1f1f22', -2.5); pan(1.07, .17, .11, '#d9d4c4', -1.35);
    const fb = new SB(); for (const [x, z] of [br[2], br[3]]) put(fb, new THREE.CylinderGeometry(.070, .040, .034, 36, 1, true), x, h + .026, z, '#fff', undefined, 1, { uv: 1 });
    flames = one(fb, live(`void main(){ float a=vUv.x*22., k=floor(a), f=abs(fract(a)-.5)*2., y=vUv.y, h=.72+.28*noise(vec2(k*3.7,t*9.),vec2(4096.)), w=(1.-y/h); float b=smoothstep(w,w*.3,f)*step(y,h); vec3 c=mix(vec3(.05,.16,1.),vec3(.30,.62,1.),smoothstep(.25,.0,f)*(1.-y))*b*(1.7-y); c+=vec3(.03,.08,.5)*smoothstep(.35,.0,y);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`, {}, FX)); flames.visible = false; hobL = light(wp(.93, 1.0, .40), '#2f5cff', .34, 'kitchen', { size: .2 });
    act(wp(.93, .95, .55), () => burn ? 'Turn off the burners' : 'Light the burners', () => { burn = !burn; flames.visible = burn; hobL({ on: burn }); }, 1.3);
    for (const x of [.42, .50]) { box(B.shiny, x, 1.0, .004, x + .076, 1.076, .012, '#efefec'); put(B.paint, new THREE.CylinderGeometry(.02, .02, .002, 12), x + .038, 1.038, .013, '#c4c4be', [HP, 0, 0]); }
    // колонна у окна с нишей
    const a = 1.232, b = 1.878; fit(() => { box(B.shiny, a, .08, 0, a + .018, UT, .575, W); box(B.shiny, b - .018, .08, 0, b, UT, .575, W); box(B.paint, a + .018, .08, 0, b - .018, .86, .55, GAP); front(a, .09, b, .872, .557); box(B.shiny, a + .018, .86, 0, b - .018, .88, .575, W); box(B.paint, a + .018, 1.34, 0, b - .018, UT - .004, .55, GAP); front(a, 1.335, b, 2.227, .557); front(a, 2.23, b - .18, UT - .004, .557); front(b - .18, 2.23, b, UT - .004, .557); box(B.paint, a + .018, .88, .0, b - .018, 1.34, .006, '#e4e4de'); });
    // в нише белая микроволновка, сверху банки (IMG_9269)
    rb(B.shiny, 1.30, .885, .13, 1.80, 1.135, .47, .008, '#efefeb', 1); box(B.shiny, 1.315, .90, .47, 1.62, 1.12, .474, '#111215'); box(B.shiny, 1.33, .95, .474, 1.60, 1.10, .475, '#1f2125'); for (const y of [.95, 1.05]) put(B.shiny, new THREE.CylinderGeometry(.023, .025, .016, 14), 1.71, y, .478, '#d9dbda', [HP, 0, 0]); // микроволновка (IMG_9269)
    jar(1.40, 1.135, .30, .035, .08, '#b3201f', '#7a4b26'); cyl(B.paint, 1.50, 1.135, .28, .034, .034, .09, '#b32a2c'); cyl(B.paint, 1.59, 1.135, .30, .03, .03, .07, '#5a2440'); rb(B.paint, 1.64, 1.135, .20, 1.73, 1.20, .32, .004, '#4a6b45', 1);
    at(.40, TOP, .30, 0, () => { const K = '#1b1c20'; cyl(B.shiny, 0, 0, 0, .078, .08, .02, K, 20); lathe(B.glass, 0, .02, 0, [[.072, 0], [.078, .05], [.07, .12], [.058, .165]], '#c9dde0', 20); cyl(B.glass, 0, .025, 0, .07, .07, .08, '#8fc3dd', 18); lathe(B.shiny, 0, .18, 0, [[.06, 0], [.05, .016], [.012, .022], [.01, .034], [0, .034]], K, 18); tube(B.shiny, [[.05, .19, 0], [.105, .185, 0], [.115, .11, 0], [.075, .035, 0]], .011, K, 14, 6); pump.p = wp(0, .22, 0); });
    act(wp(.40, 1.0, .40), () => pump.on > 0 ? 'Kettle is boiling…' : 'Put the kettle on', () => { if (pump.on <= 0) pump.on = 12; }, 1.2);
    // свет под шкафом
  });
  col(1.48, 2.08, 0, .88, 1.18, 3.01); col(1.48, 2.08, 0, 2.68, .51, 1.18); col(1.48, 1.80, 1.42, 2.72, 1.18, 3.01);
  const ledB = new SB(); let ledL;
  at(3.20, 0, 3.005, PI, () => { // стена мойки: x вправо к углу
    const D = .56, E = 1.72 - .56; box(B.paint, .018, .08, 0, .615, .845, D, GAP); box(B.paint, .615, .08, 0, 1.105, .695, D, GAP); box(B.paint, .615, .695, .505, 1.105, .845, D, GAP); box(B.paint, 1.105, .08, 0, E, .845, D, GAP); box(B.paint, .03, 0, 0, E, .08, D - .05, '#cfcfca'); box(B.shiny, 0, .0, 0, .018, .845, D + .018, W); front(.018, .09, .60, .34, D); front(.018, .343, .60, .59, D); front(.018, .593, .60, .84, D); front(.60, .09, E - .02, .84, D);
    const s0 = .62, s1 = 1.10, s2 = 1.119; for (const q of [[0, .845, 0, s0, TOP, D + .035], [s1, .845, 0, s2, TOP, D + .035], [s0, .845, 0, s1, TOP, .09], [s0, .845, .50, s1, TOP, D + .035]]) box(B.shiny, ...q, '#eeeeea');
    const sk = '#f1ece0'; for (const q of [[s0, TOP, .08, s1, TOP + .008, .10], [s0, TOP, .49, s1, TOP + .008, .51], [s0, TOP, .10, s0 + .02, TOP + .008, .49], [s1 - .02, TOP, .10, s1, TOP + .008, .49], [s0, .70, .09, s1, .715, .50], [s0, .71, .09, s0 + .012, TOP, .50], [s1 - .012, .71, .09, s1, TOP, .50], [s0, .71, .09, s1, TOP, .102], [s0, .71, .488, s1, TOP, .50]]) box(B.shiny, ...q, sk);
    cyl(B.shiny, .86, .715, .3, .03, .03, .004, '#9fa2a4', 14); cyl(B.shiny, .86, TOP + .008, .085, .024, .026, .05, '#c9cccd', 14); tube(B.shiny, [[.86, TOP + .05, .085], [.86, TOP + .16, .10], [.86, TOP + .18, .18], [.86, TOP + .14, .25]], .011, '#c9cccd', 14, 8); rod(B.shiny, [.86, TOP + .06, .085], [.93, TOP + .10, .09], .006, '#c9cccd');
    pic('marble', .90, 1.15, .004, 1.63, .54, undefined, B.tile); fit(() => { box(B.paint, .08, UB, 0, 1.40, UT, .32, GAP); box(B.shiny, .06, UB, 0, .08, UT, .338, W); front(.08, UB, .66, UT, .32); front(.66, UB, 1.05, UT, .32); front(1.05, UB, 1.40, UT, .32); });
    box(ledB, .62, UB - .016, .05, 1.38, UB - .002, .075, '#fff'); ledL = light(wp(1.0, UB - .07, .11), '#f3f1ff', .5, 'kitchen', { half: .36, size: .14, fill: .3, on: true }); act(wp(1.0, 1.25, .2), () => state.counterLight ? 'Turn off the counter light' : 'Turn on the counter light', () => { state.counterLight = !state.counterLight; ctx.emit('state'); }, 1.2); // лента под шкафом над мойкой (IMG_3117)
    // мелочи
    at(.60, TOP, .05, 0, () => rb(B.paint, -.16, 0, 0, -.02, .25, .012, .005, '#b3242a', 1), -.2); // красная доска
    for (let i = 0; i < 5; i++) put(B.shiny, new THREE.CylinderGeometry(.095, .06, .012, 22), 1.284 + i * .032, TOP + .1075, .17, ['#f2f0ea', '#dfe3e6', '#c56a78', '#f2f0ea', '#8fb0b8'][i], [0, 0, -1.35]);
    for (const z of [.10, .24]) { for (const y of [.010, .035]) rod(B.shiny, [1.24, TOP + y, z], [1.50, TOP + y, z], .003, '#b9bcbe'); for (const x of [1.24, 1.50]) rod(B.shiny, [x, TOP, z], [x, TOP + .036, z], .003, '#b9bcbe'); } for (let i = 0; i < 9; i++) rod(B.shiny, [1.24 + i * .032, TOP + .012, .10], [1.24 + i * .032, TOP + .012, .24], .002, '#b9bcbe', .002, 4);
    lathe(B.paint, 1.16, TOP, .13, [[0, 0], [.03, 0], [.03, .12], [.012, .15], [.012, .165], [0, .165]], '#f3f0e6', 14); cyl(B.paint, 1.16, TOP + .035, .13, .0308, .0308, .065, '#f0c21e', 14); cyl(B.paint, 1.16, TOP + .165, .13, .012, .012, .022, '#e77a24', 10); // Fairy
    cyl(B.shiny, 1.18, TOP, .06, .036, .034, .12, '#a9acae', 14); for (let i = 0; i < 6; i++) { const a = i * 1.05; rod(B.shiny, [1.18, TOP + .02, .06], [1.18 + Math.cos(a) * .04, TOP + .27 + R(.05), .06 + Math.sin(a) * .02], .003, pick(['#c9cccd', '#26262a', '#a06a3a'])); ball(B.shiny, 1.18 + Math.cos(a) * .042, TOP + .29, .06 + Math.sin(a) * .02, .017, pick(['#c9cccd', '#26262a', '#a06a3a']), [1, 1.4, .3], 8); }
    for (const [r, c, y] of [[.058, '#26262a', 0], [.062, '#6a9a3c', .016], [.066, '#3a8aa0', .032], [.07, '#c79a3a', .048]]) lathe(B.shiny, 1.62, TOP + y, .22, [[0, 0], [r * .5, 0], [r, .045], [r * .94, .045], [r * .45, .006], [0, .006]], c, 18);
    // кружка I ♥ GIRLS
    at(.14, TOP, .45, .5, () => { put(B.print, new THREE.CylinderGeometry(.042, .040, .095, 28, 1, true), 0, .048, 0, '#fff', undefined, 1, { cell: CELL.mug }); cyl(B.shiny, 0, .001, 0, .039, .039, .086, '#5a3520', 20); put(B.shiny, new THREE.TorusGeometry(.027, .006, 6, 12, PI), .04, .05, 0, '#f7f5f0', [0, 0, -HP]); });
    rb(B.wood, .26, TOP, .33, .57, TOP + .018, .535, .005, '#b07c48', 1); at(.40, TOP + .018, .43, 1.1, () => { box(B.shiny, -.012, 0, -.02, .012, .002, .11, '#c9cccd'); rb(B.paint, -.010, 0, -.12, .010, .013, -.02, .004, '#3a2418', 1); });
    for (const [x, z, a] of [[.34, .40, .5], [.47, .47, 1.9], [.49, .41, 1.5]]) at(x, TOP + .021, z, a, () => { rod(B.shiny, [0, 0, -.08], [0, .002, .05], .003, '#c9cccd', .0022); ball(B.shiny, 0, .001, .066, .017, '#c9cccd', [.75, .15, 1.2], 8); }); // доска с приборами
    // гейзерная кофеварка и колонка
    at(.44, TOP, .22, .4, () => { const c = '#3a3b3f'; lathe(B.shiny, 0, 0, 0, [[0, 0], [.045, 0], [.038, .075], [.034, .085], [.044, .15], [.04, .158], [.01, .175], [.008, .19], [0, .19]], c, 8); tube(B.shiny, [[.036, .145, 0], [.075, .145, 0], [.075, .09, 0]], .007, '#17171a', 8, 5); });
    rb(B.paint, .08, TOP, .30, .16, TOP + .075, .34, .015, '#1b1b1e', 2); rb(B.leaf, .10, TOP, .09, .27, TOP + .085, .19, .04, '#a8713c', 2);
  });
  col(2.04, 3.21, 0, .88, 2.41, 3.01);
  // ведро у тумбы, перед нишей холодильника
  lathe(B.paint, 3.345, 0, 2.74, [[0, 0], [.085, 0], [.115, .24], [.12, .24], [.12, .25], [.108, .25], [.08, .01], [0, .01]], '#2f55a4', 18); leafy(3.345, .16, 2.74, 12, .06, .1, ['#5c7d3a', '#7f9a52']);
  // ---------- холодильник ----------
  let fr, frT = 0, frIn, frL;
  at(3.83, 0, 3.59, PI, () => {
    const w = .29, H = 1.72, D = .51, c = '#e9ebe9'; for (const q of [[-w, .03, 0, -w + .03, H, D], [w - .03, .03, 0, w, H, D], [-w, H - .04, 0, w, H, D], [-w, .60, 0, w, .68, D], [-w + .03, .68, 0, w - .03, H - .04, .03]]) box(B.shiny, ...q, c); box(B.shiny, -w, .03, 0, w, .60, D, c); box(B.paint, -w + .02, 0, .04, w - .02, .03, D, '#2a2a2c');
    rb(B.shiny, -w, .035, D + .004, w, .615, D + .06, .008, c, 1); box(B.paint, -w + .006, .04, D, w - .006, .61, D + .005, '#cdbb86'); box(B.paint, -w + .002, .615, D, w - .002, .655, D + .034, '#c9cbc9'); { const g = new THREE.Shape([[-.262, .653], [.165, .653], [.150, .618], [-.247, .618]].map(q => new THREE.Vector2(...q))); put(B.paint, new THREE.ExtrudeGeometry(g, { depth: .018, bevelEnabled: false }), 0, 0, D + .033, '#141416'); }
    const ib = new SB(), P = (g, x, y, z, k, r, s) => put(ib, g, x, y, z, k, r, s, { cell: CELL.white }), bx = (a, b, e, f, g, h, k) => P(new THREE.BoxGeometry(f - a, g - b, h - e), (a + f) / 2, (b + g) / 2, (e + h) / 2, k);
    bx(-w + .03, .68, .03, w - .03, H - .04, .034, '#fff'); bx(-w + .03, .68, .03, -w + .034, H - .04, D - .01, '#f4f8f8'); bx(w - .034, .68, .03, w - .03, H - .04, D - .01, '#f4f8f8'); for (const y of [.69, .98, 1.24, 1.52]) bx(-w + .034, y, .04, w - .034, y + .008, D - .10, '#cfe0e2'); bx(-w + .04, .70, D - .11, 0 - .005, .92, D - .105, '#d9e6e8'); bx(.005, .70, D - .11, w - .04, .92, D - .105, '#d9e6e8');
    P(new THREE.LatheGeometry([[0, 0], [.05, 0], [.085, .075], [.09, .075]].map(q => new THREE.Vector2(...q)), 18), .08, 1.248, .3, '#b9bdbf'); P(new THREE.SphereGeometry(.034, 10, 8), -.12, 1.02, .32, '#f0d22c', undefined, [1, 1, 1.25]); P(new THREE.SphereGeometry(.07, 12, 8), .02, 1.03, .28, '#5fae62', undefined, [1.2, .7, 1]); P(new THREE.CylinderGeometry(.02, .02, .17, 8), -.1, 1.27, .3, '#3f6b33', [0, .4, HP]); P(new THREE.SphereGeometry(.06, 10, 8), .14, .77, .3, '#8a2f3c'); P(new THREE.SphereGeometry(.07, 10, 8), -.13, .77, .3, '#5fae62'); P(new THREE.CylinderGeometry(.045, .045, .11, 14), .12, 1.05, .22, '#7a4b26');
    frIn = one(ib, indoor(std({ map: AT, side: 2, emissive: '#e6f4ff', emissiveMap: AT, emissiveIntensity: 0 }))); frIn.receiveShadow = false; frL = light(wp(0, 1.35, D + .12), '#eaf6ff', .3, 'kitchen');
    const db = new SB(), keep = top; top = new THREE.Matrix4(); const dH = H - .655; // дверь: ось справа
    put(db, new RoundedBoxGeometry(2 * w, dH, .055, 1, .008), -w, dH / 2, .0275, c, undefined, 1, { cell: CELL.w2 }); pic('fridge', -w, dH / 2, .0553, 2 * w - .012, dH - .012, undefined, db); put(db, new THREE.BoxGeometry(2 * w - .012, dH - .012, .006), -w, dH / 2, -.002, '#cdbb86', undefined, 1, { cell: CELL.w2 }); // пожелтевший уплотнитель
    for (const y of [.18, .52, .82]) { put(db, new THREE.BoxGeometry(.48, .07, .004), -w, y, -.085, '#dfe9ea', undefined, 1, { cell: CELL.w2 }); put(db, new THREE.BoxGeometry(.48, .004, .085), -w, y - .035, -.042, '#dfe9ea', undefined, 1, { cell: CELL.w2 }); }
    put(db, new THREE.CylinderGeometry(.036, .036, .2, 12), -w - .12, .27, -.045, '#f3f1ea', undefined, 1, { cell: CELL.w2 }); put(db, new THREE.CylinderGeometry(.018, .018, .03, 10), -w - .12, .385, -.045, '#2457b8', undefined, 1, { cell: CELL.w2 }); put(db, new THREE.CylinderGeometry(.036, .036, .08, 12), -w + .06, .21, -.045, '#b3201f', undefined, 1, { cell: CELL.w2 }); top = keep;
    fr = one(db, M.big, true); fr.matrixAutoUpdate = true; ctx.fridge = fr; /* дверца: на неё вешает рисунки comics.js */ fr.position.copy(wp(w, .655, D + .004)); fr.rotation.set(0, PI, 0);
    { const fb = new SB(); pic('frz', 0, .325, D + .0604, 2 * w - .012, .568, undefined, fb); one(fb, M.big).name = 'common:freezer'; }
    // бумага и магниты: всё висит на дверце и едет вместе с ней
    { const { t, cell } = paperTex(), U = .0005, k2 = top; top = new THREE.Matrix4(); const pb = new SB(), mb = new SB(), gb = new SB(), vb = new SB(), lay = [], Z = .0557;
      const inside = (s, x, y, e = 4) => { const c = Math.cos(s[5]), n = Math.sin(s[5]), a = x - s[1], b = y - s[2], u = a * c + b * n, v = b * c - a * n; return u > -e && v > -e && u < s[3] + e && v < s[4] + e; };
      SHEETS.forEach((s, i) => { const [n, X, Y, sw, sh, rot, , a, b, c1, d] = s; let l = 1; for (let j = 0; j < i; j++) { const o = SHEETS[j]; if (o[1] < X + sw && X < o[1] + o[3] && o[2] < Y + sh && Y < o[2] + o[4]) l = Math.max(l, lay[j] + 1); } lay[i] = l; const cs = Math.cos(rot), sn = Math.sin(rot), crease = n === 'tissue' ? .0028 : n === 'cloth' || n === 'fold' ? .0008 : .0003, ph = R(9);
        surf(pb, 10, 10, (u, v) => { const p = u * sw, q = (1 - v) * sh, w3 = t => t * t * t, up = (a * w3((1 - u) * v) + b * w3(u * v) + c1 * w3((1 - u) * (1 - v)) + d * w3(u * (1 - v))) * .0027 + crease * (1 + Math.sin(u * 9 + v * 5 + ph) * Math.sin(v * 11 - u * 4 + ph)); const gx = X + p * cs - q * sn, gy = Y + p * sn + q * cs; let pin = 1; for (const m of MAGS) pin = Math.min(pin, Math.max(0, Math.min(1, (Math.hypot(m[0] - gx, m[1] * V86 - gy) - m[2] - 16) / 50))); for (let j = i + 1; j < SHEETS.length; j++) if (inside(SHEETS[j], gx, gy, 22)) pin = 0; return [-2 * w + .0001 + gx * U, dH - .001 - gy * U, Z + l * .0005 + up * pin]; }, '#fff', { cell: cell[n] }); });
      for (const [x, yr, r0, c, kind] of MAGS) { const y = yr * V86, r = r0 * U, l = Math.max(0, ...SHEETS.map((s, i) => inside(s, x, y, r0 * .9) ? lay[i] : 0)), px = -2 * w + x * U, py = dH - .001 - y * U, z = Z + l * .0005 + .0002;
        const dome = (b, q, h, c) => put(b, new THREE.LatheGeometry([[.93 * q, 0], [q, .28 * h], [.94 * q, .55 * h], [.74 * q, .82 * h], [.42 * q, .96 * h], [0, h]].map(v => new THREE.Vector2(...v)), kind ? 28 : 20), px, py, z, c, [HP, 0, 0]);
        if (kind === 'v') { dome(vb, r, r * .42, c); put(vb, new THREE.CylinderGeometry(r * .68, r * .68, .001, 18), px, py, z + r * .43, c === '#e2c226' ? '#f0dc6a' : '#c79ad2', [HP, 0, 0]); } else dome(kind === 'g' ? gb : mb, r, r * (kind === 'g' ? .62 : .66), c); }
      // отражение: готовая картинка комнаты, без людей, светится только от настоящего света
      const refl = canvasTex(128, 128, g => { const G = g.createLinearGradient(0, 0, 0, 128); G.addColorStop(0, '#5c5c5c'); G.addColorStop(.18, '#d8d8d8'); G.addColorStop(.55, '#f4f4f4'); G.addColorStop(.72, '#8a8a8a'); G.addColorStop(1, '#2c2c2c'); g.fillStyle = G; g.fillRect(0, 0, 128, 128); g.fillStyle = '#7d7d7d'; g.fillRect(72, 48, 22, 26); g.fillStyle = '#fff'; g.fillRect(75, 51, 7, 20); g.fillRect(84, 51, 7, 20); g.fillStyle = '#2a2a2a'; g.fillRect(26, 44, 12, 26); g.beginPath(); g.ellipse(50, 98, 34, 16, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(88, 32, 5, 0, 7); g.fill(); g.strokeStyle = 'rgba(20,20,20,.6)'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.stroke(); });
      const gm = indoor(std({ map: refl, roughness: .12 })), o0 = gm.onBeforeCompile, key = gm.customProgramCacheKey; gm.onBeforeCompile = (q, rd) => { o0.call(gm, q, rd); q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '{ vec3 V0=normalize(vViewPosition), X0=normalize(vec3(V0.z,0.,-V0.x)), Y0=cross(V0,X0), N0=normalize(vNormal); diffuseColor.rgb*=texture2D(map,vec2(dot(X0,N0),dot(Y0,N0))*.485+.5).rgb; }'); }; gm.customProgramCacheKey = () => key() + ':orb';
      top = k2; for (const [b, m, n] of [[pb, indoor(std({ map: t, side: 2, roughness: .92 })), 'papers'], [mb, indoor(std({ roughness: .2 })), 'magnets'], [gb, gm, 'orb'], [vb, indoor(std({ roughness: .12, transparent: true, opacity: .74 })), 'lilac']]) { const h = one(b, m); h.name = 'common:' + n; fr.add(h); } }
    act(wp(0, 1.2, D + .1), () => frT ? 'Close the fridge' : 'Open the fridge', () => { frT = frT ? 0 : 1; }, 1.4);
    bottle(-.175, H, .37, .036, .29, '#2a1b14'); bottle(-.10, H, .385, .034, .25, '#26241a'); bottle(-.02, H, .36, .034, .27, '#dfe8e4', B.glass); bottle(.20, H, .44, .036, .24, '#dfe8e4', B.glass); jar(.08, H, .28, .045, .16); // ветки сверху
    { let k = 7; const Q = (a, b) => { k = (k * 16807) % 2147483647; return a + k / 2147483647 * (b - a); }, C3 = ['#b3a894', '#a1967f', '#c2b8a6']; // тонкие, спутанные, бледные (видео 23.06.2023); свой счётчик, чтобы не сдвинуть остальную случайность
      for (let i = 0; i < 15; i++) { let p = [.08, H + .03, .28], a = Q(-1.2, 1.2), b = Q(-.5, .5); for (let j = 0; j < 5; j++) { const l = Q(.05, .085), n = [Math.max(-.27, Math.min(.27, p[0] + Math.sin(a) * l)), Math.min(H + .42, p[1] + Math.cos(a) * l), p[2] + b * l]; rod(B.leaf, p, n, .0019 - j * .0002, C3[i % 3], .0016 - j * .0002, 3);
        if (j > 1) for (let q = 0; q < 2; q++) { const t = a + Q(-1.5, 1.5), m = Q(.03, .07); rod(B.leaf, n, [n[0] + Math.sin(t) * m, Math.min(H + .46, n[1] + Math.cos(t) * m * .8), n[2] + Q(-.03, .03)], .0009, C3[(i + q) % 3], .0005, 3); } p = n; a += Q(-.7, .7); } } }
  });
  col(3.54, 4.12, 0, 1.73, 3.02, 3.60);
  // ---------- бирюзовый стол, табуреты ----------
  at(3.765, 0, 1.03, 0, () => {
    const w = .35, d = .43, T = '#1f8f7c'; rb(B.shiny, -w, .735, -d, w, .757, d, .006, T, 1); box(B.paint, -w - .001, .737, -d - .001, w + .001, .741, d + .001, '#e4e0d4'); box(B.paint, -w + .04, .63, -d + .04, w - .04, .735, d - .04, '#e6e1d3'); for (const x of [-w + .06, w - .06]) for (const z of [-d + .06, d - .06]) box(B.paint, x - .024, 0, z - .024, x + .024, .66, z + .024, '#e6e1d3');
    const y = .757; at(.12, y, -.24, .3, () => { jar(0, 0, 0, .055, .15, '#1c1c1e', '#5f7a35'); }); jar(-.05, y, -.30, .042, .12, '#b3242a', '#6b2a20'); jar(-.12, y, .02, .05, .13, '#f0efe9'); bottle(.24, y, -.32, .038, .26, '#cfe0da', B.glass); bottle(.17, y, -.36, .034, .24, '#cfe0da', B.glass); dry(.24, y + .1, -.32, 7, .55, .14);
    at(.02, y, -.12, .7, () => { cyl(B.glass, 0, .01, 0, .043, .043, .15, '#dfe9e6', 16); cyl(B.paint, 0, .012, 0, .039, .039, .07, '#3b2416', 14); for (let k = 0; k < 4; k++) at(0, 0, 0, k * HP, () => rod(B.shiny, [.045, 0, 0], [.045, .16, 0], .003, '#b9bcbe')); cyl(B.shiny, 0, .16, 0, .045, .047, .014, '#b9bcbe', 16); rod(B.shiny, [0, .17, 0], [0, .22, 0], .003, '#b9bcbe'); ball(B.shiny, 0, .225, 0, .012, '#1b1b1d'); tube(B.shiny, [[.045, .15, 0], [.09, .14, 0], [.09, .04, 0], [.045, .03, 0]], .006, '#b9bcbe', 12, 5); }); // френч-пресс
    rb(B.paint, .10, y, .02, .19, y + .15, .09, .003, '#3a8a4c', 1); rb(B.paint, .10, y + .05, .0895, .19, y + .11, .0905, .0004, '#efece4', 1); box(B.paint, .02, y, .14, .20, y + .055, .20, '#b8402c'); lathe(B.shiny, -.16, y, .26, [[0, 0], [.05, 0], [.1, .012], [.1, .016], [.05, .006], [0, .006]], '#f2f0ea', 36); mug(.18, y, .33, '#e3a9a6', 2.4);
    { const jr = (x, z, r, h, lid, f) => { cyl(B.glass, x, y, z, r, r, h, '#dfeae6', 16); cyl(B.glass, x, y + .006, z, r * .92, r * .92, h * .78, '#9aa04a', 14); for (let i = 0; i < f; i++) { const a = i * 2.4, q = r * .5; ball(B.leaf, x + Math.cos(a) * q, y + .035 + (i % 3) * h * .22, z + Math.sin(a) * q, r * .36, i % 4 === 3 ? '#b8862f' : '#6d7f35', [.75, 1.5, .75], 7); } cyl(B.shiny, x, y + h, z, r * .95, r * .95, .016, lid, 16); }; // банка с соленьями
      jr(-.24, -.18, .062, .17, '#c9cccd', 9); cyl(B.shiny, -.02, y, .10, .038, .038, .105, '#c9cccd', 16); cyl(B.paint, -.02, y + .105, .10, .034, .034, .001, '#5b5d60', 14); // банка от консервов
      rb(B.paint, .235, y, -.12, .315, y + .19, -.045, .004, '#f1f0ea', 1); rb(B.paint, .2348, y + .05, -.1202, .3152, y + .13, -.0448, .004, '#3f8f4e', 1); // пакет молока
      const bag = (x, z, w, h, d, c, e) => at(x, y, z, e, () => surf(B.leaf, 14, 8, (u, v) => { const a = u * PI * 2, k = 1 - .55 * v ** 3, f = 1 + .10 * Math.sin(a * 5 + v * 7) * v + .05 * Math.sin(a * 9 - v * 12); return [Math.cos(a) * w * k * f, .002 + h * v, Math.sin(a) * d * (1 - .85 * v ** 2) * f]; }, c)); bag(-.27, -.35, .055, .17, .045, '#3c3a63', .3); bag(.27, .10, .06, .13, .042, '#c9a56a', 1.2);
      const T2 = '#8fb4d6'; at(-.255, y, .08, .04, () => { rb(B.glass, -.070, 0, -.048, .070, .07, .048, .012, T2, 1); rb(B.shiny, -.074, .068, -.052, .074, .080, .052, .006, '#e9eef4', 1); rb(B.leaf, -.058, .008, -.036, .054, .045, .036, .015, '#c98a4a', 1); }); // контейнер
      lathe(B.paint, .07, y, .265, [[0, 0], [.035, 0], [.055, .04], [.051, .04], [.033, .005], [0, .005]], '#a3536a', 18); } // миска
  });
  col(3.41, 4.14, 0, .757, .59, 1.46);
  const stool = (x, z, a) => at(x, 0, z, a, () => { const W = '#eceae3'; rb(B.paint, -.165, .425, -.165, .165, .447, .165, .006, W, 1); rb(B.leaf, -.15, .447, -.15, .15, .462, .15, .007, '#b9b7b1', 1); for (const q of [-1, 1]) { for (const b of [-1, 1]) rod(B.paint, [q * .155, 0, b * .155], [q * .135, .426, b * .135], .017, W, .019, 4); box(B.paint, q * .137 - .008, .365, -.125, q * .137 + .008, .425, .125, W); box(B.paint, -.125, .365, q * .137 - .008, .125, .425, q * .137 + .008, W); } }); // белые деревянные (IMG_3410, IMG_4091)
  stool(3.19, 1.02, .12); stool(3.72, 1.30, .05); col(3.02, 3.36, 0, .465, .85, 1.19);
  // стена и подоконник
  at(4.137, 1.93, 1.02, -HP, () => { put(B.shiny, new THREE.CylinderGeometry(.155, .15, .03, 40), 0, 0, .016, '#f7f7f4', [HP, 0, 0]); put(B.shiny, new THREE.TorusGeometry(.147, .0105, 8, 44), 0, 0, .034, '#fbfbf8'); put(B.print, new THREE.CircleGeometry(.139, 40), 0, 0, .0315, '#e9e9e4', undefined, 1, { cell: CELL.clock }); });
  const hands = [[.075, .005], [.115, .0035]].map(([l, w]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * 2, l, .002).translate(0, l / 2 - .012, 0), new THREE.MeshBasicMaterial({ color: '#2a2a2c' })); const h = new THREE.Group(); h.position.set(4.137 - .037, YF + 1.93, 1.02); h.rotation.y = -HP; h.add(m); scene.add(h); return m; });
  at(3.72, 1.50, .513, 0, () => { box(B.paint, -.15, -.19, 0, .15, .19, .014, '#f4f3ef'); pic('seize', 0, 0, .0145, .27, .35); });
  const water = (x, y, z, full, pumpOn, c = '#4f9fd8', hn) => { if (hn) tube(B.paint, [[x - .055, y + .345, z], [x - .06, y + .40, z + .03], [x, y + .425, z + .055], [x + .06, y + .40, z + .03], [x + .055, y + .345, z]], .009, hn, 14, 6); lathe(B.glass, x, y, z, [[0, 0], [.125, 0], [.135, .02], [.135, .09], [.128, .10], [.135, .11], [.135, .20], [.128, .21], [.135, .22], [.13, .29], [.05, .35], [.032, .37], [.032, .42]], c, 22); if (full) cyl(B.glass, x, y + .01, z, .126, .126, full, '#2f7fc4', 20); cyl(B.shiny, x, y + .40, z, .036, .036, .035, '#2457b8', 14); if (pumpOn) { cyl(B.shiny, x, y + .43, z, .045, .034, .07, '#3a6cd0', 14); cyl(B.shiny, x, y + .50, z, .04, .045, .05, '#e9eef4', 14); tube(B.shiny, [[x, y + .46, z], [x + .07, y + .47, z + .02], [x + .09, y + .42, z + .03]], .008, '#e9eef4', 8, 6); } };
  { const s = SILL; water(2.42, s, .405, .24, 1); aloe(2.68, s, .36, .04, .07, '#8f4a2c', 8, .1); pot(2.86, s, .40, .05, .09, '#1f2022'); fern(2.86, s + .085, .40, 14, .15, ['#5f9a45', '#4a8038']); cyl(B.paint, 3.05, s, .36, .03, .024, .075, '#b58a5c', 14); cyl(B.paint, 3.05, s + .075, .36, .031, .031, .008, '#efece4', 14); water(2.28, 0, .86, .26, 0, '#2a6496'); water(2.305, 0, 1.145, .20, 0, '#2a6496', '#3aa88c'); col(2.14, 2.44, 0, .42, .72, 1.28); }
  // полотенца на крючке между колонной и окном (IMG_9269)
  { const hang = (b, x, z, w, y0, y1, c, o) => surf(b, 26, 6, (u, v) => { const k = .45 + .55 * (1 - v) ** .6; return [x + (u - .5) * w * k + .004 * Math.sin(v * 7), y0 + (y1 - y0) * v - .03 * Math.abs(u - .5) * (1 - v), z + .009 * Math.sin(u * 20 + v * 2), ...(o ? [u, v] : [])]; }, c, o); hang(B.leaf, 2.122, .530, .115, .79, 1.36, '#c9a3a0'); hang(B.print, 2.128, .553, .115, .92, 1.36, '#c9d0d8', { cell: CELL.throwC }); rod(B.shiny, [2.125, 1.365, .511], [2.125, 1.372, .565], .004, '#c3c6c8'); }
  // люстра кухни: хром и три плафона
  at(LK.x, ceilH(LK.z), LK.z, .3, () => { const K = '#c3c6c8', kb = new SB(); cyl(B.shiny, 0, -.035, 0, .10, .095, .035, K, 28); cyl(B.shiny, 0, -.06, 0, .03, .03, .03, K, 14); for (let k = 0; k < 3; k++) at(0, 0, 0, k * PI * 2 / 3, () => { rod(B.shiny, [.03, -.04, 0], [.075, -.10, 0], .008, K); at(.08, -.105, 0, 0, () => { cyl(B.shiny, 0, -.02, 0, .018, .022, .035, K, 12); lathe(kb, 0, -.12, 0, [[.052, 0], [.043, .025], [.036, .06], [.024, .095], [.018, .1]], '#fff', 16); ball(kb, 0, -.075, 0, .022, '#fff', [1, 1.3, 1], 8); }, 0, .45); }); kitMat = lampMat('#f1efe8', '#ffe0b0', { transparent: true, opacity: .85 }); kb.p.push(...ledB.p); { const k = kb.p.length / 3 - ledB.p.length / 3; for (const a of ['n', 't', 'c']) kb[a].push(...ledB[a]); kb.i.push(...ledB.i.map(q => q + k)); } one(kb, kitMat); }); // лента под шкафом горит вместе с люстрой
  // пар чайника
  const steam = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(36), 3)), new THREE.PointsMaterial({ map: glowT, size: .11, transparent: true, opacity: .28, depthWrite: false, color: '#f4f4f4' })); steam.frustumCulled = false; steam.visible = false; scene.add(steam);

  // =====================================================================  БАЛКОН
  { const BF = .035; at(4.25, BF, -.53, HP, () => { // складное кресло, лицом вдоль балкона (IMG_9274)
      const A = '#c4c8ca', r = .0105; for (const q of [-1, 1]) { const x = q * .25; rod(B.shiny, [x, .011, .57], [x, .60, .10], r, A, r, 7); rod(B.shiny, [x - q * .024, .011, .09], [x - q * .024, .60, .50], r, A, r, 7); rod(B.shiny, [x - q * .024, .42, .11], [x - q * .024, .44, .54], r, A, r, 7); rod(B.shiny, [x - q * .024, .42, .13], [x - q * .024, .97, .012], r, A, r, 7); rb(B.paint, x - .024, .60, .05, x + .024, .625, .55, .010, '#efeee9', 2); }
      for (const [y, z, w] of [[.011, .57, .25], [.011, .09, .226], [.42, .11, .226], [.44, .54, .226], [.96, .014, .226]]) rod(B.shiny, [-w, y, z], [w, y, z], r, A, r, 7);
      surf(B.print, 8, 8, (u, v) => [(u - .5) * .43, .434 + .02 * v - .035 * Math.sin(v * PI) * (.6 + .4 * Math.sin(u * PI)), .11 + v * .43, u, v], '#fff', { cell: CELL.kilim }); surf(B.print, 8, 8, (u, v) => [(u - .5) * .43, .50 + v * .46, .125 - v * .10 - .025 * Math.sin(v * PI) * Math.sin(u * PI), u, v], '#fff', { cell: CELL.kilim }); });
    col(4.24, 4.84, 0, .49, -.81, -.25); col(4.24, 4.40, 0, .98, -.81, -.25); for (const z of [-.81, -.31]) col(4.29, 4.81, 0, .66, z, z + .06);
    at(4.85, SILL, -.02, .06, () => { const K = '#1d1d20'; box(B.paint, -.11, 0, -.15, .11, .006, .15, K); for (const q of [-1, 1]) { box(B.paint, q * .107 - .003, .006, -.15, q * .107 + .003, .045, .15, K); box(B.paint, -.104, .006, q * .147 - .003, .104, .045, q * .147 + .003, K); } rb(B.paint, -.06, .0065, -.08, .0, .028, .01, .004, '#c22a2a', 1); }); // чёрный лоток
    // вместо столика наружный подоконник окна общей: пепельница, кружка, спички
    at(5.22, SILL, .06, 0, () => { lathe(B.paint, -.18, 0, .01, [[0, 0], [.05, 0], [.075, .035], [.071, .035], [.048, .005], [0, .005]], '#9fa3a5', 22); for (let i = 0; i < 4; i++) at(-.18 + R(-.025, .025), .0085, .01 + R(-.025, .025), R(6), () => rod(B.paint, [-.012, 0, 0], [.014, .006, 0], .0035, i % 2 ? '#e7e2d6' : '#c98f4a', .0035, 5));
      mug(.05, 0, .03, '#e9e6dc', 2.2, B.paint); at(-.02, 0, -.05, .5, () => { box(B.paint, -.028, 0, -.018, .028, .014, .018, '#2c62b8'); box(B.paint, -.028, .014, -.018, .028, .0145, 0, '#e8c62c'); }); jar(.40, 0, .02, .036, .10); dry(.40, .02, .02, 5, .3, .1); });
  }

  // ---------- фото в светлой рамке: своя маленькая текстура, пока её нет, видна рисованная ----------
  new THREE.TextureLoader().load(new URL('../memories/frame-shelf.webp', import.meta.url).href, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; one(photo, indoor(std({ map: t, roughness: .4 }))).name = 'common:photo'; }, undefined, () => {});
  // ---------- зеркало в нише стенки: один кадр комнаты, обновляется, когда рядом и что-то поменялось ----------
  const mirT = new THREE.WebGLRenderTarget(LEAN ? 512 : 768, LEAN ? 384 : 576, { type: THREE.HalfFloatType, samples: LEAN ? 2 : 4 }), mirC = new THREE.PerspectiveCamera(88, 512 / 384, .05, 60), th = Math.tan(44 * PI / 180);
  mirC.position.set(mirAt.x, mirAt.y, 6.02); mirC.updateMatrixWorld(); // камера смотрит на -z, в комнату
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(.90, .40), new THREE.ShaderMaterial({ uniforms: { m: { value: mirT.texture }, o: { value: mirC.position }, k: { value: new THREE.Vector2(th * 512 / 384, th) } }, vertexShader: 'varying vec3 w; void main(){ vec4 q=modelMatrix*vec4(position,1.); w=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
    fragmentShader: `varying vec3 w; uniform sampler2D m; uniform vec3 o; uniform vec2 k; void main(){ vec3 v=normalize(w-cameraPosition), d=(w-o)+vec3(v.xy,-v.z)*4.; vec2 u=d.xy/max(-d.z,.2)/k*.5+.5; gl_FragColor=vec4(texture2D(m,clamp(u,.004,.996)).rgb*vec3(.72,.78,.76),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); mirror.position.copy(mirAt); mirror.rotation.y = PI; mirror.name = 'common:mirror'; scene.add(mirror);
  let mirDirty = true, mirWait = .5; ctx.on('state', () => { mirDirty = true; });
  const mirTick = dt => { mirWait -= dt; if (!mirDirty || mirWait > 0 || !ctx.ready || ctx.camera.position.distanceToSquared(mirAt) > 16) return; mirDirty = false; mirWait = .7;
    const rd = ctx.renderer, old = rd.getRenderTarget(); mirror.visible = false; rd.setRenderTarget(mirT); rd.clear(); rd.render(scene, mirC); rd.setRenderTarget(old); mirror.visible = true; };

  // ---------- сборка ----------
  for (const k in B) { if (!B[k].i.length) continue; const m = B[k].mesh(k === 'paint' ? mats.paint : M[k], k !== 'glass', k !== 'glass'); if (k === 'glass') m.renderOrder = 2; m.name = 'common:' + k; scene.add(m); }

  const ledMat = lampMat('#f4f4ff', '#f3f1ff'); one(ledB, ledMat);

  // ---------- состояние и анимация ----------
  const sync = () => { const lobby = ctx.lobby?.rendering, L = state.lamps; comMat.emissiveIntensity = lobby || L.common ? 1.7 : 0; kitMat.emissiveIntensity = L.kitchen ? 1.8 : 0; magMat.emissiveIntensity = state.magenta ? 1.5 : 0; garMat.emissiveIntensity = state.garland ? 4 : 0; deskBulb.material.emissiveIntensity = lobby || state.deskLamp ? 3 : 0; deskL({ on: lobby || !!state.deskLamp }); ledMat.emissiveIntensity = state.counterLight ? 3 : 0; ledL({ on: !!state.counterLight }); };
  state.deskLamp ??= false; state.counterLight ??= true; ctx.on('state', sync); ctx.on('lobbyLight', sync); sync(); tvDraw();
  let fd = 0, time = 0;
  ctx.updaters.push(dt => {
    time += dt;
    mirTick(dt);
    if (Math.abs(fd - frT) > .001) { fd += Math.sign(frT - fd) * Math.min(dt * 1.6, Math.abs(frT - fd)); const e = fd * fd * (3 - 2 * fd); fr.rotation.y = PI + e * 1.57; frIn.material.emissiveIntensity = e * .22; frL({ on: e > .05, power: .14 * e }); ctx.shadowsDirty(); }
    if (tvMode) tvTick(dt);
    if (burn) flames.material.uniforms.t.value = time;
    if (candle) { const f = 1 + .1 * Math.sin(time * 13) + .08 * Math.sin(time * 29); flame.material.uniforms.t.value = time; flame.rotation.y = Math.atan2(ctx.camera.position.x - flame.position.x, ctx.camera.position.z - flame.position.z); candL({ power: .16 * f }); eggMat.emissiveIntensity = 2.2 * f; }
    if (pump.on > 0) { pump.on -= dt; steam.visible = pump.on > 0 && pump.on < 9; const P = steam.geometry.attributes.position; for (let i = 0; i < 12; i++) { const t = (time * .5 + i / 12) % 1; P.setXYZ(i, pump.p.x + Math.sin(i * 5 + t * 4) * .03 * (1 + t), pump.p.y + t * .3, pump.p.z + Math.cos(i * 3 + t * 5) * .03 * (1 + t)); } P.needsUpdate = true; steam.material.opacity = .26 * Math.min(1, pump.on); }
    const h = state.hour; hands[0].rotation.z = -(h % 12) / 12 * PI * 2; hands[1].rotation.z = -(h % 1) * PI * 2;
  });
}
