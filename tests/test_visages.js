// Visages d'une galerie : repérage, regroupement par personne, plans, envoi au serveur (vrais visages d'exemple)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><body></body>'); }
  if (u.startsWith('/img/')) { const f = path.join(__dirname, 'fixtures_visages', u.slice(5)); return fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'image/jpeg' }); r.end(d); } }); }
  const f = path.join(ROOT, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8743, r));
  const br = await chromium.launch();
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  const pg = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:8743/');
  await pg.addScriptTag({ url: '/galerie-visages.js' });
  await pg.evaluate(() => {
    window.__put = null; window.__toasts = []; window.__sheets = [];
    window.galPwd = 'mdp'; window.galApiBase = () => '';
    window.agSheet = (id, h) => { window.__sheets.push(id); }; window.agCloseSheet = () => {}; window.agToast = m => window.__toasts.push(m);
    window.agEsc = s => String(s); window.agIcon = () => '';
    window.galApi = async (u, o) => {
      if (/\/photos$/.test(u)) return { photos: ['s1.jpg', 's2.jpg', 's3.jpg', 's5.jpg', 's1.jpg'.replace('s1', 'copie')] };
      if (/\/analyse$/.test(u) && o && o.method === 'PUT') { window.__put = o.json; return { ok: true }; }
      if (/\/analyse$/.test(u)) return { personnes: [] };
      return {};
    };
    const of = window.fetch; window.fetch = (u, o) => { u = String(u); const m = u.match(/image\/([^/?]+)$/); if (m) { const n = decodeURIComponent(m[1]); return of('/img/' + (n === 'copie.jpg' ? 's1.jpg' : n.replace(/^s/, 'sample'))); } return of(u, o); };
  });
  // 1) Détection sur de vraies photos
  const r1 = await pg.evaluate(async () => {
    await gvCharger();
    const out = [];
    for (const n of ['sample1', 'sample2', 'sample3', 'sample5']) { const b = await (await fetch('/img/' + n + '.jpg')).blob(); const a = await gvPhoto(await gvImage(b)); out.push({ n, faces: a.faces.length, plan: a.plan, o: a.o, nb: a.nb, d: a.faces[0] ? a.faces[0].desc.length : 0, v: a.faces[0] ? a.faces[0].v.length : 0 }); }
    return out;
  });
  console.log(JSON.stringify(r1));
  t('au moins 3 photos avec des visages', r1.filter(x => x.faces > 0).length >= 3);
  t('empreinte de 128 nombres', r1.filter(x => x.faces).every(x => x.d === 128));
  t('vignette JPEG créée et légère (< 14000 caractères)', r1.filter(x => x.faces).every(x => x.v > 100 && x.v < 14000));
  t('plan valide', r1.every(x => ['gros', 'moyen', 'large', 'sans'].includes(x.plan)));
  t('orientation valide', r1.every(x => ['h', 'v', 'c'].includes(x.o)));
  t('photos en couleur : pas noir et blanc', r1.every(x => !x.nb));
  // 2) Regroupement : la même photo deux fois = mêmes personnes
  const r2 = await pg.evaluate(async () => {
    const lire = async n => { const a = await gvPhoto(await gvImage(await (await fetch('/img/' + n + '.jpg')).blob())); return { fichier: n, faces: a.faces, plan: a.plan, o: a.o, nb: a.nb }; };
    const a = await lire('sample1'), b = await lire('sample1');
    const res = gvGrouper([a, { ...b, fichier: 'copie' }], []);
    return { nFaces: a.faces.length, personnes: res.personnes.length, tout2: res.personnes.every(p => p.n === 2), f1: res.photos.sample1.f.length, f2: res.photos.copie.f.length, nom: res.personnes[0] && res.personnes[0].c.length };
  });
  console.log(JSON.stringify(r2));
  t('même photo deux fois : autant de personnes que de visages', r2.nFaces > 0 && r2.personnes === r2.nFaces);
  t('chaque personne est sur les 2 photos', r2.tout2);
  t('les deux photos listent les mêmes personnes', r2.f1 === r2.f2 && r2.f1 === r2.nFaces);
  // 2b) Toutes les personnes sont listées, même vues sur une seule photo (4 photos différentes)
  const r2b = await pg.evaluate(async () => {
    const items = [];
    for (const n of ['sample1', 'sample2', 'sample3', 'sample5']) { const a = await gvPhoto(await gvImage(await (await fetch('/img/' + n + '.jpg')).blob())); items.push({ fichier: n, faces: a.faces, plan: a.plan, o: a.o, nb: a.nb }); }
    const res = gvGrouper(items, []);
    const avecVisage = items.filter(i => i.faces.length).length;
    const sansAlors = Object.values(res.photos).filter(x => x.plan === 'sans').length;
    return { total: items.reduce((a, i) => a + i.faces.length, 0), personnes: res.personnes.length, avecVisage, sansAlors, aucunNom: res.personnes.every(p => !p.nom) };
  });
  console.log(JSON.stringify(r2b));
  t('au moins 6 personnes listées sur 4 photos', r2b.personnes >= 6);
  t('aucune photo avec visage classée sans visage', r2b.sansAlors === 4 - r2b.avecVisage);
  t('pas de nom demandé : noms vides', r2b.aucunNom);
  // 3) Les noms déjà donnés sont gardés à la relance
  const r3 = await pg.evaluate(async () => {
    const lire = async n => { const a = await gvPhoto(await gvImage(await (await fetch('/img/' + n + '.jpg')).blob())); return { fichier: n, faces: a.faces, plan: a.plan, o: a.o, nb: a.nb }; };
    const a = await lire('sample1'), b = await lire('sample1');
    const p1 = gvGrouper([a, { ...b, fichier: 'copie' }], []);
    p1.personnes[0].nom = 'Awa';
    const p2 = gvGrouper([a, { ...b, fichier: 'copie' }], p1.personnes);
    return p2.personnes.map(p => p.nom);
  });
  t('le nom donné est gardé après "Actualiser"', r3.includes('Awa'));
  // 4) Lancement complet : lit chaque photo, analyse, envoie au serveur
  await pg.evaluate(() => { window.__barres = []; const o = window.gvtBarre; window.gvtBarre = x => { window.__barres.push(x ? { k: x.k, pct: x.pct, t: x.texte } : null); return o(x); }; });
  await pg.evaluate(() => gvLancer('TEST-1', { sansNoms: true }));
  const put = await pg.evaluate(() => window.__put);
  t('résultat envoyé au serveur', !!put && put.v === 1);
  t('5 photos dans le résultat', put && Object.keys(put.photos).length === 5);
  t('format conforme au serveur (ids p1.., n, plan, o, nb)', put && Object.values(put.photos).every(i => i.f.every(x => /^p\d{1,3}$/.test(x)) && i.n >= 0 && i.n < 100 && ['gros', 'moyen', 'large', 'sans'].includes(i.plan) && ['v', 'h', 'c'].includes(i.o) && (i.nb === 0 || i.nb === 1)));
  t('personnes avec vignette data:image/jpeg', put && put.personnes.every(p => /^data:image\/jpeg;base64,/.test(p.v) && p.v.length <= 14000 && p.c.length === 128));
  const bar = await pg.evaluate(() => window.__barres);
  t('barre de progression au premier plan pendant l\'analyse', bar.filter(b => b && b.k === 'gv:TEST-1').length >= 5 && bar.some(b => b && b.pct > 50));
  t('barre retirée à la fin', bar[bar.length - 1] === null && await pg.$('#gvtBarre') === null);
  t('tâche effacée après la fin', await pg.evaluate(async () => (await gvtGet('gv', 'TEST-1')) === null));
  // Reprise après une actualisation par erreur
  await pg.evaluate(async () => {
    window.__put = null; window.__lus = [];
    const of2 = window.fetch; window.fetch = (u, o) => { const m = String(u).match(/image\/([^/?]+)$/); if (m) window.__lus.push(decodeURIComponent(m[1])); return of2(u, o); };
    const items = [];
    for (const n of ['s1.jpg', 's2.jpg', 's3.jpg']) { const b = await (await fetch('/img/' + n.replace(/^s/, 'sample'))).blob(); const a = await gvPhoto(await gvImage(b)); items.push({ fichier: n, faces: a.faces, plan: a.plan, o: a.o, nb: a.nb }); }
    window.__lus = [];
    await gvmSauver('gv', 'TEST-2', GV_VER, items.map(i => [i.fichier, i]));
    await gvtSave('gv', 'TEST-2', { total: 5, faits: 3 });
  });
  await pg.evaluate(() => gvtInterrompues());
  const bi = await pg.evaluate(() => { const e = document.getElementById('gvtBarre'); return e ? { txt: e.innerText, boutons: [...e.querySelectorAll('button')].map(b => b.textContent) } : null; });
  t('après actualisation : barre « interrompue » avec Reprendre / Abandonner', bi && /interrompue/.test(bi.txt) && bi.boutons.join() === 'Reprendre,Abandonner' && /3 photos sur 5/.test(bi.txt));
  await pg.evaluate(() => gvLancer('TEST-2', { sansNoms: true }));
  const lus = await pg.evaluate(() => window.__lus);
  t('reprise : seules les photos manquantes sont relues', lus.length === 2 && !lus.includes('s1.jpg') && !lus.includes('s2.jpg') && !lus.includes('s3.jpg'));
  t('reprise : résultat complet envoyé (5 photos)', await pg.evaluate(() => window.__put && Object.keys(window.__put.photos).length === 5));
  // « Actualiser » : tout est déjà en mémoire, aucune photo n'est relue
  await pg.evaluate(() => { window.__lus = []; window.__put = null; });
  await pg.evaluate(() => gvLancer('TEST-2', { sansNoms: true }));
  t('actualiser : seules les photos illisibles sont réessayées, aucune des 4 déjà analysées', (await pg.evaluate(() => window.__lus)).join() === 'copie.jpg' && await pg.evaluate(() => Object.keys(window.__put.photos).length === 5));
  await pg.evaluate(async () => { await gvtSave('gv', 'TEST-3', { total: 9, faits: [] }); await gvtDel('gv', 'TEST-3'); });
  t('abandon : tâche effacée', await pg.evaluate(async () => (await gvtGet('gv', 'TEST-3')) === null));
  t('verrou libéré après la fin', await pg.evaluate(() => GV.enCours === false));
  // Fusion de deux personnes
  await pg.evaluate(() => {
    window.__put = null;
    window.agSheet = (id, h) => { document.body.innerHTML = '<div id="' + id + '">' + h + '</div>'; };
    window.galApi = async (u, o) => {
      if (/\/analyse$/.test(u) && o && o.method === 'PUT') { window.__put = o.json; return { ok: true }; }
      return { personnes: [{ id: 1, nom: 'Marie', n: 2 }, { id: 2, nom: '', n: 2 }, { id: 3, nom: '', n: 1 }], photos: { 'a.jpg': { f: [1, 2] }, 'b.jpg': { f: [2] }, 'c.jpg': { f: [1, 3] } } };
    };
  });
  await pg.evaluate(() => gvNommer('x'));
  t('fusion : un choix « même personne » par ligne', await pg.$$eval('#gvNoms select', e => e.length) === 3);
  await pg.selectOption('#gvM1', '0');
  await pg.evaluate(() => gvNomsSave());
  const pu = await pg.evaluate(() => window.__put);
  t('fusion : 2 personnes restent sur 3', pu && pu.personnes.length === 2 && pu.personnes[0].nom === 'Marie');
  t('fusion : photo b.jpg attribuée à la personne gardée', pu && JSON.stringify(pu.photos['b.jpg'].f) === '[1]');
  t('fusion : pas de doublon sur a.jpg', pu && JSON.stringify(pu.photos['a.jpg'].f) === '[1]');
  t('fusion : nombre de photos recalculé (3)', pu && pu.personnes[0].n === 3);
  // Plusieurs analyses demandées d'un coup : une barre chacune, exécutées l'une après l'autre
  const fq = await pg.evaluate(async () => {
    window.__put = null; window.__ordre = [];
    const o = window.galApi; window.galApi = async (u, op) => { if (/\/photos$/.test(u)) return { photos: ['s1.jpg', 's2.jpg'] }; if (/\/analyse$/.test(u) && op && op.method === 'PUT') { window.__ordre.push(u.match(/galeries\/([^/]+)\//)[1]); return { ok: true }; } return { personnes: [] }; };
    window.alert = m => { window.__al = m; };
    const p1 = gvLancer('Q1', { sansNoms: true }), p2 = gvLancer('Q2', { sansNoms: true });
    await new Promise(r => setTimeout(r, 30));
    const barres = [...document.querySelectorAll('#gvtBarre .gvt-barre')].map(e => e.innerText);
    const doublon = gvLancer('Q2'); // déjà en attente
    await Promise.all([p1, p2, doublon]);
    window.galApi = o;
    return { al: window.__al, barres, ordre: window.__ordre, reste: document.getElementById('gvtBarre') === null };
  });
  t('2 analyses demandées : 2 barres visibles en même temps', fq.barres.length === 2);
  t('la 2e indique « En attente »', fq.barres.some(b => /En attente/.test(b)));
  t('exécutées l\'une après l\'autre, dans l\'ordre', fq.ordre.join() === 'Q1,Q2');
  t('toutes les barres retirées à la fin', fq.reste);
  // Miniatures plus nettes : régénération par lots avec barre de progression
  const rg = await pg.evaluate(async () => {
    window.agConfirm = async () => true; window.__reg = []; window.__bars = [];
    const o = window.gvtBarre; window.gvtBarre = x => { window.__bars.push(x ? x.pct : null); return o(x); };
    window.galApi = async (u, op) => { window.__reg.push(u + '|' + (op && op.method)); const off = +u.match(/offset=(\d+)/)[1]; return { ok: true, traites: Math.min(4, 10 - off), erreurs: [], total: 10, suivant: Math.min(10, off + 4), termine: off + 4 >= 10 }; };
    await gvRegen('R1');
    return { reg: window.__reg, bars: window.__bars };
  });
  t('miniatures : 3 lots de 4 photos (POST)', rg.reg.length === 3 && rg.reg.every(x => x.endsWith('|POST')) && rg.reg[1].includes('offset=4'));
  t('miniatures : barre de progression jusqu\'à 100% puis retirée', rg.bars.includes(100) && rg.bars[rg.bars.length - 1] === null);
  // Une fusion faite à la main reste fusionnée après « Actualiser »
  const fu = await pg.evaluate(() => {
    const vec = (a) => { const v = new Array(128).fill(0); v[0] = a; return v; };
    const mk = (a, nom) => ({ fichier: nom + '.jpg', plan: 'moyen', o: 'h', nb: false, faces: [{ desc: vec(a), aire: 1000, score: .9, h: 100, v: 'data:image/jpeg;base64,AA' }] });
    const items = [mk(0, 'x1'), mk(0.62, 'x2')];
    const sans = gvGrouper(items, []);
    const avec = gvGrouper(items, [{ id: 'p1', nom: 'Marie', c: vec(0.31), n: 2 }]);
    return { sans: sans.personnes.length, avec: avec.personnes.length, nom: avec.personnes[0] && avec.personnes[0].nom };
  });
  t('sans fusion : 2 personnes distinctes restent distinctes', fu.sans === 2);
  t('fusion mémorisée : 1 seule personne après actualisation, nom gardé', fu.avec === 1 && fu.nom === 'Marie');
  // La mémoire survit à une actualisation de la page
  await pg.reload(); await pg.addScriptTag({ url: '/galerie-visages.js' });
  t('mémoire gardée après rechargement de la page', await pg.evaluate(async () => (await gvmCharger('gv', 'TEST-2', GV_VER)).size === 4));
  t('mémoire ignorée si la méthode d\'analyse change', await pg.evaluate(async () => (await gvmCharger('gv', 'TEST-2', GV_VER + 1)).size === 0));
  await pg.evaluate(async () => { await gvmEffacer('gv', 'TEST-2'); });
  t('tout recommencer : mémoire effacée', await pg.evaluate(async () => (await gvmCharger('gv', 'TEST-2', GV_VER)).size === 0));
  t('aucune erreur JS', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
