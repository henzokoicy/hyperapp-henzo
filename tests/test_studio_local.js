// Studio : analyse des photos sur l'appareil (sans IA externe), avec repli sur l'IA si impossible
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><meta charset="utf-8"><body></body>'); }
  if (u.startsWith('/img/')) { const f = path.join(__dirname, 'fixtures_visages', u.slice(5)); return fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'image/jpeg' }); r.end(d); } }); }
  const f = path.join(ROOT, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8747, r));
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8747/');
  await pg.addScriptTag({ url: '/galerie-visages.js' });
  await pg.addScriptTag({ url: '/galerie-tri.js' });
  await pg.evaluate(() => {
    window.agToast = () => {}; window.agEsc = s => String(s == null ? '' : s); window.agIcon = () => ''; window.agSheet = () => {}; window.agCloseSheet = () => {};
    const files = ['sample1.jpg', 'sample2.jpg', 'sample3.jpg', 'sample5.jpg'];
    window.ST = { busy: '', order: files.map(f => 'g:' + f), photos: files.map(f => ({ k: 'g:' + f, url: '/img/' + f })), analyse: null, refresh: 0 };
    window.stSel = () => ST.order.map(k => ST.photos.find(p => p.k === k)).filter(Boolean);
    window.stRefresh = () => { ST.refresh++; };
    window.stAppliquerOrdre = () => { window.__ordre = ST.analyse.ordre.slice(); };
    window.mkSign = async x => x; window.mkUrlBlob = async u => (await fetch(u)).blob();
    window.stAnalyser = async () => { window.__ia = (window.__ia || 0) + 1; ST.busy = ''; };
  });
  await pg.addScriptTag({ url: '/studio-local.js' });
  t('studio-local : remplace l\'analyse', await pg.evaluate(() => typeof stAnalyseLocale === 'function'));
  // 1) analyse locale : pas d'IA, une fiche par photo
  await pg.evaluate(() => stAnalyser());
  const r = await pg.evaluate(() => ({ ia: window.__ia || 0, a: ST.analyse, busy: ST.busy, ordre: window.__ordre }));
  t('analyse locale : l\'IA n\'est pas appelée', r.ia === 0);
  t('analyse locale : terminée', r.a && r.a.local === true && r.busy === '');
  t('analyse locale : une fiche par photo', r.a && Object.keys(r.a.photos).length === 4);
  t('analyse locale : notes de 1 à 10', r.a && Object.values(r.a.photos).every(p => p.note >= 1 && p.note <= 10));
  t('analyse locale : niveaux bien/moyen/faible', r.a && Object.values(r.a.photos).every(p => ['bien', 'moyen', 'faible'].includes(p.nettete) && ['bien', 'moyen', 'faible'].includes(p.lumiere)));
  t('analyse locale : première photo conseillée parmi les photos', r.a && r.a.premiere && !!r.a.photos[r.a.premiere.k]);
  t('analyse locale : la première est la mieux notée', r.a && Object.values(r.a.photos).every(p => p.note <= r.a.photos[r.a.premiere.k].note));
  t('analyse locale : au moins la moitié des photos gardées', r.a && r.a.ordre.length >= 2);
  t('analyse locale : statut WhatsApp 1 ou 2 photos', r.a && r.a.statut.length >= 1 && r.a.statut.length <= 2);
  t('analyse locale : photos gardées + évitées = toutes', r.a && r.a.ordre.length + r.a.eviter.length === 4);
  t('analyse locale : l\'ordre est appliqué', r.ordre && r.ordre.join() === r.a.ordre.join());
  // 2) doublon : la même photo deux fois -> une des deux est écartée
  const d = await pg.evaluate(async () => {
    ST.photos.push({ k: 'g:copie', url: '/img/sample1.jpg' }); ST.order.push('g:copie');
    const A = await stAnalyseLocale(stSel());
    return { ev: A.eviter.map(x => x.k), raisons: A.eviter.map(x => x.raison).join('|') };
  });
  t('doublon : une des deux copies est écartée', d.ev.includes('g:copie') || d.ev.includes('g:sample1.jpg'));
  t('doublon : raison donnée', /même photo/.test(d.raisons));
  // 3) repli sur l'IA si le moteur local est impossible
  const f = await pg.evaluate(async () => {
    ST.analyse = null; ST.busy = ''; window.__ia = 0;
    const g = window.gtCharger; window.gtCharger = async () => { throw new Error('modèles absents'); };
    await stAnalyser();
    window.gtCharger = g;
    return { ia: window.__ia, analyse: ST.analyse };
  });
  t('repli : l\'ancienne analyse par IA prend le relais', f.ia === 1 && f.analyse === null);
  // 4) photo illisible : les autres sont analysées quand même
  const b = await pg.evaluate(async () => {
    ST.photos.push({ k: 'g:cassee', url: '/img/nexiste-pas.jpg' }); ST.order.push('g:cassee');
    const A = await stAnalyseLocale(stSel());
    return { n: Object.keys(A.photos).length, a: !!A.photos['g:cassee'] };
  });
  t('photo illisible : ignorée, les autres analysées', b.n >= 4 && !b.a);
  t('aucune erreur JS', errs.length === 0);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); if (errs.length) console.log(errs.join('\n'));
  await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
