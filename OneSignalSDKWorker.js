// ============================================================
// Service worker de la Super App
// 1) Ouverture rapide et mode hors ligne : les fichiers de l'app sont gardés sur l'appareil.
//    - Les fichiers (code, images, polices, bibliothèques) : on sert la copie TOUT DE SUITE,
//      et on la met à jour derrière, sans attendre le réseau. L'app s'ouvre vite, même avec
//      une mauvaise connexion.
//    - La page d'accueil : réseau d'abord (pour avoir la dernière version), mais au bout de
//      2 secondes sans réponse on sert la copie gardée.
//    Rien de ce qui touche à la base de données, à l'IA ou aux paiements n'est gardé.
// 2) Notifications push : fournies par OneSignal (la ligne importScripts tout en bas
//    doit rester là, c'est elle qui fait marcher les rappels sur le téléphone).
// ============================================================
const HZ_CACHE = 'henzo-shell-v2';
const HZ_CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];
const HZ_ATTENTE = 2000; // page d'accueil : au bout de 2 s sans réponse du réseau, on sert la version gardée

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const noms = await caches.keys();
      await Promise.all(noms.filter(n => n.indexOf('henzo-shell-') === 0 && n !== HZ_CACHE).map(n => caches.delete(n)));
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
  })());
});

self.addEventListener('fetch', event => {
  const r = event.request;
  if (r.method !== 'GET' || r.headers.has('range')) return;
  let u; try { u = new URL(r.url); } catch (e) { return; }
  const memeSite = u.origin === self.location.origin;
  if (!memeSite && HZ_CDN.indexOf(u.hostname) < 0) return;            // base de données, IA, paiements : jamais touchés
  if (memeSite && /^\/OneSignalSDK/.test(u.pathname)) return;         // les fichiers du service worker eux-mêmes
  if (memeSite && /^\/(api|functions)\//.test(u.pathname)) return;
  if (r.mode === 'navigate') event.respondWith(hzPage(r));
  else event.respondWith(hzFichier(event, r, u, memeSite));
});

// Fichier : la copie d'abord (instantané), la mise à jour derrière
async function hzFichier(event, r, u, memeSite) {
  let cache = null, gardee = null;
  try { cache = await caches.open(HZ_CACHE); gardee = await cache.match(r); } catch (e) {}
  const reseau = fetch(r).then(async rep => {
    if (cache && rep && (rep.ok || rep.type === 'opaque')) {
      try {
        await cache.put(r, rep.clone());
        if (!gardee && memeSite && u.search) await hzNettoyer(cache, u);   // une nouvelle version : on retire les anciennes du même fichier
      } catch (e) {}
    }
    return rep;
  });
  if (gardee) { event.waitUntil(reseau.catch(() => {})); return gardee; }
  return reseau;
}
// Une seule version gardée par fichier (sinon la mémoire grossit à chaque mise à jour)
async function hzNettoyer(cache, u) {
  try {
    const cles = await cache.keys();
    await Promise.all(cles.filter(k => { const x = new URL(k.url); return x.origin === u.origin && x.pathname === u.pathname && x.search !== u.search; }).map(k => cache.delete(k)));
  } catch (e) {}
}

// Page d'accueil : réseau d'abord, copie en secours après 2 s
async function hzPage(r) {
  let cache = null, gardee = null;
  try { cache = await caches.open(HZ_CACHE); gardee = await cache.match(r); } catch (e) {}
  const reseau = fetch(r).then(rep => {
    if (cache && rep && (rep.ok || rep.type === 'opaque')) { try { cache.put(r, rep.clone()).catch(() => {}); } catch (e) {} }
    return rep;
  });
  const secours = async () => {
    if (gardee) return gardee;
    if (cache) { const accueil = (await cache.match('/index.html')) || (await cache.match('/')); if (accueil) return accueil; }
    return Response.error();
  };
  if (!gardee) return reseau.catch(secours);
  reseau.catch(() => {});
  return Promise.race([reseau, new Promise(ok => setTimeout(() => ok(gardee), HZ_ATTENTE))]).catch(secours);
}

importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
