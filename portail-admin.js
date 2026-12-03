// ============================================================
// PORTAIL-ADMIN.JS - « Portail équipe » : ce que Henzo (admin) gère
//   - lien d'invitation à envoyer aux membres (page membre.html)
//   - liste « en attente » : Accepter (avec un rôle) ou Refuser
//   - membres : rôle, droits de base, retrait immédiat, rétablir, journal
//   - rôles types (Assistant, Maquilleuse...) : droits de départ modifiables
// La sécurité est dans la base (règles RLS, voir supabase/portail-equipe.sql) : cet écran ne fait que la piloter.
// Le partage d'une séance précise (étape suivante) se règle dans la table portail_acces.
// ============================================================
(function(){
if(typeof agSheet !== 'function' || typeof sb === 'undefined') return;
const E = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const toast = (m, t) => { try { agToast(m, t); } catch(e){} };

// Droits de base proposés (clé -> choix). Les droits « par séance » sont dans portail_acces.
const DROITS = [
  { k: 'checklist', t: 'Checklists', o: [['', 'Aucun'], ['voir', 'Voir'], ['cocher', 'Cocher'], ['noter', 'Cocher et noter']] },
  { k: 'kits', t: 'Kits', o: [['', 'Aucun'], ['voir', 'Voir']] },
  { k: 'planning', t: 'Séances et planning', o: [['', 'Aucun'], ['voir', 'Voir']] },
  { k: 'taches', t: 'Tâches de l\'équipe', o: [['', 'Aucun'], ['voir', 'Voir'], ['valider', 'Voir et valider']] }
];
// Actions précises (cases à cocher). Vérifiées par la base : le membre ne peut rien faire qui ne soit pas coché.
// Par séance : s'appliquent à chaque séance partagée (réglables séance par séance).
const ACT_SEANCE = [
  { g: 'Checklist', L: [['item_ajouter', 'Proposer d\'ajouter un élément'], ['item_retirer', 'Proposer de retirer un élément'], ['valider_tout', 'Valider toute la checklist'], ['retour', 'Confirmer le retour du matériel']] },
  { g: 'Séance et planning', L: [['presence', 'Confirmer sa présence'], ['arrive', 'Marquer « arrivé »'], ['termine', 'Marquer « séance terminée »']] },
  { g: 'Rapport et photos', L: [['rapport', 'Écrire un rapport de fin de séance'], ['photo_joindre', 'Joindre des photos à la séance']] },
  { g: 'Infos de la séance', L: [['voir_client', 'Voir le nom du client (jamais son téléphone)'], ['voir_notes', 'Voir les notes de la séance']] }
];
// Globales : sur la fiche du membre.
const ACT_GLOBAL = [
  { g: 'Tâches', L: [['tache_creer', 'Créer une tâche pour lui-même'], ['tache_joindre', 'Joindre une photo à une tâche']] },
  { g: 'Matériel (jamais les prix)', L: [['materiel_voir', 'Voir la liste du matériel'], ['materiel_signaler', 'Signaler un objet cassé, perdu ou à réparer']] }
];
const CLES_SEANCE = ACT_SEANCE.reduce((a, g) => a.concat(g.L.map(x => x[0])), []);
const nomAction = k => { let n = k; ACT_SEANCE.concat(ACT_GLOBAL).forEach(g => g.L.forEach(x => { if(x[0] === k) n = x[1]; })); return n; };
const ROLES_DEFAUT = [
  { nom: 'Assistant', droits: { checklist: 'cocher', kits: 'voir', taches: 'voir', valider_tout: true, retour: true, arrive: true, termine: true, presence: true, item_ajouter: true, tache_creer: true } },
  { nom: 'Maquilleuse', droits: { checklist: 'voir', presence: true, arrive: true, termine: true } },
  { nom: 'Vidéaste', droits: { checklist: 'voir', kits: 'voir', presence: true, arrive: true, termine: true, rapport: true, photo_joindre: true } }
];
const STATUTS = { en_attente: 'En attente', accepte: 'Accepté', refuse: 'Refusé', retire: 'Accès retiré' };
const ACTIONS = { demande: 'A demandé l\'accès', membre_modifie: 'Accès ou droits modifiés', acces_donne: 'Séance partagée', acces_modifie: 'Niveau sur une séance modifié', acces_retire: 'Séance retirée', coche: 'A coché un élément',
  kit_partage: 'Kit partagé', kit_retire: 'Kit retiré', tache_donnee: 'Tâche donnée', tache_faite: 'A fait une tâche', tache_validee: 'Tâche validée', tache_rouverte: 'Tâche rouverte',
  action_presence: 'A confirmé sa présence', action_arrive: 'Est arrivé', action_termine: 'A terminé la séance', action_item_ajoute: 'Propose un élément', action_item_retire: 'Propose de retirer un élément',
  action_valide_tout: 'A validé toute la checklist', action_retour_materiel: 'A confirmé le retour du matériel', action_rapport: 'A écrit un rapport', action_photo: 'A ajouté une photo',
  materiel_casse: 'A signalé un objet cassé', materiel_perdu: 'A signalé un objet perdu', materiel_a_reparer: 'A signalé un objet à réparer', materiel_etat: 'A mis à jour l\'état d\'un objet' };

const ST = { uid: null, roles: [], membres: [], draft: {}, roleId: null, notes: {} };
const niveauNote = n => n == null ? ['Pas encore de note', 'aucun'] : n >= 85 ? ['Excellent', 'top'] : n >= 70 ? ['Très bien', 'bien'] : n >= 50 ? ['Correct', 'moyen'] : ['À accompagner', 'bas'];

async function monId(){
  if(ST.uid) return ST.uid;
  try { const { data } = await sb.auth.getUser(); ST.uid = data && data.user ? data.user.id : null; } catch(e){}
  return ST.uid;
}
const lienInvit = () => { try { return new URL('membre.html?a=' + ST.uid, location.href).href; } catch(e){ return (location.origin || '') + '/membre.html?a=' + ST.uid; } };
const nomDe = m => m.nom || m.email || 'Sans nom';
const quand = d => { try { return new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch(e){ return ''; } };
const nettoyer = d => { const o = {}; Object.keys(d || {}).forEach(k => { if(d[k]) o[k] = d[k]; }); return o; };

async function charger(){
  await monId();
  const r = await sb.from('portail_roles').select('*').order('id');
  const m = await sb.from('portail_membres').select('*').order('created_at', { ascending: false });
  if(r.error) throw r.error; if(m.error) throw m.error;
  ST.roles = r.data || []; ST.membres = m.data || [];
  try { const nt = await sb.rpc('portail_notes', { p_jours: 90 }); ST.notes = {}; ((nt && nt.data) || []).forEach(x => { ST.notes[x.membre_id] = x; }); } catch(e){ ST.notes = {}; }
  // Rôles types créés une seule fois, au premier usage (même s'il y a déjà des demandes). Si tu les supprimes, ils ne reviennent pas.
  let deja = false; try { deja = !!localStorage.getItem('pa_roles_init'); } catch(e){}
  if(ST.roles.length){ try { localStorage.setItem('pa_roles_init', '1'); } catch(e){} }
  else if(!deja){
    const ins = await sb.from('portail_roles').insert(ROLES_DEFAUT).select();
    if(!ins.error){ ST.roles = ins.data || []; try { localStorage.setItem('pa_roles_init', '1'); } catch(e){} }
  }
}

// ---------- Petits morceaux d'écran ----------
function resume(d){
  const l = DROITS.filter(x => d && d[x.k]).map(x => { const o = x.o.find(v => v[0] === d[x.k]); return x.t + ' : ' + (o ? o[1].toLowerCase() : d[x.k]); });
  const nb = Object.keys(d || {}).filter(k => d[k] === true).length;
  if(nb) l.push(nb + ' action' + (nb > 1 ? 's' : '') + ' précise' + (nb > 1 ? 's' : ''));
  return l.length ? l.join(' - ') : 'Aucun droit';
}
function cases(d, groupes){
  return groupes.map(g => `<div class="pa-dr"><b>${E(g.g)}</b><div class="pa-cks">${g.L.map(x => `<button type="button" class="pa-ck${d[x[0]] === true ? ' on' : ''}" data-ck="${x[0]}" aria-pressed="${d[x[0]] === true}"><span class="pa-bx"></span>${E(x[1])}</button>`).join('')}</div></div>`).join('');
}
function widget(d){
  return DROITS.map(x => `<div class="pa-dr"><b>${E(x.t)}</b><div class="pa-seg" data-k="${x.k}">${x.o.map(o => `<button type="button" data-v="${o[0]}" class="${(d[x.k] || '') === o[0] ? 'on' : ''}">${E(o[1])}</button>`).join('')}</div></div>`).join('') +
    '<div class="pa-sec">Actions précises sur une séance</div><p class="pa-p small">Cochées d\'office quand tu partages une séance. Tu peux les changer séance par séance.</p>' + cases(d, ACT_SEANCE) +
    '<div class="pa-sec">Actions précises sur les tâches et le matériel</div>' + cases(d, ACT_GLOBAL);
}
function barre(lib, v){
  return `<div class="pa-nb"><span>${E(lib)}</span><div class="pa-bar"><i style="width:${v == null ? 0 : Math.round(v)}%"></i></div><b>${v == null ? '-' : Math.round(v) + '%'}</b></div>`;
}
function blocNote(n){
  if(!n || n.score == null) return '<div class="pa-box"><b>Note automatique</b><p class="pa-p small">Pas encore assez de données (tâches, séances partagées, arrivées). La note apparaît dès que la personne commence à agir.</p></div>';
  const lv = niveauNote(n.score);
  return `<div class="pa-box"><b>Note automatique (90 derniers jours)</b>
    <div class="pa-score"><span class="pa-note gros ${lv[1]}">${n.score}</span><span class="pa-d"><b>${E(lv[0])}</b><small>sur 100${n.derniere_activite ? ' - dernière activité : ' + E(quand(n.derniere_activite)) : ''}</small></span></div>
    ${barre('Tâches (40 pts)', n.pts_taches)}${barre('Assiduité (30 pts)', n.pts_assiduite)}${barre('Ponctualité (15 pts)', n.pts_ponctualite)}${barre('Fiabilité (15 pts)', n.pts_fiabilite)}
    <p class="pa-p small">${n.taches_faites}/${n.taches_total} tâches faites (${n.taches_a_temps} à temps) - ${n.seances_actives}/${n.seances} séances où la personne a agi - ${n.arrivees_a_temps}/${n.arrivees} arrivées à l'heure - ${n.seances_cloturees} séances clôturées.</p></div>`;
}
function ouvrir(id, html, on){
  const bg = agSheet(id, html);
  bg.addEventListener('change', ev => { const g = ev.target.closest && ev.target.closest('select.pa-gal'); if(g && on) on('gal', g, ev); });
  bg.addEventListener('click', ev => {
    const seg = ev.target.closest('.pa-seg button');
    if(seg){
      const g = seg.parentElement; ST.draft[g.dataset.k] = seg.dataset.v;
      Array.prototype.forEach.call(g.children, b => b.classList.toggle('on', b === seg));
      return;
    }
    const ck = ev.target.closest('.pa-ck[data-ck]');
    if(ck && !ck.closest('.pa-acts')){
      const k = ck.dataset.ck; ST.draft[k] = ST.draft[k] === true ? false : true;
      ck.classList.toggle('on', ST.draft[k]); ck.setAttribute('aria-pressed', String(ST.draft[k]));
      return;
    }
    const a = ev.target.closest('[data-act]');
    if(a && on) on(a.dataset.act, a, ev);
  });
  return bg;
}

// ---------- Écran principal ----------
async function paOuvrir(){
  ouvrir('paSheet', '<h3>Portail équipe</h3><div class="ag-empty">Chargement...</div>');
  try { await charger(); } catch(e){ agCloseSheet('paSheet'); toast('Impossible de charger le portail équipe', 'error'); return; }
  paEcran();
}
function ligneMembre(m){
  const r = ST.roles.find(x => x.id === m.role_id);
  const n = ST.notes[m.membre_id], sc = n ? n.score : null, lv = niveauNote(sc);
  const pastille = m.statut === 'accepte' ? `<span class="pa-note ${lv[1]}" title="${E(lv[0])}">${sc == null ? '-' : sc}</span>` : '';
  return `<button type="button" class="pa-m" data-act="membre" data-id="${m.id}">${pastille}<span class="pa-d"><b>${E(nomDe(m))}</b><small>${E(r ? r.nom : 'Sans rôle')}${m.statut === 'accepte' ? ' - ' + E(lv[0]) : ''}</small></span><span class="pa-chip ${m.statut}">${E(STATUTS[m.statut] || m.statut)}</span></button>`;
}
function paEcran(){
  const att = ST.membres.filter(m => m.statut === 'en_attente');
  const mem = ST.membres.filter(m => m.statut !== 'en_attente');
  const lien = lienInvit();
  ouvrir('paSheet', `<h3>Portail équipe</h3>
    <p class="pa-p">Tes membres créent leur compte avec ton lien. <b>Tant que tu n'as pas accepté, ils n'ont accès à rien.</b> Ils ne voient jamais le reste de la Super App.</p>
    <div class="pa-box"><b>${agIcon('link', 15)} Ton lien d'invitation</b>
      <input id="paLien" readonly value="${E(lien)}" onfocus="this.select()">
      <div class="pa-row"><button type="button" class="pa-b" data-act="copier">Copier le lien</button><button type="button" class="pa-b" data-act="wa">Envoyer par WhatsApp</button></div></div>
    <div class="pa-sec">En attente (${att.length})</div>
    ${att.length ? att.map(m => `<div class="pa-att"><span class="pa-d"><b>${E(nomDe(m))}</b><small>${E(m.email || '')} - demande du ${E(quand(m.created_at))}</small></span>
      <span class="pa-row"><button type="button" class="pa-b ok" data-act="accepter" data-id="${m.id}">Accepter</button><button type="button" class="pa-b no" data-act="refuser" data-id="${m.id}">Refuser</button></span></div>`).join('') : '<div class="ag-empty">Aucune demande en attente.</div>'}
    <div class="pa-sec">Membres (${mem.length})</div>
    ${mem.length ? mem.map(ligneMembre).join('') : '<div class="ag-empty">Aucun membre pour l\'instant.</div>'}
    <button type="button" class="pa-b wide" data-act="classement">${agIcon('users', 16)} Notes et classement de l'équipe</button>
    <button type="button" class="pa-b wide" data-act="signal">${agIcon('users', 16)} Signalements de matériel</button>
    <button type="button" class="pa-b wide" data-act="roles">${agIcon('users', 16)} Gérer les rôles</button>
    <button type="button" class="pa-b wide" data-act="journal">${agIcon('history', 16)} Journal du portail</button>`,
  async (act, el) => {
    const id = Number(el.dataset.id);
    if(act === 'copier') return copier(lien);
    if(act === 'wa') return window.open('https://wa.me/?text=' + encodeURIComponent('Rejoins mon équipe sur Henzo Studio : ' + lien), '_blank', 'noopener');
    if(act === 'accepter') return choisirRole(id);
    if(act === 'refuser') return refuser(id);
    if(act === 'membre') return ficheMembre(id);
    if(act === 'classement') return paClassement();
    if(act === 'signal') return paSignalements();
    if(act === 'roles') return ecranRoles();
    if(act === 'journal') return paJournal();
  });
  paBadge();
}
async function copier(t){
  try { await navigator.clipboard.writeText(t); toast('Lien copié'); }
  catch(e){ const i = document.getElementById('paLien'); if(i){ i.select(); try { document.execCommand('copy'); toast('Lien copié'); } catch(x){ toast('Copie le lien à la main', 'info'); } } }
}

// ---------- Accepter / refuser ----------
function choisirRole(id){
  const m = ST.membres.find(x => x.id === id); if(!m) return;
  ouvrir('paRoleSheet', `<h3>Accepter ${E(nomDe(m))}</h3><p class="pa-p">Choisis un rôle : il donne les droits de départ. Tu pourras les ajuster ensuite.</p>
    ${ST.roles.map(r => `<button type="button" class="pa-m" data-act="r" data-r="${r.id}"><span class="pa-d"><b>${E(r.nom)}</b><small>${E(resume(r.droits))}</small></span></button>`).join('')}
    <button type="button" class="pa-m" data-act="r" data-r=""><span class="pa-d"><b>Sans rôle</b><small>Aucun droit de départ : tu les choisis toi-même</small></span></button>`,
  async (act, el) => {
    const role = ST.roles.find(r => String(r.id) === el.dataset.r) || null;
    const { error } = await sb.from('portail_membres').update({ statut: 'accepte', role_id: role ? role.id : null, droits: role ? role.droits : {}, updated_at: new Date().toISOString() }).eq('id', id);
    if(error){ toast('Impossible d\'accepter', 'error'); return; }
    agCloseSheet('paRoleSheet'); toast(nomDe(m) + ' est accepté'); await charger(); paEcran();
  });
}
async function refuser(id){
  const m = ST.membres.find(x => x.id === id); if(!m) return;
  if(!await agConfirm('Refuser cette demande ?\n' + nomDe(m) + ' n\'aura aucun accès.', { ok: 'Refuser' })) return;
  const { error } = await sb.from('portail_membres').update({ statut: 'refuse', updated_at: new Date().toISOString() }).eq('id', id);
  if(error){ toast('Impossible de refuser', 'error'); return; }
  toast('Demande refusée'); await charger(); paEcran();
}

// ---------- Fiche d'un membre ----------
async function ficheMembre(id){
  const m = ST.membres.find(x => x.id === id); if(!m) return;
  ST.draft = Object.assign({}, m.droits || {}); ST.roleId = m.role_id || null;
  const actif = m.statut === 'accepte';
  ouvrir('paMembre', `<h3>${E(nomDe(m))}</h3>
    <div class="pa-meta"><span class="pa-chip ${m.statut}">${E(STATUTS[m.statut] || m.statut)}</span> <small>${E(m.email || '')}</small></div>
    ${actif ? blocNote(ST.notes[m.membre_id]) : ''}
    <div class="pa-sec">Rôle</div>
    <select id="paRoleSel" class="pa-sel"><option value="">Sans rôle</option>${ST.roles.map(r => `<option value="${r.id}" ${r.id === m.role_id ? 'selected' : ''}>${E(r.nom)}</option>`).join('')}</select>
    <div class="pa-sec">Droits de base</div><div id="paWid">${widget(ST.draft)}</div>
    <p class="pa-p small">Le partage d'une séance précise se règle séance par séance.</p>
    ${actif ? `<div class="pa-row"><button type="button" class="pa-b" data-act="kits">Kits partagés</button><button type="button" class="pa-b" data-act="taches">Tâches</button></div>
    <button type="button" class="pa-b wide" data-act="mdp">Envoyer un lien pour changer son mot de passe</button>` : ''}
    <button type="button" class="pa-b ok wide" data-act="save">Enregistrer</button>
    ${actif ? '<button type="button" class="pa-b no wide" data-act="retirer">Retirer tout l\'accès</button>' : `<button type="button" class="pa-b wide" data-act="retablir">${m.statut === 'retire' ? 'Rétablir l\'accès' : 'Accepter finalement'}</button>`}
    <div class="pa-sec">Dernières actions</div><div id="paJ" class="ag-empty">Chargement...</div>`,
  async act => {
    if(act === 'kits') return paKits(m.membre_id, nomDe(m));
    if(act === 'taches') return paTaches(m.membre_id, nomDe(m));
    if(act === 'mdp'){
      if(!m.email){ toast('Cette personne n\'a pas d\'adresse e-mail', 'info'); return; }
      if(!await agConfirm('Envoyer à ' + m.email + ' un e-mail pour choisir un nouveau mot de passe ?', { ok: 'Envoyer' })) return;
      try {
        const rr = await sb.auth.resetPasswordForEmail(m.email, { redirectTo: new URL('membre.html', location.href).href });
        if(rr && rr.error) throw rr.error; toast('E-mail envoyé');
      } catch(e){ toast('Impossible d\'envoyer l\'e-mail', 'error'); }
      return;
    }
    const maj = async champs => {
      const { error } = await sb.from('portail_membres').update(Object.assign({ updated_at: new Date().toISOString() }, champs)).eq('id', id);
      if(error){ toast('Impossible d\'enregistrer', 'error'); return false; } return true;
    };
    if(act === 'save'){
      const rid = document.getElementById('paRoleSel').value;
      if(await maj({ role_id: rid ? Number(rid) : null, droits: nettoyer(ST.draft) })){ toast('Enregistré'); await charger(); paEcran(); agCloseSheet('paMembre'); }
    } else if(act === 'retirer'){
      if(!await agConfirm('Retirer tout l\'accès ?\n' + nomDe(m) + ' ne verra plus rien, tout de suite.', { ok: 'Retirer' })) return;
      if(await maj({ statut: 'retire' })){ toast('Accès retiré'); await charger(); paEcran(); agCloseSheet('paMembre'); }
    } else if(act === 'retablir'){
      if(await maj({ statut: 'accepte' })){ toast('Accès rétabli'); await charger(); paEcran(); agCloseSheet('paMembre'); }
    }
  });
  const sel = document.getElementById('paRoleSel');
  if(sel) sel.onchange = () => {
    const r = ST.roles.find(x => String(x.id) === sel.value);
    ST.draft = Object.assign({}, r ? r.droits : {});
    document.getElementById('paWid').innerHTML = widget(ST.draft);
  };
  const j = await sb.from('portail_journal').select('action,detail,created_at').eq('membre_id', m.membre_id).order('created_at', { ascending: false }).limit(8);
  const el = document.getElementById('paJ'); if(!el) return;
  el.className = '';
  el.innerHTML = (j.data && j.data.length) ? j.data.map(x => `<div class="pa-j"><span>${E(ACTIONS[x.action] || x.action)}</span><small>${E(quand(x.created_at))}</small></div>`).join('') : '<div class="ag-empty">Rien pour l\'instant.</div>';
}

// ---------- Rôles ----------
function ecranRoles(){
  ouvrir('paRoles', `<h3>Rôles</h3><p class="pa-p">Un rôle donne les droits de départ. Le changer ici ne modifie pas les membres déjà acceptés : tu ajustes chaque personne sur sa fiche.</p>
    ${ST.roles.map(r => `<button type="button" class="pa-m" data-act="role" data-id="${r.id}"><span class="pa-d"><b>${E(r.nom)}</b><small>${E(resume(r.droits))}</small></span></button>`).join('') || '<div class="ag-empty">Aucun rôle.</div>'}
    <button type="button" class="pa-b ok wide" data-act="nouveau">Nouveau rôle</button>`,
  (act, el) => { if(act === 'role') return editRole(Number(el.dataset.id)); if(act === 'nouveau') return editRole(null); });
}
function editRole(id){
  const r = id ? ST.roles.find(x => x.id === id) : null;
  ST.draft = Object.assign({}, r ? r.droits : {});
  ouvrir('paRole', `<h3>${r ? 'Modifier le rôle' : 'Nouveau rôle'}</h3>
    <label class="pa-lab" for="paNomR">Nom du rôle</label><input id="paNomR" class="pa-in" maxlength="40" value="${E(r ? r.nom : '')}" placeholder="Ex : Assistant">
    <div class="pa-sec">Droits de départ</div>${widget(ST.draft)}
    <button type="button" class="pa-b ok wide" data-act="save">Enregistrer</button>
    ${r ? '<button type="button" class="pa-b no wide" data-act="suppr">Supprimer ce rôle</button>' : ''}`,
  async act => {
    if(act === 'save'){
      const nom = document.getElementById('paNomR').value.trim();
      if(!nom){ toast('Écris un nom pour le rôle', 'info'); return; }
      const droits = nettoyer(ST.draft);
      const q = r ? sb.from('portail_roles').update({ nom, droits }).eq('id', r.id) : sb.from('portail_roles').insert({ nom, droits });
      const { error } = await q;
      if(error){ toast(/duplicate|unique/i.test(error.message || '') ? 'Ce nom existe déjà' : 'Impossible d\'enregistrer', 'error'); return; }
      toast('Rôle enregistré'); await charger(); agCloseSheet('paRole'); ecranRoles();
    } else if(act === 'suppr'){
      if(!await agConfirm('Supprimer le rôle « ' + r.nom + ' » ?\nLes membres qui l\'ont gardent leurs droits.', { ok: 'Supprimer' })) return;
      const { error } = await sb.from('portail_roles').delete().eq('id', r.id);
      if(error){ toast('Impossible de supprimer', 'error'); return; }
      toast('Rôle supprimé'); await charger(); agCloseSheet('paRole'); ecranRoles();
    }
  });
}

// ---------- Partager UNE séance (checklist) avec des membres ----------
// Chaque ligne = une personne + un niveau pour cette séance : Aucun / Voir / Cocher / Cocher et noter.
// Le choix s'enregistre tout de suite. « Aucun » retire l'accès à cette séance, immédiatement.
const NIVEAUX = [['', 'Aucun'], ['voir', 'Voir'], ['cocher', 'Cocher'], ['noter', 'Cocher et noter']];
async function paPartager(prepId){
  ouvrir('paPart', '<h3>Partager cette séance</h3><div class="ag-empty">Chargement...</div>');
  let acces = [];
  try {
    await charger();
    const r = await sb.from('portail_acces').select('*').eq('preparation_id', prepId);
    if(r.error) throw r.error; acces = r.data || [];
  } catch(e){ agCloseSheet('paPart'); toast('Impossible de charger le partage', 'error'); return; }
  const actifs = ST.membres.filter(m => m.statut === 'accepte');
  // Galeries clients (serveur galerie) : on les lit seulement si la Galerie de la Super App est déjà connectée (mot de passe admin)
  let gals = [];
  try {
    if(typeof galList !== 'undefined' && Array.isArray(galList) && galList.length) gals = galList;
    else if(typeof galApi === 'function' && typeof galPwd !== 'undefined' && galPwd){ const rg = await galApi('/api/admin/galeries'); gals = Array.isArray(rg) ? rg : []; }
  } catch(e){ gals = []; }
  const galOpts = d => {
    const cur = d && d.galerie_lien ? String(d.galerie_lien) : '';
    let h = '<option value="">Aucune galerie</option>', trouve = !cur;
    gals.forEach(g => {
      const lien = (typeof galClientLink === 'function') ? galClientLink(g.code) : '';
      if(!lien) return;
      const nom = ((typeof galTitre === 'function' ? galTitre(g) : '') || g.nomClient || 'Galerie') + ' (' + g.code + ')';
      if(lien === cur) trouve = true;
      h += `<option value="${E(lien)}"${lien === cur ? ' selected' : ''}>${E(nom)}</option>`;
    });
    if(!trouve) h += `<option value="${E(cur)}" selected>${E(d.galerie_nom || 'Galerie déjà partagée')}</option>`;
    return h;
  };
  const dr = mid => { const a = acces.find(x => x.membre_id === mid); return a && a.droits ? a.droits : null; };
  const niv = mid => { const d = dr(mid); return d ? (d.checklist || 'voir') : ''; };
  ouvrir('paPart', `<h3>Partager cette séance</h3>
    <p class="pa-p">Choisis ce que chaque personne peut faire <b>sur cette séance seulement</b>. Elle ne voit rien d'autre de toi. « Aucun » retire l'accès tout de suite.</p>
    ${actifs.length ? actifs.map(m => {
      const r = ST.roles.find(x => x.id === m.role_id), d = dr(m.membre_id) || {};
      return `<div class="pa-dr" data-bloc="${E(m.membre_id)}"><b>${E(nomDe(m))}${r ? ' <small class="pa-sm">' + E(r.nom) + '</small>' : ''}</b>
        <div class="pa-lvs" data-m="${E(m.membre_id)}">${NIVEAUX.map(o => `<button type="button" data-act="lv" data-v="${o[0]}" class="${niv(m.membre_id) === o[0] ? 'on' : ''}">${E(o[1])}</button>`).join('')}</div>
        <div class="pa-acts" ${niv(m.membre_id) ? '' : 'hidden'}><div class="pa-sec">Actions précises</div>${cases(d, ACT_SEANCE).replace(/class="pa-ck/g, 'data-act="ck" class="pa-ck')}
        <div class="pa-sec">Galerie client à voir</div><select class="pa-sel pa-gal" aria-label="Galerie client à voir">${galOpts(d)}</select>
        <p class="pa-p small">${gals.length ? 'Le membre ouvre la galerie comme un client la voit, sans ton mot de passe. Pour la fermer, choisis « Aucune galerie » (un lien déjà copié continue de marcher tant que la galerie existe : change le code de la galerie pour le couper).' : 'Pour choisir une galerie ici, ouvre d\'abord la Galerie dans la Super App (tu y entres ton mot de passe galerie), puis reviens.'}</p></div></div>`;
    }).join('') : '<div class="ag-empty">Aucun membre accepté pour l\'instant.</div><button type="button" class="pa-b wide" data-act="portail">Ouvrir le portail équipe</button>'}`,
  async (act, el) => {
    if(act === 'portail'){ agCloseSheet('paPart'); return paOuvrir(); }
    if(act !== 'lv' && act !== 'ck' && act !== 'gal') return;
    const bloc = el.closest('[data-bloc]'), mid = bloc.dataset.bloc, g = bloc.querySelector('.pa-lvs');
    const zone = bloc.querySelector('.pa-acts');
    const lire = () => {
      const on = g.querySelector('button.on'), d = { checklist: on ? on.dataset.v : '' };
      Array.prototype.forEach.call(zone.querySelectorAll('.pa-ck.on'), c => { d[c.dataset.ck] = true; });
      const gs = zone.querySelector('select.pa-gal');
      if(gs && gs.value){ d.galerie_lien = gs.value; d.galerie_nom = gs.options[gs.selectedIndex].textContent; }
      return d;
    };
    let v;
    if(act === 'lv'){
      v = el.dataset.v;
      if(el.classList.contains('on')) return;
      const avant = g.querySelector('button.on'), avantV = avant ? avant.dataset.v : '';
      Array.prototype.forEach.call(g.children, b => b.classList.toggle('on', b === el));
      // Premier partage : on coche d'office les actions de base de cette personne
      if(!avantV && v){
        const m = ST.membres.find(x => x.membre_id === mid), base = (m && m.droits) || {};
        Array.prototype.forEach.call(zone.querySelectorAll('.pa-ck'), c => { const on = base[c.dataset.ck] === true; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
      }
      zone.hidden = !v;
    } else {
      const cur = g.querySelector('button.on');
      if(!cur || !cur.dataset.v) return;
      if(act === 'ck'){ el.classList.toggle('on'); el.setAttribute('aria-pressed', String(el.classList.contains('on'))); }
      v = cur.dataset.v;
    }
    let error;
    if(!v) ({ error } = await sb.from('portail_acces').delete().eq('membre_id', mid).eq('preparation_id', prepId));
    else ({ error } = await sb.from('portail_acces').upsert({ admin_id: ST.uid, membre_id: mid, preparation_id: prepId, droits: lire() }, { onConflict: 'membre_id,preparation_id' }));
    if(error){ toast('Impossible d\'enregistrer', 'error'); return; }
    toast(v ? 'Enregistré' : 'Accès retiré');
  });
}
window.portailPartager = paPartager;

// ---------- Notes et classement de l'équipe (calculés par la base, jamais saisis à la main) ----------
async function paClassement(){
  ouvrir('paClass', '<h3>Notes de l\'équipe</h3><div class="ag-empty">Chargement...</div>');
  try { await charger(); } catch(e){ agCloseSheet('paClass'); toast('Impossible de charger les notes', 'error'); return; }
  const L = ST.membres.filter(m => m.statut === 'accepte').map(m => ({ m, n: ST.notes[m.membre_id] || null }));
  L.sort((x, y) => (y.n && y.n.score != null ? y.n.score : -1) - (x.n && x.n.score != null ? x.n.score : -1));
  const aide = L.filter(x => x.n && x.n.score != null && x.n.score < 50);
  const top = L.filter(x => x.n && x.n.score != null && x.n.score >= 85);
  ouvrir('paClass', `<h3>Notes de l'équipe</h3>
    <p class="pa-p">La note (0 à 100) se calcule toute seule sur les 90 derniers jours : <b>tâches</b> faites et à temps (40), <b>assiduité</b> sur les séances partagées (30), <b>ponctualité</b> des arrivées (15), <b>fiabilité</b> des séances clôturées (15). Aucune note n'est saisie à la main.</p>
    ${top.length ? `<div class="pa-box ok"><b>Ils travaillent très bien</b><small class="pa-sm">${top.map(x => E(nomDe(x.m))).join(', ')}</small></div>` : ''}
    ${aide.length ? `<div class="pa-box no"><b>À accompagner</b><small class="pa-sm">${aide.map(x => E(nomDe(x.m))).join(', ')}</small></div>` : ''}
    ${L.length ? L.map((x, i) => { const lv = niveauNote(x.n ? x.n.score : null); return `<button type="button" class="pa-m" data-act="fiche" data-id="${x.m.id}"><span class="pa-rang">${i + 1}</span><span class="pa-note ${lv[1]}">${x.n && x.n.score != null ? x.n.score : '-'}</span><span class="pa-d"><b>${E(nomDe(x.m))}</b><small>${E(lv[0])}${x.n && x.n.taches_total ? ' - ' + x.n.taches_faites + '/' + x.n.taches_total + ' tâches' : ''}${x.n && x.n.seances ? ' - ' + x.n.seances_actives + '/' + x.n.seances + ' séances' : ''}</small></span></button>`; }).join('') : '<div class="ag-empty">Aucun membre accepté pour l\'instant.</div>'}`,
  (act, el) => { if(act === 'fiche') return ficheMembre(Number(el.dataset.id)); });
}

// ---------- Signalements de matériel faits par l'équipe ----------
const SIG_FR = { casse: 'Cassé', perdu: 'Perdu', a_reparer: 'À réparer', etat: 'État mis à jour' };
async function paSignalements(){
  ouvrir('paSig', '<h3>Signalements de matériel</h3><div class="ag-empty">Chargement...</div>');
  const charge = async () => {
    await charger();
    const r = await sb.from('portail_signalements').select('*').order('created_at', { ascending: false }).limit(60);
    const mt = await sb.from('materiel').select('id,nom');
    if(r.error) throw r.error;
    const nom = {}; ((mt && mt.data) || []).forEach(x => { nom[x.id] = x.nom; });
    const nomM = mid => { const m = ST.membres.find(x => x.membre_id === mid); return m ? nomDe(m) : 'Un membre'; };
    ST.photos = ST.photos || {};
    const L = r.data || []; L.forEach(x => { if(x.photo_url) ST.photos['s' + x.id] = x.photo_url; });
    ouvrir('paSig', `<h3>Signalements de matériel</h3><p class="pa-p">Ce sont des <b>propositions</b> : ton matériel n'est jamais modifié tout seul. Une fois réglé, marque-le « Traité ».</p>
      ${L.length ? L.map(x => `<div class="pa-att ${x.traite ? 'pa-fini' : ''}"><span class="pa-d"><b>${E(nom[x.materiel_id] || 'Objet')} - ${E(SIG_FR[x.type] || x.type)}</b><small>${E(nomM(x.membre_id))} - ${E(quand(x.created_at))}</small>${x.note ? `<small>${E(x.note)}</small>` : ''}</span>
        ${x.photo_url ? `<button type="button" data-act="img" data-id="s${x.id}" class="pa-th"><img src="${E(x.photo_url)}" alt="Photo"></button>` : ''}
        <span class="pa-row"><button type="button" class="pa-b${x.traite ? '' : ' ok'}" data-act="traite" data-id="${x.id}" data-v="${x.traite ? '0' : '1'}">${x.traite ? 'Rouvrir' : 'Traité'}</button></span></div>`).join('') : '<div class="ag-empty">Aucun signalement.</div>'}`,
    async (act, el) => {
      if(act === 'img'){ const u = ST.photos && ST.photos[el.dataset.id]; if(u) ouvrir('paImg', `<h3>Photo</h3><img class="pa-big" src="${E(u)}" alt="">`); return; }
      if(act !== 'traite') return;
      const { error } = await sb.from('portail_signalements').update({ traite: el.dataset.v === '1' }).eq('id', Number(el.dataset.id));
      if(error){ toast('Impossible d\'enregistrer', 'error'); return; }
      await charge().catch(() => {});
    });
  };
  try { await charge(); } catch(e){ agCloseSheet('paSig'); toast('Impossible de charger les signalements', 'error'); }
}

// ---------- Kits partagés avec un membre (lecture seule) ----------
// Le membre ne lit que le nom, la description, le lieu et les éléments du kit (jamais de prix, de client ni de téléphone).
async function paKits(mid, nom){
  ouvrir('paKits', `<h3>Kits de ${E(nom)}</h3><div class="ag-empty">Chargement...</div>`);
  let kits = [], part = new Set();
  try {
    const a = await sb.from('kits').select('id,nom,lieu').order('nom');
    const b = await sb.from('portail_kits').select('kit_id').eq('membre_id', mid);
    if(a.error || b.error) throw (a.error || b.error);
    kits = a.data || []; part = new Set((b.data || []).map(x => x.kit_id));
  } catch(e){ agCloseSheet('paKits'); toast('Impossible de charger les kits', 'error'); return; }
  ouvrir('paKits', `<h3>Kits de ${E(nom)}</h3><p class="pa-p">Choisis les kits que cette personne peut <b>voir</b>, en lecture seule. « Non partagé » retire l'accès tout de suite.</p>
    ${kits.length ? kits.map(k => `<div class="pa-dr"><b>${E(k.nom)}${k.lieu ? ' <small class="pa-sm">' + E(k.lieu) + '</small>' : ''}</b><div class="pa-lvs" data-k="${k.id}"><button type="button" data-act="ks" data-v="" class="${part.has(k.id) ? '' : 'on'}">Non partagé</button><button type="button" data-act="ks" data-v="1" class="${part.has(k.id) ? 'on' : ''}">Partagé</button></div></div>`).join('') : '<div class="ag-empty">Tu n\'as pas encore de kit.</div>'}`,
  async (act, el) => {
    if(act !== 'ks' || el.classList.contains('on')) return;
    const g = el.parentElement, kid = Number(g.dataset.k);
    let error;
    if(el.dataset.v) ({ error } = await sb.from('portail_kits').upsert({ membre_id: mid, kit_id: kid }, { onConflict: 'membre_id,kit_id' }));
    else ({ error } = await sb.from('portail_kits').delete().eq('membre_id', mid).eq('kit_id', kid));
    if(error){ toast('Impossible d\'enregistrer', 'error'); return; }
    Array.prototype.forEach.call(g.children, b => b.classList.toggle('on', b === el));
    toast(el.dataset.v ? 'Kit partagé' : 'Accès au kit retiré');
  });
}

// ---------- Tâches données à un membre ----------
const TACHE_FR = { a_faire: 'À faire', fait: 'Faite : à valider', valide: 'Validée' };
async function paTaches(mid, nom){
  const charge = async () => {
    const r = await sb.from('portail_taches').select('*').eq('membre_id', mid).order('id', { ascending: false });
    if(r.error) throw r.error;
    const L = r.data || [];
    ouvrir('paTaches', `<h3>Tâches de ${E(nom)}</h3>
      <div class="pa-box"><b>Nouvelle tâche</b><input id="paTT" class="pa-in" maxlength="200" placeholder="Ex : recharger les batteries"><input id="paTD" class="pa-in" maxlength="500" placeholder="Détail (facultatif)"><label class="pa-lab" for="paTE">Pour le (facultatif)</label><input id="paTE" class="pa-in" type="date"><button type="button" class="pa-b ok wide" data-act="add">Donner la tâche</button></div>
      <div class="pa-sec">Tâches (${L.length})</div>
      ${L.length ? L.map(t => `<div class="pa-att"><span class="pa-d"><b>${E(t.titre)}</b><small>${E(TACHE_FR[t.statut] || t.statut)}${t.echeance ? ' - pour le ' + E(t.echeance) : ''}${t.fait_le ? ' - faite le ' + E(quand(t.fait_le)) : ''}</small>${t.detail ? `<small>${E(t.detail)}</small>` : ''}${t.commentaire ? `<small>Commentaire : ${E(t.commentaire)}</small>` : ''}${t.photo_url && /^data:image\//.test(t.photo_url) ? `<img class="pa-big" src="${E(t.photo_url)}" alt="Photo jointe">` : ''}</span>
        <span class="pa-row">${t.statut === 'fait' ? `<button type="button" class="pa-b ok" data-act="valider" data-id="${t.id}">Valider</button>` : ''}${t.statut !== 'a_faire' ? `<button type="button" class="pa-b" data-act="rouvrir" data-id="${t.id}">Rouvrir</button>` : ''}<button type="button" class="pa-b no" data-act="suppr" data-id="${t.id}">Supprimer</button></span></div>`).join('') : '<div class="ag-empty">Aucune tâche.</div>'}`,
    async (act, el) => {
      const id = Number(el.dataset.id);
      let error;
      if(act === 'add'){
        const titre = document.getElementById('paTT').value.trim();
        if(!titre){ toast('Écris la tâche', 'info'); return; }
        ({ error } = await sb.from('portail_taches').insert({ membre_id: mid, titre, detail: document.getElementById('paTD').value.trim() || null, echeance: document.getElementById('paTE').value || null }));
        if(!error) toast('Tâche donnée');
      } else if(act === 'valider'){
        ({ error } = await sb.from('portail_taches').update({ statut: 'valide', valide_le: new Date().toISOString() }).eq('id', id));
      } else if(act === 'rouvrir'){
        ({ error } = await sb.from('portail_taches').update({ statut: 'a_faire', fait_le: null, valide_le: null }).eq('id', id));
      } else if(act === 'suppr'){
        if(!await agConfirm('Supprimer cette tâche ?', { ok: 'Supprimer' })) return;
        ({ error } = await sb.from('portail_taches').delete().eq('id', id));
      } else return;
      if(error){ toast('Impossible d\'enregistrer', 'error'); return; }
      await charge().catch(() => {});
    });
  };
  try { await charge(); } catch(e){ toast('Impossible de charger les tâches', 'error'); }
}

// ---------- Suivi en direct d'UNE séance : qui a vérifié quoi ----------
// L'écran se remet à jour tout seul toutes les 15 secondes tant qu'il est ouvert, et avec « Actualiser ».
const ETAT_FR = { pris: 'a coché', pas_pris: 'a décoché', manque: 'signale un problème sur' };
async function paSuivi(prepId){
  ouvrir('paSuivi', '<h3>Vérifications de l\'équipe</h3><div id="paSuiviBody"><div class="ag-empty">Chargement...</div></div>', (act, el) => {
    if(act === 'maj') return charge(false);
    if(act === 'img'){ const u = ST.photos && ST.photos[el.dataset.id]; if(u) ouvrir('paImg', `<h3>Photo</h3><img class="pa-big" src="${E(u)}" alt="">`); }
  });
  ST.photos = {};
  let minuteur = null, canal = null, attente = null;
  const quitter = () => { if(minuteur) clearInterval(minuteur); if(attente) clearTimeout(attente); if(canal){ try { sb.removeChannel(canal); } catch(e){} canal = null; } };
  async function charge(doux){
    const corps = document.getElementById('paSuiviBody');
    if(!corps){ quitter(); return; }
    if(doux && document.getElementById('paImg')) return;
    try {
      await charger();
      const p = await sb.from('preparations').select('titre,items').eq('id', prepId).maybeSingle();
      const c = await sb.from('portail_coches').select('*').eq('preparation_id', prepId).order('id');
      const a = await sb.from('portail_acces').select('membre_id,droits').eq('preparation_id', prepId);
      const ax = await sb.from('portail_actions').select('*').eq('preparation_id', prepId).order('id');
      if(p.error || c.error || a.error || ax.error) throw (p.error || c.error || a.error || ax.error);
      const actions = ax.data || [];
      actions.forEach(x => { if(x.photo_url) ST.photos['a' + x.id] = x.photo_url; });
      const items = ((p.data && p.data.items) || []).filter(i => i && i.nom && !i.inutile);
      const nomItem = {}; items.forEach(i => { nomItem[String(i.id)] = i.nom; });
      const coches = c.data || [], acces = a.data || [];
      coches.forEach(x => { if(x.photo_url) ST.photos[x.id] = x.photo_url; });
      const nomM = mid => { const m = ST.membres.find(x => x.membre_id === mid); return m ? nomDe(m) : 'Un membre'; };
      let h = `<p class="pa-p"><b>${E((p.data && p.data.titre) || 'Séance')}</b> - ce que ton équipe a vérifié. Mise à jour en direct.</p>`;
      if(!acces.length) h += '<div class="ag-empty">Cette séance n\'est partagée avec personne. Utilise « Partager avec l\'équipe ».</div>';
      acces.forEach(ac => {
        const mine = coches.filter(x => x.membre_id === ac.membre_id), last = {};
        mine.forEach(x => { last[x.item_ref] = x; });
        const ver = items.filter(i => last[String(i.id)] && last[String(i.id)].etat === 'pris').length;
        const sig = items.filter(i => last[String(i.id)] && last[String(i.id)].etat === 'manque');
        const pct = items.length ? Math.round(ver * 100 / items.length) : 0;
        const niv = (ac.droits && ac.droits.checklist) || 'voir';
        h += `<div class="pa-att"><span class="pa-d"><b>${E(nomM(ac.membre_id))}</b><small>${niv === 'voir' ? 'Lecture seule : ne peut pas cocher' : 'A vérifié ' + ver + ' sur ' + items.length + (mine.length ? ' - dernière action ' + E(quand(mine[mine.length - 1].created_at)) : ' - rien pour l\'instant')}</small></span>
          ${niv === 'voir' ? '' : `<div class="pa-bar"><i style="width:${pct}%"></i></div>`}
          ${sig.map(i => { const x = last[String(i.id)]; return `<div class="pa-sig"><b>${E(i.nom)}</b>${x.note ? '<span>' + E(x.note) + '</span>' : ''}${x.photo_url ? `<button type="button" data-act="img" data-id="${x.id}" class="pa-th"><img src="${E(x.photo_url)}" alt="Photo"></button>` : ''}</div>`; }).join('')}</div>`;
      });
      if(actions.length){
        h += '<div class="pa-sec">Actions de l\'équipe</div>' + actions.slice().reverse().map(x => `<div class="pa-act"><b>${E(nomM(x.membre_id))}</b> - ${E(ACTIONS['action_' + x.type] || x.type)}${x.item_ref ? ' : ' + E(x.item_ref) : ''}${x.note ? `<small>${E(x.note)}</small>` : ''}${x.photo_url ? `<button type="button" data-act="img" data-id="a${x.id}" class="pa-th"><img src="${E(x.photo_url)}" alt="Photo"></button>` : ''}<small>${E(quand(x.created_at))}</small></div>`).join('');
      }
      const recents = coches.slice(-15).reverse();
      h += '<div class="pa-sec">Dernières actions</div>' + (recents.length ? recents.map(x => `<div class="pa-j"><span>${E(nomM(x.membre_id))} ${E(ETAT_FR[x.etat] || x.etat)} ${E(nomItem[x.item_ref] || 'un élément')}</span><small>${E(quand(x.created_at))}</small></div>`).join('') : '<div class="ag-empty">Rien pour l\'instant.</div>');
      h += '<button type="button" class="pa-b wide" data-act="maj">Actualiser</button>';
      if(document.getElementById('paSuiviBody')) document.getElementById('paSuiviBody').innerHTML = h;
    } catch(e){
      if(!doux && corps) corps.innerHTML = '<div class="ag-empty">Impossible de charger le suivi.</div><button type="button" class="pa-b wide" data-act="maj">Réessayer</button>';
    }
  }
  await charge(false);
  // En direct : la base prévient tout de suite quand un membre coche ou agit. Secours : relecture toutes les 30 s.
  try {
    const bouge = () => { if(attente) return; attente = setTimeout(() => { attente = null; charge(true); }, 400); };
    canal = sb.channel('suivi-' + prepId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portail_coches', filter: 'preparation_id=eq.' + prepId }, bouge)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portail_actions', filter: 'preparation_id=eq.' + prepId }, bouge)
      .subscribe();
  } catch(e){ canal = null; }
  minuteur = setInterval(() => charge(true), canal ? 30000 : 15000);
}
window.portailSuivi = paSuivi;

// ---------- Journal complet (tout le portail) ----------
async function paJournal(){
  ouvrir('paJournal', '<h3>Journal du portail</h3><div class="ag-empty">Chargement...</div>');
  try {
    await charger();
    const r = await sb.from('portail_journal').select('*').order('created_at', { ascending: false }).limit(60);
    if(r.error) throw r.error;
    const nomM = mid => { const m = ST.membres.find(x => x.membre_id === mid); return m ? nomDe(m) : 'Un membre'; };
    const L = r.data || [];
    ouvrir('paJournal', `<h3>Journal du portail</h3><p class="pa-p">Les 60 dernières actions : demandes, acceptations, séances partagées, coches.</p>
      ${L.length ? L.map(x => `<div class="pa-j"><span>${E(nomM(x.membre_id))} - ${E(ACTIONS[x.action] || x.action)}${x.detail && (x.detail.titre || x.detail.note) ? ' : ' + E(x.detail.titre || x.detail.note) : ''}</span><small>${E(quand(x.created_at))}</small></div>`).join('') : '<div class="ag-empty">Rien pour l\'instant.</div>'}`);
  } catch(e){ agCloseSheet('paJournal'); toast('Impossible de charger le journal', 'error'); }
}

// ---------- Les entrées (menu) + pastille « demandes en attente » ----------
let nbAtt = 0;
async function paBadge(){
  try {
    const { data } = await sb.auth.getSession(); if(!data || !data.session) return;
    const r = await sb.from('portail_membres').select('id', { count: 'exact', head: true }).eq('statut', 'en_attente');
    if(r.error) return; nbAtt = r.count || 0;
    document.querySelectorAll('.pa-side .sl, .pa-drawer span:last-child').forEach(el => {
      el.innerHTML = 'Portail équipe' + (nbAtt ? ` <span class="pa-badge">${nbAtt}</span>` : '');
    });
  } catch(e){}
}
// Les boutons « Portail équipe » sont dans le groupe « Gestion globale Henzo Studio » (voir argent.js) : ici on ne met à jour que la pastille.
function paBoutons(){ paBadge(); }
window.portailOuvrir = paOuvrir;
paBoutons(); setTimeout(paBoutons, 1500); setTimeout(paBoutons, 4000); setInterval(paBadge, 60000);

(function paCss(){
  if(document.getElementById('paCss')) return;
  const st = document.createElement('style'); st.id = 'paCss';
  st.textContent = `
.pa-p{font-size:13.5px;line-height:1.5;color:var(--muted);margin:6px 0 12px}.pa-p b{color:var(--text)}.pa-p.small{font-size:12.5px}
.pa-box{padding:12px;border-radius:14px;background:var(--card2);border:1px solid var(--border)}.pa-box>b{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--text)}
.pa-box input,.pa-in,.pa-sel{width:100%;min-height:44px;margin:8px 0 0;border-radius:12px;border:1px solid var(--border);background:var(--card);color:var(--text);padding:0 12px;font-size:14px}
.pa-lab{display:block;margin:10px 0 0;font-size:12.5px;font-weight:700;color:var(--muted)}
.pa-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.pa-b{min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-size:14px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;width:auto!important;margin:0}
.pa-b.wide{display:flex;width:100%!important;margin-top:12px}.pa-b.ok{background:var(--accent);border-color:transparent;color:var(--on-accent,#fff)}.pa-b.no{color:#ff453a;border-color:#ff453a;background:transparent}
.pa-sec{margin:18px 0 8px;font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.pa-att{padding:12px;border-radius:14px;background:var(--card2);margin:6px 0}
.pa-d{display:block;flex:1;min-width:0;text-align:left}.pa-d b{display:block;font-size:14.5px;color:var(--text)}.pa-d small{display:block;font-size:12.5px;color:var(--muted);margin-top:2px;word-break:break-word}
.pa-m{display:flex;align-items:center;gap:10px;width:100%!important;min-height:52px;margin:6px 0;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--text);cursor:pointer;text-align:left}
.pa-chip{flex:0 0 auto;font-size:11.5px;font-weight:700;border-radius:8px;padding:3px 9px;background:var(--card);color:var(--muted)}.pa-chip.accepte{color:#34c759}.pa-chip.retire,.pa-chip.refuse{color:#ff453a}
.pa-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px}.pa-meta small{color:var(--muted)}
.pa-dr{margin:10px 0}.pa-dr>b{display:block;font-size:13.5px;margin-bottom:6px;color:var(--text)}
.pa-seg,.pa-lvs{display:flex;flex-wrap:wrap;gap:6px}.pa-sm{font-weight:500;color:var(--muted);font-size:12px}.pa-seg button,.pa-lvs button{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--muted);font-size:13.5px;font-weight:600;cursor:pointer;width:auto!important;margin:0}
.pa-seg button.on,.pa-lvs button.on{background:var(--accent);border-color:transparent;color:var(--on-accent,#fff)}
.pa-j{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--border);font-size:13px;color:var(--text)}.pa-j small{color:var(--muted)}
.pa-bar{height:10px;border-radius:6px;background:var(--card);overflow:hidden;margin:8px 0}.pa-bar i{display:block;height:100%;background:var(--accent)}
.pa-sig{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--border)}.pa-sig b{font-size:13.5px;color:#ff453a}.pa-sig span{flex:1;font-size:13px;color:var(--text)}
.pa-th{width:44px;height:44px;border-radius:10px;border:1px solid var(--border);padding:0;overflow:hidden;background:var(--card);cursor:pointer;flex:0 0 auto;width:44px!important}.pa-th img{width:100%;height:100%;object-fit:cover;display:block}
.pa-big{width:100%;border-radius:12px;margin-top:8px}
.pa-cks{display:flex;flex-direction:column;gap:6px}
.pa-ck{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--muted);font-size:13.5px;font-weight:600;text-align:left;cursor:pointer;width:100%!important;margin:0}
.pa-ck.on{color:var(--text);border-color:var(--accent)}
.pa-bx{flex:0 0 auto;width:22px;height:22px;border-radius:7px;border:2px solid var(--border);display:inline-block;position:relative}
.pa-ck.on .pa-bx{background:var(--accent);border-color:var(--accent)}
.pa-ck.on .pa-bx:after{content:'';position:absolute;left:6px;top:2px;width:5px;height:11px;border:solid var(--on-accent,#fff);border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}
.pa-acts[hidden]{display:none}
.pa-note{flex:0 0 auto;min-width:44px;height:44px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;background:var(--card);color:var(--muted)}
.pa-note.gros{min-width:64px;height:64px;font-size:26px;border-radius:16px}
.pa-note.top{background:#34c759;color:#06210f}.pa-note.bien{background:var(--accent);color:var(--on-accent,#111)}.pa-note.moyen{background:#ff9f0a;color:#241500}.pa-note.bas{background:#ff453a;color:#2a0805}
.pa-score{display:flex;align-items:center;gap:12px;margin:10px 0}
.pa-nb{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--muted);margin:4px 0}.pa-nb span{flex:0 0 120px}.pa-nb .pa-bar{flex:1;margin:0}.pa-nb b{flex:0 0 40px;text-align:right;color:var(--text)}
.pa-rang{flex:0 0 22px;font-weight:800;color:var(--muted);text-align:center}
.pa-box.ok{border-color:#34c759}.pa-box.no{border-color:#ff453a}.pa-box small.pa-sm{display:block;margin-top:4px}
.pa-fini{opacity:.55}
.pa-act{padding:8px 0;border-top:1px solid var(--border);font-size:13px;color:var(--text)}.pa-act small{display:block;color:var(--muted)}
.pa-badge{display:inline-block;min-width:20px;padding:1px 7px;border-radius:99px;background:var(--accent);color:var(--on-accent,#fff);font-size:11px;font-weight:700;text-align:center;margin-left:4px}`;
  document.head.appendChild(st);
})();
})();
