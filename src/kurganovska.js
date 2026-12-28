// Общая карта дорог уже содержит обе улицы. По их оси задаём профиль подъёма.
export default function west(ctx) {
  const { THREE, scene, streetZ, worldWalls: walls, landGrid } = ctx;
  const base = scene.getObjectByName('house:land');
  if (!base || !walls || !landGrid) return;
  const { GX, GZ, landY, seekIndex } = landGrid;
  const ways = ctx.district.ways;
  const from = (x, z) => ways.find(q => q.p[0][0] === x && q.p[0][1] === z).p;
  const street = from(-512.4, 22.3).slice(3).reverse();
  const lane = from(-413.8, -61).slice().reverse();
  ctx.westRoute = [...Array.from({ length: 42 }, (_, i) => [-10 * i, streetZ(-10 * i)]), ...street, ...lane];

  const [westWall, , , south] = walls;
  const wall = (x0, x1, z0, z1) => {
    const c = { x0, x1, z0, z1, y0: -60, y1: 60, world: true };
    walls.push(c); ctx.colliders.push(c);
  };
  westWall.z1 = 17;
  south.x0 = -125;
  wall(-180, westWall.x1, 15, 17);
  wall(-180, -178, -82, 17);
  wall(-512, -178, -84, -82);
  wall(-512, -510, -82, 167);
  wall(-512, -123, 165, 167);
  wall(-125, -123, 35, 167);
  ctx.worldLimit = Math.max(ctx.worldLimit || 0, 560);

  // Ботсад подменяет groundAt и за границами сада. Здесь остаётся сетка двора.
  const old = ctx.groundAt, yard = landGrid.land;
  let fine, active = false;
  ctx.groundAt = ctx.groundY = (x, z) => {
    if (x >= -110) return old(x, z);
    return active && x >= -560 && z >= -102 && z <= 180 ? fine.height(x, z) : yard(x, z);
  };

  // Сохраняем узлы старой сетки на шве и делим длинные стороны.
  function axis(lines, lo, hi) {
    const out = [lo];
    for (const b of lines) if (b > lo && b <= hi) {
      const a = out[out.length - 1], n = Math.ceil((b - a) / (ctx.lean ? 9 : 5));
      for (let i = 1; i <= n; i++) out.push(a + (b - a) * i / n);
    }
    return out;
  }

  function* build() {
    const X = axis(GX, -560, -110), Z = axis(GZ, -102, 180), w = X.length;
    const profile = [...street, ...lane].map(([x, z]) => [x, z, Math.min(-4, -11 + (134.5 - z) * .065)]);
    function sample(x, z) {
      if (x === -560 || x === -110 || z === -102 || z === 180) return yard(x, z);
      const h = landY(x, z);
      if (x > -370) return h;
      let best = 30, y = h;
      for (let i = 1; i < profile.length; i++) {
        const [a, b, c] = profile[i - 1], [u, v, r] = profile[i], dx = u - a, dz = v - b;
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
        const d = Math.hypot(x - a - t * dx, z - b - t * dz);
        if (d < best) { best = d; y = c + (r - c) * t; }
      }
      const k = Math.min(1, (30 - best) / 22);
      return h + (y - h) * k * k * (3 - 2 * k);
    }
    const count = w * Z.length, pos = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    const ix = new Uint16Array((w - 1) * (Z.length - 1) * 6);
    let n = 0;
    for (let j = 0; j < Z.length; j++) {
      for (let i = 0; i < w; i++) {
        const x = X[i], z = Z[j], a = j * w + i;
        pos.set([x, sample(x, z), z], a * 3); uv.set([x, z], a * 2);
        if (i && j) { ix.set([a - w - 1, a - 1, a, a - w - 1, a, a - w], n); n += 6; }
      }
      yield;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    yield;
    g.computeVertexNormals();
    yield;
    const mesh = new THREE.Mesh(g, base.material);
    mesh.name = 'kurganovska:land'; mesh.receiveShadow = true;
    // Сменный индекс исключает исходные треугольники только на время прогулки.
    const coarse = base.userData.cut?.[0] || base.geometry.index;
    const p = base.geometry.attributes.position, keep = [];
    for (let i = 0; i < coarse.count; i += 3) {
      const a = coarse.array[i], b = coarse.array[i + 1], c = coarse.array[i + 2];
      const x = p.getX(a) + p.getX(b) + p.getX(c), z = p.getZ(a) + p.getZ(b) + p.getZ(c);
      if (x > -330 || z < -306 || z > 540) keep.push(a, b, c);
      if (!(i % 3000)) yield;
    }
    function height(x, z) {
      const i = seekIndex(X, x), j = seekIndex(Z, z), a = j * w + i;
      const u = (x - X[i]) / (X[i + 1] - X[i]), v = (z - Z[j]) / (Z[j + 1] - Z[j]);
      const h = k => pos[k * 3 + 1];
      return h(a) * (1 - Math.max(u, v)) + h(a + w + 1) * Math.min(u, v)
        + (v > u ? h(a + w) : h(a + 1)) * Math.abs(v - u);
    }
    mesh.visible = false; scene.add(mesh);
    return { mesh, height, coarse, cut: new THREE.BufferAttribute(new Uint16Array(keep), 1) };
  }

  const job = build();
  ctx.updaters.push(() => {
    const p = ctx.fixedCam ? ctx.camera.position : ctx.player;
    const want = p && p.x < (active ? -55 : -65) && p.z > -140 && p.z < 220;
    if (want && !fine) {
      const end = performance.now() + 3;
      do {
        const step = job.next();
        if (step.done) { fine = step.value; break; }
      } while (performance.now() < end);
    }
    if (!fine || active === want) return;
    if (want && base.geometry.index !== fine.coarse) return;
    if (want || base.geometry.index === fine.cut) base.geometry.setIndex(want ? fine.cut : fine.coarse);
    active = fine.mesh.visible = want;
  });
}
