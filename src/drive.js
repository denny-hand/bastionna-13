// Поездки на Mini: посадка, езда, камера, парковка. Модель машины живёт в mini.js, клавиши и стик в player.js (ctx.player.ride).
// Оси машины как в mini.js: x влево, y вверх, z вперёд; yaw 0 смотрит на +z. Пешком модуль ничего не считает: обновлений кадра у него нет.
// Соседям: ctx.drive { on, x, y, z, yaw, speed (м/с, назад минус), rpm, gas, brake, slip, hit, kind, inside, pass }, события ctx.on('drive', 'in' | 'out' | 'bump' | 'edge').
const { sin, cos, tan, abs, min, max, hypot, exp, sqrt, sign, PI, atan2 } = Math;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => a - 2 * PI * Math.round(a / (2 * PI)), ease = (r, dt) => 1 - exp(-r * dt);
const HL = 1.84, HW = .86, AX = 1.235, TR = .73, BASE = 2 * AX, WR = .305; // половины кузова, оси, колея, колесо
const VMAX = 15.8, VREV = 4.6, GEARS = [0, 4.2, 7.6, 11.5, 17];
// где есть дорога (центр машины): прямоугольники с нахлёстом x0, x1, z0, z1; проезд вверх отдельной полосой
const ROOMS = [[-35, 48, -11.5, .5], [-43, -25, -16.5, 24], [43, 57, -15, 24], [-45, 57, 13, 24], [-66, 80, 20.5, 35]], LANE = [51.5, -11, 30, -32.5, 3.4];
const TURN = [-50, 64];                                                      // за этими x на улице машина сама разворачивается

