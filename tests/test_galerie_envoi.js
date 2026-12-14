// Envoi fiable des photos d'une galerie : une par une, nouvel essai, reprise après actualisation, pas de doublon, aperçu
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const recus = [];          // noms reçus par le faux serveur
const reglage = { delai: 0, echecs: {}, gardeAvantReponse: 0 };
const PAGE = `<!doctype html><meta charset="utf-8"><body><div id="galTabBody"></div><input id="galFiles" type="file"><script>
window.__toasts=[];window.agToast=m=>window.__toasts.push(m);window.agConfirm=async()=>true;window.agEsc=s=>String(s).replace(/[&<>"']/g,'');
window.agSheet=(id,h)=>{let e=document.getElementById(id);if(e)e.remove();e=document.createElement('div');e.id=id;e.innerHTML=h;document.body.appendChild(e)};
window.agCloseSheet=id=>{const e=document.getElementById(id);if(e)e.remove()};
window.galApiBase=()=>'';window.galPwd='mdp';window.galCurrent=null;window.galApi=async(u)=>{const r=await fetch(u,{headers:{'x-admin-password':'mdp'}});return r.json()};
</script><script src="/galerie-envoi.js"></script></body>`;
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  if (u === '/galerie-envoi.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(fs.readFileSync(path.join(ROOT, u))); }
  if (q.method === 'GET' && /\/photos$/.test(u)) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ photos: recus.map((n, i) => '17000000000' + i + '-abc123-' + n.replace(/[^\w.\-]/g, '_')) })); }
  if (q.method === 'POST' && /\/photos$/.test(u)) {
    const bufs = []; q.on('data', d => bufs.push(d)); q.on('end', () => {
      const corps = Buffer.concat(bufs).toString('latin1'); const m = corps.match(/filename="([^"]+)"/); const nom = m ? m[1] : '?';
      if (reglage.echecs[nom] > 0) { reglage.echecs[nom]--; r.writeHead(500, { 'Content-Type': 'application/json' }); return r.end('{"error":"panne"}'); }
      recus.push(nom);
      setTimeout(() => { try { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end('{"nb":1,"erreurs":[]}'); } catch (e) {} }, reglage.delai);
    }); return;
  }
  r.writeHead(404); r.end();
});
(async () => {
  await new Promise(r => srv.listen(8744, r));
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 800 } });
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  const errs = [];
  const nouvelle = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto('http://localhost:8744/'); return p; };
  const fichiers = (p, noms) => p.evaluate(n => { window.__f = n.map(x => new File([new Uint8Array(2000).fill(7)], x, { type: 'image/jpeg', lastModified: 1 })); return window.guAjouter ? 1 : 0; }, noms);
  // 1) envoi simple, une photo à la fois
  let p = await nouvelle();
  await fichiers(p, ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg']);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.waitForSelector('#guBarre');
  t('barre de progression affichée', true);
  await p.waitForFunction(() => !GU.items.length, null, { timeout: 8000 });
  t('4 photos reçues, une par une', recus.length === 4 && recus.join() === 'a.jpg,b.jpg,c.jpg,d.jpg');
  t('message final', (await p.evaluate(() => window.__toasts.join('|'))).includes('4 photos ajoutées'));
  t('barre disparaît à la fin', await p.$('#guBarre') === null);
  // 2) un échec passager : nouvel essai automatique
  recus.length = 0; reglage.echecs = { 'e.jpg': 1 };
  await fichiers(p, ['e.jpg', 'f.jpg']);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.waitForFunction(() => !GU.items.length, null, { timeout: 15000 });
  t('échec passager : la photo arrive quand même', recus.join() === 'e.jpg,f.jpg');
  // 3) aperçu d'une photo pendant l'envoi
  recus.length = 0; reglage.delai = 700; reglage.echecs = {};
  await fichiers(p, ['g.jpg', 'h.jpg', 'i.jpg']);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.waitForSelector('#guBarre');
  await p.evaluate(() => guListe());
  await p.waitForSelector('.gu-ph');
  t('liste des photos en cours', await p.$$eval('.gu-ph', e => e.length) === 3);
  await p.evaluate(() => document.querySelectorAll('.gu-ph')[1].click());
  t('aperçu plein écran ouvert', await p.$('#guVue img') !== null);
  await p.evaluate(() => document.querySelector('#guVue .gu-x').click());
  t('croix ferme l\'aperçu', await p.$('#guVue') === null);
  await p.waitForFunction(() => !GU.items.length, null, { timeout: 10000 });
  // 4) actualisation de la page en pleine envoi : reprise sans recommencer à zéro et sans doublon
  recus.length = 0; reglage.delai = 600;
  await fichiers(p, ['j.jpg', 'k.jpg', 'l.jpg', 'm.jpg', 'n.jpg']);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.waitForFunction(() => GU.items.filter(x => x.status === 'ok').length >= 2, null, { timeout: 8000 });
  await p.reload();
  await p.waitForSelector('#guBarre', { timeout: 5000 });
  t('après actualisation, la barre est toujours là', true);
  await p.waitForFunction(() => !GU.items.length && !GU.running, null, { timeout: 15000 });
  const uniques = new Set(recus);
  t('les 5 photos sont arrivées', ['j.jpg', 'k.jpg', 'l.jpg', 'm.jpg', 'n.jpg'].every(x => uniques.has(x)));
  t('aucun doublon après reprise', uniques.size === recus.length);
  // 5) coupure pendant qu'une photo est en route (le serveur l'a reçue mais la réponse est perdue)
  recus.length = 0; reglage.delai = 1500;
  await fichiers(p, ['o.jpg', 'q.jpg']);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await new Promise(r => setTimeout(r, 500));
  await p.reload(); reglage.delai = 0;
  await p.waitForFunction(() => !GU.items.length && !GU.running, null, { timeout: 15000 });
  t('photo déjà reçue avant la coupure : pas envoyée deux fois', recus.filter(x => x === 'o.jpg').length === 1 && recus.includes('q.jpg'));
  // 6) pause / reprise
  recus.length = 0; reglage.delai = 300;
  await fichiers(p, ['r.jpg', 's.jpg', 'u.jpg']);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.evaluate(() => guPause());
  await new Promise(r => setTimeout(r, 1200));
  const pendantPause = recus.length;
  t('pause : l\'envoi s\'arrête', pendantPause < 3 && await p.evaluate(() => GU.pause));
  await p.evaluate(() => guPause());
  await p.waitForFunction(() => !GU.items.length, null, { timeout: 10000 });
  t('reprise : tout arrive', recus.length === 3);
  t('aucune erreur JS', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
