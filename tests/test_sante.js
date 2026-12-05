// Santé de l'entreprise : radar, note sur 100, témoignages (page simulée).
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><div id="agDashMini"><div class="ag-hello">Bonjour</div></div><script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agToast(m){ window._toast=m; }
function agRenderDashMini(){ window._dash=(window._dash||0)+1; }
window._go=[]; function agGoTab(k){ window._go.push('tab:'+k); } function agSideDo(k){ window._go.push('side:'+k); }
window._prefs=[];
window._cr=null; window.crOuvrir = o => { window._cr = o; };
window._open=[]; window.open = u => { window._open.push(u); };
navigator.clipboard.writeText = async x => { window._copied = x; };
const J = 864e5, iso = (j) => new Date(Date.now() + j * J).toISOString();
let clients=[{id:1,name:'Awa Koné',phone:'07 07 07 07 07'},{id:2,name:'Marc Yao',phone:''},{id:3,name:'Aya Bamba',phone:'05 11 22 33 44'}];
let shoots=[
 {id:1,client_id:1,date:iso(2),price:100000,montant_recu:0,type:'Mariage'},
 {id:2,client_id:2,date:iso(10),price:50000,montant_recu:25000},
 {id:3,client_id:3,date:iso(5),price:30000,montant_recu:30000},{id:4,client_id:3,date:iso(5),price:30000,montant_recu:30000},{id:5,client_id:3,date:iso(5),price:30000,montant_recu:30000},
 {id:6,client_id:3,date:iso(-20),price:80000,montant_recu:30000},
 {id:7,client_id:1,date:iso(-1),price:40000,montant_recu:40000,type:'Portrait'},
 {id:8,client_id:2,date:iso(-4),price:40000,montant_recu:40000},
 {id:9,client_id:1,date:iso(2),price:99000,montant_recu:0,status:'annulé'}];
