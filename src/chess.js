import { game, fen, color, king, uci } from './chess-rules.js';

const X = 5.98, Z = 3.22, CELL = .041, TOP = .507;
const sideName = t => t === 'w' ? 'White' : 'Black';
const opposite = t => t === 'w' ? 'b' : 'w';
const codeOK = s => typeof s === 'string' && s.length <= 5 && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s);
const results = ['', 'Draw agreed', 'White resigned', 'Black resigned'];

// Надёжный упорядоченный канал комнаты. Только при входе передаём всю партию.
// Ревизия растёт и при смене мест, и при перезапуске, даже если номер хода тот же.
function match(ctx, changed) {
  const room = ctx.room, online = () => !!room?.on;
  let board, players, revision, draw, result, history, solo;
  function reset() { board = game(); draw = ''; result = ''; history = []; }
  function init() { reset(); players = { w: '', b: '' }; revision = room?.mode === 'join' ? -1 : 0; }
  init();
  const side = h => h && players.w === h ? 'w' : h && players.b === h ? 'b' : '';
  const mine = () => online() ? side(room.me) : board.g.turn;
  const packet = data => [revision, players.w, players.b, draw, result, data];
  function publish(action = '') {
    revision++;
    if (online()) room.chess(packet(action));
    changed(codeOK(action));
    return true;
  }
  function release(h) {
    const t = side(h); if (!t || room?.mode !== 'host') return;
    players[t] = ''; draw = ''; publish();
  }
  function request(h, d) {
    if (room?.mode === 'join' || !Array.isArray(d) || d.length !== 2 || d[0] !== revision) return false;
    const a = d[1], t = online() ? side(h) : board.g.turn;
    if (typeof a !== 'string' || a.length > 8) return false;
    if (a === 'w' || a === 'b') {
      if (!online() || !room.taken().includes(h) || t || players[a]) return false;
      players[a] = h; return publish();
    }
    if (!t) return false;
    if (a === 'new' && (board.over || !online())) { reset(); return publish('new'); }
    if (board.over || online() && (!players.w || !players.b)) return false;
    if (a === 'resign') board.over = result = sideName(t) + ' resigned';
    else if (a === 'offer' && !draw) draw = t;
    else if (a === 'accept' && draw && (draw !== t || !online())) board.over = result = 'Draw agreed';
    else if (a === 'decline' && draw) draw = '';
    else if (codeOK(a) && t === board.g.turn && board.move(a)) {
      if (draw !== t || !online() || board.over) draw = '';
      history.push(a); return publish(a);
    } else return false;
    if (board.over) draw = '';
    return publish();
  }
  function send(action) {
    if (revision < 0) return false;
    const d = [revision, action];
    if (room?.mode === 'join') { room.chess(d); return true; }
    return request(room?.me, d);
  }
  function receive(d, first) {
    if (room?.mode !== 'join' || !Array.isArray(d) || d.length !== 6 || first !== (revision === -1)) return;
    const [n,w,b,offer,end,data] = d, heroes = room.taken();
    if (!Number.isSafeInteger(n) || n < 0 || !first && n !== revision + 1 ||
        ![w,b].every(h => h === '' || heroes.includes(h)) || w && w === b ||
        !['','w','b'].includes(offer) || !results.includes(end)) return;
    let moved = false;
    if (first) {
      // До 96 ходов пешек и 30 взятий, между ними меньше ста полуходов.
      if (!Array.isArray(data) || data.length > 12800 || !data.every(codeOK)) return;
      const fresh = game(); for (const s of data) if (!fresh.move(s)) return;
      board = fresh;
    } else if (data === 'new') reset();
    else if (data !== '') { if (!codeOK(data) || !board.move(data)) return; moved = true; }
    players = { w, b }; revision = n; draw = offer; result = end;
    if (end) board.over = end;
    changed(moved);
  }
  function switchRoom(on) {
    if (on) { solo = { board, history, draw, result }; init(); }
    else { init(); if (solo) ({ board, history, draw, result } = solo); solo = null; }
    changed(false);
  }
  const canMove = () => !board.over && mine() === board.g.turn && (!online() || !!(players.w && players.b));
  return { request, release, receive, switchRoom, snapshot: () => packet(history.slice()), mine, online, send, canMove,
    move: s => canMove() && codeOK(s) && board.moves.some(m => uci(m) === s) && send(s),
    get board() { return board; }, get fen() { return fen(board.g); }, get turn() { return board.g.turn; },
    get players() { return { ...players }; }, get over() { return board.over; }, get draw() { return draw; } };
}

