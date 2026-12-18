'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root=path.resolve(__dirname,'..'), site='http://asf-diary.test', url=site+'/diario/';
const key='asf-diario-surf', draftKey='asf-ficha-para-diario';
const initial=[{data:'2026-11-23',praia:'Ubatuba',dur:45,mar:'🌱 Pequeno e tranquilo',notas:'Synthetic legacy <b>note</b>',unknown:{keep:true}}];
const draft='Beach and landmark: Synthetic beach only\nWhat you observed from the sand: Synthetic note';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
async function sandbox(browser,width) {
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
 ctx.writes=[];
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(!['GET','HEAD'].includes(r.request().method())){ctx.writes.push(r.request().method());return r.abort();}
  if(u.origin!==site)return r.abort();
  const rel=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
  const f=path.resolve(root,'.'+rel);
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:'Not found'});
  return r.fulfill({path:f,contentType:types[path.extname(f)]||'application/octet-stream'});
 });
 return ctx;
}
async function rendered(p,lang){
 const en=lang==='en';
 assert.equal(await p.locator('html').getAttribute('lang'),lang);
 assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),'https://asf.surf/diario/');
 assert.match(await p.title(),en?/Surf Journal/:/Diário de Surf/);
 assert(await p.getByRole('heading',{name:en?'Log a session':'Registrar sessão',exact:true}).isVisible());
 assert(await p.getByRole('button',{name:en?'Save session':'Salvar sessão',exact:true}).isVisible());
 assert.equal(await p.locator('.diario-idioma a[aria-current=page]').getAttribute('hreflang'),lang);
 assert.deepEqual(await p.evaluate(()=>[document.documentElement.scrollWidth>innerWidth+1,document.body.scrollWidth>innerWidth+1]),[false,false]);
}
async function switchTo(p,lang){
 const link=p.locator('.diario-idioma a[hreflang="'+lang+'"]');
 await link.focus();
 assert(await link.evaluate(el=>el===document.activeElement));
 await p.keyboard.press('Enter');
 await p.locator('html[lang="'+lang+'"]').waitFor({state:'attached'});
 await rendered(p,lang);
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const width of [320,390,1280]){
   const ctx=await sandbox(browser,width);
   try{
    await ctx.addInitScript(({key,draftKey,legacy,draft})=>{
     if(location.pathname!=='/diario/')return;
     if(!sessionStorage.getItem('isolated-test-seed')){
      localStorage.setItem(key,legacy);
      if(location.hash==='#da-ficha')sessionStorage.setItem(draftKey,draft);
      sessionStorage.setItem('isolated-test-seed','yes');
     }
    },{key,draftKey,legacy:JSON.stringify(initial),draft});
    const page=await ctx.newPage();
    assert.equal((await page.goto(url+'?lang=en&probe=1#da-ficha')).status(),200);await rendered(page,'en');
    assert.match(await page.locator('#aviso-diario').innerText(),/Worksheet notes added/);
    assert.equal(await page.locator('#fNotas').inputValue(),draft);
    assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),draftKey),null);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),JSON.stringify(initial));
    assert.match(await page.locator('#entries').innerText(),/Small and calm/);
    assert.match(await page.locator('#entries').innerText(),/Synthetic legacy <b>note<\/b>/);
    assert.equal(await page.locator('#entries .meta b').count(),0);
    assert.match(await page.locator('#badges').innerText(),/First session/);
    assert.equal(await page.getByRole('link',{name:'Prepare the surf session worksheet before you leave'}).getAttribute('href'),'/guias/boletim-das-ondas/en/#ficha');
    await page.locator('#fData').fill('2026-12-17');
    await page.locator('#fPraia').selectOption({label:'Other'});
    await page.locator('#fMar').selectOption({label:'💨 Windy'});
    await page.locator('#fDur').fill('35');
    await page.locator('#fNotas').fill(draft+'\nTemporary edit');
    await switchTo(page,'pt-BR');
    assert.equal(page.url(),url+'?probe=1#da-ficha');
    assert.match(await page.locator('#aviso-diario').innerText(),/Notas da ficha adicionadas/);
    assert.equal(await page.locator('#fMar option:checked').innerText(),'💨 Ventando');
    assert.equal(await page.locator('#fPraia option:checked').innerText(),'Outra');
    await switchTo(page,'en');
    assert.equal(new URL(page.url()).searchParams.get('probe'),'1');
    assert.equal(new URL(page.url()).hash,'#da-ficha');
    assert.equal(await page.locator('#fData').inputValue(),'2026-12-17');
    assert.equal(await page.locator('#fDur').inputValue(),'35');
    assert.equal(await page.locator('#fNotas').inputValue(),draft+'\nTemporary edit');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),JSON.stringify(initial));
    if(width===390){
     await page.getByRole('button',{name:'Save session',exact:true}).press('Enter');
     assert.equal(await page.locator('#aviso-diario').innerText(),'Session saved in this browser.');
     const saved=JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key));
     assert.deepEqual(saved,[...initial,{data:'2026-12-17',praia:'Outra',dur:35,mar:'💨 Ventando',notas:draft+'\nTemporary edit'}]);
     let nativeDialog='';
     page.once('dialog',d=>{nativeDialog=d.message();return d.dismiss();});
     await page.getByRole('button',{name:/Delete session on .* at Other/}).press('Enter');
     assert.match(nativeDialog,/Delete the session on .* at Other/);
     assert.deepEqual(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key)),saved);
     await page.reload();
     assert.equal(await page.locator('#fNotas').inputValue(),'');
     assert.equal(await page.locator('#entries article.entry').count(),2);
    }
    assert.deepEqual(ctx.writes,[]);
    console.log('PASS English journal: local history unchanged by language switch, draft once, form preserved',width,'px');
   }finally{await ctx.close();}
  }
  const broken=await sandbox(browser,390);
  try{
   await broken.addInitScript(k=>localStorage.setItem(k,'deliberately invalid legacy JSON'),key);
   const page=await broken.newPage();await page.goto(url+'?lang=en');
   assert.match(await page.locator('#aviso-diario').innerText(),/could not open your history/);
   await page.locator('#fNotas').fill('Synthetic unsaved notes');
   await page.getByRole('button',{name:'Save session',exact:true}).press('Enter');
   assert.match(await page.locator('#aviso-diario').innerText(),/could not save/);
   assert.equal(await page.locator('#fNotas').inputValue(),'Synthetic unsaved notes');
   await switchTo(page,'pt-BR');
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'deliberately invalid legacy JSON');
   assert.equal(await page.locator('#fNotas').inputValue(),'Synthetic unsaved notes');
   assert.deepEqual(broken.writes,[]);
   console.log('PASS legacy unreadable storage is never overwritten; unsaved text remains across the language switch');
  }finally{await broken.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
