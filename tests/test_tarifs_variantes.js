// Page publique des tarifs : variantes d'un pack (Au studio / Hors studio), interrupteur par collection
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = path.join(ROOT, u === '/' ? 'tarifs.html' : u);
  fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.png') ? 'image/png' : 'text/html' }); r.end(d); } }); });
// On reprend le faux serveur de test_tarifs_etapes.js, avec nos packs
let STUB = fs.readFileSync(path.join(__dirname, 'test_tarifs_etapes.js'), 'utf8').split('const STUB = `')[1].split('`;')[0];
const v = (g, nom) => ({ variante: { g, nom } });
const cols = [
  { id: 1, nom: 'Shooting solo', slug: 'solo', position: 1, options: [], acompte: 50, public: true, actif: true },
  { id: 2, nom: 'Portrait', slug: 'portrait', position: 2, options: [], acompte: 50, public: true, actif: true }
];
const packs = [
  { id: 1, kind: 'formule', collection_id: 1, name: 'Pack Éclat', price: 15000, position: 1, public: true, active: true, details: Object.assign({ photos: '3' }, v(1, 'Au studio')) },
  { id: 2, kind: 'formule', collection_id: 1, name: 'Pack Éclat - Hors studio', price: 20000, position: 2, public: true, active: true, details: Object.assign({ photos: '3' }, v(1, 'Hors studio')) },
  { id: 3, kind: 'formule', collection_id: 1, name: 'Pack Duo', price: 25000, position: 3, public: true, active: true, details: Object.assign({ photos: '6' }, v(3, 'Au studio')) },
  { id: 4, kind: 'formule', collection_id: 1, name: 'Pack Duo - Hors studio', price: 32000, position: 4, public: true, active: true, details: Object.assign({ photos: '6' }, v(3, 'Hors studio')) },
  { id: 5, kind: 'formule', collection_id: 1, name: 'Pack Simple', price: 10000, position: 5, public: true, active: true, details: { photos: '1' } },
  { id: 6, kind: 'formule', collection_id: 2, name: 'Pack Portrait', price: 12000, position: 1, public: true, active: true, details: Object.assign({ photos: '2' }, v(6, 'Au studio')) }
];
STUB = STUB.replace(/tarif_collections: \[[\s\S]*?\n    \],\n    tarifs: \[[\s\S]*?\n    \]\n  \};/, 'tarif_collections: ' + JSON.stringify(cols) + ',\n    tarifs: ' + JSON.stringify(packs) + '\n  };');

