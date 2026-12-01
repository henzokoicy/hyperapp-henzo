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
  .pf .card2{padding:12px;border:1px solid var(--border,#2a2d28);border-radius:14px;background:var(--card2,#161814);margin:8px 0}
  .pf .it{display:flex;gap:12px;align-items:center;padding:12px;border:1px solid var(--border,#2a2d28);border-radius:14px;background:var(--card2,#161814);margin:8px 0}
  .pf .it .d{flex:1;min-width:0}.pf .it b{display:block}.pf .it small{display:block;color:var(--muted,#8a8f86)}
  .pf .it .m{text-align:right;font-weight:700;white-space:nowrap}
  .pf .st{display:inline-block;font-size:11px;font-weight:700;padding:2px 9px;border-radius:99px;border:1px solid var(--border,#2a2d28);margin-top:4px;color:var(--muted,#8a8f86)}
  .pf .st.acceptee,.pf .st.facturee{color:#34c759;border-color:#34c759}.pf .st.refusee{color:#ff6b6b;border-color:#ff6b6b}
  .pf .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.pf .acts button{margin:0;padding:8px 12px;font-size:12.5px;width:auto}
  .pf .l{display:grid;grid-template-columns:1fr 70px 110px 34px;gap:6px;align-items:start;margin:8px 0}
  .pf .l .nom{grid-column:1 / -1}
  .pf .l input{margin:0;width:100%;min-width:0}
  .pf .l .tot{grid-column:1 / 4;text-align:right;color:var(--muted,#8a8f86);font-size:12.5px;margin-top:-2px}
  .pf .tots{margin-top:12px;padding:12px;border-radius:14px;border:1px solid var(--border,#2a2d28)}
  .pf .tots div{display:flex;justify-content:space-between;padding:3px 0}.pf .tots .g{font-size:1.15rem;font-weight:800;border-top:1px solid var(--border,#2a2d28);margin-top:6px;padding-top:8px}
  .pf details{margin:10px 0;padding:10px 12px;border:1px solid var(--border,#2a2d28);border-radius:12px;font-size:13.5px;line-height:1.5}
  .pf details summary{cursor:pointer;font-weight:700}.pf details li{margin:4px 0}
  .pf .warn{color:#e0a43a}`;
  document.head.appendChild(s);
}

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
  const p = PF.profil || profilDefaut(), manque = !p.ncc || !p.adresse;
  box.innerHTML = `<h3>Factures pro forma</h3>
    <div class="ag-hint" style="margin-top:0">Un document provisoire pour un client (entreprise, banque...) : il présente ce que tu proposes et son prix. Il ne remplace pas la facture définitive.</div>
    ${manque ? `<div class="card2 warn">⚠ Complète « Mes informations » (adresse, NCC...) : une entreprise te les demandera sur le document.</div>` : ''}
    <div class="row"><button class="btn-primary" onclick="pfNouvelle()">+ Nouvelle pro forma</button><button class="btn-ghost" onclick="pfProfil()">Mes informations (NCC, RCCM...)</button></div>
    <details><summary>À savoir avant d'en envoyer une</summary><ul>
      <li><b>Ce n'est pas une facture :</b> pas de TVA due, rien à déclarer à l'État à ce stade. La facture définitive viendra après la prestation ou le paiement.</li>
      <li><b>Le risque principal :</b> qu'on la prenne pour une vraie facture. Le document le dit clairement en haut et en bas.</li>
      <li><b>Ne la fais que pour une vraie prestation</b>, avec de vrais prix. Une entreprise peut s'en servir pour justifier une dépense : n'en établis pas « pour faire plaisir ».</li>
      <li><b>« Normalisée » :</b> le terme désigne en général la facture définitive aux normes de l'administration fiscale. Pour savoir ce que ton client exige exactement et ce qui s'applique à ton statut, demande à ton client puis vérifie auprès de ton centre des impôts ou de ton comptable. Cette appli ne remplace pas leur avis.</li>
    </ul></details>
    <div id="pfList">${PF.list.length ? PF.list.map(item).join('') : '<div class="ag-empty">Aucune pro forma pour l\'instant.</div>'}</div>`;
}
function item(d){
  const cl = d.client || {};
  return `<div class="it"><div class="d"><b>${E(d.numero)} · ${E(cl.nom || 'Client')}</b><small>${E(dateFr(d.date_emission))}${d.objet ? ' · ' + E(d.objet) : ''}</small>
      <span class="st ${E(d.statut)}">${E(STATUTS[d.statut] || d.statut)}</span>
      <div class="acts"><button class="btn-primary" onclick="pfPdf(${d.id})">PDF</button><button class="btn-ghost" onclick="pfPartager(${d.id})">Partager</button><button class="btn-ghost" onclick="pfForm(${d.id})">Modifier</button><button class="btn-ghost" onclick="pfDupliquer(${d.id})">Dupliquer</button>
        <select onchange="pfStatut(${d.id},this.value)" aria-label="Statut">${Object.entries(STATUTS).map(([k, v]) => `<option value="${k}" ${d.statut === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn-ghost" style="color:var(--red,#ff6b6b)" onclick="pfSuppr(${d.id})">Supprimer</button></div></div>
      <div class="m">${fmt(d.total_ttc)} F</div></div>`;
}

// ---------- Mes informations ----------
window.pfProfil = function(){
  css();
  const p = PF.profil || profilDefaut();
  const f = (id, label, val, ph, type) => `<label for="${id}">${label}</label><input id="${id}" type="${type || 'text'}" value="${E(val)}" placeholder="${E(ph || '')}">`;
  agSheet('pfProf', `<div class="pf"><h3>Mes informations</h3>
    <div class="ag-hint" style="margin-top:0">Elles apparaissent en haut de chaque pro forma. Recopie-les exactement comme sur tes documents officiels (attestation, registre du commerce, impôts). Elles sont gardées dans ton compte.</div>
    ${f('pfpNom', 'Nom de l\'entreprise ou nom commercial', p.nom, 'Ex : Henzo Studio')}
    ${f('pfpDir', 'Nom du dirigeant', p.dirigeant, 'Ex : Henzo Koicy')}
    ${f('pfpStat', 'Forme ou statut (facultatif)', p.statut, 'Ex : Entreprise individuelle, Entreprenant, SARL...')}
    ${f('pfpAdr', 'Adresse', p.adresse, 'Ex : Ahougnansou, en face du Restaurant Le Rosier')}
    ${f('pfpVille', 'Ville / pays', p.ville, 'Ex : Bouaké, Côte d\'Ivoire')}
    <div class="row"><div style="flex:1 1 140px">${f('pfpTel', 'Téléphone', p.tel, '+225 ...', 'tel')}</div><div style="flex:1 1 180px">${f('pfpMail', 'E-mail', p.email, '', 'email')}</div></div>
    <div class="row"><div style="flex:1 1 160px">${f('pfpNcc', 'N° de compte contribuable (NCC)', p.ncc, 'Ex : 2012345 A')}</div><div style="flex:1 1 160px">${f('pfpRccm', 'N° du registre du commerce (RCCM)', p.rccm, 'Si tu en as un')}</div></div>
    ${f('pfpReg', 'Régime d\'imposition (comme sur ton attestation)', p.regime, 'Ex : régime de l\'entreprenant, réel simplifié...')}
    <label class="ag-check" style="display:flex;gap:10px;align-items:center;margin:12px 0 4px"><input type="checkbox" id="pfpTva" ${p.tva ? 'checked' : ''} style="width:20px;height:20px;margin:0"> <span>Mon activité est soumise à la TVA</span></label>
    <div class="ag-hint" style="margin:0 0 6px">Si tu n'es pas sûr, laisse décoché et demande à ton comptable ou à tes impôts : le document indiquera « TVA non applicable ».</div>
    ${f('pfpTaux', 'Taux de TVA (%)', p.tva_taux, '18', 'number')}
    <label for="pfpPay">Comment payer (affiché sur le document)</label><textarea id="pfpPay" rows="3" placeholder="Ex : Wave / Orange Money : 07 xx xx xx xx (Henzo Koicy)&#10;Virement : banque, RIB...">${E(p.paiement)}</textarea>
    <label for="pfpPied">Mention de pied de page (facultatif)</label><input id="pfpPied" value="${E(p.pied)}" placeholder="Ex : Merci pour votre confiance.">
    <button class="btn-primary" style="width:100%;margin-top:14px" onclick="pfProfilGo()">Enregistrer</button></div>`);
  const sh = document.getElementById('pfProf'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.pfProfilGo = async function(){
  const g = id => nd((document.getElementById(id) || {}).value);
  const p = { nom: g('pfpNom') || 'Henzo Studio', dirigeant: g('pfpDir'), statut: g('pfpStat'), adresse: g('pfpAdr'), ville: g('pfpVille'), tel: g('pfpTel'), email: g('pfpMail'), ncc: g('pfpNcc'), rccm: g('pfpRccm'), regime: g('pfpReg'), tva: !!document.getElementById('pfpTva').checked, tva_taux: num(g('pfpTaux')) || 18, paiement: String((document.getElementById('pfpPay') || {}).value || '').trim(), pied: g('pfpPied') };
  try { await saveProfil(p); } catch(e){ alert('Enregistrement impossible : ' + (e.message || e)); return; }
  agCloseSheet('pfProf'); toast('Informations enregistrées'); if(document.getElementById('pfSheet')) render();
};

// ---------- Le formulaire ----------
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
  const f = PF.f, cl = f.client || {};
  const devis = (typeof PX !== 'undefined' && Array.isArray(PX.devis) ? PX.devis : []).slice(0, 25);
  const clientsL = (typeof clients !== 'undefined' && Array.isArray(clients) ? clients : []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const inp = (idv, label, val, ph, type) => `<label for="${idv}">${label}</label><input id="${idv}" type="${type || 'text'}" value="${E(val)}" placeholder="${E(ph || '')}">`;
  agSheet('pfForm', `<div class="pf"><h3>${id ? 'Modifier ' + E(f.numero) : 'Nouvelle pro forma'} <small style="color:var(--muted)">${id ? '' : E(f.numero)}</small></h3>
    ${devis.length && !id ? `<label for="pfDevis">Partir d'un devis (facultatif)</label><select id="pfDevis" onchange="pfDepuisDevis(this.value)"><option value="">Non, je remplis moi-même</option>${devis.map(d => `<option value="${d.id}">${E(dateFr(String(d.created_at).slice(0, 10)))} · ${E(d.client_name || 'Client')} · ${fmt(d.total)} F</option>`).join('')}</select>` : ''}
    <div class="ag-hint" style="margin:12px 0 0"><b>Le client</b></div>
    ${clientsL.length ? `<label for="pfCl">Choisir dans mes clients (facultatif)</label><select id="pfCl" onchange="pfChoisirClient(this.value)"><option value="">Autre / une entreprise</option>${clientsL.map(c => `<option value="${c.id}">${E(c.name)}</option>`).join('')}</select>` : ''}
    ${inp('pfcNom', 'Nom de l\'entreprise ou du client *', cl.nom, 'Ex : SARL Awa Distribution')}
    ${inp('pfcAdr', 'Adresse', cl.adresse, 'Ex : Abidjan, Cocody Riviera')}
    <div class="row"><div style="flex:1 1 160px">${inp('pfcNcc', 'NCC du client (si demandé)', cl.ncc, '')}</div><div style="flex:1 1 160px">${inp('pfcCont', 'Personne à contacter', cl.contact, '')}</div></div>
    <div class="row"><div style="flex:1 1 140px">${inp('pfcTel', 'Téléphone', cl.tel, '', 'tel')}</div><div style="flex:1 1 180px">${inp('pfcMail', 'E-mail', cl.email, '', 'email')}</div></div>
    ${inp('pfObjet', 'Objet', f.objet, 'Ex : Couverture photo et vidéo de la conférence du 12 décembre')}
    <div class="row"><div style="flex:1 1 140px">${inp('pfDate', 'Date', f.date_emission, '', 'date')}</div><div style="flex:1 1 140px">${inp('pfVal', 'Valable jusqu\'au', f.validite, '', 'date')}</div></div>
    <div class="ag-hint" style="margin:14px 0 0"><b>Les prestations</b> (prix en FCFA${p.tva ? ', hors taxe' : ''})</div>
    <div id="pfLignes"></div>
    <button class="btn-ghost" style="margin-top:4px" onclick="pfAjoutLigne()">+ Ajouter une ligne</button>
    <div class="row" style="margin-top:12px"><div style="flex:1 1 100px">${inp('pfRem', 'Remise (%)', f.remise_pct || '', '0', 'number')}</div>
      ${p.tva ? `<div style="flex:1 1 100px">${inp('pfTva', 'TVA (%)', f.tva_pct, '18', 'number')}</div>` : ''}
      <div style="flex:1 1 100px">${inp('pfAcc', 'Acompte (%)', f.acompte_pct || '', 'Ex : 50', 'number')}</div></div>
    ${p.tva ? '' : '<div class="ag-hint" style="margin:6px 0 0">Le document indiquera « TVA non applicable ». Change-le dans « Mes informations » si ton activité y est soumise.</div>'}
    <div id="pfTots" class="tots"></div>
    <label for="pfCond">Conditions de paiement</label><textarea id="pfCond" rows="2" placeholder="Ex : 50 % à la commande, solde à la livraison des photos.">${E(f.conditions)}</textarea>
    <label for="pfNotes">Notes (délai, lieu, détails)</label><textarea id="pfNotes" rows="2" placeholder="Ex : Livraison sous 7 jours après la prestation.">${E(f.notes)}</textarea>
    <div class="row" style="margin-top:14px"><button class="btn-primary" style="flex:1 1 200px" onclick="pfEnregistrer(true)">Enregistrer et télécharger le PDF</button><button class="btn-ghost" onclick="pfEnregistrer(false)">Enregistrer</button></div></div>`);
  const sh = document.getElementById('pfForm'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
  const bind = (idv, fn) => { const e = document.getElementById(idv); if(e) e.addEventListener('input', fn); };
  ['pfRem', 'pfTva', 'pfAcc'].forEach(k => bind(k, lire));
  lignes(); lire();
};
function lire(){
  const g = id => { const e = document.getElementById(id); return e ? e.value : ''; }, f = PF.f; if(!f) return;
  f.remise_pct = num(g('pfRem')); f.acompte_pct = num(g('pfAcc')); if(document.getElementById('pfTva')) f.tva_pct = num(g('pfTva'));
  totaux();
}
function totaux(){
  const el = document.getElementById('pfTots'); if(!el || !PF.f) return;
  const c = calc(PF.f);
  el.innerHTML = `<div><span>Total HT</span><b>${fmt(c.ht)} F</b></div>${c.remise ? `<div><span>Remise</span><b>- ${fmt(c.remise)} F</b></div>` : ''}${c.tvaPct ? `<div><span>TVA ${c.tvaPct} %</span><b>${fmt(c.tva)} F</b></div>` : ''}
    <div class="g"><span>${c.tvaPct ? 'Total TTC' : 'Total à payer'}</span><b>${fmt(c.ttc)} F</b></div>${c.acompte ? `<div><span>Acompte (${num(PF.f.acompte_pct)} %)</span><b>${fmt(c.acompte)} F</b></div><div><span>Solde</span><b>${fmt(c.solde)} F</b></div>` : ''}
    ${c.ttc ? `<div style="display:block;color:var(--muted);font-size:12.5px;margin-top:6px">Arrêtée à la somme de : ${E(enLettres(c.ttc))} francs CFA</div>` : ''}`;
}
function lignes(){
  const box = document.getElementById('pfLignes'); if(!box || !PF.f) return;
  box.innerHTML = PF.f.lignes.map((l, i) => `<div class="l"><input class="nom" placeholder="Désignation (ex : Reportage photo, 3 heures)" value="${E(l.nom)}" oninput="pfLigne(${i},'nom',this.value)">
    <input type="number" inputmode="decimal" min="0" placeholder="Qté" value="${E(l.qte)}" oninput="pfLigne(${i},'qte',this.value)" aria-label="Quantité">
    <input type="number" inputmode="decimal" min="0" placeholder="Prix unitaire" value="${E(l.prix)}" oninput="pfLigne(${i},'prix',this.value)" aria-label="Prix unitaire">
    <button class="btn-ghost" style="margin:0;padding:0;height:42px" onclick="pfSupprLigne(${i})" aria-label="Retirer cette ligne">✕</button>
    <div class="tot" id="pfLt${i}">${l.prix ? 'Total : ' + fmt((num(l.qte) || 1) * num(l.prix)) + ' F' : ''}</div></div>`).join('');
}
window.pfLigne = function(i, k, v){
  const l = PF.f.lignes[i]; if(!l) return; l[k] = v;
  const t = document.getElementById('pfLt' + i); if(t) t.textContent = num(l.prix) ? 'Total : ' + fmt((num(l.qte) || 1) * num(l.prix)) + ' F' : '';
  totaux();
};
window.pfAjoutLigne = function(){ PF.f.lignes.push({ nom: '', qte: 1, prix: '' }); lignes(); };
window.pfSupprLigne = function(i){ PF.f.lignes.splice(i, 1); if(!PF.f.lignes.length) PF.f.lignes.push({ nom: '', qte: 1, prix: '' }); lignes(); totaux(); };
window.pfChoisirClient = function(id){
  const c = (typeof clients !== 'undefined' ? clients : []).find(x => String(x.id) === String(id)); if(!c) return;
  const set = (k, v) => { const e = document.getElementById(k); if(e && v) e.value = v; };
  set('pfcNom', c.name); set('pfcTel', c.phone || c.tel); set('pfcMail', c.email); set('pfcAdr', c.address || c.adresse || c.city);
};
window.pfDepuisDevis = function(id){
  const d = (typeof PX !== 'undefined' ? PX.devis : []).find(x => String(x.id) === String(id)); if(!d || !PF.f) return;
  PF.f.lignes = (d.items || []).map(i => ({ nom: i.name, qte: i.qty || 1, prix: i.price })); if(!PF.f.lignes.length) PF.f.lignes = [{ nom: '', qte: 1, prix: '' }];
  PF.f.devis_id = d.id; const sub = num(d.subtotal), disc = num(d.discount);
  const rem = document.getElementById('pfRem'); if(rem && sub) rem.value = disc ? Math.round(disc / sub * 10000) / 100 : '';
  const n = document.getElementById('pfcNom'); if(n && !n.value) n.value = d.client_name || '';
  if(d.client_id && document.getElementById('pfCl')){ document.getElementById('pfCl').value = d.client_id; pfChoisirClient(d.client_id); }
  lignes(); lire();
};

// ---------- Enregistrer ----------
window.pfEnregistrer = async function(avecPdf){
  const f = PF.f; if(!f) return;
  const g = id => nd((document.getElementById(id) || {}).value);
  f.client = { nom: g('pfcNom'), adresse: g('pfcAdr'), ncc: g('pfcNcc'), contact: g('pfcCont'), tel: g('pfcTel'), email: g('pfcMail') };
  f.objet = g('pfObjet'); f.date_emission = g('pfDate') || today(); f.validite = g('pfVal') || null; f.conditions = String((document.getElementById('pfCond') || {}).value || '').trim(); f.notes = String((document.getElementById('pfNotes') || {}).value || '').trim();
  lire();
  if(!f.client.nom){ alert('Indique le nom de l\'entreprise ou du client.'); return; }
  const c = calc(f);
  if(!c.L.length){ alert('Ajoute au moins une prestation avec son prix.'); return; }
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
    agCloseSheet('pfForm'); if(document.getElementById('pfSheet')) render(); toast('Pro forma enregistrée : ' + saved.numero);
    if(avecPdf) pfPdf(saved.id);
  } catch(e){ alert('Enregistrement impossible : ' + (e.message || e)); }
};
window.pfStatut = async function(id, st){
  try { const { error } = await sb.from('proformas').update({ statut: st, updated_at: new Date().toISOString() }).eq('id', id); if(error) throw error; const d = PF.list.find(x => x.id === id); if(d) d.statut = st; render(); } catch(e){ alert('Impossible : ' + (e.message || e)); }
};
window.pfSuppr = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const ok = typeof agConfirm === 'function' ? await agConfirm(`Supprimer la pro forma ${d.numero} ? Le numéro ne sera pas réutilisé automatiquement si une plus récente existe.`) : window.confirm('Supprimer ?');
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
window.pfPartager = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  try {
    const doc = pdfDoc(d), blob = doc.output('blob'), name = 'Pro-forma-' + d.numero + '.pdf';
    const file = new File([blob], name, { type: 'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files: [file] })){ await navigator.share({ files: [file], title: 'Facture pro forma ' + d.numero, text: 'Facture pro forma ' + d.numero + ' - ' + fmt(d.total_ttc) + ' FCFA' }); return; }
    doc.save(name); toast('PDF téléchargé : joins-le à ton message');
  } catch(e){ if(e && e.name === 'AbortError') return; alert('Partage impossible : ' + (e.message || e)); }
};

window.PF = PF; window.pfEnLettres = enLettres; window.pfPdfDoc = pdfDoc;
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'proforma', s: 'Argent', t: 'Facture pro forma', q: 'Crée une facture pro forma en PDF pour une entreprise : informations légales, prestations, remise, TVA si elle s\'applique, acompte, montant en lettres, numérotation automatique.', ou: 'Menu > Argent > Factures pro forma', m: 'facture pro forma proforma devis entreprise NCC RCCM', go: ['pfOuvrir', []] });
})();
