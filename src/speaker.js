// Маленькая колонка на журнальном столике. Мелодия своя, считается один раз при первом включении.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { YF } from './plan.js';
import { Batch } from './materials.js';

export default function speaker(ctx) {
  const { scene, state } = ctx, P = [6.06, YF + .49, 3.52], b = new Batch(), yaw = -.5, M = (x, y, z, rx = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, yaw, 0, 'YXZ')).setPosition(P[0] + x * Math.cos(yaw) + z * Math.sin(yaw), P[1] + y, P[2] - x * Math.sin(yaw) + z * Math.cos(yaw));
  b.geo(new RoundedBoxGeometry(.088, .072, .041, 4, .014), M(0, .037, 0), '#b8322c'); b.geo(new RoundedBoxGeometry(.078, .058, .008, 3, .004), M(0, .037, .0185), '#8f2420');
  for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) b.geo(new THREE.CylinderGeometry(.0022, .0022, .002, 6), M(-.032 + i * .008, .017 + k * .008, .0228, Math.PI / 2), '#5e1714'); // сетка
  b.geo(new THREE.TorusGeometry(.011, .0028, 6, 14), M(.045, .062, 0), '#1c1c1f'); for (const x of [-.022, 0, .022]) b.geo(new THREE.CylinderGeometry(.005, .005, .002, 12), M(x, .0735, 0), '#e9e4da'); // петелька и кнопки
  const m = b.mesh(ctx.mats.paint, true, true); m.name = 'speaker'; scene.add(m);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.0022, 8, 6), new THREE.MeshBasicMaterial({ color: '#333' })); led.position.setFromMatrixPosition(M(0, .010, .0235)); scene.add(led);
  if (ctx.query.has('cam')) return;
  // ---------- музыка: медленный психоделический грув, 8 тактов ----------
  const BPM = 98, beat = 60 / BPM, LEN = beat * 32, hz = n => 440 * 2 ** ((n - 69) / 12);
  const CH = [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [45, 55, 60, 64, 71], [43, 57, 59, 62, 69], [41, 57, 60, 64, 67], [40, 55, 59, 62, 66], [38, 57, 60, 65, 64], [43, 55, 60, 62, 65]];
  const LEAD = [[1, 76, 1.5], [2.5, 74, .5], [3, 71, 2], [6, 72, 1], [7, 74, 2.5], [10, 71, 1], [11, 67, 3], [16.5, 76, 1], [17.5, 79, 1.5], [19, 78, 2], [22, 74, 1], [23, 72, 2.5], [26, 69, 1], [27, 71, 1.5], [28.5, 74, 2.5]];
  async function cut(rate) {
    const a = new OfflineAudioContext(2, Math.ceil((LEN * 2) * rate), rate), out = a.createGain(), comp = a.createDynamicsCompressor(); out.gain.value = .5; out.connect(comp).connect(a.destination);
    const ph = a.createGain(), wet = a.createGain(); wet.gain.value = .75; ph.connect(out); let q = ph; const lfo = a.createOscillator(); lfo.frequency.value = 2 / LEN * 2; lfo.start(); // фазер
    for (let i = 0; i < 6; i++) { const f = a.createBiquadFilter(), g = a.createGain(); f.type = 'allpass'; f.frequency.value = 900 + i * 260; f.Q.value = .7; g.gain.value = 640; lfo.connect(g).connect(f.frequency); q.connect(f); q = f; } q.connect(wet).connect(out);
    const echo = a.createDelay(1), fb = a.createGain(), es = a.createGain(); echo.delayTime.value = beat * .75; fb.gain.value = .38; es.gain.value = .32; echo.connect(fb).connect(echo); echo.connect(es).connect(out);
    const nb = a.createBuffer(1, rate, rate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const osc = (type, f, t, d, v, to, cutF, det = 0, at = .01, rel = .12) => { const o = a.createOscillator(), g = a.createGain(), l = a.createBiquadFilter(); o.type = type; o.frequency.value = f; o.detune.value = det; l.type = 'lowpass'; l.frequency.value = cutF; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.setValueAtTime(v, Math.max(t + at, t + d - rel)); g.gain.linearRampToValueAtTime(0, t + d); o.connect(l).connect(g).connect(to); o.start(t); o.stop(t + d + .02); return o; };
    const hit = (t, type, f, v, d) => { const s = a.createBufferSource(), l = a.createBiquadFilter(), g = a.createGain(); s.buffer = nb; l.type = type; l.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(l).connect(g).connect(ph); s.start(t, Math.random() * .5); s.stop(t + d); };
    for (let pass = 0; pass < 2; pass++) { const T = pass * LEN;
      CH.forEach((c, i) => { const t = T + i * 4 * beat; for (const n of c.slice(1)) for (const d of [-9, 8]) osc('sawtooth', hz(n), t, 4 * beat, .045, ph, 1250, d, .18, .3);
        for (const [k, l, o] of [[0, .9, 0], [1.5, .4, 0], [2, .45, 12], [2.75, .35, 7], [3.25, .6, 0]]) osc('triangle', hz(c[0] + o - (o > 7 ? 0 : 0)), t + k * beat, l * beat, .42, out, 520, 0, .008, .06); });
      for (let i = 0; i < 32; i++) { const t = T + i * beat; if (i % 4 === 0 || i % 4 === 2 && i % 8 !== 2 || i % 8 === 5) { const o = osc('sine', 120, t, .24, .75, out, 900, 0, .003, .16); o.frequency.exponentialRampToValueAtTime(44, t + .11); } if (i % 4 === 1 || i % 4 === 3) { hit(t, 'bandpass', 1900, .55, .17); osc('triangle', 190, t, .09, .3, out, 1200, 0, .002, .07); } for (const h of [0, .54]) hit(t + h * beat, 'highpass', 7200, h ? .10 : .16, h && i % 4 === 3 ? .2 : .055); }
      for (const [k, n, l] of LEAD) for (const d of [-5, 6]) { osc('triangle', hz(n), T + k * beat, l * beat, .085, ph, 2600, d, .05, .2); osc('triangle', hz(n), T + k * beat, l * beat, .05, echo, 2000, d, .05, .2); } }
    const full = await a.startRendering(), n = Math.round(LEN * rate), r = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate }); for (const c of [0, 1]) r.copyToChannel(full.getChannelData(c).subarray(n, n * 2), c); return r; // второй круг: хвосты эха уже на месте
  }
  let song = null, src = null, busy = false; state.speaker = false;
  async function set(on) { state.speaker = on; led.material.color.set(on ? '#ffffff' : '#333333'); if (!on) { src?.stop(); src = null; return; } const a = ctx.audioCtx; if (!a || busy) return; busy = true; try { song ??= await cut(a.sampleRate); } finally { busy = false; }
    const to = ctx.sound?.at?.(P) ?? a.destination; if (!state.speaker || src) return; src = a.createBufferSource(); src.buffer = song; src.loop = true; const g = a.createGain(), hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; g.gain.value = .55; src.connect(hp).connect(g).connect(to); src.start(); }
  ctx.interactables.push({ pos: new THREE.Vector3(P[0], P[1] + .04, P[2]), r: 1.7, label: () => state.speaker ? 'Turn off the speaker' : 'Play music on the speaker', act: () => set(!state.speaker) });
}
