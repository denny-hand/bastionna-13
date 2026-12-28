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
  buildings(ctx, () => active);
}

// Уточнённые контуры OSM, метры сцены. Индексы соответствуют district-data.
const outlines = {
  52: [[-447.5, -18.4], [-442.4, -6.1], [-469.4, 4.9], [-464.9, 16.0], [-438.0, 5.0], [-442.4, -6.1], [-417.9, -16.2], [-422.9, -28.5], [-395.7, -39.6], [-400.1, -50.5], [-427.4, -39.3], [-422.9, -28.5]], // 45892050
  130: [[-269.1, 30.3], [-261.4, 29.3], [-262.1, 24.4], [-259.3, 24.0], [-259.7, 21.4], [-252.6, 20.1], [-251.0, 8.6], [-241.4, 17.5], [-243.0, 22.6], [-244.7, 28.3], [-237.0, 27.9], [-235.8, 25.1], [-233.8, 20.2], [-227.2, 12.9], [-233.3, 7.3], [-230.8, 4.6], [-266.0, -27.3], [-280.8, -11.8], [-265.8, 2.4], [-280.8, 17.9], [-280.1, 22.8], [-284.9, 23.7], [-282.5, 41.1], [-295.5, 42.8], [-296.2, 37.4], [-311.9, 39.5], [-309.2, 56.9], [-241.7, 47.2], [-242.0, 42.8], [-234.5, 42.0], [-236.4, 29.5], [-252.3, 31.6], [-251.6, 37.0], [-265.4, 38.8], [-265.8, 35.3], [-268.4, 35.7]], // 188690274
  23: [[-360.2, 96.3], [-410.1, 117.4], [-442.8, 40.1], [-427.5, 33.5], [-422.4, 45.3], [-426.1, 46.9], [-403.3, 100.9], [-373.0, 88.1], [-365.1, 84.7]], // 37365939
  54: [[-480.0, 62.6], [-455.1, 124.1], [-470.9, 130.3], [-467.4, 141.1], [-449.8, 134.0], [-453.3, 125.4], [-441.0, 120.4], [-466.7, 57.2]], // 45892061
  129: [[-366.4, 29.8], [-353.5, 22.0], [-352.3, 24.1], [-311.6, -0.6], [-299.8, 18.6], [-319.9, 31.2], [-318.5, 49.3], [-316.6, 54.0], [-323.5, 56.6], [-321.1, 62.7], [-330.7, 66.5], [-330.8, 68.1], [-331.3, 69.6], [-332.3, 71.0], [-333.9, 72.1], [-335.8, 72.4], [-337.4, 71.9], [-338.5, 71.0], [-339.4, 69.9], [-346.0, 72.5], [-348.8, 66.5], [-363.5, 72.3], [-372.1, 52.6], [-358.6, 47.0], [-357.7, 43.9]], // 188690107
  173: [[-427.5, 33.5], [-422.4, 45.3], [-384.8, 29.0], [-390.0, 17.1]], // 1152778191
  18: [[-180.9, 1.6], [-169.8, 12.5], [-161.9, 4.6], [-143.9, -13.8], [-155.0, -24.7], [-157.6, -22.0], [-155.6, -20.0], [-176.3, 1.0], [-178.3, -1.0]], // 37365927
  25: [[-235.0, 86.2], [-229.5, 99.6], [-272.6, 117.4], [-276.3, 119.0], [-281.7, 121.2], [-287.2, 107.8]], // 45329417
  91: [[-225.3, 80.9], [-187.6, 64.1], [-185.2, 69.5], [-183.8, 68.8], [-179.6, 78.2], [-181.1, 78.8], [-170.8, 101.9], [-185.5, 108.4], [-195.5, 85.9], [-218.6, 96.2]], // 117877506
  24: [[-218.5, 115.7], [-212.5, 130.1], [-263.1, 151.0], [-269.1, 136.6], [-276.3, 119.0], [-272.6, 117.4], [-265.3, 135.0]], // 45329415
  89: [[-339.9, 128.4], [-334.0, 143.2], [-367.2, 156.5], [-364.6, 164.6], [-359.4, 162.7], [-356.9, 173.5], [-356.0, 185.9], [-356.1, 193.5], [-356.1, 194.6], [-371.2, 194.7], [-371.2, 193.6], [-371.1, 186.8], [-372.3, 177.1], [-374.3, 168.5], [-376.8, 160.4], [-378.2, 156.9], [-382.3, 158.5], [-383.7, 155.0], [-386.8, 147.2]], // 117876721
};

