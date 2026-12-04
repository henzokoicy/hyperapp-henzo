// Journal d'argent : jours sans saisie, encouragements, « rien à noter », habituelles, lecture de SMS.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const J = 86400000;
const ymd = j => { const d = new Date(Date.now() - j * J); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<div id="agDashMini"><div class="ag-hello">Bonjour</div></div>
<script>
function agEsc(s){return String(s)} function agToast(m){ window._toast=m; }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agRenderDashMini(){} function refreshAll(){}
const sb = { auth: { getUser: async () => ({ data: { user: null } }) } };
let accounts=[{id:1,name:'Espèces'},{id:2,name:'Wave'},{id:3,name:'Orange Money'}];
function agActiveAccounts(){ return accounts; }
function todayStr(){ return '${ymd(0)}'; }
let _id=100; async function dbInsert(t,d){ const r=Object.assign({id:++_id},d); window._ins=(window._ins||[]).concat([r]); return r; }
async function dbDelete(t,id){ window._del=(window._del||[]).concat([id]); return true; }
let txs=[
 {id:1,type:'depense',amount:1000,category:'Transport',note:'Taxi',date:'${ymd(20)}',account_id:1},
 {id:2,type:'depense',amount:1000,category:'Transport',note:'Taxi',date:'${ymd(10)}',account_id:1},
 {id:3,type:'depense',amount:1000,category:'Transport',note:'Taxi',date:'${ymd(8)}',account_id:1},
 {id:4,type:'revenu',amount:50000,category:'Autre',note:'Wave Awa',date:'${ymd(6)}',account_id:2},
 {id:5,type:'depense',amount:2000,category:'Communication',note:'Crédit',date:'${ymd(5)}',account_id:1},
 {id:6,type:'depense',amount:2000,category:'Communication',note:'Crédit',date:'${ymd(3)}',account_id:1}
];
// jours notés : -6, -5, -3 ; vides : -4, -2, -1 ; aujourd'hui : rien
function aqRapide(){ window._rap=1; } function agNewTx(){ window._ent=1; } function aqCaisse(){ window._caisse=1; }
</script><script src="/journal-argent.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/journal-argent.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/journal-argent.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(1200);
  t('carte sur l\'Accueil', await p.locator('#hzJournal').count() === 1);
  const e = await p.evaluate(() => agJournalArgent.etat());
  t('3 jours vides repérés', e.nManques === 3);
  t('aujourd\'hui en attente', e.aujEtat === 'auj');
  t('message d\'alerte avec encouragement', /3 jours sans rien noter/.test(await p.locator('#hzJournal').innerText()));
  t('7 pastilles', await p.locator('#hzJournal .ja-jour').count() === 7);
  t('bouton Faire ma caisse proposé', await p.locator('#hzJournal .ja-caisse').count() === 1);
  t('bouton Rien à noter', await p.locator('#hzJournal .ja-rien').count() === 1);
  // Habituelles : Taxi 1000 (3 fois) et Crédit 2000 (2 fois : pas assez)
  const hab = await p.evaluate(() => agJournalArgent.habituelles().map(h => h.lib + h.amount));
  t('habituelle : Taxi 1000 seulement', hab.length === 1 && hab[0] === 'Taxi1000');
  await p.locator('#hzJournal .ja-hab').click(); await p.waitForTimeout(200);
  const ins = await p.evaluate(() => window._ins);
  t('un tap = dépense notée aujourd\'hui sur le même compte', ins && ins.length === 1 && ins[0].amount === 1000 && ins[0].account_id === 1 && ins[0].note === 'Taxi');
  t('aujourd\'hui devient noté', (await p.evaluate(() => agJournalArgent.etat().aujEtat)) === 'ok');
  t('bouton Annuler visible', await p.locator('#hzJournal .ja-annule').count() === 1);
  await p.locator('#hzJournal .ja-annule').click(); await p.waitForTimeout(200);
  t('annuler supprime', await p.evaluate(() => (window._del || []).length === 1));
  t('aujourd\'hui de nouveau en attente', (await p.evaluate(() => agJournalArgent.etat().aujEtat)) === 'auj');
  // Rien à noter
  await p.locator('#hzJournal .ja-rien').click(); await p.waitForTimeout(100);
  t('rien à noter compte', (await p.evaluate(() => agJournalArgent.etat().aujEtat)) === 'rien');
  t('gardé sur l\'appareil', await p.evaluate(() => JSON.parse(localStorage.getItem('hz_rien')).length) === 1);
  // Rattraper un jour passé
  const vide = await p.evaluate(() => agJournalArgent.etat().manques[0]);
  await p.locator('#hzJournal .ja-jour[data-j="' + vide + '"]').click();
  t('fenêtre du jour vide', await p.locator('#agJour .jr-rien').count() === 1);
  await p.locator('#agJour .jr-rien').click(); await p.waitForTimeout(100);
  t('un jour vide devient « rien »', (await p.evaluate(() => agJournalArgent.etat().nManques)) === 2);
  // Série
  t('série calculée', typeof (await p.evaluate(() => agJournalArgent.etat().serie)) === 'number');
  // SMS
  const sms = await p.evaluate(() => agJournalArgent.lireSms(
    'Vous avez reçu 25 000F de Awa Koné (0707070707) le 03/12/2026. Nouveau solde: 40 000F.\n\nTransfert de 10000 FCFA effectué vers 0505050505. Frais: 100 FCFA. Nouveau solde: 30 000 FCFA\n\nOrange Money : paiement de 5 500 FCFA à Pharmacie Centrale.\n\nBonjour sans montant'));
  t('3 SMS lus, le 4e ignoré', sms.length === 3);
  t('SMS 1 : entrée 25 000 de Awa Koné', sms[0].type === 'revenu' && sms[0].montant === 25000 && /Awa Koné/.test(sms[0].label) && sms[0].date === '2026-12-03');
  t('SMS 2 : dépense 10 000 (frais et solde ignorés)', sms[1].type === 'depense' && sms[1].montant === 10000);
  t('SMS 3 : Orange Money 5 500, compte Orange Money trouvé', sms[2].type === 'depense' && sms[2].montant === 5500 && sms[2].accId === 3);
  await p.evaluate(() => agJournalArgent.ouvrirSms());
  await p.fill('#smsTxt', 'Vous avez reçu 25 000F de Awa Koné. Nouveau solde: 40 000F.\n\nPaiement de 5 500 FCFA à Pharmacie Orange Money.');
  await p.locator('#agSms .sms-lire').click();
  t('lignes proposées', await p.locator('#agSms .sms-l').count() === 2);
  await p.locator('#agSms .sms-ck').nth(1).uncheck();
  await p.evaluate(() => { window._ins = []; });
  await p.locator('#agSms .sms-ok').click(); await p.waitForTimeout(300);
  const ins2 = await p.evaluate(() => window._ins);
  t('seule la ligne cochée est notée', ins2.length === 1 && ins2[0].type === 'revenu' && ins2[0].amount === 25000);
  // Interrupteur du rappel du soir
  t('rappel du soir activé par défaut', await p.evaluate(() => agJournalArgent.rappel()) === true && await p.locator('#hzJournal .ja-rappel[aria-checked="true"]').count() === 1);
  await p.locator('#hzJournal .ja-rappel').click(); await p.waitForTimeout(100);
  t('on peut couper le rappel', await p.evaluate(() => agJournalArgent.rappel()) === false && await p.evaluate(() => localStorage.getItem('hz_rappel_argent')) === '0' && await p.locator('#hzJournal .ja-rappel[aria-checked="false"]').count() === 1);
  await p.locator('#hzJournal .ja-rappel').click(); await p.waitForTimeout(100);
  t('on peut le remettre', await p.evaluate(() => agJournalArgent.rappel()) === true);
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
