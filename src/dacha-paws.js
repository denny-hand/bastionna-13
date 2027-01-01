// ДАЧА, Буся и двери: сама открывает дом, чтобы дойти до лежанки или до хозяина.
// Дверь с ручкой: встаёт на задние лапы и жмёт на ручку передними. Открывается от неё: толкает и идёт. На неё: отпрыгивает назад.
// Стеклянная: скребёт лапой, поддевает створку носом и сдвигает в три толчка. За собой не закрывает. Калитку, ворота и сарай не трогает.
// doorway(ctx, J) → { can(a, x, z) дойдёт ли, send(a, куда(), v, потом, иначе) пошла, step(a, dt, D) шаг, drop(a) отвлекли }
const { sin, cos, PI, min, max, hypot, random, atan2, round } = Math, cl = x => min(1, max(0, x)), ss = x => (x = cl(x), x * x * (3 - 2 * x)), wrap = a => a - 2 * PI * round(a / 2 / PI);

export default function doorway(ctx, { OX, OZ, doors, zone, spot, say, to }) {
  const F = .42, snd = (n, x, z, gain, rate) => ctx.sound?.play?.(n, { pos: [OX + x, 1.2, OZ + z], gain, rate, ref: 2.4 });
  // у каждой двери две стороны: где встать, куда смотреть; back: куда отскочить, если дверь идёт на неё
  const list = doors.filter(G => /^(door|front door|glass door)$/.test(G.name)).map(G => { const [x, z] = G.pos;
    if (G.slide) return { G, sides: [1, -1].map(s => ({ at: [x + s * .76, z + .36], yaw: -s * PI / 2, s })) };
    const h = x + (G.name === 'door' ? .27 : .32), pull = G.name === 'door' ? 1 : -1; return { G, h, sides: [1, -1].map(s => ({ at: [h, z + s * .5], yaw: s > 0 ? PI : 0, s, back: s === pull ? [h + .12, z + s * 1.45] : null })) }; });
  const near = (x, z) => { let c = zone(x, z); for (let r = 1; !c && r < 7; r++) for (let i = 0; !c && i < 8; i++) c = zone(x + sin(i * PI / 4) * r * .2, z + cos(i * PI / 4) * r * .2); return c; };
  // какую дверь открыть первой: 0 дорога свободна, null никак
  function first(a, x, z) { const A = near(a.x, a.z), B = near(x, z); if (!A || !B) return null; if (A === B) return 0; const seen = new Set([A]); let q = [[A, null]];
    while (q.length) { const n = []; for (const [c, f] of q) for (const d of list) { if (d.G.k > 0 && d.G.box.off) continue; const e = d.sides.map(s => near(...s.at)), i = e.indexOf(c); if (i < 0 || !e[1 - i] || seen.has(e[1 - i])) continue; const g = f ?? { d, S: d.sides[i], c }; if (e[1 - i] === B) return g; seen.add(e[1 - i]); n.push([e[1 - i], g]); } q = n; } return null; }
  const can = (a, x, z) => first(a, x, z) !== null;
  function send(a, aim, v, then, fail) { a.stop(); to(a, 'way', 70); a.job = { aim, v, then, fail, ph: '', n: 0 }; }
  function drop(a) { const G = a.job?.t?.d.G; if (G && G.to > 0 && G.to < 1) G.to = 1; a.job = null; }
  const next = (j, ph) => { j.ph = ph; j.k = 0; j.hit = 0; }, slide = (a, p, k) => { a.x += (p[0] - a.x) * k; a.z += (p[1] - a.z) * k; };

  function step(a, dt, D) { const j = a.job; if (!j || a.T < 0 && !j.ph) { const f = j?.fail; drop(a); f ? f() : to(a, 'idle'); return; } j.k = (j.k ?? 0) + dt; a.look = null; D.wag = .35;
    if (!j.ph) { // дорога
      a.pose = 'stand'; if (a.path && j.k < .7) return; if (a.path && j.t && !j.t.d.G.box.off) return; j.k = 0; const g = j.aim(), f = first(a, ...g);
      if (f === null || j.n > 24) { const F = j.fail; drop(a); F ? F() : to(a, 'idle'); return; }
      if (f === 0) { j.t = null; if (hypot(a.x - g[0], a.z - g[1]) < j.near || !a.path && j.went) { const t = j.then; drop(a); a.stop(); t(); return; } j.went = 1; j.n++; if (!a.go(...g, j.v)) j.n = 99; return; }
      j.went = 0; j.t = f; const p = spot(...f.S.at, f.c, 5) ?? f.S.at; if (hypot(a.x - p[0], a.z - p[1]) < .24) { a.stop(); next(j, 'set'); } else { j.n++; if (!a.go(...p, j.v)) j.n = 99; } return; }
    const { d, S } = j.t, G = d.G; a.stop(); const turn = () => { const w = wrap(S.yaw - a.yaw); a.yaw += w * min(1, dt * 9); a.turn = w * 4; };
    // пока подходила, дверь открыл кто-то другой
    if (/^(set|up|claw)$/.test(j.ph) && G.to === 1) { next(j, 'wait'); }
    switch (j.ph) {
      case 'set': a.pose = 'stand'; turn(); slide(a, S.at, min(1, dt * 7)); if (j.k > .55) { next(j, G.slide ? 'claw' : 'up'); j.slip = !G.slide && random() < .3; } break;
      // на задние лапы, лапы на ручку
      case 'up': turn(); slide(a, S.at, min(1, dt * 7)); a.look = [d.h, a.y + 1, G.pos[1]]; D.wag = .6; a.pose = j.k < .75 ? 'reach' : 'press'; if (!j.hit && j.k > .42) { j.hit = 1; snd('step:wood', d.h, G.pos[1], .14, 1.3); }
        if (j.slip && j.k > .85) { next(j, 'slip'); snd('dig', d.h, G.pos[1], .09, 1.5); } else if (j.k > .95) { snd('latch', d.h, G.pos[1], .2, .85); G.to = S.back ? .06 : 1; next(j, S.back ? 'hop' : 'push'); } break;
      case 'slip': a.pose = 'stand'; D.tilt = .3; if (j.k > .75) { j.slip = 0; next(j, 'up'); } break; // сорвалась, ещё раз
      case 'push': a.pose = j.k < .3 ? 'press' : 'stand'; if (j.k < .5) slide(a, [S.at[0], S.at[1] - S.s * .1], min(1, dt * 5)); if (G.k > .9) next(j, 'wait'); break;
      case 'hop': a.pose = j.k < .3 ? 'press' : 'stand'; if (j.k > .38) G.to = 1; if (j.k > .1) { const u = ss((j.k - .1) / .7); j.from ??= [a.x, a.z]; a.x = j.from[0] + (S.back[0] - j.from[0]) * u; a.z = j.from[1] + (S.back[1] - j.from[1]) * u; } if (j.k > .9) { j.from = null; next(j, 'wait'); } break;
      // стекло: скребёт, поддевает носом, сдвигает
      case 'claw': turn(); slide(a, S.at, min(1, dt * 7)); a.pose = 'claw'; D.dig = .55; a.look = [G.pos[0], a.y + .7, G.pos[1] + .4]; if ((j.hit -= dt) < 0) { j.hit = .19; snd('dig', ...G.pos, .07, 1.7); } if (j.k > 1.3) next(j, 'nose'); break;
      case 'nose': { a.pose = 'nose'; D.wag = .2; const n = j.k > 1.5 ? 1 : j.k > 1 ? .38 : j.k > .5 ? .14 : 0; if (n > G.to) { G.to = n; snd('latch', ...G.pos, .1 + .08 * n, .6); snd('cloth', ...G.pos, .08, .8); }
        const e = ss(G.k), w = wrap(S.yaw + S.s * .3 * min(1, G.k * 6) - a.yaw); a.yaw += w * min(1, dt * 7); slide(a, [S.at[0] - S.s * .06, S.at[1] - .3 * e], min(1, dt * 6)); if (G.k > .8) next(j, 'wait'); break; }
      case 'wait': a.pose = 'stand'; D.wag = .7; if (G.k > .97 || j.k > 2.5) { if (G.to > 0) G.to = 1; next(j, ''); j.k = 9; j.t = null; a.T = max(a.T, 25); } }
  }
  return { can, send, step, drop, list };
}