(async () => {
  await new Promise(r => srv.listen(8749, r));
  const br = await chromium.launch();
  let ok = 0, ko = 0; const t = (n, c) => { if(c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  const errs = [];
  const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB }));
  await pg.route('https://**', r => r.abort());
  await pg.goto('http://localhost:8749/tarifs.html?s=henzo');
  await pg.waitForSelector('.f', { timeout: 8000 });
  const cartes = () => pg.$$eval('#app [data-g="packs"] .f', L => L.map(e => e.innerText.replace(/\s+/g, ' ').trim()));

  // 1) depart : une carte par pack, premiere variante montree
  let c = await cartes();
  t('depart : 3 cartes (Eclat, Duo, Simple), pas 5', c.length === 3);
  t('depart : Eclat a 15 000 F (Au studio)', /Pack Éclat/.test(c[0]) && /15\s?000/.test(c[0]));
  t('depart : le titre n\'a pas le suffixe de variante', !/Hors studio/.test(c[0]));
  t('depart : Duo a 25 000 F', /Pack Duo/.test(c[1]) && /25\s?000/.test(c[1]));
  t('depart : Pack Simple (sans variante) inchange', /Pack Simple/.test(c[2]) && /10\s?000/.test(c[2]));
  // 2) interrupteur de collection
  const sw = await pg.$$eval('#app .vc .vr button', L => L.map(b => b.innerText.replace(/\s+/g, ' ').trim()));
  t('interrupteur : Au studio et Hors studio', sw.join('|') === 'Au studio|Hors studio');
  t('interrupteur : Au studio coche au depart', await pg.$eval('#app .vc .vr button:first-child', b => b.classList.contains('on')));
  t('pastilles sur Eclat et Duo seulement', (await pg.$$('#app [data-g="packs"] .vr')).length === 2);
  const pas = await pg.$eval('#app [data-g="packs"] .vr', e => e.innerText.replace(/\s+/g, ' '));
  t('pastilles : nom et prix de chaque variante', /Au studio\s*15\s?000/.test(pas) && /Hors studio\s*20\s?000/.test(pas));
  t('boutons >= 44 px', await pg.$$eval('#app .vr button', L => L.every(b => b.getBoundingClientRect().height >= 44)));
  // 3) Hors studio pour toute la collection
  await pg.click('#app .vc .vr button:nth-child(2)'); await pg.waitForTimeout(250);
  c = await cartes();
  t('Hors studio : Eclat 20 000 F, Duo 32 000 F', /20\s?000/.test(c[0]) && /32\s?000/.test(c[1]));
  t('Hors studio : Pack Simple reste a 10 000 F', /10\s?000/.test(c[2]));
  t('Hors studio : toujours 3 cartes', c.length === 3);
  t('Hors studio : interrupteur marque', await pg.$eval('#app .vc .vr button:nth-child(2)', b => b.classList.contains('on')));
  // 4) choisir un pack : le total et le lien suivent la variante
  await pg.click('#app [data-g="packs"] .f >> nth=0'); await pg.waitForTimeout(250);
  t('pack choisi : total 20 000 F', /20\s?000/.test(await pg.innerText('.bar')));
  let href = await pg.$eval('#barR', a => a.getAttribute('href'));
  t('lien de reservation : variante Hors studio (f=2)', /[?&]f=2(&|$)/.test(href));
  // 5) changer l'interrupteur garde le pack choisi, sur l'autre variante
  await pg.click('#app .vc .vr button:nth-child(1)'); await pg.waitForTimeout(250);
  href = await pg.$eval('#barR', a => a.getAttribute('href'));
  t('retour Au studio : le pack choisi passe a la variante Au studio (f=1)', /[?&]f=1(&|$)/.test(href) && /15\s?000/.test(await pg.innerText('.bar')));
  t('retour Au studio : une seule carte choisie', (await pg.$$('.f.on')).length === 1);
  // 6) pastille sur un seul pack
  await pg.click('#app [data-g="packs"] .vr >> nth=1 >> button >> nth=1'); await pg.waitForTimeout(250);
  c = await cartes();
  t('pastille : Duo passe a 32 000 F', /32\s?000/.test(c[1]));
  t('pastille : Eclat reste a 15 000 F', /15\s?000/.test(c[0]));
  // 7) nom complet pour le message
  await pg.click('#app [data-g="packs"] .f >> nth=1'); await pg.waitForTimeout(250);
  const msg = await pg.evaluate(() => { const r = cart(); return r.pack ? nomPack(r.pack) : ''; });
  t('nom complet pour le message : Pack Duo - Hors studio', msg === 'Pack Duo - Hors studio');
  const msg1 = await pg.evaluate(() => nomPack(S.packs[0]));
  t('nom complet de l\'original : Pack Eclat - Au studio', msg1 === 'Pack Éclat - Au studio');
  // 8) collection avec une seule variante : ni interrupteur ni pastilles
  await pg.evaluate(() => tab(2)); await pg.waitForTimeout(300);
  t('collection sans choix : pas d\'interrupteur ni de pastilles', (await pg.$$('#app .vc')).length === 0 && (await pg.$$('#app [data-g="packs"] .vr')).length === 0);
  t('collection sans choix : le nom reste entier', /Pack Portrait/.test((await cartes())[0]));
  // 9) PDF : toutes les variantes apparaissent
  await pg.evaluate(() => tab(1)); await pg.waitForTimeout(200);
  const pdf = await pg.evaluate(() => { S.pdfOne = 1; buildPdf(); return document.getElementById('pdf').innerText.replace(/\s+/g, ' '); });
  t('PDF : Eclat Au studio et Hors studio', /Pack Éclat - Au studio/.test(pdf) && /Pack Éclat - Hors studio/.test(pdf));
  t('PDF : Duo Au studio et Hors studio', /Pack Duo - Au studio/.test(pdf) && /Pack Duo - Hors studio/.test(pdf));
  t('PDF : prix de chaque variante', /15\s?000/.test(pdf) && /20\s?000/.test(pdf) && /32\s?000/.test(pdf));
  // 10) a partir de : la plus petite variante
  const mn = await pg.evaluate(() => prixMin(colById(1)));
  t('a partir de : plus petit prix toutes variantes (10 000)', mn === 10000);
  // 11) capture
  await pg.evaluate(() => { S.pdfOne = null; tab(1); }); await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(__dirname, 'tarifs_variantes.png'), fullPage: false });
  t('aucune erreur JS', errs.length === 0);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); if(errs.length) console.log(errs.join('\n'));
  await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
