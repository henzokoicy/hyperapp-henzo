// Choix des photos par le client, côté Super App (depots.js + depots-choix.js) : créer le lien, protections, suivi en direct, sélection reçue — faux serveur
const { chromium } = require('playwright'), fs = require('fs'), http = require('http'), path = require('path');
const ROOT = path.join(__dirname, '..'), CAPT = process.env.CAPTURES; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const ID = 'abcdefghijklmnop';
const PAGE = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>:root{--card:#1c261e;--border:#33402f;--lime:#b6d86a;--danger:#ff6b5a}*{box-sizing:border-box}body{margin:0;background:#141c16;color:#eef1e8;font:15px system-ui}button,select,textarea,input{font:inherit}button{border:0;border-radius:12px;padding:10px;background:#2a372c;color:#eef1e8;min-width:0}.btn-primary{background:#b6d86a;color:#141c16;font-weight:700}.ag-sheet{position:fixed;inset:0;overflow:auto;background:#141c16;padding:16px}.item-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px}.ag-hint{color:#a9b5a3;font-size:13px;margin:6px 0}.ag-lbl{display:block;margin:14px 0 6px;font-weight:600}select,textarea,input[type=number]{width:100%;padding:12px;border-radius:12px;background:#0f1511;color:inherit;border:1px solid var(--border)}.ag-actions{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.ag-act{background:none;font-size:12px;padding:6px 0}.close{position:fixed;right:8px;top:8px}</style><body><div id="galBody"><div>liste</div></div>
<script>
function agIcon(){return '<svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke=currentColor><circle cx=12 cy=12 r=8 /></svg>'}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.className='ag-sheet'; d.innerHTML=h; document.body.appendChild(d); }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
window._al=[]; function agAlert(m){ _al.push(m); } window._to=[]; function agToast(m){ _to.push(m); } function agConfirm(){ return Promise.resolve(true); } window._pr='5'; function agPrompt(){ return Promise.resolve(_pr); }
var galPwd='mdp', galCurrent=null, CA_ITEMS=[]; window._op=[]; window.open=u=>_op.push(u); window._put=[]; window._evts=[]; window._panne=false; window._404=false;
const F=[0,1,2,3].map(i=>({cle:'k'+i,nom:'_885019'+i+'.RW2',taille:2e7,date:'2026-12-25T10:00:00Z'}));
var P={id:'${ID}',nom:'Shooting 25 décembre',code:'111111',actif:true,ouvert:true,cree:'2026-12-25T10:00:00Z',lien:'https://g.test/depot.html?d=${ID}',choix:null,nb:4};
window.gens=[]; window.journal=[];
function vue(){ return P.choix && Object.assign({}, P.choix, {total:4,pretes:3,echecs:0,horsChoix:1,gens:gens.slice(),journal:journal.slice(),push:false}); }
async function galApi(p,o){ o=o||{}; const m=o.method||'GET'; if(_panne) throw new Error('Failed to fetch');
  if(p.startsWith('/api/admin/choix/direct')){ const e=_evts; _evts=[]; return {maintenant:Date.now(),push:false,evts:e}; }
  if(p==='/api/admin/depots/etat') return {r2:true}; if(p==='/api/admin/depots') return {depots:[P]};
  if(p.endsWith('/fichiers')) return {fichiers:F,enCours:[],apercus:{actif:false,total:0}};
  if(p.endsWith('/choix')){ if(_404) throw new Error('Erreur 404'); if(m==='PUT'){ _put.push(o.json); P.choix=Object.assign({actif:true,ouvert:true,code:'482913',max:0,note:'',expire:null,lien:'https://g.test/choix.html?c=zzzzzzzzzzzzzzzz',protection:{filigrane:'fort',taille:1600,clicDroit:true,nomClient:false,masquer:false}},P.choix||{}); ['max','note','actif'].forEach(k=>{ if(o.json[k]!==undefined) P.choix[k]=k==='max'?Number(o.json[k]):o.json[k]; }); if(o.json.protection) P.choix.protection=o.json.protection; if(o.json.retirer) gens.find(g=>g.id===o.json.retirer).retire=true; } return {choix:vue()}; }
  throw new Error('inconnu '+p); }
