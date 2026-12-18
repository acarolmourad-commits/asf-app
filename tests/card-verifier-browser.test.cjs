// Offline only. With Playwright installed, run:
// ASF_CHROMIUM_PATH=/path/to/chromium node --test tests/card-verifier-browser.test.cjs
'use strict';
const {before, after, test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const ASFSite = 'https://asf.surf';
const routeURL = ASFSite + '/verificar.html';
const code = 'ASF-QATEST01';
const repo = path.join(__dirname, '..');
const assets = new Map([
  ['/verificar.html', ['verificar.html', 'text/html; charset=utf-8']],
  ['/asf-standard.js', ['asf-standard.js', 'text/javascript; charset=utf-8']],
  ['/asf-standard.css', ['asf-standard.css', 'text/css; charset=utf-8']],
]);
let browser;

before(async () => {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.ASF_CHROMIUM_PATH ? {executablePath: process.env.ASF_CHROMIUM_PATH} : {}),
  });
});
after(async () => { await browser?.close(); });

async function openVerifier(scenario, url) {
  const context = await browser.newContext({viewport:{width:320,height:780}, serviceWorkers:'block'});
  // Fulfill only the three static same-origin GETs. No browser POST, external
  // asset, remote card lookup, or request retry can hit the real network.
  const unexpected = [];
  await context.route('**/*', async route => {
    const request = route.request();
    const target = new URL(request.url());
    const asset = assets.get(target.pathname);
    if (request.method() !== 'GET') unexpected.push(request.method());
    if (!asset || target.origin !== ASFSite || request.method() !== 'GET') return route.abort();
    const [filename, contentType] = asset;
    return route.fulfill({status:200, body:fs.readFileSync(path.join(repo,filename)), contentType});
  });
  await context.addInitScript(config => {
    for (const key of ['localStorage','sessionStorage']) {
      Object.defineProperty(window,key,{get(){throw new DOMException('Unavailable in offline QA','SecurityError');}});
    }
    window.__lookups = [];
    let release;
    if (config.delayed) window.__releaseVerifier = () => release();
    window.fetch = async (target, options) => {
      window.__lookups.push({endpoint:new URL(target).pathname, method:options.method, payload:JSON.parse(options.body)});
      if (config.delayed) await new Promise(resolve => {release = resolve;});
      if (config.reject) throw new Error('Synthetic connection failure');
      return {ok:!config.httpError, json:async()=>config.rows};
    };
  }, scenario);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  return {context,page,errors,unexpected};
}

async function status(page, title, className, text) {
  const box = page.getByRole('status');
  await box.locator('.titulo').getByText(title,{exact:true}).waitFor();
  assert.ok(await box.locator('.status').evaluate((node,name)=>node.classList.contains(name),className));
  assert.match(await box.innerText(),text);
}

const oldPayload = {endpoint:'/rest/v1/rpc/verificar_carteirinha',method:'POST',payload:{p_numero:code}};
const longFixture = '?numero=%20asf-qatest01%20&origin=qr&origin=test#fixture';

