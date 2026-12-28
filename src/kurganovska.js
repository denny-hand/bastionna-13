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
  ctx.westRoute = [...Array.from({ length: 35 }, (_, i) => [-10*i, streetZ(-10*i)]),
    [-344.5,111.7],[-350.7,96.2],...driveIn,...east.slice(1),...approach];
  for (const p of [...walks,approach,bypass]) ways.push({p,w:1.6});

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
  let fine, active = false, compiled = false;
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
    yield true;
    const surface = yield* paving(ctx,base.material,street);
    const mesh = new THREE.Mesh(g, surface);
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
        if (step.done) {
          fine = step.value;
          ctx.precompile(fine.mesh).then(() => { compiled = true; }, e => console.warn('[west land]',e));
          return;
        }
        if (step.value) break;
      } while (performance.now() < end);
    }
    if (!compiled || active === want) return;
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
  const colors = { 52: '#cfcac0', 130: '#e2bd87', 129: '#c4ad91', 23: '#a89672',
    54: '#d3ac81', 173: '#c79c78', 18: '#d1c8b8', 25: '#e5d2a8', 91: '#d2b58f', 24: '#c99b76' };
  const bars = [], stages = [], shopGlass = new Batch();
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
      if (group.some(part => part.id===23)) {
        node.add(shopGlass.mesh(mats.glass,false,false));
        yield* courtyard(ctx,node,edges);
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
    const top = school ? Math.max(...ground)+pitch*3+1.1 : Math.max(floor + pitch*levels + .32, Math.max(...ground)+pitch+.98);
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
      const end = cafe && x > -366 && u > -366;
      panel(0,L,low,top,0,cut ? '#747b80' : end ? '#d3bfae' : color,wall,cut ? 0 : 1);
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
      if (cafe && Math.hypot(x+442.8,z-40.1)<.15) {
        // Диск на углу у шлагбаума, белая середина и красный обод.
        const h=height(1.15)+2.23;
        for (const [radius,d,col] of [[.355,.32,'#af2c22'],[.267,.34,'#eeeade']]) {
          const disk=t=>at(1.15+radius*Math.cos(t),h+radius*Math.sin(t),d);
          for(let j=0;j<16;j++) {
            wall.quad(at(1.15,h,d),disk(j*Math.PI/8),disk((j+1)*Math.PI/8),at(1.15,h,d),normal,col);
            wall.t.fill(0,wall.t.length-8);
          }
        }
      }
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
      if (artist || school || cafe) ledge(0, L, top-.48, .33, .15, cafe ? '#49372e' : '#eee5d4');
      const n = Math.max(1, Math.round(L / (school ? 3.75 : gym ? 4 : 3.3)));
      for (let j = 0; j < n; j++) {
        const a = j*L/n, b = (j+1)*L/n, s = (a+b)/2;
        const grade = Math.max(height(a),height(b),height(s));
        const base = artist ? floor : grade+.72;
        const rows = artist || school ? levels : Math.min(levels, Math.max(1,Math.round((top-.32-base)/pitch)));
        const rise = artist ? pitch : (top-.32-base)/rows;
        wall.quad(at(a,low,.018),at(b,low,.018),at(b,height(b)+.72,.018),at(a,height(a)+.72,.018),normal,'#827970');
        for (let k=wall.t.length-8;k<wall.t.length;k+=2) wall.t[k]=0;
        if(cafe && !end) {
          for(let f=1;f<rows;f++) panel(a,b,base+rise*f-.1,base+rise*f+.04,.027,'#635343');
          if(!lean && j===0) ledge(a+.1,a+.21,grade,.18,top-grade-.4,'#423b35');
          if(!lean && j%4===2) ledge(s-.42,s+.42,base+rise+.09,.39,.47,'#dbd8cb');
          const dist=Math.hypot(x+dx*s+442.8,z+dz*s-40.1);
          if(dist<16) panel(a,b,grade,base+rise-.12,.03,'#cfc890');
          if(dist<7) panel(a,b,base+rise+.05,base+rise*2-.12,.032,'#a8562f');
        }
        if (end || b-a < 2.25 || (artist && L < 15)) continue;
        const bay = entry && Math.abs(s-center) < (shop ? 5.5 : 2.1);
        const w = Math.min((b-a)*.41, school || gym ? 1.42 : artist ? 1.06 : .87);
        for (let f = 0; f < rows; f++) {
          const y = base + f*rise, sill = y + (gym ? 2 : .78), head = gym ? Math.min(y+4.55,top-.55) : y + rise - .49;
          if ((!f && bay) || sill < grade+.18 || head > top-.32) continue;
          const frame = (j+f+i)%7 === 0 ? '#62594e' : '#efece1';
          panel(s-w-.1,s+w+.1,sill-.1,head+.1,.05,frame);
          const hash = Math.sin(x*17.13+z*41.71+j*87.23+f*29.87)*43571;
          const chance = hash-Math.floor(hash);
          const lit = gym ? !gymLit && dx > .8 : chance < (school ? .012 : .33);
          if (gym && lit) gymLit = true;
          const pane = lit ? wall : glass, tone = chance > .295 && !gym ? 3 : 2;
          panel(s-w,s+w,sill,head,.086,'#526573',pane,tone);
          if (!lean || artist) panel(s-.04,s+.04,sill,head,.11,frame);
          if (artist || school || gym || (cafe && !lean)) panel(s-w,s+w,head-.39,head-.32,.116,frame);
          if (artist && !lean) ledge(s-w-.14,s+w+.14,sill-.15,.22,.09,'#bdb7ab');
          if ((!lean || artist || (cafe && f%2) || (!cafe && f%4===1 && j%8===1)) && f && !school && !gym && id !== 18 && levels >= 4 && L > (cafe?8:18) && (artist ? j%3===1 : j%4===1) && !(door && bay)) {
            const r = Math.min(1.29,(b-a)*.45);
            ledge(s-r,s+r,y,.92,.16,'#b2a99a');
            if(cafe && (f+j)%2 && !lean) {
              for(let k=-5;k<=5;k++) panel(s+k*.23-.02,s+k*.23+.02,y+.15,y+1,.91,'#342f2d');
            } else panel(s-r,s+r,y+.15,y+.99,.91,artist?'#474844':cafe?(f%2?'#f0eee6':'#cabba6'):'#d8d0bb');
            if (artist || !lean) {
              panel(s-r,s+r,y+.98,y+1.07,.94,'#525b5d');
              if (cafe ? (f+j)%2===0 : (j+f)%3 === 0) {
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
        if (shop) {
          const white='#f6f1df', left=center-3.65,right=center+3.65;
          panel(left,right,y-.2,y+2.78,.19,'#995e43',wall,1);
          panel(left+.25,center+.48,y+.18,y+2.56,.205,'#e7deca');
          // Ветка и листья на светлой стене.
          const stem=center-1.65;
          panel(stem,stem+.035,y+.68,y+2.04,.22,'#40553c');
          for(let i=0;i<7;i++) {
            const side=i%2?1:-1,h=y+.94+i*.16;
            const q=stem+.47*side;
            const pts=[at(stem,h,.23),at(q,h+.09,.23),at(q+.1*side,h+.33,.23),at(stem,h+.12,.23)];
            wall.quad(...(side>0?pts:pts.reverse()),normal,'#577346');
            wall.t.fill(0,wall.t.length-8);
          }
          ledge(left+.14,center+2.18,y+.86,.64,.13,'#865439');
          for(let j=0;j<13;j++) {
            const s=left+.32+j*.53,h=y+2.39-.24*Math.sin(j*Math.PI/12);
            panel(s-.05,s+.05,h,h+.12,.46,'#fce8b5',wall,2);
            panel(s-.012,s+.012,h+.12,y+2.6,.44,'#484334');
          }
          for(const s of [left,center-.75,center+2.32,right])
            ledge(s-.058,s+.058,y,.74,2.67,white);
          for(const h of [0,2.56]) ledge(left,right,y+h,.74,.11,white);
          panel(left,right,y+.1,y+2.56,.69,white,shopGlass);
          panel(right-.31,right-.25,y+.87,y+1.31,.76,'#434948');
          panel(center-3,center+3,y+2.67,y+3.44,.76,'#23332f');
          sign((a,b,h,H,d,c)=>panel(a,b,h,H,.78,c),center,y+2.76);
        } else {
          panel(center-w,center+w,y-.4,y+2.55,.15,'#343e40');
          for (let j = -w+.1; j < w-.3; j += 1.15)
            panel(center+j,center+Math.min(j+1.06,w-.08),y+.19,y+2.36,.18,'#526573',glass);
          ledge(center-w-.25,center+w+.25,y+2.5,1.25,.16,'#b4ada0');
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

const driveIn = [[-352.8,97.1],[-360.6,79.6],[-365.2,74.5],[-374.3,53.5],[-382.3,35.8],[-377.3,25.6],[-380,19.9],[-385.6,8.7]];
const east = [driveIn.at(-1),[-398.7,-17.9],[-391.3,-31.5],[-393.9,-40],[-398,-50.6],[-399.5,-51.8],[-413.8,-61]];
const westWay = [driveIn.at(-1),[-423.6,25.2],[-444.8,34.4],[-451.8,41.1],[-455.8,45.3]];
const bypass = [[-444.8,34.4],[-451,36.8],[-454,38.8],[-456,41.3],westWay.at(-1)];
const walks = [[[-371.1,77.1],[-380.6,57.1],[-389.2,38.9]],[[-380.6,57.1],[-404.3,68]]];
const approach = [[-426,-54.2],[-438.3,-47.4],[-440,-38],[-435.65,-24.55]];

// Разметка в координатах земли, без второй поверхности над уклоном.
function* paving(ctx, original, street) {
  const { THREE, streetZ } = ctx, canvas = document.createElement('canvas');
  const size = ctx.lean ? 1024 : 2048, k = size/224;
  canvas.width = canvas.height = size;
  yield true;
  const c = canvas.getContext('2d');
  c.setTransform(k,0,0,k,500*k,72*k);
  c.lineCap = c.lineJoin = 'round';
  function line(points,w,color,dash=[]) {
    c.beginPath(); c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.strokeStyle=color; c.lineWidth=w; c.setLineDash(dash); c.stroke();
  }
  const road = Array.from({length:55},(_,i)=>[-490+i*4,streetZ(-490+i*4)]);
  const shift = (p,d) => p.map(([x,z])=>[x,z+d]);
  for (const p of [driveIn,east,westWay,approach]) {
    line(p,4.28,'#b5aea1',[2.4,.18,1.1,.37]);
    line(p,3.88,'#888781');
  }
  c.fillStyle='#928562'; c.beginPath(); c.ellipse(-386,62,10,8,-.42,0,7); c.fill();
  for (const p of [...walks,bypass,[[-365.2,74.5],walks[0][0]], [[-374,100],driveIn[0]]]) line(p,1.6,'#b6a685');
  yield;
  for (const d of [-8.5,8.5]) line(shift(road,d),1.45,'#80874f');
  line(road,14.45,'#9b9c9c'); line(street,8,'#67696b');
  for (let i=0;i<60;i++) {
    const x=-451+i*2.8,z=streetZ(x)+Math.sin(i*7)*5;
    line([[x,z],[x+.5,z+.55],[x+.36,z+.9],[x+1.25,z+1.2]],.08,'#606062');
    if (i%4===0) {
      const a=-420-i*.56,b=124-i*1.25;
      line([[a-1,b],[a+.4,b-.5]],.7+i%3*.28,'#55585b');
    }
  }
  c.lineCap='butt';
  for (const d of [-.19,.19]) line(shift(road,d),.15,'#f5f1df');
  line(street,.15,'#e1dfd5');
  line([[-350.7,96.2],[-344.5,111.7]],3.6,'#eeeadd',[.52,.53]);
  line([[-423,129],[-414,125.3]],3.3,'#eeeadd',[.5,.5]);
  const map = new THREE.CanvasTexture(canvas); map.flipY=false;
  map.anisotropy=4;
  const mat=original.clone();
  mat.customProgramCacheKey=()=>'west-roads';
  mat.onBeforeCompile=q=>{
    original.onBeforeCompile(q);
    q.uniforms.westPaint={value:map};
    q.fragmentShader='uniform sampler2D westPaint;\n'+q.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 wpUV=(vHP.xz+vec2(500.,72.))/224.;
      vec4 paint=texture2D(westPaint,wpUV);
      float blendEdge=1.-smoothstep(.46,.5,max(abs(wpUV.x-.5),abs(wpUV.y-.5)));
      vec3 grain=texture2D(uAsp,vHP.xz/5.).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,paint.rgb*paint.rgb*(.64+grain*1.25),paint.a*blendEdge);
      #include <roughnessmap_fragment>`);
  };
  return mat;
}

// Все повторяющиеся детали двора разделяют геометрию и материал.
function* courtyard(ctx,node,edges) {
  const { THREE:T,lean,mats,groundAt:g }=ctx;
  const boxes=[],leaves=[],round=[],lights=[];
  const metal='#374644', ivory='#deded4', red='#b43729';
  function put(list,x,y,z,w,h,d,color,a=0) {
    const m=new T.Matrix4().makeRotationY(-a);
    m.scale(new T.Vector3(w,h,d)); m.setPosition(x,y,z);
    list.push([m,color]);
  }
  const box=(...args)=>put(boxes,...args);
  function solid(x,z,a,len,width,h) {
    const dx=Math.cos(a),dz=Math.sin(a),y=g(x,z);
    for(let t=-width/2+.06;t<width/2;t+=.15)
      edges.push({x:x-dx*len/2-dz*t,z:z-dz*len/2+dx*t,dx,dz,L:len,low:y-1,top:y+h});
  }
  // Стрела поперёк въезда. Обход со стороны северо-западной обочины.
  const a=.81;
  for(let i=0;i<8;i++){
    const t=(i-3.5)*.45;
    box(-451.8+t*Math.cos(a),g(-451.8,41.1)+1.03,41.1+t*Math.sin(a),.45,.16,.12,i%2?ivory:red,a);
  }
  box(-450.56,g(-450.56,42.4)+.61,42.4,.45,1.35,.47,red,a);
  solid(-451.8,41.1,a,3.85,.25,2.6);
  for(const t of [-1.85,1.85]){
    const x=-380+t*.9,z=19.9-t*.435;
    box(x,g(x,z)+.28,z,1.6,.76,.67,'#989687',-.45);
    solid(x,z,-.45,1.6,.67,.67);
  }
  function* fence(path,h,gap=false) {
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i],l=Math.hypot(u-x,v-z),a=Math.atan2(v-z,u-x);
      const n=Math.ceil(l/2.25),w=l/n,dx=Math.cos(a),dz=Math.sin(a);
      for(let j=0;j<n;j++){
        const X=x+dx*w*j,Z=z+dz*w*j;
        box(X,g(X,Z)+h/2,Z,.085,h+.13,.085,metal,a);
        if(gap && (i===1?j===n-1:j===0)) continue;
        const cx=X+dx*w/2,cz=Z+dz*w/2;
        for(const y of [.19,h-.08]) box(cx,g(cx,cz)+y,cz,w,.06,.06,metal,a);
        if(!lean) for(let k=1;k<8;k++) {
          const bx=X+dx*k*w/8,bz=Z+dz*k*w/8;
          box(bx,g(bx,bz)+h/2,bz,.032,h,.032,metal,a);
        }
        solid(cx,cz,a,w,.12,h);
      }
      yield;
    }
  }
  yield* fence([[-372.1,52.6],[-373.9,47.5],[-374.3,41.3],[-372.8,35.9],[-369.9,31.8],[-366.4,29.8]],1.8);
  yield* fence([[-393.3,-18],[-368.7,25.7],[-366.4,29.8]],1.8,true);
  yield* fence([[-398,96],[-383,89],[-375,85]],.5);
  yield* fence([[-418,53],[-404,85]],.5);
  // Портал калитки между секциями.
  const gateY=g(-368.7,25.7);
  for (const t of [-1.18,1.18]) {
    const x=-368.7+t*.49,z=25.7+t*.87;
    box(x,g(x,z)+.99,z,.14,2.08,.14,metal);
  }
  box(-368.7,gateY+2.16,25.7,2.6,.12,.14,metal,1.06);
  // Лесенка, круглая песочница, плафоны.
  for(const x of [-383.9,-381.9]) box(x,g(x,62)+1.05,62,.095,2.35,.095,metal);
  for(let i=0;i<8;i++) box(-382.9,g(-382.9,62)+.39+i*.25,62,2,.06,.06,metal);
  solid(-382.9,62,0,2,.15,2.2);
  const sand=g(-390,67);
  put(round,-390,sand+.12,67,2.1,.54,2.1,'#675945');
  put(round,-390,sand+.4,67,1.89,.05,1.89,'#c3ab7f');
  for(const [x,z] of [[-392,31],[-405,37],[-398,74],[-377,68]]) {
    const y=g(x,z);
    box(x,y+1.75,z,.11,3.6,.11,metal);
    put(lights,x,y+3.65,z,.36,.42,.36,'#ffdb99');
    box(x,y+3.9,z,.48,.1,.48,metal);
  }
  yield;
  function tree(x,z,tall=false) {
    const y=g(x,z);
    box(x,y+3,z,.36,6.6,.36,'#554838');
    put(leaves,x,y+(tall?9:7),z,tall?1.65:3.05,tall?8:4,tall?1.65:3,'#596b38');
    if(!lean) put(leaves,x+.65,y+5.9,z,tall?1.5:2.6,3,2,'#455b34');
  }
  for(const q of [[-396,60],[-384,72],[-387,49],[-402,80],[-376,54],[-449,35,true],[-444,30,true]]) tree(...q);
  for(let j=0;j<27;j++) {
    const x=-463+j*1.65,z=20-j*.68;
    put(leaves,x,g(x,z)+.74,z,1.55,1.15+.36*Math.sin(j),1.45,j%3?'#475c30':'#61713f');
  }
  for(let x=-402;x<-285;x+=13){
    if(Math.abs(x+351)<12 || Math.abs(x+374)<6) continue;
    tree(x,ctx.streetZ(x)-8.4);
  }
  for(const [x,z] of [[-359,92],[-360,90]]) {
    box(x,g(x,z)+.53,z,1.42,1.08,.88,'#415548',1.16);
    box(x,g(x,z)+1.13,z,1.51,.13,.97,metal,1.16);
  }
  yield;
  for(const [i,x] of [-397,-385,-331,-312,-295].entries()) {
    const z=ctx.streetZ(x)+5.85,y=g(x,z),a=-.395;
    const part=(t,s,h,w,H,d,c)=>box(x+t*Math.cos(a)-s*Math.sin(a),y+h,z+t*Math.sin(a)+s*Math.cos(a),w,H,d,c,a);
    const color=['#763c31','#999b97','#394963','#d2c8ae','#455950'][i];
    part(0,0,.62,4.23,.73,1.81,color);
    part(-.15,0,1.23,2.48,.58,1.65,'#364551');
    part(-.15,0,1.55,2.42,.1,1.68,color);
    for(const side of [-1,1]){
      part(0,side*.83,1.23,.12,.58,.06,color);
      for(const t of [-1.35,1.35]) part(t,side*.89,.32,.61,.62,.18,'#232526');
      if(!lean) part(2.13,side*.61,.68,.06,.17,.42,ivory);
    }
    solid(x,z,a,4.25,1.85,1.64);
    yield;
  }
  for(const [list,geo,mat] of [[boxes,new T.BoxGeometry(),mats.ext],[leaves,new T.IcosahedronGeometry(1,lean?0:1),mats.ext],
    [round,new T.CylinderGeometry(1,1,1,16),mats.ext],[lights,new T.BoxGeometry(),mats.paneLit]]) {
    geo.setAttribute('color',new T.Float32BufferAttribute(new Array(geo.attributes.position.count*3).fill(1),3));
    const mesh=new T.InstancedMesh(geo,mat,list.length);
    list.forEach(([m,col],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(col));});
    mesh.receiveShadow=true; node.add(mesh);
    yield true;
  }
}
