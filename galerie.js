// ============================================================
// GALERIE.JS - La galerie clients directement dans la Super App
// ------------------------------------------------------------
// Parle au serveur galerie-clients (Render) avec le mot de passe admin
// deja enregistre dans la Super App. Plus de cadre (iframe) : tout est natif.
// Charge par argent.js.
// ============================================================

let galPwd = '';
let galList = [];
let galLoaded = false;
let galCurrent = null;   // code de la galerie ouverte
let galSearch = '';
let galAvis = [], galAvisNonLus = 0;

function galApiBase(){ return (typeof GALERIE_ORIGIN !== 'undefined' ? GALERIE_ORIGIN : 'https://galerie-client.henzostudio.com'); }
function galPhotoUrl(dossier, fichier, v){ return `${galApiBase()}/photo/${encodeURIComponent(dossier)}/${encodeURIComponent(fichier)}${v ? '?v=' + v : ''}`; }
// Lien direct : le code se remplit tout seul (le client n'a rien à taper)
function galClientLink(code){ return `${galApiBase()}/?code=${encodeURIComponent(code)}`; }
function galPreviewLink(code){ return `${galApiBase()}/?code=${encodeURIComponent(code)}&auto=1`; }

async function galApi(path, opts){
  opts = opts || {};
  const headers = Object.assign({ 'x-admin-password': galPwd }, opts.headers || {});
  if(opts.json){ headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
  const r = await fetch(galApiBase() + path, { method: opts.method || 'GET', headers, body: opts.body });
  if(r.status === 401) throw Object.assign(new Error('Mot de passe galerie incorrect'), { code: 401 });
  const data = await r.json().catch(() => ({}));
  if(!r.ok) throw new Error(data.error || ('Erreur ' + r.status));
  return data;
}

function galBody(){
  const page = document.getElementById('page-galerie');
  if(!page) return null;
  const host = page.querySelector('.container') || page;
  let el = document.getElementById('galBody');
  if(!el){
    [...host.children].forEach(c => { if(!c.classList.contains('seg-bar')) c.style.display = 'none'; });
    el = document.createElement('div');
    el.id = 'galBody';
    host.appendChild(el);
  }
  return el;
}

// ---------- Entree dans l'onglet ----------
ouvrirOngletGalerie = window.ouvrirOngletGalerie = async function(){
  const el = galBody();
  if(!el) return;
  if(!galPwd) galPwd = await getGaleriePwd();
  if(!galPwd){ galRenderLogin(); return; }
  if(window.__galDeep){ const code = window.__galDeep; window.__galDeep = null; await galLoad(); if(galList.find(x => x.code === code)){ window.__galTab = 'stats'; setTimeout(() => { window.__galTab = null; }, 4000); galCurrent = code; galOpen(code); } return; }
  if(window.__galAvisDeep){ window.__galAvisDeep = false; galAvisFiltre = 'attente'; await galLoad(); galOpenAvis(); return; }
  if(galCurrent === '__avis__'){ galOpenAvis(); return; }
  if(galCurrent){ galOpen(galCurrent); return; }
  await galLoad();
};

function galRenderLogin(msg){
  galBody().innerHTML = `
    <div class="ag-onb">
      <h3>Connecter ta galerie clients</h3>
      <p>Tape le mot de passe admin de ta plateforme photo. Il reste enregistré dans ton compte, tu ne le taperas qu'une fois.</p>
      ${msg ? `<div class="ag-hint warn" style="margin:-4px 0 10px">${agEsc(msg)}</div>` : ''}
      <input type="password" id="galPwdIn" placeholder="Mot de passe admin galerie">
      <button class="btn-primary" style="width:100%" onclick="galSavePwd()">Se connecter</button>
    </div>`;
}
async function galSavePwd(){
  const v = (document.getElementById('galPwdIn')?.value || '').trim();
  if(!v){ alert('Tape ton mot de passe.'); return; }
  galPwd = v;
  try { localStorage.setItem('galerie_admin_pwd', v); } catch(e){}
  try {
    const u = await getCurrentUser();
    if(u) await sb.from('user_settings').upsert({ user_id: u.id, galerie_admin_pwd: v }, { onConflict: 'user_id' });
  } catch(e){}
  galLoad();
}

function galLoading(txt){
  galBody().innerHTML = `<div class="ag-list"><div class="ag-empty">${txt || 'Chargement de tes galeries...'}<br><span style="font-size:12px">Si le serveur dormait, ça peut prendre jusqu'à 1 minute la première fois.</span></div></div>`;
}

async function galLoad(){
  galLoading();
  try {
    galList = await galApi('/api/admin/galeries');
    galLoaded = true;
    galApi('/api/admin/avis').then(a => { galAvis = Array.isArray(a) ? a : []; galAvisNonLus = galAvisAttente(); if(!galCurrent && document.getElementById('galListBox')) galRenderList(); }).catch(() => {});
    galRenderList();
  } catch(e){
    if(e.code === 401){ galPwd = ''; galRenderLogin('Mot de passe refusé par la galerie. Vérifie-le.'); return; }
    galBody().innerHTML = `<div class="ag-onb"><h3>Galerie injoignable</h3><p>${agEsc(e.message)}</p>
      <p>Si c'est la première fois, la galerie doit autoriser la Super App à lui parler : il faut mettre à jour son fichier server.js.</p>
      <button class="btn-primary" style="width:100%" onclick="galLoad()">Réessayer</button></div>`;
  }
}

// ---------- Liste ----------
function galDaysLeft(g){
  if(!g.dateExpiration) return null;
  return Math.ceil((new Date(g.dateExpiration) - new Date()) / 86400000);
}
function galRenderList(){
  const vives = galList.filter(g => !g.dateCorbeille);
  const totPhotos = vives.reduce((s, g) => s + (g.nbPhotos || 0), 0);
  const actives = vives.filter(g => (galDaysLeft(g) ?? 1) > 0).length;
  const q = galSearch.toLowerCase();
  const list = galList.filter(g => !q || (galTitre(g) + ' ' + g.nomClient + ' ' + g.code).toLowerCase().includes(q))
    .sort((a, b) => String(b.dateCreation).localeCompare(String(a.dateCreation)));
  galBody().innerHTML = `
    <div id="galStockage"></div>
    <div class="ag-total">
      <div class="lbl">Galeries clients</div>
      <div class="amt">${vives.length} <small>galerie${vives.length > 1 ? 's' : ''}</small></div>
      <div class="split"><div>Actives<b>${actives}</b></div><div>Photos livrées<b>${totPhotos}</b></div></div>
    </div>
    <div class="ag-actions">
      <button class="ag-act main" onclick="galOpenCreate()"><span>${agIcon('plus')}</span>Nouvelle</button>
      <button class="ag-act" onclick="galOpenAvis()" style="position:relative"><span>${agIcon('star')}</span>Avis${galAvisAttente() ? `<i class="ag-dot" title="${galAvisAttente()} avis en attente">${galAvisAttente()}</i>` : ''}</button>
      <button class="ag-act" onclick="galLoad()"><span>${agIcon('refresh')}</span>Actualiser</button>
      <button class="ag-act" onclick="window.open('${galApiBase()}/admin.html','_blank')"><span>${agIcon('link')}</span>Ancien admin</button>
    </div>
    <div class="ag-pills" id="galVues" style="margin:0 0 14px"><button type="button" data-v="clients" onclick="galVueSet('clients')">Galeries clients</button><button type="button" data-v="fichiers" onclick="galVueSet('fichiers')">Dépôt de fichiers lourds</button></div>
    <div id="galFiltres" style="margin:0 0 10px"></div>
    <input id="galQ" placeholder="Rechercher un client ou un code" value="${agEsc(galSearch)}" oninput="galSearch=this.value;galRenderListOnly()" style="margin-bottom:12px">
    <div id="galListBox">${galListHtml(list)}</div>`;
  galAppliqueVue(); galCouvCharge(); typeof galStockageMaj === 'function' && galStockageMaj();
}
// ---------- Menu : Galeries clients / Fichiers reçus, et filtres ----------
let galVue = 'clients', galFiltre = 'toutes';
try { galFiltre = localStorage.getItem('galFiltre') || 'toutes'; } catch(e){}   // l'onglet s'ouvre toujours sur Galeries clients
function galEtatDe(g){ return g.dateCorbeille ? 'corbeille' : ((galDaysLeft(g) ?? 1) <= 0 ? 'expirees' : 'cours'); }
function galFiltresHtml(){
  const n = { toutes: 0, cours: 0, expirees: 0, corbeille: 0 };
  galList.forEach(g => { const e = galEtatDe(g); n[e]++; if(e !== 'corbeille') n.toutes++; });
  const L = [['toutes', 'Toutes'], ['cours', 'En cours'], ['expirees', 'Expirées'], ['corbeille', 'Corbeille']];
  return `<select id="galFiltreSel" aria-label="Filtre" onchange="galFiltreSet(this.value)">${L.map(([k, t]) => `<option value="${k}"${galFiltre === k ? ' selected' : ''}>Filtre : ${t} (${n[k]})</option>`).join('')}</select>`;
}
window.galFiltreSet = function(k){ galFiltre = k; galSelMode = false; galSel.clear(); try { localStorage.setItem('galFiltre', k); } catch(e){} galRenderListOnly(); };
window.galVueSet = function(v){ galVue = v; galAppliqueVue(); };
window.galAppliqueVue = function(){
  const c = galVue === 'clients', box = id => document.getElementById(id);
  document.querySelectorAll('#galVues button').forEach(b => b.classList.toggle('on', b.dataset.v === galVue));
  ['galListBox', 'galFiltres', 'galQ'].forEach(id => { const e = box(id); if(e) e.style.display = c ? '' : 'none'; });
  const d = box('depotsEntree'); if(d) d.style.display = c ? 'none' : '';
  const f = box('galFiltres'); if(f) f.innerHTML = galFiltresHtml();
};
function galRenderListOnly(){
  const q = galSearch.toLowerCase();
  const list = galList.filter(g => !q || (g.nomClient + ' ' + g.code).toLowerCase().includes(q))
    .sort((a, b) => String(b.dateCreation).localeCompare(String(a.dateCreation)));
  const box = document.getElementById('galListBox'); if(box) box.innerHTML = galListHtml(list);
  const f = document.getElementById('galFiltres'); if(f) f.innerHTML = galFiltresHtml();
  galCouvCharge();
}
let galSelMode = false; const galSel = new Set(); let galVisibles = [];
window.galCarteClic = function(code){ if(galSelMode){ galSel.has(code) ? galSel.delete(code) : galSel.add(code); galRenderListOnly(); } else galOpen(code); };
function galCarte(g, actions){
  const d = galDaysLeft(g); const sel = galSelMode && galSel.has(g.code);
  const etat = d === null ? '' : d > 0 ? `${d} jour${d > 1 ? 's' : ''} restant${d > 1 ? 's' : ''}` : 'Expirée';
  const libre = (g.options || {}).type === 'libre';
  return `<div class="ag-coffre" onclick="galCarteClic('${agEsc(g.code)}')" style="${sel ? 'outline:2px solid var(--lime,#b6d86a);' : ''}">
      <div class="h"><div class="t">${galSelMode ? `<div style="width:26px;height:26px;flex-shrink:0;border-radius:50%;border:2px solid var(--light,#a9b4a0);display:grid;place-items:center;font-weight:800;color:#141c16;background:${sel ? 'var(--lime,#b6d86a)' : 'transparent'}">${sel ? '✓' : ''}</div>` : ''}<div class="e galmin" data-code="${agEsc(g.code)}" style="width:56px;height:56px;border-radius:14px;overflow:hidden;flex-shrink:0;display:grid;place-items:center">${agIcon(libre ? 'sparkles' : 'image')}</div>
        <div style="min-width:0"><div class="nm">${agEsc(galTitre(g))}${libre ? ' <span class="gal-badge">Libre</span>' : ''}</div><div class="tag">Code ${agEsc(g.code)}${g.protege ? ' · protégée' : ''}${etat ? ' · ' + etat : (!g.dateExpiration ? ' · sans limite' : '')}</div></div></div>
      <div><div class="v">${g.nbPhotos || 0}</div><div class="goal">photos</div>${g.nbVideos ? `<div class="goal">${g.nbVideos} vidéo${g.nbVideos > 1 ? 's' : ''}</div>` : ''}</div></div>
      ${actions || ''}
    </div>`;
}
// Miniature = vraie photo : couverture choisie, sinon la 1re photo. Chargée petit à petit (3 à la fois) et gardée en mémoire.
let galCouvCache = {};
try { galCouvCache = JSON.parse(localStorage.getItem('galCouvCache') || '{}'); } catch(e){}
let galCouvEnCours = false;
function galCouvMet(el, g, f){
  el.innerHTML = ''; const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.style.cssText = 'width:100%;height:100%;object-fit:cover';
  im.onerror = () => { delete galCouvCache[g.code]; try { localStorage.setItem('galCouvCache', JSON.stringify(galCouvCache)); } catch(e){} el.innerHTML = agIcon('image'); };
  im.src = galPhotoUrl(g.dossier, f, 'thumb'); el.appendChild(im);
}
async function galCouvCharge(){
  if(galCouvEnCours) return; galCouvEnCours = true;
  try {
    const els = Array.from(document.querySelectorAll('.galmin[data-code]')).filter(e => !e.querySelector('img'));
    const aFaire = [];
    for(const el of els){
      const g = galList.find(x => x.code === el.dataset.code); if(!g || !(g.nbPhotos > 0)) continue;
      const f = (g.options || {}).couverture || galCouvCache[g.code];
      if(f) galCouvMet(el, g, f); else aFaire.push([el, g]);
    }
    let k = 0;
    const tr = async () => { while(k < aFaire.length){ const [el, g] = aFaire[k++]; if(!el.isConnected) continue;
      try { const r = await galApi('/api/admin/galeries/' + encodeURIComponent(g.code) + '/photos'); const f = (r.photos || [])[0]; if(f){ galCouvCache[g.code] = f; try { localStorage.setItem('galCouvCache', JSON.stringify(galCouvCache)); } catch(e){} if(el.isConnected) galCouvMet(el, g, f); } } catch(e){} } };
    await Promise.all([tr(), tr(), tr()]);
  } finally { galCouvEnCours = false; }
}
function galListHtml(list){
  const h = galListeCartes(list);
  return galBarreHtml() + h;
}
function galListeCartes(list){
  const btn = (txt, fn, code, danger) => `<button class="btn-ghost" style="flex:1;padding:8px;font-size:12.5px;${danger ? 'color:var(--danger,#ff6b5a)' : ''}" onclick="event.stopPropagation();${fn}('${agEsc(code)}')">${txt}</button>`;
  const f = galFiltre, vide = t => `<div class="ag-list"><div class="ag-empty">${t}</div></div>`;
  const de = g => galEtatDe(g);
  let l = list.filter(g => f === 'toutes' ? de(g) !== 'corbeille' : de(g) === f); galVisibles = l;
  if(!l.length) return f === 'corbeille' ? vide('La corbeille est vide.') : f === 'expirees' ? vide('Aucune galerie expirée.') : f === 'cours' ? vide('Aucune galerie en cours.') : (galList.length ? vide('Aucune galerie trouvée.') : vide('Aucune galerie. Crée la première avec le bouton Nouvelle.'));
  if(f === 'expirees') return (galSelMode ? '' : `<div style="display:flex;gap:8px;margin:0 0 10px"><button class="btn-ghost" style="flex:1" onclick="galToutCorbeille()">Tout mettre à la corbeille</button><button class="btn-ghost" style="flex:1;color:var(--danger,#ff6b5a)" onclick="galToutSupprExp()">Tout supprimer</button></div>`) +
    l.map(g => galCarte(g, galSelMode ? '' : `<div style="display:flex;gap:8px;margin-top:10px">${btn('Corbeille', 'galCorbeille', g.code)}${btn('Supprimer pour de bon', 'galSupprDef', g.code, true)}</div>`)).join('');
  if(f === 'corbeille') return `<div class="ag-hint" style="margin:0 2px 10px">Rien n'est supprimé tout seul. Restaure une galerie ou supprime-la pour de bon.</div>` +
    l.map(g => galCarte(g, galSelMode ? '' : `<div style="display:flex;gap:8px;margin-top:10px">${btn('Restaurer', 'galRestaurer', g.code)}${btn('Supprimer définitivement', 'galSupprDef', g.code, true)}</div>`)).join('') +
    (galSelMode ? '' : `<button class="btn-ghost" style="width:100%;margin-top:6px;color:var(--danger,#ff6b5a)" onclick="galViderCorbeille()">Vider la corbeille (suppression définitive)</button>`);
  return l.map(g => galCarte(g)).join('');
}


function galBarreHtml(){
  const n = galSel.size, tout = galVisibles.length && galVisibles.every(g => galSel.has(g.code));
  if(!galSelMode) return galList.length ? '<div style="display:flex;justify-content:flex-end;margin:0 0 8px"><button class="btn-ghost" style="width:auto;padding:7px 14px;font-size:13px" onclick="galSelMode=true;galRenderListOnly()">Sélectionner</button></div>' : '';
  const corb = galFiltre === 'corbeille';
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;position:sticky;top:0;z-index:3;padding:6px 0;background:var(--bg,transparent)">' +
    '<button class="btn-ghost" style="flex:1" onclick="galSelTout()">' + (tout ? 'Tout désélectionner' : 'Tout sélectionner') + '</button>' +
    (n ? (corb ? '<button class="btn-primary" style="flex:1" onclick="galSelRestaurer()">Restaurer (' + n + ')</button>' : '<button class="btn-primary" style="flex:1" onclick="galSelCorbeille()">Corbeille (' + n + ')</button>') +
         '<button class="btn-ghost" style="flex:1;color:var(--danger,#ff6b5a)" onclick="galSelSuppr()">Supprimer définitivement (' + n + ')</button>' : '') +
    '<button class="btn-ghost" style="flex:0 0 auto;width:auto" onclick="galSelFin()">Annuler</button></div>';
}
window.galToutSupprExp = function(){ galSelMode = true; galSel.clear(); galVisibles.forEach(g => galSel.add(g.code)); galSelSuppr(); };
window.galSelFin = function(){ galSelMode = false; galSel.clear(); galRenderListOnly(); };
window.galSelTout = function(){ const tout = galVisibles.every(g => galSel.has(g.code)); galVisibles.forEach(g => tout ? galSel.delete(g.code) : galSel.add(g.code)); galRenderListOnly(); };
const galSelListe = () => galList.filter(g => galSel.has(g.code) && galVisibles.some(v => v.code === g.code));
window.galSelCorbeille = async function(){
  const l = galSelListe().filter(g => !g.dateCorbeille); if(!l.length) return;
  if(!await agConfirm(`Mettre ${l.length} galerie${l.length > 1 ? 's' : ''} à la corbeille ? Tu pourras les restaurer.`)) return;
  let n = 0; for(const g of l){ if(await galCorbeille(g.code, true)) n++; }
  galSelMode = false; galSel.clear(); galRenderList(); agToast(n + ' galerie' + (n > 1 ? 's' : '') + ' à la corbeille');
};
window.galSelRestaurer = async function(){
  const l = galSelListe().filter(g => g.dateCorbeille); if(!l.length) return; let n = 0;
  for(const g of l){ try { await galApi('/api/admin/galeries/' + encodeURIComponent(g.code) + '/restaurer-galerie', { method: 'POST' }); g.dateCorbeille = null; n++; } catch(e){} }
  galSelMode = false; galSel.clear(); galRenderList(); agToast(n + ' galerie' + (n > 1 ? 's' : '') + ' restaurée' + (n > 1 ? 's' : ''));
};
window.galSelSuppr = async function(){
  const l = galSelListe(); if(!l.length) return; const ph = l.reduce((a, g) => a + (g.nbPhotos || 0), 0);
  if(!await agConfirm(`Supprimer DÉFINITIVEMENT ${l.length} galerie${l.length > 1 ? 's' : ''} et leurs ${ph} photos${l.some(g => g.nbVideos) ? ' et vidéos' : ''} ? Impossible à annuler.`)) return;
  let n = 0; for(const g of l){ try { await galApi('/api/admin/galeries/' + encodeURIComponent(g.code), { method: 'DELETE' }); galList = galList.filter(x => x.code !== g.code); n++; } catch(e){} }
  galSelMode = false; galSel.clear(); galRenderList(); agToast(n + ' galerie' + (n > 1 ? 's' : '') + ' supprimée' + (n > 1 ? 's' : '') + ' pour de bon');
};

// ---------- Creation ----------
function galTitre(g){ return ((g.options || {}).titre) || g.nomClient || ''; }
function galContact(){ try { return localStorage.getItem('gal_contact') || ''; } catch(e){ return ''; } }
function galGenMdp(){
  const mots = ['soleil', 'photo', 'sourire', 'lumiere', 'etoile', 'bonheur', 'souvenir', 'joie', 'fleur', 'cadeau'];
  return mots[Math.floor(Math.random() * mots.length)] + (23 + Math.floor(Math.random() * 76));
}
function galOpenCreate(prefill){
  prefill = prefill || {};
  const opts = (typeof clients !== 'undefined' ? clients : []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map(c => `<option value="${c.id}" ${prefill.clientId === c.id ? 'selected' : ''}>${agEsc(c.name)}</option>`).join('');
  const libre = prefill.type === 'libre';
  agSheet('galCreate', `
    <h3>Nouvelle galerie</h3>
    <div class="ag-pills" id="galType">
      <button type="button" data-v="client" class="${libre ? '' : 'on'}" onclick="agPick(this);galTypeMaj()">Pour un client</button>
      <button type="button" data-v="libre" class="${libre ? 'on' : ''}" onclick="agPick(this);galTypeMaj()">Galerie libre</button>
    </div>
    <div class="ag-hint" id="galTypeHint"></div>
    <div id="galBlocClient">
      <label>Client de la Super App</label>
      <select id="galCli" onchange="galFillClient()"><option value="">Choisir un client (ou taper un nom en dessous)</option>${opts}</select>
      <label>Nom affiché au client</label>
      <input id="galNom" value="${agEsc(prefill.nom || '')}" placeholder="Ex : Mme Koffi">
      <label>Type de séance</label>
      <input id="galCat" value="${agEsc(prefill.cat || '')}" placeholder="Ex : Shooting Studio, Mariage">
    </div>
    <div id="galBlocLibre">
      <label>Titre de la galerie</label>
      <input id="galTitre" placeholder="Ex : Mes 30 ans, Anniversaire de Léa, Soirée du 12">
      <label>Petite phrase sous le titre (optionnel)</label>
      <input id="galSous" placeholder="Ex : Merci d'être venus !">
      <div class="gal-2col"><div><label>Événement</label><input id="galEvt" placeholder="Ex : Anniversaire"></div>
      <div><label>Date</label><input id="galDate" type="date"></div></div>
      <label>Lieu (optionnel)</label><input id="galLieu" placeholder="Ex : Bouaké">
    </div>
    <label>Téléphone (pour WhatsApp, optionnel)</label>
    <input id="galTel" value="${agEsc(prefill.tel || '')}" placeholder="+225 ..." inputmode="tel">
    <label>Email (optionnel, pour le prévenir quand c'est prêt)</label>
    <input id="galMail" value="${agEsc(prefill.mail || '')}" placeholder="client@email.com" autocapitalize="off">
    <label>Disponible pendant</label>
    <div class="ag-pills" id="galDur">${[15, 30, 60, 90, 365].map(n => `<button type="button" data-v="${n}" class="${n === 30 && !libre ? 'on' : ''}" onclick="agPick(this)">${n === 365 ? '1 an' : n + ' jours'}</button>`).join('')}<button type="button" data-v="0" class="${libre ? 'on' : ''}" onclick="agPick(this)">Sans limite</button></div>
    <label>Mot de passe pour le client (optionnel)</label>
    <div class="gal-row"><input id="galMdp" placeholder="Laisse vide si pas de mot de passe" autocapitalize="off" autocorrect="off" spellcheck="false">
      <button type="button" class="btn-ghost" onclick="document.getElementById('galMdp').value=galGenMdp()">Générer</button></div>
    <div class="ag-hint">Les majuscules et les espaces en trop ne posent plus de problème au client.</div>
    <label>Code d'accès (optionnel)</label>
    <input id="galCode" placeholder="Laisse vide : code automatique (ex : AWA-4821)" autocapitalize="characters">
    <label>Petit mot pour le client (optionnel)</label>
    <input id="galMsg" placeholder="Ex : Merci pour ta confiance !">
    <details class="gal-plus"><summary>Apparence et autorisations</summary>${galOptsHtml('gc', libre ? { type: 'libre', couvertureVisible: true } : {})}</details>
    <button class="btn-primary" id="galCreateBtn" style="width:100%" onclick="galCreate()">Créer la galerie</button>
  `);
  galTypeMaj(); galFilInit('gc');
  if(prefill.clientId) galFillClient();
}
function galTypeMaj(){
  const libre = document.querySelector('#galType button.on')?.dataset.v === 'libre';
  document.getElementById('galBlocClient').style.display = libre ? 'none' : '';
  document.getElementById('galBlocLibre').style.display = libre ? '' : 'none';
  document.getElementById('galTypeHint').textContent = libre
    ? "Pour n'importe qui : ton anniversaire, un événement, quelques photos à montrer... Pas besoin de client."
    : 'Galerie liée à un client et à sa séance.';
  const cv = document.getElementById('gc_couv'); if(cv && libre && !cv.dataset.touche) cv.checked = true;
}
function galFillClient(){
  const id = Number(document.getElementById('galCli').value);
  const c = (clients || []).find(x => x.id === id);
  if(!c) return;
  document.getElementById('galNom').value = c.name || '';
  const gt = document.getElementById('galTel');
  // Case « sans WhatsApp » (tel-whatsapp.js) : on la décoche d'abord, puis on laisse le module relire ce nouveau numéro
  const gcb = gt.parentNode && gt.parentNode.querySelector('.tw-box input'); if(gcb) gcb.checked = false;
  gt.value = c.phone || '';
  try { gt.dispatchEvent(new Event('change')); } catch(e){}
  document.getElementById('galMail').value = c.email || '';
  const s = (shoots || []).filter(x => x.client_id === id).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if(s && !document.getElementById('galCat').value) document.getElementById('galCat').value = s.type || '';
}

// ---------- Apparence et autorisations (création et modification) ----------
const GAL_THEMES = [['sombre', 'Vert nuit', '#030b0a', '#CBEFEB'], ['nuit', 'Noir et or', '#07070a', '#e8c77a'], ['clair', 'Blanc', '#fafafa', '#151515'],
  ['creme', 'Crème', '#f6f0e6', '#9a7231'], ['rose', 'Rose poudré', '#fbf3f3', '#b4536b'], ['vert', 'Menthe', '#eef6f4', '#00524D'],
  ['noir', 'Noir pur', '#000000', '#ffffff'], ['ardoise', 'Ardoise', '#1b1e22', '#9fb3c8'], ['minuit', 'Bleu nuit', '#0a1124', '#8fb0ff'],
  ['bordeaux', 'Bordeaux', '#1a0a0f', '#d98b9a'], ['lin', 'Lin', '#ece8e1', '#55504a'], ['blanc', 'Blanc pur', '#ffffff', '#0d0d0d']];
const GAL_CLAIRS = ['clair', 'creme', 'rose', 'vert', 'lin', 'blanc'];
const GAL_POLICES = [['moderne', 'Moderne', 'Lettres nettes, actuelles'], ['classique', 'Classique', 'Lettres à empattement, élégantes (comme un magazine)'], ['fine', 'Fine', 'Lettres légères, très épurées']];
const GAL_ESPACES = [['serre', 'Serré', 'Photos presque collées'], ['normal', 'Normal', 'Espace équilibré'], ['aere', 'Aéré', 'Beaucoup d\'air entre les photos']];
const GAL_ANIMS = [['aucune', 'Aucune', 'Les photos sont là tout de suite'], ['douce', 'Douce', 'Les photos apparaissent doucement en défilant'], ['zoom', 'Zoom', 'Les photos apparaissent avec un léger zoom']];
const GAL_AFF = [['mosaique', 'Mosaïque', 'Photos à leur taille, en colonnes'], ['grille', 'Grille', 'Carrés réguliers, comme Instagram'],
  ['grand', 'Grand', 'Une photo par ligne'], ['histoire', 'Histoire', 'Une par une, avec de l\'espace, comme un album'],
  ['magazine', 'Magazine', 'Épuré : grandes photos, beaucoup d\'air, petits numéros. Très premium'],
  ['justifie', 'Mur justifié', 'Toutes les photos alignées sur toute la largeur, sans trous'],
  ['cinema', 'Cinéma', 'Une photo par écran, plein écran, immersif'],
  ['polaroid', 'Polaroïd', 'Cartes blanches légèrement penchées, créatif'],
  ['album', 'Album', 'Pages doubles avec pli au milieu, comme un vrai album'],
  ['carrousel', 'Carrousel', 'Grandes photos qu\'on fait glisser, avec miniatures dessous, style site de photographe'],
  ['mur', 'Mur à la une', 'Grandes photos mêlées aux petites, style site de photographe']];
function galOptsHtml(p, o){
  o = o || {};
  const th = o.theme || 'sombre', af = o.affichage || 'mosaique';
  const dl = o.telechargement !== false;
  const q = o.qualites && o.qualites.length ? o.qualites : ['original', 'web1200'];
  const ck = (id, on, txt) => `<label class="ag-check"><input type="checkbox" id="${p}_${id}" ${on ? 'checked' : ''} onchange="this.dataset.touche=1"> ${txt}</label>`;
  return `
    <label>Aperçu en direct</label>
    <div class="gal-apercu" id="${p}_apercu"></div>
    <label>Couleurs de la page</label>
    <div class="gal-themes" id="${p}_theme">${GAL_THEMES.map(t => `<button type="button" data-v="${t[0]}" class="${t[0] === th ? 'on' : ''}" onclick="agPick(this)"><span style="background:${t[2]};color:${t[3]}">Aa</span>${t[1]}</button>`).join('')}</div>
    <label>Affichage des photos</label>
    <div class="ag-pills" id="${p}_aff">${GAL_AFF.map(a => `<button type="button" data-v="${a[0]}" class="${a[0] === af ? 'on' : ''}" title="${agEsc(a[2])}" onclick="agPick(this);document.getElementById('${p}_affh').textContent=this.title">${a[1]}</button>`).join('')}</div>
    <div class="ag-hint" id="${p}_affh">${agEsc((GAL_AFF.find(a => a[0] === af) || GAL_AFF[0])[2])}</div>
    <label>Style des lettres</label>
    <div class="ag-pills" id="${p}_pol">${GAL_POLICES.map(a => `<button type="button" data-v="${a[0]}" class="${a[0] === (o.police || 'moderne') ? 'on' : ''}" title="${agEsc(a[2])}" onclick="agPick(this)">${a[1]}</button>`).join('')}</div>
    <label>Espace entre les photos</label>
    <div class="ag-pills" id="${p}_esp">${GAL_ESPACES.map(a => `<button type="button" data-v="${a[0]}" class="${a[0] === (o.espace || 'normal') ? 'on' : ''}" title="${agEsc(a[2])}" onclick="agPick(this)">${a[1]}</button>`).join('')}</div>
    <label>Apparition des photos</label>
    <div class="ag-pills" id="${p}_anim">${GAL_ANIMS.map(a => `<button type="button" data-v="${a[0]}" class="${a[0] === (o.animation || 'aucune') ? 'on' : ''}" title="${agEsc(a[2])}" onclick="agPick(this)">${a[1]}</button>`).join('')}</div>
    ${ck('couv', o.couvertureVisible === true || (o.type === 'libre' && o.couvertureVisible !== false), 'Grande photo de couverture avec le titre en haut')}
    <label>Téléchargement</label>
    <div class="ag-pills" id="${p}_dl">
      <button type="button" data-v="oui" class="${dl ? 'on' : ''}" onclick="agPick(this)">Autorisé</button>
      <button type="button" data-v="non" class="${dl ? '' : 'on'}" onclick="agPick(this)">Regarder seulement</button>
    </div>
    ${ck('qo', q.includes('original'), 'Qualité originale (impression)')}
    ${ck('qm', q.includes('web1200'), 'Qualité moyenne (réseaux sociaux)')}
    ${ck('fil', o.filigrane === true, 'Mettre le logo Henzo Studio (filigrane) sur les photos téléchargées')}
    ${galFiligraneHtml(p, o)}
    <label>Ce que les visiteurs peuvent faire</label>
    ${ck('avis', o.avis !== false, 'Donner un avis')}
    ${ck('sel', o.selection !== false, 'Envoyer leurs photos préférées au studio')}
    ${ck('tir', o.tirages !== false, 'Commander des tirages papier')}
    ${ck('cpt', o.compteur !== false, 'Voir la date limite')}
    <label>Message d'accueil (optionnel)</label>
    <textarea id="${p}_acc" rows="2" placeholder="Ex : Bienvenue ! Voici les plus beaux moments de la soirée.">${agEsc(o.accueil || '')}</textarea>
    <label>Message de fin, en bas de la page (optionnel)</label>
    <textarea id="${p}_fin" rows="2" placeholder="Ex : Merci à tous, à très vite !">${agEsc(o.fin || '')}</textarea>
    <label>Ton numéro WhatsApp (bouton d'aide pour les clients)</label>
    <input id="${p}_contact" value="${agEsc(o.contact || galContact())}" placeholder="+225 07 ..." inputmode="tel">`;
}
// ---------- Filigrane : logos officiels (blanc / noir), placement, taille, opacite ----------
const GAL_FIL_LOGO = { blanc: 'logos/logo-filigrane-blanc.png', noir: 'logos/logo-filigrane-noir.png' };
const GAL_FIL_PLACE = [['bas-droite', 'Bas droite'], ['bas-gauche', 'Bas gauche'], ['haut-droite', 'Haut droite'], ['haut-gauche', 'Haut gauche'], ['centre', 'Centre']];
function galFilReglages(o){
  o = o || {};
  const n = (v, d, a, b) => { v = Number(v); return isFinite(v) && v >= a && v <= b ? v : d; };
  return {
    couleur: o.filigraneCouleur === 'noir' ? 'noir' : 'blanc',
    place: GAL_FIL_PLACE.some(x => x[0] === o.filigranePlace) ? o.filigranePlace : 'bas-droite',
    taille: n(o.filigraneTaille, 25, 10, 60),   // % de la largeur de la photo
    opacite: n(o.filigraneOpacite, 60, 10, 100)  // %
  };
}
function galFiligraneHtml(p, o){
  const f = galFilReglages(o);
  return `<div class="gal-fil" id="${p}_filbox" ${o && o.filigrane === true ? '' : 'hidden'}>
    <label>Couleur du logo</label>
    <div class="ag-pills" id="${p}_fcol">
      <button type="button" data-v="blanc" class="${f.couleur === 'blanc' ? 'on' : ''}" onclick="agPick(this);galFilApercu('${p}')">Blanc</button>
      <button type="button" data-v="noir" class="${f.couleur === 'noir' ? 'on' : ''}" onclick="agPick(this);galFilApercu('${p}')">Noir</button>
    </div>
    <label>Emplacement</label>
    <div class="ag-pills" id="${p}_fpos">${GAL_FIL_PLACE.map(x => `<button type="button" data-v="${x[0]}" class="${x[0] === f.place ? 'on' : ''}" onclick="agPick(this);galFilApercu('${p}')">${x[1]}</button>`).join('')}</div>
    <label>Taille : <span id="${p}_ftaiv">${f.taille}</span> % de la largeur</label>
    <input type="range" id="${p}_ftai" min="10" max="60" step="5" value="${f.taille}" oninput="galFilApercu('${p}')">
    <label>Visibilité : <span id="${p}_fopav">${f.opacite}</span> %</label>
    <input type="range" id="${p}_fopa" min="10" max="100" step="5" value="${f.opacite}" oninput="galFilApercu('${p}')">
    <div class="gal-fil-prev" id="${p}_fprev" data-c="${f.couleur}"><img alt="Aperçu du filigrane" src="${GAL_FIL_LOGO[f.couleur]}"></div>
    <div class="ag-hint">Aperçu sur une photo type. Le logo est posé seulement sur les photos téléchargées.</div>
  </div>`;
}
function galFilLire(p){
  const v = id => document.getElementById(p + '_' + id);
  return galFilReglages({
    filigraneCouleur: document.querySelector(`#${p}_fcol button.on`)?.dataset.v,
    filigranePlace: document.querySelector(`#${p}_fpos button.on`)?.dataset.v,
    filigraneTaille: v('ftai')?.value, filigraneOpacite: v('fopa')?.value
  });
}
function galFilApercu(p){
  const f = galFilLire(p), box = document.getElementById(p + '_fprev'); if(!box) return;
  const img = box.querySelector('img');
  box.dataset.c = f.couleur; img.src = GAL_FIL_LOGO[f.couleur];
  img.style.width = f.taille + '%'; img.style.opacity = f.opacite / 100;
  const m = '4%';
  Object.assign(img.style, { top: 'auto', bottom: 'auto', left: 'auto', right: 'auto', transform: 'none' });
  if(f.place === 'centre'){ img.style.top = '50%'; img.style.left = '50%'; img.style.transform = 'translate(-50%,-50%)'; }
  else {
    img.style[f.place.startsWith('haut') ? 'top' : 'bottom'] = m;
    img.style[f.place.endsWith('gauche') ? 'left' : 'right'] = m;
  }
  const t = document.getElementById(p + '_ftaiv'), q = document.getElementById(p + '_fopav');
  if(t) t.textContent = f.taille; if(q) q.textContent = f.opacite;
}
function galFilInit(p){
  if(typeof galApercuInit === 'function') galApercuInit(p);
  const c = document.getElementById(p + '_fil'); if(!c) return;
  c.addEventListener('change', () => { const b = document.getElementById(p + '_filbox'); if(b) b.hidden = !c.checked; });
  galFilApercu(p);
}
function galOptsLire(p){
  const v = id => document.getElementById(p + '_' + id);
  const on = id => !!(v(id) && v(id).checked);
  const qualites = [on('qo') ? 'original' : null, on('qm') ? 'web1200' : null].filter(Boolean);
  const contact = (v('contact')?.value || '').trim();
  try { if(contact) localStorage.setItem('gal_contact', contact); } catch(e){}
  return {
    theme: document.querySelector(`#${p}_theme button.on`)?.dataset.v || 'sombre',
    affichage: document.querySelector(`#${p}_aff button.on`)?.dataset.v || 'mosaique',
    police: document.querySelector(`#${p}_pol button.on`)?.dataset.v || 'moderne',
    espace: document.querySelector(`#${p}_esp button.on`)?.dataset.v || 'normal',
    animation: document.querySelector(`#${p}_anim button.on`)?.dataset.v || 'aucune',
    couvertureVisible: on('couv'),
    telechargement: document.querySelector(`#${p}_dl button.on`)?.dataset.v !== 'non',
    qualites: qualites.length ? qualites : ['original', 'web1200'],
    filigrane: on('fil'), ...(() => { const f = galFilLire(p); return { filigraneCouleur: f.couleur, filigranePlace: f.place, filigraneTaille: f.taille, filigraneOpacite: f.opacite }; })(),
    avis: on('avis'), selection: on('sel'), tirages: on('tir'), compteur: on('cpt'),
    accueil: (v('acc')?.value || '').trim(), fin: (v('fin')?.value || '').trim(),
    contact: typeof crmPhone === 'function' && contact ? crmPhone(contact) : contact.replace(/[^0-9+]/g, '')
  };
}

async function galCreate(){
  const btn = document.getElementById('galCreateBtn');
  const libre = document.querySelector('#galType button.on')?.dataset.v === 'libre';
  const titre = (document.getElementById('galTitre')?.value || '').trim();
  const nom = libre ? titre : document.getElementById('galNom').value.trim();
  if(!nom){ agAlert(libre ? 'Donne un titre à la galerie.' : 'Mets le nom du client.'); return; }
  const cat = libre ? (document.getElementById('galEvt').value.trim()) : document.getElementById('galCat').value.trim();
  const mdp = document.getElementById('galMdp').value.trim();
  const options = galOptsLire('gc');
  options.type = libre ? 'libre' : 'client';
  if(libre){
    Object.assign(options, { titre, sousTitre: document.getElementById('galSous').value.trim(), evenement: document.getElementById('galEvt').value.trim(),
      dateEvenement: document.getElementById('galDate').value || '', lieu: document.getElementById('galLieu').value.trim() });
  }
  const body = {
    nomClient: nom,
    telephone: document.getElementById('galTel').value.trim(),
    email: document.getElementById('galMail').value.trim(),
    message: document.getElementById('galMsg').value.trim(),
    categories: cat ? ['Tout', ...cat.split(',').map(x => x.trim()).filter(Boolean)] : ['Tout'],
    dureeJours: Number(document.querySelector('#galDur button.on')?.dataset.v ?? 30),
    protege: !!mdp, motDePasse: mdp,
    codeChoisi: document.getElementById('galCode').value.trim(),
    options
  };
  btn.disabled = true; btn.textContent = 'Création...';
  try {
    const g = await galApi('/api/admin/galeries', { method: 'POST', json: body });
    if(!g.options) g.options = options;
    if(mdp && !g.mdpClair) g.mdpClair = mdp;
    galList.unshift(Object.assign({ nbPhotos: 0 }, g));
    agCloseSheet('galCreate');
    agToast('Galerie créée · code ' + g.code);
    galOpen(g.code);
  } catch(e){ agAlert(e.message); btn.disabled = false; btn.textContent = 'Créer la galerie'; }
}

// ---------- Detail d'une galerie ----------
async function galOpen(code){
  galCurrent = code;
  const g = galList.find(x => x.code === code);
  if(!g){ galCurrent = null; return galLoad(); }
  const d = galDaysLeft(g);
  const el = galBody();
  el.innerHTML = `
    <button class="ag-back" onclick="galCurrent=null;galRenderList()">${agIcon('chev', 16)} Toutes les galeries</button>
    <div id="galStockage"></div>
    <div class="ag-total">
      <div class="lbl">${(g.options || {}).type === 'libre' ? 'Galerie libre' : 'Galerie de'}</div>
      <div class="amt" style="font-size:28px">${agEsc(galTitre(g))}</div>
      <div class="split"><div>Code<b>${agEsc(g.code)}</b></div><div>Photos<b id="galNb">${g.nbPhotos || 0}</b></div><div>Vidéos<b id="galNbV">${g.nbVideos || 0}</b></div><div>Disponible<b>${d === null ? 'Sans limite' : d > 0 ? d + ' j' : 'Expirée'}</b></div></div>
    </div>
    <div class="ag-actions">
      <button class="ag-act main" onclick="document.getElementById('galFiles').click()"><span>${agIcon('plus')}</span>Photos</button>
      <button class="ag-act main" onclick="document.getElementById('galVids').click()"><span>${agIcon('play')}</span>Vidéos</button>
      <button class="ag-act" onclick="galWhatsApp('${agEsc(code)}')"><span>${agIcon('chat')}</span>WhatsApp</button>
      <button class="ag-act" onclick="window.open(galPreviewLink('${agEsc(code)}'),'_blank')"><span>${agIcon('eye')}</span>Voir</button>
    </div>
    <div class="ag-btns" style="margin:-2px 0 10px">
      <button class="btn-ghost" onclick="galCopy('${agEsc(code)}')">${agIcon('copy', 15)} Copier le message</button>
      <button class="btn-ghost" onclick="galEnvoyerCode('${agEsc(code)}')">${agIcon('chat', 15)} Envoyer juste le code</button>
      <button class="btn-ghost" onclick="galApparence('${agEsc(code)}')">${agIcon('sparkles', 15)} Apparence</button>
      <button class="btn-ghost" onclick="typeof gvMenu === 'function' ? gvMenu('${agEsc(code)}') : agToast('Module des visages en chargement...')">${agIcon('user', 15)} Visages</button>
      <button class="btn-ghost" onclick="typeof gvRegen === 'function' ? gvRegen('${agEsc(code)}') : agToast('Module en chargement...')">${agIcon('refresh', 15)} Miniatures nettes</button>
      <button class="btn-ghost" onclick="typeof gtMenu === 'function' ? gtMenu('${agEsc(code)}') : agToast('Module de tri en chargement...')">${agIcon('star', 15)} Trier</button>
    </div>
    <div class="ag-list ag-share">
      <div class="ag-share-row"><div><span>Code d'accès</span><b>${agEsc(g.code)}</b></div>
        <div class="gal-ibtns"><button class="ag-ibtn" title="Copier le code" onclick="galCopyText('${agEsc(g.code)}','Code copié')">${agIcon('copy', 17)}</button>
        <button class="ag-ibtn" title="Nouveau code (si le client n'arrive pas à entrer)" onclick="galNouveauCode('${agEsc(g.code)}')">${agIcon('refresh', 17)}</button></div></div>
      <div class="ag-share-row"><div style="min-width:0"><span>Mot de passe</span><b>${g.protege ? (g.mdpClair ? agEsc(g.mdpClair) : 'Protégée (mot de passe caché)') : 'Aucun'}</b></div>
        <div class="gal-ibtns">${g.mdpClair ? `<button class="ag-ibtn" title="Copier le mot de passe" onclick="galCopyText('${agEsc(g.mdpClair)}','Mot de passe copié')">${agIcon('copy', 17)}</button>` : ''}
        <button class="ag-ibtn" title="${g.protege ? 'Nouveau mot de passe' : 'Ajouter un mot de passe'}" onclick="galNouveauMdp('${agEsc(g.code)}')">${agIcon('refresh', 17)}</button></div></div>
      <div class="ag-share-row"><div style="min-width:0"><span>Lien de la galerie</span><b class="ag-link">${agEsc(galClientLink(g.code))}</b></div>
        <button class="ag-ibtn" title="Copier le lien" onclick="galCopyText(galClientLink('${agEsc(g.code)}'),'Lien copié')">${agIcon('link', 17)}</button></div>
      <div class="ag-share-row"><div style="min-width:0"><span>Infos client</span><b>${agEsc([g.telephone, g.email].filter(Boolean).join(' · ') || 'Aucune')}${g.protege ? ' · protégée par mot de passe' : ''}</b></div>
        <button class="ag-ibtn" title="Modifier la galerie" onclick="galOpenEdit('${agEsc(g.code)}')">${agIcon('edit', 17)}</button></div>
    </div>
    <input type="file" id="galFiles" accept="image/*" multiple style="display:none" onchange="galUpload('${agEsc(code)}', this.files)">
    <input type="file" id="galVids" accept="video/*,.mkv,.mts,.m2ts,.avi" multiple style="display:none" onchange="typeof gvdAjouter === 'function' ? gvdAjouter('${agEsc(code)}', this.files) : agToast('Un instant, chargement...')">
    <div class="ot-dropzone" onclick="document.getElementById('galFiles').click()">${agIcon('download', 20)}<div><b>Glisse tes photos et vidéos ici</b><span>ou touche pour choisir des photos</span></div></div>
    <div id="galUp"></div>
    <div class="seg-bar ag-gal-tabs" style="display:flex">
      <button class="on" data-t="photos" onclick="galTab(this)">Photos</button>
      <button data-t="videos" onclick="galTab(this)">Vidéos</button>
      <button data-t="choix" onclick="galTab(this)">Choix du client</button>
      <button data-t="tirages" onclick="galTab(this)">Tirages</button>
      <button data-t="stats" onclick="galTab(this)">Statistiques</button>
    </div>
    <div id="galTabBody"><div class="ag-empty">Chargement...</div></div>
    <button class="btn-ghost" style="width:100%;padding:12px;margin-top:16px" onclick="galCorbeille('${agEsc(code)}')">Mettre à la corbeille (récupérable)</button>
    <button class="btn-danger" style="width:100%;padding:12px;margin-top:8px" onclick="galDelete('${agEsc(code)}')">Supprimer définitivement</button>`;
  const tab0 = window.__galTab || 'photos';
  if(tab0 !== 'photos'){ const bt = el.querySelector(`.ag-gal-tabs button[data-t="${tab0}"]`); if(bt) agPick(bt); }
  galShowTab(tab0); typeof galStockageMaj === 'function' && galStockageMaj();
}
function galTab(btn){ agPick(btn); galShowTab(btn.dataset.t); }

// ---------- Ordre des photos ----------
let galOrder = [], galDossier = '', galOrderDirty = false, galReorder = false, galDragIdx = null;
function galRenderPhotos(){
  const g = galList.find(x => x.code === galCurrent);
  const box = document.getElementById('galTabBody');
  if(!g || !box) return;
  if(!galOrder.length){ box.innerHTML = '<div class="ag-list"><div class="ag-empty">Pas encore de photos. Ajoute-les avec le bouton Photos.</div></div>'; return; }
  const bar = galReorder
    ? `<div class="ag-gal-bar"><span>Glisse les photos, ou utilise les flèches. La 1re photo est la couverture.</span>
        <div><button class="btn-ghost" onclick="galReorder=false;galShowTab('photos')">Annuler</button>
        <button class="btn-primary" ${galOrderDirty ? '' : 'disabled'} onclick="galSaveOrder()">Enregistrer l'ordre</button></div></div>`
    : `<div class="ag-gal-bar"><span>${galOrder.length} photo${galOrder.length > 1 ? 's' : ''}</span>
        <div><button class="btn-ghost" onclick="galReorder=true;galRenderPhotos()">${agIcon('transfer', 15)} Changer l'ordre</button></div></div>`;
  box.innerHTML = bar + `<div class="ag-gal-grid ${galReorder ? 'reorder' : ''}">${galOrder.map((p, i) => `
    <div class="ag-gal-ph" ${galReorder ? `draggable="true" ondragstart="galDragIdx=${i}" ondragover="event.preventDefault()" ondrop="galDropOn(${i})"` : ''}>
      <img loading="lazy" src="${galPhotoUrl(galDossier, p, 'thumb')}" alt="">
      ${galReorder
        ? `<span class="ag-gal-n">${i + 1}</span><div class="ag-gal-mv">
            <button title="Avant" onclick="galMove(${i},-1)" ${i === 0 ? 'disabled' : ''}>${agIcon('chev', 15)}</button>
            <button title="Mettre en premier" onclick="galMove(${i},-999)" ${i === 0 ? 'disabled' : ''}>1</button>
            <button title="Après" onclick="galMove(${i},1)" ${i === galOrder.length - 1 ? 'disabled' : ''}>${agIcon('chev', 15)}</button></div>`
        : `${(((g.options || {}).couverture) ? (g.options.couverture === p) : i === 0) ? '<span class="ag-gal-cover">Couverture</span>' : `<button class="ag-gal-star" onclick="galSetCover('${agEsc(g.code)}','${agEsc(p)}')">Couverture</button>`}<button class="ag-gal-del" title="Supprimer" onclick="galDelPhoto('${agEsc(g.code)}','${agEsc(p)}')">${agIcon('trash', 15)}</button>`}
    </div>`).join('')}</div>`;
}
function galMove(i, d){
  const p = galOrder.splice(i, 1)[0];
  const j = d === -999 ? 0 : Math.max(0, Math.min(galOrder.length, i + d));
  galOrder.splice(j, 0, p); galOrderDirty = true; galRenderPhotos();
}
function galDropOn(i){
  if(galDragIdx === null || galDragIdx === i) return;
  const p = galOrder.splice(galDragIdx, 1)[0];
  galOrder.splice(i, 0, p); galDragIdx = null; galOrderDirty = true; galRenderPhotos();
}
async function galSaveOrder(){
  try {
    await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/photos/ordre`, { method: 'PUT', json: { ordre: galOrder } });
    galReorder = false; galOrderDirty = false; agToast('Ordre enregistré'); galRenderPhotos();
  } catch(e){ alert(e.message); }
}

// ---------- Modifier une galerie apres creation ----------
function galOpenEdit(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  const cats = (g.categories || []).filter(c => c && c !== 'Tout').join(', ');
  const d = galDaysLeft(g);
  agSheet('galEdit', `
    <h3>Modifier la galerie</h3>
    <label>Nom affiché au client</label><input id="geNom" value="${agEsc(g.nomClient || '')}">
    <label>Téléphone (WhatsApp)</label><input id="geTel" value="${agEsc(g.telephone || '')}" placeholder="+225 ...">
    <label>Email</label><input id="geMail" value="${agEsc(g.email || '')}" placeholder="client@email.com">
    <label>Type de séance</label><input id="geCat" value="${agEsc(cats)}" placeholder="Ex : Shooting Studio">
    <label>Petit mot pour le client</label><input id="geMsg" value="${agEsc(g.message || '')}">
    <label>Disponibilité ${d !== null ? `(actuellement ${d > 0 ? d + ' jours restants' : 'expirée'})` : ''}</label>
    <div class="ag-pills" id="geDur"><button type="button" data-v="" class="on" onclick="agPick(this)">Ne pas changer</button>${[15, 30, 60, 90, 365].map(n => `<button type="button" data-v="${n}" onclick="agPick(this)">${n === 365 ? '1 an' : n + ' jours'} à partir d'aujourd'hui</button>`).join('')}<button type="button" data-v="0" onclick="agPick(this)">Sans limite</button></div>
    <label>Mot de passe pour le client</label>
    <div class="ag-pills" id="geProt">
      <button type="button" data-v="keep" class="on" onclick="agPick(this);galEditProt()">${g.protege ? 'Garder le mot de passe' : 'Pas de mot de passe'}</button>
      <button type="button" data-v="new" onclick="agPick(this);galEditProt()">${g.protege ? 'Changer le mot de passe' : 'Ajouter un mot de passe'}</button>
      ${g.protege ? '<button type="button" data-v="off" onclick="agPick(this);galEditProt()">Retirer le mot de passe</button>' : ''}
    </div>
    <input id="geMdp" placeholder="Nouveau mot de passe" style="display:none" autocapitalize="off" autocorrect="off" spellcheck="false">
    <button class="btn-primary" id="geBtn" style="width:100%" onclick="galSaveEdit('${agEsc(code)}')">Enregistrer</button>
  `);
}
function galEditProt(){
  const v = document.querySelector('#geProt button.on')?.dataset.v;
  document.getElementById('geMdp').style.display = v === 'new' ? 'block' : 'none';
}
async function galSaveEdit(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  const nom = document.getElementById('geNom').value.trim();
  if(!nom){ alert('Mets le nom du client.'); return; }
  const cat = document.getElementById('geCat').value.trim();
  const body = {
    nomClient: nom,
    telephone: document.getElementById('geTel').value.trim(),
    email: document.getElementById('geMail').value.trim(),
    message: document.getElementById('geMsg').value.trim(),
    categories: cat ? ['Tout', ...cat.split(',').map(x => x.trim()).filter(Boolean)] : ['Tout']
  };
  const dur = document.querySelector('#geDur button.on')?.dataset.v; if(dur) body.dureeJours = Number(dur);
  const prot = document.querySelector('#geProt button.on')?.dataset.v;
  if(prot === 'off') body.protege = false;
  if(prot === 'new'){
    const m = document.getElementById('geMdp').value.trim();
    if(!m){ alert('Tape le nouveau mot de passe.'); return; }
    body.protege = true; body.motDePasse = m;
  }
  const btn = document.getElementById('geBtn'); btn.disabled = true; btn.textContent = 'Enregistrement...';
  try {
    const r = await galApi('/api/admin/galeries/' + encodeURIComponent(code), { method: 'PUT', json: body });
    Object.assign(g, r && r.code ? r : body, { nbPhotos: g.nbPhotos, nbVideos: g.nbVideos });
    agCloseSheet('galEdit'); agToast('Galerie modifiée'); galOpen(code);
  } catch(e){ alert(e.message); btn.disabled = false; btn.textContent = 'Enregistrer'; }
}
async function galCopyText(t, ok){
  try { await navigator.clipboard.writeText(t); agToast(ok || 'Copié'); }
  catch(e){ prompt('Copie ceci :', t); }
}
async function galShowTab(t){
  const g = galList.find(x => x.code === galCurrent);
  const box = document.getElementById('galTabBody');
  if(!g || !box) return;
  box.innerHTML = '<div class="ag-list"><div class="ag-empty">Chargement...</div></div>';
  try {
    if(t === 'photos'){
      const r = await galApi('/api/admin/galeries/' + encodeURIComponent(g.code) + '/photos');
      const photos = r.photos || [];
      g.nbPhotos = photos.length; const nb = document.getElementById('galNb'); if(nb) nb.textContent = photos.length;
      galOrder = photos.slice(); galDossier = r.dossier; galOrderDirty = false;
      galRenderPhotos();
    } else if(t === 'videos'){
      if(typeof gvdOnglet !== 'function') throw new Error('Un instant, chargement... Touche de nouveau « Vidéos ».');
      await gvdOnglet();
    } else if(t === 'choix'){
      const list = await galApi('/api/admin/selections/' + encodeURIComponent(g.dossier));
      box.innerHTML = list.length ? list.map(s => `<div class="ag-list" style="padding:12px 14px">
        <div style="display:flex;justify-content:space-between;color:var(--text);font-weight:600"><span>${(s.photos || []).length} photo${(s.photos || []).length > 1 ? 's' : ''} choisie${(s.photos || []).length > 1 ? 's' : ''}</span><span class="ag-hint" style="margin:0">${new Date(s.date_creation).toLocaleDateString('fr-FR')}</span></div>
        ${s.message ? `<div class="ag-hint">${agEsc(s.message)}</div>` : ''}${s.statut ? `<div class="ag-hint">Statut : ${agEsc(s.statut)}</div>` : ''}
        <div class="ag-gal-grid" style="margin-top:10px">${(s.photos || []).map(f => `<div class="ag-gal-ph"><img loading="lazy" src="${galPhotoUrl(g.dossier, f, 'thumb')}" alt=""></div>`).join('')}</div></div>`).join('')
        : '<div class="ag-list"><div class="ag-empty">Le client n\'a pas encore envoyé de choix.</div></div>';
    } else if(t === 'tirages'){
      const list = await galApi('/api/admin/tirages/' + encodeURIComponent(g.dossier));
      box.innerHTML = list.length ? '<div class="ag-list">' + list.map(x => `<div class="ag-tx">
        <div class="ic" style="padding:0;overflow:hidden"><img src="${galPhotoUrl(g.dossier, x.fichier, 'thumb')}" style="width:100%;height:100%;object-fit:cover" alt=""></div>
        <div class="d"><b>${agEsc([x.taille, x.finition].filter(Boolean).join(' · ') || 'Tirage')} · x${x.quantite || 1}</b><span>${agEsc(x.statut || 'en attente')} · ${new Date(x.date_creation).toLocaleDateString('fr-FR')}${x.notes ? ' · ' + agEsc(x.notes) : ''}</span></div>
        <div class="m">${x.prix_estime ? agF(x.prix_estime) : ''}</div></div>`).join('') + '</div>'
        : '<div class="ag-list"><div class="ag-empty">Aucune commande de tirage.</div></div>';
    } else {
      await galStats(g, box);
    }
  } catch(e){
    box.innerHTML = `<div class="ag-list"><div class="ag-empty">${agEsc(e.message)}</div></div>`;
  }
}

// Envoi des photos par petits paquets (plus fiable avec une connexion mobile)
async function galUpload(code, files){
  // Envoi fiable (galerie-envoi.js) : file d'attente gardée sur le téléphone, reprise après coupure, barre toujours visible
  files = [...(files || [])];
  // Vidéos glissées avec les photos : elles ont leur propre envoi (galerie-videos.js)
  if(typeof gvdEstVideo === 'function'){
    const vids = files.filter(gvdEstVideo);
    if(vids.length){ files = files.filter(f => !gvdEstVideo(f)); await gvdAjouter(code, vids); }
  }
  if(!files.length) return;
  if(typeof guAjouter !== 'function'){ agToast('Un instant, chargement...'); return; }
  const inp = document.getElementById('galFiles'); if(inp) inp.value = '';   // on peut rechoisir les mêmes photos après « Annuler »
  await guAjouter(code, files);
}
async function galDelPhoto(code, f){
  if(!await agConfirm('Supprimer cette photo de la galerie ?')) return;
  try { await galApi(`/api/admin/galeries/${encodeURIComponent(code)}/photos/${encodeURIComponent(f)}`, { method: 'DELETE' }); galShowTab('photos'); }
  catch(e){ alert(e.message); }
}
async function galDelete(code){
  const g = galList.find(x => x.code === code);
  if(!await agConfirm(`Supprimer définitivement la galerie de ${g ? g.nomClient : code} et toutes ses photos${g && g.nbVideos ? ' et vidéos' : ''} ?`)) return;
  try {
    await galApi('/api/admin/galeries/' + encodeURIComponent(code), { method: 'DELETE' });
    galList = galList.filter(x => x.code !== code); galCurrent = null; galRenderList(); agToast('Galerie supprimée');
  } catch(e){ alert(e.message); }
}
// ---------- Corbeille des galeries ----------
// Rien n'est jamais supprimé tout seul : les galeries expirées depuis plus de 30 jours sont rangées dans la corbeille par le serveur.
async function galCorbeille(code, silencieux){
  const g = galList.find(x => x.code === code); if(!g) return false;
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/mettre-corbeille', { method: 'POST' }); g.dateCorbeille = new Date().toISOString(); if(!silencieux){ galCurrent = null; galRenderList(); agToast('Galerie mise à la corbeille'); } return true; }
  catch(e){ if(!silencieux) alert(e.message); return false; }
}
async function galRestaurer(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/restaurer-galerie', { method: 'POST' }); g.dateCorbeille = null; galRenderList(); agToast(galDaysLeft(g) !== null && galDaysLeft(g) <= 0 ? 'Galerie restaurée (elle reste expirée : prolonge sa durée pour que le client la revoie)' : 'Galerie restaurée'); }
  catch(e){ alert(e.message); }
}
async function galSupprDef(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  if(!await agConfirm(`Supprimer DÉFINITIVEMENT la galerie « ${galTitre(g)} » et ses ${galContenu(g)} ? Impossible à annuler.`)) return;
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(code), { method: 'DELETE' }); galList = galList.filter(x => x.code !== code); galRenderList(); agToast('Galerie supprimée pour de bon'); }
  catch(e){ alert(e.message); }
}
async function galToutCorbeille(){
  const l = galList.filter(g => !g.dateCorbeille && (galDaysLeft(g) ?? 1) <= 0); if(!l.length) return;
  if(!await agConfirm(`Mettre ${l.length} galerie${l.length > 1 ? 's' : ''} expirée${l.length > 1 ? 's' : ''} à la corbeille ? Tu pourras les restaurer.`)) return;
  let n = 0; for(const g of l){ if(await galCorbeille(g.code, true)) n++; }
  galRenderList(); agToast(n + ' galerie' + (n > 1 ? 's' : '') + ' à la corbeille');
}
async function galViderCorbeille(){
  const l = galList.filter(g => g.dateCorbeille); if(!l.length) return;
  const ph = l.reduce((a, g) => a + (g.nbPhotos || 0), 0);
  if(!await agConfirm(`Supprimer DÉFINITIVEMENT les ${l.length} galerie${l.length > 1 ? 's' : ''} de la corbeille (${ph} photos${l.some(g => g.nbVideos) ? ' et les vidéos' : ''}) ? Impossible à annuler.`)) return;
  let n = 0; for(const g of l){ try { await galApi('/api/admin/galeries/' + encodeURIComponent(g.code), { method: 'DELETE' }); galList = galList.filter(x => x.code !== g.code); n++; } catch(e){} }
  galRenderList(); agToast(n + ' galerie' + (n > 1 ? 's' : '') + ' supprimée' + (n > 1 ? 's' : '') + ' pour de bon');
}

// ---------- Message au client ----------
// « photos », « vidéos » ou « photos et vidéos » : ce que le client trouvera vraiment dans sa galerie
function galQuoi(g){ return !g.nbVideos ? 'photos' : g.nbPhotos ? 'photos et vidéos' : g.nbVideos > 1 ? 'vidéos' : 'vidéo'; }
function galContenu(g){ return `${g.nbPhotos || 0} photos${g.nbVideos ? ` et ${g.nbVideos} vidéo${g.nbVideos > 1 ? 's' : ''}` : ''}`; }
function galMessage(code){
  const g = galList.find(x => x.code === code); if(!g) return '';
  const cats = (g.categories || []).filter(c => c && c !== 'Tout');
  const d = galDaysLeft(g);
  const exp = g.dateExpiration ? new Date(g.dateExpiration).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const o = g.options || {};
  if(o.type === 'libre'){
    return `Bonjour !\n\nLes ${g.nbVideos ? galQuoi(Object.assign({}, g, { nbVideos: 2 })) : 'photos'} de "${galTitre(g)}" sont en ligne 📸\n\nTouchez ce lien pour les voir : ${galPreviewLink(code)}` +
      `\n(Si on vous demande un code : ${code}${g.protege ? (g.mdpClair ? `, mot de passe : ${g.mdpClair}` : '') : ''})` +
      `${o.telechargement !== false ? '\n\nVous pouvez aussi les télécharger. Le bouton "? Aide" en bas de la page explique tout.' : ''}` +
      `${d > 0 ? `\nDisponible jusqu'au ${exp}.` : ''}${g.message ? '\n\n' + g.message : ''}\n\nHenzo Studio`;
  }
  return `Bonjour ${(window.hzPrenomDeNom ? hzPrenomDeNom((g.nomClient || '').trim()) : (g.nomClient || '').trim()) || 'vous'},\n\n${galQuoi(g) === 'vidéo' ? 'Votre vidéo est prête' : 'Vos ' + galQuoi(g) + ' sont prêtes'} !${cats.length ? '\nSéance : ' + cats.join(', ') : ''}\n\n` +
    `Pour ${galQuoi(g) === 'vidéo' ? 'la voir et la' : 'les voir et les'} télécharger :\n1. Touchez ce lien : ${galClientLink(code)}\n2. Votre code d'accès se remplit tout seul (sinon tapez : ${code})` +
    `${g.protege ? (g.mdpClair ? `\n3. Mot de passe : ${g.mdpClair}` : '\n3. Entrez le mot de passe que je vous ai communiqué') : ''}` +
    `\n${g.protege ? '4' : '3'}. Touchez "Télécharger${g.nbVideos ? '' : ' les photos'}"${g.nbVideos ? ' (de préférence en Wi-Fi pour ' + (g.nbVideos > 1 ? 'les vidéos' : 'la vidéo') + ')' : ''}` +
    `\n\nLe bouton "? Aide" en bas de la page explique tout, étape par étape.` +
    `${d > 0 ? `\nDisponible encore ${d} jour${d > 1 ? 's' : ''} (jusqu'au ${exp}).` : ''}` +
    `${g.message ? '\n\n' + g.message : ''}\n\nN'hésitez pas à laisser votre avis${g.nbPhotos || !g.nbVideos ? ' et à choisir vos photos préférées avec le cœur' : ''}, directement dans la galerie !\n\nÀ bientôt,\nHenzo Studio`;
}
function galWhatsApp(code){
  const g = galList.find(x => x.code === code);
  // crmPhone ajoute l'indicatif 225 aux numeros a 10 chiffres
  const n = typeof crmPhone === 'function' ? crmPhone(g && g.telephone) : String((g && g.telephone) || '').replace(/[^0-9]/g, '');
  window.open(`https://wa.me/${n}?text=${encodeURIComponent(galMessage(code))}`, '_blank');
}
async function galCopy(code){
  try { await navigator.clipboard.writeText(galMessage(code)); agToast('Message copié'); }
  catch(e){ prompt('Copie ce message :', galMessage(code)); }
}

// ---------- Envoyer juste le code (court) ----------
function galMessageCode(code){
  const g = galList.find(x => x.code === code); if(!g) return '';
  return `Bonjour,\n\nVoici votre accès à la galerie${g.nbVideos ? '' : ' photo'} :\n\nLien direct : ${galPreviewLink(code)}\nCode : ${code}` +
    `${g.protege && g.mdpClair ? `\nMot de passe : ${g.mdpClair}` : ''}\n\nHenzo Studio`;
}
function galEnvoyerCode(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  const n = typeof crmPhone === 'function' ? crmPhone(g.telephone) : String(g.telephone || '').replace(/[^0-9]/g, '');
  window.open(`https://wa.me/${n || ''}?text=${encodeURIComponent(galMessageCode(code))}`, '_blank');
}

// ---------- Nouveau code d'accès ----------
function galNouveauCode(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  agSheet('galNC', `
    <h3>Nouveau code d'accès</h3>
    <div class="ag-hint" style="margin-top:0">Si le client n'arrive pas à entrer, donne-lui un nouveau code. Les photos, ses choix et ses avis restent en place. <b>L'ancien code (${agEsc(code)}) ne marchera plus.</b></div>
    <label>Nouveau code</label>
    <input id="galNCv" placeholder="Laisse vide : code automatique (prénom + 4 chiffres)" autocapitalize="characters">
    <div class="ag-hint">Tu peux aussi choisir un code facile, ex : AWA2026 ou MARIAGE-KONE.</div>
    <button class="btn-primary" id="galNCb" style="width:100%" onclick="galNouveauCodeOk('${agEsc(code)}')">Créer le nouveau code</button>`);
}
async function galNouveauCodeOk(code){
  const b = document.getElementById('galNCb'); b.disabled = true; b.textContent = 'Un instant...';
  try {
    const r = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/nouveau-code', { method: 'POST', json: { code: document.getElementById('galNCv').value.trim() } });
    const g = galList.find(x => x.code === code);
    if(g && r && r.code){ Object.assign(g, r, { nbPhotos: g.nbPhotos, nbVideos: g.nbVideos }); }
    agCloseSheet('galNC');
    galCurrent = r.code; galOpen(r.code);
    const envoyer = await agConfirm(`Nouveau code : ${r.code}\n\nL'envoyer au client sur WhatsApp maintenant ?`, { ok: 'Envoyer', no: 'Plus tard' });
    if(envoyer) galEnvoyerCode(r.code);
  } catch(e){ agAlert(e.message); b.disabled = false; b.textContent = 'Créer le nouveau code'; }
}

// ---------- Nouveau mot de passe ----------
function galNouveauMdp(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  agSheet('galNM', `
    <h3>${g.protege ? 'Nouveau mot de passe' : 'Ajouter un mot de passe'}</h3>
    <div class="ag-hint" style="margin-top:0">Un mot de passe simple à lire est proposé. Tu peux le changer.</div>
    <label>Mot de passe</label>
    <div class="gal-row"><input id="galNMv" value="${agEsc(galGenMdp())}" autocapitalize="off" autocorrect="off" spellcheck="false">
      <button type="button" class="btn-ghost" onclick="document.getElementById('galNMv').value=galGenMdp()">Autre</button></div>
    <button class="btn-primary" id="galNMb" style="width:100%" onclick="galNouveauMdpOk('${agEsc(code)}')">Enregistrer</button>
    ${g.protege ? `<button class="btn-ghost" style="width:100%;margin-top:8px" onclick="galRetirerMdp('${agEsc(code)}')">Retirer le mot de passe</button>` : ''}`);
}
async function galNouveauMdpOk(code){
  const v = document.getElementById('galNMv').value.trim();
  if(!v){ agAlert('Tape un mot de passe.'); return; }
  const b = document.getElementById('galNMb'); b.disabled = true;
  try {
    const r = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/nouveau-mdp', { method: 'POST', json: { motDePasse: v } });
    const g = galList.find(x => x.code === code);
    if(g){ g.protege = true; g.mdpClair = r.motDePasse || v; }
    agCloseSheet('galNM'); galOpen(code);
    if(await agConfirm(`Mot de passe : ${r.motDePasse || v}\n\nEnvoyer le code et le mot de passe au client sur WhatsApp ?`, { ok: 'Envoyer', no: 'Plus tard' })) galEnvoyerCode(code);
  } catch(e){ agAlert(e.message); b.disabled = false; }
}
async function galRetirerMdp(code){
  try {
    await galApi('/api/admin/galeries/' + encodeURIComponent(code), { method: 'PUT', json: { protege: false } });
    const g = galList.find(x => x.code === code); if(g){ g.protege = false; g.mdpClair = null; }
    agCloseSheet('galNM'); galOpen(code); agToast('Mot de passe retiré');
  } catch(e){ agAlert(e.message); }
}

// ---------- Apparence d'une galerie existante ----------
async function galApparence(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  const o = g.options || {};
  const libre = o.type === 'libre';
  agSheet('galApp', `
    <h3>Apparence de la galerie</h3>
    ${libre ? `<label>Titre</label><input id="gaTitre" value="${agEsc(o.titre || g.nomClient || '')}">
      <label>Petite phrase sous le titre</label><input id="gaSous" value="${agEsc(o.sousTitre || '')}">
      <div class="gal-2col"><div><label>Événement</label><input id="gaEvt" value="${agEsc(o.evenement || '')}"></div><div><label>Date</label><input id="gaDate" type="date" value="${agEsc(o.dateEvenement || '')}"></div></div>
      <label>Lieu</label><input id="gaLieu" value="${agEsc(o.lieu || '')}">` : ''}
    <label>Photo de couverture (touche n'importe quelle photo)</label>
    <div class="gal-couv-choix" id="gaCouv"><div class="ag-hint">Chargement des photos...</div></div>
    ${galOptsHtml('ga', o)}
    <button class="btn-primary" id="gaBtn" style="width:100%" onclick="galApparenceOk('${agEsc(code)}')">Enregistrer</button>
    <button class="btn-ghost" style="width:100%;margin-top:8px" onclick="window.open(galPreviewLink('${agEsc(code)}'),'_blank')">Voir le résultat</button>`);
  galFilInit('ga');
  try {
    const r = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/photos');
    const ph = r.photos || [];
    const box = document.getElementById('gaCouv'); if(!box) return;
    box.dataset.v = o.couverture || '';
    box.innerHTML = ph.length ? ph.map((f, i) => `<button type="button" data-v="${agEsc(f)}" class="${(o.couverture ? o.couverture === f : i === 0) ? 'on' : ''}" onclick="galCouvChoisir(this,'ga')"><img loading="lazy" src="${galPhotoUrl(g.dossier, f, 'thumb')}" alt=""></button>`).join('')
      : '<div class="ag-hint">Ajoute des photos d\'abord. Sinon, la 1re photo sera la couverture.</div>';
    if(typeof galApercuDonnees === 'function') galApercuDonnees('ga', g.dossier, ph, o.couverture || '');
  } catch(e){ const box = document.getElementById('gaCouv'); if(box) box.innerHTML = `<div class="ag-hint">${agEsc(e.message)}</div>`; }
}
async function galApparenceOk(code){
  const g = galList.find(x => x.code === code); if(!g) return;
  const options = galOptsLire('ga');
  const couv = document.getElementById('gaCouv')?.dataset.v; if(couv) options.couverture = couv;
  const body = { options };
  if((g.options || {}).type === 'libre'){
    const titre = document.getElementById('gaTitre').value.trim();
    if(!titre){ agAlert('Donne un titre à la galerie.'); return; }
    Object.assign(options, { titre, sousTitre: document.getElementById('gaSous').value.trim(), evenement: document.getElementById('gaEvt').value.trim(),
      dateEvenement: document.getElementById('gaDate').value || '', lieu: document.getElementById('gaLieu').value.trim() });
    body.nomClient = titre;
  }
  const b = document.getElementById('gaBtn'); b.disabled = true; b.textContent = 'Enregistrement...';
  try {
    const r = await galApi('/api/admin/galeries/' + encodeURIComponent(code), { method: 'PUT', json: body });
    g.options = (r && r.options) || Object.assign({}, g.options, options);
    if(body.nomClient) g.nomClient = body.nomClient;
    agCloseSheet('galApp'); agToast('Apparence enregistrée'); galOpen(code);
  } catch(e){ agAlert(e.message); b.disabled = false; b.textContent = 'Enregistrer'; }
}

// ---------- Depuis une seance : bouton "Galerie" ----------
function galFromShoot(shootId){
  const s = (shoots || []).find(x => x.id === shootId); if(!s) return;
  const c = (clients || []).find(x => x.id === s.client_id);
  const exist = c && galList.find(g => (g.nomClient || '').toLowerCase() === (c.name || '').toLowerCase());
  agGoTab('galerie');
  setTimeout(() => {
    if(exist) galOpen(exist.code);
    else galOpenCreate({ clientId: c ? c.id : null, nom: c ? c.name : '', tel: c ? c.phone : '', mail: c ? c.email : '', cat: s.type || '' });
  }, galLoaded ? 50 : 1500);
}
(function galShootButtons(){
  const add = () => document.querySelectorAll('.item-card .actions').forEach(a => {
    if(a.querySelector('.ag-gal-btn')) return;
    const m = (a.innerHTML.match(/openShootModal\((\d+)\)/) || [])[1];
    if(!m) return;
    const b = document.createElement('button');
    b.className = 'btn-ghost ag-ibtn ag-gal-btn'; b.title = 'Galerie photos';
    b.innerHTML = agIcon('image', 17);
    b.onclick = () => galFromShoot(Number(m));
    a.insertBefore(b, a.querySelector('.ag-ibtn') || null);
  });
  new MutationObserver(() => add()).observe(document.body, { childList: true, subtree: true });
  add();
})();

// Charger la liste en arriere-plan (pour le bouton Galerie des seances)
setTimeout(async () => { try { galPwd = await getGaleriePwd(); if(galPwd && !galLoaded){ galList = await galApi('/api/admin/galeries'); galLoaded = true; } } catch(e){} }, 3000);

// ---------- Avis clients (laisses sur la page merci) ----------
function galStars(n, size){
  size = size || 15; let h = '';
  for(let i = 1; i <= 5; i++) h += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="vertical-align:-2px"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="${i <= n ? 'var(--accent-2)' : 'none'}" stroke="${i <= n ? 'var(--accent-2)' : 'currentColor'}" stroke-width="1.5" stroke-linejoin="round" opacity="${i <= n ? 1 : .35}"/></svg>`;
  return h;
}
// Etat d'un avis pour le site : en attente / sur le site / refuse
function galAvisEtat(a){ return a.approuve === true ? 'site' : a.approuve === false ? 'refuse' : 'attente'; }
function galAvisPrive(a){ return a.publiable === false; }
// A traiter : en attente ET le client a accepte la publication
function galAvisAttente(){ return galAvis.filter(a => galAvisEtat(a) === 'attente' && !galAvisPrive(a)).length; }
// "Awa Kone" -> "Awa K." ; "KONAN Cedric" -> "Cedric K." (meme regle que le serveur)
function galPrenomInitiale(nom){
  const T = /^(m\.?|mr\.?|mme\.?|mlle\.?|madame|monsieur|mademoiselle|dr\.?|docteur)$/i;
  const mots = String(nom || '').replace(/[<>"]/g, '').split(/[\s,&+/]+/).map(m => m.trim()).filter(m => m && !T.test(m));
  if(!mots.length) return 'Client';
  const caps = m => m.length > 1 && m === m.toUpperCase() && /[A-ZÀ-Ý]/.test(m);
  let p = mots[0], o = mots[1];
  if(caps(mots[0]) && mots.slice(1).some(m => !caps(m))){ p = mots.slice(1).find(m => !caps(m)); o = mots[0]; }
  p = p.split('-').map(x => x ? x.charAt(0).toUpperCase() + x.slice(1).toLowerCase() : x).join('-');
  return o ? `${p} ${o.charAt(0).toUpperCase()}.` : p;
}
const GAL_OK_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const GAL_NO_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
let galAvisFiltre = null;
let galWidgetOpt = { theme: 'clair', nombre: 6, min: 1 };
try { if(new URLSearchParams(location.search).get('avis')) window.__galAvisDeep = true; } catch(e){}

(function galAvisCss(){
  if(document.getElementById('galAvisCss')) return;
  const st = document.createElement('style');
  st.id = 'galAvisCss';
  st.textContent = `
.gal-av-etat{display:inline-block;font-style:normal;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;margin-left:6px;vertical-align:1px;border:1px solid var(--border)}
.gal-av-etat.attente{background:color-mix(in srgb,var(--gold) 15%,transparent);color:var(--yellow);border-color:color-mix(in srgb,var(--gold) 35%,transparent)}
.gal-av-etat.site{background:color-mix(in srgb,var(--green) 14%,transparent);color:var(--green);border-color:color-mix(in srgb,var(--green) 35%,transparent)}
.gal-av-etat.refuse{background:var(--card2);color:var(--muted)}
.gal-av-etat.prive{background:var(--card2);color:var(--muted)}
.gal-av-act{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.gal-av-act button{display:inline-flex;align-items:center;gap:6px;width:auto;margin:0;padding:8px 13px;border-radius:12px;font:600 13px Inter,sans-serif;cursor:pointer;border:1px solid var(--border);background:var(--card2);color:var(--text)}
.gal-av-act button.ok{background:var(--pri-bg);color:var(--pri-fg);border-color:transparent}
.gal-av-act button.no{color:var(--red)}
.gal-av-nom{font-size:12.5px;color:var(--text-2);margin-top:8px}
.gal-av-nom b{color:var(--text)}
.gal-av-warn{font-size:12.5px;color:var(--muted);margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--card2);border:1px dashed var(--border)}
.gal-pills{display:flex;gap:6px;overflow-x:auto;margin:4px 0 12px;scrollbar-width:none}
.gal-pills::-webkit-scrollbar{display:none}
.gal-pills button{flex:none;width:auto;margin:0;padding:8px 12px;border-radius:12px;background:var(--card2);border:1px solid var(--border);color:var(--text-2);font:500 13px Inter,sans-serif;cursor:pointer;white-space:nowrap}
.gal-pills button.on{background:var(--card3);border-color:var(--accent);color:var(--text)}
.gal-pills button i{font-style:normal;font-size:11px;font-weight:700;margin-left:5px;padding:1px 6px;border-radius:9px;background:var(--card3);color:var(--muted)}
.gal-pills button i.chaud{background:#ff6b6b;color:#fff}
.gal-site{margin-top:18px;padding:16px;border-radius:16px;background:var(--card);border:1px solid var(--border)}
.gal-site h3{font-size:15px;margin:0 0 4px}
.gal-site p{font-size:13px;color:var(--muted);margin:0 0 12px;line-height:1.45}
.gal-code{font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;background:var(--bg-2);border:1px solid var(--border);border-radius:12px;padding:12px;white-space:pre-wrap;word-break:break-all;color:var(--text-2);user-select:all}
.gal-site .row2{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}
.gal-site select{width:auto;margin:0;padding:8px 10px;font-size:13px}
.gal-prev{margin-top:12px;padding:18px 16px;border-radius:14px;border:1px solid var(--border)}
.gal-prev.clair{background:#f6f5f2}
.gal-prev.sombre{background:#0e0f11}
.gal-prev-l{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:14px 2px 6px}
.gal-av-mini{border:1px solid var(--border);border-radius:14px;padding:12px;margin:10px 0;background:var(--card2)}
.gal-badge{display:inline-block;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:8px;background:var(--card3);color:var(--accent);vertical-align:2px;margin-left:4px}
.gal-2col{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.gal-row{display:flex;gap:8px;align-items:center}
.gal-row input{flex:1;margin:0}
.gal-row button{width:auto;margin:0;flex:none;padding:11px 14px}
.gal-ibtns{display:flex;gap:6px;flex:none}
.gal-fil[hidden]{display:none}
.gal-fil input[type=range]{width:100%;accent-color:var(--accent)}
.gal-fil-prev{position:relative;width:100%;aspect-ratio:3/2;border-radius:10px;overflow:hidden;border:1px solid var(--border);margin:8px 0 4px;background:linear-gradient(135deg,#6b7a6f,#2b3a31 55%,#8d7f6a)}
.gal-fil-prev[data-c=noir]{background:linear-gradient(135deg,#e9e4d8,#c9d3c4 55%,#f3efe6)}
.gal-fil-prev img{position:absolute;height:auto;pointer-events:none}
.gal-themes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:4px 0 8px}
.gal-themes button{display:flex;flex-direction:column;align-items:center;gap:6px;margin:0;padding:10px 6px;border-radius:14px;background:var(--card2);border:1px solid var(--border);color:var(--text-2);font:500 12px Inter,sans-serif;cursor:pointer}
.gal-themes button span{width:100%;height:34px;border-radius:9px;display:grid;place-items:center;font:600 15px Inter,sans-serif;border:1px solid rgba(128,128,128,.25)}
.gal-themes button.on{border-color:var(--accent);color:var(--text);background:var(--card3)}
.gal-couv-choix{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:thin}
.gal-couv-choix button{flex:none;width:72px;height:72px;padding:0;margin:0;border-radius:12px;overflow:hidden;border:2px solid transparent;background:var(--card2);cursor:pointer}
.gal-couv-choix button.on{border-color:var(--accent)}
.gal-couv-choix img{width:100%;height:100%;object-fit:cover;display:block}
.gal-plus{margin:14px 0 6px;border:1px solid var(--border);border-radius:14px;padding:10px 12px;background:var(--card)}
.gal-plus summary{cursor:pointer;font-weight:600;color:var(--text)}

`;
  document.head.appendChild(st);
})();

async function galOpenAvis(){
  galCurrent = '__avis__';
  galBody().innerHTML = `<button class="ag-back" onclick="galCurrent=null;galRenderList()">${agIcon('chev', 16)} Toutes les galeries</button><div class="ag-empty">Chargement des avis...</div>`;
  try { galAvis = await galApi('/api/admin/avis'); } catch(e){ galBody().innerHTML += `<div class="ag-empty">${agEsc(e.message)}</div>`; return; }
  if(!Array.isArray(galAvis)) galAvis = [];
  if(!galAvisFiltre) galAvisFiltre = galAvisAttente() ? 'attente' : 'tous';
  galRenderAvis();
  const nonLus = galAvis.filter(a => !a.lu);
  galAvisNonLus = 0;
  // Format attendu par le serveur : JSON avec Content-Type (sinon "lu" n'est pas lu)
  nonLus.forEach(a => galApi('/api/admin/avis/' + a.id, { method: 'PUT', json: { lu: true } }).then(() => { a.lu = true; }).catch(e => console.warn('avis lu', e)));
}
function galAvisFiltrer(f){ galAvisFiltre = f; galRenderAvis(); }
function galRenderAvis(){
  const n = galAvis.length;
  const moy = n ? galAvis.reduce((s, a) => s + (a.note || 0), 0) / n : 0;
  const nb = { attente: galAvisAttente(), site: galAvis.filter(a => galAvisEtat(a) === 'site').length, refuse: galAvis.filter(a => galAvisEtat(a) === 'refuse').length, tous: n };
  const f = galAvisFiltre || 'tous';
  const list = galAvis.filter(a => f === 'tous' ? true : f === 'attente' ? (galAvisEtat(a) === 'attente' && !galAvisPrive(a)) : galAvisEtat(a) === f);
  const vide = { attente: 'Aucun avis en attente. Tout est traité.', site: "Aucun avis sur ton site pour l'instant. Accepte un avis pour l'y mettre.", refuse: 'Aucun avis refusé.', tous: 'Aucun avis pour le moment.' }[f];
  const pill = (k, l) => `<button class="${f === k ? 'on' : ''}" onclick="galAvisFiltrer('${k}')">${l}<i class="${k === 'attente' && nb[k] ? 'chaud' : ''}">${nb[k]}</i></button>`;
  galBody().innerHTML = `
    <button class="ag-back" onclick="galCurrent=null;galRenderList()">${agIcon('chev', 16)} Toutes les galeries</button>
    <div class="ag-total">
      <div class="lbl">Avis clients</div>
      <div class="amt">${n ? moy.toFixed(1).replace('.', ',') : '-'} <small>/ 5</small></div>
      <div style="margin:-6px 0 12px;color:#fff">${galStars(Math.round(moy), 18)}</div>
      <div class="split"><div>Avis reçus<b>${n}</b></div><div>Sur ton site<b>${nb.site}</b></div><div>En attente<b>${nb.attente}</b></div></div>
    </div>
    ${nb.attente ? `<div class="ag-hint warn" style="margin:12px 2px 0">${nb.attente} avis en attente : accepte-les pour les mettre sur ton site, ou refuse-les.</div>` : ''}
    <p class="ag-hint" style="margin:10px 2px">Les clients donnent leur avis sur la page de remerciement. Rien ne va sur ton site sans ton accord.</p>
    <div class="gal-pills">${pill('attente', 'En attente')}${pill('site', 'Sur le site')}${pill('refuse', 'Refusés')}${pill('tous', 'Tous')}</div>
    <div class="ag-list" id="galAvisList">${list.length ? list.map(galAvisCarte).join('') : `<div class="ag-empty">${vide}</div>`}</div>
    ${galSiteEncart()}`;
  galWidgetPreview();
}
function galAvisCarte(a){
  const e = galAvisEtat(a), prive = galAvisPrive(a);
  const etat = prive && e !== 'site' ? '<i class="gal-av-etat prive">Privé</i>' : `<i class="gal-av-etat ${e}">${{ attente: 'En attente', site: 'Sur le site', refuse: 'Refusé' }[e]}</i>`;
  let act = '';
  if(prive){
    act = `<div class="gal-av-warn">Le client n'a pas accepté la publication : cet avis ne peut pas aller sur ton site.</div>`
      + (e === 'site' ? `<div class="gal-av-act"><button class="no" onclick="galAvisRetirer(${a.id})">Retirer du site</button></div>` : '');
  } else if(e === 'attente'){
    act = `<div class="gal-av-act"><button class="ok" onclick="galAvisAccepter(${a.id})">${GAL_OK_SVG} Accepter</button><button class="no" onclick="galAvisRefuser(${a.id})">${GAL_NO_SVG} Refuser</button></div>`;
  } else if(e === 'site'){
    act = `<div class="gal-av-nom">Nom affiché sur le site : <b>${agEsc(a.nom_affiche || galPrenomInitiale(a.nom_client))}</b></div>
      <div class="gal-av-act"><button onclick="galAvisAccepter(${a.id})">${agIcon('edit', 14)} Modifier le nom</button><button class="no" onclick="galAvisRetirer(${a.id})">Retirer du site</button></div>`;
  } else {
    act = `<div class="gal-av-act"><button class="ok" onclick="galAvisAccepter(${a.id})">${GAL_OK_SVG} Accepter quand même</button></div>`;
  }
  return `<div class="ag-avis" data-avis="${a.id}">
    <div class="ag-avis-h"><div><b>${agEsc(a.nom_client || 'Client')}</b>${etat}${a.lu ? '' : ' <i class="ag-new">Nouveau</i>'}<div class="ag-avis-d">${galStars(a.note)} · ${new Date(a.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}${a.code ? ' · ' + agEsc(a.code) : ''}${a.source ? ' · connu par ' + agEsc(typeof crmSrcLabel === 'function' ? crmSrcLabel(a.source) : a.source) : ''}</div></div>
      ${!prive && a.texte ? `<button class="ag-ibtn" title="Copier pour publier" onclick="galCopyAvis(${a.id})">${agIcon('copy', 16)}</button>` : ''}</div>
    ${a.texte ? `<p class="ag-avis-t">${agEsc(a.texte)}</p>` : '<p class="ag-avis-t" style="opacity:.5">Pas de commentaire</p>'}
    ${act}
  </div>`;
}
async function galAvisMaj(id, json){
  const a = galAvis.find(x => x.id === id); if(!a) return null;
  const r = await galApi('/api/admin/avis/' + id, { method: 'PUT', json });
  if(r && r.avis) Object.assign(a, r.avis);
  else { Object.assign(a, json); if('approuve' in json) a.approuve_le = json.approuve === true ? new Date().toISOString() : null; }
  return a;
}
function galAvisAccepter(id){
  const a = galAvis.find(x => x.id === id); if(!a) return;
  if(galAvisPrive(a)){ alert("Le client n'a pas accepté la publication : cet avis ne peut pas aller sur ton site."); return; }
  const nom = a.nom_affiche || galPrenomInitiale(a.nom_client);
  agSheet('galAvisOk', `
    <h3>${a.approuve === true ? 'Nom affiché sur le site' : 'Mettre cet avis sur ton site'}</h3>
    <div class="gal-av-mini"><div>${galStars(a.note)}</div>${a.texte ? `<p class="ag-avis-t" style="margin-top:6px">${agEsc(a.texte)}</p>` : ''}</div>
    <label for="galAvNom">Nom affiché</label>
    <input id="galAvNom" maxlength="60" value="${agEsc(nom)}" placeholder="Ex : Awa K.">
    <div class="ag-hint">Par défaut : le prénom et l'initiale du nom (${agEsc(galPrenomInitiale(a.nom_client))}). Tu peux le changer.</div>
    <button class="btn-primary" style="width:100%;margin-top:14px" onclick="galAvisValider(${a.id})">${a.approuve === true ? 'Enregistrer' : 'Mettre sur le site'}</button>`);
  setTimeout(() => { const i = document.getElementById('galAvNom'); if(i){ i.focus(); i.select(); } }, 80);
}
async function galAvisValider(id){
  const a = galAvis.find(x => x.id === id); if(!a) return;
  const nom = (document.getElementById('galAvNom')?.value || '').trim() || galPrenomInitiale(a.nom_client);
  const deja = a.approuve === true;
  try { await galAvisMaj(id, { approuve: true, nom_affiche: nom }); }
  catch(e){ alert(e.message); return; }
  agCloseSheet('galAvisOk');
  galRenderAvis();
  agToast(deja ? 'Nom enregistré' : 'Avis mis sur ton site');
}
async function galAvisRefuser(id){
  try { await galAvisMaj(id, { approuve: false }); } catch(e){ alert(e.message); return; }
  galRenderAvis(); agToast('Avis refusé : il ne sera pas sur ton site');
}
async function galAvisRetirer(id){
  if(typeof agConfirm === 'function' && !await agConfirm('Retirer cet avis de ton site ?')) return;
  try { await galAvisMaj(id, { approuve: false }); } catch(e){ alert(e.message); return; }
  galRenderAvis(); agToast('Avis retiré du site');
}
function galCopyAvis(id){
  const a = galAvis.find(x => x.id === id); if(!a) return;
  galCopyText(`"${a.texte || ''}"\n- ${a.nom_affiche || galPrenomInitiale(a.nom_client)} ${'★'.repeat(a.note)}`, 'Avis copié');
}

// ---------- Encart "Afficher mes avis sur mon site" ----------
function galWidgetCode(){
  const o = galWidgetOpt, at = [];
  if(o.theme === 'sombre') at.push('data-theme="sombre"');
  if(o.nombre !== 6) at.push(`data-nombre="${o.nombre}"`);
  if(o.min > 1) at.push(`data-note-min="${o.min}"`);
  return `<div id="henzo-avis"${at.length ? ' ' + at.join(' ') : ''}></div>\n<script src="${galApiBase()}/avis-widget.js" async></script>`;
}
function galSiteEncart(){
  const o = galWidgetOpt;
  const opt = (v, cur, l) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  return `<div class="gal-site" id="galSite">
    <h3>Afficher mes avis sur mon site</h3>
    <p>Colle ce code une seule fois sur ton site, à l'endroit où tu veux les avis. Ensuite, chaque avis que tu acceptes ici apparaît tout seul sur le site (en quelques minutes).</p>
    <div class="row2">
      <div class="gal-pills" style="margin:0">${['clair', 'sombre'].map(t => `<button class="${o.theme === t ? 'on' : ''}" onclick="galWidgetSet('theme','${t}')">Fond ${t}</button>`).join('')}</div>
      <select onchange="galWidgetSet('nombre',+this.value)" aria-label="Nombre d'avis">${[3, 6, 9, 12].map(n => opt(n, o.nombre, n + ' avis')).join('')}</select>
      <select onchange="galWidgetSet('min',+this.value)" aria-label="Note minimum">${opt(1, o.min, 'Toutes les notes')}${opt(4, o.min, '4 étoiles et +')}${opt(5, o.min, '5 étoiles')}</select>
    </div>
    <div class="gal-code" id="galWidgetCode">${agEsc(galWidgetCode())}</div>
    <button class="btn-primary" style="width:100%;margin-top:10px;display:flex;align-items:center;justify-content:center;gap:8px" onclick="galCopyText(galWidgetCode(),'Code copié : colle-le sur ton site')">${agIcon('copy', 15)} Copier le code</button>
    <div class="gal-prev-l">Aperçu sur ton site</div>
    <div class="gal-prev ${o.theme}"><div id="galWidgetPrev" data-henzo-apercu></div></div>
  </div>`;
}
function galWidgetSet(k, v){
  galWidgetOpt[k] = v;
  const box = document.getElementById('galSite');
  if(box){ box.outerHTML = galSiteEncart(); galWidgetPreview(); }
}
// Meme filtre que le serveur (/api/avis-publics), pour un apercu immediat
function galAvisPublics(){
  const o = galWidgetOpt, M = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const ok = galAvis.filter(a => a.approuve === true && a.publiable !== false && a.note >= 1);
  const total = ok.length, moyenne = total ? Math.round(ok.reduce((s, a) => s + a.note, 0) / total * 10) / 10 : 0;
  const avis = ok.filter(a => a.note >= o.min).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, o.nombre)
    .map(a => { const d = new Date(a.created_at); return { id: a.id, nom: a.nom_affiche || galPrenomInitiale(a.nom_client), note: a.note, texte: a.texte || '', mois: isNaN(d) ? '' : M[d.getUTCMonth()] + ' ' + d.getUTCFullYear() }; });
  return { total, moyenne, avis };
}
function galWidgetPreview(){
  const el = document.getElementById('galWidgetPrev'); if(!el) return;
  const data = galAvisPublics();
  if(!data.avis.length){ el.innerHTML = `<div class="ag-empty" style="color:${galWidgetOpt.theme === 'sombre' ? '#a1a1a6' : '#6e6e73'}">Aucun avis accepté${galWidgetOpt.min > 1 ? ' avec cette note' : ''} : rien ne s'affiche encore sur ton site.</div>`; return; }
  const go = () => { try { window.HenzoAvis.afficher(el, data, { theme: galWidgetOpt.theme }); } catch(e){ console.warn('apercu avis', e); } };
  if(window.HenzoAvis) return go();
  if(!window.__galWidgetLoading){
    window.__galWidgetLoading = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = galApiBase() + '/avis-widget.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  }
  window.__galWidgetLoading.then(() => { if(document.getElementById('galWidgetPrev') === el) go(); })
    .catch(() => { window.__galWidgetLoading = null; el.innerHTML = '<div class="ag-empty">Aperçu indisponible : la galerie ne répond pas. Réessaie dans une minute.</div>'; });
}

// ---------- Statistiques d'une galerie ----------
const GAL_EV = {
  ouverture: ['eye', 'a ouvert la galerie'], telechargement_tout: ['download', 'a téléchargé toutes les photos'],
  telechargement_photo: ['download', 'a téléchargé'], telechargement_video: ['download', 'a téléchargé une vidéo'], like: ['heart', 'a aimé'], commentaire: ['chat', 'a commenté'],
  selection: ['check', 'a envoyé sa sélection'], tirage: ['image', 'a demandé un tirage'], avis: ['star', 'a laissé un avis'],
  partage: ['link', 'a partagé une photo'], diaporama: ['image', 'a lancé le diaporama']
};
function galQual(q){ return q === 'web1200' ? 'qualité moyenne' : 'originale'; }
async function galStats(g, box){
  let A;
  try { A = await galApi('/api/admin/activite/' + encodeURIComponent(g.dossier)); }
  catch(e){ const i = await galApi('/api/admin/interactions/' + encodeURIComponent(g.dossier)); A = { evenements: [], interactions: i, selections: [], tirages: [], avis: [], vieux: true }; }
  const ev = A.evenements || [], it = A.interactions || [];
  const ouv = ev.filter(e => e.type === 'ouverture');
  const nbOuv = ouv.length || it.filter(i => i.type === 'vue').length;
  const zips = ev.filter(e => e.type === 'telechargement_tout');
  const singles = ev.filter(e => e.type === 'telechargement_photo');
  const total = g.nbPhotos || 0;
  const dlSet = new Set(singles.map(e => (e.details || {}).fichier).filter(Boolean));
  const nbDl = zips.length ? Math.max(total, ...zips.map(z => (z.details || {}).nb || 0)) : dlSet.size;
  const likes = it.filter(i => i.type === 'like'), coms = it.filter(i => i.type === 'commentaire');
  const avis = A.avis || [], sels = A.selections || [], tirs = A.tirages || [];
  const dev = {}; ev.forEach(e => { if(e.appareil && e.type === 'ouverture') dev[e.appareil] = (dev[e.appareil] || 0) + 1; });
  // Fil d'activite (regroupe les actions identiques proches)
  const items = [
    ...ev.filter(e => !['like', 'commentaire', 'selection', 'tirage', 'avis'].includes(e.type)).map(e => ({ t: e.type, d: e.date_creation, x: e.details || {}, a: e.appareil })),
    ...it.filter(i => i.type === 'like' || i.type === 'commentaire').map(i => ({ t: i.type, d: i.date_creation, x: { fichier: i.fichier, contenu: i.contenu } })),
    ...sels.map(x => ({ t: 'selection', d: x.date_creation, x: { nb: (x.photos || []).length, message: x.message } })),
    ...tirs.map(x => ({ t: 'tirage', d: x.date_creation, x: { fichier: x.fichier, nb: x.quantite || 1 } })),
    ...avis.map(x => ({ t: 'avis', d: x.created_at, x: { note: x.note, texte: x.texte, source: x.source } }))
  ].filter(x => x.d).sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const groups = [];
  items.forEach(x => {
    const last = groups[groups.length - 1];
    if(last && last.t === x.t && ['telechargement_photo', 'like', 'partage'].includes(x.t) && Math.abs(new Date(last.d0) - new Date(x.d)) < 15 * 60000){ last.n++; last.files.push(x.x.fichier); last.d0 = x.d; if(x.x.qualite) last.q.add(x.x.qualite); }
    else groups.push({ ...x, n: 1, files: [x.x.fichier], d0: x.d, q: new Set(x.x.qualite ? [x.x.qualite] : []) });
  });
  const lastAct = items[0] ? new Date(items[0].d) : null;
  // Photos preferees
  const score = {};
  const add = (f, k) => { if(!f || f === '__galerie__') return; (score[f] = score[f] || { l: 0, d: 0, c: 0 })[k]++; };
  likes.forEach(l => add(l.fichier, 'l')); coms.forEach(c => add(c.fichier, 'c')); singles.forEach(s => add((s.details || {}).fichier, 'd'));
  const top = Object.entries(score).sort((a, b) => (b[1].l * 3 + b[1].d * 2 + b[1].c * 2) - (a[1].l * 3 + a[1].d * 2 + a[1].c * 2)).slice(0, 8);
  const dt = d => new Date(d).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const line = x => {
    const [ic, lbl] = GAL_EV[x.t] || ['info', x.t];
    let txt = lbl;
    if(x.t === 'telechargement_photo') txt = `a téléchargé ${x.n} photo${x.n > 1 ? 's' : ''} (${[...x.q].map(galQual).join(', ') || 'originale'})`;
    if(x.t === 'telechargement_tout') txt = `a téléchargé toutes ses photos : ${x.x.nb || '?'} (${galQual(x.x.qualite)})`;
    if(x.t === 'telechargement_video') txt = 'a téléchargé la vidéo' + (x.x.video ? ' « ' + agEsc(x.x.video) + ' »' : '');
    if(x.t === 'like') txt = `a aimé ${x.n} photo${x.n > 1 ? 's' : ''}`;
    if(x.t === 'commentaire') txt = `a commenté : « ${agEsc(x.x.contenu || '')} »`;
    if(x.t === 'selection') txt = `a choisi ${x.x.nb} photo${x.x.nb > 1 ? 's' : ''}${x.x.message ? ' : « ' + agEsc(x.x.message) + ' »' : ''}`;
    if(x.t === 'tirage') txt = `a demandé ${x.x.nb} tirage${x.x.nb > 1 ? 's' : ''}`;
    if(x.t === 'avis') txt = `a donné un avis ${'★'.repeat(x.x.note || 0)}${x.x.texte ? ' : « ' + agEsc(x.x.texte) + ' »' : ''}${x.x.source ? ' · a connu Henzo Studio par ' + agEsc(x.x.source) : ''}`;
    if(x.t === 'partage') txt = `a partagé ${x.n > 1 ? x.n + ' photos' : 'une photo'}${x.x.canal ? ' (' + agEsc(x.x.canal) + ')' : ''}`;
    if(x.t === 'ouverture') txt = `a ouvert la galerie${x.a ? ' sur ' + agEsc(x.a === 'Ordinateur' ? 'ordinateur' : x.a) : ''}`;
    const thumbs = x.files.filter(Boolean).filter(f => f !== '__galerie__').slice(0, 6);
    return `<div class="gal-ev"><div class="ic">${agIcon(ic, 16)}</div><div class="d"><b>${txt}</b><span>${dt(x.d)}</span>
      ${thumbs.length && x.t !== 'telechargement_tout' ? `<div class="gal-ev-th">${thumbs.map(f => `<img loading="lazy" src="${galPhotoUrl(g.dossier, f, 'thumb')}" alt="">`).join('')}${x.files.length > 6 ? `<i>+${x.files.length - 6}</i>` : ''}</div>` : ''}</div></div>`;
  };
  box.innerHTML = `
    ${A.vieux ? '<div class="ag-hint">Mets à jour le fichier server.js de la galerie pour voir tous les détails (téléchargements, appareil...).</div>' : ''}
    <div class="gal-kpis">
      <div><b>${nbOuv}</b><span>ouverture${nbOuv > 1 ? 's' : ''}</span></div>
      <div><b>${nbDl}${total ? '<small>/' + total + '</small>' : ''}</b><span>photos téléchargées</span></div>
      <div><b>${likes.length}</b><span>j'aime</span></div>
      <div><b>${coms.length}</b><span>commentaire${coms.length > 1 ? 's' : ''}</span></div>
      <div><b>${sels.reduce((a, x) => a + (x.photos || []).length, 0)}</b><span>photos choisies</span></div>
      <div><b>${avis.length ? avis[0].note + '/5' : '-'}</b><span>avis</span></div>
    </div>
    <div class="ag-list gal-sum">
      <div class="crm-line"><div><span>Dernière activité</span></div><b>${lastAct ? dt(lastAct) : 'Aucune'}</b></div>
      ${zips.length ? `<div class="crm-line"><div><span>Tout téléchargé</span></div><b>${zips.length} fois, la dernière le ${dt(zips[0].date_creation)}</b></div>` : `<div class="crm-line"><div><span>Tout téléchargé</span></div><b>Pas encore</b></div>`}
      ${Object.keys(dev).length ? `<div class="crm-line"><div><span>Appareils</span></div><b>${Object.entries(dev).map(([k, v]) => agEsc(k) + ' (' + v + ')').join(', ')}</b></div>` : ''}
      ${tirs.length ? `<div class="crm-line"><div><span>Tirages demandés</span></div><b>${tirs.reduce((a, x) => a + (x.quantite || 1), 0)}</b></div>` : ''}
    </div>
    ${top.length ? `<div class="ag-sec"><h3>Photos préférées</h3></div><div class="gal-top">${top.map(([f, v]) => `<div><img loading="lazy" src="${galPhotoUrl(g.dossier, f, 'thumb')}" alt=""><span>${v.l ? agIcon('heart', 11) + v.l : ''} ${v.d ? agIcon('download', 11) + v.d : ''} ${v.c ? agIcon('chat', 11) + v.c : ''}</span></div>`).join('')}</div>` : ''}
    <div class="ag-sec"><h3>Ce que le client a fait</h3>${groups.length ? `<span class="crm-count">${groups.length}</span>` : ''}</div>
    <div class="ag-list">${groups.length ? groups.slice(0, 120).map(line).join('') : '<div class="ag-empty">Aucune activité pour le moment.</div>'}</div>
    <button class="btn-secondary" style="margin-top:12px" onclick="galTestPush()">${agIcon('info', 14)} Tester la notification sur mon téléphone</button>`;
}
async function galTestPush(){
  try { await galApi('/api/admin/test-push', { method: 'POST' }); agToast('Notification envoyée, regarde ton téléphone'); }
  catch(e){ alert(e.message); }
}

// Aperçu en direct + couverture libre (fichier galerie-apercu.js)
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-apercu.js?v=3'; document.body.appendChild(sc); })();
// Tri des photos : meilleures, rafales, lieux (fichier galerie-tri.js)
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-tri.js?v=4'; document.body.appendChild(sc); })();
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-photos.js?v=1'; document.body.appendChild(sc); })();
// Reconnaissance des visages (fichier galerie-visages.js)
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-visages.js?v=7'; document.body.appendChild(sc); })();
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-envoi.js?v=3'; document.body.appendChild(sc); })();
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-stockage.js?v=2'; document.body.appendChild(sc); })();
// Vidéos livrées au client (fichier galerie-videos.js)
(function(){ const sc = document.createElement('script'); sc.src = 'galerie-videos.js?v=1'; document.body.appendChild(sc); })();