function buildings(ctx, visible) {
  const { THREE, Batch, scene, mats, lean, district: { homes, ranges } } = ctx;
  const ids = [52, 130, 23, 129, 54, 173, 18, 25, 91, 24, 89, homes.length - 1, 9, 16, 43, 46, 47, 48, 49, 51, 56, 96, 131, 156, 195];
  const root = new THREE.Group(), swaps = [], edges = [];
  root.name = 'kurganovska:houses';
  const step = 2.95;
  const colors = { 52: '#d7c7ab', 130: '#e2bd87', 129: '#c4ad91', 23: '#e7c698',
    54: '#d3ac81', 173: '#c79c78', 18: '#d1c8b8', 25: '#e5d2a8', 91: '#d2b58f', 24: '#c99b76' };
  const bars = [], stages = [];
  let gymLit = false;
  // UV.x кодирует поверхность. Все меши неподвижны, position в метрах мира.
  const facade = mats.pane.clone(), night = { value: 0 };
  facade.onBeforeCompile = shader => {
    shader.uniforms.westNight = night;
    shader.vertexShader = 'varying vec3 west;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      west = vec3(dot(position.xz, vec2(normal.z,-normal.x)), position.y, uv.x);
    `);
    shader.fragmentShader = 'varying vec3 west; uniform float westNight;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        if (west.z < 1.5) roughnessFactor = .82;
      `).replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 cell = west.xy / vec2(.26,.078);
        vec2 footprint = max(fwidth(cell),vec2(.001));
        if (west.z > .5 && west.z < 1.5) {
          cell.x += .5*mod(floor(cell.y),2.);
          vec2 joint = abs(fract(cell+.5)-.5);
          vec2 fill = smoothstep(vec2(.018,.055)-footprint*.5,vec2(.018,.055)+footprint*.5,joint);
          float tone = fract(sin(dot(floor(cell),vec2(12.7,81.3)))*4358.3);
          float fade = 1.-smoothstep(.35,1.15,max(footprint.x,footprint.y));
          diffuseColor.rgb *= 1.+fade*(mix(.69,.94+.15*tone,fill.x*fill.y)-1.);
        }
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (west.z > 1.5) totalEmissiveRadiance += westNight *
          (west.z > 2.5 ? vec3(.48,.68,.9) : vec3(1.,.52,.19));
      `);
  };
  facade.customProgramCacheKey = () => 'west-brick-v1';
  function* build() {
    const parts = [];
    for (const id of ids) {
      const p = outlines[id] || homes[id];
      if (id === 52) {
        for (const indices of [[1, 2, 3, 4], [1, 6, 7, 0], [7, 8, 9, 10]])
          parts.push({ id, p: indices.map(i => p[i]), middle: indices[1] === 6 });
      } else parts.push({ id, p });
    }
    // Три корпуса переходят на ближний вид одновременно.
    const groups = new Map();
    for (const part of parts) {
      const key = Math.floor(homes[part.id][0][0] / 80);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(part);
    }
    for (const [key, group] of [...groups].sort((a,b) => b[0]-a[0])) {
      const node = new THREE.Group();
      stages.push({ node, ids: [...new Set(group.map(q => q.id))] });
      root.add(node);
      for (const middle of [false,true]) {
        const subset = group.filter(q => !!q.middle === middle);
        if (!subset.length) continue;
        const wall = new Batch(), glass = new Batch();
        for (const part of subset) yield* house(part, wall, glass);
        for (const batch of [wall, glass]) {
          if (!batch.i.length) continue;
          const mesh = batch.mesh(batch === wall ? facade : mats.pane, false, true);
          mesh.name = middle ? 'artists:middle' : 'west:facades';
          mesh.geometry.computeBoundingSphere();
          node.add(mesh);
          yield;
        }
      }
      if (bars.length) {
        const cube = new THREE.BoxGeometry();
        cube.setAttribute('color', new THREE.Float32BufferAttribute(new Array(72).fill(.78), 3));
        const frames = new THREE.InstancedMesh(cube, mats.ext, bars.length);
        bars.forEach((m, i) => frames.setMatrixAt(i, m));
        node.add(frames);
        bars.length = 0;
        yield;
      }
      node.visible = false;
      yield true;
    }
    // Дальние грани каждой группы в конце буфера. До смены drawRange видны все.
    for (const key of ['far','roof']) {
      const g = scene.getObjectByName('house:' + key).geometry, old = g.index;
      const next = new old.array.constructor(old.count);
      let start = 0, count = 0;
      for (const id of ids.slice().sort((a,b) => a-b)) {
        const [a,b] = ranges[id][key];
        next.set(old.array.subarray(start,a), count);
        count += a-start; start = b;
      }
      next.set(old.array.subarray(start),count);
      count += old.count-start;
      const ends = [old.count];
      for (let i = stages.length-1; i >= 0; i--) {
        ends[i+1] = count;
        for (const id of stages[i].ids) {
          const [a,b] = ranges[id][key];
          next.set(old.array.subarray(a,b),count);
          count += b-a;
        }
      }
      g.setIndex(new THREE.BufferAttribute(next,1));
      swaps.push({g, ends});
      yield true;
    }
    scene.add(root);
  }

  function* house({ id, p, middle, cuts = [] }, wall, glass) {
    const artist = id === 52, school = id === 130, gym = id === 129, cafe = id === 23;
    const levels = ranges[id].levels, pitch = gym ? 7 : school ? 3.65 : step;
    const color = colors[id] || ['#d1b694', '#d8cdb4', '#bb957b'][id % 3];
    const points = p.map(q => new THREE.Vector2(...q));
    const ground = p.map(q => ctx.groundAt(...q));
    // Режем по направлению наибольшего перепада. Общие срезы закрывают
    // ступени кровли, но не получают окон, дверей и столкновений.
    if (!artist && Math.max(...ground)-Math.min(...ground)>2.25 && cuts.length < 4) {
      const a = p[ground.indexOf(Math.min(...ground))], b = p[ground.indexOf(Math.max(...ground))];
      const len = Math.hypot(b[0]-a[0],b[1]-a[1]);
      const dist = id===54 && !cuts.length ? ([x,z]) => z-96 : ([x,z]) => ((x-a[0])*(b[0]-a[0])+(z-a[1])*(b[1]-a[1]))/len-len/2;
      const split = [[],[]];
      let crossings = 0;
      for (let i=0;i<p.length;i++) {
        const q = p[i], r = p[(i+1)%p.length], d = dist(q), e = dist(r);
        split[+(d>0)].push(q);
        if ((d>0) !== (e>0)) {
          const t = d/(d-e), hit = q.map((v,k) => v+t*(r[k]-v));
          for (const part of split) part.push(hit);
          crossings++;
        }
      }
      // Не соединяем раздельные крылья через двор и не режем витрину.
      if (crossings===2 && len>15 && !(cafe && Math.abs(dist([-373.6,102]))<6)
        && p.every(q => Math.abs(dist(q))>.05)) {
        for (const section of split) yield* house({ id, p: section, cuts: [...cuts,dist] },wall,glass);
        return;
      }
    }
    // У длинных стен низшая точка иногда лежит между углами.
    for (let i=0;i<p.length && !artist;i++) {
      const [x,z]=p[i], [u,v]=p[(i+1)%p.length];
      const n=Math.ceil(Math.hypot(u-x,v-z)/4);
      for (let j=1;j<n;j++) ground.push(ctx.groundAt(x+(u-x)*j/n,z+(v-z)*j/n));
    }
    const floor = artist ? -3.25 : Math.min(...ground) + .72;
    // Считаем этажи с низкой стороны секции. Со двора склон скрывает нижние ряды.
    const top = Math.max(floor + pitch*levels + .32, Math.max(...ground)+pitch+.98);
    const low = Math.min(...ground) - 10;
    const roof = new THREE.Color('#747b80'), offset = wall.p.length / 3;
    for (const [x, z] of p) {
      wall.p.push(x, top, z); wall.n.push(0, 1, 0); wall.t.push(0, z); wall.c.push(roof.r, roof.g, roof.b);
    }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, []))
      wall.i.push(offset + a, offset + c, offset + b);
    if (!THREE.ShapeUtils.isClockWise(points)) p = p.slice().reverse();
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i], [u, v] = p[(i + 1) % p.length];
      const L = Math.hypot(u - x, v - z);
      if (!L) continue;
      const dx = (u - x) / L, dz = (v - z) / L, normal = [-dz, 0, dx];
      const at = (s, y, d) => [x + dx * s - dz * d, y, z + dz * s + dx * d];
      const panel = (a,b,y,h,d,col,batch=wall,kind=0) => {
        batch.quad(at(a,y,d),at(b,y,d),at(b,h,d),at(a,h,d),normal,col);
        for (let k=batch.t.length-8;k<batch.t.length;k+=2) batch.t[k]=kind;
      };
      const cut = cuts.some(dist => Math.abs(dist([x,z]))<.001 && Math.abs(dist([u,v]))<.001);
      panel(0,L,low,top,0,color,wall,1);
      if (cut) continue;
      const ledge = (a, b, y, depth, h, col) => {
        const first = wall.t.length;
        panel(a, b, y, y + h, depth, col);
        wall.quad(at(a, y+h, depth), at(b, y+h, depth), at(b, y+h, 0), at(a, y+h, 0), [0,1,0], col);
        wall.quad(at(a,y,0), at(b,y,0), at(b,y,depth), at(a,y,depth), [0,-1,0], col);
        for (const s of [a,b]) {
          const right = s === b, k = right ? 1 : -1, r = right ? depth : 0;
          wall.quad(at(s,y,r), at(s,y,depth-r), at(s,y+h,depth-r), at(s,y+h,r), [dx*k,0,dz*k], col);
        }
        for (let k=first;k<wall.t.length;k+=2) wall.t[k]=0;
      };
      const height = s => ctx.groundAt(x + dx*s, z + dz*s);
      const shop = cafe && dx > .8 && Math.abs((x+373.6)*dz-(z-102)*dx)<1 && x < -373.6 && u > -373.6;
      const door = middle && dx < -.8;
      const center = shop ? (-373.6-x)*dx + (100.6-z)*dz : L/2;
      const entry = door || shop || (school && dx > .95 && z > 45 && x < -275 && u >= -275) || (!artist && !school && !cafe && L > 29 && dx > .6);
      edges.push({ x, z, dx, dz, L, low, top });
      if (artist && L < 15) {
        panel(0,L,low,top,.012,'#bda787',wall,1);
        for (let f=1;f<levels;f++) panel(0,L,floor+f*pitch-.1,floor+f*pitch+.08,.038,'#e1d2b7');
        for (const a of [.18,L-.29]) panel(a,a+.11,low,top,.042,'#857867');
      }
      panel(0, L, top-.34, top+.12, .035, '#777372');
      if (artist || school || cafe) ledge(0, L, top-.48, .33, .15, '#eee5d4');
      const n = Math.max(1, Math.round(L / (school ? 3.75 : gym ? 4 : 3.3)));
      for (let j = 0; j < n; j++) {
        const a = j*L/n, b = (j+1)*L/n, s = (a+b)/2;
        const grade = Math.max(height(a),height(b),height(s));
        const base = artist ? floor : grade+.72;
        const rows = artist ? levels : Math.min(levels, Math.max(1,Math.round((top-.32-base)/pitch)));
        const rise = artist ? pitch : (top-.32-base)/rows;
        wall.quad(at(a,low,.018),at(b,low,.018),at(b,height(b)+.72,.018),at(a,height(a)+.72,.018),normal,'#827970');
        for (let k=wall.t.length-8;k<wall.t.length;k+=2) wall.t[k]=0;
        if (b-a < 2.25 || (artist && L < 15)) continue;
        const bay = entry && Math.abs(s-center) < (shop ? 5.5 : 2.1);
        const w = Math.min((b-a)*.41, school || gym ? 1.42 : artist ? 1.06 : .87);
        for (let f = 0; f < rows; f++) {
          const y = base + f*rise, sill = y + (gym ? 2 : .78), head = y + rise - .49;
          if ((!f && bay) || sill < grade+.18 || head > top-.32) continue;
          const frame = (j+f+i)%7 === 0 ? '#a59078' : '#efece1';
          panel(s-w-.1,s+w+.1,sill-.1,head+.1,.05,frame);
          const hash = Math.sin(x*17.13+z*41.71+j*87.23+f*29.87)*43571;
          const chance = hash-Math.floor(hash);
          const lit = gym ? !gymLit && dx > .8 : chance < (school ? .012 : .33);
          if (gym && lit) gymLit = true;
          const pane = lit ? wall : glass, tone = chance > .295 && !gym ? 3 : 2;
          panel(s-w,s+w,sill,head,.086,'#526573',pane,tone);
          if (!lean || artist || school) panel(s-.04,s+.04,sill,head,.11,frame);
          if (artist || school || gym || (cafe && !lean)) panel(s-w,s+w,head-.39,head-.32,.116,frame);
          if (artist && !lean) ledge(s-w-.14,s+w+.14,sill-.15,.22,.09,'#bdb7ab');
          if ((!lean || artist || (cafe && f%2) || f%3===1) && f && !school && !gym && id !== 18 && levels >= 4 && L > 18 && j%4 === 1 && !(door && bay)) {
            const r = Math.min(1.29,(b-a)*.45);
            ledge(s-r,s+r,y,.92,.16,'#b2a99a');
            panel(s-r,s+r,y+.15,y+.99,.91,(j+f)%3 ? '#d8d0bb' : '#9daba9');
            if (artist || !lean) {
              panel(s-r,s+r,y+.98,y+1.07,.94,'#525b5d');
              if ((j+f)%3 === 0) {
                panel(s-r,s+r,y+1.07,head+.3,.9,'#526573',pane,tone);
                for (const t of [-.5,.5]) {
                  const m = new THREE.Matrix4().makeScale(.07,head-y-.76,.07);
                  m.setPosition(...at(s+t*r,(y+head+1.37)/2,.935)); bars.push(m);
                }
              }
            }
          }
        }
        yield;
      }
      if (entry) {
        const y = height(center)+.05, w = shop ? 4.3 : school ? 2.85 : 1.12;
        if (door) ctx.artistsEntry = { position: at(center,floor,0), normal, floor, step };
        panel(center-w,center+w,y-.4,y+2.55,.15,'#343e40');
        for (let j = -w+.1; j < w-.3; j += 1.15)
          panel(center+j,center+Math.min(j+1.06,w-.08),y+.19,y+2.36,.18,'#526573',shop ? wall : glass,2);
        ledge(center-w-.25,center+w+.25,y+2.5,1.25,.16,'#b4ada0');
        if (shop) {
          panel(center-w,center+w,y+2.64,y+3.46,.23,'#183b38');
          sign(panel, center, y+2.76);
        }
      }
      yield;
    }
  }

  const job = build(), local = [];
  let ready = false, lastX = Infinity, lastZ = Infinity;
  let built = false, shown = 0, dirty = false;
  ctx.updaters.push(() => {
    const on = visible(), p = ctx.fixedCam ? ctx.camera.position : ctx.player;
    if (on && !built) {
      const until = performance.now()+2;
      do {
        const result = job.next();
        built = result.done;
        if (result.value) break;
      } while (!built && performance.now()<until);
      if (built) {
        ctx.precompile(root).then(() => { ready = true; }, e => console.warn('[west]',e));
      }
      return;
    }
    if (shown || on) night.value = mats.paneLit.emissiveIntensity;
    if (ready && shown !== (on ? stages.length : 0)) {
      const stage = stages[on ? shown++ : --shown];
      stage.node.visible = on;
      for (const {g,ends} of swaps) g.setDrawRange(0,ends[shown]);
      dirty = true;
    } else if (dirty) {
      dirty = false;
      ctx.shadowsDirty?.();
    }
    if (!ready || (!on && !local.length) || (on && Math.hypot(p.x-lastX,p.z-lastZ)<3)) return;
    for (const c of local) {
      const i = ctx.colliders.indexOf(c);
      if (i >= 0) ctx.colliders.splice(i,1);
    }
    local.length = 0; lastX = Infinity;
    if (!on || ctx.fixedCam) return;
    lastX = p.x; lastZ = p.z;
    for (const { x,z,dx,dz,L,low,top } of edges) {
      const t = (p.x-x)*dx + (p.z-z)*dz;
      if (t < -10 || t > L+10 || Math.abs((p.x-x)*dz-(p.z-z)*dx)>10) continue;
      for (let a = Math.max(0,Math.floor((t-10)*2)/2); a < Math.min(t+10,L); a += .5) {
        const b = Math.min(L,a+.5);
        local.push({ x0:x+Math.min(dx*a,dx*b)-.07, x1:x+Math.max(dx*a,dx*b)+.07,
          z0:z+Math.min(dz*a,dz*b)-.07, z1:z+Math.max(dz*a,dz*b)+.07, y0:low, y1:top });
      }
    }
    ctx.colliders.push(...local);
  });
}

// Буквы из горизонтальных штрихов, без текстуры.
function sign(panel, center, y) {
  const font = { E:[7,4,6,4,7], S:[7,4,7,1,7], P:[7,5,7,4,4], R:[6,5,6,5,5],
    O:[7,5,5,5,7], B:[6,5,6,5,6], A:[2,5,7,5,5], ' ':[0,0,0,0,0] };
  [...'ESPRESSO BAR'].forEach((ch,i) => font[ch].forEach((mask,row) => {
    for (let j=0;j<3;j++) if (mask & (4>>j)) {
      const x = center + (i*4+j-23.5)*.115, h = y+(4-row)*.115;
      panel(x,x+.115,h,h+.115,.26,'#fff2cf');
    }
  }));
}
