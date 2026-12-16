// ============================================================
// FACTURES.JS - La partie « Factures » : tous tes documents au même endroit
//
// - 6 types : pro forma, facture d'acompte, facture finale, facture simple, reçu de paiement, avoir.
// - « Où en es-tu avec ton client ? » : on choisit le bon document sans connaître son nom.
// - La chaîne en un clic : pro forma acceptée > facture d'acompte > facture finale (l'acompte payé est déduit) > reçu.
// - « J'ai reçu le paiement » : la facture se met à jour et le reçu se crée tout seul.
// - Un guide à chaque étape. PDF aux couleurs de la charte, montant en lettres, numérotation automatique par type.
// - Historique, « à encaisser », envoi par WhatsApp. Tout est gardé dans ton compte (table proformas).
// Ces documents aident à s'organiser et à informer le client ; ils ne remplacent pas l'outil officiel des impôts
// (facture « normalisée »), qui demande une activité enregistrée.
// ============================================================
(function(){
if(typeof sb === 'undefined' || typeof agSheet !== 'function') return;

const E = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const toast = m => { try { if(typeof agToast === 'function') agToast(m); } catch(e){} };
const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} };
const nd = s => String(s || '').replace(/[–—]/g, '-').trim();
const num = v => { const n = Number(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const fmt = n => new Intl.NumberFormat('fr-FR').format(Math.round(num(n))).replace(/[   ]/g, ' ').replace(/\u2212/g, '-');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dateFr = iso => { try { return iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; } catch(e){ return ''; } };
const PF = { list: [], loaded: false, profil: null, f: null, filtre: 'tous' };
// ---------- Les types de documents ----------
const TYPES = {
  proforma: { nom: 'Pro forma', court: 'Le prix écrit AVANT que le client valide', pre: 'PF', ic: 'note', titre: 'DEVIS - PRO FORMA',
    quand: 'Le client te demande ton prix par écrit, ou une entreprise doit faire valider un budget. Il n\'a pas encore dit oui, ni payé.',
    exemple: 'Une entreprise veut te confier la couverture photo de sa conférence : tu lui envoies d\'abord une pro forma.',
    apres: ['Envoie le PDF au client.', 'Attends sa réponse.', 'S\'il dit oui : fais la facture d\'acompte (ou la facture finale si tu ne demandes pas d\'avance).'] },
  acompte: { nom: 'Facture d\'acompte', court: 'Pour demander l\'avance, quand le client a dit oui', pre: 'FAC', ic: 'cash', titre: 'FACTURE D\'ACOMPTE',
    quand: 'Le client a dit oui et tu demandes une avance pour réserver ta date (30 %, 50 %...).',
    exemple: 'Pro forma de 180 000 F, acompte de 50 % : la facture d\'acompte est de 90 000 F.',
    apres: ['Envoie la facture d\'acompte.', 'Quand le client paie : touche « J\'ai reçu le paiement » (le reçu se fait tout seul).', 'Fais ensuite la prestation.'] },
  finale: { nom: 'Facture finale', court: 'Après la prestation : le reste à payer', pre: 'FAC', ic: 'check', titre: 'FACTURE', sous: 'Facture finale',
    quand: 'La prestation est faite ou livrée. Tu demandes le reste à payer, en déduisant l\'acompte déjà reçu.',
    exemple: 'Total 180 000 F, acompte déjà payé 90 000 F : la facture finale demande le reste, 90 000 F.',
    apres: ['Envoie la facture finale.', 'Quand le client paie le reste : touche « J\'ai reçu le paiement ».', 'Le dossier est terminé.'] },
  simple: { nom: 'Facture simple', court: 'Une seule facture, payée en une fois', pre: 'FAC', ic: 'file', titre: 'FACTURE',
    quand: 'Le client paie tout en une seule fois, sans avance (souvent un particulier, ou une petite prestation).',
    exemple: 'Séance photo à 25 000 F, payée à la fin de la séance.',
    apres: ['Envoie la facture.', 'Quand le client paie : touche « J\'ai reçu le paiement ».'] },
  recu: { nom: 'Reçu de paiement', court: 'La preuve que le client a payé', pre: 'RC', ic: 'receipt', titre: 'REÇU DE PAIEMENT',
    quand: 'Dès que le client paie (en entier ou en partie), pour qu\'il ait une preuve de son paiement.',
    exemple: 'Le client te paie 90 000 F par Wave : tu lui donnes un reçu de 90 000 F.',
    apres: ['Envoie le reçu au client.', 'Garde-le : il prouve que tu as bien reçu l\'argent.'] },
  avoir: { nom: 'Avoir', court: 'Corrige ou rembourse tout ou une partie d\'une facture', pre: 'AV', ic: 'undo', titre: 'AVOIR',
    quand: 'Tu as fait une erreur sur une facture, tu rembourses le client, ou tu annules une partie de la prestation.',
    exemple: 'Facture de 50 000 F dont 10 000 F à rembourser : tu fais un avoir de 10 000 F.',
    apres: ['Envoie l\'avoir au client.', 'Il réduit ce que le client te doit (ou ce que tu lui rends).'] }
};
const FAM = t => t === 'proforma' ? 'proforma' : t === 'recu' ? 'recu' : t === 'avoir' ? 'avoir' : 'facture';
const ST = { proforma: { envoyee: 'Envoyée', acceptee: 'Acceptée', refusee: 'Refusée', facturee: 'Facturée' }, facture: { emise: 'À payer', partielle: 'Payée en partie', payee: 'Payée', annulee: 'Annulée' }, recu: { emis: 'Émis' }, avoir: { emis: 'Émis' } };
const stLabel = d => (ST[FAM(d.type || 'proforma')] || {})[d.statut] || d.statut;
const stDefaut = t => FAM(t) === 'proforma' ? 'envoyee' : FAM(t) === 'facture' ? 'emise' : 'emis';
const typeDe = d => TYPES[d.type || 'proforma'] || TYPES.proforma;
const racine = d => { let x = d, n = 0; while(x && x.type !== 'proforma' && x.parent_id && n++ < 6) x = PF.list.find(y => y.id === x.parent_id) || null; return x && x.type === 'proforma' ? x : null; };
const enfants = d => PF.list.filter(x => x.parent_id === d.id);
const avoirsDe = id => PF.list.filter(x => x.type === 'avoir' && x.parent_id === id).reduce((t, x) => t + num(x.total_ttc), 0);
const reste = d => FAM(d.type) === 'facture' ? Math.max(0, num(d.total_ttc) - num(d.deja_paye) - num(d.montant_paye) - avoirsDe(d.id)) : 0;
const acomptesPayes = rootId => PF.list.filter(x => x.type === 'acompte' && x.parent_id === rootId).reduce((t, x) => t + num(x.montant_paye), 0);
const numDe = id => (PF.list.find(x => x.id === id) || {}).numero || '';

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
  const L = (f.lignes || []).filter(l => nd(l.nom) && (num(l.prix) > 0 || (l.pub && num(l.prix) !== 0)));   // la ligne « publication » peut être une remise (prix négatif)
  const ht = L.reduce((t, l) => t + Math.max(0, num(l.qte) || 1) * num(l.prix), 0);
  const remise = Math.min(ht, Math.round(ht * num(f.remise_pct) / 100));
  const net = ht - remise, tvaPct = Math.max(0, num(f.tva_pct)), tva = Math.round(net * tvaPct / 100), ttc = net + tva;
  const acompte = Math.round(ttc * Math.min(100, Math.max(0, num(f.acompte_pct))) / 100), deja = Math.max(0, num(f.deja_paye));
  return { L, ht, remise, net, tvaPct, tva, ttc, acompte, solde: ttc - acompte, deja, aPayer: Math.max(0, ttc - deja) };
}
// Numéro suivant pour un type (PF, FAC, RC, AV) : sans trou, remis à 001 chaque année
function numeroSuivant(prefixe, annee){
  const re = new RegExp('^' + prefixe + '-' + annee + '-(\\d+)$');
  const max = PF.list.reduce((m, p) => { const x = re.exec(p.numero || ''); return x ? Math.max(m, Number(x[1])) : m; }, 0);
  return prefixe + '-' + annee + '-' + String(max + 1).padStart(3, '0');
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
  @keyframes pfPop{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}
  .pf .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.pf .stats div{padding:10px;border:1px solid var(--border,#2a2d28);border-radius:14px;background:var(--card2,#161814);text-align:center}.pf .stats small{display:block;color:var(--muted,#8a8f86);font-size:11.5px}.pf .stats b{font-size:1.05rem}
  .pf .tcard{display:flex;gap:14px;align-items:center;width:100%;text-align:left;padding:14px;margin:8px 0;border:1px solid var(--border,#2a2d28);border-radius:16px;background:var(--card2,#161814);color:var(--text,#fff);cursor:pointer;font-family:inherit}
  .pf .tcard .ic{flex:none;width:44px;height:44px;border-radius:14px;background:color-mix(in srgb,var(--accent,#8a9a5b) 18%,transparent);display:grid;place-items:center;font-size:22px}
  .pf .tcard b{display:block;font-size:15px}.pf .tcard small{display:block;color:var(--muted,#8a8f86);margin-top:2px;line-height:1.4;font-size:12.5px}
  .pf .tcard:active{transform:scale(.99)}
`;
  document.head.appendChild(s);
}

// ---------- Le guide des documents ----------
function guideHtml(ouvert){
  return `<details ${ouvert ? 'open' : ''}><summary>Comprendre les documents en 1 minute</summary>
    <p>Un client, en général, passe par ces étapes. À chaque étape, il y a <b>un document</b> :</p>
    <ol class="tl"><li><b>Il demande ton prix</b> : tu fais une <b>pro forma</b>.</li><li><b>Il dit oui</b> : tu demandes une avance avec une <b>facture d'acompte</b>.</li><li><b>Tu fais la prestation</b>, puis tu demandes le reste avec la <b>facture finale</b>.</li><li><b>Il te paie</b> : tu lui donnes un <b>reçu</b>.</li><li><b>Une erreur ou un remboursement</b> : tu fais un <b>avoir</b>.</li></ol>
    <p>Un client qui paie tout d'un coup, sans avance ? Une seule <b>facture simple</b> suffit.</p>
    <details style="margin:8px 0"><summary>Je n'ai pas de NCC, pas de RCCM, mon activité n'est pas enregistrée</summary>
      <p><b>Tu peux quand même créer ces documents.</b> Les numéros que tu ne remplis pas n'apparaissent simplement pas.</p>
      <p><b>À savoir :</b> certaines entreprises (surtout les grandes, les banques, les administrations) ne paient que des fournisseurs enregistrés, avec une facture officielle « normalisée ». <b>Demande à ton client ce dont il a besoin.</b> Ces documents t'aident à t'organiser et à informer ton client : ils ne remplacent pas l'outil officiel des impôts. Si plusieurs clients te le demandent, pense à enregistrer ton activité : un comptable, le CEPICI ou ton centre des impôts t'expliqueront les démarches.</p></details></details>`;
}
function suiteDe(d){
  const t = d.type || 'proforma', r = reste(d), ch = enfants(d);
  if(t === 'proforma'){
    if(d.statut === 'envoyee') return { txt: 'En attente de la réponse du client. Relance-le gentiment si besoin.' };
    if(d.statut === 'acceptee'){
      const sc = seanceLiee(d), b2 = sc ? ['Voir la séance', `fcVoirSeance(${d.id})`] : ['Créer la séance', `fcCreerSeance(${d.id})`];
      return num(d.acompte_pct) > 0
        ? { txt: 'Le client a dit oui : demande l\'acompte.' + (sc ? '' : ' Pense aussi à créer la séance.'), btn: ['Créer la facture d\'acompte', `fcNouveau('acompte',${d.id})`], btn2: b2 }
        : { txt: 'Le client a dit oui : fais la prestation, puis la facture.' + (sc ? '' : ' Pense aussi à créer la séance.'), btn: ['Créer la facture', `fcNouveau('finale',${d.id})`], btn2: b2 };
    }
    if(d.statut === 'refusee') return { txt: 'Le client a refusé. Tu peux la dupliquer et ajuster les prix si vous continuez à discuter.' };
    return { txt: 'La facture finale est faite : cette pro forma est terminée.' };
  }
  if(t === 'acompte'){
    if(d.statut === 'payee'){ const rt = racine(d), deja = rt && PF.list.some(x => (x.type === 'finale' || x.type === 'simple') && x.parent_id === rt.id); return deja ? { txt: 'Acompte payé. Merci !' } : { txt: 'Acompte payé : tu peux faire la prestation, puis la facture finale.', btn: rt ? ['Créer la facture finale', `fcNouveau('finale',${d.id})`] : null }; }
    return { txt: r > 0 && d.statut === 'partielle' ? `Il reste ${fmt(r)} F à recevoir sur l'acompte.` : 'En attente du paiement de l\'acompte.', btn: ['J\'ai reçu le paiement', `fcPayer(${d.id})`] };
  }
  if(t === 'finale' || t === 'simple'){
    if(d.statut === 'payee') return { txt: 'Payée. Terminé' };
    if(d.statut === 'annulee') return { txt: 'Cette facture est annulée par un avoir.' };
    return { txt: d.statut === 'partielle' ? `Il reste ${fmt(r)} F à recevoir.` : 'En attente du paiement du client.', btn: ['J\'ai reçu le paiement', `fcPayer(${d.id})`] };
  }
  if(t === 'recu') return { txt: 'Garde-le : il prouve que tu as bien reçu l\'argent.' };
  return { txt: 'Cet avoir réduit ce que le client te doit.' };
}

// ---------- Le hub « Factures » ----------
window.pfOuvrir = async function(){
  css();
  if(!PF.profil) await loadProfil();
  agSheet('pfSheet', '<div class="pf"><div class="ag-empty">Chargement...</div></div>');
  const sh = document.getElementById('pfSheet'); if(sh) sh.setAttribute('data-iac-off', '');
  if(!PF.loaded) await loadList();
  render();
};
window.fcOuvrir = window.pfOuvrir;
const FILTRES = [['tous', 'Tous'], ['encaisser', 'À encaisser'], ['proforma', 'Pro forma'], ['factures', 'Factures'], ['recus', 'Reçus'], ['avoirs', 'Avoirs']];
const dansFiltre = (d, f) => f === 'tous' ? true : f === 'encaisser' ? FAM(d.type) === 'facture' && ['emise', 'partielle'].includes(d.statut) : f === 'proforma' ? FAM(d.type) === 'proforma' : f === 'factures' ? FAM(d.type) === 'facture' : f === 'recus' ? d.type === 'recu' : d.type === 'avoir';
function render(){
  const box = document.querySelector('#pfSheet .pf'); if(!box) return;
  const p = PF.profil || profilDefaut(), manque = !p.adresse && !p.tel;
  const aEnc = PF.list.filter(d => FAM(d.type) === 'facture' && ['emise', 'partielle'].includes(d.statut)).reduce((t, d) => t + reste(d), 0);
  const mois = new Date().toISOString().slice(0, 7), encaisse = PF.list.filter(d => d.type === 'recu' && String(d.date_paiement || d.date_emission).slice(0, 7) === mois).reduce((t, d) => t + num(d.total_ttc), 0);
  const L = PF.list.filter(d => dansFiltre(d, PF.filtre));
  box.innerHTML = `<h3>Factures</h3>
    <div class="help">Tous tes documents au même endroit : <b>pro forma, factures, reçus, avoirs</b>. On te guide à chaque étape : tu ne peux pas te perdre.</div>
    <button class="btn-primary pfb" onclick="fcChoisir()">+ Créer un document</button>
    <div class="row" style="margin-top:6px"><button class="btn-ghost" onclick="fcGuideTypes()">Quel document choisir ?</button><button class="btn-ghost" onclick="pfProfil()">Mes informations</button></div>
    ${PF.list.length ? `<div class="stats"><div><small>À encaisser</small><b>${fmt(aEnc)} F</b></div><div><small>Encaissé ce mois</small><b>${fmt(encaisse)} F</b></div><div><small>Documents</small><b>${PF.list.length}</b></div></div>` : ''}
    ${manque ? `<div class="card2">${agIcon('bulb', 16)} Ajoute ton <b>adresse</b> et ton <b>téléphone</b> pour que tes documents soient plus complets. <button class="btn-ghost" style="margin-top:8px" onclick="pfProfil()">Remplir mes informations</button></div>` : ''}
    ${guideHtml(!PF.list.length)}
    ${PF.list.length ? `<div class="chips" style="margin-top:12px">${FILTRES.map(([k, l]) => `<button type="button" class="${PF.filtre === k ? 'on' : ''}" onclick="fcFiltre('${k}')">${l}${k === 'encaisser' ? ' (' + PF.list.filter(d => dansFiltre(d, k)).length + ')' : ''}</button>`).join('')}</div>` : ''}
    <div id="pfList">${L.length ? L.map(item).join('') : `<div class="ag-empty" style="margin-top:14px">${PF.list.length ? 'Aucun document dans cette catégorie.' : 'Aucun document pour l\'instant. Touche « Créer un document » : on te demande où tu en es avec ton client.'}</div>`}</div>`;
}
window.fcFiltre = function(k){ PF.filtre = k; render(); };
function item(d){
  const cl = d.client || {}, T = typeDe(d), s = suiteDe(d), fam = FAM(d.type), rt = d.parent_id ? numDe(d.parent_id) : '';
  const montant = fam === 'facture' && num(d.deja_paye) ? `${fmt(reste(d) + (d.statut === 'payee' ? 0 : 0))} F` : `${fmt(d.total_ttc)} F`;
  return `<div class="it"><div class="d"><small style="margin:0">${agIcon(T.ic, 18)} ${E(T.nom)}${rt ? ' · lié à ' + E(rt) : ''}</small><b>${E(d.numero)} · ${E(cl.nom || 'Client')}</b><small>${E(dateFr(d.date_emission))}${d.objet ? ' · ' + E(d.objet) : ''}</small>
      <span class="st ${E(d.statut)}">${E(stLabel(d))}</span>${fam === 'facture' && ['emise', 'partielle'].includes(d.statut) ? `<span class="st" style="margin-left:6px">Reste ${fmt(reste(d))} F</span>` : ''}<div class="nx">${E(s.txt)}</div>
      <div class="acts">${s.btn ? `<button class="btn-primary" onclick="${s.btn[1]}">${E(s.btn[0])}</button>` : ''}${s.btn2 ? `<button class="btn-ghost fc-seance" onclick="${s.btn2[1]}">${E(s.btn2[0])}</button>` : ''}<button class="btn-ghost" onclick="pfPdf(${d.id})">PDF</button><button class="btn-ghost" onclick="pfWhats(${d.id})">Envoyer</button><button class="btn-ghost" onclick="pfDupliquer(${d.id})">Copier pour modifier</button></div>
      <details style="margin:8px 0 0;padding:6px 10px"><summary style="font-weight:600;font-size:13px">Plus</summary><div class="acts"><button class="btn-ghost" onclick="pfForm(${d.id})">Modifier</button>${FAM(d.type) === 'facture' ? `<button class="btn-ghost" onclick="fcAvoir(${d.id})">Faire un avoir</button>` : ''}
        <select onchange="pfStatut(${d.id},this.value)" aria-label="Où en est ce document ?">${Object.entries(ST[fam] || {}).map(([k, v]) => `<option value="${k}" ${d.statut === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn-ghost" style="color:var(--red,#ff6b6b)" onclick="pfSuppr(${d.id})">Supprimer</button></div></details></div>
      <div class="m">${montant}</div></div>`;
}

// ---------- « Où en es-tu avec ton client ? » : on choisit le bon document ----------
window.fcChoisir = function(){
  css();
  const ch = [
    ['proforma', 'Il me demande un devis (ou un prix écrit)', TYPES.proforma],
    ['acompte', 'Il a dit oui : je veux une avance', TYPES.acompte],
    ['finale', 'J\'ai fini la prestation : il doit me payer le reste', TYPES.finale],
    ['simple', 'Il paie tout en une fois, sans avance', TYPES.simple],
    ['recu', 'Il vient de me payer', TYPES.recu],
    ['avoir', 'J\'ai fait une erreur, ou je rembourse', TYPES.avoir]
  ];
  agSheet('pfChoix', `<div class="pf"><h3>Où en es-tu avec ton client ?</h3>
    <div class="help">Choisis la situation qui ressemble à la tienne : on crée <b>le bon document</b>. Tu n'as pas à connaître leurs noms.</div>
    ${ch.map(([k, q, T]) => `<button class="tcard" onclick="fcPicker('${k}')"><span class="ic">${agIcon(T.ic, 22)}</span><span><b>${E(q)}</b><small>Document : ${E(T.nom)}. ${E(T.court)}.</small></span></button>`).join('')}
    <button class="btn-ghost" style="margin-top:10px" onclick="fcGuideTypes()">Voir l'explication de chaque document</button></div>`);
  const sh = document.getElementById('pfChoix'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
// Pour l'acompte, la facture finale, le reçu et l'avoir : à partir de quel dossier ?
window.fcPicker = function(type){
  if(type === 'proforma' || type === 'simple'){ agCloseSheet('pfChoix'); return pfForm(null, null, { type }); }
  let src = [];
  if(type === 'acompte') src = PF.list.filter(d => d.type === 'proforma' && d.statut !== 'refusee');
  else if(type === 'finale') src = PF.list.filter(d => (d.type === 'proforma' && d.statut !== 'refusee' && d.statut !== 'facturee') || (d.type === 'acompte' && d.statut === 'payee'));
  else if(type === 'recu') src = PF.list.filter(d => FAM(d.type) === 'facture' && ['emise', 'partielle'].includes(d.statut));
  else src = PF.list.filter(d => FAM(d.type) === 'facture' && d.statut !== 'annulee');
  const T = TYPES[type], texte = { acompte: 'À partir de quelle pro forma ?', finale: 'Pour quel dossier ?', recu: 'Pour quelle facture a-t-il payé ?', avoir: 'Sur quelle facture ?' }[type];
  const libre = { acompte: ['Sans pro forma (je remplis moi-même)', `fcNouveau('acompte')`], finale: ['Sans dossier (je remplis moi-même)', `fcNouveau('finale')`], recu: ['Il a payé sans facture (reçu libre)', `fcRecuLibre()`], avoir: null }[type];
  agSheet('pfChoix', `<div class="pf"><h3>${E(T.nom)}</h3>
    <div class="help"><b>${E(texte)}</b> ${E(T.quand)}</div>
    ${src.length ? src.map(d => `<button class="tcard" onclick="${type === 'recu' ? `fcPayer(${d.id})` : type === 'avoir' ? `fcAvoir(${d.id})` : `fcNouveau('${type}',${d.id})`}"><span class="ic">${agIcon(typeDe(d).ic, 22)}</span><span><b>${E(d.numero)} · ${E((d.client || {}).nom || 'Client')}</b><small>${E(d.objet || typeDe(d).nom)} · ${fmt(d.total_ttc)} F${FAM(d.type) === 'facture' ? ' · reste ' + fmt(reste(d)) + ' F' : ''}</small></span></button>`).join('') : '<div class="ag-empty">Aucun document de départ pour l\'instant.</div>'}
    ${libre ? `<button class="btn-ghost" style="margin-top:8px;min-height:48px" onclick="${libre[1]}">${E(libre[0])}</button>` : ''}
    <button class="btn-ghost" style="margin-top:6px" onclick="fcChoisir()">‹ Retour</button></div>`);
  const sh = document.getElementById('pfChoix'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.fcNouveau = async function(type, fromId){
  agCloseSheet('pfChoix');
  const from = fromId ? PF.list.find(x => x.id === fromId) : null;
  await pfForm(null, null, { type, from });
};
window.fcGuideTypes = function(){
  css();
  agSheet('pfTypes', `<div class="pf"><h3>Les documents, expliqués simplement</h3>
    ${Object.entries(TYPES).map(([k, T]) => `<details ${k === 'proforma' ? 'open' : ''}><summary>${agIcon(T.ic, 18)} ${E(T.nom)} <span style="color:var(--muted);font-weight:500">: ${E(T.court)}</span></summary>
      <p><b>Quand ?</b> ${E(T.quand)}</p><p><b>Exemple :</b> ${E(T.exemple)}</p><p><b>Ensuite :</b></p><ol class="tl">${T.apres.map(a => `<li>${E(a)}</li>`).join('')}</ol></details>`).join('')}
    <div class="card2" style="font-size:13.5px"><b>Important.</b> Ces documents t'aident à t'organiser et à informer tes clients. Si un client exige une facture « normalisée » officielle de l'administration, il faudra enregistrer ton activité et utiliser l'outil officiel : demande à ton comptable ou à tes impôts.</div></div>`);
  const sh = document.getElementById('pfTypes'); if(sh){ sh.style.zIndex = 100002; sh.setAttribute('data-iac-off', ''); }
};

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
window.pfNouvelle = async function(){ fcChoisir(); };
window.pfDupliquer = async function(id){ const d = PF.list.find(x => x.id === id); if(!d) return; await pfForm(null, d); if(typeof agToast === 'function') agToast('Copie de ' + d.numero + ' : change ce que tu veux, l\'original ne bouge pas', 'info'); };
function nouveauF(type){
  const p = PF.profil || profilDefaut(), an = new Date().getFullYear();
  return { id: null, type, numero: numeroSuivant(TYPES[type].pre, an), annee: an, client: { nom: '', adresse: '', ncc: '', contact: '', tel: '', email: '' }, objet: '', lignes: [{ nom: '', qte: 1, prix: '' }],
    remise_pct: 0, tva_pct: p.tva ? num(p.tva_taux) || 18 : 0, acompte_pct: 0, date_emission: today(), validite: addDays(today(), 30), echeance: addDays(today(), 15), conditions: '', notes: '', devis_id: null, statut: stDefaut(type), parent_id: null, deja_paye: 0, montant_paye: 0, shoot_id: null, from_id: null, pub_niveau: null };
}
// Ce qu'on reprend d'un document de départ (la chaîne : pro forma > acompte > finale)
function depuis(type, from){
  const rt = racine(from) || (from.type === 'proforma' ? from : null), base = rt || from, c = calc(base);
  const o = { client: Object.assign({}, base.client || {}), objet: base.objet || '', devis_id: base.devis_id || null, shoot_id: base.shoot_id || null, pub_niveau: base.pub_niveau || null, tva_pct: num(base.tva_pct), parent_id: rt ? rt.id : null, from_id: from.id };
  if(type === 'acompte'){ const pct = num(base.acompte_pct) || 50; o.lignes = [{ nom: `Acompte de ${pct} % : ${base.objet || 'prestation'}`, qte: 1, prix: Math.round(c.net * pct / 100) }]; o.remise_pct = 0; }
  else { o.lignes = (base.lignes || []).map(l => ({ ...l })); o.remise_pct = num(base.remise_pct); o.deja_paye = rt ? acomptesPayes(rt.id) : 0; }
  return o;
}
window.pfForm = async function(id, copie, opts){
  opts = opts || {};
  css();
  if(!PF.profil) await loadProfil();
  if(typeof PX !== 'undefined' && !PX.loaded && typeof pxLoad === 'function'){ try { await pxLoad(); } catch(e){} }
  const src = id ? PF.list.find(x => x.id === id) : copie;
  let f;
  if(src){
    const type = src.type || 'proforma', an = new Date().getFullYear();
    f = Object.assign(nouveauF(type), { id: id || null, numero: id ? src.numero : numeroSuivant(TYPES[type].pre, an), annee: id ? src.annee : an, client: Object.assign({}, src.client), objet: src.objet || '', lignes: (src.lignes || []).map(l => ({ ...l })), remise_pct: num(src.remise_pct), tva_pct: num(src.tva_pct), acompte_pct: num(src.acompte_pct),
      date_emission: id ? src.date_emission : today(), validite: id ? src.validite || addDays(today(), 30) : addDays(today(), 30), echeance: id ? src.echeance || addDays(src.date_emission, 15) : addDays(today(), 15), conditions: src.conditions || '', notes: src.notes || '', devis_id: src.devis_id || null, statut: id ? src.statut : stDefaut(type),
      parent_id: id ? src.parent_id : null, deja_paye: num(src.deja_paye), montant_paye: id ? num(src.montant_paye) : 0, shoot_id: src.shoot_id || null, pub_niveau: src.pub_niveau || null });
  } else {
    const type = opts.type || 'proforma'; f = nouveauF(type);
    if(opts.from) Object.assign(f, depuis(type, opts.from));
    if(opts.shoot && typeof pubPreFacture === 'function'){ const o = pubPreFacture(opts.shoot); if(o){ f.client = Object.assign(f.client, o.client); f.objet = o.objet; f.lignes = o.lignes; f.shoot_id = o.shoot_id; f.pub_niveau = o.pub_niveau; if(o.acompte_pct && f.type === 'proforma') f.acompte_pct = o.acompte_pct; } }
    if(opts.pre){ const o = opts.pre; if(o.client) f.client = Object.assign(f.client, o.client); if(Array.isArray(o.lignes) && o.lignes.length) f.lignes = o.lignes.map(l => ({ ...l })); if(o.remise_pct) f.remise_pct = o.remise_pct; if(o.acompte_pct) f.acompte_pct = o.acompte_pct; if(o.notes) f.notes = o.notes; }
  }
  if(num(f.remise_pct) > 0){ const cc = calc(f); if(cc.remise > 0) f._remF = cc.remise; }
  PF.f = f; PF.step = 0; PF.autoCond = !f.conditions;
  agSheet('pfForm', `<div class="pf"><div id="pfHead"></div><div id="pfStep"></div></div>`);
  const sh = document.getElementById('pfForm'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
  etape();
};
function etape(){
  const head = document.getElementById('pfHead'), box = document.getElementById('pfStep'); if(!head || !box) return;
  const k = PF.step, T = TYPES[PF.f.type];
  head.innerHTML = `<div class="step">${agIcon(T.ic, 18)} ${E(T.nom)} · Étape ${k + 1} sur 4 · ${E(ETAPES[k])}</div><div class="prog"><i style="width:${(k + 1) * 25}%"></i></div>`;
  box.innerHTML = [etClient, etPrestations, etConditions, etEnvoi][k]();
  if(k === 1){ lignes(); totaux(); }
  if(k === 2) condAuto();
  if(k === 3) totaux();
  const m = document.querySelector('#pfForm .modal'); if(m) m.scrollTop = 0;
}
const nav = (suivant, libelle) => `<div class="row" style="margin-top:16px">${PF.step > 0 ? '<button class="btn-ghost" style="min-height:52px;border-radius:16px" onclick="pfPrec()">‹ Retour</button>' : ''}${suivant ? `<button class="btn-primary" style="flex:1;min-height:52px;border-radius:16px;font-weight:700" onclick="pfSuiv()">${libelle || 'Continuer ›'}</button>` : ''}</div>`;
const inp = (idv, label, val, ph, type) => `<label for="${idv}">${label}</label><input id="${idv}" type="${type || 'text'}" value="${E(val)}" placeholder="${E(ph || '')}">`;
function etClient(){
  const f = PF.f, cl = f.client || {};
  const clientsL = (typeof clients !== 'undefined' && Array.isArray(clients) ? clients : []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const aide = f.type === 'proforma'
    ? '<b>Pour qui est ce document ?</b> Écris le nom de la personne ou de l\'entreprise qui t\'a demandé la pro forma. Si c\'est une entreprise, mets son nom complet.'
    : `<b>Pour qui est cette ${f.type === 'acompte' || f.type === 'finale' || f.type === 'simple' ? 'facture' : 'pièce'} ?</b> ${f.from_id ? 'Le client a été repris de ton document de départ. Vérifie son nom.' : 'Écris le nom de la personne ou de l\'entreprise qui doit payer.'}`;
  return `<div class="help">${aide}</div>
    ${clientsL.length ? `<label for="pfCl">C'est un de mes clients ?</label><select id="pfCl" onchange="pfChoisirClient(this.value)"><option value="">Non, une autre personne ou entreprise</option>${clientsL.map(c => `<option value="${c.id}">${E(c.name)}</option>`).join('')}</select>` : ''}
    ${inp('pfcNom', 'Nom du client ou de l\'entreprise *', cl.nom, 'Ex : SARL Awa Distribution')}
    ${f.type === 'proforma' ? `<button type="button" class="ck-link" style="margin:2px 0 6px;padding:6px" onclick="var i=document.getElementById('pfcNom');if(i&&!i.value.trim()){i.value='Client (nom à préciser)';}">Je n'ai pas encore le nom : écrire « Client (nom à préciser) »</button><div class="ag-hint" style="margin:0 0 6px">Tu pourras corriger le nom plus tard : ouvre le document dans l'historique, touche « Modifier », puis refais le PDF.</div>` : ''}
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
  const aide = { proforma: '<b>Qu\'est-ce que tu proposes ?</b> Écris chaque prestation sur une ligne, avec son prix. Exemple : « Reportage photo, 3 heures » à 150 000. Mets des <b>prix réels</b> : c\'est ce que le client verra.',
    acompte: '<b>Voici l\'acompte à demander.</b> Une seule ligne, calculée d\'après ta pro forma. Tu peux la modifier si ce n\'est pas le bon montant.',
    finale: '<b>Voici les prestations</b> reprises de ta pro forma. Vérifie qu\'elles correspondent à ce que tu as réellement fait : ajoute ou retire des lignes si besoin. L\'acompte déjà payé sera déduit à l\'étape suivante.',
    simple: '<b>Qu\'est-ce que le client doit payer ?</b> Écris chaque prestation sur une ligne, avec son prix. Exemple : « Séance photo studio » à 25 000.' }[f.type];
  return `<div class="help">${aide}</div>
    ${inp('pfObjet', 'En une phrase, de quoi s\'agit-il ?', f.objet, 'Ex : Couverture photo de la conférence du 12 décembre')}
    ${devis.length && !f.id && !f.from_id ? `<label for="pfDevis">Tu as déjà fait un devis pour ce client ?</label><select id="pfDevis" onchange="pfDepuisDevis(this.value)"><option value="">Non, je remplis moi-même</option>${devis.map(d => `<option value="${d.id}">${E(dateFr(String(d.created_at).slice(0, 10)))} · ${E(d.client_name || 'Client')} · ${fmt(d.total)} F</option>`).join('')}</select><div class="ag-hint" style="margin:2px 0 4px">Choisis-le : les prestations se remplissent toutes seules.</div>` : ''}
    <div style="margin-top:12px"><b>Les prestations</b> <span style="color:var(--muted)">(prix en FCFA${p.tva ? ', hors taxe' : ''})</span></div>
    <div id="pfLignes"></div>
    <button class="btn-ghost" style="margin-top:4px;min-height:44px" onclick="pfAjoutLigne()">+ Ajouter une ligne</button>
    <details ${f.remise_pct || f._remF ? 'open' : ''}><summary>Faire une remise (facultatif)</summary><div class="ag-hint" style="margin:6px 0">Écris la remise <b>en francs</b> (ex : 5000 pour 5 000 F de moins) : l'app calcule le reste. Ou en pourcentage (ex : 10 pour 10 % de moins).</div>${inp('pfRemF', 'Remise en francs (F)', f._remF != null ? f._remF : '', 'Ex : 5000', 'number')}${inp('pfRem', 'ou remise en pourcentage (%)', f._remF != null ? '' : (f.remise_pct || ''), '0', 'number')}</details>
    <div id="pfTots" class="tots"></div>
    ${nav(true)}`;
}
function tvaCard(){
  const f = PF.f, p = PF.profil || {};
  return p.tva ? `<div class="card2">TVA appliquée : ${inp('pfTva', 'Taux (%)', f.tva_pct, '18', 'number')}<div class="ag-hint" style="margin:2px 0 0">Ton activité est soumise à la TVA (d'après « Mes informations »).</div></div>` : `<div class="card2" style="font-size:13.5px">TVA : le document dira « <b>TVA non applicable</b> » (d'après « Mes informations »). Si ton activité est soumise à la TVA, change-le dans « Mes informations ».</div>`;
}
function etConditions(){
  const f = PF.f;
  if(f.type === 'proforma'){
    const acc = num(f.acompte_pct), jours = Math.round((new Date(f.validite + 'T12:00:00') - new Date(f.date_emission + 'T12:00:00')) / 864e5);
    return `<div class="help"><b>Comment le client te paie ?</b> Beaucoup de photographes demandent un <b>acompte</b> : une partie payée à l'avance pour réserver la date. Le reste se paie après la prestation.</div>
    <label>Acompte demandé à la commande</label>
    <div class="chips" id="pfAccChips">${[[0, 'Aucun'], [30, '30 %'], [50, '50 %'], [100, '100 %']].map(([v, l]) => `<button type="button" class="${acc === v ? 'on' : ''}" onclick="pfAcc(${v})">${l}</button>`).join('')}</div>
    <div class="ag-hint" style="margin:0 0 6px">50 % est courant : la moitié à la commande, la moitié à la livraison.</div>
    <label>Jusqu'à quand cette proposition est valable ?</label>
    <div class="chips" id="pfValChips">${[15, 30, 60].map(j => `<button type="button" class="${jours === j ? 'on' : ''}" onclick="pfVal(${j})">${j} jours</button>`).join('')}</div>
    <div class="ag-hint" style="margin:0 0 6px">Après cette date, tes prix ne sont plus garantis. Valable jusqu'au : <b id="pfValTxt">${E(dateFr(f.validite))}</b></div>
    ${tvaCard()}
    <label for="pfCond">Phrase sur le paiement (écrite sur le document)</label><textarea id="pfCond" rows="2" oninput="PF.autoCond=false">${E(f.conditions)}</textarea>
    <details ${f.notes ? 'open' : ''}><summary>Ajouter une note (facultatif)</summary><div class="ag-hint" style="margin:6px 0">Par exemple le délai de livraison des photos, ou le lieu de la prestation.</div><textarea id="pfNotes" rows="2" placeholder="Ex : Livraison des photos sous 7 jours.">${E(f.notes)}</textarea></details>
    ${nav(true)}`;
  }
  const jours = Math.round((new Date(f.echeance + 'T12:00:00') - new Date(f.date_emission + 'T12:00:00')) / 864e5);
  return `<div class="help"><b>Quand le client doit-il payer ?</b> ${f.type === 'acompte' ? 'Pour une avance, laisse peu de temps : c\'est elle qui bloque ta date.' : 'Tu fixes la date limite écrite sur la facture.'}</div>
    ${f.type === 'finale' ? `<div class="card2"><b>Acompte déjà payé</b>${inp('pfDeja', 'Montant déjà reçu (FCFA)', f.deja_paye || '', '0', 'number')}<div class="ag-hint" style="margin:2px 0 0">${f.deja_paye ? 'Repris automatiquement de l\'acompte payé : il est déduit, le client ne paie que le reste.' : 'Aucun acompte payé enregistré. Si le client t\'a déjà avancé de l\'argent, écris le montant ici : il sera déduit.'}</div></div>` : ''}
    <label>À payer avant le</label>
    <div class="chips" id="pfEchChips">${[[0, 'À réception'], [7, '7 jours'], [15, '15 jours'], [30, '30 jours']].map(([j, l]) => `<button type="button" class="${jours === j ? 'on' : ''}" onclick="pfEch(${j})">${l}</button>`).join('')}</div>
    <div class="ag-hint" style="margin:0 0 6px">Date limite : <b id="pfEchTxt">${E(dateFr(f.echeance))}</b></div>
    ${tvaCard()}
    <label for="pfCond">Phrase sur le paiement (écrite sur le document)</label><textarea id="pfCond" rows="2" oninput="PF.autoCond=false">${E(f.conditions)}</textarea>
    <details ${f.notes ? 'open' : ''}><summary>Ajouter une note (facultatif)</summary><textarea id="pfNotes" rows="2" placeholder="Ex : Merci pour votre confiance.">${E(f.notes)}</textarea></details>
    ${nav(true)}`;
}
function condAuto(){
  const f = PF.f; if(!PF.autoCond) return;
  const t = document.getElementById('pfCond'); if(!t) return;
  if(f.type === 'proforma'){ const a = num(f.acompte_pct); f.conditions = t.value = a >= 100 ? 'Paiement de la totalité à la commande.' : a > 0 ? `${a} % à la commande, le solde à la livraison.` : 'Paiement à la livraison.'; }
  else { const j = Math.round((new Date(f.echeance + 'T12:00:00') - new Date(f.date_emission + 'T12:00:00')) / 864e5); f.conditions = t.value = j <= 0 ? 'Paiement à réception de la facture.' : `Paiement à régler avant le ${dateFr(f.echeance)}.`; }
}
window.pfAcc = function(v){ PF.f.acompte_pct = v; document.querySelectorAll('#pfAccChips button').forEach(b => b.classList.toggle('on', b.textContent.trim() === (v ? v + ' %' : 'Aucun'))); condAuto(); };
window.pfVal = function(j){ PF.f.validite = addDays(PF.f.date_emission, j); document.querySelectorAll('#pfValChips button').forEach(b => b.classList.toggle('on', b.textContent.trim() === j + ' jours')); const t = document.getElementById('pfValTxt'); if(t) t.textContent = dateFr(PF.f.validite); };
window.pfEch = function(j){ PF.f.echeance = addDays(PF.f.date_emission, j); const lab = { 0: 'À réception', 7: '7 jours', 15: '15 jours', 30: '30 jours' }[j]; document.querySelectorAll('#pfEchChips button').forEach(b => b.classList.toggle('on', b.textContent.trim() === lab)); const t = document.getElementById('pfEchTxt'); if(t) t.textContent = dateFr(PF.f.echeance); condAuto(); };
function etEnvoi(){
  const f = PF.f, c = calc(f), cl = f.client, T = TYPES[f.type];
  return `<div class="help"><b>Vérifie bien avant d'envoyer.</b> Relis le client, les prix et le total. Tu pourras toujours modifier le document plus tard.</div>
    <div class="card2"><b>${E(f.numero)}</b> · ${E(T.nom)} pour <b>${E(cl.nom)}</b>${f.objet ? `<div style="color:var(--muted);margin-top:2px">${E(f.objet)}</div>` : ''}
      <div style="margin-top:8px">${c.L.map(l => `<div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0"><span>${E(l.nom)} × ${Math.max(1, num(l.qte) || 1)}</span><b>${fmt((Math.max(1, num(l.qte) || 1)) * num(l.prix))} F</b></div>`).join('')}</div></div>
    <div class="tots" id="pfTots"></div>
    <div class="card2" style="font-size:13.5px">${f.type === 'proforma' ? `Valable jusqu'au <b>${E(dateFr(f.validite))}</b>${c.acompte ? ` · acompte de <b>${fmt(c.acompte)} F</b> à la commande` : ''}` : `À payer avant le <b>${E(dateFr(f.echeance))}</b>${c.deja ? ` · reste à payer : <b>${fmt(c.aPayer)} F</b>` : ''}`}</div>
    <button class="btn-primary pfb" onclick="pfEnregistrer('pdf')">Enregistrer et télécharger le PDF</button>
    <button class="btn-ghost pfb" onclick="pfEnregistrer('whats')">Enregistrer et envoyer par WhatsApp</button>
    <button class="btn-ghost pfb" style="min-height:44px;font-size:14px" onclick="pfEnregistrer('')">Enregistrer sans envoyer</button>
    ${nav(false)}`;
}
function lireEtape(){
  const g = id => nd((document.getElementById(id) || {}).value), f = PF.f, k = PF.step;
  if(k === 0){ f.client = { nom: g('pfcNom'), adresse: g('pfcAdr'), ncc: g('pfcNcc'), contact: g('pfcCont'), tel: g('pfcTel'), email: g('pfcMail') }; }
  if(k === 1){ f.objet = g('pfObjet'); if(f._remF != null) remDeF(f); else f.remise_pct = num(g('pfRem')); }
  if(k === 2){ if(document.getElementById('pfTva')) f.tva_pct = num(g('pfTva')); if(document.getElementById('pfDeja')) f.deja_paye = num(g('pfDeja')); f.conditions = String((document.getElementById('pfCond') || {}).value || '').trim(); f.notes = String((document.getElementById('pfNotes') || {}).value || '').trim(); }
}
window.pfSuiv = function(){
  lireEtape(); const f = PF.f, k = PF.step;
  if(k === 0 && !f.client.nom){ alert('Écris le nom du client ou de l\'entreprise pour continuer.'); return; }
  if(k === 1 && !calc(f).L.length){ alert('Ajoute au moins une prestation avec son prix pour continuer.'); return; }
  PF.step = Math.min(3, k + 1); etape();
};
window.pfPrec = function(){ lireEtape(); PF.step = Math.max(0, PF.step - 1); etape(); };
// Remise écrite en francs : l'app en déduit le pourcentage exact (sans arrondi), et le recalcule si les prix changent
function remDeF(f){ const ht = calc({ lignes: f.lignes }).ht; f.remise_pct = ht > 0 && num(f._remF) > 0 ? Math.min(100, num(f._remF) * 100 / ht) : 0; }
function totaux(){
  const el = document.getElementById('pfTots'); if(!el || !PF.f) return;
  if(PF.f._remF != null) remDeF(PF.f);
  const c = calc(PF.f), fac = FAM(PF.f.type) === 'facture';
  el.innerHTML = `<div><span>Total HT</span><b>${fmt(c.ht)} F</b></div>${c.remise ? `<div><span>Remise</span><b>- ${fmt(c.remise)} F</b></div>` : ''}${c.tvaPct ? `<div><span>TVA ${c.tvaPct} %</span><b>${fmt(c.tva)} F</b></div>` : ''}
    <div class="g"><span>${c.tvaPct ? 'Total TTC' : 'Total'}</span><b>${fmt(c.ttc)} F</b></div>
    ${fac && c.deja ? `<div><span>Acompte déjà payé</span><b>- ${fmt(c.deja)} F</b></div><div class="g"><span>Reste à payer</span><b>${fmt(c.aPayer)} F</b></div>` : ''}
    ${!fac && c.acompte ? `<div><span>Acompte (${num(PF.f.acompte_pct)} %)</span><b>${fmt(c.acompte)} F</b></div><div><span>Solde</span><b>${fmt(c.solde)} F</b></div>` : ''}
    ${c.ttc ? `<div style="display:block;color:var(--muted);font-size:12.5px;margin-top:6px">Arrêtée à la somme de : ${E(enLettres(fac ? c.aPayer : c.ttc))} francs CFA</div>` : ''}`;
}
function lignes(){
  const box = document.getElementById('pfLignes'); if(!box || !PF.f) return;
  box.innerHTML = PF.f.lignes.map((l, i) => `<div class="l"><input class="nom" placeholder="Ce que tu proposes (ex : Reportage photo, 3 heures)" value="${E(l.nom)}" oninput="pfLigne(${i},'nom',this.value)">
    <input type="number" inputmode="decimal" min="0" placeholder="Qté" value="${E(l.qte)}" oninput="pfLigne(${i},'qte',this.value)" aria-label="Quantité">
    <input type="number" inputmode="decimal" ${l.pub ? '' : 'min="0"'} placeholder="Prix" value="${E(l.prix)}" oninput="pfLigne(${i},'prix',this.value)" aria-label="Prix pour une unité, en FCFA">
    <button class="btn-ghost" style="margin:0;padding:0;height:42px" onclick="pfSupprLigne(${i})" aria-label="Retirer cette ligne">${agIcon('x', 14)}</button>
    <div class="tot" id="pfLt${i}">${l.prix ? 'Total de la ligne : ' + fmt((num(l.qte) || 1) * num(l.prix)) + ' F' : ''}</div></div>`).join('');
  const r = document.getElementById('pfRem'); if(r) r.oninput = () => { PF.f._remF = null; const rf = document.getElementById('pfRemF'); if(rf) rf.value = ''; PF.f.remise_pct = num(r.value); totaux(); };
  const rf = document.getElementById('pfRemF'); if(rf) rf.oninput = () => { PF.f._remF = rf.value === '' ? null : num(rf.value); if(PF.f._remF == null) PF.f.remise_pct = 0; const rp = document.getElementById('pfRem'); if(rp) rp.value = ''; totaux(); };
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
  PF.f._remF = disc > 0 ? Math.round(disc) : null; if(PF.f._remF != null) remDeF(PF.f); else PF.f.remise_pct = 0;
  const rem = document.getElementById('pfRemF'); if(rem){ rem.value = PF.f._remF != null ? PF.f._remF : ''; const rp = document.getElementById('pfRem'); if(rp) rp.value = ''; if(PF.f._remF && rem.closest('details')) rem.closest('details').open = true; }
  if(d.client_name && !PF.f.client.nom) PF.f.client.nom = d.client_name;
  lignes(); totaux();
};

// ---------- Enregistrer ----------
async function insererDoc(row, prefixe){
  for(let t = 0; t < 4; t++){
    const { data, error } = await sb.from('proformas').insert(row).select().single();
    if(error && /duplicate|unique/i.test(error.message || '')){ await loadList(); row.numero = numeroSuivant(prefixe, row.annee); continue; }
    if(error) throw error;
    PF.list.unshift(data); return data;
  }
  throw new Error('Numéro déjà pris, réessaie.');
}
window.pfEnregistrer = async function(action){
  const f = PF.f; if(!f) return;
  if(f._remF != null) remDeF(f);
  const c = calc(f), fam = FAM(f.type);
  const row = { type: f.type, numero: f.numero, annee: f.annee, client: f.client, objet: f.objet || null, lignes: c.L.map(l => Object.assign({ nom: nd(l.nom), qte: Math.max(1, num(l.qte) || 1), prix: num(l.prix) }, l.pub ? { pub: true, niv: l.niv || null } : {})), remise_pct: num(f.remise_pct), tva_pct: c.tvaPct, acompte_pct: fam === 'proforma' ? num(f.acompte_pct) : 0, total_ht: c.ht, total_tva: c.tva, total_ttc: c.ttc,
    date_emission: f.date_emission, validite: fam === 'proforma' ? f.validite : null, echeance: fam === 'facture' ? f.echeance : null, conditions: f.conditions || null, notes: f.notes || null, devis_id: f.devis_id || null, parent_id: f.parent_id || null, deja_paye: fam === 'facture' ? num(f.deja_paye) : 0, shoot_id: f.shoot_id || null, pub_niveau: f.pub_niveau || null, updated_at: new Date().toISOString() };
  try {
    let saved;
    if(f.id){ row.statut = f.statut; const { data, error } = await sb.from('proformas').update(row).eq('id', f.id).select().single(); if(error) throw error; saved = data; PF.list = PF.list.map(x => x.id === saved.id ? saved : x); }
    else {
      row.statut = stDefaut(f.type); row.montant_paye = 0; row.emetteur = Object.assign({}, PF.profil); // copie des informations de l'émetteur au moment de l'émission
      saved = await insererDoc(row, TYPES[f.type].pre);
      // la chaîne : la pro forma avance toute seule
      const rt = f.parent_id ? PF.list.find(x => x.id === f.parent_id) : null;
      if(rt && rt.type === 'proforma'){
        const ns = f.type === 'acompte' && rt.statut === 'envoyee' ? 'acceptee' : (f.type === 'finale' || f.type === 'simple') ? 'facturee' : null;
        if(ns && ns !== rt.statut){ const { error } = await sb.from('proformas').update({ statut: ns }).eq('id', rt.id); if(!error) rt.statut = ns; }
      }
    }
    if(document.getElementById('pfSheet')) render();
    if(action === 'pdf') pfPdf(saved.id);
    if(action === 'whats') pfWhats(saved.id);
    apres(saved);
  } catch(e){ alert('Enregistrement impossible : ' + (e.message || e)); }
};
// L'écran « C'est fait » : et maintenant, que faire ?
function apres(d, titre){
  const head = document.getElementById('pfHead'), box = document.getElementById('pfStep'); if(!head || !box) return;
  const T = typeDe(d), s = suiteDe(d);
  head.innerHTML = '';
  box.innerHTML = `<div class="ok"><div class="tick">${agIcon('check', 30)}</div><h3 style="margin:0">${E(titre || 'C\'est fait !')}</h3><div style="color:var(--muted)">${E(T.nom)} <b>${E(d.numero)}</b> enregistré${d.type === 'recu' ? '' : 'e'}.</div></div>
    <div class="help"><b>Et maintenant ?</b></div>
    <ol class="tl">${T.apres.map((a, i) => `<li class="${i === 1 ? 'you' : ''}">${E(a)}</li>`).join('')}</ol>
    <button class="btn-primary pfb" onclick="pfPdf(${d.id})">Télécharger le PDF</button>
    <button class="btn-ghost pfb" onclick="pfWhats(${d.id})">Envoyer par WhatsApp</button>
    ${s.btn && d.type === 'proforma' ? '' : ''}
    <button class="btn-ghost pfb" style="min-height:44px;font-size:14px" onclick="agCloseSheet('pfForm');agCloseSheet('pfPay');agCloseSheet('pfRecuL');agCloseSheet('pfAvoir')">Fermer</button>`;
}
window.pfStatut = async function(id, st){
  try { const { error } = await sb.from('proformas').update({ statut: st, updated_at: new Date().toISOString() }).eq('id', id); if(error) throw error; const d = PF.list.find(x => x.id === id); if(d) d.statut = st; render(); if(st === 'acceptee') toast('Le client a dit oui : pense à demander l\'acompte'); } catch(e){ alert('Impossible : ' + (e.message || e)); }
};
window.pfSuppr = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const lies = enfants(d).length;
  const ok = typeof agConfirm === 'function' ? await agConfirm(`Supprimer ${typeDe(d).nom.toLowerCase()} ${d.numero} ?${lies ? `\n\nAttention : ${lies} document${lies > 1 ? 's' : ''} lié${lies > 1 ? 's' : ''} à celui-ci ${lies > 1 ? 'restent' : 'reste'} dans ta liste.` : ''}`) : window.confirm('Supprimer ?');
  if(!ok) return;
  const { error } = await sb.from('proformas').delete().eq('id', id); if(error){ alert('Impossible : ' + error.message); return; }
  PF.list = PF.list.filter(x => x.id !== id); render();
};

// ---------- « J'ai reçu le paiement » : on met la facture à jour et on crée le reçu ----------
const MODES = ['Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Espèces', 'Virement'];
const chipsHtml = (idc, liste, sel, fn) => `<div class="chips" id="${idc}">${liste.map(m => `<button type="button" class="${sel === m ? 'on' : ''}" onclick="${fn}('${m}')">${E(m)}</button>`).join('')}</div>`;
window.fcPayer = function(id){
  css(); agCloseSheet('pfChoix');
  const d = PF.list.find(x => x.id === id); if(!d) return;
  PF.pay = { id, mode: 'Wave', creer: true };
  const r = reste(d);
  agSheet('pfPay', `<div class="pf"><div id="pfHead"></div><div id="pfStep"><h3>J'ai reçu un paiement</h3>
    <div class="help"><b>Le client vient de te payer ?</b> Écris combien et comment. La facture se met à jour toute seule, et tu peux donner un <b>reçu</b> au client : c'est sa preuve de paiement.</div>
    <div class="card2"><b>${E(d.numero)}</b> · ${E((d.client || {}).nom || 'Client')}<div style="color:var(--muted)">Reste à payer : <b>${fmt(r)} F</b></div></div>
    ${inp('pfpMontant', 'Combien a-t-il payé ? (FCFA)', r || '', '', 'number')}
    <label>Comment a-t-il payé ?</label>${chipsHtml('pfModeChips', MODES, 'Wave', 'fcMode')}
    ${inp('pfpDate', 'Le', today(), '', 'date')}
    <label class="ag-check" style="display:flex;gap:10px;align-items:center;margin:12px 0 4px"><input type="checkbox" id="pfpRecu" checked style="width:20px;height:20px;margin:0"> <span>Créer le reçu pour le client</span></label>
    <button class="btn-primary pfb" onclick="fcPayerGo()">Enregistrer le paiement</button></div></div>`);
  const sh = document.getElementById('pfPay'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.fcMode = function(m){ if(PF.pay) PF.pay.mode = m; if(PF.recuL) PF.recuL.mode = m; document.querySelectorAll('#pfModeChips button').forEach(b => b.classList.toggle('on', b.textContent.trim() === m)); };
async function creerRecu(o){
  const an = new Date(o.date).getFullYear(), m = num(o.montant);
  const row = { type: 'recu', numero: numeroSuivant('RC', an), annee: an, client: o.client || {}, objet: o.objet || null, lignes: [{ nom: o.objet || 'Paiement reçu', qte: 1, prix: m }], remise_pct: 0, tva_pct: 0, acompte_pct: 0, total_ht: m, total_tva: 0, total_ttc: m,
    date_emission: o.date, date_paiement: o.date, mode_paiement: o.mode, notes: o.notes || null, statut: 'emis', parent_id: o.parent_id || null, montant_paye: m, emetteur: Object.assign({}, PF.profil) };
  return await insererDoc(row, 'RC');
}
window.fcPayerGo = async function(){
  const d = PF.list.find(x => x.id === (PF.pay || {}).id); if(!d) return;
  const m = num((document.getElementById('pfpMontant') || {}).value), date = (document.getElementById('pfpDate') || {}).value || today();
  if(m <= 0){ alert('Écris le montant que le client a payé.'); return; }
  try {
    const nouveau = num(d.montant_paye) + m, r0 = reste(d), rest = Math.max(0, r0 - m);
    const statut = rest <= 0 ? 'payee' : 'partielle';
    const { error } = await sb.from('proformas').update({ montant_paye: nouveau, statut, date_paiement: date, mode_paiement: PF.pay.mode, updated_at: new Date().toISOString() }).eq('id', d.id);
    if(error) throw error;
    Object.assign(d, { montant_paye: nouveau, statut, date_paiement: date, mode_paiement: PF.pay.mode });
    let recu = null;
    if((document.getElementById('pfpRecu') || {}).checked){
      recu = await creerRecu({ client: d.client, objet: `Paiement de la facture ${d.numero}${d.objet ? ' : ' + d.objet : ''}`, montant: m, date, mode: PF.pay.mode, parent_id: d.id, notes: rest > 0 ? `Reste à payer sur la facture ${d.numero} : ${fmt(rest)} F.` : `La facture ${d.numero} est entièrement payée.` });
    }
    if(document.getElementById('pfSheet')) render();
    if(recu){ const box = document.getElementById('pfStep'), head = document.getElementById('pfHead'); if(box){ if(head) head.innerHTML = ''; apres(recu, 'Paiement enregistré !'); } }
    else { agCloseSheet('pfPay'); toast(rest <= 0 ? 'Facture payée' : 'Paiement enregistré'); }
  } catch(e){ alert('Enregistrement impossible : ' + (e.message || e)); }
};
// Un reçu sans facture (le client a payé directement)
window.fcRecuLibre = function(){
  css(); agCloseSheet('pfChoix');
  PF.recuL = { mode: 'Wave' };
  agSheet('pfRecuL', `<div class="pf"><div id="pfHead"></div><div id="pfStep"><h3>Reçu de paiement</h3>
    <div class="help"><b>Un reçu</b> prouve au client qu'il a payé. Écris qui a payé, combien, et pour quoi.</div>
    ${inp('prlNom', 'Qui a payé ? *', '', 'Ex : Mme Awa Koné')}
    ${inp('prlMontant', 'Combien ? (FCFA) *', '', '', 'number')}
    ${inp('prlObjet', 'Pour quoi ?', '', 'Ex : Séance photo de famille')}
    <label>Comment a-t-il payé ?</label>${chipsHtml('pfModeChips', MODES, 'Wave', 'fcMode')}
    ${inp('prlDate', 'Le', today(), '', 'date')}
    <button class="btn-primary pfb" onclick="fcRecuLibreGo()">Créer le reçu</button></div></div>`);
  const sh = document.getElementById('pfRecuL'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.fcRecuLibreGo = async function(){
  const g = id => nd((document.getElementById(id) || {}).value), nom = g('prlNom'), m = num(g('prlMontant'));
  if(!nom){ alert('Écris le nom de la personne qui a payé.'); return; }
  if(m <= 0){ alert('Écris le montant payé.'); return; }
  try { const recu = await creerRecu({ client: { nom }, objet: g('prlObjet'), montant: m, date: g('prlDate') || today(), mode: (PF.recuL || {}).mode || 'Espèces' }); if(document.getElementById('pfSheet')) render(); apres(recu); } catch(e){ alert('Impossible : ' + (e.message || e)); }
};

// ---------- Un avoir : corriger ou rembourser une facture ----------
window.fcAvoir = function(id){
  css(); agCloseSheet('pfChoix');
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const max = Math.max(0, num(d.total_ttc) - avoirsDe(d.id));
  agSheet('pfAvoir', `<div class="pf"><div id="pfHead"></div><div id="pfStep"><h3>Faire un avoir</h3>
    <div class="help"><b>Un avoir</b> corrige une facture : une erreur, un remboursement, ou une partie de la prestation annulée. Il <b>réduit ce que le client te doit</b>. Tu ne modifies pas la facture d'origine.</div>
    <div class="card2"><b>${E(d.numero)}</b> · ${E((d.client || {}).nom || 'Client')}<div style="color:var(--muted)">Montant de la facture : ${fmt(d.total_ttc)} F · avoir possible jusqu'à ${fmt(max)} F</div></div>
    ${inp('pavMontant', 'Montant de l\'avoir (FCFA)', max || '', '', 'number')}
    <label for="pavMotif">Pourquoi ? *</label><textarea id="pavMotif" rows="2" placeholder="Ex : Remboursement de 2 tirages non livrés"></textarea>
    <button class="btn-primary pfb" onclick="fcAvoirGo(${d.id})">Créer l'avoir</button></div></div>`);
  const sh = document.getElementById('pfAvoir'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.fcAvoirGo = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const m = num((document.getElementById('pavMontant') || {}).value), motif = nd((document.getElementById('pavMotif') || {}).value), max = Math.max(0, num(d.total_ttc) - avoirsDe(d.id));
  if(m <= 0 || m > max){ alert(`Écris un montant entre 1 et ${fmt(max)} F.`); return; }
  if(!motif){ alert('Écris la raison de l\'avoir.'); return; }
  try {
    const tva = num(d.tva_pct), ht = tva ? Math.round(m / (1 + tva / 100)) : m, an = new Date().getFullYear();
    const row = { type: 'avoir', numero: numeroSuivant('AV', an), annee: an, client: d.client, objet: d.objet, lignes: [{ nom: `Avoir sur la facture ${d.numero} : ${motif}`, qte: 1, prix: ht }], remise_pct: 0, tva_pct: tva, acompte_pct: 0, total_ht: ht, total_tva: m - ht, total_ttc: m, date_emission: today(), motif, statut: 'emis', parent_id: d.id, emetteur: Object.assign({}, PF.profil) };
    const av = await insererDoc(row, 'AV');
    if(avoirsDe(d.id) >= num(d.total_ttc)){ const { error } = await sb.from('proformas').update({ statut: 'annulee' }).eq('id', d.id); if(!error) d.statut = 'annulee'; }
    if(document.getElementById('pfSheet')) render();
    apres(av);
  } catch(e){ alert('Impossible : ' + (e.message || e)); }
};

// ---------- Le PDF ----------
function pdfDoc(d){
  if(d.type === 'recu') return pdfRecu(d);
  const lib = window.jspdf && window.jspdf.jsPDF; if(!lib) throw new Error('Le générateur de PDF n\'est pas chargé. Vérifie ta connexion.');
  const doc = new lib({ unit: 'mm', format: 'a4' }), H = window.hzPdf || null, C = H ? H.C : { encre: [19, 21, 15], doux: [58, 61, 50], muted: [92, 95, 84], leger: [168, 171, 157], ligne: [226, 224, 214], fond: [241, 239, 233], olive: [95, 110, 58], surOlive: [250, 249, 246] };
  if(H && H.sombre) H.sombre(doc);
  const em = Object.assign(profilDefaut(), d.emetteur && Object.keys(d.emetteur).length ? d.emetteur : PF.profil || {}), cl = d.client || {};
  const W = 210, M = 14, R = W - M;
  const clean = s => String(s == null ? '' : s).replace(/[   ]/g, ' ').replace(/[—–]/g, '-').replace(/\u2212/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
  const tc = c => doc.setTextColor(c[0], c[1], c[2]), fc = c => doc.setFillColor(c[0], c[1], c[2]), dc = c => doc.setDrawColor(c[0], c[1], c[2]);
  const T = (s, x, y, o) => doc.text(clean(s), x, y, o);
  const c = calc({ lignes: d.lignes, remise_pct: d.remise_pct, tva_pct: d.tva_pct, acompte_pct: d.acompte_pct, deja_paye: d.deja_paye });
  const ty = d.type || 'proforma', TT = TYPES[ty] || TYPES.proforma, fam = FAM(ty), neg = ty === 'avoir' ? '- ' : '';
  let y = 12;
  // En-tête : logo (ou nom), titre à droite
  const lh = H ? H.logo(doc, M, y, 44) : 0;
  if(!lh){ tc(C.encre); doc.setFont('times', 'bold'); doc.setFontSize(18); T(em.nom || 'Henzo Studio', M, y + 8); }
  tc(C.encre); doc.setFont('times', 'bold'); doc.setFontSize(20); T(TT.titre, R, y + 7, { align: 'right' }); if(TT.sous){ doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); tc(C.muted); T(TT.sous, R, y + 12, { align: 'right' }); }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); tc(C.muted);
  T('N° ' + d.numero, R, y + 16, { align: 'right' }); T('Date : ' + dateFr(d.date_emission), R, y + 21, { align: 'right' });
  if(fam === 'proforma' && d.validite) T('Valable jusqu\'au : ' + dateFr(d.validite), R, y + 26, { align: 'right' });
  else if(fam === 'facture' && d.echeance) T('A payer avant le : ' + dateFr(d.echeance), R, y + 26, { align: 'right' });
  else if(d.parent_id && numDe(d.parent_id)) T((ty === 'avoir' ? 'Sur la facture : ' : 'Dossier : ') + numDe(d.parent_id), R, y + 26, { align: 'right' });
  y = 42; dc(C.olive); doc.setLineWidth(0.6); doc.line(M, y, R, y);
  // Bandeau de mention
  const bandeau = fam === 'proforma' ? 'DOCUMENT PROVISOIRE : CECI N\'EST PAS UNE FACTURE DEFINITIVE' : ty === 'avoir' ? 'AVOIR : IL SE DEDUIT DE LA FACTURE ' + (numDe(d.parent_id) || '') : '';
  y += 5;
  if(bandeau){ fc(C.fond); doc.roundedRect(M, y, R - M, 9, 2, 2, 'F'); tc(C.olive); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); T(bandeau, W / 2, y + 6, { align: 'center' }); y += 15; } else y += 4;
  // Émetteur / Client
  const colW = (R - M - 6) / 2;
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
  const lignesT = [['Total HT', fmt(c.ht) + ' F']]; if(c.remise) lignesT.push([Math.abs(num(d.remise_pct) * 100 - Math.round(num(d.remise_pct) * 100)) < 1e-6 ? 'Remise (' + num(d.remise_pct) + ' %)' : 'Remise', '- ' + fmt(c.remise) + ' F']); if(c.remise && c.tvaPct) lignesT.push(['Net HT', fmt(c.net) + ' F']);
  lignesT.push(c.tvaPct ? ['TVA ' + c.tvaPct + ' %', fmt(c.tva) + ' F'] : ['TVA', 'Non applicable']);
  if(neg) lignesT.forEach(l => { if(/^Total HT/.test(l[0])) l[1] = neg + l[1]; });
  if(y + 14 + lignesT.length * 6 + (c.acompte ? 12 : 0) + 60 > 280){ doc.addPage(); y = 18; }
  y += 6; const tx = 118;
  doc.setFontSize(10);
  lignesT.forEach(([a, b]) => { doc.setFont('helvetica', 'normal'); tc(C.doux); T(a, tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T(b, R - 2, y, { align: 'right' }); y += 6; });
  fc(C.olive); doc.roundedRect(tx - 3, y - 1, R - tx + 3, 10, 2, 2, 'F'); tc(C.surOlive); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
  T(ty === 'avoir' ? 'TOTAL DE L\'AVOIR' : fam === 'facture' && c.deja ? 'TOTAL' : c.tvaPct ? 'TOTAL TTC' : 'TOTAL A PAYER', tx, y + 5.8); T(neg + fmt(c.ttc) + ' FCFA', R - 2, y + 5.8, { align: 'right' }); y += 14;
  if(fam === 'facture' && c.deja){ doc.setFontSize(9.5); tc(C.doux); doc.setFont('helvetica', 'normal'); T('Acompte déjà payé', tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T('- ' + fmt(c.deja) + ' F', R - 2, y, { align: 'right' }); y += 7; fc(C.olive); doc.roundedRect(tx - 3, y - 4, R - tx + 3, 10, 2, 2, 'F'); tc(C.surOlive); doc.setFontSize(11); T('RESTE A PAYER', tx, y + 2.6); T(fmt(c.aPayer) + ' FCFA', R - 2, y + 2.6, { align: 'right' }); y += 12; }
  if(fam === 'proforma' && c.acompte){ doc.setFontSize(9.5); tc(C.doux); doc.setFont('helvetica', 'normal'); T('Acompte à la commande (' + num(d.acompte_pct) + ' %)', tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T(fmt(c.acompte) + ' F', R - 2, y, { align: 'right' }); y += 5.5; doc.setFont('helvetica', 'normal'); tc(C.doux); T('Solde', tx, y); doc.setFont('helvetica', 'bold'); tc(C.encre); T(fmt(c.solde) + ' F', R - 2, y, { align: 'right' }); y += 6; }
  // Montant en lettres
  const lettres = enLettres(fam === 'facture' && c.deja ? c.aPayer : c.ttc); const L1 = (fam === 'proforma' ? 'Arrêtée la présente facture pro forma à la somme de : ' : ty === 'avoir' ? 'Arrêté le présent avoir à la somme de : ' : 'Arrêtée la présente facture à la somme de : ') + lettres.charAt(0).toUpperCase() + lettres.slice(1) + ' francs CFA' + (c.tvaPct ? ' TTC.' : '.');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); tc(C.doux);
  const pl = doc.splitTextToSize(clean(L1), R - M); if(y + pl.length * 4.5 + 70 > 285){ doc.addPage(); y = 18; } y += 2; pl.forEach(p => { T(p, M, y); y += 4.5; }); y += 3;
  const para = (titre, texte) => { if(!String(texte || '').trim()) return; if(y + 22 > 275){ doc.addPage(); y = 18; } tc(C.muted); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); T(titre.toUpperCase(), M, y); y += 4.5; tc(C.encre); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.splitTextToSize(clean(texte), R - M).forEach(p => { if(y > 280){ doc.addPage(); y = 18; } T(p, M, y); y += 4.5; }); y += 3; };
  if(ty === 'avoir') para('Motif', d.motif);
  if(ty !== 'avoir' && d.pub_niveau) para('Autorisation de publication', 'Autorisation de publication : ' + (typeof pubLabel === 'function' ? pubLabel(d.pub_niveau) : d.pub_niveau));
  if(ty !== 'avoir'){ para('Conditions de paiement', d.conditions); para('Moyens de paiement', em.paiement); } para('Notes', d.notes);
  if(fam === 'proforma' && d.validite) para('Validité', 'Cette offre est valable jusqu\'au ' + dateFr(d.validite) + '. Les prix et disponibilités ne sont plus garantis après cette date.');
  // Mention légale
  const mention = 'FACTURE PRO FORMA : document provisoire établi à titre indicatif. Il ne constitue pas une facture définitive, n\'est pas un titre de paiement et n\'ouvre pas droit à déduction de TVA. Une facture définitive sera établie pour la prestation réalisée ou le paiement reçu.';
  if(fam === 'proforma'){
    const mp = doc.splitTextToSize(clean(mention), R - M - 8); if(y + mp.length * 4.2 + 10 > 285){ doc.addPage(); y = 18; }
    fc(C.fond); doc.roundedRect(M, y, R - M, mp.length * 4.2 + 6, 2, 2, 'F'); tc(C.doux); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); mp.forEach((p, k) => T(p, M + 4, y + 5.2 + k * 4.2));
  }
  // Pied de page + numéros
  const n = doc.getNumberOfPages();
  for(let i = 1; i <= n; i++){
    doc.setPage(i); dc(C.ligne); doc.setLineWidth(0.3); doc.line(M, 287, R, 287);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); tc(C.muted);
    T([em.nom, em.ncc && 'NCC ' + em.ncc, em.rccm && 'RCCM ' + em.rccm, em.pied].filter(Boolean).join('  ·  '), M, 291);
    T(TT.nom + ' ' + d.numero + '  ·  Page ' + i + '/' + n, R, 291, { align: 'right' });
  }
  return doc;
}

// Le reçu de paiement : une page simple et claire
function pdfRecu(d){
  const lib = window.jspdf && window.jspdf.jsPDF; if(!lib) throw new Error('Le générateur de PDF n\'est pas chargé. Vérifie ta connexion.');
  const doc = new lib({ unit: 'mm', format: 'a4' }), H = window.hzPdf || null, C = H ? H.C : { encre: [19, 21, 15], doux: [58, 61, 50], muted: [92, 95, 84], ligne: [226, 224, 214], fond: [241, 239, 233], olive: [95, 110, 58], surOlive: [250, 249, 246] };
  if(H && H.sombre) H.sombre(doc);
  const em = Object.assign(profilDefaut(), d.emetteur && Object.keys(d.emetteur).length ? d.emetteur : PF.profil || {}), cl = d.client || {};
  const W = 210, M = 14, R = W - M, m = num(d.total_ttc);
  const clean = s => String(s == null ? '' : s).replace(/[   ]/g, ' ').replace(/[—–]/g, '-').replace(/\u2212/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
  const tc = c => doc.setTextColor(c[0], c[1], c[2]), fc = c => doc.setFillColor(c[0], c[1], c[2]), dc = c => doc.setDrawColor(c[0], c[1], c[2]);
  const T = (s, x, y, o) => doc.text(clean(s), x, y, o);
  let y = 12;
  const lh = H ? H.logo(doc, M, y, 44) : 0;
  if(!lh){ tc(C.encre); doc.setFont('times', 'bold'); doc.setFontSize(18); T(em.nom || 'Henzo Studio', M, y + 8); }
  tc(C.encre); doc.setFont('times', 'bold'); doc.setFontSize(20); T('REÇU DE PAIEMENT', R, y + 7, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); tc(C.muted); T('N° ' + d.numero, R, y + 14, { align: 'right' }); T('Date : ' + dateFr(d.date_paiement || d.date_emission), R, y + 19.5, { align: 'right' });
  y = 42; dc(C.olive); doc.setLineWidth(0.6); doc.line(M, y, R, y);
  y += 12;
  const ligne = (label, val) => { if(!String(val || '').trim()) return; tc(C.muted); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); T(label.toUpperCase(), M, y); y += 5; tc(C.encre); doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.splitTextToSize(clean(val), R - M).forEach(p => { T(p, M, y); y += 5.2; }); y += 4; };
  ligne('Reçu de', [cl.nom, cl.adresse].filter(Boolean).join(' - '));
  fc(C.fond); doc.roundedRect(M, y - 2, R - M, 24, 3, 3, 'F'); tc(C.muted); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); T('LA SOMME DE', M + 5, y + 4);
  tc(C.olive); doc.setFont('times', 'bold'); doc.setFontSize(20); T(fmt(m) + ' FCFA', M + 5, y + 14);
  const lt = enLettres(m); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); tc(C.doux); T(lt.charAt(0).toUpperCase() + lt.slice(1) + ' francs CFA', M + 5, y + 20);
  y += 32;
  ligne('Pour', d.objet); ligne('Mode de paiement', d.mode_paiement); ligne('Date du paiement', dateFr(d.date_paiement || d.date_emission)); if(d.parent_id && numDe(d.parent_id)) ligne('Facture concernée', numDe(d.parent_id)); ligne('Remarque', d.notes);
  y = Math.max(y + 6, 150);
  tc(C.muted); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); T('POUR ACQUIT', R - 70, y); dc(C.ligne); doc.setLineWidth(0.3); doc.line(R - 70, y + 22, R, y + 22);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); tc(C.doux); T([em.nom, em.dirigeant].filter(Boolean).join(' - '), R - 70, y + 27);
  [[em.adresse, em.ville].filter(Boolean).join(', '), em.tel, em.ncc && 'NCC ' + em.ncc].filter(Boolean).forEach((l, i) => { doc.setFontSize(8.5); tc(C.muted); T(l, M, y + 4 + i * 4.6); });
  dc(C.ligne); doc.setLineWidth(0.3); doc.line(M, 287, R, 287);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); tc(C.muted); T([em.nom, em.ncc && 'NCC ' + em.ncc, em.rccm && 'RCCM ' + em.rccm, em.pied].filter(Boolean).join('  ·  '), M, 291); T('Reçu ' + d.numero, R, 291, { align: 'right' });
  return doc;
}
const FICHIER = { proforma: 'Devis-Pro-forma', acompte: 'Facture-acompte', finale: 'Facture', simple: 'Facture', recu: 'Recu', avoir: 'Avoir' };
window.pfPdf = function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  try { pdfDoc(d).save((FICHIER[d.type || 'proforma'] || 'Document') + '-' + d.numero + '.pdf'); } catch(e){ alert('PDF impossible : ' + (e.message || e)); }
};
// Envoyer : sur téléphone, le PDF part directement dans WhatsApp (ou une autre appli) ; sur ordinateur, on télécharge le PDF
// et on ouvre WhatsApp avec le message déjà écrit (il ne reste qu'à joindre le PDF).
window.pfWhats = async function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  const em = Object.assign(profilDefaut(), d.emetteur && Object.keys(d.emetteur).length ? d.emetteur : PF.profil || {}), cl = d.client || {}, ty = d.type || 'proforma', hello = `Bonjour${cl.contact ? ' ' + cl.contact : ''},\n`;
  const obj = d.objet ? ' pour « ' + d.objet + ' »' : '';
  const corps = ty === 'proforma' ? `Voici la facture pro forma ${d.numero}${obj} : ${fmt(d.total_ttc)} FCFA${num(d.acompte_pct) ? ', avec un acompte de ' + fmt(Math.round(num(d.total_ttc) * num(d.acompte_pct) / 100)) + ' FCFA à la commande' : ''}.\n${d.validite ? 'Elle est valable jusqu\'au ' + dateFr(d.validite) + '.\n' : ''}Dès votre accord, je vous confirme la date.`
    : ty === 'recu' ? `Voici votre reçu ${d.numero} pour votre paiement de ${fmt(d.total_ttc)} FCFA${d.mode_paiement ? ' (' + d.mode_paiement + ')' : ''}.\nMerci pour votre confiance !`
    : ty === 'avoir' ? `Voici l'avoir ${d.numero} de ${fmt(d.total_ttc)} FCFA sur la facture ${numDe(d.parent_id)}.\nIl vient en déduction de ce que vous me devez.`
    : `Voici ${ty === 'acompte' ? 'la facture d\'acompte' : 'la facture'} ${d.numero}${obj} : ${fmt(reste(d) || d.total_ttc)} FCFA à régler${d.echeance ? ' avant le ' + dateFr(d.echeance) : ''}.\n${em.paiement ? 'Paiement : ' + em.paiement + '\n' : ''}Merci !`;
  const texte = hello + corps + '\n' + (em.nom || '');
  try {
    const doc = pdfDoc(d), blob = doc.output('blob'), name = (FICHIER[ty] || 'Document') + '-' + d.numero + '.pdf', file = new File([blob], name, { type: 'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files: [file] })){ await navigator.share({ files: [file], title: typeDe(d).nom + ' ' + d.numero, text: texte }); return; }
    doc.save(name);
    const tel = String(cl.tel || '').replace(/\D/g, ''), n = tel.length === 10 ? '225' + tel : tel;
    window.open('https://wa.me/' + n + '?text=' + encodeURIComponent(texte), '_blank');
    toast('PDF téléchargé : joins-le à ton message WhatsApp');
  } catch(e){ if(e && e.name === 'AbortError') return; alert('Envoi impossible : ' + (e.message || e)); }
};
window.pfPartager = window.pfWhats;


// ---------- Créer la séance à partir d'une pro forma acceptée ----------
// Le lien pro forma > séance est gardé dans les réglages (pf_seances) : aucun changement de base de données.
let LIENS = {}; try { LIENS = JSON.parse(lsGet('pf_seances') || '{}') || {}; } catch(e){ LIENS = {}; }
let SEA_EN_COURS = null;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const sansAccent = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function seanceLiee(d){
  const r = racine(d) || d, id = LIENS[r.id]; if(typeof shoots === 'undefined') return null;
  const lie = id != null ? shoots.find(x => String(x.id) === String(id)) : null; if(lie) return lie;
  // séance créée autrement (ex : par le Conseiller) : on la retrouve par le numéro du document dans ses notes
  const nums = PF.list.filter(x => (racine(x) || x).id === r.id).map(x => x.numero).filter(Boolean);
  return shoots.find(x => !/annul/i.test(x.status || '') && nums.some(n => String(x.notes || '').includes(n))) || null;
}
async function garderLiens(){
  lsSet('pf_seances', JSON.stringify(LIENS));
  try {
    const id = await userId(); if(!id) return;
    const { data, error: e1 } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle(); if(e1) return;
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, { pf_seances: LIENS });
    if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
    else await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
  } catch(e){}   // silencieux : la copie locale reste
}
async function chargerLiens(){
  try {
    const id = await userId(); if(!id) return;
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle();
    const p = data && data.user_preferences && data.user_preferences.pf_seances;
    if(p && typeof p === 'object'){ LIENS = Object.assign({}, p, LIENS); lsSet('pf_seances', JSON.stringify(LIENS)); }
  } catch(e){}
}
// Devine la date et l'heure dans le texte : « vendredi 18 décembre 2026, de 18h à 22h »
function dateDe(txt, ref){
  const t = sansAccent(txt), m = t.match(/(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?:\s+(\d{4}))?/);
  if(!m) return '';
  const mois = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'].indexOf(m[2]);
  let an = m[3] ? Number(m[3]) : new Date(ref || Date.now()).getFullYear();
  if(!m[3] && new Date(an, mois, Number(m[1]), 23, 59) < new Date()) an++;
  const h = t.match(/(\d{1,2})\s*h\s*(\d{2})?/), hh = h ? Math.min(23, Number(h[1])) : 9, mm = h && h[2] ? Math.min(59, Number(h[2])) : 0;
  const p = n => String(n).padStart(2, '0');
  return an + '-' + p(mois + 1) + '-' + p(Number(m[1])) + 'T' + p(hh) + ':' + p(mm);
}
function lieuDe(txt){
  const m = String(txt || '').match(/\b(?:au|aux|à la|à l['’]|à|chez|dans)\s+((?:le |la |les |l['’])?[A-ZÉÈÀ][\wÉéèêëàâîïôûç'’-]*(?:\s+[A-ZÉÈÀ][\wÉéèêëàâîïôûç'’-]*)*)/);
  return m ? m[1].trim() : '';
}
function typeDeSeance(txt){
  const t = sansAccent(txt);
  if(/mariage/.test(t)) return ['Mariage', ''];
  if(/\bdot\b/.test(t)) return ['Dot', ''];
  if(/studio/.test(t)) return ['Shooting Studio', ''];
  if(/exterieur|plein air/.test(t)) return ['Shoot Extérieur', ''];
  if(/gala|diner|soiree|conference|seminaire|inauguration|evenement|couverture/.test(t)) return ['Autre', 'Événement'];
  return ['Autre', ''];
}
function clientDeDoc(d){
  if(typeof clients === 'undefined') return null; const c = d.client || {};
  const nom = sansAccent(c.nom).replace(/\s+/g, ' ').trim(), tel = String(c.tel || '').replace(/\D/g, '').slice(-8);
  return clients.find(x => nom && sansAccent(x.name).replace(/\s+/g, ' ').trim() === nom) || clients.find(x => tel.length >= 8 && String(x.phone || x.tel || '').replace(/\D/g, '').slice(-8) === tel) || null;
}
window.fcCreerSeance = function(id){
  const d = PF.list.find(x => x.id === id); if(!d) return;
  if(typeof openShootModal !== 'function'){ toast('Ouvre l\'onglet Séances puis réessaie'); return; }
  const rt = racine(d) || d, c = d.client || {}, ex = clientDeDoc(d);
  agCloseSheet('pfSheet');
  openShootModal();
  const set = (i, v) => { const e = document.getElementById(i); if(e) e.value = v; };
  const sel = document.getElementById('shootClient');
  if(sel){
    if(ex){ sel.value = ex.id; }
    else if(c.nom){
      sel.value = '__new__'; if(typeof onShootClientChange === 'function') onShootClientChange();
      set('shootNewClientName', c.nom); set('shootNewClientPhone', c.tel || '');
    }
  }
  const [ty, cu] = typeDeSeance(rt.objet);
  set('shootType', ty); if(typeof onShootTypeChange === 'function') onShootTypeChange(); set('shootCustomType', cu);
  const dt = dateDe(rt.objet, rt.date_emission); if(dt) set('shootDate', dt);
  set('shootLocation', lieuDe(rt.objet));
  set('shootPrice', Math.round(num(rt.total_ttc)) || '');
  set('shootNotes', (rt.objet ? rt.objet + '\n' : '') + 'Pro forma ' + rt.numero);
  SEA_EN_COURS = rt.id;
  toast(dt ? 'Séance préremplie : vérifie puis enregistre' : 'Séance préremplie : choisis la date puis enregistre');
};
window.fcVoirSeance = function(id){
  const d = PF.list.find(x => x.id === id), sc = d && seanceLiee(d);
  if(!sc){ toast('Séance introuvable : elle a peut-être été supprimée'); const r = d && (racine(d) || d); if(r){ delete LIENS[r.id]; garderLiens(); render(); } return; }
  agCloseSheet('pfSheet'); if(typeof openShootModal === 'function') openShootModal(sc.id);
};
// Quand la séance préparée est enregistrée, on garde le lien ; si on ferme sans enregistrer, on l'oublie.
const _save = window.saveShoot, _close = window.closeShootModal;
if(typeof _save === 'function') window.saveShoot = async function(){
  const pend = SEA_EN_COURS, r = await _save.apply(this, arguments);
  if(pend != null && r && r.id != null){ SEA_EN_COURS = null; LIENS[pend] = r.id; garderLiens(); toast('Séance créée et reliée à la pro forma'); }
  return r;
};
const _open = window.openShootModal;
if(typeof _open === 'function') window.openShootModal = function(){ SEA_EN_COURS = null; return _open.apply(this, arguments); };
if(typeof _close === 'function') window.closeShootModal = function(){ SEA_EN_COURS = null; return _close.apply(this, arguments); };

chargerLiens();
window.PF = PF; window.pfCharger = loadList; window.pfEnLettres = enLettres; window.pfPdfDoc = pdfDoc;
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'factures', s: 'Argent', t: 'Factures : pro forma, acompte, facture finale, reçu, avoir', q: 'Un seul endroit pour tous tes documents, avec un guide à chaque étape : « Où en es-tu avec ton client ? » choisit le bon document. La chaîne se fait en un clic, le paiement met la facture à jour et crée le reçu.', ou: 'Menu > Factures', m: 'facture pro forma proforma acompte reçu avoir paiement client NCC RCCM', go: ['pfOuvrir', []] });
})();
