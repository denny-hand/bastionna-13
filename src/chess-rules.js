// a1 = 0. Внутри перебора храним только позицию, историю ведём при настоящем ходе.
export const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const files = 'abcdefgh', file = i => i & 7, rank = i => i >> 3;
export const square = i => files[file(i)] + (rank(i) + 1);
export const index = s => files.indexOf(s[0]) + 8 * (Number(s[1]) - 1);
export const color = p => !p ? '' : p === p.toUpperCase() ? 'w' : 'b';
const other = t => t === 'w' ? 'b' : 'w', own = (p, t) => t === 'w' ? p.toUpperCase() : p;

export function parse(fen = start) {
  const [rows, turn, rights = '-', ep = '-', half = 0, full = 1] = fen.split(' ');
  const b = [...rows.split('/').reverse().join('').replace(/\d/g, n => ' '.repeat(+n))].map(p => p.trim());
  return { b, turn, rights: rights.replace('-', ''), ep: ep === '-' ? -1 : index(ep), half: +half, full: +full };
}
export function fen(g) {
  const rows = [];
  for (let i = 0; i < 64; i += 8) rows.unshift(g.b.slice(i, i + 8).map(p => p || ' ').join('').replace(/ +/g, s => s.length));
  return [rows.join('/'), g.turn, g.rights || '-', g.ep < 0 ? '-' : square(g.ep), g.half, g.full].join(' ');
}

const lines = [1,-1,8,-8,7,-7,9,-9], jumps = [6,-6,10,-10,15,-15,17,-17];
const next = (i, d) => i + d >= 0 && i + d < 64 && Math.abs(file(i + d) - file(i)) <= (jumps.includes(d) ? 2 : 1);
function attacked(b, i, t) {
  const pawn = own('p', t), knight = own('n', t);
  for (const d of t === 'w' ? [-7,-9] : [7,9]) if (next(i, d) && b[i + d] === pawn) return true;
  for (const d of jumps) if (next(i, d) && b[i + d] === knight) return true;
  for (const d of lines) for (let j = i; next(j, d);) {
    j += d; const p = b[j]; if (!p) continue;
    if (color(p) === t && ('q' + (Math.abs(d) === 1 || Math.abs(d) === 8 ? 'r' : 'b') + (j === i + d ? 'k' : '')).includes(p.toLowerCase())) return true;
    break;
  }
  return false;
}
export const king = (g, t = g.turn) => g.b.indexOf(own('k', t));
export const check = (g, t = g.turn) => attacked(g.b, king(g, t), other(t));
const paths = { b: lines.slice(4), r: lines.slice(0, 4), q: lines, n: jumps, k: lines };
const corners = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };
export function play(g, m) {
  const { a, z, promote, take, rook } = m, b = g.b.slice(), p = b[a], pawn = p.toLowerCase() === 'p';
  let rights = g.rights;
  if (rights) {
    if (p === 'K') rights = rights.replace(/[KQ]/g, '');
    if (p === 'k') rights = rights.replace(/[kq]/g, '');
    for (const i of [a,z]) if (corners[i]) rights = rights.replace(corners[i], '');
  }
  b[a] = ''; b[take] = ''; b[z] = promote ? own(promote, g.turn) : p;
  if (rook != null) { b[(a + z) / 2] = b[rook]; b[rook] = ''; }
  return { b, rights, turn: other(g.turn), ep: pawn && Math.abs(a - z) === 16 ? (a + z) / 2 : -1,
    half: pawn || g.b[take] ? 0 : g.half + 1, full: g.full + (g.turn === 'b' ? 1 : 0) };
}
export function legal(g) {
  const { b, turn: t } = g, enemy = other(t), moves = [];
  for (let a = 0; a < 64; a++) {
    if (color(b[a]) !== t) continue;
    const p = b[a].toLowerCase();
    function add(z, take = z, rook) {
      const m = { a, z, take, rook };
      if (check(play(g, m), t)) return;
      if (p === 'p' && (z < 8 || z >= 56)) for (const promote of 'qrbn') moves.push({ ...m, promote });
      else moves.push(m);
    }
    if (p === 'p') {
      const d = t === 'w' ? 8 : -8;
      if (!b[a + d]) {
        add(a + d);
        if (rank(a) === (d > 0 ? 1 : 6) && !b[a + 2*d]) add(a + 2*d);
      }
      for (const k of [d-1,d+1]) if (next(a, k)) {
        const z = a + k;
        if (color(b[z]) === enemy) add(z);
        else if (z === g.ep && !b[z] && b[z-d] === own('p', enemy)) add(z, z-d);
      }
      continue;
    }
    for (const d of paths[p]) for (let i = a; next(i, d);) {
      i += d; if (color(b[i]) === t) break;
      add(i); if (b[i] || p === 'n' || p === 'k') break;
    }
    if (p === 'k' && a === (t === 'w' ? 4 : 60) && !check(g)) for (const d of [-1,1]) {
      const r = a + (d > 0 ? 3 : -4);
      if (g.rights.includes(corners[r]) && b[r] === own('r', t) && !b[a+d] && !b[a+2*d] && (d > 0 || !b[a-3])
        && !attacked(b, a+d, enemy)) add(a+2*d, a+2*d, r);
    }
  }
  return moves;
}
export const uci = m => square(m.a) + square(m.z) + (m.promote || '');
function notation(g, moves, m) {
  if (m.rook != null) return m.z > m.a ? 'O-O' : 'O-O-O';
  const p = g.b[m.a], capture = !!g.b[m.take], from = square(m.a);
  let s = p.toUpperCase();
  if (s === 'P') s = capture ? from[0] : '';
  else {
    const same = moves.filter(q => q.a !== m.a && q.z === m.z && g.b[q.a] === p);
    if (same.length) s += !same.some(q => file(q.a) === file(m.a)) ? from[0] : !same.some(q => rank(q.a) === rank(m.a)) ? from[1] : from;
  }
  return s + (capture ? 'x' : '') + square(m.z) + (m.promote ? '=' + m.promote.toUpperCase() : '');
}
function insufficient(b) {
  const men = b.map((p,i) => p && !/k/i.test(p) ? i : -1).filter(i => i >= 0);
  if (men.length === 1 && /n/i.test(b[men[0]])) return true;
  const shade = i => (file(i) + rank(i)) % 2;
  return men.every(i => /b/i.test(b[i]) && shade(i) === shade(men[0]));
}
export function game(g = parse()) {
  const counts = new Map(), state = { log: [], captured: [] };
  function update() {
    const moves = legal(g), inCheck = check(g);
    const key = fen(g).split(' ').slice(0, moves.some(m => m.z !== m.take) ? 4 : 3).join(' ');
    const n = (counts.get(key) || 0) + 1; counts.set(key, n);
    const over = !moves.length ? inCheck ? (g.turn === 'w' ? 'Black' : 'White') + ' wins by checkmate' : 'Stalemate'
      : insufficient(g.b) ? 'Draw · insufficient material' : g.half >= 100 ? 'Draw · 50 moves' : n >= 3 ? 'Draw · repetition' : '';
    Object.assign(state, { g, moves, inCheck, over });
  }
  state.move = code => {
    const m = state.moves.find(q => uci(q) === code); if (!m || state.over) return false;
    const s = notation(g, state.moves, m);
    if (g.b[m.take]) state.captured.push(g.b[m.take]);
    g = play(g, m); update(); state.last = m;
    state.log.push(s + (state.inCheck ? state.moves.length ? '+' : '#' : ''));
    return true;
  };
  update(); return state;
}
