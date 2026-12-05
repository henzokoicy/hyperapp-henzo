// ============================================================
// SANTE.JS - Santé de l'entreprise : radar des risques, note sur 100, mur des témoignages
// ------------------------------------------------------------
// - Radar des risques : séances proches sans contrat signé ou sans acompte, impayés anciens,
//   journée surchargée, double sauvegarde des photos après une séance, sauvegarde de l'app trop
//   ancienne, demandes de réservation sans réponse. Urgent ou à surveiller, avec l'action.
// - Note de santé : score sur 100 en 4 parties (ventes, clients, image, organisation),
//   une seule action pour monter dans chaque partie, historique par mois.
// - Mur des témoignages : avis gardés, demande d'avis après une séance (WhatsApp, dans mon ton),
//   visuel de l'avis (atelier Créations).
// Aucune table créée : tout est lu dans les données existantes ; les avis, demandes et pointages
// sont gardés dans user_preferences (temoignages, avis_demandes, radar_ok, sante_hist) + copie locale.
// Entrées : window.agSante.ouvrir(), .radar(), .note(), .temoignages() ; calculs purs : risques(ctx), note(ctx).
// ============================================================
(function(){
'use strict';
const CLE = 'hz_sante';
const E = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const ic = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 16) : '');
const JOUR = 864e5;
const F = n => new Intl.NumberFormat('fr-FR').format(Math.round(n)) + ' F';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

// ---------- Données gardées ----------
let S = null, timer = null;
function lire(){
  if(S) return S;
  let l = null; try { l = JSON.parse(localStorage.getItem(CLE) || 'null'); } catch(e){}
  S = Object.assign({ tem: [], dem: {}, ok: {}, hist: {} }, l && typeof l === 'object' ? l : {});
  return S;
}
async function envoyerPrefs(patch){
  try {
    if(typeof sb === 'undefined') return false;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return false;
    const { data, error: e1 } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', u.user.id).maybeSingle(); if(e1) return false;
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, patch);
    const { error } = data ? await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id) : await sb.from('user_settings').upsert({ user_id: u.user.id, user_preferences: prefs }, { onConflict: 'user_id' });
    return !error;
  } catch(e){ return false; }   // silencieux : la copie locale reste, pas de fenêtre d'erreur pour une sauvegarde automatique
}
function garder(){
  try { localStorage.setItem(CLE, JSON.stringify(lire())); } catch(e){}
  clearTimeout(timer);
  timer = setTimeout(() => { const s = lire(); envoyerPrefs({ temoignages: s.tem, avis_demandes: s.dem, radar_ok: s.ok, sante_hist: s.hist }); }, 1000);
}
async function chargerCompte(){
  try {
    if(localStorage.getItem(CLE) || typeof sb === 'undefined') return;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return;
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', u.user.id).maybeSingle();
    const p = data && data.user_preferences || {}; const s = lire();
    if(Array.isArray(p.temoignages)) s.tem = p.temoignages;
    if(p.avis_demandes && typeof p.avis_demandes === 'object') s.dem = p.avis_demandes;
    if(p.radar_ok && typeof p.radar_ok === 'object') s.ok = p.radar_ok;
    if(p.sante_hist && typeof p.sante_hist === 'object') s.hist = p.sante_hist;
    if(p.temoignages || p.avis_demandes || p.radar_ok || p.sante_hist) garder();
  } catch(e){}
}

