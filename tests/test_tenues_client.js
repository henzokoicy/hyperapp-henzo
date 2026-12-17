const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = path.join(ROOT, u === '/' ? 'tarifs.html' : u);
  fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.png') ? 'image/png' : 'text/html' }); r.end(d); } }); });

const STUB = `window.supabase = { createClient(){
  const D = {
    tarif_page: [{ user_id: 'u1', slug: 'henzo', title: 'Henzo Studio - Nos tarifs', marque: 'Henzo Studio', vente: null, phone: '2250700000000', moyens_paiement: null, apparence: null, notes: '' }],
    tarif_collections: [
      { id: 1, nom: 'Shooting couple', slug: 'couple', position: 1, options: [10], acompte: 50, public: true, actif: true, sous_titre: 'Collection couple' },
      { id: 2, nom: 'Portrait solo', slug: 'solo', position: 2, options: [], acompte: 50, public: true, actif: true }
    ],
    tarifs: [
      { id: 1, kind: 'formule', collection_id: 1, name: 'Pack Découverte', price: 18000, position: 1, public: true, active: true, details: { photos: '3', livraison: '3 jours' } },
      { id: 2, kind: 'formule', collection_id: 1, name: 'Pack Douceur', price: 20000, position: 2, public: true, active: true, details: { photos: '4' } },
      { id: 3, kind: 'formule', collection_id: 2, name: 'Pack Solo Découverte', price: 15000, position: 1, public: true, active: true, details: { photos: '3' } },
      { id: 10, kind: 'option', collection_id: null, name: 'Tenues traditionnelles', price: 10000, unit: 'fixe', position: 1, public: true, active: true, details: { galerie: [1,2,3,4].map(i => ({ u: 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2780%27 height=%2780%27%3E%3Crect width=%2780%27 height=%2780%27 fill=%27%23c33%27/%3E%3C/svg%3E#'+i })) } }
    ]
  };
  const b = t => { const o = { select(){ return o; }, eq(){ return o; }, not(){ return o; }, order(){ return o; }, maybeSingle(){ const l = D[t] || []; return Promise.resolve({ data: l[0] || null, error: null }); }, then(ok, ko){ return Promise.resolve({ data: D[t] || [], error: null }).then(ok, ko); } }; return o; };
  return { from: b, rpc: () => Promise.resolve({ data: {}, error: null }) };
} };`;


