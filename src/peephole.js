// Дверной глазок: вид на площадку через выпуклую линзу и тот же вид на телефоне, как поток с самодельной камеры.
// Пока глазок открыт, основная сцена не рисуется. Площадка неподвижна: снимаем её в две текстуры по 512 px при открытии
// и когда меняется свет, а поворот взгляда и саму линзу считает шейдер.
const PHI = 1.2, WIDE = 5, NEAR = 1, SIZE = 512; // половина угла линзы, рад; тангенсы половины угла всей картины и резкой середины
const FW = 320, FH = 240, FPS = 12;          // поток с камеры

const LENS = `uniform sampler2D tWide,tNear; uniform vec2 uC,uShift,uTurn; uniform float uR,uNear,uOpen;
  const float PHI=${PHI.toFixed(3)}, TW=${WIDE.toFixed(2)}, TN=${NEAR.toFixed(2)};
  vec3 look(vec2 a){ vec3 v=vec3(a,1.); vec2 c=cos(uTurn), s=sin(uTurn);
    v.yz=vec2(v.y*c.y+v.z*s.y,v.z*c.y-v.y*s.y); v.xz=vec2(v.x*c.x+v.z*s.x,v.z*c.x-v.x*s.x); vec2 d=clamp(v.xy/max(v.z,.05),-TW*.995,TW*.995);
    vec3 w=texture2D(tWide,.5+.5*d/TW).rgb; float m=max(abs(d.x),abs(d.y))/TN;
    return uNear>.5&&m<1.?mix(texture2D(tNear,.5+.5*d/TN).rgb,w,smoothstep(.8,.98,m)):w; }
  void main(){ vec2 p=(gl_FragCoord.xy-uC)/uR-uShift; float r=length(p); vec2 e=p/max(r,1e-4), s=vec2(-e.y,e.x); vec3 c=vec3(0.);
    if(r<1.){ vec3 sum=vec3(0.); float edge=smoothstep(.4,1.,r), j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      // красный и синий преломляются по-разному, к краю резкость падает
      for(int i=0;i<12;i++){ float t=(float(i)+j)/6.-1.; vec3 w=vec3(max(t,0.),.75*(1.-abs(t)),max(-t,0.))+.06;
        float a=min(r*PHI*(1.+t*(.004+.022*edge)),PHI*.999); vec2 d=e*tan(a)+s*sin(t*11.+j*6.)*.05*edge*tan(a); c+=min(look(d),vec3(12.))*w; sum+=w; }
      c/=sum; c*=1.-.93*smoothstep(.62,1.,r); }
    float rim=smoothstep(.985,1.,r); c=mix(c,vec3(.0035,.0028,.0022),rim);
    c+=vec3(.05,.036,.02)*exp(-pow((r-1.035)/.012,2.))*(.35+.65*max(0.,dot(e,vec2(-.5,.86)))); // латунный ободок
    float lid=1.-smoothstep(uOpen*1.25-.2,uOpen*1.25,r); gl_FragColor=vec4(c*lid*1.6,1.); // глаз привыкает к полутьме подъезда
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const PHONE = `uniform sampler2D tFeed,tBack; uniform vec4 uScr,uImg; uniform vec2 uRes; uniform float uN;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+fract(uN*.071)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){ vec2 f=gl_FragCoord.xy, u=(f-uImg.xy)/uImg.zw, v=(f-uScr.xy)/uScr.zw;
    if(any(greaterThan(abs(v-.5),vec2(.5)))){ gl_FragColor=vec4(texture2D(tBack,f/uRes).rgb*.75,1.); return; }
    if(any(greaterThan(abs(u-.5),vec2(.5)))){ gl_FragColor=vec4(.015,.015,.018,1.); return; }
    const vec2 R=vec2(${FW}.,${FH}.); vec2 g=(floor(u*R/8.)+.5)*8./R;
    gl_FragColor=vec4(texture2D(tFeed,u).rgb*1.15,1.);
    #include <tonemapping_fragment>
    vec3 c=gl_FragColor.rgb; gl_FragColor=vec4(texture2D(tFeed,g).rgb*1.15,1.);
    #include <tonemapping_fragment>
    vec3 b=gl_FragColor.rgb; const vec3 L=vec3(.3,.59,.11); float y=dot(c,L); c=y+mix(c-y,b-dot(b,L),.75)*.7;  // цвет хранится крупными клетками, как в сжатом кадре
    gl_FragColor=vec4(max(c,0.),1.);
    #include <colorspace_fragment>
    c=gl_FragColor.rgb; vec2 px=floor(u*R); float dark=1.-dot(c,L);
    c+=(h(px)-.5)*(.05+.09*dark)+(h(vec2(px.y,3.))-.5)*.018; c=mix(c,floor(c*28.+.5)/28.,.6);
    c=(c-.5)*1.08+.5; c=c*vec3(.97,1.,.965)+vec3(.012,.022,.028); gl_FragColor=vec4(c,1.);
  }`;

export default function (ctx) {
  const { THREE, PLAN, scene, camera, renderer, state } = ctx, p = ctx.player, door = ctx.doors?.entry;
  if (!p || !door) return;
  const o = PLAN.OPENINGS.find(q => q.id === 'entry'), z = (o.u[0] + o.u[1]) / 2, y = PLAN.YF + 1.504, xOut = door.g.position.x;

  // ---------- второй рендер ----------
  const cams = [WIDE, NEAR].map(k => { const c = new THREE.PerspectiveCamera(Math.atan(k) * 360 / Math.PI, 1, .02, 300); c.position.set(xOut - .03, y, z); c.rotation.y = Math.PI / 2; return c; });
  const eye = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const stage = new THREE.Scene(); stage.add(quad);
  const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader });
  const U = v => ({ value: v }), V2 = () => U(new THREE.Vector2()), V4 = () => U(new THREE.Vector4());
  const lens = mat(LENS, { tWide: U(null), tNear: U(null), uC: V2(), uShift: V2(), uTurn: V2(), uR: U(1), uNear: U(0), uOpen: U(0) });
  const phone = mat(PHONE, { tFeed: U(null), tBack: U(null), uScr: V4(), uImg: V4(), uRes: V2(), uN: U(0) });
  let T = null;                              // текстуры живут, только пока глазок открыт
  const target = (w, h, samples) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: !!samples });
  const make = () => { T = { wide: target(SIZE, SIZE, 4), near: target(SIZE, SIZE, 4), feed: target(FW, FH, 0) };
    lens.uniforms.tWide.value = T.wide.texture; lens.uniforms.tNear.value = T.near.texture; phone.uniforms.tFeed.value = T.feed.texture; };
  const draw = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(stage, eye); };
  const shot = (t, c) => { renderer.setRenderTarget(t); renderer.render(scene, c); };

  // ---------- экран ----------
  document.body.insertAdjacentHTML('beforeend', `<section id="peep" role="dialog" aria-label="Door peephole" hidden>
    <div class="phone" hidden><div class="pic"><time></time></div></div>
    <div class="bar"><button type="button" class="swap"></button><button type="button" class="shut"></button></div></section>`);
  const box = document.getElementById('peep'), $ = s => box.querySelector(s), body = $('.phone'), pic = $('.pic'), clock = $('time');
  const back = document.createElement('canvas'), pen = back.getContext('2d'), backT = new THREE.CanvasTexture(back); phone.uniforms.tBack.value = backT;
  const size = new THREE.Vector2(), keep = new THREE.Vector3(), aim = { x: 0, y: 0, tx: 0, ty: 0 };
  let mode = '', open = 0, age = 0, next = 0, wait = 0, frame = 0, down = null;
  const key = (k, t) => `<kbd class="for-mouse">${k}</kbd>${t}`;
  function setMode(m) {
    mode = m; wait = 0; const ph = m === 'phone'; body.hidden = !ph;
    $('.swap').innerHTML = ph ? 'Look through the peephole' : key('E', 'See it on the phone'); $('.shut').innerHTML = key(ph ? 'E' : 'Esc', 'Close');
  }
  function show() {
    if (mode || !p.active || p.paused) return;
    keep.copy(camera.position); make(); inner(); // последний кадр прихожей станет размытым фоном за телефоном
    const el = renderer.domElement; back.width = 40; back.height = Math.max(8, Math.round(40 * el.height / el.width)); pen.filter = 'blur(1px)'; pen.drawImage(el, 0, 0, back.width, back.height); backT.dispose(); backT.needsUpdate = true;
    p.pause('peephole'); document.documentElement.classList.add('peeping'); box.hidden = false;
    open = age = next = 0; aim.x = aim.y = aim.tx = aim.ty = 0; down = null; setMode('lens');
  }
  function hide() {
    if (!mode) return;
    mode = ''; box.hidden = true; document.documentElement.classList.remove('peeping');
    camera.position.copy(keep); for (const k in T) T[k].dispose(); T = null; // свет сразу пересчитается под квартиру
    if (box.contains(document.activeElement)) document.activeElement.blur();
    p.resume('peephole');
  }
  const swap = () => setMode(mode === 'lens' ? 'phone' : 'lens');
  $('.swap').addEventListener('click', e => { e.currentTarget.blur(); swap(); });
  $('.shut').addEventListener('click', hide);
  box.addEventListener('pointerdown', e => { down = e.target.closest('button') ? null : { x: e.clientX, y: e.clientY }; });
  box.addEventListener('pointermove', e => { aim.tx = e.clientX / innerWidth * 2 - 1; aim.ty = e.clientY / innerHeight * 2 - 1; });
  box.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) swap(); down = null; });
  addEventListener('keydown', e => {          // пока смотрим в глазок, клавиши только его: меню не откроется
    if (!mode || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    if (e.code === 'Tab' || /^(Enter|Space)$/.test(e.code) && document.activeElement?.closest?.('#peep button')) return;
    e.preventDefault(); if (e.repeat) return;
    if (e.code === 'Escape') hide(); else if (e.code === 'KeyE') mode === 'lens' ? swap() : hide();
  }, true);

  // aim: взгляд должен пройти не дальше 15 см от глазка, иначе подсказка остаётся у двери
  ctx.interactables.push({ pos: new THREE.Vector3(xOut + .05, y, z), r: 1.5, aim: .15, label: () => 'Look through the peephole', act: show, get off() { return door.k > .01 || p.x < xOut; } });

  // ---------- лампа на площадке: плафон нарисован в house.js, вечером и ночью он горит ----------
  const lamp = { pos: [0, PLAN.YF + PLAN.H - .16, 5.78], color: '#ffd7a0', power: .9, room: 'stair', size: .2, on: false }; (ctx.lightQueue ??= []).push(lamp);
  const dusk = () => { const h = (state.hour % 24 + 24) % 24, on = h < 7 || h >= 19; if (on !== lamp.on) lamp.set ? lamp.set({ on }) : lamp.on = on; next = Math.min(next, age); };
  ctx.on('state', dusk); dusk();

  // ---------- кадр ----------
  let warm = false;
  ctx.updaters.push(dt => {
    if (!mode) { // на низком качестве шейдеры для текстуры другие: собираем заранее, когда подошли к двери
      if (!warm && p.active && ctx.quality === 'low' && Math.abs(p.y - PLAN.YF) < .3 && Math.hypot(p.x - xOut, p.z - z) < 3) {
        warm = true; const t = target(8, 8, 4); renderer.setRenderTarget(t); try { renderer.compile(scene, cams[0]); } finally { renderer.setRenderTarget(null); t.dispose(); }
      }
      return;
    }
    open = Math.min(1, open + dt / .45); wait -= dt; const k = 1 - Math.exp(-dt * 7);
    aim.x += (aim.tx - aim.x) * k; aim.y += (aim.ty - aim.y) * k;
    age += dt;
    camera.position.set(0, y, z);            // light.js по этой точке настраивает солнце и яркость под подъезд
  });
  const inner = ctx.renderFrame, rect = (u, e, k) => { const r = e.getBoundingClientRect(); u.value.set((r.left + e.clientLeft) * k, size.y - (r.top + e.clientTop + e.clientHeight) * k, e.clientWidth * k, e.clientHeight * k); };
  ctx.renderFrame = () => {
    if (!mode) return inner();
    if (ctx.lightBaked === false) inner();   // свет ещё досчитывается порциями внутри обычного кадра
    renderer.getDrawingBufferSize(size); const u = lens.uniforms, ph = mode === 'phone';
    // первую секунду переснимаем часто: солнце, лампа и яркость ещё подстраиваются под подъезд
    if (age >= next || ctx.patrol?.state === 'door' && next === Infinity || renderer.shadowMap.needsUpdate) { next = age < 1.5 ? age + .15 : ctx.patrol?.state === 'door' ? age + .12 : Infinity; shot(T.wide, cams[0]); shot(T.near, cams[1]); }
    if (!ph) {
      u.uNear.value = 1; u.uTurn.value.set(aim.x * .15, -aim.y * .1);
      const px = size.y / innerHeight, r = Math.min(innerWidth * .46, innerHeight * .5 - 58); // снизу место кнопкам
      u.uC.value.set(size.x / 2, size.y / 2 + 32 * px); u.uR.value = r * px; u.uShift.value.set(aim.x * .03, -aim.y * .03); u.uOpen.value = 1 - (1 - open) ** 3;
      draw(lens, null);
    } else {
      if (wait <= 0) { wait = Math.max(wait + 1 / FPS, 0); frame++;
        u.uNear.value = 0; u.uTurn.value.set(0, 0); u.uOpen.value = 1; u.uShift.value.set(0, 0); u.uC.value.set(FW / 2, FH / 2); u.uR.value = FH * .6; draw(lens, T.feed);
        const s = Math.floor(((state.hour % 24 + 24) % 24) * 3600), n = v => String(v).padStart(2, '0'), t = `${n(s / 3600 | 0)}:${n((s / 60 | 0) % 60)}:${n(state.pace > 0 ? s % 60 : new Date().getSeconds())}`; if (clock.textContent !== t) clock.textContent = t; }
      const v = phone.uniforms, k = size.y / innerHeight; v.uRes.value.copy(size); v.uN.value = frame % 997; rect(v.uScr, body, k); rect(v.uImg, pic, k); draw(phone, null);
    }
    renderer.setRenderTarget(null);
  };
  ctx.peephole = { show, hide };
}