function qb(rows){ const q={ select(){return q}, order(){return q}, limit(){return q}, eq(){return q}, then(f,g){ return Promise.resolve({data:rows,error:null}).then(f,g); }, maybeSingle(){ return Promise.resolve({data:null,error:null}); } }; return q; }
const TAB = { contrats:[{id:1,shoot_id:2,statut:'signe'}], app_backups:[{id:1,created_at:iso(-20)}], reservations:[{id:1,status:'nouvelle',created_at:iso(-5)}], devis:[] };
const sb = { auth:{ getUser: async()=>({data:{user:{id:'u1'}}}) }, from: t => t==='user_settings' ? ({select(){return this},eq(){return this},maybeSingle:async()=>({data:{id:1,user_preferences:{}}}),update(o){return {eq:async()=>{window._prefs.push(o.user_preferences);return {error:null}}}}}) : qb(TAB[t]||[]) };
</script><script src="/sante.js"></script>`;
const PAGE_BAD = PAGE.replace("from: t => t==='user_settings'", "from: t => { throw new Error('boom'); }, _x: t => t==='user_settings'");
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/sante.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/sante.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(400);
  await p.evaluate(() => agSante._charger(true));
  const R = await p.evaluate(() => agSante.risques(agSante._ctx()));
  const ids = R.map(x => x.id);
  t('séance dans 2 jours sans contrat : urgent', R.some(x => x.id === 'ct1' && x.niveau === 'urgent'));
  t('séance dans 2 jours sans acompte : urgent', R.some(x => x.id === 'ac1' && x.niveau === 'urgent'));
  t('séance avec contrat signé : pas d\'alerte contrat', !ids.includes('ct2'));
  t('séance annulée ignorée', !ids.includes('ct9') && !ids.includes('ac9'));
  t('3 séances le même jour', R.some(x => /3 séances le même jour/.test(x.titre)));
  t('impayé ancien : 50 000 F restent', R.some(x => x.id === 'im6' && /50\s000/.test(x.titre.replace(/ | /g, ' '))));
  t('double sauvegarde : hier attention, il y a 4 jours urgent', R.some(x => x.id === 'ds7' && x.niveau === 'attention') && R.some(x => x.id === 'ds8' && x.niveau === 'urgent'));
  t('sauvegarde de l\'app trop vieille', ids.includes('sv'));
  t('demande de réservation sans réponse urgente', R.some(x => x.id === 'rs1' && x.niveau === 'urgent'));
  t('urgents avant attention', R.findIndex(x => x.niveau === 'attention') > R.map(x => x.niveau).lastIndexOf('urgent'));
  // Interface
  await p.evaluate(() => agSante.ouvrir()); await p.waitForTimeout(500);
  let tx = await p.locator('#agSante').innerText();
  t('accueil : note / 100 et 3 entrées', /\/ 100/.test(tx) && /Radar des risques/.test(tx) && /Mur des témoignages/.test(tx) && /Ma note, partie par partie/.test(tx));
  await p.locator('[data-go="radar"]').click();
  t('radar : alertes affichées avec action', /pas de contrat signé/.test(await p.locator('#agSante').innerText()) && await p.locator('[data-fait]').count() === 2);
  await p.locator('[data-fait="8"]').click();
  t('« C\'est fait » retire l\'alerte et se garde', !/Marc Yao : photos en double/.test(await p.locator('#agSante').innerText()) && await p.evaluate(() => !!JSON.parse(localStorage.getItem('hz_sante')).ok['8']));
  await p.locator('[data-aller="contrats"]').first().click();
  t('bouton contrats ouvre la bonne page', (await p.evaluate(() => window._go)).includes('side:contrats'));
  // Note
  const N = await p.evaluate(() => agSante.noteCalc(agSante._ctx()));
  t('note : 4 parties de 0 à 25 et total cohérent', N.parts.length === 4 && N.parts.every(x => x.pts >= 0 && x.pts <= 25) && N.total === N.parts.reduce((a, x) => a + x.pts, 0) && N.total <= 100);
  t('organisation baisse avec les alertes', N.parts[3].pts < 25 && N.parts[3].action && N.parts[3].action.go === 'radar');
  const N2 = await p.evaluate(() => agSante.noteCalc({ now: new Date(), shoots: [], clients: [], contrats: [], derniereSauvegarde: new Date().toISOString(), resas: [], ok: {}, tonFait: true, communiques: [{ titre: 'Fin de mars', date: new Date().toISOString() }], temoignages: [1, 2, 3] }));
  t('image : ton + fin de mois + 3 avis + communiqué = 25', N2.parts[2].pts === 25);
  t('organisation sans alerte = 25', N2.parts[3].pts === 25);
  await p.evaluate(() => { agSante.ouvrir('note'); }); await p.waitForTimeout(300);
  tx = await p.locator('#agSante').innerText();
  t('vue note : 4 parties et action pour monter', /Ventes/.test(tx) && /Clients/.test(tx) && /Image/.test(tx) && /Organisation/.test(tx) && /Pour monter/.test(tx));
  t('historique du mois gardé', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hz_sante')).hist).length >= 1));
  // Témoignages
  await p.evaluate(() => agSante.temoignages()); await p.waitForTimeout(300);
  tx = await p.locator('#agSante').innerText();
  t('à demander : clients des 45 derniers jours (3 séances passées)', /Avis à demander/.test(tx) && await p.locator('[data-dem]').count() === 2 && await p.locator('[data-dem-non]').count() === 3);
  await p.locator('[data-dem]').first().click();
  const wa = await p.evaluate(() => window._open[0]);
  t('WhatsApp : numéro 225 + message vouvoiement', /wa\.me\/225\d+\?text=/.test(wa) && /votre%20confiance/.test(wa));
  t('demande notée (pas redemandée)', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hz_sante')).dem).length) >= 1);
  await p.fill('#snTn', 'Awa K.'); await p.fill('#snTt', 'Photos magnifiques, Henzo est patient.'); await p.locator('[data-act="tajout"]').click();
  t('avis gardé', /Photos magnifiques/.test(await p.locator('#agSante').innerText()));
  await p.locator('[data-tvisuel="0"]').click();
  const cr = await p.evaluate(() => window._cr);
  t('visuel : citation avec l\'avis et le nom', cr && cr.modele === 'citation' && /magnifiques/.test(cr.cfg.citation) && cr.cfg.auteur === 'Awa K.');
  await p.waitForTimeout(1300);
  t('envoyé au compte', await p.evaluate(() => window._prefs.some(x => x.temoignages && x.temoignages.length === 1 && x.sante_hist)));
  // Carte Accueil
  const carte = await p.evaluate(async () => { agSante.carteAccueil(); await new Promise(r => setTimeout(r, 100)); const d = document.getElementById('snDash'); return d ? d.innerText : ''; });
  t('carte Accueil : alertes urgentes', /alerte/.test(carte));
  t('hook Accueil branché', await p.evaluate(() => { const n = window._dash || 0; agRenderDashMini(); return (window._dash || 0) > n; }));
  // Lecture impossible (erreur serveur) : pas de boucle, l'app reste vivante
  const p2 = await b.newPage(); await p2.addInitScript(() => { window.__bad = true; });
  await p2.route('**/', r => r.fulfill({ contentType: 'text/html', body: PAGE_BAD }));
  await p2.goto('http://localhost:' + srv.address().port + '/'); await p2.waitForTimeout(300);
  await p2.evaluate(() => agSante.carteAccueil()); await p2.waitForTimeout(500);
  t('erreur de lecture : pas de boucle infinie, page répond', await Promise.race([p2.evaluate(() => 1 + 1), new Promise(r => setTimeout(() => r(0), 3000))]) === 2);
  t('erreur de lecture : pas de fausse alerte contrat', await p2.evaluate(() => agSante.risques(agSante._ctx()).every(x => !/^ct/.test(x.id))));
  // Ouverture depuis la notification
  const p4 = await b.newPage(); await p4.goto('http://localhost:' + srv.address().port + '/?go=radar'); await p4.waitForTimeout(4500);
  t('notification : /?go=radar ouvre le radar', /Radar des risques/.test(await p4.locator('#agSante').innerText().catch(() => '')));
  t('aucune erreur de page', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
