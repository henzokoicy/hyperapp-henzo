// Lien à distance (contrat.html) : le client coche lui-même son choix de publication, puis signe.
// Vraie page contrat.html + vrai contrat-commun.js ; fausse base qui reproduit les fonctions SQL contrat_lire / contrat_choisir_pub / contrat_signer.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
global.window = global; eval(fs.readFileSync(ROOT + '/contrat-commun.js', 'utf8'));
const opt = (base, aj) => ({ ajust: aj, prix: base + aj });
const d = { modele: 'seance', client: 'Awa Koné', prix: 100000, prix_base: 100000, pub_ajust: 0, acompte_pct: 50, date: '2026-12-20', lieu: 'Studio' };
const OPTS = {}; [['tout', -10000], ['sans_visages', 0], ['aucune', 15000]].forEach(([k, a]) => { const d2 = Object.assign({}, d, { pub_niveau: k, pub_ajust: a, prix: 100000 + a }); OPTS[k] = Object.assign(opt(100000, a), { prix_article: ctArticles('seance', d2).find(x => x.t === 'Prix et paiement').x }); });
d.pub_options = OPTS;
const CONTRAT = { titre: 'Contrat test', donnees: d, articles: ctArticles('seance', d), statut: 'envoye', marque: 'Henzo Studio' };
const TOKEN = '11111111-1111-1111-1111-111111111111';
const STUB = `window.supabase = { createClient(){ return { rpc: async (n, a) => window.__rpc(n, a) }; } };`;
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
    if(u === '/contrat.html'){ r.setHeader('content-type', 'text/html'); r.end(fs.readFileSync(ROOT + '/contrat.html', 'utf8').replace(/<script src="https:\/\/cdn[^>]*><\/script>/, '<script>' + STUB + '</script>')); }
    else if(/\.(js|css)$/.test(u) && fs.existsSync(ROOT + u)){ r.setHeader('content-type', u.endsWith('.css') ? 'text/css' : 'text/javascript'); r.end(fs.readFileSync(ROOT + u)); } else { r.statusCode = 404; r.end(''); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.exposeFunction('__srv', async (n, a) => {
    const C = global.__C;
    if(n === 'contrat_lire') return { data: JSON.parse(JSON.stringify(C)) };
    if(n === 'contrat_choisir_pub'){ const o = C.donnees.pub_options[a.p_niveau]; if(!o || C.statut !== 'envoye') return { data: { ok: false } }; const L = { tout: 'A', sans_visages: 'B', aucune: 'C' }[a.p_niveau];
      C.articles = C.articles.map(x => x.k === 'pub' ? Object.assign({}, x, { x: x.x.replace(/^\[[ xX]\] ([ABC])\./gm, '[ ] $1.').replace(new RegExp('^\\[ \\] ' + L + '\\.', 'm'), '[x] ' + L + '.') }) : x.t === 'Prix et paiement' && o.prix_article ? Object.assign({}, x, { x: o.prix_article }) : x);
      Object.assign(C.donnees, { pub_niveau: a.p_niveau, pub_ajust: o.ajust, prix: o.prix, pub_par: 'client' }); global.__calls.push(n + ':' + a.p_niveau); return { data: { ok: true } }; }
    if(n === 'contrat_signer'){ if(!C.donnees.pub_niveau) return { data: { ok: false, erreur: 'pub' } }; C.statut = 'signe'; C.signature_client = { nom: a.p_nom, image: a.p_image, date: new Date().toISOString() }; global.__calls.push('signer'); return { data: { ok: true } }; }
  });
  global.__C = JSON.parse(JSON.stringify(CONTRAT)); global.__calls = [];
  await p.addInitScript(() => { window.__rpc = (n, a) => window.__srv(n, a); });
  await p.goto('http://localhost:' + srv.address().port + '/contrat.html?t=' + TOKEN); await p.waitForTimeout(500);
  t('bloc « Votre autorisation de publication » avec 3 cases', await p.locator('#pubc input[type=checkbox]').count() === 3);
  const txt = await p.locator('#pubc').innerText();
  t('prix de chaque niveau affiché (remise / inchangé / supplément)', /Remise de 10 000 F CFA : prix 90 000 F CFA/.test(txt) && /Prix inchangé : 100 000 F CFA/.test(txt) && /Supplément de 15 000 F CFA : prix 115 000 F CFA/.test(txt));
  t('aucune case cochée au départ', await p.locator('#pubc input:checked').count() === 0);
  // signer sans choix
  await p.fill('#nom', 'Awa Koné'); await p.evaluate(() => { vide = false; document.getElementById('lu').checked = true; cv.getContext('2d').fillRect(10, 10, 80, 40); });
  await p.click('#go'); await p.waitForTimeout(200);
  t('signer sans choix : refusé avec message', /Cochez votre autorisation/.test(await p.locator('#err').innerText()) && !global.__calls.includes('signer'));
  // cocher B puis changer pour C : une seule case
  await p.fill('#nom', 'Awa K.'); await p.locator('#pubc input[data-n="sans_visages"]').check(); await p.waitForTimeout(300);
  t('case B cochée, enregistrée', global.__C.donnees.pub_niveau === 'sans_visages' && await p.locator('#pubc input:checked').count() === 1);
  t('le nom tapé est gardé après le choix', await p.inputValue('#nom') === 'Awa K.');
  await p.locator('#pubc input[data-n="aucune"]').check(); await p.waitForTimeout(300);
  t('changement d\'avis : seule C reste cochée', await p.locator('#pubc input:checked').count() === 1 && await p.locator('#pubc input[data-n="aucune"]').isChecked());
  const doc = await p.locator('.ct-doc').innerText();
  t('le contrat affiché montre ☒ C, le prix et le niveau', /☒ C\./.test(doc) && /☐ A\./.test(doc) && /Prix total : 115 000 F CFA/.test(doc) && /Publication : Aucune publication/.test(doc));
  t('serveur : niveau, prix, auteur du choix', global.__C.donnees.pub_par === 'client' && global.__C.donnees.prix === 115000);
  await p.evaluate(() => { vide = false; }); await p.fill('#nom', 'Awa Koné');
  await p.evaluate(() => { cv.getContext('2d').fillRect(10, 10, 80, 40); vide = false; document.getElementById('lu').checked = true; });
  await p.click('#go'); await p.waitForTimeout(500);
  t('signature réussie après le choix', global.__calls.includes('signer') && /Contrat signé/.test(await p.locator('.fini').innerText()));
  // ancien lien sans options et sans choix : message, pas de signature
  global.__C = JSON.parse(JSON.stringify(CONTRAT)); delete global.__C.donnees.pub_options; await p.reload(); await p.waitForTimeout(500);
  t('ancien lien sans options : message, pas de bloc de signature', /Un choix manque/.test(await p.locator('#app').innerText()) && await p.locator('#sg').count() === 0 && await p.locator('#pubc').count() === 0);
  // collaboration : pas de choix
  global.__C = JSON.parse(JSON.stringify(CONTRAT)); global.__C.donnees = { modele: 'collab', client: 'X' }; global.__C.articles = ctArticles('collab', {}); await p.reload(); await p.waitForTimeout(500);
  t('collaboration : pas de choix de publication, signature possible', await p.locator('#pubc').count() === 0 && await p.locator('#sg').count() === 1);
  t('aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs.slice(0, 4));
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await b.close(); srv.close();
})();
