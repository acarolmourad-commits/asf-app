"""Regression coverage for legacy content replaced after the evidence audit."""
import copy
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import generated_editorial as common
import generate_content as full
import daily_tip
import eco_board_agent as eco
import smart_generator as smart
import layout_optimizer as layout

NOW = datetime(2026, 12, 2, 23, 30, tzinfo=timezone.utc)
BAD_CLAIMS = ('11:45', '40%', '90%', '4-7-8', '4-4-4-4', 'instantaneamente',
              '100% recicl', 'biodegradável', 'se degrada naturalmente', 'livre de cfc',
              'menor consumo de água', '10cm menor', 'ligeiramente menor', 'volume ideal',
              '7 dias de previsão', 'calculadora de maré', 'nova trip', 'desconto em lycras')
OUTPUTS = ['docs/daily-tip.html'] + ['docs/generated/' + name for name in
          ('tip.html', 'quote.html', 'post.html', 'eco-board.html', 'eco-board.json',
           'smart.html', 'smart.json', 'layout.html', 'layout-report.json')]
VALID = '<html lang="pt-BR"><head><title>ASF</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main><h1>ASF</h1></main></body></html>'


class GeneratedEditorialTests(unittest.TestCase):
    def assert_no_bad_claims(self, value):
        text = json.dumps(value, ensure_ascii=False).lower()
        for claim in BAD_CLAIMS:
            self.assertNotIn(claim, text)

    def test_entire_daily_cycle_uses_only_curated_catalog(self):
        catalog = common.read_json(ROOT / 'data/surf-tips-catalog.json')
        seen = set()
        for offset in range(370):
            result = full.generate_content(NOW + timedelta(days=offset))
            self.assertIn(result['tip'], catalog['tips'])
            self.assert_no_bad_claims(result)
            self.assertEqual(result['community_kind'], 'editorial_navigation')
            self.assertNotIn('author', result)
            seen.add(result['tip']['id'])
        self.assertEqual(seen, {item['id'] for item in catalog['tips']})

    def test_same_instant_is_reproducible(self):
        self.assertEqual(full.generate_content(NOW), full.generate_content(NOW))

    def test_brasilia_day_boundary(self):
        before = common.context(datetime(2026, 12, 3, 2, 59, tzinfo=timezone.utc))[0]
        after = common.context(datetime(2026, 12, 3, 3, 0, tzinfo=timezone.utc))[0]
        self.assertEqual(before['date'], '2026-12-02')
        self.assertEqual(after['date'], '2026-12-03')
        self.assertEqual(after['timezone'], 'America/Sao_Paulo')

    def test_naive_timestamp_rejected(self):
        with self.assertRaises(ValueError):
            full.generate_content(datetime(2026, 12, 2))

    def test_invalid_catalog_fails_without_inventing_fallback(self):
        with patch.object(common, 'read_json', return_value={'tips': []}):
            with self.assertRaises(ValueError):
                full.generate_content(NOW)

    def test_missing_catalog_does_not_create_outputs(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / 'tip.html'
            with patch.object(common, 'read_json', side_effect=FileNotFoundError):
                with self.assertRaises(FileNotFoundError):
                    daily_tip.generate_daily_tip(NOW, target)
            self.assertFalse(target.exists())

    def test_all_generators_write_consistent_fragments(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = full.save_content(full.generate_content(NOW), root)
            daily = daily_tip.generate_daily_tip(NOW, root / 'daily-tip.html')
            ecodata = eco.generate_daily(NOW, root)
            smartdata = smart.generate_smart(NOW, root)
            self.assertEqual(data['tip'], daily['tip'])
            self.assertEqual(data['tip'], smartdata['new_tip'])
            self.assertEqual(json.loads((root / 'eco-board.json').read_text()), ecodata)
            self.assertEqual(json.loads((root / 'smart.json').read_text()), smartdata)
            self.assertIsNone(ecodata['environmental_data'])
            self.assertEqual(ecodata['environmental_status'], 'not_provided')
            self.assertEqual(smartdata['improvements'], [])
            self.assertEqual(smartdata['new_utility']['status'], 'existing_editorial_content')
            for path in root.iterdir():
                self.assert_no_bad_claims(path.read_text())
            self.assertIn('não informa maré, vento ou ondas de hoje', (root / 'eco-board.html').read_text())
            self.assertIn('/calendario/', (root / 'post.html').read_text())
            self.assertNotIn('**', (root / 'post.html').read_text())

    def test_rendering_escapes_untrusted_text(self):
        data = copy.deepcopy(full.generate_content(NOW))
        data['tip']['title'] = '<script>alert(1)</script>'
        data['tip']['summary'] = '<img src=x onerror=alert(1)>'
        data['community_post'] = '<iframe src=x></iframe>'
        with tempfile.TemporaryDirectory() as directory:
            full.save_content(data, directory)
            for name in ('tip.html', 'post.html'):
                text = (Path(directory) / name).read_text()
                self.assertNotIn('<script>', text)
                self.assertNotIn('<img ', text)
                self.assertNotIn('<iframe', text)
                self.assertIn('&lt;', text)

    def test_checked_in_outputs_have_no_legacy_claims(self):
        for name in OUTPUTS:
            with self.subTest(path=name):
                self.assert_no_bad_claims((ROOT / name).read_text())
        report = json.loads((ROOT / 'docs/generated/layout-report.json').read_text())
        self.assertIsNone(report['score'])

    def test_fragment_links_have_existing_destinations(self):
        class Links(HTMLParser):
            def __init__(self):
                super().__init__()
                self.hrefs = []
            def handle_starttag(self, tag, attrs):
                if tag == 'a':
                    self.hrefs.append(dict(attrs).get('href', ''))
        for name in OUTPUTS:
            if not name.endswith('.html'):
                continue
            parser = Links()
            parser.feed((ROOT / name).read_text())
            for href in parser.hrefs:
                with self.subTest(path=name, href=href):
                    self.assertTrue(href.startswith('/'))
                    path = ROOT / href.lstrip('/').split('#')[0]
                    if href.endswith('/'):
                        path = path / 'index.html'
                    self.assertTrue(path.is_file())

    def test_scripts_execute_from_workflow_directory(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'index.html').write_text(VALID)
            for script in ('daily_tip.py', 'generate_content.py', 'eco_board_agent.py',
                           'smart_generator.py', 'layout_optimizer.py'):
                result = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts' / script)],
                                        cwd=root, capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, (script, result.stderr))
            for name in OUTPUTS:
                self.assertTrue((root / name).is_file(), name)


class LayoutEvidenceTests(unittest.TestCase):
    def test_valid_html_has_five_passing_checks(self):
        checks = layout.inspect_structure(VALID)
        self.assertEqual(len(checks), 5)
        self.assertTrue(all(item['passed'] for item in checks))

    def test_missing_items_fail_individually(self):
        mutations = {
            'lang': VALID.replace('lang="pt-BR"', 'lang=""'),
            'title': VALID.replace('<title>ASF</title>', '<title> </title>'),
            'viewport': VALID.replace('width=device-width', 'width=1200'),
            'main': VALID.replace('<main>', '<div>').replace('</main>', '</div>'),
            'h1': VALID.replace('<h1>ASF</h1>', '<h2>ASF</h2>'),
        }
        for key, html in mutations.items():
            with self.subTest(key=key):
                failed = [item['id'] for item in layout.inspect_structure(html) if not item['passed']]
                self.assertEqual(failed, [key])

    def test_comments_do_not_pass_structure_checks(self):
        self.assertFalse(any(item['passed'] for item in layout.inspect_structure('<!--' + VALID + '-->')))

    def test_duplicate_headings_or_titles_are_flagged(self):
        html = VALID.replace('</head>', '<title>Outra</title></head>').replace('</main>', '<h1>Outra</h1></main>')
        failed = [item['id'] for item in layout.inspect_structure(html) if not item['passed']]
        self.assertEqual(failed, ['title', 'h1'])

    def test_report_matches_input_version_without_synthetic_score(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'page.html'
            source.write_text(VALID)
            result = layout.analyze(source, root / 'output', NOW)
            self.assertIsNone(result['score'])
            self.assertEqual(result['issues_found'], 0)
            self.assertEqual(result['suggested'], [])
            self.assertEqual(result['source_sha256'], sha256(source.read_bytes()).hexdigest())
            self.assertEqual(result['status'], 'checked')
            self.assertEqual(result, layout.analyze(source, root / 'output', NOW))
            source.write_text(VALID.replace('<h1>ASF</h1>', ''))
            changed = layout.analyze(source, root / 'output', NOW)
            self.assertEqual(changed['issues_found'], 1)
            self.assertEqual(changed['suggested'][0]['check'], 'h1')
            self.assertNotEqual(changed['source_sha256'], result['source_sha256'])

    def test_unavailable_source_is_not_zero_or_approval(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            result = layout.analyze(root / 'missing.html', root / 'out', NOW)
            self.assertEqual(result['status'], 'unavailable')
            self.assertIsNone(result['issues_found'])
            self.assertIsNone(result['score'])
            self.assertEqual(result['checks'], [])

    def test_invalid_utf8_is_not_approval(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'page.html'
            source.write_bytes(b'\xff')
            self.assertEqual(layout.analyze(source, root / 'out', NOW)['status'], 'unavailable')


if __name__ == '__main__':
    unittest.main()
