// Mesure : temps avant que l'ecran de chargement disparaisse, avec un reseau simule LENT (mobile)
// usage : node mesure_demarrage.js <dossier du site> <nom>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.argv[2], NOM = process.argv[3];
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
  await pg.waitForFunction(() => typeof window.crDessiner === 'function' && typeof window.stCouleurs === 'function', null, { timeout: 30000 });
  await pg.waitForTimeout(2500);   // le branchement de l'identité s'installe juste après le chargement
  await pg.evaluate(() => document.documentElement.setAttribute('data-theme', 'graphite'));
  const png = await pg.evaluate(async () => {
    // une « photo » de portrait fabriquée : dégradé chaud + silhouette
    const p = document.createElement('canvas'); p.width = 1200; p.height = 1600; const g = p.getContext('2d');
    const d = g.createLinearGradient(0, 0, 0, 1600); d.addColorStop(0, '#cdb9a0'); d.addColorStop(1, '#6b5547'); g.fillStyle = d; g.fillRect(0, 0, 1200, 1600);
    g.fillStyle = '#3a2d26'; g.beginPath(); g.arc(600, 620, 210, 0, 7); g.fill(); g.beginPath(); g.ellipse(600, 1250, 360, 420, 0, 0, 7); g.fill();
    const blob = await new Promise(r => p.toBlob(r, 'image/jpeg', .9));
    CR.photos = [{ k: 'rendu1', file: blob }]; CR.modele = 'affiche'; CR.fmt = 'post'; CR.cfg = crCfgDefaut();
    Object.assign(CR.cfg, { eyebrow: 'OFFRE SPÉCIALE', titre: 'Fête des mères', sous: 'Offrez-lui un portrait inoubliable', offre: '-20 %', prix: '25 000 F' });
    const cv = document.createElement('canvas'); await crDessiner(cv, 0, 0.5);
    return { url: cv.toDataURL('image/png'), couleurs: { fond: CR.cfg.fond, texte: CR.cfg.texte, accent: CR.cfg.accent }, logo: await (async () => { const l = await crLogo(); return l ? l._idv || 'ajoute' : null; })() };
  });
  require('fs').writeFileSync(__dirname + '/rendu_' + NOM + '.png', Buffer.from(png.url.split(',')[1], 'base64'));
  console.log(NOM, JSON.stringify(png.couleurs), 'logo:', png.logo);
  await br.close(); srv.close();
})().catch(e => { console.error(e.message); process.exit(2); });
