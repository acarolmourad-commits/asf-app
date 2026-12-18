const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');

test('beach guide language pages are self-canonical and expose native reciprocal links', () => {
 const pt = 'praias/melhores-praias-iniciantes-litoral-norte-sp.html';
 const en = 'praias/learn-to-surf-north-coast-sp.html';
 const sitemap = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
 for (const [sitePath,lang,other,otherLang] of [[pt,'pt-BR',en,'en'],[en,'en',pt,'pt-BR']]) {
  const doc = fs.readFileSync(path.join(root,sitePath),'utf8');
  assert.ok(doc.includes(`<html lang="${lang}">`));
  assert.ok(doc.includes(`<link rel="canonical" href="https://asf.surf/${sitePath}">`));
  assert.ok(doc.includes(`<link rel="alternate" hreflang="${otherLang}" href="https://asf.surf/${other}">`));
  assert.ok(doc.includes(`href="/${other}" hreflang="${otherLang}" lang="${otherLang}"`));
  assert.ok(sitemap.includes(`<loc>https://asf.surf/${sitePath}</loc>`));
  assert.ok(!/localStorage|sessionStorage/.test(doc));
 }
 const english = fs.readFileSync(path.join(root,en),'utf8');
 assert.equal((english.match(/<article class="guide-card">/g)||[]).length,6);
 assert.ok(english.includes('https://previsao.asf.surf/?lang=en'));
 assert.ok(english.includes('See questions for the school (in Portuguese)'));
});
