#!/usr/bin/env python3
"""Запустить игру у себя: python3 tools/serve.py, потом открыть http://localhost:8140"""
import http.server, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8140
class H(http.server.SimpleHTTPRequestHandler):
    # Windows иногда отдаёт .js как простой текст, и игра не запускается
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml'}
    def __init__(self, *a, **k): super().__init__(*a, directory=str(root), **k)
    def end_headers(self): self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer): request_queue_size = 128; daemon_threads = True
if __name__ == '__main__':
    print(f'http://localhost:{port}', flush=True)
    try: S(('127.0.0.1', port), H).serve_forever()
    except KeyboardInterrupt: pass
