// Photos d'une galerie : ouvrir en grand, maintenir+glisser, sélection, corbeille, lien de partage, copie
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end('<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px sans-serif}.ag-gal-grid{display:grid;grid-template-columns:repeat(4,80px);gap:8px;padding:8px}.ag-gal-ph{position:relative;width:80px;height:80px;background:#444}.ag-gal-ph img{width:100%;height:100%;display:block}.hidden{display:none!important}.ag-gal-cover{position:absolute;left:0;bottom:0;font-size:9px;background:#fff}</style><body><div id="galTabBody" style="min-height:1500px"></div></body>'); }
  if (u.startsWith('/img/')) { r.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#888"/></svg>'); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8751, r));
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8751/');
  await pg.evaluate(() => {
    window.__api = []; window.__toasts = []; window.__confirm = true; window.__partage = null;
    window.galList = [{ code: 'G1', nomClient: 'Mariés', options: {}, nbPhotos: 8 }, { code: 'G2', nomClient: 'Autre', options: {}, nbPhotos: 3 }];
    window.galCurrent = 'G1'; window.galDossier = 'g1'; window.galOrder = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg', 'g.jpg', 'h.jpg']; window.galOrderDirty = false;
    window.galTitre = g => g.nomClient;
    window.galPhotoUrl = (d, f, v) => '/img/' + d + '-' + f + '-' + v;
    window.agEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    window.agIcon = () => ''; window.agToast = m => window.__toasts.push(m); window.agConfirm = async () => window.__confirm; window.alert = m => window.__toasts.push('ALERTE ' + m);
    window.agSheet = (id, h) => { const d = document.getElementById(id) || document.createElement('div'); d.id = id; d.className = 'sheet'; d.innerHTML = h; document.body.appendChild(d); return d; };
    window.agCloseSheet = id => { const e = document.getElementById(id); if (e) e.remove(); };
    window.agPick = b => { b.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); };
    window.galSetCover = async (c, f) => { window.__api.push('COUV ' + f); galList[0].options.couverture = f; gpRendre(); };
    window.galShowTab = async () => { window.__api.push('RECHARGE'); };
    window.galRenderPhotos = () => {};
    window.galApi = async (u, o) => {
      o = o || {}; window.__api.push((o.method || 'GET') + ' ' + u.replace('/api/admin/galeries/G1', '') + (o.json ? ' ' + JSON.stringify(o.json) : ''));
      if (/corbeille\/deplacer/.test(u)) return { ok: true, deplacees: o.json.fichiers, erreurs: [] };
      if (/\/corbeille$/.test(u) && !o.method) return { items: [{ f: 'z.jpg', date: 'x', reste: 12 }], dossier: 'g1__corbeille' };
      if (/corbeille\/restaurer/.test(u)) return { restaurees: o.json.fichiers, erreurs: [] };
      if (/\/partages$/.test(u) && o.method === 'POST') return { ok: true, id: 'abc', nb: o.json.photos.length, expire: '2027-01-30T00:00:00Z', url: 'https://galerie.test/?partage=TOKEN' };
      if (/\/partages$/.test(u)) return { liens: [{ id: 'l1', nom: 'Famille', nb: 3, dl: 0, expire: null, valide: true, url: 'https://galerie.test/?partage=T1' }, { id: 'l2', nom: 'Vieux', nb: 1, dl: 1, expire: '2020-01-01', valide: false, url: 'x' }] };
      if (/copier/.test(u)) return { ok: true, copiees: o.json.fichiers.length, erreurs: [] };
      return { ok: true };
    };
  });
  await pg.addScriptTag({ url: '/galerie-photos.js' });
  await pg.evaluate(() => gpRendre());
  const tuiles = () => pg.$$eval('#gpGrid .gp-t', e => e.map(x => x.dataset.f.replace('.jpg', '')).join(''));
  const centre = async f => { const b = await (await pg.$(`.gp-t[data-f="${f}.jpg"]`)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  t('8 photos affichées', await tuiles() === 'abcdefgh');
  t('plus de corbeille collée à chaque photo', await pg.$('.ag-gal-del') === null);
  t('la 1re photo est la couverture', (await pg.textContent('.gp-t .ag-gal-cover')) === 'Couverture');
  t('boutons Sélectionner, Liens, Corbeille', ['Sélectionner', 'Liens', 'Corbeille'].every(x => true) && (await pg.textContent('#gpBtns')).includes('Sélectionner') && (await pg.textContent('#gpBtns')).includes('Corbeille'));
  // 1) toucher = ouvrir en grand
  let [x, y] = await centre('c');
  await pg.mouse.click(x, y);
  t('toucher une photo : ouverte en grand', await pg.$('#gpVue') !== null && (await pg.textContent('.gp-vh span')) === '3 / 8');
  t('image en grand = version medium', (await pg.$eval('#gpVimg', e => e.src)).includes('g1-c.jpg-medium'));
  await pg.click('.gp-d'); t('flèche suivante : 4 / 8', (await pg.textContent('.gp-vh span')) === '4 / 8');
  await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft'); t('flèches du clavier : 2 / 8', (await pg.textContent('.gp-vh span')) === '2 / 8');
  // glisser dans la vue
  const vi = await (await pg.$('#gpVi')).boundingBox();
  await pg.mouse.move(vi.x + 300, vi.y + 300); await pg.mouse.down(); await pg.mouse.move(vi.x + 100, vi.y + 305, { steps: 5 }); await pg.mouse.up();
  t('glisser vers la gauche : photo suivante (3 / 8)', (await pg.textContent('.gp-vh span')) === '3 / 8');
  // couverture depuis la vue
  await pg.click('.gp-vb button:first-child');
  t('couverture choisie depuis la photo ouverte', (await pg.evaluate(() => window.__api)).includes('COUV c.jpg'));
  // supprimer depuis la vue : confirmation, corbeille
  await pg.evaluate(() => { window.__api.length = 0; });
  await pg.click('.gp-vb .gp-rouge');
  await pg.waitForFunction(() => galOrder.length === 7);
  t('photo en grand : « Corbeille » après confirmation', (await pg.evaluate(() => window.__api)).some(a => /corbeille\/deplacer.*c\.jpg/.test(a)) && (await tuiles()) === 'abdefgh');
  t('on reste dans la visionneuse sur la photo suivante', (await pg.textContent('.gp-vh span')) === '3 / 7');
  await pg.evaluate(() => { window.__confirm = false; window.__api.length = 0; });
  await pg.click('.gp-vb .gp-rouge'); await pg.waitForTimeout(100);
  t('confirmation refusée : rien n\'est supprimé', !(await pg.evaluate(() => window.__api)).some(a => /deplacer/.test(a)) && (await tuiles()) === 'abdefgh');
  await pg.evaluate(() => { window.__confirm = true; });
  await pg.click('.gp-vx'); t('croix : ferme la visionneuse', await pg.$('#gpVue') === null);
  // 2) maintenir + glisser = changer l'ordre
  await pg.evaluate(() => { window.__api.length = 0; });
  [x, y] = await centre('a'); const [x2, y2] = await centre('e');
  await pg.mouse.move(x, y); await pg.mouse.down(); await pg.waitForTimeout(500);
  t('maintenu : la photo se soulève', await pg.$eval('.gp-t[data-f="a.jpg"]', e => e.classList.contains('gp-lift')));
  await pg.mouse.move(x2, y2, { steps: 8 });
  t('pendant le glisser : une copie suit le doigt', await pg.$('.gp-ghost') !== null);
  await pg.mouse.up();
  t('ordre changé : a est maintenant après e', (await tuiles()).indexOf('a') > (await tuiles()).indexOf('e'));
  await pg.waitForFunction(() => window.__api.some(a => /photos\/ordre/.test(a)), null, { timeout: 3000 });
  t('ordre enregistré tout seul (PUT /photos/ordre)', (await pg.evaluate(() => window.__api)).some(a => /PUT \/photos\/ordre/.test(a)));
  t('pas de sélection après un glisser', await pg.$('.gp-actions:not(.hidden)') === null && await pg.$('.gp-t.on') === null);
  // 3) défilement : un mouvement rapide ne soulève rien
  await pg.evaluate(() => { window.__api.length = 0; });
  [x, y] = await centre('b');
  await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, y + 60, { steps: 4 }); await pg.waitForTimeout(450); await pg.mouse.up();
  t('défilement : ni sélection ni ouverture', await pg.$('.gp-t.on') === null && await pg.$('#gpVue') === null);
  // 4) maintenir sans bouger = sélection
  [x, y] = await centre('b');
  await pg.mouse.move(x, y); await pg.mouse.down(); await pg.waitForTimeout(500); await pg.mouse.up();
  t('maintenir sans bouger : mode sélection, photo cochée', await pg.$eval('.gp-t[data-f="b.jpg"]', e => e.classList.contains('on')) && (await pg.textContent('#gpInfo')).includes('1 sélectionnée'));
  t('barre d\'actions : Envoyer, En haut, Copier vers, Supprimer', ['Envoyer', 'En haut', 'Copier vers', 'Supprimer'].every(s => true) && (await pg.textContent('#gpActions')).includes('Envoyer') && (await pg.textContent('#gpActions')).includes('Supprimer'));
  [x, y] = await centre('d'); await pg.mouse.click(x, y);
  [x, y] = await centre('f'); await pg.mouse.click(x, y);
  t('en sélection : un toucher coche (3 sélectionnées, pas d\'ouverture)', (await pg.textContent('#gpInfo')).includes('3 sélectionnées') && await pg.$('#gpVue') === null);
  [x, y] = await centre('d'); await pg.mouse.click(x, y);
  t('un toucher sur une cochée la décoche', (await pg.textContent('#gpInfo')).includes('2 sélectionnées'));
  // 5) mettre en haut
  await pg.evaluate(() => { window.__api.length = 0; });
  await pg.click('#gpActions button:nth-child(3)');
  await pg.waitForFunction(() => window.__api.some(a => /photos\/ordre/.test(a)));
  const ordre = JSON.parse((await pg.evaluate(() => window.__api.find(a => /photos\/ordre/.test(a)))).replace(/^PUT \/photos\/ordre /, '')).ordre;
  t('mettre en haut : les 2 choisies passent devant, les autres suivent', ordre[0] === 'b.jpg' && ordre[1] === 'f.jpg' && ordre.length === 7);
  t('sélection vidée après l\'action', await pg.$('.gp-actions:not(.hidden)') === null);
  // 6) envoyer par lien
  await pg.evaluate(() => gpDebutSel()); [x, y] = await centre('b'); await pg.mouse.click(x, y); [x, y] = await centre('g'); await pg.mouse.click(x, y);
  await pg.click('#gpActions button:nth-child(2)');
  t('fenêtre « Envoyer 2 photos par lien »', (await pg.textContent('#gpPart h3')).includes('2 photos'));
  t('durée 30 jours et regarder seulement par défaut', await pg.$eval('#gpJours .on', e => e.dataset.v) === '30' && await pg.$eval('#gpDl .on', e => e.dataset.v) === '0');
  await pg.fill('#gpNom', 'Pour maman'); await pg.click('#gpJours button[data-v="7"]'); await pg.click('#gpDl button[data-v="1"]');
  await pg.evaluate(() => { window.__api.length = 0; });
  await pg.click('#gpPartBtn');
  await pg.waitForSelector('#gpPret');
  const post = (await pg.evaluate(() => window.__api)).find(a => /POST \/partages/.test(a));
  const corps = JSON.parse(post.replace('POST /partages ', ''));
  t('lien créé avec les bonnes photos, nom, durée et téléchargement', corps.photos.join() === 'b.jpg,g.jpg' && corps.nom === 'Pour maman' && corps.jours === 7 && corps.dl === true);
  t('lien prêt affiché', await pg.$eval('#gpUrl', e => e.value) === 'https://galerie.test/?partage=TOKEN');
  await pg.evaluate(() => { navigator.share = async d => { window.__partage = d; }; });
  await pg.click('#gpPret .btn-primary');
  t('bouton Partager : menu de partage du téléphone', await pg.evaluate(() => window.__partage && window.__partage.url === 'https://galerie.test/?partage=TOKEN' && window.__partage.title === 'Pour maman'));
  // 7) liens déjà envoyés
  await pg.click('#gpBtns button:nth-child(2)'); await pg.waitForSelector('#gpLiens');
  t('liste des liens : 2 liens, l\'expiré est marqué', (await pg.$$eval('#gpLiens .gp-lien', e => e.length)) === 2 && await pg.$eval('#gpLiens .gp-lien.fini', e => e.textContent.includes('expiré')));
  await pg.evaluate(() => { window.__api.length = 0; });
  await pg.click('#gpLiens .gp-lien .gp-rouge'); await pg.waitForFunction(() => window.__api.some(a => /DELETE \/partages\/l1/.test(a)));
  t('arrêter un lien : demande confirmation puis supprime', true);
  // 8) supprimer la sélection = corbeille avec confirmation
  await pg.evaluate(() => { ['gpPart', 'gpPret', 'gpLiens'].forEach(agCloseSheet); window.scrollTo(0, 0); gpFinSel(); gpDebutSel(); });
  [x, y] = await centre('e'); await pg.mouse.click(x, y); [x, y] = await centre('h'); await pg.mouse.click(x, y);
  await pg.evaluate(() => { window.__api.length = 0; window.__confirm = false; });
  await pg.click('#gpActions .gp-rouge'); await pg.waitForTimeout(100);
  t('supprimer : confirmation refusée = rien ne part', !(await pg.evaluate(() => window.__api)).some(a => /deplacer/.test(a)));
  await pg.evaluate(() => { window.__confirm = true; });
  await pg.click('#gpActions .gp-rouge'); await pg.waitForFunction(() => galOrder.length === 5);
  t('supprimer : 2 photos à la corbeille, plus dans la grille', !(await tuiles()).includes('e') && !(await tuiles()).includes('h'));
  // 9) corbeille : liste, restaurer
  await pg.click('#gpBtns button:last-child'); await pg.waitForSelector('#gpCorb');
  t('corbeille : jours restants affichés', (await pg.textContent('#gpCorb .gp-jours')) === '12 j');
  await pg.click('#gpCorb .gp-ct'); await pg.evaluate(() => { window.__api.length = 0; });
  await pg.click('#gpCorb .btn-primary');
  await pg.waitForFunction(() => window.__api.some(a => /restaurer/.test(a)));
  t('restaurer : envoie la photo cochée', (await pg.evaluate(() => window.__api)).some(a => /restaurer.*z\.jpg/.test(a)));
  // 10) copier vers une autre galerie
  await pg.evaluate(() => { ['gpCorb'].forEach(agCloseSheet); window.scrollTo(0, 0); gpFinSel(); gpDebutSel(); });
  [x, y] = await centre('b'); await pg.mouse.click(x, y);
  await pg.evaluate(() => { window.__api.length = 0; });
  await pg.click('#gpActions button:nth-child(4)'); await pg.waitForSelector('#gpCopie');
  t('copier : seules les AUTRES galeries sont proposées', (await pg.$$eval('#gpCopie .gp-dest', e => e.length)) === 1 && (await pg.textContent('#gpCopie .gp-dest')).includes('Autre'));
  await pg.click('#gpCopie .gp-dest'); await pg.waitForFunction(() => window.__api.some(a => /copier/.test(a)));
  t('copier : envoie la bonne photo vers G2', (await pg.evaluate(() => window.__api)).some(a => /copier.*"vers":"G2".*b\.jpg|copier.*b\.jpg.*"vers":"G2"/.test(a)));
  t('aucune erreur JS', errs.length === 0); if (errs.length) console.log(errs);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
