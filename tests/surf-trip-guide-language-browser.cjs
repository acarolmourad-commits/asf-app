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
const englishSatellites = [
 ['ASF Forecast','https://previsao.asf.surf/?lang=en'],
 ['ASF Surf Journal','https://diario.asf.surf/?lang=en'],
];
const h2 = ['destino','previsao','equipamento','hospedagem','aprendizado','antes-de-reservar'];
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml'};

async function browserContext(browser, width, javaScriptEnabled) {
  const ctx = await browser.newContext({viewport:{width,height:850}, javaScriptEnabled, serviceWorkers:'block', reducedMotion:'reduce'});
  await ctx.route('**/*', async route => {
    const request = route.request();
    const u = new URL(request.url());
    if(request.isNavigationRequest()&&request.method()==='GET'&&englishSatellites.some(([,url])=>url===u.href)){
      assert.equal(request.postData(),null);
      return route.fulfill({status:200,contentType:'text/html',body:'<h1>Isolated satellite navigation fixture</h1>'});
    }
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

async function assertJournalRoute(page, width, js) {
  for(const language of js?['pt-BR','en']:['pt-BR']){
    const en=language==='en';
    const current=trip+(js?'?lang='+language:'');
    const target='/diario/'+(en?'?lang=en':'')+'#registrar';
    await page.goto(origin+current);
    await page.locator('html[lang="'+language+'"]').waitFor({state:'attached'});
    const label=en?'📓 Surf Journal: log a session after your trip':'📓 Diário de Surf: registre sua sessão depois da viagem';
    const link=page.getByRole('link',{name:label,exact:true});
    assert.equal(await link.getAttribute('id'),'trip-journal-link');
    assert.equal(await link.getAttribute('href'),'..'+target);
    assert.equal(await link.getAttribute('target'),null);
    assert.equal(await link.locator('span:visible').count(),1);
    assert.ok(await link.evaluate(a=>a.scrollWidth<=a.clientWidth+1),'label wraps at '+width);
    await link.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
    await Promise.all([page.waitForURL(origin+target),page.keyboard.press('Enter')]);
    const form=page.locator('#registrar:target');
    await form.getByRole('heading',{name:en?'Log a session':'Registrar sessão',exact:true}).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),language);
    for(const notes of await form.locator('textarea').all())assert.equal(await notes.inputValue(),'','no planner data forwarded');
  }
}

async function verifyPostSurfGuide(page,width,js){
  const portuguese='/guias/pos-surf-e-aprendizado/';
  const english=portuguese+'en/';
  for(const locale of ['pt-BR','en']){
    const en=locale==='en';
    const route=en?english:portuguese;
    const title=en?'Turn your surf session into something you can learn from':'Depois do surf, transforme experiência em aprendizado';
    if(!en)await page.goto(origin+portuguese);
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),locale);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://asf.surf'+route);
    for(const [language,destination] of [['pt-BR',portuguese],['en',english],['x-default',portuguese]]){
      assert.equal(await page.locator('link[hreflang="'+language+'"]').getAttribute('href'),'https://asf.surf'+destination);
    }
    assert.equal(await page.locator('article h2').count(),7);
    assert.equal(await page.locator('article .notice').count(),2);
    assert.match(await page.locator('#rever-sessao .notice').innerText(),en?/stay in this browser.*not automatically linked.*synced across devices/:/ficam neste navegador.*não acompanham automaticamente.*sincronizados entre aparelhos/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' px: guide has no horizontal overflow');
    if(en){
      const monolingual=page.locator('article a[hreflang="pt-BR"]');
      assert.equal(await monolingual.count(),10);
      assert.ok((await monolingual.allTextContents()).every(label=>label.endsWith('(in Portuguese)')));
    }
    for(const [label,destination] of [
      [en?'ASF Surf Journal':'ASF Diário','/diario/'+(en?'?lang=en':'')+'#registrar'],
      [en?'Surf Journal history':'histórico do Diário','/diario/'+(en?'?lang=en':'')+'#historico'],
      [en?'forecast worksheet':'ficha do boletim','/guias/boletim-das-ondas/'+(en?'en/':'')+'#ficha'],
      [en?'Surf Trip Planner':'planejador de surf trip','/surf-trip/'+(en?'?lang=en':'')],
    ]) assert.equal(await page.locator('article').getByRole('link',{name:label,exact:true}).getAttribute('href'),destination);
    const alternate=en?'pt-BR':'en';
    await keyboardLink(page,page.locator('.asf-standard-language a[hreflang="'+alternate+'"]'),en?portuguese:english);
  }
  if(!js)return;
  const form='/diario/?lang=en#registrar';
  await page.goto(origin+english+'#rever-sessao');
  assert.ok(await page.locator('#rever-sessao:target').isVisible());
  await keyboardLink(page,page.getByRole('link',{name:'ASF Surf Journal',exact:true}),form);
  await page.locator('#registrar:target').getByRole('heading',{name:'Log a session',exact:true}).waitFor();
  await keyboardLink(page,page.getByRole('link',{name:'Use your notes to plan the next lesson',exact:true}),english+'#rever-sessao');
  await page.locator('#rever-sessao:target').getByRole('heading',{name:'From your last session to your next question',exact:true}).waitFor();
  for(const [label,dest,id] of [
    ['Surf Journal history','/diario/?lang=en#historico','historico'],
    ['forecast worksheet','/guias/boletim-das-ondas/en/#ficha','ficha'],
    ['Surf Trip Planner','/surf-trip/?lang=en','orcamento'],
  ]){
    await keyboardLink(page,page.getByRole('link',{name:label,exact:true}),dest);
    await page.locator('#'+id).waitFor({state:'visible'});
    await page.locator('html[lang="en"]').waitFor({state:'attached'});
    await page.goto(origin+english+'#rever-sessao');
  }
  await page.goto(origin+'/diario/');
  const ptCta=page.getByRole('link',{name:'Usar as notas para planejar a próxima aula',exact:true});
  assert.equal(await ptCta.getAttribute('href'),'../guias/pos-surf-e-aprendizado/#rever-sessao');
  await keyboardLink(page,ptCta,portuguese+'#rever-sessao');
  assert.equal(await page.locator('html').getAttribute('lang'),'pt-BR');
  console.log('PASS Post-surf guide EN/PT and same-origin app links:',width,'px, no form, notes or history data inspected');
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
    for (const route of [pt,en,'/guias/pos-surf-e-aprendizado/','/guias/pos-surf-e-aprendizado/en/']) assert.equal(source.split('<loc>https://asf.surf' + route + '</loc>').length,2);
  }
  const browser = await chromium.launch({headless:true,...(process.env.ASF_CHROMIUM_PATH?{executablePath:process.env.ASF_CHROMIUM_PATH}:{})});
  try {
    for (const [width, js] of [[320,false],[390,true],[1280,true]]) {
      const ctx = await browserContext(browser, width, js);
      try {
        const page = await ctx.newPage();
        assert.equal((await page.goto(origin + pt)).status(), 200);
        await assertPage(page,'pt-BR');
        await keyboardLink(page,page.locator('.asf-standard-language a[hreflang=en]'),en);
        await assertPage(page,'en');
        for(const [label,url] of englishSatellites){
          const link=page.locator('main').getByRole('link',{name:label,exact:true});
          assert.equal(await link.getAttribute('href'),url);
          assert.equal(await link.getAttribute('target'),null);
          await link.press('Shift+Tab');
          await page.keyboard.press('Tab');
          assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
          await Promise.all([page.waitForURL(url),page.keyboard.press('Enter')]);
          await page.getByRole('heading',{name:'Isolated satellite navigation fixture',exact:true}).waitFor();
          await page.goBack();
          await assertPage(page,'en');
        }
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
        await assertJournalRoute(page,width,js);
        await verifyPostSurfGuide(page,width,js);
        console.log('PASS guide language links, content, partner deep link and narrow layout:',width,'px, JS',js);
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
