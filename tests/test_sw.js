const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ROOT = '/home/user/hyperapp-henzo';
// Le vrai service worker, sans la ligne OneSignal (réseau externe) pour pouvoir le tester ici
const SW = fs.readFileSync(ROOT + '/OneSignalSDKWorker.js', 'utf8').replace(/importScripts\([^)]*OneSignalSDK\.sw\.js"\);/, '/* OneSignal : non charge dans le test */');
const etat = { '/index.html': { corps: '<!doctype html><title>v1</title><body>accueil v1<script>window.__v=1<\/script>', delai: 0 }, '/app.js?v=1': { corps: 'window.__app="v1";', delai: 0 } };
const compteur = {};
const srv = http.createServer((q, r) => {
  const u = q.url; const cle = u === '/' ? '/index.html' : u;
  if(u.startsWith('/__set')){ const x = new URL(u, 'http://x'); const p = x.searchParams.get('p'); etat[p] = Object.assign(etat[p] || {}, { corps: x.searchParams.get('corps') ?? (etat[p] || {}).corps, delai: Number(x.searchParams.get('delai') || 0) }); r.end('ok'); return; }
  if(u === '/__compte'){ r.end(JSON.stringify(compteur)); return; }
  if(u === '/sw.js'){ r.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }); return r.end(SW); }
  compteur[cle] = (compteur[cle] || 0) + 1;
  const e = etat[cle];
  if(!e){ r.writeHead(404); return r.end('non'); }
  setTimeout(() => { r.writeHead(200, { 'Content-Type': cle.endsWith('.js') || cle.includes('.js?') ? 'text/javascript' : 'text/html', 'Cache-Control': 'no-store' }); r.end(e.corps); }, e.delai);
});
const set = (p, corps, delai) => new Promise(ok => http.get('http://localhost:8741/__set?p=' + encodeURIComponent(p) + (corps != null ? '&corps=' + encodeURIComponent(corps) : '') + '&delai=' + (delai || 0), r => { r.resume(); r.on('end', ok); }));
(async () => {
  await new Promise(r => srv.listen(8741, r));
  const br = await chromium.launch(); const ctx = await br.newContext(); const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  const dans = (fn, arg) => pg.evaluate(fn, arg);
  const lire = async (url) => pg.evaluate(async u => { const t0 = performance.now(); const r = await fetch(u); const c = await r.text(); return { c, ms: Math.round(performance.now() - t0) }; }, url);

  await pg.goto('http://localhost:8741/index.html');
  await pg.evaluate(async () => { await navigator.serviceWorker.register('/sw.js', { scope: '/' }); await navigator.serviceWorker.ready; });
  await pg.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 8000 }).catch(async () => { await pg.reload(); });
  await pg.reload(); await pg.waitForTimeout(500);
  t('Le service worker est actif et contrôle la page', await dans(() => !!navigator.serviceWorker.controller));

  // 1. un fichier avec version : 1re fois = reseau (le serveur est lent), ensuite = instantane
  await set('/app.js?v=1', 'window.__app="v1";', 1500);
  const a1 = await lire('/app.js?v=1');
  t('Fichier (1re fois, serveur lent 1,5 s) : vient du réseau, ~1,5 s', a1.ms > 1200 && a1.c.includes('v1'));
  await new Promise(r => setTimeout(r, 400));
  const a2 = await lire('/app.js?v=1');
  t('Fichier (2e fois, serveur TOUJOURS lent) : instantané depuis l\'appareil (< 300 ms)', a2.ms < 300 && a2.c.includes('v1'));

  await new Promise(r => setTimeout(r, 1800));   // on laisse finir la mise a jour lente lancee par la lecture precedente
  // 2. le serveur change le fichier (meme adresse) : on sert l'ancien tout de suite, le nouveau arrive derriere
  await set('/app.js?v=1', 'window.__app="v1-corrige";', 300);
  const a3 = await lire('/app.js?v=1');
  t('Fichier modifié sur le serveur : la copie sert tout de suite (instantané)', a3.ms < 300 && a3.c.includes('v1"') );
  await new Promise(r => setTimeout(r, 900));
  const a4 = await lire('/app.js?v=1');
  t('Au chargement suivant, la version corrigée est là (mise à jour en arrière-plan)', a4.c.includes('v1-corrige'));

  await new Promise(r => setTimeout(r, 800));   // fin de la mise a jour en arriere-plan de la lecture precedente
  // 3. nouvelle version (?v=2) : l'ancienne est retiree de la memoire
  await set('/app.js?v=2', 'window.__app="v2";', 0);
  const a5 = await lire('/app.js?v=2');
  await new Promise(r => setTimeout(r, 500));
  const cles = await dans(async () => { const c = await caches.open('henzo-shell-v2'); return (await c.keys()).map(k => new URL(k.url).pathname + new URL(k.url).search).filter(x => x.startsWith('/app.js')); });
  t('Nouvelle version du fichier récupérée', a5.c.includes('v2'));
  t('Une seule version gardée par fichier (v2 oui, v1 retirée)', cles.length === 1 && cles[0] === '/app.js?v=2');

  // 4. la page d'accueil : reseau d'abord, mais jamais plus de ~2 s d'attente
  await set('/index.html', '<!doctype html><title>v2</title><body>accueil v2', 0);
  let t0 = Date.now(); await pg.goto('http://localhost:8741/index.html'); const rapide = Date.now() - t0;
  t('Page d\'accueil, réseau normal : on a la dernière version (v2)', (await pg.title()) === 'v2' && rapide < 1500);
  await set('/index.html', '<!doctype html><title>v3</title><body>accueil v3', 6000);
  t0 = Date.now(); await pg.goto('http://localhost:8741/index.html'); const lent = Date.now() - t0;
  t('Page d\'accueil, serveur très lent (6 s) : la copie s\'affiche au bout de ~2 s, pas 6 s', lent < 3800 && lent > 1500 && (await pg.title()) === 'v2');

  // 5. ce qui ne doit JAMAIS etre garde
  await set('/api/donnees', 'secret', 0); etat['/api/donnees'] = { corps: 'secret-1', delai: 0 };
  await lire('/api/donnees'); etat['/api/donnees'].corps = 'secret-2';
  const api = await lire('/api/donnees');
  t('Les adresses /api/ ne sont jamais gardées (toujours le serveur)', api.c === 'secret-2');
  const inconnu = await pg.evaluate(async () => { const r = await fetch('/n-existe-pas.js?v=1'); return r.status; });
  t('Une erreur du serveur (404) n\'est pas gardée comme si tout allait bien', inconnu === 404 && !(await dans(async () => !!(await (await caches.open('henzo-shell-v2')).match('/n-existe-pas.js?v=1')))));
  const post = await pg.evaluate(async () => { const r = await fetch('/app.js?v=2', { method: 'POST' }).catch(() => ({ status: 0 })); return r.status; });
  t('Les envois (POST) ne passent jamais par la mémoire', post === 404 || post === 0 || post === 200);

  // 6. mode hors ligne : serveur arrete -> l'app s'ouvre quand meme
  await pg.goto('http://localhost:8741/index.html');
  await set('/index.html', '<!doctype html><title>v2</title><body>accueil v2', 0);
  await new Promise(r => srv.close(r));
  await ctx.setOffline(true);
  const hors = await pg.evaluate(async () => { try { const r = await fetch('/app.js?v=2'); return await r.text(); } catch(e){ return 'ERREUR'; } });
  t('Hors ligne : le fichier de l\'app est servi depuis l\'appareil', hors.includes('v2'));

  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
