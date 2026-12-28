// ПАТРУЛЬ: белый бус периодически едет по улице. Увидят героя: двое выходят и идут за ним; догнали: сцена в салоне и снова угол дома.
// Люди и машина выдуманные: ни марок, ни эмблем, ни номера, ни оружия. Договор с соседями: patrol.md в заметках сессий.
// Во двор, подъезд, магазин, квартиру и ботсад не заходят: граница одна, функция safe().
import * as THREE from 'three';

const { sin, cos, PI, abs, min, max, hypot, atan2, random, sign, round } = Math, TAU = PI * 2;
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rr = (a, b) => a + random() * (b - a), pick = a => a?.length ? a[random() * a.length | 0] : null, wrap = a => a - TAU * round(a / TAU);
const curve = K => x => { let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; const [a, b] = [K[i], K[i + 1]]; return lerp(a[1], b[1], cl((x - a[0]) / (b[0] - a[0]))); };

// ================= НАСТРОЙКИ =================
const FIRST = [65, 110], PAUSE = [120, 240];        // секунды до первого проезда и между проездами
const FAR = 440, CRUISE = 13, SLOW = 5.6;           // откуда выезжает из дымки, м; скорость вдали и рядом с героем, м/с
const SEE = 28, SIDE = -.26, NOTICE = .35;          // дальность взгляда, косинус угла от носа (около 105 градусов), сколько надо видеть, с
const REACT = 2.2, RUN = 3.75, WALK = 1.7;          // запас героя, с; бег двоих (герой бежит 4.3) и шаг, м/с
const CAMO = '#00c400'; // чистый зелёный: шейдер фигуры (friend.js) кладёт сюда пиксельный камуфляж
const LOOK = [ // один в полной форме, второй в оливковой футболке; у обоих кепи с козырьком и песочные ботинки
  { name: 'one', long: 1, cap: CAMO, height: 1.82, build: 1.08, skin: '#d3a283', eyes: '#5d6470', hair: { color: '#3a2d22', top: .024, side: .008, back: .009, line: 0, wave: 0 }, beard: { amount: .45, len: .002 }, mustache: { amount: .5, len: .003 }, shirt: CAMO, pants: CAMO, loose: .010, shoes: '#96794f', sole: '#5f5038', socks: '#96794f' },
  { name: 'two', long: 0, cap: CAMO, height: 1.77, build: 1.04, skin: '#dcae90', eyes: '#6a5a40', hair: { color: '#5a4632', top: .022, side: .007, back: .008, line: 0, wave: 0 }, beard: { amount: 0, len: 0 }, mustache: { amount: 0, len: 0 }, shirt: '#4e553d', pants: CAMO, loose: .010, shoes: '#a08259', sole: '#66563d', socks: '#a08259' }];

