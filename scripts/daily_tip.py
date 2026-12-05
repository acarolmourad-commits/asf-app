#!/usr/bin/env python3
"""Daily editorial reminder from the existing curated catalog; no health promises."""
from pathlib import Path
from html import escape
try:
    from .generated_editorial import context, panel, tip_body, write_text
except ImportError:
    from generated_editorial import context, panel, tip_body, write_text


def generate_daily_tip(now=None, output_path=Path('docs/daily-tip.html')):
    metadata, tip = context(now)
    body = tip_body(tip) + f'<p>Seleção editorial de {escape(metadata["date"])} · Brasília</p>'
    write_text(output_path, panel(tip['title'], body, 'daily-tip'))
    return {**metadata, 'tip': tip}


def main():
    content = generate_daily_tip()
    print(f'Dica editorial: {content["tip"]["title"]}')


if __name__ == '__main__':
    main()
