// Два пластилиновых динозавра на подоконнике у Владоса: зелёный с длинной шеей и трицератопс.
// Каждый слеплен из колбасок и шариков. Местные оси: x вперёд по морде, y вверх от подоконника, z вбок. Размеры в метрах.
import * as THREE from 'three';
import { YF, SILL } from './plan.js';
import { Batch, indoor } from './materials.js';

const { sin, cos, PI } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z);
// вмятины от пальцев: плавная неровность в долях радиуса
const dent = (x, y, z) => .045 * sin(x * 210 + z * 90 + 1) * sin(y * 190 + 2) + .03 * sin(z * 260 + x * 120) * sin(y * 330 + x * 300);

// колбаска: точки [x, y, z, радиус], концы скруглены
function roll(pts, n = 20, m = 16) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2]))), rad = new THREE.CatmullRomCurve3(pts.map((p, i) => V(i, p[3], 0)));
  const P = [], I = [], S = V(0, 0, 0), U = V(0, 0, 0), rings = [];
  for (let k = 5; k > 0; k--) rings.push([0, -sin(k * PI / 12), cos(k * PI / 12)]);
  for (let i = 0; i <= n; i++) rings.push([i / n, 0, 1]);
  for (let k = 1; k <= 5; k++) rings.push([1, sin(k * PI / 12), cos(k * PI / 12)]);
  const pole = s => { const c = curve.getPoint(s), T = curve.getTangent(s), r = rad.getPoint(s).y; c.addScaledVector(T, s ? r : -r); P.push(c.x, c.y, c.z); };
  for (const [s, off, k] of rings) {
    const c = curve.getPoint(s), T = curve.getTangent(s), r = Math.max(rad.getPoint(s).y, .0008);
    S.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); U.crossVectors(S, T); c.addScaledVector(T, off * r);
    for (let j = 0; j < m; j++) { const a = j / m * PI * 2, q = V(0, 0, 0).addScaledVector(S, cos(a)).addScaledVector(U, sin(a)), R = r * k * (1 + dent(c.x + q.x * r, c.y + q.y * r, c.z + q.z * r)); P.push(c.x + q.x * R, c.y + q.y * R, c.z + q.z * R); }
  }
  const L = rings.length; pole(0); pole(1);
  for (let i = 0; i < L - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; I.push(a, a + m, b, b, a + m, b + m); }
  for (let j = 0; j < m; j++) { const b = (j + 1) % m, e = (L - 1) * m; I.push(L * m, j, b, L * m + 1, e + b, e + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

export default function dinos(ctx) {
  const mat = indoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }));
  const figure = (name, x, z, turn, build) => {
    const B = new Batch(), M = new THREE.Matrix4().makeRotationY(turn).setPosition(x, YF + SILL, z);
    const clay = (color, ...pts) => B.geo(roll(pts), M, color);
    const ball = (color, x, y, z, rx, ry = rx, rz = rx, tilt = 0) => B.geo(new THREE.SphereGeometry(1, 18, 12), M.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), V(rx, ry, rz))), color);
    build(clay, ball); const mesh = B.mesh(mat); mesh.name = name; ctx.scene.add(mesh);
  };
  const eyes = (ball, x, y, z, r) => { for (const s of [-1, 1]) { ball('#f4f1e6', x, y, s * z, r); ball('#17181a', x + r * .45, y + r * .1, s * (z + r * .62), r * .52); } };
  const legs = (clay, ball, color, toe, xs, z, top, r) => { for (const x of xs) for (const s of [-1, 1]) {
    clay(color, [x, top, s * z * .85, r * 1.1], [x + .001, top * .55, s * z, r], [x + .002, r * .95, s * z * 1.04, r * 1.08]);
    for (const q of [-1, 0, 1]) ball(toe, x + .002 + r * (q ? .86 : 1.02), r * .32, s * z * 1.04 + q * r * .55, r * .3); } };

  // длинношей
  figure('dino-long', 8.165, .425, -.35, (clay, ball) => {
    const G = '#4c9a35', D = '#2f7426', L = '#a9cf5c';
    clay(G, [-.125, .010, .022, .004], [-.092, .020, .012, .009], [-.055, .044, .002, .019], [-.012, .062, 0, .032], [.028, .066, 0, .030], [.054, .090, 0, .0185], [.067, .124, 0, .0130], [.077, .156, 0, .0110], [.086, .176, 0, .0115]);
    clay(G, [.084, .180, 0, .0145], [.098, .180, 0, .0140], [.113, .175, 0, .0105]);
    legs(clay, ball, G, L, [-.022, .034], .021, .046, .0125);
    for (const [x, y, z, r] of [[-.030, .074, .023, .0085], [-.004, .082, .024, .0100], [.022, .083, .022, .0080], [-.052, .053, .015, .0060], [.050, .097, .014, .0060], [.064, .126, .0105, .0048]]) for (const s of [-1, 1]) ball(D, x, y, s * z, r, r, r * .55);
    eyes(ball, .099, .187, .0105, .0046);
    clay(D, [.106, .1705, .0112, .0011], [.115, .1700, .0085, .0011], [.1232, .1712, 0, .0011], [.115, .1700, -.0085, .0011], [.106, .1705, -.0112, .0011]);
  });

  // трицератопс
  figure('dino-tri', 8.405, .435, PI + .45, (clay, ball) => {
    const O = '#d9702f', D = '#a94a1f', Y = '#f0b64a', W = '#efe6cf';
    clay(O, [-.090, .010, -.012, .004], [-.066, .024, -.006, .011], [-.034, .045, 0, .025], [.006, .051, 0, .031], [.036, .052, 0, .025]);
    legs(clay, ball, O, W, [-.024, .026], .021, .036, .0125);
    ball(Y, .042, .076, 0, .0075, .036, .040, .38); // воротник и шарики по краю
    for (let i = 0; i < 9; i++) { const a = -.25 + i * (PI + .5) / 8, u = sin(a) * .036; ball(D, .042 - sin(.38) * u, .076 + cos(.38) * u, cos(a) * .040, .0062); }
    clay(O, [.048, .062, 0, .0225], [.070, .054, 0, .0195], [.088, .045, 0, .0130]);
    clay(W, [.092, .044, 0, .0095], [.101, .038, 0, .0050]); // клюв
    for (const s of [-1, 1]) clay(W, [.064, .070, s * .011, .0062], [.080, .086, s * .015, .0045], [.101, .096, s * .018, .0015]);
    clay(W, [.086, .056, 0, .0052], [.092, .066, 0, .0032], [.097, .073, 0, .0012]);
    eyes(ball, .074, .060, .0165, .0046);
    for (const [x, y, z, r] of [[-.030, .062, .016, .0070], [-.008, .070, .021, .0085], [.014, .072, .019, .0070], [-.054, .036, .012, .0050]]) for (const s of [-1, 1]) ball(D, x, y, s * z, r, r, r * .55);
  });
}
