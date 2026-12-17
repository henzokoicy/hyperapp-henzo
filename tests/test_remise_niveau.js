// Remise à niveau des soldes : pointage multi-comptes, écart, bilan du dimanche, alerte, saisie en un geste, rappel sobre
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><div id="agDashMini"><div class="ag-hello">Salut</div></div>
<script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.className='ag-sheet modal-bg show'; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
window._alerts=[]; window._toasts=[]; function agAlert(m){ window._alerts.push(m); } function agToast(m){ window._toasts.push(m); }
function todayStr(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
var accounts=[{id:1,name:'Wave',initial_balance:100000,position:1},{id:2,name:'Orange Money',initial_balance:50000,position:2},{id:3,name:'Espèces',initial_balance:20000,position:3,kind:'especes'}];
var txs=[]; var _id=100; var _echec=false;
function agActiveAccounts(){ return accounts.filter(a=>!a.archived); }
function agAccountBalance(acc){ let s=Number(acc.initial_balance)||0; for(const t of txs){ if(t.cancelled) continue; const a=Number(t.amount)||0;
  if(t.type==='revenu'&&t.account_id===acc.id) s+=a; if(t.type==='depense'&&t.account_id===acc.id) s-=a;
  if(t.type==='transfert'){ if(t.account_id===acc.id) s-=a; if(t.to_account_id===acc.id) s+=a; } } return s; }
async function dbInsert(tb,o){ if(window._echec) return null; return Object.assign({id:++_id},o); }
function aqDevine(l){ return /taxi/i.test(l)?'Transport':'Autre'; }
function refreshAll(){}
function agRenderDashMini(){}
window._bk=[]; window._bkEchec=false; async function otCloudSave(l){ if(window._bkEchec) throw new Error('hors ligne'); window._bk.push([l, txs.length]); }
var sb={ from(){ const o={ select(){return o;}, order(){return o;}, limit(){ return Promise.resolve({ data:[{ created_at:new Date().toISOString() }] }); } }; return o; } };
window.CA_ITEMS=[]; window._prefs=[]; function crmSavePrefs(p){ window._prefs.push(p); }
</script><script src="/remise-niveau.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/remise-niveau.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/remise-niveau.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(1200);
  const ev = f => p.evaluate(f);
  t('carte « Soldes justes ? » sur l\'accueil', (await p.locator('#rnCarte').count()) === 1 && /jamais pointé/.test(await p.locator('#rnCarte').innerText()));
  t('2 entrées dans le guide', await ev(() => CA_ITEMS.filter(i => /remise-niveau|saisie-geste/.test(i.id)).length) === 2);

  // ---- saisie en un geste
  const P = s => p.evaluate(x => { const r = agRemise.parseSaisie(x); return r && { type: r.type, montant: r.montant, label: r.label, acc: r.acc && r.acc.name, trouve: r.accTrouve }; }, s);
  let r = await P('taxi 1000 wave'); t('« taxi 1000 wave » : dépense 1000, Wave, Taxi', r.type === 'depense' && r.montant === 1000 && r.acc === 'Wave' && r.label === 'Taxi' && r.trouve);
  r = await P('reçu 25 000 orange'); t('« reçu 25 000 orange » : entrée 25000 Orange Money', r.type === 'revenu' && r.montant === 25000 && r.acc === 'Orange Money');
  r = await P('repas 2k cash'); t('« repas 2k cash » : 2000 sur Espèces', r.montant === 2000 && r.acc === 'Espèces' && r.label === 'Repas');
  r = await P('crédit 500 fcfa'); t('sans compte : compte par défaut, 500', r.montant === 500 && !r.trouve && !!r.acc);
  r = await P('1 500 000 vente photo mariage'); t('grand nombre avec espaces', r.montant === 1500000 && r.type === 'revenu');
  t('sans montant : refusé', (await P('bonjour')) === null && (await P('')) === null);
  await ev(() => rnRapide()); await p.fill('#rnTxt', 'taxi 1000 wave'); await p.waitForTimeout(150);
  t('aperçu avant de noter', /Dépense · 1 000 F/.test(await p.locator('#rnPv').innerText()) && /Wave/.test(await p.locator('#rnPv').innerText()));
  await p.locator('.rn-note').click(); await p.waitForTimeout(300);
  const tx1 = await ev(() => txs[0]);
  t('ligne créée : dépense 1000, Transport, compte Wave', tx1.type === 'depense' && tx1.amount === 1000 && tx1.account_id === 1 && tx1.category === 'Transport');
  t('la feuille se ferme, confirmation', (await p.locator('#rnRap').count()) === 0 && (await ev(() => _toasts.some(x => /Noté/.test(x)))));

  // ---- assistant de remise à niveau
  const avant = await ev(() => accounts.map(a => agAccountBalance(a)));  // Wave 99000
  await ev(() => rnOuvrir());
  await p.locator('.rn-l[data-id="1"] .rn-in').fill('120000'); await p.locator('.rn-l[data-id="2"] .rn-in').fill('50000'); await p.locator('.rn-l[data-id="3"] .rn-in').fill('15000');
  const e1 = await p.locator('.rn-l[data-id="1"] .rn-ec').innerText(), e2 = await p.locator('.rn-l[data-id="2"] .rn-ec').innerText(), e3 = await p.locator('.rn-l[data-id="3"] .rn-ec').innerText();
  t('écart affiché en direct par compte', /Tu as 21 000 F de plus/.test(e1) && /Juste/.test(e2) && /Il te manque 5 000 F/.test(e3));
  t('écart total', /Écart total : 16 000 F/.test(await p.locator('#rnTot').innerText()));
  const nb = await ev(() => txs.length);
  await p.locator('.rn-ok').click(); await p.waitForTimeout(500);
  const apres = await ev(() => accounts.map(a => agAccountBalance(a)));
  const bk = await ev(() => _bk.slice());
  t('sauvegarde en ligne faite AVANT les ajustements (« Avant remise à niveau »)', bk.length === 1 && bk[0][0] === 'Avant remise à niveau' && bk[0][1] === nb);
  t('l\'accueil dit que les comptes sont sauvegardés automatiquement', /sauvegardés automatiquement : aujourd'hui/.test(await p.locator('#rnCarte').innerText()));
  t('soldes = soldes réels tapés', apres[0] === 120000 && apres[1] === 50000 && apres[2] === 15000);
  t('seulement 2 ajustements créés (compte juste : rien)', await ev(() => txs.length) === nb + 2);
  const aj = await ev(() => txs.filter(x => x.category === 'Ajustement'));
  t('ajustements datés, nommés « Remise à niveau », catégorie Ajustement, rien d\'effacé', aj.length === 2 && aj.every(x => /Remise à niveau/.test(x.note) && x.date) && await ev(() => txs.some(x => x.amount === 1000 && x.type === 'depense')));
  t('bilan affiché avec les écarts', /Comptes remis à niveau/.test(await p.locator('#rnBil').innerText()) && /\+21 000 F/.test(await p.locator('#rnBil').innerText()) && /-5 000 F/.test(await p.locator('#rnBil').innerText()));
  t('seuil : écart de 16 000 F = gros écart, message adapté', /important/.test(await p.locator('#rnBil').innerText()));
  await p.evaluate(() => agCloseSheet('rnBil'));
  const e = await ev(() => agRemise.etat());
  t('après pointage : « pointés aujourd\'hui »', e.jours === 0 && /pointés aujourd'hui|écart était/.test(e.texte));
  t('l\'alerte d\'écart signale le gros écart du dernier pointage', e.gros === true && /16 000 F/.test(e.texte));
  t('mémorisé (appareil + préférences du compte)', await ev(() => !!JSON.parse(localStorage.hz_rn).dernier && _prefs.length > 0));
  // 2e pointage : tout juste
  await ev(() => rnOuvrir()); await p.locator('.rn-l[data-id="1"] .rn-in').fill('120000'); await p.locator('.rn-ok').click(); await p.waitForTimeout(300);
  t('pointage sans écart : « tout est juste », aucune ligne créée', /Tout est juste/.test(await p.locator('#rnBil').innerText()) && await ev(() => txs.filter(x => x.category === 'Ajustement').length) === 2);
  await p.evaluate(() => agCloseSheet('rnBil'));
  // champ vide / enregistrement refusé
  await ev(() => rnOuvrir()); await p.locator('.rn-ok').click(); await p.waitForTimeout(150);
  t('rien tapé : on reste sur la feuille avec un message', (await p.locator('#rnAss').count()) === 1 && await ev(() => _toasts.some(x => /au moins un solde/.test(x))));
  await p.locator('.rn-l[data-id="1"] .rn-in').fill('119000'); await ev(() => { _echec = true; }); await p.locator('.rn-ok').click(); await p.waitForTimeout(300);
  t('échec d\'enregistrement : message, pointage NON marqué comme fait de façon fausse', await ev(() => _alerts.length) === 1 && (await p.locator('#rnAss').count()) === 1);
  await ev(() => { _echec = false; agCloseSheet('rnAss'); });
  // sauvegarde impossible (hors ligne) : le pointage continue quand même
  await ev(() => { _bkEchec = true; rnOuvrir(); }); await p.locator('.rn-l[data-id="1"] .rn-in').fill('118000'); const nb2 = await ev(() => txs.length); await p.locator('.rn-ok').click(); await p.waitForTimeout(400);
  t('sauvegarde impossible : le pointage se fait quand même', await ev(() => txs.length) === nb2 + 1 && (await p.locator('#rnBil').count()) === 1);
  await ev(() => { _bkEchec = false; agCloseSheet('rnBil'); });

  // ---- rappel sobre : règles de fenêtre
  const D = (iso, h) => p.evaluate(([i, hh]) => { const d = new Date(i + 'T00:00:00'); d.setHours(hh); return agRemise.doitPopup(d); }, [iso, h]);
  const dim = '2026-12-13', lun = '2026-12-14';   // dimanche / lundi
  await ev(() => { txs.length = 0; const S = agRemise.etatInterne(); S.dernier = '2026-12-06'; S.popup = null; S.snooze = null; S.passe = null; });
  t('dimanche 18h, pas pointé aujourd\'hui : bilan du dimanche', (await D(dim, 18)) === 'dimanche');
  t('dimanche 9h : pas encore (on ne dérange pas le matin)', (await D(dim, 9)) === null);
  t('lundi, pointé il y a 8 jours : rappel de retard (à partir de 10h)', (await D(lun, 11)) === 'retard' && (await D(lun, 8)) === null);
  await ev(() => { agRemise.etatInterne().dernier = '2026-12-12'; });
  t('pointé hier : rien le dimanche non plus avant 17h, et le soir on propose', (await D(dim, 12)) === null && (await D(dim, 19)) === 'dimanche');
  await ev(() => { agRemise.etatInterne().dernier = '2026-12-13'; });
  t('pointé le dimanche même : aucune fenêtre', (await D(dim, 19)) === null);
  await ev(() => { const S = agRemise.etatInterne(); S.dernier = '2026-12-06'; S.popup = '2026-12-13'; });
  t('une seule fenêtre par jour', (await D(dim, 19)) === null);
  await ev(() => { const S = agRemise.etatInterne(); S.popup = null; S.snooze = '2026-12-14'; });
  t('« Plus tard » : rien jusqu\'à demain', (await D(dim, 19)) === null && (await D(lun, 11)) === 'retard');
  await ev(() => { const S = agRemise.etatInterne(); S.snooze = null; S.passe = '2026-12-07'; });  // lundi de la semaine du 13
  t('« Pas cette semaine » : plus de fenêtre jusqu\'à la semaine suivante', (await D(dim, 19)) === null && (await D('2026-12-14', 19)) === 'retard');
  // vraie fenêtre
  await ev(() => { txs.length = 0; const S = agRemise.etatInterne(); S.passe = null; S.snooze = null; S.popup = null; S.dernier = '2025-01-01'; });
  const aff = await ev(() => { const d = Date; const faux = new d('2026-12-13T19:00:00'); const R = d; window.Date = class extends R { constructor(...a){ if(a.length) super(...a); else super(faux.getTime()); } static now(){ return faux.getTime(); } }; agRemise.popup(); window.Date = R; return !!document.getElementById('rnPop'); });
  t('la fenêtre apparaît avec 3 choix', aff && (await p.locator('#rnPop button').count()) === 3);
  await p.locator('.rn-later').click(); t('« Plus tard » ferme et décale', (await p.locator('#rnPop').count()) === 0 && !!(await ev(() => agRemise.etatInterne().snooze)));
  await ev(() => { const S = agRemise.etatInterne(); S.popup = null; S.snooze = null; });
  await ev(() => rnOuvrir()); const bloque = await ev(() => { agRemise.popup(); return !document.getElementById('rnPop'); });
  t('jamais pendant une saisie (feuille ouverte)', bloque);
  // compte silencieux
  await ev(() => { agCloseSheet('rnAss'); txs.length = 0; const v = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10), r = new Date(Date.now() - 86400000).toISOString().slice(0, 10); txs.push({ id: 1, type: 'depense', amount: 100, account_id: 2, date: v }, { id: 2, type: 'depense', amount: 100, account_id: 1, date: r }); const S = agRemise.etatInterne(); S.dernier = todayStr(); S.historique = []; });
  t('compte sans mouvement depuis 7 jours alors que les autres bougent : signalé', await ev(() => agRemise.comptesSilencieux().map(a => a.name).join()) === 'Orange Money' && /Orange Money/.test(await ev(() => agRemise.etat().texte)));
  t('aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC'); process.exit(ko ? 1 : 0);
})();
