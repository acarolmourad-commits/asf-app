/*
 * ASF layout regression. Every request is fulfilled from reviewed Git checkouts
 * or blocked. No external APIs, real accounts, geolocation or persisted data.
 *
 * Local: ASF_REPOS_ROOT=../repos ASF_CHROMIUM_PATH=/usr/bin/chromium node tests/standard-layout-browser.cjs
 * CI: node tests/standard-layout-browser.cjs --prepare-sources, then run normally.
 * Manifest: {version, repositories:[{name,sha,baseline,domain}], hubPages, hubBaseline}.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const {fetchPinnedCommit,runGit,withPreparationBudget} = require('./support/pinned-layout-git.cjs');
const {chromium} = require('playwright');

const hub = path.resolve(__dirname, '..');
const reposRoot = path.resolve(process.env.ASF_REPOS_ROOT || path.join(hub, '..', 'repos'));
const output = path.resolve(process.env.ASF_LAYOUT_OUTPUT || path.join(hub, 'test-results/standard-layout'));
const manifestPath = path.resolve(process.env.ASF_LAYOUT_MANIFEST || path.join(__dirname, 'standard-layout-manifest.json'));
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const expectedVersion = String(manifest.version || '20261209');
const requestedFilter = process.env.ASF_LAYOUT_FILTER ? new RegExp(process.env.ASF_LAYOUT_FILTER) : null;
// Exact editorial link migrations, approved only for the named hub pages.
const contentLinkMigrations = new Map([
 ['asf-app:surf-trip/index.html',{from:'https://asf.surf/diario/',to:'https://asf.surf/diario/#registrar'}],
 ['asf-app:parcerias/lapoint/en/index.html',{from:'https://asf.surf/beneficios/',to:'https://asf.surf/beneficios/en/'}],
 ['asf-app:parcerias/stoke-travel/en/index.html',{from:'https://asf.surf/beneficios/',to:'https://asf.surf/beneficios/en/'}],
 ['asf-app:mareas/index.html', [
  {from:'https://praia.digital/apps/simulador-roi-temporada/',to:'https://praias.asf.surf/'},
  {from:'https://asf.surf/previsao-surf/',to:'https://previsao.asf.surf/'}
 ]],
 ['asf-app:aprender/index.html', [
  {
    "from": "https://acarolmourad-commits.github.io/asf-previsao/",
    "to": "https://previsao.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-praias/",
    "to": "https://praias.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-treino/",
    "to": "https://treino.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-glossario/",
    "to": "https://glossario.asf.surf/"
  }
]],
 ['asf-app:quiz/index.html', [
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/",
    "to": "https://asf.surf/"
  }
]],
 ['asf-app:apps-em-destaque.html', [
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/guia-apps.html",
    "to": "https://asf.surf/guia-apps.html"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/novidades.html",
    "to": "https://asf.surf/novidades.html"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/",
    "to": "https://asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/sobre.html",
    "to": "https://asf.surf/sobre.html"
  }
]],
 ['asf-app:temporada/index.html', [
  {
    "from": "https://praia.digital/",
    "to": "https://asf.surf/surf-trip/#orcamento"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-praias/",
    "to": "https://praias.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-mapa/",
    "to": "https://mapa.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-mala/",
    "to": "https://mala.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-checklist/",
    "to": "https://checklist.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-viagens/",
    "to": "https://viagens.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-treino/",
    "to": "https://treino.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-diario/",
    "to": "https://diario.asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/apps/",
    "to": "https://asf.surf/apps/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/",
    "to": "https://asf.surf/"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/privacidade.html",
    "to": "https://asf.surf/privacidade.html"
  },
  {
    "from": "https://acarolmourad-commits.github.io/asf-app/termos-de-uso.html",
    "to": "https://asf.surf/termos-de-uso.html"
  }
]],
 ['asf-app:prancha-ideal/index.html', [
  {from:'https://praia.digital/apps/',to:'https://equipamento.asf.surf/'},
  {from:'https://asf.surf/previsao-surf/',to:'https://previsao.asf.surf/'}
 ]],
 ['asf-app:apps/index.html',[
  {from:'https://praia.digital/apps/',to:'https://asf.surf/devolucao-equipamento/'},
  {from:'https://asf.surf/parcerias/surfside-maresias/#english',to:'https://asf.surf/parcerias/surfside-maresias/en/#reserva'},
  {from:'https://asf.surf/parcerias/surfmappers/#english',to:'https://asf.surf/parcerias/surfmappers/en/#apresentacao'}
 ]],
 ['asf-app:aprender/primeira-prancha-de-surf.html', [{from:'https://acarolmourad-commits.github.io/asf-volume/',to:'https://volume.asf.surf/'},
  {from:'https://acarolmourad-commits.github.io/asf-leitura/',to:'https://leitura.asf.surf/'},
  {from:'https://acarolmourad-commits.github.io/asf-manobras/',to:'https://manobras.asf.surf/'},
  {from:'https://acarolmourad-commits.github.io/asf-mercado/',to:'https://mercado.asf.surf/'},
  {from:'https://acarolmourad-commits.github.io/asf-equipamento/',to:'https://equipamento.asf.surf/'}]]
]);
const defaultHubPages = ['index.html', 'apps/index.html', 'guia-apps.html', 'beneficios/index.html', 'aprender/correntes-de-retorno-seguranca.html', 'guias/planejar-surf-trip/index.html', 'parcerias/imagine-surf-school/index.html', 'parcerias/lapoint/en/index.html', 'contato/index.html', '404.html'];
const representativeRepos = new Set(['asf-praias','asf-atlas','asf-volume','asf-nutricao','asf-respira','asf-mental','asf-popup','asf-yoga','asf-treino','asf-sono','asf-equipamento']);
// These four editorial pages have an existing no-script publishing contract.
// The exception is a fixed list, never a general opt-out supplied by page markup.
const staticPages = new Set(['asf-app:parcerias/surfside-maresias/en/index.html','asf-app:parcerias/surfmappers/en/index.html','asf-app:parcerias/lapoint/index.html','asf-app:parcerias/lapoint/en/index.html','asf-app:parcerias/surfmappers/index.html','asf-app:parcerias/surfside-maresias/index.html']);
const documentsAt320 = new Set(['asf-app:parcerias/surfside-maresias/en/index.html','asf-app:parcerias/villa-blu/en/index.html','asf-app:parcerias/surfmappers/en/index.html','asf-app:praias/melhores-praias-iniciantes-litoral-norte-sp.html','asf-app:praias/learn-to-surf-north-coast-sp.html','asf-app:parcerias/villa-blu/index.html','asf-patrocinio:media-kit.html']);
const captureCases = new Set(['asf-app:index.html:1280','asf-app:parcerias/imagine-surf-school/index.html:1280','asf-praias:index.html:390','asf-volume:index.html:390','asf-atlas:index.html:390','asf-respira:index.html:390','asf-treino:index.html:390','asf-bemestar:index.html:1280']);
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const report = {version:expectedVersion,createdAt:new Date().toISOString(),isolated:true,externalRequestsAllowed:false,pages:[],functions:[],preexisting:[],failures:[],skipped:[],screenshots:[]};

function git(dir,args,optional=false){
 try{return cp.execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:20*1024*1024}).trim();}
 catch(error){if(optional)return null;throw error;}
}
function readJSON(file){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return {};}}
function filesUnder(dir,relative=''){
 if(!fs.existsSync(dir))return [];
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  if(entry.name.startsWith('.')||/^(node_modules|test-results|backup|backups|archive|archives|tests|scripts|dist|build)$/.test(entry.name))return [];
  const name=path.join(relative,entry.name);
  return entry.isDirectory()?filesUnder(path.join(dir,entry.name),name):[name.replaceAll(path.sep,'/')];
 });
}
async function prepareSources(){
 assert(Array.isArray(manifest.repositories)&&manifest.repositories.length,'CI requires a reviewed repository manifest');
 return withPreparationBudget(async ({signal})=>{
  fs.mkdirSync(reposRoot,{recursive:true});
  // The previous synchronous fetch loop ran serially; keep that same load on GitHub.
  for(const item of manifest.repositories){
   assert(/^asf-[a-z0-9-]+$/.test(item.name),'Unexpected repository name');
   assert(/^[a-f0-9]{40}$/.test(item.sha),'Repository tips must be immutable full SHAs');
   if(item.baseline)assert(/^[a-f0-9]{40}$/.test(item.baseline),'Baseline must be an immutable full SHA');
   const dir=path.join(reposRoot,item.name);
   if(!fs.existsSync(path.join(dir,'.git'))){
    fs.mkdirSync(dir,{recursive:true});
    await runGit(dir,['init','--quiet'],{signal});
    await runGit(dir,['remote','add','origin','https://github.com/acarolmourad-commits/'+item.name+'.git'],{signal});
   }
   for(const sha of new Set([item.sha,item.baseline].filter(Boolean)))await fetchPinnedCommit(dir,item.name,sha,{signal});
   await runGit(dir,['checkout','--quiet','--detach',item.sha],{signal});
   assert.equal(await runGit(dir,['rev-parse','--verify','HEAD'],{signal}),item.sha,'Unexpected prepared checkout SHA: '+item.name);
   console.log('Prepared',item.name,item.sha);
  }
  if(manifest.hubBaseline){
   assert(/^[a-f0-9]{40}$/.test(manifest.hubBaseline),'Hub baseline must be an immutable full SHA');
   let type;
   try{type=await runGit(hub,['cat-file','-t',manifest.hubBaseline],{signal});}
   catch(error){
    if(signal.aborted)throw signal.reason;
    // Only the absence of the requested object allows the original fetch fallback.
    if(error.code!==128||!/could not get object info/i.test(error.stderr||''))throw error;
   }
   if(type===undefined)await fetchPinnedCommit(hub,'asf-app',manifest.hubBaseline,{signal});
   else assert.equal(type,'commit','Hub baseline must point to a commit');
  }
 });
}

const sourceCache=new Map();
function sourceFile(repo,relative,variant){
 const key=[repo.name,relative,variant].join(':');
 if(sourceCache.has(key))return sourceCache.get(key);
 const file=path.resolve(repo.dir,relative);
 if(!file.startsWith(repo.dir+path.sep)&&file!==repo.dir)return null;
 let data=null;
 if(variant==='baseline'&&repo.baseline){
  try{data=cp.execFileSync('git',['-C',repo.dir,'show',repo.baseline+':'+relative],{stdio:['ignore','pipe','pipe'],maxBuffer:20*1024*1024});}catch{}
 }
 if(data===null&&fs.existsSync(file)&&fs.statSync(file).isFile())data=fs.readFileSync(file);
 sourceCache.set(key,data);return data;
}
// Keep the verified English partner routes in the same language as the catalog.
for(const entry of ["asf-app:parcerias/lapoint/en/index.html","asf-app:parcerias/stoke-travel/en/index.html"]){
 const configured=contentLinkMigrations.get(entry);
 const previous=configured?(Array.isArray(configured)?configured:[configured]):[];
 contentLinkMigrations.set(entry,[
  ...previous,
  {from:'https://asf.surf/parcerias/',to:'https://asf.surf/parcerias/en/'},
  {from:'https://asf.surf/emitir.html',to:'https://asf.surf/emitir.html?lang=en'}
 ]);
}
function inventories(){
 const pinned=new Map((manifest.repositories||[]).map(item=>[item.name,item]));
 const names=pinned.size?[...pinned.keys()]:fs.readdirSync(reposRoot).filter(name=>/^asf-/.test(name)&&fs.existsSync(path.join(reposRoot,name,'index.html')));
 const list=names.sort().map(name=>{
  const dir=path.join(reposRoot,name),meta=readJSON(path.join(dir,'metadata.json')),pin=pinned.get(name)||{};
  const cname=fs.existsSync(path.join(dir,'CNAME'))?fs.readFileSync(path.join(dir,'CNAME'),'utf8').trim():'';
  return {name,dir,sha:pin.sha||git(dir,['rev-parse','HEAD']),baseline:pin.baseline||meta.base_sha||git(dir,['rev-parse','HEAD']),domain:pin.domain||cname,basePath:'/',isHub:false};
 });
 const hubRepo={name:'asf-app',dir:hub,sha:git(hub,['rev-parse','HEAD']),baseline:manifest.hubBaseline||git(hub,['rev-parse','HEAD']),domain:'asf.surf',basePath:'/',isHub:true};
 const repos=[hubRepo,...list];
 const cases=[];
 for(const repo of repos){
  const paths=repo.isHub?(manifest.hubPages||defaultHubPages):filesUnder(repo.dir).filter(name=>/\.html?$/.test(name));
  for(const relative of paths){
   if(/(^|\/)google[a-z0-9]+\.html$/i.test(relative))continue;
   const data=sourceFile(repo,relative,'after');
   if(!data){report.skipped.push({repo:repo.name,path:relative,reason:'File absent'});continue;}
   const html=data.toString();
   if(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(html)){report.skipped.push({repo:repo.name,path:relative,reason:'Redirect, no standalone layout'});continue;}
   const key=repo.name+':'+relative;
   if(requestedFilter&&!requestedFilter.test(key))continue;
   const location=repo.domain?'https://'+repo.domain+'/'+relative:'https://acarolmourad-commits.github.io/'+repo.name+'/'+relative;
   cases.push({repo,path:relative,key,url:location.replace(/\/index\.html$/,'/'),home:repo.isHub&&relative==='index.html',staticPage:staticPages.has(key)});
  }
 }
 return {repos,cases};
}

function resolveRequest(url,repos){
 if(url.hostname==='acarolmourad-commits.github.io'){
  const parts=url.pathname.split('/').filter(Boolean),name=parts.shift();
  const repo=repos.find(r=>r.name===name);if(repo)return {repo,path:parts.join('/')||'index.html'};
 }
 const repo=repos.find(r=>r.domain&&[r.domain,'www.'+r.domain].includes(url.hostname));
 if(repo)return {repo,path:decodeURIComponent(url.pathname).replace(/^\//,'')||'index.html'};
 return null;
}

async function visit(browser,repos,entry,width,variant){
 const context=await browser.newContext({viewport:{width,height:900},locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce',serviceWorkers:'block',javaScriptEnabled:!entry.staticPage});
 const page=await context.newPage();
 try{
 page.setDefaultTimeout(7000);
 const errors=[],blocked=[],served=[],forbidden=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',dialog=>dialog.dismiss());
 if(!entry.staticPage){
 await page.addInitScript(()=>{
  let seed=20261209;Math.random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  window.__asfQaServiceWorkers=[];
  if(navigator.serviceWorker){try{navigator.serviceWorker.register=(url)=>{window.__asfQaServiceWorkers.push(String(url));return Promise.reject(new DOMException('Disabled in isolated QA','SecurityError'));};}catch{}}
  if(navigator.geolocation){try{navigator.geolocation.getCurrentPosition=(_success,error)=>error?.({code:1,message:'Location disabled in isolated QA'});}catch{}}
  window.WebSocket=class {constructor(){throw new DOMException('WebSocket disabled in isolated QA','SecurityError');}};
  window.EventSource=class {constructor(){throw new DOMException('EventSource disabled in isolated QA','SecurityError');}};
  if(navigator.sendBeacon){try{navigator.sendBeacon=()=>false;}catch{}}
 });
 const fixedTime=new Date('2026-12-09T15:00:00-03:00');
 if(['asf-popup','asf-yoga','asf-mental','asf-respira'].includes(entry.repo.name))await page.clock.install({time:fixedTime});
 else await page.clock.setFixedTime(fixedTime);
 }
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.method()!=='GET'){blocked.push(request.method()+' '+url.origin+url.pathname);return route.fulfill({status:405,contentType:'application/json',body:'{"error":"TESTE_ISOLADO_SEM_ENVIO"}'});}
  const resolved=resolveRequest(url,repos);
  if(resolved){
   let relative=resolved.path;
   if(relative.endsWith('/'))relative+='index.html';
   if(!path.extname(relative)&&fs.existsSync(path.join(resolved.repo.dir,relative,'index.html')))relative+='/index.html';
   if(/(^|\/)(sw\.js|asf-mural\.(?:css|js)|asf-bottomnav\.(?:css|js))$/.test(relative))forbidden.push(url.origin+'/'+relative);
   const data=sourceFile(resolved.repo,relative,variant);
   if(data!==null){served.push(resolved.repo.name+':'+relative);return route.fulfill({status:200,contentType:mime[path.extname(relative)]||'application/octet-stream',body:data});}
   blocked.push('LOCAL_MISSING '+resolved.repo.name+':'+relative);
   return route.fulfill({status:404,body:'Not available in the reviewed checkout'});
  }
  blocked.push(url.origin+url.pathname);
  if(request.resourceType()==='document')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><p>TESTE ISOLADO: conteúdo externo não carregado.</p>'});
  if(request.resourceType()==='script')return route.fulfill({status:200,contentType:'text/javascript',body:'/* External script disabled in isolated QA. */'});
  if(request.resourceType()==='stylesheet')return route.fulfill({status:200,contentType:'text/css',body:'/* External CSS disabled in isolated QA. */'});
  if(/open-meteo|weather|forecast|marine|api\./.test(url.hostname))return route.fulfill({status:503,contentType:'application/json',body:'{"error":true,"reason":"TESTE_ISOLADO_SEM_DADOS_METEOROLOGICOS"}'});
  return route.abort();
 });
 await page.goto(entry.url,{waitUntil:'domcontentloaded',timeout:20000});
 if(variant==='after')await page.waitForFunction(({version,staticPage})=>document.body?.classList.contains('asf-standard')&&document.body?.dataset.asfTheme===version&&(staticPage?document.body?.dataset.asfRender==='static':document.body?.dataset.asfStandardReady===version),{version:expectedVersion,staticPage:entry.staticPage},{timeout:5000});
 await page.waitForLoadState('load',{timeout:15000});
 if(entry.home&&variant==='after')await page.locator('.asfv2-stats h2').waitFor({state:'visible'});
 // With author JavaScript disabled, requestAnimationFrame callbacks do not run.
 // Static pages have no runtime class changes; load plus a layout flush suffices.
 if(entry.staticPage)await page.evaluate(()=>document.documentElement.getBoundingClientRect().width);
 else await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
 const raw=sourceFile(entry.repo,entry.path,variant).toString();
 const snapshot=await page.evaluate(({raw,home,staticPage})=>{
  const original=new DOMParser().parseFromString(raw,'text/html');
  const staticIds=[...original.body.querySelectorAll('[id]:not(script):not(style)')].map(e=>e.id);
  const staticLinks=[...original.body.querySelectorAll('a[href]')].filter(e=>!e.matches('.skip,.skip-link,.asf-skip-link')&&!/pular|skip to/i.test(e.textContent)).map(e=>new URL(e.getAttribute('href'),location.href).href);
  const staticControls=[...original.body.querySelectorAll('input,select,textarea,button')].map(e=>({id:e.id,tag:e.tagName,type:e.getAttribute('type')||'',name:e.getAttribute('name')||'',handler:e.getAttribute('onclick')||''}));
  const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);
  const links=[...document.querySelectorAll('a[href]')].map(e=>e.href);
  const controls=[...document.querySelectorAll('input,select,textarea,button')].map(e=>({id:e.id,tag:e.tagName,type:e.getAttribute('type')||'',name:e.getAttribute('name')||'',handler:e.getAttribute('onclick')||''}));
  const isVisible=e=>!!(e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none');
  const skip=[...document.querySelectorAll('a[href^="#"]')].find(e=>/pular|skip to/i.test(e.textContent)||e.matches('.asf-standard-skip,.skip,.skip-link,.asf-skip-link'));
  const offenders=[...document.body.querySelectorAll('*')].filter(e=>{if(!isVisible(e)||e.closest('[aria-hidden="true"],iframe,.asf-standard-table,.table-scroll,.tabela-wrap,[style*="overflow-x"]'))return false;const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left< -1);}).slice(0,12).map(e=>({tag:e.tagName,id:e.id,class:e.className,parent:e.parentElement?.tagName+'#'+e.parentElement?.id+'.'+e.parentElement?.className,text:e.textContent.trim().slice(0,60),rect:{left:Math.round(e.getBoundingClientRect().left),right:Math.round(e.getBoundingClientRect().right)}}));
  function contrast(node){
   const parse=color=>{const m=color.match(/[\d.]+/g);return m?[+m[0],+m[1],+m[2],m.length>3?+m[3]:1]:[0,0,0,0];};
   const over=(a,b)=>a.slice(0,3).map((n,i)=>n*a[3]+b[i]*(1-a[3]));
   const lum=rgb=>rgb.map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],0);
   const ancestors=[];for(let e=node;e;e=e.parentElement)ancestors.unshift(e);
   let backgrounds=[[255,255,255]];
   for(const e of ancestors){const cs=getComputedStyle(e),solid=parse(cs.backgroundColor);backgrounds=backgrounds.map(b=>over(solid,b));const colors=cs.backgroundImage.match(/rgba?\([^)]*\)/g);if(colors?.length)backgrounds=backgrounds.flatMap(b=>colors.map(c=>over(parse(c),b)));if(backgrounds.length>16)backgrounds=[backgrounds[0],backgrounds.at(-1)];}
   const cs=getComputedStyle(node),fg=parse(cs.color);if(!fg[3])return null;
   const ratio=Math.min(...backgrounds.map(bg=>{const l1=lum(over(fg,bg)),l2=lum(bg);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);}));
   const size=parseFloat(cs.fontSize),bold=parseInt(cs.fontWeight,10)>=700;
   return {text:node.textContent.trim().slice(0,100),tag:node.tagName,color:cs.color,ratio:+ratio.toFixed(2),minimum:size>=24||(bold&&size>=18.66)?3:4.5};
  }
  const headerNodes=[...document.querySelectorAll('.asf-standard-hero h1,.asf-standard-hero > p,.asf-standard-hero .eyebrow,.asf-standard-hero .tag,.asf-standard-bar > a,.asf-standard-bar summary')].filter(isVisible);
  if(staticPage)document.querySelectorAll('.asf-standard-bar a').forEach(e=>{if(isVisible(e)&&!headerNodes.includes(e))headerNodes.push(e);});
  const homeFooterNodes=home?[...document.querySelectorAll('body > footer[role="contentinfo"] a[href]')].filter(isVisible):[];
  const homeStatsNodes=home?[...document.querySelectorAll('.asfv2-stats h2')].filter(isVisible):[];
  const executableScripts=[...document.scripts].filter(s=>!s.type||s.type==='module'||/^(?:text|application)\/(?:java|ecma)script(?:;|$)/i.test(s.type)).map(s=>({src:s.getAttribute('src'),type:s.type||'classic'}));
  const staticDetails=staticPage?{authorJavaScriptDisabled:true,executableScripts,inlineHandlers:[...document.querySelectorAll('*')].flatMap(e=>[...e.attributes].filter(a=>/^on\w+/i.test(a.name)).map(a=>({tag:e.tagName,event:a.name}))),javascriptLinks:[...document.querySelectorAll('[href]')].filter(e=>/^\s*javascript:/i.test(e.getAttribute('href'))).map(e=>e.getAttribute('href')),mainVisible:!!document.querySelector('main')&&isVisible(document.querySelector('main')),mainTextLength:document.querySelector('main')?.innerText.trim().length||0,headingVisible:!!document.querySelector('h1')&&isVisible(document.querySelector('h1')),barLinks:[...document.querySelectorAll('.asf-standard-bar a[href]')].map(e=>({href:e.getAttribute('href'),path:new URL(e.href).pathname}))}:null;
  return {home,renderMode:document.body.dataset.asfRender||'dynamic',staticDetails,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,offenders,theme:document.body.dataset.asfTheme,barCount:document.querySelectorAll('.asf-standard-bar').length,barsHaveRole:[...document.querySelectorAll('.asf-standard-bar')].every(e=>e.tagName==='DIV'&&e.getAttribute('role')==='navigation'),heroCount:document.querySelectorAll('.asf-standard-hero').length,contentCount:document.querySelectorAll('.asf-standard-content').length,mainCount:document.querySelectorAll('main').length,directFooters:document.querySelectorAll('body > footer').length,footerCount:document.querySelectorAll('.asf-standard-footer').length,skip:skip?{href:skip.getAttribute('href'),exists:!!document.getElementById(skip.getAttribute('href').slice(1))}:null,staticIds,staticLinks,staticControls,ids,links,controls,canonical:document.querySelector('link[rel="canonical"]')?.href||null,contrasts:headerNodes.map(contrast).filter(Boolean),homeFooterContrasts:homeFooterNodes.map(contrast).filter(Boolean),homeStatsContrasts:homeStatsNodes.map(contrast).filter(Boolean),swRequests:window.__asfQaServiceWorkers||[],legacyTopBars:document.querySelectorAll('body > .asf-sat-nav,body > .asf-back-pill').length};
 },{raw,home:entry.home,staticPage:entry.staticPage});
 if(variant==='after'&&entry.repo.name==='asf-volume'&&entry.path==='index.html'){
  const menu=page.locator('.asf-standard-menu');snapshot.menu={exists:await menu.count()===1};
  if(snapshot.menu.exists){await menu.locator('summary').click();const box=await menu.locator('nav').boundingBox();snapshot.menu.visible=await menu.locator('nav').isVisible();snapshot.menu.withinViewport=!!box&&box.x>=-1&&box.x+box.width<=width+1;snapshot.menu.rect=box;snapshot.menu.links=await menu.locator('nav a').count();await menu.locator('summary').press('Escape');snapshot.menu.escapeClosed=(await menu.getAttribute('open'))===null;}
 }
 if(variant==='after'&&entry.key==='asf-app:apps/index.html'){
  const cards=page.locator('main a.app[href="https://asf.surf/devolucao-equipamento/"]');
  const count=await cards.count();
  const contextual=page.locator('section[aria-labelledby="roteiro"] a[href="../devolucao-equipamento/"]');
  snapshot.catalogGearReturn={count,visible:count===1&&await cards.isVisible(),contextual:await contextual.count()};
 }
 if(variant==='after'&&entry.key==='asf-patrocinio:media-kit.html'&&width===1280){
  await page.emulateMedia({media:'print'});
  snapshot.print=await page.evaluate(()=>{
   const visible=selector=>{const e=document.querySelector(selector);return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';};
   return {barVisible:visible('.asf-standard-bar'),sheetVisible:visible('.folha'),contentVisible:visible('.asf-standard-content'),printControlsVisible:visible('.acoes'),contentLength:document.querySelector('.folha')?.innerText.trim().length||0};
  });
  await page.emulateMedia({media:'screen'});
 }
 return {page,context,snapshot,errors:[...new Set(errors)],blocked:[...new Set(blocked)],served:[...new Set(served)],forbidden:[...new Set(forbidden)]};
 }catch(error){await context.close();throw error;}
}