const xAt = i => ((i & 7) - 3.5) * CELL, zAt = i => (3.5 - (i >> 3)) * CELL;
// Контуры в сетке 40×40. Общая подставка и отдельные детали внутри силуэта.
const icons = {
  p: ['M11 31Q16 26 16 20C7 13 14 5 20 5S33 13 24 20Q24 26 29 31Z','M15 21H25'],
  r: ['M10 31L13 16L8 13V5H14V9H17V5H23V9H26V5H32V13L27 16L30 31Z','M13 16H27M11 28H29'],
  n: ['M8 31Q8 16 19 10L18 4L24 8L29 5L28 12L35 21L31 25L23 21L20 31Z','M12 24Q14 16 20 13M25 14L26 15M30 20L31 21'],
  b: ['M9 31Q11 27 16 24Q5 18 17 9C14 2 26 2 23 9L26 12L20 19L28 14Q34 20 24 24Q29 27 31 31Z','M15 24H25M13 28H27'],
  q: ['M10 31L12 25L5 10L14 17L13 7L18 15L20 4L23 15L28 7L27 17L35 10L28 25L30 31Z','M12 24Q20 21 28 24M12 27H28'],
  k: ['M11 31L12 25C-1 12 11 8 18 15V10H14V6H18V3H22V6H26V10H22V15C29 8 41 12 28 25L29 31Z','M20 15V23M12 25Q20 21 28 25M12 28H28']
};
function drawIcon(g,p,x,y,size) {
  const white = color(p)==='w', [body,lines] = icons[p.toLowerCase()];
  g.save(); g.translate(x-size/2,y-size/2); g.scale(size/40,size/40);
  g.fillStyle = white ? '#fff6db' : '#291c19'; g.strokeStyle = white ? '#291c19' : '#fff2d4';
  g.lineJoin = g.lineCap = 'round'; g.lineWidth = 2;
  for (const path of [body,'M10 31H30L34 36H6Z']) {
    const q = new Path2D(path); g.fill(q); g.stroke(q);
  }
  g.lineWidth = 1.6; g.stroke(new Path2D(lines)); g.restore();
}

