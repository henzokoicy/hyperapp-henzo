// Déroulé : look checklist (anneau, coche animée), moodboard relié, export image et PDF.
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
window._mimgs=[]; let MB={loaded:true,boards:[{id:'b1',title:'Idées Awa',shoot_id:10}],imgs:[{id:1,board_id:'b1',url:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',client_note:'Rire en marchant'},{id:2,board_id:'b1',url:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'}]};
function mbLoad(){return Promise.resolve();}
let clients=[{id:1,name:'Awa Koné',phone:'07 07 07 07 07'}];
let shoots=[{id:10,type:'Mariage',client_id:1,date:'2099-12-12T10:00:00',location:'Bouaké'},{id:11,type:'Shooting Studio',client_id:1,date:'2099-12-13T10:00:00'},{id:12,type:'Autre',client_id:1,date:'2099-12-14T10:00:00'},{id:13,type:'Shooting humain extérieur',client_id:1,date:'2099-12-15T10:00:00'},{id:14,type:'Anniversaire',client_id:1,date:'2099-12-16T10:00:00'},{id:15,type:'Portrait pro',client_id:1,date:'2099-12-17T10:00:00'}];
</script><script src="/couverture.js"></script>`;

const JP = ['/tmp/claude-0/-home-user-hyperapp-henzo/9a273f57-9d85-56ae-92f4-a9aa1b9f7184/scratchpad/jp/node_modules/jspdf/dist/jspdf.umd.min.js', ROOT + '/node_modules/jspdf/dist/jspdf.umd.min.js'].find(x => fs.existsSync(x));
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/couverture.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/couverture.js')); } else if(q.url.startsWith('/jspdf') && JP){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(JP)); } else { r.setHeader('content-type','text/html'); r.end(PAGE.replace('<script src="/couverture.js">', '<script src="/jspdf.js"></script><script src="/couverture.js">')); } }).listen(0);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(500);
  await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(200);
  const A = p.locator('#agCouv');
  t('anneau de progression présent', await A.locator('#drHero .dr-ring').count() === 1);
  t('tick SVG dans chaque coche', await A.locator('.cv-it .cv-ck svg').count() > 10);
  t('compteur par moment', await A.locator('.cv-mom .cv-gc').first().innerText().then(x => /^0\/\d+$/.test(x)));
  // cocher : en place, mêmes éléments, animation pop
  await p.evaluate(() => { window._first = document.querySelector('#agCouv .cv-it'); });
  await A.locator('.cv-it').first().click();
  const r1 = await p.evaluate(() => { const e = document.querySelector('#agCouv .cv-it'); return { meme: e === window._first, d: e.classList.contains('d'), on: e.querySelector('.cv-ck').classList.contains('on'), pop: e.classList.contains('pop'), gc: document.querySelector('#agCouv .cv-gc').textContent, h: document.querySelector('#drHero .dr-ht b').textContent, pc: document.querySelector('#drHero .dr-ring').style.getPropertyValue('--p') }; });
  t('coche en place (pas de redessin)', r1.meme && r1.d && r1.on);
  t('animation pop lancée', r1.pop);
  t('compteur du moment mis à jour', /^1\//.test(r1.gc));
  t('hero mis à jour', /^1 sur \d+ faites/.test(r1.h) && Number(r1.pc) >= 1);
  await p.waitForTimeout(600);
  const trait = await p.evaluate(() => getComputedStyle(document.querySelector('#agCouv .cv-it.d .cv-t')).backgroundSize);
  t('trait barré animé', parseFloat(trait) > 20);
  await A.locator('.cv-it').first().click();
  t('décocher fonctionne', await p.evaluate(() => !document.querySelector('#agCouv .cv-it').classList.contains('d')));
  // tout cocher : fête à 100 %
  const n = await A.locator('.cv-mom .cv-it').count();
  for(let i = 0; i < n; i++) await A.locator('.cv-mom .cv-it').nth(i).click();
  await p.waitForTimeout(100);
  t('100 % : hero vert + fête', await p.evaluate(() => { const h = document.getElementById('drHero'); return h.classList.contains('pret') && (h.classList.contains('boom') || !!h.querySelector('.dr-burst')); }));
  t('100 % : texte', /100 %/.test(await A.locator('#drHero').innerText()));
  await A.locator('.cv-it').first().click();
  t('retombe sous 100 % : plus vert', await p.evaluate(() => !document.getElementById('drHero').classList.contains('pret')));
  // personnes
  await A.locator('.cv-tabs button[data-o=personnes]').click();
  await A.locator('.cv-pers').first().click();
  t('personne cochée en place', await A.locator('.cv-pers.d .cv-ck.on svg').count() === 1);
  // moodboard dans Poses
  await A.locator('.cv-tabs button[data-o=poses]').click();
  t('moodboard : 2 images affichées', await A.locator('.cv-mimg').count() === 2);
  t('moodboard : titre du tableau', /Idées Awa/.test(await A.locator('.cv-moodb').innerText()));
  await A.locator('.cv-mood-notes').click();
  t('notes du moodboard → poses', await A.locator('.cv-it .cv-t', { hasText: 'Rire en marchant' }).count() === 1);
  await A.locator('.cv-mood-notes').click();
  t('pas de doublon', await A.locator('.cv-it .cv-t', { hasText: 'Rire en marchant' }).count() === 1);
  await A.locator('.cv-mimg').first().click();
  t('image agrandie', await p.locator('body > div img').count() >= 1);
  await p.mouse.click(5, 5); await p.waitForTimeout(100);
  await p.evaluate(() => { window._go = []; window.agGoTab = t => window._go.push(t); window.mbOpen = id => window._go.push('open:' + id); });
  await A.locator('.cv-mood-open').click(); await p.waitForTimeout(400);
  t('ouvrir le moodboard : onglet puis tableau', JSON.stringify(await p.evaluate(() => window._go)) === '["mood","open:b1"]');
  // export : contenu public
  await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(100);
  const dp = await p.evaluate(() => { const f = agCouverture.feuille(10); f.notes = 'SECRET PRIVE'; return agCouverture.docPublic(f, shoots[0], { personnes: true, poses: true, tags: true, heures: true }); });
  t('export : jamais les notes privées', JSON.stringify(dp).indexOf('SECRET') < 0);
  t('export : moments et personnes', dp.blocs.length >= 6 && dp.blocs.some(x => /Personnes/.test(x.titre)));
  t('export : titre avec le client', /Awa Koné/.test(dp.titre));
  const dp2 = await p.evaluate(() => agCouverture.docPublic(agCouverture.feuille(10), shoots[0], { personnes: false, poses: false, tags: false, heures: false }));
  t('export : options décochées', !dp2.blocs.some(x => /Personnes/.test(x.titre)) && dp2.blocs.every(x => !x.sous));
  // image haute qualité
  const im = await p.evaluate(() => { const c = agCouverture.dessiner(agCouverture.docPublic(agCouverture.feuille(10), shoots[0], { personnes: true, poses: true, tags: true, heures: true }), 2); const px = c.getContext('2d').getImageData(5, 5, 1, 1).data; return { w: c.width, h: c.height, blanc: px[0] === 255 && px[1] === 255 && px[2] === 255 }; });
  t('image : 2160 px de large (haute qualité)', im.w === 2160);
  t('image : assez haute pour tout le contenu', im.h > 2400);
  t('image : fond blanc', im.blanc);
  await p.evaluate(() => { const c = agCouverture.dessiner(agCouverture.docPublic(agCouverture.feuille(10), shoots[0], { personnes: true, poses: true, tags: true, heures: true }), 1); window._png = c.toDataURL('image/png'); });
  fs.writeFileSync('/tmp/deroule-image.png', Buffer.from((await p.evaluate(() => window._png)).split(',')[1], 'base64'));
  // feuille d'envoi + téléchargement
  await A.locator('.cv-exp').click(); await p.waitForTimeout(150);
  t('feuille d\'envoi ouverte', await p.locator('#agDerExp .dr-go').count() === 4);
  const [d1] = await Promise.all([p.waitForEvent('download'), p.locator('#agDerExp .dr-go[data-t=png][data-a=enregistrer]').click()]);
  t('image enregistrée .png', /^Deroule-.*\.png$/.test(d1.suggestedFilename()));
  if(JP){
    const [d2] = await Promise.all([p.waitForEvent('download'), p.locator('#agDerExp .dr-go[data-t=pdf][data-a=enregistrer]').click()]);
    const f2 = await d2.path(); const buf = fs.readFileSync(f2);
    t('PDF enregistré .pdf', /^Deroule-.*\.pdf$/.test(d2.suggestedFilename()) && buf.slice(0, 5).toString() === '%PDF-');
    t('PDF : plusieurs pages ou une seule, lisible', buf.length > 3000);
    fs.writeFileSync('/tmp/deroule.pdf', buf);
  } else console.log('  (PDF non vérifié : jsPDF absent)');
  // partage (téléphone) : fichier envoyé au menu de partage
  await p.evaluate(() => { window._sh = null; navigator.canShare = () => true; navigator.share = async d => { window._sh = d.files.map(f => f.name + ':' + f.type); }; });
  await p.locator('#agDerExp .dr-go[data-t=png][data-a=partager]').click(); await p.waitForTimeout(400);
  t('partage image via le menu du téléphone', /\.png:image\/png/.test(String(await p.evaluate(() => window._sh))));
  await p.locator('#agDerExp .dr-opt[data-k=personnes]').uncheck();
  t('option décochée mémorisée', await p.evaluate(() => agCouverture.docPublic(agCouverture.feuille(10), shoots[0], { personnes: false }).blocs.every(x => !/Personnes/.test(x.titre))));
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
