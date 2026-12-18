const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const pt = read('parcerias/index.html');
const en = read('parcerias/en/index.html');
const origin = 'https://asf.surf';
const pairs = { 'pt-BR': '/parcerias/', en: '/parcerias/en/' };
const count = (html, needle) => html.split(needle).length - 1;
const active = (html) => html.match(/<section aria-labelledby="parceiros">([\s\S]*?)<\/section>/)?.[1];

test('offers reciprocal canonical language choices that work without JavaScript', () => {
  for (const [lang, html] of [['pt-BR', pt], ['en', en]]) {
    const other = lang === 'en' ? 'pt-BR' : 'en';
    assert.ok(html.includes('<html lang="' + lang + '">'));
    assert.equal(count(html, '<link rel="canonical" href="' + origin + pairs[lang] + '">'), 1);
    assert.ok(html.includes('<meta property="og:url" content="' + origin + pairs[lang] + '">'));
    for (const [code, route] of Object.entries(pairs)) {
      assert.equal(count(html, '<link rel="alternate" hreflang="' + code + '" href="' + origin + route + '">'), 1);
    }
    assert.ok(html.includes('href="' + pairs[other] + '" lang="' + other + '" hreflang="' + other + '"'));
    assert.match(html, /class="skip asf-skip-link" href="#conteudo"/);
    assert.match(html, /<main id="conteudo" tabindex="-1"/);
    assert.match(html, /href="\/asf-standard\.css\?v=20261209"/);
    assert.match(html, /data-asf-layout="partner"/);
  }
});

test('translates the same six active cards without promoting any previews', () => {
  const ids = (body) => [...body.matchAll(/<article[^>]+id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids(active(en)), ids(active(pt)));
  assert.equal(ids(active(en)).length, 6);
  assert.doesNotMatch(en, /href="[^"]*\/parcerias\/(?:surferinhas|yoko-acupuntura|cemam|vida-e-surf|escola-surf-peniche)\//i);
  assert.match(en, /These do not offer a benefit members can use while the proposals are under review/);
  assert.deepEqual([...active(en).matchAll(/\d+%/g)].map(m => m[0]), ['5%']);
  assert.match(active(en), /ASF5OFF[\s\S]*?5% off bookings of two nights or more through Villa Blu’s official channels/);
  assert.match(active(en), /ASF has not announced a benefit for individual members/);
});

test('sends English readers to real translations or accurately labeled summaries', () => {
  for (const slug of ['lapoint', 'stoke-travel']) {
    assert.ok(active(en).includes('href="/parcerias/' + slug + '/en/" hreflang="en"'));
    const details = read('parcerias/' + slug + '/en/index.html');
    assert.match(details, /<html lang="en">/);
    assert.ok(details.includes('href="/parcerias/en/" hreflang="en">Partnerships'));
  }
  for (const slug of ['surfside-maresias', 'villa-blu', 'surfmappers', 'imagine-surf-school']) {
    assert.ok(active(en).includes('href="/parcerias/' + slug + '/#english"'));
    assert.match(read('parcerias/' + slug + '/index.html'), /id="english"/);
  }
  assert.equal(count(en, 'The rest of the page is in Portuguese.'), 4);
  assert.match(en, /href="\/beneficios\/en\/">Member benefits/);
  const benefits = read('beneficios/en/index.html');
  assert.match(benefits, /<html lang="en">/);
  assert.match(benefits, /href="\/parcerias\/en\/" hreflang="en">Partnerships<\/a>/);
  assert.doesNotMatch(benefits, /href="\/parcerias\/"[^>]*>Partnerships \(in Portuguese\)/);
  assert.match(en, /href="\/emitir\.html" hreflang="pt-BR">My membership card \(in Portuguese\)/);
});

test('sitemaps list each published catalog language exactly once', () => {
  for (const file of ['sitemap.xml', 'sitemap-rede.xml']) {
    for (const route of Object.values(pairs)) {
      assert.equal(count(read(file), '<loc>' + origin + route + '</loc>'), 1, file + ': ' + route);
    }
  }
});
