const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const app = fs.readFileSync(ROOT + '/app.js', 'utf8');
function extraire(nom){
  const i = app.indexOf('\n' + (app.indexOf('\nasync function ' + nom + '(') >= 0 ? 'async ' : '') + 'function ' + nom + '(');
  if(i < 0) throw new Error('introuvable ' + nom);
  const fin = app.indexOf('\n}\n', i);
  return app.slice(i + 1, fin + 2);
}
const FONCTIONS = ['loadAllData', 'hzActualiserEnFond', 'startApp', 'handleLogout'].map(extraire).join('\n');
const PAGE = `<!doctype html><meta charset=utf-8><body><div id="today"></div><input id="champ">
<script src="/snap-donnees.js"></script>
<script>
var txs = [], coffres = [], clients = [], shoots = [], reminders = [], savedIdeas = [], inspirations = [], notes = [], goalReminders = [];
window.__j = []; var T0 = performance.now(); var tt = () => Math.round(performance.now() - T0);
window.__reseau = { delai: 0, panne: false, version: 1 };
function ligne(n, v){ const L = []; for(let i = 0; i < n; i++) L.push({ id: i + 1, v: v }); return L; }
var sb = {
  auth: { getSession: async () => ({ data: { session: { user: window.__user } } }), signOut: async () => { __j.push(['signOut', tt()]); localStorage.setItem('deconnecte', '1'); } },
  from(t){ const q = { select(){ return q; }, order(){ return q; }, then(ok, ko){
    return new Promise(r => setTimeout(r, window.__reseau.delai)).then(() => window.__reseau.panne ? { data: null, error: { message: 'reseau' } } : { data: ligne(t === 'transactions' ? 5 : 2, 'serveur' + window.__reseau.version), error: null }).then(ok, ko); } }; return q; }
};
window.__user = { id: 'U1', email: 'a@x.fr' };
async function getCurrentUser(){ return window.__user; }
async function loadProfileFromSupabase(){ __j.push(['profil', tt()]); }
function updateUserDisplay(){}
function init(){ __j.push(['init', tt(), txs.length, txs[0] && txs[0].v]); }
function restoreLastTab(){ __j.push(['restoreLastTab', tt()]); }
function refreshAll(){ __j.push(['refreshAll', tt(), txs.length, txs[0] && txs[0].v]); }
async function agConfirm(){ return true; }
window.hzChargement = { etape(p){ __j.push(['etape', p]); } };
${FONCTIONS}
<\/script>`;
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } }); });

