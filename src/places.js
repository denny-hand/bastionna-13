// Локации друзей: дверь на улице, за ней своя комната. Сами локации лежат в src/places/, как их делать: CONTRIBUTING.md
// Комнаты стоят высоко в стороне от карты и собираются при первом входе, поэтому игру не замедляют.
// Ошибка в чужой локации не мешает остальным: она просто не появится, а причина будет в консоли.
import * as THREE from 'three';
import { PLACES } from './places/index.js';

export default async function places(ctx) {
  const p = ctx.player, V = (x, y, z) => new THREE.Vector3(x, y, z), FLOOR = 60, WALL = 1, list = new Map(); if (!p || ctx.query.has('cam')) return;
  const test = ctx.query.get('place'), names = [...new Set([...PLACES, ...(test && /^[a-z0-9-]+$/.test(test) ? [test] : [])])]; let here = null, busy = false;
  const oops = (id, e) => console.warn(`[places/${id}]`, e?.message ?? e);

  // свет внутри: до четырёх ламп, время суток на него не влияет
  const paint = lamps => new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, uniforms: { uL: { value: lamps }, uC: { value: lamps.map(l => l.color) }, uN: { value: 0 }, uE: { value: 1 } },
    vertexShader: 'varying vec3 w,n,c; void main(){ c=color; n=mat3(modelMatrix)*normal; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: `varying vec3 w,n,c; uniform vec3 uL[4]; uniform vec3 uC[4]; uniform int uN; uniform float uE;
      void main(){ vec3 N=normalize(n); if(!gl_FrontFacing) N=-N; vec3 l=vec3(.13,.125,.13)*(.8+.2*N.y);
      for(int i=0;i<4;i++){ if(i>=uN) break; vec3 v=uL[i]-w; float r=dot(v,v); l+=uC[i]*(max(dot(N,normalize(v)),0.)*.85+.15)*4.2/(1.+r); }
      gl_FragColor=vec4(c*l*uE,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });

  function plan(id, i, o) {
    const [w, h, d] = o.size ?? [6, 2.8, 6]; if (![w, h, d].every(n => n >= 2 && n <= 60)) throw Error('size: каждая сторона от 2 до 60 метров');
    if (!isFinite(o.door?.x) || !isFinite(o.door?.z)) throw Error('door: нужны x и z'); if (typeof o.build !== 'function') throw Error('нет функции build');
    const P = { id, o, w, h, d, X: 100 + i * 80, Z: 400, group: null, ticks: [], failed: false }, D = o.door, name = String(o.name ?? id).slice(0, 40);
    // дверь на улице: рама с табличкой, повёрнута на door.yaw
    const y = ctx.groundAt?.(D.x, D.z) ?? 0, g = new THREE.Group(), b = new ctx.Batch(); b.box(-.5, 0, -.04, .5, 2.02, .04, D.color ?? '#3f6f63'); b.box(-.6, 0, -.09, -.5, 2.12, .09, '#4a4038'); b.box(.5, 0, -.09, .6, 2.12, .09, '#4a4038'); b.box(-.6, 2.02, -.09, .6, 2.12, .09, '#4a4038'); b.box(.34, .98, -.09, .42, 1.02, .09, '#d8d2c4');
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = '#f3ecdc'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#2c2a3a'; c.font = '700 54px "PT Sans", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 256, 52, 480);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, roughness: .8 }); for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(.8, .15), m); q.position.set(0, 1.62, s * .046); if (s < 0) q.rotation.y = Math.PI; g.add(q); }
    g.add(b.mesh(ctx.mats.ext, true, true)); g.position.set(D.x, y, D.z); g.rotation.y = D.yaw ?? 0; g.name = `place:${id}`; ctx.scene.add(g); const r = .55 * Math.max(Math.abs(Math.cos(D.yaw ?? 0)), .2), q = .55 * Math.max(Math.abs(Math.sin(D.yaw ?? 0)), .2); ctx.colliders.push({ x0: D.x - r, x1: D.x + r, y0: y, y1: y + 2.1, z0: D.z - q, z1: D.z + q });
    P.y = y; ctx.interactables.push({ pos: V(D.x, y + 1.1, D.z), r: 2.1, label: () => `Go into ${name}`, act: () => enter(P), get off() { return P.failed || !!here || busy; } }, { pos: V(P.X + w / 2, FLOOR + 1.1, P.Z), r: 1.8, label: () => 'Go outside', act: leave, get off() { return here !== P || busy; } });
    P.name = name; return P;
  }

  function build(P) {
    const { w, h, d, X, Z, o } = P, C = { wall: '#d6cfbf', floor: '#8b8377', ceiling: '#c9c3b6', ...o.colors }, G = P.group = new THREE.Group(), b = new ctx.Batch(), lamps = Array.from({ length: 4 }, () => Object.assign(V(0, -99, 0), { color: new THREE.Color(0, 0, 0) })), mat = P.mat = paint(lamps), Y = FLOOR;
    const own = { colliders: [], surfaces: [], interactables: [] }, put = (k, v) => { own[k].push(v); return v; };
    G.name = `place:${P.id}:room`; b.box(X, Y - .1, Z, X + w, Y, Z + d, C.floor); b.box(X, Y + h, Z, X + w, Y + h + .1, Z + d, C.ceiling); b.box(X - .1, Y, Z, X, Y + h, Z + d, C.wall); b.box(X + w, Y, Z, X + w + .1, Y + h, Z + d, C.wall); b.box(X, Y, Z - .1, X + w, Y + h, Z, C.wall); b.box(X, Y, Z + d, X + w, Y + h, Z + d + .1, C.wall);
    b.box(X + w / 2 - .5, Y, Z, X + w / 2 + .5, Y + 2.02, Z + .05, o.door.color ?? '#3f6f63'); b.box(X + w / 2 + .32, Y + .98, Z + .05, X + w / 2 + .42, Y + 1.02, Z + .1, '#d8d2c4');
    put('surfaces', { x0: X, x1: X + w, z0: Z, z1: Z + d, y: Y }); for (const [x0, x1, z0, z1] of [[X - WALL, X, Z - WALL, Z + d + WALL], [X + w, X + w + WALL, Z - WALL, Z + d + WALL], [X - WALL, X + w + WALL, Z - WALL, Z], [X - WALL, X + w + WALL, Z + d, Z + d + WALL]]) put('colliders', { x0, x1, y0: Y - 1, y1: Y + h + 2, z0, z1 });
    const solid = (x0, y0, z0, x1, y1, z1) => { put('colliders', { x0: X + x0, x1: X + x1, y0: Y + y0, y1: Y + y1, z0: Z + z0, z1: Z + z1 }); put('surfaces', { x0: X + x0, x1: X + x1, z0: Z + z0, z1: Z + z1, y: Y + y1 }); };
    const k = { THREE, ctx, group: G, w, h, d, x: X, y: Y, z: Z,
      box(x0, y0, z0, x1, y1, z1, color = '#cccccc', q = {}) { [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)]; b.box(X + x0, Y + y0, Z + z0, X + x1, Y + y1, Z + z1, color); if (q.solid !== false) solid(x0, y0, z0, x1, y1, z1); },
      // своя фигура three.js в точке комнаты; вернётся обычный Mesh, его можно двигать
      mesh(geometry, color = '#cccccc', x = 0, y = 0, z = 0) { const c = new THREE.Color(color), n = geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geometry.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(geometry, mat); m.position.set(X + x, Y + y, Z + z); G.add(m); return m; },
      lamp(x, y, z, color = '#ffd9a6', power = 1) { const i = mat.uniforms.uN.value; if (i > 3) return void oops(P.id, 'ламп не больше четырёх'); mat.uniforms.uN.value = i + 1; lamps[i].set(X + x, Y + y, Z + z); lamps[i].color.set(color).multiplyScalar(power); const m = new THREE.Mesh(new THREE.SphereGeometry(.06, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.4), fog: false })); m.position.copy(lamps[i]); G.add(m); },
      use(x, y, z, label, act, r = 1.8) { put('interactables', { pos: V(X + x, Y + y, Z + z), r, label: typeof label === 'function' ? label : () => label, act: () => { try { act(); } catch (e) { oops(P.id, e); } }, get off() { return here !== P; } }); },
      solid, every(f) { P.ticks.push(f); }, say(text, who) { ctx.talk?.say?.({ who: who ?? ctx.heroes?.[ctx.state.hero]?.ru ?? '', text: String(text), time: 3 }); } };
    o.build(k); G.add(b.mesh(mat, false, false)); G.visible = false; ctx.scene.add(G); for (const q in own) ctx[q].push(...own[q]); // только если build дошёл до конца
  }

  async function enter(P) { if (busy || here || p.ride) return; busy = true; p.pause('place'); try { await ctx.fade?.(1);
      try { if (!P.group) build(P); } catch (e) { P.failed = true; P.group = null; oops(P.id, e); ctx.hint?.('This place is broken for now', 4); return; }
      here = P; P.group.visible = true; p.warp(P.X + P.w / 2, FLOOR, P.Z + .9, Math.PI, -.05); ctx.emit('sound');
    } finally { await ctx.fade?.(0); p.resume('place'); busy = false; } }
  async function leave() { if (busy || !here) return; busy = true; p.pause('place'); try { await ctx.fade?.(1); const P = here, a = P.o.door.yaw ?? 0; out(); const s = [-1, 1].find(s => p.free(P.o.door.x + Math.sin(a) * s, P.o.door.z + Math.cos(a) * s, P.y)) ?? -1, x = P.o.door.x + Math.sin(a) * s, z = P.o.door.z + Math.cos(a) * s; p.warp(x, ctx.groundAt?.(x, z) ?? P.y, z, a + (s > 0 ? Math.PI : 0), 0); ctx.emit('sound'); } finally { await ctx.fade?.(0); p.resume('place'); busy = false; } }
  function out() { if (here) here.group.visible = false; here = null; }
  ctx.on('restart', out);

  await Promise.all(names.map(async (id, i) => { try { const m = await import(`./places/${id}.js`); list.set(id, plan(id, i, m.default ?? {})); } catch (e) { oops(id, e); } }));
  let first = !!test; ctx.updaters.push(dt => {
    if (first && p.active && !p.paused) { first = false; const P = list.get(test); if (P) enter(P); }
    if (!here) return; if (p.y < FLOOR - 5) return out(); here.mat.uniforms.uE.value = 1 / Math.max(.2, ctx.renderer.toneMappingExposure); // глаз внутри привык к лампам
    for (const f of here.ticks) try { f(dt); } catch (e) { here.ticks.splice(here.ticks.indexOf(f), 1); oops(here.id, e); break; } });
  ctx.places = { list, enter: id => list.has(id) && enter(list.get(id)), leave, get here() { return here?.id ?? null; } };
}
