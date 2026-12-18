/*
 * Membership card language and flow regression. HTML/assets are checkout files.
 * Supabase is a local JavaScript fixture; every external or non-GET request is blocked.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin='https://asf.surf';
const issue='/emitir.html', recovery='/recuperar-carteirinha.html';
const mail='surfer@example.invalid', fakeNumber='ASF-TEST001';
const mockClient = `
window.cardTestCalls=[];
window.supabase={createClient(){
 return {
  auth:{
   async getSession(){
    const isCallback=new URLSearchParams(location.search).get('code')==='test-only';
    return {data:{session:isCallback?{user:{email:'surfer@example.invalid'},access_token:'test-only'}:null}};
   },
   async signInWithOtp(params){window.cardTestCalls.push(['otp',params]);return {error:null};}
  },
  async rpc(name){
   window.cardTestCalls.push(['rpc',name]);
   return {data:[{numero:'ASF-TEST001',nome:'Fixture Member',nivel:'Intermediária',validade:'2099-06-21',ativo:true}]};
  }
 };
}};
`;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
async function contextFor(browser, options={}){
 const context=await browser.newContext({viewport:{width:options.width||390,height:900},javaScriptEnabled:!options.noJs,serviceWorkers:'block'});
 const outbound=[];
 await context.route('**/*',async route=>{
  const req=route.request(), url=new URL(req.url());
  if(req.method()!=='GET'){outbound.push(req.method());return route.abort();}
  if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.startsWith('/npm/@supabase/supabase-js@')){
   return route.fulfill({contentType:'application/javascript',body:mockClient});
  }
  if(url.origin!==origin){
   if(url.hostname.endsWith('.supabase.co'))outbound.push('Supabase');
   return route.abort();
  }
  const file=path.join(root,url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname);
  if(!file.startsWith(root+path.sep))return route.abort();
  try{return await route.fulfill({contentType:mime[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
  catch{return route.abort();}
 });
 const page=await context.newPage();
 page.setDefaultTimeout(7000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 if(options.storageDenied) await page.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}});});
 return {context,page,assertNoOutbound(){assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);}};
}
const go=(page,url)=>page.goto(origin+url,{waitUntil:'domcontentloaded'});
async function checkSelection(page,lang){
 // Click may reach the new document before the boot script has set its locale.
 await page.locator(`#asf-card-language a[lang="${lang}"][aria-current]`).waitFor({state:'attached'});
 assert.equal(await page.locator('html').getAttribute('lang'),lang);
 const active=page.locator('#asf-card-language a[aria-current]');
 assert.equal(await active.count(),1);
 assert.equal(await active.getAttribute('lang'),lang);
}
async function checkFit(page){
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 && document.body.scrollWidth<=innerWidth+1));
}
async function fillIssue(page){
 await page.locator('#cad-nome').fill('Fixture Member');
 await page.locator('#cad-email').fill('SURFER@example.invalid');
 await page.locator('#cad-nivel').selectOption('Intermediária');
 await page.locator('#cad-consent').check();
}
async function main(){
 const browser=await chromium.launch({headless:true,...(process.env.ASF_CHROMIUM_PATH?{executablePath:process.env.ASF_CHROMIUM_PATH}:{})});
 try {
  const t=await contextFor(browser,{width:320}), p=t.page;
  await go(p,'/beneficios/en/#usar-carteirinha');
  await p.getByRole('link',{name:'Get your ASF membership card',exact:true}).click();
  await checkSelection(p,'en');await checkFit(p);
  assert.match(await p.locator('h1').innerText(),/Your membership card/);
  assert.equal(await p.locator('#cad-nivel option[value="Intermediária"]').innerText(),'Intermediate');
  assert.match(await p.locator('label[for=cad-consent]').innerText(),/represented by a hash/);
  assert.equal(await p.getByRole('link',{name:'Privacy Policy (in Portuguese)',exact:true}).getAttribute('href'),'./privacidade.html');
  assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),'noindex,follow');
  await p.locator('#cad-submit').click();
  assert.deepEqual(await p.evaluate(()=>window.cardTestCalls),[],'Empty required fields must not reach auth');
  await fillIssue(p);
  await p.locator('#cad-submit').click();
  await p.getByText(/We sent a confirmation link/).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.cardTestCalls),[['otp',{email:mail,options:{emailRedirectTo:origin+issue,shouldCreateUser:true}}]]);
  assert(await p.locator('#resultado-section').isHidden());
  await go(p,issue+'?code=test-only');
  await checkSelection(p,'en');
  await p.getByText(/Email confirmed/).waitFor();
  assert.equal(await p.locator('#cad-nivel').inputValue(),'Intermediária');
  await p.evaluate(()=>{ASF_CARD.sbRpc=async (name,payload)=>{
   window.cardTestCalls.push(['rpc',name,payload]);
   return [{numero:'ASF-TEST001',validade:'2099-06-21',status:'existente'}];
  };});
  await p.getByRole('button',{name:'Finish registration'}).click();
  await p.getByText(/Registration updated/).waitFor();
  assert.match(await p.locator('#resultado-section').innerText(),/Member number[\s\S]+ASF-TEST001[\s\S]+Download PNG/i);
  assert.equal(await p.locator('#asf-card-visual a').getAttribute('href'),origin+'/verificar.html?numero='+fakeNumber);
  const [[kind,method,payload]]=await p.evaluate(()=>window.cardTestCalls);
  assert.equal(kind,'rpc');
  assert.equal(method,'emitir_carteirinha');
  assert.equal(payload.p_nivel,'Intermediária');
  assert.match(payload.p_email_hash,/^[0-9a-f]{64}$/);
  assert(!Object.values(payload).includes(mail));
  assert.equal(await p.evaluate(()=>localStorage.getItem('asf_card_pending_issue')),null);
  await checkFit(p);
  const issueDownload=p.waitForEvent('download');
  await p.getByRole('button',{name:/Download PNG/}).click();
  assert.equal((await issueDownload).suggestedFilename(),'carteirinha-asf.png');

  await go(p,'/parcerias/en/');
  await p.getByRole('link',{name:'My membership card',exact:true}).click();
  assert.equal(new URL(p.url()).search,'?lang=en');
  await p.getByRole('link',{name:'Recover your card',exact:true}).click();
  assert.equal(new URL(p.url()).pathname,recovery);await checkSelection(p,'en');await checkFit(p);
  await p.locator('#email').fill(mail);
  await p.locator('#submit').click();
  await p.getByText(/Open the confirmation link sent/).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.cardTestCalls),[['otp',{email:mail,options:{emailRedirectTo:origin+recovery,shouldCreateUser:true}}]]);
  await go(p,recovery+'?code=test-only');
  await checkSelection(p,'en');
  await p.getByText(/Your card was recovered/).waitFor();
  assert.equal(await p.locator('#member-level').innerText(),'Intermediate');
  assert.equal(await p.locator('#verify-link').getAttribute('href'),origin+'/verificar.html?numero='+fakeNumber);
  assert.deepEqual(await p.evaluate(()=>window.cardTestCalls),[['rpc','recuperar_carteirinha']]);
  await checkFit(p);
  const recoveryDownload=p.waitForEvent('download');
  await p.getByRole('button',{name:'Download membership card (PNG)'}).click();
  assert.equal((await recoveryDownload).suggestedFilename(),'carteirinha-asf.png');
  await go(p,recovery+'?lang=en#error=expired');
  await p.getByText(/has expired or has already been used/).waitFor();
  await p.getByRole('link',{name:'Português'}).click();
  await checkSelection(p,'pt-BR');
  assert.equal(await p.locator('#submit').innerText(),'Enviar link seguro');

  await go(p,issue+'?lang=en#error_code=otp_expired');
  await p.getByText(/has expired or couldn’t be verified/).waitFor();
  t.assertNoOutbound();await t.context.close();

  const b=await contextFor(browser,{storageDenied:true});
  await go(b.page,issue+'?lang=en');await checkSelection(b.page,'en');
  await fillIssue(b.page);await b.page.locator('#cad-submit').click();
  await b.page.getByText(/didn’t request a new confirmation email/).waitFor();
  assert.deepEqual(await b.page.evaluate(()=>window.cardTestCalls),[]);
  await go(b.page,recovery+'?lang=en');await checkSelection(b.page,'en');
  b.assertNoOutbound();await b.context.close();

  const partners=['lapoint','stoke-travel','imagine-surf-school','surfside-maresias','villa-blu','surfmappers'];
  for(const slug of partners){
   for(const storageDenied of [false,true]){
    const entry=await contextFor(browser,{storageDenied});
    try {
     await go(entry.page,'/parcerias/'+slug+'/en/');
     const links=entry.page.locator('a[href^="/emitir.html"]');
     assert(await links.count()>0, slug+': no card link');
     for(const href of await links.evaluateAll(anchors=>anchors.map(a=>[a.getAttribute('href'),a.hreflang,a.textContent.trim()]))) {
      assert.deepEqual(href.slice(0,2),[issue+'?lang=en','en'],slug);
      assert.doesNotMatch(href[2],/in Portuguese/i,slug);
     }
     await links.first().press('Enter');
     assert.equal(entry.page.url(),origin+issue+'?lang=en',slug);
     await checkSelection(entry.page,'en');
     assert.match(await entry.page.locator('h1').innerText(),/Your membership card/);
     assert.equal(await entry.page.locator('#cad-email').inputValue(),'');
     assert.deepEqual(await entry.page.evaluate(()=>window.cardTestCalls),[]);
     entry.assertNoOutbound();
    } finally {await entry.context.close();}
   }
  }

  const n=await contextFor(browser,{noJs:true,width:390});
  await go(n.page,issue+'?lang=en');assert(await n.page.locator('#cad-email').isDisabled());
  await go(n.page,recovery+'?lang=en');assert(await n.page.locator('#email').isDisabled());
  n.assertNoOutbound();await n.context.close();
  console.log('PASS: PT/EN selection, 320px layout, partner links, exact unchanged OTP/QR routes, mocked registration and recovery, validation, callback, expiry and storage/no-JS safeguards. No external requests to Supabase.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
