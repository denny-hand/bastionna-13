// Общая комната и рабочие места. Отдельная камера не меняет вид игрока.
export default function lobby(ctx) {
  if (!ctx.uiReady || !ctx.friend?.preview || !ctx.sit) return;
  const { THREE: T, renderer: gl, state, heroes, friend } = ctx;
  const $ = id => document.getElementById(id), cover = $('cover'), who = $('who'), turn = $('turn');
  const title = $('stage').querySelector('h2');
  const ids = Object.keys(heroes).filter(id => !['igorek', 'maneshka'].includes(id));
  for (const id of ids) if (![...who.querySelectorAll('input')].some(r => r.value === id)) {
    const h = heroes[id];
    const label = who.querySelector('label').cloneNode(true);
    label.firstElementChild.value = id; label.firstElementChild.checked = state.hero === id;
    label.lastElementChild.textContent = h.name; who.append(label);
  }
  const radios = [...who.querySelectorAll('input')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const studio = new T.Scene(), camera = new T.PerspectiveCamera(55, 1, .04, 80), close = new T.OrthographicCamera(-.184, .184, .184, -.184, .01, 10);
  function light(color, power, x, y, z) {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(x, y, z); studio.add(lamp);
  }
  light(0xffdec1, 3.4, -2, 2, 4);
  for (const x of [-4, 4]) light(0xff528b, 10, x, 1, -3);
  studio.add(new T.HemisphereLight(0xffeee4, 0xc47a70, 1.85));
  const cast = new T.Group(), portraits = new Map(), actors = new Map();
  const { bar, sofa, vladChair, denisChair, oldChair } = ctx.sit, Y = ctx.PLAN.YF;
  const [x, z, yaw] = friend.desks.denis.seat, [bx, bz] = friend.desks.vlados.stand;
  const standing = (x, z, yaw) => ({ x, y: Y, z, yaw });
  // Комната, место, поза, точка съёмки (x,z).
  const layout = {
    denis: ['denis', { x, y: Y, z, yaw, h: ctx.seats.denis.y }, 'work', [9.08, 9.62]],
    vlados: ['vlad', { ...bar, x: bx, z: bz }, 'work', [9.31, 2.68]],
    tamara: ['common', vladChair, 'rest', [5.76, 3.36]],
    romanych: ['common', denisChair, 'fold', [5.53, 3.78]],
    danych: ['common', sofa[0], 'rail', [5.75, sofa[0].z]],
    natusha: ['common', sofa[1], 'knees', [5.75, sofa[1].z]],
    natasha: ['common', sofa[2], 'lean', [5.75, sofa[2].z]],
    yarik: ['common', sofa[3], 'turn', [5.75, sofa[3].z]]
  };
  const spare = [
    [oldChair, 'near', [6.12, 3.12]],
    [standing(4.75, 1.48, .55), 'stand', [5.46, 2.68]],
    [standing(5.13, 5.38, 2.48), 'stand', [5.66, 4.18]],
    [standing(6.75, 5.62, -2.42), 'stand', [5.55, 5.33]]
  ];
  const spots = {};
  for (const id of ids) {
    layout[id] ??= ['common', ...spare.shift()];
    const { x, y, z, yaw } = layout[id][1]; spots[id] = { x, y, z, yaw };
  }
  const veil = document.createElement('div'); veil.className = 'roomFade'; cover.prepend(veil);
  let angle = 0, selected, drag, box, room, intro, travel, fade, elapsed, moved;
  const doors = new Map(), failed = new Set();
  const api = ctx.lobby = {
    get hero() { return state.hero; },
    get portraitsReady() { return portraits.size === radios.length; },
    get portraits() { return portraits.size; },
    spots, camera, get actors() { return actors.size; },
    rendering: false, settled: false, draw
  };

  function step(d) {
    const free = radios.filter(r => !r.disabled);
    const r = free[(free.findIndex(r => r.checked) + d + free.length) % free.length];
    if (!r) return;
    r.click();
    if (document.activeElement.name === 'hero') r.focus({ preventScroll: true });
  }
  turn.firstElementChild.onclick = () => step(-1);
  turn.lastElementChild.onclick = () => step(1);
  window.addEventListener('keydown', e => {
    if (!api.rendering || who.hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^Arrow(Left|Right)$/.test(e.code) || e.target.name === 'hero' && /^Arrow/.test(e.code)) {
      e.preventDefault(); step(/Left|Up/.test(e.code) ? -1 : 1);
    } else if (/Enter$/.test(e.code) && (!e.target.closest('button,form') || turn.contains(e.target))) {
      e.preventDefault(); $('enter').click();
    }
  });
  turn.onpointerdown = e => {
    if (e.target !== turn || !e.isPrimary) return;
    moved = false; turn.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, angle };
  };
  turn.onpointermove = e => {
    if (drag && turn.hasPointerCapture(e.pointerId)) {
      moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
      if (moved && !reduced.matches) angle = T.MathUtils.clamp(drag.angle + (e.clientX - drag.x) * .001, -.11, .11);
    }
  };
  turn.onpointerup = e => {
    if (!drag || moved || who.hidden) return;
    const ray = new T.Raycaster();
    ray.setFromCamera({ x: 2 * e.clientX / innerWidth - 1, y: 1 - 2 * e.clientY / innerHeight }, camera);
    const hit = ray.intersectObjects([...actors.values()].filter(a => a.f.root.visible).map(a => a.f.mesh), false)[0];
    if (hit) radios.find(r => actors.get(r.value)?.f.mesh === hit.object)?.click();
  };
  turn.onlostpointercapture = () => { drag = null; };
  const toggle = $('showRooms');
  const wide = matchMedia('(orientation: portrait), (min-height: 501px) and (min-width: 541px)');
  let manual;
  function rooms() {
    const count = $('roomList').querySelectorAll('button:not([hidden])').length;
    $('roomCount').textContent = count;
    toggle.setAttribute('aria-expanded', manual ?? (wide.matches && count > 0));
  }
  toggle.onclick = () => { manual = toggle.getAttribute('aria-expanded') !== 'true'; rooms(); };
  wide.addEventListener('change', rooms);
  new MutationObserver(rooms).observe($('roomList'), { subtree: true, attributeFilter: ['hidden'] });
  function edges() {
    who.classList.toggle('left', who.scrollLeft > 1);
    who.classList.toggle('right', who.scrollWidth - who.clientWidth - who.scrollLeft > 1);
  }
  who.onscroll = edges;
  function decorate(b) {
    const image = portraits.get(b.dataset.hero);
    if (image && !b.querySelector('img')) b.prepend(image.cloneNode());
  }
  new MutationObserver(() => { $('choices').querySelectorAll('button').forEach(decorate); fit(); })
    .observe($('choices'), { childList: true });

  // Один снимок при первом создании, до посадки.
  function portrait(id, f) {
    const r = radios.find(r => r.value === id);
    const size = Math.min(320, gl.domElement.height, Math.ceil(130 * devicePixelRatio)), side = size / gl.getPixelRatio();
    const viewport = gl.getViewport(new T.Vector4()), scissor = gl.getScissor(new T.Vector4()), test = gl.getScissorTest();
    const exposure = gl.toneMappingExposure, alpha = gl.getClearAlpha(), dirty = gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = false; gl.setClearAlpha(0); studio.add(f.root);
    try {
      const y = heroes[id].height - .155;
      close.position.set(1.65, y + .09, 2.5); close.lookAt(0, y, 0);
      gl.toneMappingExposure = 1.16;
      gl.setViewport(0, 0, side, side); gl.setScissor(0, 0, side, side); gl.setScissorTest(true);
      gl.render(studio, close);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - size, size, size, 0, 0, size, size);
      const img = new Image(); img.alt = ''; img.src = c.toDataURL(); img.draggable = false;
      portraits.set(id, img); r.nextElementSibling.prepend(img);
      $('choices').querySelectorAll('button').forEach(decorate);
    } finally {
      gl.toneMappingExposure = exposure; gl.setViewport(viewport); gl.setScissor(scissor); gl.setScissorTest(test);
      gl.setClearAlpha(alpha); gl.shadowMap.needsUpdate = dirty; f.root.removeFromParent();
    }
  }

  function add(id) {
    const [, s, pose] = layout[id], f = friend.preview(id, ctx.lean ? .48 : .68);
    if (!f) return;
    try {
      if (!portraits.has(id)) try { portrait(id, f); } catch (e) { console.warn('[portrait]', id, e.message); }
      const S = f.S, side = ids.indexOf(id) % 2 ? 1 : -1;
      f.mesh.material = f.mats.in;
      if (f.geo[1]) f.mesh.geometry = f.geo[1];
      if (s.h) f.seatPreview(s);
      if (pose === 'work') {
        if (!s.fy) { S.seatZ = -.02; S.feet = [[.13,.40],[-.12,.32]]; }
        f.workPreview(s);
      } else {
        S.twist = side * .08;
        if (S.feet) S.feet[0][1] += side * .025;
        // Высота сиденья в метрах, смещения от него в масштабе фигуры.
        const hand = (i, x, height, z, dx, dy, dz) => {
          const a = S.arms[i];
          a.p.set(x, s.h / f.k + height, z);
          f.hand(i, new T.Vector3(dx,dy,dz).normalize(), new T.Vector3(0,-1,0), a.q);
        };
        if (pose === 'fold') {
          hand(0,.325 / f.k,.185 / f.k,.17,0,-.12,1);
          hand(1,-.12,.205,.32,.18,-.2,1);
          S.twist = -.06;
        } else if (pose === 'rest') {
          hand(0,.325 / f.k,.175 / f.k,.17,0,-.12,1);
          hand(1,-.12,.205,.32,.18,-.2,1);
        } else if (pose === 'rail') {
          hand(0,.30 / f.k,.195 / f.k,.19,0,-.08,1);
          S.twist = .09;
        } else if (pose === 'knees') {
          for (const i of [0,1]) hand(i,i ? -.125 : .125,.195,.375,0,-.26,1);
          S.bend = .09;
        } else if (pose === 'lean') {
          S.bend = .03;
          hand(0,.10,.2,.33,-.2,-.24,1);
          hand(1,-.12,.195,.32,.22,-.2,1);
        } else if (pose === 'turn') {
          S.twist = .22;
          hand(1,-.30 / f.k,.195 / f.k,.18,0,-.15,1);
          hand(0,.13,.21,.315,-.25,-.2,1);
        }
      }
      S.look = new T.Vector3(); f.snap = true; f.blink += ids.indexOf(id) * .46;
      f.place(s.x,s.y,s.z,s.yaw);
      if (s.fy) f.seatPreview(s);
      const tag = document.createElement('b'); tag.textContent = heroes[id].name + ' · Taken'; tag.hidden = true;
      turn.append(tag); cast.add(f.root); actors.set(id, { f, tag, fresh: true });
    } catch (e) { f.dispose(); throw e; }
  }
  // Фактическая ширина надписей зависит от доступного системного шрифта.
  function fit() {
    const els = cover.querySelectorAll('h1, h2, #who span, #choices button');
    const range = document.createRange();
    for (const el of els) el.style.fontSize = '';
    const sizes = [];
    for (const el of els) {
      if (!el.lastChild || !el.clientWidth) continue;
      range.selectNodeContents(el.lastChild);
      const width = range.getBoundingClientRect().width, space = el.clientWidth - 5;
      if (width > space) sizes.push([el, Math.floor(parseFloat(getComputedStyle(el).fontSize) * space / width)]);
    }
    for (const [el, px] of sizes) el.style.fontSize = px + 'px';
  }
  function measure() {
    box = turn.getBoundingClientRect();
  }
  new ResizeObserver(() => { if (api.rendering) measure(); }).observe(turn);
  new ResizeObserver(() => { if (api.rendering && !who.hidden) { fit(); edges(); } }).observe(who);
  function reveal() {
    who.querySelector(':checked')?.closest('label').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  ctx.on('resize', () => { if (api.rendering) { fit(); measure(); reveal(); } });
  const goal = new T.PerspectiveCamera(), from = new T.Vector3(), rotation = new T.Quaternion();
  const target = new T.Vector3(), point = new T.Vector3(), up = new T.Vector3(0,1,0);
  let startFov, lastFrame;
  const eye = (id, s) => Y + (s.h ? s.h + .78 * heroes[id].height / 1.75 : heroes[id].eye);
  function begin() {
    from.copy(camera.position); rotation.copy(camera.quaternion); startFov = camera.fov;
    travel = elapsed = angle = 0; api.settled = false;
  }
  function frame(dt) {
    const [next, s, pose, [cx, cz]] = layout[selected], desk = pose === 'work';
    const w = innerWidth, h = innerHeight, bw = Math.max(1, box.width), bh = Math.max(1, box.height);
    if (reduced.matches) { intro = fade = angle = 0; room = next; travel = 1; }
    if (intro > 0 && (intro -= dt) <= 0) begin();
    const wide = intro > 0;
    if (!wide && room !== next) {
      fade = Math.min(1, fade + dt / .16);
      if (fade === 1) { room = next; travel = 1; elapsed = 0; }
    } else fade = Math.max(0, fade - dt / .16);
    veil.style.opacity = fade;
    if (!wide && room !== next) return;
    const couch = sofa.includes(s), y = eye(selected, s);
    target.set(s.x + (desk ? .16 : 0), y - (couch ? .145 : .22), s.z);
    goal.position.set(cx, y + .04, cz).sub(target).applyAxisAngle(up, angle).add(target);
    if (wide) { goal.position.set(5.53,Y + 2.10,6.04); target.set(5.61,Y + 1.07,3.68); }
    goal.lookAt(target);
    const scale = wide ? Math.max(.55 * h / bh, .72 * h / bw) :
      Math.max((couch ? .412 : .54) * h / bh, (desk ? .78 : .46) * h / bw) / goal.position.distanceTo(target);
    const fov = 2 * Math.atan(scale) * 180 / Math.PI;
    travel = wide ? 1 : Math.min(1, travel + dt / .8);
    const k = travel * travel * (3 - 2 * travel);
    camera.position.lerpVectors(from, goal.position, k);
    camera.quaternion.slerpQuaternions(rotation, goal.quaternion, k);
    camera.fov = startFov + (fov - startFov) * k;
    camera.setViewOffset(w,h,w/2 - box.left - bw/2,h/2 - box.top - bh/2,w,h);
    camera.updateMatrixWorld();
    api.settled = !wide && !fade && travel === 1;
    if (api.settled) elapsed += dt;
  }
  ctx.on('cover', on => {
    if (api.rendering === on) return;
    api.rendering = on; document.body.classList.toggle('inLobby', on);
    if (on) {
      ctx.camera.clearViewOffset(); selected = state.hero; title.textContent = heroes[selected].name;
      lastFrame = performance.now(); fit(); reveal(); measure(); room = 'common'; intro = 2; fade = 0; begin(); frame(0);
      ctx.scene.add(cast); failed.clear();
      for (const id of ids) friend.prepare(id);
      for (const key of ['dVlad','dDenis','dHall']) {
        const d = ctx.doors?.[key]; if (!d) continue;
        doors.set(d,d.k); d.set(d.k = 1);
      }
    } else {
      for (const [d,k] of doors) d.set(d.k = k);
      doors.clear(); cast.removeFromParent(); drag = null; veil.style.opacity = 0;
      for (const { f, tag } of actors.values()) { f.dispose(); tag.remove(); }
      actors.clear(); camera.clearViewOffset(); api.settled = false;
    }
    ctx.emit('lobbyLight', on ? camera : null);
  });
  reduced.onchange = () => { for (const a of actors.values()) { a.f.blink = 2; a.f.w.nod = 0; a.fresh = true; } };
  function draw(dt) {
    // Игровой dt ограничен 50 мс. На медленных устройствах камера идёт по реальному времени.
    const now = performance.now();
    let delta = (now - lastFrame) / 1000; lastFrame = now;
    if (selected !== state.hero) {
      delta = 0;
      selected = state.hero; intro = 0; begin(); title.textContent = heroes[selected].name;
      fit(); reveal(); measure();
    }
    frame(delta);
    for (const id of [selected, ...ids]) {
      if (actors.has(id) || failed.has(id) || !friend.prepare(id)) continue;
      try { add(id); } catch (e) { failed.add(id); console.warn('[lobby]', id, e.message); }
      break;
    }
    const taken = new Set(ctx.room?.on ? ctx.room.taken() : []);
    if (!$('pickRoom').hidden) for (const b of $('choices').querySelectorAll('button:disabled')) taken.add(b.dataset.hero);
    const labels = [];
    for (const [id,a] of actors) {
      const [where,s,pose] = layout[id], { f, tag } = a, S = f.S;
      tag.hidden = true;
      point.set(s.x,eye(id,s),s.z).project(camera);
      f.root.visible = where === room && point.z < 1 && point.z > -1 && Math.abs(point.x) < 1.65;
      if (!f.root.visible) {
        if (f.geo[1]) f.mesh.geometry = f.geo[1];
        continue;
      }
      const active = id === selected && intro <= 0;
      if (f.geo[1]) f.mesh.geometry = f.geo[ctx.lean || !active ? 1 : 0];
      if (a.fresh || !reduced.matches) {
        if (pose === 'work') {
          f.workPreview(s);
          S.twist += ((active ? -.31 : 0) - S.twist) * (a.fresh ? 1 : Math.min(1,dt * 7));
        }
        if (sofa.includes(s)) S.seatZ += ((active ? .075 : 0) - S.seatZ) * (a.fresh ? 1 : Math.min(1,dt * 6));
        if (active) S.look.copy(camera.position);
        else if (pose === 'work') { const [x,y,z] = friend.desks[id].see; S.look.set(x,Y+y,z); }
        else {
          const other = spots[id === 'tamara' ? 'danych' : id === 'romanych' ? 'yarik' :
            Math.sin(f.t * .58 + ids.indexOf(id)) > 0 ? 'tamara' : 'romanych'];
          S.look.set(other === spots[id] ? 5 : other.x,Y+1.25,other.z);
        }
        S.nod = active && !reduced.matches && elapsed < .55 ? .16 * Math.sin(elapsed * Math.PI / .55) : 0;
        f.pose(a.fresh ? .16 : dt,0,0); a.fresh = f.snap = false;
      }
      if (taken.has(id) && (id !== selected || !ctx.room?.on)) {
        const x = (1 + point.x) * innerWidth / 2 - box.left, y = (1 - point.y) * innerHeight / 2 - box.top;
        if (x < 0 || x > box.width || y < 0 || y > box.height) continue;
        tag.hidden = false; const half = tag.offsetWidth / 2;
        const left = T.MathUtils.clamp(x,half,box.width-half), height = tag.offsetHeight + 3;
        let top = Math.max(0,y - 58);
        while (labels.some(b => Math.abs(b.left - left) < b.half + half && Math.abs(b.top - top) < height)) top += height;
        if (top + height > box.height) { tag.hidden = true; continue; }
        labels.push({ left, top, half });
        tag.style.left = left + 'px'; tag.style.top = top + 'px';
      }
    }
    const hidden = [];
    for (const o of ctx.scene.children) if (o.visible && /^(friend|hero$|night:|igorek:|smoke:)/.test(o.name)) {
      hidden.push(o); o.visible = false;
    }
    try { ctx.renderLobby(); } finally { for (const o of hidden) o.visible = true; }
  }
}
