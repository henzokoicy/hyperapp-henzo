// Charges d'un pack : liste de charges (équipe ou autre), total, gain réel, sauvegarde privée (pas dans le pack public).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ROOT = '/home/user/hyperapp-henzo';
let ok = 0, ko = 0;
const t = (nom, cond) => { if(cond){ ok++; } else { ko++; console.log('  ECHEC : ' + nom); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px;background:#111;color:#eee">
<script>
function agEsc(s){return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function agIcon(){return '<i></i>'} function agF(n){return Math.round(n)+' F'} function agN(n){return String(n)}
function agPick(b){ b.parentElement.querySelectorAll('button').forEach(x=>x.classList.remove('on')); b.classList.add('on'); }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); } function agToast(){}
window.estClient = c => c.role !== 'equipe';
let clients=[
 {id:1,name:'Awa Diop',role:'client'},
 {id:2,name:'Mariam',role:'equipe',equipe:{tarif_habituel:5000}},
 {id:3,name:'Kader',role:'equipe',equipe:{}}
];
const DB={tarifs:[{id:7,kind:'formule',name:'SOLO',price:15000,cost:0,collection_id:null,details:{photos:'3',livraison:'3 jours'},active:true,public:true}], prefs:null, upd:[], ins:[]};
const sb={ auth:{getUser:async()=>({data:{user:{id:'u1'}}})},
 from(tb){ const q={ _tb:tb, select(){return q}, eq(c,v){ if(c==='id') q._id=v; return q}, order(){return q}, not(){return q},
   async maybeSingle(){ return {data: tb==='user_settings' ? (DB.prefs?{id:1,user_preferences:DB.prefs}:null) : null}; },
   single(){ if(q._patch) q._row=Object.assign({},DB.tarifs.find(x=>x.id===q._id)||DB.tarifs[0],q._patch); return Promise.resolve({data:q._row,error:null}); },
   update(d){ DB.upd.push([tb,d]); if(tb==='user_settings') DB.prefs=d.user_preferences; q._patch=d; return q; },
   insert(d){ DB.ins.push([tb,d]); q._row=Object.assign({id:99},d); return q; },
   upsert(d){ DB.ups=d; DB.prefs=d.user_preferences; return Promise.resolve({}); },
   then(r){ r({data:[],error:null}); } }; return q; } };
DB.up=[]; DB.rm=[]; sb.storage={ from(){ return { upload: async (path)=>{ DB.up.push(path); return {error:null}; }, getPublicUrl: (path)=>({data:{publicUrl:'https://x.test/'+path}}), remove: async (l)=>{ DB.rm.push(...l); return {}; } }; } };
const CRM={tarifs:DB.tarifs,info:{charges:26000,seances:2},loaded:true}; async function crmLoad(){}
</script>
<script src="/prix.js"></script></body>`;
(async () => {
  const srv = http.createServer((q, r) => {
    if(q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end(PAGE); }
    const f = ROOT + q.url.split('?')[0]; if(!fs.existsSync(f)){ r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.css') ? 'text/css' : 'text/javascript'); r.end(fs.readFileSync(f));
  }).listen(0);
  const port = srv.address().port, b = await chromium.launch(), p = await b.newPage({ viewport: { width: 420, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + port + '/');
  await p.evaluate(() => { PX.cols = []; pxPackForm(7); });
  await p.waitForSelector('#pxCharges', { state: 'attached' });
  t('Plus de case unique « Ce que ça te coûte »', await p.locator('#pxPCost').count() === 0);
  t('Liste de choix de l\'équipe (2 personnes, pas les clients)', await p.locator('#pxChPers option').count() === 3);
  t('Le tarif habituel est affiché dans le choix', /5000 F/.test(await p.locator('#pxChPers option').nth(1).innerText()));
  t('Sans charge : pas de total affiché', (await p.locator('#pxChTot').innerText()) === '');
  await p.fill('#pxPPrice', '15000');
  await p.selectOption('#pxChPers', '2');
  t('Personne de l\'équipe : une ligne avec son tarif', await p.locator('#pxCharges .px-ch').count() === 1 && await p.locator('#pxCharges .px-ch-m').inputValue() === '5000');
  t('Le nom de la ligne contient son nom', /Mariam/.test(await p.locator('#pxCharges .px-ch-t').inputValue()));
  await p.selectOption('#pxChPers', '3');
  t('Sans tarif dans Équipe : ligne vide, à remplir', await p.locator('#pxCharges .px-ch').count() === 2 && await p.locator('#pxCharges .px-ch-m').nth(1).inputValue() === '');
  await p.locator('#pxCharges .px-ch-m').nth(1).fill('3000');
  await p.click('text=Ajouter une autre charge');
  await p.locator('#pxCharges .px-ch-t').nth(2).fill('Transport');
  await p.locator('#pxCharges .px-ch-m').nth(2).fill('1000');
  t('Total des charges = 9000', /9000 F/.test(await p.locator('#pxChTot').innerText()));
  const res = await p.locator('#pxCalc').innerText();
  t('Résultat : gain réel 15000 - 9000 - 13000 = -7000', /-7000 F/.test(res));
  t('Résultat : détaille le prix, les charges et les charges fixes', /paie 15000 F/.test(res) && /9000 F/.test(res) && /13000 F/.test(res));
  await p.fill('#pxPDur', '60');
  t('Gain par heure affiché dès qu\'il y a un temps', /par heure/.test(await p.locator('#pxCalc').innerText()));
  await p.locator('#pxCharges .ag-ibtn').nth(2).click();
  t('Supprimer une ligne met le total à jour (8000)', /8000 F/.test(await p.locator('#pxChTot').innerText()));
  await p.evaluate(() => pxPackSave(7));
  await p.waitForTimeout(300);
  const up = await p.evaluate(() => DB.upd.filter(u => u[0] === 'tarifs')[0][1]);
  t('Le pack garde le total comme coût (8000)', up.cost === 8000);
  t('Le détail des charges n\'est PAS dans le pack public', !JSON.stringify(up.details || {}).includes('Mariam') && !('charges' in (up.details || {})));
  const prefs = await p.evaluate(() => DB.prefs);
  t('Le détail est gardé en privé dans les réglages', prefs && prefs.pack_charges && prefs.pack_charges[7] && prefs.pack_charges[7].length === 2 && prefs.pack_charges[7][0].m === 5000);
  await p.evaluate(() => { DB.tarifs[0].cost = 8000; pxPackForm(7); });
  await p.waitForSelector('#pxCharges .px-ch');
  t('Rouvrir le pack : les lignes reviennent', await p.locator('#pxCharges .px-ch').count() === 2);
  await p.evaluate(() => { localStorage.clear(); DB.prefs = null; DB.tarifs[0].cost = 4000; pxPackForm(7); });
  t('Ancien pack avec un seul coût : une ligne « Charges »', await p.locator('#pxCharges .px-ch').count() === 1 && await p.locator('#pxCharges .px-ch-m').inputValue() === '4000');
  // ----- Option avec un autre prix (ex : Couple) -----
  await p.evaluate(() => {
    DB.tarifs.push({ id: 20, kind: 'option', name: 'Tenues traditionnelles', price: 10000, cost: 0, unit: 'fixe', includes: 'Pour les couples', active: true, public: true });
    PX.cols = [{ id: 1, nom: 'Mariage', options: [20] }, { id: 2, nom: 'Portrait', options: [20, 21] }, { id: 3, nom: 'Autre', options: [] }];
    DB.ins.length = 0; pxOptForm(20);
  });
  t('Bouton « Ajouter un autre prix (ex : Couple) » dans une option', /autre prix/.test(await p.locator('#pxOpt').innerText()));
  await p.click('text=Ajouter un autre prix');
  t('Nouveau formulaire : nom proposé « (Couple) »', await p.locator('#pxOName').inputValue() === 'Tenues traditionnelles (Couple)');
  t('Le prix est à remplir (vide)', await p.locator('#pxOPrice').inputValue() === '');
  t('Le texte explique que les collections sont reprises', /mêmes collections/.test(await p.locator('#pxOpt').innerText()));
  await p.fill('#pxOPrice', '15000');
  await p.evaluate(() => pxOptSave(null, ''));
  await p.waitForTimeout(300);
  const ins = await p.evaluate(() => DB.ins.filter(i => i[0] === 'tarifs')[0][1]);
  t('Nouvelle option enregistrée à 15000, type option', ins.kind === 'option' && ins.price === 15000 && ins.name === 'Tenues traditionnelles (Couple)');
  const cols = await p.evaluate(() => PX.cols.map(c => c.options.map(Number)));
  t('Ajoutée dans les mêmes collections que l\'original (1 et 2), pas dans 3', cols[0].includes(99) && cols[1].includes(99) && !cols[2].includes(99));
  await p.evaluate(() => pxOptForm(null, {}));
  await p.evaluate(() => { document.getElementById('pxOName').value = 'Autre'; document.getElementById('pxOPrice').value = '500'; pxOptSave(null, ''); });
  await p.waitForTimeout(300);
  t('Une option créée ensuite normalement ne se glisse pas dans les collections', await p.evaluate(() => PX.cols.every(c => !c.options.map(Number).includes(99) || c.id !== 3)));
  // ----- Photos d'une option -----
  await p.evaluate(() => { DB.ins.length = 0; DB.up.length = 0; pxOptForm(20); });
  t('Bloc « Photos pour le client » dans l\'option', /Photos pour le client/.test(await p.locator('#pxOpt').innerText()));
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 300, 200); return c.toDataURL('image/png').split(',')[1]; });
  const fich = n => Array.from({ length: n }, (_, i) => ({ name: 'tenue' + i + '.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }));
  await p.locator('#pxOGAdd input').setInputFiles(fich(3));
  await p.waitForFunction(() => document.querySelectorAll('#pxOG .px-ogi').length === 3);
  t('3 miniatures affichées avec le compteur', /3 \/ 20/.test(await p.locator('#pxOG').innerText()));
  await p.locator('#pxOG .px-ogx').nth(1).click();
  t('Retirer une photo la fait disparaître', await p.locator('#pxOG .px-ogi').count() === 2);
  await p.locator('#pxOGAdd input').setInputFiles(fich(25));
  await p.waitForFunction(() => document.querySelectorAll('#pxOG .px-ogi').length >= 20);
  t('Maximum 20 photos', await p.locator('#pxOG .px-ogi').count() === 20);
  t('Au maximum, le bouton Ajouter disparaît', !(await p.locator('#pxOGAdd').isVisible()));
  for (let k = 0; k < 17; k++) await p.locator('#pxOG .px-ogx').first().click();
  await p.evaluate(() => pxOptSave(20, ''));
  await p.waitForTimeout(500);
  const gal = await p.evaluate(() => CRM.tarifs.find(x => x.id === 20).details);
  t('3 photos envoyées dans le dossier public', (await p.evaluate(() => DB.up.length)) === 3);
  t('Les adresses sont gardées dans details.galerie', gal && gal.galerie && gal.galerie.length === 3 && /^https:\/\/x\.test\/.+\/tenues\//.test(gal.galerie[0].u));
  await p.evaluate(() => pxOptForm(20));
  await p.waitForFunction(() => document.querySelectorAll('#pxOG .px-ogi').length === 3);
  await p.locator('#pxOG .px-ogx').first().click();
  await p.evaluate(() => pxOptSave(20, ''));
  await p.waitForTimeout(400);
  t('Photo retirée puis enregistrée : effacée du stockage', await p.evaluate(() => DB.rm.length) === 1);
  // Pages publiques (le détail est testé dans test_tenues_client.js)
  for (const f of ['reserver.html', 'tarifs.html']) {
    const src = fs.readFileSync(ROOT + '/' + f, 'utf8');
    t(f + ' : charge tenues-client.js avant le script de la page et affiche les tenues', src.indexOf('tenues-client.js') > 0 && src.indexOf('tenues-client.js') < src.indexOf('TN.qtyOf') && /TN\.html\(/.test(src));
  }
  // ----- Partager les tenues -----
  await p.evaluate(() => {
    const mk = c => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 400, 300); return cv.toDataURL('image/png'); };
    CRM.tarifs.find(x => x.id === 20).details = { galerie: ['#c33', '#3c3', '#33c', '#cc3', '#3cc'].map(c => ({ u: mk(c) })) };
    window.__shared = []; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async d => { window.__shared.push(d.files.map(f => f.name + ':' + f.type + ':' + f.size)); }, configurable: true });
    pxOptForm(20);
  });
  t('Bouton « Partager les tenues » dans l\'option', /Partager les tenues/.test(await p.locator('#pxOpt').innerText()));
  await p.click('text=Partager les tenues');
  t('Feuille de partage : 5 tenues cochées avec numéros', await p.locator('#pxTnG .px-tni.sel').count() === 5 && /5 \/ 5/.test(await p.locator('#pxTnN').innerText()));
  await p.locator('#pxTnG .px-tni').nth(1).click();
  t('Décocher une tenue : 4 / 5', /4 \/ 5/.test(await p.locator('#pxTnN').innerText()));
  await p.locator('.px-tnr').nth(0).locator('text=Partager').click();
  await p.waitForFunction(() => window.__shared.length === 1, null, { timeout: 8000 });
  const g1 = await p.evaluate(() => window.__shared[0]);
  t('Grille : un seul fichier JPEG', g1.length === 1 && /\.jpg:image\/jpeg:\d{4,}/.test(g1[0]));
  await p.locator('.px-tnr').nth(2).locator('text=Partager').click();
  await p.waitForFunction(() => window.__shared.length === 2, null, { timeout: 8000 });
  const g2 = await p.evaluate(() => window.__shared[1]);
  t('Photos une par une : 4 fichiers, numéros d\'origine (1, 3, 4, 5)', g2.length === 4 && g2.map(x => x.split(':')[0]).join(',') === 'tenue-1.jpg,tenue-3.jpg,tenue-4.jpg,tenue-5.jpg');
  const jp = '/tmp/claude-0/-home-user-hyperapp-henzo/9a273f57-9d85-56ae-92f4-a9aa1b9f7184/scratchpad/jp/node_modules/jspdf/dist/jspdf.umd.min.js';
  if (fs.existsSync(jp)) {
    await p.addScriptTag({ content: fs.readFileSync(jp, 'utf8') });
    await p.locator('.px-tnr').nth(1).locator('text=Partager').click();
    await p.waitForFunction(() => window.__shared.length === 3, null, { timeout: 8000 });
    const g3 = await p.evaluate(() => window.__shared[2]);
    t('PDF : un fichier PDF', g3.length === 1 && /\.pdf:application\/pdf:\d{3,}/.test(g3[0]));
  }
  // sans partage possible : le fichier est enregistré
  await p.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); });
  const dl = p.waitForEvent('download', { timeout: 8000 });
  await p.locator('.px-tnr').nth(0).locator('text=Enregistrer').click();
  t('Enregistrer : télécharge la grille', /\.jpg$/.test((await dl).suggestedFilename()));
  // Réservation reçue : tenues choisies affichées
  const out = fs.readFileSync(ROOT + '/outils.js', 'utf8'), i0 = out.indexOf('function otTenuesDe'), i1 = out.indexOf('function otOpenResa');
  await p.evaluate(code => (0, eval)(code), out.slice(i0, i1));
  const lu = await p.evaluate(() => otTenuesDe('Collection : Mariage\nTenue choisie (Tenues traditionnelles) : n°3 [img:https://x.test/a.jpg]\nTenue choisie (Tenues traditionnelles) : n°5 [img:https://x.test/b.jpg]\nMerci !'));
  t('Réservation reçue : 2 tenues reconnues avec leur photo', lu.imgs.length === 2 && lu.imgs[0].l === 'n°3 · Tenues traditionnelles' && lu.imgs[1].u === 'https://x.test/b.jpg');
  t('Réservation reçue : le message ne montre plus les adresses', lu.texte === 'Collection : Mariage\nMerci !');
  t('Notes de séance : adresses retirées', await p.evaluate(() => otSansImg('Tenue choisie (A) : n°1 [img:https://x.test/a.jpg]')) === 'Tenue choisie (A) : n°1');
  await p.screenshot({ path: '/tmp/claude-0/charges.png' });
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close();
  console.log('\n' + ok + ' OK, ' + ko + ' ECHEC'); process.exit(ko ? 1 : 0);
})();
