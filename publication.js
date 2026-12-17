// ============================================================
// PUBLICATION.JS - Autorisation de publication choisie par le client
// ------------------------------------------------------------
// Trois niveaux (voir contrat-commun.js, qui garde le texte de l'article) :
//   tout (avec visages) / sans_visages / aucune.  Rien de choisi = « non défini », traité comme « aucune ».
// Ce fichier relie tout :
// - GRILLE : un ajustement de prix par niveau (aucun, remise ou supplément, en % ou en F) + aperçu du prix final.
//     Réglage gardé dans user_preferences.pub_grille. Studio > Tarifs > Ma grille.
// - SÉANCE : badge vert / orange / rouge / gris, repris du contrat ; changer le niveau avec une note ;
//     historique des changements. Colonnes shoots.pub_niveau, pub_date, pub_ajust, pub_historique (supabase/publication.sql).
// - CONTRAT : contrats.js appelle pubSyncContrat() quand le choix du contrat est enregistré.
// - AVERTISSEMENT : avant de préparer, partager, exporter ou marquer « publié » pour une séance « aucune » ou « non défini ».
// - FACTURE : pubPreFacture() prépare les lignes (prestation + remise/supplément) et la mention « Autorisation de publication ».
// Chargé par argent.js après contrats.js et seances-liste.js.
// ============================================================
(function(){
'use strict';
if(typeof agSheet !== 'function' || typeof PUB_NIVEAUX === 'undefined') return;
const E = s => agEsc(String(s == null ? '' : s));
const NIV = ['tout', 'sans_visages', 'aucune'];
const nd = s => String(s || '').replace(/[–—]/g, '-');
const F = n => (Number(n) < 0 ? '- ' : '') + new Intl.NumberFormat('fr-FR').format(Math.abs(Math.round(Number(n) || 0))).replace(/[  ]/g, ' ') + ' F';
const shootDe = id => (typeof shoots !== 'undefined' ? shoots : []).find(s => Number(s.id) === Number(id)) || null;
const dateCourte = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); };
const nivDe = s => pubNiveau(s && s.pub_niveau);
// Les autres fichiers se chargent dans un ordre variable : on attend qu'ils soient là avant de s'y brancher
function quand(test, fn, n){ if(test()) return fn(); if((n || 0) < 60) setTimeout(() => quand(test, fn, (n || 0) + 1), 1000); }

// ============================================================
// 1. LA GRILLE : un ajustement par niveau
// ============================================================
const GRILLE_DEFAUT = { tout: { type: 'aucun', unite: 'pct', val: 0 }, sans_visages: { type: 'aucun', unite: 'pct', val: 0 }, aucune: { type: 'aucun', unite: 'pct', val: 0 } };
let GRILLE = null;
function grilleNette(g){
  const o = {};
  NIV.forEach(k => { const r = (g && g[k]) || {}; o[k] = { type: ['remise', 'supplement'].includes(r.type) ? r.type : 'aucun', unite: r.unite === 'montant' ? 'montant' : 'pct', val: Math.max(0, Number(r.val) || 0) }; });
  return o;
}
function pubGrille(){
  if(!GRILLE){ try { GRILLE = grilleNette(JSON.parse(localStorage.getItem('pub_grille') || 'null') || GRILLE_DEFAUT); } catch(e){ GRILLE = grilleNette(GRILLE_DEFAUT); } }
  return GRILLE;
}
window.pubGrille = pubGrille;
// L'ajustement (en F, négatif = remise) d'un niveau pour un prix de base. « non défini » : pas d'ajustement.
window.pubAjust = function(base, niv, g){
  niv = pubNiveau(niv); base = Math.max(0, Number(base) || 0);
  if(niv === 'indefini') return { montant: 0, regle: null, libelle: 'Pas d\'ajustement (niveau non défini)' };
  const r = (g ? grilleNette(g) : pubGrille())[niv], v = r.val;
  if(r.type === 'aucun' || !v) return { montant: 0, regle: { niveau: niv, type: 'aucun' }, libelle: 'Aucun ajustement' };
  let m = Math.round(r.unite === 'pct' ? base * Math.min(r.type === 'remise' ? 100 : 1e6, v) / 100 : v);
  if(r.type === 'remise') m = Math.min(m, base);
  return { montant: r.type === 'remise' ? -m : m, regle: { niveau: niv, type: r.type, unite: r.unite, val: v }, libelle: (r.type === 'remise' ? 'Remise ' : 'Supplément ') + (r.unite === 'pct' ? v + ' %' : F(v)) };
};
window.pubPrixFinal = (base, niv) => Math.max(0, (Number(base) || 0) + pubAjust(base, niv).montant);

