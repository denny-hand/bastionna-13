#!/usr/bin/env python3
"""Пробный запуск: открывает игру в невидимом Chrome, входит, заходит во все локации друзей и смотрит, нет ли ошибок.
python3 tools/smoke.py [путь к Chrome]"""
import http.server, json, os, pathlib, shutil, subprocess, sys, tempfile, threading
if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8'); sys.stderr.reconfigure(encoding='utf-8')  # Windows
root = pathlib.Path(__file__).resolve().parent.parent
MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
chrome = sys.argv[1] if len(sys.argv) > 1 else shutil.which('google-chrome') or shutil.which('chromium') or next((p for p in [MAC, *(os.path.join(os.environ.get(v, ''), 'Google/Chrome/Application/chrome.exe') for v in ('PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'))] if pathlib.Path(p).is_file()), None)
if not chrome: sys.exit('Chrome не найден: python3 tools/smoke.py "путь к Chrome"')
# Python для Intel на новом Mac запускает и Chrome через эмуляцию, а это раз в десять медленнее
ARM = ['arch', '-arm64'] if sys.platform == 'darwin' and subprocess.run(['sysctl', '-n', 'hw.optional.arm64'], capture_output=True, text=True).stdout.strip() == '1' else []
SPY = """<script>
(function () { // невидимому окну браузер даёт кадр в секунду, поэтому кадры считаем сами
  window.requestAnimationFrame = function (f) { return setTimeout(function () { f(performance.now()); }, 16); }; window.cancelAnimationFrame = clearTimeout;
  var frames = 0; (function f() { frames++; requestAnimationFrame(f); })(); var err = [], w = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, sent = false;
  try { localStorage.setItem('kvartira.settings', JSON.stringify({ quality: 'low', patrol: false, raids: false })); } catch (e) {}
  function note(s) { s = String(s).slice(0, 400); if (err.length < 20 && err.indexOf(s) < 0) err.push(s); }
  ['error', 'warn'].forEach(function (k) { var f = console[k]; console[k] = function () { var a = [].map.call(arguments, function (x) { return x && x.stack || x; }).join(' '); if (k === 'error' || /^\\[/.test(a)) note(a); f.apply(console, arguments); }; });
  addEventListener('error', function (e) { note(e.message || 'не загрузился файл ' + (e.target.src || e.target.href)); }, true); addEventListener('unhandledrejection', function (e) { note(e.reason && e.reason.stack || e.reason); });
  function send(step) { if (sent) return; sent = true; fetch('/__done', { method: 'POST', body: JSON.stringify({ step: step, err: err }) }); }
  // раз в 2 секунды говорим, где мы: если игра зависнет, будет видно, на чём
  setInterval(function () { var c = document.getElementById('cover'), l = document.getElementById('loadText'), b = document.getElementById('loadBar'); if (!sent) fetch('/__at', { method: 'POST', body: JSON.stringify({ at: [window.ctx ? (ctx.ready ? 'загружена' : 'грузится') : 'нет ctx', c && c.className, l && l.textContent, b && b.style.cssText, window.ctx && ctx.places && ctx.places.here, document.hidden ? 'страница скрыта' : 'кадров ' + frames].join(' | '), err: err }) }).catch(function () {}); }, 2000);
  addEventListener('load', async function () { var i; for (i = 0; i < 1500 && !(window.ctx && ctx.ready); i++) await w(100); if (!(window.ctx && ctx.ready)) return send('не загрузилась');
    for (i = 0; i < 100 && !ctx.player.active; i++) { document.getElementById('enter').click(); await w(200); } if (!ctx.player.active) return send('не началась');
    await w(3000); if (!ctx.places) return send('нет модуля локаций');
    for (var id of ctx.places.list.keys()) { ctx.places.enter(id); for (i = 0; i < 150 && ctx.places.here !== id; i++) await w(100); if (ctx.places.here !== id) return send('не открылась локация ' + id); await w(2500); ctx.places.leave(); for (i = 0; i < 150 && (ctx.places.here || ctx.player.paused); i++) await w(100); }
    send('ok'); }); })();
</script>"""
LIMIT = int(sys.argv[2]) if len(sys.argv) > 2 else 240  # секунд; на GitHub нет видеокарты, там медленнее
result, done = {}, threading.Event()
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml'}
    def __init__(self, *a, **k): super().__init__(*a, directory=str(root), **k)
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.split('?')[0] != '/': return super().do_GET()
        b = (root / 'index.html').read_text(encoding='utf-8').replace('<head>', '<head>' + SPY, 1).encode()
        self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        result.update(json.loads(self.rfile.read(int(self.headers['Content-Length'])))); self.send_response(204); self.end_headers()
        if self.path == '/__done': done.set()
class S(http.server.ThreadingHTTPServer): request_queue_size = 128; daemon_threads = True  # игра качает файлы разом, очереди в 5 не хватает
s = S(('127.0.0.1', 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
    c = subprocess.Popen([*ARM, chrome, '--headless=new', f'--user-data-dir={t}', '--no-first-run', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-unsafe-swiftshader', '--window-size=480,320', f'http://127.0.0.1:{s.server_port}/?place=example&nowarm'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = done.wait(LIMIT); c.terminate()
    try: c.wait(10)
    except subprocess.TimeoutExpired: c.kill(); c.wait()
if not ok: sys.exit(f"Игра не успела за {LIMIT} с. Остановилась тут: {result.get('at', 'страница не открылась')}\n" + '\n'.join(result.get('err', [])))
print(f"Игра: {result['step']}"); print('\n'.join(result['err']) or 'Ошибок нет'); sys.exit(result['step'] != 'ok' or bool(result['err']))
