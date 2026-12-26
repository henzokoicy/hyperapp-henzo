// Vidéos d'une galerie (galerie-videos.js + galerie.js) avec le vrai module serveur du dépôt voisin galerie-clients et un faux R2
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), banque = path.join(ROOT, '../galerie-clients/tests/banc-videos.js'), CAPT = process.env.CAPTURES;
if (!fs.existsSync(banque)) { console.log('0 OK, 0 ECHEC (non lancé : dépôt galerie-clients absent à côté)'); process.exit(0); }
const { banc, reglage, galeries, objets, envois, sha } = require(banque);
let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gvd-')), F = tmp + '/film.webm', M = tmp + '/illisible.mov';
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24,noise=alls=60:allf=t', '-t', '6', '-c:v', 'libvpx', '-b:v', '4M', '-deadline', 'realtime', '-cpu-used', '8', F]);
fs.writeFileSync(M, Buffer.alloc(300000, 7)); fs.appendFileSync(F, require('crypto').randomBytes(110 * 1048576 - fs.statSync(F).size)); const film = fs.readFileSync(F);   // 7 morceaux : la pause tombe forcément au milieu
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/theme.css"></head><body><div id="page-galerie" style="padding:14px"><div class="container"></div></div><script>
var clients=[],shoots=[],GALERIE_ORIGIN='';window.__m=[];window.__t=[];window.__oui=true;
var getGaleriePwd=async()=>'mdp',getCurrentUser=async()=>null,agGoTab=()=>{},ouvrirOngletGalerie;
var agEsc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),agIcon=(n,s)=>'<svg class="ag-i" width="'+(s||20)+'" height="'+(s||20)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
var agToast=m=>__t.push(m),agConfirm=async m=>{__m.push(m);return __oui},agAlert=m=>__t.push('ALERTE '+m),agF=String;
var agSheet=(id,h)=>{agCloseSheet(id);const e=document.createElement('div');e.id=id;e.innerHTML=h;document.body.appendChild(e);return e},agCloseSheet=id=>{const e=document.getElementById(id);if(e)e.remove()},agPick=b=>{b.parentElement.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on')};
</script><script src="/galerie.js"></script></body></html>`;
(async () => {
  const B = await banc((app, V, verif, express) => {
    app.get('/', (q, s) => s.type('html').send(PAGE));
    app.get('/api/admin/galeries', verif, async (q, s) => { const n = await V.compter(); s.json(galeries.map(g => ({ ...g, nbVideos: n[g.dossier] || 0 }))); });
    app.get('/api/admin/galeries/:c/photos', verif, (q, s) => s.json({ photos: ['a.jpg', 'b.jpg'], dossier: 'awa-1' }));
    app.get('/api/admin/stockage', verif, (q, s) => s.json({ galeries: null, depot: { octets: 9.99 * 1073741824, limite: 10 * 1073741824 } }));
    app.use(express.static(ROOT));
  });
  const br = await chromium.launch(), errs = [];
  const nouveau = async (w, h) => { const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: CAPT ? 2 : 1, isMobile: w < 500, hasTouch: w < 500 }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const ouvrir = async p => { await p.goto(B.url); await p.waitForFunction(() => typeof gvdAjouter === 'function' && typeof guAjouter === 'function' && typeof GS !== 'undefined'); await p.evaluate(async () => { galPwd = 'mdp'; await galLoad(); await galStockageMaj(); await galOpen('AWA-1'); }); };
  const pg = await nouveau(390, 800), etat = () => pg.evaluate(() => GVD.items.map(x => x.etat).join()), onglet = async () => { await pg.click('.ag-gal-tabs [data-t="videos"]'); await pg.waitForSelector('#gvdFiltre'); };
  const attend = (f, a) => pg.waitForFunction(f, a, { timeout: 30000 });
  await ouvrir(pg);
  t('sans vidéo : message client inchangé', /Vos photos sont prêtes/.test(await pg.evaluate(() => galMessage('AWA-1'))) && /Télécharger les photos/.test(await pg.evaluate(() => galMessage('AWA-1'))));

  // Annuler la fenêtre : rien ne part
  await pg.evaluate(() => { __oui = false; }); await pg.setInputFiles('#galVids', F); await pg.waitForTimeout(200);
  t('fenêtre refusée : rien n\'est envoyé, place restante signalée', (await etat()) === '' && /il reste \d+ Mo/.test(await pg.evaluate(() => __m[0])) && !envois.size);

  // Coupures pendant l'envoi, puis pause, puis page fermée, puis reprise
  await pg.evaluate(() => { __oui = true; }); reglage.casser = 2; reglage.delai = 500;
  await pg.setInputFiles('#galVids', F); await attend(() => GVD.items[0] && GVD.items[0].envoye > 0);
  for (let i = 0; i < 150 && !reglage.puts.length; i++) await pg.waitForTimeout(100);
  t('coupure : nouvel essai tout seul', reglage.casser === 0 && reglage.puts.length > 0);
  await pg.click('#gvdBarre button:has-text("Pause")'); await attend(() => !GVD.actif);
  t('pause : l\'envoi s\'arrête, bouton Reprendre', (await etat()) === 'attente' && await pg.isVisible('#gvdBarre button:has-text("Reprendre")'));
  await pg.waitForTimeout(700); const avant = new Set(reglage.puts), nb = [...envois.values()].length;
  pg.on('dialog', d => d.accept().catch(() => {})); await ouvrir(pg); await onglet();
  t('page rechargée : la vidéo interrompue est nommée', /film\.webm/.test(await pg.textContent('#galTabBody')) && /Rechoisis/.test(await pg.textContent('#galTabBody')));
  reglage.puts.length = 0; reglage.delai = 0; await pg.setInputFiles('#galVids', F); await attend(() => GVD.items.length && GVD.items.every(x => x.etat === 'fini'));
  const cle = [...objets.keys()].find(k => /^_videos\/awa-1\/.*film\.webm$/.test(k));
  t('reprise : seulement les morceaux manquants', nb === 1 && reglage.puts.length > 0 && reglage.puts.every(n => !avant.has(n)));
  t('vidéo identique octet par octet', cle && sha(objets.get(cle)) === sha(film)); t('aperçu pris dans la vidéo', (objets.get(cle.replace('_videos/', '_videos-affiches/') + '.jpg') || []).length > 3000);
  t('plus rien en attente, compteur à jour', !envois.size && (await pg.textContent('#galNbV')) === '1' && (await pg.evaluate(() => localStorage.getItem('gal_videos_envois'))) === '{}');
  await pg.click('#gvdBarre button:has-text("Fermer")');

  // Format illisible : prévenu mais envoyé ; mélange photos + vidéos glissées
  await pg.setInputFiles('#galVids', M); await attend(() => GVD.items.length && GVD.items[0].etat === 'fini');
  t('format illisible : envoyé, avec un avertissement clair', /H\.264/.test(await pg.textContent('#gvdBarre'))); await pg.click('#gvdBarre button:has-text("Fermer")');
  await pg.evaluate(() => { window.__ph = null; guAjouter = async (c, f) => { __ph = f.map(x => x.name).join(); }; galUpload('AWA-1', [new File(['x'], 'p.jpg', { type: 'image/jpeg' }), new File(['yy'], 'v.mp4', { type: 'video/mp4' })]); }); await attend(() => __ph && GVD.items.length && GVD.items[0].etat === 'fini');
  t('photos et vidéos mélangées : chacune son envoi', (await pg.evaluate(() => __ph)) === 'p.jpg'); await pg.click('#gvdBarre button:has-text("Fermer")');
  t('message client : photos et vidéos, vouvoiement', await pg.evaluate(() => { const m = galMessage('AWA-1'); return /Vos photos et vidéos sont prêtes/.test(m) && !/(^|[\s'])(tu|ton|ta|tes)[\s,.]/i.test(m); }));
  t('message client : une seule vidéo', await pg.evaluate(() => { const g = galList.find(x => x.code === 'BEN-2'); g.nbVideos = 1; const m = galMessage('BEN-2'); g.nbVideos = 0; return /Votre vidéo est prête/.test(m) && /la voir et la télécharger/.test(m) && !/photos/.test(m); }));

  // Annuler en cours
  reglage.delai = 800; await pg.setInputFiles('#galVids', F); await attend(() => GVD.items[0] && GVD.items[0].envoye > 0);
  await pg.click('#gvdBarre button:has-text("Annuler")'); await attend(() => !GVD.actif && !document.getElementById('gvdBarre')); for (let i = 0; i < 30 && envois.size; i++) await pg.waitForTimeout(100);
  t('annuler : coupé et nettoyé chez Cloudflare', !envois.size && (await pg.evaluate(() => localStorage.getItem('gal_videos_envois'))) === '{}'); reglage.delai = 0;

  // Onglet : lire, renommer, sélection, corbeille
  await onglet(); await attend(() => document.querySelectorAll('.gvd-v').length === 3);
  await pg.click('.gvd-img >> nth=0'); t('regarder la vidéo', await attend(() => { const v = document.querySelector('#gvdVue video'); return v && v.currentTime > 0.2; }).then(() => true, () => false)); await pg.click('#gvdVue button');
  await pg.click('.gvd-b button:has-text("Renommer") >> nth=0'); await pg.fill('#gvdTitre', 'Le film d\'Awa'); await pg.click('#gvdRen .btn-primary'); await attend(() => document.querySelector('.gvd-t b').textContent === 'Le film d\'Awa'); t('renommer', true);
  if (CAPT) { await pg.evaluate(() => scrollTo(0, 0)); await pg.screenshot({ path: CAPT + '/studio-tel.png', fullPage: true }); }
  await pg.click('.gvd-ck >> nth=1'); await pg.click('.gvd-ck >> nth=2'); await pg.click('.gp-actions .gp-rouge'); await attend(() => document.querySelectorAll('.gvd-v').length === 1);
  await pg.selectOption('#gvdFiltre', 'c'); t('sélection multiple vers la corbeille', (await pg.$$('.gvd-v')).length === 2 && (await pg.textContent('#galNbV')) === '1');
  await pg.click('.gvd-b button:has-text("Restaurer") >> nth=0'); await attend(() => document.querySelectorAll('.gvd-v').length === 1);
  const n0 = objets.size; await pg.evaluate(() => { __oui = false; }); await pg.click('.gvd-b .gp-rouge'); await pg.waitForTimeout(200); t('suppression refusée : rien n\'est effacé', objets.size === n0);
  await pg.evaluate(() => { __oui = true; }); await pg.click('.gvd-b .gp-rouge'); await attend(() => !document.querySelector('.gvd-v')); t('suppression définitive confirmée', objets.size < n0);
  // Tailles d'écran, puis serveur pas encore mis à jour
  for (const [w, h] of [[320, 640], [360, 740], [412, 860], [1280, 850]]) { await pg.setViewportSize({ width: w, height: h }); await pg.selectOption('#gvdFiltre', '');
    const mauvais = await pg.evaluate(() => [...document.querySelectorAll('.ag-actions .ag-act,.gvd-b button,.gvd-ck,.ag-gal-tabs button,#gvdFiltre')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || (r.right > innerWidth + 1 && !b.closest('.ag-gal-tabs')) || (b.matches('.gvd-b button,.gvd-ck') && r.height < 44); }).map(b => b.textContent));
    t(w + ' px : rien ne dépasse ' + mauvais, !mauvais.length && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (CAPT) await pg.screenshot({ path: `${CAPT}/studio-${w}.png` }); }
  const p2 = await nouveau(390, 800); await p2.route('**/videos', r => r.fulfill({ status: 404, contentType: 'text/html', body: 'Cannot GET' })); await ouvrir(p2); await p2.click('.ag-gal-tabs [data-t="videos"]'); await p2.waitForSelector('#galTabBody .ag-empty:has-text("Render")'); t('serveur pas à jour : message clair', true);
  t('aucune erreur JS', !errs.length); if (errs.length) console.log(errs);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await br.close(); B.fermer(); fs.rmSync(tmp, { recursive: true }); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ECHEC', e.message); process.exit(1); });