async function grilleCharger(){
  try {
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return;
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', u.user.id).maybeSingle();
    const g = data && data.user_preferences && data.user_preferences.pub_grille;
    if(g){ GRILLE = grilleNette(g); try { localStorage.setItem('pub_grille', JSON.stringify(GRILLE)); } catch(e){} }
  } catch(e){}
}
grilleCharger();

const FORMULES = () => (typeof CRM !== 'undefined' && Array.isArray(CRM.tarifs) ? CRM.tarifs : []).filter(t => (t.kind || 'formule') === 'formule' && t.active !== false && Number(t.price) > 0);
window.pubGrilleOuvrir = function(){
  const g = pubGrille(), F0 = FORMULES();
  const bloc = k => { const x = PUB_NIVEAUX[k], r = g[k]; return `<div class="pub-gl"><div class="pub-gt" style="border-color:${x.coul}"><b>${x.lettre}. ${E(x.court)}</b><small>${E(x.long)}</small></div>
    <div class="pub-gr"><select id="pgT_${k}" onchange="pubGrilleApercu()" aria-label="Type d'ajustement ${E(x.court)}"><option value="aucun" ${r.type === 'aucun' ? 'selected' : ''}>Aucun ajustement</option><option value="remise" ${r.type === 'remise' ? 'selected' : ''}>Remise</option><option value="supplement" ${r.type === 'supplement' ? 'selected' : ''}>Supplément</option></select>
    <input id="pgV_${k}" type="number" inputmode="decimal" min="0" value="${r.val || ''}" placeholder="0" oninput="pubGrilleApercu()" aria-label="Valeur ${E(x.court)}">
    <select id="pgU_${k}" onchange="pubGrilleApercu()" aria-label="Unité ${E(x.court)}"><option value="pct" ${r.unite === 'pct' ? 'selected' : ''}>%</option><option value="montant" ${r.unite === 'montant' ? 'selected' : ''}>F CFA</option></select></div></div>`; };
  agSheet('pubGrille', `<h3>Autorisation de publication et prix</h3>
    <div class="ag-hint" style="margin-top:0">Pour chaque niveau choisi par le client, règle une remise ou un supplément. Exemple : publication autorisée = remise 10 %, sans visages = aucun, aucune publication = supplément 15 %. Les contrats et les factures s'en servent.</div>
    ${NIV.map(bloc).join('')}
    <label for="pgPack">Aperçu du prix final</label>
    <select id="pgPack" onchange="pubGrilleApercu()"><option value="">Un prix de mon choix</option>${F0.map(t => `<option value="${t.id}">${E(t.name)} · ${E(F(t.price))}</option>`).join('')}</select>
    <input id="pgLibre" type="number" inputmode="decimal" min="0" value="100000" oninput="pubGrilleApercu()" aria-label="Prix de base pour l'aperçu">
    <div id="pgApercu" class="pub-ap"></div>
    <div class="bg-btns"><button class="btn-primary" style="margin:0" onclick="pubGrilleSave()">Enregistrer</button><button class="btn-ghost" style="margin:0" onclick="pubGrilleZero()">Tout remettre à zéro</button></div>`);
  pubGrilleApercu();
};
function grilleLue(){
  const o = {}; NIV.forEach(k => { o[k] = { type: document.getElementById('pgT_' + k).value, unite: document.getElementById('pgU_' + k).value, val: Number(document.getElementById('pgV_' + k).value) || 0 }; });
  return grilleNette(o);
}
window.pubGrilleApercu = function(){
  const el = document.getElementById('pgApercu'); if(!el) return;
  const g = grilleLue(), id = document.getElementById('pgPack').value, libre = document.getElementById('pgLibre');
  const t = id ? FORMULES().find(x => String(x.id) === id) : null;
  libre.style.display = t ? 'none' : '';
  const base = t ? Number(t.price) : Number(libre.value) || 0;
  el.innerHTML = `<div class="pub-al"><span>Prix de base</span><b>${E(F(base))}</b></div>` + NIV.map(k => { const a = pubAjust(base, k, g), x = PUB_NIVEAUX[k];
    return `<div class="pub-al"><span><i style="background:${x.coul}"></i>${E(x.court)}<small>${E(a.libelle)}</small></span><b>${E(F(base + a.montant))}</b></div>`; }).join('') +
    `<div class="pub-al"><span><i style="background:${PUB_NIVEAUX.indefini.coul}"></i>Non défini<small>Traité comme « aucune » pour la publication, prix de base</small></span><b>${E(F(base))}</b></div>`;
};
window.pubGrilleSave = async function(){
  const g = grilleLue();
  const bad = NIV.find(k => g[k].type === 'remise' && g[k].unite === 'pct' && g[k].val > 100);
  if(bad){ agAlert('Une remise ne peut pas dépasser 100 %.'); return; }
  GRILLE = g; try { localStorage.setItem('pub_grille', JSON.stringify(g)); } catch(e){}
  if(typeof crmSavePrefs === 'function' && !await crmSavePrefs({ pub_grille: g })) return;
  agCloseSheet('pubGrille'); agToast('Grille de publication enregistrée');
  if(typeof pxRenderGrille === 'function' && typeof crmRenderTarifs === 'function') crmRenderTarifs();
};
window.pubGrilleZero = function(){ NIV.forEach(k => { document.getElementById('pgT_' + k).value = 'aucun'; document.getElementById('pgV_' + k).value = ''; }); pubGrilleApercu(); };
function grilleResume(){ const g = pubGrille(); return NIV.map(k => { const r = g[k]; return PUB_NIVEAUX[k].court + ' : ' + (r.type === 'aucun' || !r.val ? '0' : (r.type === 'remise' ? '-' : '+') + (r.unite === 'pct' ? r.val + ' %' : F(r.val))); }).join(' · '); }
// Entrée dans Ma grille
quand(() => typeof pxRenderGrille === 'function' && typeof crmRenderTarifs === 'function', () => {
  const base = pxRenderGrille;
  pxRenderGrille = function(el){
    const r = base.apply(this, arguments);
    try {
      if(el && !el.querySelector('.pub-entree') && !(typeof PX !== 'undefined' && PX.col)){
        const b = document.createElement('div'); b.className = 'crm-fete pub-entree'; b.onclick = () => pubGrilleOuvrir();
        b.innerHTML = `<div class="ic">${agIcon('eye')}</div><div class="d"><b>Autorisation de publication et prix</b><span>${E(grilleResume())}</span></div>${agIcon('chev', 16)}`;
        const a = el.querySelector('.ag-actions'); if(a) a.insertAdjacentElement('afterend', b); else el.insertBefore(b, el.firstChild);
      }
    } catch(e){ console.warn('pub grille', e); }
    return r;
  };
  if(document.getElementById('pxView')) crmRenderTarifs();
});

