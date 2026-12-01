// ============================================================
// PROFORMA.JS - Factures pro forma (PDF aux couleurs de la charte)
//
// - « Mes informations » (une seule fois) : nom, adresse, NCC, RCCM, régime, TVA, moyens de paiement.
//   Elles sont gardées dans ton compte et recopiées dans chaque document.
// - Une pro forma : client (entreprise), objet, lignes, remise, TVA si elle s'applique, acompte, validité.
//   Elle peut partir d'un devis. Numérotation automatique PF-AAAA-001, sans trou.
// - PDF : mention « facture pro forma » bien visible, montant en lettres, mention légale, pied de page.
// - Historique (table proformas) : télécharger, partager, dupliquer, marquer acceptée / refusée / facturée.
// Une pro forma est un document provisoire : elle ne remplace pas la facture définitive.
// ============================================================
(function(){
if(typeof sb === 'undefined' || typeof agSheet !== 'function') return;

const E = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const toast = m => { try { if(typeof agToast === 'function') agToast(m); } catch(e){} };
const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} };
const nd = s => String(s || '').replace(/[–—]/g, '-').trim();
const num = v => { const n = Number(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const fmt = n => new Intl.NumberFormat('fr-FR').format(Math.round(num(n))).replace(/[   ]/g, ' ');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dateFr = iso => { try { return iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; } catch(e){ return ''; } };
const PF = { list: [], loaded: false, profil: null, f: null };
const STATUTS = { envoyee: 'Envoyée', acceptee: 'Acceptée', refusee: 'Refusée', facturee: 'Facturée' };

// ---------- Le montant en lettres ----------
const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZ = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
function moins100(n, fin){
  if(n < 20) return U[n];
  const d = Math.floor(n / 10), u = n % 10;
  if(d === 7 || d === 9){ const base = d === 7 ? 'soixante' : 'quatre-vingt', r = n - (d === 7 ? 60 : 80); return base + (d === 7 && r === 11 ? ' et ' : '-') + U[r]; }
  if(d === 8) return u === 0 ? (fin ? 'quatre-vingts' : 'quatre-vingt') : 'quatre-vingt-' + U[u];
  return DIZ[d] + (u === 0 ? '' : u === 1 ? ' et un' : '-' + U[u]);
}
function moins1000(n, fin){
  const c = Math.floor(n / 100), r = n % 100; let s = '';
  if(c > 0){ s = c === 1 ? 'cent' : U[c] + ' cent'; if(r === 0 && c > 1 && fin) s += 's'; }
  if(r > 0) s += (s ? ' ' : '') + moins100(r, fin);
  return s;
}
function enLettres(n){
  n = Math.floor(Math.abs(num(n))); if(n === 0) return 'zéro';
  const mil = Math.floor(n / 1e9), mio = Math.floor(n % 1e9 / 1e6), k = Math.floor(n % 1e6 / 1e3), r = n % 1e3, p = [];
  if(mil) p.push(moins1000(mil, true) + ' milliard' + (mil > 1 ? 's' : ''));
  if(mio) p.push(moins1000(mio, true) + ' million' + (mio > 1 ? 's' : ''));
  if(k) p.push(k === 1 ? 'mille' : moins1000(k, false) + ' mille');
  if(r) p.push(moins1000(r, true));
  return p.join(' ');
}

// ---------- Mes informations (profil de l'émetteur) ----------
function profilDefaut(){
  const B = typeof BRAND !== 'undefined' ? BRAND : {};
  return { nom: 'Henzo Studio', dirigeant: B.owner || '', statut: '', adresse: '', ville: B.city || '', tel: B.whatsapp ? '+' + String(B.whatsapp).replace(/^(\d{3})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5 $6') : '', email: B.email || '', ncc: '', rccm: '', regime: '', tva: false, tva_taux: 18, paiement: '', pied: '' };
}
async function userId(){ try { const { data } = await sb.auth.getSession(); return data && data.session && data.session.user ? data.session.user.id : null; } catch(e){ return null; } }
async function loadProfil(){
  let p = null; try { p = JSON.parse(lsGet('pf_profil') || 'null'); } catch(e){}
  try {
    const id = await userId();
    if(id){ const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle(); const c = data && data.user_preferences && data.user_preferences.proforma_profil; if(c && typeof c === 'object'){ p = c; lsSet('pf_profil', JSON.stringify(c)); } }
  } catch(e){}
  PF.profil = Object.assign(profilDefaut(), p || {});
  return PF.profil;
}
async function saveProfil(p){
  PF.profil = p; lsSet('pf_profil', JSON.stringify(p));
  const id = await userId(); if(!id) return;
  const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
  const prefs = Object.assign({}, (data && data.user_preferences) || {}, { proforma_profil: p });
  if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
  else await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
}
async function loadList(){
  try {
    const { data, error } = await sb.from('proformas').select('*').order('created_at', { ascending: false });
    if(error) throw error;
    PF.list = data || []; PF.loaded = true;
  } catch(e){ PF.loaded = true; console.warn('proformas', e); }
}

// ---------- Les calculs ----------
function calc(f){
  const L = (f.lignes || []).filter(l => nd(l.nom) && num(l.prix) > 0);
  const ht = L.reduce((t, l) => t + Math.max(0, num(l.qte) || 1) * num(l.prix), 0);
  const remise = Math.min(ht, Math.round(ht * num(f.remise_pct) / 100));
  const net = ht - remise, tvaPct = Math.max(0, num(f.tva_pct)), tva = Math.round(net * tvaPct / 100), ttc = net + tva;
  const acompte = Math.round(ttc * Math.min(100, Math.max(0, num(f.acompte_pct))) / 100);
  return { L, ht, remise, net, tvaPct, tva, ttc, acompte, solde: ttc - acompte };
}
function numeroSuivant(annee){
  const re = new RegExp('^PF-' + annee + '-(\\d+)$');
  const max = PF.list.reduce((m, p) => { const x = re.exec(p.numero || ''); return x ? Math.max(m, Number(x[1])) : m; }, 0);
  return 'PF-' + annee + '-' + String(max + 1).padStart(3, '0');
}

// ---------- Styles ----------
function css(){
  if(document.getElementById('pfCss')) return;
  const s = document.createElement('style'); s.id = 'pfCss';
  s.textContent = `
  .pf .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .pf .row>*{margin:0}
  .pf .card2{padding:12px 14px;border:1px solid var(--border,#2a2d28);border-radius:14px;background:var(--card2,#161814);margin:10px 0}
  .pf .help{padding:12px 14px;border-radius:14px;background:color-mix(in srgb,var(--accent,#8a9a5b) 14%,var(--card2,#161814));border:1px solid color-mix(in srgb,var(--accent,#8a9a5b) 40%,var(--border,#2a2d28));font-size:14px;line-height:1.5;margin:10px 0}
  .pf .help b{color:var(--text,#fff)}
  .pf .help.no{background:color-mix(in srgb,#e0a43a 12%,var(--card2,#161814));border-color:color-mix(in srgb,#e0a43a 45%,var(--border,#2a2d28))}
  .pf .it{display:flex;gap:12px;align-items:center;padding:14px;border:1px solid var(--border,#2a2d28);border-radius:16px;background:var(--card2,#161814);margin:10px 0}
  .pf .it .d{flex:1;min-width:0}.pf .it b{display:block}.pf .it small{display:block;color:var(--muted,#8a8f86);line-height:1.4}
  .pf .it .m{text-align:right;font-weight:800;white-space:nowrap}
  .pf .st{display:inline-block;font-size:11.5px;font-weight:700;padding:3px 10px;border-radius:99px;border:1px solid var(--border,#2a2d28);margin-top:6px;color:var(--muted,#8a8f86)}
  .pf .st.acceptee,.pf .st.facturee{color:#34c759;border-color:#34c759}.pf .st.refusee{color:#ff6b6b;border-color:#ff6b6b}
  .pf .nx{font-size:13px;color:var(--text-2,var(--muted,#8a8f86));margin-top:6px;line-height:1.45}
  .pf .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.pf .acts button,.pf .acts select{margin:0;padding:9px 13px;font-size:13px;width:auto;min-height:40px}
  .pf .pfb{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin:8px 0 0;border-radius:16px;font-weight:700;font-size:16px;font-family:inherit;cursor:pointer}
  .pf .pfb.btn-ghost{background:var(--card2,#161814);border:1px solid var(--border-2,var(--border,#2a2d28));color:var(--text,#fff)}
  .pf .pfb.btn-primary{border:0}
  .pf .l{display:grid;grid-template-columns:1fr 72px 112px 40px;gap:6px;align-items:start;margin:10px 0;padding-bottom:10px;border-bottom:1px solid var(--border,#2a2d28)}
  .pf .l .nom{grid-column:1 / -1}
  .pf .l input{margin:0;width:100%;min-width:0}
  .pf .l .tot{grid-column:1 / 4;text-align:right;color:var(--muted,#8a8f86);font-size:12.5px}
  .pf .tots{margin-top:12px;padding:12px 14px;border-radius:14px;border:1px solid var(--border,#2a2d28)}
  .pf .tots div{display:flex;justify-content:space-between;padding:3px 0}.pf .tots .g{font-size:1.15rem;font-weight:800;border-top:1px solid var(--border,#2a2d28);margin-top:6px;padding-top:8px}
  .pf details{margin:10px 0;padding:10px 14px;border:1px solid var(--border,#2a2d28);border-radius:14px;font-size:14px;line-height:1.5}
  .pf details summary{cursor:pointer;font-weight:700}.pf details li{margin:5px 0}
  .pf .warn{color:#e0a43a}
  .pf .chips{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.pf .chips button{margin:0;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--border,#2a2d28);background:var(--card2,#161814);color:var(--text,#fff);font-weight:600;font-size:14px;font-family:inherit;cursor:pointer;width:auto}
  .pf .chips button.on,.pf .chips button.on:hover,.pf .chips button.on:focus{background:var(--accent,#8a9a5b);color:var(--pri-fg,#0d0f0c);border-color:transparent;opacity:1}
  .pf .chips button:not(.on):hover{background:var(--card2,#161814);color:var(--text,#fff)}
  .pf .prog{height:6px;border-radius:99px;background:color-mix(in srgb,var(--muted,#8a8f86) 25%,transparent);overflow:hidden;margin:6px 0 2px}.pf .prog i{display:block;height:100%;background:var(--accent,#8a9a5b);border-radius:99px;transition:width .4s}
  .pf .step{color:var(--muted,#8a8f86);font-size:12.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
  .pf .tl{margin:8px 0;padding:0;list-style:none;counter-reset:t}.pf .tl li{position:relative;padding:6px 0 6px 38px;line-height:1.45}
  .pf .tl li::before{counter-increment:t;content:counter(t);position:absolute;left:0;top:5px;width:26px;height:26px;border-radius:50%;background:var(--accent,#8a9a5b);color:var(--pri-fg,#0d0f0c);font-weight:800;font-size:13px;display:grid;place-items:center}
  .pf .tl li.you::before{background:#e0a43a}
  .pf .ok{text-align:center;padding:10px 0}.pf .ok .tick{width:64px;height:64px;border-radius:50%;background:#34c759;color:#06210d;display:grid;place-items:center;font-size:34px;margin:0 auto 10px;animation:pfPop .5s cubic-bezier(.3,1.6,.5,1)}
  @keyframes pfPop{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}`;
  document.head.appendChild(s);
}

// ---------- Le guide : c'est quoi, quand en faire une ? ----------
function guideHtml(ouvert){
  return `<details ${ouvert ? 'open' : ''}><summary>Comprendre la pro forma en 1 minute</summary>
    <p><b>C'est quoi ?</b> Un document qui écrit ta proposition avec son prix, <b>avant</b> que le client te dise oui. C'est ce qu'une entreprise te demande pour faire valider un budget, ou pour payer un acompte.</p>
    <p><b>Quand en faire une ?</b> Quand le client n'a <b>pas encore validé</b> ou pas encore payé. Il veut voir le prix « noir sur blanc ».</p>
    <p><b>Quand NE PAS en faire ?</b> Si la prestation est déjà faite ou déjà payée : là, c'est une <b>facture</b> qu'il te faut, pas une pro forma.</p>
    <p><b>Comment ça se passe :</b></p>
    <ol class="tl"><li>Tu fais la pro forma et tu l'envoies au client.</li><li>Le client la valide (il dit oui).</li><li>Il paie l'acompte, si tu en as prévu un.</li><li>Tu fais la prestation.</li><li>Tu établis la <b>facture définitive</b> (la pro forma ne la remplace pas).</li></ol>
    <details style="margin:8px 0"><summary>Je n'ai pas de NCC, pas de RCCM, mon activité n'est pas enregistrée</summary>
      <p><b>Tu peux quand même faire une pro forma.</b> Les numéros que tu ne remplis pas n'apparaissent simplement pas sur le document.</p>
      <p><b>À savoir :</b> certaines entreprises (surtout les grandes, les banques, les administrations) ne peuvent payer que des fournisseurs enregistrés, avec ces numéros. <b>Demande à ton client ce dont il a besoin</b> avant de t'inquiéter. Si plusieurs clients te le demandent, pense à enregistrer ton activité : un comptable, le CEPICI ou ton centre des impôts t'expliqueront les démarches et ce qui convient à ton cas.</p></details>
    <p style="color:var(--muted)">Tu n'as rien à déclarer à l'État pour une pro forma : ce n'est pas une facture. Pour la facture définitive et ce qui s'applique à ton statut, demande à ton comptable ou à tes impôts.</p></details>`;
}
const SUITE = {
  envoyee: 'En attente de la réponse du client. Relance-le gentiment si besoin.',
  acceptee: 'Le client a dit oui : demande l\'acompte, fais la prestation, puis établis la facture définitive.',
  refusee: 'Le client a refusé. Tu peux la dupliquer et ajuster les prix si vous continuez à discuter.',
  facturee: 'La facture définitive est faite : cette pro forma est terminée.'
};

// ---------- La liste ----------
window.pfOuvrir = async function(){
  css();
  if(!PF.profil) await loadProfil();
  agSheet('pfSheet', '<div class="pf"><div class="ag-empty">Chargement...</div></div>');
  const sh = document.getElementById('pfSheet'); if(sh) sh.setAttribute('data-iac-off', '');
  if(!PF.loaded) await loadList();
  render();
};
function render(){
  const box = document.querySelector('#pfSheet .pf'); if(!box) return;
  const p = PF.profil || profilDefaut(), manque = !p.adresse && !p.tel;
  box.innerHTML = `<h3>Factures pro forma</h3>
    <div class="help">Une pro forma, c'est le <b>prix écrit noir sur blanc</b>, que tu donnes à un client <b>avant</b> qu'il valide ou paie. On te guide pas à pas : ça prend 2 minutes.</div>
    <button class="btn-primary pfb" onclick="pfNouvelle()">+ Faire une pro forma</button>
    ${guideHtml(!PF.list.length)}
    ${manque ? `<div class="card2">💡 Ajoute ton <b>adresse</b> et ton <b>téléphone</b> pour que le document soit plus complet. <button class="btn-ghost" style="margin-top:8px" onclick="pfProfil()">Remplir mes informations</button></div>` : `<div class="row" style="margin-top:6px"><button class="btn-ghost" onclick="pfProfil()">Mes informations</button></div>`}
    <div id="pfList">${PF.list.length ? '<div class="ag-hint" style="margin:14px 0 0"><b>Mes pro forma</b></div>' + PF.list.map(item).join('') : '<div class="ag-empty" style="margin-top:14px">Aucune pro forma pour l\'instant. Touche « Faire une pro forma » pour commencer.</div>'}</div>`;
}
function item(d){
  const cl = d.client || {};
  return `<div class="it"><div class="d"><b>${E(d.numero)} · ${E(cl.nom || 'Client')}</b><small>${E(dateFr(d.date_emission))}${d.objet ? ' · ' + E(d.objet) : ''}</small>
      <span class="st ${E(d.statut)}">${E(STATUTS[d.statut] || d.statut)}</span><div class="nx">${E(SUITE[d.statut] || '')}</div>
      <div class="acts"><button class="btn-primary" onclick="pfPdf(${d.id})">PDF</button><button class="btn-ghost" onclick="pfWhats(${d.id})">Envoyer</button><button class="btn-ghost" onclick="pfForm(${d.id})">Modifier</button><button class="btn-ghost" onclick="pfDupliquer(${d.id})">Dupliquer</button>
        <select onchange="pfStatut(${d.id},this.value)" aria-label="Où en est cette pro forma ?">${Object.entries(STATUTS).map(([k, v]) => `<option value="${k}" ${d.statut === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn-ghost" style="color:var(--red,#ff6b6b)" onclick="pfSuppr(${d.id})">Supprimer</button></div></div>
      <div class="m">${fmt(d.total_ttc)} F</div></div>`;
}

// ---------- Mes informations ----------
window.pfProfil = function(){
  css();
  const p = PF.profil || profilDefaut();
  const f = (id, label, val, ph, aide, type) => `<label for="${id}">${label}</label><input id="${id}" type="${type || 'text'}" value="${E(val)}" placeholder="${E(ph || '')}">${aide ? `<div class="ag-hint" style="margin:2px 0 4px">${aide}</div>` : ''}`;
  agSheet('pfProf', `<div class="pf"><h3>Mes informations</h3>
    <div class="help">Ce sont <b>tes</b> coordonnées : elles s'écrivent en haut de chaque pro forma. Tu ne les remplis qu'<b>une seule fois</b>. <b>Rien n'est obligatoire.</b> Si tu n'as pas encore enregistré ton activité, remplis juste ton nom, ton téléphone et ton adresse.</div>
    ${f('pfpNom', 'Nom de ton entreprise ou ton nom commercial', p.nom, 'Ex : Henzo Studio')}
    ${f('pfpDir', 'Ton nom', p.dirigeant, 'Ex : Henzo Koicy')}
    ${f('pfpAdr', 'Ton adresse', p.adresse, 'Ex : Ahougnansou, Bouaké')}
    ${f('pfpVille', 'Ville et pays', p.ville, 'Ex : Bouaké, Côte d\'Ivoire')}
    <div class="row"><div style="flex:1 1 140px">${f('pfpTel', 'Téléphone', p.tel, '+225 ...', '', 'tel')}</div><div style="flex:1 1 180px">${f('pfpMail', 'E-mail', p.email, '', '', 'email')}</div></div>
    <details><summary>Informations officielles (seulement si ton activité est enregistrée)</summary>
      <div class="ag-hint" style="margin:6px 0"><b>Tu n'as pas ces numéros ? Laisse tout vide</b> : ils n'apparaîtront pas sur le document. Tu pourras les ajouter le jour où tu auras enregistré ton activité.</div>
      ${f('pfpNcc', 'NCC (numéro de compte contribuable)', p.ncc, 'Ex : 2012345 A', 'Le numéro que les impôts donnent à une entreprise enregistrée.')}
      ${f('pfpRccm', 'RCCM (registre du commerce)', p.rccm, '', 'Seulement si ton entreprise est inscrite au registre du commerce.')}
      ${f('pfpStat', 'Statut de ton activité', p.statut, 'Ex : Entreprise individuelle, Entreprenant...', 'Comme sur tes papiers officiels.')}
      ${f('pfpReg', 'Régime d\'imposition', p.regime, '', 'Comme sur ton attestation des impôts. Dans le doute, laisse vide.')}
      <label class="ag-check" style="display:flex;gap:10px;align-items:center;margin:12px 0 4px"><input type="checkbox" id="pfpTva" ${p.tva ? 'checked' : ''} style="width:20px;height:20px;margin:0"> <span>Mon activité est soumise à la TVA</span></label>
      <div class="ag-hint" style="margin:0 0 6px">Si tu ne sais pas, <b>laisse décoché</b> : le document dira « TVA non applicable ». Demande à ton comptable ou à tes impôts avant de cocher.</div>
      ${f('pfpTaux', 'Taux de TVA (%)', p.tva_taux, '18', '', 'number')}
    </details>
    <label for="pfpPay">Comment le client te paie</label><textarea id="pfpPay" rows="3" placeholder="Ex : Wave : 07 01 70 99 64 (Henzo Koicy)&#10;Orange Money : ...">${E(p.paiement)}</textarea>
    <div class="ag-hint" style="margin:2px 0 4px">S'écrit sur le document. Un numéro Wave, Orange Money, ou un compte bancaire.</div>
    ${f('pfpPied', 'Petite phrase en bas du document (facultatif)', p.pied, 'Ex : Merci pour votre confiance.')}
    <button class="btn-primary pfb" onclick="pfProfilGo()">Enregistrer</button></div>`);
  const sh = document.getElementById('pfProf'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.pfProfilGo = async function(){
  const g = id => nd((document.getElementById(id) || {}).value);
  const old = PF.profil || profilDefaut();
  const p = { nom: g('pfpNom') || 'Henzo Studio', dirigeant: g('pfpDir'), statut: g('pfpStat'), adresse: g('pfpAdr'), ville: g('pfpVille'), tel: g('pfpTel'), email: g('pfpMail'), ncc: g('pfpNcc'), rccm: g('pfpRccm'), regime: g('pfpReg'), tva: !!(document.getElementById('pfpTva') || {}).checked, tva_taux: num(g('pfpTaux')) || old.tva_taux || 18, paiement: String((document.getElementById('pfpPay') || {}).value || '').trim(), pied: g('pfpPied') };
  try { await saveProfil(p); } catch(e){ alert('Enregistrement impossible : ' + (e.message || e)); return; }
  agCloseSheet('pfProf'); toast('Informations enregistrées'); if(document.getElementById('pfSheet')) render();
};

// ---------- Le formulaire en 4 étapes, avec une aide à chaque écran ----------
const ETAPES = ['Le client', 'Ce que tu proposes', 'Prix et paiement', 'Vérifier et envoyer'];
window.pfNouvelle = async function(){ await pfForm(null); };
window.pfDupliquer = async function(id){ const d = PF.list.find(x => x.id === id); if(d) await pfForm(null, d); };
window.pfForm = async function(id, copie){
  css();
  if(!PF.profil) await loadProfil();
  const p = PF.profil, src = id ? PF.list.find(x => x.id === id) : copie;
  if(typeof PX !== 'undefined' && !PX.loaded && typeof pxLoad === 'function'){ try { await pxLoad(); } catch(e){} }
  const an = new Date().getFullYear();
  PF.f = src ? {
    id: id || null, numero: id ? src.numero : numeroSuivant(an), annee: id ? src.annee : an, client: Object.assign({}, src.client), objet: src.objet || '', lignes: (src.lignes || []).map(l => ({ ...l })),
    remise_pct: num(src.remise_pct), tva_pct: num(src.tva_pct), acompte_pct: num(src.acompte_pct), date_emission: id ? src.date_emission : today(), validite: id ? src.validite : addDays(today(), 30), conditions: src.conditions || '', notes: src.notes || '', devis_id: src.devis_id || null, statut: id ? src.statut : 'envoyee'
  } : {
    id: null, numero: numeroSuivant(an), annee: an, client: { nom: '', adresse: '', ncc: '', contact: '', tel: '', email: '' }, objet: '', lignes: [{ nom: '', qte: 1, prix: '' }],
    remise_pct: 0, tva_pct: p.tva ? num(p.tva_taux) || 18 : 0, acompte_pct: 0, date_emission: today(), validite: addDays(today(), 30), conditions: '', notes: '', devis_id: null, statut: 'envoyee'
  };
  PF.step = 0; PF.autoCond = !PF.f.conditions;
  agSheet('pfForm', `<div class="pf"><div id="pfHead"></div><div id="pfStep"></div></div>`);
  const sh = document.getElementById('pfForm'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
  etape();
};
function etape(){
  const head = document.getElementById('pfHead'), box = document.getElementById('pfStep'); if(!head || !box) return;
  const k = PF.step;
  head.innerHTML = `<div class="step">Étape ${k + 1} sur 4 · ${E(ETAPES[k])}</div><div class="prog"><i style="width:${(k + 1) * 25}%"></i></div>`;
  box.innerHTML = [etClient, etPrestations, etConditions, etEnvoi][k]();
  if(k === 1){ lignes(); totaux(); }
  if(k === 2) condAuto();
  if(k === 3) totaux();
  const m = document.querySelector('#pfForm .modal'); if(m) m.scrollTop = 0;
}
const nav = (suivant, libelle) => `<div class="row" style="margin-top:16px">${PF.step > 0 ? '<button class="btn-ghost" style="min-height:52px;border-radius:16px" onclick="pfPrec()">‹ Retour</button>' : ''}${suivant ? `<button class="btn-primary" style="flex:1;min-height:52px;border-radius:16px;font-weight:700" onclick="pfSuiv()">${libelle || 'Continuer ›'}</button>` : ''}</div>`;
const inp = (idv, label, val, ph, type) => `<label for="${idv}">${label}</label><input id="${idv}" type="${type || 'text'}" value="${E(val)}" placeholder="${E(ph || '')}">`;
function etClient(){
  const cl = PF.f.client || {}, p = PF.profil || {};
  const clientsL = (typeof clients !== 'undefined' && Array.isArray(clients) ? clients : []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return `<div class="help"><b>Pour qui est ce document ?</b> Écris le nom de la personne ou de l'entreprise qui t'a demandé la pro forma. Si c'est une entreprise, mets son nom complet.</div>
    ${clientsL.length ? `<label for="pfCl">C'est un de mes clients ?</label><select id="pfCl" onchange="pfChoisirClient(this.value)"><option value="">Non, une autre personne ou entreprise</option>${clientsL.map(c => `<option value="${c.id}">${E(c.name)}</option>`).join('')}</select>` : ''}
    ${inp('pfcNom', 'Nom du client ou de l\'entreprise *', cl.nom, 'Ex : SARL Awa Distribution')}
    <details ${cl.adresse || cl.ncc || cl.contact ? 'open' : ''}><summary>Plus d'informations sur le client (facultatif)</summary>
      <div class="ag-hint" style="margin:6px 0">Une entreprise te demande parfois d'écrire son adresse et son <b>NCC</b> (son numéro de compte contribuable). Demande-les-lui si besoin, sinon laisse vide.</div>
      ${inp('pfcAdr', 'Adresse du client', cl.adresse, 'Ex : Abidjan, Cocody Riviera')}
      ${inp('pfcNcc', 'NCC du client', cl.ncc, '')}
      ${inp('pfcCont', 'Personne à qui écrire', cl.contact, 'Ex : Mme Awa Koné')}
      <div class="row"><div style="flex:1 1 140px">${inp('pfcTel', 'Téléphone (pour WhatsApp)', cl.tel, '', 'tel')}</div><div style="flex:1 1 180px">${inp('pfcMail', 'E-mail', cl.email, '', 'email')}</div></div></details>
    ${nav(true)}`;
}
function etPrestations(){
  const f = PF.f, p = PF.profil || {};
  const devis = (typeof PX !== 'undefined' && Array.isArray(PX.devis) ? PX.devis : []).slice(0, 25);
  return `<div class="help"><b>Qu'est-ce que tu proposes ?</b> Écris chaque prestation sur une ligne, avec son prix. Exemple : « Reportage photo, 3 heures » à 150 000. Mets des <b>prix réels</b> : c'est ce que le client verra.</div>
    ${inp('pfObjet', 'En une phrase, de quoi s\'agit-il ?', f.objet, 'Ex : Couverture photo de la conférence du 12 décembre')}
    ${devis.length && !f.id ? `<label for="pfDevis">Tu as déjà fait un devis pour ce client ?</label><select id="pfDevis" onchange="pfDepuisDevis(this.value)"><option value="">Non, je remplis moi-même</option>${devis.map(d => `<option value="${d.id}">${E(dateFr(String(d.created_at).slice(0, 10)))} · ${E(d.client_name || 'Client')} · ${fmt(d.total)} F</option>`).join('')}</select><div class="ag-hint" style="margin:2px 0 4px">Choisis-le : les prestations se remplissent toutes seules.</div>` : ''}
    <div style="margin-top:12px"><b>Les prestations</b> <span style="color:var(--muted)">(prix en FCFA${p.tva ? ', hors taxe' : ''})</span></div>
    <div id="pfLignes"></div>
    <button class="btn-ghost" style="margin-top:4px;min-height:44px" onclick="pfAjoutLigne()">+ Ajouter une ligne</button>
    <details ${f.remise_pct ? 'open' : ''}><summary>Faire une remise (facultatif)</summary><div class="ag-hint" style="margin:6px 0">Un pourcentage retiré du total. Exemple : 10 pour 10 % de moins.</div>${inp('pfRem', 'Remise (%)', f.remise_pct || '', '0', 'number')}</details>
    <div id="pfTots" class="tots"></div>
    ${nav(true)}`;
}
function etConditions(){
  const f = PF.f, p = PF.profil || {};
  const acc = num(f.acompte_pct), jours = Math.round((new Date(f.validite + 'T12:00:00') - new Date(f.date_emission + 'T12:00:00')) / 864e5);
  return `<div class="help"><b>Comment le client te paie ?</b> Beaucoup de photographes demandent un <b>acompte</b> : une partie payée à l'avance pour réserver la date. Le reste se paie après la prestation.</div>
    <label>Acompte demandé à la commande</label>
    <div class="chips" id="pfAccChips">${[[0, 'Aucun'], [30, '30 %'], [50, '50 %'], [100, '100 %']].map(([v, l]) => `<button type="button" class="${acc === v ? 'on' : ''}" onclick="pfAcc(${v})">${l}</button>`).join('')}</div>
    <div class="ag-hint" style="margin:0 0 6px">50 % est courant : la moitié à la commande, la moitié à la livraison.</div>
    <label>Jusqu'à quand cette proposition est valable ?</label>
    <div class="chips" id="pfValChips">${[15, 30, 60].map(j => `<button type="button" class="${jours === j ? 'on' : ''}" onclick="pfVal(${j})">${j} jours</button>`).join('')}</div>
    <div class="ag-hint" style="margin:0 0 6px">Après cette date, tes prix ne sont plus garantis. Valable jusqu'au : <b id="pfValTxt">${E(dateFr(f.validite))}</b></div>
    ${p.tva ? `<div class="card2">TVA appliquée : ${inp('pfTva', 'Taux (%)', f.tva_pct, '18', 'number')}<div class="ag-hint" style="margin:2px 0 0">Ton activité est soumise à la TVA (d'après « Mes informations »).</div></div>` : `<div class="card2" style="font-size:13.5px">TVA : le document dira « <b>TVA non applicable</b> » (d'après « Mes informations »). Si ton activité est soumise à la TVA, change-le dans « Mes informations ».</div>`}
    <label for="pfCond">Phrase sur le paiement (écrite sur le document)</label>
    <textarea id="pfCond" rows="2" oninput="PF.autoCond=false">${E(f.conditions)}</textarea>
    <details ${f.notes ? 'open' : ''}><summary>Ajouter une note (facultatif)</summary><div class="ag-hint" style="margin:6px 0">Par exemple le délai de livraison des photos, ou le lieu de la prestation.</div><textarea id="pfNotes" rows="2" placeholder="Ex : Livraison des photos sous 7 jours.">${E(f.notes)}</textarea></details>
    ${nav(true)}`;
}
function condAuto(){
  const f = PF.f; if(!PF.autoCond) return;
  const a = num(f.acompte_pct), t = document.getElementById('pfCond'); if(!t) return;
  f.conditions = t.value = a >= 100 ? 'Paiement de la totalité à la commande.' : a > 0 ? `${a} % à la commande, le solde à la livraison.` : 'Paiement à la livraison.';
}
window.pfAcc = function(v){ PF.f.acompte_pct = v; document.querySelectorAll('#pfAccChips button').forEach(b => b.classList.toggle('on', b.textContent.trim() === (v ? v + ' %' : 'Aucun'))); condAuto(); };
window.pfVal = function(j){ PF.f.validite = addDays(PF.f.date_emission, j); document.querySelectorAll('#pfValChips button').forEach(b => b.classList.toggle('on', b.textContent.trim() === j + ' jours')); const t = document.getElementById('pfValTxt'); if(t) t.textContent = dateFr(PF.f.validite); };
function etEnvoi(){
  const f = PF.f, c = calc(f), cl = f.client;
  return `<div class="help"><b>Vérifie bien avant d'envoyer.</b> Relis le client, les prix et le total. Tu pourras toujours modifier le document plus tard.</div>
    <div class="card2"><b>${E(f.numero)}</b> · pour <b>${E(cl.nom)}</b>${f.objet ? `<div style="color:var(--muted);margin-top:2px">${E(f.objet)}</div>` : ''}
      <div style="margin-top:8px">${c.L.map(l => `<div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0"><span>${E(l.nom)} × ${Math.max(1, num(l.qte) || 1)}</span><b>${fmt((Math.max(1, num(l.qte) || 1)) * num(l.prix))} F</b></div>`).join('')}</div></div>
    <div class="tots" id="pfTots"></div>
    <div class="card2" style="font-size:13.5px">Valable jusqu'au <b>${E(dateFr(f.validite))}</b>${c.acompte ? ` · acompte de <b>${fmt(c.acompte)} F</b> à la commande` : ''}</div>
    <button class="btn-primary pfb" onclick="pfEnregistrer('pdf')">Enregistrer et télécharger le PDF</button>
    <button class="btn-ghost pfb" onclick="pfEnregistrer('whats')">Enregistrer et envoyer par WhatsApp</button>
    <button class="btn-ghost pfb" style="min-height:44px;font-size:14px" onclick="pfEnregistrer('')">Enregistrer sans envoyer</button>
    ${nav(false)}`;
}
// ----- Aller d'une étape à l'autre : on lit l'écran, on vérifie, puis on avance -----
function lireEtape(){
  const g = id => nd((document.getElementById(id) || {}).value), f = PF.f, k = PF.step;
  if(k === 0){ f.client = { nom: g('pfcNom'), adresse: g('pfcAdr'), ncc: g('pfcNcc'), contact: g('pfcCont'), tel: g('pfcTel'), email: g('pfcMail') }; }
  if(k === 1){ f.objet = g('pfObjet'); f.remise_pct = num(g('pfRem')); }
  if(k === 2){ if(document.getElementById('pfTva')) f.tva_pct = num(g('pfTva')); f.conditions = String((document.getElementById('pfCond') || {}).value || '').trim(); f.notes = String((document.getElementById('pfNotes') || {}).value || '').trim(); }
}
window.pfSuiv = function(){
  lireEtape(); const f = PF.f, k = PF.step;
  if(k === 0 && !f.client.nom){ alert('Écris le nom du client ou de l\'entreprise pour continuer.'); return; }
  if(k === 1 && !calc(f).L.length){ alert('Ajoute au moins une prestation avec son prix pour continuer.'); return; }
  PF.step = Math.min(3, k + 1); etape();
};
window.pfPrec = function(){ lireEtape(); PF.step = Math.max(0, PF.step - 1); etape(); };
function totaux(){
  const el = document.getElementById('pfTots'); if(!el || !PF.f) return;
  const c = calc(PF.f);
  el.innerHTML = `<div><span>Total HT</span><b>${fmt(c.ht)} F</b></div>${c.remise ? `<div><span>Remise</span><b>- ${fmt(c.remise)} F</b></div>` : ''}${c.tvaPct ? `<div><span>TVA ${c.tvaPct} %</span><b>${fmt(c.tva)} F</b></div>` : ''}
    <div class="g"><span>${c.tvaPct ? 'Total TTC' : 'Total à payer'}</span><b>${fmt(c.ttc)} F</b></div>${c.acompte ? `<div><span>Acompte (${num(PF.f.acompte_pct)} %)</span><b>${fmt(c.acompte)} F</b></div><div><span>Solde</span><b>${fmt(c.solde)} F</b></div>` : ''}
    ${c.ttc ? `<div style="display:block;color:var(--muted);font-size:12.5px;margin-top:6px">Arrêtée à la somme de : ${E(enLettres(c.ttc))} francs CFA</div>` : ''}`;
}
function lignes(){
  const box = document.getElementById('pfLignes'); if(!box || !PF.f) return;
  box.innerHTML = PF.f.lignes.map((l, i) => `<div class="l"><input class="nom" placeholder="Ce que tu proposes (ex : Reportage photo, 3 heures)" value="${E(l.nom)}" oninput="pfLigne(${i},'nom',this.value)">
    <input type="number" inputmode="decimal" min="0" placeholder="Qté" value="${E(l.qte)}" oninput="pfLigne(${i},'qte',this.value)" aria-label="Quantité">
    <input type="number" inputmode="decimal" min="0" placeholder="Prix" value="${E(l.prix)}" oninput="pfLigne(${i},'prix',this.value)" aria-label="Prix pour une unité, en FCFA">
    <button class="btn-ghost" style="margin:0;padding:0;height:42px" onclick="pfSupprLigne(${i})" aria-label="Retirer cette ligne">✕</button>
    <div class="tot" id="pfLt${i}">${l.prix ? 'Total de la ligne : ' + fmt((num(l.qte) || 1) * num(l.prix)) + ' F' : ''}</div></div>`).join('');
  const r = document.getElementById('pfRem'); if(r) r.oninput = () => { PF.f.remise_pct = num(r.value); totaux(); };
}
window.pfLigne = function(i, k, v){
  const l = PF.f.lignes[i]; if(!l) return; l[k] = v;
  const t = document.getElementById('pfLt' + i); if(t) t.textContent = num(l.prix) ? 'Total de la ligne : ' + fmt((num(l.qte) || 1) * num(l.prix)) + ' F' : '';
  totaux();
};
window.pfAjoutLigne = function(){ PF.f.lignes.push({ nom: '', qte: 1, prix: '' }); lignes(); const i = document.querySelectorAll('#pfLignes .nom'); if(i.length) i[i.length - 1].focus(); };
window.pfSupprLigne = function(i){ PF.f.lignes.splice(i, 1); if(!PF.f.lignes.length) PF.f.lignes.push({ nom: '', qte: 1, prix: '' }); lignes(); totaux(); };
window.pfChoisirClient = function(id){
  const c = (typeof clients !== 'undefined' ? clients : []).find(x => String(x.id) === String(id)); if(!c) return;
  const set = (k, v) => { const e = document.getElementById(k); if(e && v) e.value = v; };
  set('pfcNom', c.name); set('pfcTel', c.phone || c.tel); set('pfcMail', c.email); set('pfcAdr', c.address || c.adresse || c.city);
  const d = document.querySelector('#pfStep details'); if(d && (c.phone || c.email || c.address)) d.open = true;
};
window.pfDepuisDevis = function(id){
  const d = (typeof PX !== 'undefined' ? PX.devis : []).find(x => String(x.id) === String(id)); if(!d || !PF.f) return;
  PF.f.lignes = (d.items || []).map(i => ({ nom: i.name, qte: i.qty || 1, prix: i.price })); if(!PF.f.lignes.length) PF.f.lignes = [{ nom: '', qte: 1, prix: '' }];
  PF.f.devis_id = d.id; const sub = num(d.subtotal), disc = num(d.discount);
  PF.f.remise_pct = sub && disc ? Math.round(disc / sub * 10000) / 100 : 0;
  const rem = document.getElementById('pfRem'); if(rem){ rem.value = PF.f.remise_pct || ''; if(PF.f.remise_pct && rem.closest('details')) rem.closest('details').open = true; }
  if(d.client_name && !PF.f.client.nom) PF.f.client.nom = d.client_name;
  lignes(); totaux();
};

// ---------- Enregistrer ----------
window.pfEnregistrer = async function(action){
  const f = PF.f; if(!f) return;
  const c = calc(f);
  const row = { numero: f.numero, annee: f.annee, client: f.client, objet: f.objet || null, lignes: c.L.map(l => ({ nom: nd(l.nom), qte: Math.max(1, num(l.qte) || 1), prix: num(l.prix) })), remise_pct: num(f.remise_pct), tva_pct: c.tvaPct, acompte_pct: num(f.acompte_pct), total_ht: c.ht, total_tva: c.tva, total_ttc: c.ttc, date_emission: f.date_emission, validite: f.validite, conditions: f.conditions || null, notes: f.notes || null, statut: f.statut || 'envoyee', devis_id: f.devis_id || null, updated_at: new Date().toISOString() };
  if(!f.id) row.emetteur = Object.assign({}, PF.profil); // copie des informations de l'émetteur au moment de l'émission
  try {
    let saved;
    if(f.id){ const { data, error } = await sb.from('proformas').update(row).eq('id', f.id).select().single(); if(error) throw error; saved = data; PF.list = PF.list.map(x => x.id === saved.id ? saved : x); }
    else {
      for(let t = 0; t < 3; t++){
        const { data, error } = await sb.from('proformas').insert(row).select().single();
        if(error && /duplicate|unique/i.test(error.message || '')){ await loadList(); row.numero = f.numero = numeroSuivant(f.annee); continue; }
        if(error) throw error; saved = data; PF.list.unshift(saved); break;
      }
      if(!saved) throw new Error('Numéro déjà pris, réessaie.');
    }
    if(document.getElementById('pfSheet')) render();
    if(action === 'pdf') pfPdf(saved.id);
    if(action === 'whats') pfWhats(saved.id);
    apres(saved);
  } catch(e){ alert('Enregistrement impossible : ' + (e.message || e)); }
};
// L'écran « C'est fait » : et maintenant, que faire ?
function apres(d){
  const head = document.getElementById('pfHead'), box = document.getElementById('pfStep'); if(!head || !box) return;
  head.innerHTML = '';
  box.innerHTML = `<div class="ok"><div class="tick">✓</div><h3 style="margin:0">C'est fait !</h3><div style="color:var(--muted)">Ta pro forma <b>${E(d.numero)}</b> est enregistrée.</div></div>
    <div class="help"><b>Et maintenant ?</b></div>
    <ol class="tl"><li>Envoie le PDF à ton client (bouton ci-dessous).</li><li class="you">Attends sa réponse. S'il dit oui, reviens ici et change l'état en « Acceptée ».</li><li>Demande l'acompte si tu en as prévu un, puis fais la prestation.</li><li>Après la prestation, établis ta <b>facture définitive</b>.</li></ol>
    <button class="btn-primary pfb" onclick="pfPdf(${d.id})">Télécharger le PDF</button>
    <button class="btn-ghost pfb" onclick="pfWhats(${d.id})">Envoyer par WhatsApp</button>
    <button class="btn-ghost pfb" style="min-height:44px;font-size:14px" onclick="agCloseSheet('pfForm')">Fermer</button>`;
}
window.pfStatut = async function(id, st){
  try { const { error } = await sb.from('proformas').update({ statut: st, updated_at: new Date().toISOString() }).eq('id', id); if(error) throw error; const d = PF.list.find(x => x.id === id); if(d) d.statut = st; render(); if(st === 'acceptee') toast('Le client a dit oui : pense à demander l\'acompte'); } catch(e){ alert('Impossible : ' + (e.message || e)); }
};
window.pfSuppr = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const ok = typeof agConfirm === 'function' ? await agConfirm(`Supprimer la pro forma ${d.numero} ?`) : window.confirm('Supprimer ?');
  if(!ok) return;
  const { error } = await sb.from('proformas').delete().eq('id', id); if(error){ alert('Impossible : ' + error.message); return; }
  PF.list = PF.list.filter(x => x.id !== id); render();
};

// ---------- Le PDF ----------
function pdfDoc(d){
  const lib = window.jspdf && window.jspdf.jsPDF; if(!lib) throw new Error('Le générateur de PDF n\'est pas chargé. Vérifie ta connexion.');
  const doc = new lib({ unit: 'mm', format: 'a4' }), H = window.hzPdf || null, C = H ? H.C : { encre: [19, 21, 15], doux: [58, 61, 50], muted: [92, 95, 84], leger: [168, 171, 157], ligne: [226, 224, 214], fond: [241, 239, 233], olive: [95, 110, 58], surOlive: [250, 249, 246] };
  const em = Object.assign(profilDefaut(), d.emetteur && Object.keys(d.emetteur).length ? d.emetteur : PF.profil || {}), cl = d.client || {};
  const W = 210, M = 14, R = W - M;
  const clean = s => String(s == null ? '' : s).replace(/[   ]/g, ' ').replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
  const tc = c => doc.setTextColor(c[0], c[1], c[2]), fc = c => doc.setFillColor(c[0], c[1], c[2]), dc = c => doc.setDrawColor(c[0], c[1], c[2]);
  const T = (s, x, y, o) => doc.text(clean(s), x, y, o);
  const c = calc({ lignes: d.lignes, remise_pct: d.remise_pct, tva_pct: d.tva_pct, acompte_pct: d.acompte_pct });
  let y = 12;
  // En-tête : logo (ou nom), titre à droite
  const lh = H ? H.logo(doc, M, y, 44) : 0;
  if(!lh){ tc(C.encre); doc.setFont('times', 'bold'); doc.setFontSize(18); T(em.nom || 'Henzo Studio', M, y + 8); }
  tc(C.encre); doc.setFont('times', 'bold'); doc.setFontSize(20); T('FACTURE PRO FORMA', R, y + 7, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); tc(C.muted);
  T('N° ' + d.numero, R, y + 14, { align: 'right' }); T('Date : ' + dateFr(d.date_emission), R, y + 19.5, { align: 'right' }); if(d.validite) T('Valable jusqu\'au : ' + dateFr(d.validite), R, y + 25, { align: 'right' });
  y = 42; dc(C.olive); doc.setLineWidth(0.6); doc.line(M, y, R, y);
  // Bandeau de mention
  y += 5; fc(C.fond); doc.roundedRect(M, y, R - M, 9, 2, 2, 'F'); tc(C.olive); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
  T('DOCUMENT PROVISOIRE : CECI N\'EST PAS UNE FACTURE DEFINITIVE', W / 2, y + 6, { align: 'center' });
  // Émetteur / Client
  y += 15; const colW = (R - M - 6) / 2;
  const bloc = (titre, lignes, x) => {
    tc(C.muted); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); T(titre.toUpperCase(), x, y);
    let yy = y + 5; tc(C.encre); doc.setFontSize(10);
    lignes.filter(Boolean).forEach((l, i) => { doc.setFont('helvetica', i === 0 ? 'bold' : 'normal'); if(i > 0){ doc.setFontSize(9); tc(C.doux); } const parts = doc.splitTextToSize(clean(l), colW); parts.forEach(p => { T(p, x, yy); yy += 4.6; }); });
    return yy;
  };
  const yE = bloc('Émetteur', [em.nom, em.dirigeant && 'Dirigeant : ' + em.dirigeant, em.statut, em.adresse, em.ville, em.tel && 'Tél : ' + em.tel, em.email, em.ncc && 'NCC : ' + em.ncc, em.rccm && 'RCCM : ' + em.rccm, em.regime && 'Régime : ' + em.regime], M);
  const yC = bloc('Client', [cl.nom, cl.contact && 'A l\'attention de : ' + cl.contact, cl.adresse, cl.tel && 'Tél : ' + cl.tel, cl.email, cl.ncc && 'NCC : ' + cl.ncc], M + colW + 6);
  y = Math.max(yE, yC) + 3;
  if(d.objet){ tc(C.encre); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); const ob = doc.splitTextToSize(clean('Objet : ' + d.objet), R - M); ob.forEach(p => { T(p, M, y); y += 5; }); y += 2; }
  // Tableau
  const X = { q: 138, pu: 168, t: R - 2 };
  const entete = () => { fc(C.olive); doc.rect(M, y, R - M, 8, 'F'); tc(C.surOlive); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); T('DESIGNATION', M + 2, y + 5.4); T('QTE', X.q, y + 5.4, { align: 'center' }); T('PRIX UNIT.', X.pu, y + 5.4, { align: 'right' }); T('TOTAL', X.t, y + 5.4, { align: 'right' }); y += 8; };
  entete();
  c.L.forEach((l, i) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    const q = Math.max(1, num(l.qte) || 1), parts = doc.splitTextToSize(clean(l.nom), 100), h = parts.length * 4.7 + 3.4;
    if(y + h > 262){ doc.addPage(); y = 18; entete(); }
    if(i % 2 === 1){ fc([248, 247, 243]); doc.rect(M, y, R - M, h, 'F'); }
    tc(C.encre); parts.forEach((p, k) => T(p, M + 2, y + 5 + k * 4.7));
    T(String(q), X.q, y + 5, { align: 'center' }); T(fmt(l.prix), X.pu, y + 5, { align: 'right' }); doc.setFont('helvetica', 'bold'); T(fmt(q * num(l.prix)), X.t, y + 5, { align: 'right' });
    dc(C.ligne); doc.setLineWidth(0.2); doc.line(M, y + h, R, y + h); y += h;
  });
  // Totaux
  const lignesT = [['Total HT', fmt(c.ht) + ' F']]; if(c.remise) lignesT.push(['Remise (' + num(d.remise_pct) + ' %)', '- ' + fmt(c.remise) + ' F']); if(c.remise && c.tvaPct) lignesT.push(['Net HT', fmt(c.net) + ' F']);
  lignesT.push(c.tvaPct ? ['TVA ' + c.tvaPct + ' %', fmt(c.tva) + ' F'] : ['TVA', 'Non applicable']);
  if(y + 14 + lignesT.length * 6 + (c.acompte ? 12 : 0) + 60 > 280){ doc.addPage(); y = 18; }
  y += 6; const tx = 118;
  doc.setFontSize(10);
  lignesT.forEach(([a, b]) => { doc.setFont('helvetica', 'normal'); tc(C.doux); T(a, tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T(b, R - 2, y, { align: 'right' }); y += 6; });
  fc(C.olive); doc.roundedRect(tx - 3, y - 1, R - tx + 3, 10, 2, 2, 'F'); tc(C.surOlive); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
  T(c.tvaPct ? 'TOTAL TTC' : 'TOTAL A PAYER', tx, y + 5.8); T(fmt(c.ttc) + ' FCFA', R - 2, y + 5.8, { align: 'right' }); y += 14;
  if(c.acompte){ doc.setFontSize(9.5); tc(C.doux); doc.setFont('helvetica', 'normal'); T('Acompte à la commande (' + num(d.acompte_pct) + ' %)', tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T(fmt(c.acompte) + ' F', R - 2, y, { align: 'right' }); y += 5.5; doc.setFont('helvetica', 'normal'); tc(C.doux); T('Solde', tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T(fmt(c.solde) + ' F', R - 2, y, { align: 'right' }); y += 6; }
  // Montant en lettres
  const lettres = enLettres(c.ttc); const L1 = 'Arrêtée la présente facture pro forma à la somme de : ' + lettres.charAt(0).toUpperCase() + lettres.slice(1) + ' francs CFA' + (c.tvaPct ? ' TTC.' : '.');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); tc(C.doux);
  const pl = doc.splitTextToSize(clean(L1), R - M); if(y + pl.length * 4.5 + 70 > 285){ doc.addPage(); y = 18; } y += 2; pl.forEach(p => { T(p, M, y); y += 4.5; }); y += 3;
  const para = (titre, texte) => { if(!String(texte || '').trim()) return; if(y + 22 > 275){ doc.addPage(); y = 18; } tc(C.muted); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); T(titre.toUpperCase(), M, y); y += 4.5; tc(C.encre); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.splitTextToSize(clean(texte), R - M).forEach(p => { if(y > 280){ doc.addPage(); y = 18; } T(p, M, y); y += 4.5; }); y += 3; };
  para('Conditions de paiement', d.conditions); para('Moyens de paiement', em.paiement); para('Notes', d.notes);
  if(d.validite) para('Validité', 'Cette offre est valable jusqu\'au ' + dateFr(d.validite) + '. Les prix et disponibilités ne sont plus garantis après cette date.');
  // Mention légale
  const mention = 'FACTURE PRO FORMA : document provisoire établi à titre indicatif. Il ne constitue pas une facture définitive, n\'est pas un titre de paiement et n\'ouvre pas droit à déduction de TVA. Une facture définitive sera établie pour la prestation réalisée ou le paiement reçu.';
  const mp = doc.splitTextToSize(clean(mention), R - M - 8); if(y + mp.length * 4.2 + 10 > 285){ doc.addPage(); y = 18; }
  fc(C.fond); doc.roundedRect(M, y, R - M, mp.length * 4.2 + 6, 2, 2, 'F'); tc(C.doux); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); mp.forEach((p, k) => T(p, M + 4, y + 5.2 + k * 4.2));
  // Pied de page + numéros
  const n = doc.getNumberOfPages();
  for(let i = 1; i <= n; i++){
    doc.setPage(i); dc(C.ligne); doc.setLineWidth(0.3); doc.line(M, 287, R, 287);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); tc(C.muted);
    T([em.nom, em.ncc && 'NCC ' + em.ncc, em.rccm && 'RCCM ' + em.rccm, em.pied].filter(Boolean).join('  ·  '), M, 291);
    T('Pro forma ' + d.numero + '  ·  Page ' + i + '/' + n, R, 291, { align: 'right' });
  }
  return doc;
}
window.pfPdf = function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  try { pdfDoc(d).save('Pro-forma-' + d.numero + '.pdf'); } catch(e){ alert('PDF impossible : ' + (e.message || e)); }
};
// Envoyer : sur téléphone, le PDF part directement dans WhatsApp (ou une autre appli) ; sur ordinateur, on télécharge le PDF
// et on ouvre WhatsApp avec le message déjà écrit (il ne reste qu'à joindre le PDF).
window.pfWhats = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const em = Object.assign(profilDefaut(), d.emetteur && Object.keys(d.emetteur).length ? d.emetteur : PF.profil || {}), cl = d.client || {};
  const texte = `Bonjour${cl.contact ? ' ' + cl.contact : ''},\nVoici la facture pro forma ${d.numero}${d.objet ? ' pour « ' + d.objet + ' »' : ''} : ${fmt(d.total_ttc)} FCFA${num(d.acompte_pct) ? ', avec un acompte de ' + fmt(Math.round(num(d.total_ttc) * num(d.acompte_pct) / 100)) + ' FCFA à la commande' : ''}.\n${d.validite ? 'Elle est valable jusqu\'au ' + dateFr(d.validite) + '.\n' : ''}Dès votre accord, je vous confirme la date.\nMerci !\n${em.nom || ''}`;
  try {
    const doc = pdfDoc(d), blob = doc.output('blob'), name = 'Pro-forma-' + d.numero + '.pdf', file = new File([blob], name, { type: 'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files: [file] })){ await navigator.share({ files: [file], title: 'Facture pro forma ' + d.numero, text: texte }); return; }
    doc.save(name);
    const tel = String(cl.tel || '').replace(/\D/g, ''), n = tel.length === 10 ? '225' + tel : tel;
    window.open('https://wa.me/' + n + '?text=' + encodeURIComponent(texte), '_blank');
    toast('PDF téléchargé : joins-le à ton message WhatsApp');
  } catch(e){ if(e && e.name === 'AbortError') return; alert('Envoi impossible : ' + (e.message || e)); }
};
window.pfPartager = window.pfWhats;

window.PF = PF; window.pfEnLettres = enLettres; window.pfPdfDoc = pdfDoc;
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'proforma', s: 'Argent', t: 'Facture pro forma', q: 'Crée une facture pro forma en PDF pour une entreprise : informations légales, prestations, remise, TVA si elle s\'applique, acompte, montant en lettres, numérotation automatique.', ou: 'Menu > Argent > Factures pro forma', m: 'facture pro forma proforma devis entreprise NCC RCCM', go: ['pfOuvrir', []] });
})();
