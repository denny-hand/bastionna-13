// На обложке прозрачный кадр поверх фотографии. Размер сцены задаёт сетка меню.
export default function lobby(ctx) {
  if (!ctx.uiReady || !ctx.friend?.preview) return;
  const { THREE: T, renderer: gl, state, heroes, friend } = ctx;
  const $ = id => document.getElementById(id), cover = $('cover'), who = $('who'), turn = $('turn');
  const title = $('stage').querySelector('h2'), radios = [...who.querySelectorAll('input')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new T.Scene(), camera = new T.OrthographicCamera(), close = new T.OrthographicCamera(-.184, .184, .184, -.184, .01, 10);
  function light(color, power, x, y, z) {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(x, y, z); scene.add(lamp);
  }
  light(0xffdec1, 3.4, -2, 2, 4);
  for (const x of [-4, 4]) light(0xff528b, 10, x, 1, -3);
  scene.add(new T.HemisphereLight(0xffeee4, 0xc47a70, 1.85));
  const cast = new T.Group(), portraits = new Map(), actors = new Map();
  scene.add(cast);
  const pad = document.createElement('canvas');
  pad.width = pad.height = 96;
  const ink = pad.getContext('2d'), fade = ink.createRadialGradient(48, 48, 0, 48, 48, 48);
  fade.addColorStop(0, '#100616ff'); fade.addColorStop(.33, '#220e1ef5');
  fade.addColorStop(.77, '#b2576390'); fade.addColorStop(.8, '#efa079a0');
  fade.addColorStop(.83, '#41182abc'); fade.addColorStop(1, '#41182a00');
  ink.fillStyle = fade; ink.fillRect(0, 0, 96, 96);
  const shadow = new T.SpriteMaterial({ map: new T.CanvasTexture(pad), depthWrite: false });
  let angle = 0, selected, drag, ease = 0, box;
  const api = ctx.lobby = {
    get hero() { return state.hero; },
    get portraitsReady() { return portraits.size === radios.length; },
    get portraits() { return portraits.size; },
    rendering: false, draw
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
    turn.setPointerCapture(e.pointerId); drag = { x: e.clientX, angle };
  };
  turn.onpointermove = e => {
    if (drag && turn.hasPointerCapture(e.pointerId)) angle = drag.angle + (e.clientX - drag.x) * .017;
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

  // Копируем маленький участок буфера до отрисовки основного портрета в этом же кадре.
  function portrait() {
    const r = radios.find(r => !portraits.has(r.value) && friend.prepare(r.value));
    if (!r) return;
    const id = r.value, live = actors.get(id)?.f, f = live || friend.preview(id, .55);
    const parent = f.root.parent, size = Math.min(320, Math.ceil(130 * devicePixelRatio)), side = size / gl.getPixelRatio();
    const viewport = gl.getViewport(new T.Vector4()), scissor = gl.getScissor(new T.Vector4()), test = gl.getScissorTest();
    cast.visible = false; scene.add(f.root);
    try {
      const y = heroes[id].height - .155;
      close.position.set(1.65, y + .09, 2.5); close.lookAt(0, y, 0);
      gl.toneMappingExposure = 1.16;
      gl.setViewport(0, 0, side, side); gl.setScissor(0, 0, side, side); gl.setScissorTest(true);
      gl.render(scene, close);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - size, size, size, 0, 0, size, size);
      const img = new Image(); img.alt = ''; img.src = c.toDataURL(); img.draggable = false;
      portraits.set(id, img); r.nextElementSibling.prepend(img);
      $('choices').querySelectorAll('button').forEach(decorate);
    } finally {
      gl.toneMappingExposure = 1; gl.setViewport(viewport); gl.setScissor(scissor); gl.setScissorTest(test);
      cast.visible = true;
      if (parent) parent.add(f.root); else f.dispose();
    }
  }

  function drop(id, a) {
    a.spot.removeFromParent(); a.f.dispose(); a.group.removeFromParent(); a.tag.remove(); actors.delete(id);
  }
  // Поворот плеч, опорная сторона и положения кистей (слева и справа у героя).
  const poses = {
    denis:    [.22,  1, 'pocket', 'low'],    // рука у кармана
    vlados:   [-.19,-1, 'heart', 'hip'],     // ладонь у сердца
    romanych: [-.14, 1, 'over', 'under'],    // скрестил руки
    danych:   [.18, -1, 'hip', 'hip'],       // обе руки на поясе
    natusha:  [-.2,  1, 'palm', 'palm'],     // ладони вместе
    yarik:    [.14, -1, 'belt', 'pocket'],   // придерживает ремень
    tamara:   [-.24,-1, 'low', 'hip'],       // локоть в сторону
    natasha:  [.16,  1, 'belt', 'rest']      // кисть поверх запястья
  };
  // Запястье и направление пальцев относительно корпуса, в координатах Figure.
  const hands = {
    pocket: [.17,.94,.135,-.25,-1,0], low: [.25,.865,.09,-.1,-1,.15],
    heart: [.075,1.29,.205,-1,.55,0], hip: [.207,1.015,.082,-.36,-1,.66],
    over: [-.065,1.255,.26,-1,.26,-.32], under: [-.06,1.115,.23,-1,.2,-.2],
    palm: [.046,1.125,.26,-.06,.9,.48], belt: [.09,1.015,.19,-.84,-.55,0],
    rest: [.015,1.065,.244,-1,-.35,0]
  };
  const up = new T.Vector3(0,1,0);
  let mx = 0, my = 0;
  cover.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = .5 - e.clientY / innerHeight; }
  });
  function stand(f, id) {
    const [twist, side, ...arms] = poses[id], S = f.S;
    S.twist = twist; S.look = new T.Vector3(.32, 1.63 * f.k, 2);
    S.feet = [1,-1].map(s => s === side ? [s * .035, -.165] : [s * .185, .035]);
    S.arms = arms.map((name, i) => {
      const [x,y,z,dx,dy,dz] = hands[name], s = i ? -1 : 1;
      const v = (x,y,z) => new T.Vector3(s*x,y,z).applyAxisAngle(up, twist);
      const q = f.hand(i, v(dx,dy,dz).normalize(), name === 'palm' || name === 'low' ? v(-1,0,0) : v(-.3,0,-1), new T.Quaternion());
      const front = name === 'hip' ? v(-.75,0,.72) : v(-.64,1,.12);
      return { key: name, p: v(x,y,z), q, front, curl: .22 };
    });
    f.t = .05; f.snap = true; f.place(0,0,0,0); f.pose(.15,0,0);
  }

  function add(id, main) {
    const f = friend.preview(id, main && !ctx.lean ? 1 : .6);
    if (!f) return;
    stand(f, id);
    const group = new T.Group(), spot = new T.Sprite(shadow), tag = document.createElement('b');
    group.add(f.root); cast.add(group, spot);
    tag.textContent = heroes[id].name; tag.hidden = true; turn.append(tag);
    actors.set(id, { f, group, tag, spot });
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
    Object.assign(camera, { left: 0, right: innerWidth, top: innerHeight, bottom: 0, near: 1, far: 6000 });
    camera.position.z = 3000; camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => { if (api.rendering) measure(); }).observe(turn);
  new ResizeObserver(() => { if (api.rendering && !who.hidden) { fit(); edges(); } }).observe(who);
  function reveal() {
    who.querySelector(':checked')?.closest('label').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  ctx.on('resize', () => { if (api.rendering) { fit(); measure(); reveal(); } });
  ctx.on('cover', on => {
    api.rendering = on;
    document.body.classList.toggle('inLobby', on);
    if (on) { selected = null; measure(); }
    else { for (const [id, a] of actors) drop(id, a); drag = null; }
  });

  reduced.onchange = () => {
    if (reduced.matches) for (const [id, a] of actors) {
      a.f.S.nod = a.f.w.nod = 0; a.f.blink = 2;
      stand(a.f, id);
    }
  };
  function draw(dt) {
    if (reduced.matches) ease = 0;
    const id = state.hero;
    if (selected !== id) {
      selected = id; angle = -.15; ease = reduced.matches ? 0 : 1;
      title.textContent = heroes[id].name;
      fit();
      reveal();
      measure();
    }
    const { width: w, height: h, left, bottom } = box;
    const others = ctx.room?.on ? ctx.room.taken().filter(k => k !== id).slice(0, 3) : [];
    const ids = [id, ...others];
    turn.classList.toggle('party', others.length > 0);
    for (const [k, a] of actors) if (!ids.includes(k)) drop(k, a);
    let built = false;
    for (const [i, k] of ids.entries()) {
      if (!actors.has(k) && !built) { add(k, !i); built = actors.has(k); }
      const a = actors.get(k);
      if (!a) continue;
      const { group, f, tag } = a;
      const scale = Math.min(h * .9, w * (others.length ? 1.04 : 1.65)) / heroes[k].height;
      const x = w / 2 + [0, -.205, .235, -.405][i] * Math.min(w, h * 1.85);
      const y = h * (i ? .15 : .05);
      const s = scale * (i ? i === 3 ? .59 : .7 : 1 - ease * .055);
      group.scale.setScalar(s);
      group.position.set(left + x, innerHeight - bottom + y, -i * s);
      a.spot.position.copy(group.position); a.spot.position.z -= .5 * s;
      a.spot.scale.set(1.22 * s, .19 * s, 1);
      group.rotation.y = i ? (i === 2 ? -.25 : .25) : angle + ease * .35;
      if (!reduced.matches) {
        const glance = Math.max(0, Math.sin(f.t * .84) - .73) * 2;
        f.S.look.set(.32 + mx * 1.45 + (mx || my ? 0 : glance), 1.63 * f.k + my * .85, 2);
        f.S.nod = !i && f.t < .76 ? .24 * Math.sin((f.t - .2) * Math.PI / .56) : 0;
        f.pose(dt, 0, 0);
      }
      tag.hidden = !i;
      if (i) { tag.style.left = x + 'px'; tag.style.bottom = y + s * heroes[k].height + 6 + 'px'; }
    }
    ease = reduced.matches ? 0 : ease * Math.exp(-dt * 16);
    const exposure = gl.toneMappingExposure, alpha = gl.getClearAlpha(), dirty = gl.shadowMap.needsUpdate;
    try {
      gl.toneMappingExposure = 1; gl.setClearAlpha(0); gl.shadowMap.needsUpdate = false;
      if (!built && !api.portraitsReady) portrait();
      gl.render(scene, camera);
    } finally {
      gl.toneMappingExposure = exposure; gl.setClearAlpha(alpha); gl.shadowMap.needsUpdate = dirty;
    }
  }
}
