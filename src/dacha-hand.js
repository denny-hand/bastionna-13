// ДАЧА, рука: когда гладишь Дуню или кота, над ним летает кисть с куском рукава, без руки до плеча. Цвет кожи и рукава берётся у выбранного героя.
import * as THREE from 'three';
import { LOOKS, BASE } from './friend-body.js';
const { sin, cos, PI, min, max, hypot, atan2 } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export default function hand(ctx, std, root) {
  const { camera: cam, Batch } = ctx, p = ctx.player, M = new THREE.Matrix4(), Y = V(0, 1, 0);
  const skin = std({ roughness: .62 }), cloth = std({ roughness: .95 }), G = new THREE.Group(), H = new THREE.Group(); G.name = 'dacha:hand'; G.visible = false; G.add(H); root.add(G);
  // кисть правая: пальцы вдоль -z, ладонь вниз, ноль под серединой ладони
  { const b = new Batch(), bone = (a, c, r, r2 = r) => { const d = V(...c).sub(V(...a)), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()); b.geo(new THREE.CylinderGeometry(r2, r, l, 12, 1), new THREE.Matrix4().compose(V(...a).add(V(...c)).multiplyScalar(.5), q, V(1, 1, 1)), '#fff'); for (const [e, k] of [[a, r], [c, r2]]) b.geo(new THREE.SphereGeometry(k, 12, 8), new THREE.Matrix4().makeTranslation(...e), '#fff'); }, blob = (x, y, z, a, h, d, c = '#fff') => b.geo(new THREE.SphereGeometry(1, 18, 12), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(a, h, d)), c);
    blob(0, .017, .004, .043, .0165, .052); blob(-.022, .015, .022, .022, .015, .032); blob(.024, .015, .016, .02, .0145, .036);
    for (const [x, L, r, s] of [[-.03, .074, .0092, -.10], [-.0105, .082, .0095, -.02], [.0095, .077, .0092, .06], [.0285, .06, .0082, .16]]) { let q = [x, .0175, -.036], t = .06; [.46, .31, .23].forEach((k, i) => { const l = L * k + (i ? 0 : .012), e = [q[0] + sin(s) * cos(t) * l, q[1] - sin(t) * l, q[2] - cos(s) * cos(t) * l]; bone(q, e, r * (1 - i * .07), r * (.94 - i * .08)); if (i === 2) blob(e[0] - sin(s) * .003, e[1] + r * .62, e[2] + .003, r * .62, r * .32, r * .8, '#ffe9e2'); q = e; t += .30; }); }
    bone([-.030, .014, .026], [-.056, .011, -.006], .0125, .0105); bone([-.056, .011, -.006], [-.063, .006, -.034], .0102, .0085); blob(-.0645, .0125, -.036, .0055, .003, .0075, '#ffe9e2');
    b.geo(new THREE.CylinderGeometry(.021, .025, .06, 14).rotateX(PI / 2).scale(1.22, .82, 1), new THREE.Matrix4().makeTranslation(0, .021, .062), '#fff'); H.add(b.mesh(skin, false)); }
  // рукав: манжета с отворотом, дальний край закруглён; под ним видно полоску запястья
  { const b = new Batch(), k = new THREE.LatheGeometry([[.0265, 0], [.0345, -.002], [.037, .004], [.037, .02], [.0345, .025], [.036, .04], [.040, .08], [.0425, .115], [.041, .132], [.033, .144], [.018, .150], [0, .152]].map(q => new THREE.Vector2(...q)), 28).rotateX(PI / 2).scale(1.14, .9, 1); b.geo(k, new THREE.Matrix4().makeTranslation(0, .021, .085), '#fff'); cloth.side = THREE.DoubleSide; H.add(b.mesh(cloth, false)); }
  G.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = true; } });
  function dress() { const L = LOOKS[ctx.state.hero] ?? BASE; skin.color.set(L.skin ?? BASE.skin); cloth.color.set(L.shirt ?? '#3a3d45'); }
  let on = null, u = 0, crouched = false; const f = V(), r = V(), at = V(), a1 = V(), a2 = V(), z = V(), y = V(), x1 = V(), from = V();
  // o: { a: () => точка на голове, b: () => куда ведёт ладонь (мировые), T сколько секунд, h пальцы ниже запястья }
  function pet(o) { if (p.third) return; on = { t: 0, T: 3.2, ...o }; dress(); if (!p.sit) { o.a(a1); const e = cl((1.12 - (a1.y - p.y)) / .85); if (e > .05) { p.crouch = e; crouched = true; } } }
  function stop() { if (on) on.T = min(on.T, on.t); if (crouched) { crouched = false; if (!p.sit) p.crouch = 0; } }
  function step(dt) { if (!on) { if (G.visible) G.visible = false; return; } const o = on; o.t += dt; const live = o.t < o.T; if (live) { o.a(a1); o.b(a2); if (p.ride || p.third || hypot(a1.x - cam.position.x, a1.z - cam.position.z) > 2.1) stop(); } else if (crouched) stop(); u = cl(u + (live ? dt / .38 : -dt / .32)); if (!live && u === 0) { on = null; G.visible = false; return; }
    // голова сама поворачивается к зверю в начале
    if (o.t < .7 && live) { const dx = a1.x - cam.position.x, dz = a1.z - cam.position.z, k = min(1, dt * 5), dy = atan2(-dx, -dz) - p.yaw; p.yaw += (dy - 2 * PI * Math.round(dy / (2 * PI))) * k; p.pitch += (atan2(a1.y + .02 - cam.position.y, hypot(dx, dz)) - p.pitch) * k; }
    const c = (o.t * .85) % 1, go = ss(0, .62, c), up = c > .62 ? sin((c - .62) / .38 * PI) : 0, q = c < .62 ? go : 1 - ss(.62, 1, c); at.lerpVectors(a1, a2, q); at.y += .045 * up;
    f.set(a1.x - cam.position.x, 0, a1.z - cam.position.z).normalize(); r.crossVectors(f, Y).normalize(); const e = ss(0, 1, u); from.copy(cam.position).addScaledVector(f, .26).addScaledVector(r, .24); from.y -= .46; at.lerpVectors(from, at, e); at.y += sin(PI * e) * .05;
    const t = .42 - .22 * up; z.copy(f).multiplyScalar(-.80).addScaledVector(r, .60).multiplyScalar(cos(t)); z.y = sin(t); x1.crossVectors(Y, z).normalize(); y.crossVectors(z, x1); H.quaternion.setFromRotationMatrix(M.makeBasis(x1, y, z)); H.position.copy(at); H.position.sub(root.position);
    G.visible = !p.third; }
  return { pet, stop, step, get on() { return !!on; } };
}