export default async function (ctx) {
  const { scene, camera, PLAN, state, query } = ctx, { BLD, SHOP } = PLAN, tick = () => new Promise(r => setTimeout(r));
  const ground = (x, z) => ctx.groundAt?.(x, z) ?? ctx.groundY?.(x, z) ?? 0;
  state.patrol ??= true;

  // ================= ГРАНИЦА =================
  // Улица это полоса перед домом. Всё, что за линией торца, внутри дома и магазина или заметно выше земли, для патруля закрыто.
  const EDGE = 8, FRONT = BLD.z1 + 2.7;             // за углом дома начинается двор; двери магазина
  const safe = (x, z, y) => z < EDGE || (x > BLD.x0 && x < BLD.x1 && z < BLD.z1) || (x > SHOP.x0 && x < SHOP.x1 && z < FRONT) || (y !== undefined && y > ground(x, z) + 2.2);

  // ================= БУС: нос к +z, правый борт x < 0 =================
  const top = curve([[-2.66, 2.0], [-2.56, 2.2], [-2.2, 2.31], [-.6, 2.34], [.9, 2.29], [1.2, 2.2], [1.95, 1.34], [2.1, 1.25], [2.5, 1.06], [2.64, .92]]);
  const wide = curve([[-2.66, .95], [-2.5, .99], [-1, 1], [1.6, 1], [2.1, .97], [2.42, .89], [2.64, .74]]);
  const ZF = 1.72, ZR = -1.58, AR = .43, WY = .35;
  const low = z => max(.33, ...[ZF, ZR].map(c => abs(z - c) < AR ? WY + Math.sqrt(AR * AR - (z - c) ** 2) : 0));
  const LV = [.62, .95, 1.2, 1.29, 1.9, 2.03], DOOR = [-.2, .92], WIN = [[1.06, 1.74], [-.1, .82], [-2.42, -.34]], CO = { w: '#e9eae6', g: '#3b464e', d: '#232426' };
  const Z = [...new Set([-2.66, -2.6, -2.5, -2.42, -2.2, -.9, -.34, -.2, -.1, .3, .82, .92, 1.06, 1.2, 1.26, 1.5, 1.74, 1.9, 1.95, 2.03, 2.3, 2.42, 2.54, 2.6, 2.64, ...[ZF, ZR].flatMap(c => [-1, -.94, -.77, -.5, 0, .5, .77, .94, 1].map(k => c + k * AR))].map(z => +z.toFixed(3)))].sort((a, b) => a - b);
  const NR = LV.length + 6;                         // ряды: низ, уровни борта, пять точек до середины крыши
  const at = (i, j, k = 1) => { const z = Z[i], H = top(z), w = wide(z), y1 = min(LV.at(-1), H - .05), tum = y => 1 - .11 * ss(1.15, 2.35, y) - .05 * ss(.75, .3, y);
    if (j <= LV.length) { const y = j ? max(low(z) + j * .001, min(LV[j - 1], H - .05 - (LV.length - j) * .002)) : low(z); return [w * tum(y) * k, y, z]; }
    const a = (j - LV.length) / 5 * PI / 2; return [w * tum(y1) * cos(a) ** .72 * k, y1 + (H - y1) * sin(a) ** .8, z]; };
  const glassAt = (z, j) => j === 4 && WIN.some(([a, b]) => z > a && z < b) && top(z) > 1.34 || (z > 1.26 && z < 1.9 && j >= LV.length + 1);
  const col = new THREE.Color();
  class Kit { // вершины с цветом; uv.x вид свечения, uv.y высота над землёй для отражений
    constructor() { this.b = new ctx.Batch(); }
    tri(pts, ns, c, kind = 0) { const b = this.b, k = b.p.length / 3; col.set(c); pts.forEach((p, i) => { b.p.push(...p); b.n.push(...(ns[i] ?? ns[0])); b.c.push(col.r, col.g, col.b); b.t.push(kind, p[1]); }); for (let i = 2; i < pts.length; i++) b.i.push(k, k + i - 1, k + i); }
    flat(pts, c, kind) { const [a, b, d] = pts, u = [0, 1, 2].map(i => b[i] - a[i]), v = [0, 1, 2].map(i => d[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; this.tri(pts, [n.map(q => q / l)], c, kind); }
    box(x0, y0, z0, x1, y1, z1, c, kind = 0) { const b = this.b, k = b.t.length; b.box(x0, y0, z0, x1, y1, z1, c); for (let i = k; i < b.t.length; i += 2) { b.t[i] = kind; b.t[i + 1] = b.p[i / 2 * 3 + 1]; } }
    geo(g, m, c, kind = 0) { const b = this.b, k = b.t.length; b.geo(g, m, c); for (let i = k; i < b.t.length; i += 2) { b.t[i] = kind; b.t[i + 1] = b.p[i / 2 * 3 + 1]; } }
    mesh(mat, name) { const m = this.b.mesh(mat, false, false); m.name = 'patrol:' + name; m.matrixAutoUpdate = true; return m; } }
  // сетка борта и крыши; sx: сторона, inner: внутренняя обшивка
  function shell(K, sx, inner, part) { const P = Z.map((_, i) => Array.from({ length: NR }, (_, j) => { const p = at(i, j); if (inner) { p[0] *= .945; p[1] = max(.6, p[1] - (j > LV.length ? .05 : 0)); } p[0] *= sx; return p; })), N = P.map(r => r.map(() => [0, 0, 0]));
    const cell = (i, j) => [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]], f = sx * (inner ? -1 : 1);
    for (let i = 0; i + 1 < Z.length; i++) for (let j = 0; j + 1 < NR; j++) { const [a, b, c, d] = cell(i, j), u = [0, 1, 2].map(k => c[k] - a[k]), v = [0, 1, 2].map(k => d[k] - b[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const [p, q] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) for (let k = 0; k < 3; k++) N[p][q][k] -= n[k] * f; }
    for (const r of N) r.forEach((n, j) => { if (j === NR - 1) n[0] = 0; const l = hypot(...n) || 1; for (let k = 0; k < 3; k++) n[k] /= l; });
    for (let i = 0; i + 1 < Z.length; i++) for (let j = 0; j + 1 < NR; j++) { const z = (Z[i] + Z[i + 1]) / 2, door = sx < 0 && z > DOOR[0] && z < DOOR[1] && j < LV.length; if (part === 'door' ? !door : door) continue; const g = glassAt(z, j); if (inner && (g || z > 2.0 || (j < 1))) continue;
      const c = inner ? (j < 3 ? '#8d8f8a' : j < LV.length ? '#b9bab3' : '#cfcfc7') : g ? CO.g : j < 1 && (z > 2.3 || z < -2.5) ? CO.d : CO.w; let q = cell(i, j), n = [N[i][j], N[i + 1][j], N[i + 1][j + 1], N[i][j + 1]]; if (f > 0) { q = [q[0], q[3], q[2], q[1]]; n = [n[0], n[3], n[2], n[1]]; }
      K.tri(q, n, c); } }
  const body = new Kit(), door = new Kit(), trim = new Kit(), wheel = new Kit();
  shell(body, 1); shell(body, -1); shell(door, -1, false, 'door'); shell(trim, 1, true); shell(trim, -1, true); shell(trim, -1, true, 'door');
  // торцы: зад с двумя окнами, передок
  for (const [i, s] of [[0, -1], [Z.length - 1, 1]]) for (let j = 0; j + 1 < NR; j++) { const a = at(i, j), b = at(i, j + 1), X = [-1, -.88, -.05, .05, .88, 1]; for (let k = 0; k < 5; k++) { const q = [[a[0] * X[k], a[1], a[2]], [a[0] * X[k + 1], a[1], a[2]], [b[0] * X[k + 1], b[1], b[2]], [b[0] * X[k], b[1], b[2]]]; if (s < 0) q.reverse(); const glass = s < 0 && j === 4 && (k === 1 || k === 3); body.tri(q, [[0, 0, s]], glass ? CO.g : j < 1 ? CO.d : CO.w); if (s < 0 && !glass) trim.tri(q.map(p => [p[0] * .94, max(.6, p[1]), p[2] + .05]).reverse(), [[0, 0, 1]], '#a9aaa4'); } }
  // мелочи: решётка, фары, фонари, зеркала, швы, ручки, пороги
  { const T = trim, D = CO.d; T.box(-.44, .7, 2.6, .44, .86, 2.665, '#17181a'); for (const y of [.74, .79]) T.box(-.43, y, 2.66, .43, y + .012, 2.672, '#4d4f51'); T.box(-.72, .36, 2.5, .72, .58, 2.69, D); T.box(-.92, .36, -2.74, .92, .56, -2.6, D);
    for (const s of [-1, 1]) { const b = (x0, y0, z0, x1, y1, z1, c, k) => T.box(min(s * x0, s * x1), y0, z0, max(s * x0, s * x1), y1, z1, c, k);
      b(.455, .68, 2.5, .79, .915, 2.652, D); b(.475, .7, 2.5, .765, .895, 2.668, '#aab3b8', 1); b(.55, .73, 2.6, .69, .865, 2.674, '#e4e9ea', 1); b(.77, .72, 2.38, .87, .88, 2.52, '#c98a3a'); b(.8, .98, -2.69, .93, 1.36, -2.6, '#8f1f1a', 2); b(.8, 1.37, -2.69, .93, 1.47, -2.6, '#c07a34');
      b(1.02, 1.3, 1.46, 1.2, 1.6, 1.56, D); b(.95, 1.32, 1.48, 1.05, 1.36, 1.54, D);
      for (const z of [1.0, 1.82]) { const y1 = min(1.24, top(z) - .06); for (const [a, c] of [[.45, .7], [.7, .95], [.95, y1]]) { const w = y => wide(z) * (1 - .05 * ss(.75, .3, y)) + .003; if (z === 1.82 && a < .8) continue; T.flat(s > 0 ? [[w(a), a, z + .006], [w(a), a, z - .006], [w(c), c, z - .006], [w(c), c, z + .006]] : [[-w(a), a, z - .006], [-w(a), a, z + .006], [-w(c), c, z + .006], [-w(c), c, z - .006]], '#55585a'); } }
      b(1, 1.06, 1.12, 1.02, 1.09, 1.28, '#3a3c3e'); if (s > 0) b(.995, .86, -2.35, 1.01, .885, .95, '#c4c5c1'); }
    T.box(-1.012, .86, -2.35, -.995, .885, -.3, '#a6a8a5'); // рельс сдвижной двери
    door.box(-1.03, 1.05, .74, -1, 1.08, .88, '#3a3c3e');
    // ---------- салон ----------
    T.tri([[-.93, .6, -2.6], [-.93, .6, 2.1], [.93, .6, 2.1], [.93, .6, -2.6]], [[0, 1, 0]], '#4a4b49');
    const cloth = '#3f4650', cl2 = '#4a525d'; for (const s of [-1, 1]) { const z1 = s < 0 ? -.32 : .55; T.box(min(s * .42, s * .9), .92, -2.35, max(s * .42, s * .9), 1.06, z1, cloth); T.box(min(s * .82, s * .91), 1.06, -2.35, max(s * .82, s * .91), 1.27, z1, cl2); T.box(min(s * .5, s * .88), .6, -2.3, max(s * .5, s * .88), .92, z1 - .05, '#2c2e30'); }
    for (const x of [-.52, .08, .58]) { T.box(x - .24, .6, .98, x + .24, 1.02, 1.46, '#2f3338'); T.box(x - .23, 1.02, .92, x + .23, 1.58, 1.04, cloth); T.box(x - .12, 1.6, .94, x + .12, 1.8, 1.03, cl2); }
    T.box(-.9, .95, 1.72, .9, 1.28, 2.02, '#2a2b2d'); T.geo(new THREE.TorusGeometry(.19, .016, 6, 20).rotateX(-.5), new THREE.Matrix4().makeTranslation(.56, 1.36, 1.62), '#1b1c1d');
    T.box(-.14, 2.2, -.7, .14, 2.235, -.42, '#f3efe2', 4); for (const s of [-1, 1]) T.box(s * .62 - .012, 1.98, -2.2, s * .62 + .012, 2.005, .8, '#8b8d8c');
    // водитель остаётся за рулём; виден только со спины из салона
    const M = (x, y, z, a, b, c) => new THREE.Matrix4().makeScale(a, b, c).setPosition(x, y, z), S = new THREE.SphereGeometry(1, 14, 10); T.geo(S, M(.56, 1.36, 1.14, .23, .33, .14), '#4e533e'); T.geo(S, M(.56, 1.75, 1.17, .082, .11, .095), '#cfa081'); T.geo(S, M(.56, 1.79, 1.16, .092, .092, .105), '#3b4030'); for (const k of [-1, 1]) T.geo(S, M(.56 + k * .2, 1.38, 1.36, .055, .06, .22), '#4e533e'); }
  { const W = wheel, g = (r, w, n) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(PI / 2), I = new THREE.Matrix4(); W.geo(g(.35, .22, 20), I, '#1a1b1c'); W.geo(g(.215, .228, 14), I, '#8f9294'); W.geo(g(.07, .24, 8), I, '#5d6062'); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, x = .118; for (const s of [-1, 1]) W.box(s * x - .002, cos(a) * .14 - .028, sin(a) * .14 - .028, s * x + .002, cos(a) * .14 + .028, sin(a) * .14 + .028, '#3a3c3e'); } }
  await tick();
  // краска как у соседних машин (отражения и свет фонарей считает house.js), остальное своим материалом: свечение по uv.x
  const uL = { value: new THREE.Vector4() }, paint = scene.getObjectByName('house:car')?.material ?? ctx.mats.ext;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }); mat.onBeforeCompile = s => { s.uniforms.uL = uL; // фары, фонари, стоп, лампа салона
    s.vertexShader = 'varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=uv.x;');
    s.fragmentShader = 'varying float vK; uniform vec4 uL;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(vK>3.5?uL.w*4.:vK>1.5?uL.y+uL.z:vK>.5?uL.x:uL.w*.35);'); }; mat.customProgramCacheKey = () => 'patrol';
  const root = new THREE.Group(); root.name = 'patrol'; root.rotation.order = 'YXZ'; const bodyM = body.mesh(paint, 'body'), doorM = door.mesh(paint, 'door'), trimM = trim.mesh(mat, 'trim');
  const wg = wheel.b.mesh(mat, false, false).geometry, wheels = new THREE.InstancedMesh(wg, mat, 4); wheels.name = 'patrol:wheels'; wheels.frustumCulled = false; root.add(bodyM, doorM, trimM, wheels); root.visible = false; scene.add(root);
  // мягкие тени под бусом и двумя людьми, свет фар на дороге: одна сетка пятен
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 q; varying float k; void main(){ q=uv*2.-1.; k=float(gl_InstanceID); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 q; varying float k; uniform float uB; void main(){ if(k>2.5){ float w=.45+.35*(.5-.5*q.y), b=exp(-q.x*q.x/(w*w)*2.2)*smoothstep(1.,.2,q.y)*smoothstep(-1.,-.75,q.y)*smoothstep(1.,.6,abs(q.x)); b*=uB; gl_FragColor=vec4(1.,.88,.64,b*.16); return; } float a; if(k<.5){ vec2 d=max(abs(q)-vec2(.62,.80),0.)/vec2(.38,.20); a=.72*smoothstep(1.,0.,length(d)); } else a=.55*exp(-dot(q,q)*3.5)*step(length(q),1.); gl_FragColor=vec4(.02,.02,.03,a); }', uniforms: { uB: { value: 0 } } }), 4);
  spots.name = 'patrol:spots'; spots.frustumCulled = false; spots.visible = false; scene.add(spots);
  await tick();

  // ================= ДВОЕ =================
  // Фигуры, походка и позы из friend.js; тень своя, в общей сетке пятен.
  const team = [], F = ctx.friend, uCab = { value: 0 }; let skin = null;
  for (const [i, look] of LOOK.entries()) { const foot = (x, z, y) => ({ y: team[i]?.inside ? y : ground(x, z) + .02 }); let fig = null;
    fig = F?.Figure?.(look, foot); if (!fig) break; await tick();
    fig.root.name = 'patrol:man'; fig.root.visible = false;
    if (!skin) { const o = fig.mesh.material, k = o.customProgramCacheKey(); skin = o.clone(); skin.onBeforeCompile = (q, g) => { o.onBeforeCompile(q, g); q.uniforms.uCab = uCab; q.fragmentShader = 'uniform float uCab;\n' + q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*uCab*(.62+.38*normal.y);'); }; skin.customProgramCacheKey = () => k + ':cab'; } fig.mesh.material = skin; // свет плафона в салоне
    team.push({ fig, i, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, out: false, inside: true, goal: null, think: 0, stuck: 0, ghost: 0, t: 0 }); await tick(); }

  // ================= СОСТОЯНИЕ =================
  const V = { x: 0, z: 0, v: 0, dir: -1, yaw: 0, spin: 0, pitch: 0, brake: 0 }, pos = { x: 0, y: 0, z: 0, yaw: 0 };
  const box = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0, off: true }; ctx.colliders.push(box);
  let mode = 'away', T = 0, wait = query.has('patrol') ? 1 : rr(...FIRST), seen = 0, blind = false, unseen = 0, slide = 0, doorTo = 0, quiet = 0, scan = 0, sees = false, scene3 = null, saidAt = -99, clock = 0;
  const me = ctx.patrol = { get state() { return mode; }, pos, speed: 0, near: false, mine: true, team, safe, go: (from = FAR, dir = random() < .6 ? -1 : 1) => launch(from, dir) };
  const set = s => { if (mode === s) return; mode = s; T = 0; ctx.emit('patrol', s); };
  const local = (lx, lz) => { const c = cos(V.yaw), s = sin(V.yaw); return [V.x + lx * c + lz * s, V.z - lx * s + lz * c]; };
  const lines = k => ctx.friend?.patrolSay?.[k], names = { one: 'Старший', two: 'Второй' }, heroName = () => ctx.heroes?.[state.hero]?.ru ?? 'Денис';
  const say = (who, text, time = 2.4) => { if (!text) return; saidAt = clock; ctx.talk?.say?.({ who: who === 'hero' ? heroName() : ctx.friend?.patrolSay?.names?.[who] ?? names[who] ?? who, text, time }); };
  const openDoor = o => { if (doorTo === +o) return; doorTo = +o; const [x, z] = local(-1, .3); ctx.emit('patrolDoor', { open: o, pos: { x, y: pos.y, z } }); };
  // полоса: к дому едем носом в -x, от дома дальней стороной; стоящее на проезжей части объезжаем
  const road = (x, d) => d < 0 ? 25.1 + 2.2 * (1 - ss(5, 17, abs(x + 41))) : 28.9 - 2.8 * (1 - ss(5, 17, abs(x - 72)));
  // Mini, оставленную на дороге, объезжаем с той стороны, где ближе и есть место
  const bend = x => abs(x) > 120 ? (ctx.streetZ?.(x) ?? 27.3) - 27.3 : 0; // за домом улица поворачивает
  const lane = (x, d) => { const z = road(x, d) + bend(x), m = ctx.mini; if (!m || ctx.drive?.on || ctx.drive?.busy || !(m.z > 22 && m.z < 33)) return z; const k = 1 - ss(6, 18, abs(x - m.x)); const w = (m.box.z1 - m.box.z0) / 2 + 1.55; if (!k || abs(m.z - z) > w) return z; const c = [m.z - w, m.z + w].filter(q => q > 24.5 && q < 31).sort((a, b) => abs(a - z) - abs(b - z))[0]; return c === undefined ? z : lerp(z, c, k); };
  function launch(from, dir) { if (mode !== 'away') return false; survey(); const hx = cl((live() ? pick(crew())?.x : hero()?.x) ?? 0, -120, 120); V.dir = dir; V.x = hx - dir * from; V.z = lane(V.x, dir); V.v = CRUISE; V.yaw = dir * PI / 2; seen = unseen = slide = doorTo = 0; blind = false; for (const m of team) stow(m); set('drive'); return true; }
  const hero = () => ctx.player && Object.keys(ctx.player).length ? ctx.player : null;

  // ---------- комната: бус ведёт хост, идут за ближайшим, кого видно; гости рисуют присланное ----------
  const HERO = ['denis', 'vlados', 'romanych', 'danych', 'natusha', 'yarik', 'tamara', 'natasha'], MODES = ['away', 'drive', 'stop', 'chase', 'wait', 'back'];
  const live = () => ctx.room?.on ? ctx.room : null, crew = () => { const l = [], q = hero(); if (q?.active) l.push(q); for (const o of live()?.others.values() ?? []) if (o.seen && !o.npc) l.push(o); return l; };
  const inCar = o => o === hero() ? !!ctx.drive?.on : o.pose < 0, away = o => inCar(o) || safe(o.x, o.z, o.y); let prey = null, preyT = 0;
  const mine = b => { if (me.mine !== b) { me.mine = b; ctx.emit('patrolMine', b); } };
  const spots1 = o => !o.paused && !away(o) && (fromVan(o) || team.some(m => m.out && !m.step && hypot(o.x - m.x, o.z - m.z) < SEE && sight([m.x, m.y + 1.6, m.z], chest(o))));
  function aim(dt) { const l = crew(); if (!l.includes(prey)) prey = null; if ((preyT -= dt) > 0 && prey) return prey; preyT = .25; const near = a => a.sort((p, q) => hypot(p.x - V.x, p.z - V.z) - hypot(q.x - V.x, q.z - V.z))[0]; if ((mode === 'chase' || mode === 'stop') && prey && !away(prey) && unseen < 2) return prey; if (mode === 'back' && prey) return prey; return prey = near(l.filter(spots1)) ?? (mode === 'wait' && prey || near(l.filter(o => !away(o))) || prey || near(l) || null); }
  const R2 = v => round(v * 100) / 100, BLANK = [0, 0, 0, 0, 0]; let far1 = null, farAt = 0, farYaw = 0;
  me.wire = () => { const k = mode === 'caught' ? scene3?.step === 'back' || scene3?.step === 'out' ? 0 : 1 : max(0, MODES.indexOf(mode)); return k ? [k, HERO.indexOf(prey && prey !== hero() ? prey.h : ctx.room?.me), R2(V.x), R2(V.z), R2(V.yaw), R2(V.v), R2(slide), V.brake, ...team.flatMap(m => m.out && mode !== 'caught' ? [1, R2(m.x), R2(m.y), R2(m.z), R2(m.yaw)] : BLANK)] : null; };
  me.remote = d => { far1 = d; farAt = performance.now(); };
  me.got = () => { const p = hero(); if (p?.active && !p.ride && mode !== 'caught' && mode !== 'door' && team.length === 2) { V.dir = sin(V.yaw) < 0 ? -1 : 1; caught(p); } };
  function boxAt() { box.off = V.v > .3; if (!box.off) { const c = abs(sin(V.yaw)), s = abs(cos(V.yaw)); Object.assign(box, { x0: V.x - 2.65 * c - s, x1: V.x + 2.65 * c + s, z0: V.z - 2.65 * s - c, z1: V.z + 2.65 * s + c, y0: pos.y, y1: pos.y + 2.3 }); } }
  function shown(dt, p) { const age = (performance.now() - farAt) / 1000; if (!far1 || age > 3 || team.length < 2) { far1 = null; if (root.visible) quit(); me.near = false; set('away'); mine(true); return; }
    const [k, h, x, z, yaw, v, sl, br] = far1, tx = x + sin(yaw) * v * min(age + .06, .4), tz = z + cos(yaw) * v * min(age + .06, .4), q = min(1, dt * 9), jump = !root.visible || hypot(tx - V.x, tz - V.z) > 20, was = mode; if (jump) { V.x = tx; V.z = tz; V.yaw = yaw; V.pitch = 0; } V.x += (tx - V.x) * q; V.z += (tz - V.z) * q; V.yaw += wrap(yaw - V.yaw) * q; V.dir = sin(V.yaw) < 0 ? -1 : 1; V.v = v; V.brake = br; V.spin += v * dt / .35; slide += (sl - slide) * min(1, dt * 12);
    mine(h === HERO.indexOf(ctx.room.me)); if (MODES[k] !== was) { set(MODES[k]); if (hypot(p.x - V.x, p.z - V.z) < 55 && !p.paused) { if (mode === 'chase' && was !== 'wait') say('one', pick(lines('halt'))); else if (mode === 'wait') say('one', pick(lines('border'))); else if (mode === 'back') say('two', pick(lines('back'))); } if (mode === 'stop' || mode === 'back') ctx.emit('patrolDoor', { open: mode === 'stop', pos: { ...pos } }); }
    const w = h === HERO.indexOf(ctx.room.me) ? p : ctx.room.others.get(HERO[h]); team.forEach((m, i) => { const [on, mx, my, mz, my2] = far1.slice(8 + i * 5, 13 + i * 5); if (!on) { if (m.out) stow(m); return; } if (!m.out) { Object.assign(m, { x: mx, y: my, z: mz, yaw: my2, vx: 0, vz: 0, out: true, inside: false, step: 0 }); m.fig.S.sit = 0; m.fig.S.feet = null; m.fig.place(mx, my, mz, my2); m.fig.root.visible = true; } const ox = m.x, oz = m.z, e = min(1, dt * 10); m.x += (mx - m.x) * e; m.z += (mz - m.z) * e; m.y += (my - m.y) * e; m.yaw += wrap(my2 - m.yaw) * e; const c = min(1, dt * 8); m.vx += ((m.x - ox) / dt - m.vx) * c; m.vz += ((m.z - oz) / dt - m.vz) * c; show(m, dt, w && mode !== 'back' ? eyeV.set(w.x, w.y + 1.55, w.z) : null); });
    root.visible = true; me.near = hypot(camera.position.x - V.x, camera.position.z - V.z) < 260; place(); boxAt(); }

  // ---------- что мешает видеть и идти ----------
  let solids = [], bushes = null;
  function survey() { const own = ctx.mini?.colliders ?? []; solids = ctx.colliders.filter(c => c !== box && !c.world && (own.includes(c) || c.z1 > EDGE - 3 && c.z0 < 48 && c.y0 < ground(cl((c.x0 + c.x1) / 2, -400, 400), (c.z0 + c.z1) / 2) + 1.6 && c.y1 > ground(cl((c.x0 + c.x1) / 2, -400, 400), (c.z0 + c.z1) / 2) + .25)); solids.push(...ROAD); if (bushes) return;
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); bushes = []; scene.traverse(o => { if (!o.isInstancedMesh || !/^house:(under|bush)/.test(o.name)) return; o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere.radius; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.decompose(p, q, s); if (p.z > 6 && p.z < 46 && p.y - s.y * r * .8 < ground(p.x, p.z) + 1.2) bushes.push([p.x, p.y, p.z, max(.3, min(s.x, s.z) * r * .72)]); } }); }
  // отрезок против коробки: доля пути входа или 2
  const enter = (a, d, b, r, flat) => { let t0 = 0, t1 = 1; for (const [k, lo, hi] of [[0, b.x0 - r, b.x1 + r], [1, b.y0, b.y1], [2, b.z0 - r, b.z1 + r]]) { if (k === 1 && flat) continue; if (abs(d[k]) < 1e-6) { if (a[k] < lo || a[k] > hi) return 2; continue; } const m = (lo - a[k]) / d[k], n = (hi - a[k]) / d[k]; t0 = max(t0, min(m, n)); t1 = min(t1, max(m, n)); if (t0 > t1) return 2; } return t0; };
  const HOUSE = { x0: BLD.x0, x1: BLD.x1, y0: -9, y1: PLAN.TOP, z0: 0, z1: BLD.z1 }, ROAD = [[-41, 24.9], [72, 28.4]].map(([x, z]) => ({ x0: x - 2.1, x1: x + 2.1, z0: z - .9, z1: z + .9, y0: -9, y1: ground(x, z) + 1.4 })), WING = { x0: SHOP.x0, x1: SHOP.x1, y0: -9, y1: 3.4, z0: BLD.z1, z1: FRONT - .05 };
  function sight(a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; for (const c of [HOUSE, WING]) if (enter(a, d, c, 0) < 1) return false; for (const c of solids) if (!c.off && enter(a, d, c, 0) < .985) return false;
    const L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; for (const [x, y, z, r] of bushes) { const t = cl(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / L); if (hypot(a[0] + d[0] * t - x, a[1] + d[1] * t - y, a[2] + d[2] * t - z) < r && t < .985) return false; } return true; }
  const open = (ax, az, bx, bz, r = .3) => { const a = [ax, 0, az], d = [bx - ax, 0, bz - az]; for (const c of [HOUSE, ...solids, box]) if (!c.off && enter(a, d, c, r, true) < 1) return false; return true; };
  const chest = p => [p.x, p.y + 1.15 - .5 * (p.crouch || 0), p.z];
  function fromVan(p) { const [ex, ez] = local(.3, 1.4), dx = p.x - ex, dz = p.z - ez, D = hypot(dx, dz); if (D > SEE || safe(p.x, p.z, p.y) || (D > 2.5 && (dx * sin(V.yaw) + dz * cos(V.yaw)) / D < SIDE)) return false; return sight([ex, pos.y + 1.85, ez], chest(p)); }

  // ================= ЛЮДИ =================
  const stow = m => { m.inside = true; m.out = false; m.vx = m.vz = 0; m.fig.root.visible = false; m.fig.S.sit = 0; m.fig.S.feet = null; m.fig.S.arms = [null, null]; m.fig.S.talk = 0; };
  function leave(m) { const [x, z] = local(-.75, .35 + (m.i ? -.3 : .2)); Object.assign(m, { x, z, y: pos.y + .6, yaw: V.yaw - PI / 2, t: 0, step: 1, inside: true, out: true, stuck: 0, ghost: 0, goal: null, think: 0 }); m.fig.S.sit = 0; m.fig.S.feet = null; m.fig.place(x, m.y, z, m.yaw); m.fig.root.visible = true; }
  function walk(m, dt, tx, tz, sp) { const dx = tx - m.x, dz = tz - m.z, D = hypot(dx, dz) || 1, k = 1 - Math.exp(-dt * 7), s = min(sp, D * 4); m.vx += (dx / D * s - m.vx) * k; m.vz += (dz / D * s - m.vz) * k; const ox = m.x, oz = m.z; let x = m.x + m.vx * dt, z = m.z + m.vz * dt; m.ghost -= dt;
    if (m.ghost <= 0) for (let n = 0; n < 2; n++) for (const c of [...solids, box]) { if (c.off || x < c.x0 - .27 || x > c.x1 + .27 || z < c.z0 - .27 || z > c.z1 + .27) continue; const qx = cl(x, c.x0, c.x1), qz = cl(z, c.z0, c.z1), ex = x - qx, ez = z - qz, e = hypot(ex, ez); if (e > .27) continue; if (e > 1e-4) { x = qx + ex / e * .27; z = qz + ez / e * .27; } else { const o = [[x - c.x0, -1, 0], [c.x1 - x, 1, 0], [z - c.z0, 0, -1], [c.z1 - z, 0, 1]].sort((p, q) => p[0] - q[0])[0]; x += o[1] * (o[0] + .27); z += o[2] * (o[0] + .27); } }
    if (safe(x, z, ground(x, z)) && !safe(ox, oz, ground(ox, oz))) { x = ox; z = oz; m.vx = m.vz = 0; } // граница: дальше ни шагу
    m.x = x; m.z = z; const gone = hypot(x - ox, z - oz) / dt; m.stuck = sp > 1 && D > 1 && gone < sp * .25 ? m.stuck + dt : 0; if (m.stuck > 1.6) { m.stuck = 0; m.ghost = .9; }
    if (hypot(m.vx, m.vz) > .3) m.yaw += wrap(atan2(m.vx, m.vz) - m.yaw) * min(1, dt * 9); }
  // путь: поле расстояний до цели по сетке CELL м вокруг буса; считается раз в четверть секунды, дальше идём к самой дальней видимой точке пути
  const CELL = .5, NX = 208, NZ = 76, wall = new Uint8Array(NX * NZ), far = new Int16Array(NX * NZ), line = new Int32Array(NX * NZ); let gx = 0, flowT = 0;
  function grid() { gx = Math.floor(V.x) - NX * CELL / 2; for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const x = gx + (i + .5) * CELL, z = EDGE + (k + .5) * CELL; wall[k * NX + i] = +safe(x, z); }
    for (const c of [HOUSE, WING, ...solids, box]) if (!c.off) for (let k = max(0, Math.ceil((c.z0 - .32 - EDGE) / CELL - .5)), k1 = min(NZ - 1, (c.z1 + .32 - EDGE) / CELL - .5); k <= k1; k++) for (let i = max(0, Math.ceil((c.x0 - .32 - gx) / CELL - .5)), i1 = min(NX - 1, (c.x1 + .32 - gx) / CELL - .5); i <= i1; i++) wall[k * NX + i] = 1; }
  function flow(tx, tz) { const a = cl(Math.floor((tx - gx) / CELL), 1, NX - 2), b = cl(Math.floor((tz - EDGE) / CELL), 1, NZ - 2); far.fill(9999); let h = 0, n = 1; line[0] = b * NX + a; far[line[0]] = 0;
    while (h < n) { const q = line[h++], d = far[q] + 1, i = q % NX; for (const o of [i ? q - 1 : -1, i < NX - 1 ? q + 1 : -1, q - NX, q + NX]) if (o >= 0 && o < far.length && far[o] > d && (!wall[o] || d < 3)) { far[o] = d; line[n++] = o; } } }
  function path(m, tx, tz) { if (open(m.x, m.z, tx, tz, .27)) return [tx, tz]; const i = Math.floor((m.x - gx) / CELL), k = Math.floor((m.z - EDGE) / CELL); let q = -1, best = 9999; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const x = i + a, z = k + b, o = z * NX + x; if (x >= 0 && z >= 0 && x < NX && z < NZ && far[o] < 9999 && !wall[o] && far[o] + 3 * hypot(a, b) < best) { best = far[o] + 3 * hypot(a, b); q = o; } } if (q < 0) return [tx, tz];
    let g = null; for (let n = 0; n < 60 && far[q]; n++) { const p = [gx + (q % NX + .5) * CELL, EDGE + ((q / NX | 0) + .5) * CELL]; if (n < 4 || n % 2 === 0) { if (open(m.x, m.z, ...p, .25)) g = p; else if (n > 3) break; else if (n < 2) g = p; } let w = q; for (const [a, b] of [[-1, 0], [1, 0], [0, -NX], [0, NX], [-1, -NX], [1, -NX], [-1, NX], [1, NX]]) { const o = q + a + b; if (o >= 0 && o < far.length && far[o] < far[w] && !(a && b && (wall[q + a] || wall[q + b]))) w = o; } if (w === q) break; q = w; } return g; }
  function seek(m, p, dt) { if ((m.think -= dt) <= 0) { m.think = .16; const a = atan2(p.x - m.x, p.z - m.z), d = hypot(p.x - m.x, p.z - m.z), off = (m.i ? .5 : -.5) * cl(d / 3 - .3), hx = p.x + cos(a) * off, hz = p.z - sin(a) * off; m.goal = d < 1.5 ? [p.x, p.z] : open(m.x, m.z, hx, hz) ? [hx, hz] : path(m, p.x, p.z); } walk(m, dt, ...m.goal, RUN); }
  function home(m, dt) { const d = local(-1.5, .35 + (m.i ? -.35 : .35)); if ((m.think -= dt) <= 0) { m.think = .25; m.goal = path(m, ...d); } return hypot(m.x - d[0], m.z - d[1]) < (T > 12 ? 1.6 : .35) ? true : (walk(m, dt, ...m.goal, WALK * 1.25), false); }
  const at4 = {}, show = (m, dt, eye) => { const f = m.fig, d = hypot(camera.position.x - m.x, camera.position.z - m.z); f.S.look = eye; at4.x = m.x; at4.y = m.y; at4.z = m.z; at4.yaw = m.yaw; at4.vx = m.vx; at4.vz = m.vz; at4.visible = d < 140 && d > .3; f.update(dt, at4); if (f.shadow) f.shadow.visible = false; if (m.i) f.mesh.geometry = f.geo[1]; };

  // ================= СЦЕНА В САЛОНЕ =================
  const veil = document.createElement('div'); veil.id = 'patrol-veil'; veil.style.cssText = 'position:fixed;inset:0;background:#08090a;opacity:0;pointer-events:none;z-index:3;display:none'; document.body.append(veil);
  const dark = k => { veil.style.display = k > .003 ? '' : 'none'; veil.style.opacity = k; };
  const eyeV = new THREE.Vector3(), lookV = new THREE.Vector3();
  let skip = false; const next = e => { if (mode === 'caught' && (e.type === 'pointerdown' || e.code === 'KeyE' || e.code === 'Space')) skip = true; }; addEventListener('keydown', next, true); addEventListener('pointerdown', next, true);
  function caught(p) { set('caught'); const l = pick(lines('van')) ?? [['one', 'Не волнуйтесь. Сейчас проверим документы и поедете домой.'], ['hero', 'Я просто вышел за кофе.'], ['one', 'Понятно. Высадим у угла дома.']]; scene3 = { p, l: l.slice(0, 5), n: -1, t: 0, step: 'dim', fov: camera.fov }; ctx.talk?.close?.(); p.pause?.('patrol'); }
  function film(dt) { const c = scene3, p = c.p; c.t += dt; V.brake = 0;
    if (c.step === 'dim') { dark(ss(0, .55, c.t)); if (c.t > .7) { c.step = 'ride'; c.t = 0; skip = false; openDoor(false); slide = 0; V.v = 8; c.cam = true; for (const m of team) { m.out = false; m.inside = true; m.fig.S.sit = 1; m.fig.S.seat = .46; m.fig.S.feet = [[.10, .34], [-.10, .34]]; m.fig.S.arms = [0, 1].map(i => { const a = { key: 'lap', p: new THREE.Vector3((i ? -1 : 1) * .15, .64, .30), q: new THREE.Quaternion(), curl: .25, curl2: .2, front: new THREE.Vector3(i ? .3 : -.3, .7, .6), fade: .01 }; m.fig.hand?.(i, new THREE.Vector3(i ? .35 : -.35, -.12, 1).normalize(), new THREE.Vector3(0, -1, 0), a.q); return a; }); } } return; }
    if (c.step === 'ride') { dark(1 - ss(.15, .9, c.t)); drive(dt, 8.5); if (c.n < 0 ? c.t > 1.3 : (c.left -= dt) < 0 || skip) { skip = false; c.n++; if (c.n < c.l.length) { const [who, text] = c.l[c.n]; c.who = who; c.left = 1.5 + text.length * .055; say(who, text, c.left + .2); } else { c.step = 'out'; c.t = 0; ctx.talk?.close?.(); } } }
    else if (c.step === 'out') { drive(dt, 8.5); dark(ss(0, .6, c.t)); if (c.over && c.t > .6 && c.t < 3.6) { over.hidden = false; return; } over.hidden = true; if (c.t > .75) { nextKnock = rr(480, 840); c.step = 'back'; c.t = 0; c.cam = false; for (const m of team) stow(m); root.visible = spots.visible = false; p.respawn?.('start'); p.resume?.('patrol'); quit(); mode = 'caught'; } return; }
    else if (c.step === 'back') { dark(1 - ss(.1, 1, c.t)); if (c.t > 1.05) { dark(0); scene3 = null; set('away'); } } }
  function seatCamera(dt) { const c = scene3; if (!c?.cam) return; const t = clock, sway = sin(t * 1.7) * .006 + sin(t * 4.3) * .003; root.updateMatrixWorld(true);
    eyeV.set(.66, 1.80 + sway, -1.06); lookV.set(-.6, 1.66 + sin(t * .5) * .02, -.92 + (c.who === 'two' ? -.22 : c.who === 'one' ? .24 : .1)); root.localToWorld(eyeV); root.localToWorld(lookV); (c.aim ??= lookV.clone()).sub(c.org ?? eyeV).add(eyeV); (c.org ??= new THREE.Vector3()).copy(eyeV); c.aim.lerp(lookV, min(1, dt * 2.5)); camera.position.copy(eyeV); camera.lookAt(c.aim);
    for (const m of team) { const [x, z] = local(-.60, m.i ? -1.52 : -.72); Object.assign(m, { x, z, y: pos.y + .6, yaw: V.yaw + PI / 2 }); const f = m.fig; f.S.talk = c.who === (m.i ? 'two' : 'one') && c.left > .3 ? 1 : 0; f.root.position.set(x, m.y, z); f.root.rotation.y = m.yaw; f.f.forEach(q => { const s = f.spot(q); Object.assign(q, { x: s[0], z: s[1], y: m.y, yaw: m.yaw, sw: false, k: 1, th: 0 }); }); m.vx = m.vz = 0; show(m, dt, eyeV); } if (ctx.heroFigure) ctx.heroFigure.root.visible = false; }

  // ================= ЕЗДА =================
  function drive(dt, want) { const a = want < V.v ? (mode === 'stop' ? 5 : 3.2) : 1.9, was = V.v; V.v = want < V.v ? max(want, V.v - a * dt) : min(want, V.v + a * dt); V.brake = V.v < was - .01 || V.v < .05 ? 1 : 0; V.pitch += ((V.v - was) / max(dt, .001) * -.006 - V.pitch) * min(1, dt * 6);
    const far = abs(V.x) > 118, sl = far ? bend(V.x + V.dir) - bend(V.x) : 0, z = V.z, go = V.v * dt / hypot(1, sl), lim = go * (far ? 2.5 : .45); V.x += V.dir * go; V.z += cl(lane(V.x + (far ? 0 : V.dir), V.dir) - z, -lim, lim); if (go > 1e-4) V.yaw += wrap(atan2(V.dir * go, V.z - z) - V.yaw) * min(1, dt * 5); V.spin += V.v * dt / .35; }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
  function place() { const c = 1.65, f = ground(...local(0, c)), b = ground(...local(0, -c)); pos.x = V.x; pos.z = V.z; pos.y = (f + b) / 2 + .02; pos.yaw = V.yaw; me.speed = V.v; root.position.set(V.x, pos.y, V.z); root.rotation.set(-atan2(f - b, 2 * c) + V.pitch, V.yaw, 0);
    const o = slide, side = min(1, o * 5); doorM.position.set(-.075 * side, 0, -1.12 * ss(.12, 1, o)); [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([s, e], i) => wheels.setMatrixAt(i, M4.compose(P3.set(s * .87, WY, e > 0 ? ZF : ZR), Q.setFromEuler(E.set(V.spin, s > 0 ? 0 : PI, 0)), S3.set(1, 1, 1)).multiply(M4b.makeRotationX(s > 0 ? 0 : -2 * V.spin)))); wheels.instanceMatrix.needsUpdate = true;
    const h = state.hour, night = max(ss(20, 21, h), 1 - ss(5.3, 6.3, h)); uL.value.set(.25 + night * 5, .1 + night * 1.6, V.brake * 2.4, mode === 'caught' || slide > .1 ? .35 + night * .75 : 0); uCab.value = mode === 'caught' ? .06 + night * .8 : 0; spots.material.uniforms.uB.value = night;
    const near = hypot(camera.position.x - V.x, camera.position.z - V.z); spots.visible = near < 130 || (mode !== 'drive' && near < 200); if (spots.visible) { const tilt = -atan2(f - b, 2 * c); spot(0, V.x, pos.y + .015, V.z, V.yaw, 2.9, 6.6, tilt); team.forEach((m, i) => spot(i + 1, m.x, m.y + .02, m.z, 0, m.out && !m.step ? .95 : 0, .95, 0)); const [lx, lz] = local(0, 6.6); spot(3, lx, ground(lx, lz) + .05, lz, V.yaw, night ? 4.6 : 0, 8.4, tilt); spots.instanceMatrix.needsUpdate = true; } }
  const M4b = new THREE.Matrix4(); function spot(i, x, y, z, yaw, w, l, tilt) { spots.setMatrixAt(i, M4.compose(P3.set(x, y, z), Q.setFromEuler(E.set(tilt, yaw, 0, 'YXZ')), S3.set(w, 1, l))); }
  function quit() { root.visible = spots.visible = false; box.off = true; me.near = false; me.speed = 0; for (const m of team) stow(m); wait = rr(...PAUSE); }


  // ================= СТУК В ДВЕРЬ =================
  // Двое поднялись на площадку. Не открыли: постоят и уйдут. Открыл игрок: забирают, game over.
  const LAND = [[.22, 5.72], [-.22, 6.2]], YL = PLAN.YF; let nextKnock = query.has('knock') ? 6 : rr(240, 420), knocks = 0, knockT = 0;
  const over = document.createElement('div'); over.id = 'gameover'; over.textContent = 'Game over'; over.hidden = true; document.body.append(over);
  const inFlat = p => p && p.y > YL - .4 && p.y < YL + 2 && p.x > 1.3 && p.x < 9.9 && p.z > .3 && p.z < 12.2, entry = () => ctx.doors?.entry;
  function rap() { const a = ctx.audioCtx, o = ctx.sound?.at?.([1.2, YL + 1.3, 5.95]) ?? ctx.sound?.out; if (!a || !o) return; for (let i = 0; i < 3; i++) { const t = a.currentTime + i * .24, s = a.createOscillator(), g = a.createGain(); s.type = 'triangle'; s.frequency.setValueAtTime(170, t); s.frequency.exponentialRampToValueAtTime(62, t + .09); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.9, t + .006); g.gain.exponentialRampToValueAtTime(.0004, t + .16); s.connect(g).connect(o); s.start(t); s.stop(t + .2); } }
  function visit() { const p = hero(); if (mode !== 'away' || team.length < 2 || !inFlat(p) || entry()?.to || ctx.alarm?.on) return false; for (const m of team) { const [x, z] = LAND[m.i]; stow(m); Object.assign(m, { x, z, y: YL, yaw: PI / 2, vx: 0, vz: 0 }); m.fig.place(x, YL, z, m.yaw); } knocks = 0; knockT = .6; set('door'); ctx.friend?.hush?.(() => mode !== 'door'); return true; }
  me.visit = visit;
  function atDoor(dt, p) { if (p && !p.active || state.patrol === false) { for (const m of team) stow(m); return set('away'); }
    if ((knockT -= dt) <= 0 && knocks < 4) { knocks++; knockT = rr(5.5, 8); rap(); if (knocks > 1) setTimeout(() => { if (mode === 'door' && !p.paused) say('one', pick(lines('door')), 2.6); }, 900); }
    uCab.value = .42; // светит плафон площадки
    for (const m of team) { m.y = YL; m.fig.S.talk = clock - saidAt < 1.6 && !m.i ? 1 : 0; show(m, dt, eyeV.set(1.2, YL + 1.5, 5.95)); m.fig.mesh.geometry = m.fig.geo[0]; }
    const E = entry(); if (E?.to && p && hypot(p.x - 1.3, p.z - 5.95) < 3.2) { V.dir = -1; V.x = -20; V.z = lane(V.x, -1); V.v = 8; V.yaw = -PI / 2; survey(); caught(p); scene3.l = pick(lines('opened')) ?? scene3.l; scene3.over = true; return; }
    if (E?.to && live()) { for (const m of team) stow(m); return set('away'); } // дверь открыл другой, забирают его
    if (T > 34 || !inFlat(p)) { if (inFlat(p)) say('two', pick(lines('leave')), 2.4); for (const m of team) stow(m); nextKnock = rr(480, 840); set('away'); } }

  // ================= КАЖДЫЙ КАДР =================
  function frame(dt) { if (dt <= 0) return; const p = hero(); clock += dt;
    if (mode === 'door') { if (p?.pauses?.has('menu')) return; T += dt; return atDoor(dt, p); }
    if (ctx.room?.mode === 'join' && mode !== 'caught') return void (p && shown(dt, p));
    if (live() && mode === 'away' && ctx.ready && state.patrol !== false && crew().some(inFlat) && !entry()?.to && !ctx.alarm?.on && (nextKnock -= dt) <= 0) { nextKnock = rr(480, 840); ctx.room.knock(); if (visit()) return; }
    if (!live() && mode === 'away' && ctx.ready && state.patrol !== false && p?.active && !p.paused && inFlat(p) && (nextKnock -= dt) <= 0) { nextKnock = 30; if (visit()) return; }
    if (mode === 'away') { if (!ctx.ready || state.patrol === false || (live() ? !crew().length : p && !p.active)) return; if ((wait -= dt) > 0) return; const far0 = q => abs(q?.x ?? 0) > 130 || (q?.z ?? 20) < -70 || !!q?.paused; if (live() ? crew().every(far0) : far0(p)) { wait = 12; return; } launch(query.has('patrol') ? 170 : FAR, query.has('patrol') ? -1 : random() < .65 ? -1 : 1); }
    T += dt; const frozen = !live() && p?.paused && mode !== 'caught' && mode !== 'drive'; if (frozen) return; // меню и разговор погоню останавливают
    if (mode === 'caught') { if (p?.pauses?.has('menu')) return; film(dt); if (mode !== 'caught' || !scene3 || scene3.step === 'back') return; root.visible = true; slide = max(0, slide - dt); place(); seatCamera(dt); return; }
    if (live() ? !crew().length : p && !p.active) { quit(); set('away'); return; } // вышли на обложку
    hunt(dt, live() ? aim(dt) : p, p); }
  function hunt(dt, p, self) { if (live()) mine(p === self); else if (!me.mine) mine(true);
    const D = p ? hypot(p.x - V.x, p.z - V.z) : 99, car = !!p && inCar(p), hid = !p || car || safe(p.x, p.z, p.y), way = ctx.drive?.on || ctx.drive?.busy ? ctx.drive : p;
    if ((scan -= dt) <= 0) { scan = .12; sees = !!p && spots1(p); }
    if (mode === 'drive') { let want = lerp(SLOW, CRUISE, ss(45, 110, D)); if (blind) want = max(want, 9); const [ax, az] = local(0, 6.5); if (way && hypot(way.x - ax, way.z - az) < (way === p ? 4 : 5) + V.v * .5 || live() && crew().some(o => !inCar(o) && hypot(o.x - ax, o.z - az) < 4 + V.v * .5)) want = 0; // перед бусом кто-то стоит
      drive(dt, want); if (state.patrol !== false && team.length === 2 && !blind && sees) { if ((seen += dt) > NOTICE) { seen = 0; set('stop'); } } else seen = max(0, seen - dt); if (V.dir * (V.x - camera.position.x) > FAR - 20 || abs(V.x) > 560) { quit(); set('away'); return; } }
    else { if (V.v > 0) drive(dt, 0); if (T > REACT - 1 && (flowT -= dt) <= 0 && team.some(m => m.out)) { flowT = .25; if (mode === 'back') flow(...local(-1.6, .35)); else if (p) flow(p.x, p.z); } }
    if (mode === 'stop') { if (V.v < .3 && !doorTo) { openDoor(true); wall[0] = 2; } if (slide > .8) team.forEach((m, i) => { if (!m.out && T > REACT - .9 + i * .35) leave(m); }); if (wall[0] === 2 && !box.off) grid(); if (T > REACT && team.every(m => m.out && !m.step)) { unseen = 0; set('chase'); say('one', pick(lines('halt'))); } }
    else if (mode === 'chase') { unseen = sees ? 0 : unseen + dt; for (const m of team) seek(m, p, dt); const c = team.find(m => hypot(m.x - p.x, m.z - p.z) < .95 && abs(m.y - p.y) < 1.3); if (c && !hid) { if (p === self) { caught(p); return; } ctx.room.got(p.h); prey = null; unseen = 0; set('back'); return; } if (clock - saidAt > 7 && sees && D < 60) say(random() < .5 ? 'one' : 'two', pick(lines('chase')), 2);
      if (hid) { quiet += dt; if (quiet > .25) { quiet = 0; set(car ? 'back' : 'wait'); say('one', pick(lines(car ? 'lost' : 'border'))); } } else { quiet = 0; if (unseen > 7 || T > 60 || D > 48 || state.patrol === false) { set('back'); say('two', pick(lines('lost'))); } } }
    else if (mode === 'wait') { for (const m of team) { const d = hypot(p.x - m.x, p.z - m.z); if (T < 2.5 && d > 3.5) seek(m, p, dt); else walk(m, dt, m.x, m.z, 0); if (T > 2.6) m.yaw += wrap(atan2(p.x - m.x, p.z - m.z) - m.yaw) * min(1, dt * 3); } if (!hid && sees) { unseen = 0; set('chase'); } else if (T > 5.5) { set('back'); say('two', pick(lines('back'))); } }
    else if (mode === 'back') { for (const m of team) if (m.out && !m.step && (home(m, dt) || T > 45)) { m.step = -1; m.t = 0; m.from = [m.x, m.y, m.z]; m.yaw = V.yaw + PI / 2; } if (team.every(m => !m.out)) { openDoor(false); if (slide < .05) { blind = true; set('drive'); } } }
    // шаг из двери и обратно
    for (const m of team) if (m.out) { if (m.step) { m.t = min(1, m.t + dt / .65); const k = m.step > 0 ? m.t : 1 - m.t, e = k * k * (3 - 2 * k), a = local(-.75, .35 + (m.i ? -.3 : .2)), b = m.step > 0 ? local(-1.6, .35 + (m.i ? -.45 : .35)) : [m.from[0], m.from[2]], ox = m.x, oz = m.z; m.x = lerp(a[0], b[0], e); m.z = lerp(a[1], b[1], e); m.y = lerp(pos.y + .6, ground(b[0], b[1]) + .02, ss(.25, .9, k)); m.vx = (m.x - ox) / dt; m.vz = (m.z - oz) / dt; if (m.t >= 1) { if (m.step > 0) { m.step = 0; m.inside = false; } else { m.step = 0; stow(m); continue; } } } else m.y = ground(m.x, m.z) + .02;
      show(m, dt, p && mode !== 'back' ? eyeV.set(p.x, p.y + 1.55, p.z) : null); } else m.fig.root.visible = false;
    slide = cl(slide + sign(doorTo - slide) * min(abs(doorTo - slide), dt / .75)); root.visible = true; me.near = hypot(camera.position.x - V.x, camera.position.z - V.z) < 260; place();
    boxAt(); }
  ctx.on('room', () => { if (mode === 'caught') return; far1 = prey = null; mine(true); if (mode === 'door') for (const m of team) stow(m); if (mode !== 'away') { quit(); set('away'); } wait = min(wait, rr(60, 100)); });
  // путь начат заново из меню: сцену бросаем, место игрок уже выбрал сам
  ctx.on('restart', () => { over.hidden = true; if (mode === 'door') { for (const m of team) stow(m); set('away'); } const c = scene3; if (!c) return; scene3 = null; dark(0); c.p.resume?.('patrol'); quit(); set('away'); });
  survey(); ctx.updaters.push(frame);
}
