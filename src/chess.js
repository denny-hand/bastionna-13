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
function table(ctx) {
  const { THREE: T, Batch, mats } = ctx, root = new T.Group(), wood = new Batch();
  root.name = 'chess'; root.position.set(X, ctx.PLAN.YF + TOP, Z); ctx.scene.add(root);
  wood.box(-.178,-.017,-.178,.178,-.003,.178,'#69371f');
  wood.box(-.176,-.003,-.176,.176,-.001,.176,'#a86739');
  wood.box(-.166,-.001,-.166,.166,-.0005,.166,'#efbf73');
  for (let i = 0; i < 64; i++) {
    const x = xAt(i), z = zAt(i), h = CELL / 2;
    const light = ((i & 7) + (i >> 3)) % 2;
    wood.box(x-h,-.0005,z-h,x+h,0,z+h, light ? '#edc893' : '#88472c');
    // Тонкие волокна шпона, в том же меше, без карты текстуры.
    for (let j = 0; j < 5; j++) {
      const v = z + (j-2)*.007 + .002*Math.sin(i*11+j), u = v + .001*Math.cos(i+j);
      const a = x-.018, b = x+.018;
      wood.quad([a,.00004,v],[a,.00004,v+.0005],[b,.00004,u+.0002],[b,.00004,u],[0,1,0], light ? '#dfb57e' : '#794026');
    }
  }
  root.add(wood.mesh(mats.paint, false));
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
      bead(40,9,1.25);
      part.geo(new T.BoxGeometry(3,4,16).rotateY(.65).translate(0,49,0), matrix.identity());
    }
    if (type === 'k') { bead(42,9,.7); part.box(-2,46,-2,2,62,2); part.box(-8,53,-2,8,57,2); }
    if (type === 'n') {
      const shape = new T.Shape(); shape.moveTo(-10,17);
      for (const [x,y] of [[-10,32],[-6,42],[0,48],[2,41],[13,32],[11,26],[1,29],[5,17]]) shape.lineTo(x,y);
      part.geo(new T.ExtrudeGeometry(shape,{ depth: 10, bevelSize: 1, bevelThickness: 1, bevelSegments: 1 }).translate(0,0,-5), matrix.identity());
    }
    if (type === 'q' || type === 'r') {
      const y = h + 8;
      part.geo(new T.CylinderGeometry(12,9,8,16).translate(0,h+4,0), matrix.identity());
      for (let j = 0; j < 6; j++) {
        const tooth = type === 'q' ? new T.ConeGeometry(4,10,6) : new T.BoxGeometry(6,6,5);
        part.geo(tooth.translate(0,y+3,9).rotateY(j*Math.PI/3), matrix.identity());
      }
      if (type === 'q') bead(y+6,5);
    }
    const set = sets[type] = new T.InstancedMesh(part.mesh(mats.paint).geometry, mats.paint, 20);
    set.boundingSphere = new T.Sphere(new T.Vector3(), .45); root.add(set);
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
  let pieces = [], time = 1;
  function render(k) {
    for (const set of Object.values(sets)) set.count = 0;
    for (const { p,x,y,z,from } of pieces) {
      const set = sets[p.toLowerCase()], white = color(p) === 'w';
      matrix.makeScale(white ? .001 : -.001,.001,white ? .001 : -.001);
      if (from != null && k < 1) matrix.setPosition(xAt(from)*(1-k)+x*k,y*k+.073*Math.sin(Math.PI*k),zAt(from)*(1-k)+z*k);
      else matrix.setPosition(x,y,z);
      set.setMatrixAt(set.count, matrix); set.setColorAt(set.count++,tint.set(white ? '#fff0ca' : '#281820'));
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
  return { root, arrange, highlight, get moving() { return time < 1; }, tick(dt) {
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
    open = false; ui.hidden = true; document.body.classList.remove('playingChess');
    if (seated && p.sit === seated.q && !p.ride) restore(seated.from);
    seated = null; selected = cursor = -1; choices = null; confirm = false;
    camera.zoom = 1; camera.clearViewOffset(); p.boardInput(false); highlight();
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
    const size = Math.min(a.width,a.height), angle = size < 480 ? .105 : .25, distance = 1.36;
    facing = mySide() || 'w';
    camera.zoom = 2 * distance * Math.tan(camera.fov*Math.PI/360) * size / (.364*h);
    camera.setViewOffset(w,h,w/2-a.left-a.width/2,h/2-a.top-a.height/2,w,h);
    view.set(X,pos.y+distance*Math.cos(angle),Z+(facing==='w' ? 1 : -1)*distance*Math.sin(angle));
    camera.position.copy(view);
    camera.lookAt(pos); camera.updateMatrixWorld();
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
    if (!actor?.visible || !actor.parent || !o.seen || !(o.pose > 0) || Math.hypot(o.x-X,o.z-Z,o.y-ctx.PLAN.YF)>2) return;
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
    b.onclick = () => { b.blur(); if (open && !p.paused) act(); }; actions.append(b);
  }
  const command = (text,a) => button(text,()=>matchState.send(a));
  function paint() {
    const { board, players, turn, over, draw } = matchState, t = mySide(), net = online();
    const waiting = net && !(players.w && players.b);
    actions.replaceChildren();
    title.textContent = over || (waiting ? 'Waiting for a player' : sideName(turn)+' to move'+(board.inCheck ? ' · Check' : ''));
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
    if (!ray.ray.intersectPlane(plane,hit)) return;
    const x = Math.floor((hit.x-X)/CELL+4), y = Math.floor((Z-hit.z)/CELL+4);
    cursor = -1;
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
    if (model.moving) model.tick(dt);
    if (!open) return;
    if (!p.active || p.ride || seated && p.sit!==seated.q || p.paused && (!p.pauses.has('chat') || p.pauses.size>1)) { leave(); return; }
    if (seated) { p.yaw=Math.atan2(p.x-X,p.z-Z); p.pitch=-.46; }
    camera.position.copy(view);
    camera.lookAt(pos); camera.updateMatrixWorld();
  });
  changed(false);
}
