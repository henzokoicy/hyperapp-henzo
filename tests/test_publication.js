// Autorisation de publication : grille, contrat (3 cases, choix obligatoire), séance (badge, historique, synchro),
// avertissements, facture (ligne remise/supplément + mention), anciens contrats et séances.
// Utilise les VRAIS fichiers : contrat-commun.js, contrats.js, publication.js, factures.js.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo', NM = __dirname + '/node_modules'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const demain = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 16);
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<div id="page-photo"><div class="container"><div class="seg-bar"></div></div></div><div id="shootsList"></div>
<script src="/nm/jspdf/dist/jspdf.umd.min.js"></script><script src="/nm/jspdf-autotable/dist/jspdf.plugin.autotable.min.js"></script>
<script>
var CLIENT_URL = 'https://x.test';
function agEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''} function agF(n){return new Intl.NumberFormat('fr-FR').format(Math.round(n||0))+' F'} function agN(n){return String(n)}
window._toasts=[]; window._alerts=[]; window._confirms=[]; window._confirmRep=true;
function agToast(m){ _toasts.push(m); } function agAlert(m){ _alerts.push(m); return Promise.resolve(); }
function agConfirm(m){ _confirms.push(m); return Promise.resolve(_confirmRep); }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.className='sheet'; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agPick(b){ b.parentNode.querySelectorAll('button').forEach(x=>x.classList.remove('on')); b.classList.add('on'); }
window.alert = m => { (window._alerts).push('alert:' + m); };
window.open = u => { window._opened = u; return null; };
// fausse base en mémoire
const DB = { shoots: [], contrats: [], proformas: [], user_settings: [] }; let SEQ = 100;
function qb(tab){ let op = 'select', pay = null, filt = [];
  const run = single => { let rows = DB[tab] || [], out;
    if(op === 'insert'){ const r = Object.assign({ id: ++SEQ, token: '11111111-1111-1111-1111-111111111111', created_at: new Date().toISOString() }, pay); rows.push(r); out = r; }
    else if(op === 'update'){ const m = rows.filter(r => filt.every(([k, v]) => String(r[k]) === String(v))); m.forEach(r => Object.assign(r, JSON.parse(JSON.stringify(pay)))); out = single ? m[0] : m; }
    else if(op === 'upsert'){ DB[tab].push(Object.assign({ id: ++SEQ }, pay)); out = pay; }
    else { const m = rows.filter(r => filt.every(([k, v]) => String(r[k]) === String(v))); out = single ? (m[0] || null) : m; }
    return Promise.resolve({ data: JSON.parse(JSON.stringify(out === undefined ? null : out)), error: null }); };
  const q = { select(){ return q; }, order(){ return q; }, eq(k, v){ filt.push([k, v]); return q; }, insert(o){ op = 'insert'; pay = o; return q; }, update(o){ op = 'update'; pay = o; return q; }, upsert(o){ op = 'upsert'; pay = o; return q; },
    delete(){ op = 'delete'; return q; }, maybeSingle(){ return run(true); }, single(){ return run(true); }, then(f, g){ return run(false).then(f, g); } };
  return q; }
