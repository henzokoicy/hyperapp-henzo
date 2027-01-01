// Choix des photos par le client, à partir d'un portail de dépôt (serveur : galerie-clients/choix.js, page client : choix.html).
// Ici : activer le lien, régler les protections, suivre en direct ce que chaque personne fait, recevoir et télécharger sa sélection.
(function(){
const X = window.__dep; if(!X || window.__depChoixOk) return; window.__depChoixOk = true;
const { D, api, esc, toast, alerte, alerteOn } = X;
let C = null, timer = null, onglet = 'gens', depotId = null;
const pl = n => n > 1 ? 's' : '';
const b = (txt, fn, st, cl) => '<button class="' + (cl || 'btn-ghost') + '" style="width:100%;margin:0;min-height:44px;' + (st || '') + '" onclick="' + fn + '">' + txt + '</button>';
const duree = s => s < 60 ? Math.round(s) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + String(Math.round(s % 3600 / 60)).padStart(2, '0');
const quand = t => { const s = (Date.now() - new Date(t).getTime()) / 1000; if(s < 45) return 'à l\'instant'; if(s < 3600) return 'il y a ' + Math.max(1, Math.round(s / 60)) + ' min'; const d = new Date(t), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? 'à ' + h : 'le ' + d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' à ' + h; };
const jourC = d => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const chemin = () => '/' + depotId + '/choix';
const ancienServeur = e => /404|introuvable/i.test(e.message || '') ? 'Le serveur de la galerie n\'a pas encore cette fonction : il faut le mettre à jour sur Render.' : e.message;
async function lireChoix(){ const j = await api(chemin()); return j.choix; }
async function regler(json, mot){
  const id = depotId;
  try { const j = await api(chemin(), { method: 'PUT', json }); if(id !== depotId) return false; C = j.choix; if(D.cur && D.cur.id === id) D.cur.choix = C; if(mot) toast(mot); return true; }
  catch(e){ agAlert('Impossible : ' + ancienServeur(e)); return false; }
}

// ---------- Dans la fiche du portail ----------
window.depChoixCarte = function(p){
  if(p.dateCorbeille) return '';
  const c = p.choix;
  if(!c) return '<div class="item-card" style="margin:10px 0"><b>Faire choisir les photos à un client</b><div class="ag-hint" style="margin:4px 0 10px">Il reçoit un autre lien, voit des aperçus protégés (jamais tes RAW) et met des cœurs.</div>' + b('Créer le lien de choix', 'depChoixNouveau()', '', 'btn-primary') + '</div>';
  return '<div class="item-card" style="margin:10px 0"><b>Choix des photos par le client</b><div class="ag-hint" style="margin:4px 0 10px">' + (c.ouvert ? 'Le lien de choix est ouvert' + (c.expire ? ' jusqu\'au ' + jourC(c.expire) : '') + '.' : 'Le lien de choix est fermé.') + (c.dernierEnvoi ? ' Dernière sélection reçue : <b>' + esc(c.dernierEnvoi.nom) + '</b>, ' + c.dernierEnvoi.nb + ' photo' + pl(c.dernierEnvoi.nb) + '.' : '') + '</div>' + b('Suivi en direct et sélections', 'depChoixOuvrir()', '', 'btn-primary') + '</div>';
};

// ---------- Protections ----------
const FIL = [['fort', 'Fort : le logo répété sur toute la photo'], ['discret', 'Discret : répété, plus transparent'], ['signature', 'Signature : un seul logo, en bas à droite'], ['aucun', 'Aucun filigrane']];
const TAI = [['900', 'Petite (900 px) : la plus sûre'], ['1200', 'Moyenne (1200 px)'], ['1600', 'Grande (1600 px) : la plus nette']];
const sel = (id, l, v) => '<select id="' + id + '">' + l.map(([k, t]) => '<option value="' + k + '"' + (String(v) === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
const inter = (id, on, titre, aide) => '<label style="display:flex;gap:12px;align-items:center;min-height:48px;margin:10px 0;cursor:pointer"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + ' style="width:24px;height:24px;flex:none;margin:0"><span><b style="display:block">' + titre + '</b><span class="ag-hint" style="margin:0;display:block">' + aide + '</span></span></label>';
function protHtml(p){
  p = p || { filigrane: 'fort', taille: 1600, clicDroit: true };
  return '<label class="ag-lbl">Filigrane</label>' + sel('dcFil', FIL, p.filigrane) + '<label class="ag-lbl">Taille des aperçus</label>' + sel('dcTai', TAI, p.taille) +
    inter('dcClic', p.clicDroit, 'Bloquer l\'enregistrement rapide', 'Clic droit, appui long, glisser et impression') +
    inter('dcNom', p.nomClient, 'Afficher le nom et le numéro du client', 'Par-dessus la photo ouverte en grand : une capture montre qui l\'a faite') +
    inter('dcMasq', p.masquer, 'Flouter quand la page n\'est plus active', 'Le client change d\'application ou de fenêtre');
}
const coche = id => document.getElementById(id).checked, val = id => document.getElementById(id).value;
const protLue = () => ({ filigrane: val('dcFil'), taille: Number(val('dcTai')), clicDroit: coche('dcClic'), nomClient: coche('dcNom'), masquer: coche('dcMasq') });
const DUREES = [['0', 'Sans délai'], ['3', '3 jours'], ['7', '7 jours'], ['14', '14 jours'], ['30', '30 jours'], ['90', '90 jours']];

window.depChoixNouveau = function(){
  if(!D.cur) return; depotId = D.cur.id; arreter();
  agSheet('depChoix', '<h3>Lien de choix pour le client</h3><div class="ag-hint">Le client donne son nom et son WhatsApp, puis choisit. Il ne voit que les photos et les RAW, pas les vidéos ni les documents.</div>' +
    '<label class="ag-lbl">Nombre de photos à choisir (vide = sans limite)</label><input id="dcMax" type="number" min="1" max="5000" inputmode="numeric" placeholder="Ex. 20">' +
    '<label class="ag-lbl">Message pour le client (facultatif)</label><textarea id="dcNote" rows="2" maxlength="400" placeholder="Ex. Choisissez vos 20 photos préférées."></textarea>' +
    '<label class="ag-lbl">Accès</label>' + sel('dcCode', [['1', 'Avec un code à 6 chiffres (recommandé)'], ['0', 'Sans code : le lien suffit']], '1') + '<label class="ag-lbl">Durée du lien</label>' + sel('dcExp', DUREES, '0') +
    '<h4 style="margin:18px 0 0">Protections</h4>' + protHtml() + '<div style="display:grid;gap:8px;margin-top:14px">' + b('Créer le lien', 'depChoixCreer()', '', 'btn-primary') + '</div>');
};
window.depChoixCreer = async function(){
  if(await regler({ max: val('dcMax'), note: val('dcNote'), sansCode: val('dcCode') === '0', expireJours: Number(val('dcExp')), protection: protLue() }, 'Lien de choix créé')){ X.redessiner(); ouvrirSuivi(); }
};
window.depChoixProt = function(){
  arreter();
  agSheet('depChoix', '<h3>Protections</h3>' + protHtml(C.protection) + '<div class="ag-hint">Le client ne reçoit jamais le fichier d\'origine, même sans filigrane. Aucune page web ne peut empêcher une capture d\'écran : le filigrane et le nom affiché restent la vraie protection.</div><div style="display:grid;gap:8px;margin-top:14px">' + b('Enregistrer', 'depChoixProtOk()', '', 'btn-primary') + b('Annuler', 'depChoixOuvrir()') + '</div>');
};
window.depChoixProtOk = async function(){
  const p = protLue(), refaire = p.filigrane !== C.protection.filigrane || p.taille !== C.protection.taille;
  if(p.filigrane === 'aucun' && C.protection.filigrane !== 'aucun' && !(await agConfirm('Enlever le filigrane ? Le client pourra garder des images propres de ' + p.taille + ' px par capture d\'écran.'))) return;
  if(await regler({ protection: p }, refaire ? 'Protections changées : les aperçus se refont' : 'Protections enregistrées')) ouvrirSuivi();
};

// ---------- Suivi en direct ----------
window.depChoixOuvrir = async function(){ if(!D.cur) return; if(depotId !== D.cur.id){ depotId = D.cur.id; C = null; } await ouvrirSuivi(); };
async function ouvrirSuivi(){
  arreter(); const id = depotId;
  if(!C || !C.gens){ agSheet('depChoix', '<h3>Choix des photos</h3><div class="ag-hint">Chargement…</div>'); try { C = await lireChoix(); } catch(e){ if(id === depotId && document.getElementById('depChoix')) agSheet('depChoix', '<h3>Choix des photos</h3><div class="ag-hint warn">' + esc(ancienServeur(e)) + '</div>'); return; } }
  if(!C || id !== depotId) return;
  const t = (ic, nom, fn) => '<button class="ag-act" onclick="' + fn + '"><span>' + agIcon(ic) + '</span>' + nom + '</button>';
  agSheet('depChoix', '<h3>Choix des photos</h3><div id="dcLien"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0"><button class="btn-primary" style="flex:1" onclick="depChoixWhatsapp()">Envoyer sur WhatsApp</button><button class="btn-ghost" style="flex:1" onclick="depChoixCopier()">Copier</button></div>' +
    '<div class="ag-actions" style="margin:10px 0 12px">' + t(C.actif ? 'lock' : 'unlock', C.actif ? 'Fermer' : 'Rouvrir', 'depChoixBascule()') + t('shield', 'Protections', 'depChoixProt()') + t('eye', 'Voir', 'depChoixVoir()') + t('target', 'Nombre', 'depChoixMax()') +
      t('chat', 'Message', 'depChoixNote()') + t('key', C.code ? 'Nouveau code' : 'Ajouter code', 'depChoixCode()') + t('calendar', 'Délai', 'depChoixDelai()') + t('refresh', 'Actualiser', 'depChoixOuvrir()') + '</div>' +
    '<div id="dcCorps" aria-live="off"></div>');
  dessiner(); timer = setInterval(suivre, 3000);
}
function arreter(){ clearInterval(timer); timer = null; }
let occupe = false;
async function suivre(){
  if(!document.getElementById('dcCorps')){ arreter(); return; } if(document.hidden || occupe) return;
  occupe = true; const id = depotId;
  try { const c = await lireChoix(); if(c && id === depotId){ C = c; if(D.cur && D.cur.id === id) D.cur.choix = c; C.coupe = false; dessiner(); } } catch(e){ if(C && id === depotId){ C.coupe = true; dessiner(); } } finally { occupe = false; }
}
const VERBE = { arrive: 'a ouvert les photos', revient: 'est de retour', coeur: 'a mis un cœur sur', retire: 'a retiré le cœur de', envoie: 'a fini et envoyé', rouvert: 'peut à nouveau choisir' };
function carteGens(g){
  const n = C.max || 0, etat = g.envoye ? '<b style="color:var(--lime,#b6d86a)">Sélection reçue ' + quand(g.envoye) + '</b>' : g.enLigne ? '<b style="color:var(--lime,#b6d86a)">En ligne' + (g.ici ? ' · regarde ' + esc(g.ici) : '') + '</b>' : 'Vu ' + quand(g.vu);
  const st = (v, t) => '<div style="text-align:center;min-width:0"><div style="font-size:19px;font-weight:700">' + v + '</div><div class="ag-hint" style="margin:0;font-size:11.5px">' + t + '</div></div>';
  return '<div class="item-card" style="margin:8px 0"><div style="font-weight:700;font-size:16px;overflow-wrap:anywhere">' + esc(g.nom) + '</div><div class="ag-hint" style="margin:0">+' + esc(g.tel) + '</div><div style="font-size:13px;margin:4px 0 10px">' + etat + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:10px">' + st(g.nb + (n ? '/' + n : ''), 'choisies') + st(g.vues + '/' + C.total, 'ouvertes') + st(g.retraits, 'retirées') + st(duree(g.temps), 'sur la page') + '</div>' +
    (g.message ? '<div class="ag-hint" style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 10px">« ' + esc(g.message) + ' »</div>' : '') +
    (g.retire ? b('Remettre dans la liste', 'depChoixGens(\'remettre\',\'' + g.id + '\')') : '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + (g.nb ? b('Voir ses photos', 'depChoixVoirSel(\'' + g.id + '\')', '', 'btn-primary') + b('Télécharger', 'depChoixTel(\'' + g.id + '\')') + b('Copier les noms', 'depChoixNoms(\'' + g.id + '\')') : '') + b('WhatsApp', 'depChoixEcrire(\'' + g.id + '\')') + (g.envoye ? b('Rouvrir son choix', 'depChoixGens(\'rouvrir\',\'' + g.id + '\')') : '') + b('Retirer de la liste', 'depChoixGens(\'retirer\',\'' + g.id + '\')') + '</div>') + '</div>';
}
function mettre(el, h){ if(el && el.__h !== h){ el.__h = h; el.innerHTML = h; } }
function dessiner(){
  const corps = document.getElementById('dcCorps'); if(!corps || !C) return;
  mettre(document.getElementById('dcLien'), '<div class="item-card" style="margin:10px 0 6px"><div class="ag-hint" style="margin:0">Lien pour le client</div><div style="word-break:break-all;font-size:13px">' + esc(C.lien) + '</div>' + (C.code ? '<div class="ag-hint" style="margin:8px 0 0">Code</div><div style="font-size:26px;letter-spacing:6px;font-weight:700">' + esc(C.code) + '</div>' : '') + '</div>' + (C.ouvert ? '' : '<div class="ag-hint warn">Le lien est fermé' + (C.actif ? ' (délai dépassé)' : '') + ' : le client ne peut plus choisir.</div>'));
  const ici = C.gens.filter(g => !g.retire), caches = C.gens.length - ici.length, prep = C.total - C.pretes - C.echecs, nom = {}; C.gens.forEach(g => { nom[g.id] = g.nom; });
  const infos = (C.coupe ? '<div class="ag-hint warn">Connexion perdue : nouvel essai automatique…</div>' : '') +
    (prep > 0 && C.ouvert ? '<div class="item-card" style="margin:8px 0"><b>Préparation des photos protégées</b><div style="height:8px;border-radius:6px;background:rgba(128,128,128,.25);overflow:hidden;margin:8px 0 4px"><div style="height:100%;width:' + Math.floor((C.pretes + C.echecs) * 100 / C.total) + '%;background:var(--lime,#b6d86a)"></div></div><div class="ag-hint" style="margin:0">' + C.pretes + ' sur ' + C.total + '. Tu peux déjà envoyer le lien.</div></div>' : '') +
    (C.total ? '' : '<div class="ag-hint warn">Aucune photo dans ce portail. Ajoute des fichiers avec le lien de dépôt.</div>') +
    (C.echecs ? '<div class="ag-hint warn">' + C.echecs + ' photo' + pl(C.echecs) + ' sans aperçu possible : le client ne ' + (C.echecs > 1 ? 'les' : 'la') + ' voit pas.</div>' : '') + (C.horsChoix ? '<div class="ag-hint">' + C.horsChoix + ' autre' + pl(C.horsChoix) + ' fichier' + pl(C.horsChoix) + ' (vidéo, document, HEIC…) non montré' + pl(C.horsChoix) + ' au client.</div>' : '');
  const tab = (k, t) => '<button class="btn-ghost" aria-pressed="' + (onglet === k) + '" style="flex:1;margin:0;min-height:44px;' + (onglet === k ? 'outline:2px solid var(--lime,#b6d86a);outline-offset:-2px' : '') + '" onclick="depChoixOnglet(\'' + k + '\')">' + t + '</button>';
  const montre = onglet === 'caches' && caches ? C.gens.filter(g => g.retire) : ici;
  const liste = onglet === 'direct' ? (C.journal.length ? C.journal.slice().reverse().map(e => '<div style="display:flex;gap:10px;justify-content:space-between;padding:10px 2px;border-bottom:1px solid var(--border)"><div style="min-width:0;overflow-wrap:anywhere;font-size:14px"><b>' + esc(nom[e.g] || 'Client') + '</b> ' + VERBE[e.a] + (e.a === 'envoie' ? ' ' + esc(e.n) + ' photo' + pl(+e.n) : e.n ? ' <b>' + esc(e.n) + '</b>' : '') + '</div><div class="ag-hint" style="margin:0;white-space:nowrap;font-size:12px">' + quand(e.t) + '</div></div>').join('') : '<div class="ag-hint" style="text-align:center;margin:16px 0">Rien pour l\'instant. Tout s\'affichera ici en direct.</div>')
    : (montre.length ? montre.map(carteGens).join('') : '<div class="ag-hint" style="text-align:center;margin:16px 0">Personne n\'a encore ouvert le lien.</div>') + (caches ? b(onglet === 'caches' ? 'Revenir à la liste' : 'Personnes retirées (' + caches + ')', 'depChoixOnglet(\'' + (onglet === 'caches' ? 'gens' : 'caches') + '\')', 'margin-top:8px') : '');
  const note = C.push ? '' : '<div style="margin-top:12px">' + b(alerteOn() ? 'Alertes : activées sur cet appareil' : 'Activer les alertes sur cet appareil', 'depotsAlertes()') + '</div>';
  mettre(corps, infos + '<div style="display:flex;gap:8px;margin:12px 0 6px">' + tab('gens', 'Clients (' + ici.length + ')') + tab('direct', 'En direct') + '</div>' + liste + note);
}
window.depChoixOnglet = k => { onglet = k; dessiner(); };
const msg = () => 'Bonjour. Voici vos photos à choisir (' + D.cur.nom + ') :\n' + C.lien + (C.code ? '\nCode : ' + C.code : '') + '\nTouchez le cœur des photos que vous voulez' + (C.max ? ' (' + C.max + ' au maximum)' : '') + ', puis « J\'ai fini » pour nous envoyer votre sélection.';
window.depChoixWhatsapp = () => { window.open('https://wa.me/?text=' + encodeURIComponent(msg()), '_blank'); };
window.depChoixCopier = async () => { try { await navigator.clipboard.writeText(msg()); toast('Lien et code copiés'); } catch(e){ agAlert(msg()); } };
window.depChoixVoir = () => { window.open(C.lien, '_blank'); };
window.depChoixBascule = async () => { const on = !C.actif; if(await regler({ actif: on }, on ? 'Lien de choix rouvert' : 'Lien de choix fermé')) ouvrirSuivi(); };
window.depChoixCode = async () => { if(C.code && !(await agConfirm('Créer un nouveau code ? L\'ancien ne marchera plus et les clients devront entrer le nouveau. Leurs cœurs sont gardés.'))) return; if(await regler({ nouveauCode: true }, 'Nouveau code créé')) ouvrirSuivi(); };
window.depChoixMax = async () => { const v = await agPrompt('Nombre de photos à choisir (0 = sans limite)', String(C.max || 0)); if(v == null) return; if(!/^\d{1,4}$/.test(v.trim())){ agAlert('Écris un nombre, par exemple 20.'); return; } if(await regler({ max: Number(v) }, 'Nombre enregistré')) dessiner(); };
window.depChoixNote = async () => { const v = await agPrompt('Message affiché au client', C.note || ''); if(v == null) return; await regler({ note: v }, 'Message enregistré'); };
window.depChoixDelai = () => { arreter(); agSheet('depChoix', '<h3>Durée du lien de choix</h3><div class="ag-hint">' + (C.expire ? 'Fin actuelle : ' + jourC(C.expire) + '.' : 'Aucun délai actuellement.') + ' Le nouveau délai compte à partir d\'aujourd\'hui.</div>' + sel('dcExp', DUREES, '0') + '<div style="display:grid;gap:8px;margin-top:14px">' + b('Enregistrer', 'depChoixDelaiOk()', '', 'btn-primary') + b('Annuler', 'depChoixOuvrir()') + '</div>'); };
window.depChoixDelaiOk = async () => { if(await regler({ expireJours: Number(val('dcExp')) }, 'Délai enregistré')) ouvrirSuivi(); };
const gens = id => C.gens.find(g => g.id === id);
window.depChoixGens = async (quoi, id) => {
  const g = gens(id); if(!g) return;
  if(quoi === 'retirer' && !(await agConfirm('Retirer ' + g.nom + ' de la liste ? Ses choix sont gardés et tu pourras remettre cette personne.'))) return;
  if(quoi === 'rouvrir' && !(await agConfirm('Rouvrir le choix de ' + g.nom + ' ? Ses cœurs sont gardés et il faudra renvoyer la sélection.'))) return;
  if(await regler({ [quoi]: id }, quoi === 'rouvrir' ? 'Choix rouvert' : quoi === 'retirer' ? 'Personne retirée' : 'Personne remise')) dessiner();
};
window.depChoixEcrire = id => { const g = gens(id); window.open('https://wa.me/' + g.tel + '?text=' + encodeURIComponent('Bonjour ' + g.nom + ', '), '_blank'); };
window.depChoixNoms = async id => { const t = gens(id).noms.join(', '); try { await navigator.clipboard.writeText(t); toast('Noms copiés (à coller dans la recherche de Lightroom)'); } catch(e){ agAlert(t); } };
window.depChoixVoirSel = id => { const g = gens(id); arreter(); agCloseSheet('depChoix'); X.montrerChoix(g.nom, g.cles); };
window.depChoixTel = async id => { const s = new Set(gens(id).cles), l = (D.fichiers || []).filter(f => s.has(f.cle)); if(!l.length){ agAlert('La liste des fichiers n\'est pas encore chargée. Réessaie dans un instant.'); return; } await X.telecharger(l); };

// ---------- Alertes partout dans l'application ----------
let depuis = 0, pause = 0, veilleOccupe = false, tour = 0;
async function veille(){
  tour++; if(veilleOccupe || Date.now() < pause || (document.hidden && (!alerteOn() || tour % 4))) return; veilleOccupe = true;
  try {
    if(typeof galPwd === 'undefined') return;
    if(!galPwd){ const m = typeof getGaleriePwd === 'function' ? await getGaleriePwd() : ''; if(!m){ pause = Date.now() + 60000; return; } if(!galPwd) galPwd = m; }
    const j = await galApi('/api/admin/choix/direct' + (depuis ? '?depuis=' + depuis : '')); const avant = depuis; depuis = j.evts.length ? j.evts[j.evts.length - 1].t : avant || j.maintenant;
    const par = {}; j.evts.forEach(e => { (par[e.depot + e.g] = par[e.depot + e.g] || []).push(e); });
    Object.values(par).forEach(l => {
      const nb = a => l.filter(e => e.a === a), fin = nb('envoie').pop(), plus = nb('coeur'), moins = nb('retire'), d = [];
      if(fin) d.push('a fini : ' + fin.n + ' photo' + pl(+fin.n) + ' choisie' + pl(+fin.n));
      else { if(nb('arrive').length) d.push('a ouvert les photos'); else if(nb('revient').length) d.push('est de retour'); if(plus.length) d.push(plus.length > 1 ? 'a mis ' + plus.length + ' cœurs' : 'a mis un cœur sur ' + plus[0].n); if(moins.length) d.push(moins.length > 1 ? 'a retiré ' + moins.length + ' cœurs' : 'a retiré le cœur de ' + moins[0].n); }
      if(!d.length) return; const t = l[0].nom + ' ' + d.join(', ');
      if(!document.hidden && !document.getElementById('dcCorps')) toast(t);
      if(!j.push && alerteOn() && (document.hidden || fin)) alerte(fin ? 'Sélection terminée' : 'Choix des photos', t, 'choix-' + l[0].depot + l[0].g, false);
    });
  } catch(e){ pause = Date.now() + (e && e.code === 401 || /404/.test(e && e.message) ? 600000 : 20000); } finally { veilleOccupe = false; }
}
setInterval(veille, 5000);
// Ouverture depuis une notification : /?tab=galerie&depot=ID
(function lien(n){ const id = window.__depotDeep; if(!id || n > 40) return; if(typeof galApi !== 'function' || typeof galPwd === 'undefined' || !galPwd){ setTimeout(() => lien(n + 1), 700); return; } window.__depotDeep = null; X.ouvrirPortail(id).then(() => { if(D.cur && D.cur.id === id) depChoixOuvrir(); }); })(0);
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'choix-photos', s: 'Galerie', t: 'Faire choisir les photos à un client', q: 'Dans un portail de dépôt, crée le lien de choix : le client voit des aperçus protégés, met des cœurs et t\'envoie sa sélection. Tu suis tout en direct.', ou: 'Galerie > Dépôt de fichiers > un portail', m: 'choix sélection client cœur raw filigrane protection direct', go: ['depotsOuvrir', []] });
if(D.cur) X.redessiner();
})();
