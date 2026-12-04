// Couverture d'une séance : modèles par type, cases, personnes, poses, mode Jour J, mémoire.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
const sb = { auth: { getUser: async () => ({ data: { user: null } }) } };
let clients=[{id:1,name:'Awa Koné',phone:'07 07 07 07 07'}];
let shoots=[{id:10,type:'Mariage',client_id:1,date:'2099-12-12T10:00:00',location:'Bouaké'},{id:11,type:'Shooting Studio',client_id:1,date:'2099-12-13T10:00:00'},{id:12,type:'Autre',client_id:1,date:'2099-12-14T10:00:00'}];
</script><script src="/couverture.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/couverture.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/couverture.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(500);
  // Modèles
  const m = await p.evaluate(() => ({ mar: agCouverture.modele('Mariage'), dot: agCouverture.modele('Dot'), stu: agCouverture.modele('Shooting Studio'), ext: agCouverture.modele('Shoot Extérieur'), aut: agCouverture.modele('Autre') }));
  t('mariage : 6 moments et des personnes', m.mar.moments.length === 6 && m.mar.personnes.length >= 5);
  t('dot : moment « Remise de la dot »', m.dot.moments.some(x => x.nom === 'Remise de la dot'));
  t('studio et extérieur : des moments', m.stu.moments.length >= 3 && m.ext.moments.length >= 3);
  t('autre : un moment vide à remplir', m.aut.moments.length === 1 && m.aut.moments[0].items.length === 0);
  // Ouverture
  await p.evaluate(() => agCouverture.ouvrir(10));
  t('feuille ouverte avec le nom du client', /Awa Koné/.test(await p.locator('#agCouv').innerText()));
  t('marquée privée', /pour moi seul/i.test(await p.locator('#agCouv').innerText()));
  const tot = await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total);
  t('total de photos calculé', tot > 15);
  // Cocher
  await p.locator('#agCouv .cv-it').first().click();
  t('une photo cochée', (await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).fait)) === 1);
  t('mémorisé sur l\'appareil', await p.evaluate(() => JSON.parse(localStorage.getItem('hz_couv'))['10'].moments[0].items[0].done) === true);
  await p.locator('#agCouv .cv-it').first().click();
  t('on peut décocher', (await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).fait)) === 0);
  // Personnes
  await p.locator('.cv-tabs button[data-o="personnes"]').click();
  const np = await p.locator('#agCouv .cv-pers').count();
  await p.fill('.cv-pn', 'Maman d\'Awa'); await p.fill('.cv-pl', 'famille'); await p.locator('.cv-pn-ok').click();
  t('personne ajoutée', await p.locator('#agCouv .cv-pers').count() === np + 1);
  await p.locator('#agCouv .cv-pers').first().click();
  t('personne cochée', await p.evaluate(() => agCouverture.feuille(10).personnes[0].done) === true);
  // Poses et notes
  await p.locator('.cv-tabs button[data-o="poses"]').click();
  await p.fill('.cv-no', 'Pose dos à dos'); await p.locator('.cv-no-ok').click();
  t('pose ajoutée', await p.evaluate(() => agCouverture.feuille(10).poses.some(x => x.t === 'Pose dos à dos')));
  await p.fill('.cv-notes', 'Penser aux piles'); await p.waitForTimeout(100);
  t('notes gardées', await p.evaluate(() => agCouverture.feuille(10).notes) === 'Penser aux piles');
  // Modifier : ajouter un moment, retirer une photo
  await p.locator('.cv-tabs button[data-o="moments"]').click();
  await p.locator('.cv-edit').click();
  await p.fill('.cv-nm', 'Cocktail'); await p.locator('.cv-nm-ok').click();
  t('moment ajouté', await p.evaluate(() => agCouverture.feuille(10).moments.some(x => x.nom === 'Cocktail')));
  const avant = await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total);
  await p.locator('.cv-it .cv-del').first().click();
  t('photo retirée', (await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total)) === avant - 1);
  await p.locator('.cv-edit').click();
  // Jour J
  await p.locator('.cv-jour').click();
  t('mode Jour J : une photo à la fois', await p.locator('.cv-big .n').count() === 1);
  const prem = await p.locator('.cv-big .n').innerText();
  await p.locator('.cv-skip').click();
  t('Passer change la photo', (await p.locator('.cv-big .n').innerText()) !== prem);
  await p.locator('.cv-fait').click();
  t('Fait, suivante coche la photo', (await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).fait)) === 1);
  t('personnes à ne pas rater affichées', await p.locator('.cv-pp button').count() >= 1);
  const nb = await p.locator('.cv-pp button').count();
  await p.locator('.cv-pp button').first().click();
  t('une personne cochée en Jour J disparaît', await p.locator('.cv-pp button').count() === nb - 1);
  await p.locator('.cv-tout').click();
  t('retour à toute la journée', await p.locator('.cv-tabs').count() === 1);
  // Tout faire
  await p.evaluate(() => { const f = agCouverture.feuille(10); f.moments.forEach(m => m.items.forEach(x => x.done = true)); });
  await p.locator('.cv-jour').click();
  t('message « Tout est fait »', /Tout est fait/.test(await p.locator('#agCouv').innerText()));
  // Bouton de la séance
  t('bouton Couverture sur la séance', /Couverture/.test(await p.evaluate(() => agCouverture.bouton({ id: 11 }))));
  // Séance « Autre » : feuille vide
  await p.evaluate(() => agCouverture.ouvrir(12));
  t('séance Autre : feuille vide utilisable', await p.locator('#agCouv .cv-mom').count() === 1);
  // Partie pour le client
  await p.evaluate(() => agCouverture.ouvrir(10));
  await p.locator('.cv-tabs button[data-o="client"]').click();
  let msg = await p.inputValue('.cv-msg');
  t('message : bonjour, date et lieu', /Bonjour Awa/.test(msg) && /Date : samedi 12 décembre|Date : /.test(msg) && /Lieu : Bouaké/.test(msg));
  t('message : demande des noms et des groupes', /noms des personnes/.test(msg) && /photos de groupe/.test(msg) && !/inspiration/.test(msg));
  t('message : jamais de prix ni de notes', !/FCFA|prix|Penser aux piles/i.test(msg));
  await p.fill('.cv-cf[data-k="tenue"]', 'tenue claire');
  t('message suit les choix (tenue)', /Tenue et consignes : tenue claire/.test(await p.inputValue('.cv-msg')));
  await p.locator('.cv-cf[data-k="lieu"]').uncheck();
  t('message sans lieu si décoché', !/Lieu :/.test(await p.inputValue('.cv-msg')));
  await p.locator('.cv-cf[data-k="demIdees"]').check();
  t('message avec idées si coché', /inspiration/.test(await p.inputValue('.cv-msg')));
  t('choix gardés', await p.evaluate(() => agCouverture.feuille(10).cl.tenue) === 'tenue claire');
  let url = ''; await p.evaluate(() => { window.open = u => { window._wa = u; }; });
  await p.locator('.cv-wa').click();
  url = await p.evaluate(() => window._wa);
  t('WhatsApp : numéro du client avec indicatif', /^https:\/\/wa\.me\/2250707070707\?text=/.test(url));
  const avantP = await p.evaluate(() => agCouverture.feuille(10).personnes.length);
  await p.fill('.cv-rep', '1. Maman d\'Awa - famille\n- Yao, témoin\nGrand-père Koffi\nmaman d\'awa');
  await p.locator('.cv-rep-ok').click();
  const ap = await p.evaluate(() => agCouverture.feuille(10).personnes);
  t('réponse : 2 nouvelles personnes, doublon ignoré', ap.length === avantP + 2);
  t('réponse : nom et lien séparés', ap.some(x => x.n === 'Maman d\'Awa' && x.lien === 'famille') && ap.some(x => x.n === 'Yao' && x.lien === 'témoin') && ap.some(x => x.n === 'Grand-père Koffi' && x.lien === ''));
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
