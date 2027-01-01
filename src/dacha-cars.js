// ДАЧА, автобус на остановке: приезжает, ждёт и уезжает. Сама маршрутка в dacha-bus.js, вагон в dacha-wagon.js.
import { V } from './dacha-parts.js';
import crowd from './dacha-crowd.js';
import bus from './dacha-bus.js';
const { sin, cos, min, max, abs, hypot, sqrt } = Math;

// ================= АВТОБУС НА ОСТАНОВКЕ =================
// o: { x, z, yaw куда носом, ground(x, z), from: с какого расстояния едет }
export function busCall(ctx, o) {
  let B = null, st = 'away', d = 0, v = 0, T = 0, spin = 0, hum = null, wait = 0, clock = 0; const s = sin(o.yaw), c = cos(o.yaw), far = o.from ?? 90, pos = V(o.x, 0, o.z), boxes = [];
  for (const q of [-2.7, -.95, .95, 2.7]) { const r = .9, X = o.x + s * q, Z = o.z + c * q, w = .28 + .86 * max(abs(s), abs(c)); const b = { x0: X - (abs(s) > .7 ? r : w), x1: X + (abs(s) > .7 ? r : w), z0: Z - (abs(c) > .7 ? r : w), z1: Z + (abs(c) > .7 ? r : w), y0: 0, y1: 3, off: true }; const y = o.ground?.(X, Z) ?? 0; b.y0 = y - .2; b.y1 = y + 2.6; ctx.colliders.push(b); boxes.push(b); }
  const block = on => { for (const b of boxes) b.off = !on; }, quiet = () => { hum?.(); hum = null; };
  return { get st() { return st; }, pos, door: V(o.x + s * .7 - c * 1.6, 0, o.z + c * .7 + s * 1.6),
    come() { if (st !== 'away') return; if (!B) { B = bus(ctx); (o.parent ?? ctx.scene).add(B.root); } B.fill(true); wait = .6; st = 'come'; d = -far; v = 13; B.root.visible = true; hum = ctx.sound?.loop?.('van', { pos, gain: .4 }) ?? null; },
    hide() { st = 'away'; if (B) B.root.visible = false; block(false); quiet(); },
    step(dt) { if (st === 'away') return; T -= dt; if (st === 'come') { v = min(13, sqrt(max(0, 2 * 2.2 * -d)) + .15); d += v * dt; if (d > -.04) { d = 0; v = 0; st = 'stand'; T = 50; const p = ctx.player; if (hypot(p.x - o.x, p.z - o.z) > 1.2) block(true); ctx.sound?.play?.('shut', { pos, gain: .3, rate: .8 }); ctx.shadowsDirty?.(); } } else if (st === 'stand') { if (T < 0) { st = 'go'; block(false); } } else { v = min(13, v + 2 * dt); d += v * dt; if (d > far) return this.hide(); }
      spin += v * dt / .4; clock += dt; B.step(dt, clock, min(1, v / 6 + .15));
      if ((wait -= dt) < 0) { wait = .45; const id = B.need(); if (id) { crowd(ctx).bake(id); B.fill(true); } } // пассажиры подсаживаются по одному, чтобы телефон не дёрнулся
      const x = o.x + s * d, z = o.z + c * d; pos.set(x, 1, z); B.root.position.set(x, (o.ground?.(x, z) ?? 0) + abs(sin(d * 1.7)) * .008, z); if (o.ground) B.root.rotation.set(Math.atan((o.ground(x - s * 2, z - c * 2) - o.ground(x + s * 2, z + c * 2)) / 4), o.yaw, 0, 'YXZ'); else B.root.rotation.y = o.yaw; B.roll(spin); } };
}
