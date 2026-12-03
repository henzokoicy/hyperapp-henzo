// Test : « Déplacer vers… » un emplacement (liste en arbre) dans l'éditeur de kit (preparation.js)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = `<!doctype html><meta charset=utf-8><body><div id="zone"></div>
<script>
const AG_GROUPS = { studio: { tabs: [] } }, AG_TAB_LABELS = {}, AG_TITLES = {}; function showTab(){} window.showTab = showTab;
function agEsc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function agIcon(n, s){ return '<i class="ic-' + n + '"></i>'; }
function agSheet(id, html){ agCloseSheet(id); var d = document.createElement('div'); d.id = id; d.innerHTML = html; document.body.appendChild(d); return d; }
function agCloseSheet(id){ var e = document.getElementById(id); if(e) e.remove(); }
window.__toasts = []; function agToast(m){ window.__toasts.push(m); }
<\/script>
<script src="/preparation.js"></script>`;
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } }); });
(async () => {
  await new Promise(r => srv.listen(8735, r));
  const br = await chromium.launch(); const pg = await br.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8735/h.html'); await pg.waitForTimeout(400);
  if(errs.length) console.log(errs); t('preparation.js se charge sans erreur', errs.length === 0 && await pg.evaluate(() => typeof window.prKitLieu === 'function'));
  // Un kit avec un objet et un élément dedans ; trois emplacements imbriqués : Carton solide > Sac à dos > Pochette ; plus Valise (seule)
  await pg.evaluate(() => {
    PR.kits = [];
    PR.kf = { id: null, items: [{ nom: 'Mini PC', qte: 1, sous: [{ nom: 'Chargeur', qte: 1 }] }] };
    PR.lieuxDans = { 'Pochette': 'Sac à dos', 'Sac à dos': 'Carton solide' }; PR.lieuxPhotos = { 'Valise': '' };
    prKitLieu(0, 0);
  });
  const txt = await pg.innerText('#prKLieuS');
  t('Titre : « Déplacer "Chargeur" vers… »', /Déplacer « Chargeur » vers…/.test(txt));
  t('Le mot « emplacement » est utilisé', /emplacement/i.test(txt) && !/grand sac/i.test(txt));
  const rows = await pg.$$eval('#prKLieuS .lx-r', els => els.map(e => ({ n: e.querySelector('b').textContent, m: parseInt(e.style.marginLeft || '0', 10) })));
  const ordre = rows.map(r => r.n);
  t('Arbre : ordre Carton solide, Sac à dos, Pochette de suite', ordre.indexOf('Carton solide') + 1 === ordre.indexOf('Sac à dos') && ordre.indexOf('Sac à dos') + 1 === ordre.indexOf('Pochette'));
  const mg = n => rows.find(r => r.n === n).m;
  t('Décalage : 0 px, 14 px, 28 px selon le niveau', mg('Carton solide') === 0 && mg('Sac à dos') === 14 && mg('Pochette') === 28);
  t('Un emplacement seul (Valise) est au niveau 0', mg('Valise') === 0);
  t('Chaque emplacement n\'apparaît qu\'une fois', new Set(ordre).size === ordre.length);
  // Choisir « Pochette » pour l'élément
  await pg.evaluate(() => prKitLieuGo('Pochette'));
  t('Déplacement : le chargeur est rangé dans « Pochette »', await pg.evaluate(() => PR.kf.items[0].sous[0].lieu) === 'Pochette');
  t('Le chemin complet est connu : Pochette › Sac à dos › Carton solide', await pg.evaluate(() => { const o = []; let c = PR.kf.items[0].sous[0].lieu; while(c && o.length < 9){ o.push(c); c = PR.lieuxDans[c]; } return o.join(' › '); }) === 'Pochette › Sac à dos › Carton solide');
  // Protection : un emplacement ne peut pas être mis dans ce qu'il contient
  const r = await pg.evaluate(() => { PR.ld = 'Carton solide'; prLieuDansGo('Pochette'); return PR.lieuxDans['Carton solide'] || ''; });
  t('Protection : « Carton solide » ne peut pas aller dans « Pochette » (qu\'il contient)', r === '');
  const r2 = await pg.evaluate(() => { PR.ld = 'Valise'; prLieuDansGo('Carton solide'); return PR.lieuxDans['Valise']; });
  t('Une Valise peut être rangée dans « Carton solide »', r2 === 'Carton solide');
  // Boucle dans les données : l'arbre ne plante pas et n'affiche pas de doublon
  await pg.evaluate(() => { PR.lieuxDans = { 'A': 'B', 'B': 'A' }; prKitLieu(0, -1); });
  const ordre2 = await pg.$$eval('#prKLieuS .lx-r b', els => els.map(e => e.textContent));
  t('Données en boucle (A dans B, B dans A) : pas de plantage, pas de doublon', new Set(ordre2).size === ordre2.length && ordre2.includes('A') && ordre2.includes('B'));
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
