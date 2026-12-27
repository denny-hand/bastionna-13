#!/usr/bin/env python3
"""Список файлов сайта с отпечатками. Запускать перед каждой публикацией: python3 tools/version.py
Игра сверяет version.json при входе и сама докачивает только изменившееся (скрипт в index.html)."""
import hashlib, json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
files = [root / 'index.html'] + sorted(p for d in ('src', 'cover', 'memories') for p in (root / d).rglob('*') if p.is_file() and not p.name.startswith('.'))
h = {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()[:12] for p in files}
v = hashlib.sha256(json.dumps(h, sort_keys=True).encode()).hexdigest()[:10]
(root / 'version.json').write_text(json.dumps({'v': v, 'files': h}, separators=(',', ':')) + '\n')
print(v, len(h))
