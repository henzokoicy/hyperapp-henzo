// Pro forma acceptée > « Créer la séance » : préremplissage du formulaire séance, lien gardé, « Voir la séance ».
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<select id="shootClient"></select><div id="shootNewClientWrap" style="display:none"></div><input id="shootNewClientName"><input id="shootNewClientPhone">
<select id="shootType"><option>Mariage</option><option>Dot</option><option>Shooting Studio</option><option>Shoot Extérieur</option><option>Autre</option></select><input id="shootCustomType"><input id="shootLocation"><input id="shootDate"><input id="shootPrice"><textarea id="shootNotes"></textarea>
<script>
function agEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''} function agToast(m){ (window._toasts=window._toasts||[]).push(m); }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
window._prefs = {}; window._prefSaves = 0;
const DOCS = [{ id: 1, type: 'proforma', numero: 'PF-2026-005', annee: 2026, statut: 'acceptee', client: { nom: 'SIEE VEOLIA', tel: '07 11 22 33 44' }, objet: 'Couverture photo et vidéo, dîner de gala au Palm Garden, vendredi 18 décembre 2026, de 18h à 22h', lignes: [{ nom: 'x', qte: 1, prix: 106000 }], total_ttc: 106000, acompte_pct: 50, date_emission: '2026-12-03', parent_id: null }];
function qb(tab){ const q = { select(){ return q; }, order(){ return q; }, eq(){ return q; }, maybeSingle(){ return Promise.resolve({ data: tab === 'user_settings' ? { id: 1, user_preferences: window._prefs } : null, error: null }); }, then(f,g){ return Promise.resolve({ data: tab === 'proformas' ? DOCS : [], error: null }).then(f,g); }, update(o){ if(o.user_preferences){ window._prefs = o.user_preferences; window._prefSaves++; } return { eq(){ return Promise.resolve({ error: null }); } }; }, upsert(){ return Promise.resolve({ error: null }); } }; return q; }
const sb = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: qb };
let clients = [{ id: 5, name: 'Awa Koné', phone: '0707070707' }]; let shoots = [];
function onShootTypeChange(){}
function onShootClientChange(){ const s = document.getElementById('shootClient'); document.getElementById('shootNewClientWrap').style.display = s.value === '__new__' ? 'block' : 'none'; }
function openShootModal(id){ window._opened = (window._opened || 0) + 1; window._openId = id; document.getElementById('shootClient').innerHTML = '<option value="">--</option><option value="5">Awa Koné</option><option value="__new__">nouveau</option>'; }
function closeShootModal(){ window._closed = (window._closed || 0) + 1; }
async function saveShoot(){ const r = { id: 77, notes: document.getElementById('shootNotes').value, status: 'planifie' }; shoots.unshift(r); closeShootModal(); return r; }
</script><script src="/factures.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/factures.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/factures.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(400);
  await p.evaluate(() => pfOuvrir()); await p.waitForTimeout(400);
  const bt = p.locator('#pfSheet .fc-seance');
  t('bouton « Créer la séance » sur la pro forma acceptée', await bt.count() === 1 && /Créer la séance/.test(await bt.innerText()));
  t('phrase d\'aide mentionne la séance', /créer la séance/i.test(await p.locator('#pfSheet .nx').first().innerText()));
  await bt.click(); await p.waitForTimeout(200);
  const f = await p.evaluate(() => { const v = i => document.getElementById(i).value; return { open: window._opened, sheet: !!document.getElementById('pfSheet'), cl: v('shootClient'), nom: v('shootNewClientName'), tel: v('shootNewClientPhone'), type: v('shootType'), cu: v('shootCustomType'), lieu: v('shootLocation'), date: v('shootDate'), prix: v('shootPrice'), notes: v('shootNotes') }; });
  t('formulaire séance ouvert, liste des factures fermée', f.open === 1 && !f.sheet);
  t('nouveau client prérempli (nom et téléphone)', f.cl === '__new__' && f.nom === 'SIEE VEOLIA' && f.tel === '07 11 22 33 44');
  t('date et heure trouvées dans le texte', f.date === '2026-12-18T18:00');
  t('lieu trouvé : Palm Garden', f.lieu === 'Palm Garden');
  t('type : événement', f.type === 'Autre' && f.cu === 'Événement');
  t('prix repris', f.prix === '106000');
  t('notes : objet + numéro de la pro forma', /Palm Garden/.test(f.notes) && /PF-2026-005/.test(f.notes));
  // enregistrer : lien gardé
  await p.evaluate(() => saveShoot()); await p.waitForTimeout(300);
  const l = await p.evaluate(() => ({ ls: localStorage.getItem('pf_seances'), pr: window._prefs.pf_seances, toasts: window._toasts }));
  t('lien enregistré (local)', JSON.parse(l.ls)['1'] === 77);
  t('lien enregistré (réglages)', l.pr && l.pr['1'] === 77);
  t('message de confirmation', l.toasts.some(x => /reliée/.test(x)));
  await p.evaluate(() => pfOuvrir()); await p.waitForTimeout(400);
  t('devient « Voir la séance »', /Voir la séance/.test(await p.locator('#pfSheet .fc-seance').innerText()));
  await p.locator('#pfSheet .fc-seance').click(); await p.waitForTimeout(100);
  t('Voir la séance ouvre la séance 77', await p.evaluate(() => window._openId) === 77);
  // client existant reconnu
  await p.evaluate(() => { localStorage.removeItem('pf_seances'); shoots.length = 0; DOCS[0].client = { nom: 'awa kone', tel: '' }; return pfCharger(); });
  await p.evaluate(() => { window.location.hash = ''; });
  const r2 = await p.evaluate(async () => { await pfOuvrir(); await new Promise(r => setTimeout(r, 300)); document.querySelector('#pfSheet .fc-seance').click(); return document.getElementById('shootClient').value; });
  t('client déjà existant reconnu (sans accents)', r2 === '5');
  // annuler : le lien n'est pas gardé
  await p.evaluate(() => { closeShootModal(); window._cl = 0; });
  await p.evaluate(() => { shoots.length = 0; });
  const an = await p.evaluate(async () => { shoots.length = 0; localStorage.removeItem('pf_seances'); await pfOuvrir(); await new Promise(r => setTimeout(r, 300)); document.querySelector('#pfSheet .fc-seance').click(); closeShootModal(); await saveShoot(); await new Promise(r => setTimeout(r, 200)); return localStorage.getItem('pf_seances'); });
  t('fermé sans enregistrer : aucun lien gardé', !an || !JSON.parse(an)['1']);
  // séance créée autrement : retrouvée par le numéro dans les notes
  await p.evaluate(() => { shoots.push({ id: 90, notes: 'Créée depuis la facture PF-2026-005', status: 'planifie' }); localStorage.removeItem('pf_seances'); });
  await p.evaluate(async () => { await pfOuvrir(); });
  await p.waitForTimeout(300);
  t('séance du Conseiller retrouvée par le numéro', /Voir la séance/.test(await p.locator('#pfSheet .fc-seance').innerText()));
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