function compare(entry,width,before,after){
 const b=before.snapshot,a=after.snapshot,issues=[];
 const fail=(check,message)=>{if(!check)issues.push(message);};
 fail(a.theme===expectedVersion,'Missing current theme version');
 fail(after.served.some(name=>name==='asf-app:asf-standard.css'),'Shared CSS was not served from the reviewed hub');
 fail(a.barCount===(entry.home?0:1),'Expected '+(entry.home?0:1)+' standard top bar; found '+a.barCount);
 fail(a.barsHaveRole,'Top bar must be a DIV with navigation role');
 fail(a.renderMode!=='static'||entry.staticPage,'Static rendering is permitted only for the four named editorial pages');
 if(entry.staticPage){
  const s=a.staticDetails;
  fail(a.renderMode==='static'&&s.authorJavaScriptDisabled,'Editorial page must use its native static layout with author JavaScript disabled');
  fail(!s.executableScripts.length&&!s.inlineHandlers.length&&!s.javascriptLinks.length,'Static editorial page contains executable scripts or inline handlers: '+JSON.stringify(s));
  fail(a.mainCount===1&&a.contentCount>0&&a.footerCount===1,'Static editorial main/footer lack standard classes');
  fail(s.mainVisible&&s.mainTextLength>100&&s.headingVisible,'Native editorial content is not visible with JavaScript disabled');
  fail(s.barLinks.length===2&&new Set(s.barLinks.map(l=>l.path)).size===2&&s.barLinks.every(l=>/^\/(?!\/)/.test(l.href)&&['/','/guia-apps.html'].includes(l.path)),'Static bar must retain the two native relative ASF/guide links');
 }
 fail(a.legacyTopBars===0,'Legacy top navigation remains outside the standard bar');
 fail(a.scrollWidth<=a.width+1&&a.bodyWidth<=a.width+1,'Horizontal page overflow: '+JSON.stringify(a.offenders));
 fail(a.skip?.exists,'Skip link has no existing target');
 if(a.mainCount)fail(a.contentCount>0,'Main content is not styled');
 fail(a.directFooters<=1,'More than one direct page footer');
 if(entry.repo.name==='asf-volume'&&entry.path==='index.html')fail(a.menu?.exists&&a.menu.visible&&a.menu.withinViewport&&a.menu.links>0&&a.menu.escapeClosed,'Volume More apps menu must open inside the viewport and close with Escape: '+JSON.stringify(a.menu));
 if(entry.key==='asf-patrocinio:media-kit.html'&&width===1280)fail(a.print&&!a.print.barVisible&&a.print.sheetVisible&&a.print.contentVisible&&!a.print.printControlsVisible&&a.print.contentLength>100,'Media kit print view must hide navigation/actions and preserve the visible sheet/content: '+JSON.stringify(a.print));
 for(const id of b.staticIds.filter(id=>b.ids.includes(id)))fail(a.ids.includes(id),'Lost content ID: '+id);
 // The approved Surf Trip migration replaces one exact baseline URL; all others stay required.
 const oldSurfTripHref=entry.key==='asf-app:surf-trip/index.html'?'https://praia.digital/apps/':null;
 const newSurfTripHref='https://seguranca.asf.surf/';
 const baselineContentLinks=new Set(b.staticLinks.filter(href=>b.links.includes(href)));
 if(oldSurfTripHref){
  fail(baselineContentLinks.has(oldSurfTripHref),'Missing original Surf Trip shortcut in the frozen baseline');
  fail(!a.staticLinks.includes(oldSurfTripHref)&&!a.links.includes(oldSurfTripHref),'Outdated Praia Digital shortcut remains in Surf Trip');
  fail(a.staticLinks.includes(newSurfTripHref),'Missing ASF Safety shortcut in Surf Trip markup');
 }
 const configuredMigrations=contentLinkMigrations.get(entry.key);
 const migrations=configuredMigrations?(Array.isArray(configuredMigrations)?configuredMigrations:[configuredMigrations]):[];
 for(const migration of migrations){
  fail(baselineContentLinks.has(migration.from),'Missing original shortcut in the frozen baseline: '+migration.from);
  fail(!a.staticLinks.includes(migration.from)&&!a.links.includes(migration.from),'Outdated shortcut remains: '+migration.from);
  fail(a.staticLinks.includes(migration.to),'Missing replacement shortcut in page markup: '+migration.to);
 }
 for(const href of baselineContentLinks){
  const expectedHref=href===oldSurfTripHref?newSurfTripHref:(migrations.find(migration=>migration.from===href)?.to??href);
  fail(a.links.includes(expectedHref),'Lost content link: '+expectedHref);
 }
 if(entry.key==='asf-app:apps/index.html'){
  fail(a.catalogGearReturn?.count===1&&a.catalogGearReturn.visible,'Expected one visible gear return card in the ASF catalog');
  fail(a.catalogGearReturn?.contextual===1,'Missing the existing gear return link in the surf session guide');
 }
 const quizControlFrom="location.href='https://acarolmourad-commits.github.io/asf-app/'";
 const quizControlTo="location.href='https://asf.surf/'";
 const isQuizBack=control=>entry.key==='asf-app:quiz/index.html'&&control.tag==='BUTTON'&&control.handler===quizControlFrom;
 if(entry.key==='asf-app:quiz/index.html'){
  fail(b.staticControls.filter(isQuizBack).length===1,'Expected one original Quiz return button in the baseline');
  fail(!a.controls.some(isQuizBack),'Outdated Quiz return button destination remains');
 }
 for(const control of b.staticControls){
  if(!b.controls.some(c=>JSON.stringify(c)===JSON.stringify(control)))continue;
  const expectedControl=isQuizBack(control)?{...control,handler:quizControlTo}:control;
  fail(a.controls.some(c=>JSON.stringify(c)===JSON.stringify(expectedControl)),'Changed or lost control: '+JSON.stringify(expectedControl));
 }
 fail(a.canonical===b.canonical,'Canonical URL changed');
 const newErrors=after.errors.filter(error=>!before.errors.includes(error));
 fail(!newErrors.length,'New JavaScript errors: '+newErrors.join(' | '));
 const newMissing=after.blocked.filter(item=>item.startsWith('LOCAL_MISSING')&&!before.blocked.includes(item));
 fail(!newMissing.length,'New missing local assets: '+newMissing.join(' | '));
 const lowContrast=a.contrasts.filter(c=>c.ratio+.02<c.minimum);
 fail(!lowContrast.length,'Low contrast in standard header/navigation: '+JSON.stringify(lowContrast));
 if(entry.home){
  fail(a.homeFooterContrasts.length>0,'Home footer links were not measured');
  fail(a.homeStatsContrasts.length===1,'Home Rede em números heading was not measured');
  const homeLowContrast=[...a.homeFooterContrasts,...a.homeStatsContrasts].filter(c=>c.ratio+.02<c.minimum);
  fail(!homeLowContrast.length,'Low contrast in home footer/statistics heading: '+JSON.stringify(homeLowContrast));
 }
 if(!entry.repo.isHub){
  fail(after.forbidden.every(url=>before.forbidden.includes(url)),'New satellite request for hub-only mural/bottomnav/service-worker resources');
  fail(a.swRequests.every(url=>b.swRequests.includes(url)),'New service-worker registration in a satellite');
 }
 const previous={overflow:b.scrollWidth>b.width+1||b.bodyWidth>b.width+1,errors:before.errors,missingAssets:before.blocked.filter(x=>x.startsWith('LOCAL_MISSING')),lowContrast:[...b.contrasts,...b.homeFooterContrasts,...b.homeStatsContrasts].filter(c=>c.ratio+.02<c.minimum),externalServicesBlocked:before.blocked.filter(x=>!x.startsWith('LOCAL_MISSING')),environmentNote:'Baseline observations in isolation; external libraries and data services are disabled. These observations do not establish production defects.'};
 if(previous.overflow||previous.errors.length||previous.missingAssets.length||previous.lowContrast.length)report.preexisting.push({page:entry.key,width,...previous});
 const result={page:entry.key,width,status:issues.length?'failed':'passed',issues,baseline:entry.repo.baseline,source:entry.repo.sha,theme:a.theme,viewport:a.width,documentWidth:a.scrollWidth,bodyWidth:a.bodyWidth,barCount:a.barCount,headerContrast:a.contrasts,...(a.print?{print:a.print}:{}),...(entry.staticPage?{renderMode:a.renderMode,staticRendering:a.staticDetails}:{}),...(entry.home?{homeFooterContrast:a.homeFooterContrasts,homeStatsHeadingContrast:a.homeStatsContrasts}:{}),blockedExternalRequests:after.blocked.filter(x=>!x.startsWith('LOCAL_MISSING')).length};
 report.pages.push(result);if(issues.length)report.failures.push(result);
 console.log((issues.length?'FAIL':'PASS'),entry.key,width,issues.join('; '));
}

