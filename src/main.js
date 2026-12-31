// Сборка модулей. Файл прораба: модули друг друга не импортируют, общаются через ctx.
import * as THREE from 'three';
import * as PLAN from './plan.js';
import { makeMaterials, Batch, U, windowsLit, LEAN, freeCanvases } from './materials.js';

const q = new URLSearchParams(location.search);
if (q.has('cold')) THREE.ShaderChunk.common = THREE.ShaderChunk.common.replace('3.141592653589793', '3.14159265' + (1e5 + Math.random() * 9e5 | 0)); // ?cold: первый запуск, без кеша шейдеров
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.setClearAlpha(1);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
scene.background = new THREE.Color('#bcd8ea');

const handlers = {};
export const ctx = {
  THREE, PLAN, Batch, scene, camera, renderer, U, windowsLit, lean: LEAN, mats: makeMaterials(), query: q,
  colliders: [], surfaces: [], interactables: [], updaters: [],
  state: { hour: +(q.get('t') ?? 17), warmth: 0.5, brightness: 1, lamps: Object.fromEntries(PLAN.LAMPS.map(l => [l.room, false])), magenta: false, garland: false, haze: 0.6 },
  on: (e, f) => (handlers[e] ??= []).push(f), emit: (e, d) => (handlers[e] || []).forEach(f => f(d)),
  // light.js подменяет на свой кадр с дымкой и постобработкой; снимки делать тоже через ctx.renderFrame()
  renderFrame: () => renderer.render(scene, camera),
  quality: 'high', // low | medium | high; меняет ui.js, затем ctx.emit('quality') 
  shadowsDirty: () => { renderer.shadowMap.needsUpdate = true; },
};
window.ctx = ctx;
// Порядок важен: геометрия -> свет -> персонаж
const MODULES = ['shell', 'props-common', 'props-rooms', 'house', 'mini', 'light', 'player', 'ui', 'hud', 'memories', 'peephole', 'friend', 'sound', 'botsad', 'kurganovska', 'shop', 'drive', 'sit', 'patrol', 'life', 'dinos', 'speaker', 'voice', 'alarm', 'phone', 'ford', 'mates', 'repair', 'comics', 'maneshka', 'nightkitchen', 'igorek', 'places', 'dacha', 'room', 'chess', 'lobby'];
for (const m of q.get('add')?.split(',') ?? []) if (!MODULES.includes(m)) MODULES.push(m); // ?add=botsad,shop: проверить модуль до подключения
const only = q.get('only')?.split(',');
// Полоска на обложке идёт по настоящим шагам: сборка сцены до 45 %, шейдеры до 95 %, потом первые кадры.
// STEP: доля времени и подпись. Перед каждым шагом отдаём странице кадр, чтобы полоска успела сдвинуться.
const STEP = { shell: [2, 'Putting up the walls'], 'props-common': [3, 'Bringing in the furniture'], 'props-rooms': [4], house: [6, 'Building the house and the yard'], mini: [1, 'Parking the Mini'],
  light: [1, 'Letting the light in'], memories: [2, 'Hanging the photos'], friend: [1, 'Waking up a friend'], botsad: [2, 'Planting the garden'] };
