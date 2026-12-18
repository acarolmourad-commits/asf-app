'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const origin = 'http://asf.test';
const site = 'https://asf.surf';
const pt = '/guias/boletim-das-ondas/';
const en = pt + 'en/';
const hash = '#ficha';
const forecastPt = '/guias/previsao-de-ondas/';
const forecastEn = forecastPt+'en/';
const termsPt = '/guias/surf-forecast/';
const termsEn = termsPt+'en/';
const diary = '/diario/?lang=en#da-ficha';
const clipboardKey = 'asf-ficha-para-diario';
const journalKey = 'asf-diario-surf';
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml'};
const checks = {
  'pt-BR':{route:pt, title:'Sua ficha do boletim', switch:'English', target:en, link:'ficha do boletim', fields:['Praia e ponto de referência','Dia, horário e fuso do boletim','O que o boletim indicava','O que você observou na areia']},
  'en':{route:en, title:'Your surf session worksheet', switch:'Português', target:pt, link:'session worksheet', fields:['Beach and landmark','Forecast date, time and time zone','What the forecast showed','What you observed from the sand']}
};

async function browserContext(browser, width, javaScriptEnabled) {
  const ctx = await browser.newContext({viewport:{width,height:850}, javaScriptEnabled, serviceWorkers:'block', reducedMotion:'reduce'});
  ctx.noWrites = [];
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (!['GET','HEAD'].includes(route.request().method())) {ctx.noWrites.push(route.request().method()); return route.abort();}
    if (u.origin !== origin) return route.abort();
    const rel = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    const file = path.resolve(root, '.' + rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404, body:'Not found'});
    return route.fulfill({path:file, contentType:types[path.extname(file)] || 'application/octet-stream'});
  });
  return ctx;
}

async function keyboardLink(page, link, expected) {
  assert.equal(await link.count(), 1);
  assert.equal(new URL(await link.getAttribute('href'), page.url()).pathname + new URL(await link.getAttribute('href'), page.url()).hash, expected);
  await link.focus();
  assert.equal(await link.evaluate(el => document.activeElement === el), true);
  await Promise.all([page.waitForURL(origin + expected), page.keyboard.press('Enter')]);
}

async function assertWorksheet(page, lang) {
  const x = checks[lang];
  assert.equal(await page.locator('html').getAttribute('lang'), lang);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), site + x.route);
  assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), site + x.route);
  for (const [locale, target] of [['pt-BR',pt],['en',en],['x-default',pt]]) {
    assert.equal(await page.locator('link[hreflang="' + locale + '"]').getAttribute('href'), site + target);
  }
  assert(await page.getByRole('heading',{name:x.title,exact:true}).isVisible());
  assert.equal(await page.locator('#ficha input, #ficha textarea').count(),4);
  for (const label of x.fields) {
    const input = page.getByLabel(label,{exact:true});
    assert(await input.isVisible());
    assert((await input.getAttribute('placeholder')).length > 10);
  }
  assert.equal(await page.locator('#ficha nav a[aria-current=page]').getAttribute('hreflang'),lang);
  assert.deepEqual(await page.evaluate(()=>[document.documentElement.scrollWidth>innerWidth+1,document.body.scrollWidth>innerWidth+1]),[false,false]);
}