// ---------- Radar des risques (calcul pur) ----------
// ctx : { now, shoots, clients, contrats, derniereSauvegarde (Date|null|undefined si inconnue), resas, ok }
const jourStr = d => new Date(d).toISOString().slice(0, 10);
function nomClient(ctx, s){ const c = (ctx.clients || []).find(x => String(x.id) === String(s.client_id)); return c ? c.name : 'Séance'; }
function quand(j){ return j <= 0 ? 'aujourd\'hui' : j === 1 ? 'demain' : 'dans ' + j + ' jours'; }
function risques(ctx){
  const now = ctx.now || new Date(), debut = new Date(now); debut.setHours(0, 0, 0, 0);
  const valides = (ctx.shoots || []).filter(s => s && s.date && !/annul/i.test(s.status || ''));
  const out = [];
  const jours = s => Math.round((new Date(String(s.date).slice(0, 10) + 'T00:00:00') - debut) / JOUR);
  const prochaines = valides.filter(s => { const j = jours(s); return j >= 0 && j <= 14; });
  const contrats = ctx.contrats;
  prochaines.forEach(s => {
    const j = jours(s), nom = nomClient(ctx, s), prix = Number(s.price) || 0, recu = Number(s.montant_recu) || 0;
    if(Array.isArray(contrats) && !contrats.some(c => String(c.shoot_id) === String(s.id) && c.statut === 'signe'))
      out.push({ id: 'ct' + s.id, niveau: j <= 3 ? 'urgent' : 'attention', titre: nom + ' : pas de contrat signé', detail: 'Séance ' + quand(j) + '. Ta règle : contrat signé avant la séance.', action: 'Ouvrir les contrats', go: 'contrats', cat: 'orga' });
    if(prix > 0 && recu <= 0)
      out.push({ id: 'ac' + s.id, niveau: j <= 3 ? 'urgent' : 'attention', titre: nom + ' : aucun acompte reçu', detail: 'Séance ' + quand(j) + ' pour ' + F(prix) + '. Ta règle : acompte avant la séance.', action: 'Voir la séance', go: 'photo', cat: 'orga' });
  });
  // Impayés anciens
  valides.forEach(s => {
    const j = -jours(s), prix = Number(s.price) || 0, recu = Number(s.montant_recu) || 0;
    if(j > 7 && j <= 120 && prix - recu > 0)
      out.push({ id: 'im' + s.id, niveau: 'attention', titre: nomClient(ctx, s) + ' : ' + F(prix - recu) + ' restent à payer', detail: 'Séance faite il y a ' + j + ' jours. Une seule relance polie.', action: 'Voir la séance', go: 'photo', cat: 'ventes' });
  });
  // Journée surchargée
  const parJour = {}; prochaines.forEach(s => { const k = String(s.date).slice(0, 10); (parJour[k] = parJour[k] || []).push(s); });
  Object.keys(parJour).forEach(k => { if(parJour[k].length >= 3){ const j = Math.round((new Date(k + 'T00:00:00') - debut) / JOUR); out.push({ id: 'ch' + k, niveau: 'attention', titre: parJour[k].length + ' séances le même jour', detail: new Date(k + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' (' + quand(j) + '). Risque de retard et de fatigue.', action: 'Voir les séances', go: 'photo', cat: 'orga' }); } });
  // Double sauvegarde des photos après une séance (5 derniers jours)
  valides.forEach(s => {
    const j = -jours(s);
    if(j >= 0 && j <= 5 && !(ctx.ok || {})[s.id] && jours(s) <= 0)
      out.push({ id: 'ds' + s.id, niveau: j >= 2 ? 'urgent' : 'attention', titre: nomClient(ctx, s) + ' : photos en double sauvegarde ?', detail: 'Séance ' + (j === 0 ? 'aujourd\'hui' : 'il y a ' + j + ' jour' + (j > 1 ? 's' : '')) + '. Deux copies à deux endroits avant d\'effacer la carte.', action: 'C\'est fait', fait: String(s.id), cat: 'orga' });
  });
  // Sauvegarde de l'app
  if(ctx.derniereSauvegarde !== undefined){
    const d = ctx.derniereSauvegarde ? Math.floor((now - new Date(ctx.derniereSauvegarde)) / JOUR) : null;
    if(d === null) out.push({ id: 'sv', niveau: 'attention', titre: 'Aucune sauvegarde de l\'app', detail: 'Fais une sauvegarde de tes données.', action: 'Mes données', go: 'data', cat: 'orga' });
    else if(d > 14) out.push({ id: 'sv', niveau: 'attention', titre: 'Dernière sauvegarde de l\'app : il y a ' + d + ' jours', detail: 'Fais une sauvegarde de tes données.', action: 'Mes données', go: 'data', cat: 'orga' });
  }
  // Demandes sans réponse
  (ctx.resas || []).filter(r => r.status === 'nouvelle' && r.created_at).forEach(r => {
    const d = Math.floor((now - new Date(r.created_at)) / JOUR);
    if(d >= 2) out.push({ id: 'rs' + r.id, niveau: d >= 4 ? 'urgent' : 'attention', titre: 'Demande de réservation sans réponse', detail: 'Elle date de ' + d + ' jours. Réponds vite, un client qui attend part ailleurs.', action: 'Voir les demandes', go: 'notifs', cat: 'clients' });
  });
  const ordre = { urgent: 0, attention: 1 };
  return out.sort((a, b) => ordre[a.niveau] - ordre[b.niveau]);
}

// ---------- Note de santé (calcul pur) ----------
// ctx : comme risques + { croi (résultat de hzCroissanceCalculer), tonFait, communiques[], temoignages[] }
function note(ctx){
  const r = ctx.croi || { seances: { v: 0, avant: 0 }, ca: { v: 0, avant: 0, encaisse: 0 }, gainMoyen: { v: null }, reviennent: { pct: null }, devis: { pct: null }, demandes: { n: 0, jours: null } };
  const R = risques(ctx), now = ctx.now || new Date();
  const part = (nom, pts, cands) => { cands = cands.filter(c => c.manque > 0).sort((a, b) => b.manque - a.manque); return { nom, pts: Math.max(0, Math.min(25, Math.round(pts))), action: cands[0] || null }; };
  // Ventes
  const sv = r.seances.v, sa = r.seances.avant;
  const pSeances = sv <= 0 ? 0 : sa <= 0 ? 10 : Math.min(10, 10 * sv / sa);
  const pEnc = r.ca.v > 0 ? Math.min(10, 10 * r.ca.encaisse / r.ca.v) : 0;
  const pGain = r.gainMoyen.v > 0 ? 5 : 0;
  const ventes = part('Ventes', pSeances + pEnc + pGain, [
    { manque: 10 - pSeances, t: sv <= 0 ? 'Aucune séance ce mois : lance une promo de grand événement ou relance tes clients fidèles.' : 'Vise autant de séances que le mois dernier (' + sa + ').', go: 'relances' },
    { manque: 10 - pEnc, t: 'Encaisse ce qui reste à payer : ' + F(Math.max(0, r.ca.v - r.ca.encaisse)) + ' ce mois.', go: 'photo' },
    { manque: 5 - pGain, t: 'Propose un album ou un tirage pour augmenter le gain par client.', go: 'tarifs' }]);
  // Clients
  const pRev = r.reviennent.pct == null ? 0 : Math.min(10, 10 * r.reviennent.pct / 30);
  const pDev = r.devis.pct == null ? 3 : 8 * r.devis.pct / 100;
  const dn = r.demandes.n, dj = r.demandes.jours || 0;
  const pDem = dn === 0 ? 7 : dj <= 1 ? 5 : dj <= 3 ? 3 : 0;
  const clientsP = part('Clients', pRev + pDev + pDem, [
    { manque: 10 - pRev, t: 'Fais revenir un client : 30 % de clients qui reviennent est un bon objectif.', go: 'relances' },
    { manque: 8 - pDev, t: 'Améliore tes devis : plus de valeur et un seul prochain pas clair.', go: 'tarifs' },
    { manque: 7 - pDem, t: 'Réponds aux demandes de réservation en attente.', go: 'notifs' }]);
  // Image
  const tem = (ctx.temoignages || []).length, com = ctx.communiques || [];
  const finMois = com.some(c => /^Fin de /.test(c.titre || '') && (now - new Date(c.date)) < 35 * JOUR);
  const pTon = ctx.tonFait ? 8 : 0, pFin = finMois ? 6 : 0, pTem = Math.min(6, 2 * tem), pCom = com.length ? 5 : 0;
  const image = part('Image', pTon + pFin + pTem + pCom, [
    { manque: 8 - pTon, t: 'Réponds aux 5 questions de « Mon ton de marque » (1 minute).', go: 'communication' },
    { manque: 6 - pFin, t: 'Publie ton merci de fin de mois (visuel + message).', go: 'communication' },
    { manque: 6 - pTem, t: 'Garde 3 avis clients sur ton mur des témoignages.', go: 'temoignages' },
    { manque: 5 - pCom, t: 'Enregistre un premier message dans « Mes communiqués ».', go: 'communication' }]);
  // Organisation
  const urg = R.filter(x => x.niveau === 'urgent').length, att = R.filter(x => x.niveau === 'attention').length;
  const orga = part('Organisation', 25 - 6 * urg - 3 * att, [{ manque: 6 * urg + 3 * att, t: R[0] ? R[0].titre + '.' : '', go: 'radar' }]);
  const parts = [ventes, clientsP, image, orga];
  return { total: parts.reduce((a, p) => a + p.pts, 0), parts, alertes: R.length, urgentes: urg };
}

// ---------- Chargement des données ----------
let CH = { contrats: undefined, derniere: undefined, resas: [], devis: [], t: 0, enCours: false };
async function charger(force){
  if(CH.enCours || typeof sb === 'undefined') return;
  if(!force && Date.now() - CH.t < 3e5 && CH.contrats !== undefined) return;
  CH.enCours = true;
  try { const r = await sb.from('contrats').select('id,shoot_id,statut'); if(!r.error) CH.contrats = r.data || []; } catch(e){}
  try { const r = await sb.from('app_backups').select('id,created_at').order('created_at', { ascending: false }).limit(1); if(!r.error) CH.derniere = r.data && r.data[0] ? r.data[0].created_at : null; } catch(e){}
  try { const r = await sb.from('reservations').select('id,status,created_at'); if(!r.error) CH.resas = r.data || []; } catch(e){}
  try { const r = await sb.from('devis').select('id,status'); if(!r.error) CH.devis = r.data || []; } catch(e){}
  if(CH.contrats === undefined) CH.contrats = null;   // lecture impossible : on ne vérifie pas les contrats, et on ne réessaie pas en boucle
  CH.t = Date.now(); CH.enCours = false;
}
function contexte(){
  const s = lire(), now = new Date();
  let communiques = []; try { communiques = JSON.parse(localStorage.getItem('hz_communiques') || '[]') || []; } catch(e){}
  const ton = window.TON_HENZO ? window.TON_HENZO() : { fait: false };
  const ctx = { now, shoots: typeof shoots !== 'undefined' ? shoots : [], clients: typeof clients !== 'undefined' ? clients : [], contrats: CH.contrats, derniereSauvegarde: CH.derniere, resas: CH.resas, ok: s.ok, tonFait: !!ton.fait, communiques, temoignages: s.tem };
  try { if(typeof window.hzCroissanceCalculer === 'function') ctx.croi = window.hzCroissanceCalculer({ now, shoots: ctx.shoots, clients: ctx.clients, devis: CH.devis, resas: CH.resas }); } catch(e){}
  return ctx;
}

// ---------- Affichage ----------
const CSS = '<style>'
  + '.sn-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;margin-bottom:10px}'
  + '.sn-row{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;text-align:left;padding:10px 12px;border:1px solid var(--border);border-radius:14px;background:var(--card);color:inherit;margin-bottom:8px}'
  + '.sn-row .n{flex:1;min-width:0}.sn-row b{display:block;font-size:15px}.sn-row small{font-size:12px;color:var(--muted)}'
  + '.sn-sub{font-size:13px;color:var(--muted);margin:2px 0 10px}'
  + '.sn-big{text-align:center;padding:18px 14px}.sn-big .v{font-size:48px;font-weight:800;letter-spacing:-1px;line-height:1}.sn-big .v small{font-size:20px;color:var(--muted);font-weight:600}'
  + '.sn-bar{height:8px;background:var(--border);border-radius:4px;overflow:hidden;margin:6px 0 4px}.sn-bar i{display:block;height:100%;background:var(--accent);border-radius:4px}'
  + '.sn-btn{width:100%;min-height:46px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700;margin-top:8px}'
  + '.sn-btn.p{background:var(--accent);color:var(--on-accent,#000);border:0}'
  + '.sn-back{width:auto;min-height:40px;padding:0 12px;border:1px solid var(--border);border-radius:10px;background:transparent;color:inherit;font-weight:600;margin-bottom:10px}'
  + '.sn-pill{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;margin-right:6px}.sn-pill.u{background:#e0645c;color:#fff}.sn-pill.a{background:color-mix(in srgb,var(--accent) 22%,transparent)}'
  + '.sn-in{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;font-size:15px;margin:4px 0 8px}textarea.sn-in{min-height:110px}'
  + '.sn-lab{font-size:13px;font-weight:700;display:block;margin-top:4px}.sn-h{font-size:14px;font-weight:800;margin:14px 0 6px}'
  + '#agSante .iac-fill{display:none !important}'
  + '</style>';
let VUE = 'accueil', CTX = null;
const racine = () => document.getElementById('snCorps');
const retour = (v, t) => `<button class="sn-back" data-go="${v}">${t || 'Retour'}</button>`;
function dessiner(){
  const r = racine(); if(!r) return; CTX = contexte();
  r.innerHTML = CSS + ({ accueil: vueAccueil, radar: vueRadar, note: vueNote, tem: vueTem }[VUE] || vueAccueil)();
  r.scrollTop = 0;
}
function vueAccueil(){
  const N = note(CTX), R = risques(CTX), u = R.filter(x => x.niveau === 'urgent').length;
  enregistrerHist(N.total);
  return `<h3>Santé de l'entreprise</h3><div class="sn-sub">Voir venir les problèmes, et savoir où progresser.</div>
  <div class="sn-card sn-big"><div class="v">${N.total}<small> / 100</small></div><div class="sn-sub" style="margin:6px 0 0">${E(appreciation(N.total))}</div></div>
  <button class="sn-row" data-go="note"><span>${ic('target', 22)}</span><span class="n"><b>Ma note, partie par partie</b><small>Ventes, clients, image, organisation</small></span>${ic('chev', 16)}</button>
  <button class="sn-row" data-go="radar"><span>${ic('shield', 22)}</span><span class="n"><b>Radar des risques</b><small>${R.length ? R.length + ' à regarder' + (u ? ', dont ' + u + ' urgent' + (u > 1 ? 's' : '') : '') : 'Rien à signaler'}</small></span>${ic('chev', 16)}</button>
  <button class="sn-row" data-go="tem"><span>${ic('star', 22)}</span><span class="n"><b>Mur des témoignages</b><small>${lire().tem.length} avis gardé${lire().tem.length > 1 ? 's' : ''} · ${aDemander().length} avis à demander</small></span>${ic('chev', 16)}</button>
  ${CH.contrats === undefined ? '<div class="sn-sub">Je regarde tes contrats et sauvegardes...</div>' : ''}`;
}
function appreciation(n){ return n >= 85 ? 'Très solide. Continue.' : n >= 65 ? 'Bonne santé. Quelques points à renforcer.' : n >= 40 ? 'Correct, mais des risques à traiter.' : 'À surveiller : commence par l\'action de chaque partie.'; }
function enregistrerHist(n){ const s = lire(), k = new Date().toISOString().slice(0, 7); if(s.hist[k] !== n){ s.hist[k] = n; const ks = Object.keys(s.hist).sort(); while(ks.length > 24) delete s.hist[ks.shift()]; garder(); } }
function vueNote(){
  const N = note(CTX), s = lire(), ks = Object.keys(s.hist).sort().slice(-6);
  return `${retour('accueil')}<h3>Ma note : ${N.total} / 100</h3><div class="sn-sub">Chaque partie vaut 25 points. Une seule action pour monter.</div>
  ${N.parts.map(p => `<div class="sn-card"><div style="display:flex;justify-content:space-between"><b>${p.nom}</b><b>${p.pts} / 25</b></div><div class="sn-bar"><i style="width:${p.pts * 4}%"></i></div>
    ${p.action && p.action.t ? `<div class="sn-sub" style="margin:6px 0 0">Pour monter : ${E(p.action.t)}</div><button class="sn-btn" data-aller="${p.action.go}">${p.action.go === 'radar' ? 'Voir le radar' : 'M\'y emmener'}</button>` : '<div class="sn-sub" style="margin:6px 0 0">Rien à améliorer ici.</div>'}</div>`).join('')}
  ${ks.length > 1 ? `<div class="sn-h">Mes mois</div><div class="sn-card">${ks.map(k => `<div style="display:flex;justify-content:space-between;font-size:14px;padding:3px 0"><span>${MOIS[+k.slice(5) - 1]} ${k.slice(0, 4)}</span><b>${s.hist[k]} / 100</b></div>`).join('')}</div>` : ''}`;
}
function vueRadar(){
  const R = risques(CTX);
  return `${retour('accueil')}<h3>Radar des risques</h3><div class="sn-sub">Ce qui peut mal tourner dans les 2 semaines, avant que ça arrive.</div>`
    + (R.length ? R.map((x, i) => `<div class="sn-card"><span class="sn-pill ${x.niveau === 'urgent' ? 'u' : 'a'}">${x.niveau === 'urgent' ? 'Urgent' : 'À surveiller'}</span><b>${E(x.titre)}</b><div class="sn-sub" style="margin:4px 0 0">${E(x.detail)}</div>
      <button class="sn-btn" ${x.fait ? `data-fait="${E(x.fait)}"` : `data-aller="${x.go}"`}>${E(x.action)}</button></div>`).join('') : '<div class="sn-card">Rien à signaler. Contrats, acomptes et sauvegardes sont en ordre.</div>')
    + (CH.contrats === undefined ? '<div class="sn-sub">Contrats et sauvegardes pas encore lus : je n\'ai pas pu les vérifier.</div>' : '');
}

// ---------- Témoignages ----------
function tonAdresse(){ try { return window.TON_HENZO().adresse === 'tu' ? 'tu' : 'vous'; } catch(e){ return 'vous'; } }
function signature(){ try { return (window.TON_HENZO().fin || '').trim() || 'Henzo Studio'; } catch(e){ return 'Henzo Studio'; } }
function msgAvis(prenom){
  const t = tonAdresse() === 'tu';
  return `Bonjour ${prenom},\n\nMerci encore pour ${t ? 'ta' : 'votre'} confiance. ${t ? 'Ton' : 'Votre'} avis m'aiderait beaucoup : quelques lignes sur ${t ? 'ton' : 'votre'} expérience avec Henzo Studio. Ça prend une minute.\n\nMerci d'avance.\n\n${signature()}`;
}
function numWa(tel){ const d = String(tel || '').replace(/\D/g, ''); if(!d) return ''; return d.length >= 11 ? d : '225' + d; }
function aDemander(){
  const now = new Date(), s = lire();
  return (typeof shoots !== 'undefined' ? shoots : []).filter(x => x && x.date && !/annul/i.test(x.status || '') && !s.dem[x.id]).filter(x => { const j = (now - new Date(x.date)) / JOUR; return j >= 1 && j <= 45; })
    .map(x => ({ x, c: (typeof clients !== 'undefined' ? clients : []).find(k => String(k.id) === String(x.client_id)) })).filter(o => o.c);
}
function vueTem(){
  const s = lire(), A = aDemander();
  return `${retour('accueil')}<h3>Mur des témoignages</h3><div class="sn-sub">Les mots de tes clients, prêts à devenir un visuel.</div>
  ${s.tem.length ? s.tem.map((t, i) => `<div class="sn-card"><div style="font-size:15px;line-height:1.45">« ${E(t.texte)} »</div><div class="sn-sub" style="margin:6px 0 0">${E(t.nom || 'Client')}</div>
    <button class="sn-btn p" data-tvisuel="${i}">Faire le visuel</button><button class="sn-btn" data-tcopier="${i}">Copier</button><button class="sn-btn" data-tsuppr="${i}">Supprimer</button></div>`).join('') : '<div class="sn-card">Aucun avis gardé pour l\'instant.</div>'}
  <div class="sn-h">Ajouter un avis reçu</div>
  <label class="sn-lab">Nom du client</label><input class="sn-in" id="snTn" placeholder="Awa K." autocomplete="off">
  <label class="sn-lab">Son avis (colle son message)</label><textarea class="sn-in" id="snTt" placeholder="Henzo a été patient et les photos sont magnifiques..."></textarea>
  <button class="sn-btn p" data-act="tajout">Garder cet avis</button>
  <div class="sn-h">Avis à demander</div><div class="sn-sub">Clients dont la séance date de moins de 45 jours.</div>
  ${A.length ? A.slice(0, 15).map(o => `<div class="sn-card"><b>${E(o.c.name)}</b><div class="sn-sub" style="margin:2px 0 0">${E(o.x.type || 'Séance')} · ${new Date(o.x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}${o.c.phone ? '' : ' · pas de numéro'}</div>
    ${o.c.phone ? `<button class="sn-btn p" data-dem="${o.x.id}">Demander l'avis sur WhatsApp</button>` : ''}<button class="sn-btn" data-dem-non="${o.x.id}">Ne pas demander</button></div>`).join('') : '<div class="sn-card">Personne à relancer pour un avis.</div>'}`;
}

function brancher(){
  const r = racine(); if(!r || r._ok) return; r._ok = true;
  r.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return; const d = b.dataset, s = lire();
    if(d.go){ VUE = d.go; dessiner(); }
    else if(d.aller){ aller(d.aller); }
    else if(d.fait){ s.ok[d.fait] = new Date().toISOString(); garder(); dessiner(); if(typeof agToast === 'function') agToast('Noté, merci', 'ok'); }
    else if(d.tvisuel){ const t = s.tem[+d.tvisuel]; if(!t || typeof window.crOuvrir !== 'function') return; try { agCloseSheet('agSante'); } catch(er){} window.crOuvrir({ modele: 'citation', titre: 'Avis client', cfg: { eyebrow: 'Ils nous font confiance', citation: t.texte.slice(0, 160), auteur: t.nom || '' } }); }
    else if(d.tcopier){ const t = s.tem[+d.tcopier]; if(t) try { navigator.clipboard.writeText('« ' + t.texte + ' » ' + (t.nom || '')).then(() => agToast('Copié', 'ok')); } catch(er){} }
    else if(d.tsuppr){ s.tem.splice(+d.tsuppr, 1); garder(); dessiner(); }
    else if(d.act === 'tajout'){ const n = document.getElementById('snTn').value.trim(), t = document.getElementById('snTt').value.trim(); if(!t){ if(typeof agToast === 'function') agToast('Écris ou colle l\'avis', 'err'); return; } s.tem.unshift({ id: Date.now(), nom: n, texte: t, date: new Date().toISOString() }); garder(); dessiner(); if(typeof agToast === 'function') agToast('Avis gardé', 'ok'); }
    else if(d.dem){ const o = aDemander().find(x => String(x.x.id) === d.dem); if(!o) return; const prenom = String(o.c.name).split(/\s+/)[0]; s.dem[o.x.id] = new Date().toISOString(); garder(); window.open('https://wa.me/' + numWa(o.c.phone) + '?text=' + encodeURIComponent(msgAvis(prenom)), '_blank'); dessiner(); }
    else if(d.demNon){ s.dem[d.demNon] = 'non'; garder(); dessiner(); }
  });
}
function aller(k){
  if(k === 'radar'){ VUE = 'radar'; return dessiner(); }
  if(k === 'temoignages'){ VUE = 'tem'; return dessiner(); }
  if(k === 'communication' && window.agComm){ try { agCloseSheet('agSante'); } catch(e){} return window.agComm.ouvrir(); }
  try { agCloseSheet('agSante'); } catch(e){}
  if(typeof agSideDo === 'function' && ['contrats', 'data', 'notifs'].includes(k)) return agSideDo(k);
  if(typeof agGoTab === 'function') agGoTab(k === 'relances' ? 'clients' : k);
}
function ouvrir(vue){
  if(typeof agSheet !== 'function') return;
  VUE = vue || 'accueil';
  agSheet('agSante', '<div id="snCorps"></div>');
  brancher(); dessiner();
  charger(true).then(() => { if(document.getElementById('snCorps')) dessiner(); });
}

