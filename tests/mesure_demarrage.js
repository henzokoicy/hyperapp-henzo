// Mesure : temps avant que l'ecran de chargement disparaisse, avec un reseau simule LENT (mobile)
// usage : node mesure_demarrage.js <dossier du site> <nom>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.argv[2], NOM = process.argv[3] || 'site';
const DELAI_FICHIER = Number(process.env.DELAI_FICHIER || 120);   // ms par fichier de l'app
const DELAI_BASE = Number(process.env.DELAI_BASE || 700);          // ms par demande a la base de donnees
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
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if(url.startsWith('http://localhost:' + port)) return route.continue();
    if(/@supabase\/supabase-js/.test(url)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if(/\.js(\?|$)/.test(url) || /cdn|onesignal|googleapis|gstatic/.test(url)) return route.fulfill({ contentType: url.includes('.css') ? 'text/css' : 'text/javascript', body: '' });
    return route.abort();
  });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 100)));
  async function ouvrir(){
    const t0 = Date.now();
    await pg.goto('http://localhost:' + port + '/index.html');
    await pg.waitForFunction(() => { const l = document.getElementById('loadingScreen'); return l && (l.classList.contains('hidden')); }, null, { timeout: 60000 }).catch(() => {});
    const ms = Date.now() - t0;
    const lisible = await pg.evaluate(() => document.body.classList.contains('logged-out') ? 'connexion' : 'app');
    return { ms, lisible };
  }
  const r1 = await ouvrir();
  // le vrai site enregistre le service worker au 1er passage (OneSignal) : on fait pareil
  await pg.evaluate(async () => { try { await navigator.serviceWorker.register('/OneSignalSDKWorker.js', { scope: '/' }); await navigator.serviceWorker.ready; } catch(e){} });
  await pg.waitForTimeout(2500);        // le temps de remplir la memoire de l'appareil
  const r2 = await ouvrir();
  await pg.waitForTimeout(1500);
  const r3 = await ouvrir();
  console.log(`${NOM} | 1re ouverture : ${(r1.ms / 1000).toFixed(1)} s | 2e ouverture : ${(r2.ms / 1000).toFixed(1)} s | 3e ouverture : ${(r3.ms / 1000).toFixed(1)} s | ecran : ${r3.lisible} | erreurs JS : ${errs.length}`);
  if(errs.length) console.log('   ', errs.slice(0, 3).join(' || '));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(2); });
