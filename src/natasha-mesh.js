// Распаковка модели Наташи: сетка сжата предсказанием по соседним треугольникам и обычным deflate.
import * as THREE from 'three';
export const BONES = 4;
// поток байтов: числа 0..239 одним байтом, больше двумя или тремя
const reader = a => { let i = 0; const u = () => { let v = a[i++]; if (v < 240) return v; v = (v - 240) << 8 | a[i++]; return v < 0xF00 ? v + 240 : ((v & 0xFF) << 16 | a[i++] << 8 | a[i++]); }; return { u, s: () => { const v = u(); return v & 1 ? -(v + 1 >> 1) : v >> 1; } }; };
// треугольник чаще всего продолжает недавнее ребро: код это номер ребра и третья вершина
export function indices(read, n, fresh, start = 0) {
  const I = new Uint32Array(n * 3), E = [], F = []; let next = start, last = start;
  const vert = k => { if (!k) { fresh?.(next); return next++; } if (k < 15) return F[F.length - k]; return last += read.s(); };
  for (let t = 0; t < n; t++) { const code = read.u(), e = code >> 4; let a, b, c;
    if (e < 15) { const q = E[E.length - 1 - e]; [a, b] = q; c = code & 15 ? vert(code & 15) : (fresh?.(next, q), next++); E.splice(E.length - 1 - e, 1); E.push([c, b, a], [a, c, b]); }
    else { a = vert(read.u()); F.push(a); b = vert(read.u()); F.push(b); c = vert(read.u()); E.push([b, a, c], [c, b, a], [a, c, b]); }
    F.push(c); if (E.length > 64) E.splice(0, 32); if (F.length > 64) F.splice(0, 32); last = c; I[t * 3] = a; I[t * 3 + 1] = b; I[t * 3 + 2] = c; }
  return I; }
// часть: { v: вершин, t: [ближе, дальше] треугольников }, потоки: индексы, места, нормали, цвет и блеск, кости
export function unpack(part, S, box) {
  const n = part.v, P = new Int32Array(n * 3), N = new Int32Array(n * 2), C = new Uint8Array(n * 4), B = new Uint8Array(n * 4), W = new Int32Array(n * 4), [ix, ps, ns, cs, bs] = S.map(reader);
  const fresh = (i, q) => { const a = q ? q[0] : max0(i - 1), b = q ? q[1] : a, o = q ? q[2] : a;
    for (let k = 0; k < 3; k++) P[i * 3 + k] = (i ? P[a * 3 + k] + P[b * 3 + k] - P[o * 3 + k] : 0) + ps.s();
    for (let k = 0; k < 2; k++) N[i * 2 + k] = (i ? N[a * 2 + k] : 0) + ns.s(); for (let k = 0; k < 4; k++) C[i * 4 + k] = (i ? C[a * 4 + k] : 0) + cs.s();
    const same = bs.u(); if (!same) { for (let k = 0; k < 4; k++) B[i * 4 + k] = B[a * 4 + k]; } else for (let k = 0; k < 4; k++) B[i * 4 + k] = bs.u(); let r = 63; for (let k = 1; k < 4; k++) { const w = (same || !i ? 0 : W[a * 4 + k]) + bs.s(); W[i * 4 + k] = w; r -= w; } W[i * 4] = r; };
  const near = indices(ix, part.t[0], fresh), far = indices(ix, part.t[1]);
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Float32Array(n * 3), aX = new Float32Array(n * 2), wt = new Uint8Array(n * 4), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = box[0][k] + P[i * 3 + k] * box[1]; col[i * 3 + k] = (C[i * 4 + k] / 255) ** 2.2; } aX[i * 2 + 1] = C[i * 4 + 3] / 100;
    let x = N[i * 2] / 127, y = N[i * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const q = x; x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(q)) * (y < 0 ? -1 : 1); } v.set(x, y, z).normalize(); nor[i * 4] = Math.round(v.x * 127); nor[i * 4 + 1] = Math.round(v.y * 127); nor[i * 4 + 2] = Math.round(v.z * 127);
    let s = 255; for (let k = 1; k < 4; k++) s -= wt[i * 4 + k] = Math.round(W[i * 4 + k] * 255 / 63); wt[i * 4] = s; }
  return { n, pos, nor, col, aX, wt, skin: B, near, far }; }
const max0 = v => v < 0 ? 0 : v;
// сложить части в одну сетку; возвращает [вблизи, вдали], вершины у них общие
export function join(parts) {
  const cat = (k, T) => { const a = new T(parts.reduce((s, p) => s + p[k].length, 0)); let o = 0; for (const p of parts) { a.set(p[k], o); o += p[k].length; } return a; };
  const idx = k => { const a = new Uint16Array(parts.reduce((s, p) => s + p[k].length, 0)); let o = 0, b = 0; for (const p of parts) { for (const i of p[k]) a[o++] = i + b; b += p.n; } return a; };
  const A = { position: [cat('pos', Float32Array), 3], normal: [cat('nor', Int8Array), 4, true], color: [cat('col', Float32Array), 3], aX: [cat('aX', Float32Array), 2], skinIndex: [cat('skin', Uint8Array), 4], skinWeight: [cat('wt', Uint8Array), 4, true] };
  const at = Object.fromEntries(Object.entries(A).map(([k, a]) => [k, new THREE.BufferAttribute(...a)]));
  return ['near', 'far'].map(k => { const g = new THREE.BufferGeometry(); for (const n in at) g.setAttribute(n, at[n]); g.setIndex(new THREE.BufferAttribute(idx(k), 1)); return g; }); }
export async function inflate(b64) {
  const z = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), raw = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const D = new DataView(raw.buffer), n = D.getUint32(0, true), out = []; let o = 4 + n * 4; for (let i = 0; i < n; i++) { const l = D.getUint32(4 + i * 4, true); out.push(raw.subarray(o, o + l)); o += l; } return out; }
