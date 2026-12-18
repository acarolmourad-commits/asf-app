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

test('sends English readers to full versions for all six active partners', () => {
  for (const slug of ['lapoint', 'stoke-travel', 'imagine-surf-school', 'surfside-maresias', 'villa-blu', 'surfmappers']) {
    assert.ok(active(en).includes('href="/parcerias/' + slug + '/en/" hreflang="en"'));
    const details = read('parcerias/' + slug + '/en/index.html');
    assert.match(details, /<html lang="en">/);
    assert.ok(details.includes('href="/parcerias/en/" hreflang="en">Partnerships'));
  }
  assert.doesNotMatch(active(en), /The rest of the page is in Portuguese|\/#english/);
  assert.match(en, /href="\/beneficios\/en\/">Member benefits/);
  const benefits = read('beneficios/en/index.html');
  assert.match(benefits, /<html lang="en">/);
  assert.match(benefits, /href="\/parcerias\/en\/" hreflang="en">Partnerships<\/a>/);
  assert.doesNotMatch(benefits, /href="\/parcerias\/"[^>]*>Partnerships \(in Portuguese\)/);
  assert.match(en, /href="\/emitir\.html\?lang=en" hreflang="en">My membership card<\/a>/);
});

test('sitemaps list each published catalog language exactly once', () => {
  for (const file of ['sitemap.xml', 'sitemap-rede.xml']) {
    for (const route of Object.values(pairs)) {
      assert.equal(count(read(file), '<loc>' + origin + route + '</loc>'), 1, file + ': ' + route);
    }
  }
});


test('Imagine preserves the approved first-lesson benefit and offers a full, source-linked English page', () => {
  const ptRoute = '/parcerias/imagine-surf-school/';
  const enRoute = ptRoute + 'en/';
  const p = read('parcerias/imagine-surf-school/index.html');
  const e = read('parcerias/imagine-surf-school/en/index.html');
  assert.match(p, /id="english"/);
  assert.match(p, /20% de desconto na primeira aula de surf adaptado/);
  assert.match(p, /sem restrição de época, e também vale para quem viaja sozinha/);
  assert.match(e, /<html lang="en">/);
  assert.match(e, /valid ASF membership card get 20% off their first adaptive surf lesson/);
  assert.match(e, /ongoing, has no seasonal restrictions and also applies if you are travelling alone/);
  assert.match(e, /subject to the school’s availability and sea conditions/);
  assert.match(e, /show your ASF membership card on the day of the lesson/);
  assert.match(e, /school assesses each participant’s needs individually/);
  assert.ok(e.includes('href="https://wa.me/351960220463"'));
  assert.ok(e.includes('href="https://imaginesurfschool.com/adaptive-surfing/"'));
  assert.ok(e.includes('href="https://imaginesurfschool.com/"'));
  assert.ok(e.includes('src="/parcerias/imagine-surf-school/praia-do-pego.webp"'));
  assert.match(e, /Location photo, not a lesson\./);
  assert.match(e, /Cristiano Tomás \/ Wikimedia Commons/);
  assert.ok(e.includes('href="https://creativecommons.org/licenses/by-sa/4.0/"'));
  assert.equal([...e.matchAll(/<summary>/g)].length, 4);
  assert.equal(count(e, '20%'), 1);
  assert.doesNotMatch(e, /€|\brefund(ed|s)?\b|\bpromo code\b|\bcoupon\b|\bguaranteed\b|<iframe|<form/i);
  for (const [doc, route, other, lang] of [[p, ptRoute, enRoute, 'en'], [e, enRoute, ptRoute, 'pt-BR']]) {
    assert.equal(count(doc, '<link rel="canonical" href="' + origin + route + '">'), 1);
    assert.equal(count(doc, 'hreflang="en" href="' + origin + enRoute + '"'), 1);
    assert.equal(count(doc, 'hreflang="pt-BR" href="' + origin + ptRoute + '"'), 1);
    assert.ok(doc.includes('href="' + other + '" lang="' + lang + '" hreflang="' + lang + '"'));
    for (const id of ['escola', 'beneficio', 'marcacao', 'perguntas']) assert.equal(count(doc, 'id="' + id + '"'), 1);
  }
  for (const f of ['sitemap.xml', 'sitemap-rede.xml']) assert.equal(count(read(f), '<loc>' + origin + enRoute + '</loc>'), 1);
});


test('remaining partner pages preserve their old English anchors and add two-way full languages', () => {
  const specs = {
    'surfside-maresias': ['conhecer', 'descontos', 'reserva', 'cancelamento', 'parceria'],
    'villa-blu': ['conhecer', 'secao-1', 'secao-2', 'secao-3', 'secao-4', 'secao-5'],
    surfmappers: ['conhecer', 'apresentacao', 'experience-parceiros', 'duvidas']
  };
  for (const [slug, sections] of Object.entries(specs)) {
    const pt = '/parcerias/' + slug + '/', en = pt + 'en/';
    const routes = {'pt-BR': pt, 'en': en, 'x-default': pt};
    for (const [r, l, alt] of [[pt,'pt-BR','en'],[en,'en','pt-BR']]) {
      const html = read(r.slice(1) + 'index.html');
      assert.match(html, new RegExp('<html lang="' + l + '">'));
      assert.equal(count(html, '<link rel="canonical" href="' + origin + r + '">'), 1);
      assert.equal(count(html, '<meta property="og:url" content="' + origin + r + '">'), 1);
      for (const [lang, route] of Object.entries(routes)) {
        assert.equal(count(html, '<link rel="alternate" hreflang="' + lang + '" href="' + origin + route + '">'), 1);
      }
      assert.ok(html.includes('href="' + routes[alt] + '" lang="' + alt + '" hreflang="' + alt + '"'));
      for (const id of ['english', 'conteudo', 'planejar', ...sections]) {
        assert.equal(count(html, 'id="' + id + '"'), 1, r + '#' + id);
      }
      for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="' + id + '"'), r + '#' + id);
      for (const f of ['sitemap.xml','sitemap-rede.xml']) assert.equal(count(read(f), '<loc>' + origin + r + '</loc>'), 1);
    }
  }
});

test('full English partner pages preserve eligibility, procedures, contacts and licences', () => {
  const side = read('parcerias/surfside-maresias/en/index.html');
  assert.match(side, /contact the property by phone or through its official website and mention that you’re an ASF member/);
  assert.match(side, /confirm the terms for your dates and explain how to show your membership card privately/);
  assert.doesNotMatch(side, /\b\d+\s*%|coupon|promo code/);
  assert.match(side, /CC BY-SA 2\.0/);
  const villa = read('parcerias/villa-blu/en/index.html');
  assert.match(villa, /ASF5OFF<\/code> offers <strong>5% off all rates on any date<\/strong> for bookings of <strong>two nights or more/);
  assert.match(villa, /valid only on the guesthouse’s official website or through its booking engine/);
  assert.match(villa, /If you do not show your card or if it has expired, the guesthouse will adjust the reservation to the undiscounted rate/);
  assert.match(villa, /The exact end date is still awaiting confirmation/);
  assert.match(villa, /benefit can be combined with all promotions/);
  assert.match(villa, /Cancellation follows the rules of the selected rate/);
  for (const href of ['mailto:contato@villablumaresias.com.br','https://wa.me/5512991660955','tel:+551238655074','https://hbook.hsystem.com.br/Booking?companyId=5b9fe035c19a3b23905dd42f']) {
    assert.ok(villa.includes('href="' + href + '"'), href);
  }
  assert.match(villa, /CC BY 4\.0/);
  const photo = read('parcerias/surfmappers/en/index.html');
  assert.match(photo, /No benefit for individual ASF members has been announced/);
  assert.match(photo, /ASF partners who activate their pages on Surfmappers Experience receive an <strong>extra 10% discount on the annual plan<\/strong>/);
  assert.match(photo, /discount does not apply to photo purchases and is not an offer for individual ASF members/);
  assert.match(photo, /enter and apply the code <strong>ASF10<\/strong> manually/);
  assert.match(photo, /href="https:\/\/experience.surfmappers.com\/\?ref=ASF10"/);
  assert.match(photo, /CC0/);
});

test('English Benefits links go to the right deep sections instead of Portuguese summaries', () => {
  const benefits = read('beneficios/en/index.html');
  for (const [slug, id] of [
    ['surfside-maresias','reserva'], ['villa-blu','secao-1'], ['surfmappers','apresentacao'],
    ['imagine-surf-school','beneficio'], ['imagine-surf-school','marcacao']
  ]) {
    assert.ok(benefits.includes('href="/parcerias/' + slug + '/en/#' + id + '" hreflang="en"'));
    assert.ok(read('parcerias/' + slug + '/en/index.html').includes('id="' + id + '"'));
    assert.ok(!benefits.includes('/parcerias/' + slug + '/#english'));
  }
});


test('both authorized ParaSurf editorials offer the same complete English volunteering guidance', () => {
  for (const file of ['apps/index.html','aprender/como-comecar-a-surfar-mulheres.html']) {
    const html = read(file);
    const original = html.match(/<section[^>]+aria-labelledby="voluntariado-parasurf">[\s\S]*?<\/section>/)?.[0];
    const translated = html.match(/<section[^>]+lang="en" aria-labelledby="volunteer-parasurf"[^>]*>[\s\S]*?<\/section>/)?.[0];
    assert.match(original, /Depois dessa visita, você conversa com o time sobre como contribuir de acordo com sua experiência e disponibilidade/);
    assert.match(original, /href="#volunteer-parasurf" lang="en"/);
    assert.match(translated, /visit the initiative at the beach\. After that visit, you can talk to the team about how to help based on your experience and availability/);
    assert.match(translated, /href="#voluntariado-parasurf" lang="pt-BR"/);
    assert.doesNotMatch(translated, /discount|membership|card benefit/i);
    for (const href of ['https://www.instagram.com/institutoparasurf/','mailto:institutoparasurf@gmail.com']) {
      assert.ok(original.includes('href="' + href + '"'));
      assert.ok(translated.includes('href="' + href + '"'));
    }
  }
});

test('the apps’ English journeys use the English volunteering block and the published partner pages', () => {
  const html = read('apps/index.html');
  assert.match(html, /href="#volunteer-parasurf">Instituto ParaSurf’s guidance/);
  assert.match(html, /href="\.\.\/parcerias\/surfside-maresias\/en\/#reserva" hreflang="en"/);
  assert.match(html, /href="\.\.\/parcerias\/surfmappers\/en\/#apresentacao" hreflang="en"/);
});

test('Stoke introduces the operator and both destinations before the benefit', () => {
  for (const [dir, operator, local, travel] of [
    ['', 'A Stoke Travel organiza viagens de surfe', 'Torres Vedras · surfe, ioga e convivência', 'Casa rural em Aia · surfe em Zarautz'],
    ['en/', 'Stoke Travel runs surf trips', 'Torres Vedras · surf, yoga and a social stay', 'Farmhouse in Aia · surfing in Zarautz']
  ]) {
    const html = read('parcerias/stoke-travel/' + dir + 'index.html');
    const hero = html.match(/<header class="partner-hero">([\s\S]*?)<\/header>/)?.[1];
    assert.ok(hero?.includes(operator));
    assert.ok(hero.includes(local) && hero.includes(travel));
    const destinations = hero.indexOf('class="button" href="#destinos"');
    const benefit = hero.indexOf('href="#beneficio"');
    assert.ok(destinations >= 0 && destinations < benefit, dir);
    assert.equal(count(html, 'id="destinos" tabindex="-1"'), 1);
    assert.ok(html.indexOf('id="destinos"') < html.indexOf('id="beneficio"'), dir);
  }
});