async function capture(page,entry,width){
 await page.evaluate(()=>{
  const label=document.createElement('div');label.textContent='TESTE ISOLADO • SEM DADOS REAIS • NÃO USAR COMO PREVISÃO';label.setAttribute('data-qa-watermark','');label.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:2147483647;padding:10px;background:#ffed00;color:#111;font:700 14px/1.4 system-ui;text-align:center';document.body.append(label);
 });
 const name=entry.repo.name+'-'+entry.path.replace(/[^a-z0-9]+/gi,'-')+'-'+width+'.png';
 await page.screenshot({path:path.join(output,name),fullPage:true});report.screenshots.push(name);
 await page.locator('[data-qa-watermark]').evaluate(node=>node.remove());
}

async function exercise(visitResult,repoName){
 const p=visitResult.page;
 if(repoName==='asf-volume'){
  await p.locator('#peso').fill('60');await p.locator('#nivel').selectOption('0.65');await p.locator('#tipo').selectOption('fun');await p.locator('button[onclick="calc()"]').click();assert.match(await p.locator('#res').innerText(),/39[.,]0 litros/);
 }else if(repoName==='asf-nutricao'){
  await p.locator('#p').fill('60');await p.locator('#h').fill('2');await p.locator('button[onclick="calc()"]').click();assert.match(await p.locator('#r').innerText(),/3[.,]1 litros/);
 }else if(repoName==='asf-respira'){
  await p.locator('#iniciar').click();assert(await p.locator('#iniciar').isDisabled());await p.locator('#pausar').click();assert.match(await p.locator('#estado').innerText(),/pausado/i);await p.locator('#pausar').click();assert.match(await p.locator('#estado').innerText(),/retomado/i);await p.locator('#encerrar').click();assert(await p.locator('#iniciar').isEnabled());assert.match(await p.locator('#estado').innerText(),/encerrado/i);
 }else if(repoName==='asf-mental'){
  await p.locator('#startTimer').click();assert(await p.locator('#startTimer').isDisabled());await p.locator('#pauseTimer').click();assert.equal(await p.locator('#startTimer').innerText(),'Retomar');await p.locator('#resetTimer').click();assert.equal(await p.locator('#timerDisplay').innerText(),'2:00');assert(await p.locator('#startTimer').isEnabled());
 }else if(repoName==='asf-praias'){
  const total=await p.locator('#grid .card').count();assert(total>0);await p.locator('.filtros button[data-f="iniciante"]').click();const filtered=await p.locator('#grid .card').count();assert(filtered>0&&filtered<total);assert((await p.locator('#grid .card span.badge').allTextContents()).every(t=>t==='iniciante'));await p.locator('.filtros button[data-f="todas"]').click();assert.equal(await p.locator('#grid .card').count(),total);
 }else if(repoName==='asf-atlas'){
  const total=await p.locator('#picos button').count();assert(total>0);await p.locator('.filtros button').filter({hasText:'Iniciante'}).click();assert((await p.locator('#picos button').count())<total);await p.locator('#picos button').first().click();assert(await p.locator('#det').isVisible());assert((await p.locator('#pnome').innerText()).trim().length>3);
 }else if(repoName==='asf-popup'){
  await p.locator('#btn').click();assert.equal(await p.locator('#serie').innerText(),'1');await p.locator('button[onclick="pop()"]').click();assert.equal(await p.locator('#cont').innerText(),'1');await p.locator('#btn').click();assert.equal(await p.locator('#serie').innerText(),'1');await p.clock.runFor(31_000);assert.equal(await p.locator('#timer').innerText(),'✅');assert.match(await p.locator('#hist').innerText(),/1 pop-ups/);await p.locator('#btn').click();assert.equal(await p.locator('#serie').innerText(),'2');
 }else if(repoName==='asf-yoga'){
  await p.locator('#go').click();assert(await p.locator('#go').isHidden());assert.match(await p.locator('#prog').innerText(),/Postura 1/);await p.clock.runFor(61_000);assert.match(await p.locator('#prog').innerText(),/Postura 2/);
 }else return false;
 return true;
}

