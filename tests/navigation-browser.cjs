// Browser regression: real homepage layout/scripts, isolated from external APIs.
// Usage: NODE_PATH=<playwright install>/node_modules node tests/navigation-browser.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const verifyGearReturn = require('./gear-return-browser.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'test-results/navigation');
const forecastComparePt='https://previsao.asf.surf/#comparar-previsao';
const forecastCompareEn='https://previsao.asf.surf/?lang=en#comparar-previsao';
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let file = path.resolve(root, '.' + pathname);
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const menuTargets = [...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/class="menu-item" onclick="showSection\('([^']+)'\)[^"]*">([\s\S]*?)<\/button>/g)].map(m=>({id:m[1],label:m[2].replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').trim()}));
const pageTargets = [...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/class="menu-item" onclick="(?:window\.)?location\.href='([^']+)'[^"]*">([\s\S]*?)<\/button>/g)].map(m=>({href:m[1],label:m[2].replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').trim()}));
async function waitFor(check, label) {
  for (let i=0;i<40;i++) { if(await check()) return; await new Promise(r=>setTimeout(r,50)); }
  throw Error(label);
}
async function hitCheck(locator) {
  return locator.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return {label:el.getAttribute('aria-label')||el.textContent.trim(),reachable:!!hit&&el.contains(hit),target:hit?.id||hit?.tagName};}));
}
async function menuFocusVisible(page) {
  return page.locator('#header-menu').evaluate(menu=>{
    const active=document.activeElement;
    const item=active.getBoundingClientRect();
    const top=menu.getBoundingClientRect().top+menu.clientTop;
    return menu.contains(active) && item.top>=top+3 && item.bottom<=top+menu.clientHeight-3;
  });
}
async function verifyVolumeShortcut(browser,origin){
  const destination='https://volume.asf.surf/';
  for(const width of [320,390]){
    for(const lang of ['pt-BR','en']){
      const en=lang==='en';
      const context=await browser.newContext({javaScriptEnabled:en,viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
      const requests=[];
      try{
        await context.route('**/*',route=>{
          const request=route.request(),url=new URL(request.url());
          if(url.origin===origin)return route.continue();
          if(!request.isNavigationRequest()||url.href!==destination)return route.abort();
          requests.push([request.method(),request.postData()]);
          return route.fulfill({status:200,contentType:'text/html',body:'<h1>Offline ASF Volume destination</h1>'});
        });
        const page=await context.newPage();
        await page.goto(origin+(en?'/?lang=en':'/'));
        await page.locator('html[lang="'+lang+'"]').waitFor({state:'attached'});
        const consent=page.getByRole('button',{name:/^(Somente essenciais|Essential only|Essentials only)$/i});
        if(await consent.isVisible())await consent.click();
        const grid=page.locator('.asf-journeys-grid');
        const link=grid.getByRole('link',{name:en?'📐 Estimate board volume (in Portuguese)':'📐 Estime o volume da prancha',exact:true});
        assert.equal(await link.count(),1);
        assert.ok(await link.evaluate(a=>a.closest('article')?.parentElement.classList.contains('asf-journeys-grid')));
        assert.equal(await grid.locator('a[href="'+destination+'"]').count(),1,'no duplicate CTA in the existing grid');
        assert.equal(await link.getAttribute('href'),destination);
        assert.equal(await link.getAttribute('hreflang'),'pt-BR');
        assert.equal(await link.getAttribute('target'),null);
        assert.equal(await link.locator('span:visible').count(),1);
        assert.equal(await link.locator('span:visible').getAttribute('lang'),lang);
        assert.ok(await link.evaluate(a=>a.scrollWidth<=a.clientWidth+1&&a.getBoundingClientRect().width<=innerWidth),'label wraps within the tile');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no homepage horizontal overflow');
        await link.press('Shift+Tab');
        await page.keyboard.press('Tab');
        assert.ok(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')));
        await Promise.all([page.waitForURL(destination),page.keyboard.press('Enter')]);
        await page.getByRole('heading',{name:'Offline ASF Volume destination',exact:true}).waitFor();
        assert.deepEqual(requests,[['GET',null]]);
      }finally{await context.close();}
    }
  }
  console.log('320/390px: ASF Volume link stays inside the existing card; keyboard follows PT fallback and transparent EN label');
}
async function verifyMaresiasBudgetRoute(browser,origin){
  for(const width of [390,1365]){
    for(const en of [false,true]){
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
      try{
        await context.route('**/*',route=>{
          const req=route.request();
          return new URL(req.url()).origin===origin&&['GET','HEAD'].includes(req.method())?route.continue():route.abort();
        });
        const page=await context.newPage();
        await page.goto(origin+(en?'/?lang=en':'/'));
        const lang=en?'en':'pt-BR';
        await page.locator('html[lang="'+lang+'"]').waitFor({state:'attached'});
        const consent=page.getByRole('button',{name:/^(Somente essenciais|Essential only|Essentials only)$/i});
        if(await consent.isVisible())await consent.click();
        const anchor=en?'maresias-en':'maresias';
        const homeLink=page.locator('.asf-journeys a[href="apps/#'+anchor+'"]');
        await Promise.all([page.waitForURL(origin+'/apps/#'+anchor),homeLink.press('Enter')]);
        const article=page.locator('section[aria-labelledby="maresias"]');
        if(en){
          const details=article.locator('details[lang="en"]');
          if(await details.getAttribute('open')===null)await details.locator('summary').press('Enter');
        }
        const link=article.getByRole('link',{name:en?'trip planner':'calculadora de viagem',exact:true});
        const href='../surf-trip/'+(en?'?lang=en':'')+'#orcamento';
        assert.equal(await link.getAttribute('href'),href);
        assert.equal(await link.getAttribute('hreflang'),en?'en':null);
        await link.press('Shift+Tab');
        await page.keyboard.press('Tab');
        assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
        const destination=new URL(href,origin+'/apps/').href;
        await Promise.all([page.waitForURL(destination),page.keyboard.press('Enter')]);
        const budget=page.locator('#orcamento:target');
        await budget.getByRole('heading',{name:en?'Trip budget calculator':'Calculadora de orçamento da viagem',exact:true}).waitFor();
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
        assert.ok(await budget.getByLabel(en?'Destination or custom distance':'Destino ou distância personalizada',{exact:true}).isVisible());
      }finally{await context.close();}
    }
  }
  console.log('390/1365px: Home → Maresias → trip budget by keyboard in PT/EN; no budget values entered');
}
async function verifyFeaturedPartners(browser,origin){
  const routes=[
    ['exemplo de duas noites no planejador','two-night example in the planner','surf-trip/#duas-noites','surf-trip/?lang=en#duas-noites','#duas-noites:target',null],
    ['Surfside em Maresias','Surfside in Maresias','parcerias/surfside-maresias/','parcerias/surfside-maresias/en/','h1',/Surfside Maresias/],
    ['destinos de surf camp da Lapoint','Lapoint surf camp destinations','parcerias/lapoint/','parcerias/lapoint/en/','h1',/Lapoint/],
    ['orientações da Villa Blu','Villa Blu’s booking guidance','parcerias/villa-blu/','parcerias/villa-blu/en/','h1',/Villa Blu/],
    ['Conheça nossos parceiros','Meet our partners','parcerias/','parcerias/en/','h1',/Parcerias da ASF|ASF partnerships/],
    ['Emitir carteirinha de associada','Get your membership card','emitir.html','emitir.html?lang=en','h1',null],
    ['Como usar a carteirinha','How to use your membership card','beneficios/#usar-carteirinha','/beneficios/en/#usar-carteirinha','#usar-carteirinha:target',null],
    ['Sou uma marca','For brands','#para-marcas','#para-marcas','#para-marcas:target',null],
  ];
  for(const [width,js] of [[390,false],[390,true],[1365,true]]){
    for(const en of js?[false,true]:[false]){
      const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,reducedMotion:'reduce',serviceWorkers:'block'});
      try{
        await ctx.route('**/*',route=>{
          const req=route.request();
          return new URL(req.url()).origin===origin&&['GET','HEAD'].includes(req.method())?route.continue():route.abort();
        });
        const page=await ctx.newPage();
        const locale=en?'en':'pt-BR';
        await page.goto(origin+'/');
        const button=page.locator('#asf-language-control button[data-asf-lang="en"]');
        if(en)await button.click();
        await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
        const section=page.locator('#parcerias-destaque');
        const title=en?'Partners who support women’s surfing.':'Parceiros que fortalecem o surf feminino.';
        const verify=async()=>{
          await section.getByRole('heading',{name:title,exact:true}).waitFor();
          const text=await section.innerText();
          assert.match(text,en?/How much will accommodation cost per surfer\?.*split the guesthouse quote.*reviewed for people booking for the first time/s:/Quanto fica a hospedagem para cada surfista\?.*dividir a cotação da pousada.*revisadas pela pousada para quem vai reservar pela primeira vez/s);
          assert.equal(await section.getByRole('link').count(),routes.length);
          const box=await section.evaluate(a=>{
            const r=a.getBoundingClientRect();
            const anchors=[...a.querySelectorAll('a')].slice(4);
            const links=anchors.map(link=>link.getBoundingClientRect());
            // The block clips two intentional circular decorations; check the visible links, not the decorations.
            return {overflow:r.right>innerWidth+1||anchors.some(l=>l.scrollWidth>l.clientWidth+1),
              inside:links.every(l=>l.left>=r.left&&l.right<=r.right+1),
              rows:new Set(links.map(l=>Math.round(l.top/10))).size};
          });
          assert.ok(!box.overflow&&box.inside,'all featured actions fit without clipping');
          if(width===390)assert.ok(box.rows>1,'featured links wrap on mobile');
        };
        await verify();
        for(const [ptLabel,enLabel,ptHref,enHref,target,heading] of routes){
          const href=en?enHref:ptHref;
          const link=section.getByRole('link',{name:en?enLabel:ptLabel,exact:true});
          assert.equal(await link.getAttribute('href'),href);
          assert.equal(await link.getAttribute('target'),null);
          if(!js)continue;
          await link.press('Shift+Tab');
          await page.keyboard.press('Tab');
          assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
          const destination=new URL(href,origin+'/').href;
          await Promise.all([page.waitForURL(destination),page.keyboard.press('Enter')]);
          await page.locator(target).first().waitFor({state:'visible'});
          await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
          if(heading)assert.match(await page.locator(target).first().innerText(),heading);
          await page.goto(origin+'/');
          await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
        }
      }finally{await ctx.close();}
    }
    console.log('PASS featured partners: exact destinations, first-booking context, wrap and PT/EN keyboard:',width,'px, JS',js);
  }
}

async function verifyBrandPartnerships(browser,origin){
  const routes=[
    ['Ver parcerias atuais','View current partnerships','parcerias/','parcerias/en/','h1',/Parcerias da ASF|ASF partnerships/],
    ['Conheça as parcerias ativas da ASF','Explore active ASF partnerships','parcerias/#parceiros','parcerias/en/#parceiros','#parceiros:target',null],
    ['página do Surfside Maresias','Surfside Maresias page','parcerias/surfside-maresias/','parcerias/surfside-maresias/en/','h1',/Surfside Maresias/],
    ['emitir sua carteirinha ASF','get your ASF membership card','emitir.html','emitir.html?lang=en','h1',null],
    ['guia de aplicativos','App Guide','guia-apps.html','guia-apps.html?lang=en','h1',null]
  ];
  const keyboard=async(page,element)=>{
    await element.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.ok(await element.evaluate(node=>node===document.activeElement&&node.matches(':focus-visible')));
  };
  for(const [width,js,en] of [[390,false,false],[390,true,false],[390,true,true],[1365,true,false],[1365,true,true]]){
    const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await ctx.route('**/*',route=>{
        const req=route.request();
        return new URL(req.url()).origin===origin&&['GET','HEAD'].includes(req.method())?route.continue():route.abort();
      });
      const page=await ctx.newPage();
      const locale=en?'en':'pt-BR';
      await page.goto(origin+'/');
      if(en)await page.locator('#asf-language-control button[data-asf-lang="en"]').press('Enter');
      await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
      const entry=page.locator('#parcerias-destaque').getByRole('link',{name:en?'For brands':'Sou uma marca',exact:true});
      await keyboard(page,entry);
      await Promise.all([page.waitForURL(origin+'/#para-marcas'),page.keyboard.press('Enter')]);
      const section=page.locator('#para-marcas:target');
      const title=en?'Help more women get into surfing.':'Sua marca apoiando quem surfa.';
      await section.getByRole('heading',{name:title,exact:true}).waitFor();
      assert.equal(await section.getByRole('link').count(),8);
      assert.match(await section.innerText(),en?/don’t sell products, charge a monthly membership fee or process payments.*valid, active ASF membership card.*never published without express approval.*written approval from both sides.*does not share its member database or personal documents/s:/Não vendemos produtos, não cobramos mensalidade e não intermediamos pagamentos.*Carteirinha ASF válida\/ativa.*códigos nunca são publicados sem autorização expressa.*aprovação escrita dos dois lados.*não compartilha base de associadas nem documentos pessoais/s);
      assert.ok(await section.evaluate(node=>node.getBoundingClientRect().right<=innerWidth+1 && node.scrollWidth<=node.clientWidth+1),'brand panel fits the viewport');
      for(const [label,ptLabel,subject] of [
        ['Email ASF about a partnership (template in Portuguese)','Quero apoiar a ASF','Parceria ASF — benefício para associadas'],
        ['Request the partnership kit (template in Portuguese)','Pedir o kit de parceria','Kit de parceria ASF para marcas']
      ]){
        const mail=section.getByRole('link',{name:en?label:ptLabel,exact:true});
        await keyboard(page,mail);
        const href=new URL(await mail.getAttribute('href'));
        assert.equal(href.protocol,'mailto:');
        assert.equal(href.pathname,'asf.surffeminino@gmail.com');
        assert.equal(href.searchParams.get('subject'),subject);
        assert.match(href.searchParams.get('body'),/^Aloha, equipe ASF!/);
      }
      assert.equal(await section.getByRole('link',{name:'@asf.surffeminino',exact:true}).getAttribute('href'),'https://www.instagram.com/asf.surffeminino');
      const details=section.locator('details');
      const summary=details.locator('summary');
      assert.equal(await summary.innerText(),en?'Common questions from brands':'Perguntas rápidas de marcas');
      assert.equal(await details.getAttribute('open'),null);
      await keyboard(page,summary);
      await page.keyboard.press('Enter');
      await details.locator('p').first().waitFor({state:'visible'});
      assert.match(await details.innerText(),en?/Does it have to be a discount\?.*agreed private channel.*separate written agreement/s:/Precisa ser desconto\?.*canal privado combinado.*acordo escrito separado/s);
      await page.keyboard.press('Enter');
      assert.equal(await details.getAttribute('open'),null);
      for(const [ptLabel,enLabel,ptHref,enHref,target,heading] of routes){
        const link=section.getByRole('link',{name:en?enLabel:ptLabel,exact:true});
        const href=en?enHref:ptHref;
        assert.equal(await link.getAttribute('href'),href);
        await keyboard(page,link);
        await Promise.all([page.waitForURL(new URL(href,origin+'/').href),page.keyboard.press('Enter')]);
        await page.locator(target).first().waitFor({state:'visible'});
        await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
        if(heading)assert.match(await page.locator(target).first().innerText(),heading);
        await page.goto(origin+'/#para-marcas');
        await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
      }
      if(en){
        await page.locator('#asf-language-control button[data-asf-lang="pt-BR"]').press('Enter');
        await section.getByRole('heading',{name:'Sua marca apoiando quem surfa.',exact:true}).waitFor();
        assert.equal(await section.getByRole('link',{name:'Ver parcerias atuais',exact:true}).getAttribute('href'),'parcerias/');
      }
      console.log('PASS brand partnerships: keyboard entry, FAQ, five destinations, untouched email templates:',width,'px',locale,'JS',js);
    }finally{await ctx.close();}
  }
}

