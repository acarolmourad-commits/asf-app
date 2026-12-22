// Browser regression for app search, category combinations and accessible recovery.
// External requests are blocked; no authentication, member records or mail are used.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'test-results/navigation');
fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{let u=new URL(req.url,'http://local');let name=decodeURIComponent(u.pathname).replace(/^\/asf-app\//,'/');let p=path.join(root,name);if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');if(!fs.existsSync(p)){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'})[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);});
async function checkGuideCanonicalLinks(page,base){
  const expected={'novidades.html':2,'apps/':2,'privacidade.html':1,'cookies.html':1,'termos-de-uso.html':1};
  assert.equal(await page.locator('a[href^="https://acarolmourad-commits.github.io/asf-app/"]').count(),0,'the guide no longer uses legacy GitHub Pages links');
  for(const [relative,count] of Object.entries(expected)){
    const links=page.locator('.guia-nav a[href="'+relative+'"], main > p a[href="'+relative+'"], footer a[href="'+relative+'"]');
    assert.equal(await links.count(),count,relative);
    assert.deepEqual(await links.evaluateAll(nodes=>nodes.map(a=>a.href)),Array(count).fill(base+'/'+relative));
  }
}
async function checkNetworkHighlights(page,base,language){
  await checkGuideCanonicalLinks(page,base);
  const label=language==='en'?'Network highlights (in Portuguese)':'Destaques da rede';
  const nav=page.locator('.guia-nav');
  const link=nav.getByRole('link',{name:label,exact:true});
  assert.equal(await nav.locator('a[href="destaques-rede.html"]').count(),1);
  assert.equal(await link.count(),1,'only the active language names the link');
  assert.equal(await link.getAttribute('hreflang'),'pt-BR');
  assert.equal(await link.locator('span:visible').count(),1);
  await link.focus();
  assert.equal(await link.evaluate(e=>e===document.activeElement),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow in the guide navigation');
  await Promise.all([page.waitForURL(base+'/destaques-rede.html'),page.keyboard.press('Enter')]);
  assert.ok(await page.getByRole('heading',{name:/Destaques da Rede ASF/,level:1}).isVisible());
  const back=page.getByRole('link',{name:'🗂️ Guia de Apps',exact:true});
  await Promise.all([page.waitForURL(base+'/guia-apps.html'),back.press('Enter')]);
  await page.locator('#asf-language-control').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),language==='en'?'en':'pt-BR');
}
async function checkGearReturn(page,base,language){
  const english=language==='en';
  const label=english?'check your gear return':'confira a devolução do equipamento';
  const link=page.getByRole('link',{name:label,exact:true});
  assert.equal(await page.locator('.cat .route-gear-return').count(),0,'shortcut is not a catalog entry');
  assert.equal(await page.locator('.route-gear-return:visible').count(),1,'only the active language is visible');
  assert.equal(await link.count(),1,'localized link is available to the keyboard and accessibility tree');
  await link.focus();
  assert.equal(await link.evaluate(e=>e===document.activeElement),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow near shortcut');
  const target=base+'/devolucao-equipamento/'+(english?'#english':'');
  await Promise.all([page.waitForURL(target),page.keyboard.press('Enter')]);
  if(english){
    await page.locator('#english[open]').waitFor();
    assert.equal(await page.getByRole('heading',{name:/Gear return checklist/i}).isVisible(),true);
  }else{
    assert.equal(await page.getByRole('heading',{name:'Conferência de devolução do equipamento',exact:true}).isVisible(),true);
  }
}
async function checkJournalEntryLinks(browser,base,width){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const journalOrigin='https://diario.asf.surf';
  const observed=[];
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin===base)return route.continue();
    if(url.origin!==journalOrigin||!request.isNavigationRequest())return route.abort();
    observed.push([request.method(),url.pathname,url.search,request.postData()]);
    return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><h1>Offline journal destination fixture</h1>'});
  });
  const page=await context.newPage();
  try {
    await page.goto(base+'/guia-apps.html?lang=en');
    for(const language of ['en','pt-BR']){
      const english=language==='en';
      await page.getByRole('button',{name:english?'English':'Português',exact:true}).click();
      const guide=base+'/guia-apps.html?lang='+language;
      const journal=journalOrigin+'/'+(english?'?lang=en':'');
      const searchName=english?'Name or activity':'Nome ou atividade';
      for(const id of ['catalog-surf-journal','quickstart-surf-journal']){
        await page.locator('html[lang="'+language+'"]').waitFor({state:'attached'});
        const search=page.getByRole('searchbox',{name:searchName,exact:true});
        const link=page.locator('#'+id);
        if(id==='catalog-surf-journal'){
          await search.fill(english?'journal':'registro de sessoes');
          assert.equal(await page.locator('.cat .app:visible').count(),1,'Journal remains searchable in both languages');
          assert.match(await link.innerText(),english?/Journal/:/Diário/);
        }else{
          assert.equal(await page.locator('.cat #quickstart-surf-journal').count(),0);
          assert.equal(await link.locator('b').innerText(),english?'3️⃣ Surf Journal':'3️⃣ Diário');
          assert.doesNotMatch(await link.innerText(),/\bXP\b/);
        }
        assert.equal(await link.getAttribute('href'),journal);
        assert.equal(await link.getAttribute('target'),null);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await link.press('Shift+Tab');
        await page.keyboard.press('Tab');
        assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
        await Promise.all([page.waitForURL(journal),page.keyboard.press('Enter')]);
        await page.getByRole('heading',{name:'Offline journal destination fixture',exact:true}).waitFor();
        await page.goto(guide);
      }
    }
    assert.deepEqual(observed,[['GET','/','?lang=en',null],['GET','/','?lang=en',null],['GET','/','',null],['GET','/','',null]]);
  } finally {
    await context.close();
  }
}
async function checkBenefitsCardRoute(page,base,language){
  const english=language==='en';
  const href=(english?'/beneficios/en/':'/beneficios/')+'#usar-carteirinha';
  const guide=page.url();
  const hero=page.locator('section[aria-labelledby="viagem-com-asf"]');
  const label=english?'See how to use it in the Benefits Centre':'Veja como usá-la na Central de Benefícios';
  const link=hero.getByRole('link',{name:label,exact:true});
  assert.equal(await hero.locator('a[href="'+href+'"]').count(),1);
  assert.equal(await page.locator('.cat a[href="'+href+'"]').count(),0);
  assert.equal(await link.getAttribute('href'),href);
  assert.equal(await link.locator('span:visible').count(),1);
  assert.equal(await link.locator('span:visible').getAttribute('lang'),english?'en':'pt-BR');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow near the benefits shortcut');
  await link.focus();
  assert.ok(await link.evaluate(a=>a===document.activeElement));
  await Promise.all([page.waitForURL(base+href),page.keyboard.press('Enter')]);
  const title=page.locator('h2#usar-carteirinha:target');
  await title.waitFor({state:'visible'});
  assert.equal(await title.innerText(),english?'How to use your membership card when travelling':'Como usar a carteirinha em uma viagem');
  assert.equal(await page.locator('html').getAttribute('lang'),english?'en':'pt-BR');
  await page.goBack();
  await page.waitForURL(guide);
  await link.waitFor({state:'visible'});
}
async function checkBenefitsWithoutJavascript(browser,base,width){
  const context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:false,serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  try {
    await page.goto(base+'/beneficios/#usar-carteirinha');
    const ptSwitch=page.getByRole('link',{name:'Read these instructions in English',exact:true});
    await ptSwitch.focus();
    await Promise.all([page.waitForURL(base+'/beneficios/en/#usar-carteirinha'),page.keyboard.press('Enter')]);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    await page.getByRole('heading',{name:'How to use your membership card when travelling',exact:true}).waitFor();
    assert.equal(await page.getByText('Confirmed benefit',{exact:true}).count(),4);
    assert.equal(await page.locator('a[href="/parcerias/lapoint/en/#beneficio"]').count(),2);
    assert.equal(await page.locator('a[href="/parcerias/stoke-travel/en/#beneficio"]').count(),2);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const enSwitch=page.getByRole('link',{name:'Leia estas orientações em português',exact:true});
    await enSwitch.focus();
    await Promise.all([page.waitForURL(base+'/beneficios/#usar-carteirinha'),page.keyboard.press('Enter')]);
    assert.equal(await page.locator('html').getAttribute('lang'),'pt-BR');
    assert.equal(await page.getByText('Benefício confirmado',{exact:true}).count(),4);
  } finally {
    await context.close();
  }
}
async function checkEnglishBenefitsWhenStorageIsBlocked(browser,base,width){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  await context.addInitScript(()=>{
    for (const method of ['getItem','setItem','removeItem']) {
      Storage.prototype[method]=()=>{throw new DOMException('Storage disabled for this test','SecurityError');};
    }
  });
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  try {
    await page.goto(base+'/guia-apps.html?lang=en#viagem-com-asf');
    const link=page.getByRole('link',{name:'See how to use it in the Benefits Centre',exact:true});
    await link.focus();
    await Promise.all([page.waitForURL(base+'/beneficios/en/#usar-carteirinha'),page.keyboard.press('Enter')]);
    await page.getByRole('heading',{name:'How to use your membership card when travelling',exact:true}).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
  } finally {
    await context.close();
  }
}
async function checkMaresiasBudgetRoute(browser,base,width){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  const benefits=base+'/beneficios/en/#usar-carteirinha';
  const example=base+'/surf-trip/?lang=en#duas-noites';
  async function enter(link,target){
    await link.focus();
    assert.ok(await link.evaluate(a=>a===document.activeElement));
    await Promise.all([page.waitForURL(target),page.keyboard.press('Enter')]);
  }
  try{
    await page.goto(benefits);
    const outgoing=page.getByRole('link',{name:'the two-night example for two surfers',exact:true});
    assert.equal(await outgoing.getAttribute('hreflang'),'en');
    await enter(outgoing,example);
    const heading=page.locator('#duas-noites:target');
    await heading.waitFor();
    assert.equal(await heading.innerText(),'Two surfers, two nights in Maresias');
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    const exampleText=page.locator('#maresias');
    assert.equal(await exampleText.locator('p.trip-return-pt:visible').count(),0);
    await enter(exampleText.getByRole('link',{name:'budget calculator',exact:true}),base+'/surf-trip/?lang=en#orcamento');
    const roomTotal=480,nights=2,people=2;
    await page.locator('#fDias').fill(String(nights+1));
    await page.locator('#fPessoas').fill(String(people));
    await page.locator('#fHosp').fill(String(roomTotal/nights/people));
    await page.locator('#trip-form button[type="submit"]').press('Enter');
    const lodging=page.locator('#rHosp');
    await lodging.waitFor({state:'visible'});
    assert.equal((await lodging.innerText()).replace(/\s/g,''),'R$240,00');
    await page.goto(example);
    await enter(exampleText.getByRole('link',{name:'how to use your ASF membership card',exact:true}),benefits);
    await page.locator('h2#usar-carteirinha:target').waitFor();
    await page.goto(base+'/surf-trip/?lang=pt-BR#duas-noites');
    await heading.waitFor();
    assert.equal(await heading.innerText(),'Duas surfistas, duas noites em Maresias');
    assert.equal(await exampleText.getByRole('link',{name:'condições da carteirinha ASF',exact:true}).getAttribute('href'),'../beneficios/#usar-carteirinha');
    console.log('PASS EN Benefits → Maresias two nights → Benefits; fictitious room budget:',width);
  }finally{await context.close();}
}
async function checkPartnershipsWithoutJavascript(browser,base,width){
  const context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:false,serviceWorkers:'block'});
  await context.route('**/*', route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  try {
    const page=await context.newPage();
    async function go(link,relative){
      await link.focus();
      assert.ok(await link.evaluate(a=>a===document.activeElement));
      await Promise.all([page.waitForURL(base+relative),page.keyboard.press('Enter')]);
    }
    await page.goto(base+'/parcerias/');
    assert.equal(await page.locator('html').getAttribute('lang'),'pt-BR');
    const toEnglish=page.locator('nav.top').getByRole('link',{name:'English',exact:true});
    await go(toEnglish,'/parcerias/en/');
    await page.getByRole('heading',{name:'ASF partnerships',level:1,exact:true}).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('section[aria-labelledby="parceiros"] article').count(),6);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'English partnership catalog fits the screen');
    for(const [name,relative] of [
      ['Explore the Lapoint destination guide','/parcerias/lapoint/en/'],
      ['Explore the Stoke Travel partnership','/parcerias/stoke-travel/en/'],
      ['Explore the Imagine Surf School partnership','/parcerias/imagine-surf-school/en/'],
      ['Member benefits','/beneficios/en/'],
    ]){
      await go(page.getByRole('link',{name,exact:true}),relative);
      assert.equal(await page.locator('html').getAttribute('lang'),'en');
      const back=page.locator('a[href="/parcerias/en/"]').filter({hasText:/^Partnerships$/});
      assert.equal(await back.count(),1,'return uses the English directory');
      await go(back,'/parcerias/en/');
    }
    await go(page.locator('nav.top').getByRole('link',{name:'Português',exact:true}),'/parcerias/');
    assert.equal(await page.locator('html').getAttribute('lang'),'pt-BR');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Portuguese partnership catalog fits the screen');
  } finally {
    await context.close();
  }
}
async function checkPartnershipCatalogRoute(page,base,language){
  const english=language==='en';
  const guide=page.url();
  const href='parcerias/'+(english?'en/':'')+'#parceiros';
  const label=english?'directory of active partnerships':'catálogo de parcerias ativas';
  const link=page.locator('section[aria-labelledby="viagem-com-asf"]').getByRole('link',{name:label,exact:true});
  assert.equal(await link.getAttribute('href'),href);
  await link.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
  await Promise.all([page.waitForURL(base+'/'+href),page.keyboard.press('Enter')]);
  assert.equal(await page.locator('html').getAttribute('lang'),english?'en':'pt-BR');
  const heading=page.locator('h2#parceiros:target');
  await heading.waitFor({state:'visible'});
  assert.equal(await heading.innerText(),english?'Active partnerships':'Parcerias ativas');
  console.log('PASS active partnerships from App Guide:',language,await page.evaluate(()=>innerWidth));
  await page.goto(guide);
  await link.waitFor();
}
async function checkSurfChecklistFromGuide(page,base,language){
  const english=language==='en', initial=page.url();
  for(const id of ['catalog-surf-checklist','quickstart-surf-checklist']){
    const link=page.locator('#'+id);
    assert.equal(await link.getAttribute('href'),'https://checklist.asf.surf/');
    assert.equal(await link.getAttribute('hreflang'),'pt-BR');
    assert.equal(await link.locator('span:visible').count(),1);
    const wording = await link.locator('span:visible').innerText();
    if(english) assert.match(wording,/\(in Portuguese\)$/);
    else assert.doesNotMatch(wording,/in Portuguese/);
  }
  const card=page.locator('#prepare-next-session');
  await card.getByRole('heading',{name:english?'Get ready for your next surf session':'Prepare sua próxima sessão',exact:true}).waitFor();
  assert.equal(await card.getByRole('link',{name:english?'Check the forecast':'Consultar a previsão',exact:true}).getAttribute('href'),'https://previsao.asf.surf/'+(english?'?lang=en':''));
  const checklist=card.getByRole('link',{name:english?'Read the five-minute checklist':'Abrir o checklist',exact:true});
  if(english){
    await checklist.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.ok(await checklist.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
    await Promise.all([page.waitForURL(base+'/guias/previsao-de-ondas/en/#checklist'),page.keyboard.press('Enter')]);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    await page.getByRole('heading',{name:'Five-minute checklist',exact:true}).and(page.locator('#checklist:target')).waitFor();
    await page.goto(initial);
    await checklist.waitFor();
  }else{
    assert.equal(await checklist.getAttribute('href'),'https://checklist.asf.surf/');
  }
  console.log('PASS surf checklist entry from App Guide:',language,await page.evaluate(()=>innerWidth));
}
async function checkPostSurfLearningRoute(page,base,lang){
  const en=lang==='en', initial=page.url();
  const destination='guias/pos-surf-e-aprendizado/'+(en?'en/':'')+'#rever-sessao';
  const link=page.locator('#buscar-apps').getByRole('link',{name:en?'learning after your session':'o aprendizado depois da sessão',exact:true});
  assert.equal(await link.getAttribute('href'),destination);
  await link.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
  await Promise.all([page.waitForURL(base+'/'+destination),page.keyboard.press('Enter')]);
  assert.equal(await page.locator('html').getAttribute('lang'),en?'en':'pt-BR');
  await page.locator('#rever-sessao:target').getByRole('heading',{name:en?'From your last session to your next question':'Da última sessão à próxima pergunta',exact:true}).waitFor();
  console.log('PASS after-session learning route from App Guide:',lang,await page.evaluate(()=>innerWidth));
  await page.goto(initial);
  await link.waitFor();
}
async function checkPackingJourney(page,base,language){
  const english=language==='en';
  const heading=english?'Packing list':'Lista de viagem';
  const list=english?'surf-trip/?lang=en#checklist':'surf-trip/#checklist';
  const links=[
    [english?'ASF Packing (in Portuguese)':'ASF Mala','https://mala.asf.surf/',english?'pt-BR':null],
    [english?'log the session in the ASF Surf Journal':'registre a sessão no Diário',english?'https://diario.asf.surf/?lang=en':'https://diario.asf.surf/',english?'en':null],
    [english?'trip packing list':'Lista de viagem',list,null],
    [english?'get an ASF membership card':'emita a carteirinha ASF',english?'emitir.html?lang=en':'emitir.html',english?'en':null],
  ];
  const journey=page.locator('#rota-mala');
  assert.equal(await page.locator('.cat #rota-mala').count(),0,'the shortcut is not added as a catalog entry');
  assert.equal(await journey.locator('span:visible').count(),1);
  assert.equal(await journey.getByRole('link').count(),links.length,'only active-language links are focusable');
  for(const [name,href,hreflang] of links){
    const link=journey.getByRole('link',{name,exact:true});
    assert.equal(await link.getAttribute('href'),href);
    assert.equal(await link.getAttribute('hreflang'),hreflang);
  }
  const membershipPath=english?'emitir.html?lang=en':'emitir.html';
  const tripCardLink=page.getByRole('link',{name:english?'get your ASF membership card':'emita sua carteirinha ASF',exact:true});
  assert.equal(await tripCardLink.getAttribute('href'),membershipPath,'the trip introduction preserves the active language');
  const catalogCard=page.locator('.cat .app').filter({hasText:english?'Club → Membership card':'Clube → Carteirinha'});
  assert.equal(await catalogCard.count(),1,'the catalogue has one card shortcut');
  assert.equal(await catalogCard.getAttribute('href'),'https://asf.surf/'+membershipPath,'the catalogue shortcut preserves the active language');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow from the new journey');
  const journalLink=journey.getByRole('link',{name:links[1][0],exact:true});
  await journalLink.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.ok(await journalLink.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
  await page.keyboard.press('Tab');
  const tripLink=journey.getByRole('link',{name:links[2][0],exact:true});
  assert.ok(await tripLink.evaluate(a=>a===document.activeElement && a.matches(':focus-visible')));
  await Promise.all([page.waitForURL(base+'/'+list),page.keyboard.press('Enter')]);
  const checklist=page.locator('#checklist');
  await checklist.getByRole('heading',{name:heading,exact:true}).waitFor();
  assert.equal(await checklist.getByRole('checkbox').count(),11);
  const directList=base+'/surf-trip/?lang='+(english?'en':'pt-BR')+'#checklist';
  const guide=base+'/guia-apps.html?lang='+(english?'en':'pt-BR')+'#rota-mala';
  const opposite=english?'Português':'English';
  await page.getByRole('button',{name:opposite,exact:true}).click();
  assert.equal(await page.locator('html').getAttribute('lang'),english?'pt-BR':'en');
  await page.goto(directList);
  await checklist.getByRole('heading',{name:heading,exact:true}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),english?'en':'pt-BR');
  const back=checklist.locator('#rota-mala-retorno');
  assert.equal(await back.getByRole('link').count(),1,'only the active-language return link is focusable');
  const returnLink=back.getByRole('link',{ name:english?'See the journey from packing to surf journal in the App Guide':'Veja o roteiro da Mala ao Diário no Guia de Apps',exact:true });
  await checklist.getByRole('checkbox').last().press('Tab');
  assert.ok(await returnLink.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no checklist overflow');
  await Promise.all([page.waitForURL(guide),page.keyboard.press('Enter')]);
  await journey.getByRole('link',{name:links[0][0],exact:true}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),english?'en':'pt-BR');
  // Restore the caller's language preference before assertions on links without a query.
  await page.getByRole('button',{name:english?'English':'Português',exact:true}).click();
}
async function checkFirstLessonWaterQuality(browser,base,width){
  const mobile=width<600;
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
  const map='https://arcgis.cetesb.sp.gov.br/portal/apps/experiencebuilder/experience/?id=bdd0cbd4bf094df9a000bf663254c21f';
  const city='https://www.ubatuba.sp.gov.br/qualidade-praia';
  await context.route('**/*',route=>{
    const request=route.request();
    const url=request.url();
    if(new URL(url).origin===base)return route.continue();
    if(request.isNavigationRequest()&&(url===map||url===city))return route.fulfill({contentType:'text/html',body:'<!doctype html><h1>Isolated official-link fixture</h1>'});
    return route.abort();
  });
  const page=await context.newPage();
  const pt=base+'/praias/melhores-praias-iniciantes-litoral-norte-sp.html';
  const en=base+'/praias/learn-to-surf-north-coast-sp.html';
  const activate=async(link,url)=>{
    await link.focus();
    assert.ok(await link.evaluate(a=>a===document.activeElement),'link is keyboard-focusable');
    await Promise.all([page.waitForURL(url,{timeout:10000}),page.keyboard.press('Enter')]);
  };
  try{
    await page.goto(base+'/praias/');
    const entry=page.getByRole('link',{name:/Praias para a primeira aula no litoral norte de SP/});
    if(mobile)await Promise.all([page.waitForURL(pt),entry.tap()]);
    else await activate(entry,pt);
    for(const locale of ['pt','en']){
      const english=locale==='en';
      const current=english?en:pt;
      await activate(page.locator('a[href="#antes-de-entrar"]').first(),current+'#antes-de-entrar');
      const section=page.locator('section[aria-labelledby="antes-de-entrar"]');
      assert.ok(await section.getByRole('heading',{name:english?'What to check before entering the water':'O que checar antes de entrar'}).isVisible());
      const external=section.getByRole('link',{name:english?'CETESB beach water quality map (in Portuguese)':'mapa de balneabilidade da CETESB',exact:true});
      const example=section.getByRole('link',{name:english?'Itamambuca Beach and the Itamambuca River (in Portuguese)':'praia de Itamambuca e rio Itamambuca',exact:true});
      assert.equal(await external.getAttribute('href'),map);
      assert.equal(await example.getAttribute('href'),city);
      if(english)assert.equal(await external.getAttribute('hreflang'),'pt-BR');
      assert.ok(await section.evaluate(e=>e.scrollWidth<=e.clientWidth),'water-quality section fits the viewport');
      await activate(external,map);
      assert.ok(await page.getByRole('heading',{name:'Isolated official-link fixture'}).isVisible());
      await page.goBack();
      assert.equal(page.url(),current+'#antes-de-entrar');
      await activate(example,city);
      await page.goBack();
      assert.equal(page.url(),current+'#antes-de-entrar');
      await activate(page.locator('.asf-standard-language').getByRole('link',{name:english?'Português':'English',exact:true}),english?pt:en);
    }
    console.log(JSON.stringify({width,firstLessonWaterQuality:'passed',mobileTouchEntry:mobile,bilingualKeyboard:true,officialLinksIntercepted:2}));
  }finally{await context.close();}
}

(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;try{browser=await chromium.launch({headless:true,...(process.env.ASF_CHROMIUM_PATH?{executablePath:process.env.ASF_CHROMIUM_PATH}:{})});for(const width of [360,1365]){const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===base)return r.continue();if(u.hostname==='acarolmourad-commits.github.io'&&u.pathname.startsWith('/asf-app/')){const p=path.join(root,u.pathname.replace('/asf-app/',''));if(fs.existsSync(p)&&fs.statSync(p).isFile())return r.fulfill({path:p,contentType:p.endsWith('.js')?'text/javascript':undefined});}return r.abort();});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/guia-apps.html');await page.locator('#chips-cat .chip').first().waitFor();await page.locator('#asf-language-control').waitFor();const input=page.getByRole('searchbox',{name:'Nome ou atividade',exact:true});assert.equal(await page.locator('.cat .app:visible').count(),50);await input.fill('previsao');assert.ok(await page.locator('.cat .app:visible').count()>0);const unaccented=await page.locator('#cont').textContent();await input.fill('previsão');assert.equal(await page.locator('#cont').textContent(),unaccented);await page.locator('#chips-cat').getByRole('button',{name:/Treino/}).click();await page.locator('#sem-resultados').waitFor({state:'visible'});assert.equal(await page.locator('#cont').textContent(),'0');await page.getByRole('button',{name:'Limpar busca e categoria',exact:true}).click();assert.equal(await input.inputValue(),'');assert.equal(await input.evaluate(e=>e===document.activeElement),true);assert.equal(await page.locator('.cat .app:visible').count(),50);assert.equal(await page.locator('#chips-cat button[aria-pressed=true]').textContent(),'Todas');assert.equal(await page.locator('#sem-resultados').isVisible(),false);await input.fill('zzzzzzz');assert.equal(await page.locator('#sem-resultados').isVisible(),true);await page.locator('#limpar-busca').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('.cat .app:visible').count(),50);await page.getByRole('button',{name:'English',exact:true}).click();await page.getByRole('searchbox',{name:'Name or activity',exact:true}).fill('zzzzzzz');assert.match(await page.locator('#sem-resultados').textContent(),/^No apps match/);await page.getByRole('button',{name:'Clear search and category',exact:true}).click();assert.equal(await page.locator('.cat .app:visible').count(),50);await page.getByRole('button',{name:'Português',exact:true}).click();assert.equal(await page.getByRole('searchbox',{name:'Nome ou atividade',exact:true}).count(),1);await page.locator('#buscar-apps').scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');await page.screenshot({path:path.join(output,'guide-'+width+'.png')});await checkPackingJourney(page,base,'pt');await checkPostSurfLearningRoute(page,base,'pt');await checkSurfChecklistFromGuide(page,base,'pt');await checkPartnershipCatalogRoute(page,base,'pt');await checkBenefitsCardRoute(page,base,'pt');await checkNetworkHighlights(page,base,'pt');await checkGearReturn(page,base,'pt');await page.goto(base+'/guia-apps.html#rotas-aprender');await page.getByRole('button',{name:'English',exact:true}).click();assert.equal(await page.locator('.cat .app:visible').count(),50);await checkPackingJourney(page,base,'en');await checkPostSurfLearningRoute(page,base,'en');await checkSurfChecklistFromGuide(page,base,'en');await checkPartnershipCatalogRoute(page,base,'en');await checkBenefitsCardRoute(page,base,'en');await checkNetworkHighlights(page,base,'en');await checkGearReturn(page,base,'en');await checkBenefitsWithoutJavascript(browser,base,width);await checkEnglishBenefitsWhenStorageIsBlocked(browser,base,width);await checkPartnershipsWithoutJavascript(browser,base,width);await checkMaresiasBudgetRoute(browser,base,width);await checkJournalEntryLinks(browser,base,width);await checkFirstLessonWaterQuality(browser,base,width);assert.deepEqual(errors,[]);console.log(JSON.stringify({width,catalog:50,accentSearch:true,combinedFilters:true,emptyState:true,keyboardReset:true,english:true,gearReturnBothLanguages:true,networkHighlightsBothLanguages:true,packingJourneyBothLanguages:true,journalCatalogAndQuickStartBothLanguages:true,errors}));await ctx.close();}}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1});