function table(ctx) {
  const { THREE: T, Batch, mats } = ctx, root = new T.Group(), wood = new Batch();
  root.name = 'chess'; root.position.set(X, ctx.PLAN.YF + TOP, Z); ctx.scene.add(root);
  wood.box(-.178,-.017,-.178,.178,-.003,.178,'#69371f');
  wood.box(-.176,-.003,-.176,.176,-.001,.176,'#a86739');
  wood.box(-.166,-.001,-.166,.166,-.0005,.166,'#efbf73');
  for (let i = 0; i < 64; i++) {
    const x = xAt(i), z = zAt(i), h = CELL / 2;
    const light = ((i & 7) + (i >> 3)) % 2;
    wood.box(x-h,-.0005,z-h,x+h,0,z+h, light ? '#edc893' : '#8a5a38');
    // Тонкие волокна шпона, в том же меше, без карты текстуры.
    for (let j = 0; j < 5; j++) {
      const v = z + (j-2)*.007 + .002*Math.sin(i*11+j), u = v + .001*Math.cos(i+j);
      const a = x-.018, b = x+.018;
      wood.quad([a,.00004,v],[a,.00004,v+.0005],[b,.00004,u+.0002],[b,.00004,u],[0,1,0], light ? '#dfb57e' : '#794026');
    }
  }
  const base = wood.mesh(mats.paint, false); root.add(base);
  // Локальное освещение только в режиме игры. Не добавляем источники света в комнату.
  const lit = new T.MeshBasicMaterial({ vertexColors:true, toneMapped:false });
  const carved = new T.MeshBasicMaterial({ vertexColors:true, toneMapped:false });
  carved.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 chessNormal;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mat3 m = mat3(instanceMatrix);
      chessNormal = normalMatrix * m * (normal / vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
    `);
    shader.fragmentShader = 'varying vec3 chessNormal;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 n = normalize(chessNormal);
      float sheen = pow(max(dot(n, normalize(vec3(-.4,.55,1.))),0.),18.);
      diffuseColor.rgb = diffuseColor.rgb * (.76 + .38*n.y - .18*n.x) + vec3(.38,.31,.22)*sheen + .09*pow(1.-abs(n.z),3.);
    `);
  };
  const matrix = new T.Matrix4(), tint = new T.Color(), sets = {};
  // Профили токарных деталей в миллиметрах. По одному пакету на тип, включая превращения.
  for (const type of 'pnbrqk') {
    const part = new Batch(), h = { p: 19, n: 18, b: 30, r: 25, q: 36, k: 38 }[type];
    const profile = [[0,0],[14,0],[14,3],[12,5],[13,7],[9,9],[6,h-5],[10,h-3],[10,h],[0,h]];
    part.geo(new T.LatheGeometry(profile.map(q => new T.Vector2(...q)), 16), matrix.identity());
    const bead = (y,r,sy=1) => part.geo(new T.SphereGeometry(r,12,8).scale(1,sy,1).translate(0,y,0), matrix.identity());
    part.geo(new T.TorusGeometry(12,.75,5,16).rotateX(Math.PI/2).translate(0,5,0), matrix.identity(), '#bc9964');
    if (type === 'p') bead(25,8);
    if (type === 'b') {
      const cap = new T.Shape();
      cap.moveTo(-5,30); cap.bezierCurveTo(-16,38,-6,47,0,54);
      cap.lineTo(5,48); cap.lineTo(-2,37); cap.lineTo(8,44);
      cap.quadraticCurveTo(13,35,5,30);
      part.geo(new T.ExtrudeGeometry(cap,{depth:10,bevelSize:.4,bevelThickness:1}).translate(0,0,-5),matrix.identity());
      bead(55,2.5);
    }
    if (type === 'k') { bead(42,9,.7); part.box(-2,46,-2,2,65,2); part.box(-10,54,-2,10,59,2); }
    if (type === 'n') {
      const shape = new T.Shape(); shape.moveTo(-10,17);
      for (const [x,y] of [[-12,30],[-8,39],[-2,43],[-3,50],[4,45],[8,48],[8,41],[16,32],[13,27],[4,31],[2,25],[6,17]]) shape.lineTo(x,y);
      part.geo(new T.ExtrudeGeometry(shape,{ depth: 10, bevelSize: 1, bevelThickness: 1, bevelSegments: 1 }).translate(0,0,-5), matrix.identity());
    }
    if (type === 'q' || type === 'r') {
      const y = h + 8;
      part.geo(new T.CylinderGeometry(12,9,8,16).translate(0,h+4,0), matrix.identity());
      for (let j = 0; j < 6; j++) {
        const tooth = type === 'q' ? new T.ConeGeometry(4,15,6) : new T.BoxGeometry(6,8,6);
        part.geo(tooth.translate(0,y+4,10).rotateY(j*Math.PI/3), matrix.identity());
      }
      if (type === 'q') bead(y+6,5);
    }
    const set = sets[type] = new T.InstancedMesh(part.mesh(mats.paint).geometry, mats.paint, 20);
    set.cells = []; set.boundingSphere = new T.Sphere(new T.Vector3(), .45); root.add(set);
  }
  const marks = new T.InstancedMesh(new T.PlaneGeometry(CELL*.96,CELL*.96).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({ transparent: true, opacity: .68, depthWrite: false }), 64);
  marks.boundingSphere = new T.Sphere(new T.Vector3(), .25); root.add(marks);
  function highlight(colors) {
    marks.count = 0;
    for (const [i,c] of colors) {
      marks.setMatrixAt(marks.count, matrix.makeTranslation(xAt(i),.00025,zAt(i)));
      marks.setColorAt(marks.count++, tint.set(c));
    }
    marks.instanceMatrix.needsUpdate = true;
    if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
  }
  let pieces = [], time = 1, flat = false;
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), point = new T.Vector3();
  canvas.id = 'chessIcons';
  function mode(active, top = false) {
    flat = top; canvas.hidden = !flat;
    base.material = active ? lit : mats.paint;
    for (const set of Object.values(sets)) set.material = active ? carved : mats.paint;
    if (flat) {
      canvas.width = innerWidth*2; canvas.height = innerHeight*2;
      pen.scale(2,2);
    }
    render(time*time*(3-2*time));
  }
  function pick(ray) {
    const hit = ray.intersectObjects(Object.values(sets),false)[0];
    return hit?.object.cells[hit.instanceId];
  }
  function render(k) {
    for (const set of Object.values(sets)) set.count = 0;
    if (flat) pen.clearRect(0,0,innerWidth,innerHeight);
    for (const { p,x,y,z,from,i } of pieces) {
      const set = sets[p.toLowerCase()], white = color(p) === 'w';
      if (flat && i != null) {
        const a = from ?? i;
        point.set(xAt(a)*(1-k)+x*k,0,zAt(a)*(1-k)+z*k).add(root.position).project(ctx.camera);
        const size = CELL * ctx.camera.projectionMatrix.elements[5]*innerHeight/(2*1.36);
        drawIcon(pen,p,(1+point.x)*innerWidth/2,(1-point.y)*innerHeight/2,size);
        continue;
      }
      set.cells[set.count] = i;
      const scale = white ? .00088 : -.00088;
      matrix.makeScale(scale,.00056,scale);
      if (from != null && k < 1) matrix.setPosition(xAt(from)*(1-k)+x*k,y*k+.073*Math.sin(Math.PI*k),zAt(from)*(1-k)+z*k);
      else matrix.setPosition(x,y,z);
      set.setMatrixAt(set.count, matrix); set.setColorAt(set.count++,tint.set(white ? '#fff0ca' : '#3a2a22'));
    }
    for (const set of Object.values(sets)) if (set.count) {
      set.instanceMatrix.needsUpdate = true; set.instanceColor.needsUpdate = true;
    }
  }
  function arrange(board, moved) {
    const m = moved && board.last, captured = m && pieces.some(o => o.i === m.take);
    pieces = [];
    board.g.b.forEach((p,i) => {
      if (!p) return;
      const from = !m ? null : i === m.z ? m.a : m.rook != null && i === (m.a+m.z)/2 ? m.rook : null;
      pieces.push({ p,i,x:xAt(i),y:0,z:zAt(i),from });
    });
    const count = { w: 0, b: 0 };
    board.captured.forEach((p,i) => {
      const j = count[color(p)]++;
      pieces.push({ p, x:(color(p)==='w' ? 1 : -1)*.207, y:-.017, z:-.164+j*.034,
        from: captured && i === board.captured.length-1 ? m.take : null });
    });
    time = m ? 0 : 1; render(time);
    if (m) ctx.sound?.play?.(captured ? 'latch' : 'click', { pos: [X,root.position.y,Z], gain:.23, rate:captured ? .85 : .64 });
  }
  return { root, arrange, highlight, mode, canvas, pick, get moving() { return time < 1; }, tick(dt) {
    time = Math.min(1,time+dt*3.8); render(time*time*(3-2*time));
  } };
}