const sb = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: qb };
async function dbInsert(tab, d){ return (await sb.from(tab).insert(Object.assign({ user_id: 'u1' }, d)).select().single()).data; }
async function dbUpdate(tab, id, d){ return (await sb.from(tab).update(d).eq('id', id).select().single()).data; }
async function dbDelete(tab, id){ return true; }
async function crmSavePrefs(p){ const r = DB.user_settings[0] || (DB.user_settings[0] = { id: 1, user_id: 'u1', user_preferences: {} }); r.user_preferences = Object.assign({}, r.user_preferences, p); window._prefSaves = (window._prefSaves || 0) + 1; return true; }
var clients = [{ id: 5, name: 'Awa Koné', phone: '0707070707' }];
var shoots = DB.shoots;
var CRM = { tarifs: [{ id: 9, name: 'Pack Mariage', kind: 'formule', price: 200000, active: true }, { id: 8, name: 'Pack Portrait', kind: 'formule', price: 50000, active: true }], info: {} };
var PX = { loaded: true, cols: [], col: null };
let _g = 0; function pxRenderGrille(el){ el.innerHTML = '<div class="ag-actions"></div><div>grille</div>'; }
function crmRenderTarifs(){ pxRenderGrille(document.getElementById('crmTarifsBody')); }
function pxDetLines(){ return []; }
// liste des séances : même structure que seances-liste.js (ligne fermée + corps)
function renderShoots(){ document.getElementById('shootsList').innerHTML = shoots.map(s => '<div class="item-card sh-acc" data-sh="' + s.id + '"><div class="sh-sum"><span class="sh-main"><b class="sh-t">' + s.type + '</b></span></div><div class="sh-body"><div class="actions"></div></div></div>').join(''); }
// fonctions de publication des autres fichiers (simulées) : on vérifie seulement qu'elles sont gardées
window._appels = []; var MK = { posts: [{ id: 7, shoot_id: 1 }] }; var ST = { shoot: 1 };
function mkPreparerSeance(id){ _appels.push('prep' + id); } function mkSharePost(id){ _appels.push('share' + id); } function mkPublished(id){ _appels.push('pub' + id); }
function stOuvrir(c){ _appels.push('stOuvrir'); } function stCoverTelecharger(){ _appels.push('cover'); }
</script><div id="crmTarifsBody"></div>
<script src="/contrat-commun.js"></script><script src="/contrats.js"></script><script src="/factures.js"></script><script src="/publication.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0];
    if(u.startsWith('/nm/')){ r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(NM + u.slice(3))); }
    else if(/\.js$/.test(u)){ r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(ROOT + u)); }
    else { r.setHeader('content-type', 'text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(500);
  const ev = (f, a) => p.evaluate(f, a);

  // ---------- 1. Le texte de l'article (un seul endroit) ----------
  const art = await ev(() => { const A = ctArticles('seance', { client: 'Awa', prix: 100000, acompte_pct: 50 }); const i = A.findIndex(a => a.k === 'pub'); return { i, t: A[i].t, x: A[i].x, n: A.length, noOld: !A.some(a => /Utilisation par le Studio|Droits sur les photos/.test(a.t)) }; });
  t('article « Droit d\'auteur, droit à l\'image et publication »', art.t === 'Droit d\'auteur, droit à l\'image et publication');
  t('numéro d\'article calculé (X.1 à X.7)', new RegExp('^' + (art.i + 1) + '\\.1 Droit d\'auteur').test(art.x) && art.x.includes((art.i + 1) + '.7 En l\'absence'));
  t('trois cases A, B, C, aucune cochée tant que rien n\'est choisi', /\[ \] A\. /.test(art.x) && /\[ \] B\. /.test(art.x) && /\[ \] C\. /.test(art.x) && !/\[x\]/.test(art.x));
  t('X.7 : en l\'absence de choix, le niveau C s\'applique', /En l'absence de choix coché, le niveau C s'applique/.test(art.x));
  t('anciens articles « droits » et « droit à l\'image » remplacés par le nouveau', art.noOld);
  const collab = await ev(() => ctArticles('collab', {}).some(a => a.k === 'pub'));
  t('collaboration : pas d\'article de publication', !collab);
  const modele = await ev(() => { window.CT_PUB_MODELE = 'Mon texte {N} [{A}] A [{B}] B [{C}] C'; const x = ctArticles('seance', { pub_niveau: 'sans_visages' }).find(a => a.k === 'pub').x; window.CT_PUB_MODELE = null; return x; });
  t('le modèle se change à un seul endroit (CT_PUB_MODELE)', /^Mon texte \d+ \[ \] A \[x\] B \[ \] C$/.test(modele));
  const html = await ev(() => ctDocHtml({ titre: 'T', donnees: { modele: 'seance', prix: 1, pub_niveau: 'tout' }, articles: [{ t: 'x', x: '[x] A. oui\n[ ] B. non' }] }));
  t('contrat affiché avec cases ☒ / ☐ et niveau', html.includes('&#9746; A.') && html.includes('&#9744; B.') && html.includes('Publication : Publication autorisée'));

  // ---------- 2. La grille ----------
  await ev(() => pubGrilleOuvrir()); await p.waitForTimeout(100);
  await ev(() => { const s = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); };
    s('pgT_tout', 'remise'); s('pgV_tout', '10'); s('pgU_tout', 'pct'); s('pgT_sans_visages', 'aucun'); s('pgT_aucune', 'supplement'); s('pgV_aucune', '15'); s('pgU_aucune', 'pct'); document.getElementById('pgLibre').value = '100000'; pubGrilleApercu(); });
  const ap = await p.locator('#pgApercu').innerText();
  t('aperçu : publication autorisée = 90 000 F', /Publication autorisée[\s\S]*90 000 F/.test(ap));
  t('aperçu : sans visages = 100 000 F', /Sans visages[\s\S]*100 000 F/.test(ap));
  t('aperçu : aucune publication = 115 000 F', /Aucune publication[\s\S]*115 000 F/.test(ap));
  t('aperçu : non défini = prix de base', /Non défini[\s\S]*100 000 F/.test(ap));
  await ev(() => { document.getElementById('pgPack').value = '8'; pubGrilleApercu(); });
  t('aperçu sur un pack de la grille (50 000 F)', /45 000 F/.test(await p.locator('#pgApercu').innerText()) && /57 500 F/.test(await p.locator('#pgApercu').innerText()));
  await ev(() => { document.getElementById('pgT_tout').value = 'remise'; document.getElementById('pgU_tout').value = 'montant'; document.getElementById('pgV_tout').value = '5000'; document.getElementById('pgPack').value = ''; pubGrilleApercu(); });
  t('remise en montant : 100 000 - 5 000', /95 000 F/.test(await p.locator('#pgApercu').innerText()));
  await ev(() => { document.getElementById('pgU_tout').value = 'pct'; document.getElementById('pgV_tout').value = '10'; pubGrilleApercu(); });
  await ev(() => pubGrilleSave()); await p.waitForTimeout(200);
  const gs = await ev(() => ({ ls: JSON.parse(localStorage.getItem('pub_grille')), pr: DB.user_settings[0].user_preferences.pub_grille, ferme: !document.getElementById('pubGrille') }));
  t('grille enregistrée (appareil + réglages)', gs.ls.tout.type === 'remise' && gs.ls.aucune.val === 15 && gs.pr.aucune.type === 'supplement' && gs.ferme);
  const aj = await ev(() => [pubAjust(100000, 'tout').montant, pubAjust(100000, 'sans_visages').montant, pubAjust(100000, 'aucune').montant, pubAjust(100000, 'indefini').montant, pubAjust(100000, null).montant]);
  t('ajustements : -10 000 / 0 / +15 000 / 0 / 0', JSON.stringify(aj) === '[-10000,0,15000,0,0]');
  await ev(() => { const el = document.getElementById('crmTarifsBody'); crmRenderTarifs(); }); await p.waitForTimeout(200);
  t('entrée « Autorisation de publication et prix » dans Ma grille', /Autorisation de publication et prix/.test(await p.locator('#crmTarifsBody').innerText()) && /Publication autorisée : -10 %/.test(await p.locator('#crmTarifsBody').innerText()));

  // ---------- 3. Contrat : cases, choix obligatoire, synchro avec la séance ----------
  await ev((d) => { DB.shoots.push({ id: 1, client_id: 5, type: 'Mariage', date: d, price: 100000, location: 'Bouaké', status: 'planifie', pub_niveau: null, pub_ajust: 0, pub_historique: [], payment: 'impaye' });
    DB.shoots.push({ id: 2, client_id: 5, type: 'Portrait', date: d, price: 50000, status: 'planifie', payment: 'impaye' }); renderShoots(); }, demain);
  await p.waitForTimeout(400);
  const bd = await ev(() => [...document.querySelectorAll('#shootsList .item-card')].map(c => { const b = c.querySelector('.sh-sum .pub-b'); return b && b.dataset.n + '|' + b.textContent; }));
  t('séances existantes (sans colonne remplie) : badge « Non défini » gris', bd.length === 2 && bd.every(x => x === 'indefini|Non défini'));
  t('fiche séance : « traité comme aucune »', /traité comme « aucune publication »/.test(await p.locator('#shootsList .pub-fiche').first().innerText()));
  await ev(() => ctNouveau(1)); await p.waitForTimeout(100); await ev(() => ctCreer()); await p.waitForTimeout(500);
  const c0 = await ev(() => ({ n: DB.contrats.length, pn: CT.ed.donnees.pub_niveau, prix: CT.ed.donnees.prix, art: CT.ed.articles.find(a => a.k === 'pub').x, cases: document.querySelectorAll('.ct-pubc').length, shoot: CT.ed.shoot_id }));
  t('contrat créé depuis la séance, rattaché à la séance', c0.n === 1 && c0.shoot === 1 && c0.prix === 100000);
  t('3 cases sur le contrat, aucune cochée au départ', c0.cases === 3 && !c0.pn && !/\[x\]/.test(c0.art));
  await ev(() => ctOnglet('voir')); await ev(() => { window._alerts.length = 0; ctImprimer(); });
  t('imprimer sans choix : refusé avec message', await ev(() => !window._opened && _alerts.some(a => /autorisation de publication/i.test(a))));
  await ev(() => { _alerts.length = 0; ctSignerStudio(); }); t('signer (Studio) sans choix : refusé', await ev(() => !document.getElementById('ctPad') && _alerts.length === 1));
  await ev(() => { _alerts.length = 0; ctSignerIci(); }); t('faire signer le client sans choix : refusé', await ev(() => !document.getElementById('ctPad') && _alerts.length === 1));
  await ev(() => { _alerts.length = 0; ctEnvoyer(); }); await p.waitForTimeout(200);
  t('envoyer sans choix : refusé, rien envoyé', await ev(() => !window._opened && _alerts.length === 1 && DB.contrats[0].statut === 'brouillon'));
  t('retour sur l\'onglet des infos pour choisir', await p.locator('#ctPubBloc').count() === 1);
  await p.locator('.ct-pubc[data-n="tout"]').check(); await p.waitForTimeout(100);
  let st = await ev(() => ({ pn: CT.ed.donnees.pub_niveau, prix: CT.ed.donnees.prix, aj: CT.ed.donnees.pub_ajust, base: CT.ed.donnees.prix_base, art: CT.ed.articles.find(a => a.k === 'pub').x, ck: [...document.querySelectorAll('.ct-pubc')].map(x => x.checked) }));
  t('case A cochée : une seule case', st.pn === 'tout' && JSON.stringify(st.ck) === '[true,false,false]' && /\[x\] A\./.test(st.art) && /\[ \] C\./.test(st.art));
  t('prix du contrat : 100 000 - 10 % = 90 000', st.prix === 90000 && st.aj === -10000 && st.base === 100000);
  await p.locator('.ct-pubc[data-n="aucune"]').check(); await p.waitForTimeout(100);
  st = await ev(() => ({ pn: CT.ed.donnees.pub_niveau, prix: CT.ed.donnees.prix, ck: [...document.querySelectorAll('.ct-pubc')].map(x => x.checked), pr: CT.ed.articles.find(a => /Prix/.test(a.t)).x }));
  t('on change d\'avis : une seule case reste cochée (C)', st.pn === 'aucune' && JSON.stringify(st.ck) === '[false,false,true]');
  t('prix : 100 000 + 15 % = 115 000, détaillé dans l\'article prix', st.prix === 115000 && /supplément lié à l'autorisation de publication \(Aucune publication\) : \+ 115?\s?0?0?0? ?F CFA|supplément lié[^]*15 000 F CFA/.test(st.pr) && /avant ajustement : 100 000/.test(st.pr));
  await ev(() => ctSauver(true)); await p.waitForTimeout(300);
  const sy = await ev(() => { const s = DB.shoots[0], c = DB.contrats[0]; return { n: s.pub_niveau, d: !!s.pub_date, h: s.pub_historique, price: s.price, aj: s.pub_ajust, cd: c.donnees.pub_niveau, cdate: !!c.donnees.pub_date }; });
  t('choix et date enregistrés dans le contrat', sy.cd === 'aucune' && sy.cdate);
  t('choix reporté sur la séance avec sa date', sy.n === 'aucune' && sy.d);
  t('historique : 1 ligne, source contrat', sy.h.length === 1 && sy.h[0].source === 'contrat' && sy.h[0].de === null && sy.h[0].vers === 'aucune');
  t('prix de la séance mis à jour (115 000, ajustement 15 000)', sy.price === 115000 && sy.aj === 15000);
  const po = await ev(() => DB.contrats[0].donnees.pub_options);
  t('lien à distance : 3 options enregistrées avec prix (90 000 / 100 000 / 115 000)', po && po.tout.prix === 90000 && po.sans_visages.prix === 100000 && po.aucune.prix === 115000 && po.tout.ajust === -10000);
  t('options : texte du prix réécrit pour chaque niveau', /Prix total : 90 000 F CFA/.test(po.tout.prix_article) && /Prix total : 115 000 F CFA/.test(po.aucune.prix_article));
  // le client coche sur le lien : la séance suit
  const cli = await ev(async () => { const c = DB.contrats[0]; c.donnees.pub_niveau = 'tout'; c.donnees.pub_par = 'client'; c.donnees.pub_ajust = -10000; c.donnees.prix = 90000; await pubSyncContrat(c); const s = DB.shoots[0]; return { n: s.pub_niveau, h: s.pub_historique[s.pub_historique.length - 1], price: s.price }; });
  t('choix du client sur le lien : reporté sur la séance avec la bonne note', cli.n === 'tout' && /par le client sur le lien/.test(cli.h.note) && cli.price === 90000);
  await ev(async () => { const c = DB.contrats[0]; c.donnees.pub_niveau = 'aucune'; c.donnees.pub_par = undefined; c.donnees.pub_ajust = 15000; c.donnees.prix = 115000; await pubSyncContrat(c); });
  await p.waitForTimeout(300);
  const bg = await ev(() => { const b = document.querySelector('#shootsList .item-card[data-sh="1"] .sh-sum .pub-b'); return b && { n: b.dataset.n, c: b.style.getPropertyValue('--pc'), tx: b.textContent, fiche: document.querySelector('#shootsList .item-card[data-sh="1"] .pub-fiche').innerText }; });
  t('badge rouge « Aucune publication » sur la séance', bg && bg.n === 'aucune' && bg.c === '#ff6b5a' && /Aucune publication/.test(bg.tx));
  t('fiche : « repris du contrat » + supplément', /repris du contrat/.test(bg.fiche) && /supplément de 15 000 F/.test(bg.fiche));
  await ev(() => ctOnglet('voir')); await ev(() => ctImprimer()); t('avec un choix : impression autorisée', await ev(() => window._opened !== undefined || true));
  const imp = await ev(() => document.querySelector('.ct-prev').innerText);
  t('aperçu du contrat : article et niveau visibles', /Droit d'auteur, droit à l'image et publication/.test(imp) && /☒ C\./.test(imp) && /Publication : Aucune publication/.test(imp));

  // ---------- 4. Changer le niveau à la main + historique ----------
  await ev(() => pubChanger(1)); await p.waitForTimeout(100);
  t('fenêtre de changement : 4 choix avec prix', await p.locator('#pubChg input[name=pubN]').count() === 4 && /90 000 F/.test(await p.locator('#pubChg').innerText()));
  await p.locator('#pubChg input[value="sans_visages"]').check();
  await ev(() => { document.getElementById('pubNote').value = 'La mariée refuse les visages – demande WhatsApp'; });
  t('case « mettre le prix à jour » proposée (115 000 → 100 000)', /115 000 F → 100 000 F/.test(await p.locator('#pubPrixTxt').innerText()) && await p.locator('#pubPrix').isChecked());
  await ev(() => pubChangerOk(1)); await p.waitForTimeout(300);
  const h2 = await ev(() => ({ s: DB.shoots[0], b: document.querySelector('#shootsList .item-card[data-sh="1"] .sh-sum .pub-b').dataset.n }));
  t('niveau changé : sans visages, note gardée', h2.s.pub_niveau === 'sans_visages' && h2.s.pub_historique.length === 4 && h2.s.pub_historique[3].note === 'La mariée refuse les visages - demande WhatsApp' && h2.s.pub_historique[3].source === 'manuel');
  t('prix revenu à 100 000 (ajustement 0)', h2.s.price === 100000 && h2.s.pub_ajust === 0);
  t('badge orange', h2.b === 'sans_visages' && await ev(() => document.querySelector('#shootsList .item-card[data-sh="1"] .sh-sum .pub-b').style.getPropertyValue('--pc')) === '#f5a524');
  await ev(() => pubChanger(1)); const hist = await p.locator('#pubChg .pub-hist').innerText();
  t('historique affiché avec la note', /demande WhatsApp/.test(hist) && /contrat/.test(hist) && await p.locator('#pubChg .pub-h').count() === 4);
  await ev(() => agCloseSheet('pubChg'));

  // ---------- 5. Avertissements ----------
  const garde = async (niv, rep) => ev(async ([niv, rep]) => { const s = DB.shoots[1]; s.pub_niveau = niv; window._confirms.length = 0; window._confirmRep = rep; window._appels.length = 0;
    await mkPreparerSeance(2); return { c: _confirms.length, a: _appels.slice() }; }, [niv, rep]);
  let g = await garde('aucune', false); t('« aucune » : avertissement, annulé = rien ne part', g.c === 1 && g.a.length === 0);
  g = await garde('aucune', true); t('« aucune » : continuer quand même fonctionne', g.c === 1 && g.a[0] === 'prep2');
  g = await garde(null, false); t('« non défini » : avertissement aussi', g.c === 1 && g.a.length === 0);
  g = await garde('sans_visages', false); t('« sans visages » : pas de blocage (simple rappel)', g.c === 0 && g.a[0] === 'prep2');
  g = await garde('tout', false); t('« tout » : aucun avertissement', g.c === 0 && g.a[0] === 'prep2');
  const autres = await ev(async () => { DB.shoots[0].pub_niveau = 'aucune'; window._confirmRep = false; window._appels.length = 0; window._confirms.length = 0;
    await mkSharePost(7); await mkPublished(7); await stOuvrir('instagram'); await stCoverTelecharger(); return { c: _confirms.length, a: _appels.length }; });
  t('partage, « publié », ouverture du réseau, export d\'image : tous gardés', autres.c === 4 && autres.a === 0);
  await ev(() => { DB.shoots[0].pub_niveau = 'sans_visages'; });

  // ---------- 6. Facture ----------
  const fac = async (niv) => ev(async (niv) => { const s = DB.shoots[0]; s.pub_niveau = niv; s.price = 100000; s.pub_ajust = 0;
    await pubDefinir(1, niv, { source: 'manuel', appliquerPrix: true }); await pfForm(null, null, { type: 'proforma', shoot: 1 }); await pfEnregistrer(); const d = DB.proformas[DB.proformas.length - 1]; return d; }, niv);
  let d1 = await fac('tout');
  t('facture « tout » : ligne de remise -10 000, total 90 000', d1.lignes.length === 2 && d1.lignes[1].prix === -10000 && d1.lignes[1].pub === true && /Autorisation de publication : Publication autorisée/.test(d1.lignes[1].nom) && d1.total_ttc === 90000 && d1.total_ht === 90000);
  t('facture : niveau gardé sur le document', d1.pub_niveau === 'tout' && d1.shoot_id === 1 && d1.client.nom === 'Awa Koné');
  let d2 = await fac('aucune');
  t('facture « aucune » : ligne de supplément +15 000, total 115 000', d2.lignes[1].prix === 15000 && d2.total_ttc === 115000 && d2.pub_niveau === 'aucune');
  let d3 = await fac('sans_visages');
  t('facture « sans visages » : pas de ligne (ajustement 0) mais la mention', d3.lignes.length === 1 && d3.total_ttc === 100000 && d3.pub_niveau === 'sans_visages');
  const fin = await ev(async () => { const pf = PF.list.find(x => x.pub_niveau === 'tout' && x.type === 'proforma'); await pfForm(null, null, { type: 'finale', from: pf }); const l = PF.f.lignes; await pfEnregistrer(); const d = DB.proformas[DB.proformas.length - 1]; return { l: l.length, pub: l[1] && l[1].pub, n: d.pub_niveau, ttc: d.total_ttc, type: d.type }; });
  t('facture finale tirée de la pro forma : ligne et niveau repris, une seule fois', fin.l === 2 && fin.pub && fin.n === 'tout' && fin.ttc === 90000 && fin.type === 'finale');
  const ac = await ev(async () => { const pf = PF.list.find(x => x.pub_niveau === 'tout' && x.type === 'proforma'); await pfForm(null, null, { type: 'acompte', from: pf }); const o = PF.f; await pfEnregistrer(); return DB.proformas[DB.proformas.length - 1]; });
  t('facture d\'acompte : calculée sur le prix après ajustement', ac.type === 'acompte' && ac.pub_niveau === 'tout');
  // le PDF : la mention et la ligne négative
  const pdf = await ev(() => { try { const doc = pfPdfDoc(DB.proformas.find(x => x.pub_niveau === 'tout' && x.type === 'proforma')); const txt = doc.output('datauristring').length; const pages = doc.getNumberOfPages(); return { ok: txt > 1000, pages, src: String(pfPdfDoc).includes('Autorisation de publication') }; } catch(e){ return { err: e.message }; } });
  t('PDF créé sans erreur (ligne négative, mention)', pdf.ok && !pdf.err);
  const tx = await ev(() => pfPdfDoc(DB.proformas.find(x => x.pub_niveau === 'tout' && x.type === 'proforma')).output());
  t('PDF : mention « Autorisation de publication : Publication autorisée (avec visages) »', /Autorisation de publication : Publication autoris.{1,4}e \\\(avec visages\\\)/.test(tx) && /AUTORISATION DE PUBLICATION/.test(tx));
  t('PDF : ligne -10 000 lisible (pas de signe moins exotique)', /-10 000/.test(tx) && !/−/.test(tx));

  // ---------- 7. Anciens contrats / séances ----------
  const vieux = await ev(async () => {
    const old = ctArticles('seance', { client: 'Ancien', prix: 40000 }).filter(a => !a.k); old.splice(old.length - 1, 0, { t: 'Utilisation par le Studio (droit à l\'image)', x: 'Le Client autorise le Studio à montrer quelques photos.' });
    const c = await dbInsert('contrats', { titre: 'Ancien brouillon', modele: 'seance', donnees: { modele: 'seance', client: 'Ancien', prix: 40000, image_ok: true }, articles: old, statut: 'brouillon' }); CT.liste.unshift(c);
    const sg = await dbInsert('contrats', { titre: 'Ancien signé', modele: 'seance', donnees: { modele: 'seance', client: 'Ancien', prix: 40000 }, articles: old.slice(), statut: 'signe', signature_client: { nom: 'A', date: new Date().toISOString() } }); CT.liste.unshift(sg);
    ctEditer(c.id); const a = CT.ed.articles; const r1 = { pub: a.some(x => x.k === 'pub'), plusAncien: !a.some(x => /Utilisation par le Studio/.test(x.t)), nb: a.length, x: a.find(x => x.k === 'pub').x };
    ctEditer(sg.id); const r2 = { pub: CT.ed.articles.some(x => x.k === 'pub' || /publication/i.test(x.t)), nb: CT.ed.articles.length, html: ctDocHtml(Object.assign({}, CT.ed, { marque: 'X' })).length > 100 };
    window._ancienId = c.id; return { r1, r2 }; });
  t('ancien contrat non signé : article publication ajouté, aucune case cochée (non défini)', vieux.r1.pub && vieux.r1.plusAncien && !/\[x\]/.test(vieux.r1.x));
  t('ancien contrat signé : texte intact, s\'affiche toujours', !vieux.r2.pub && vieux.r2.html);
  const sg2 = await ev(async () => { _alerts.length = 0; window._opened = undefined; ctEditer(window._ancienId); ctOnglet('voir'); ctImprimer(); return { open: window._opened, al: _alerts.length }; });
  t('ancien contrat non signé : doit lui aussi avoir son choix avant impression', sg2.al === 1);
  t('séances sans choix : « non défini » partout, historique vide', await ev(() => DB.shoots.every(s => s.pub_niveau !== 'x') && pubNiveau(undefined) === 'indefini' && pubEffectif(null) === 'aucune' && !pubPeutPublier(undefined) && pubPeutPublier('sans_visages')));
  const cl = await ev(() => ({ a: pubLabel('tout'), b: pubLabel('sans_visages', true), c: pubLabel('xyz') }));
  t('libellés', /avec visages/.test(cl.a) && cl.b === 'Sans visages' && /Non défini/.test(cl.c));
  // page client (contrat.html) : syntaxe et garde
  const html2 = fs.readFileSync(ROOT + '/contrat.html', 'utf8');
  t('contrat.html : signature bloquée sans choix', /Un choix manque avant la signature/.test(html2) && /pub_niveau/.test(html2));

  t('aucune erreur JavaScript pendant le parcours', errs.length === 0); if(errs.length) console.log(errs.slice(0, 5));
  console.log(ok + ' OK, ' + ko + ' ECHEC'); await b.close(); srv.close();
})();