(async () => {
  await new Promise(r => srv.listen(8740, r));
  const br = await chromium.launch(); const ctx = await br.newContext(); const errs = [];
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  async function page(reseau, user){
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e)));
    await pg.goto('http://localhost:8740/h.html');
    await pg.evaluate(([r, u]) => { Object.assign(window.__reseau, r); if(u) window.__user = u; }, [reseau, user || null]);
    return pg;
  }
  const J = (pg, nom) => pg.evaluate(n => window.__j.filter(x => x[0] === n), nom);
  const snapLire = (pg, uid) => pg.evaluate(u => hzSnapLire(u), uid || 'U1');

  // A. Premiere ouverture : pas de copie -> chargement normal, puis copie ecrite
  let pg = await page({ delai: 300, version: 1 });
  await pg.evaluate(() => { startApp(); }); await pg.waitForTimeout(250);
  t('A: 1re ouverture, sans copie : l\'écran attend les données (init pas encore appelé à 250 ms)', (await J(pg, 'init')).length === 0);
  await pg.waitForFunction(() => window.__j.some(x => x[0] === 'init'), null, { timeout: 5000 });
  const ia = (await J(pg, 'init'))[0];
  t('A: puis init avec les vraies données du serveur', ia[2] === 5 && ia[3] === 'serveur1');
  await pg.waitForTimeout(300);
  const s1 = await snapLire(pg);
  t('A: une copie est gardée sur l\'appareil (9 listes, 5 transactions)', s1 && s1.donnees.txs.length === 5 && Object.keys(s1.donnees).length === 9);
  await pg.close();

  // B. Ouverture suivante, serveur LENT (1,5 s) : l'écran s'ouvre tout de suite avec la copie
  pg = await page({ delai: 1500, version: 2 });
  await pg.evaluate(() => { window.__t0 = performance.now(); startApp(); });
  await pg.waitForFunction(() => window.__j.some(x => x[0] === 'init'), null, { timeout: 5000 });
  const ib = (await J(pg, 'init'))[0];
  t('B: avec copie, l\'app s\'ouvre en moins de 600 ms alors que le serveur met 1,5 s', ib[1] < 600);
  t('B: elle montre d\'abord les données de la copie (version 1)', ib[2] === 5 && ib[3] === 'serveur1');
  t('B: le profil se met à jour sans bloquer l\'ouverture', (await J(pg, 'profil')).length >= 1);
  t('B: l\'écran de chargement avance à 92 (mise en place) sans attendre les données', (await pg.evaluate(() => window.__j.filter(x => x[0] === 'etape').map(x => x[1]))).includes(92));
  await pg.waitForFunction(() => window.__j.some(x => x[0] === 'refreshAll'), null, { timeout: 6000 });
  const rb = (await J(pg, 'refreshAll'))[0];
  t('B: ensuite les vraies données du serveur arrivent et l\'écran est rafraîchi (version 2)', rb[3] === 'serveur2' && rb[1] > 1400);
  await pg.waitForTimeout(300);
  t('B: la copie est mise à jour (version 2)', (await snapLire(pg)).donnees.txs[0].v === 'serveur2');
  await pg.close();

  // C. Reseau coupe pendant la mise a jour : on garde ce qui est affiche, la copie n'est PAS videe
  pg = await page({ delai: 200, panne: true });
  await pg.evaluate(() => startApp());
  await pg.waitForFunction(() => window.__j.some(x => x[0] === 'init'), null, { timeout: 5000 });
  await pg.waitForTimeout(900);
  t('C: réseau en panne : les données de la copie restent affichées (pas vidées)', await pg.evaluate(() => txs.length === 5 && txs[0].v === 'serveur2'));
  t('C: réseau en panne : la copie n\'est pas écrasée par du vide', (await snapLire(pg)).donnees.txs.length === 5);
  await pg.close();

  // D. Il ecrit dans un champ pendant la mise a jour : pas de rafraichissement force sous ses doigts
  pg = await page({ delai: 800, version: 3 });
  await pg.evaluate(() => startApp());
  await pg.waitForFunction(() => window.__j.some(x => x[0] === 'init'), null, { timeout: 5000 });
  await pg.focus('#champ');
  await pg.waitForTimeout(1400);
  t('D: en train d\'écrire : les données sont mises à jour mais l\'écran n\'est pas rafraîchi de force', await pg.evaluate(() => txs[0].v === 'serveur3') && (await J(pg, 'refreshAll')).length === 0);
  await pg.close();

  // E. Autre compte : sa copie n'est jamais utilisee
  pg = await page({ delai: 300, version: 9 }, { id: 'U2', email: 'b@x.fr' });
  t('E: la copie du compte U1 est introuvable pour le compte U2', (await snapLire(pg, 'U2')) === null);
  await pg.evaluate(() => { startApp(); }); await pg.waitForTimeout(150);
  t('E: compte U2 sans copie : chargement normal (init attend les données)', (await J(pg, 'init')).length === 0);
  await pg.waitForFunction(() => window.__j.some(x => x[0] === 'init'), null, { timeout: 5000 });
  t('E: et U2 voit SES données, pas celles de U1', (await J(pg, 'init'))[0][3] === 'serveur9');
  await pg.close();

  // F. Deconnexion : toutes les copies sont effacees
  pg = await page({ delai: 100, version: 4 });
  t('F: avant la déconnexion, la copie de U1 existe', (await snapLire(pg, 'U1')) !== null);
  await pg.evaluate(() => { handleLogout(); }); await pg.waitForTimeout(900);
  t('F: après la déconnexion, la copie de U1 est effacée', (await snapLire(pg, 'U1')) === null);
  t('F: et celle de U2 aussi', (await snapLire(pg, 'U2')) === null);
  t('F: la déconnexion a bien eu lieu', await pg.evaluate(() => localStorage.getItem('deconnecte') === '1'));
  await pg.close();

  // G. Copie abimee ou d'une autre version : ignoree, jamais d'erreur
  pg = await page({ delai: 100, version: 5 });
  await pg.evaluate(() => new Promise(r => { const q = indexedDB.open('henzo-donnees', 1); q.onsuccess = () => { const db = q.result; const x = db.transaction('snap', 'readwrite'); x.objectStore('snap').put({ version: 99, uid: 'U1', donnees: { txs: 'nimporte quoi' } }, 'u:U1'); x.oncomplete = () => { db.close(); r(); }; }; }));
  t('G: copie d\'une autre version : ignorée', (await snapLire(pg, 'U1')) === null);
  await pg.close();

  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