// ============================================================
// 2. LA SÉANCE : niveau, historique, synchro avec le contrat
// ============================================================
// Change le niveau d'une séance (null / 'indefini' = non défini). Garde une ligne d'historique.
// opts : source ('manuel' | 'contrat'), note, appliquerPrix (met le prix de la séance à jour), date
window.pubDefinir = async function(id, niv, opts){
  opts = opts || {};
  const s = shootDe(id); if(!s) return null;
  niv = niv && niv !== 'indefini' && PUB_NIVEAUX[niv] ? niv : null;
  const ancien = s.pub_niveau || null, note = nd(opts.note || '').trim();
  if(ancien === niv && !note && !opts.appliquerPrix) return s;
  const base = Math.max(0, (Number(s.price) || 0) - (Number(s.pub_ajust) || 0));
  const nouvelAjust = opts.appliquerPrix ? (niv ? pubAjust(base, niv).montant : 0) : (Number(s.pub_ajust) || 0);
  const at = new Date().toISOString();
  const patch = { pub_niveau: niv, pub_date: opts.date || at,
    pub_historique: (Array.isArray(s.pub_historique) ? s.pub_historique : []).concat([{ at, de: ancien, vers: niv, source: opts.source || 'manuel', note, ajust: nouvelAjust }]) };
  if(opts.appliquerPrix){ patch.pub_ajust = nouvelAjust; patch.price = base + nouvelAjust; }
  const r = await dbUpdate('shoots', s.id, patch); if(!r) return null;
  Object.assign(s, r);
  if(typeof renderShoots === 'function') renderShoots();
  injecter();
  return s;
};
// Le choix fait dans le contrat est recopié sur la séance liée (le prix suit seulement si séance et contrat étaient d'accord)
window.pubSyncContrat = async function(c){
  const d = (c && c.donnees) || {}; if(!c || !c.shoot_id || !d.pub_niveau) return;
  const s = shootDe(c.shoot_id); if(!s || s.pub_niveau === d.pub_niveau) return;
  const accord = Number.isFinite(Number(d.prix_base)) && Math.round((Number(s.price) || 0) - (Number(s.pub_ajust) || 0)) === Math.round(Number(d.prix_base));
  const r = await pubDefinir(s.id, d.pub_niveau, { source: 'contrat', note: d.pub_par === 'client' ? 'Choix fait par le client sur le lien du contrat « ' + (c.titre || '') + ' »' : 'Choix inscrit au contrat « ' + (c.titre || '') + ' »', date: d.pub_date, appliquerPrix: accord });
  if(r && typeof agToast === 'function') agToast('Niveau de publication reporté sur la séance');
};
const SRC = { contrat: 'contrat', manuel: 'à la main', reservation: 'réservation en ligne' };
const nomNiv = n => pubLabel(n, true);

