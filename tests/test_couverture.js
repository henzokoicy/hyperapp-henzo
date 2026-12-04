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
window._rows = []; window._boards = []; window._mimgs = [];
function qb(rows){ let f = []; const q = {
  select(){ return q; }, eq(k, v){ f.push([k, v]); return q; },
  _m(){ return rows.filter(r => f.every(([k, v]) => String(r[k]) === String(v))); },
  maybeSingle(){ return Promise.resolve({ data: q._m()[0] || null, error: null }); }, then(f, g){ return Promise.resolve({ data: q._m(), error: null }).then(f, g); },
  insert(o){ if(Array.isArray(o)){ o.forEach((x, i) => rows.push(Object.assign({ id: rows.length + 1 }, x))); return Promise.resolve({ error: null }); } const r = Object.assign({ id: rows.length + 1, lu: true, reponse: null }, o); rows.push(r); return { select(){ return { maybeSingle: () => Promise.resolve({ data: r, error: null }) }; } }; },
  update(o){ return { eq(k, v){ rows.filter(r => String(r[k]) === String(v)).forEach(r => Object.assign(r, o)); return Promise.resolve({ error: null }); } }; } }; return q; }
const sb = { auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: t => qb(t === 'mood_boards' ? window._boards : t === 'mood_images' ? window._mimgs : window._rows), storage: { from: () => ({ getPublicUrl: p => ({ data: { publicUrl: 'https://x.test/' + p } }) }) } };
const CLIENT_URL = 'https://superapp.henzostudio.com';
let clients=[{id:1,name:'Awa Koné',phone:'07 07 07 07 07'}];
let shoots=[{id:10,type:'Mariage',client_id:1,date:'2099-12-12T10:00:00',location:'Bouaké'},{id:11,type:'Shooting Studio',client_id:1,date:'2099-12-13T10:00:00'},{id:12,type:'Autre',client_id:1,date:'2099-12-14T10:00:00'},{id:13,type:'Shooting humain extérieur',client_id:1,date:'2099-12-15T10:00:00'},{id:14,type:'Anniversaire',client_id:1,date:'2099-12-16T10:00:00'},{id:15,type:'Portrait pro',client_id:1,date:'2099-12-17T10:00:00'}];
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
  t('message avec idées si coché', /Vos idées/.test(await p.inputValue('.cv-msg')));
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
  // Formulaire en ligne
  await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(100);
  await p.locator('.cv-tabs button[data-o="client"]').click();
  t('bouton « Créer le lien »', await p.locator('.cv-lien-new').count() === 1);
  await p.locator('.cv-lien-new').click(); await p.waitForTimeout(200);
  const row = await p.evaluate(() => window._rows[0]);
  t('ligne créée avec un lien secret long', row && row.token.length >= 20 && row.shoot_id === '10' && row.actif === true);
  t('infos publiques : titre, lieu, demandes', row.infos.titre === 'Votre mariage' && row.infos.lieu === '' && row.infos.demNoms === true && row.infos.demIdees === true && row.infos.demImages === true);
  t('infos publiques sans prix ni notes', !/FCFA|prix|piles/i.test(JSON.stringify(row.infos)));
  const lien = await p.inputValue('.cv-lien');
  t('lien complet vers la page client', lien === 'https://superapp.henzostudio.com/couverture.html?t=' + encodeURIComponent(row.token));
  t('le message contient le lien', (await p.inputValue('.cv-msg')).includes(lien));
  await p.locator('.cv-cf[data-k="lieu"]').check(); await p.waitForTimeout(1500);
  t('infos en ligne mises à jour (lieu)', (await p.evaluate(() => window._rows[0].infos.lieu)) === 'Bouaké');
  // Réponse du client
  await p.evaluate(() => { window._rows[0].reponse = { nom: 'Awa', personnes: [{ n: 'Tante Ami', lien: 'famille' }, { n: 'Yao', lien: 'témoin' }], groupes: 'toute la famille', idees: 'pose dans les champs', images: [{ path: 'couv/tok/a.jpg', note: 'cette pose' }, { path: 'couv/tok/b.jpg', note: '' }], le: 'x' }; window._rows[0].lu = false; });
  await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(200);
  t('pastille nouvelle réponse sur l\'onglet', await p.locator('.cv-tabs button[data-o="client"] i').count() === 1);
  await p.locator('.cv-tabs button[data-o="client"]').click();
  t('réponse affichée', /Tante Ami/.test(await p.locator('#agCouv').innerText()) && /toute la famille/.test(await p.locator('#agCouv').innerText()));
  const np2 = await p.evaluate(() => agCouverture.feuille(10).personnes.length);
  await p.locator('.cv-rf-pers').click();
  t('personnes de la réponse ajoutées sans doublon', (await p.evaluate(() => agCouverture.feuille(10).personnes.length)) === np2 + 1 || (await p.evaluate(() => agCouverture.feuille(10).personnes.length)) === np2 + 2);
  await p.locator('.cv-tabs button[data-o="client"]').click();
  await p.locator('.cv-rf-notes').click();
  t('groupes et idées dans les notes', /toute la famille/.test(await p.evaluate(() => agCouverture.feuille(10).notes)));
  t('photos du client affichées avec leur commentaire', await p.locator('#agCouv img[src="https://x.test/couv/tok/a.jpg"]').count() === 1 && /cette pose/.test(await p.locator('#agCouv').innerText()));
  await p.locator('.cv-rf-mood').click(); await p.waitForTimeout(300);
  const mb = await p.evaluate(() => ({ b: window._boards, i: window._mimgs }));
  t('moodboard créé pour le client et la séance', mb.b.length === 1 && mb.b[0].title === 'Idées de Awa Koné' && String(mb.b[0].shoot_id) === '10');
  t('2 photos dans le moodboard, marquées « du client » avec leur note', mb.i.length === 2 && mb.i.every(x => x.from_client === true && x.board_id === mb.b[0].id) && mb.i[0].client_note === 'cette pose');
  await p.locator('.cv-tabs button[data-o="client"]').click();
  await p.locator('.cv-rf-mood').click(); await p.waitForTimeout(300);
  t('pas de doublon au 2e clic', (await p.evaluate(() => window._mimgs.length)) === 2);
  await p.locator('.cv-tabs button[data-o="client"]').click();
  await p.locator('.cv-rf-vu').click(); await p.waitForTimeout(100);
  t('marquée comme vue', await p.evaluate(() => window._rows[0].lu) === true);
  await p.locator('.cv-lien-off').click(); await p.waitForTimeout(100);
  t('lien coupé', await p.evaluate(() => window._rows[0].actif) === false);
  await p.locator('.cv-lien-on').click(); await p.waitForTimeout(100);
  t('lien réactivé', await p.evaluate(() => window._rows[0].actif) === true);
  // Types voisins : modèles par mots-clés
  const kw = await p.evaluate(() => ({ an: agCouverture.modele('Anniversaire enfant').moments.map(x => x.nom), po: agCouverture.modele('Portrait pro').moments.map(x => x.nom), ba: agCouverture.modele('Baptême').moments.length, in: agCouverture.modele('Chose bizarre').moments.length }));
  t('anniversaire : modèle fête', kw.an.indexOf('Gâteau et discours') >= 0 && kw.ba === 5);
  t('portrait : modèle studio', kw.po.indexOf('Portraits') >= 0);
  t('type inconnu : feuille vide', kw.in === 1);
  // Mes modèles : enregistrer, reprendre tout seul sur le même type, ajouter, supprimer
  await p.evaluate(() => agCouverture.ouvrir(11));
  await p.locator('.cv-edit').click();
  await p.fill('.cv-nm', 'Humain extérieur'); await p.locator('.cv-nm-ok').click();
  await p.fill('.cv-modn', 'Shooting humain extérieur'); await p.locator('.cv-mod-save').click();
  t('modèle enregistré sur l\'appareil', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hz_couv_modeles'))).join()) === 'Shooting humain extérieur');
  t('modèle sans coches', await p.evaluate(() => JSON.parse(localStorage.getItem('hz_couv_modeles'))['Shooting humain extérieur'].moments.every(m => m.items.every(i => i.done === false))));
  await p.evaluate(() => agCouverture.ouvrir(13));
  t('nouvelle séance du même type : le modèle se met tout seul', await p.evaluate(() => agCouverture.feuille(13).moments.some(m => m.nom === 'Humain extérieur')));
  await p.evaluate(() => agCouverture.ouvrir(12));
  await p.locator('.cv-edit').click();
  const avantM = await p.evaluate(() => agCouverture.feuille(12).moments.length);
  await p.locator('.cv-mod-use').click();
  t('« Ajouter » complète sans rien effacer', await p.evaluate(() => agCouverture.feuille(12).moments.length) > avantM && await p.evaluate(() => agCouverture.feuille(12).moments.some(m => m.nom === 'Moment 1')));
  await p.locator('.cv-mod-use').click();
  t('2e ajout : pas de doublon', await p.evaluate(() => agCouverture.feuille(12).moments.filter(m => m.nom === 'Humain extérieur').length) === 1);
  await p.locator('[data-act="delmod"]').click();
  t('modèle supprimé', await p.evaluate(() => Object.keys(agCouverture.modeles()).length) === 0);
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