export default function chess(ctx) {
  const { THREE: T, camera, renderer, player: p, sit, room } = ctx, model = table(ctx);
  const matchState = ctx.chess = match(ctx, changed);
  const pos = model.root.position, ray = new T.Raycaster(), hit = new T.Vector3();
  const plane = new T.Plane(new T.Vector3(0,1,0),-pos.y);
  let open = false, seated = null, selected = -1, cursor = -1, choices = null, confirm = false, facing = 'w';
  const ui = document.createElement('section');
  ui.id = 'chess'; ui.hidden = true; ui.lang = 'en';
  ui.innerHTML = '<div class="squares" aria-label="Chessboard"></div><aside><div class="portrait"></div><article><strong aria-live="polite"></strong><div></div><small></small><footer></footer></article></aside>';
  document.body.append(ui);
  const [area, rail] = ui.children, [photo, card] = rail.children, [title, detail, record, actions] = card.children;
  area.append(model.canvas);
  const online = matchState.online, mySide = () => online() ? matchState.mine() : 'w';
  const seats = t => sit.list.filter(s => !s.gone && Math.abs(s.y-ctx.PLAN.YF)<.05 &&
    Math.hypot(s.x-(t==='w' ? 6.32 : 6.14),s.z-(t==='w' ? 4.70 : 2.16)) < .12);
  function seat() {
    const t = mySide(); if (!t || seated || !sit) return;
    const s = seats(t).find(q => !sit.busy(q)) ?? sit.list.find(q => !q.gone && Math.abs(q.x-4.715)<.15 &&
      Math.abs(q.y-ctx.PLAN.YF)<.05 && Math.abs(q.z-Z)<1.3 && !sit.busy(q));
    if (!s) return;
    // Не тянем героя сквозь стол из исходной точки. Возвращаемся туда же.
    const from = { x:p.x, y:p.y, z:p.z, yaw:p.yaw, pitch:p.pitch };
    p.warp(s.x,s.y,s.z,s.yaw + Math.PI,-.45); sit.down(s);
    if (!p.sit) { restore(from); return; }
    seated = { q:p.sit, from }; p.sit.k = 1; p.sit.from = from;
  }
  function restore(q) { p.warp(q.x,q.y,q.z,q.yaw,q.pitch); }
  function leave() {
    if (!open) return;
    photo.classList.remove('live');
    open = false; ui.hidden = true; document.body.classList.remove('playingChess');
    if (seated && p.sit === seated.q && !p.ride) restore(seated.from);
    seated = null; selected = cursor = -1; choices = null; confirm = false;
    model.mode(false); camera.zoom = 1; camera.clearViewOffset(); p.boardInput(false); highlight();
  }
  function enter() {
    if (open || !p.active || p.paused || p.ride || p.sit) return;
    open = true; ui.hidden = false; document.body.classList.add('playingChess');
    p.boardInput(true); seat(); paint(); frame(); highlight();
  }
  ctx.interactables.push({ pos:pos.clone().add(new T.Vector3(0,.04,0)), r:2.1, aim:.38, label:()=>'Play chess',
    act:enter, get off() { return !p || open || !!p.sit || !p.grounded || !!p.ride; } });
  ctx.on('restart',leave);
  ctx.on('room',on => { leave(); matchState.switchRoom(on); });

  // Оставляем для клеток весь свободный прямоугольник, включая поворот телефона.
  let inset;
  const view = new T.Vector3();
  function frame() {
    if (!open) return;
    const a = area.getBoundingClientRect(), w = innerWidth, h = innerHeight;
    const flat = w <= 900 || h < 500, angle = flat ? .08 : 35*Math.PI/180, distance = 1.36;
    const size = flat ? Math.min(a.width,a.height) : Math.min(a.width*.92,a.height*1.09);
    facing = mySide() || 'w';
    camera.zoom = 2 * distance * Math.tan(camera.fov*Math.PI/360) * size / (.364*h);
    camera.setViewOffset(w,h,w/2-a.left-a.width/2,h/2-a.top-a.height/2,w,h);
    view.set(X,pos.y+distance*Math.cos(angle),Z+(facing==='w' ? 1 : -1)*distance*Math.sin(angle));
    camera.position.copy(view);
    camera.lookAt(pos); camera.updateMatrixWorld();
    model.mode(true,flat);
    inset = photo.getBoundingClientRect();
  }
  ctx.on('resize',frame);
  new ResizeObserver(frame).observe(area);
  // Только живая фигура соперника, без второго прохода по квартире.
  const portrait = new T.PerspectiveCamera(39,1,.05,4), draw = ctx.renderFrame;
  const stage = new T.Scene(), viewport = new T.Vector4(), scissor = new T.Vector4();
  stage.background = new T.Color('#85705c');
  stage.add(new T.HemisphereLight(0xffeee4, 0xc47a70, 1.8));
  ctx.renderFrame = dt => {
    draw(dt);
    if (!open || !online() || !mySide() || !inset?.width) return;
    const h = matchState.players[opposite(facing)], o = room.others.get(h);
    const actor = o?.fig?.root;
    const live = !!actor?.visible && !!actor.parent && o.seen && o.pose>0 && Math.hypot(o.x-X,o.z-Z,o.y-ctx.PLAN.YF)<=2;
    photo.classList.toggle('live',live);
    if (!live) return;
    const height = o.y+o.pose+.69*(ctx.heroes[h]?.height ?? 1.75)/1.75;
    const yaw = actor.rotation.y;
    portrait.position.set(o.x+.96*Math.sin(yaw),height+.085,o.z+.96*Math.cos(yaw));
    portrait.lookAt(o.x,height,o.z);
    const { left,bottom,width } = inset, test = renderer.getScissorTest(), parent = actor.parent;
    renderer.getViewport(viewport); renderer.getScissor(scissor);
    stage.add(actor);
    try {
      renderer.setViewport(left,innerHeight-bottom,width,width);
      renderer.setScissor(left,innerHeight-bottom,width,width); renderer.setScissorTest(true);
      renderer.render(stage,portrait);
    } finally {
      renderer.setScissorTest(test); renderer.setScissor(scissor); renderer.setViewport(viewport);
      parent.add(actor);
    }
  };

  function highlight() {
    const { last, moves, inCheck, g } = matchState.board, colors = new Map();
    if (last) { colors.set(last.a,'#ffc043'); colors.set(last.z,'#ffae22'); }
    if (open && selected >= 0) {
      colors.set(selected,'#77ceff');
      for (const m of moves) if (m.a === selected) colors.set(m.z,g.b[m.take] ? '#f47d74' : '#70eead');
    }
    if (open && cursor >= 0) colors.set(cursor,'#72aaff');
    if (inCheck) colors.set(king(g),'#ff2038');
    model.highlight(colors);
  }
  function changed(moved) {
    model.arrange(matchState.board,moved);
    selected = cursor = -1; choices = null; confirm = false;
    if (open) {
      if (seated && !mySide()) leave();
      else { seat(); paint(); frame(); }
    }
    highlight();
  }
  function button(text,act) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    if (['White','Black','New game','Accept','Queen'].includes(text) || confirm && text==='Resign' || text==='Leave' && !actions.querySelector('.primary')) b.className = 'primary';
    b.onclick = () => { b.blur(); if (open && !p.paused) act(); }; actions.append(b);
  }
  const command = (text,a) => button(text,()=>matchState.send(a));
  function paint() {
    const { board, players, turn, over, draw } = matchState, t = mySide(), net = online();
    const waiting = net && !(players.w && players.b);
    actions.replaceChildren();
    const yours = net && matchState.canMove();
    title.classList.toggle('mine',yours);
    title.textContent = over || (waiting ? 'Waiting for a player' : (yours ? 'Your move' : sideName(turn)+' to move')+(board.inCheck ? ' · Check' : ''));
    detail.textContent = net ? (t ? 'You play '+sideName(t) : waiting ? 'Choose your side' : 'Watching') : 'Both sides · Invite via Play with friends';
    const rival = players[opposite(t)];
    if (net && t && rival) detail.textContent += ' · vs '+(ctx.heroes?.[rival]?.name ?? rival);
    const symbols = '♙♘♗♖♕♟♞♝♜♛';
    const taken = board.captured.map(c=>symbols['PNBRQpnbrq'.indexOf(c)]).join('');
    const moves = board.log.slice(-4).map((s,i,list) => {
      const ply = board.log.length - list.length + i;
      return (ply%2 ? i ? '' : (ply+1)/2+'…' : (ply/2+1)+'. ') + s;
    });
    record.textContent = (moves.join('  ') || 'No moves yet') + (taken ? '  ·  '+taken : '');
    if (choices) {
      title.textContent = 'Promote pawn';
      for (const m of choices) button(({ q:'Queen', r:'Rook', b:'Bishop', n:'Knight' })[m.promote],()=>matchState.move(uci(m)));
      button('Cancel',()=>{ choices=null; paint(); }); return;
    }
    if (confirm) {
      title.textContent = 'Resign this game?'; command('Resign','resign');
      button('Cancel',()=>{ confirm=false; paint(); }); return;
    }
    if (!t && waiting) {
      if (!players.w) command('White','w');
      if (!players.b) command('Black','b');
      if (!players.w && !players.b) button('Random',()=>matchState.send(Math.random()<.5?'w':'b'));
    } else if (t && !over && !waiting) {
      if (!draw) command('Offer draw','offer');
      else if (draw === t && net) command('Cancel offer','decline');
      else { detail.textContent = sideName(draw)+' offers a draw'; command('Accept','accept'); command('Decline','decline'); }
      button('Resign',()=>{ confirm=true; paint(); });
    }
    if (t && (over || !net)) command('New game','new');
    button('Leave',leave);
  }
  function choose(i) {
    if (!matchState.canMove() || choices || confirm || p.paused) return;
    const { g,moves } = matchState.board;
    const found = moves.filter(m=>m.a===selected && m.z===i);
    if (found.length > 1) { choices=found; paint(); return; }
    if (found.length) { matchState.move(uci(found[0])); return; }
    selected = selected !== i && color(g.b[i]) === g.turn ? i : -1; highlight();
  }
  area.addEventListener('pointerup',e=>{
    if (!open || e.button !== 0 || !e.isPrimary) return;
    ray.setFromCamera({ x:2*e.clientX/innerWidth-1, y:1-2*e.clientY/innerHeight },camera);
    cursor = -1;
    const piece = model.pick(ray);
    if (piece != null) { choose(piece); return; }
    if (!ray.ray.intersectPlane(plane,hit)) return;
    const x = Math.floor((hit.x-X)/CELL+4), y = Math.floor((Z-hit.z)/CELL+4);
    if (x>=0 && x<8 && y>=0 && y<8) choose(y*8+x);
  });
  addEventListener('keydown',e=>{
    if (!open || p.paused || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName==='INPUT') return;
    if (e.code==='Tab' || e.code==='KeyB' || e.code==='KeyT') return;
    if (e.code==='Enter' && e.target.tagName!=='BUTTON') return;
    if (e.target.tagName==='BUTTON' && ['Enter','Space'].includes(e.code)) { e.stopImmediatePropagation(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code==='Escape') { leave(); return; }
    if (choices || confirm) return;
    if (e.code==='Space' && !e.repeat && cursor>=0) { choose(cursor); return; }
    const step = { ArrowUp:8, ArrowDown:-8, ArrowLeft:-1, ArrowRight:1 }[e.code];
    if (!step) return;
    if (e.target.tagName==='BUTTON') e.target.blur();
    const i = cursor + (facing==='w' ? step : -step);
    if (cursor<0) cursor = facing==='w' ? 12 : 52;
    else if (i>=0 && i<64 && Math.abs((i&7)-(cursor&7))<=1) cursor=i;
    highlight();
  },true);
  ctx.updaters.push(dt=>{
    if (!open) { if (model.moving) model.tick(dt); return; }
    if (!p.active || p.ride || seated && p.sit!==seated.q || p.paused && (!p.pauses.has('chat') || p.pauses.size>1)) { leave(); return; }
    if (seated) { p.yaw=Math.atan2(p.x-X,p.z-Z); p.pitch=-.46; }
    camera.position.copy(view);
    camera.lookAt(pos); camera.updateMatrixWorld();
    if (model.moving) model.tick(dt); // значки рисуются по камере, поэтому после неё
  });
  changed(false);
}