window.pubChanger = function(id){
  const s = shootDe(id); if(!s) return;
  const cur = nivDe(s), base = Math.max(0, (Number(s.price) || 0) - (Number(s.pub_ajust) || 0)), H = (Array.isArray(s.pub_historique) ? s.pub_historique : []).slice().reverse();
  const opt = k => { const x = PUB_NIVEAUX[k], a = k === 'indefini' ? { montant: 0, libelle: 'Prix de base' } : pubAjust(base, k);
    return `<label class="ag-check pub-opt ${cur === k ? 'on' : ''}"><input type="radio" name="pubN" value="${k}" ${cur === k ? 'checked' : ''} onchange="pubChangerMaj(${s.id})"> <span><b style="color:${x.coul}">${E(x.court)}</b> <small>${E(x.long)}</small><small>${E(a.libelle)} · prix ${E(F(base + a.montant))}</small></span></label>`; };
  agSheet('pubChg', `<h3>Autorisation de publication</h3>
    <div class="ag-hint" style="margin-top:0">${pubBadge(cur)} ${s.pub_date && cur !== 'indefini' ? 'choisi le ' + E(dateCourte(s.pub_date)) : 'pas encore choisi : traité comme « aucune publication »'}</div>
    ${['tout', 'sans_visages', 'aucune', 'indefini'].map(opt).join('')}
    <label for="pubNote">Note (pourquoi ce changement ?)</label><textarea id="pubNote" rows="2" placeholder="Ex : la mariée a demandé par WhatsApp de ne pas montrer les visages."></textarea>
    <label class="ag-check"><input type="checkbox" id="pubPrix"> <span id="pubPrixTxt"></span></label>
    <div class="bg-btns"><button class="btn-primary" style="margin:0" onclick="pubChangerOk(${s.id})">Enregistrer</button><button class="btn-ghost" style="margin:0" onclick="agCloseSheet('pubChg')">Annuler</button></div>
    <div class="ag-sec" style="margin-top:14px"><h3>Historique</h3><span class="crm-count">${H.length}</span></div>
    <div class="pub-hist">${H.length ? H.map(h => `<div class="pub-h"><b>${E(dateCourte(h.at))}</b> ${pubBadge(pubNiveau(h.de))} → ${pubBadge(pubNiveau(h.vers))}<small>${E(SRC[h.source] || h.source || '')}${h.note ? ' · ' + E(h.note) : ''}</small></div>`).join('') : '<div class="ag-empty">Aucun changement enregistré. Le niveau est « non défini » depuis la création.</div>'}</div>`);
  pubChangerMaj(s.id);
};
window.pubChangerMaj = function(id){
  const s = shootDe(id); if(!s) return;
  const v = (document.querySelector('input[name="pubN"]:checked') || {}).value || 'indefini';
  document.querySelectorAll('#pubChg .pub-opt').forEach(l => l.classList.toggle('on', l.querySelector('input').value === v));
  const base = Math.max(0, (Number(s.price) || 0) - (Number(s.pub_ajust) || 0)), nouv = v === 'indefini' ? 0 : pubAjust(base, v).montant, cb = document.getElementById('pubPrix'), tx = document.getElementById('pubPrixTxt');
  const diff = nouv !== (Number(s.pub_ajust) || 0);
  cb.disabled = !diff; if(!diff) cb.checked = false; else if(!cb.dataset.t){ cb.checked = true; }
  cb.dataset.t = diff ? '1' : '';
  tx.textContent = diff ? `Mettre le prix de la séance à jour : ${F(s.price)} → ${F(base + nouv)}` : 'Le prix de la séance reste ' + F(s.price) + ' (rien à changer)';
};
window.pubChangerOk = async function(id){
  const v = (document.querySelector('input[name="pubN"]:checked') || {}).value || 'indefini', note = document.getElementById('pubNote').value, ap = document.getElementById('pubPrix').checked;
  const s = shootDe(id); if(!s) return;
  if(nivDe(s) === v && !nd(note).trim() && !ap){ agCloseSheet('pubChg'); return; }
  const r = await pubDefinir(id, v, { source: 'manuel', note, appliquerPrix: ap });
  if(r){ agCloseSheet('pubChg'); agToast('Autorisation de publication enregistrée'); }
};

