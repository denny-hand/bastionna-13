import { garden, paintYard, island } from './kurganovska-dvor.js';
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
  wall(-512, -510, -82, 150);
  wall(-552, -510, 148, 150);
  wall(-552, -550, 148, 218);
  wall(-552, -415, 216, 218);
  wall(-417, -415, 165, 218);
  wall(-417, -123, 165, 167);
  wall(-125, -123, 35, 167);
  ctx.worldLimit = Math.max(ctx.worldLimit || 0, 560);

  // Ботсад подменяет groundAt и за границами сада. Здесь остаётся сетка двора.
  const night = { value: 0 };
  const old = ctx.groundAt, yard = landGrid.land;
  let fine, active = false, compiled = false;
  ctx.groundAt = ctx.groundY = (x, z) => {
    if (x >= -110) return old(x, z);
    return active && x >= -560 && z >= -165 && z <= 230 && (x < -200 || (z>=-102 && z<=180)) ? fine.height(x, z) : yard(x, z);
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
    const X = axis(GX, -560, -110), Z = axis(GZ, -165, 230), w = X.length;
    // Отметки в дм от (-200,40). GEDTM с поправкой по двум DEM,
    // ограниченной 30 см, чтобы кроны и крыши не поднимали землю.
    const grid = [-129,-115,-110,-92,-78,-82,-71,-67,-65,-70,-57,-39,-28,-14,5,19,33,57,65,-80,-85,-63,-48,-44,-46,-33,-24,-17,-25,-33,-33,-31,-27,-15,7,21,31,54,-60,-57,-27,-7,-10,-14,-2,5,16,17,-3,-35,-46,-50,-39,-19,-5,-3,22,-36,-30,-5,23,27,25,32,37,33,28,5,-21,-37,-49,-46,-23,-7,0,15,-17,-7,9,32,45,58,69,76,60,31,4,-3,-20,-42,-44,-22,-1,9,13,-20,-5,13,36,54,73,82,88,78,49,20,2,-13,-31,-35,-23,-1,10,12,-23,-7,10,31,53,72,83,87,80,52,30,11,-12,-20,-18,-9,-3,0,1,-15,2,17,31,51,73,85,90,84,54,35,20,3,-12,-7,2,0,-12,-15,5,18,32,38,51,78,96,108,105,72,46,25,13,6,2,9,6,-11,-11,23,34,49,50,59,86,113,129,116,82,48,29,19,13,9,10,9,2,1,23,35,55,65,80,104,127,131,113,80,44,27,19,12,7,6,10,11,12,36,57,74,82,99,120,131,125,110,82,49,26,10,7,10,10,18,21,24,59,83,93,101,117,128,128,118,114,88,55,28,11,15,22,25,28,27,28,88,115,121,133,135,129,118,102,96,84,61,37,31,34,35,34,34,29,24,125,158,153,157,144,128,102,79,73,72,64,49,44,46,44,36,32,28,23,139,160,151,140,124,106,81,55,49,55,57,50,44,41,29,20,15,19,26,128,146,138,120,99,82,66,40,33,43,51,41,33,21,5,-4,-8,2,15,116,136,132,121,93,70,54,37,32,43,44,27,18,6,-10,-17,-16,-11,-4,105,128,134,134,107,76,53,40,42,49,44,24,10,4,-10,-17,-14,-12,-11], clamp = t => Math.max(0,Math.min(1,t));
    const smooth = t => clamp(t)**2*(3-2*clamp(t));
    function sample(x,z) {
      if (x>=-200) return z>=-102 && z<=180 && x!==-110 && z!==-102 && z!==180 ? landY(x,z) : yard(x,z);
      const u=(x+560)/20,v=Math.max(0,Math.min(17.999,(z+140)/20));
      const i=Math.floor(u),j=Math.floor(v),k=i+j*19;
      const row = n => grid[n]+(grid[n+1]-grid[n])*(u-i);
      let y=-10.8+(row(k)+(row(k+19)-row(k))*(v-j))*.1;
      const d=Math.abs(z-streetZ(x));
      const road=-10.8+Math.min(14.4,Math.max(0,-x-268)*.066);
      y+=(road-y)*smooth((31-d)/18);
      const side=Math.abs(x+416+(134-z)*.447);
      if (z>5 && z<134) y+=(-1.04-(134-z)*.018-y)*smooth((25-side)/15)*smooth((134-z)/19)*smooth((z-5)/38);
      y+=(3.42-y)*smooth((-x-429)/47)*smooth((z-142)/28);
      const flat=-3.65+(-385-x)*.017;
      const yardBlend=smooth((z+94)/30)*smooth((-x-354)/30)*smooth((70-z)/30)*smooth((x+511)/28);
      y+=(flat-y)*yardBlend+island(x,z);
      // Поперечные уклоны подходов к лестницам OSM.
      const ramp=(a,b,r,h)=>h*Math.max(0,1-Math.hypot(x-a,z-b)/r);
      y+=ramp(-418,154,15,3.5)+ramp(-274,67,13,.75)+ramp(-217,33,11,.62);
      const mix=smooth(Math.min((-200-x)/43,(z+165)/30,(230-z)/25));
      return yard(x,z)*(1-mix)+y*mix+ramp(-217,33,9,.28);
    }
    const count = w * Z.length, pos = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    const ix = new Uint16Array((w - 1) * (Z.length - 1) * 6);
    let n = 0;
    for (let j = 0; j < Z.length; j++) {
      for (let i = 0; i < w; i++) {
        const x = X[i], z = Z[j], a = j * w + i;
        pos.set([x, sample(x, z), z], a * 3); uv.set([x, z], a * 2);
        if (i && j && (x<=-200 || (z>-102 && z<=180))) { ix.set([a - w - 1, a - 1, a, a - w - 1, a, a - w], n); n += 6; }
      }
      yield;
    }
    // Ограничиваем градиент только в ячейках проездов. На стыке оставляем старые узлы.
    const roadCells=new Set(), heights=[];
    for (const path of [[[-531,185],[-510,183],[-490,180],[-482,168],[-478,streetZ(-478)]],[[-521,169],[-508,185],[-480,200],[-449,215]],street,lane,driveIn,westWay,east,approach,bypass,
      Array.from({length:301},(_,i)=>[-200-i,streetZ(-200-i)])]) {
      for (let i=1;i<path.length;i++) {
        if(i%40===0) yield;
        const [x,z]=path[i-1],[a,b]=path[i],N=Math.ceil(Math.hypot(a-x,b-z)*12);
        for(let j=0;j<=N;j++){
          const X0=x+(a-x)*j/N,Z0=z+(b-z)*j/N;
          roadCells.add(seekIndex(X,X0)+w*seekIndex(Z,Z0));
        }
      }
      yield;
    }
    for(const k of roadCells){
      if(heights.length%288===0) yield;
      for(const [a,b] of [[k,k+1],[k+w,k+w+1],[k,k+w],[k+1,k+w+1]]) {
        const x=X[a%w],z=Z[Math.floor(a/w)],horizontal=b===a+1;
        const streetBand=Math.abs(z-streetZ(x))<17 && x>-500;
        const limit=streetBand?(horizontal ? .068 : .027):.051;
        heights.push([a*3+1,b*3+1,limit*(horizontal?X[b%w]-x:Z[Math.floor(b/w)]-z)]);
      }
    }
    for(let pass=0;pass<36;pass++){
      for(const [a,b,lim] of heights) {
        const d=pos[b]-pos[a];
        if(Math.abs(d)>lim){
          const v=(d-Math.sign(d)*lim)*.5;
          if(pos[a-1]<-200) pos[a]+=v;
          if(pos[b-1]<-200) pos[b]-=v;
        }
      }
      yield;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(ix.subarray(0,n), 1));
    yield;
    g.computeVertexNormals();
    yield true;
    const surface = yield* paving(ctx,base.material,street,night);
    const mesh = new THREE.Mesh(g, surface);
    mesh.name = 'kurganovska:land'; mesh.receiveShadow = true;
    // Сменный индекс исключает исходные треугольники только на время прогулки.
    const coarse = base.userData.cut?.[0] || base.geometry.index;
    const p = base.geometry.attributes.position, keep = [];
    for (let i = 0; i < coarse.count; i += 3) {
      const a = coarse.array[i], b = coarse.array[i + 1], c = coarse.array[i + 2];
      const x = p.getX(a) + p.getX(b) + p.getX(c), z = p.getZ(a) + p.getZ(b) + p.getZ(c);
      if (x > -330 || z < -495 || z > 690 || (x > -600 && (z < -306 || z > 540))) keep.push(a, b, c);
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
  buildings(ctx, () => active, night);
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

function buildings(ctx, visible, night) {
  const { THREE, Batch, scene, mats, lean, district: { homes, ranges } } = ctx;
  const ids = [52, 130, 23, 129, 54, 173, 18, 25, 91, 24, 89, homes.length - 1, 9, 16, 43, 46, 47, 48, 49, 51, 56, 96, 131, 156, 195];
  const root = new THREE.Group(), swaps = [], edges = [];
  root.name = 'kurganovska:houses';
  const step = 2.8;
  const colors = { 52: '#c8bda6', 130: '#e2bd87', 129: '#efede6', 23: '#a89672',
    54: '#d3ac81', 173: '#c79c78', 18: '#d1c8b8', 25: '#e5d2a8', 91: '#d2b58f', 24: '#c99b76' };
  const bars = [], stages = [], shopGlass = new Batch(), blinds = new Batch(), windows = new Batch(), closed = new Batch();
  let gymLit = false;
  // UV.x кодирует поверхность. Все меши неподвижны, position в метрах мира.
  const facade = mats.pane.clone();
  facade.onBeforeCompile = shader => {
    shader.uniforms.westNight = night;
    shader.vertexShader = 'varying vec3 west;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      west = vec3(dot(position.xz, vec2(normal.z,-normal.x)), position.y, uv.x);
    `);
    shader.fragmentShader = 'varying vec3 west; uniform float westNight;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        if (west.z < 1.5 || west.z>3.5) roughnessFactor = .82;
      `).replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 cell = west.xy / (west.z>3.5?vec2(.105):vec2(.26,.078));
        vec2 footprint = max(fwidth(cell),vec2(.001));
        if (west.z>3.5 || (west.z > .5 && west.z < 1.5)) {
          if(west.z<3.5) cell.x += .5*mod(floor(cell.y),2.);
          vec2 joint = abs(fract(cell+.5)-.5);
          vec2 fill = smoothstep(vec2(.018,.055)-footprint*.5,vec2(.018,.055)+footprint*.5,joint);
          float tone = fract(sin(dot(floor(cell),vec2(12.7,81.3)))*4358.3);
          float span = max(footprint.x,footprint.y);
          float fade = west.z>3.5 ? 1.-smoothstep(.09,.45,span) : 1.-smoothstep(.35,1.15,span);
          diffuseColor.rgb *= 1.+fade*(mix(west.z>3.5?.53:.57,west.z>3.5?.98+.04*tone:.75+.43*tone,fill.x*fill.y)-1.);
        }
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (west.z > 1.5 && west.z<3.5) totalEmissiveRadiance += westNight *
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
      if (group.some(part => part.middle)) {
        const glazing=mats.glass.clone();
        glazing.opacity=.39;
        glazing.color.set('#748c9e');
        glazing.side=THREE.DoubleSide;
        node.add(windows.mesh(glazing,false,false));
        ctx.entryCover=closed.mesh(mats.ext,false,true);
        node.add(ctx.entryCover);
        ctx.flatCover=blinds.mesh(mats.ext,false,true);
        node.add(ctx.flatCover);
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
    const levels = ranges[id].levels, pitch = gym ? 7 : school ? 3.65 : artist ? step : 2.95;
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
    const floor = artist ? -2.05 : Math.min(...ground) + .72;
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
      const shop = !cut && cafe && dx > .8 && Math.abs((x+373.6)*dz-(z-102)*dx)<1 && x < -373.6 && u > -373.6;
      const center=shop?(-373.6-x)*dx+(100.6-z)*dz:L/2;
      const shopY=ctx.groundAt(x+dx*center,z+dz*center)+.05;
      if (shop) {
        panel(0,center-2.85,low,top,0,color,wall,1);
        panel(center+2.85,L,low,top,0,color,wall,1);
        panel(center-2.85,center+2.85,shopY+2.65,top,0,color,wall,1);
      } else if(middle && L<15 && dz<0){
        // Восточный торец. Отсчёт по ребру идёт к подъезду.
        const a=L-3,b=L-1.2,y7=floor+6*step;
        panel(0,a,low,top,0,color,wall,4);
        panel(b,L,low,top,0,color,wall,4);
        panel(a,b,low,y7+.78,0,color,wall,4);
        panel(a,b,y7+2.24,top,0,color,wall,4);
        for(let f=0;f<9;f++){
          const y=floor+step*f;
          panel(a,b,y+.78,y+2.24,.025,'#596774',f===6?windows:glass);
          if(f===6)panel(a,b,y+.78,y+2.24,-.03,'#596774',blinds);
          for(const t of [a,a+.65,b-.07])panel(t,t+.07,y+.78,y+2.24,.04,'#eeeae1');
          for(const h of [.78,2.17])panel(a,b,y+h,y+h+.07,.04,'#eeeae1');
        }
      } else if (!artist || L<15) panel(0,L,low,top,0,cut ? '#747b80' : color,wall,cut ? 0 : artist ? 4 : 1);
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

      const entry = shop || (school && dx > .95 && z > 45 && x < -275 && u >= -275) || (!artist && !school && !cafe && L > 29 && dx > .6);
      if (door) {
        const len=center-1.04;
        // На седьмом этаже передний балкон пересекает линию фасада.
        edges.push({x,z,dx,dz,L:len,low,top:floor+6*step},
          {x,z,dx,dz,L:len,low:floor+7*step,top},{x:u-dx*len,z:v-dz*len,dx,dz,L:len,low,top});
      } else edges.push({ x, z, dx, dz, L, low, top });
      // Лицевой фасад с утопленными лоджиями, со двора — лестничная лента.
      if (artist && L>15) {
        const front=dx>0, bay=L/8, white='#edece5';
        if(door){
          panel(center-1,center+1,floor-1.4,floor+2.35,0,'#424743',closed);
          panel(0,center-1,low,floor,0,'#89877e');
          panel(center+1,L,low,floor,0,'#89877e');
        } else panel(0,L,low,floor,0,'#89877e');
        for(let f=0;f<9;f++){
          const y=floor+f*step, color=f?colors[52]:'#d8d2c3';
          const recess=front && f ? 2*bay : 0;
          if(door){
            const r=f?1.6:1;
            if(f===6){
              panel(0,center-9.65,y,y+step,0,color,wall,4);
              panel(center-5.6,center-r,y,y+step,0,color,wall,4);
            } else panel(0,center-r,y,y+step,0,color,wall,4);
            panel(center+r,L,y,y+step,0,color,wall,4);
            if(f)panel(center-r,center+r,y,y+1,0,color,wall,4);
            if(!f)panel(center-r,center+r,y+2.36,y+2.64,.01,white,windows);
            panel(center-r,center+r,y+(f?1.98:2.64),y+step,0,color,wall,4);
          } else panel(recess,L-recess,y,y+step,0,color,wall,4);
          for(let j=0;j<8;j++){
            const flat=middle && f===6 && (door?j===1:j===7);
            const s=door && f===6 && j===2 ? center-4.48 : (j+.5)*bay;
            if(door && f===6 && j===0)continue;
            if(!f && (j===3||j===4)) continue;
            if(f && !front && (j===3||j===4)){
              if(door && j===3) {
                panel(center-1.6,center+1.6,y+1,y+1.98,.025,white,windows);
                for(const h of [1,1.91])panel(center-1.65,center+1.65,y+h,y+h+.08,.045,white);
                for(let k=-2;k<=2;k++)panel(center+k*.8-.04,center+k*.8+.04,y+1,y+1.98,.05,white);
              } else if(j===3) {
                panel(s-1,s+bay+1,y+1,y+1.98,.04,white);
                panel(s-.9,s+bay+.9,y+1.08,y+1.89,.06,'#54616a',glass);
                for(let k=0;k<5;k++) panel(s+k,s+k+.065,y+1,y+1.98,.08,white);
              }
              continue;
            }
            const lit=(f*13+j*7+i)%11<4?wall:glass;
            const side=j<4?j:7-j;
            const niche=f && front && side<2;
            const balcony=f && (front ? side===2 : side===1);
            if(niche||balcony){
              if(niche && side===1) continue;
              const mid=niche ? (j?L-bay:bay) : s;
              const r=niche?bay:front?1.24:bay*.94;
              const a=flat&&door?center-9.65:mid-r,b=flat&&door?center-5.6:mid+r,d=niche?.04:1.2;
              const variant=(j*5+f*7+i+Math.round(L))%6;
              const frame=['#797c79','#dddcd2','#795b43','#514841','#eeeae1','#aaa69b'][variant];
              if(niche){
                if(!flat)panel(a,b,y,y+step,-1.2,'#60584d');
                for(const t of [a,b]){
                  const k=t===a?1:-1;
                  wall.quad(at(t,y,k>0?0:-1.2),at(t,y,k>0?-1.2:0),at(t,y+step,k>0?-1.2:0),at(t,y+step,k>0?0:-1.2),[dx*k,0,dz*k],color);
                  wall.t.fill(0,wall.t.length-8);
                }
                wall.quad(at(a,y,0),at(b,y,0),at(b,y,-1.2),at(a,y,-1.2),[0,1,0],'#888579');
                wall.t.fill(0,wall.t.length-8);
              } else ledge(a,b,flat?y-.15:y,d,.15,'#a7a49a');
              panel(a,b,y,y+1,d+.01,['#898b84','#aaa79e','#807e77'][variant%3]);
              panel(a,b,y+1,y+1.08,d+.02,'#4c4540');
              const panes=flat?5:4+variant%3;
              if(flat){
                panel(a,b,y+1.08,y+2.63,d-.01,white,windows);
                panel(a,b,y+1.08,y+2.63,d-.06,'#525e69',blinds);
              } else panel(a+.06,b-.06,y+1.08,y+2.63,d-.01,['#596773','#84939d','#444b50'][variant%3],lit,2);
              for(let k=0;k<=panes;k++) {
                const t=a+(b-a-.06)*k/panes;
                panel(t,t+.06,y+1,y+2.66,d+.015,frame);
              }
              if(variant%2)panel(a,b,y+2.22,y+2.28,d+.02,frame);
              panel(a,b,y+2.62,y+step,d,'#756f66');
            } else {
              const w=front && side===3?.42:.85;
              panel(s-w,s+w,y+.67,y+2.29,.05,white);
              panel(s-w+.09,s+w-.09,y+.76,y+2.2,.07,'#505963',lit,2);
              if(!f || !lean) for(let k=-(!f?3:0);k<=(!f?3:0);k++) {
                const t=s+k*w/4;
                panel(t,t+.04,y+.69,y+2.25,.09,f?white:'#494747');
              }
            }
          }
          yield;
        }
        panel(0,L,top-.32,top,0,color,wall,4);
        for(const [a,b] of door?[[0,center-1.65],[center+1.65,L]]:[[0,L]])
          ledge(a,b,floor+2.54,.089,.08,'#b89c53');
        if(!front){
          const [a,,b]=at(center,top,-4),start=wall.t.length;
          wall.box(a-2,top,b-1.6,a+2,top+1.7,b+1.6,'#aba594');
          for(let k=start;k<wall.t.length;k+=2)wall.t[k]=0;
        }
        if(door){
          ctx.artistsEntry={position:at(center,floor,0),normal,floor,step};
          // Плафон под козырьком, тот же тёплый материал, что у окон.
          const [a,h,b]=at(center,floor+2.65,.82),start=wall.t.length;
          wall.box(a-.17,h-.12,b-.17,a+.17,h,b+.17,'#fff2d4');
          for(let k=start;k<wall.t.length;k+=2)wall.t[k]=2;
        }
        const h=door?floor:height(center);
        if(!door){
        panel(center-1,center+1,h-.2,h+2.35,.08,'#443f3b');
        panel(center,center+.07,h,h+2.35,.1,'#908781');
        }
        ledge(center-1.6,center+1.6,h+(door?2.65:2.35),1.6,.18,'#777971');
        continue;
      }
      if(artist){
        if(!(middle && dz<0)){
          const s=dz>0?2:L-2;
          for(let j=0;j<9;j++){
            const y=floor+j*step+.83;
            panel(s-.61,s+.61,y,y+1.32,.03,'#ebe7da');
            panel(s-.54,s+.54,y+.07,y+1.25,.05,'#667681',glass);
            panel(s-.05,s+.02,y,y+1.32,.065,'#dddcd2');
          }
        }
        continue;
      }
      function canopy(mid,h,r,col){
        const reach=gym?3.5:1.45;
        for(let k=0;k<12;k++){
          const pt=(i,d)=>at(mid-r*Math.cos(i*Math.PI/12),h+.75*Math.sin(i*Math.PI/12),d);
          wall.quad(pt(k,reach),pt(k+1,reach),pt(k+1,0),pt(k,0),[0,1,0],col);
          wall.quad(at(mid,h,reach),pt(k+1,reach),pt(k,reach),at(mid,h,reach),normal,col);
          wall.t.fill(0,wall.t.length-16);
        }
      }
      const gymDoor=gym && dx>.8 && x< -343 && u>=-343 && z>65;
      if(gymDoor){
        const mid=(-343-x)/dx,h=height(mid);
        ledge(mid-3.5,mid+3.5,h-.55,1.36,5.98,'#c3c3bb');
        for(const t of [-2.85,-2.19,2.19,2.85]) ledge(mid+t-.14,mid+t+.14,h,1.93,3.5,'#dad9d3');
        for(let k=-2;k<2;k++) panel(mid+k+.07,mid+k+.93,h+.81,h+3.33,1.39,'#495d69',glass);
        for(const t of [-5.7,0,5.7]) canopy(mid+t,h+3.48,2.72,'#487da8');
        for(let k=0;k<5;k++) ledge(mid-2,mid+2,h+k*.15,4.36-k*.45,.15,'#aaa9a2');
        wall.quad(at(mid-3.4,h,6),at(mid-2,h,6),at(mid-2,h+.75,1.86),at(mid-3.4,h+.75,1.86),[0,1,0],'#999895');
        wall.t.fill(0,wall.t.length-8);
        ledge(mid+2.4,mid+2.49,h,.17,7.4,'#696d72');
      }
      panel(0, L, top-.34, top+.12, .035, '#777372');
      if (school || cafe) ledge(0, L, top-.48, .33, .15, cafe ? '#49372e' : '#eee5d4');
      const n = Math.max(1, Math.round(L / (school ? 3.75 : gym ? 4 : 3.3)));
      for (let j = 0; j < n; j++) {
        const a = j*L/n, b = (j+1)*L/n, s = (a+b)/2;
        const grade = Math.max(height(a),height(b),height(s));
        const storefront=shop && b>center-2.85 && a<center+2.85;
        const basement=cafe && dx>.8 && z>94;
        const base=grade+(basement?1.93:.72);
        if(basement && !storefront){
          panel(a,b,grade+.96,base,.032,'#cf6a3a');
          if(!shop || Math.abs(s-center)>3.4){
            panel(s-1.1,s+1.1,grade+.1,grade+.87,.065,'#4e5051',glass);
            ledge(s-1.2,s+1.2,grade+.9,.4,.1,'#534539');
          }
        }
        const rows = school ? levels : Math.min(levels, Math.max(1,Math.round((top-.32-base)/pitch)));
        const rise = (top-.32-base)/rows;
        if(!storefront)wall.quad(at(a,low,.018),at(b,low,.018),at(b,height(b)+.72,.018),at(a,height(a)+.72,.018),normal,'#827970');
        if(!storefront)for (let k=wall.t.length-8;k<wall.t.length;k+=2) wall.t[k]=0;
        if(cafe && !end && !storefront) {
          for(let f=1;f<rows;f++) panel(a,b,base+rise*f-.1,base+rise*f+.04,.027,'#635343');
          if(!lean && j===0) ledge(a+.1,a+.21,grade,.18,top-grade-.4,'#6b3026');
          if(!lean && j%4===2) ledge(s-.42,s+.42,base+rise+.09,.39,.47,'#dbd8cb');
          const dist=Math.hypot(x+dx*s+442.8,z+dz*s-40.1);
          if(dist<16) panel(a,b,grade,base+rise-.12,.03,'#cfc890');
          if(dist<7) panel(a,b,base+rise+.05,base+rise*2-.12,.032,'#a8562f');
        }
        if(end){
          for(let f=1;f<rows;f++)ledge(a,b,base+rise*f-.14,.09,.14,'#89705b');
          if(!j || j===n-1)ledge(s-.08,s+.08,grade,.16,top-grade-.5,'#694a39');
        }
        if (gymDoor || end || b-a < 2.25) continue;
        const bay = entry && Math.abs(s-center) < (shop ? 5.5 : 2.1);
        const w = Math.min((b-a)*.41, school || gym ? 1.42 : .87);
        for (let f = 0; f < rows; f++) {
          const y = base + f*rise, sill = y + (gym ? 2 : .78), head = gym ? Math.min(y+4.55,top-.55) : y + rise - .49;
          if ((!f && bay && (!shop || Math.abs(s-center)<3.4)) || sill < grade+.18 || head > top-.32) continue;
          const frame = !cafe && (j+f+i)%7 === 0 ? '#62594e' : '#efece1';
          panel(s-w-.1,s+w+.1,sill-.1,head+.1,.05,frame);
          const hash = Math.sin(x*17.13+z*41.71+j*87.23+f*29.87)*43571;
          const chance = hash-Math.floor(hash);
          const lit = gym ? !gymLit && dx > .8 : chance < (school ? .012 : .33);
          if (gym && lit) gymLit = true;
          const pane = lit ? wall : glass, tone = chance > .295 && !gym ? 3 : 2;
          panel(s-w,s+w,sill,head,.086,'#526573',pane,tone);
          if (!lean || cafe) panel(s-.04,s+.04,sill,head,.11,frame);
          if (school || gym) panel(s-w,s+w,head-.39,head-.32,.116,frame);
          if ((!lean || (cafe && f%2) || (!cafe && f%4===1 && j%8===1)) && f && !school && !gym && id !== 18 && levels >= 4 && L > (cafe?8:18) && j%4===1) {
            const r = Math.min(1.29,(b-a)*.45);
            ledge(s-r,s+r,y,.92,.16,'#b2a99a');
            if(cafe && (f+j)%2 && !lean) {
              for(let k=-5;k<=5;k++) panel(s+k*.23-.02,s+k*.23+.02,y+.15,y+1,.91,'#342f2d');
            } else panel(s-r,s+r,y+.15,y+.99,.91,cafe?(f%2?'#f0eee6':'#cabba6'):'#d8d0bb');
            if (!lean) {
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
        if (shop) {
          const white='#f6f1df', left=center-2.85,right=center+2.85;
          const jamb=center+1.25;
          panel(left,right,y-.28,y+2.69,-1.32,'#995e43',wall,1);
          panel(left+.1,jamb,y,y+2.6,-1.28,'#e7deca',wall,2);
          panel(jamb,right,y,y+2.6,-1.28,'#774934');
          for(const t of [left,right]){
            const d=t===left?0:-1.33;
            wall.quad(at(t,y,d),at(t,y,-1.33-d),at(t,y+2.65,-1.33-d),at(t,y+2.65,d),[dx,0,dz],'#c4ac93');
          }
          for(const h of [y,y+2.65]){
            const d=h===y?0:-1.33;
            wall.quad(at(left,h,d),at(right,h,d),at(right,h,-1.33-d),at(left,h,-1.33-d),[0,h===y?1:-1,0],'#857869');
          }
          wall.t.fill(0,wall.t.length-32);
          const stem=center-1.58;
          panel(stem,stem+.024,y+.84,y+1.82,-1.22,'#40553c');
          for(let i=0;i<7;i++){
            const side=i%2?1:-1,h=y+1+i*.10,q=stem+.26*side;
            const pts=[at(stem,h,-1.2),at(q,h+.06,-1.2),at(q+.07*side,h+.19,-1.2),at(stem,h+.08,-1.2)];
            wall.quad(...(side>0?pts:pts.reverse()),normal,'#577346');
            wall.t.fill(0,wall.t.length-8);
          }
          panel(left+.08,jamb,y+.08,y+.86,-.42,'#614134');
          panel(left+.06,jamb,y+.86,y+.96,-.36,'#ae8456');
          for(let j=0;j<10;j++){
            const t=left+.23+j*.39,h=y+2.37-.23*Math.sin(j*Math.PI/9);
            panel(t-.045,t+.045,h,h+.09,-.58,'#ffe7af',wall,2);
            panel(t-.009,t+.009,h+.09,y+2.64,-.59,'#493c33');
          }
          for(const t of [left,jamb,right])panel(t-.06,t+.06,y,y+2.66,.036,white);
          for(const h of [0,2.55])panel(left,right,y+h,y+h+.11,.042,white);
          panel(left,jamb,y+.1,y+2.55,.02,white,shopGlass);
          panel(jamb,right,y+.1,y+2.55,.02,white,shopGlass);
          panel(jamb,right,y,y+.39,.045,white);
          panel(right-.26,right-.20,y+.85,y+1.25,.07,'#3c3a32');
          canopy(center+2.05,y+2.6,1.13,'#392d29');
          panel(left,center+.66,y+2.72,y+3.17,.05,'#23332f');
          sign((a,b,h,H,d,c)=>panel(center-1.1+(a-center)*.57,center-1.1+(b-center)*.57,y+2.78+(h-y-2.76)*.57,y+2.78+(H-y-2.76)*.57,.07,c),center,y+2.76);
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
  let built = false, shown = 0, dirty = false, loading = false;
  const threshold=[];
  ctx.updaters.push(()=>{
    const p=ctx.fixedCam?ctx.camera.position:ctx.player;
    if(!ready || !p)return;
    if (threshold.length && ctx.artistsMotion) {
      for(const c of threshold) {
        const i=ctx.colliders.indexOf(c);
        if(i>=0)ctx.colliders.splice(i,1);
      }
      threshold.length=0;
    }
    if(!loading && Math.hypot(p.x+435.2,p.z+23.45)<38){
      const {position:[x,y,z],normal:[nx,,nz]}=ctx.artistsEntry;
      for(let t=-1;t<=1;t+=.25){
        const a=x+t*nz,b=z-t*nx;
        threshold.push({x0:a-.14,x1:a+.14,z0:b-.14,z1:b+.14,y0:y-2,y1:y+3});
      }
      ctx.colliders.push(...threshold);
      loading=true;
      import('./kurganovska-dom.js').then(module=>module.default(ctx)).catch(e=>console.warn('[entrance]',e));
    }
  });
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
function* paving(ctx, original, street, night) {
  const { THREE, streetZ } = ctx, canvas = document.createElement('canvas');
  const size = ctx.lean ? 1024 : 2048, k = size/300;
  canvas.width = canvas.height = size;
  yield true;
  const c = canvas.getContext('2d');
  c.setTransform(k,0,0,k,560*k,72*k);
  c.lineCap = c.lineJoin = 'round';
  function line(points,w,color,dash=[]) {
    c.beginPath(); c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.strokeStyle=color; c.lineWidth=w; c.setLineDash(dash); c.stroke();
  }
  paintYard(c,line);
  const road = Array.from({length:55},(_,i)=>[-490+i*4,streetZ(-490+i*4)]);
  road.splice(0,3,[-531,185],[-510,183],[-490,180],[-482,168]);
  line([[-557,148],[-508,185],[-480,200],[-435,227]],31,'#505052');
  line([[-558,187],[-490,180]],23,'#505052');
  line([[-360,94],[-329,81]],12,'#626264');
  line([[-381,108],[-367,102]],6.8,'#aaa69b');
  const shift = (p,d) => p.map(([x,z])=>[x,z+d]);
  line([[-466,18],[-438,7],[-416,-13],[-394,-34]],7,'#5c5b5a');
  line([[-460,41],[-468,22],[-462,16]],5.6,'#5c5b5a');
  for (const p of [driveIn,east,westWay,approach]) {
    line(p,4.28,'#b5aea1',[2.4,.18,1.1,.37]);
    line(p,3.88,'#5c5b5a');
  }
  c.fillStyle='#928562'; c.beginPath(); c.ellipse(-386,62,10,8,-.42,0,7); c.fill();
  for (const p of [...walks,bypass,[[-365.2,74.5],walks[0][0]], [[-374,100],driveIn[0]]]) line(p,1.6,'#b6a685');
  yield;
  for (const d of [-8.5,8.5]) line(shift(road,d),1.45,'#80874f');
  line(road,14.45,'#555457'); line(street,8,'#5c5b5a');
  for (let i=0;i<60;i++) {
    const x=-451+i*2.8,z=streetZ(x)+Math.sin(i*7)*5;
    if(i%3===0) line([[x,z],[x+1.3,z-.54]],1.4,i%2?'#4c4c4e':'#605d5b');
    line([[x,z],[x+.5,z+.55],[x+.36,z+.9],[x+1.25,z+1.2]],.08,'#606062');
    if (i%4===0) {
      const a=-420-i*.56,b=124-i*1.25;
      line([[a-1,b],[a+.4,b-.5]],.7+i%3*.28,'#55585b');
    }
  }
  c.lineCap='butt';
  for (const d of [-.19,.19]) line(shift(road,d),.15,'#f5f1df');
  for(const d of [-3.7,3.7]) line(shift(road,d),.14,'#d5d3ca',[3,5]);
  for(const d of [-6,0,6])line([[-536,165+d],[-485,197+d],[-451,216+d]],.16,'#dbd9ce',[3,4]);
  line([[-512,174],[-522,193]],3.8,'#e2ded4',[.55,.55]);
  line([[-482,180],[-467,155]],3.8,'#e2ded4',[.55,.55]);
  line([[-467,191],[-482,214]],3.8,'#e2ded4',[.55,.55]);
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
    q.uniforms.westNight=night;
    q.fragmentShader='uniform float westNight; uniform sampler2D westPaint;\n'+q.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 wpUV=(vHP.xz+vec2(560.,72.))/300.;
      vec4 paint=texture2D(westPaint,wpUV);
      float blendEdge=1.-smoothstep(.46,.5,max(abs(wpUV.x-.5),abs(wpUV.y-.5)));
      vec3 grain=texture2D(uAsp,vHP.xz/5.).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,paint.rgb*paint.rgb*(.64+grain*1.25),paint.a*blendEdge);
      #include <roughnessmap_fragment>`).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      // Центр на асфальте в 2.4 м от двери вдоль нормали фасада.
      vec2 porch=vHP.xz-vec2(-436.112,-25.670);
      float r2=dot(porch,porch);
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.64,.29)*westNight*
        (1.-smoothstep(1.,15.,r2))/(1.+.42*r2);`);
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
    const t=(i-3.5)*.4375;
    box(-451.8+t*Math.cos(a),g(-451.8,41.1)+1.03,41.1+t*Math.sin(a),.438,.16,.12,i%2?ivory:red,a);
  }
  box(-450.56,g(-450.56,42.4)+.51,42.4,.45,1.08,.47,red,a);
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
  // Наклонный брус между двумя точками, включая провода и ветви.
  function beam(x,y,z,u,v,w,d,c){
    const X=u-x,Y=v-y,Z=w-z,r=Math.hypot(X,Z)||1,h=Math.hypot(X,Y,Z);
    if(!X && !Z) return box(x,(y+v)/2,z,d,h,d,c);
    const m=new T.Matrix4();
    m.set(Z*d/r,X,-X*Y*d/r/h,(u+x)/2,0,Y,r*d/h,(v+y)/2,-X*d/r,Z,-Z*Y*d/r/h,(w+z)/2,0,0,0,1);
    boxes.push([m,c]);
  }
  const source=ctx.scene.getObjectByName('house:trees-far');
  const planted=[];
  function tree(x,z,tall=false) {
    if(planted.some(p=>Math.hypot(x-p[0],z-p[1])<4)) return;
    planted.push([x,z]);
    const y=g(x,z),a=x*1.7+z,b=.46*Math.sin(a),h=6+Math.cos(z);
    beam(x,y-.25,z,x+b*.15,y+.88,z+.05,.41,planted.length%3?'#d3d1bf':'#443c30');
    beam(x+b*.15,y+.84,z+.05,x+b,y+3.6,z+.17,.35,'#443c30');
    beam(x+b,y+3.5,z+.17,x-b,y+h,z,.24,'#39332d');
    put(leaves,x-b,y+h+1,z,tall?1.85:4.1,tall?8.5:4.8,tall?1.85:4.1,'#627540',a);
    if(!lean) for(let j=0;j<4;j++){
      const t=a+j*1.57,r=tall?.86:2.6,u=x+r*Math.cos(t),v=z+r*Math.sin(t);
      beam(x+b,y+3.5,z+.17,u,y+h+j*.5,v,.145,'#453c31');
      put(leaves,u,y+h+j*.5,v,r*1.14,tall?4.8:2.95,r*1.17,j%2?'#495e32':'#76804c',t);
    }
  }
  for(const [i,q] of [[-449.0,179.6],[-439.5,184.8],[-452.8,191.0],[-451,32.0,true],[-445,29.6,true],[-466,146.5],[-455,142.0],[-444,137.4],[-433,132.9],[-411,123.8],[-400,119.2],[-389,114.6],[-367,105.5],[-392.5,55.5],[-378.2,75.3],[-467.6,188.6],[-442.2,171.2],[-421.1,200.7],[-425.1,206.3],[-441.9,201.8],[-434.8,207.4],[-436.6,194.7],[-316.1,197.8],[-331.2,159.0],[-347.8,176.7],[-344.4,164.5],[-214.3,30.3],[-207.4,148.2],[-242.7,73.8],[-320.3,147.7],[-347.4,117.4],[-433.2,184.4],[-430.7,176.0],[-479.5,184.5],[-402.3,147.2],[-456,59.6],[-451,70.7],[-446,81.8],[-441,92.9],[-436,104.0],[-431,115.1]].entries()){
    if(!lean || i<16 || i%3===0) tree(...q);
    if(i%5===0) yield;
  }
  for(let x=-342;x<-216;x+=13){
    const z=ctx.streetZ(x)-8.6;
    if(ctx.district.ways.some(q=>q.w<13 && q.p.some(([a,b],i)=>{
      if(!i)return false;
      const [u,v]=q.p[i-1],dx=a-u,dz=b-v;
      const t=Math.min(1,Math.max(0,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
      return Math.hypot(x-u-t*dx,z-v-t*dz)<q.w/2+.75;
    }))) continue;
    if(ctx.district.homes.some(p=>p.reduce((inside,[a,b],i)=>{
      const [u,v]=p[(i+1)%p.length];
      return (b>z)!==(v>z) && x<a+(u-a)*(z-b)/(v-b)?!inside:inside;
    },false)))continue;
    tree(x,z);
    yield;
  }
  for(let j=0;j<19;j++){
    const x=-452+j*1.62,z=28-j*.68;
    put(leaves,x,g(x,z)+.8,z,1.7,1.32+.36*Math.sin(j),1.48,j%3?'#475c30':'#61713f',j);
  }
  yield* garden({g,box,beam,solid,put,leaves,lean});
  const foliage=new T.InstancedMesh(source.geometry,source.material,leaves.length);
  leaves.forEach(([m,c],i)=>{foliage.setMatrixAt(i,m);foliage.setColorAt(i,new T.Color(c));});
  node.add(foliage);
  yield true;
  const lamps=[[-463.0,200.9],[-480.2,190.4],[-484.8,173.4],[-490.9,156.9],[-504.8,163.2],[-524.0,168.8],[-545.8,174.3],[-526.7,204.7],[-502.3,208.0],[-436.5,217.0],[-549.3,212.0],[-558.3,214.1],[-369.8,-136.1],[-430.5,-96.7],[-552.9,6.7],[-519.2,10.3],[-439.2,-49.7],[-449.1,-37.2],[-469.0,-12.6],[-488.3,-7.2],[-463.7,22.3],[-491.1,20.2],[-556.5,80.7],[-557.3,112.3],[-459.4,143.7],[-430.8,131.8],[-218.0,-130.5],[-194.5,-117.5],[-173.2,-92.9],[-194.0,-90.4],[-208.7,-72.4],[-231.7,-92.9],[-206.6,-101.3],[-215.2,-112.3],[-228.3,-122.8],[-239.6,-130.6],[-257.0,-132.6],[-272.1,-137.2],[-305.0,-141.7],[-280.1,-99.2],[-343.1,-122.9],[-320.4,-106.2],[-296.8,-84.6],[-270.0,-58.2],[-276.4,-45.1],[-356.5,22.5],[-336.8,10.3],[-335.4,-25.3],[-418.1,-16.7],[-438.7,1.2],[-448.1,70.3],[-440.6,88.9],[-433.6,105.1],[-398.6,113.5],[-370.5,102.1],[-341.4,90.7],[-167.2,40.1],[-173.4,47.8],[-264.7,89.4],[-269.7,91.1],[-218.6,56.9],[-168.4,23.6],[-176.2,-37.4],[-183.5,-25.6],[-192.2,-3.4],[-191.5,10.8],[-217.6,7.2],[-315.8,63.2],[-223.8,40.2],[-252.5,53.5],[-281.6,66.1],[-312.0,77.9],[-335.1,119.9],[-324.5,148.8],[-353.6,160.8],[-338.3,180.2],[-337.3,202.8],[-279.2,154.0],[-208.9,124.9],[-239.3,141.8],[-219.2,188.7],[-205.7,220.1],[-291.8,191.0],[-264.5,199.6],[-243.6,194.7],[-239.7,176.3],[-200.9,151.6],[-483.8,154.0]];
  for(const [i,[x,z]] of lamps.entries()){
    const y=g(x,z);
    box(x,y+3.85,z,.23,8.3,.23,'#948f82');
    beam(x,y+7.4,z,x+.42,y+8.15,z+1.38,.085,metal);
    put(lights,x+.42,y+8.12,z+1.38,.43,.14,.73,ivory);
    if(i%9===0) yield;
  }
  const wires=lamps.filter(([x,z])=>Math.abs(z-ctx.streetZ(x)+7)<4).sort((a,b)=>a[0]-b[0]);
  for(let j=1;j<wires.length;j++){
    const [x,z]=wires[j-1],[u,v]=wires[j];
    for(const d of lean?[0]:[0,.52]) {
      const a=g(x,z)+7.38,b=g(u,v)+7.38;
      const mx=(x+u)/2,mz=(z+v)/2+d,my=(a+b)/2-.37;
      beam(x,a,z+d,mx,my,mz,.035,metal);
      beam(mx,my,mz,u,b,v+d,.035,metal);
    }
  }
  yield;
  // Светофоры с двумя чередующимися направлениями.
  const lenses=[],phases=[];
  for(const [x,z] of [[-507.2,201.5],[-478.2,201.0],[-181.8,36.4],[-511.3,188.4],[-515.5,176.1],[-482.4,162.2],[-470.0,157.0]]){
    const side=z>ctx.streetZ(x)?-1:1;
    const pole=z-side*7.6,y=g(x,pole);
    box(x,y+3,pole,.17,6.25,.17,metal);
    beam(x,y+6,pole,x,y+6,z,.14,metal);
    box(x,y+5.28,z,.37,1.48,.51,'#25272a');
    for(let k=0;k<3;k++){
      put(lenses,x,y+5.74-k*.45,z,.405,.315,.315,'#171c1b');
      phases.push(x< -490?1:0);
    }
  }
  const heads=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),lenses.length);
  lenses.forEach(([m],i)=>heads.setMatrixAt(i,m));
  const palette=['#ff3024','#ffc440','#31ee88','#1a201e'].map(q=>new T.Color(q));
  let last=-1;
  function cycle(){
    const t=Math.floor(performance.now()/1000)%30;
    if(t===last)return;
    last=t;
    phases.forEach((phase,i)=>{
      const s=(t+phase*15)%30,active=s<13?2:s<15?1:0;
      heads.setColorAt(i,palette[i%3===active?active:3]);
    });
    heads.instanceColor.needsUpdate=true;
  }
  cycle();node.add(heads);ctx.updaters.push(()=>{if(node.visible)cycle();});
  for(const [x,z,shelter] of [[-214.6,36.3,"yes"],[-533.6,207.6,"yes"],[-398.0,138.2,"no"]]){
    const y=g(x,z);
    box(x,y+1.4,z,.08,2.9,.08,metal);
    box(x,y+2.6,z,.52,.55,.09,'#305786',-.39);
    if(shelter==='yes'){
      for(const t of [-2,2]) box(x+t,y+1.21,z-t*.41,.1,2.64,.1,metal);
      box(x,y+2.56,z,5,.18,2.3,'#647587',-.39);
      box(x,y+.48,z,3.8,.17,.51,'#86634c',-.39);
    }
  }
  yield;
  for(let i=0;i<15;i++){
    const x=-488+i*1.8,z=180-i*.74;
    box(x,g(x,z)+.22,z,1.93,.89,.53,i%2?'#696454':'#777362',-.39);
    if(i>=6)continue;
    const u=-450+i*1.3,v=31-i*.55;
    box(u,g(u,v)+.29,v,1.39,.82,.34,'#919084',-.4);
    box(u,g(u,v)+.06,v+1.15,1.39,.24,.26,ivory,-.4);
  }
  const sy=g(-458,40);
  box(-458,sy+1.22,40,.074,2.56,.074,metal);
  box(-458,sy+2.5,40,.6,.6,.07,'#235396',.44);
  for(let i=0;i<9;i++) box(-457.97,sy+2.71-i*.052,39.94,.045+i*.056,.056,.03,ivory,.44);
  box(-457.95,sy+2.45,39.91,.08,.26,.045,metal,.44);
  yield* fence([[-351,88],[-344,85],[-338,82]],.54);
  for(const [x,z] of [[-359,92],[-360,90]]) {
    box(x,g(x,z)+.53,z,1.42,1.08,.88,'#415548',1.16);
    box(x,g(x,z)+1.13,z,1.51,.13,.97,metal,1.16);
  }
  yield;
  // Дальняя высотка за перекрёстком.
  box(-547,18,199,15,43,95,'#898985');
  for(let f=0;f<12;f++){
    box(-539.4,5+f*2.9,199,.4,1.54,92,'#424850');
    box(-539,4.15+f*2.9,199,1.2,.54,92,'#a6a39a');
  }
  for(let j=0;j<18;j++)box(-538.95,21.4,155+j*5.15,.41,35,.35,'#aaa696');
  yield;
  const parked=[...[-397,-385,-331,-312,-295,-378,-363,-324,-304,-286].map(x=>[x,ctx.streetZ(x)+5.85]),
    [-339,85],[-332,82],[-348,89],[-430,9],[-439,14],[-420,5],[-413,1],[-404,-3],[-442,-24],[-448,-21],[-429,-29]];
  for(const [i,[x,z]] of parked.entries()) {
    const y=g(x,z),a=-.395;
    const part=(t,s,h,w,H,d,c)=>box(x+t*Math.cos(a)-s*Math.sin(a),y+h,z+t*Math.sin(a)+s*Math.cos(a),w,H,d,c,a);
    const color=i>=18?['#a33935','#626566','#969999'][i-18]:['#763c31','#999b97','#394963','#d2c8ae','#455950'][i%5];
    part(0,0,.62,4.23,.73,1.81,color);
    part(-.15,0,1.23,2.48+.3*(i%3),.58,1.65,'#364551');
    part(-.15,0,1.55,2.42+.3*(i%3),.1,1.68,color);
    for(const side of [-1,1]){
      part(0,side*.83,1.23,.12,.58,.06,color);
      for(const t of [-1.35,1.35]) part(t,side*.89,.32,.61,.62,.18,'#232526');
      if(!lean) part(2.13,side*.61,.68,.06,.17,.42,ivory);
    }
    solid(x,z,a,4.25,1.85,1.64);
    yield;
  }
  for(const [list,geo,mat] of [[boxes,new T.BoxGeometry(),mats.ext],
    [round,new T.CylinderGeometry(1,1,1,16),mats.ext],[lights,new T.BoxGeometry(),mats.paneLit]]) {
    geo.setAttribute('color',new T.Float32BufferAttribute(new Array(geo.attributes.position.count*3).fill(1),3));
    const mesh=new T.InstancedMesh(geo,mat,list.length);
    list.forEach(([m,col],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(col));});
    mesh.receiveShadow=true; node.add(mesh);
    yield true;
  }
}
