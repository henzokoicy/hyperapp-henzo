// Mesure : temps avant que l'ecran de chargement disparaisse, avec un reseau simule LENT (mobile)
// usage : node mesure_demarrage.js <dossier du site> <nom>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = require('path').resolve(__dirname, '..'), NOM = 'app';
const DELAI_FICHIER = Number(process.env.DELAI_FICHIER || 5);   // ms par fichier de l'app
const DELAI_BASE = Number(process.env.DELAI_BASE || 20);          // ms par demande a la base de donnees
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, d) => {
    if(e){ r.writeHead(404); r.end(); return; }
    let corps = d;
    if(u === '/OneSignalSDKWorker.js') corps = Buffer.from(String(d).replace(/importScripts\([^)]*OneSignalSDK\.sw\.js"\);/, ''));   // le reseau externe n'existe pas dans le test
    const ext = path.extname(f);
    const envoyer = () => { r.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' }); r.end(corps); };
    if(u === '/OneSignalSDKWorker.js') envoyer(); else setTimeout(envoyer, DELAI_FICHIER);
  });
});
// Fausse base de donnees (reponses pleines, avec un delai) : sert a TOUTES les demandes de l'app
const STUB = `window.supabase = { createClient(){
  const lat = v => new Promise(r => setTimeout(r, ${DELAI_BASE})).then(() => v);
  const user = { id: 'U1', email: 'henzo@test.fr', user_metadata: {} };
  const L = (n) => { const a = []; for(let i = 0; i < n; i++) a.push({ id: i + 1, created_at: '2026-12-0' + (1 + i % 9), date: '2026-12-0' + (1 + i % 9), name: 'Client ' + i, amount: 1000 * (i + 1), type: i % 2 ? 'revenu' : 'depense', category: 'Test', title: 'Titre ' + i }); return a; };
  const q = (t) => { const o = new Proxy(function(){}, { get(_, k){
      if(k === 'then') return (ok, ko) => lat({ data: L(['transactions', 'clients', 'shoots'].includes(t) ? 40 : 3), error: null }).then(ok, ko);
      if(k === 'maybeSingle' || k === 'single') return () => lat({ data: null, error: null });
      return () => o; }, apply(){ return o; } }); return o; };
  return { auth: { getSession: async () => ({ data: { session: { user } } }), getUser: async () => ({ data: { user } }), onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; }, signOut: async () => ({}) },
    from: q, rpc: () => lat({ data: [], error: null }), functions: { invoke: () => lat({ data: {}, error: null }) },
    channel(){ const c = { on(){ return c; }, subscribe(){ return c; } }; return c; }, removeChannel(){}, storage: { from: () => ({ list: () => lat({ data: [], error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } };
} };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if(url.startsWith('http://localhost:' + port)) return route.continue();
    if(/@supabase\/supabase-js/.test(url)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if(/\.js(\?|$)/.test(url) || /cdn|onesignal|googleapis|gstatic/.test(url)) return route.fulfill({ contentType: url.includes('.css') ? 'text/css' : 'text/javascript', body: '' });
    return route.abort();
  });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:' + port + '/index.html');
  await pg.waitForFunction(() => { const l = document.getElementById('loadingScreen'); return l && l.classList.contains('hidden'); }, null, { timeout: 30000 }).catch(() => {});
  await pg.waitForFunction(() => typeof window.identiteOuvrir === 'function', null, { timeout: 15000 }).catch(() => {});
  t('La vraie app est ouverte (pas l\'écran de connexion)', await pg.evaluate(() => !document.body.classList.contains('logged-out')));
  t('Le fichier identite.js est chargé par l\'app', await pg.evaluate(() => typeof window.identiteOuvrir === 'function'));
  await pg.waitForSelector('.idv-side', { timeout: 10000 }).catch(() => {});
  const menu = await pg.evaluate(() => { const b = document.querySelector('.idv-side'); return b ? { txt: b.innerText.trim(), groupe: (function(){ let p = b.previousElementSibling; while(p && !/ag-side-sub/.test(p.className)) p = p.previousElementSibling; return p ? p.innerText.trim() : ''; })() } : null; });
  t('Menu de gauche : « Identité visuelle » est dans le groupe « Image et création »', !!menu && /Identité visuelle/.test(menu.txt) && /Image et création/i.test(menu.groupe));
  const ordre = await pg.evaluate(() => { const b = document.querySelector('.idv-side'); return b && b.nextElementSibling ? b.nextElementSibling.innerText.trim() : ''; });
  t('Il est placé avant Galerie', /Galerie/.test(ordre));
  await pg.click('.idv-side'); await pg.waitForSelector('#idvSheet #idvRoot', { timeout: 5000 }).catch(() => {});
  t('Toucher le bouton ouvre la page Identité visuelle', await pg.evaluate(() => /Mon identité visuelle/.test((document.getElementById('idvRoot') || {}).innerText || '')));
  t('Les polices de l\'app sont bien trouvées (fichiers .woff2 servis)', await pg.evaluate(async () => { await document.fonts.ready; return ['IDV Outfit', 'IDV Libre Franklin', 'IDV Inter'].every(f => document.fonts.check('16px "' + f + '"')); }));
  const tiroir = await pg.evaluate(() => !!document.querySelector('.idv-drawer'));
  t('Menu du téléphone (tiroir) : le bouton existe aussi', tiroir);
  await pg.screenshot({ path: __dirname + '/identite_app.png' });
  t('Aucune erreur JavaScript dans la vraie app', errs.length === 0); if(errs.length) console.log(errs.slice(0, 4));
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