// ---------- Badge et fiche dans la liste des séances ----------
function pubBadge(n, grand){ n = pubNiveau(n); const x = PUB_NIVEAUX[n]; return `<span class="pub-b ${grand ? 'g' : ''}" data-n="${n}" style="--pc:${x.coul}"><i></i>${E(x.court)}</span>`; }
window.pubBadgeHtml = pubBadge;
function injecter(){
  const l = document.getElementById('shootsList'); if(!l) return;
  l.querySelectorAll('.item-card.sh-acc[data-sh]').forEach(c => {
    const s = shootDe(c.dataset.sh); if(!s) return;
    const sig = [s.pub_niveau || '', s.pub_date || '', (s.pub_historique || []).length, s.price].join('|');
    const main = c.querySelector(':scope > .sh-sum .sh-main'), corps = c.querySelector(':scope > .sh-body');
    if(main){ let b = main.querySelector('.pub-b'); if(!b || b.dataset.n !== nivDe(s)){ if(b) b.remove(); main.insertAdjacentHTML('beforeend', pubBadge(nivDe(s))); } }
    if(corps){
      let f = corps.querySelector(':scope > .pub-fiche');
      if(f && f.dataset.sig === sig) return;
      if(f) f.remove();
      const n = nivDe(s), h = Array.isArray(s.pub_historique) ? s.pub_historique : [], ad = Number(s.pub_ajust) || 0;
      corps.insertAdjacentHTML('afterbegin', `<div class="pub-fiche" data-sig="${E(sig)}"><div class="pub-fh"><span>Autorisation de publication</span>${pubBadge(n, true)}</div>
        <div class="pub-fd">${n === 'indefini' ? 'Pas encore choisi : traité comme « aucune publication ». Fais-le choisir dans le contrat.' : 'Choix du ' + E(dateCourte(s.pub_date)) + (h.length && h[h.length - 1].source === 'contrat' ? ' (repris du contrat)' : '') + (ad ? ' · ' + (ad < 0 ? 'remise' : 'supplément') + ' de ' + E(F(Math.abs(ad))) + ' dans le prix' : '')}</div>
        <div class="pub-fb"><button type="button" class="btn-ghost" onclick="pubChanger(${s.id})">Changer le niveau</button><button type="button" class="btn-ghost" onclick="pubChanger(${s.id})">Historique (${h.length})</button><button type="button" class="btn-ghost" onclick="pubFactureChoix(${s.id})">Facture avec publication</button></div></div>`);
    }
  });
}
quand(() => typeof renderShoots === 'function', () => {
  const base = renderShoots;
  renderShoots = function(){ const r = base.apply(this, arguments); try { injecter(); } catch(e){ console.warn('pub liste', e); } return r; };
});
(function surveiller(){
  const l = document.getElementById('shootsList'); if(!l){ setTimeout(surveiller, 1500); return; }
  let t = null; new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { try { injecter(); } catch(e){} }, 150); }).observe(l, { childList: true, subtree: true });
  injecter();
})();

