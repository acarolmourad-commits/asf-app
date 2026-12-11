// ASF Network Interlinks — navegação contextual e catálogo conectado
// Catálogo canônico mantido no hub ASF; links relacionados são estáveis e agrupados por tema.
(function(){
"use strict";
var HUB="https://asf.surf/";
var APPS=[{"u": "https://previsao.asf.surf/", "n": "🌊 ASF Previsão"}, {"u": "https://praias.asf.surf/", "n": "🏖️ ASF Praias"}, {"u": "https://mapa.asf.surf/", "n": "🗺️ ASF Mapa"}, {"u": "https://atlas.asf.surf/", "n": "🧭 ASF Atlas"}, {"u": "https://alerta.asf.surf/", "n": "🚨 ASF Alerta"}, {"u": "https://ponto.asf.surf/", "n": "📍 ASF Ponto"}, {"u": "https://leitura.asf.surf/", "n": "👁️ ASF Leitura de Mar"}, {"u": "https://goldenhour.asf.surf/", "n": "🌅 ASF Golden Hour"}, {"u": "https://treino.asf.surf/", "n": "🏋️ ASF Treino"}, {"u": "https://manobras.asf.surf/", "n": "⚡ ASF Manobras"}, {"u": "https://popup.asf.surf/", "n": "⏱️ ASF Pop-up"}, {"u": "https://apnea.asf.surf/", "n": "🫁 ASF Apneia"}, {"u": "https://respira.asf.surf/", "n": "🌬️ ASF Respira"}, {"u": "https://yoga.asf.surf/", "n": "🧘 ASF Yoga"}, {"u": "https://volume.asf.surf/", "n": "🏄 ASF Volume"}, {"u": "https://comunidade.asf.surf/", "n": "💬 ASF Comunidade"}, {"u": "https://parceiras.asf.surf/", "n": "🤝 ASF Parceiras"}, {"u": "https://mentorias.asf.surf/", "n": "🎓 ASF Mentorias"}, {"u": "https://carona.asf.surf/", "n": "🛖 ASF Carona"}, {"u": "https://galeria.asf.surf/", "n": "📸 ASF Galeria"}, {"u": "https://mercado.asf.surf/", "n": "🛒 ASF Mercado"}, {"u": "https://eco.asf.surf/", "n": "🌱 ASF Eco"}, {"u": "https://viagens.asf.surf/", "n": "✈️ ASF Viagens"}, {"u": "https://patrocinio.asf.surf/", "n": "💛 ASF Patrocínio"}, {"u": "https://glossario.asf.surf/", "n": "📖 ASF Glossário"}, {"u": "https://historia.asf.surf/", "n": "📜 ASF História"}, {"u": "https://kids.asf.surf/", "n": "🧒 ASF Kids"}, {"u": "https://checklist.asf.surf/", "n": "✅ ASF Checklist"}, {"u": "https://quiz.asf.surf/", "n": "🧠 ASF Quiz"}, {"u": "https://ranking.asf.surf/", "n": "🏆 ASF Ranking"}, {"u": "https://desafio.asf.surf/", "n": "🗓️ ASF Desafio 30"}, {"u": "https://memoria.asf.surf/", "n": "🏏 ASF Memória"}, {"u": "https://diario.asf.surf/", "n": "📓 ASF Diário"}, {"u": "https://mala.asf.surf/", "n": "🎒 ASF Mala"}, {"u": "https://seguranca.asf.surf/", "n": "🛟 ASF Segurança"}, {"u": "https://sos.asf.surf/", "n": "🆘 ASF SOS"}, {"u": "https://sono.asf.surf/", "n": "😴 ASF Sono"}, {"u": "https://bemestar.asf.surf/", "n": "💖 ASF Bem-Estar"}, {"u": "https://mental.asf.surf/", "n": "🧠 ASF Mental"}, {"u": "https://nutricao.asf.surf/", "n": "🥗 ASF Nutrição"}, {"u": "https://equipamento.asf.surf/", "n": "🏄‍♀️ ASF Equipamento"}, {"u": "https://desafios.asf.surf/", "n": "🎯 ASF Desafios"}, {"u": "https://filmes.asf.surf/", "n": "🎬 ASF Filmes"}, {"u": "https://podcast.asf.surf/", "n": "🎧 ASF Podcast"}, {"u": "https://inspiracao.asf.surf/", "n": "✨ ASF Inspiração"}, {"u": "https://sonhos.asf.surf/", "n": "🌠 ASF Sonhos"}, {"u": "https://achados.asf.surf/", "n": "🔍 ASF Achados"}, {"u": "https://matematica.asf.surf/", "n": "🔢 ASF Matemática"}, {"u": "https://tempo.asf.surf/", "n": "⛅ ASF Tempo"}, {"u": "https://asf.surf/emitir.html", "n": "💳 ASF Clube → Carteirinha"}];
var APP_GROUPS={"asf-previsao":"mar","asf-praias":"mar","asf-mapa":"mar","asf-atlas":"mar","asf-alerta":"mar","asf-ponto":"mar","asf-leitura":"mar","asf-goldenhour":"mar","asf-treino":"performance","asf-manobras":"performance","asf-popup":"performance","asf-apnea":"mar","asf-respira":"bem-estar","asf-yoga":"bem-estar","asf-volume":"performance","asf-comunidade":"comunidade","asf-parceiras":"comunidade","asf-mentorias":"comunidade","asf-carona":"comunidade","asf-galeria":"comunidade","asf-mercado":"comunidade","asf-eco":"mar","asf-viagens":"viagens","asf-patrocinio":"comunidade","asf-glossario":"aprendizado","asf-historia":"aprendizado","asf-kids":"aprendizado","asf-checklist":"performance","asf-quiz":"aprendizado","asf-ranking":"aprendizado","asf-desafio":"performance","asf-memoria":"aprendizado","asf-diario":"aprendizado","asf-mala":"viagens","asf-seguranca":"mar","asf-sos":"mar","asf-sono":"bem-estar","asf-bemestar":"bem-estar","asf-mental":"bem-estar","asf-nutricao":"bem-estar","asf-equipamento":"performance","asf-desafios":"performance","asf-filmes":"aprendizado","asf-podcast":"aprendizado","asf-inspiracao":"aprendizado","asf-sonhos":"aprendizado","asf-achados":"comunidade","asf-matematica":"aprendizado","asf-tempo":"mar","asf-clube":"comunidade"};
function appKey(a){
  try{
    var u=new URL(a.u);
    if(u.hostname==="asf.surf"&&u.pathname==="/emitir.html")return "asf-clube";
    var p=u.pathname.split("/").filter(Boolean);
    if(p.length&&p[0].indexOf("asf-")===0)return p[0];
    if(u.hostname.endsWith(".asf.surf"))return "asf-"+u.hostname.split(".")[0];
  }catch(e){}
  return "";
}
function here(){
  var host=location.hostname||"";
  var path=location.pathname||"/";
  if(host==="asf.surf"||host==="www.asf.surf")return path==="/emitir.html"?"asf-clube":"asf-app";
  if(host.endsWith(".asf.surf"))return "asf-"+host.split(".")[0];
  var p=path.split("/").filter(Boolean);
  if(p.length&&p[0].indexOf("asf-")===0)return p[0];
  return "asf-app";
}
function relatedApps(current){
  var currentGroup=APP_GROUPS[current]||"";
  var same=APPS.filter(function(a){var key=appKey(a);return key!==current&&currentGroup&&APP_GROUPS[key]===currentGroup;});
  var other=APPS.filter(function(a){var key=appKey(a);return key!==current&&(!currentGroup||APP_GROUPS[key]!==currentGroup);});
  return same.concat(other).slice(0,6);
}
function dedupeNavs(){
  // The standard layout owns its menus; keep their controls and event listeners.
  if(document.body.classList.contains("asf-standard"))return;
  var navs=document.querySelectorAll("nav");
  navs.forEach(function(n){
    if(n.id==="asf-network-bar"||n.getAttribute("aria-label")==="breadcrumb")return;
    var links=n.querySelectorAll('a[href*="acarolmourad-commits.github.io"]');
    if(links.length>=2)n.remove();
  });
}
function normalizeLegacySatelliteMenu(){
  var canonical={"asf-app":HUB,"asf-eventos":HUB+"calendario/"};
  APPS.forEach(function(app){var key=appKey(app);if(key)canonical[key]=app.u;});
  document.querySelectorAll(".asf-sat-nav a[href]").forEach(function(link){
    var href=link.getAttribute("href")||"";
    var match=/^https:\/\/acarolmourad-commits\.github\.io\/(asf-[a-z]+)\/$/.exec(href);
    if(match&&Object.prototype.hasOwnProperty.call(canonical,match[1]))link.setAttribute("href",canonical[match[1]]);
  });
}
function mount(){
  if(document.getElementById("asf-network-bar"))return;
  dedupeNavs();
  normalizeLegacySatelliteMenu();
  var me=here();
  var picks=relatedApps(me);
  var bar=document.createElement("nav");
  bar.id="asf-network-bar";
  bar.setAttribute("aria-label","Continue sua jornada na Rede de aplicativos ASF");
  bar.style.cssText="margin-top:32px;padding:22px 14px;background:#0E2439;color:#fff;text-align:center;font-family:system-ui,sans-serif;border-radius:16px 16px 0 0";
  var h='<div style="font-weight:800;font-size:16px;margin-bottom:5px">🌐 Continue sua jornada na Rede ASF</div>';
  h+='<p style="margin:0 auto 14px;max-width:680px;color:#EAF5FA;font-size:12.5px;line-height:1.5">Atalhos relacionados ao que você está explorando — ferramentas gratuitas, conectadas e feitas para surfistas.</p>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">';
  h+='<a href="'+HUB+'" style="background:#00A8CC;color:#fff;padding:8px 12px;border-radius:999px;font-size:12px;text-decoration:none;font-weight:800">🏄 App principal ASF</a>';
  h+='<a href="'+HUB+'guia-apps.html" style="background:#F4D03F;color:#0E2439;padding:8px 12px;border-radius:999px;font-size:12px;text-decoration:none;font-weight:800">🗺️ Ver todos os apps</a>';
  h+='<a href="'+HUB+'parcerias/" style="background:#ffffff22;color:#fff;padding:8px 12px;border-radius:999px;font-size:12px;text-decoration:none;font-weight:700">🤝 Parceiros e benefícios</a>';
  picks.forEach(function(a){h+='<a href="'+a.u+'" style="background:#ffffff14;color:#fff;padding:8px 12px;border-radius:999px;font-size:12px;text-decoration:none">'+a.n+'</a>';});
  h+='</div>';
  bar.innerHTML=h;
  var footer=document.querySelector("footer");
  if(footer&&footer.parentNode)footer.parentNode.insertBefore(bar,footer);
  else document.body.appendChild(bar);
  if(!document.getElementById("asf-network-style")){
    var style=document.createElement("style");
    style.id="asf-network-style";
    style.textContent="#asf-network-bar a:focus-visible{outline:3px solid #F4D03F;outline-offset:3px}#asf-network-bar a:hover{background:#00A8CC!important;color:#fff!important}";
    document.head.appendChild(style);
  }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount);else mount();
})();
