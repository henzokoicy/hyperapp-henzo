// Envoi fiable des photos d'une galerie : une par une, nouvel essai, reprise après actualisation, pas de doublon, aperçu
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const recus = [];          // noms d'origine reçus par le faux serveur
const galerie = [];        // { nom (nom serveur), jpeg (Buffer|null) }
let index = { v: 1, p: {} }; let nbPutIndex = 0;
const reglage = { delai: 0, echecs: {} };
const PAGE = `<!doctype html><meta charset="utf-8"><body><div id="galTabBody"></div><input id="galFiles" type="file"><script>
window.__toasts=[];window.agToast=m=>window.__toasts.push(m);window.agConfirm=async()=>true;window.agEsc=s=>String(s).replace(/[&<>"']/g,'');
window.agSheet=(id,h)=>{let e=document.getElementById(id);if(e)e.remove();e=document.createElement('div');e.id=id;e.innerHTML=h;document.body.appendChild(e);if(id==='guOpt'&&!window.__manuel)setTimeout(()=>e.querySelector('#guOptOui').click(),0)};
window.agCloseSheet=id=>{const e=document.getElementById(id);if(e)e.remove()};
window.galApiBase=()=>'';window.galPwd='mdp';window.galCurrent=null;
window.galApi=async(u,o)=>{o=o||{};const h={'x-admin-password':'mdp'};if(o.json)h['Content-Type']='application/json';const r=await fetch(u,{method:o.method||'GET',headers:h,body:o.json?JSON.stringify(o.json):undefined});return r.json()};
</script><script src="/galerie-envoi.js"></script></body>`;
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  const json = (o, c) => { r.writeHead(c || 200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  if (u === '/galerie-envoi.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(fs.readFileSync(path.join(ROOT, u))); }
  if (q.method === 'GET' && /\/photos$/.test(u)) return json({ photos: galerie.map(x => x.nom) });
  if (/\/empreintes$/.test(u)) {
    if (q.method === 'GET') return json(index);
    const bufs = []; q.on('data', d => bufs.push(d)); return q.on('end', () => { index = JSON.parse(Buffer.concat(bufs).toString()); nbPutIndex++; json({ ok: true }); });
  }
  const mi = u.match(/\/image\/([^/]+)$/);
  if (mi) { const x = galerie.find(g => g.nom === decodeURIComponent(mi[1])); if (!x || !x.jpeg) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': 'image/jpeg' }); return r.end(x.jpeg); }
  if (q.method === 'POST' && /\/photos$/.test(u)) {
    const bufs = []; q.on('data', d => bufs.push(d)); q.on('end', () => {
      const corps = Buffer.concat(bufs).toString('latin1'); const m = corps.match(/filename="([^"]+)"/); const nom = m ? m[1] : '?';
      if (reglage.echecs[nom] > 0) { reglage.echecs[nom]--; return json({ error: 'panne' }, 500); }
      const d0 = corps.indexOf('\r\n\r\n') + 4, d1 = corps.lastIndexOf('\r\n--');
      const nomServeur = '17000000' + String(galerie.length).padStart(3, '0') + '-abc123-' + nom.replace(/[^\w.\-]/g, '_');
      recus.push(nom); galerie.push({ nom: nomServeur, jpeg: Buffer.from(corps.slice(d0, d1), 'latin1') });
      setTimeout(() => { try { json({ ok: true, nb: 1, erreurs: [], fichiers: [nomServeur] }); } catch (e) {} }, reglage.delai);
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
  const fichiers = (p, noms) => p.evaluate(n => { window.__f = n.map(x => new File([new Uint8Array(2000).fill(x.charCodeAt(0))], x, { type: 'image/jpeg', lastModified: 1 })); return window.guAjouter ? 1 : 0; }, noms);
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
  // Détail en direct : ça bouge chaque seconde, même quand on attend le serveur
  reglage.delai = 700;
  await p.waitForFunction(() => /2\. Le serveur fabrique les miniatures/.test(document.querySelector('.gu-detail').innerText), null, { timeout: 5000 });
  t('détail : on voit que c\'est le serveur qui travaille', true);
  await p.waitForFunction(() => /Reste environ .*par photo/.test(document.querySelector('.gu-detail').innerText), null, { timeout: 8000 });
  t('détail : temps restant et cause de la lenteur', (await p.textContent('.gu-detail')).includes('Le plus long : le serveur'));
  t('journal : chaque étape est notée', /départ/.test(await p.textContent('#guJournal')) && /enregistrée \(envoi/.test(await p.textContent('#guJournal')));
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
  // 7) DOUBLONS : photos déjà présentes (anciennes, sans empreinte) et doublons dans le même lot
  recus.length = 0; galerie.length = 0; index = { v: 1, p: {} }; reglage.delai = 0;
  const jpegs = await p.evaluate(async () => {
    const faire = (w, h, dessin, q) => new Promise(ok => { const c = document.createElement('canvas'); c.width = w; c.height = h; dessin(c.getContext('2d'), w, h); c.toBlob(b => b.arrayBuffer().then(ab => ok(Array.from(new Uint8Array(ab)))), 'image/jpeg', q || 0.9); });
    const A = (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#111'); g.addColorStop(1, '#eee'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const B = (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#eee'); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const C = (x, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#000'; x.fillRect(i * w / 8, j * h / 8, w / 8, h / 8); } };
    return { A: await faire(160, 120, A), A2: await faire(80, 60, A, 0.6), B: await faire(160, 120, B), C: await faire(160, 120, C) };
  });
  galerie.push({ nom: '1700000001-abc123-a.jpg', jpeg: Buffer.from(jpegs.A) });   // ancienne photo, sans empreinte enregistrée
  const donner = (noms) => p.evaluate(({ noms, jpegs }) => { window.__f = noms.map(([n, k]) => new File([new Uint8Array(jpegs[k])], n, { type: 'image/jpeg', lastModified: 5 })); }, { noms, jpegs });
  await donner([['a.jpg', 'A'], ['b.jpg', 'B'], ['c.jpg', 'C'], ['b2.jpg', 'B']]);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.waitForSelector('#guDup', { timeout: 15000 });
  t('fenêtre des doublons ouverte automatiquement', true);
  t('seules b.jpg et c.jpg sont envoyées', recus.sort().join() === 'b.jpg,c.jpg');
  const lignes = await p.$$eval('.gu-dl', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  t('2 doublons proposés', lignes.length === 2);
  t('a.jpg : existe déjà dans la galerie', lignes.some(l => l.includes('a.jpg') && /Même nom|Très ressemblante|Identique/.test(l)));
  t('b2.jpg : identique (certain) à b.jpg du même lot', lignes.some(l => l.includes('b2.jpg') && l.includes('Identique (certain)')));
  t('boutons grisés tant que rien n\'est coché', await p.$eval('.btn-danger', e => e.disabled));
  await p.evaluate(() => guDupCocher('tout'));
  t('tout cocher : 2 cochées', (await p.textContent('#guDupN')).trim().startsWith('2 coch'));
  await p.evaluate(() => guDupCocher('rien'));
  await p.evaluate(() => guDupBascule(0));
  t('une seule cochée', (await p.textContent('#guDupN')).trim().startsWith('1 coch'));
  await p.evaluate(() => guDupCocher('tout'));
  await p.evaluate(() => guDupRetirer());
  t('retirées : plus de fenêtre, rien d\'envoyé de plus', await p.$('#guDup') === null && recus.length === 2);
  t('liste d\'attente vide', await p.evaluate(() => GU.items.length === 0));
  t('empreintes enregistrées sur le serveur', nbPutIndex >= 1 && Object.values(index.p).some(e => e.h && e.h.length === 64));
  t('ancienne photo a reçu une empreinte visuelle', Object.values(index.p).some(e => e.n === 'a.jpg' && e.d && e.d.length === 16));
  // nouveau lot : b.jpg (déjà envoyée) et a2.jpg (version réduite de A) + c2.jpg nouvelle image différente
  await donner([['b.jpg', 'B'], ['a2.jpg', 'A2']]);
  await p.evaluate(() => guAjouter('C1', window.__f));
  await p.waitForSelector('#guDup', { timeout: 15000 });
  const l2 = await p.$$eval('.gu-dl', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  t('b.jpg déjà envoyée : identique certain', l2.some(l => l.includes('b.jpg') && l.includes('Identique (certain)')));
  t('a2.jpg : version réduite reconnue comme très ressemblante', l2.some(l => l.includes('a2.jpg') && l.includes('Très ressemblante')));
  t('rien envoyé sans décision', recus.length === 2);
  // on garde a2.jpg (ce n'est pas un doublon) et on retire b.jpg
  await p.evaluate(() => { GU.dupCoche.clear(); GU.dupLignes.forEach(l => { if (l.it.name === 'a2.jpg') GU.dupCoche.add(l.it.id); }); guDupGarder(); });
  await new Promise(r => setTimeout(r, 1200));
  t('« Garder » : a2.jpg est envoyée', recus.includes('a2.jpg'));
  t('b.jpg reste en attente de décision', await p.evaluate(() => GU.items.filter(x => x.status === 'doublon' && x.name === 'b.jpg').length === 1));
  await p.evaluate(() => { guDoublons(); });
  await p.waitForSelector('.gu-dl');
  await p.evaluate(() => { guDupCocher('tout'); guDupRetirer(); });
  await new Promise(r => setTimeout(r, 500));
  t('b.jpg retirée : jamais envoyée deux fois', recus.filter(x => x === 'b.jpg').length === 1 && await p.evaluate(() => GU.items.length === 0));
  // 8) choix avant l'envoi : rien ne part sans « Envoyer », et seules les cases cochées sont faites
  await p.evaluate(() => { window.__manuel = true; window.__gv = []; window.__gt = []; window.gvLancer = c => window.__gv.push(c); window.gtLancer = c => window.__gt.push(c); });
  const choisir = async (noms) => { await donner(noms); await p.evaluate(() => { guAjouter('C2', window.__f); }); await p.waitForSelector('#guOptOui'); };
  recus.length = 0;
  await choisir([['z1.jpg', 'B']]);
  t('de base, les 3 cases sont cochées', (await p.$$eval('#guOpt input', l => l.map(x => x.checked).join())) === 'true,true,true');
  await p.click('#guOptNon'); await new Promise(r => setTimeout(r, 500));
  t('« Annuler » : rien n\'est envoyé', recus.length === 0 && await p.evaluate(() => GU.items.length === 0));
  await choisir([['z2.jpg', 'B']]);
  await p.uncheck('#guOpt_doublons'); await p.uncheck('#guOpt_visages'); await p.uncheck('#guOpt_tri'); await p.click('#guOptOui');
  await new Promise(r => setTimeout(r, 4000));
  t('rien de coché : envoi direct, aucune analyse', recus.join() === 'z2.jpg' && await p.$('#guDup') === null && await p.evaluate(() => window.__gv.length === 0 && window.__gt.length === 0));
  await choisir([['z3.jpg', 'C']]);
  t('à l\'envoi suivant, tout est de nouveau coché', (await p.$$eval('#guOpt input', l => l.map(x => x.checked).join())) === 'true,true,true');
  await p.uncheck('#guOpt_doublons'); await p.click('#guOptOui');
  await new Promise(r => setTimeout(r, 4000));
  t('visages et tri cochés : les deux se lancent', await p.evaluate(() => window.__gv.join() === 'C2' && window.__gt.join() === 'C2'));
  t('aucune erreur JS', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