// ============================================================
// 3. AVERTISSEMENT avant publication, export ou partage public
// ============================================================
// Renvoie true si on peut continuer. « aucune » et « non défini » : le client n'a rien autorisé.
window.pubGarde = async function(shootId, action){
  const s = shootDe(shootId); if(!s) return true;
  const n = nivDe(s);
  if(n === 'tout') return true;
  if(n === 'sans_visages'){ if(typeof agToast === 'function') agToast('Rappel : seulement des photos où personne n\'est reconnaissable', 'info'); return true; }
  const msg = n === 'aucune' ? 'Ce client a choisi « aucune publication » : usage privé uniquement.' : 'Le client n\'a pas encore choisi son autorisation de publication (non défini). Par prudence, c\'est traité comme « aucune publication ».';
  return agConfirm(`Publication non autorisée\n${msg}\nTu veux vraiment ${action} ?`, { ok: 'Continuer quand même', danger: true });
};
function poser(obj, nom, idDe, action){
  const f = obj[nom]; if(typeof f !== 'function' || f.__pub) return false;
  const w = async function(){ const id = idDe.apply(this, arguments); if(id != null && !await pubGarde(id, action)) return; return f.apply(this, arguments); };
  w.__pub = true; obj[nom] = w; return true;
}
(function installer(n){
  const mkId = id => { const p = typeof MK !== 'undefined' && MK.posts ? MK.posts.find(x => x.id === id) : null; return p ? p.shoot_id : null; };
  const faits = [
    poser(window, 'mkPreparerSeance', id => id, 'préparer une publication pour cette séance'),
    poser(window, 'mkSharePost', mkId, 'partager cette publication'),
    poser(window, 'mkPublished', mkId, 'marquer cette publication comme publiée'),
    poser(window, 'stOuvrir', () => (typeof ST !== 'undefined' ? ST.shoot : null), 'ouvrir le réseau pour publier ces photos'),
    poser(window, 'stCoverTelecharger', () => (typeof ST !== 'undefined' ? ST.shoot : null), 'exporter cette image')
  ];
  if(faits.some(x => !x) && n < 40) setTimeout(() => installer(n + 1), 1500);
})(0);

