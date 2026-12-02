"""Shared, offline rendering for legacy fragments; no synthetic live data."""
from datetime import datetime, timezone
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo
import json

try:
    from .generate_surf_tips import read_json, validate_catalog, featured_id
except ImportError:
    from generate_surf_tips import read_json, validate_catalog, featured_id

ROOT = Path(__file__).resolve().parents[1]
TIMEZONE = ZoneInfo('America/Sao_Paulo')


def context(now=None):
    instant = now if now is not None else datetime.now(timezone.utc)
    if instant.tzinfo is None or instant.utcoffset() is None:
        raise ValueError('Use a timezone-aware instant')
    local = instant.astimezone(TIMEZONE)
    catalog = read_json(ROOT / 'data/surf-tips-catalog.json')
    validate_catalog(catalog, ROOT)
    selected = featured_id(catalog['tips'], local.date())
    tip = next(item for item in catalog['tips'] if item['id'] == selected)
    return {
        'date': local.date().isoformat(),
        'generated_at': instant.astimezone(timezone.utc).isoformat(timespec='seconds'),
        'timezone': str(TIMEZONE),
        'catalog_version': catalog['catalog_version'],
    }, tip


def panel(title, body, css_class='editorial-content'):
    return (f'<section class="{escape(css_class, quote=True)}" lang="pt-BR" '
            'style="background:#f8f9fa;color:#243746;padding:20px;margin:20px;'
            'border-radius:12px;line-height:1.6;overflow-wrap:anywhere;">\n'
            f'<h3>{escape(title)}</h3>\n{body}\n</section>\n')


def tip_body(tip):
    return (f'<p>{escape(tip["summary"])}</p><p>{escape(tip["action"])}</p>'
            f'<p><a href="{escape(tip["href"], quote=True)}">{escape(tip["label"])}</a></p>')


def write_text(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')


def write_json(path, value):
    write_text(path, json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n')
