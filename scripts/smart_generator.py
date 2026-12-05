#!/usr/bin/env python3
"""Suggest existing editorial navigation; do not invent available capabilities."""
from pathlib import Path
from html import escape
try:
    from .generated_editorial import context, panel, tip_body, write_json, write_text
except ImportError:
    from generated_editorial import context, panel, tip_body, write_json, write_text


def generate_smart(now=None, output_dir=Path('docs/generated')):
    metadata, tip = context(now)
    content = {**metadata, 'new_tip': tip,
               'new_utility': {'name': tip['label'], 'description': 'Conteúdo educativo da ASF',
                               'href': tip['href'], 'status': 'existing_editorial_content'},
               'improvements': [], 'kind': 'editorial_navigation'}
    body = tip_body(tip) + '<p>Explore o conteúdo educativo existente. Este resumo não anuncia um aplicativo novo nem apresenta condições atuais do mar.</p>'
    write_json(Path(output_dir) / 'smart.json', content)
    write_text(Path(output_dir) / 'smart.html', panel(tip['title'], body, 'smart-summary'))
    return content


def main():
    content = generate_smart()
    print(f'Navegação editorial: {content["new_tip"]["title"]}')


if __name__ == '__main__':
    main()
