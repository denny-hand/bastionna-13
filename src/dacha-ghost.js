// ДАЧА, Славчик: сосед, которого видят только игрок и Дуня. Полупрозрачный, светится тёплым, ступает чуть выше земли.
// Вечером и ночью он в Глевахе всегда, днём показывается ненадолго. Возвращает людям то, что когда-то взял: дела STORY в dacha-asks-lines.js.
// Соседям: ghost(ctx) → { born(F) фигура становится призраком, step(m, dt), stage (0..5 сделано дел, 6 попрощался), gone, done(), on(m) виден ли }.
import * as THREE from 'three';
const { sin, min, max } = Math, KEY = 'dacha.slava', LAST = 6;
export default function ghost(ctx) {
  const uA = { value: 0 }, uT = { value: 0 }, uE = { value: 1 }, uS = { value: 0 }; let stage = 0, clock = 60, rest = 0; try { stage = min(LAST, max(0, Number(localStorage.getItem(KEY)) | 0)); } catch { /* закрыто */ }
  // сначала пишем только глубину: тогда сквозь него видно улицу, а не его же спину и швы одежды
  const veil = o => { const q = o.material[0] ?? o.material, m = q.clone(); m.onBeforeCompile = q.onBeforeCompile; m.customProgramCacheKey = q.customProgramCacheKey; m.colorWrite = false; m.transparent = true; m.name = 'ghost:veil'; const c = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m); if (o.isSkinnedMesh) c.bind(o.skeleton, o.bindMatrix); c.renderOrder = 3; c.castShadow = false; c.frustumCulled = false; c.name = 'ghost:veil'; c.onBeforeRender = o.onBeforeRender; o.add(c); };
  function born(F) {
    const done = new Map(), one = m => { if (!m || m.isMeshDepthMaterial || done.has(m)) return done.get(m) ?? m; const q = m.clone(), old = m.onBeforeCompile, key = m.customProgramCacheKey; q.transparent = true; q.depthWrite = true; q.customProgramCacheKey = () => key.call(m) + ':ghost';
      q.onBeforeCompile = (h, r) => { old.call(m, h, r); Object.assign(h.uniforms, { uGA: uA, uGT: uT, uGE: uE, uGS: uS }); h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw, vGv;').replace('#include <project_vertex>', '#include <project_vertex>\nvGw = (modelMatrix * vec4(transformed, 1.)).xyz; vGv = mvPosition.xyz;');
        h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw, vGv; uniform float uGA, uGT, uGE, uGS;').replace('#include <opaque_fragment>', `vec3 gN = normalize(cross(dFdx(vGv), dFdy(vGv))); float gR = pow(1. - abs(dot(gN, normalize(vGv))), 1.6), gW = .5 + .5 * sin(vGw.y * 9. - uGT * 1.7 + sin(vGw.x * 5. + uGT));
          vec3 gC = mix(vec3(.38, .6, 1.), vec3(1., .66, .26), uGS); outgoingLight = outgoingLight * .8 + (diffuseColor.rgb * .22 + .05) * gC * (.8 + .5 * gW) * uGE * (1. + uGS * .7) + gC * gR * (.34 + .2 * gW) * uGE * (1. + uGS * .5); diffuseColor.a *= uGA * (.62 + .3 * gR + .08 * gW);\n#include <opaque_fragment>`); };
      done.set(m, q); return q; };
    const all = []; F.root.traverse(o => { if (o.isMesh) all.push(o); }); all.forEach(veil); all.forEach(o => { o.castShadow = false; o.renderOrder = 4; o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
  }
  const G = { born, uA, get stage() { return stage; }, get gone() { return stage >= LAST; }, LAST, pin: 0, get seen() { return uA.value > .35; },
    done() { stage = min(LAST, stage + 1); rest = 45; try { localStorage.setItem(KEY, stage); } catch { /* закрыто */ } }, reset() { stage = 0; try { localStorage.removeItem(KEY); } catch { /* закрыто */ } },
    // m.pin: его позвали к костру, картам или бадминтону, тогда он не тает
    step(m, dt) { clock += dt; rest = max(0, rest - dt); uT.value += dt; const h = ctx.state.hour, dark = h >= 18.4 || h < 5.3, day = clock % 330 < 150, want = G.gone && !m.bye ? 0 : m.pin || m.near ? 1 : rest ? 0 : dark ? 1 : day ? .8 : 0; uA.value += Math.sign(want - uA.value) * min(Math.abs(want - uA.value), dt * (m.pin ? .8 : .3)); uE.value = 1 / max(.35, ctx.renderer.toneMappingExposure || 1); uS.value = min(1, stage / 5); m.float = .07 + .025 * sin(uT.value * 1.4); return uA.value; } };
  return G;
}