const cases = [
  ['valid', {rows:[{valida:true,ativo:true,nivel:'Intermediária',validade:'2035-12-31'}]}, 'Carteirinha válida', 'Valid membership card','valida',/Nível: Intermediária.*31\/12\/2035/, /Level: Intermediate.*31\/12\/2035/],
  ['valid beginner', {rows:[{valida:true,ativo:true,nivel:'Iniciante',validade:'2035-12-31'}]}, 'Carteirinha válida', 'Valid membership card','valida',/Nível: Iniciante/, /Level: Beginner/],
  ['valid advanced', {rows:[{valida:true,ativo:true,nivel:'Avançada',validade:'2035-12-31'}]}, 'Carteirinha válida', 'Valid membership card','valida',/Nível: Avançada/, /Level: Advanced/],
  ['valid unknown level', {rows:[{valida:true,ativo:true,nivel:'Fixture tier',validade:'2035-12-31'}]}, 'Carteirinha válida', 'Valid membership card','valida',/Nível: Fixture tier/, /Level: Fixture tier/],
  ['expired', {rows:[{valida:false,ativo:true,validade:'2020-12-31'}]}, 'Carteirinha expirada', 'Expired membership card','invalida',/Validade encerrada em 31\/12\/2020/, /Validity ended on 31\/12\/2020/],
  ['inactive', {rows:[{valida:false,ativo:false,validade:'2099-12-31'}]}, 'Carteirinha inativa', 'Inactive membership card','invalida',/Data de vencimento registrada: 31\/12\/2099. Fale com a ASF/, /Recorded expiry date: 31\/12\/2099 .* Contact ASF/],
  ['not found', {rows:[]}, 'Carteirinha não encontrada', 'Membership card not found','invalida',/não consta no registro oficial ASF/, /not in the official ASF registry/],
  ['HTTP error', {httpError:true}, 'Não foi possível confirmar online', 'Unable to verify online','pendente',/Não considere a carteirinha válida/, /Do not accept the card as valid/],
  ['network error', {reject:true}, 'Não foi possível confirmar online', 'Unable to verify online','pendente',/Não considere a carteirinha válida/, /Do not accept the card as valid/],
];
for (const [name,fixture,pt,en,cls,ptText,enText] of cases) {
  test('offline verifier: ' + name, async () => {
    const {context,page,errors,unexpected} = await openVerifier(fixture,routeURL+longFixture);
    try {
      await status(page,pt,cls,ptText);
      if (name==='inactive') assert.doesNotMatch(await page.getByRole('status').innerText(),/validade encerrada|renovar/i);
      assert.equal(await page.locator('#verifier-lang-pt').getAttribute('aria-current'),'page');
      assert.equal(await page.locator('#resultado .numero').innerText(),code);
      assert.deepEqual(await page.evaluate(()=>window.__lookups),[oldPayload]);
      const input = new URL(page.url());
      await page.getByRole('link',{name:'English',exact:true}).press('Enter');
      await status(page,en,cls,enText);
      if (name==='inactive') assert.doesNotMatch(await page.getByRole('status').innerText(),/validity ended|renew/i);
      const translated = new URL(page.url());
      assert.equal(translated.pathname,input.pathname);
      assert.equal(translated.hash,input.hash);
      assert.equal(translated.searchParams.get('numero'),input.searchParams.get('numero'));
      assert.deepEqual(translated.searchParams.getAll('origin'),input.searchParams.getAll('origin'));
      assert.equal(translated.searchParams.get('lang'),'en');
      assert.equal(await page.locator('html').getAttribute('lang'),'en');
      assert.equal(await page.getByRole('heading',{name:'Membership Card Verification',exact:true}).count(),1);
      assert.equal(await page.locator('#verifier-back').getAttribute('href'),'index.html?lang=en');
      assert.equal(await page.locator('#verifier-lang-en').getAttribute('aria-current'),'page');
      assert.deepEqual(await page.evaluate(()=>window.__lookups),[oldPayload]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if (name==='valid') {
        await page.reload();
        await status(page,en,cls,enText);
        assert.deepEqual(await page.evaluate(()=>window.__lookups),[oldPayload]);
      }
      await page.getByRole('link',{name:'Português',exact:true}).press('Enter');
      await status(page,pt,cls,ptText);
      assert.equal(new URL(page.url()).searchParams.get('lang'),'pt-BR');
      assert.equal(await page.locator('#verifier-back').getAttribute('href'),'index.html');
      assert.deepEqual(await page.evaluate(()=>window.__lookups),[oldPayload]);
      assert.deepEqual(unexpected,[]);
      assert.deepEqual(errors,[]);
    } finally {await context.close();}
  });
}

test('missing card follows existing no-lookup path in English', async () => {
  const {context,page,unexpected} = await openVerifier({rows:[]},routeURL+'?lang=en');
  try {
    await status(page,'Membership card not recognized','invalida',/No card number provided/);
    assert.deepEqual(await page.evaluate(()=>window.__lookups),[]);
    assert.deepEqual(unexpected,[]);
  } finally {await context.close();}
});

test('invalid format on network failure keeps prior normalized request and fallback', async () => {
  const {context,page,unexpected} = await openVerifier({reject:true},routeURL+'?numero=not-a-card&lang=en');
  try {
    await status(page,'Membership card not recognized','invalida',/official ASF format/);
    assert.deepEqual(await page.evaluate(()=>window.__lookups),[{...oldPayload,payload:{p_numero:'NOT-A-CARD'}}]);
    assert.deepEqual(unexpected,[]);
  } finally {await context.close();}
});

test('changing language during a single mocked lookup renders the eventual result in that language', async () => {
  const {context,page,unexpected} = await openVerifier({delayed:true,rows:[]},routeURL+longFixture);
  try {
    await page.getByRole('link',{name:'English',exact:true}).press('Enter');
    assert.equal(new URL(page.url()).searchParams.get('lang'),'en');
    await page.evaluate(()=>window.__releaseVerifier());
    await status(page,'Membership card not found','invalida',/not in the official ASF registry/);
    assert.deepEqual(await page.evaluate(()=>window.__lookups),[oldPayload]);
    assert.deepEqual(unexpected,[]);
  } finally {await context.close();}
});