const boot = (f, text) => window.bootStep?.(f, text), breathe = () => new Promise(r => { const t = setTimeout(r, 80); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });
const LIST = MODULES.filter(m => !only || only.includes(m)), CORE = ['shell', 'house', 'light', 'player', 'ui'], cost = m => STEP[m]?.[0] ?? .3, all = LIST.reduce((s, m) => s + cost(m), 0);
for (const m of LIST) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = new URL(`./${m}.js`, import.meta.url); document.head.append(l); } // качаем разом, собираем по порядку
const lobbyUpdates = [];
let done = 0;
for (const m of LIST) {
  boot(.05 + .4 * done / all, STEP[m]?.[1]); await breathe();
  const first = ctx.updaters.length;
  try { await (await import(`./${m}.js`)).default(ctx); } catch (e) { console.warn(`[${m}]`, e.message); if (!only && CORE.includes(m)) window.coverFail?.(`Something broke while loading (${m}). Try again in a minute.`, true); }
  if (['light', 'ui', 'room', 'voice', 'sound', 'speaker'].includes(m)) lobbyUpdates.push(...ctx.updaters.slice(first));
  done += cost(m);
}
if (!ctx.lightReady) { // временный свет, пока нет light.js
  scene.add(new THREE.HemisphereLight('#dfefff', '#b09a78', 2)); const s = new THREE.DirectionalLight('#ffe2b0', 3);
  s.position.set(20, 30, -30); scene.add(s); ctx.U.uAmb.value.forEach(c => c.set('#8a8070'));
}
// ?cam=x,y,z,tx,ty,tz — фиксированная камера для скриншотов (персонаж отключается); y от пола квартиры
const cam = q.get('cam')?.split(',').map(Number);
if (cam || !ctx.playerReady) { const [x, y, z, a, b, c] = cam || [6.8, 1.6, 6, 5, 1, 1];
  camera.position.set(x, y + PLAN.YF, z); camera.lookAt(a, b + PLAN.YF, c); ctx.fixedCam = true; }
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); ctx.emit('resize'); };
addEventListener('resize', resize); resize(); ctx.shadowsDirty();
// ПОДГОТОВКА ШЕЙДЕРОВ. Программа зависит от того, куда рисуем: high и medium рисуют в линейную текстуру light.js, low сразу на экран.
// ctx.precompile(объект, low) собирает в фоне нужный вариант и ждёт готовности. renderer.compileAsync ведёт сюда же, иначе он готовит не тот вариант.
const stage = () => { const t = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, samples: ctx.quality === 'high' && !LEAN ? 4 : 2 }); t.depthTexture = new THREE.DepthTexture(64, 64); return t; };
ctx.precompile = async (root = scene, low = ctx.quality === 'low', tell) => {
  const rt = low ? null : stage(), was = renderer.getRenderTarget(); let mats = [];
  try { renderer.setRenderTarget(rt); mats = [...renderer.compile(root, camera, scene)]; } catch (e) { console.warn('[compile]', e.message); } finally { renderer.setRenderTarget(was); rt?.depthTexture.dispose(); rt?.dispose(); }
  const progs = mats.map(m => renderer.properties.get(m).currentProgram).filter(Boolean), until = performance.now() + 60000; // сами программы, а не материалы: у материала текущая может смениться
  for (let left = progs; left.length && performance.now() < until;) { left = left.filter(q => !q.isReady()); tell?.(1 - left.length / progs.length); if (left.length) await new Promise(r => setTimeout(r, 40)); }
  return root;
};
renderer.compileAsync = (root) => ctx.precompile(root);
// Первый показ любого предмета стоит времени: буферы, текстуры, конвейер видеокарты. Поэтому один раз рисуем всё за обложкой, по частям.
async function warm(tell) {
  const rt = ctx.quality === 'low' ? null : stage(), keep = [], kids = [...scene.children], lit = new Set();
  scene.traverse(o => { keep.push([o, o.visible, o.frustumCulled, o.layers.mask]); if (o.isLight) { let q = o; while (q.parent && q.parent !== scene) q = q.parent; lit.add(q); } });
  const back = () => { for (const [o, v, f, l] of keep) { o.visible = v; o.frustumCulled = f; o.layers.mask = l; } };
  try {
    const lights = new Set(); scene.traverse(o => { if (o.isLight) lights.add(o); });
    for (const [o] of keep) if (!lights.has(o)) { o.visible = true; o.frustumCulled = false; o.layers.enable(0); }
    for (const k of kids) if (!lit.has(k)) k.visible = false;
    let t = performance.now();
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i]; if (lit.has(k) && i) continue; k.visible = true; renderer.shadowMap.needsUpdate = true;
      try { renderer.setRenderTarget(rt); renderer.render(scene, camera); } catch (e) { console.warn('[warm]', k.name, e.message); }
      if (!lit.has(k)) k.visible = false;
      if (performance.now() - t > 30) { tell(i / kids.length); if (LEAN) freeCanvases(renderer); await breathe(); t = performance.now(); }
    }
  } finally { back(); renderer.setRenderTarget(null); rt?.depthTexture.dispose(); rt?.dispose(); ctx.shadowsDirty(); }
}
if (!q.has('nowarm')) {
  boot(.45, 'Developing the photo'); await breathe(); await ctx.precompile(scene, undefined, k => boot(.45 + .3 * k));
  boot(.75, 'Laying things out'); await breathe(); await warm(k => boot(.75 + .2 * k));
}
boot(.96, 'Almost there'); await breathe();
const clock = new THREE.Clock(), said = new Set(), guard = (f, a) => { try { f(a); return true; } catch (e) { if (!said.has(e.message)) { said.add(e.message); console.error('[frame]', e); } } }; // сбой одного модуля не должен вешать всю игру
let lost = 0, lobbyTime = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  for (const u of ctx.lobby?.rendering ? lobbyUpdates : ctx.updaters) guard(u, dt);
  if (document.hidden) return;
  const menu = ctx.lobby?.rendering;
  if (menu && (lobbyTime += dt) < .032) return;
  const elapsed = menu ? lobbyTime : dt; lobbyTime = 0;
  lost = guard(menu ? ctx.lobby.draw : ctx.renderFrame, elapsed) ? 0 : lost + 1; if (lost === 30) window.coverFail?.('The picture stopped drawing. Try again.', true); });
if (LEAN) setInterval(() => freeCanvases(renderer), 3000);
ctx.ready = true;