(async () => {
  await new Promise(r => srv.listen(8741, r));
  const br = await chromium.launch();
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; } else { ko++; console.log('ECHEC ' + n); } };
  const errs = [];
  const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB }));
  await pg.route('https://**', r => r.abort());
  await pg.addInitScript(() => { window.__wa = []; window.open = u => { window.__wa.push(decodeURIComponent(u)); }; });
  await pg.goto('http://localhost:8741/tarifs.html?s=henzo');
  await pg.waitForSelector('.f', { timeout: 8000 });
  t('4 miniatures visibles sous l\'option', await pg.locator('.tn .tn-i').count() === 4);
  t('Avant de prendre l\'option : photos grisées', await pg.$eval('.tn', e => e.classList.contains('off')) && await pg.$eval('.tn-i img', e => parseFloat(getComputedStyle(e).opacity) < 0.6));
  t('Message qui invite à toucher +', /touchez \+/.test(await pg.innerText('.tn-t')));
  await pg.click('.tn-i img >> nth=1'); await pg.waitForTimeout(150);
  t('Photo grisée : un tap l\'agrandit seulement', await pg.locator('#tnLb').isVisible() && await pg.locator('#tnLb .tb').count() === 0);
  t('Grand format : texte « touchez + pour choisir »', /Touchez \+/.test(await pg.innerText('#tnLb')));
  await pg.click('#tnLb .tx');
  await pg.click('.o .st button:last-child'); await pg.waitForTimeout(150);
  t('Option prise : « Choisissez votre tenue »', /Choisissez votre tenue/.test(await pg.innerText('.tn-t')));
  t('Option prise : photos en pleine couleur', await pg.$eval('.tn', e => e.classList.contains('on')) && await pg.$eval('.tn-i img', e => parseFloat(getComputedStyle(e).opacity) > 0.9));
  await pg.click('.tn-i img >> nth=2'); await pg.waitForTimeout(100);
  t('Un tap choisit la tenue (coche)', await pg.locator('.tn-i.sel').count() === 1 && await pg.locator('.tn-i.sel .tn-k').count() === 1);
  await pg.click('.tn-i img >> nth=0'); await pg.waitForTimeout(100);
  t('Quantité 1 : le nouveau choix remplace l\'ancien', await pg.locator('.tn-i.sel').count() === 1 && await pg.$eval('.tn-i.sel b', e => e.textContent) === '1');
  await pg.click('.o .st button:last-child'); await pg.waitForTimeout(100);
  await pg.click('.tn-i img >> nth=3'); await pg.waitForTimeout(100);
  t('Quantité 2 : deux tenues possibles', await pg.locator('.tn-i.sel').count() === 2 && /2 \/ 2/.test(await pg.innerText('.tn-t')));
  await pg.click('.tn-i .tn-z >> nth=1'); await pg.waitForTimeout(100);
  t('Loupe : grand format avec bouton « Choisir cette tenue »', await pg.locator('#tnLb .tb').count() === 1 && /Choisir cette tenue/.test(await pg.innerText('#tnLb .tb')));
  await pg.click('#tnLb .tb'); await pg.waitForTimeout(100);
  t('Choisir depuis le grand format ajoute la tenue (3e : remplace la plus ancienne)', await pg.locator('.tn-i.sel').count() === 2 && await pg.locator('.tn-i.sel b >> nth=0').textContent() !== '1');
  await pg.click('#tnLb .tx');
  const href = await pg.$eval('#barR', a => a.getAttribute('href'));
  t('Lien de réservation : le choix part dans l\'adresse (t=10:...)', /[?&]t=10:[\d-]+/.test(href));
  await pg.evaluate(() => reserver());
  const wa = await pg.evaluate(() => window.__wa.join('\n'));
  t('Message WhatsApp direct : « Tenue choisie (Tenues traditionnelles) : n°... »', /Tenue choisie \(Tenues traditionnelles\) : n°\d/.test(wa) && /: data:image\/svg|: https?:|: data:/.test(wa));
  await pg.click('.o .st button:first-child'); await pg.click('.o .st button:first-child'); await pg.waitForTimeout(150);
  t('Option retirée (quantité 0) : le choix est effacé et les photos se regrisent', await pg.locator('.tn-i.sel').count() === 0 && await pg.$eval('.tn', e => e.classList.contains('off')));

  // ----- Page de réservation (reserver.html) -----
  const pr = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  pr.on('pageerror', e => errs.push(String(e)));
  await pr.route('**/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB.replace("rpc: () => Promise.resolve({ data: {}, error: null })", "rpc: (n, a) => { (window.__rpc = window.__rpc || []).push([n, a]); return Promise.resolve({ data: { id: 1 }, error: null }); }") }));
  await pr.route('https://**', r => r.abort());
  await pr.goto('http://localhost:8741/reserver.html?s=henzo&c=couple&f=1&o=10.2&t=10:1-3');
  await pr.waitForSelector('.f', { timeout: 8000 });
  t('Réservation : tenues choisies reprises depuis le lien (2 cochées)', await pr.locator('.tn-i.sel').count() === 2);
  t('Réservation : photos en couleur car l\'option est prise', await pr.$eval('.tn', e => e.classList.contains('on')));
  await pr.click('.tn-i img >> nth=0'); await pr.waitForTimeout(100);
  t('Réservation : choisir une autre tenue (quantité 2)', await pr.locator('.tn-i.sel').count() === 2);
  await pr.fill('#prenom', 'Awa'); await pr.fill('#tel', '0700000000');
  await pr.click('#go'); await pr.waitForTimeout(300);
  t('Réservation : sans choix de publication, la demande ne part pas et un message le dit', /publier/i.test(await pr.locator('#err').innerText()) && (await pr.evaluate(() => (window.__rpc || []).filter(x => /creer_reservation/.test(x[0])).length)) === 0);
  t('Réservation : 3 cases de publication proposées', await pr.locator('[data-g=pub] button').count() === 3);
  await pr.click('[data-g=pub] button >> nth=1'); await pr.waitForTimeout(100);
  t('Réservation : une seule case cochée (sans visages)', await pr.locator('[data-g=pub] button.on').count() === 1 && /sans montrer/.test(await pr.locator('[data-g=pub] button.on').innerText()));
  await pr.click('[data-g=pub] button >> nth=2'); await pr.waitForTimeout(100);
  t('Réservation : changer de case décoche la précédente', await pr.locator('[data-g=pub] button.on').count() === 1 && /Ne rien publier/.test(await pr.locator('[data-g=pub] button.on').innerText()));
  await pr.click('[data-g=pub] button >> nth=1'); await pr.waitForTimeout(100);
  await pr.click('#go'); await pr.waitForTimeout(400);
  const pubArgs = await pr.evaluate(() => (window.__rpc || []).filter(x => /creer_reservation/.test(x[0])).map(x => [x[0], x[1].p_pub]));
  t('Réservation : envoyée avec le choix (creer_reservation4, sans_visages)', pubArgs.length >= 1 && pubArgs[0][0] === 'creer_reservation4' && pubArgs[0][1] === 'sans_visages');
  const rpc = await pr.evaluate(() => (window.__rpc || []).filter(x => /creer_reservation/.test(x[0])).map(x => x[1].p_message));
  t('Réservation : la demande contient les tenues choisies avec la photo', rpc.length >= 1 && (rpc[0].match(/Tenue choisie \(Tenues traditionnelles\) : n°\d \[img:/g) || []).length === 2);
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  await pg.screenshot({ path: '/tmp/claude-0/tenues.png' });
  await br.close(); srv.close();
  console.log('\n' + ok + ' OK, ' + ko + ' ECHEC'); process.exit(ko ? 1 : 0);
})();