async function verifyStoryLanguage(browser,origin){
  for(const [width,js] of [[390,false],[390,true],[1365,true]]){
    const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const page=await ctx.newPage();
      const pt=origin+'/sobre.html', en=origin+'/sobre/en/';
      const go=async(link,target)=>{
        await link.focus();
        assert.ok(await link.evaluate(a=>document.activeElement===a));
        await Promise.all([page.waitForURL(target),page.keyboard.press('Enter')]);
      };
      if(js){
        await page.goto(origin+'/?lang=pt-BR');
        const banner=page.locator('#historia-banner');
        await banner.waitFor({state:'visible'});
        assert.equal(await banner.getAttribute('href'),'sobre.html');
        await page.locator('#asf-language-control button[data-asf-lang="en"]').press('Enter');
        await page.locator('html[lang="en"]').waitFor({state:'attached'});
        assert.equal(await banner.getAttribute('href'),'/sobre/en/');
        assert.match(await banner.innerText(),/Our story in photos/);
        assert.match(await banner.innerText(),/Meet the women behind ASF and explore our history/);
        await go(banner,en);
      }else{
        await page.goto(pt);
      }
      if(!js){
        assert.equal(await page.locator('html').getAttribute('lang'),'pt-BR');
        assert.equal(await page.getByRole('heading',{level:1}).innerText(),'A onda que salvou — e virou uma irmandade');
        await go(page.locator('.story-language').getByRole('link',{name:'English',exact:true}),en);
      }
      assert.equal(await page.locator('html').getAttribute('lang'),'en');
      assert.equal(await page.getByRole('heading',{level:1}).innerText(),'The wave that saved a life and started a sisterhood');
      assert.equal(await page.locator('.timeline .momento').count(),6);
      assert.equal(await page.locator('.timeline .credito a').count(),6);
      assert.ok(await page.getByText('Carol · Natalia · Josiane · Sarah',{exact:true}).isVisible());
      assert.ok(await page.getByText('four competitions in Guarujá',{exact:true}).isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'the story fits narrow and wide screens');
      await go(page.locator('.story-language').getByRole('link',{name:'Português',exact:true}),pt);
      assert.equal(await page.locator('html').getAttribute('lang'),'pt-BR');
      assert.ok(await page.getByRole('heading',{name:'A onda que salvou — e virou uma irmandade',exact:true}).isVisible());
      if(js){
        await page.goto(origin+'/?lang=en');
        await page.locator('#asf-language-control button[data-asf-lang="pt-BR"]').press('Enter');
        const banner=page.locator('#historia-banner');
        assert.equal(await banner.getAttribute('href'),'sobre.html');
        assert.match(await banner.innerText(),/Nossa História — com fotos reais da ASF/);
        assert.match(await banner.innerText(),/Conheça a trajetória da ASF e reviva a jornada das manas/);
        await go(banner,pt);
      }
      console.log('PASS ASF Our Story: language, keyboard, six chapters:',width,'JS',js);
    }finally{await ctx.close();}
  }
}
async function verifyJourneyAppGuideCta(browser,origin){
  for(const [width,locale,js] of [[390,'pt-BR',false],[390,'pt-BR',true],[390,'en',true],[1365,'pt-BR',true],[1365,'en',true]]){
    const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin&&['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
      const page=await ctx.newPage(),en=locale==='en';
      const destination=en?'guia-apps.html?lang=en':'guia-apps.html';
      await page.goto(origin+'/' +(js?'?lang='+locale:''));
      await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
      const cta=page.locator('section[aria-labelledby="asf-journeys-title-home"] #asf-journeys-guide-cta');
      const link=cta.getByRole('link',{name:en?'browse all free ASF apps →':'explore todos os aplicativos gratuitos da ASF →',exact:true});
      assert.equal(await cta.getByRole('link').count(),1);
      assert.equal(await cta.locator('span:visible').count(),2);
      assert.equal(await link.getAttribute('href'),destination);
      await link.press('Shift+Tab');
      await page.keyboard.press('Tab');
      assert.ok(await link.evaluate(a=>document.activeElement===a&&a.matches(':focus-visible')));
      await Promise.all([page.waitForURL(origin+'/'+destination),page.keyboard.press('Enter')]);
      await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
      assert.match(await page.getByRole('heading',{level:1}).innerText(),en?/ASF app guide/i:/Guia de Apps ASF/i);
      console.log('PASS lower home guide CTA, explicit locale and keyboard:',width,locale,js);
    }finally{await ctx.close();}
  }
}

