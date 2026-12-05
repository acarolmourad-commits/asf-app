# Correção dos geradores — revisão de 02/12/2026

Estado: implementado em branch isolada, testado localmente, ainda sem integração ou publicação.
Base: `a7e837e5d7ea1dacf70f0ebed7dd2d13e082b217` (main, PR 206). Branch: `fix/generated-evidence-20261202`.

## Alterações

| Gerador / saídas | Problema anterior | Resultado preparado |
| --- | --- | --- |
| `eco_board_agent.py`; `docs/generated/eco-board.html` e `.json` | Horário fixo de maré sem estação, data ou fonte; garantia para iniciantes; afirmações comerciais de reciclagem e biodegradação | Não produz dados ambientais. Explicita a ausência de condições atuais, orienta consulta local e pede documentação do fabricante. JSON registra `environmental_data: null`. |
| `generate_content.py`; `tip.html`, `quote.html`, `post.html` | Instruções de apneia, promessas de recuperação e percentuais; autoria, eventos e descontos sorteados | Reutiliza o catálogo editorial já existente e validado. Lembrete institucional sem autoria inventada e link ao calendário, sem anunciar evento ou benefício. |
| `daily_tip.py`; `docs/daily-tip.html` | Retenção de ar 4-7-8 e promessa de efeito instantâneo | Seleção do catálogo educativo existente, sem prescrição respiratória ou promessa de saúde. |
| `smart_generator.py`; `smart.html` e `.json` | Utilidades aleatórias apresentadas como disponíveis; promessa de previsão, horário de maré e volume ideal | Navegação para conteúdo educativo existente, com link real e sem anúncio de nova funcionalidade; lista de melhorias fictícias removida. |
| `layout_optimizer.py`; `layout.html` e `layout-report.json` | Nota e contagem de problemas aleatórias | Cinco verificações estáticas: idioma, título, viewport, main e h1. Resultado por item, hash do HTML examinado e nota global nula. Fonte ilegível produz estado indisponível, não zero. |

As dez saídas HTML/JSON afetadas foram regeneradas localmente. `generated_editorial.py` centraliza validação do catálogo, escape de texto e datas no fuso America/Sao_Paulo. Falha ou ausência do catálogo interrompe a geração, sem conteúdo inventado como alternativa.

A rotina diária ganha regressão antes do commit e, após sincronização com a main, regenera os cinco módulos e os valida antes de qualquer push. A checagem de saúde já existente passa a incluir esses geradores, catálogo e saídas, mantendo `contents: read`. Não foram alterados cron, credenciais, permissões, SMTP ou deploy.

O trabalho local registrado em novembro (`bffcd3e…`, `9178329…`) não foi localizado no checkout atual nem como commit remoto. A correção foi reconstruída sobre a main atual a partir dos problemas verificados, sem atribuir ao código novo os resultados antigos.

## Validação local

Em 02/12/2026:

- `python -B -m unittest discover -s tests -p 'test_*.py' -v`: **72 passaram**. Inclui 18 testes novos: ciclo de 370 dias, virada de Brasília, conteúdo e links, escape HTML, falha de catálogo, execução dos scripts e métricas baseadas em arquivo real.
- `node --test tests/*.test.cjs` com `jsdom@26` instalado em diretório temporário: **143 passaram**. Inclui seis novos testes que impedem push quando a regeneração ou a regressão falha após rebase. A primeira tentativa sem jsdom não executou nove arquivos; após instalar a dependência, todos passaram.
- `python -B scripts/content_audit.py`: **146 páginas, 146 OK**, sem duplicidade ou conflito detectado no escopo estático de títulos/canonicals. Isso não valida a veracidade de todos os conteúdos.
- YAML dos dois workflows carregado; permissões da checagem preservadas. `git diff --check` passou.
- O relatório de estrutura encontrou os cinco itens na home de hash `b6c7f53d70de7851c1b6b31a9d1f11b1044f9b85b34f5c942f2561ea78cb6d6c`. Esse resultado não é uma nota de layout, acessibilidade, desempenho ou SEO.

Não houve execução remota de workflows. O commit usa `[skip ci]` para preservar esse limite em push/PR; checks locais não equivalem a CI remoto aprovado. Antes de integrar será necessária autorização para a validação remota e publicação.

## Fontes e limites

Referência editorial: [catálogo existente na base](https://github.com/acarolmourad-commits/asf-app/blob/a7e837e5d7ea1dacf70f0ebed7dd2d13e082b217/data/surf-tips-catalog.json), edição 05/11/2026. Os textos desse catálogo não foram alterados.

A consulta ao [índice CHM](https://www.marinha.mil.br/chm/tabuas-de-mare) em 02/12 retornou título de 2025. Não foi validada uma previsão de 2026 para uma estação, horário, fuso e validade específicos; nenhum número marítimo foi aproveitado. A correção elimina a fabricação de condições, não implementa uma nova integração de previsões. Observação local e previsão continuam distintas.

[NHS — exercícios respiratórios](https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/), revisado em 12/06/2026 e consultado em 02/12: não sustenta a promessa antiga de efeito instantâneo; as prescrições legadas foram retiradas, sem substituí-las por novo tratamento.

As consultas HTTP às saídas públicas abaixo retornaram 403 neste ambiente em 02/12, sem permitir comparar o corpo publicado. Isso não comprova que as páginas foram removidas ou que o erro ocorre para o público. Nenhum item foi encerrado como corrigido em produção:

- https://asf.surf/docs/daily-tip.html
- https://asf.surf/docs/generated/eco-board.html
- https://asf.surf/docs/generated/tip.html
- https://asf.surf/docs/generated/post.html
- https://asf.surf/docs/generated/layout.html
- https://asf.surf/docs/generated/smart.html

Validação visual em navegador não concluída: o executável Chromium não está instalado; o launcher local também aponta a binário ausente e o download retornou 403. Os testes de DOM não substituem revisão visual, teclado e leitura assistiva em navegador real.

## Próximo passo

Revisar o diff e aprovar especificamente a execução dos checks remotos e a integração/publicação. Após isso, conferir Pages e o corpo das dez saídas em produção, além da primeira geração agendada com o código novo. Até essa conferência, manter os itens como **correção proposta e validada localmente; verificação pública pendente**. A integração SMTP/Magic Link e as parcerias têm critérios próprios e não são concluídas por este patch.
