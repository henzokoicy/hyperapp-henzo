// Conseiller : règles sur de fausses données (notes, clients, séances, argent) + boutons Ignorer / Corriger.
const { chromium } = require('playwright');
const fs = require('fs');
const ROOT = '/home/user/hyperapp-henzo';
let ok = 0, ko = 0;
const t = (nom, cond) => { if(cond){ ok++; } else { ko++; console.log('  ECHEC : ' + nom); } };
const iso = j => new Date(Date.now() - j * 86400000).toISOString();
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<div class="page" id="page-dash"><div class="container"></div></div>
<div class="page active" id="page-notes"><div class="container"><div id="x">notes</div></div></div>
<div class="page" id="page-photo"><div class="container"></div></div>
<script>
const _upd=[]; const _del=[];
function agEsc(s){return String(s)} function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; }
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
let _delNote=[]; async function delNote(id){ _delNote.push(id); }
function showTab(){} function delClient(){} function delShoot(){} function delTx(){}
const _ins=[]; let _id=100;
async function dbInsert(t,d){ const r=Object.assign({id:++_id},d); _ins.push([t,r]); return r; }
function statutSeanceSelonDate(){ return 'planifie'; } function refreshAll(){}
const _wa=[]; window.open=function(u){ _wa.push(u); };
window.PF={loaded:true,list:[
 {id:1,type:'proforma',numero:'PF-1',client:{nom:'Awa Diop',tel:'0777112233'},statut:'envoyee',date_emission:'${iso(9).slice(0,10)}',total_ttc:80000},
 {id:2,type:'proforma',numero:'PF-2',client:{nom:'Moussa',tel:'0700000000'},statut:'acceptee',date_emission:'${iso(3).slice(0,10)}',total_ttc:120000,acompte_pct:30,objet:'Mariage'},
 {id:3,type:'finale',numero:'FAC-3',client:{nom:'Paul',tel:'0711111111'},statut:'emise',date_emission:'${iso(15).slice(0,10)}',total_ttc:50000,deja_paye:0},
 {id:4,type:'simple',numero:'FAC-4',client:{nom:'Léa',tel:'0722222222',email:'lea@x.com'},statut:'payee',date_emission:'${iso(4).slice(0,10)}',total_ttc:40000,objet:'Portrait'},
 {id:5,type:'simple',numero:'FAC-5',client:{nom:'Zoé'},statut:'payee',date_emission:'${iso(4).slice(0,10)}',total_ttc:20000,objet:'Déjà liée'}
]};
shoots.push({id:60,type:'Mariage',client_id:1,date:'${iso(-3)}',price:90000,montant_recu:0,notes:''});
shoots.push({id:50,type:'Autre',client_id:null,date:'${iso(2)}',price:20000,montant_recu:20000,notes:'Créée depuis la facture FAC-5'});
window.PR={charge:true,kits:[{id:1,nom:'Sac vide',items:[]},{id:2,nom:'Sac plein',items:[{nom:'a'}],lieu:'Tiroir'},{id:3,nom:'Sans lieu',items:[{nom:'a'}]}],
 preps:[{id:7,titre:'Mariage Awa',date_evt:'${iso(5).slice(0,10)}',statut:'prete',suivi:{}}]};
