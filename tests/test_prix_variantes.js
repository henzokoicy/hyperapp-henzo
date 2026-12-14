// Variantes d'un pack dans l'app : ajouter une variante (copie), garder le nom, ne pas confondre avec "Dupliquer"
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
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); } function agToast(m){ window.__toast=m; }
window.__prompts = [];
async function agPrompt(msg, def){ window.__asked = (window.__asked||[]).concat([msg]); return window.__prompts.length ? window.__prompts.shift() : null; }
window.estClient = c => c.role !== 'equipe';
let clients=[ {id:1,name:'Awa Diop',role:'client'}, {id:2,name:'Mariam',role:'equipe',equipe:{tarif_habituel:5000}} ];
let nextId = 100;
const DB={tarifs:[
  {id:7,kind:'formule',name:'SOLO',price:15000,cost:4000,duration_min:60,collection_id:1,position:0,details:{photos:'3',livraison:'3 jours'},active:true,public:true},
  {id:8,kind:'formule',name:'DUO',price:25000,cost:0,collection_id:1,position:1,details:{photos:'6'},active:true,public:true}
], prefs:{pack_charges:{7:[{t:'Maquilleuse',m:4000,p:null}]}}, upd:[], ins:[]};
const sb={ auth:{getUser:async()=>({data:{user:{id:'u1'}}})},
 from(tb){ const q={ _tb:tb, select(){return q}, eq(c,v){ if(c==='id') q._id=v; return q}, order(){return q}, not(){return q},
   async maybeSingle(){ return {data: tb==='user_settings' ? {id:1,user_preferences:DB.prefs} : null}; },
   single(){ if(q._patch) q._row=Object.assign({},DB.tarifs.find(x=>x.id===q._id)||DB.tarifs[0],q._patch); return Promise.resolve({data:q._row,error:null}); },
   update(d){ DB.upd.push([tb,d,q._id]); if(tb==='user_settings') DB.prefs=d.user_preferences; q._patch=d; const th={ eq(c,v){ q._id=v; DB.upd[DB.upd.length-1][2]=v; return th; }, select(){ return q; }, single(){ return q.single(); }, then(r){ r({data:null,error:null}); } }; return th; },
   insert(d){ DB.ins.push([tb,d]); q._row=Object.assign({id:nextId++},d); return q; },
   upsert(d){ DB.prefs=d.user_preferences; return Promise.resolve({}); },
   then(r){ r({data:[],error:null}); } }; return q; } };
