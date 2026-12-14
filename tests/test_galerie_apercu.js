// Aperçu en direct de la galerie (création et modification) + couverture libre sur toutes les photos
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = `<!doctype html><meta charset="utf-8"><body><div id="galTabBody"></div><script>
window.__toasts=[];window.agToast=m=>window.__toasts.push(m);window.agAlert=m=>window.__toasts.push('ALERTE '+m);window.agConfirm=async()=>true;
window.agEsc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.agIcon=()=>'';
window.agPick=b=>{b.parentElement.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on')};
window.agSheet=(id,h)=>{let e=document.getElementById(id);if(e)e.remove();e=document.createElement('div');e.id=id;e.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>';document.body.appendChild(e)};
window.agCloseSheet=id=>{const e=document.getElementById(id);if(e)e.remove()};
window.getGaleriePwd=async()=>'mdp';window.GALERIE_ORIGIN='';window.__put=null;
var clients=[],shoots=[];
</script><script src="/galerie.js"></script></body>`;
const PHOTOS = Array.from({ length: 150 }, (_, i) => 'p' + String(i).padStart(3, '0') + '.jpg');
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  const json = (o) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  if (/\/photos$/.test(u) && q.method === 'GET') return json({ photos: PHOTOS });
  if (u.startsWith('/api/admin/galeries/') && q.method === 'PUT') { const b = []; q.on('data', d => b.push(d)); return q.on('end', () => { global.PUT = JSON.parse(Buffer.concat(b).toString()); json({ options: global.PUT.options }); }); }
  if (u.startsWith('/photo/')) { r.writeHead(200, { 'Content-Type': 'image/gif' }); return r.end(Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')); }
  const f = path.join(ROOT, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8745, r));
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 390, height: 900 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8745/');
  await pg.waitForFunction(() => typeof galApercuMaj === 'function' && typeof galOptsHtml === 'function', null, { timeout: 8000 });
  // 1) création : aperçu avec tuiles d'exemple
  await pg.evaluate(() => { agSheet('galNew', '<input id="galNom" value="Mme Koffi"><input id="galTitre" value="Mes 30 ans">' + galOptsHtml('gc', {})); galFilInit('gc'); });
  await pg.waitForSelector('#gc_apercu .gap-tel');
  t('aperçu visible pendant la création', true);
  t('titre du client dans l\'aperçu', await pg.evaluate(() => document.getElementById('gc_apercu').innerText.includes('Mes 30 ans') || document.getElementById('gc_apercu').innerText.includes('Mme Koffi')));
  t('9 tuiles en mosaïque par défaut', await pg.$$eval('#gc_apercu .gap-mos .gap-t', e => e.length) === 9);
  const bgAvant = await pg.$eval('#gc_apercu .gap-tel', e => getComputedStyle(e).backgroundColor);
  await pg.click('#gc_theme button[data-v=clair]');
  await pg.waitForTimeout(100);
  const bgApres = await pg.$eval('#gc_apercu .gap-tel', e => getComputedStyle(e).backgroundColor);
  t('changer les couleurs change l\'aperçu', bgAvant !== bgApres && bgApres === 'rgb(250, 250, 250)');
  await pg.click('#gc_aff button[data-v=grille]');
  await pg.waitForTimeout(100);
  t('affichage Grille : 9 carrés', await pg.$$eval('#gc_apercu .gap-gri .gap-t', e => e.length) === 9);
  await pg.click('#gc_aff button[data-v=grand]');
  await pg.waitForTimeout(100);
  t('affichage Grand : 3 grandes photos', await pg.$$eval('#gc_apercu .gap-gr1 .gap-t', e => e.length) === 3);
  t('pas de couverture au départ', await pg.$('#gc_apercu .gap-cover') === null);
  await pg.click('#gc_couv');
  await pg.waitForTimeout(100);
  t('case couverture : grande photo en haut', await pg.$('#gc_apercu .gap-cover') !== null);
  await pg.click('#gc_dl button[data-v=non]');
  await pg.waitForTimeout(100);
  t('regarder seulement : bouton télécharger retiré', !(await pg.$eval('#gc_apercu', e => e.innerText.includes('Télécharger'))));
  // 1b) nouveaux styles premium : l'aperçu les montre tous
  await pg.evaluate(() => { agSheet('galNew', '<input id="galNom" value="X">' + galOptsHtml('gx', {})); galFilInit('gx'); });
  t('12 ambiances de couleurs proposées', await pg.$$eval('#gx_theme button', e => e.length) === 12);
  t('11 styles d\'affichage proposés', await pg.$$eval('#gx_aff button', e => e.length) === 11);
  for (const [aff, sel] of [['magazine', '.gap-mag'], ['justifie', '.gap-jus'], ['cinema', '.gap-cin'], ['polaroid', '.gap-pol'], ['album', '.gap-alb'], ['mur', '.gap-mur'], ['carrousel', '.gap-car']]) {
    await pg.click('#gx_aff button[data-v=' + aff + ']');
    await pg.waitForTimeout(80);
    t('aperçu du style ' + aff, await pg.$('#gx_apercu ' + sel) !== null);
  }
  await pg.click('#gx_theme button[data-v=bordeaux]');
  await pg.waitForTimeout(80);
  t('ambiance Bordeaux dans l\'aperçu', await pg.$eval('#gx_apercu .gap-tel', e => getComputedStyle(e).backgroundColor) === 'rgb(26, 10, 15)');
  await pg.click('#gx_theme button[data-v=lin]');
  await pg.click('#gx_pol button[data-v=classique]');
  await pg.click('#gx_esp button[data-v=aere]');
  await pg.waitForTimeout(80);
  const lu = await pg.evaluate(() => galOptsLire('gx'));
  t('réglages lus : thème, police, espace, affichage', lu.theme === 'lin' && lu.police === 'classique' && lu.espace === 'aere' && lu.affichage === 'carrousel');
  t('3 apparitions proposées', await pg.$$eval('#gx_anim button', e => e.length) === 3);
  await pg.click('#gx_anim button[data-v=zoom]');
  t('animation choisie lue', (await pg.evaluate(() => galOptsLire('gx'))).animation === 'zoom');
  t('police classique visible dans l\'aperçu', await pg.$eval('#gx_apercu .gap-tel', e => e.classList.contains('serif')));
  await pg.evaluate(() => document.getElementById('galNew').remove());
  // 2) modification : vraies photos + couverture libre sur TOUTES les photos
  await pg.evaluate(() => { galList = [{ code: 'C1', nomClient: 'Awa', dossier: 'dos', options: {} }]; galApparence('C1'); });
  await pg.waitForSelector('#gaCouv button');
  await pg.waitForFunction(() => document.querySelectorAll('#gaCouv button').length > 0);
  t('couverture : les 150 photos sont proposées (pas seulement 60)', await pg.$$eval('#gaCouv button', e => e.length) === 150);
  t('aperçu avec les vraies photos', await pg.$$eval('#ga_apercu img', e => e.length) > 0 && (await pg.textContent('#ga_apercu')).includes('vraies photos'));
  await pg.evaluate(() => document.querySelectorAll('#gaCouv button')[120].click());
  t('photo 121 choisie comme couverture', await pg.$eval('#gaCouv', e => e.dataset.v) === 'p120.jpg');
  await pg.click('#ga_couv');
  await pg.waitForTimeout(150);
  t('l\'aperçu montre cette photo en couverture', await pg.$eval('#ga_apercu .gap-cover img', e => e.src.includes('p120.jpg')));
  // 3) onglet Photos : « Couverture » sur n'importe quelle photo
  await pg.evaluate(() => { galCurrent = 'C1'; galOrder = ['x1.jpg', 'x2.jpg', 'x3.jpg']; galDossier = 'dos'; galReorder = false; galRenderPhotos(); });
  t('par défaut la 1re photo porte le badge Couverture', await pg.$eval('.ag-gal-cover', e => e.closest('.ag-gal-ph').querySelector('img').src.includes('x1.jpg')));
  await pg.waitForFunction(() => typeof gpVue === 'function');
  await pg.evaluate(() => { galRenderPhotos(); gpVue(2); });
  await pg.click('.gp-vb button:first-child');   // « Mettre en couverture » depuis la photo ouverte
  await pg.waitForFunction(() => (galList[0].options || {}).couverture === 'x3.jpg');
  t('choisir x3.jpg : couverture enregistrée', true);
  await pg.evaluate(() => gpVueFermer());
  t('badge déplacé sur la photo choisie', await pg.$eval('.ag-gal-cover', e => e.closest('.ag-gal-ph').querySelector('img').src.includes('x3.jpg')));
  t('aucune erreur JS', errs.length === 0); if (errs.length) console.log(errs);
  await pg.screenshot({ path: '/tmp/claude-0/apercu.png' });
  await br.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