window.prDeLaSeance=function(){return null;}; window.prDepuisSeance=function(){}; window.prBilan=function(){}; window.prKitForm=function(){};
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
  const fa = await cles(['factures']);
  t('facture : pro forma sans réponse', fa.includes('fact-sansrep-1'));
  t('facture : acceptée pas facturée', fa.includes('fact-acceptee-2'));
  t('facture : impayée', fa.includes('fact-impayee-3'));
  t('facture : créer la séance (payée sans séance)', fa.includes('fact-seance-4'));
  t('facture : séance déjà créée = rien', !fa.includes('fact-seance-5'));
  t('facture : acceptée propose aussi la séance', fa.includes('fact-seance-2'));
  const kt = await cles(['kits']);
  t('kit vide', kt.includes('kit-vide-1'));
  t('kit sans emplacement', kt.includes('kit-lieu-3') && !kt.includes('kit-lieu-2'));
  t('checklist passée pas finie', kt.includes('prep-bilan-7'));
  t('séance à venir sans checklist', (await cles(['seances'])).includes('seance-checklist-60'));
  // Relance WhatsApp et créer la séance
  await p.evaluate(() => { const c = window.agConseiller.conseilsPour(['factures']).find(x => x.cle === 'fact-impayee-3'); return c.action.fait(); });
  t('relance WhatsApp ouvre wa.me avec le numéro', await p.evaluate(() => _wa.length === 1 && _wa[0].includes('wa.me/225') && _wa[0].includes('FAC-3')));
  await p.evaluate(() => { const c = window.agConseiller.conseilsPour(['factures']).find(x => x.cle === 'fact-seance-4'); c.action.fait(); });
  t('fenêtre créer la séance', await p.locator('#agCreerSeance #csNom').inputValue() === 'Léa');
  t('prix repris de la facture', await p.locator('#agCreerSeance #csPrix').inputValue() === '40000');
  await p.locator('#agCreerSeance #csOk').click(); await p.waitForTimeout(300);
  const ins = await p.evaluate(() => _ins.map(x => [x[0], x[1].name || x[1].type, x[1].client_id, x[1].price, x[1].notes]));
  t('client créé', ins.some(x => x[0] === 'clients' && x[1] === 'Léa'));
  t('séance créée avec le prix et le lien facture', ins.some(x => x[0] === 'shoots' && x[3] === 40000 && /FAC-4/.test(x[4])));
  t('écran « Et maintenant »', await p.locator('#agSuiteSeance #ssPaie').count() === 1 && await p.locator('#agSuiteSeance #ssCk').count() === 1);
  await p.locator('#agSuiteSeance #ssFin').click();
  t('plus de conseil séance pour FAC-4', !(await cles(['factures'])).includes('fact-seance-4'));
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
  // Tout corriger
  await p.evaluate(() => window.agConseiller.ouvrir('notes')); 
  t('bouton Tout corriger', await p.locator('#agConseils .cs-tout').count() === 1);
  await p.locator('#agConseils .cs-tout').click();
  const nbCoches = await p.locator('#agConseilsLot .cl-ck').count();
  t('liste à cocher', nbCoches >= 4);
  await p.locator('#agConseilsLot .cl-ck').first().uncheck();
  await p.evaluate(() => { _upd.length = 0; });
  await p.locator('#agConseilsLot .cl-ok').click(); await p.waitForTimeout(600);
  t('seuls les éléments cochés sont corrigés', await p.evaluate(() => _upd.length + _del.length) === nbCoches - 1);
  await p.evaluate(() => { localStorage.removeItem('ag_conseils_ignores'); });
  // Conseil du jour
  await p.evaluate(() => { localStorage.removeItem('ag_conseil_jour_ferme'); localStorage.removeItem('ag_conseils_ignores'); window.agConseiller.majBadges(); });
  await p.waitForTimeout(200);
  t('carte du jour sur l\'Accueil', await p.locator('#page-dash .cs-jour').count() === 1);
  const premier = await p.locator('#page-dash .cs-jour').getAttribute('data-cle');
  t('le plus important d\'abord (séance impayée)', /^seance-impaye-/.test(premier));
  await p.locator('#page-dash .cj-plus').click(); await p.waitForTimeout(200);
  const second = await p.locator('#page-dash .cs-jour').getAttribute('data-cle');
  t('« Plus tard » montre le suivant', second && second !== premier);
  t('un seul conseil affiché', await p.locator('#page-dash .cs-jour').count() === 1);
  // Supprimer une note depuis les conseils (pas seulement archiver)
  await p.evaluate(() => window.agConseiller.ouvrir('notes'));
  t('bouton Supprimer sur les conseils de notes', await p.locator('#agConseils .cs-aut', { hasText: 'Supprimer' }).count() >= 1);
  await p.locator('#agConseils .cs-aut', { hasText: 'Supprimer' }).first().click(); await p.waitForTimeout(500);
  t('Supprimer appelle la suppression de la note (avec confirmation de l\'app)', await p.evaluate(() => _delNote.length) === 1);
  t('le panneau se rouvre après', await p.locator('#agConseils .cs-carte').count() > 0);
  t('aucune erreur JS', errs.length === 0);
  if(errs.length) console.log(errs);
  await b.close(); srv.close();
  console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
