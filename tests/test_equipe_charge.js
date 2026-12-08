// Équipe : une charge « Makeup » / « Maquilleuse » propose les bonnes personnes de l'équipe, ajoute à la séance et relie.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><div class="modal"><div><div id="shootExpensesList"></div></div></div><select id="shootClient"></select><div id="shootNewClientWrap"></div><input id="shootPrice"><select id="shootPay"></select>
<script>
function agEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''} function agToast(){} function agSheet(id,h){ const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; } function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
let clients = [{ id: 1, name: 'Awa Client', role: null }, { id: 2, name: 'Fatou Maquilleuse', role: 'maquilleuse' }, { id: 3, name: 'Koffi Assistant', role: 'assistant' }, { id: 4, name: 'Mariam Maquillage', role: 'maquilleuse' }, { id: 5, name: 'Aya Coiffeuse', role: 'coiffeuse', equipe: { actif: false } }];
let shoots = [{ id: 10, type: 'Mariage', date: '2026-12-20T10:00', client_id: 1 }];
let currentShootExpenses = [];
function chargeLabel(e){ return e.customLabel || e.type; }
function renderShootExpenses(){}
function openShootModal(){} function closeShootModal(){}
</script><script src="/equipe.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/equipe.js')){ r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(ROOT + '/equipe.js')); } else { r.setHeader('content-type', 'text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(300);
  await p.evaluate(() => { eqShootSetup(null); });
  t('rien à proposer sans charge', await p.locator('#eqTeamBox .eq-sugg').count() === 0);
  // Charge Makeup, personne pas encore sur la séance : 2 maquilleuses actives proposées (la coiffeuse inactive non)
  await p.evaluate(() => { currentShootExpenses.push({ type: 'Makeup', amount: 15000 }); eqShootRender(); });
  t('« Qui a fait Makeup ? » avec les maquilleuses de l\'équipe', await p.locator('#eqTeamBox .eq-sugg').count() === 1 && /Qui a fait/.test(await p.locator('#eqTeamBox .eq-sugg').innerText()));
  const noms = await p.locator('#eqTeamBox .eq-sugg button').allInnerTexts();
  t('2 maquilleuses proposées (pas l\'assistant, pas l\'inactive)', noms.length === 2 && noms.some(x => /Fatou/.test(x)) && noms.some(x => /Mariam/.test(x)) && !noms.some(x => /Koffi|Aya/.test(x)));
  await p.locator('#eqTeamBox .eq-sugg button', { hasText: 'Fatou' }).click();
  const r = await p.evaluate(() => ({ eq: EQ.sh.equipe, ch: currentShootExpenses[0] }));
  t('Fatou ajoutée à la séance avec le rôle maquilleuse', r.eq.length === 1 && r.eq[0].personne_id === 2 && r.eq[0].role === 'maquilleuse');
  t('charge reliée à Fatou', r.ch.personne_id === 2);
  t('affichage : payé 15 000 (charge)', /Payé/.test(await p.locator('#eqTeamBox .eq-team-paid').innerText()));
  t('plus de question une fois relié', await p.locator('#eqTeamBox .eq-sugg').count() === 0);
  // Charge « Autre » écrite « Assistant photo » : reconnue par son nom
  await p.evaluate(() => { currentShootExpenses.push({ type: 'Autre', customLabel: 'Assistant photo', amount: 5000 }); eqShootRender(); });
  t('charge « Assistant photo » reconnue par son nom', /Koffi/.test(await p.locator('#eqTeamBox .eq-sugg').innerText()));
  await p.locator('#eqTeamBox .eq-sugg button').click();
  t('Koffi relié et ajouté', await p.evaluate(() => currentShootExpenses[1].personne_id === 3 && EQ.sh.equipe.length === 2));
  // Maquilleuse déjà sur la séance : l'ancienne suggestion « Relier » marche toujours
  await p.evaluate(() => { currentShootExpenses.push({ type: 'Makeup', amount: 8000 }); eqShootRender(); });
  t('maquilleuse déjà sur la séance : proposition « Relier »', /Relier la charge/.test(await p.locator('#eqTeamBox .eq-sugg').innerText()));
  // La fiche de Fatou liste la séance et le montant payé
  const paye = await p.evaluate(() => { shoots[0].equipe = EQ.sh.equipe; shoots[0].shoot_expenses = currentShootExpenses; return [eqWorked(2).length, eqPaidOn(shoots[0], 2)]; });
  t('séance visible sur la fiche de Fatou, 15 000 payés', paye[0] === 1 && paye[1] === 15000);
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