async function main(){
 if(process.argv.includes('--prepare-sources')){await prepareSources();return;}
 assert(fs.existsSync(path.join(hub,'asf-standard.css')),'asf-standard.css is not ready');
 assert(fs.existsSync(path.join(hub,'asf-standard.js')),'asf-standard.js is not ready');
 fs.mkdirSync(output,{recursive:true});
 const {repos,cases}=inventories();assert(cases.length,'No reviewed pages were selected');
 const browser=await chromium.launch({headless:true,...(process.env.ASF_CHROMIUM_PATH?{executablePath:process.env.ASF_CHROMIUM_PATH}:{})});
 try{
  for(const entry of cases){
   const widths=entry.path==='index.html'&&(entry.home||representativeRepos.has(entry.repo.name))?[320,390,768,1280]:documentsAt320.has(entry.key)?[320,390,1280]:[390,1280];
   for(const width of widths){
    let before,after;
    try{
     const functional=width===390&&entry.path==='index.html';
     let baselineError=null,currentError=null,ran=false;
     before=await visit(browser,repos,entry,width,'baseline');
     if(functional){try{ran=await exercise(before,entry.repo.name);}catch(error){baselineError=error.message;ran=true;}}
     // Finish one isolated document before measuring the other. Besides keeping
     // storage separate, this avoids background-tab style/transition throttling.
     await before.context.close();before.context=null;
     after=await visit(browser,repos,entry,width,'after');compare(entry,width,before,after);
     if(captureCases.has(entry.key+':'+width))await capture(after.page,entry,width);
     if(functional){
      try{ran=(await exercise(after,entry.repo.name))||ran;}catch(error){currentError=error.message;ran=true;}
      if(ran){const preexisting=!!currentError&&currentError===baselineError;const result={repo:entry.repo.name,status:currentError?(preexisting?'preexisting-failure':'failed'):'passed',baselineError,currentError};report.functions.push(result);if(currentError&&!preexisting)report.failures.push(result);if(baselineError)report.preexisting.push({functional:result});console.log('FUNCTION',entry.repo.name,result.status);}
     }
    }catch(error){const result={page:entry.key,width,status:'failed',issues:[error.message]};report.pages.push(result);report.failures.push(result);console.error('FAIL',entry.key,width,error.message);}
    finally{if(before?.context)await before.context.close();if(after?.context)await after.context.close();fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));}
   }
  }
 }finally{await browser.close();}
 const summary={pages:new Set(report.pages.map(p=>p.page)).size,scenarios:report.pages.length,passed:report.pages.filter(p=>p.status==='passed').length,failed:report.failures.length,functions:report.functions,screenshots:report.screenshots,preexistingFindings:report.preexisting.length};
 fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
 assert.equal(report.failures.length,0,'Layout regression found; inspect test-results/standard-layout/report.json');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