// ============================================================
// 4. LA FACTURE : lignes et mention
// ============================================================
// Prépare un document à partir d'une séance : prestation au prix de base + ligne remise/supplément + niveau.
window.pubPreFacture = function(shootId){
  const s = shootDe(shootId); if(!s) return null;
  const cl = s.client_id && typeof clients !== 'undefined' ? clients.find(c => c.id === s.client_id) : null;
  const n = nivDe(s), ad = Number(s.pub_ajust) || 0, base = Math.max(0, (Number(s.price) || 0) - ad);
  const dt = s.date ? new Date(s.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const lignes = [{ nom: 'Prestation : ' + (s.type || 'séance photo') + (dt ? ', ' + dt : ''), qte: 1, prix: base }];
  if(ad) lignes.push({ nom: 'Autorisation de publication : ' + nomNiv(n) + ' (' + (ad < 0 ? 'remise' : 'supplément') + ')', qte: 1, prix: ad, pub: true, niv: n });
  return { client: { nom: cl ? cl.name : '', tel: cl ? cl.phone || '' : '' }, objet: (s.type || 'Séance photo') + (dt ? ', ' + dt : ''), lignes, shoot_id: s.id, pub_niveau: n };
};
window.pubFactureChoix = function(id){
  agSheet('pubFac', `<h3>Document avec l'autorisation de publication</h3>
    <div class="ag-hint" style="margin-top:0">La prestation, la remise ou le supplément du niveau choisi et la mention « Autorisation de publication » sont déjà écrits. Tu pourras tout changer.</div>
    <div class="ct-acts" style="display:flex;flex-direction:column;gap:8px"><button class="btn-primary" onclick="pubFactureGo(${id},'proforma')">Pro forma (avant que le client valide)</button><button class="btn-ghost" onclick="pubFactureGo(${id},'simple')">Facture</button></div>`);
};
window.pubFactureGo = function(id, type){
  agCloseSheet('pubFac');
  if(typeof pfForm !== 'function'){ agToast('Les documents ne sont pas encore chargés. Réessaie dans un instant.', 'error'); return; }
  pfForm(null, null, { type, shoot: id });
};

// ---------- Le style ----------
if(!document.getElementById('pubCss')){
  const st = document.createElement('style'); st.id = 'pubCss';
  st.textContent = `
.pub-b{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;font:700 12px Inter,system-ui,sans-serif;padding:4px 10px;border-radius:99px;background:var(--pc);color:#10150f;line-height:1.2}
.pub-b i{width:8px;height:8px;border-radius:50%;background:#10150f;opacity:.55}.pub-b.g{font-size:13.5px;padding:6px 13px}
.pub-fiche{margin:0 0 10px;padding:12px;border-radius:14px;background:var(--card2);border:1px solid var(--border)}
.pub-fh{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.pub-fh>span{font-weight:700;font-size:13px;color:var(--text)}
.pub-fd{font-size:12.5px;color:var(--muted);margin:6px 0 8px}.pub-fb{display:flex;flex-wrap:wrap;gap:6px}.pub-fb button{margin:0;width:auto;padding:8px 12px;font-size:12.5px}
.pub-entree{margin-top:10px}
.pub-gl{margin:10px 0;padding:10px;border-radius:12px;background:var(--card2)}.pub-gt{border-left:4px solid;padding-left:8px;margin-bottom:8px}.pub-gt b{display:block;color:var(--text)}.pub-gt small{color:var(--muted);font-size:12px}
.pub-gr{display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:6px}.pub-gr select,.pub-gr input{margin:0;min-width:0}
.pub-ap{margin:8px 0;border-radius:12px;background:var(--card2);padding:4px 10px}.pub-al{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--border)}.pub-al:last-child{border:0}
.pub-al span{display:flex;flex-direction:column;font-size:13.5px;color:var(--text)}.pub-al small{color:var(--muted);font-size:11.5px}.pub-al i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}.pub-al b{color:var(--text);white-space:nowrap}
.pub-opt{padding:8px;border-radius:12px;margin:6px 0;background:var(--card2)}.pub-opt.on{background:var(--card3)}.pub-opt small{display:block;color:var(--muted);font-size:12px}
.pub-hist .pub-h{padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;color:var(--text)}.pub-h small{display:block;color:var(--muted);font-size:12px;margin-top:3px}.pub-h .pub-b{font-size:11px;padding:2px 8px}`;
  document.head.appendChild(st);
}
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'publication', s: 'Séances', t: 'Autorisation de publication (avec visages, sans visages, aucune)', q: 'Le client choisit ce que tu as le droit de publier. Chaque niveau peut changer le prix (remise ou supplément). Le choix est dans le contrat, en badge sur la séance, et écrit sur la facture. Un avertissement apparaît avant de publier sans autorisation.', ou: 'Studio > Tarifs > Ma grille, et Studio > Séances', m: 'publication image visage droit à l\'image autorisation contrat remise supplément badge', go: ['pubGrilleOuvrir', []] });
})();