async function verifyForecast(page) {
  assert.equal((await page.goto(origin+en)).status(),200);
  const entries=page.locator('a[href="'+forecastEn+'"][hreflang="en"]');
  assert.equal(await entries.count(),2,'both English wave report entry points use the English forecast guide');
  const guideLink=page.getByRole('link',{name:'Wave forecast guide',exact:true});
  await keyboardLink(page,guideLink,forecastEn);
  const assertForecast=async (language,route)=>{
    assert.equal(await page.locator('html').getAttribute('lang'),language);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),site+route);
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),site+route);
    for(const [lang,target] of [['pt-BR',forecastPt],['en',forecastEn],['x-default',forecastPt]]) {
      assert.equal(await page.locator('link[hreflang="'+lang+'"]').getAttribute('href'),site+target);
    }
    assert.equal(await page.locator('main article h2').count(),8);
    assert.equal(await page.locator('main article li').count(),5);
    assert.equal(await page.locator('main article h3').count(),3);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  await assertForecast('en',forecastEn);
  assert.match(await page.locator('main .notice').innerText(),/official advisories.*stay out of the water/);
  const terms = page.getByRole('link',{name:'surf forecast terms guide (EN/PT)',exact:true});
  assert.equal(await terms.getAttribute('hreflang'),'en');
  assert.equal(await terms.getAttribute('href'),termsEn);
  for(const name of ['ASF Map (Portuguese)','ASF Reading the Sea (Portuguese)','ASF Surf Safety (Portuguese)']) {
    assert.equal(await page.getByRole('link',{name,exact:true}).getAttribute('hreflang'),'pt-BR');
  }
  const languageMenu=page.locator('.asf-standard-language');
  await keyboardLink(page,languageMenu.getByRole('link',{name:'Português',exact:true}),forecastPt);
  await assertForecast('pt-BR',forecastPt);
  assert.match(await page.locator('main .notice').innerText(),/avisos oficiais. Na dúvida, não entre/);
  await keyboardLink(page,languageMenu.getByRole('link',{name:'English',exact:true}),forecastEn);
  await assertForecast('en',forecastEn);
  await keyboardLink(page,page.getByRole('link',{name:'surf session worksheet',exact:true}),en+hash);
  await assertWorksheet(page,'en');
}
async function verifyTerms(page) {
  assert.equal((await page.goto(origin+en)).status(),200);
  assert.equal(await page.locator('a[href="'+termsEn+'"][hreflang="en"]').count(),2);
  await keyboardLink(page,page.getByRole('link',{name:'Surf forecast terms (EN/PT)',exact:true}),termsEn);
  const check=async(lang,route)=>{
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),site+route);
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),site+route);
    for(const [locale,target] of [['en',termsEn],['pt-BR',termsPt],['x-default',termsPt]]){
      assert.equal(await page.locator('link[hreflang="'+locale+'"]').getAttribute('href'),site+target);
    }
    assert.equal(await page.locator('main table tr').count(),7);
    assert.equal(await page.locator('main article h3').count(),3);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  await check('en',termsEn);
  assert.deepEqual(await page.locator('main table td[lang="pt-BR"]').allTextContents(),
    ['Altura da ondulação','Período','Direção do swell','Vento','Maré','Temperatura da água']);
  assert.match(await page.locator('main .notice').innerText(),/model estimates, not guarantees.*official advisories/);
  for(const label of ['ASF Glossary (Portuguese)','ASF Weather (Portuguese)','ASF Reading the Sea (Portuguese)']){
    assert.equal(await page.getByRole('link',{name:label,exact:true}).getAttribute('hreflang'),'pt-BR');
  }
  await keyboardLink(page,page.locator('.asf-standard-language').getByRole('link',{name:'Português',exact:true}),termsPt);
  await check('pt-BR',termsPt);
  assert.match(await page.locator('main .notice').innerText(),/modelo, não garantia.*avisos oficiais/);
  await keyboardLink(page,page.locator('.asf-standard-language').getByRole('link',{name:'English',exact:true}),termsEn);
  await check('en',termsEn);
  await keyboardLink(page,page.locator('main').getByRole('link',{name:'wave forecast guide',exact:true}),forecastEn);
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await keyboardLink(page,page.getByRole('link',{name:'surf forecast terms guide (EN/PT)',exact:true}),termsEn);
  await keyboardLink(page,page.getByRole('link',{name:'Surf session worksheet',exact:true}),en+hash);
  await assertWorksheet(page,'en');
}
async function verifyTransfer(browser) {
  const ctx = await browserContext(browser,390,true);
  try {
    const page = await ctx.newPage();
    await page.goto(origin+en+hash);
    const transfer = page.getByRole('button',{name:'Take my notes to the Surf Journal'});
    assert(await transfer.isVisible());
    await transfer.press('Enter');
    assert.match(await page.locator('#aviso-ficha').innerText(),/Fill in at least one field/);
    const beach = page.getByLabel('Beach and landmark',{exact:true});
    assert.equal(await beach.evaluate(el => document.activeElement === el), true);
    await beach.fill('Synthetic beach A');
    const literal = 'Test only: <b>no HTML</b>\non a second line';
    await page.getByLabel('What you observed from the sand',{exact:true}).fill(literal);
    assert.equal(await page.evaluate(key=>sessionStorage.getItem(key), clipboardKey),null);
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({media:'print'});
    assert.deepEqual(await page.locator('.ficha-impressao').allTextContents(),['Synthetic beach A','','',literal]);
    assert(!await page.locator('#exemplo-ficha').isVisible());
    assert(!await page.locator('#ficha nav').isVisible());
    assert(!await transfer.isVisible());
    await page.emulateMedia({media:'screen'});
    await Promise.all([page.waitForURL(origin+diary),transfer.press('Enter')]);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('#fNotas').inputValue(),'Beach and landmark: Synthetic beach A\nWhat you observed from the sand: '+literal);
    assert.deepEqual(await page.evaluate(([session,local])=>[sessionStorage.getItem(session),localStorage.getItem(local)],[clipboardKey,journalKey]),[null,null]);
    await page.reload();
    assert.equal(await page.locator('#fNotas').inputValue(),'');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),journalKey),null);
    assert.deepEqual(ctx.noWrites,[]);
    console.log('PASS English worksheet: focus on empty, printable literal notes, hand-off once to the EN journal, no persistence or HTTP writes');
  } finally { await ctx.close(); }

  const blocked = await browserContext(browser,390,true);
  try {
    await blocked.addInitScript(key=>{
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(this===sessionStorage && k===key) throw new DOMException('Test restriction','SecurityError');return original.call(this,k,v);};
    },clipboardKey);
    const page=await blocked.newPage();
    await page.goto(origin+en+hash);
    await page.getByLabel('Beach and landmark',{exact:true}).fill('Synthetic beach B');
    await page.getByRole('button',{name:'Take my notes to the Surf Journal'}).press('Enter');
    assert.match(await page.locator('#aviso-ficha').innerText(),/blocked the transfer.*print the worksheet/);
    assert.equal(page.url(),origin+en+hash);
    assert.equal(await page.getByLabel('Beach and landmark',{exact:true}).inputValue(),'Synthetic beach B');
    console.log('PASS EN storage-denied fallback leaves worksheet and typed text intact');
  } finally { await blocked.close(); }
}

