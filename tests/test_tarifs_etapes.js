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
      { id: 10, kind: 'option', collection_id: null, name: 'Photo supplémentaire', price: 5000, unit: 'photo', position: 1, public: true, active: true }
    ]
  };
  const b = t => { const o = { select(){ return o; }, eq(){ return o; }, not(){ return o; }, order(){ return o; }, maybeSingle(){ const l = D[t] || []; return Promise.resolve({ data: l[0] || null, error: null }); }, then(ok, ko){ return Promise.resolve({ data: D[t] || [], error: null }).then(ok, ko); } }; return o; };
  return { from: b, rpc: () => Promise.resolve({ data: {}, error: null }) };
} };`;

(async () => {
  await new Promise(r => srv.listen(8736, r));
  const br = await chromium.launch();
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  const errs = [];
  async function ouvrir(q){
    const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    pg.on('pageerror', e => errs.push(String(e)));
    await pg.route('**/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB }));
    await pg.route('https://**', r => r.abort());
    await pg.goto('http://localhost:8736/tarifs.html' + q);
    await pg.waitForSelector('.f', { timeout: 8000 });
    return pg;
  }
  const txt = pg => pg.innerText('#app');

  // ----- Page avec plusieurs collections (les 3 etapes) -----
  let pg = await ouvrir('?s=henzo');
  let h = await pg.$$eval('#app h3', L => L.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t('Etape 1 "Votre séance" avec rappel de la collection choisie', h.some(x => /^1\. VOTRE SÉANCE/i.test(x) && /Shooting couple/.test(x)));
  t('Etape 2 "Votre pack"', h.some(x => /^2\. VOTRE PACK/i.test(x)));
  t('Etape 3 "Vos options (facultatif)"', h.some(x => /^3\. VOS OPTIONS/i.test(x)));
  t('Cartes des collections : 2 + "Tout voir"', (await pg.$$('#app .cols button')).length === 3);
  t('Collection choisie : carte mise en avant avec coche', await pg.$eval('#app .cols button:first-child', b => b.classList.contains('on') && !!b.querySelector('.ck')));
  t('Carte collection : "À partir de 18 000 F"', /À partir de 18\s?000 F/.test(await txt(pg)));
  t('Boutons de collection >= 44 px', await pg.$$eval('#app .cols button', L => L.every(b => b.getBoundingClientRect().height >= 44)));
  t('Aucun pack choisi au depart', (await pg.$$('.f.on')).length === 0);

  await pg.evaluate(() => window.scrollTo(0, 400)); const y0 = await pg.evaluate(() => window.scrollY);
  await pg.click('.f >> nth=0'); await pg.waitForTimeout(500);
  t('Pack choisi : une seule carte ressort (.on)', (await pg.$$('.f.on')).length === 1);
  t('Pack choisi : les autres s\'estompent (opacité réduite)', await pg.$eval('.f:not(.on)', e => parseFloat(getComputedStyle(e).opacity) < 0.8));
  t('Pack choisi : la carte retenue a le halo (ombre)', await pg.$eval('.f.on', e => getComputedStyle(e).boxShadow !== 'none' && getComputedStyle(e).boxShadow.length > 20));  t('Pack choisi : la coche est animée/visible', await pg.$eval('.f.on .chk', e => e.querySelector('svg') !== null));
  h = await pg.$$eval('#app h3', L => L.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t('Pack choisi : le nom revient dans le titre de l\'étape', h.some(x => /^2\. VOTRE PACK/i.test(x) && /Pack Découverte/.test(x)));
  t('Pack choisi : le total en bas = 18 000 F', /18\s?000/.test(await pg.innerText('.bar')));
  t('On reste à la même place après le choix (pas de saut en haut)', Math.abs((await pg.evaluate(() => window.scrollY)) - y0) < 60);

  await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(300); await pg.screenshot({ path: 'tarifs_haut.png' });
  await pg.evaluate(() => window.scrollTo(0, 400));
  await pg.click('.o .st button:last-child'); await pg.waitForTimeout(400);
  t('Option ajoutée : ligne colorée (.on) et "Ajouté : 5 000 F"', await pg.$eval('.o', e => e.classList.contains('on')) && /Ajouté : 5\s?000 F/.test(await txt(pg)));
  h = await pg.$$eval('#app h3', L => L.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t('Option ajoutée : rappel "1 choisie" dans le titre', h.some(x => /VOS OPTIONS/i.test(x) && /1 choisie/.test(x)));
  t('Total = pack + option = 23 000 F', /23\s?000/.test(await pg.innerText('.bar')));
  await pg.click('.o .st button:last-child'); await pg.waitForTimeout(300);
  t('Deux options : total 28 000 F', /28\s?000/.test(await pg.innerText('.bar')));
  await pg.screenshot({ path: 'tarifs_etapes.png', fullPage: false });

  // changer de collection : le choix de l'autre collection est efface (comme Réserver)
  await pg.evaluate(() => window.scrollTo(0, 0));
  await pg.click('#app .cols button:nth-child(2)'); await pg.waitForTimeout(400);
  t('Autre collection : ses packs s\'affichent', /Pack Solo Découverte/.test(await txt(pg)) && !/Pack Douceur/.test(await txt(pg)));
  t('Autre collection : l\'ancien pack n\'est plus choisi, total vide', (await pg.$$('.f.on')).length === 0 && !/23\s?000|28\s?000|18\s?000/.test(await pg.innerText('.bar')));
  await pg.click('#app .cols button.all'); await pg.waitForTimeout(400);
  h = await pg.$$eval('#app h3', L => L.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t('Tout voir : toutes les collections, titres sans numéro', /Pack Douceur/.test(await txt(pg)) && /Pack Solo/.test(await txt(pg)) && !h.some(x => /^2\. VOTRE PACK/i.test(x)));
  await pg.click('.f >> nth=0'); await pg.waitForTimeout(400);
  t('Tout voir : le choix ressort aussi', (await pg.$$('.f.on')).length === 1);
  t('Le bouton Télécharger en PDF est toujours là', /Télécharger en PDF/.test(await txt(pg)));
  await pg.close();

  // ----- Page d'UNE collection (?c=couple) -----
  pg = await ouvrir('?s=henzo&c=couple');
  h = await pg.$$eval('#app h3', L => L.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t('Page d\'une collection : "1. Votre pack" et "2. Vos options"', h.some(x => /^1\. VOTRE PACK/i.test(x)) && h.some(x => /^2\. VOS OPTIONS/i.test(x)));
  t('Page d\'une collection : pas de cartes de collections', (await pg.$$('#app .cols')).length === 0);
  t('Page d\'une collection : titre de la collection et bouton "Voir toutes les collections"', /Shooting couple/.test(await txt(pg)) && /Voir toutes les collections/.test(await txt(pg)));
  await pg.click('.f >> nth=1'); await pg.waitForTimeout(400);
  t('Page d\'une collection : choisir un pack met le total à jour (20 000 F)', /20\s?000/.test(await pg.innerText('.bar')));
  await pg.click('.f >> nth=1'); await pg.waitForTimeout(300);
  t('Re-toucher le pack le désélectionne', (await pg.$$('.f.on')).length === 0);
  await pg.close();

  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
