'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const origin = 'http://asf.test';
const pt = '/guias/planejar-surf-trip/';
const en = pt + 'en/';
const villa = '/parcerias/villa-blu/en/#secao-1';
const trip = '/surf-trip/';
const section = '#primeira-surf-trip-sozinha';
const h2 = ['destino','previsao','equipamento','hospedagem','aprendizado','antes-de-reservar'];
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml'};

async function browserContext(browser, width, javaScriptEnabled) {
  const ctx = await browser.newContext({viewport:{width,height:850}, javaScriptEnabled, serviceWorkers:'block', reducedMotion:'reduce'});
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin || !['GET','HEAD'].includes(route.request().method())) return route.abort();
    const rel = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    const file = path.resolve(root, '.' + rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404, body:'Not found'});
    return route.fulfill({path:file, contentType:types[path.extname(file)] || 'application/octet-stream'});
  });
  return ctx;
}

async function keyboardLink(page, link, expectedPath) {
  assert.equal(await link.count(), 1);
  await link.focus();
  assert.equal(await link.evaluate(el => document.activeElement === el), true);
  await Promise.all([page.waitForURL(origin + expectedPath), page.keyboard.press('Enter')]);
}

async function assertPage(page, locale) {
  const route = locale === 'en' ? en : pt;
  assert.equal(await page.locator('html').getAttribute('lang'), locale);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://asf.surf' + route);
  assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), 'https://asf.surf' + route);
  assert.match(await page.title(), locale === 'en' ? /How to plan a surf trip/i : /Como planejar uma surf trip/i);
  for (const [language, alt] of [['pt-BR', pt], ['en', en], ['x-default', pt]]) {
    assert.equal(await page.locator('link[hreflang="' + language + '"]').getAttribute('href'), 'https://asf.surf' + alt);
  }
  assert.deepEqual(await page.locator('main h2').evaluateAll(nodes=>nodes.map(n=>n.id)), h2);
  assert.equal(await page.locator('main li').count(), 4);
  assert(await page.getByRole('main').isVisible());
  assert.equal(await page.locator('.asf-standard-language a[aria-current=page]').getAttribute('hreflang'), locale);
  assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1, document.body.scrollWidth > innerWidth + 1]), [false,false]);
}

(async () => {
  for (const sitemap of ['sitemap.xml','sitemap-rede.xml']) {
    const source = fs.readFileSync(path.join(root,sitemap),'utf8');
    for (const route of [pt,en]) assert.equal(source.split('<loc>https://asf.surf' + route + '</loc>').length,2);
  }
  const browser = await chromium.launch({headless:true});
  try {
    for (const [width, js] of [[320,false],[390,true],[1280,true]]) {
      const ctx = await browserContext(browser, width, js);
      try {
        const page = await ctx.newPage();
        assert.equal((await page.goto(origin + pt)).status(), 200);
        await assertPage(page,'pt-BR');
        await keyboardLink(page,page.locator('.asf-standard-language a[hreflang=en]'),en);
        await assertPage(page,'en');
        await keyboardLink(page,page.locator('main a[href="' + villa + '"]'),villa);
        assert.match(await page.locator('#secao-1').innerText(),/Villa Blu discount and booking code/);
        await page.goBack();
        await keyboardLink(page,page.locator('.asf-standard-language a[hreflang="pt-BR"]'),pt);
        await assertPage(page,'pt-BR');
        if (js) {
          for (const [lang, target] of [['en',en],['pt-BR',pt]]) {
            assert.equal((await page.goto(origin + trip + '?lang=' + lang + section)).status(),200);
            await page.locator('html[lang="' + lang + '"]').waitFor({state:'attached'});
            const link = page.locator(section + ' a[href="' + target + '"]');
            assert(await link.isVisible());
            await keyboardLink(page,link,target);
            await assertPage(page,lang);
          }
        }
        console.log('PASS guide language links, content, partner deep link and narrow layout:',width,'px, JS',js);
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
