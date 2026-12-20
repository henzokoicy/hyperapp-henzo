// Portail de dépôt : un lien + un code pour que quelqu'un t'envoie de gros fichiers (rushs, RAW, photos, documents).
// Les fichiers vont directement dans le stockage R2 de la galerie (reprise automatique côté dépôt). Ici : créer, partager, récupérer, supprimer.
(function(){
if(window.__depotsOk) return; window.__depotsOk = true;
const D = { liste: [], etat: null, cur: null, fichiers: null, enCours: [] };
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
async function depotsSection(charger){
  const d = document.getElementById('depotsEntree'); if(!d) return;
  if(charger){ try { D.liste = (await api('')).depots || []; D.okSection = true; } catch(e){ D.okSection = false; } }
  const items = D.okSection === false ? '<div class="ag-hint">Liste indisponible (serveur hors ligne ou pas à jour).</div>' : (D.liste.length ? D.liste.map(p => '<div class="ag-coffre" onclick="depotsOuvrirPortail(\'' + p.id + '\')"><div class="h"><div class="t"><div class="e">' + agIcon('download') + '</div><div style="min-width:0"><div class="nm">' + esc(p.nom) + '</div><div class="tag">' + (p.ouvert ? 'Ouvert' : (p.actif === false ? 'Fermé' : 'Expiré')) + ' · créé le ' + dateC(p.cree) + '</div></div></div><span class="ag-hint" style="margin:0">›</span></div></div>').join('') : '<div class="ag-hint" style="margin:0 2px 10px">Aucun portail. Crée un lien + un code pour qu\'on te dépose de gros fichiers.</div>');
  d.innerHTML = '<div class="ag-sec"><h3>Réception de fichiers</h3><button onclick="depotsNouveauDirect()">+ Nouveau</button></div>' + items;
}
window.depotsOuvrirPortail = async function(id){ if(!(await pret())) return; if(!D.etat){ try { D.etat = await api('/etat'); } catch(e){} } depotsDetail(id); };
window.depotsNouveauDirect = async function(){ if(!(await pret())) return; if(!D.etat){ try { D.etat = await api('/etat'); } catch(e){} } depotsNouveau(); };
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
function suivi(){
  if(suiviTimer) return;
  suiviTimer = setInterval(async () => {
    const boite = document.getElementById('dpCours'), id = D.cur && D.cur.id;
    if(!boite || !id){ clearInterval(suiviTimer); suiviTimer = null; return; }
    if(document.hidden) return;
    try {
      const j = await api('/' + id + '/fichiers'); if(!D.cur || D.cur.id !== id) return;
      const avant = (D.enCours || []).map(u => u.nom), apres = (j.enCours || []).map(u => u.nom);
      const finis = avant.filter(n => !apres.includes(n));
      D.enCours = j.enCours || [];
      if(finis.length || (j.fichiers || []).length !== (D.fichiers || []).length){ D.fichiers = j.fichiers || []; if(finis.length) toast('Reçu en entier : ' + finis.join(', ')); depotsDetailDessine(); }
      else boite.innerHTML = coursHtml();
    } catch(e){}
  }, 3000);
}
function depotsDessine(){
  depotsSection();
  const r2 = D.etat && D.etat.r2;
  const items = D.liste.map(p => '<div class="item-card" style="margin:8px 0;cursor:pointer" onclick="depotsDetail(\'' + p.id + '\')"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div><b>' + esc(p.nom) + '</b><div class="ag-hint" style="margin:2px 0 0">' + (p.ouvert ? 'Ouvert' : (p.actif === false ? 'Fermé' : 'Expiré')) + ' · créé le ' + dateC(p.cree) + '</div></div><span class="ag-hint" style="margin:0">›</span></div></div>').join('');
  agSheet('depots', '<h3>Dépôt de fichiers</h3>' +
    '<div class="ag-hint">Crée un lien + un code, donne-les à ton équipe ou à un proche : ils déposent leurs fichiers, tu les récupères ici. Gros fichiers acceptés, l\'envoi reprend tout seul après une coupure.</div>' +
    (r2 ? '' : '<div class="ag-hint warn">Le stockage R2 n\'est pas encore branché sur le serveur de la galerie : le portail ne marchera qu\'après avoir ajouté les variables R2 sur Render.</div>') +
    (items || '<div class="ag-hint" style="text-align:center;margin:14px 0">Aucun portail pour l\'instant.</div>') +
    '<button class="btn-primary" style="width:100%;margin-top:10px" onclick="depotsNouveau()">+ Nouveau portail</button>');
}
window.depotsNouveau = function(){
  agSheet('depots', '<h3>Nouveau portail</h3>' +
    '<label class="ag-lbl">Nom (visible par la personne)</label><input id="dpNom" placeholder="Ex. Rushs mariage Koné" maxlength="80">' +
    '<label class="ag-lbl">Message pour elle (facultatif)</label><textarea id="dpNote" rows="2" maxlength="400" placeholder="Ex. Mets tous les fichiers, même les ratés."></textarea>' +
    '<label class="ag-lbl">Durée</label><select id="dpExp"><option value="0">Jusqu\'à ce que je le ferme</option><option value="7">7 jours</option><option value="30">30 jours</option></select>' +
    '<button class="btn-primary" style="width:100%;margin-top:12px" onclick="depotsCreer()">Créer</button>' +
    '<button class="btn-ghost" style="width:100%;margin-top:6px" onclick="depotsRecharger2()">Retour</button>');
};
window.depotsRecharger2 = () => depotsRecharger();
window.depotsCreer = async function(){
  const nom = (document.getElementById('dpNom').value || '').trim(); if(!nom){ agAlert('Donne un nom au portail.'); return; }
  try {
    const j = await api('', { method: 'POST', json: { nom, note: document.getElementById('dpNote').value, expireJours: Number(document.getElementById('dpExp').value) || 0 } });
    D.liste.unshift(j.depot); depotsDetail(j.depot.id);
  } catch(e){ agAlert('Création impossible : ' + e.message); }
};
function msgPartage(p){ return 'Bonjour 👋 Voici le lien pour déposer les fichiers (' + p.nom + ') :\n' + p.lien + '\nCode : ' + p.code + '\nTu peux envoyer de gros fichiers, si ça coupe ça reprend.'; }
window.depotsDetail = async function(id){
  D.cur = D.liste.find(x => x.id === id); if(!D.cur) return;
  D.fichiers = null; depotsDetailDessine();
  try { const j = await api('/' + id + '/fichiers'); D.fichiers = j.fichiers || []; D.enCours = j.enCours || []; } catch(e){ D.fichiers = []; D.enCours = []; toast('Fichiers indisponibles : ' + e.message); }
  depotsDetailDessine();
};
function depotsDetailDessine(){
  const p = D.cur; if(!p) return;
  const fs = D.fichiers;
  const total = fs ? fs.reduce((a, f) => a + (f.taille || 0), 0) : 0;
  const lignes = !fs ? '<div class="ag-hint">Chargement…</div>' : (fs.length ? fs.map((f, i) => '<div class="item-card" style="margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center">' + miniHtml(f, i) + '<div style="min-width:0;flex:1"><b style="word-break:break-all">' + esc(f.nom) + '</b><div class="ag-hint" style="margin:2px 0 0">' + oct(f.taille) + (f.date ? ' · ' + dateC(f.date) : '') + '</div></div><div style="display:flex;gap:10px;flex-shrink:0;align-items:center">' + (typeFich(f) ? '<button class="btn-ghost ag-ibtn" title="Ouvrir" onclick="depotsOuvrirFichier(' + i + ')">' + agIcon('eye', 17) + '</button>' : '') + '<button class="btn-ghost ag-ibtn" title="Télécharger" onclick="depotsTelecharger(' + i + ')">' + agIcon('download', 17) + '</button><span style="width:1px;height:26px;background:rgba(128,128,128,.4);margin:0 8px"></span><button class="btn-ghost ag-ibtn" title="Supprimer" style="color:var(--danger,#ff6b5a)" onclick="depotsSupprFichier(' + i + ')">' + agIcon('trash', 17) + '</button></div></div></div>').join('') : '<div class="ag-hint" style="text-align:center;margin:12px 0">Rien reçu pour l\'instant.</div>');
  const cours = '<div id="dpCours">' + coursHtml() + '</div>';
  agSheet('depots', '<h3>' + esc(p.nom) + '</h3>' +
    '<div class="item-card" style="margin:6px 0"><div class="ag-hint" style="margin:0">Lien</div><div style="word-break:break-all;font-size:13px">' + esc(p.lien) + '</div><div class="ag-hint" style="margin:8px 0 0">Code</div><div style="font-size:26px;letter-spacing:6px;font-weight:700">' + esc(p.code) + '</div></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button class="btn-primary" style="flex:1" onclick="depotsWhatsapp()">Envoyer sur WhatsApp</button><button class="btn-ghost" style="flex:1" onclick="depotsCopier()">Copier</button></div>' +
    '<div class="ag-hint">' + (p.ouvert ? 'Le portail est <b>ouvert</b>' + (p.expire ? ' jusqu\'au ' + dateC(p.expire) : '') + '.' : 'Le portail est <b>fermé</b> : personne ne peut déposer.') + '</div>' +
    '<h4 style="margin:14px 0 4px">Fichiers reçus' + (fs ? ' (' + fs.length + ' · ' + oct(total) + ')' : '') + '</h4>' + cours + lignes +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn-ghost" style="flex:1" onclick="depotsActualiser()">Actualiser</button><button class="btn-ghost" style="flex:1" onclick="depotsBascule()">' + (p.actif === false ? 'Rouvrir' : 'Fermer') + '</button><button class="btn-ghost" style="flex:1" onclick="depotsNouveauCode()">Nouveau code</button></div>' +
    '<button class="btn-ghost" style="width:100%;margin-top:6px;color:var(--danger,#ff6b5a)" onclick="depotsSupprPortail()">Supprimer le portail et ses fichiers</button>' +
    '<button class="btn-ghost" style="width:100%;margin-top:6px" onclick="depotsRecharger2()">Retour à la liste</button>');
  chargeMinis(); suivi();
}
// Miniatures et ouverture des fichiers reçus (photos, vidéos, PDF). Les RAW ne s'affichent pas dans un navigateur : icône + extension.
function extF(f){ const m = /\.([a-z0-9]+)$/i.exec(f.nom || ''); return m ? m[1].toLowerCase() : ''; }
function typeFich(f){ const e = extF(f); if(['jpg','jpeg','png','webp','gif'].includes(e)) return 'img'; if(['mp4','mov','m4v','webm'].includes(e)) return 'vid'; if(e === 'pdf') return 'pdf'; return ''; }
function miniHtml(f, i){
  const t = typeFich(f), e = extF(f).toUpperCase() || 'FICHIER';
  const box = 'width:56px;height:56px;border-radius:8px;flex-shrink:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(128,128,128,.18);font-size:11px;font-weight:700;text-align:center;';
  if(t === 'img' && (f.taille || 0) <= 15 * 1048576) return '<div class="dp-mini" data-i="' + i + '" style="' + box + '">' + e + '</div>';
  return '<div style="' + box + '">' + (t === 'vid' ? 'VIDÉO' : e) + '</div>';
}
async function chargeMinis(){
  const id = D.cur && D.cur.id; if(!id) return;
  for(const el of Array.from(document.querySelectorAll('.dp-mini'))){
    const f = D.fichiers && D.fichiers[+el.dataset.i]; if(!f) continue;
    try {
      const j = await api('/' + id + '/lien?f=' + encodeURIComponent(f.cle)); if(!D.cur || D.cur.id !== id || !el.isConnected) return;
      const im = new Image(); im.decoding = 'async'; im.alt = ''; im.style.cssText = 'width:100%;height:100%;object-fit:cover';
      im.onload = () => { el.textContent = ''; el.appendChild(im); }; im.src = j.url;
    } catch(e){}
  }
}
window.depotsOuvrirFichier = async function(i){
  const f = D.fichiers && D.fichiers[i]; if(!f) return;
  const w = window.open('', '_blank');
  try { const j = await api('/' + D.cur.id + '/lien?f=' + encodeURIComponent(f.cle)); if(w) w.location.href = j.url; else location.href = j.url; }
  catch(e){ if(w) w.close(); agAlert('Ouverture impossible : ' + e.message); }
};
window.depotsActualiser = () => D.cur && depotsDetail(D.cur.id);
window.depotsWhatsapp = function(){ if(D.cur) window.open('https://wa.me/?text=' + encodeURIComponent(msgPartage(D.cur)), '_blank'); };
window.depotsCopier = async function(){ if(!D.cur) return; try { await navigator.clipboard.writeText(msgPartage(D.cur)); toast('Lien et code copiés'); } catch(e){ agAlert(msgPartage(D.cur)); } };
window.depotsTelecharger = async function(i){
  const f = D.fichiers && D.fichiers[i]; if(!f) return;
  try { const j = await api('/' + D.cur.id + '/lien?f=' + encodeURIComponent(f.cle)); const a = document.createElement('a'); a.href = j.url; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
  catch(e){ agAlert('Téléchargement impossible : ' + e.message); }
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
  if(!(await agConfirm('Créer un nouveau code ? L\'ancien code ne marchera plus (le lien reste le même).'))) return;
  try { const j = await api('/' + p.id, { method: 'PUT', json: { nouveauCode: true } }); Object.assign(p, j.depot); depotsDetailDessine(); } catch(e){ agAlert('Impossible : ' + e.message); }
};
window.depotsSupprPortail = async function(){
  const p = D.cur; if(!p) return;
  if(!(await agConfirm('Supprimer le portail « ' + p.nom + ' » ET tous ses fichiers ? Définitif.'))) return;
  try { await api('/' + p.id, { method: 'DELETE' }); D.liste = D.liste.filter(x => x.id !== p.id); D.cur = null; depotsDessine(); toast('Portail supprimé'); } catch(e){ agAlert('Suppression impossible : ' + e.message); }
};

// Bouton d'entrée en haut de l'onglet Galerie (liste des galeries)
(function entree(){
  const add = () => {
    const b = document.getElementById('galBody'); if(!b || document.getElementById('depotsEntree')) return;
    if(typeof galCurrent !== 'undefined' && galCurrent) return;
    if(!b.firstElementChild || b.querySelector('.ag-onb')) return;
    const d = document.createElement('div'); d.id = 'depotsEntree'; d.style.cssText = 'margin-top:22px';
    const bx = document.getElementById('galListBox');
    if(bx && !document.getElementById('depotsTitreGal')){ const t = document.createElement('div'); t.id = 'depotsTitreGal'; t.className = 'ag-sec'; t.innerHTML = '<h3>Galeries pour mes clients</h3>'; bx.parentNode.insertBefore(t, bx); }
    if(bx) bx.parentNode.insertBefore(d, bx.nextSibling); else b.appendChild(d);
    depotsSection(true);
  };
  new MutationObserver(add).observe(document.body, { childList: true, subtree: true }); add();
})();
if(window.CA_ITEMS) CA_ITEMS.push({ id: 'depots', s: 'Galerie', t: 'Dépôt de fichiers (recevoir de gros fichiers par lien)', q: 'Crée un lien + un code : ton équipe ou un proche y dépose des rushs, RAW, photos, documents. L\'envoi reprend tout seul après une coupure. Tu récupères tout ici.', ou: 'Galerie > Dépôt de fichiers', m: 'dépôt portail fichiers rushs envoyer recevoir lien code gros fichiers équipe', go: ['depotsOuvrir', []] });
})();
