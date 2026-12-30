// Воспоминания: предмет под прицелом подсвечивается, щелчок обводит его и открывает снимок.
// Список предметов и снимков: memories/index.js. Мебель склеена в большие меши, поэтому предмет собираем
// сами: треугольники видимых мешей, чьи центры лежат в коробке воспоминания.
import LIST from '../memories/index.js';

const BASE = new URL('../memories/', import.meta.url);
const REACH = 5.5, TOL = 0.08;            // дальность взгляда; насколько вершина может выйти из коробки
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const when = d => { const m = /^(\d{4})-(\d\d)$/.exec(d ?? ''); return m ? `${MONTHS[m[2] - 1]} ${m[1]}` : d ?? ''; };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export default function (ctx) {
  const { THREE, PLAN, scene, camera, renderer } = ctx, p = ctx.player;
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = new URL('./memories.css', import.meta.url); document.head.append(link);

  // ---------- сборка предметов ----------
  const mems = LIST.map(m => ({ ...m, lo: m.box ? [m.box.x0, m.box.y0 + PLAN.YF, m.box.z0] : [-1e9, -1e9, -1e9], hi: m.box ? [m.box.x1, m.box.y1 + PLAN.YF, m.box.z1] : [1e9, 1e9, 1e9], tris: null, src: [],
    cut: (m.cut || []).map(b => [[b.x0, b.y0 + PLAN.YF, b.z0], [b.x1, b.y1 + PLAN.YF, b.z1]]) }));
  const bb = new THREE.Box3();
  function gather(list) {
    const acc = new Map(list.map(m => [m, []])); for (const m of list) m.src = [];
    scene.updateMatrixWorld();
    const take = (o, list) => {
      // отделка (стены, пол, рамы) предметом не бывает; небо, пыль и деревья тоже
      if (!o.isMesh || o.isInstancedMesh || o.name.startsWith('shell') || !o.geometry.attributes.position) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      const near = list.filter(m => bb.min.x < m.hi[0] && bb.max.x > m.lo[0] && bb.min.y < m.hi[1] && bb.max.y > m.lo[1] && bb.min.z < m.hi[2] && bb.max.z > m.lo[2] && !(m.not && o.name.endsWith(':' + m.not)));
      if (!near.length) return;
      const P = g.attributes.position, n = P.count, w = new Float32Array(n * 3), e = o.matrixWorld.elements;
      for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        w[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; w[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; w[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      const I = g.index?.array, N = I ? I.length : n, used = new Set();
      for (let t = 0; t < N; t += 3) {
        const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3;
        next: for (const m of near) {
          for (const [lo, hi] of m.cut) { let k = 0; while (k < 3 && (w[a + k] + w[b + k] + w[c + k]) / 3 >= lo[k] && (w[a + k] + w[b + k] + w[c + k]) / 3 <= hi[k]) k++; if (k === 3) continue next; }
          for (let k = 0; k < 3; k++) {
            const q = (w[a + k] + w[b + k] + w[c + k]) / 3; if (q < m.lo[k] || q > m.hi[k]) continue next;
            if (Math.min(w[a + k], w[b + k], w[c + k]) < m.lo[k] - TOL || Math.max(w[a + k], w[b + k], w[c + k]) > m.hi[k] + TOL) continue next;
          }
          acc.get(m).push(w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[c], w[c + 1], w[c + 2]); used.add(m);
        }
      }
      for (const m of used) m.src.push([o, o.matrixWorld.clone()]);
    };
    const boxed = list.filter(m => !m.group); if (boxed.length) scene.traverseVisible(o => take(o, boxed));
    // предмет из отдельной группы: берём её целиком, даже если вдали она скрыта и вместо неё видна упрощённая
    for (const m of list) if (m.group) ctx[m.group]?.near?.traverse(o => { if (!/birds|shadow/.test(o.name)) take(o, [m]); });
    for (const m of list) {
      m.geo?.dispose(); m.geo = null; m.tris = new Float32Array(acc.get(m)); if (!m.tris.length) continue;
      m.geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(m.tris, 3)); m.geo.computeBoundingBox();
      m.min = m.geo.boundingBox.min.toArray(); m.max = m.geo.boundingBox.max.toArray();
      m.small = Math.max(...m.max.map((v, k) => v - m.min[k])) < 1.3;
    }
  }
  gather(mems);
  const empty = mems.filter(m => !m.geo);
  if (empty.length) console.warn(`[memories] пустая коробка, предмет не выбрать: ${empty.map(m => m.id).join(', ')}. Поправьте box в memories/index.js`);
  // дверца секретера, холодильник и подобное могли сдвинуться
  const fresh = m => { if (!m.off && m.src.some(([o, k]) => !o.matrixWorld.equals(k))) gather([m]); };
  // Mini уехала (drive.js): пока едем, она не предмет; после выхода собираем на новом месте, когда кадр свободен
  const car = mems.find(m => m.group === 'mini'), idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 600 }) : f => setTimeout(f, 60);
  if (car) ctx.on('drive', e => {
    if (e === 'in') { car.off = true; car.geo?.dispose(); car.geo = null; }
    else if (e === 'out') idle(() => { if (!car.off || ctx.drive?.on) return; car.off = false; gather([car]); });
  });

  // ---------- что под прицелом ----------
  const slab = (o, d, lo, hi, pad = 0) => {  // вход луча в коробку, Infinity если мимо
    let t0 = 0, t1 = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] - pad || o[k] > hi[k] + pad) return Infinity; continue; }
      const a = (lo[k] - pad - o[k]) / d[k], b = (hi[k] + pad - o[k]) / d[k];
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    return t0 <= t1 ? t0 : Infinity;
  };
  function strike(T, o, d) {                // ближайший треугольник на луче
    let best = Infinity;
    for (let i = 0; i < T.length; i += 9) {
      const ax = T[i], ay = T[i + 1], az = T[i + 2], ux = T[i + 3] - ax, uy = T[i + 4] - ay, uz = T[i + 5] - az, vx = T[i + 6] - ax, vy = T[i + 7] - ay, vz = T[i + 8] - az;
      const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz;
      if (Math.abs(det) < 1e-12) continue;
      const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0.02 && t < best) best = t;
    }
    return best;
  }
  // коллайдер самого предмета или того, на чём он стоит, не заслоняет; стена заслоняет всегда
  function hidden(m, o, d, t) {
    for (const c of ctx.colliders) {
      if (c.off || slab(o, d, [c.x0, c.y0, c.z0], [c.x1, c.y1, c.z1]) > t - 0.06) continue;
      const lo = [c.x0, c.y0, c.z0], hi = [c.x1, c.y1, c.z1]; let part = 1, touch = true;
      for (let k = 0; k < 3; k++) { const w = Math.min(hi[k], m.max[k]) - Math.max(lo[k], m.min[k]); if (w < -0.03) touch = false; part *= Math.max(0, w) / Math.max(1e-3, hi[k] - lo[k]); }
      if (part > 0.4 || (touch && c.y1 - c.y0 < 1.3)) continue;
      return true;
    }
    return false;
  }
  const within = (a, b) => a.min.every((v, k) => v > b.min[k] - 0.02 && a.max[k] < b.max[k] + 0.02 && a.max[k] - v < b.max[k] - b.min[k]);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(x = innerWidth / 2, y = innerHeight / 2, pad = 0.04) {
    ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin.toArray(), d = ray.ray.direction.toArray(), hits = [];
    for (const m of mems) {
      if (!m.geo) continue;
      const near = slab(o, d, m.min, m.max, pad); if (near > REACH) continue;
      const t = strike(m.tris, o, d);
      if (t < REACH) hits.push([t, t, m]); else if (m.small && near > 0) hits.push([near + 100, near, m]); // тонкое и мелкое: рядом тоже считается
    }
    hits.sort((a, b) => a[0] - b[0]);
    const h = hits[0]; if (!h) return null;
    // вещь, стоящая внутри большой (рамка на стенке), побеждает её; заслоняет их одно и то же
    const inner = hits.find(q => q[2] !== h[2] && q[2].small && q[1] < h[1] + 0.05 && within(q[2], h[2]));
    return hidden(h[2], o, d, h[1]) ? null : (inner ?? h)[2];
  }

  // ---------- подсветка и обводка: поверх готового кадра ----------
  // маска предмета (с проверкой по глубине кадра, чтобы не светил сквозь стулья) -> контур и мягкое сияние
  let depth = null;
  const spy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true }));
  spy.frustumCulled = false; spy.renderOrder = 999; spy.name = 'memories:depth';
  spy.onBeforeRender = (r, s, cam) => { if (cam === camera) depth = r.getRenderTarget()?.depthTexture ?? null; };
  const mask = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthBuffer: false }), stage = new THREE.Scene(), flat = new THREE.Scene(), eye = new THREE.Camera();
  stage.matrixWorldAutoUpdate = false;
  const mMask = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tDepth: { value: null }, uOn: { value: 0 }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } },
    vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDepth; uniform float uOn; uniform vec2 uPx, uNF;
      float lin(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
      void main(){ if(uOn>.5){ float a=lin(gl_FragCoord.z), b=lin(texture2D(tDepth,gl_FragCoord.xy*uPx).x); if(a>b*1.012+.03) discard; } gl_FragColor=vec4(1.); }` });
  const body = new THREE.Mesh(new THREE.BufferGeometry(), mMask); body.frustumCulled = false; stage.add(body);
  const mLine = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tMask: { value: mask.texture }, uPx: { value: new THREE.Vector2() }, uR: { value: 2 }, uHot: { value: 0 }, uSel: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tMask; uniform vec2 uPx; uniform float uR,uHot,uSel;
      float ring(float r){ float s=0.; for(int i=0;i<12;i++){ float a=float(i)*.5236+r; s=max(s,texture2D(tMask,vUv+vec2(cos(a),sin(a))*r*uPx).r); } return s; }
      float soft(float r){ float s=0.; for(int i=0;i<12;i++){ float a=float(i)*.5236+r; s+=texture2D(tMask,vUv+vec2(cos(a),sin(a))*r*uPx).r; } return s/12.; }
      void main(){ float m=texture2D(tMask,vUv).r, core=max(0.,ring(uR*.55)-m), rim=max(0.,ring(uR*1.35)-m), glow=(soft(uR*2.5)+soft(uR*5.)+soft(uR*8.))/3.*(1.-m);
        float k=max(uHot*.6,uSel), a=max(rim*.9*k,glow*(uHot*.22+uSel*.6)); a=max(a,m*(uHot*.05+uSel*.09)); // светлая нить, вокруг неё янтарь: видно и на обоях, и в темноте
        gl_FragColor=vec4(mix(mix(vec3(1.,.72,.36),vec3(.96,.44,.06),rim),vec3(1.,.95,.80),core),a); }` });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mLine); sheet.frustumCulled = false; flat.add(sheet); scene.add(spy);
  let lit = null, hot = 0, sel = 0, chosen = null, aimed = null;
  const size = new THREE.Vector2();
  function outline() {
    if (!lit?.geo || hot + sel < 0.01 || document.body.classList.contains('shooting')) return;
    renderer.getDrawingBufferSize(size); const w = size.x, h = size.y;
    if (mask.width !== w || mask.height !== h) mask.setSize(w, h);
    const auto = renderer.autoClear, was = renderer.getRenderTarget(), shadows = renderer.shadowMap.needsUpdate, col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    body.geometry = lit.geo; const u = mMask.uniforms; u.tDepth.value = depth; u.uOn.value = depth ? 1 : 0; u.uPx.value.set(1 / w, 1 / h); u.uNF.value.set(camera.near, camera.far);
    renderer.setRenderTarget(mask); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.render(stage, camera);
    const l = mLine.uniforms; l.uPx.value.copy(u.uPx.value); l.uR.value = Math.max(1.5, renderer.getPixelRatio() * 2.6); l.uHot.value = hot; l.uSel.value = sel;
    renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(flat, eye);
    renderer.autoClear = auto; renderer.setClearColor(col, al); renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = shadows;
  }
  const frame = ctx.renderFrame; ctx.renderFrame = () => { depth = null; frame(); outline(); };

  // ---------- карточка ----------
  document.body.insertAdjacentHTML('beforeend', `
  <div id="memname" hidden></div>
  <section id="memory" role="dialog" aria-modal="true" hidden><figure class="photo"><div class="shotbox"><img alt="" draggable="false"><p class="lost" hidden>This photo didn’t load</p></div>
    <figcaption><span class="cap"></span><span class="date"></span></figcaption>
    <div class="turn"><button type="button" class="prev" aria-label="Previous photo">${svg('M15 5l-7 7l7 7')}</button><span class="num"></span><button type="button" class="next" aria-label="Next photo">${svg('M9 5l7 7l-7 7')}</button></div>
    <button type="button" class="shut" aria-label="Close photo">${svg('M5 5l14 14M19 5L5 19')}</button></figure></section>`);
  const card = document.getElementById('memory'), name = document.getElementById('memname'), $ = s => card.querySelector(s), img = $('img');
  let page = 0, opened = 0, sx = null, swiped = false;
  function show(i) {
    const n = chosen.photos.length, f = chosen.photos[page = (i + n) % n];
    $('.lost').hidden = true; img.classList.remove('in'); img.removeAttribute('src');
    img.src = new URL(f.src, BASE); img.alt = f.caption || chosen.title;
    $('.cap').textContent = f.caption ?? ''; $('.cap').hidden = !f.caption; $('.date').textContent = when(f.date ?? chosen.date);
    $('.turn').hidden = n < 2; $('.num').textContent = `${page + 1} of ${n}`;
  }
  img.addEventListener('load', () => { $('.shotbox').style.setProperty('--a', img.naturalWidth / img.naturalHeight); img.classList.add('in'); });
  img.addEventListener('error', () => { if (img.getAttribute('src')) $('.lost').hidden = false; });
  function open(m) {
    if (chosen || !m?.geo) return;
    fresh(m); chosen = lit = m; opened = performance.now(); card.setAttribute('aria-label', `Memory: ${m.title}`);
    p?.pause('card'); show(0); card.hidden = false; name.hidden = true;
    if (!p?.touch) $('.shut').focus({ preventScroll: true, focusVisible: false });
  }
  function close() {
    if (!chosen) return;
    chosen = null; card.hidden = true; img.removeAttribute('src'); document.activeElement?.blur?.(); p?.resume('card');
  }
  // Любой щелчок, кроме стрелок, закрывает. Первые 350 мс молчим: на телефоне за касанием приходит ещё и click.
  card.addEventListener('click', e => {
    if (e.target.closest('.prev')) return show(page - 1); if (e.target.closest('.next')) return show(page + 1);
    if (swiped) { swiped = false; return; } if (performance.now() - opened > 350) close();
  });
  card.addEventListener('pointerdown', e => { sx = e.clientX; swiped = false; });
  card.addEventListener('pointerup', e => { const dx = sx === null ? 0 : e.clientX - sx; sx = null; if (chosen?.photos.length > 1 && Math.abs(dx) > 40) { swiped = true; show(page + (dx < 0 ? 1 : -1)); } });
  addEventListener('keydown', e => {        // раньше остальных: пока открыт снимок, клавиши только его
    if (!chosen || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Tab') { e.preventDefault(); const b = [...card.querySelectorAll('button')].filter(q => q.offsetParent), i = b.indexOf(document.activeElement); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); }
    else if (/^(Enter|Space)$/.test(e.code) && document.activeElement?.closest?.('#memory button')) { /* нажатие кнопки */ }
    else {
      e.preventDefault(); if (e.repeat) { e.stopImmediatePropagation(); return; }
      if (/^(Escape|KeyE|Enter|Space)$/.test(e.code)) close();
      else if (chosen.photos.length > 1 && /^(ArrowRight|KeyD)$/.test(e.code)) show(page + 1);
      else if (chosen.photos.length > 1 && /^(ArrowLeft|KeyA)$/.test(e.code)) show(page - 1);
    }
    e.stopImmediatePropagation();
  }, true);
  ctx.on('click', e => { if (!chosen) open(pick(e.x, e.y, e.touch ? 0.09 : 0.04)); });

  // ---------- кадр ----------
  let tick = 0, label = null, side = 0;     // side: кадр отъезжает, чтобы предмет был рядом со снимком, а не под ним
  ctx.updaters.push(dt => {
    const free = !!p?.active && !p.paused && !p.chess && !chosen;
    if (!free) aimed = null; else if (++tick % 4 === 0) aimed = pick();
    if (tick % 60 === 1 && free) mems.forEach(fresh); // подъёмный стол, дверцы
    ctx.pick = chosen ?? aimed;
    const want = chosen ?? aimed, k = 1 - Math.exp(-dt * 14);
    if (want && want !== lit && (hot + sel < 0.05 || chosen)) { fresh(want); lit = want; hot = sel = 0; }
    hot += ((want && want === lit ? 1 : 0) - hot) * k; sel += ((chosen && chosen === lit ? 1 : 0) - sel) * k;
    const go = chosen && !card.hidden ? 1 : 0; side += (go - side) * (1 - Math.exp(-dt * 9));
    if (go || side > 0.002) { const w = innerWidth, h = innerHeight, tall = h > w; camera.setViewOffset(w, h, tall ? 0 : w * 0.21 * side, tall ? h * 0.27 * side : 0, w, h); }
    else if (side) { side = 0; camera.clearViewOffset(); }
    const t = free && aimed ? aimed.title : null;
    if (t !== label) { label = t; name.hidden = !t; if (t) name.textContent = t; }
  });

  ctx.memories = { list: mems, open: id => open(mems.find(m => m.id === id)), close, pick };
  const q = ctx.query.get('mem'); if (q && ctx.query.has('cam')) { const m = mems.find(a => a.id === q); if (m?.geo) { if (ctx.query.has('open')) open(m); else chosen = lit = m; } } // для снимков проверки
}