(async () => {
  for (const sitemap of ['sitemap.xml','sitemap-rede.xml']) {
    const s = fs.readFileSync(path.join(root,sitemap),'utf8');
    for (const route of [pt,en,forecastPt,forecastEn,termsPt,termsEn]) assert.equal(s.split('<loc>'+site+route+'</loc>').length,2);
  }
  const browser = await chromium.launch({headless:true});
  try {
    for (const [width, js] of [[320,false],[390,true],[1280,true]]) {
      const ctx = await browserContext(browser,width,js);
      try {
        const page = await ctx.newPage();
        assert.equal((await page.goto(origin+pt+hash)).status(),200);
        await assertWorksheet(page,'pt-BR');
        await keyboardLink(page,page.locator('#ficha nav').getByRole('link',{name:'English',exact:true}),en+hash);
        await assertWorksheet(page,'en');
        await keyboardLink(page,page.locator('#ficha nav').getByRole('link',{name:'Português',exact:true}),pt+hash);
        if (!js) assert(!await page.locator('#transferir-ficha').isVisible());
        if (js) {
          for (const [lang,x] of Object.entries(checks)) {
            assert.equal((await page.goto(origin+'/surf-trip/?lang='+lang+'#bate-volta')).status(),200);
            await page.locator('html[lang="'+lang+'"]').waitFor({state:'attached'});
            const links=page.getByRole('link',{name:x.link,exact:true});
            assert.equal(await links.count(),3);
            for (const a of await links.all()) {
              assert(await a.isVisible());
              assert.equal(new URL(await a.getAttribute('href'),page.url()).href,origin+x.route+hash);
            }
            await keyboardLink(page,links.first(),x.route+hash);
            await assertWorksheet(page,lang);
          }
        }
        await verifyForecast(page);
        await verifyTerms(page);
        assert.deepEqual(ctx.noWrites,[]);
        console.log('PASS bilingual worksheet, forecast guide and terms: keyboard, layout, metadata and safety labels at',width,'px; JS',js);
      } finally { await ctx.close(); }
    }
    await verifyTransfer(browser);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
