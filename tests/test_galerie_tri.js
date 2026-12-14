// Tri des photos : netteté, lumière, notes (yeux, sourire), rafales, lieux, étoiles, ordre d'affichage
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.jpg': 'image/jpeg' };
const srvJs = fs.readFileSync('/home/user/galerie-clients/server.js', 'utf8');
const nettoyerTri = fs.existsSync('/home/user/galerie-clients/server.js') ? new Function(srvJs.slice(srvJs.indexOf('function nettoyerTri'), srvJs.indexOf('async function lireTri')) + ';return nettoyerTri;')() : null;
const puts = []; let ordrePut = null;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const json = o => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><meta charset="utf-8"><body></body>'); }
  if (u.startsWith('/img/')) { const f = path.join(__dirname, 'fixtures_visages', u.slice(5)); return fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'image/jpeg' }); r.end(d); } }); }
  if (/\/photos\/ordre$/.test(u)) { const b = []; q.on('data', d => b.push(d)); return q.on('end', () => { ordrePut = JSON.parse(Buffer.concat(b).toString()).ordre; json({ ok: true }); }); }
  if (/\/tri$/.test(u)) { if (q.method === 'PUT') { const b = []; q.on('data', d => b.push(d)); return q.on('end', () => { puts.push(JSON.parse(Buffer.concat(b).toString())); json({ ok: true }); }); } return json(puts.length ? puts[puts.length - 1] : { vide: true, lieux: [], photos: {} }); }
  if (/\/photos$/.test(u)) return json({ photos: ['s1.jpg', 's2.jpg', 's3.jpg', 's5.jpg'] });
  const f = path.join(ROOT, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8746, r));
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8746/');
  await pg.addScriptTag({ url: '/galerie-visages.js' });
  await pg.addScriptTag({ url: '/galerie-tri.js' });
  await pg.evaluate(() => {
    window.__toasts = []; window.agToast = m => window.__toasts.push(m); window.agConfirm = async () => true; window.agEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, '');
    window.agIcon = () => ''; window.agSheet = () => {}; window.agCloseSheet = () => {}; window.galPwd = 'mdp'; window.galApiBase = () => '';
    window.galPhotoUrl = (d, f) => '/img/' + f.replace(/^s/, 'sample');
    window.galList = [{ code: 'C1', dossier: 'dos' }]; window.galCurrent = null;
    window.galApi = async (u, o) => { o = o || {}; const r = await fetch(u, { method: o.method || 'GET', headers: o.json ? { 'Content-Type': 'application/json' } : {}, body: o.json ? JSON.stringify(o.json) : undefined }); return r.json(); };
    const of = window.fetch; window.fetch = (u, o) => { u = String(u); const m = u.match(/image\/([^/?]+)$/); return m ? of('/img/' + decodeURIComponent(m[1]).replace(/^s/, 'sample')) : of(u, o); };
  });
  // 1) netteté : une image nette bat une image floue
  const r1 = await pg.evaluate(() => {
    const faire = flou => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#000'; for (let i = 0; i < 20; i++) for (let j = 0; j < 15; j++) if ((i + j) % 2) x.fillRect(i * 20, j * 20, 20, 20); if (flou){ const d = document.createElement('canvas'); d.width = 400; d.height = 300; const y = d.getContext('2d'); y.filter = 'blur(6px)'; y.drawImage(c, 0, 0); return d; } return c; };
    return { net: gtNettete(gtGris(faire(false))), flou: gtNettete(gtGris(faire(true))) };
  });
  t('netteté : nette > floue', r1.net > r1.flou + 0.2);
  // 2) lumière : milieu > noir total
  const r2 = await pg.evaluate(() => { const un = v => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = v; x.fillRect(0, 0, 64, 64); return gtGris(c); }; return { noir: gtLumiere(un('#000')), milieu: gtLumiere(un('#6a6a6a')), brule: gtLumiere(un('#fff')) }; });
  t('lumière : correcte > noire et brûlée', r2.milieu > r2.noir + 0.3 && r2.milieu > r2.brule + 0.3);
  // 3) note : yeux fermés / visage coupé pénalisés, sourire récompensé
  const r3 = await pg.evaluate(() => {
    const v = (o) => Object.assign({ h: 100, zone: { x: .3, y: .2, w: .3, h: .4 }, yeuxOuverts: 1, heureux: .9, emotion: .9, profil: 0, coupe: false, note: 0 }, o);
    const note = vs => { vs.forEach(x => { x.note = .45 * x.yeuxOuverts + .30 * x.emotion + .15 * (1 - x.profil) + .10 * (x.coupe ? 0 : 1); }); return gtNoter({ nett: .8, lum: .8, visages: vs, hMax: .4 }); };
    return { bon: note([v({})]), ferme: note([v({ yeuxOuverts: 0 })]), coupe: note([v({ coupe: true })]), triste: note([v({ emotion: .1, heureux: 0 })]), sans: gtNoter({ nett: .8, lum: .8, visages: [], hMax: 0 }), flou: note([v({})]) };
  });
  t('note : yeux fermés nettement pénalisés', r3.bon - r3.ferme >= 15);
  t('note : visage coupé pénalisé', r3.bon > r3.coupe);
  t('note : sourire mieux noté que visage fermé/triste', r3.bon > r3.triste);
  t('note : entre 0 et 100', [r3.bon, r3.ferme, r3.sans].every(x => x >= 0 && x <= 100));
  // 3b) pose, groupe, cadrage
  const r3b = await pg.evaluate(() => {
    const v = (o) => Object.assign({ h: 100, zone: { x: .4, y: .3, w: .2, h: .3 }, yeuxOuverts: 1, heureux: .9, emotion: .9, profil: 0, coupe: false, penche: 0, bouche: 0, pose: 1 }, o);
    const note = (vs, extra) => { vs.forEach(x => { x.note = (.45 * x.yeuxOuverts + .30 * x.emotion + .15 * (1 - x.profil) + .10) * (.8 + .2 * x.pose); }); return gtNoter(Object.assign({ nett: .8, lum: .8, visages: vs, hMax: .4 }, extra || {})); };
    const bon = note([v({})]);
    return {
      bon, penche: note([v({ penche: 1, pose: .5 })]), bouche: note([v({ bouche: 1, pose: .4 })]),
      groupeOk: note([v({}), v({}), v({})]), groupe1mal: note([v({}), v({}), v({ yeuxOuverts: .5, emotion: .2, pose: .4 })]),
      centre: gtPlace([v({})]), coin: gtPlace([v({ zone: { x: .0, y: .0, w: .1, h: .1 } })]),
      m: gtMesures({ nett: .8, lum: .7, visages: [v({ note: .9 })], hMax: .4 }).length
    };
  });
  t('pose : tête penchée un peu moins bien notée', r3b.bon > r3b.penche);
  t('pose : bouche ouverte sans sourire moins bien notée', r3b.bon > r3b.bouche);
  t('groupe : un seul visage moins bon baisse la note', r3b.groupeOk > r3b.groupe1mal + 3);
  t('cadrage : visage bien placé > visage dans le coin', r3b.centre > r3b.coin + .3);
  t('8 mesures par photo', r3b.m === 8);
  // 3c) apprentissage des goûts
  const r3c = await pg.evaluate(() => {
    localStorage.removeItem('gt_profil');
    const mk = (f, e, x) => ({ f, e, s: 50, s0: 50, x });
    const items = [];
    for (let i = 0; i < 4; i++) items.push(mk('a' + i, 1, [50, 50, 50, 95, 50, 50, 50, 50]));
    for (let i = 0; i < 4; i++) items.push(mk('b' + i, 0, [50, 50, 50, 10, 50, 50, 50, 50]));
    const neuf1 = mk('n1', 0, [50, 50, 50, 95, 50, 50, 50, 50]), neuf2 = mk('n2', 0, [50, 50, 50, 10, 50, 50, 50, 50]);
    const avant = gtApprendre([mk('z', 1, [1, 2, 3, 4, 5, 6, 7, 8]), mk('y', 0, [1, 2, 3, 4, 5, 6, 7, 8])], 'C');
    const ok = gtApprendre(items, 'C');
    const encore = gtApprendre(items, 'C');
    gtReajuster([neuf1, neuf2]);
    const g = gtGouts();
    const p = gtProfil();
    return { avant, ok, encore, plus: neuf1.s, moins: neuf2.s, g, n: p.n, borne: Math.max(neuf1.s - 50, 50 - neuf2.s) };
  });
  t('apprentissage : refusé si pas assez d\'étoiles', r3c.avant === false);
  t('apprentissage : appris avec 4 étoilées + 4 autres', r3c.ok === true && r3c.n === 1);
  t('apprentissage : pas deux fois la même validation', r3c.encore === false);
  t('apprentissage : photo avec plus de sourire gagne des points', r3c.plus > r3c.moins + 5);
  t('apprentissage : bonus limité à 15 points', r3c.borne <= 15);
  t('apprentissage : goût décrit (sourire)', r3c.g.includes('plus de sourire'));
  // 4) rafales : photos presque identiques regroupées, la meilleure gagne
  const r4 = await pg.evaluate(() => {
    const col = v => new Array(72).fill(v);
    const items = [{ dh: '0123456789abcdef', col: col(.5), s: 60 }, { dh: '0123456789abcdee', col: col(.5), s: 80 }, { dh: '0123456789abcdef', col: col(.5), s: 70 }, { dh: 'ffffffff00000000', col: col(.9), s: 90 }];
    gtRafales(items);
    return items.map(i => ({ r: i.r || '', g: !!i.gagnant }));
  });
  t('rafale : 3 premières regroupées', r4[0].r && r4[0].r === r4[1].r && r4[1].r === r4[2].r);
  t('rafale : gagnante = meilleure note (80)', r4[1].g && !r4[0].g && !r4[2].g);
  t('photo différente : pas de rafale', !r4[3].r);
  // 5) lieux : salon / jardin / retour au salon => 2 lieux
  const r5 = await pg.evaluate(() => {
    const col = v => new Array(72).fill(v);
    const items = [...Array(6).fill(.3), ...Array(6).fill(.75), ...Array(6).fill(.31)].map(v => ({ col: col(v), dh: '', s: 50 }));
    const lieux = gtLieux(items);
    return { n: lieux.length, ids: items.map(i => i.l) };
  });
  t('lieux : 2 lieux (le retour au salon est regroupé)', r5.n === 2);
  t('lieux : 1er et 3e bloc dans le même lieu', r5.ids[0] === r5.ids[15] && r5.ids[0] !== r5.ids[8]);
  // 6) étoiles : un quart, jamais une photo perdante de rafale
  const r6 = await pg.evaluate(() => { const items = Array.from({ length: 20 }, (_, i) => ({ f: 'f' + i, s: 50 + i * 2, r: i === 19 ? 'r1' : '', gagnant: false })); items[18].r = 'r1'; items[18].gagnant = true; gtEtoiles(items); return { n: items.filter(i => i.e).length, perdante: items[19].e, gagnante: items[18].e }; });
  t('étoiles : environ 25 %', r6.n === 5);
  t('étoiles : jamais sur une photo perdante de rafale', r6.perdante === 0 && r6.gagnante === 1);
  // 7) vraies photos avec visages
  const r7 = await pg.evaluate(async () => {
    await gtCharger();
    const out = [];
    for (const n of ['sample1', 'sample2', 'sample3']) { const m = await gtMesurer(await (await fetch('/img/' + n + '.jpg')).blob()); out.push({ v: m.visages.length, s: gtNoter(m), y: m.visages.map(x => Math.round(x.yeuxOuverts * 100)), h: m.visages.map(x => Math.round(x.heureux * 100)) }); }
    return out;
  });
  console.log(JSON.stringify(r7));
  t('vrais visages : repérés', r7.every(x => x.v >= 1));
  t('vrais visages : notes entre 0 et 100', r7.every(x => x.s >= 0 && x.s <= 100));
  t('vrais visages : yeux et sourire mesurés (valeurs 0 à 100)', r7.every(x => x.y.every(v => v >= 0 && v <= 100) && x.h.every(v => v >= 0 && v <= 100)));
  // 8) analyse complète d'une galerie, envoi conforme au serveur, étoiles, ordre
  await pg.evaluate(() => { window.__barres = []; const o = window.gvtBarre; window.gvtBarre = x => { window.__barres.push(x ? { k: x.k, pct: x.pct } : null); return o(x); }; });
  await pg.evaluate(() => gtLancer('C1'));
  const barT = await pg.evaluate(() => window.__barres);
  t('tri : barre de progression au premier plan', barT.filter(b => b && b.k === 'gt:C1').length >= 3 && barT[barT.length - 1] === null);
  t('tri : mémoire des photos analysées gardée', await pg.evaluate(async () => (await gvmCharger('gt', 'C1', GT_VER)).size > 0));
  await pg.evaluate(() => { window.__lusT = 0; const o = window.fetch; window.fetch = (u, x) => { if (/image\//.test(String(u))) window.__lusT++; return o(u, x); }; });
  await pg.evaluate(() => gtLancer('C1'));
  t('tri : « actualiser » ne relit aucune photo déjà analysée', await pg.evaluate(() => window.__lusT) === 0);
  t('tri : résultat identique après actualisation', await pg.evaluate(() => GT.items.length > 0 && GT.items.every(it => it.s === it.s0 || it.s0 === undefined || Math.abs(it.s - it.s0) <= 15)));
  t('tri : tâche effacée à la fin', await pg.evaluate(async () => (await gvtGet('gt', 'C1')) === null));
  await pg.waitForSelector('#gtTri', { timeout: 60000 });
  const tri = puts[puts.length - 1];
  t('tri envoyé au serveur', !!tri && Object.keys(tri.photos).length === 4);
  if (nettoyerTri) { const n = nettoyerTri(tri); t('tri conforme au serveur (rien perdu)', n && Object.keys(n.photos).length === 4 && Object.values(n.photos).every(x => x.s >= 0 && x.s <= 100)); }
  t('écran : 4 photos avec note', await pg.$$eval('.gt-c', e => e.length) === 4 && await pg.$$eval('.gt-note', e => e.every(x => /^\d+$/.test(x.textContent))));
  t('classement : de la meilleure à la moins bonne', await pg.$$eval('.gt-note', e => { const v = e.map(x => +x.textContent); return v.every((x, i) => i === 0 || v[i - 1] >= x); }));
  await pg.evaluate(() => gtToutes(0));
  t('tout décocher', await pg.$$eval('.gt-c.on', e => e.length) === 0);
  await pg.evaluate(() => document.querySelectorAll('.gt-et')[2].click());
  const choisie = await pg.evaluate(() => GT.items.find(x => x.e).f);
  t('une étoile ajoutée à la main', await pg.$$eval('.gt-c.on', e => e.length) === 1);
  await pg.evaluate(() => gtAppliquer('etoiles'));
  await pg.waitForFunction(() => document.getElementById('gtTri') === null, null, { timeout: 5000 });
  t('ordre envoyé : la photo étoilée est en premier', ordrePut && ordrePut[0] === choisie && ordrePut.length === 4);
  t('aucune erreur JS', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
