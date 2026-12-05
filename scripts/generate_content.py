#!/usr/bin/env python3
"""Render the curated catalog instead of fabricated advice, authors or events."""
from html import escape
from pathlib import Path
try:
    from .generated_editorial import context, panel, tip_body, write_text
except ImportError:
    from generated_editorial import context, panel, tip_body, write_text

COMMUNITY_MESSAGE = 'Consulte o calendário da ASF para conhecer os eventos anunciados e suas atualizações.'
QUOTE = 'Respeite seu ritmo e seus limites. Você pode mudar o plano.'


def generate_content(now=None):
    metadata, tip = context(now)
    return {**metadata, 'tip': tip, 'quote': QUOTE,
            'community_post': COMMUNITY_MESSAGE, 'community_kind': 'editorial_navigation'}


def save_content(content, output_dir=Path('docs/generated')):
    output_dir = Path(output_dir)
    write_text(output_dir / 'tip.html', panel(content['tip']['title'], tip_body(content['tip']), 'auto-tip'))
    write_text(output_dir / 'quote.html', panel('Lembrete da ASF', f'<p>{escape(content["quote"])}</p>', 'auto-quote'))
    write_text(output_dir / 'post.html', panel('Calendário da ASF',
               f'<p>{escape(content["community_post"])}</p><p><a href="/calendario/">Consultar o calendário</a></p>', 'auto-post'))
    return content


def main():
    content = save_content(generate_content())
    print(f'Conteúdo editorial gerado para {content["date"]}: {content["tip"]["title"]}')


if __name__ == '__main__':
    main()
