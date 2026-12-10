#!/usr/bin/env python3
"""Attach the shared interface to published hub pages without rewriting their HTML."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
VERSION = '20261209'
STATIC_PARTNER_PAGES = {
    'parcerias/lapoint/index.html',
    'parcerias/lapoint/en/index.html',
    'parcerias/surfmappers/index.html',
    'parcerias/surfside-maresias/index.html',
}
STATIC_BAR_START = '<!-- asf-standard-static-navigation:start -->'
STATIC_BAR_END = '<!-- asf-standard-static-navigation:end -->'


def add_class(tag, name):
    match = re.search(r'(?<![\w:-])class\s*=\s*(["\'])(.*?)\1', tag, re.I | re.S)
    if not match:
        return tag[:-1] + f' class="{name}">'
    names = match.group(2).split()
    if name not in names:
        names.append(name)
    return tag[:match.start(2)] + ' '.join(names) + tag[match.end(2):]


class DirectBodyTags(HTMLParser):
    """Locate opening tags without serializing or rewriting approved content."""
    VOID_TAGS = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
                 'link', 'meta', 'param', 'source', 'track', 'wbr'}

    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.offsets = [0]
        for line in source.splitlines(keepends=True):
            self.offsets.append(self.offsets[-1] + len(line))
        self.parents = []
        self.tags = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        if self.parents and self.parents[-1] == 'body':
            line, column = self.getpos()
            start = self.offsets[line - 1] + column
            raw = self.get_starttag_text()
            self.tags.append((tag, dict(attrs), start, start + len(raw)))
        if tag not in self.VOID_TAGS:
            self.parents.append(tag)

    def handle_endtag(self, tag):
        if tag in self.parents:
            index = len(self.parents) - 1 - self.parents[::-1].index(tag)
            del self.parents[index:]


def static_partner_layout(source, path):
    source = re.sub(r'\n?' + re.escape(STATIC_BAR_START) + r'[\s\S]*?' +
                    re.escape(STATIC_BAR_END), '', source)
    tags = DirectBodyTags(source).tags
    mains = [item for item in tags if item[0] == 'main']
    footers = [item for item in tags if item[0] == 'footer']
    skips = [item for item in tags if item[0] == 'a' and
             'asf-skip-link' in (item[1].get('class') or '').split()]
    if len(mains) != 1 or len(footers) != 1 or len(skips) != 1:
        raise ValueError(f'{path}: expected one native main, footer and skip link')
    main = mains[0]
    if not main[1].get('id') or skips[0][1].get('href') != '#' + main[1]['id']:
        raise ValueError(f'{path}: native content shortcut must keep its target')
    edits = []
    for item, name in [(main, 'asf-standard-content'),
                       (footers[0], 'asf-standard-footer')]:
        _, _, start, end = item
        edits.append((start, end, add_class(source[start:end], name)))
    english = bool(re.search(r'<html\b[^>]*\blang=["\']en(?:-[^"\']*)?["\']', source, re.I))
    suffix = '?lang=en' if english else ''
    label = 'ASF network navigation' if english else 'Navegação da rede ASF'
    back = 'Back to ASF' if english else 'Voltar à ASF'
    guide = 'App guide' if english else 'Guia de apps'
    bar = (f'\n{STATIC_BAR_START}\n'
           f'<div class="asf-standard-bar" role="navigation" aria-label="{label}">\n'
           f'  <a class="asf-standard-brand" href="/{suffix}"><span class="asf-standard-mark">ASF</span><span>{back}</span></a>\n'
           f'  <div class="asf-standard-links"><a href="/guia-apps.html{suffix}"><span>{guide}</span></a></div>\n'
           f'</div>\n{STATIC_BAR_END}')
    skip_end = re.search(r'</a\s*>', source[skips[0][3]:], re.I)
    if not skip_end:
        raise ValueError(f'{path}: native skip link closing tag missing')
    insert_at = skips[0][3] + skip_end.end()
    edits.append((insert_at, insert_at, bar))
    for start, end, value in sorted(edits, reverse=True):
        source = source[:start] + value + source[end:]
    return source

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
    static = path in STATIC_PARTNER_PAGES
    mode = 'home' if path == 'index.html' else 'partner' if path.startswith('parcerias/') else 'utility' if path in ('404.html','fallback.html','emitir.html','recuperar-carteirinha.html','verificar.html') else 'document'
    def body(match):
        tag = match.group(0)
        tag = re.sub(r'\s+data-asf-(?:layout|theme|app|render)=["\'][^"\']*["\']', '', tag, flags=re.I)
        klass = re.search(r'\bclass=(["\'])(.*?)\1', tag, re.I)
        if klass:
            names = klass.group(2).split()
            if 'asf-standard' not in names:
                names.append('asf-standard')
            tag = tag[:klass.start()] + 'class="' + ' '.join(names) + '"' + tag[klass.end():]
        else:
            tag = tag[:-1] + ' class="asf-standard">'
        render = ' data-asf-render="static"' if static else ''
        return tag[:-1] + f' data-asf-layout="{mode}" data-asf-theme="{VERSION}" data-asf-app="hub"{render}>'
    source, count = re.subn(r'<body\b[^>]*>', body, source, count=1, flags=re.I)
    if count != 1:
        raise ValueError(f'{path}: body missing')
    assets = f'<link rel="stylesheet" href="/asf-standard.css?v={VERSION}">\n'
    if not static:
        assets += f'<script src="/asf-standard.js?v={VERSION}" defer></script>\n'
    source = re.sub(r'</head>', lambda _: assets + '</head>', source, count=1, flags=re.I)
    return static_partner_layout(source, path) if static else source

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
