// ДАЧА, ночь: фонари на столбах вдоль улиц, у магазинов, станции, остановки, трассы и велопаркинга, лампы на нашем доме, свет в окнах соседей.
// Настоящих источников нет: материал сам считает восемь ближайших ламп, а под дальними лежит светлое пятно. Днём всё это не стоит ничего.
// Соседям: lamps(ctx, J) → { step(dt), wear(материал или группа): научить вещь видеть фонари, on: 0..1 }.
import * as THREE from 'three';
import { MX, MZ, S0, SOUTH as Q, LANES, ROWS, south, unsouth, toPath, warp } from './dacha-map.js';
const { sin, cos, PI, min, max, abs, hypot, atan2, floor } = Math, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const N = 8, NEAR = 40, FAR = 56, WARM = [1, .66, .32], COOL = [.82, .92, 1], BULB = [1, .74, .42];

export default function lamps(ctx, J) {
  const { OX, OZ, root, solid, huts, group, canvas, extra } = J, L = [], p = ctx.player, V = (x, y, z) => new THREE.Vector3(x, y, z);
  // k: сила, f: как быстро гаснет вдали, pole: ставить ли свой столб
  const put = (x, z, dx, dz, o = {}) => { const h = o.h ?? 6.2, a = o.arm ?? 1.1, l = hypot(dx, dz) || 1, y = o.y ?? 0; L.push({ bx: x, bz: z, by: y, h, yaw: atan2(dx, dz), a, x: x + dx / l * a, y: y + h - .12, z: z + dz / l * a, c: o.c ?? WARM, k: o.k ?? 3, f: o.f ?? .032, pole: o.pole ?? 1, lamp: o.lamp ?? 1 }); if ((o.pole ?? 1) === 1) solid(x - .1, x + .1, z - .1, z + .1, 5); };
  const clear = (x, z) => toPath(MX - x, MZ - z) > -.25 && !L.some(l => hypot(l.bx - x, l.bz - z) < 13), way = (x, z, dx, dz, o) => { if (clear(x, z)) put(x, z, dx, dz, o); };
  // готовые столбы: наша улица и правая
  const [X0, XW, XE, X3] = LANES.map(c => MX - c), Z = [3.1, ...ROWS.map(z => MZ - z)], bottom = x => S0.z + Math.tan(S0.a) * (x - S0.x) - 8; for (const x of [-20.5, 17.2, 46.6]) put(x, .75, 0, 1, { pole: 0 });
  for (const z of [24, 47.5, 68, 87.5, 108, 127.5, 147, 167.5, 186, 205]) put(XE + 2.2, z, -1, 0, { pole: 0 });
  // остальные улицы посёлка
  for (const x of [X0, XW, X3]) for (let z = 16; z < bottom(x); z += 27) way(x + 2.25, z, -1, 0);
  Z.forEach((z, r) => { for (let x = X0 + 14; x < X3 - 6; x += 27) { if (!r && x > -32 && x < 58 || z > bottom(x) - 4) continue; if ([X0, XW, XE, X3].some(l => abs(l - x) < 6)) continue; way(x, z - 2.3, 0, 1); } });
  for (const l of LANES) put(MX - l + 3.1, MZ - warp(l - 3.1, 44.25), -.35, -1, { arm: 1.5 }); // углы у посадки
  // юг: улица с магазинами, переезд, рынок, велопаркинг, платформы, остановка, трасса
  const S = (u, v, du, dv, o) => { const [x, z] = south(u, v), [a, b] = south(u + du, v + dv); return (o?.sure ? put : way)(x, z, a - x, b - z, o); };
  for (let u = -214; u < 114; u += 25) S(u, -4.15, 0, 1, { c: COOL, k: 3.4 }); S(94, 26, -1, 0, { c: COOL }); S(83.4, 37.6, 1, 0, { c: COOL, sure: 1 }); S(83.4, 55.4, 1, 0, { c: COOL, sure: 1 }); S(-62.5, 25, -1, 1, { sure: 1, k: 3.4, arm: 1.6 }); S(-62.7, 37.4, -1, 0, { sure: 1 }); S(-71.4, 13, 1, 0); S(40.6, 20, -1, 0);
  for (const [u, y, v, k = 2.4] of J.lights) { const [x, z] = south(u, v); L.push({ x, y, z, c: COOL, k, f: .045, pole: -1, lamp: 0 }); } // эти столбы уже стоят: dacha-station.js
  S(68.2, 65.6, -1, 1, { sure: 1, c: COOL }); for (let u = -210; u < 126; u += 34) S(u, Q.road + 10.6, 0, -1, { sure: 1, h: 8.4, arm: 2.4, c: COOL, k: 5, f: .02 });
  for (const [x, y, z, k = .8] of extra) L.push({ x, y, z, c: BULB, k, f: .22, pole: -1, lamp: 0 }); { const [x, z] = south(Q.bike.u1 + .6, 33); L.push({ x, y: 2.5, z, c: BULB, k: .9, f: .25, pole: -1, lamp: 0 }); }

  // ---------- столбы, рожки, плафоны ----------
  const G = new THREE.Group(); G.name = 'dacha:lamps'; root.add(G); const std = o => new THREE.MeshStandardMaterial({ roughness: .8, ...o }), D = L.filter(l => l.lamp), P = D.filter(l => l.pole === 1), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = V(0, 1, 0), inst = (g, m, A, f, name) => { const o = new THREE.InstancedMesh(g, m, A.length); A.forEach((l, i) => { f(l); o.setMatrixAt(i, m4); }); o.name = 'dacha:lamps-' + name; o.receiveShadow = true; o.computeBoundingSphere(); G.add(o); return o; };
  inst(new THREE.CylinderGeometry(.055, .09, 1, 8).translate(0, .5, 0), std({ color: '#a9aca8' }), P, l => m4.compose(V(l.bx, l.by, l.bz), q4.identity(), V(1, l.h, 1)), 'poles');
  inst(new THREE.BoxGeometry(.05, .05, 1).translate(0, 0, .5), std({ color: '#7f8688', metalness: .4 }), D, l => m4.compose(V(l.bx, l.by + l.h - .03, l.bz), q4.setFromAxisAngle(UP, l.yaw), V(1, 1, l.a)), 'arms');
  inst(new THREE.BoxGeometry(.2, .09, .46), std({ color: '#6d7376', metalness: .3 }), D, l => m4.compose(V(l.x, l.y + .1, l.z), q4.setFromAxisAngle(UP, l.yaw), V(1, 1, 1)), 'heads');
  const col = new THREE.Color(), glassM = new THREE.MeshBasicMaterial({ color: '#8d918c' }), glass = inst(new THREE.BoxGeometry(.15, .03, .38), glassM, D, l => m4.compose(V(l.x, l.y + .045, l.z), q4.setFromAxisAngle(UP, l.yaw), V(1, 1, 1)), 'glass'); D.forEach((l, i) => glass.setColorAt(i, col.setRGB(...l.c)));
  // ореол и пятно на земле
  const dot = canvas(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(255,255,255,.5)'); r.addColorStop(.4, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.clearRect(0, 0, w, w); g.fillStyle = r; g.fillRect(0, 0, w, w); }), soft = canvas(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(255,255,255,${((1 - i / 8) ** 1.7).toFixed(3)})`); g.clearRect(0, 0, w, w); g.fillStyle = r; g.fillRect(0, 0, w, w); }); for (const t of [dot, soft]) t.repeat.set(1, 1);
  const add = o => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o }), hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(l => [l.x, l.y, l.z]), 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(L.flatMap(l => l.c.map(c => c * (l.lamp ? 1 : .5))), 3)); const halo = new THREE.Points(hg, new THREE.PointsMaterial(add({ map: dot, size: 2.6, vertexColors: true, fog: false }))); halo.name = 'dacha:lamps-halo'; G.add(halo);
  const pool = inst(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), new THREE.MeshBasicMaterial(add({ map: soft, color: '#6a6a60', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), D, l => m4.compose(V(l.x, l.by + .07, l.z), q4.identity(), V(l.h * 1.75, 1, l.h * 1.75)), 'pools'); D.forEach((_, i) => pool.setColorAt(i, col.setRGB(0, 0, 0)));

  // ---------- окна: кто-то дома ----------
  { let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, A = [], C = [], I = [], pane = (a, b, c, d) => { const k = A.length / 3, t = R(), q = t < .72 ? [1, .72, .36] : t < .88 ? [1, .88, .66] : [.5, .66, 1], f = .55 + .45 * R(); A.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) C.push(...q.map(v => v * f * (i < 2 ? .7 : 1))); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const [x0, x1, z0, z1] of huts) { if (R() < .3) continue; const w = x1 - x0, d = z1 - z0; for (const [z, s] of [[z0, -1], [z1, 1]]) for (const u of [.18, .62]) if (R() < .62) { const a = x0 + w * u, e = a + w * .2, Z9 = z + s * .03, l = s > 0 ? a : e, r = s > 0 ? e : a; pane([l, .9, Z9], [r, .9, Z9], [r, 2, Z9], [l, 2, Z9]); } for (const [x, s] of [[x0, -1], [x1, 1]]) if (R() < .5) { const a = z0 + d * .4, e = z0 + d * .62, X9 = x + s * .03, l = s > 0 ? e : a, r = s > 0 ? a : e; pane([X9, .9, l], [X9, .9, r], [X9, 2, r], [X9, 2, l]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); var win = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 })); win.name = 'dacha:lamps-windows'; G.add(win); }
  // вывески у магазинов подсвечены
  const signs = []; group.traverse(o => { if (o.name !== 'dacha:sign' || !o.material?.map || o.material.isMeshBasicMaterial) return; const q = o.geometry.parameters, m = o.material, big = q.width * q.height > 1.9; if (signs.some(s => s[0] === m)) return; m.emissive.set('#fff'); m.emissiveMap = m.map; m.emissiveIntensity = 0; m.needsUpdate = true; signs.push([m, big ? .5 : .1]); });

  // ---------- свет в материалах ----------
  const uH = { value: new THREE.Vector4() }, uD = { value: new THREE.Vector3(0, 0, 1) }; // фары седана: место и сила, куда светят
  const uP = { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uC = { value: Array.from({ length: N }, () => new THREE.Vector4()) }, seen = new WeakSet(), base = THREE.Material.prototype.customProgramCacheKey;
  function teach(m) { if (!(m?.isMeshStandardMaterial || m?.isMeshLambertMaterial) || seen.has(m)) return; seen.add(m); const leaf = m.isMeshLambertMaterial; const old = m.onBeforeCompile, k0 = m.customProgramCacheKey, key = k0 === base ? old.toString() : k0.call(m); if (key === 'dacha:room0') return; // мебель в комнатах: сквозь стены улица не светит
    m.customProgramCacheKey = () => (k0 === base ? key : k0.call(m)) + ':street'; m.onBeforeCompile = (s, r) => { old.call(m, s, r); if (s.fragmentShader.includes('uStP')) return; /* уже научен через чужую обёртку */ s.uniforms.uStP = uP; s.uniforms.uStC = uC; s.uniforms.uHlP = uH; s.uniforms.uHlD = uD;
      if (leaf) { // трава, листва, поля: свет в вершинах, это почти даром
        s.vertexShader = s.vertexShader.replace('#include <common>', `$&\nuniform vec4 uStP[${N}], uStC[${N}], uHlP; uniform vec3 uHlD; varying vec3 vStr;`).replace('#include <project_vertex>', `$&\nvStr = vec3(0.); if (uStP[0].w > 0.) { vec3 wp = cameraPosition + mvPosition.xyz * mat3(viewMatrix); for (int i = 0; i < ${N}; i++) { if (uStP[i].w <= 0.) break; vec3 d = uStP[i].xyz - wp; float q = dot(d, d); vStr += uStC[i].rgb * uStP[i].w * .5 / (1. + q * uStC[i].w) * max(0., 1. - q / 1100.); } } if (uHlP.w > 0.) { vec3 d = cameraPosition + mvPosition.xyz * mat3(viewMatrix) - uHlP.xyz; float q = dot(d, d); vStr += vec3(1., .9, .7) * uHlP.w * .5 * smoothstep(.78, .97, dot(d, uHlD) * inversesqrt(q)) / (1. + q * .012) * max(0., 1. - q / 1300.); }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '$&\nvarying vec3 vStr; // uStP').replace('#include <lights_fragment_end>', '$&\nreflectedLight.indirectDiffuse += diffuseColor.rgb * vStr * 1.05;'); return; }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `$&\nuniform vec4 uStP[${N}], uStC[${N}], uHlP; uniform vec3 uHlD;`).replace('#include <lights_fragment_end>', `$&
      if (uStP[0].w > 0.) { mat3 r3 = mat3(viewMatrix); vec3 wp = cameraPosition - vViewPosition * r3, wn = normal * r3, sum = vec3(0.); for (int i = 0; i < ${N}; i++) { if (uStP[i].w <= 0.) break; vec3 d = uStP[i].xyz - wp; float q = dot(d, d); sum += uStC[i].rgb * uStP[i].w * max(0., dot(wn, d) * inversesqrt(q) * .82 + .18) / (1. + q * uStC[i].w) * max(0., 1. - q / 1100.); } reflectedLight.indirectDiffuse += diffuseColor.rgb * sum * 1.05; }
      if (uHlP.w > 0.) { mat3 r3 = mat3(viewMatrix); vec3 d = uHlP.xyz - cameraPosition + vViewPosition * r3; float q = dot(d, d), k = inversesqrt(q); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .9, .7) * uHlP.w * smoothstep(.78, .97, -dot(d, uHlD) * k) * (max(0., dot(normal * r3, d) * k) * .7 + .3) / (1. + q * .012) * max(0., 1. - q / 1300.); }`); }; m.needsUpdate = true; }
  const wear = o => { if (o.isMaterial) teach(o); else o.traverse(q => { if (q.material) for (const m of [q.material].flat()) teach(m); }); };

  let on = -1, t = 1, lx = 1e9, lz = 1e9; const near = []; for (const l of L) l.w = 0;
  function step(dt) {
    const c = J.car?.(); if (c?.lit) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), t = Math.sin(c.pitch) + .045; uD.value.set(s, -t, k).normalize(); uH.value.set(OX + c.x + s * 1.9, c.y + .75, OZ + c.z + k * 1.9, 3.2); } else uH.value.w = 0;
    const h = ctx.state.hour, k = max(ss(19.9, 20.35, h), 1 - ss(4.7, 5.2, h)); if (abs(k - on) > .004 || on !== k && (k === 0 || k === 1)) { on = k; G.children.forEach(o => { if (o === halo || o === pool || o === win) o.visible = k > 0; }); halo.material.opacity = k * .85; win.material.opacity = min(1, k * 1.2); glassM.color.set('#8d918c').lerp(col.set('#ffffff'), k); for (const [m, a] of signs) m.emissiveIntensity = a * k; t = 1; }
    if (!on) { uP.value[0].w = 0; return; }
    const x = p.x - OX, z = p.z - OZ; t += dt; if (t < .12 && hypot(x - lx, z - lz) < 1.5) return; t = 0; lx = x; lz = z;
    near.length = 0; for (const l of L) { l.d = hypot(l.x - x, l.z - z); l.w = 0; if (l.d < FAR && l.k > .02) near.push(l); } near.sort((a, b) => a.d - b.d); const edge = near.length > N ? min(FAR, near[N].d) : FAR, lo = min(NEAR, edge * .72); // девятая лампа как раз на нуле: ничего не мигает
    for (let i = 0; i < N; i++) { const l = near[i], P4 = uP.value[i]; l && (l.w = 1 - ss(lo, edge, l.d)); if (l && l.w > .001) { P4.set(OX + l.x, l.y, OZ + l.z, l.k * l.w * on); uC.value[i].set(...l.c, l.f); } else { P4.w = 0; break; } }
    D.forEach((l, i) => { const f = (1 - l.w) * on * (l.k / 3); pool.setColorAt(i, col.setRGB(l.c[0] * f, l.c[1] * f, l.c[2] * f)); }); pool.instanceColor.needsUpdate = true; }
  return { step, wear, group: G, list: L, get on() { return max(0, on); } };
}
