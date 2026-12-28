#!/usr/bin/env python3
"""Быстрая проверка перед отправкой: python3 tools/check.py
Ошибки в коде, потерянные файлы, тяжёлые картинки и личные данные внутри картинок. То же самое запускает GitHub."""
import pathlib, re, shutil, subprocess, sys, tempfile
if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8'); sys.stderr.reconfigure(encoding='utf-8')  # Windows
root = pathlib.Path(__file__).resolve().parent.parent
bad = []
def oops(p, text): bad.append(f'{p.relative_to(root) if isinstance(p, pathlib.Path) else p}: {text}')
files = [p for d in ('src', 'cover', 'memories') for p in sorted((root / d).rglob('*')) if p.is_file() and not p.name.startswith('.')]
code = [p for p in files if p.suffix == '.js']

node = shutil.which('node')
if not node: print('node не установлен: ошибки в коде проверит GitHub')
else:
    with tempfile.TemporaryDirectory() as t:
        for p in code:
            q = pathlib.Path(t) / (p.stem + '.mjs'); q.write_bytes(p.read_bytes())
            r = subprocess.run([node, '--check', str(q)], capture_output=True, text=True, encoding='utf-8')
            if r.returncode: oops(p, 'ошибка в коде\n' + '\n'.join(r.stderr.replace(str(q), p.name).splitlines()[:5]))

for p in code:
    s = p.read_text(encoding='utf-8')
    for m in re.findall(r"""^\s*(?:import|export)\b[^'"\n;]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]""", s, re.M):
        m = m[0] or m[1]
        if m.startswith('.'):
            if not (p.parent / m).resolve().is_file(): oops(p, f'нет файла {m}')
        elif m != 'three' and not m.startswith('three/addons/'): oops(p, f'сторонняя библиотека {m}: можно только three')

PLACES = root / 'src/places'
listed = re.sub(r'//.*', '', (PLACES / 'index.js').read_text(encoding='utf-8'))
for n in re.findall(r"""['"]([^'"]+)['"]""", listed):
    if not re.fullmatch(r'[a-z0-9-]+', n): oops(PLACES / 'index.js', f'имя {n}: только маленькие латинские буквы, цифры и дефис')
    elif not (PLACES / f'{n}.js').is_file(): oops(PLACES / 'index.js', f'нет файла {n}.js')

total = 0
for p in files:
    size = p.stat().st_size; total += size
    if p.suffix not in ('.js', '.css', '.webp', '.jpg', '.png', '.svg', '.py'): oops(p, 'такие файлы в игру не кладём')
    if size > 400_000: oops(p, f'{size // 1000} КБ, а можно до 400')
    if p.suffix in ('.webp', '.jpg', '.png'):
        b = p.read_bytes()
        if any(k in b for k in (b'Exif\0\0', b'EXIF', b'eXIf', b'http://ns.adobe.com/xap', b'XMP ')): oops(p, 'внутри метаданные (место, дата, телефон), их надо убрать')
if total > 6_000_000: oops('игра', f'весит {total / 1e6:.1f} МБ, а можно до 6')

print('\n'.join(bad) if bad else f'Всё хорошо: {len(files)} файлов, {total / 1e6:.1f} МБ'); sys.exit(bool(bad))
