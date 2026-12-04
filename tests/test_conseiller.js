// Conseiller : règles sur de fausses données (notes, clients, séances, argent) + boutons Ignorer / Corriger.
const { chromium } = require('playwright');
const fs = require('fs');
const ROOT = '/home/user/hyperapp-henzo';
let ok = 0, ko = 0;
const t = (nom, cond) => { if(cond){ ok++; } else { ko++; console.log('  ECHEC : ' + nom); } };
const iso = j => new Date(Date.now() - j * 86400000).toISOString();
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<div class="page active" id="page-notes"><div class="container"><div id="x">notes</div></div></div>
<div class="page" id="page-photo"><div class="container"></div></div>
<script>
const _upd=[]; const _del=[];
function agEsc(s){return String(s)} function agIcon(){return ''}
function agSheet(id,h){ const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
async function dbUpdate(t,id,d){ _upd.push([t,id,d]); return Object.assign({id},d); }
async function dbDelete(t,id){ _del.push([t,id]); return true; }
function renderNotes(){}
let notes=[
 {id:1,title:'Idée shooting',content:'plage au lever du soleil',created_at:'${iso(2)}'},
 {id:2,title:'test',content:'essai',created_at:'${iso(1)}'},
 {id:3,title:'Facture Awa',content:'penser à envoyer',created_at:'${iso(50)}'},
 {id:4,title:'Facture Awa',content:'penser à envoyer',created_at:'${iso(5)}'},
 {id:5,title:'Appeler Moussa',content:'devis',reminder_date:'${iso(4)}',reminder_sent:false,created_at:'${iso(6)}'},
 {id:6,title:'',content:'',created_at:'${iso(1)}'},
 {id:7,title:'Ancienne mais épinglée',content:'garder',pinned:true,created_at:'${iso(90)}'}
];
let clients=[
 {id:1,name:'Awa Diop',phone:'+221 77 111 22 33',email:''},
 {id:2,name:'Awa D.',phone:'221-77-111-22-33',email:''},
 {id:3,name:'Client Test',phone:'1',email:'a@b.c'},
 {id:4,name:'Sans Contact',phone:'',email:''},
 {id:5,name:'Fatou',phone:'771234567',email:'',role:'equipe'}
];
let shoots=[
 {id:1,type:'Portrait',client_id:1,date:'${iso(10)}',price:50000,montant_recu:0},
 {id:2,type:'Mariage',client_id:null,date:'${iso(1)}',price:0,montant_recu:0},
 {id:3,type:'Portrait',client_id:1,date:'${iso(20)}',price:30000,montant_recu:30000}
];
let txs=[
 {id:1,type:'depense',amount:5000,category:'Transport',note:'taxi',date:'2026-12-01'},
 {id:2,type:'depense',amount:5000,category:'Transport',note:'taxi',date:'2026-12-01'},
 {id:3,type:'depense',amount:0,category:'Autre',note:'',date:'2026-12-02'},
 {id:4,type:'revenu',amount:100,category:'',note:'vente',date:'2026-12-02'}
];
let reminders=[{id:9,text:'Vieux rappel',due_date:'${iso(5)}',sent:false}];
let coffres=[], inspirations=[];
function showTab(){} function delClient(){} function delShoot(){} function delTx(){}
</script>
<script src="/conseiller.js"></script>`;
(async () => {
  const http = require('http');
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/conseiller.js')){ r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(ROOT + '/conseiller.js')); } else { r.setHeader('content-type', 'text/html'); r.end(PAGE); } }).listen(0);
  const port = srv.address().port;
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + port + '/');
  await p.waitForTimeout(300);
  const cles = async parties => p.evaluate(x => window.agConseiller.conseilsPour(x).map(c => c.cle), parties);
  const notes = await cles(['notes']);
  t('note vide', notes.includes('note-vide-6'));
  t('note test', notes.includes('note-test-2'));
  t('note doublon (la plus récente)', notes.includes('note-doublon-4') && !notes.includes('note-doublon-3'));
  t('rappel passé', notes.includes('note-rappel-5'));
  t('note ancienne', notes.includes('note-vieille-3'));
  t('note épinglée pas signalée', !notes.some(c => c.endsWith('-7')));
  t('note récente pas signalée', !notes.some(c => c.endsWith('-1')));
  t('rappel jamais envoyé', notes.includes('rappel-9'));
  const cl = await cles(['clients']);
  t('client test', cl.includes('client-test-3'));
  t('client sans contact', cl.includes('client-contact-4'));
  t('client doublon numéro', cl.includes('client-doublon-2'));
  t('équipe pas contrôlée', !cl.some(c => c.endsWith('-5')));
  const se = await cles(['seances']);
  t('séance sans prix', se.includes('seance-prix-2'));
  t('séance sans client', se.includes('seance-client-2'));
  t('séance impayée', se.includes('seance-impaye-1'));
  t('séance payée pas signalée', !se.some(c => c.endsWith('-3')));
  const ar = await cles(['argent']);
  t('doublon argent', ar.includes('tx-doublon-2') && !ar.includes('tx-doublon-1'));
  t('montant zéro', ar.includes('tx-zero-3'));
  t('sans catégorie', ar.includes('tx-cat-4'));
  const ge = await cles(['general']);
  t('idée coffres', ge.includes('idee-coffres'));
  t('idée inspiration', ge.includes('idee-inspi'));
  t('pas d\'idée rappel si une note en a déjà un', !ge.includes('idee-rappel-notes'));
  // Bouton + pastille
  t('bouton posé sur la page notes', await p.locator('#page-notes .cs-bouton').count() === 1);
  t('pastille avec un nombre', /\d/.test(await p.locator('#page-notes .cs-bouton').innerText()));
  // Panneau
  await p.locator('#page-notes .cs-bouton').click();
  t('panneau ouvert', await p.locator('#agConseils .cs-carte').count() > 5);
  // Ignorer
  const avant = (await cles(['notes'])).length;
  await p.locator('#agConseils .cs-ign').first().click();
  await p.waitForTimeout(100);
  t('ignorer enlève un conseil', (await cles(['notes'])).length === avant - 1);
  t('ignorer gardé sur l\'appareil', await p.evaluate(() => JSON.parse(localStorage.getItem('ag_conseils_ignores')).length) === 1);
  // Corriger = archiver (rien sans clic)
  t('rien modifié avant le clic', await p.evaluate(() => _upd.length) === 0);
  await p.locator('#agConseils .cs-ok').first().click();
  await p.waitForTimeout(400);
  const maj = await p.evaluate(() => _upd[0]);
  t('corriger enregistre (archiver ou rappel)', maj && maj[0] === 'notes' && (maj[2].archived === true || maj[2].reminder_date === null));
  // Revoir les ignorés
  await p.locator('#agConseils .cs-reset').click();
  await p.waitForTimeout(100);
  t('revoir les ignorés', await p.evaluate(() => JSON.parse(localStorage.getItem('ag_conseils_ignores')).length) === 0);
  t('aucune erreur JS', errs.length === 0);
  if(errs.length) console.log(errs);
  await b.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
