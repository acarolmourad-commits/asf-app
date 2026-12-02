#!/usr/bin/env python3
"""Five verifiable HTML structure checks, not a simulated layout rating."""
from datetime import datetime, timezone
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from zoneinfo import ZoneInfo
try:
    from .generated_editorial import panel, write_json, write_text
except ImportError:
    from generated_editorial import panel, write_json, write_text

LIMITATION = 'Verificação estática de cinco itens de estrutura HTML. Não avalia layout renderizado, contraste, teclado, leitores de tela, desempenho ou conformidade completa de acessibilidade e SEO.'


class StructureParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.languages, self.titles, self.headings, self.viewports = [], [], [], []
        self.main_count = 0
        self.capture = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'html':
            self.languages.append((attrs.get('lang') or '').strip())
        elif tag == 'main':
            self.main_count += 1
        elif tag == 'meta' and (attrs.get('name') or '').lower() == 'viewport':
            self.viewports.append((attrs.get('content') or '').lower().replace(' ', ''))
        elif tag in ('title', 'h1'):
            self.capture = (tag, [])

    def handle_data(self, data):
        if self.capture:
            self.capture[1].append(data)

    def handle_endtag(self, tag):
        if self.capture and tag == self.capture[0]:
            target = self.titles if tag == 'title' else self.headings
            target.append(''.join(self.capture[1]).strip())
            self.capture = None


def inspect_structure(html):
    parser = StructureParser()
    parser.feed(html)
    parser.close()
    checks = [
        ('lang', 'Idioma no elemento html', len(parser.languages) == 1 and bool(parser.languages[0]), 'Definir um idioma não vazio no elemento html.'),
        ('title', 'Um título de documento não vazio', len(parser.titles) == 1 and bool(parser.titles[0]), 'Revisar o título do documento.'),
        ('viewport', 'Viewport com width=device-width', len(parser.viewports) == 1 and 'width=device-width' in parser.viewports[0].split(','), 'Revisar a declaração de viewport.'),
        ('main', 'Um elemento main', parser.main_count == 1, 'Revisar a região principal do documento.'),
        ('h1', 'Um h1 não vazio', len(parser.headings) == 1 and bool(parser.headings[0]), 'Revisar o título principal h1.'),
    ]
    return [{'id': key, 'label': label, 'passed': bool(ok), 'recommendation': fix}
            for key, label, ok, fix in checks]


def analyze(source_path=Path('index.html'), output_dir=Path('docs/generated'), now=None):
    instant = now if now is not None else datetime.now(timezone.utc)
    if instant.tzinfo is None or instant.utcoffset() is None:
        raise ValueError('Use a timezone-aware instant')
    report = {'date': instant.astimezone(ZoneInfo('America/Sao_Paulo')).date().isoformat(),
              'timestamp': instant.astimezone(timezone.utc).isoformat(timespec='seconds'),
              'source': str(source_path), 'source_sha256': None, 'score': None,
              'status': 'unavailable', 'checks': [], 'issues_found': None,
              'improvements_available': None, 'suggested': [], 'limitations': LIMITATION}
    try:
        raw = Path(source_path).read_bytes()
        report['checks'] = inspect_structure(raw.decode('utf-8'))
        report['source_sha256'] = sha256(raw).hexdigest()
        report['status'] = 'checked'
        report['suggested'] = [{'type': 'html_structure', 'change': item['recommendation'], 'check': item['id']}
                               for item in report['checks'] if not item['passed']]
        report['issues_found'] = len(report['suggested'])
        report['improvements_available'] = len(report['suggested'])
    except (OSError, UnicodeError):
        report['error'] = 'Não foi possível ler o HTML de origem como UTF-8.'
    details = ''.join(f'<li>{escape(item["label"])}: {"passou" if item["passed"] else "revisar"}</li>' for item in report['checks'])
    count = str(report['issues_found']) if report['issues_found'] is not None else 'não verificado'
    body = (f'<p>Arquivo: {escape(report["source"])}</p><p>Itens a revisar nestas cinco verificações: {count}.</p>'
            f'<ul>{details}</ul><p>{escape(LIMITATION)}</p><p>Nota global: não calculada.</p>')
    if report['status'] == 'unavailable':
        body += '<p>Fonte indisponível: nenhuma aprovação foi registrada.</p>'
    write_json(Path(output_dir) / 'layout-report.json', report)
    write_text(Path(output_dir) / 'layout.html', panel('Verificação de estrutura HTML', body, 'layout-report'))
    return report


def main():
    report = analyze()
    print(f'Estrutura HTML: {report["status"]}; itens a revisar: {report["issues_found"]}; sem nota global.')
    return 0 if report['status'] == 'checked' else 1


if __name__ == '__main__':
    raise SystemExit(main())