const CRM={tarifs:DB.tarifs,info:{charges:26000,seances:2},loaded:true}; async function crmLoad(){}
window.crmRenderTarifs = function(){ window.__rendu = (window.__rendu||0)+1; };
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
  await p.evaluate(() => { PX.cols = [{ id: 1, nom: 'Shooting solo' }]; });

  // 1) Pack sans variante : on explique qu'il faut d'abord l'enregistrer (nouveau) ou on propose d'en ajouter
  await p.evaluate(() => pxPackForm(null));
  t('nouveau pack : message "enregistre d\'abord"', /Enregistre d.abord/.test(await p.innerText('#pxPack')));
  await p.evaluate(() => agCloseSheet('pxPack'));
  await p.evaluate(() => pxPackForm(7));
  t('pack existant : bloc Variantes avec champ de nom', await p.locator('#pxPVar').count() === 1 && /Ajouter une variante/.test(await p.innerText('#pxPack')));
  await p.evaluate(() => agCloseSheet('pxPack'));

  // 2) Ajouter une variante : le pack d'origine devient "Au studio", la copie "Hors studio"
  await p.evaluate(() => { window.__prompts = ['Au studio', 'Hors studio']; return pxVarAjouter(7); });
  const asked = await p.evaluate(() => window.__asked);
  t('2 questions : nom du pack actuel, puis nom de la variante', asked.length === 2 && /tel qu/.test(asked[0]) && /nouvelle variante/.test(asked[1]));
  const ins = await p.evaluate(() => DB.ins.filter(i => i[0] === 'tarifs').map(i => i[1]));
  t('une seule ligne créée', ins.length === 1);
  t('copie : nom "SOLO - Hors studio"', ins[0].name === 'SOLO - Hors studio');
  t('copie : prix, durée, contenu repris', ins[0].price === 15000 && ins[0].duration_min === 60 && ins[0].details.photos === '3' && ins[0].details.livraison === '3 jours');
  t('copie : même collection', ins[0].collection_id === 1);
  t('copie : groupe = pack d\'origine, nom Hors studio', ins[0].details.variante.g === 7 && ins[0].details.variante.nom === 'Hors studio');
  const upd = await p.evaluate(() => DB.upd.filter(u => u[0] === 'tarifs').map(u => u[1]));
  const o1 = upd.filter(u => u.details && u.details.variante);
  t('l\'original devient la variante "Au studio"', o1.length === 1 && o1[0].details.variante.g === 7 && o1[0].details.variante.nom === 'Au studio' && o1[0].details.photos === '3');
  const ch = await p.evaluate(() => (DB.prefs.pack_charges || {})[100]);
  t('les charges sont copiées sur la variante', Array.isArray(ch) && ch.length === 1 && ch[0].t === 'Maquilleuse' && ch[0].m === 4000);
  t('la fiche de la variante s\'ouvre pour mettre son prix', await p.locator('#pxPack').count() === 1 && /SOLO - Hors studio/.test(await p.inputValue('#pxPName')));
  t('message de confirmation', /Variante ajoutée/.test(await p.evaluate(() => window.__toast)));
  await p.evaluate(() => agCloseSheet('pxPack'));

  // 3) Une 3e variante : une seule question (le nom du pack d'origine est déjà connu)
  await p.evaluate(() => { window.__asked = []; window.__prompts = ['Extérieur']; return pxVarAjouter(7); });
  t('3e variante : une seule question', (await p.evaluate(() => window.__asked)).length === 1);
  const g = await p.evaluate(() => pxVarListe(CRM.tarifs.find(x => x.id === 7)).map(x => pxVarNom(x)));
  t('le groupe a 3 variantes : Au studio, Hors studio, Extérieur', g.join('|') === 'Au studio|Hors studio|Extérieur');
  await p.evaluate(() => agCloseSheet('pxPack'));
  // 3b) depuis une variante, on ajoute dans le même groupe
  await p.evaluate(() => { window.__asked = []; window.__prompts = ['Mariage']; return pxVarAjouter(100); });
  const g2 = await p.evaluate(() => pxVarListe(CRM.tarifs.find(x => x.id === 7)).length);
  t('depuis une variante : même groupe (4 variantes)', g2 === 4);
  const dernier = await p.evaluate(() => DB.ins.filter(i => i[0] === 'tarifs').slice(-1)[0][1]);
  t('nom de la copie depuis une variante : base + variante (pas "SOLO - Hors studio - Mariage")', dernier.name === 'SOLO - Mariage');
  await p.evaluate(() => agCloseSheet('pxPack'));
  // 3c) annulation : rien n'est créé
  const avant = await p.evaluate(() => DB.ins.length);
  await p.evaluate(() => { window.__prompts = [null]; return pxVarAjouter(8); });
  t('annulation : rien de créé ni modifié', (await p.evaluate(() => DB.ins.length)) === avant && !(await p.evaluate(() => CRM.tarifs.find(x => x.id === 8).details.variante)));

  // 4) Enregistrer le pack d'origine garde sa variante
  await p.evaluate(() => { DB.upd.length = 0; pxPackForm(7); });
  t('formulaire : le nom de la variante est affiché', (await p.inputValue('#pxPVar')) === 'Au studio');
  await p.evaluate(() => pxPackSave(7));
  const sv = await p.evaluate(() => DB.upd.filter(u => u[0] === 'tarifs')[0][1]);
  t('enregistrer : la variante est gardée (groupe + nom)', sv.details.variante && sv.details.variante.g === 7 && sv.details.variante.nom === 'Au studio');
  // 4b) renommer la variante
  await p.evaluate(() => { DB.upd.length = 0; pxPackForm(7); document.getElementById('pxPVar').value = 'En studio'; return pxPackSave(7); });
  const rn = await p.evaluate(() => DB.upd.filter(u => u[0] === 'tarifs')[0][1]);
  t('renommer : nouveau nom, même groupe', rn.details.variante.nom === 'En studio' && rn.details.variante.g === 7);
  // 4c) vider le nom : le pack n'est plus une variante
  await p.evaluate(() => { DB.upd.length = 0; pxPackForm(7); document.getElementById('pxPVar').value = ''; return pxPackSave(7); });
  const cl = await p.evaluate(() => DB.upd.filter(u => u[0] === 'tarifs')[0][1]);
  t('nom vidé : plus de variante', !cl.details.variante);
  // 4d) un pack sans variante qu'on enregistre n'en gagne pas
  await p.evaluate(() => { DB.upd.length = 0; pxPackForm(8); return pxPackSave(8); });
  const sv8 = await p.evaluate(() => DB.upd.filter(u => u[0] === 'tarifs')[0][1]);
  t('pack sans variante : reste sans variante', !sv8.details.variante);

  // 5) Dupliquer ne crée pas de fausse variante
  await p.evaluate(() => { CRM.tarifs.find(x => x.id === 100).details.variante = { g: 7, nom: 'Hors studio' }; DB.ins.length = 0; return pxDupPack(100); });
  const dup = await p.evaluate(() => DB.ins.filter(i => i[0] === 'tarifs')[0][1]);
  t('dupliquer : la copie n\'est pas une variante', !dup.details || !dup.details.variante);

  // 6) Affichage dans la liste : nom de la variante
  t('pxVarNom lit le nom', (await p.evaluate(() => pxVarNom(CRM.tarifs.find(x => x.id === 100)))) === 'Hors studio');
  t('aucune erreur JS', errs.length === 0);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); if(errs.length) console.log(errs.join('\n'));
  await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