// ---------- Carte sur l'Accueil ----------
function carteAccueil(){
  try {
    const el = document.getElementById('agDashMini'); if(!el) return;
    const old = document.getElementById('snDash'); if(old) old.remove();
    if(CH.contrats === undefined){ if(!CH.enCours) charger().then(() => { try { carteAccueil(); } catch(e){} }); return; }
    const urg = risques(contexte()).filter(x => x.niveau === 'urgent');
    if(!urg.length) return;
    const d = document.createElement('div'); d.id = 'snDash'; d.className = 'crm-fete'; d.onclick = () => ouvrir('radar');
    d.innerHTML = `<div class="ic">${ic('shield', 18)}</div><div class="d"><b>Radar : ${urg.length} alerte${urg.length > 1 ? 's' : ''} urgente${urg.length > 1 ? 's' : ''}</b><span>${E(urg[0].titre)}</span></div>`;
    const hello = el.querySelector('.ag-hello'); if(hello && hello.nextSibling) el.insertBefore(d, hello.nextSibling); else el.appendChild(d);
  } catch(e){}
}
window.agSante = { ouvrir, radar: () => ouvrir('radar'), note: () => ouvrir('note'), temoignages: () => ouvrir('tem'), risques, noteCalc: note, msgAvis, carteAccueil, _charger: charger, _ctx: contexte };
setTimeout(chargerCompte, 2800);
try { if(new URLSearchParams(location.search).get('go') === 'radar') setTimeout(() => { if(typeof agSheet === 'function') ouvrir('radar'); }, 3500); } catch(e){}
if(typeof agRenderDashMini === 'function'){
  const base = agRenderDashMini;
  agRenderDashMini = function(){ const r = base.apply(this, arguments); carteAccueil(); return r; };
}
})();
