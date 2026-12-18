const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { brasiliaDay, updateCalendar } = require('../calendario/calendario.js');
const html = fs.readFileSync(path.join(__dirname, '../calendario/index.html'), 'utf8');
const sitemap = fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8');
const rows = [...html.matchAll(/<article data-end="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
const datedCard = (id) => rows.find((row) => row[0].includes('id="' + id + '"'));

test('keeps the calendar canonical and sourced competition records', () => {
  const url = 'https://asf.surf/calendario/';
  assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
  assert.equal(sitemap.split('<loc>' + url + '</loc>').length - 1, 1);

  const expected = [
    [datedCard('maresias-shootout'), '2026-11-28', /Maresias Shootout/, /Entrada 20/, /categoria feminina/, /gratuita/, /por convite/, /Sem link direto/, /maresiasshootout\.com\.br\/blog\//],
    [datedCard('surf-brasil-pro'), '2026-11-29', /Surf Brasil Pro/, /Janela oficial/, /início de baterias em 22/, /surfbrasil\.org\.br\//],
    [rows.find(r => r[2].includes('Ubatuba Pro Surf')), '2026-12-02', /Ubatuba Pro Surf/, /Praia Vermelha do Norte/, /ubatuba\.sp\.gov\.br\/noticias\/resultadosups2026/],
    [rows.find(r => r[2].includes('Circuito Guarujaense')), '2026-12-06', /Programado na agenda municipal/, /Praia do Tombo/, /portalguaruja\.tur\.br\//],
    [datedCard('wsl-ct-maresias-2027'), '2027-09-18', /WSL Championship Tour/, /Praia de Maresias/, /surfingvic\.com\//]
  ];
  for (const [row, end, ...patterns] of expected) {
    assert.ok(row);
    assert.equal(row[1], end);
    assert.ok(row[2].includes('datetime="' + end + '"'));
    for (const pattern of patterns) assert.match(row[2], pattern);
  }
  assert.match(html, /Sem JavaScript, os eventos passados permanecem na lista/);
  assert.doesNotMatch(html, /href="[^"]*(youtu\.be|youtube\.com)|participação da ASF|data confirmada de transmissão/i);
});

test('lists the six announced Caraguatatuba stops in one public community card', () => {
  const section = html.match(/<section aria-labelledby="vivencias-comunitarias">([\s\S]*?)<\/section>/)?.[1];
  const card = datedCard('verao-consciente-caraguatatuba-2027');
  assert.ok(section && card && section.includes(card[0]));
  assert.equal(html.split('id="verao-consciente-caraguatatuba-2027"').length - 1, 1);
  assert.equal(card[1], '2027-01-21');
  const body = card[2];
  assert.doesNotMatch(card[0], /application\/ld\+json|schema\.org|\b(?:startDate|endDate)\b/i);
  assert.match(body, /Atividade pública gratuita/);
  assert.match(body, /das <time datetime="10:00">10h<\/time> às <time datetime="15:00">15h<\/time>/);
  assert.match(body, /aberta ao público\. Não é aula de surfe, parceria da ASF nem benefício da carteirinha\./);
  assert.ok(body.includes('href="https://www.caraguatatuba.sp.gov.br/pmc/2026/12/verao-consciente-leva-educacao-ambiental-as-praias-de-caraguatatuba/"'));
  const stops = [...body.matchAll(/<li><time datetime="(2027-01-\d{2})">[^<]+<\/time>: (.+?)<\/li>/g)];
  assert.deepEqual(stops.map(stop => stop[1]), ['2027-01-05', '2027-01-07', '2027-01-12', '2027-01-14', '2027-01-19', '2027-01-21']);
  for (const [index, landmark] of ['Camaroeiro, quiosque da Joana', 'Praia do Centro, atrás do palco na Praça da Cultura', 'Martim de Sá, perto do Corpo de Bombeiros', 'Martim de Sá, perto do Corpo de Bombeiros', 'Cocanha, área dos maricultores', 'Massaguaçu, quiosque do Balaio Caiçara'].entries()) {
    assert.ok(stops[index][2].includes(landmark));
  }
});

test('keeps the postponed experience visible outside the dated cards', () => {
  const section = html.match(/<section aria-labelledby="datas-a-confirmar">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section);
  const cards = [...section.matchAll(/<article([^>]*)>([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 1);
  const [, attrs, card] = cards[0];
  assert.match(attrs, /id="surf-wellness-experience"/);
  assert.doesNotMatch(attrs, /data-end/);
  assert.match(card, /data-status>Adiado<\/p>/);
  assert.match(card, /A organização adiou, por condições climáticas, o Surf &amp; Wellness Experience previsto para 6 de dezembro\. A nova data ainda não foi anunciada\./);
  assert.doesNotMatch(card, /href=|datetime=|inscriç|cupom|desconto|R\$|7h|12h|2027/i);
  assert.equal(html.split('id="surf-wellness-experience"').length - 1, 1);
  assert.ok(rows.every(row => !row[2].includes('Surf &amp; Wellness Experience')));
});
test('retains the endpoint day through midnight in Brasília', () => {
  assert.equal(brasiliaDay(new Date('2026-11-29T02:59:00Z')), '2026-11-28');
  assert.equal(brasiliaDay(new Date('2026-11-29T03:00:00Z')), '2026-11-29');
  assert.equal(brasiliaDay(new Date('2026-12-07T02:59:59Z')), '2026-12-06');
  assert.equal(brasiliaDay(new Date('2026-12-07T03:00:00Z')), '2026-12-07');
});
function runCalendarAt(instant) {
  const status = ['confirmed', 'planned', 'community'];
  const lists = {};
  const elements = { historico: { hidden: true }, 'history-events': {
    children: [],
    appendChild(card) {
      this.children.push(...card.list.children.splice(card.list.children.indexOf(card), 1));
    }
  }};
  for (const name of status) {
    const inner = html.match(new RegExp('id="' + name + '-events">([\\s\\S]*?)<\\/div>'))?.[1];
    assert.ok(inner);
    elements[name + '-empty'] = { hidden: true };
    const list = lists[name] = elements[name + '-events'] = { children: [] };
    for (const [markup, end] of rows.filter(row => inner.includes(row[0]))) {
      const dateBadge = { textContent: 'original' };
      list.children.push({
        markup, list, dataset: { end }, dateBadge,
        querySelector: () => dateBadge
      });
    }
  }
  updateCalendar({ getElementById: id => elements[id],
    querySelectorAll: () => status.flatMap(name => lists[name].children)
  }, brasiliaDay(new Date(instant)));
  return elements;
}

test('keeps a community series until its final local day then archives it', () => {
  const pickup = (elements, name, id) => elements[name].children.find(card => card.markup.includes('id="' + id + '"'));
  const id = 'verao-consciente-caraguatatuba-2027';
  const onLastDay = runCalendarAt('2027-01-22T02:59:59Z');
  assert.ok(pickup(onLastDay, 'community-events', id));
  assert.ok(!pickup(onLastDay, 'history-events', id));
  const nextDay = runCalendarAt('2027-01-22T03:00:00Z');
  assert.ok(!pickup(nextDay, 'community-events', id));
  assert.equal(pickup(nextDay, 'history-events', id).dateBadge.textContent, 'Data já passada');
  assert.ok(pickup(nextDay, 'community-events', 'sesc-bertioga-vencendo-medo-dagua-2027'));
  assert.ok(pickup(nextDay, 'history-events', 'maresias-shootout'));
  assert.ok(pickup(nextDay, 'confirmed-events', 'wsl-ct-maresias-2027'));
  assert.equal(nextDay['planned-empty'].hidden, false);
  assert.equal(nextDay['community-empty'].hidden, true);
  assert.equal(nextDay.historico.hidden, false);
  assert.match(html, /não confirma que o evento ocorreu/);
});
