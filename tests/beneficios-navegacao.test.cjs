const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '../beneficios/index.html'), 'utf8');

test('Central only indexes the existing cards that explicitly have a confirmed badge', () => {
  const index = html.match(/<p\b[^>]*\bid="atalhos-confirmados"[^>]*>([\s\S]*?)<\/p>/)?.[1];
  assert.ok(index);
  const ids = [...index.matchAll(/<a href="#([^"]+)"[^>]*>/g)].map(m => m[1]);
  const offers = [...html.matchAll(/<section class="offer" aria-labelledby="([^"]+)">([\s\S]*?)<\/section>/g)];
  const confirmed = offers.filter(([, , body]) => body.includes('>Benefício confirmado</span>'));
  assert.deepEqual(ids, ['villa-title','lapoint-title','imagine-title','stoke-travel-title']);
  assert.deepEqual(ids, confirmed.map(([, id]) => id));
  for (const [, id, body] of confirmed) {
    assert.ok(body.includes('<h2 id="'+id+'" tabindex="-1">'), id);
    assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length, 1, id);
  }
  assert.doesNotMatch(index, /surfside|previas|surferinhas|yoko|colaboracoes/i);
});

test('existing member-card destinations and editorial states remain separate', () => {
  assert.match(html, /href="#usar-carteirinha"/);
  assert.match(html, /href="\/emitir\.html"/);
  assert.match(html, /href="\/recuperar-carteirinha\.html"/);
  assert.match(html, /class="pending" aria-labelledby="previas"/);
  assert.match(html, /class="connection" aria-labelledby="colaboracoes"/);
});