export default function (ctx) {
  const { THREE, scene, camera } = ctx, M = ctx.mini, V = () => new THREE.Vector3(); if (!M || ctx.query.has('cam')) return;
  const land = (x, z) => ctx.groundAt?.(x, z) ?? 0, kindAt = (x, z) => ctx.groundKind?.(x, z) ?? 'asphalt', root = M.root;
  const D = ctx.drive = { on: false, x: M.x ?? root.position.x, y: root.position.y, z: M.z ?? root.position.z, yaw: M.yaw ?? root.rotation.y, speed: 0, rpm: 0, gas: 0, brake: 0, slip: 0, hit: 0, kind: 'asphalt', inside: false, pass: null };
  const tell = e => ctx.emit('drive', e), SEAT = M.seat ?? { driver: [.36, 1.17, -.12], pass: [-.36, .50, -.12] };
  // места: 0 руль, 1 рядом, 2 и 3 сзади. hip: таз, eye: глаза. В комнате садятся вчетвером, положение машины рассылает room.js
  const HIPS = [[.36, .50, -.12], [-.36, .50, -.12], [.30, .52, -.93], [-.30, .52, -.93]], EYES = [SEAT.driver, [-.36, 1.17, -.12], [.30, 1.14, -.90], [-.30, 1.14, -.90]], room = () => ctx.room?.on ? ctx.room : null; D.seat = 0; D.busy = false;

  // ---------- мир вокруг машины ----------
  const open = (x, z) => { for (const r of ROOMS) if (x > r[0] && x < r[1] && z > r[2] && z < r[3]) return true;
    const [a, b, c, d, w] = LANE, ux = c - a, uz = d - b, t = cl(((x - a) * ux + (z - b) * uz) / (ux * ux + uz * uz)); return hypot(x - a - ux * t, z - b - uz * t) < w; };
  let near = [], nx = 1e9, nz = 1e9;                                         // препятствия рядом, список обновляем каждые 3 м
  function gather() { if (hypot(D.x - nx, D.z - nz) < 3) return; nx = D.x; nz = D.z; near.length = 0; const own = M.colliders ?? [];
    for (const c of ctx.colliders) { if (c.world || c.x1 < nx - 12 || c.x0 > nx + 12 || c.z1 < nz - 12 || c.z0 > nz + 12 || own.includes(c)) continue; near.push(c); } }
  // коробка машины против коробки мира: кратчайший выход [глубина, nx, nz] или null
  const out = [0, 0, 0];
  function touch(c, x, z, s, k) {
    const bx = (c.x0 + c.x1) / 2, bz = (c.z0 + c.z1) / 2, hx = (c.x1 - c.x0) / 2, hz = (c.z1 - c.z0) / 2, dx = x - bx, dz = z - bz; let best = 1e9;
    for (let i = 0; i < 4; i++) { const ax = i === 0 ? 1 : i === 1 ? 0 : i === 2 ? s : k, az = i === 0 ? 0 : i === 1 ? 1 : i === 2 ? k : -s;
      const d = dx * ax + dz * az, o = hx * abs(ax) + hz * abs(az) + HL * abs(s * ax + k * az) + HW * abs(k * ax - s * az) - abs(d); if (o <= 0) return null;
      if (o < best) { best = o; const g = d < 0 ? -1 : 1; out[0] = o; out[1] = ax * g; out[2] = az * g; } }
    return out; }
  // люди и бус: круги. Бусу три круга вдоль кузова
  const discs = [], disc = (x, z, r, who) => discs.push({ x, z, r, who });
  function crowd() { discs.length = 0; const f = ctx.friend, t = ctx.patrol;
    if (f?.pos && !D.pass && f.out && abs(f.pos.y - D.y) < 1.5) disc(f.pos.x, f.pos.z, .4, f);
    if (t?.near && t.pos) { for (const k of [-1.7, 0, 1.7]) disc(t.pos.x + sin(t.pos.yaw) * k, t.pos.z + cos(t.pos.yaw) * k, 1.05); for (const m of t.team ?? []) if (m.out) disc(m.x, m.z, .4); }
    if (room()) for (const o of room().others.values()) if (o.seen && !(o.pose < 0) && abs(o.y - D.y) < 1.5) disc(o.x, o.z, .4); }
  const blockedAt = (x, z, r = .3) => { const g = land(x, z); return near.some(c => !c.off && c.y1 > g + .25 && c.y0 < g + 1.6 && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r); };

  // ---------- езда ----------
  let v = 0, side = 0, steer = 0, spin = 0, pitch = 0, roll = 0, y = D.y, leanP = 0, leanR = 0, lpV = 0, lrV = 0, was = 0, bumpT = 0, edgeT = 0, u = null, stopK = 0;
  function level(dt) { // четыре колеса на земле
    const s = sin(D.yaw), k = cos(D.yaw), h = (a, b) => land(D.x + k * a + s * b, D.z - s * a + k * b), a = h(TR, AX), b = h(-TR, AX), c = h(TR, -AX), d = h(-TR, -AX), q = dt ? ease(16, dt) : 1;
    y += ((a + b + c + d) / 4 - y) * q; pitch += (atan2(c + d - a - b, 2 * BASE) - pitch) * q; roll += (atan2(a + c - b - d, 4 * TR) - roll) * q; }
  // за краем мира выйти нельзя: отпустили управление, и машина сама возвращается на ближний конец улицы
  let hm = null, idleT = 0; const beyond = () => D.z > 18 && (D.x < -41 || D.x > 54.5);
  function homeward(dt, i) {
    if (i.x || i.y || i.brake) { idleT = 0; hm = null; return null; } idleT += dt;
    if (!hm) { if (idleT < .6 || abs(v) > 1 || !beyond()) return null; const d = D.x < 0 ? 1 : -1; hm = { d, g: sin(D.yaw) * d > -.1 ? 1 : -1, back: 0, t: 0 }; }
    if (hm.d > 0 ? D.x > -39.5 : D.x < 53) { if (abs(v) < .2) { hm = null; return null; } return { x: 0, y: 0, brake: true, cap: 3.5 }; }
    if (hm.back > 0) hm.back -= dt; else if (abs(v) < .25 ? (hm.t += dt) > 1 : (hm.t = 0)) { hm.back = 1.4; hm.t = 0; }
    const a = wrap(atan2(hm.d * 7, 27.6 - D.z) - D.yaw - (hm.g < 0 ? PI : 0)), x = cl(-a * 2.2, -1, 1) * hm.g, k = hm.back > 0 ? -1 : 1; return { x: x * k, y: -hm.g * k, cap: 3.5 }; }
  function autopilot() { // край улицы: медленный разворот, при касании сдаём назад
    const fx = sin(D.yaw), end = D.x < TURN[0] ? 1 : D.x > TURN[1] ? -1 : 0;
    if (!u) { if (!end || D.z < 20 || fx * end > .2 || v < .5) return null; u = { end, d: (D.z < 27.6 ? 1 : -1) * end, back: 0, t: 0 }; tell('edge'); }
    if (fx * u.end > .985 || (u.t += 1) > 900) { u = null; return null; }
    if (u.back > 0) return { x: u.d, y: 1, cap: 2.2 }; return { x: -u.d, y: -1, cap: 3.4 }; } // x: рука на руле, вправо плюс
  function physics(dt, i) {
    const a = autopilot() ?? homeward(dt, i); if (u?.back > 0) u.back -= dt; const inX = a ? a.x : i.x, inY = a ? a.y : i.y, hand = a ? !!a.brake : i.brake;
    const soft = D.kind === 'grass' || D.kind === 'ground', dir = v < -.05 ? -1 : 1; let gas = 0, brk = 0;
    if (inY < -.05) v < -.3 ? brk = -inY : gas = -inY; else if (inY > .05) v > .3 ? brk = inY : gas = -inY;
    let top = a?.cap ?? (soft ? 6.5 : VMAX);
    if (!a && D.z > 20) { const e = sin(D.yaw) * v > 0 ? TURN[1] - D.x : D.x - TURN[0]; if (abs(sin(D.yaw)) > .5) top = min(top, sqrt(12 + 6 * max(0, e))); } // к концу улицы ход плавно падает
    // впереди конец дороги или люди: заранее сбрасываем ход, на полном ходу никуда не упираемся
    const s0 = sin(D.yaw), k0 = cos(D.yaw), go = gas < 0 || (!gas && v < 0) ? -1 : 1, reach = v * v / 7 + 4.5; let free = 99;
    if (!a) for (let d = 2.2; d < reach; d += .8) if (!open(D.x + s0 * d * go, D.z + k0 * d * go)) { free = d - 2.6; break; } const road = free;
    for (const q of discs) { const dx = q.x - D.x, dz = q.z - D.z, f = (dx * s0 + dz * k0) * go, l = abs(dx * k0 - dz * s0); if (f > 0 && f < reach + 2 && l < HW + q.r + .35) { free = min(free, f - HL - q.r - .5); if (q.who && f < reach) q.who.dodge?.(D.x, D.z); } }
    // крутой склон и ступени: колёса не лезут
    { const e = HL + .1, g0 = land(D.x + s0 * (e - .9) * go, D.z + k0 * (e - .9) * go); for (const l of [-.7, .7]) { const g = land(D.x + s0 * e * go + k0 * l, D.z + k0 * e * go - s0 * l); if (abs(g - g0) > .5) free = min(free, 0); } }
    const cap = free > 90 ? 99 : sqrt(max(0, 7 * free)); if (road < .4 && gas && abs(v) < .6) { if ((edgeT += dt) > .4 && edgeT < 90) { edgeT = 99; tell('edge'); } } else if (free > 2) edgeT = 0;
    const lim = min(gas < 0 ? VREV : top, cap), V0 = abs(v);
    if (gas > 0) v += gas * 4.4 * (1 - .62 * cl(v / VMAX)) * dt; else if (gas < 0) v += gas * 3 * dt;
    if (brk) v -= dir * min(V0, brk * 8.5 * dt); if (hand) v -= dir * min(abs(v), 5.5 * dt);
    if (!gas && !brk) v -= dir * min(abs(v), (.55 + abs(v) * .09 + (soft ? 1 : 0)) * dt);
    if (abs(v) > lim) v = sign(v) * max(lim, abs(v) - (cap < top ? 14 : 5) * dt);
    // руль: на скорости угол меньше, поворот мягкий; ручник срывает зад
    const smax = (a ? .78 : .60) / (1 + (v * v) / 62), want = -inX * smax; steer += cl(want - steer, -2.6 * dt, 2.6 * dt) * (abs(want) < abs(steer) ? 1.5 : 1);
    const w = v * tan(steer) / BASE * (hand && abs(v) > 3 ? 1.55 : 1); D.yaw = wrap(D.yaw + w * dt);
    side += (hand && abs(v) > 3 ? -w * v * .55 : 0) * dt; side -= side * ease(hand ? 1.6 : 6.5, dt); D.slip = cl(abs(side) / 2.4 + (brk > .9 && V0 > 8 ? .25 : 0) + max(0, abs(w * v) - 5.2) * .12);
    const s = sin(D.yaw), k = cos(D.yaw); D.x += (s * v + k * side) * dt; D.z += (k * v - s * side) * dt;
    // удары: выталкиваем кузов и гасим скорость в сторону препятствия
    let hit = 0; const g = y; bumpT -= dt;
    const push = (d, ax, az) => { D.x += ax * d; D.z += az * d; const vx = s * v + k * side, vz = k * v - s * side, vn = vx * ax + vz * az; if (vn < 0) { hit = max(hit, -vn); const q = vn * 1.12; v -= q * (ax * s + az * k); side -= q * (ax * k - az * s); } };
    for (let n = 0; n < 3; n++) { let deep = null, best = .002; for (const c of near) { if (c.off || c.y1 < g + .25 || c.y0 > g + 1.4) continue; const t = touch(c, D.x, D.z, s, k); if (t && t[0] > best) { best = t[0]; deep = [...t]; } } if (!deep) break; push(...deep); }
    for (const q of discs) { const dx = q.x - D.x, dz = q.z - D.z, f = cl(dx * s + dz * k, -HL, HL), l = cl(dx * k - dz * s, -HW, HW), ex = D.x + s * f + k * l - q.x, ez = D.z + k * f - s * l - q.z, d = hypot(ex, ez); if (d < q.r && d > 1e-4) push(q.r - d, ex / d, ez / d); }
    if (hit > .5) { if (u) { u.back = u.back > 0 ? 0 : 1.1; } if (bumpT < 0 && hit > .9) { bumpT = .5; D.hit = cl(hit / 9); lpV += (v >= 0 ? -1 : 1) * hit * .10; tell('bump'); } }
    // кузов на пружинах: приседает, клюёт носом, кренится наружу
    const acc = cl((v - was) / max(dt, .004), -9, 6); was = v; const lat = cl(w * v, -7, 7);
    lpV += (-acc * .0062 - leanP) * 90 * dt; lpV -= lpV * ease(11, dt); leanP = cl(leanP + lpV * dt, -.09, .09); lrV += (lat * .0105 - leanR) * 70 * dt; lrV -= lrV * ease(9, dt); leanR = cl(leanR + lrV * dt, -.09, .09);
    spin = (spin + v / WR * dt) % (2 * PI); D.speed = v; D.gas = abs(gas); D.brake = max(brk, hand ? 1 : 0);
    revs(dt);
  }
  function revs(dt) { const q = abs(v); let n = 1; while (n < 4 && q > GEARS[n]) n++; const r = q < .2 ? .12 + D.gas * .2 : .28 + .62 * (q - GEARS[n - 1] * .55) / (GEARS[n] - GEARS[n - 1] * .55); D.rpm += (cl(r + D.gas * .06) - D.rpm) * ease(9, dt);
  }

  // ---------- тень на ходу: общая карта теней неподвижна, поэтому тень едущей машины считаем формулой ----------
  let sun = null; const su = { uS: { value: V() }, uK: { value: 0 }, uM: { value: null }, uX: { value: new THREE.Matrix4() }, uH: { value: 0 } };
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(13, 13).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: su,
    vertexShader: 'varying vec3 p; varying vec4 q; uniform mat4 uX; void main(){ p=position; vec4 w=modelMatrix*vec4(position,1.); q=uX*w; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `#include <packing>
      varying vec3 p; varying vec4 q; uniform vec3 uS; uniform float uK,uH; uniform sampler2D uM;
      float box(vec3 a, vec3 b){ vec3 d=uS+1e-4, m=(a-p)/d, n=(b-p)/d, lo=min(m,n), hi=max(m,n); float t0=max(max(lo.x,lo.y),lo.z), t1=min(min(hi.x,hi.y),hi.z); return smoothstep(0.,.10+.10*max(t0,0.),t1-max(t0,0.)); }
      void main(){ float k=max(box(vec3(-.80,.18,-1.76),vec3(.80,.93,1.78)),box(vec3(-.60,.9,-1.5),vec3(.60,1.38,.45)));
        if(uH>.5){ vec3 c=q.xyz/q.w; float l=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*.0012; l+=step(c.z-.002,unpackRGBAToDepth(texture2D(uM,c.xy+o)))*.25; } if(all(lessThan(abs(c.xy-.5),vec2(.5)))) k*=l; }
        k*=uK*smoothstep(6.4,5.,max(abs(p.x),abs(p.z))); if(k<.004) discard; gl_FragColor=vec4(.02,.03,.05,k); }` }));
  shade.name = 'drive:shadow'; shade.position.y = .02; shade.renderOrder = 1; shade.visible = false; shade.castShadow = shade.receiveShadow = false; root.add(shade);
  // свет фар на дороге: пятно перед машиной, без настоящих источников
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 20, 3, 12).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p=vec2(position.x,position.z+10.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform float uK; float cone(float x){ float w=.35+p.y*.17; return exp(-x*x/(w*w)); }
      void main(){ float k=(cone(p.x-.55)+cone(p.x+.55))*smoothstep(0.,1.6,p.y)*pow(max(0.,1.-p.y/20.),1.6)*smoothstep(4.5,3.2,abs(p.x)); gl_FragColor=vec4(vec3(1.,.86,.62)*k*uK,1.); }` }));
  beam.name = 'drive:beam'; beam.frustumCulled = false; beam.position.set(0, 0, 11.7); beam.renderOrder = 1; beam.visible = false; root.add(beam);
  function drape() { const P = beam.geometry.attributes.position, e = root.matrixWorld.elements; // пятно лежит по рельефу
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i) + 11.7; P.setY(i, land(e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14]) + .05 - e[1] * x - e[9] * z - e[13]); } P.needsUpdate = true; }
  const mInv = new THREE.Quaternion();
  function shadow() { sun ??= scene.children.find(o => o.isDirectionalLight); const d = (ctx.U?.uSunR ?? ctx.U?.uSunD)?.value, H = ctx.state.hour; if (!d || !sun) return;
    su.uK.value = H > 5.5 && H < 20.5 ? .52 * cl(d.y * 6) * (1 - .8 * cl(((ctx.state.clouds ?? 0) - .4) / .5)) : 0; const l = max(d.y, .26); su.uS.value.set(d.x, l, d.z).normalize().applyQuaternion(mInv.copy(root.quaternion).invert());
    const t = sun.shadow?.map?.texture; su.uH.value = t && sun.castShadow ? 1 : 0; if (t) { su.uM.value = t; su.uX.value.copy(sun.shadow.matrix); } }
  const casts = []; let casting = true; function cast(on) { if (casting === on) return; casting = on; if (!on) { casts.length = 0; root.traverse(o => { if (o.castShadow) { casts.push(o); o.castShadow = false; } }); } else for (const o of casts) o.castShadow = true; shade.visible = !on; ctx.shadowsDirty(); }

  // ---------- камера ----------
  const eye = V(), from = V(), at = V(), dirV = V(); let glide = 0, dist = 5, idle = 9, lastYaw = 0, lastPitch = 0, offYaw = 0, back = false;
  try { D.inside = sessionStorage.getItem('kvartira.car') === '1'; } catch { /* закрыто */ }
  function view(dt) {
    const p = ctx.player, looked = abs(wrap(p.yaw - lastYaw)) + abs(p.pitch - lastPitch) > 1e-4; if (looked) { idle = 0; offYaw = wrap(offYaw + p.yaw - lastYaw); } else idle += dt;
    const rev = v < -1.2; if (rev !== back && idle > .6) back = rev; const home = !D.inside && back ? PI : 0; // задним ходом смотрим назад
    if (idle > 1.1 && abs(v) > 1) { offYaw += wrap(home - offYaw) * ease(2.6, dt); p.pitch += ((D.inside ? -.06 : -.16) - p.pitch) * ease(2, dt); }
    if (D.inside) offYaw = cl(offYaw, -2.5, 2.5);
    p.yaw = wrap(D.yaw + PI + offYaw); p.pitch = cl(p.pitch, D.inside ? -.9 : -1.1, D.inside ? .7 : .35); lastYaw = p.yaw; lastPitch = p.pitch;
    dirV.set(-sin(p.yaw) * cos(p.pitch), sin(p.pitch), -cos(p.yaw) * cos(p.pitch));
    if (D.inside) { root.updateMatrixWorld(); eye.set(...EYES[D.seat]).applyMatrix4(root.matrixWorld); }
    else { at.set(D.x, y + 1.35, D.z); const far = 5.1 + abs(v) * .055; let r = far; for (let d = 1.6; d < far; d += .3) { const x = at.x - dirV.x * d, z = at.z - dirV.z * d, h = at.y + .35 - dirV.y * d; if (h < land(x, z) + .3 || near.some(c => !c.off && h > c.y0 - .2 && h < c.y1 + .2 && x > c.x0 - .25 && x < c.x1 + .25 && z > c.z0 - .25 && z < c.z1 + .25)) { r = max(1.6, d - .35); break; } }
      dist = r < dist ? r : dist + (r - dist) * ease(3, dt); eye.copy(at).addScaledVector(dirV, -dist); eye.y += .35; }
    if (glide < 1) { glide = min(1, glide + dt / .7); const q = glide * glide * (3 - 2 * glide); camera.position.lerpVectors(from, eye, q); } else camera.position.copy(eye);
    camera.rotation.set(p.pitch, p.yaw, D.inside ? -(roll + leanR * .5) : 0);
  }

  // ---------- сел, вышел ----------
  const world = (a, b, o = V()) => o.set(D.x + cos(D.yaw) * a + sin(D.yaw) * b, 0, D.z - sin(D.yaw) * a + cos(D.yaw) * b);
  let shutD = false; // занята
  const seatM = new THREE.Matrix4(), off = V(), door = { pos: V(), r: 1.9, aim: 1.1, get off() { return shutD || !!room() && (abs(D.speed) > .6 || place() < 0); }, set off(v) { shutD = v; }, label: () => ctx.repair?.ask === 'start' ? 'Start the engine' : room() && place() > 0 ? 'Get in with friends' : ctx.friend?.out && close(ctx.friend) ? 'Get in the Mini together' : 'Get in the Mini', act: () => ctx.repair?.ask === 'start' ? ctx.repair.start() : getIn() };
  const close = f => f?.pos && hypot(f.pos.x - D.x, f.pos.z - D.z) < 7 && abs(f.pos.y - D.y) < 2;
  function parkDoor() { world(HW, .15, door.pos).y = D.y + .95; }
  parkDoor(); ctx.interactables.push(door);
  function pose(dt) { root.visible = true; M.set?.(D.x, y, D.z, D.yaw, pitch, roll); if (!M.set) { root.position.set(D.x, y, D.z); root.rotation.set(pitch, D.yaw, roll, 'YXZ'); } D.y = y; M.wheels?.(steer, spin); M.lean?.(leanP, leanR);
    if (D.pass) { root.updateMatrixWorld(); seatM.makeTranslation(...SEAT.pass).premultiply(root.matrixWorld); } }
  // свободное место: руль, иначе первое пассажирское; -1: мест нет
  function place(but) { const t = room()?.car.seats(); return t ? [0, 1, 2, 3].find(i => i !== but && !t.has(i)) ?? -1 : 0; }
  D.seatM = (i, m) => m.makeTranslation(...HIPS[i]).premultiply(root.matrixWorld);
  function getIn() {
    const p = ctx.player; if (D.on) return; const n = place(); if (n < 0 || n && abs(D.speed) > .6) return; D.seat = n; D.on = true; if (n) return ridePass(p); D.busy = false; door.off = true; v = side = steer = was = leanP = leanR = lpV = lrV = 0; u = null; glide = 0; nx = 1e9; edgeT = 0; from.copy(camera.position);
    for (const c of M.colliders ?? []) c.off = true; lastYaw = p.yaw; lastPitch = p.pitch; offYaw = wrap(p.yaw - D.yaw - PI); idle = 1; dist = 3; y = D.y;
    const f = ctx.friend; if (f?.ride && f.out && close(f)) { D.pass = f; if (f.ride({ m: seatM, x: D.x, y: D.y, z: D.z }) === false) D.pass = null; }
    M.inside?.(D.inside); cast(false); p.ride = ride; pose(0); tell('in'); }
  // пассажир: машину ведёт друг, мы только смотрим
  function ridePass(p) { door.off = true; glide = 0; edgeT = 0; u = hm = null; from.copy(camera.position); lastYaw = p.yaw; lastPitch = p.pitch; offYaw = wrap(p.yaw - D.yaw - PI); idle = 1; dist = 3; nx = 1e9; M.inside?.(D.inside); p.ride = ride; tell('in'); }
  // чужая машина: положение на этот кадр, s { x, z, yaw, speed, steer }
  D.follow = (s, dt) => { if (!D.busy) { D.busy = true; nx = 1e9; for (const c of M.colliders ?? []) c.off = true; cast(false); } dt = min(dt, .1); const g = s.speed - v; D.x = s.x; D.z = s.z; D.yaw = s.yaw; v = D.speed = s.speed; steer = s.steer; side = leanP = leanR = 0; spin = (spin + v / WR * dt) % (2 * PI); level(dt); D.kind = kindAt(D.x, D.z); D.gas = cl(D.gas + (g > .02 ? 4 : -2) * dt); D.brake = g < -.05 ? 1 : 0; D.slip = 0; revs(dt); pose(dt); shadow(); parkDoor();
    const H = ctx.state.hour, dark = H < 6.2 || H > 19.6; M.lights?.({ brake: D.brake > .05, head: dark }); beam.visible = dark; if (dark) { beam.material.uniforms.uK.value = .2; root.updateMatrixWorld(); drape(); } };
  // чужая машина встала
  D.rest = (x, z, yaw, quiet) => { D.busy = false; D.x = x; D.z = z; D.yaw = yaw; v = side = steer = leanP = leanR = 0; level(0); pose(0); beam.visible = false; D.speed = D.gas = D.rpm = D.slip = D.brake = 0; M.lights?.({ brake: false, head: false }); for (const c of M.colliders ?? []) c.off = false; M.park?.(); if (casting) ctx.shadowsDirty(); else cast(true); parkDoor(); if (!quiet) ctx.sound?.play?.('shut', { pos: [D.x, D.y + 1, D.z], gain: .3 }); };
  // руль освободился: пассажир спереди или сзади может взять его сам
  function take() { D.seat = 0; D.busy = false; for (const c of M.colliders ?? []) c.off = true; cast(false); nx = 1e9; v = side = 0; y = D.y; glide = 0; from.copy(camera.position); }
  function passOut(force) { const p = ctx.player; gather(); crowd(); const q = spot(D.seat % 2 ? [...RIGHT, ...AROUND] : AROUND); if (!q && !force) return false; D.on = false; D.seat = 0; M.inside?.(false); land1(p, q); door.off = false; tell('out'); return true; }
  const land1 = (p, q) => { p.ride = null; if (q) { p.x = q.x; p.z = q.z; p.y = land(q.x, q.z); p.vy = 0; p.yaw = atan2(-(D.x - q.x), -(D.z - q.z)) + (q.x === D.x ? 0 : .5); p.pitch = -.05; } };
  // свободное место рядом с машиной, где можно встать ногами
  const W = ctx.worldWalls, inWorld = (x, z) => !W?.some(c => x > c.x0 - .6 && x < c.x1 + .6 && z > c.z0 - .6 && z < c.z1 + .6) && x > -43 && x < 56.4 && z > -61 && z < 34.4;
  function spot(list) { for (const [a, b] of list) { world(a, b, off); if (inWorld(off.x, off.z) && abs(land(off.x, off.z) - y) < .7 && !blockedAt(off.x, off.z) && !discs.some(q => hypot(q.x - off.x, q.z - off.z) < q.r + .3)) return { x: off.x, z: off.z }; } return null; }
  const LEFT = [[1.35, .1], [1.35, -.7], [1.35, .9]], RIGHT = [[-1.35, .1], [-1.35, -.7], [-1.35, .9]], ENDS = [[0, -2.35], [0, 2.35]], AROUND = [...LEFT, ...RIGHT, ...ENDS, [2, 0], [-2, 0], [1.4, 2.4], [-1.4, 2.4], [1.4, -2.4], [-1.4, -2.4], [0, -3.2], [0, 3.2]];
  function getOut(force) {
    if (D.seat) return passOut(force); const p = ctx.player, q = spot(AROUND); if (!q && !force) return false;
    if (force && beyond()) { D.x = D.x < 0 ? -38 : 50; D.z = 27.5; D.yaw = sign(sin(D.yaw) || 1) * PI / 2; } hm = null; idleT = 0; // героя унесло, машина не должна остаться там, куда не дойти
    v = side = 0; level(0); leanP = leanR = steer = 0; pose(0); beam.visible = false; D.on = false; D.speed = D.gas = D.rpm = D.slip = D.brake = 0; M.lights?.({ brake: false, head: false }); M.inside?.(false); for (const c of M.colliders ?? []) c.off = false; M.park?.(); cast(true);
    if (D.pass) { const f = D.pass, s = spot([...RIGHT, ...ENDS, ...LEFT.slice(1)].filter(s => { world(...s, off); return !q || hypot(off.x - q.x, off.z - q.z) > .8; })) ?? q; D.pass = null; f.ride(null, s ?? { x: D.x, z: D.z }); }
    land1(p, q);
    door.off = false; parkDoor(); tell('out'); return true; }

  // ---------- кадр за рулём ----------
  const exit = { pos: V(), label: () => 'Get out', act: () => getOut() }; let look = 0, can = false, dual = 0; const mySeat = new THREE.Matrix4();
  const ride = { figure: false, target: null, act: () => { if (abs(v) < .8) getOut(); }, view: () => { D.inside = !D.inside; glide = 0; from.copy(camera.position); idle = 1; if (D.inside) offYaw = 0; M.inside?.(D.inside); try { sessionStorage.setItem('kvartira.car', D.inside ? '1' : ''); } catch { /* закрыто */ } }, leave: () => { if (D.on) getOut(true); },
    step(dt, i) {
      dt = min(dt, .05); const p = ctx.player, R = room(); if (D.seat) { if (R?.car.driver() == null && !D.busy && abs(i.y) > .3 && !R?.car.seats().has(0)) take(); else return passenger(dt, p, R); }
      if (R && (dual -= dt) < 0) { dual = .3; const h = R.car.driver(); if (h != null && R.car.first(h)) { const n = place(0); D.seat = max(0, n); if (n > 0) { D.speed = v = 0; return passenger(dt, p, R); } getOut(true); return; } }
      if (dt > 0) { gather(); crowd(); const n = Math.ceil(dt / .017); for (let j = 0; j < n; j++) physics(dt / n, i); if (abs(v) < .02 && !i.y) v = 0; level(dt); D.kind = kindAt(D.x, D.z); }
      pose(dt); shadow(); const H = ctx.state.hour; const dark = H < 6.2 || H > 19.6; M.lights?.({ brake: D.brake > .05, head: dark }); beam.visible = dark; if (dark) { beam.material.uniforms.uK.value = .2; root.updateMatrixWorld(); drape(); }
      p.x = D.x; p.y = y; p.z = D.z; view(dt); body(dt); // p.speed не трогаем: 0, шаги молчат
      if ((look -= dt) < 0) { look = .25; can = abs(v) < .8 && !u && !hm && !!spot(AROUND); } ride.target = can && abs(v) < .8 ? exit : null; exit.pos.copy(root.position);
    } };
  // своё тело за стеклом, когда камера снаружи
  function body(dt) { const H = ctx.heroFigure; ride.figure = !D.inside && !!H?.car; if (!ride.figure) return; root.updateMatrixWorld(); H.car(dt, { m: D.seatM(D.seat, mySeat), wheel: !D.seat, back: D.seat > 1, steer }); }
  function passenger(dt, p, R) { if (!R) { getOut(true); return; } R.car.sync(dt); if ((dual -= dt) < 0) { dual = .3; const o = R.car.at(D.seat); if (o && R.car.first(o)) { const n = place(D.seat); if (n < 0) { getOut(true); return; } D.seat = n; if (!n) return take(); } }
    p.x = D.x; p.y = y; p.z = D.z; view(dt); body(dt); if ((look -= dt) < 0) { look = .25; gather(); crowd(); can = abs(v) < .8 && !!spot(AROUND); } ride.target = can && abs(v) < .8 ? exit : null; exit.pos.copy(root.position); }
  // пассажир пишет в чат или ему звонят: машина едет дальше
  ctx.updaters.push(dt => { const p = ctx.player; if (D.on && D.seat && p.active && p.paused && !p.pauses.has('menu') && dt > 0) passenger(min(dt, .05), p, room()); });
  let hum = null; ctx.updaters.push(() => { const on = D.busy && !D.on && hypot(camera.position.x - D.x, camera.position.z - D.z) < 60; if (on && !hum) hum = ctx.sound?.loop?.('engLow', { pos: D, gain: .3 }) ?? null; else if (!on && hum) { hum(); hum = null; } });
  ctx.on('room', on => { if (on) return; if (D.on && D.seat) getOut(true); if (D.busy) D.rest(D.x, D.z, D.yaw, true); });
  Object.defineProperty(D, 'steer', { get: () => steer });
  Object.assign(D, { getIn, getOut, put(x, z, yaw) { D.x = x; D.z = z; D.yaw = yaw; v = 0; nx = 1e9; level(0); pose(0); } }); // put: только для проверок
}
