// Portail de dépôt : un lien + un code pour que quelqu'un t'envoie de gros fichiers (rushs, RAW, photos, documents).
// Les fichiers vont directement dans le stockage R2 de la galerie (reprise automatique côté dépôt). Ici : créer, partager, récupérer, supprimer.
(function(){
if(window.__depotsOk) return; window.__depotsOk = true;
const D = { filtre: (function(){ try { return localStorage.getItem('depFiltre') || 'tous'; } catch(e){ return 'tous'; } })(), liste: [], etat: null, cur: null, fichiers: null, enCours: [] };
const SELECT_DUREE = '<select id="dpExp" onchange="document.getElementById(\'dpExpAutre\').style.display = this.value === \'x\' ? \'\' : \'none\'"><option value="0">Sans délai (jamais d\'expiration)</option><option value="1">1 jour</option><option value="3">3 jours</option><option value="7">7 jours</option><option value="14">14 jours</option><option value="30">30 jours</option><option value="90">90 jours</option><option value="x">Autre nombre de jours…</option></select><input id="dpExpAutre" type="number" min="1" max="3650" inputmode="numeric" placeholder="Nombre de jours" style="display:none;margin-top:8px">';
const api = (p, o) => { if(typeof galApi !== 'function') throw new Error('La galerie n\'est pas disponible.'); return galApi('/api/admin/depots' + p, o); };
const oct = n => { n = Number(n) || 0; return n >= 1073741824 ? (n / 1073741824).toFixed(2).replace('.', ',') + ' Go' : n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : n >= 1024 ? Math.round(n / 1024) + ' Ko' : n + ' o'; };
const dateC = d => { try { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); } catch(e){ return ''; } };
const esc = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const toast = m => { if(typeof agToast === 'function') agToast(m); };
async function pret(){
  if(typeof galPwd !== 'undefined' && !galPwd && typeof getGaleriePwd === 'function') galPwd = await getGaleriePwd();
  if(typeof galPwd === 'undefined' || !galPwd){ agAlert('Connecte d\'abord ta galerie (onglet Galerie) : le portail utilise le même mot de passe.'); return false; }
  return true;
}

window.depotsOuvrir = async function(){
  if(!(await pret())) return;
  agSheet('depots', '<h3>Dépôt de fichiers</h3><div class="ag-hint">Chargement…</div>');
  try { D.etat = await api('/etat'); } catch(e){ D.etat = null; }
  if(!D.etat){ agSheet('depots', '<h3>Dépôt de fichiers</h3><div class="ag-hint warn">Le serveur de la galerie n\'a pas encore la fonction de dépôt (il faut le mettre à jour sur Render), ou il est hors ligne.</div>'); return; }
  await depotsRecharger();
};
async function depotsRecharger(){
  try { D.liste = (await api('')).depots || []; } catch(e){ D.liste = []; if(!D.etat || D.etat.r2) agToast('Liste indisponible : ' + e.message); }
  depotsDessine();
}
setInterval(() => { if(!document.hidden && document.getElementById('depotsEntree') && !document.getElementById('dpCours')) depotsSection(true); }, 8000);
// ---------- Alertes : début d'un envoi, progression, fin ----------
// Marche tant que l'application est ouverte (même en arrière-plan sur le téléphone, mais le navigateur peut ralentir ou geler la page).
// Une vraie notification quand l'appli est fermée demande un serveur de notifications (Web Push), pas encore en place.
const alerteOn = () => { try { return localStorage.getItem('depNotif') === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch(e){ return false; } };
async function alerte(titre, corps, tag, muet){
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    const o = { body: corps, icon: '/favicon.ico', badge: '/favicon.ico', tag, renotify: !muet, silent: !!muet, data: { url: location.origin } };
    if(reg && reg.showNotification) await reg.showNotification(titre, o); else new Notification(titre, o);
  } catch(e){}
}
const VU = {};   // id -> { noms: {nom: pct}, init }
async function veille(){
  if(!alerteOn()) return;
  if(typeof galPwd === 'undefined' || !galPwd) return;
  let liste = D.liste; if(!liste.length){ try { D.liste = liste = (await api('')).depots || []; } catch(e){ return; } }
  for(const p of liste.filter(x => x.ouvert)){
    let j; try { j = await api('/' + p.id + '/fichiers'); } catch(e){ continue; }
    const cours = j.enCours || [], v = VU[p.id] || (VU[p.id] = { noms: {}, init: false }), maintenant = {};
    cours.forEach(u => { maintenant[u.nom] = u.taille ? Math.min(99, Math.floor((u.recu || 0) * 100 / u.taille)) : -1; });
    if(v.init){
      Object.keys(maintenant).filter(n => !(n in v.noms)).forEach(n => alerte('Envoi en cours · ' + p.nom, n + ' arrive', 'dep-deb-' + p.id + '-' + n));
      const finis = Object.keys(v.noms).filter(n => !(n in maintenant));
      if(finis.length) alerte(Object.keys(maintenant).length ? 'Fichier reçu · ' + p.nom : 'Tout est reçu · ' + p.nom, finis.join(', '), 'dep-fin-' + p.id + '-' + Date.now());
      const ks = Object.keys(maintenant);
      if(ks.length){ const txt = ks.map(n => n + (maintenant[n] >= 0 ? ' : ' + maintenant[n] + ' %' : '')).join('\n'); if(txt !== v.txt) alerte('Réception · ' + p.nom + ' (' + ks.length + ')', txt, 'dep-prog-' + p.id, true); v.txt = txt; }
      else if(v.txt){ v.txt = ''; try { const reg = await navigator.serviceWorker.getRegistration(); const l = reg ? await reg.getNotifications({ tag: 'dep-prog-' + p.id }) : []; l.forEach(n => n.close()); } catch(e){} }
    }
    v.noms = maintenant; v.init = true;
  }
}
setInterval(veille, 10000);
window.depotsAlertes = async function(){
  if(!('Notification' in window)){ agAlert('Ce navigateur ne gère pas les notifications.'); return; }
  if(alerteOn()){ localStorage.setItem('depNotif', '0'); toast('Alertes de réception désactivées'); depotsSection(); return; }
  if(Notification.permission === 'denied'){ agAlert('Les notifications sont bloquées pour cette application. Autorise-les dans les réglages du téléphone (Réglages > Applications > ce site ou Chrome > Notifications), puis réessaie.'); return; }
  const r = await Notification.requestPermission();
  if(r === 'granted'){ try { localStorage.setItem('depNotif', '1'); } catch(e){} toast('Alertes activées : début, progression et fin des envois'); alerte('Alertes activées', 'Tu seras prévenu quand quelqu\'un t\'envoie des fichiers.', 'dep-test'); veille(); depotsSection(); }
};
async function depotsSection(charger){
  const d = document.getElementById('depotsEntree'); if(!d) return;
  if(charger){ try { D.liste = (await api('')).depots || []; D.okSection = true; } catch(e){ D.okSection = false; } }
  const etatP = p => p.dateCorbeille ? 'corbeille' : p.ouvert ? 'ouverts' : (p.actif === false ? 'fermes' : 'expires');
  const cnt = { tous: 0, ouverts: 0, fermes: 0, expires: 0, corbeille: 0 }; D.liste.forEach(p => { const e = etatP(p); cnt[e]++; if(e !== 'corbeille') cnt.tous++; });
  const filtres = '<div style="margin:0 0 12px"><select id="depFiltreSel" aria-label="Filtre" onchange="depotsFiltre(this.value)">' + [['tous', 'Tous'], ['ouverts', 'Ouverts'], ['fermes', 'Fermés'], ['expires', 'Expirés'], ['corbeille', 'Corbeille']].map(([k, t]) => '<option value="' + k + '"' + (D.filtre === k ? ' selected' : '') + '>Filtre : ' + t + ' (' + cnt[k] + ')</option>').join('') + '</select></div>';
  const liste = D.filtre === 'tous' ? D.liste.filter(p => etatP(p) !== 'corbeille') : D.liste.filter(p => etatP(p) === D.filtre);
  const items = D.okSection === false ? '<div class="ag-hint">Liste indisponible (serveur hors ligne ou pas à jour).</div>' : (liste.length ? liste.map(p => '<div class="ag-coffre" onclick="depotsOuvrirPortail(\'' + p.id + '\')"><div class="h"><div class="t"><div class="e">' + agIcon('download') + '</div><div style="min-width:0"><div class="nm">' + esc(p.nom) + '</div><div class="tag">' + (p.dateCorbeille ? 'Corbeille' : p.ouvert ? 'Ouvert' : (p.actif === false ? 'Fermé' : 'Expiré')) + (typeof p.nb === 'number' ? ' · ' + p.nb + ' fichier' + (p.nb > 1 ? 's' : '') + (p.octets ? ' · ' + oct(p.octets) : '') : '') + (p.sansCode ? ' · sans code' : '') + '</div></div></div><span class="ag-hint" style="margin:0">›</span></div></div>').join('') : '<div class="ag-hint" style="margin:0 2px 10px">' + (D.liste.length ? 'Aucun portail dans cette catégorie.' : 'Aucun portail. Crée un lien (avec ou sans code) pour qu\'on te dépose de gros fichiers.') + '</div>');
  d.innerHTML = '<div class="ag-sec"><h3>Dépôt de fichiers lourds</h3><button onclick="depotsNouveauDirect()">+ Nouveau</button></div>' + filtres + items +
    '<button class="btn-ghost" style="width:100%;margin-top:4px" onclick="depotsAlertes()">' + (alerteOn() ? 'Alertes de réception : activées (toucher pour couper)' : 'Me prévenir quand on m\'envoie des fichiers') + '</button>';
  if(typeof galAppliqueVue === 'function') galAppliqueVue();
}
window.depotsFiltre = k => { D.filtre = k; try { localStorage.setItem('depFiltre', k); } catch(e){} depotsSection(); };
window.depotsOuvrirPortail = async function(id){ if(!(await pret())) return; if(!D.etat){ try { D.etat = await api('/etat'); } catch(e){} } await depotsDetail(id); };
window.depotsNouveauDirect = async function(){ if(!(await pret())) return; if(!D.etat){ try { D.etat = await api('/etat'); } catch(e){} } depotsNouveau(); };
function titreFich(){ const fs = D.fichiers; return 'Fichiers reçus' + (fs ? ' (' + fs.length + ' · ' + oct(fs.reduce((a, f) => a + (f.taille || 0), 0)) + ')' : ''); }
function grilleMaj(){
  const g = document.getElementById('dpGrille'); if(!g) return false; const fs = D.fichiers || [];
  document.getElementById('dpTitre').textContent = titreFich(); document.getElementById('dpBarre').innerHTML = fs.length ? barreHtml() : '';
  g.innerHTML = fs.length ? grilleHtml() : '<div class="ag-hint" style="text-align:center;margin:12px 0">Rien reçu pour l\'instant.</div>'; if(!D.apercus) chargeMinis(); majApercusBox(); observerPlus(); return true;
}
function coursHtml(){
  const e = D.enCours || []; if(!e.length) return '';
  const lignes = e.map(u => {
    const connu = typeof u.recu === 'number', pct = connu && u.taille ? Math.min(99, Math.floor(u.recu * 100 / u.taille)) : null;
    const barre = pct !== null ? '<div style="height:8px;border-radius:6px;background:rgba(128,128,128,.25);overflow:hidden;margin:6px 0 3px"><div style="height:100%;width:' + pct + '%;background:var(--lime,#b6d86a);transition:width .6s"></div></div>' : '<div style="height:8px;border-radius:6px;background:rgba(128,128,128,.25);margin:6px 0 3px"></div>';
    const txt = pct !== null ? pct + ' % · ' + oct(u.recu) + ' sur ' + oct(u.taille) : (connu && u.recu ? oct(u.recu) + ' reçus' : 'Démarrage…');
    return '<div class="item-card" style="margin:6px 0"><b style="word-break:break-all">' + esc(u.nom) + '</b>' + barre + '<div class="ag-hint" style="margin:0">' + txt + '</div></div>';
  }).join('');
  return '<h4 style="margin:14px 0 4px">En cours de réception (' + e.length + ')</h4><div class="ag-hint" style="margin:0 0 4px">Mise à jour toute seule. La barre avance par morceaux de 16 Mo.</div>' + lignes;
}
let suiviTimer = null;
// Aperçus préparés par le serveur : on garde la 1re adresse reçue de chaque miniature (les suivantes ne changent que la signature)
function fusionApercus(j){
  D.apercus = j.apercus || D.apercus; const par = {}; (j.fichiers || []).forEach(x => { par[x.cle] = x; });
  let neuf = false;
  (D.fichiers || []).forEach(f => { const x = par[f.cle]; if(!x) return; if(x.mini && !f.mini){ f.mini = x.mini; neuf = true; } f.sansApercu = !!x.sansApercu; f.attend = !!x.attend; });
  if(neuf) minisMaj(); return neuf;
}
function minisMaj(){
  document.querySelectorAll('.dp-ph').forEach(el => {
    const f = D.fichiers && D.fichiers[+el.dataset.i]; if(!f) return;
    const a = el.querySelector('img');
    if(f.mini && !a){ const im = new Image(); im.decoding = 'async'; im.alt = ''; im.style.cssText = 'width:100%;height:100%;object-fit:cover'; im.onload = () => { el.textContent = ''; el.appendChild(im); }; im.src = f.mini; }
    else if(!f.mini && a){ el.innerHTML = libelleTuile(f); }
  });
}
function libelleTuile(f){ const t = typeFich(f), e = extF(f).toUpperCase() || 'FICHIER'; return (t === 'vid' ? 'VIDÉO' : t === 'pdf' ? 'PDF' : e) + (f.attend ? '<br><span style="font-weight:400;opacity:.7">aperçu…</span>' : ''); }
function apercusHtml(){
  const a = D.apercus, fs = D.fichiers || []; if(!a || !fs.some(f => typeFich(f) === 'raw' || typeFich(f) === 'img')) return '';
  const sans = fs.filter(f => f.sansApercu).length;
  if(a.actif){
    const pc = a.total ? Math.min(100, Math.floor(a.faits * 100 / a.total)) : 0;
    return '<div class="item-card" style="margin:8px 0"><b>Préparation des aperçus</b><div style="height:8px;border-radius:6px;background:rgba(128,128,128,.25);overflow:hidden;margin:8px 0 4px"><div style="height:100%;width:' + pc + '%;background:var(--lime,#b6d86a);transition:width .5s"></div></div><div class="ag-hint" style="margin:0">' + (a.faits + a.echecs) + ' sur ' + a.total + ' · ' + pc + ' %' + (a.echecs ? ' · ' + a.echecs + ' sans aperçu' : '') + '</div></div>';
  }
  return '<div style="display:flex;gap:8px;align-items:center;margin:8px 0"><div class="ag-hint" style="flex:1;margin:0">' + (sans ? sans + ' fichier' + (sans > 1 ? 's' : '') + ' sans aperçu possible.' : 'Aperçus prêts.') + '</div><button class="btn-ghost" style="width:auto;margin:0;padding:8px 12px;font-size:13px" onclick="depotsRegenApercus()">Régénérer les aperçus</button></div>';
}
function majApercusBox(){ const b = document.getElementById('dpApercus'); if(b) b.innerHTML = apercusHtml(); }
window.depotsRegenApercus = async function(){
  const p = D.cur; if(!p) return;
  if(!(await agConfirm('Recalculer tous les aperçus de ce portail ? Les miniatures vont se refaire une par une (quelques minutes si tu as beaucoup de fichiers).'))) return;
  try { const j = await api('/' + p.id + '/apercus/regenerer', { method: 'POST' }); D.apercus = j.apercus; (D.fichiers || []).forEach(f => { f.mini = null; f.sansApercu = false; f.attend = true; }); minisMaj(); majApercusBox(); toast('Aperçus relancés'); }
  catch(e){ agAlert('Impossible : ' + e.message); }
};
function suivi(){
  if(suiviTimer) return;
  suiviTimer = setInterval(async () => {
    const boite = document.getElementById('dpCours'), id = D.cur && D.cur.id;
    if(!boite || !id){ clearInterval(suiviTimer); suiviTimer = null; const bf = document.getElementById('dpBarreFixe'); if(bf) bf.remove(); return; }
    if(document.hidden) return;
    try {
      const j = await api('/' + id + '/fichiers'); if(!D.cur || D.cur.id !== id) return;
      const avant = (D.enCours || []).map(u => u.nom), apres = (j.enCours || []).map(u => u.nom);
      const finis = avant.filter(n => !apres.includes(n));
      D.enCours = j.enCours || []; fusionApercus(j);
      if(finis.length || (j.fichiers || []).length !== (D.fichiers || []).length){ D.fichiers = j.fichiers || []; if(finis.length) toast('Reçu en entier : ' + finis.join(', ')); boite.innerHTML = coursHtml(); if(!grilleMaj()) depotsDetailDessine(); }
      else boite.innerHTML = coursHtml();
      majApercusBox();
    } catch(e){}
  }, 3000);
}
function depotsDessine(){
  depotsSection();
  const r2 = D.etat && D.etat.r2;
  const items = D.liste.filter(p => !p.dateCorbeille).map(p => '<div class="item-card" style="margin:8px 0;cursor:pointer" onclick="depotsDetail(\'' + p.id + '\')"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div><b>' + esc(p.nom) + '</b><div class="ag-hint" style="margin:2px 0 0">' + (p.ouvert ? 'Ouvert' : (p.actif === false ? 'Fermé' : 'Expiré')) + ' · créé le ' + dateC(p.cree) + '</div></div><span class="ag-hint" style="margin:0">›</span></div></div>').join('');
  agSheet('depots', '<h3>Dépôt de fichiers</h3>' +
    '<div class="ag-hint">Crée un lien + un code, donne-les à ton équipe ou à un proche : ils déposent leurs fichiers, tu les récupères ici. Gros fichiers acceptés, l\'envoi reprend tout seul après une coupure.</div>' +
    (r2 ? '' : '<div class="ag-hint warn">Le stockage R2 n\'est pas encore branché sur le serveur de la galerie : le portail ne marchera qu\'après avoir ajouté les variables R2 sur Render.</div>') +
    (items || '<div class="ag-hint" style="text-align:center;margin:14px 0">Aucun portail pour l\'instant.</div>') +
    '<button class="btn-primary" style="width:100%;margin-top:10px" onclick="depotsNouveau()">+ Nouveau portail</button>');
}
function joursChoisis(){ const v = document.getElementById('dpExp').value; if(v === 'x'){ const n = Math.round(Number(document.getElementById('dpExpAutre').value)); return n >= 1 && n <= 3650 ? n : -1; } return Number(v) || 0; }
window.depotsDelai = function(){
  const p = D.cur; if(!p) return;
  agSheet('depots', '<h3>Délai du portail</h3><div class="ag-hint">' + (p.expire ? 'Expire le ' + dateC(p.expire) + '.' : 'Aucune expiration pour l\'instant.') + ' Le nouveau délai compte à partir d\'aujourd\'hui.</div>' +
    '<label class="ag-lbl">Durée</label>' + SELECT_DUREE +
    '<button class="btn-primary" style="width:100%;margin-top:12px" onclick="depotsDelaiOk()">Enregistrer</button><button class="btn-ghost" style="width:100%;margin-top:6px" onclick="depotsDetailDessine2()">Annuler</button>');
};
window.depotsDetailDessine2 = () => depotsDetailDessine();
window.depotsDelaiOk = async function(){
  const p = D.cur, n = joursChoisis(); if(!p) return; if(n < 0){ agAlert('Entre un nombre de jours entre 1 et 3650.'); return; }
  try { const j = await api('/' + p.id, { method: 'PUT', json: { expireJours: n } }); Object.assign(p, j.depot); toast(n ? 'Le portail expirera dans ' + n + ' jour' + (n > 1 ? 's' : '') : 'Plus d\'expiration'); depotsDetailDessine(); } catch(e){ agAlert('Impossible : ' + e.message); }
};
window.depotsNouveau = function(){
  agSheet('depots', '<h3>Nouveau portail</h3>' +
    '<label class="ag-lbl">Nom (visible par la personne)</label><input id="dpNom" placeholder="Ex. Rushs mariage Koné" maxlength="80">' +
    '<label class="ag-lbl">Message pour elle (facultatif)</label><textarea id="dpNote" rows="2" maxlength="400" placeholder="Ex. Mets tous les fichiers, même les ratés."></textarea>' +
    '<label class="ag-lbl">Protection</label><select id="dpCode"><option value="1">Avec un code à 6 chiffres (recommandé)</option><option value="0">Sans code : le lien suffit</option></select>' +
    '<label class="ag-lbl">Durée</label>' + SELECT_DUREE + '' +
    '<button class="btn-primary" style="width:100%;margin-top:12px" onclick="depotsCreer()">Créer</button>' +
    '<button class="btn-ghost" style="width:100%;margin-top:6px" onclick="depotsRecharger2()">Retour</button>');
};
window.depotsRecharger2 = () => depotsRecharger();
window.depotsCreer = async function(){
  const nom = (document.getElementById('dpNom').value || '').trim(); if(!nom){ agAlert('Donne un nom au portail.'); return; }
  try {
    const j = await api('', { method: 'POST', json: { nom, note: document.getElementById('dpNote').value, expireJours: joursChoisis(), sansCode: document.getElementById('dpCode').value === '0' } });
    D.liste.unshift(j.depot); depotsDetail(j.depot.id);
  } catch(e){ agAlert('Création impossible : ' + e.message); }
};
function msgPartage(p){ return 'Bonjour 👋 Voici le lien pour déposer les fichiers (' + p.nom + ') :\n' + p.lien + (p.code ? '\nCode : ' + p.code : '') + '\nVous pouvez envoyer de gros fichiers : si ça coupe, l\'envoi reprend.'; }
window.depotsDetail = async function(id){
  D.cur = D.liste.find(x => x.id === id); if(!D.cur) return;
  D.fichiers = null; D.choixVu = null; D.sel = new Set(); D.nbVus = PAGE; D.urls = {}; depotsDetailDessine();
  try { const j = await api('/' + id + '/fichiers'); D.fichiers = j.fichiers || []; D.enCours = j.enCours || []; D.apercus = j.apercus || null; } catch(e){ D.fichiers = []; D.enCours = []; toast('Fichiers indisponibles : ' + e.message); }
  depotsDetailDessine();
};
function depotsDetailDessine(){
  const p = D.cur; if(!p) return;
  const fs = D.fichiers;
  const total = fs ? fs.reduce((a, f) => a + (f.taille || 0), 0) : 0;
  const lignes = !fs ? '<div class="ag-hint">Chargement…</div>' : (fs.length ? grilleHtml() : '<div class="ag-hint" style="text-align:center;margin:12px 0">Rien reçu pour l\'instant.</div>');
  const cours = '<div id="dpCours">' + coursHtml() + '</div>';
  agSheet('depots', '<div style="display:flex;align-items:center;gap:10px"><button class="btn-ghost" aria-label="Retour à la liste" style="width:40px;height:40px;padding:0;margin:0;flex-shrink:0;display:grid;place-items:center" onclick="depotsRecharger2()">' + ico('g', 20) + '</button><h3 style="margin:0;flex:1;min-width:0;word-break:break-word">' + esc(p.nom) + '</h3></div>' +
    '<div class="item-card" style="margin:10px 0 6px"><div class="ag-hint" style="margin:0">Lien</div><div style="word-break:break-all;font-size:13px">' + esc(p.lien) + '</div>' + (p.code ? '<div class="ag-hint" style="margin:8px 0 0">Code</div><div style="font-size:26px;letter-spacing:6px;font-weight:700">' + esc(p.code) + '</div>' : '<div class="ag-hint" style="margin:8px 0 0">Sans code : toute personne qui a le lien peut déposer.</div>') + '</div>' +
    actionsHtml(p) + '<div id="dpChoix">' + (window.depChoixCarte ? depChoixCarte(p) : '') + '</div>' +
    '<div id="dpApercus">' + apercusHtml() + '</div>' +
    '<h4 id="dpTitre" style="margin:12px 0 4px">' + titreFich() + '</h4>' + cours + '<div id="dpBarre">' + (fs && fs.length ? barreHtml() : '') + '</div><div id="dpGrille">' + lignes + '</div>');
  if(!D.apercus) chargeMinis();
  suivi(); barreFixe(); observerPlus();
}
// Actions d'un portail, comme la fiche d'une galerie client : tuiles, puis corbeille (récupérable) et suppression définitive bien visibles
function actionsHtml(p){
  const rouge = 'color:var(--danger,#ff6b5a)', b = (txt, fn, st) => '<button class="btn-ghost" style="width:100%;margin:0;min-height:44px;' + (st || '') + '" onclick="' + fn + '">' + txt + '</button>';
  if(p.dateCorbeille) return '<div class="ag-hint warn">Ce portail est dans la corbeille depuis le ' + dateC(p.dateCorbeille) + ' : personne ne peut y déposer. Les fichiers sont gardés.</div>' +
    '<div style="display:grid;gap:8px;margin:8px 0 14px"><button class="btn-primary" style="width:100%;margin:0" onclick="depotsRestaurer()">Restaurer</button>' + b('Supprimer définitivement', 'depotsSupprPortail()', rouge) + '</div>';
  const t = (ic, nom, fn) => '<button class="ag-act" onclick="' + fn + '"><span>' + agIcon(ic) + '</span>' + nom + '</button>';
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0"><button class="btn-primary" style="flex:1" onclick="depotsWhatsapp()">Envoyer sur WhatsApp</button><button class="btn-ghost" style="flex:1" onclick="depotsCopier()">Copier</button></div>' +
    '<div class="ag-hint">' + (p.ouvert ? 'Le portail est <b>ouvert</b>' + (p.expire ? ' jusqu\'au ' + dateC(p.expire) : '') + '.' : 'Le portail est <b>fermé</b> : personne ne peut déposer.') + '</div>' +
    '<div class="ag-actions" style="margin:10px 0 12px">' + t('refresh', 'Actualiser', 'depotsActualiser()') + t(p.actif === false ? 'unlock' : 'lock', p.actif === false ? 'Rouvrir' : 'Fermer', 'depotsBascule()') +
      t('eye', 'Voir', 'depotsVoir()') + t('edit', 'Renommer', 'depotsRenommer()') + t('key', p.code ? 'Nouveau code' : 'Ajouter code', 'depotsNouveauCode()') + t('calendar', 'Délai', 'depotsDelai()') + '</div>' +
    (p.code ? '<details style="margin:0 0 6px"><summary class="ag-hint" style="cursor:pointer;margin:0">Plus d\'options</summary><div style="margin-top:8px">' + b('Retirer le code (le lien suffira)', 'depotsRetirerCode()') + '</div></details>' : '') +
    '<div style="display:grid;gap:8px;margin:8px 0 14px">' + b('Mettre à la corbeille (récupérable)', 'depotsCorbeille()') + b('Supprimer définitivement', 'depotsSupprPortail()', rouge) + '</div>';
}
window.depotsVoir = () => { if(D.cur) window.open(D.cur.lien, '_blank'); };
window.depotsRenommer = async function(){
  const p = D.cur; if(!p) return;
  const nom = await agPrompt('Nouveau nom du portail', p.nom); if(!nom || !nom.trim()) return;
  try { const j = await api('/' + p.id, { method: 'PUT', json: { nom: nom.trim() } }); Object.assign(p, j.depot); depotsDetailDessine(); } catch(e){ agAlert('Impossible : ' + e.message); }
};
async function rangerPortail(corbeille){
  const p = D.cur; if(!p) return;
  try {
    const j = await api('/' + p.id, { method: 'PUT', json: { corbeille } });
    if(!j.depot || !('dateCorbeille' in j.depot)){ agAlert('La corbeille n\'est pas encore sur le serveur de la galerie : il faut le mettre à jour sur Render. Rien n\'a été changé.'); return; }
    Object.assign(p, j.depot); toast(corbeille ? 'Portail mis à la corbeille' : 'Portail restauré'); depotsDetailDessine(); depotsSection();
  } catch(e){ agAlert('Impossible : ' + e.message); }
}
window.depotsCorbeille = async function(){ if(D.cur && await agConfirm('Mettre « ' + D.cur.nom + ' » à la corbeille ? Le dépôt sera fermé, les fichiers sont gardés et tu pourras le restaurer.')) await rangerPortail(true); };
window.depotsRestaurer = async function(){ await rangerPortail(false); };

// Miniatures et ouverture des fichiers reçus (photos, vidéos, PDF). Les RAW ne s'affichent pas dans un navigateur : icône + extension.
function extF(f){ const m = /\.([a-z0-9]+)$/i.exec(f.nom || ''); return m ? m[1].toLowerCase() : ''; }
const RAW_EXT = ['dng','cr2','cr3','crw','nef','nrw','arw','srf','sr2','orf','rw2','rwl','raf','pef','srw','x3f','3fr','fff','iiq','mrw','erf','mef','mos','kdc','dcr','raw','gpr','cap','rwz','bay','ari','braw'];
function typeFich(f){ const e = extF(f); if(RAW_EXT.includes(e)) return 'raw'; if(['jpg','jpeg','png','webp','gif'].includes(e)) return 'img'; if(['mp4','mov','m4v','webm'].includes(e)) return 'vid'; if(e === 'pdf') return 'pdf'; return ''; }
const IC = { x: '<path d="M6 6l12 12M18 6L6 18"/>', dl: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', tr: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>', g: '<path d="M15 5l-7 7 7 7"/>', d: '<path d="M9 5l7 7-7 7"/>' };
const ico = (k, t) => '<svg viewBox="0 0 24 24" width="' + (t || 22) + '" height="' + (t || 22) + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>';
const PAGE = 60; D.sel = new Set(); D.nbVus = PAGE; D.urls = {};
function miniHtml(f, i){
  const t = typeFich(f), box = 'aspect-ratio:1;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(128,128,128,.18);font-size:12px;font-weight:700;text-align:center;cursor:pointer;';
  const legacy = !D.apercus && ((t === 'img' && (f.taille || 0) <= 15 * 1048576) || (t === 'raw' && (f.taille || 0) <= 200 * 1048576));
  const contenu = f.mini ? '<img src="' + f.mini + '" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">' : libelleTuile(f);
  return '<div class="dp-ph' + (legacy ? ' dp-mini' : '') + '" data-i="' + i + '" style="' + box + '" onclick="depotsTuile(' + i + ')">' + contenu + '</div>';
}
function grilleHtml(){
  const cv = D.choixVu, fs = D.fichiers.map((f, i) => [f, i]).filter(x => !cv || cv.cles.has(x[0].cle)), vus = fs.slice(0, D.nbVus); let jour = null;
  let h = cv ? '<div class="item-card" style="margin:8px 0;display:flex;gap:10px;align-items:center"><div style="flex:1;min-width:0"><b>Choix de ' + esc(cv.nom) + '</b><div class="ag-hint" style="margin:0">' + fs.length + ' fichier' + (fs.length > 1 ? 's' : '') + '</div></div><button class="btn-ghost" style="width:auto;margin:0;min-height:44px" onclick="depotsToutVoir()">Tout afficher</button></div>' : '';
  vus.forEach(([f, i]) => {
    const j = f.date ? dateC(f.date) : 'Sans date';
    if(j !== jour){ if(jour !== null) h += '</div>'; jour = j; h += '<div class="ag-hint" style="margin:14px 2px 6px;font-weight:700">' + esc(j) + '</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">'; }
    h += tuileHtml(f, i);
  });
  if(jour !== null) h += '</div>';
  if(fs.length > D.nbVus) h += '<button id="dpPlusBtn" class="btn-ghost" style="width:100%;margin-top:12px" onclick="depotsPlus()">Charger la suite (' + (fs.length - D.nbVus) + ' autres)</button>';
  return h;
}
function tuileHtml(f, i){
  const sel = D.sel.has(f.cle);
  return '<div class="dp-t" data-i="' + i + '" style="position:relative;border-radius:12px;overflow:hidden;background:var(--card);border:1px solid var(--border);' + (sel ? 'outline:2px solid var(--lime,#b6d86a);' : '') + '">' + miniHtml(f, i) +
    '<button class="dp-ck" aria-label="Sélectionner" onclick="event.stopPropagation();depotsSel(' + i + ')" style="position:absolute;top:4px;left:4px;width:34px;height:34px;min-width:0;box-shadow:0 0 0 3px #0000;border-radius:50%;border:2px solid #fff;padding:0;margin:0;display:grid;place-items:center;font-weight:800;color:#141c16;background:' + (sel ? 'var(--lime,#b6d86a)' : 'rgba(0,0,0,.4)') + '">' + (sel ? '✓' : '') + '</button>' +
    '<div style="padding:6px 8px"><div style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(f.nom) + '</div><div class="ag-hint" style="margin:0;font-size:11px">' + oct(f.taille) + '</div></div></div>';
}
function barreHtml(){
  const n = D.sel.size, fs = D.fichiers || [];
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 2px;padding:6px 0">' +
    '<button class="btn-ghost" style="flex:1" onclick="depotsToutSel()">' + (n === fs.length ? 'Tout désélectionner' : 'Tout sélectionner') + '</button>' +
    '<button class="btn-primary" style="flex:1" onclick="depotsTelechargerSel()">' + (n ? 'Télécharger (' + n + ')' : 'Tout télécharger') + '</button>' +
    (n ? '<button class="btn-ghost" style="flex:1;color:var(--danger,#ff6b5a)" onclick="depotsSupprSel()">Supprimer (' + n + ')</button>' : '') + '</div>';
}
function majSel(){
  document.querySelectorAll('.dp-t').forEach(el => {
    const f = D.fichiers[+el.dataset.i]; if(!f) return; const sel = D.sel.has(f.cle), b = el.querySelector('.dp-ck');
    el.style.outline = sel ? '2px solid var(--lime,#b6d86a)' : ''; b.style.background = sel ? 'var(--lime,#b6d86a)' : 'rgba(0,0,0,.4)'; b.textContent = sel ? '✓' : '';
  });
  const bar = document.getElementById('dpBarre'); if(bar) bar.innerHTML = barreHtml();
  barreFixe();
}
// Barre fixe en bas dès qu'il y a une sélection : toujours visible même au milieu de centaines de fichiers
function barreFixe(){
  let b = document.getElementById('dpBarreFixe'); const n = D.sel.size;
  if(!n || !document.getElementById('dpGrille')){ if(b) b.remove(); return; }
  if(!b){ b = document.createElement('div'); b.id = 'dpBarreFixe'; b.style.cssText = 'position:fixed;left:10px;right:10px;bottom:12px;z-index:2147482000;display:flex;gap:8px;align-items:center;padding:10px;border-radius:16px;background:#1b261e;border:1px solid #3d5830;box-shadow:0 8px 30px #000a'; document.body.appendChild(b); }
  b.innerHTML = '<div style="flex:1;font-weight:700;color:#eef1e8;font-size:14px">' + n + ' sélectionné' + (n > 1 ? 's' : '') + '</div>' +
    '<button class="btn-primary" style="width:auto;margin:0;padding:10px 14px" onclick="depotsTelechargerSel()">Télécharger</button>' +
    '<button class="btn-ghost" style="width:auto;margin:0;padding:10px 14px;color:#ff8a7a" onclick="depotsSupprSel()">Supprimer</button>' +
    '<button class="btn-ghost" style="width:auto;margin:0;padding:10px 12px" aria-label="Annuler la sélection" onclick="D_selFin()">' + ico('x', 18) + '</button>';
}
window.D_selFin = () => { D.sel.clear(); majSel(); };
window.depotsSel = i => { const f = D.fichiers[i]; if(!f) return; D.sel.has(f.cle) ? D.sel.delete(f.cle) : D.sel.add(f.cle); majSel(); };
window.depotsToutSel = () => { const fs = D.fichiers || []; if(D.sel.size === fs.length) D.sel.clear(); else fs.forEach(f => D.sel.add(f.cle)); majSel(); };
function conteneurScroll(){ let e = document.getElementById('dpGrille'); while(e && e !== document.body){ const o = getComputedStyle(e).overflowY; if((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e; e = e.parentElement; } return document.scrollingElement; }
let obsPlus = null;
function observerPlus(){
  if(obsPlus){ obsPlus.disconnect(); obsPlus = null; }
  const btn = document.getElementById('dpPlusBtn'); if(!btn || !('IntersectionObserver' in window)) return;
  obsPlus = new IntersectionObserver(es => { if(es.some(e => e.isIntersecting)) depotsPlus(); }, { rootMargin: '800px' }); obsPlus.observe(btn);
}
window.depotsPlus = () => { const sc = conteneurScroll(), st = sc ? sc.scrollTop : 0; D.nbVus += PAGE; if(!grilleMaj()) depotsDetailDessine(); if(sc) sc.scrollTop = st; };
window.depotsTuile = i => { const f = D.fichiers[i]; if(!f) return; if(D.sel.size || !typeFich(f)) depotsSel(i); else depotsOuvrirFichier(i); };
async function lienDe(f){ const j = await api('/' + D.cur.id + '/lien?f=' + encodeURIComponent(f.cle)); return j.url; }
// ---------- Téléchargement avec progression, reprenable (comme la galerie client) ----------
// Ordinateur (Chrome, Edge) : on choisit D'ABORD le dossier (retenu pour ce portail). Les fichiers déjà présents et complets sont ignorés :
// après une erreur, une coupure ou un PC éteint, on relance et ça reprend. Les gros fichiers (256 Mo et plus) sont gardés par morceaux « .partie-0001 »,
// donc une coupure ne fait perdre que le morceau en cours. Téléphone : pas de dossier possible, le fichier arrive en entier puis s'enregistre.
const AVEC_DOSSIER = typeof window.showDirectoryPicker === 'function';
const MAX_MEMOIRE = 500 * 1048576, PARTIE = window.__dpPartie || 256 * 1048576, ESSAIS = 6;
let TL = null, VERROU = null;
const attente = ms => new Promise(r => setTimeout(r, ms));
function idb(){ return new Promise((ok, ko) => { const r = indexedDB.open('henzo-depot', 1); r.onupgradeneeded = () => r.result.createObjectStore('dossiers'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }
async function dossierSauve(id, h){ try { const db = await idb(); db.transaction('dossiers', 'readwrite').objectStore('dossiers').put(h, id); } catch(e){} }
async function dossierLu(id){ try { const db = await idb(); return await new Promise(ok => { const q = db.transaction('dossiers').objectStore('dossiers').get(id); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch(e){ return null; } }
async function permission(h){ try { return (await h.queryPermission({ mode: 'readwrite' })) === 'granted' || (await h.requestPermission({ mode: 'readwrite' })) === 'granted'; } catch(e){ return false; } }
async function nomLibre(dir, nom){
  const pt = nom.lastIndexOf('.'), base = pt > 0 ? nom.slice(0, pt) : nom, ext = pt > 0 ? nom.slice(pt) : '';
  for(let k = 0; k < 500; k++){ const n = k ? base + ' (' + (k + 1) + ')' + ext : nom; try { await dir.getFileHandle(n); } catch(e){ return n; } }
  return nom;
}
async function chercher(url, opts){ const t = TL; t.reponse = false; const r = await fetch(url, opts); t.reponse = true; return r; }
function lancerLien(url, nom){ const a = document.createElement('a'); a.href = url; if(nom) a.download = nom; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
window.addEventListener('beforeunload', e => { if(TL && TL.phase === 'cours' && !TL.fini){ e.preventDefault(); e.returnValue = ''; } });
async function enLigne(t){ while(!navigator.onLine && !t.annule){ t.etat = 'Connexion perdue : reprise automatique dès que le réseau revient…'; tlDessine(); await attente(1500); } if(!t.annule) t.etat = ''; }
function tlDessine(){
  if(!TL) return;
  let el = document.getElementById('dpTl');
  if(!el){ el = document.createElement('div'); el.id = 'dpTl'; el.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#000b;display:grid;place-items:center;padding:16px'; document.body.appendChild(el); }
  const t = TL, bt = (txt, fn, ghost) => '<button class="' + (ghost ? 'btn-ghost' : 'btn-primary') + '" style="flex:1;min-height:44px;margin:0" onclick="' + fn + '">' + txt + '</button>', cadre = h => '<div style="box-sizing:border-box;width:100%;max-width:420px;background:#141c16;color:#eaf1e4;border:1px solid #2a382d;border-radius:18px;padding:20px;box-shadow:0 10px 40px #000a">' + h + '</div>';
  if(t.phase === 'choix'){
    el.innerHTML = cadre('<div style="font-weight:700;font-size:17px;margin-bottom:6px">Où enregistrer les fichiers ?</div><div style="font-size:13px;opacity:.8;margin-bottom:16px">Choisis le dossier d\'abord. Ce qui est déjà dedans n\'est pas retéléchargé : si ça s\'arrête (erreur, coupure, PC éteint), tu relances et ça reprend où ça s\'était arrêté.</div>' +
      '<div style="display:flex;flex-direction:column;gap:10px">' + (t.mem ? bt('Continuer dans « ' + esc(t.mem.name) + ' »', 'depotsTlChoisir(true)') : '') + bt('Choisir un dossier', 'depotsTlChoisir(false)', !!t.mem) + bt('Annuler', 'depotsTlFermer()', true) + '</div>');
    return;
  }
  if(t.phase === 'scan'){ el.innerHTML = cadre('<div style="font-weight:700;font-size:17px">Vérification du dossier…</div><div style="font-size:13px;opacity:.7;margin-top:6px">Je regarde ce qui est déjà là.</div>'); return; }
  const fait = t.octetsFaits + t.octetsFichier, fin = t.fini, ok = !fin || (!t.annule && !t.erreurs.length), pct = fin && ok ? 100 : (t.octetsTotal ? Math.min(100, Math.round(fait / t.octetsTotal * 100)) : Math.round(t.faits / t.total * 100)), nbOk = t.faits - t.erreurs.length;
  el.innerHTML = cadre(
    '<div style="font-weight:700;font-size:17px;margin-bottom:4px">' + (fin ? (t.annule ? 'Téléchargement arrêté' : t.erreurs.length ? 'Terminé avec des erreurs' : 'Terminé') : 'Téléchargement en cours') + '</div>' +
    '<div style="font-size:13px;opacity:.75;margin-bottom:14px">' + (fin ? nbOk + ' fichier' + (nbOk > 1 ? 's' : '') + ' sur ' + t.total + ' en place' + (t.dest ? ' dans « ' + esc(t.dest) + ' »' : '') : 'Fichier ' + Math.min(t.faits + 1, t.total) + ' sur ' + t.total + (t.deja ? ' · ' + t.deja + ' déjà présent' + (t.deja > 1 ? 's' : '') : '')) + '</div>' +
    '<div style="font-size:34px;font-weight:800;color:#b6d86a;line-height:1">' + pct + ' %</div>' +
    '<div style="height:10px;border-radius:6px;background:#2a382d;margin:12px 0;overflow:hidden"><i style="display:block;height:100%;width:' + pct + '%;background:#b6d86a;transition:width .2s"></i></div>' +
    '<div style="font-size:13px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (fin ? '' : esc(t.nomCourant || 'Préparation…')) + '</div>' +
    '<div style="font-size:12px;opacity:.6;margin-top:2px">' + (fin ? '' : oct(fait) + (t.octetsTotal ? ' sur ' + oct(t.octetsTotal) : '') + (t.vitesse ? ' · ' + oct(t.vitesse) + '/s' : '')) + '</div>' +
    (t.etat && !fin ? '<div style="font-size:13px;color:#e9c46a;margin-top:10px">' + esc(t.etat) + '</div>' : '') +
    (t.erreurs.length ? '<div style="font-size:13px;color:#ff8a7a;margin-top:10px">' + t.erreurs.length + ' fichier' + (t.erreurs.length > 1 ? 's' : '') + ' en échec : ' + esc(t.erreurs.slice(0, 3).join(', ')) + (t.erreurs.length > 3 ? '…' : '') + (t.raison ? '<br>Raison : ' + esc(t.raison) : '') + '</div>' : '') +
    (fin && (t.annule || t.erreurs.length) && t.dir ? '<div style="font-size:12px;opacity:.7;margin-top:10px">Rien n\'est perdu : « Reprendre » continue sur ce qui manque, sans retélécharger le reste.</div>' : '') +
    (!fin && !t.dir ? '<div style="font-size:12px;opacity:.6;margin-top:10px">Garde cette page ouverte jusqu\'à la fin.</div>' : '') +
    (fin && t.echecs && t.echecs.length ? '<div style="margin-top:12px">' + bt('Télécharger les échecs avec le navigateur', 'depotsTlNavigateur()', true) + '</div>' : '') +
    '<div style="display:flex;gap:10px;margin-top:16px">' + (fin && (t.annule || t.erreurs.length) && t.dir ? bt('Reprendre', 'depotsTlReprendre()') : '') + bt(fin ? 'Fermer' : 'Annuler', 'depotsTlFermer()', fin && (t.annule || t.erreurs.length) && !!t.dir) + '</div>');
}
function tlOter(){ TL = null; const el = document.getElementById('dpTl'); if(el) el.remove(); }
window.depotsTlFermer = function(){
  const t = TL; if(!t) return;
  if(t.phase === 'choix' || t.phase === 'scan'){ t.annule = true; tlOter(); return; }
  if(!t.fini){ t.annule = true; try { t.ctrl.abort(); } catch(e){} t.fini = true; t.vitesse = 0; tlDessine(); return; }
  tlOter();
};
window.depotsTlNavigateur = async function(){
  const t = TL; if(!t || !t.echecs) return;
  for(const f of t.echecs){ try { const a = document.createElement('a'); a.href = await lienDe(f); a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } catch(e){ agAlert('Impossible : ' + f.nom + ' (' + e.message + ')'); } await attente(1200); }
  toast('Lancé dans le navigateur : regarde ses téléchargements');
};
window.depotsTlReprendre = async function(){ const t = TL; if(!t || !t.fini || !t.dir) return; const l = t.liste, d = t.dir; if(!(await permission(d))) return; tlOter(); await demarrer(l, d); };
window.depotsTlChoisir = async function(memo){
  const t = TL; if(!t || t.phase !== 'choix') return; let dir = null;
  try { dir = memo && t.mem && (await permission(t.mem)) ? t.mem : await window.showDirectoryPicker({ mode: 'readwrite', id: 'henzo-depot', startIn: 'downloads' }); } catch(e){ return; }
  if(D.cur) dossierSauve(D.cur.id, dir);
  const l = t.liste; tlOter(); await demarrer(l, dir);
};
// Petit fichier : téléchargé en une fois (écrit en entier à la fin). Gros fichier : par morceaux de 256 Mo, repris là où il s'est arrêté.
async function ecrirePetit(f, dir, url, t){
  const r = await chercher(url, { signal: t.ctrl.signal }); if(!r.ok) throw new Error('serveur ' + r.status);
  const nom = await nomLibre(dir, f.nom), ecr = await (await dir.getFileHandle(nom, { create: true })).createWritable();
  try {
    if(r.body && r.body.getReader){ const lect = r.body.getReader(); for(;;){ if(t.annule) throw new Error('annule'); const { done, value } = await lect.read(); if(done) break; await ecr.write(value); progres(t, value.length); } }
    else { const b = await r.blob(); await ecr.write(b); progres(t, b.size); }
    if(f.taille && t.octetsFichier < f.taille) throw new Error('incomplet');
    await ecr.close();
  } catch(e){ try { await ecr.abort(); } catch(x){} throw e; }
}
function progres(t, n){ t.octetsFichier += n; t.recu += n; const m = Date.now(); if(m - t.dernier > 500){ t.vitesse = Math.round((t.recu - t.dernierO) / ((m - t.dernier) / 1000)); t.dernier = m; t.dernierO = t.recu; tlDessine(); } }
async function ecrireParties(f, dir, url, t, m){
  const taille = f.taille, nbP = Math.ceil(taille / PARTIE), nomP = k => f.nom + '.partie-' + String(k).padStart(4, '0'), tp = k => Math.min(PARTIE, taille - (k - 1) * PARTIE);
  let k = 0; while(k < nbP && m[nomP(k + 1)] === tp(k + 1)) k++;
  t.octetsFichier = k * PARTIE;
  if(k < nbP){
    const r = await chercher(url, { signal: t.ctrl.signal, headers: k ? { Range: 'bytes=' + (k * PARTIE) + '-' } : {} });
    if(!(r.status === 206 || (r.ok && !k))){
      if(r.ok && k){ for(let j = 1; j <= k; j++){ try { await dir.removeEntry(nomP(j)); } catch(e){} delete m[nomP(j)]; } k = 0; t.octetsFichier = 0; } // le serveur ignore la reprise : on repart de zéro
      else throw new Error('serveur ' + r.status);
    }
    let idx = k, cur = await (await dir.getFileHandle(nomP(idx + 1), { create: true })).createWritable(), curSz = 0;
    try {
      const lect = r.body.getReader();
      for(;;){
        if(t.annule) throw new Error('annule');
        const { done, value } = await lect.read(); if(done) break;
        let v = value; progres(t, 0);
        while(v.length){
          const place = Math.min(PARTIE - curSz, v.length); await cur.write(v.subarray(0, place)); curSz += place; v = v.subarray(place); progres(t, place);
          if(curSz === PARTIE && (idx + 1) * PARTIE < taille){ await cur.close(); m[nomP(idx + 1)] = PARTIE; idx++; cur = await (await dir.getFileHandle(nomP(idx + 1), { create: true })).createWritable(); curSz = 0; }
        }
      }
      if(idx * PARTIE + curSz !== taille) throw new Error('incomplet');
      await cur.close(); m[nomP(idx + 1)] = curSz; cur = null;
    } catch(e){ if(cur){ try { await cur.abort(); } catch(x){} } throw e; }
  }
  t.nomCourant = 'Assemblage de ' + f.nom + '…'; tlDessine();
  const nom = await nomLibre(dir, f.nom), out = await (await dir.getFileHandle(nom, { create: true })).createWritable();
  try {
    for(let j = 1; j <= nbP; j++){ const lect = (await (await dir.getFileHandle(nomP(j))).getFile()).stream().getReader(); for(;;){ if(t.annule) throw new Error('annule'); const { done, value } = await lect.read(); if(done) break; await out.write(value); } }
    await out.close();
  } catch(e){ try { await out.abort(); } catch(x){} throw e; }
  for(let j = 1; j <= nbP; j++){ try { await dir.removeEntry(nomP(j)); } catch(e){} delete m[nomP(j)]; }
  m[nom] = taille;
}
async function tlUn(f, dir, m){
  const t = TL; t.nomCourant = f.nom; t.octetsFichier = 0; t.etat = ''; tlDessine();
  for(let tent = 0; ; tent++){
    try {
      if(t.cors){ t.echecs = (t.echecs || []).concat([f]); throw new Error('cors'); }
      await enLigne(t); if(t.annule) throw new Error('annule');
      const url = await lienDe(f); if(t.annule) throw new Error('annule');
      if(t.lien){ lancerLien(url, f.nom); return; }
      if(!dir){
        if((f.taille || 0) > MAX_MEMOIRE){ lancerLien(url, f.nom); t.nomCourant = f.nom + ' (lancé par le navigateur, sans barre de progression)'; return; }
        const r = await chercher(url, { signal: t.ctrl.signal }); if(!r.ok) throw new Error('serveur ' + r.status);
        const morceaux = []; if(r.body && r.body.getReader){ const lect = r.body.getReader(); for(;;){ const { done, value } = await lect.read(); if(done) break; morceaux.push(value); progres(t, value.length); } } else { const b = await r.blob(); morceaux.push(b); progres(t, b.size); }
        const u = URL.createObjectURL(new Blob(morceaux, { type: r.headers.get('content-type') || 'application/octet-stream' })); lancerLien(u, f.nom); setTimeout(() => URL.revokeObjectURL(u), 60000); await attente(400);
      } else if((f.taille || 0) >= PARTIE) await ecrireParties(f, dir, url, t, m);
      else { await ecrirePetit(f, dir, url, t); m[f.nom] = f.taille; }
      return;
    } catch(e){
      if(t.annule) throw e;
      if(tent === 0 && e instanceof TypeError && navigator.onLine && !t.reponse && !t.nbRecus && !dir){ try { t.lien = true; t.dest = ''; lancerLien(await lienDe(f), f.nom); return; } catch(x){} } // stockage qui refuse la lecture directe : lien classique
      if(e instanceof TypeError && !t.reponse && navigator.onLine && tent === 0 && t.cors === undefined){ try { await fetch(await lienDe(f), { mode: 'no-cors', method: 'HEAD' }); t.cors = true; } catch(x){ t.cors = false; } }
      if(t.cors){ t.raison = 'Le stockage (Cloudflare R2) n\'autorise pas encore cette application à lire les fichiers. Réglage CORS à ajouter une fois ; en attendant, le bouton « Télécharger les échecs avec le navigateur » fonctionne.'; t.echecs = (t.echecs || []).concat([f]); throw e; }
      if(tent + 1 >= ESSAIS){ t.raison = (e && e.message) || String(e); if(e instanceof TypeError && !t.reponse){ try { await fetch(await lienDe(f), { mode: 'no-cors', method: 'HEAD' }); t.raison += ' (le fichier répond, mais le stockage refuse de le donner à l\'app)'; } catch(x){ t.raison += ' (le fichier ne répond pas : introuvable ou réseau coupé)'; } } t.echecs = (t.echecs || []).concat([f]); throw e; }
      t.etat = 'Problème de connexion : nouvel essai ' + (tent + 1) + '/' + (ESSAIS - 1) + '…'; t.octetsFichier = 0; tlDessine(); await attente(2000 * (tent + 1));
    }
  }
}
async function scanner(dir){ const m = {}; for await (const [n, h] of dir.entries()){ if(h.kind === 'file'){ try { m[n] = (await h.getFile()).size; } catch(e){} } } return m; }
async function demarrer(l, dir){
  if(!l.length || TL) return;
  TL = { phase: 'scan', liste: l, dir, ctrl: new AbortController(), annule: false };
  if(dir) tlDessine();
  let m = {}; if(dir){ try { m = await scanner(dir); } catch(e){ m = {}; } }
  if(!TL || TL.annule) return;
  const restant = l.filter(f => !(dir && f.taille && m[f.nom] === f.taille)), deja = l.length - restant.length;
  TL = { phase: 'cours', liste: l, dir, total: l.length, faits: deja, deja, erreurs: [], octetsTotal: l.reduce((a, f) => a + (f.taille || 0), 0), octetsFaits: l.reduce((a, f) => a + (dir && f.taille && m[f.nom] === f.taille ? f.taille : 0), 0), octetsFichier: 0, recu: 0, dernier: Date.now(), dernierO: 0, nbRecus: 0, ctrl: TL.ctrl, dest: dir ? dir.name : '', fini: false, annule: false };
  tlDessine();
  try { if(navigator.wakeLock) VERROU = await navigator.wakeLock.request('screen'); } catch(e){}
  for(const f of restant){
    if(TL.annule) break;
    let ok = true;
    try { await tlUn(f, dir, m); TL.nbRecus++; }
    catch(e){ if(TL.annule) break; TL.erreurs.push(f.nom); ok = false; }
    TL.faits++; if(ok) TL.octetsFaits += f.taille || TL.octetsFichier || 0; TL.octetsFichier = 0;
  }
  TL.fini = true; TL.vitesse = 0; TL.etat = ''; try { if(VERROU) VERROU.release(); } catch(e){} VERROU = null; tlDessine();
}
async function telecharger(l){
  if(!l.length || TL) return;
  if(!AVEC_DOSSIER){ await demarrer(l, null); return; }
  TL = { phase: 'choix', liste: l, mem: D.cur ? await dossierLu(D.cur.id) : null, ctrl: new AbortController(), annule: false };
  tlDessine();
}
window.depotsTelechargerSel = async function(){
  const fs = D.fichiers || [], l = D.sel.size ? fs.filter(f => D.sel.has(f.cle)) : fs;
  await telecharger(l);
};
window.depotsSupprSel = async function(){
  const l = (D.fichiers || []).filter(f => D.sel.has(f.cle)); if(!l.length) return;
  if(!(await agConfirm('Supprimer ' + l.length + ' fichier' + (l.length > 1 ? 's' : '') + ' ? Cette action est définitive.'))) return;
  try { await api('/' + D.cur.id + '/fichiers', { method: 'DELETE', json: { noms: l.map(f => f.cle) } }); D.sel.clear(); await depotsDetail(D.cur.id); } catch(e){ agAlert('Suppression impossible : ' + e.message); }
};
async function chargeMinis(){
  const id = D.cur && D.cur.id; if(!id) return;
  // photos d'abord (rapides), puis les RAW (le serveur sort l'aperçu du fichier la première fois : quelques secondes chacun)
  const tous = Array.from(document.querySelectorAll('.dp-mini')), brut = el => { const f = D.fichiers && D.fichiers[+el.dataset.i]; return f && typeFich(f) === 'raw'; };
  for(const el of tous.filter(e => !brut(e)).concat(tous.filter(brut))){
    const f = D.fichiers && D.fichiers[+el.dataset.i]; if(!f) continue;
    try {
      const raw = typeFich(f) === 'raw', cle = (raw ? 'm:' : '') + f.cle;
      if(D.urls[cle] === '') continue;
      let u = D.urls[cle];
      if(!u){
        try { u = D.urls[cle] = (await api('/' + id + (raw ? '/apercu?t=mini&f=' : '/lien?f=') + encodeURIComponent(f.cle))).url; }
        catch(e){ if(raw){ D.urls[cle] = ''; continue; } throw e; }
      }
      if(!D.cur || D.cur.id !== id || !el.isConnected) return;
      const im = new Image(); im.decoding = 'async'; im.alt = ''; im.style.cssText = 'width:100%;height:100%;object-fit:cover';
      im.onload = () => { el.textContent = ''; el.appendChild(im); }; im.src = u;
    } catch(e){}
  }
}
// ---------- Visionneuse : défiler, zoomer, comme une vraie galerie ----------
const V = { liste: [], k: 0, s: 1, x: 0, y: 0, ptr: new Map(), d0: 0, s0: 1, dep: null, dx: 0, tap: 0 };
async function urlVisu(f){
  const raw = typeFich(f) === 'raw', cle = 'v:' + f.cle;
  if(D.urls[cle]) return D.urls[cle];
  const j = await api('/' + D.cur.id + (raw ? '/apercu?t=grand&f=' : '/lien?f=') + encodeURIComponent(f.cle));
  return (D.urls[cle] = j.url);
}
window.depotsVisu = function(i){
  const f = D.fichiers[i]; if(!f) return;
  V.liste = D.fichiers.map((x, n) => n).filter(n => ['img', 'raw', 'vid'].includes(typeFich(D.fichiers[n])));
  V.k = Math.max(0, V.liste.indexOf(i)); if(document.getElementById('dpVisu')) return;
  const o = document.createElement('div'); o.id = 'dpVisu';
  o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#000;color:#fff;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden';
  o.innerHTML = '<div id="dpVHaut" style="position:absolute;top:0;left:0;right:0;z-index:3;display:flex;align-items:center;gap:10px;padding:10px 12px;background:linear-gradient(#000a,#0000)"><button id="dpVX" aria-label="Fermer" style="width:40px;height:40px;border-radius:50%;border:0;background:#fff2;color:#fff;padding:0;margin:0;display:grid;place-items:center">' + ico('x') + '</button><div style="flex:1;min-width:0"><div id="dpVNom" style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div id="dpVNb" style="font-size:12px;opacity:.7"></div></div><button id="dpVSel" aria-label="Sélectionner" style="width:40px;height:40px;border-radius:50%;border:2px solid #fff;background:transparent;color:#141c16;font-weight:800;padding:0;margin:0;display:grid;place-items:center"></button><button id="dpVTr" aria-label="Supprimer" style="width:40px;height:40px;border-radius:50%;border:0;background:#fff2;color:#ff8a7a;padding:0;margin:0;display:grid;place-items:center">' + ico('tr', 20) + '</button><button id="dpVDl" aria-label="Télécharger" style="width:40px;height:40px;border-radius:50%;border:0;background:#fff2;color:#fff;padding:0;margin:0;display:grid;place-items:center">' + ico('dl', 20) + '</button></div>' +
    '<div id="dpVScene" style="position:absolute;inset:0;display:grid;place-items:center"></div>' +
    '<button id="dpVP" aria-label="Précédente" style="position:absolute;left:8px;top:50%;margin-top:-22px;width:44px;height:44px;border-radius:50%;border:0;background:#fff2;color:#fff;padding:0;z-index:3;display:grid;place-items:center">' + ico('g', 24) + '</button><button id="dpVN" aria-label="Suivante" style="position:absolute;right:8px;top:50%;margin-top:-22px;width:44px;height:44px;border-radius:50%;border:0;background:#fff2;color:#fff;padding:0;z-index:3;display:grid;place-items:center">' + ico('d', 24) + '</button>';
  document.body.appendChild(o);
  const $ = id => document.getElementById(id);
  $('dpVX').onclick = depotsVisuFin; $('dpVP').onclick = () => depotsVisuAller(-1); $('dpVN').onclick = () => depotsVisuAller(1);
  $('dpVTr').onclick = depotsVisuSuppr; $('dpVSel').onclick = () => { const n = V.liste[V.k], f = D.fichiers[n]; if(f){ D.sel.has(f.cle) ? D.sel.delete(f.cle) : D.sel.add(f.cle); majSel(); depotsVisuBouton(); } };
  $('dpVDl').onclick = () => { const n = V.liste[V.k]; depotsTelechargerUn(n); };
  const sc = $('dpVScene');
  sc.addEventListener('pointerdown', e => { if(e.target.tagName === 'VIDEO') return; sc.setPointerCapture(e.pointerId); V.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if(V.ptr.size === 2){ const [a, b] = [...V.ptr.values()]; V.d0 = Math.hypot(a.x - b.x, a.y - b.y); V.s0 = V.s; } else { V.dep = { x: e.clientX, y: e.clientY, tx: V.x, ty: V.y, t: Date.now() }; V.dx = 0; } });
  sc.addEventListener('pointermove', e => {
    const p = V.ptr.get(e.pointerId); if(!p) return; p.x = e.clientX; p.y = e.clientY;
    if(V.ptr.size === 2){ const [a, b] = [...V.ptr.values()]; V.s = Math.min(6, Math.max(1, V.s0 * Math.hypot(a.x - b.x, a.y - b.y) / (V.d0 || 1))); if(V.s === 1){ V.x = 0; V.y = 0; } depotsVisuMaj(); return; }
    if(!V.dep) return; const dx = e.clientX - V.dep.x, dy = e.clientY - V.dep.y;
    if(V.s > 1){ V.x = V.dep.tx + dx; V.y = V.dep.ty + dy; depotsVisuMaj(); } else { V.dx = dx; depotsVisuMaj(); }
  });
  const fin = e => {
    if(!V.ptr.has(e.pointerId)) return; V.ptr.delete(e.pointerId);
    if(V.ptr.size) return;
    const dep = V.dep; V.dep = null;
    if(dep && V.s === 1){
      if(Math.abs(V.dx) > 60){ const d = V.dx < 0 ? 1 : -1; V.dx = 0; depotsVisuAller(d); return; }
      V.dx = 0; depotsVisuMaj();
      if(Math.abs(e.clientX - dep.x) < 8 && Math.abs(e.clientY - dep.y) < 8){ const t = Date.now(); if(t - V.tap < 320){ V.tap = 0; depotsVisuZoom(e.clientX, e.clientY); } else V.tap = t; }
    } else if(dep && V.s > 1 && Math.abs(e.clientX - dep.x) < 8 && Math.abs(e.clientY - dep.y) < 8){ const t = Date.now(); if(t - V.tap < 320){ V.tap = 0; depotsVisuZoom(e.clientX, e.clientY); } else V.tap = t; }
  };
  sc.addEventListener('pointerup', fin); sc.addEventListener('pointercancel', fin);
  sc.addEventListener('wheel', e => { e.preventDefault(); V.s = Math.min(6, Math.max(1, V.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); if(V.s === 1){ V.x = 0; V.y = 0; } depotsVisuMaj(); }, { passive: false });
  document.addEventListener('keydown', depotsVisuTouche);
  depotsVisuCharge();
};
function depotsVisuMaj(){ const im = document.getElementById('dpVImg'); if(im) im.style.transform = 'translate(' + (V.x + V.dx) + 'px,' + V.y + 'px) scale(' + V.s + ')'; }
function depotsVisuZoom(cx, cy){ if(V.s > 1){ V.s = 1; V.x = 0; V.y = 0; } else { V.s = 2.5; const r = document.getElementById('dpVScene').getBoundingClientRect(); V.x = (r.width / 2 - (cx - r.left)) * 1.5; V.y = (r.height / 2 - (cy - r.top)) * 1.5; } depotsVisuMaj(); }
window.depotsVisuAller = function(d){ const k = V.k + d; if(k < 0 || k >= V.liste.length) { V.dx = 0; depotsVisuMaj(); return; } V.k = k; depotsVisuCharge(); };
window.depotsVisuFin = function(){ const o = document.getElementById('dpVisu'); if(o) o.remove(); document.removeEventListener('keydown', depotsVisuTouche); V.ptr.clear(); };
function depotsVisuTouche(e){ if(e.key === 'Escape') depotsVisuFin(); else if(e.key === 'ArrowRight') depotsVisuAller(1); else if(e.key === 'ArrowLeft') depotsVisuAller(-1); }
async function depotsVisuCharge(){
  const n = V.liste[V.k], f = D.fichiers[n], sc = document.getElementById('dpVScene'); if(!f || !sc) return;
  V.s = 1; V.x = 0; V.y = 0; V.dx = 0; const mon = ++V.tour || (V.tour = 1);
  document.getElementById('dpVNom').textContent = f.nom; document.getElementById('dpVNb').textContent = (V.k + 1) + ' / ' + V.liste.length + ' · ' + oct(f.taille);
  depotsVisuBouton();
  document.getElementById('dpVP').style.visibility = V.k > 0 ? '' : 'hidden'; document.getElementById('dpVN').style.visibility = V.k < V.liste.length - 1 ? '' : 'hidden';
  sc.innerHTML = '<div style="opacity:.7;font-size:14px">' + (typeFich(f) === 'raw' ? 'Aperçu du fichier RAW en préparation…' : 'Chargement…') + '</div>';
  try {
    const u = await urlVisu(f); if(V.tour !== mon || !document.getElementById('dpVisu')) return;
    if(typeFich(f) === 'vid'){ sc.innerHTML = '<video controls playsinline autoplay src="' + u + '" style="max-width:100%;max-height:100%"></video>'; return; }
    const im = new Image(); im.id = 'dpVImg'; im.alt = ''; im.draggable = false; im.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;transition:transform .12s;transform-origin:center;will-change:transform;touch-action:none';
    im.onload = () => { if(V.tour !== mon) return; sc.innerHTML = ''; sc.appendChild(im); depotsVisuMaj(); };
    im.onerror = () => { if(V.tour === mon) sc.innerHTML = '<div style="opacity:.8;padding:20px;text-align:center">Impossible d\'afficher ce fichier. Tu peux le télécharger avec le bouton en haut à droite.</div>'; };
    im.src = u;
    [1, 2].forEach(d => { const sui = V.liste[V.k + d]; if(sui !== undefined && typeFich(D.fichiers[sui]) !== 'vid') urlVisu(D.fichiers[sui]).then(x => { const p = new Image(); p.src = x; }).catch(() => {}); });
  } catch(e){ if(V.tour === mon) sc.innerHTML = '<div style="opacity:.8;padding:20px;text-align:center">' + esc(typeFich(f) === 'raw' ? 'Pas d\'aperçu dans ce fichier RAW. Tu peux le télécharger.' : 'Impossible : ' + e.message) + '</div>'; }
}
function depotsVisuBouton(){ const b = document.getElementById('dpVSel'), f = D.fichiers[V.liste[V.k]]; if(!b || !f) return; const on = D.sel.has(f.cle); b.style.background = on ? 'var(--lime,#b6d86a)' : 'transparent'; b.textContent = on ? '✓' : ''; }
window.depotsVisuSuppr = async function(){
  const n = V.liste[V.k], f = D.fichiers[n]; if(!f) return;
  if(!(await agConfirm('Supprimer « ' + f.nom + ' » ? Cette action est définitive.'))) return;
  try {
    await api('/' + D.cur.id + '/fichiers', { method: 'DELETE', json: { noms: [f.cle] } });
    D.fichiers = D.fichiers.filter(x => x.cle !== f.cle); D.sel.delete(f.cle);
    V.liste = D.fichiers.map((x, i) => i).filter(i => ['img', 'raw', 'vid'].includes(typeFich(D.fichiers[i])));
    grilleMaj(); majSel(); toast('Supprimé');
    if(!V.liste.length){ depotsVisuFin(); return; }
    V.k = Math.min(V.k, V.liste.length - 1); depotsVisuCharge();
  } catch(e){ agAlert('Suppression impossible : ' + e.message); }
};
window.depotsTelechargerUn = async function(n){
  const f = D.fichiers[n]; if(!f) return;
  await telecharger([f]);
};

window.depotsOuvrirFichier = function(i){ const f = D.fichiers && D.fichiers[i]; if(!f) return; if(typeFich(f) === 'pdf'){ depotsOuvrirPdf(i); return; } depotsVisu(i); };
window.depotsOuvrirPdf = async function(i){
  const f = D.fichiers && D.fichiers[i]; if(!f) return;
  const w = window.open('', '_blank');
  try { const raw = typeFich(f) === 'raw'; const j = await api('/' + D.cur.id + (raw ? '/apercu?t=grand&f=' : '/lien?f=') + encodeURIComponent(f.cle)); if(w) w.location.href = j.url; else location.href = j.url; }
  catch(e){ if(w) w.close(); agAlert(typeFich(f) === 'raw' ? 'Aperçu impossible : ' + e.message + ' Tu peux quand même télécharger le fichier.' : 'Ouverture impossible : ' + e.message); }
};
window.depotsActualiser = () => D.cur && depotsDetail(D.cur.id);
window.depotsWhatsapp = function(){ if(D.cur) window.open('https://wa.me/?text=' + encodeURIComponent(msgPartage(D.cur)), '_blank'); };
window.depotsCopier = async function(){ if(!D.cur) return; try { await navigator.clipboard.writeText(msgPartage(D.cur)); toast('Lien et code copiés'); } catch(e){ agAlert(msgPartage(D.cur)); } };
window.depotsTelecharger = async function(i){
  const f = D.fichiers && D.fichiers[i]; if(!f) return;
  await telecharger([f]);
};
window.depotsSupprFichier = async function(i){
  const f = D.fichiers && D.fichiers[i]; if(!f) return;
  if(!(await agConfirm('Supprimer « ' + f.nom + ' » ? Cette action est définitive.'))) return;
  try { await api('/' + D.cur.id + '/fichiers', { method: 'DELETE', json: { noms: [f.cle] } }); await depotsDetail(D.cur.id); } catch(e){ agAlert('Suppression impossible : ' + e.message); }
};
window.depotsBascule = async function(){
  const p = D.cur; if(!p) return;
  try { const j = await api('/' + p.id, { method: 'PUT', json: { actif: p.actif === false } }); Object.assign(p, j.depot); depotsDetailDessine(); } catch(e){ agAlert('Impossible : ' + e.message); }
};
window.depotsNouveauCode = async function(){
  const p = D.cur; if(!p) return;
  if(p.code && !(await agConfirm('Créer un nouveau code ? L\'ancien code ne marchera plus (le lien reste le même).'))) return;
  try { const j = await api('/' + p.id, { method: 'PUT', json: { nouveauCode: true } }); Object.assign(p, j.depot); depotsDetailDessine(); } catch(e){ agAlert('Impossible : ' + e.message); }
};
window.depotsRetirerCode = async function(){
  const p = D.cur; if(!p) return;
  if(!(await agConfirm('Retirer le code ? Toute personne qui a le lien pourra déposer des fichiers.'))) return;
  try { const j = await api('/' + p.id, { method: 'PUT', json: { sansCode: true } }); Object.assign(p, j.depot); depotsDetailDessine(); } catch(e){ agAlert('Impossible : ' + e.message); }
};
window.depotsSupprPortail = async function(){
  const p = D.cur; if(!p) return;
  const nb = (D.fichiers || []).length;
  if(!(await agConfirm('Supprimer DÉFINITIVEMENT « ' + p.nom + ' »' + (nb ? ' et ses ' + nb + ' fichiers' : '') + ' ? Impossible à annuler.'))) return;
  try { await api('/' + p.id, { method: 'DELETE' }); D.liste = D.liste.filter(x => x.id !== p.id); D.cur = null; depotsDessine(); toast('Portail supprimé'); } catch(e){ agAlert('Suppression impossible : ' + e.message); }
};

// Choix des photos par le client (depots-choix.js) : une vue filtrée sur la sélection d'une personne
window.depotsToutVoir = () => { D.choixVu = null; D.sel.clear(); D.nbVus = PAGE; majSel(); grilleMaj(); };
window.__dep = { D, api, esc, toast, alerte, alerteOn, telecharger, redessiner: () => { if(document.getElementById('dpGrille')) depotsDetailDessine(); },
  montrerChoix(nom, cles){ D.choixVu = { nom, cles: new Set(cles) }; D.sel = new Set((D.fichiers || []).filter(f => D.choixVu.cles.has(f.cle)).map(f => f.cle)); D.nbVus = PAGE; grilleMaj(); barreFixe(); const t = document.getElementById('dpTitre'); if(t) t.scrollIntoView({ block: 'start' }); },
  async ouvrirPortail(id){ if(!D.liste.length){ try { D.liste = (await api('')).depots || []; } catch(e){ toast('Liste indisponible : ' + e.message); return; } } await window.depotsOuvrirPortail(id); } };
(function(){ const c = document.createElement('script'); c.src = 'depots-choix.js?v=1'; document.head.appendChild(c); })();

// Bouton d'entrée en haut de l'onglet Galerie (liste des galeries)
(function entree(){
  const add = () => {
    const b = document.getElementById('galBody'); if(!b || document.getElementById('depotsEntree')) return;
    if(typeof galCurrent !== 'undefined' && galCurrent) return;
    if(!b.firstElementChild || b.querySelector('.ag-onb')) return;
    const d = document.createElement('div'); d.id = 'depotsEntree'; d.style.cssText = 'margin-top:22px';
    const bx = document.getElementById('galListBox');
    d.style.cssText = 'margin-top:0';
    if(bx) bx.parentNode.insertBefore(d, bx.nextSibling); else b.appendChild(d);
    depotsSection(true);
  };
  new MutationObserver(add).observe(document.body, { childList: true, subtree: true }); add();
})();
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'depots', s: 'Galerie', t: 'Dépôt de fichiers (recevoir de gros fichiers par lien)', q: 'Crée un lien + un code : ton équipe ou un proche y dépose des rushs, RAW, photos, documents. L\'envoi reprend tout seul après une coupure. Tu récupères tout ici.', ou: 'Galerie > Dépôt de fichiers', m: 'dépôt portail fichiers rushs envoyer recevoir lien code gros fichiers équipe', go: ['depotsOuvrir', []] });
})();
