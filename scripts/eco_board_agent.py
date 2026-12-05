#!/usr/bin/env python3
"""Equipment questions and evidence boundaries, never invented sea conditions."""
from html import escape
from pathlib import Path
try:
    from .generated_editorial import context, panel, write_json, write_text
except ImportError:
    from generated_editorial import context, panel, write_json, write_text

BOARD = {
    'title': 'Antes de escolher sua prancha',
    'content': 'Converse com sua instrutora sobre seu nível e o equipamento. Consulte as instruções do fabricante antes de usar, limpar ou reparar a prancha.',
    'tags': ['Equipamento', 'Orientação'],
}
ECO = {
    'title': 'Pergunte sobre materiais e descarte',
    'content': 'Peça ao fabricante a composição e a documentação das alegações ambientais. Confirme com o serviço de coleta quais materiais são aceitos e em que condições. Este conteúdo não certifica a reciclagem ou biodegradação de uma prancha ou de seu núcleo.',
    'category': 'Consumo consciente',
}
MESSAGE = 'Este conteúdo não informa maré, vento ou ondas de hoje. Consulte fontes atualizadas para o local e confirme as condições com guarda-vidas ou uma instrutora qualificada. Na dúvida, não entre.'


def generate_daily(now=None, output_dir=Path('docs/generated')):
    metadata, _ = context(now)
    content = {**metadata, 'board_tip': dict(BOARD), 'eco_tip': dict(ECO),
               'daily_message': MESSAGE, 'environmental_data': None,
               'environmental_status': 'not_provided'}
    body = (f'<p>{escape(BOARD["content"])}</p><h4>{escape(ECO["title"])}</h4>'
            f'<p>{escape(ECO["content"])}</p><p>{escape(MESSAGE)}</p>'
            '<p><a href="/aprender/primeira-prancha-de-surf.html">Escolher a primeira prancha</a> · '
            '<a href="/guias/previsao-de-ondas/">Entender previsão e observação</a></p>')
    write_json(Path(output_dir) / 'eco-board.json', content)
    write_text(Path(output_dir) / 'eco-board.html', panel(BOARD['title'], body, 'eco-content'))
    return content


def main():
    content = generate_daily()
    print(f'Orientações de equipamento geradas para {content["date"]}; sem dados ambientais ao vivo.')


if __name__ == '__main__':
    main()
