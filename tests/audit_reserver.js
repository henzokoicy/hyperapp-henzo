const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { auditer } = require('./contraste.js');
const ROOT = process.argv[2], NOM = process.argv[3] || 'resa';
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = path.join(ROOT, u);
  fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.png') ? 'image/png' : 'text/html' }); r.end(d); } }); });
const APP = { clair: false, vars: { bg: '#0d0f0c', card: '#161913', card2: '#1d2118', line: '#2a2e24', txt: '#ffffff', muted: '#9aa393', accent: '#b6f23a', light: '#e4f7b0', deep: '#2a3a10', forest: '#13150f', pri_bg: '#b6f23a', pri_fg: '#0d0f0c' } };
const STUB = `window.supabase = { createClient(){
  const D = {
    tarif_page: [{ user_id: 'u1', slug: 'henzo', title: 'Henzo Studio - Nos tarifs', marque: 'Henzo Studio', vente: null, phone: '2250700000000', moyens_paiement: null, apparence: ${JSON.stringify(APP)}, notes: '' }],
    tarif_collections: [
      { id: 1, nom: 'Shooting couple', slug: 'couple', position: 1, options: [10], acompte: 50, public: true, actif: true },
      { id: 2, nom: 'Portrait solo', slug: 'solo', position: 2, options: [], acompte: 50, public: true, actif: true }
    ],
    tarifs: [
      { id: 1, kind: 'formule', collection_id: 1, name: 'Pack Découverte', price: 18000, position: 1, public: true, active: true, details: { photos: '3', livraison: '3 jours' } },
      { id: 2, kind: 'formule', collection_id: 1, name: 'Pack Douceur', price: 20000, position: 2, public: true, active: true, details: { photos: '4', tenues: '2', maquillage: true } },
      { id: 10, kind: 'option', collection_id: null, name: 'Photo supplémentaire', price: 5000, unit: 'photo', position: 1, public: true, active: true }
    ]
  };
  const lat = v => new Promise(r => setTimeout(r, 500)).then(() => v);
  const b = t => { const o = { select(){ return o; }, eq(){ return o; }, not(){ return o; }, order(){ return o; }, limit(){ return o; }, gte(){ return o; }, in(){ return o; }, maybeSingle(){ const l = D[t] || []; return lat({ data: l[0] || null, error: null }); }, then(ok, ko){ return lat({ data: D[t] || [], error: null }).then(ok, ko); } }; return o; };
  return { from: b, rpc: () => lat({ data: {}, error: null }), functions: { invoke: () => lat({ data: {}, error: null }) } };
} };`;
(async () => {
  await new Promise(r => srv.listen(8739, r));
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB }));
  await pg.route('https://**', r => r.abort());
  await pg.goto('http://localhost:8739/reserver.html?s=henzo');
  await pg.waitForSelector('.f', { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(900);
  console.log('Contenu charge :', (await pg.$$('.f')).length, 'packs,', (await pg.$$('.cols button')).length, 'collections');
  await pg.click('.f >> nth=0').catch(() => {}); await pg.waitForTimeout(400);
  console.log(await auditer(pg, NOM + '_resa', { cacher: '.bar,#navF,.nav-f,.sum-bar,#gr-btn' }));
  if(errs.length) console.log('ERREURS JS', errs.slice(0, 3));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(2); });
