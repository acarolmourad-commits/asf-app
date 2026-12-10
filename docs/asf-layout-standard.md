# Padrão visual da rede ASF

Versão dos recursos compartilhados: `20261209`.

O padrão aproxima os aplicativos e as páginas públicas da central da identidade
aprovada para a Central de Previsões: azul escuro, verde azulado, fundo claro,
tipografia legível, cartões com espaçamento consistente e navegação acessível.

## Cobertura

- 48 aplicativos satélites: 48 páginas iniciais, 46 páginas de recuperação de
  endereço e 3 documentos adicionais, totalizando 97 páginas.
- 56 páginas públicas da central: início, catálogo, guias, artigos, benefícios,
  parcerias publicadas, carteirinha, contato, políticas e recuperação de acesso.
- A Central de Previsões já possui o layout aprovado e fica fora desta migração.
- Redirecionamentos, verificações de propriedade, administração, documentação
  interna, prévias, arquivos históricos e parceiros ainda não publicados não
  recebem a nova interface.

O inventário dos satélites está em `tests/asf-standard-catalog.json`. O manifesto
`tests/standard-layout-manifest.json` fixa os commits de teste e lista cada página
da central incluída na validação.

## Componentes compartilhados

`asf-standard.css` e `asf-standard.js` atuam somente em `body.asf-standard`.
Os atributos `data-asf-theme`, `data-asf-layout` e `data-asf-app` delimitam a versão,
o tipo de página e os ajustes específicos do aplicativo.

A barra compacta oferece acesso à ASF, ao guia e à previsão. Menus antigos de
outros aplicativos são reaproveitados em “Mais apps”, com os mesmos links e
eventos. A página inicial conserva sua navegação própria. Os menus de parceiros,
os filtros, as abas e os controles funcionais mantêm sua estrutura.

O atalho de teclado aponta para um conteúdo existente. Tabelas ganham rolagem
própria quando necessário. Rodapés duplicados diretamente no corpo são reunidos
sem excluir conteúdo. Os cabeçalhos com fotografias e as cores que representam
alertas, respostas, seleção e urgência permanecem sob controle do aplicativo.

O módulo visual não consulta APIs, não usa armazenamento local, não registra
service workers e não injeta os módulos exclusivos da central em aplicativos.
Os módulos antigos continuam disponíveis para páginas fora da migração. O
contador do catálogo e a navegação de rede reconhecem o novo padrão e evitam
reintroduzir o tema antigo ou remover menus existentes.

### Páginas de parceiros com apresentação estática

As páginas Lapoint em português e inglês, Surfmappers e Surfside Maresias recebem
o padrão por CSS e HTML estático. Seus contratos de conteúdo mantêm a página
completa disponível sem JavaScript e preservam os destinos de links aprovados.

Nessas quatro páginas, `data-asf-render="static"` identifica a adaptação.
O transformador mantém o CSS versionado, acrescenta as classes do conteúdo e do
rodapé e publica uma barra com links relativos para a ASF e o guia de aplicativos.
Os rótulos e os parâmetros de idioma acompanham a rota em português ou inglês.
O menu nativo, o atalho de conteúdo, as imagens, os IDs, os metadados e os textos
aprovados permanecem intactos. A barra não introduz novos hosts de destino.

Os comentários `asf-standard-static-navigation:start` e
`asf-standard-static-navigation:end` delimitam somente a barra gerada, permitindo
substituí-la sem duplicação. Essas páginas não importam `asf-standard.js`;
o restante da rede continua usando a mesma camada de CSS e JavaScript.

## Validação

A suíte `tests/standard-layout-browser.cjs` serve os arquivos revisados em
contextos isolados. Requisições externas são bloqueadas; formulários reais,
cadastros, uploads, localização e APIs de produção não são acionados.

A comparação com os commits anteriores verifica largura, contraste do cabeçalho,
atalhos, menus, preservação de IDs, links, controles, URLs canônicas e erros de
JavaScript. As 153 páginas são verificadas em 390 e 1280 pixels; aplicativos
representativos também passam por 320 e 768 pixels. A Villa Blu e o media kit de patrocínio também são verificados em 320 pixels, totalizando 332 cenários; a impressão do media kit preserva o conteúdo e oculta a navegação. Os exemplos funcionais usam
somente estados e dados locais de teste. Falhas anteriores são registradas à
parte e não representam validação editorial ou de dados ambientais.

```sh
node tests/standard-layout-browser.cjs --prepare-sources
node tests/standard-layout-browser.cjs
```

O workflow `navigation-browser.yml` instala as dependências, prepara os commits
fixados, executa a suíte e anexa relatórios e capturas identificadas como teste.
Os testes existentes da navegação e da busca do catálogo também continuam ativos.

## Manutenção e publicação

Os scripts `scripts/standardize-hub-layout.py` e
`scripts/standardize-satellite-layout.py` mantêm a migração reproduzível. Eles
preservam scripts funcionais, metadados, CNAME e conteúdo. A aplicação repetida
não duplica imports nem marcadores.

Publique os recursos compartilhados na central antes de integrar os imports nos
satélites. Verifique o deploy de cada repositório e a presença da versão nos
endereços públicos. Mudanças futuras no padrão exigem a mesma comparação de
layouts e controles, além de uma nova versão dos recursos quando apropriado.
