#!/usr/bin/env python3
"""Attach the shared interface to published hub pages without rewriting their HTML."""
from pathlib import Path
from urllib.parse import urlparse, unquote
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
VERSION = '20261209'

def pages():
    tree = ET.parse(ROOT / 'sitemap.xml')
    result = set()
    for loc in tree.findall('.//{*}loc'):
        url = urlparse(loc.text or '')
        if url.hostname not in ('asf.surf', 'www.asf.surf'):
            continue
        path = unquote(url.path).lstrip('/')
        if not path or path.endswith('/'):
            path += 'index.html'
        if path.endswith('.html') and (ROOT / path).is_file():
            result.add(path)
    result.update(['404.html', 'fallback.html', 'emitir.html', 'recuperar-carteirinha.html'])
    return sorted(result)

def enhance(source, path):
    if re.search(r'http-equiv\s*=\s*["\']refresh', source, re.I):
        return source
    source = re.sub(r'<link\b[^>]*\bhref=["\'][^"\']*(?:asf-site-redesign|asf-standard)\.css[^"\']*["\'][^>]*>\s*', '', source, flags=re.I)
    source = re.sub(r'<script\b[^>]*\bsrc=["\'][^"\']*(?:asf-redesign|asf-standard)\.js[^"\']*["\'][^>]*>\s*</script>\s*', '', source, flags=re.I)
    source = re.sub(r'<style\b[^>]*\bid=["\']asf-unified-refresh-2026["\'][^>]*>[\s\S]*?</style>\s*', '', source, flags=re.I)
    mode = 'home' if path == 'index.html' else 'partner' if path.startswith('parcerias/') else 'utility' if path in ('404.html','fallback.html','emitir.html','recuperar-carteirinha.html','verificar.html') else 'document'
    def body(match):
        tag = match.group(0)
        tag = re.sub(r'\s+data-asf-(?:layout|theme|app)=["\'][^"\']*["\']', '', tag, flags=re.I)
        klass = re.search(r'\bclass=(["\'])(.*?)\1', tag, re.I)
        if klass:
            names = klass.group(2).split()
            if 'asf-standard' not in names:
                names.append('asf-standard')
            tag = tag[:klass.start()] + 'class="' + ' '.join(names) + '"' + tag[klass.end():]
        else:
            tag = tag[:-1] + ' class="asf-standard">'
        return tag[:-1] + f' data-asf-layout="{mode}" data-asf-theme="{VERSION}" data-asf-app="hub">'
    source, count = re.subn(r'<body\b[^>]*>', body, source, count=1, flags=re.I)
    if count != 1:
        raise ValueError(f'{path}: body missing')
    assets = f'<link rel="stylesheet" href="/asf-standard.css?v={VERSION}">\n<script src="/asf-standard.js?v={VERSION}" defer></script>\n'
    return re.sub(r'</head>', lambda _: assets + '</head>', source, count=1, flags=re.I)

if __name__ == '__main__':
    changed = []
    for path in pages():
        file = ROOT / path
        before = file.read_text()
        after = enhance(before, path)
        if before != after:
            file.write_text(after)
            changed.append(path)
    print(f'Updated {len(changed)} published hub pages')
    print('\n'.join(changed))