</script><script src="/depots.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { const f = q.url.split('?')[0]; if(/^\/depots(-choix)?\.js$/.test(f)){ r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(ROOT + f)); } else { r.setHeader('content-type', 'text/html'); r.end(PAGE); } }).listen(0);
  const nav = await chromium.launch();
  for(const [nom, w] of [['tel', 360], ['ordi', 1200]]){
    const p = await nav.newPage({ viewport: { width: w, height: 800 } }), errs = []; p.setDefaultTimeout(7000); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForFunction(() => window.depChoixCarte && document.querySelector('.ag-coffre'));
    await p.evaluate(id => depotsOuvrirPortail(id), ID); await p.click('text=Créer le lien de choix'); if(CAPT) await p.screenshot({ path: CAPT + '/app-' + nom + '-1.png', fullPage: false });
    await p.fill('#dcMax', '20'); await p.selectOption('#dcFil', 'signature'); await p.check('#dcNom'); await p.click('#depChoix >> text=Créer le lien >> nth=-1'); await p.waitForSelector('#dcCorps');
    const put = await p.evaluate(() => _put[0]); t(nom + ' : création avec protections', put.max === '20' && put.protection.filigrane === 'signature' && put.protection.nomClient === true && put.protection.taille === 1600 && put.sansCode === false);
    t(nom + ' : lien de choix et code affichés', /choix\.html/.test(await p.innerText('#dcLien')) && /482913/.test(await p.innerText('#dcLien')));
    await p.click('#depChoix >> text=Envoyer sur WhatsApp'); const wa = decodeURIComponent(await p.evaluate(() => _op.pop())); t(nom + ' : message qui vouvoie, avec le bon lien', /choix\.html/.test(wa) && !/depot\.html/.test(wa) && /vous/.test(wa) && !/\b(tu|tes|ton)\b/.test(wa));
    await p.evaluate(() => { const n = Date.now(); gens.push({ id: 'g1', nom: '<img src=x onerror=window.pirate=1>Awa', tel: '2250701020304', vu: n, nb: 2, noms: ['_8850190', '_8850192'], cles: ['k0', 'k2'], vues: 3, ajouts: 3, retraits: 1, temps: 95, enLigne: true, ici: '_8850193', message: '' }); journal.push({ t: n - 9000, g: 'g1', a: 'coeur', n: '_8850191' }, { t: n, g: 'g1', a: 'retire', n: '_8850191' }); });
    await p.waitForSelector('text=regarde _8850193', { timeout: 5000 }); t(nom + ' : la personne apparaît toute seule', /2\/20/.test(await p.innerText('#dcCorps')) && /3\/4/.test(await p.innerText('#dcCorps')) && !(await p.evaluate(() => window.pirate)));
    if(CAPT){ await p.evaluate(() => { gens[0].nom = 'Awa'; }); await p.waitForTimeout(3300); await p.screenshot({ path: CAPT + '/app-' + nom + '-2.png', fullPage: false }); await p.evaluate(() => document.getElementById('depChoix').scrollTo(0, 9999)); await p.waitForTimeout(200); await p.screenshot({ path: CAPT + '/app-' + nom + '-3.png' }); }
    await p.click('#dcCorps >> text=En direct'); t(nom + ' : cœur retiré visible en direct', /a retiré le cœur de _8850191/.test(await p.innerText('#dcCorps')));
    await p.evaluate(() => { _panne = true; }); await p.waitForSelector('text=Connexion perdue', { timeout: 5000 }); await p.evaluate(() => { _panne = false; }); await p.waitForSelector('text=Connexion perdue', { state: 'detached', timeout: 5000 }); t(nom + ' : coupure dite puis reprise seule', true);
    await p.click('text=Clients (1)'); t(nom + ' : rien ne dépasse en largeur', await p.evaluate(() => { const e = document.getElementById('depChoix'); return e.scrollWidth <= e.clientWidth; }));
    await p.click('text=Voir ses photos'); t(nom + ' : ses photos seulement, déjà cochées', await p.locator('.dp-t').count() === 2 && /2 sélectionnés/.test(await p.innerText('#dpBarreFixe')));
    await p.click('text=Tout afficher'); t(nom + ' : tout afficher', await p.locator('.dp-t').count() === 4 && !(await p.$('#dpBarreFixe')));
    await p.evaluate(() => { _to.length = 0; _evts = [{ t: Date.now(), depot: 'd', g: 'g1', nom: 'Awa', a: 'coeur', n: 'A1' }, { t: Date.now() + 1, depot: 'd', g: 'g1', nom: 'Awa', a: 'retire', n: 'A1' }]; }); await p.waitForFunction(() => _to.some(x => /Awa a mis un cœur sur A1, a retiré le cœur de A1/.test(x)), null, { timeout: 22000 }); t(nom + ' : alerte ailleurs dans l\'application', true);
    await p.evaluate(() => { _404 = true; P.choix = null; depotsDetail(P.id); }); await p.click('text=Créer le lien de choix'); await p.click('#depChoix >> text=Créer le lien >> nth=-1'); await p.waitForFunction(() => _al.length); t(nom + ' : serveur pas à jour, message clair', /Render/.test(await p.evaluate(() => _al[0])));
    t(nom + ' : aucune erreur', !errs.length); errs.forEach(e => console.log(e)); await p.close();
  }
  await nav.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); console.log('1 ECHEC'); process.exit(1); });