async function verifyMembershipCardHome(browser,origin){
  for(const [width,js,en] of [[390,false,false],[390,true,false],[390,true,true],[1365,true,true]]){
    const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await ctx.route('**/*',route=>{
        const req=route.request();
        return new URL(req.url()).origin===origin&&['GET','HEAD'].includes(req.method())?route.continue():route.abort();
      });
      const page=await ctx.newPage();
      const locale=en?'en':'pt-BR';
      await page.goto(origin+'/');
      if(en)await page.locator('#asf-language-control button[data-asf-lang="en"]').press('Enter');
      await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
      const card=page.locator('#carteirinha-home-card');
      assert.match(await card.innerText(),en?/Get a membership card/i:/Emitir carteirinha de associada/);
      const href=en?'emitir.html?lang=en':'emitir.html';
      assert.equal(await card.getAttribute('href'),href);
      await card.press('Shift+Tab');
      await page.keyboard.press('Tab');
      assert.ok(await card.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
      await Promise.all([page.waitForURL(origin+'/'+href),page.keyboard.press('Enter')]);
      await page.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
      assert.match(await page.getByRole('heading',{level:1}).innerText(),en?/Your membership card/i:/Sua carteirinha/);
      const form=page.locator('#cadastro-form');
      await form.waitFor({state:'visible'});
      assert.ok(await form.locator('input,select').evaluateAll(fields=>fields.every(field=>field.type==='checkbox'?!field.checked:field.value==='')));
      console.log('PASS home membership card: keyboard, untouched form and matching language:',width,'px',locale,'JS',js);
    }finally{await ctx.close();}
  }
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.ASF_CHROMIUM_PATH?{executablePath:process.env.ASF_CHROMIUM_PATH}:{})});
  const summary=[];
  try {
    await verifyVolumeShortcut(browser,origin);
    await verifyMaresiasBudgetRoute(browser,origin);
    await verifyFeaturedPartners(browser,origin);
    await verifyBrandPartnerships(browser,origin);
    await verifyJourneyAppGuideCta(browser,origin);
    await verifyStoryLanguage(browser,origin);
    await verifyMembershipCardHome(browser,origin);
    const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
    const fallbackPage=await noJS.newPage();
    await fallbackPage.route('**/*', route => {
      const request=route.request(), url=new URL(request.url());
      if (url.origin===origin) return route.continue();
      if (request.isNavigationRequest() && url.href.split('#')[0]===forecastComparePt.split('#')[0]) {
        return route.fulfill({status:200,contentType:'text/html',body:'<h1>Destino externo de navegação</h1>'});
      }
      return route.abort();
    });
    await fallbackPage.goto(origin+'/');
    assert.equal(await fallbackPage.locator('.asf-bottom-nav a[href]').count(),5,'Five native links without JavaScript');
    assert.ok((await hitCheck(fallbackPage.locator('.asf-bottom-nav a'))).every(x=>x.reachable),'No-script bottom navigation remains tappable');
    const forecastPt='https://previsao.asf.surf/';
    const forecastEn=forecastPt+'?lang=en';
    assert.equal(await fallbackPage.locator('#surf-tips-grid a[data-en-href]').getAttribute('href'),forecastPt,'No-script tip opens the official PT forecast');
    const fallbackInclusion = fallbackPage.locator('#asf-voluntariado-link');
    assert.equal(await fallbackInclusion.getByRole('link',{name:'Acesso à praia e ao surfe adaptado',exact:true}).getAttribute('href'),'apps/#inclusao-no-surfe');
    assert(await fallbackInclusion.locator('#asf-mar-de-acessos-note [lang="pt-BR"]').isVisible());
    assert(await fallbackInclusion.locator('#asf-mar-de-acessos-note [lang="en"]').isHidden());
    for(const [name,destination] of [['estime o custo por pessoa','surf-trip/#orcamento'],['registre sua sessão no Diário','diario/#registrar'],['Compare um bate-volta com uma noite na praia','surf-trip/#bate-volta'],['lista da mala','surf-trip/#checklist']]){
      const link=fallbackPage.locator('#forecast-journey-home').getByRole('link',{name,exact:true});
      assert.equal(await link.getAttribute('href'),destination);
    }
    const postSurf=fallbackPage.locator('#post-surf-guide-home').getByRole('link',{name:'Transforme uma sessão do Diário em uma pergunta para a próxima aula',exact:true});
    assert.equal(await postSurf.getAttribute('href'),'guias/pos-surf-e-aprendizado/#rever-sessao');
    const fallbackWorksheet=fallbackPage.locator('#forecast-journey-home').getByRole('link',{name:'ficha do boletim',exact:true});
    assert.equal(await fallbackWorksheet.getAttribute('href'),'guias/boletim-das-ondas/#ficha');
    await Promise.all([fallbackPage.waitForURL(origin+'/guias/boletim-das-ondas/#ficha'),fallbackWorksheet.press('Enter')]);
    assert.equal(await fallbackPage.locator('#ficha:target').count(),1);
    await fallbackPage.goto(origin+'/');
    const fallbackCompare=fallbackPage.locator('#forecast-journey-home + #forecast-compare-home').getByRole('link',{name:'Como comparar duas previsões de ondas',exact:true});
    assert.equal(await fallbackCompare.getAttribute('href'),forecastComparePt);
    await fallbackPage.locator('#forecast-journey-home a').last().focus();
    await fallbackPage.keyboard.press('Tab');
    assert(await fallbackCompare.evaluate(link=>link===document.activeElement));
    await Promise.all([fallbackPage.waitForURL(forecastComparePt),fallbackPage.keyboard.press('Enter')]);
    console.log('390px sem JS: da jornada da home ao exemplo de comparação, por teclado, em português');

    await noJS.close();
    for (const [width,height] of [[360,800],[390,844],[768,1024],[844,390],[1365,936]]) {
      const context=await browser.newContext({viewport:{width,height},isMobile:width<900,hasTouch:width<900,reducedMotion:'reduce',serviceWorkers:'block'});
      await context.route('**/*',route=> {
        const request=route.request();
        if (new URL(request.url()).origin===origin) return route.continue();
        // Confirm destination URLs without fetching third-party data or submitting forms.
        if (request.isNavigationRequest()) return route.fulfill({status:200,contentType:'text/html',body:'<h1>Destino externo de navegação</h1>'});
        return route.abort();
      });
      const page=await context.newPage();
      const errors=[]; page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error' && /asf-ux:/.test(m.text())) errors.push(m.text());});
      const click=async locator=>width<900?locator.tap():locator.click();
      async function home() {
        await page.goto(origin+'/');
        await page.locator('#asf-explore-directory').waitFor();
        await page.locator('.asf-bottom-nav').waitFor();
        const consent=page.getByRole('button',{name:'Somente essenciais',exact:true});
        if(await consent.isVisible()) await click(consent);
      }
      try {
        await home();
        assert.equal(await page.locator('.asf-bottom-nav').count(),1);
        assert.equal(await page.locator('#header-menu .asf-menu-group').count(),5);
        assert.equal(await page.locator('#header-menu [role=menuitem]').count(),0);
        if(width===390||width===1365) {
          const card=page.locator('#forecast-home-card');
          const pt='https://previsao.asf.surf/', en='https://previsao.asf.surf/?lang=en';
          assert.equal(await card.count(),1,'Only the existing forecast card is promoted');
          assert.equal(await page.getByText(/os avisos oficiais da Marinha/).count(),1);
          const journey=page.locator('#forecast-journey-home');
          const journeyLink=journey.locator('a[data-en-href^="https://previsao.asf.surf/"]');
          const worksheet=journey.locator('a[data-en-href="guias/boletim-das-ondas/en/#ficha"]');
          const worksheetPt='guias/boletim-das-ondas/#ficha', worksheetEn='guias/boletim-das-ondas/en/#ficha';
          const followWorksheet=async(label,dest,lang)=>{
            await waitFor(()=>worksheet.getAttribute('href').then(x=>x===dest),'localized worksheet URL');
            assert.equal(await worksheet.innerText(),label);
            await journeyLink.focus();
            await page.keyboard.press('Tab');
            assert(await worksheet.evaluate(link=>link===document.activeElement),'worksheet remains next in the journey');
            await Promise.all([page.waitForURL(origin+'/'+dest),page.keyboard.press('Enter')]);
            assert.equal(await page.locator('html').getAttribute('lang'),lang);
            await page.locator('#ficha:target').waitFor();
            await home();
          };
          const compare=page.locator('#forecast-journey-home + #forecast-compare-home > a');
          const followCompare=async (label,dest) => {
            await waitFor(()=>compare.getAttribute('href').then(href=>href===dest),'localized comparison URL');
            assert.equal(await compare.innerText(),label);
            await journey.locator('a').last().focus();
            await page.keyboard.press('Tab');
            assert(await compare.evaluate(link=>link===document.activeElement),'the existing journey is followed by the comparison link');
            await Promise.all([page.waitForURL(dest),page.keyboard.press('Enter')]);
            await home();
          };
          const registry=JSON.parse(fs.readFileSync(path.join(root,'data/apps.json'),'utf8'));
          assert.equal(registry.apps.find(app=>app.slug==='asf-previsao').url,pt);
          const followAppDestination=async (entry,lang)=>{
            const en=lang==='en';
            const [basePath,target,names,heading]={
              budget:['surf-trip/','orcamento',['estime o custo por pessoa','estimate the cost per person'],['Calculadora de orçamento da viagem','Trip budget calculator']],
              diary:['diario/','registrar',['registre sua sessão no Diário','log your session in the Surf Journal'],['Registrar sessão','Log a session']],
              dayTrip:['surf-trip/','bate-volta',['Compare um bate-volta com uma noite na praia','Compare a day trip with an overnight stay'],['Bate-volta ou uma noite na praia?','Day trip or one night at the beach?']],
              packing:['surf-trip/','checklist',['lista da mala','packing list'],['Lista de viagem','Packing list']],
            }[entry];
            const expected=basePath+(en?'?lang=en':'')+'#'+target;
            const link=journey.getByRole('link',{name:names[Number(en)],exact:true});
            assert.equal(await link.getAttribute('href'),expected);
            assert.equal(await link.getAttribute('target'),null);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
            await link.press('Shift+Tab');
            await page.keyboard.press('Tab');
            assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
            await Promise.all([page.waitForURL(origin+'/'+expected),page.keyboard.press('Enter')]);
            await page.locator('#'+target+':target').getByRole('heading',{name:heading[Number(en)],exact:true}).waitFor();
            assert.equal(await page.locator('html').getAttribute('lang'),lang);
            await home();
          };
          const followPostSurfGuide=async lang=>{
            const en=lang==='en';
            const label=en?'Turn a Surf Journal entry into a question for your next lesson':'Transforme uma sessão do Diário em uma pergunta para a próxima aula';
            const path='guias/pos-surf-e-aprendizado/'+(en?'en/':'')+'#rever-sessao';
            const cta=page.locator('#post-surf-guide-home');
            const link=cta.getByRole('link',{name:label,exact:true});
            assert.equal(await cta.getByRole('link').count(),1);
            assert.equal(await link.getAttribute('href'),path);
            assert.equal(await link.getAttribute('target'),null);
            assert.match(await cta.innerText(),en?/Want to make more of the notes you’ve already written\? .*with a practical example and shortcuts to the Surf Glossary/:/Quer aproveitar as notas que já escreveu\? .*com um exemplo prático e atalhos para o Glossário/);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
            await link.press('Shift+Tab');
            await page.keyboard.press('Tab');
            assert.ok(await link.evaluate(a=>a===document.activeElement&&a.matches(':focus-visible')));
            await Promise.all([page.waitForURL(origin+'/'+path),page.keyboard.press('Enter')]);
            await page.locator('#rever-sessao:target').getByRole('heading',{name:en?'From your last session to your next question':'Da última sessão à próxima pergunta',exact:true}).waitFor();
            assert.equal(await page.locator('html').getAttribute('lang'),lang);
            await home();
          };
          const followPlanningApps=async lang=>{
            const en=lang==='en';
            assert.match(await journey.innerText(),en?/entry stays in this browser/:/registro fica neste navegador/);
            for(const entry of ['budget','diary','dayTrip','packing'])await followAppDestination(entry,lang);
          };
          const verifyJourneyLinks=async lang=>{
            const english=lang==='en';
            const query=english?'?lang=en':'';
            assert.deepEqual(await journey.locator('a').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[
              'https://previsao.asf.surf/'+query,
              'guias/boletim-das-ondas/'+(english?'en/':'')+'#ficha',
              'surf-trip/'+query+'#bate-volta','surf-trip/'+query+'#orcamento','surf-trip/'+query+'#checklist','diario/'+query+'#registrar'
            ]);
            const separate=page.locator('#asf-travel-checklist-home a:visible');
            assert.equal(await separate.getAttribute('href'),'surf-trip/'+query+'#checklist','separate packing shortcut remains unchanged');
          };
          assert.equal(await journeyLink.count(),1);
          assert.equal(await journey.locator('a[data-en-href]').count(),6,'all six existing links retain explicit locale routing');
          await followWorksheet('ficha do boletim',worksheetPt,'pt-BR');
          await followPlanningApps('pt-BR');
          await followPostSurfGuide('pt-BR');
          assert.equal(await journeyLink.getAttribute('href'),pt);
          assert.equal(await journeyLink.innerText(),'previsão de ondas');
          assert.match(await journey.innerText(),/não como garantia de segurança/);
          await verifyJourneyLinks('pt-BR');
          await followCompare('Como comparar duas previsões de ondas',forecastComparePt);
          await journeyLink.press('Enter');
          await page.waitForURL(pt);
          await home();
          assert.equal(await card.getAttribute('href'),pt);
          await click(card);
          await page.waitForURL(pt);
          await home();
          await click(page.locator('#asf-language-control button[data-asf-lang="en"]'));
          await waitFor(()=>card.getAttribute('href').then(x=>x===en),'English forecast URL');
          assert.equal(await card.locator('b').innerText(),'Surf forecast');
          await waitFor(()=>journeyLink.getAttribute('href').then(x=>x===en),'English contextual forecast URL');
          assert.equal(await journeyLink.innerText(),'surf forecast');
          assert.match(await journey.innerText(),/not a guarantee that it is safe to enter the water/);
          await verifyJourneyLinks('en');
          assert.equal(await page.evaluate(()=>localStorage.getItem('asf-language')),'en');
          await page.reload();
          await waitFor(()=>journeyLink.getAttribute('href').then(x=>x===en),'English contextual forecast preference survives reload');
          await followWorksheet('forecast worksheet',worksheetEn,'en');
          await followPlanningApps('en');
          await followPostSurfGuide('en');
          await followCompare('How to compare two wave forecasts',forecastCompareEn);
          await journeyLink.press('Enter');
          await page.waitForURL(en);
          await home();
          assert.match(await card.locator('small').innerText(),/tide tables and official Brazilian Navy warnings/);
          assert.equal(await page.getByText(/official Brazilian Navy warnings/).count(),1);
          await click(card);
          await page.waitForURL(en);
          await home();
          await click(page.locator('#asf-language-control button[data-asf-lang="pt-BR"]'));
          await waitFor(()=>card.getAttribute('href').then(x=>x===pt),'Restored Portuguese forecast URL');
          assert.equal(await card.locator('b').innerText(),'Previsão de Ondas');
          await waitFor(()=>journeyLink.getAttribute('href').then(x=>x===pt),'Restored Portuguese contextual forecast URL');
          assert.equal(await journeyLink.innerText(),'previsão de ondas');
          await verifyJourneyLinks('pt-BR');
          assert.equal(await page.evaluate(()=>localStorage.getItem('asf-language')),'pt-BR');
          assert.equal(await compare.getAttribute('href'),forecastComparePt);
          await waitFor(()=>worksheet.getAttribute('href').then(x=>x===worksheetPt),'Restored Portuguese worksheet URL');
          assert.equal(await compare.innerText(),'Como comparar duas previsões de ondas');
          console.log(`${width}px: comparação sai da jornada por teclado em PT/EN; card e orientação de segurança preservados`);
          const inclusionBlock=page.locator('#asf-voluntariado-link');
          const openInclusionTopic=async () => {
            const topic=page.locator('details.asf-journey-topic').filter({has:inclusionBlock});
            assert.equal(await topic.count(),1,'the home keeps the inclusion row in its existing topic');
            assert.equal(await topic.getAttribute('open'),null,'the home topic remains closed by default');
            await topic.locator(':scope > summary').press('Enter');
            assert(await topic.evaluate(el=>el.open));
          };
          await openInclusionTopic();
          const inclusionLink=inclusionBlock.getByRole('link',{name:'Acesso à praia e ao surfe adaptado',exact:true});
          const volunteeringLink=inclusionBlock.getByRole('link',{name:'Voluntariado no Instituto ParaSurf',exact:true});
          const ptNote=inclusionBlock.locator('#asf-mar-de-acessos-note [lang="pt-BR"]');
          const enNote=inclusionBlock.locator('#asf-mar-de-acessos-note [lang="en"]');
          assert.equal(await inclusionLink.getAttribute('href'),'apps/#inclusao-no-surfe');
          assert.equal(await inclusionLink.getAttribute('aria-describedby'),'asf-mar-de-acessos-note');
          assert.equal(await ptNote.innerText(),'(Em Bertioga, o guia indica onde consultar a programação oficial do Mar de Acessos.)');
          assert(await ptNote.isVisible() && await enNote.isHidden());
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          await inclusionLink.focus();
          await page.keyboard.press('Tab');
          assert(await volunteeringLink.evaluate(link=>link===document.activeElement));
          await page.keyboard.press('Shift+Tab');
          assert(await inclusionLink.evaluate(link=>link===document.activeElement));
          await page.keyboard.press('Enter');
          await page.waitForURL(origin+'/apps/#inclusao-no-surfe');
          await waitFor(()=>page.locator('#inclusao-no-surfe:target').evaluate(el=>el===document.activeElement),'Portuguese inclusion heading receives focus');
          const access=page.getByRole('region',{name:'Acesso à praia e ao surfe adaptado',exact:true});
          const citySource='https://www.caraguatatuba.sp.gov.br/pmc/2025/06/praia-acessivel/';
          const ptCaragua=access.getByRole('link',{name:'Praia Acessível de Caraguatatuba',exact:true});
          assert.equal(await ptCaragua.getAttribute('href'),citySource);
          assert.match(await ptCaragua.locator('..').innerText(),/banho de mar assistido gratuito.*sábados e domingos.*agendamento prévio para grupos.*não uma aula de surfe nem uma parceria da ASF/);
          assert.match(await access.getByText(/ainda trazia um aviso de suspensão/).innerText(),/Confirme a retomada/);
          const enAccess=access.locator('details[lang="en"]');
          await enAccess.locator('summary').press('Enter');
          const enCaragua=enAccess.getByRole('link',{name:'Caraguatatuba’s Praia Acessível programme',exact:true});
          await enCaragua.waitFor({state:'visible'});
          assert.equal(await enCaragua.getAttribute('href'),citySource);
          assert.equal(await enCaragua.getAttribute('hreflang'),'pt-BR');
          assert.match(await enCaragua.locator('..').innerText(),/free assisted sea bathing.*Saturdays and Sundays.*groups must book ahead.*not a surf lesson or an ASF partnership/);
          assert.equal(await access.locator('a[href="'+citySource+'"]').count(),2);
          const sescSource='https://www.sescsp.org.br/unidades/bertioga/';
          const ptSesc=access.getByRole('link',{name:'programação do Sesc Bertioga',exact:true});
          const enSesc=enAccess.getByRole('link',{name:'Sesc Bertioga programme (in Portuguese)',exact:true});
          assert.equal(await ptSesc.getAttribute('href'),sescSource);
          assert.equal(await enSesc.getAttribute('href'),sescSource);
          assert.equal(await enSesc.getAttribute('hreflang'),'pt-BR');
          assert.equal(await access.locator('a[href="'+sescSource+'"]').count(),2);
          assert.match(await ptSesc.locator('..').innerText(),/já incluiu vivências de surfe adaptado em edições do Mar de Acessos.*confirme com a equipe.*data.*condições de participação.*apoios e equipamentos/);
          assert.match(await enSesc.locator('..').innerText(),/has offered adaptive surfing at some Mar de Acessos events.*ask the team.*scheduled for your date.*how to take part.*support and equipment/);
          for (const [caragua,sesc] of [[ptCaragua,ptSesc],[enCaragua,enSesc]]) {
            await caragua.focus();
            await page.keyboard.press('Tab');
            assert(await sesc.evaluate(link=>link===document.activeElement));
          }
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No overflow on the bilingual accessibility guide');
          await page.keyboard.press('Enter');
          await page.waitForURL(sescSource);
          console.log(`${width}px: Caraguatatuba → Mar de Acessos by Tab in PT/EN; Sesc destination intercepted offline`);
          await home();
          await click(page.locator('#asf-language-control button[data-asf-lang="en"]'));
          await openInclusionTopic();
          const englishInclusion=inclusionBlock.getByRole('link',{name:'Beach access and adaptive surfing',exact:true});
          await waitFor(()=>englishInclusion.getAttribute('href').then(value=>value==='apps/#beach-access'),'English inclusion anchor');
          assert.equal(await enNote.innerText(),'(For Bertioga, the guide points to the official Mar de Acessos programme.)');
          assert(await enNote.isVisible() && await ptNote.isHidden());
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          await englishInclusion.press('Enter');
          await page.waitForURL(origin+'/apps/#beach-access');
          const englishTarget=page.locator('#beach-access:target');
          await englishTarget.getByRole('link',{name:'Sesc Bertioga programme (in Portuguese)',exact:true}).waitFor({state:'visible'});
          assert(await englishTarget.evaluate(el=>el===document.activeElement));
          console.log(`${width}px: inclusion note switches PT/EN; no extra Tab stop and both original anchors receive focus`);
          await home();
          await click(page.locator('#asf-language-control button[data-asf-lang="pt-BR"]'));
          // Return links can override the stored language for this visit without persisting.
          const preference=()=>page.evaluate(()=>localStorage.getItem('asf-language'));
          const cardHash='#forecast-home-card';
          await page.goto(origin+'/?lang=en&source=qa'+cardHash);
          await waitFor(()=>card.getAttribute('href').then(x=>x===en),'Explicit English overrides stored Portuguese');
          assert.equal(await page.locator('html').getAttribute('lang'),'en');
          assert.equal(await preference(),'pt-BR');
          await click(page.locator('#asf-language-control button[data-asf-lang="pt-BR"]'));
          const toggled=new URL(page.url());
          assert.equal(toggled.searchParams.get('lang'),'pt-BR');
          assert.equal(toggled.searchParams.get('source'),'qa');
          assert.equal(toggled.hash,cardHash);
          await page.reload();
          await waitFor(()=>card.getAttribute('href').then(x=>x===pt),'Manual choice survives reload');
          await click(page.locator('#asf-language-control button[data-asf-lang="en"]'));
          assert.equal(await preference(),'en');
          await page.goto(origin+'/?lang=pt-BR'+cardHash);
          await waitFor(()=>card.getAttribute('href').then(x=>x===pt),'Explicit Portuguese overrides stored English');
          assert.equal(await preference(),'en');
          await page.goto(origin+'/?lang=invalid'+cardHash);
          await waitFor(()=>card.getAttribute('href').then(x=>x===en),'Invalid language uses saved preference');
          await home();
          await waitFor(()=>card.getAttribute('href').then(x=>x===en),'No language query uses saved preference');
          await click(page.locator('#asf-language-control button[data-asf-lang="pt-BR"]'));
          await waitFor(()=>card.getAttribute('href').then(x=>x===pt),'End test in Portuguese');
        }
        if (width===390) {
          const tips=await context.newPage();
          const feed=JSON.parse(fs.readFileSync(path.join(root,'docs/generated/surf-tips.json'),'utf8'));
          feed.featured_id='previsao-e-observacao';
          const tipSpec=feed.tips.find(item=>item.id===feed.featured_id);
          assert.equal(tipSpec.href,'/previsao-surf/','Exercise the real legacy value in the feed');
          const fallback=tips.locator('#surf-tips-grid a[data-en-href]');
          const featured=tips.locator('#surf-tip-link');
          let fetchMode='offline', requests=0;
          await tips.route('**/docs/generated/surf-tips.json',route=>{
            requests++;
            return fetchMode==='offline'
              ? route.fulfill({status:503,body:'offline'})
              : route.fulfill({json:fetchMode==='forecast'?feed:{...feed,featured_id:feed.tips.find(t=>t.id!==tipSpec.id).id}});
          });
          try {
            await tips.goto(origin+'/?lang=en#dicas');
            await tips.locator('#asf-language-control').waitFor();
            await waitFor(()=>fallback.getAttribute('href').then(v=>v===forecastEn),'English offline forecast');
            await waitFor(()=>tips.locator('#surf-tips-retry').evaluate(el=>!el.hidden && !el.disabled),'Retry is ready');
            assert.equal(await tips.locator('#surf-tips-grid article').count(),3);
            fetchMode='forecast';
            await tips.locator('#surf-tips-retry').evaluate(el=>el.click());
            await waitFor(()=>featured.getAttribute('href').then(v=>v===forecastEn),'English generated feature');
            const generated=tips.locator('#surf-tips-grid a[data-en-href]');
            assert.equal(await generated.count(),1,'Only the forecast card gets language routing');
            assert.equal(await generated.getAttribute('href'),forecastEn);
            const unrelated=tips.locator('#surf-tips-grid a[href="/diario/"]');
            assert.equal(await unrelated.count(),1);
            await tips.locator('#asf-language-control button[data-asf-lang="pt-BR"]').click();
            assert.equal(await featured.getAttribute('href'),forecastPt);
            assert.equal(await generated.getAttribute('href'),forecastPt);
            assert.equal(await unrelated.getAttribute('href'),'/diario/');
            fetchMode='other';
            const before=requests;
            await tips.locator('#surf-tips-retry').evaluate(el=>el.click());
            await waitFor(()=>featured.getAttribute('data-en-href').then(v=>v===null),'New selection removes stale language routing');
            assert.equal(requests,before+1);
            const next=feed.tips.find(t=>t.id!==tipSpec.id);
            assert.equal(await featured.getAttribute('href'),next.href);
            assert.equal(await featured.getAttribute('data-pt-href'),null);
            await tips.locator('#asf-language-control button[data-asf-lang="en"]').click();
            assert.equal(await featured.getAttribute('href'),next.href,'Other tip retains its own destination in EN');
            assert.equal(await generated.getAttribute('href'),forecastEn);
            await tips.locator('#asf-language-control button[data-asf-lang="pt-BR"]').click();
          } finally { await tips.close(); }
        }
        // Opening the network panel previously starved the browser event loop:
        // a MutationObserver kept rewriting the gallery's aria-hidden attribute.
        const networkButton=page.locator('#asf-sat-nav');
        const networkPanel=page.locator('#asf-sat-nav-panel');
        const gallery=page.locator('#asf-galeria-btn a');
        for(const closeWith of ['button','escape','backdrop']) {
          await click(networkButton);
          await networkPanel.waitFor({state:'visible'});
          await waitFor(()=>networkButton.getAttribute('aria-expanded').then(x=>x==='true'),'Network panel state');
          assert.equal(await gallery.isVisible(),false,'Gallery yields space to the network panel');
          assert.ok(await networkPanel.locator('a[href]').count()>0,'Network destinations are present');
          if(closeWith==='button') await click(networkPanel.getByRole('button',{name:'Fechar catálogo da Rede ASF',exact:true}));
          else if(closeWith==='escape') await networkPanel.press('Escape');
          else await page.locator('#asf-sat-nav-backdrop').click({position:{x:page.viewportSize().width-4,y:page.viewportSize().height/2}});
          await networkPanel.waitFor({state:'hidden'});
          await waitFor(()=>networkButton.getAttribute('aria-expanded').then(x=>x==='false'),'Network panel closes');
          assert.equal(await gallery.isVisible(),true,'Gallery returns after closing');
          await waitFor(()=>networkButton.evaluate(e=>e===document.activeElement),`Focus returns to network control after ${closeWith}`);
        }
        for(const location of ['top','bottom']) {
          await page.evaluate(position=>window.scrollTo(0,position==='bottom'?document.body.scrollHeight:0),location);
          await waitFor(async()=> (await hitCheck(page.locator('#menu-toggle,.asf-bottom-nav > a'))).every(x=>x.reachable),`Unreachable controls at ${width}px/${location}: ${JSON.stringify(await hitCheck(page.locator('#menu-toggle,.asf-bottom-nav > a')))}`);
          const pageScroll=await page.evaluate(()=>window.scrollY);
          await click(page.locator('#menu-toggle'));
          await page.locator('#header-menu.open').waitFor();
          await waitFor(()=>page.locator('#menu-toggle').getAttribute('aria-expanded').then(x=>x==='true'),'Menu ARIA state');
          assert.equal(await page.evaluate(()=>document.getElementById('header-menu').getBoundingClientRect().bottom < document.getElementById('asf-sat-nav').getBoundingClientRect().top),true,'Menu must not overlap floating shortcuts');
          assert.equal(await page.locator('#header-menu .menu-item').count(),23);
          await waitFor(()=>menuFocusVisible(page),'Opening reveals the focused first item');
          assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-pageScroll)<=1,'Opening preserves page scroll');
          await page.locator('#header-menu .menu-item').first().press('End');
          assert.equal(await page.locator('#header-menu .menu-item').last().evaluate(e=>e===document.activeElement),true);
          await waitFor(()=>menuFocusVisible(page),'End reveals the focused last item');
          await page.locator('#header-menu .menu-item').last().press('Escape');
          await page.locator('#header-menu.open').waitFor({state:'hidden'});
          assert.equal(await page.locator('#menu-toggle').evaluate(e=>e===document.activeElement),true);
          await click(page.locator('#menu-toggle'));
          await waitFor(()=>menuFocusVisible(page),'Reopening a scrolled menu reveals its focused item');
          assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-pageScroll)<=1,'Reopening preserves page scroll');
          await page.locator('#header-menu').evaluate(menu=>{menu.scrollTop=menu.scrollHeight;});
          await page.keyboard.press('Home');
          await waitFor(()=>menuFocusVisible(page),'Home reveals an already-focused item after manual scroll');
          for(let step=0;step<23;step++) {
            await page.keyboard.press('ArrowDown');
            assert.equal(await menuFocusVisible(page),true,'ArrowDown keeps focus visible');
          }
          await page.keyboard.press('Escape');
          await page.locator('#header-menu.open').waitFor({state:'hidden'});
        }
        // Every internal menu action must reveal its original section and close the menu.
        for(const target of menuTargets) {
          await click(page.locator('#menu-toggle'));
          await click(page.locator('#header-menu').getByRole('button',{name:target.label,exact:true}));
          await page.locator('#header-menu.open').waitFor({state:'hidden'});
          assert.equal(await page.locator('#'+target.id).isVisible(),true,`Hidden target ${target.id} at ${width}px`);
        }
        await home();
        await page.screenshot({path:path.join(output,`home-${width}.png`)});
        await click(page.locator('#menu-toggle'));
        await page.locator('#header-menu.open').waitFor();
        await page.screenshot({path:path.join(output,`menu-${width}.png`)});
        await page.locator('#header-menu .menu-item').first().press('Escape');
        for (const target of pageTargets) {
          await home();
          await click(page.locator('#menu-toggle'));
          await click(page.locator('#header-menu').getByRole('button',{name:target.label,exact:true}));
          const expected=target.href==='previsao-surf/'?'https://previsao.asf.surf/':new URL(target.href,origin+'/').href;
          await page.waitForURL(expected);
        }
        if (width === 390 || width === 1365) {
          for (const [lang, label] of [
            ['pt-BR','Como usar a carteirinha nos benefícios'],
            ['en','How to use your card for benefits']
          ]) {
            const benefitBase=lang==='en'?'/beneficios/en/':'/beneficios/';
            const benefitPath=benefitBase+'#usar-carteirinha';
            await home();
            await page.locator('#asf-language-control button[data-asf-lang="'+lang+'"]').press('Enter');
            await waitFor(()=>page.locator('html').getAttribute('lang').then(value=>value===lang),'Saved card uses the selected language');
            assert.equal(await page.locator('#asf-saved-card-benefits').isVisible(),false,'The shortcut stays hidden until the saved-card panel is open');
            await click(page.locator('#menu-toggle'));
            const openSavedCard=page.locator('#header-menu #asf-open-saved-card');
            assert.equal(await openSavedCard.count(),1,'Reuse the existing saved-card action');
            await click(openSavedCard);
            const section=page.locator('#carteirinha');
            const link=section.getByRole('link',{name:label,exact:true});
            assert(await link.isVisible());
            assert.equal(await link.getAttribute('href'),benefitPath);
            assert.equal(await section.locator('a#asf-saved-card-benefits').count(),1);
            await section.locator('a[href="recuperar-carteirinha.html"]').focus();
            await page.keyboard.press('Tab');
            assert(await link.evaluate(a=>a===document.activeElement),'Keyboard reaches benefits after recovery');
            await Promise.all([page.waitForURL(origin+benefitPath),page.keyboard.press('Enter')]);
            assert(await page.locator('h2#usar-carteirinha:target').isVisible());
            assert.equal(await page.locator('html').getAttribute('lang'),lang);
            assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://asf.surf'+benefitBase);
          }
          await home();
          await page.locator('#asf-language-control button[data-asf-lang="pt-BR"]').press('Enter');
          await waitFor(()=>page.locator('html').getAttribute('lang').then(value=>value==='pt-BR'),'Restore the default language for unrelated checks');
        }
        const destinations=[['Início','/index.html'],['Previsão','https://previsao.asf.surf/'],['Mural','/mural/'],['Diário','/diario/'],['Carteirinha','/emitir.html']];
        for(const [label,target] of destinations) {
          await home();
          await click(page.locator('.asf-bottom-nav').getByRole('link',{name:label,exact:true}));
          await page.waitForURL(target.startsWith('https:')?target:origin+target);
        }
        if (width === 390 || width >= 1200) {
          const guideUrl=origin+'/guia-apps.html';
          await page.goto(guideUrl+'?lang=pt-BR');
          const guideForecast = page.locator('main a[data-en-href="'+forecastEn+'"]');
          const trip=page.locator('section[aria-labelledby="viagem-com-asf"]');
          const tripLink=name=>trip.getByRole('link',{name,exact:true});
          const verifyPT=async()=>{
            assert(await trip.getByText('Para as praias atendidas no litoral paulista,',{exact:true}).isVisible());
            assert.equal(await tripLink('consulte ondas e vento na Central de Previsões ASF').getAttribute('href'),forecastPt);
            assert.equal(await tripLink('destinos de surf camp da Lapoint').getAttribute('href'),'parcerias/lapoint/');
          };
          assert.equal(await guideForecast.count(),4,'Four in-content forecast shortcuts in the Guide');
          const hrefs=()=>guideForecast.evaluateAll(links=>links.map(link=>link.href));
          await waitFor(async()=> (await hrefs()).every(href=>href===forecastPt),'All Guide forecast links start in Portuguese');
          await verifyPT();
          await page.locator('#asf-language-control button[data-asf-lang="en"]').press('Enter');
          await waitFor(async()=> (await hrefs()).every(href=>href===forecastEn),'English keeps all four Guide Forecast links in English');
          assert(await trip.getByText('For beaches covered on the São Paulo coast,',{exact:true}).isVisible());
          const lapointEN=tripLink('Lapoint surf camp destinations');
          const forecastEN=tripLink('check waves and wind in ASF Surf Forecast');
          assert.equal(await lapointEN.getAttribute('href'),'parcerias/lapoint/en/');
          assert.equal(await forecastEN.getAttribute('href'),forecastEn);
          await lapointEN.press('Tab');
          assert(await forecastEN.evaluate(link=>link===document.activeElement && link.matches(':focus-visible')));
          await Promise.all([page.waitForURL(forecastEn),page.keyboard.press('Enter')]);
          await page.goto(guideUrl+'?lang=en');
          await Promise.all([page.waitForURL(origin+'/parcerias/lapoint/en/'),lapointEN.press('Enter')]);
          await page.goto(guideUrl+'?lang=en');
          await page.locator('#asf-language-control button[data-asf-lang="pt-BR"]').press('Enter');
          await waitFor(async()=> (await hrefs()).every(href=>href===forecastPt),'Switching back restores all four Portuguese destinations');
          await verifyPT();
        }
        if (width === 390 || width >= 1200) await verifyGearReturn(browser, origin, {width,height});
        assert.deepEqual(errors.filter(e=>/lq is not defined|asf-ux:/.test(e)),[]);
        summary.push({width,height,menuItems:23,internalActions:menuTargets.length,pageActions:pageTargets.length,bottomDestinations:5,networkPanel:'open/close button, Escape, backdrop',hitTargets:'top and bottom',status:'passed'});
      } catch(error) {
        await page.screenshot({path:path.join(output,`failure-${width}.png`),fullPage:true});
        throw error;
      } finally {await context.close();}
    }
    fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(summary,null,2));
    console.log(JSON.stringify(summary,null,2));
  } finally {await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
