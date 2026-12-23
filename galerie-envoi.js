// ============================================================
// GALERIE-ENVOI.JS - Envoi fiable des photos d'une galerie
// ------------------------------------------------------------
//  - une photo à la fois, avec 3 essais en cas de coupure (et attente du retour d'internet) ;
//  - la liste d'attente est gardée sur le téléphone (IndexedDB) : si la page est actualisée,
//    fermée ou coupée, l'envoi REPREND là où il s'est arrêté (pas de retour à zéro) ;
//  - barre de progression flottante, visible partout dans l'application, même après actualisation ;
//  - touche la barre : la liste des photos, avec un aperçu plein écran de chaque photo ;
//  - Pause / Reprendre / Annuler ;
//  - avant l'envoi : choix des analyses (doublons, visages, tri) ;
//  - pendant l'envoi : détail en direct et journal.
// Remplace l'ancien envoi par paquets de 4. Chargé par galerie.js (galUpload appelle guAjouter).
// ============================================================

const GU = { items: [], running: false, pause: false, db: null, cur: 0, wake: null, init: false, urls: {} };
const GU_ESSAIS = [0, 2000, 6000];

function guDb(){
  if(GU.db) return GU.db;
  GU.db = new Promise(ok => {
    try {
      const rq = indexedDB.open('henzo-galerie-envoi', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('q', { keyPath: 'id' });
      rq.onsuccess = () => ok(rq.result);
      rq.onerror = () => ok(null);
    } catch(e){ ok(null); }
  });
  return GU.db;
}
async function guSave(it){
  const db = await guDb(); if(!db) return;
  return new Promise(ok => {
    try {
      const tx = db.transaction('q', 'readwrite');
      tx.objectStore('q').put({ id: it.id, code: it.code, name: it.name, size: it.size, type: it.type, status: it.status, blob: it.blob || null, h: it.h || '', d: it.d || '', dup: it.dup || null, garde: !!it.garde, opt: it.opt || null });
      tx.oncomplete = () => ok(true); tx.onerror = tx.onabort = () => { // quota plein : on garde sans la photo (reprise manuelle possible)
        try { const t2 = db.transaction('q', 'readwrite'); t2.objectStore('q').put({ id: it.id, code: it.code, name: it.name, size: it.size, type: it.type, status: it.status, blob: null, h: it.h || '', d: it.d || '', dup: it.dup || null, garde: !!it.garde, opt: it.opt || null }); } catch(e){}
        ok(false);
      };
    } catch(e){ ok(false); }
  });
}
async function guDel(id){
  const db = await guDb(); if(!db) return;
  try { db.transaction('q', 'readwrite').objectStore('q').delete(id); } catch(e){}
}
async function guLireTout(){
  const db = await guDb(); if(!db) return [];
  return new Promise(ok => {
    try { const rq = db.transaction('q').objectStore('q').getAll(); rq.onsuccess = () => ok(rq.result || []); rq.onerror = () => ok([]); } catch(e){ ok([]); }
  });
}

function guNom(n){ return String(n).replace(/[^\w.\-]/g, '_'); }
function guId(code, f){ return code + '|' + f.name + '|' + f.size + '|' + (f.lastModified || 0); }
function guUrl(it){
  if(!it.blob) return '';
  return GU.urls[it.id] || (GU.urls[it.id] = URL.createObjectURL(it.blob));
}

// ---------- Avant l'envoi : tu choisis ce qui se passe (rien ne démarre sans être coché) ----------
function guOptions(files){
  const total = files.reduce((a, f) => a + f.size, 0);
  const ligne = (id, titre, aide) => `<label class="gu-opt"><input type="checkbox" id="guOpt_${id}" checked><span><b>${titre}</b><small>${aide}</small></span></label>`;
  return new Promise(ok => {
    GU.optFin = oui => {
      const c = id => !!(document.getElementById('guOpt_' + id) || {}).checked;
      const r = oui ? { doublons: c('doublons'), visages: c('visages'), tri: c('tri') } : null;
      agCloseSheet('guOpt'); ok(r);
    };
    agSheet('guOpt', `<h3>Envoyer ${files.length} photo${files.length > 1 ? 's' : ''} (${guOct(total)})</h3>
      <p class="ag-hint" style="margin:-4px 0 10px">Tout est coché. Décoche ce dont tu n\'as pas besoin : ce sera plus rapide.</p>
      ${ligne('doublons', 'Chercher les doublons', 'Avant l\'envoi : compare avec les photos déjà dans la galerie.')}
      ${ligne('visages', 'Analyser les visages', 'Après l\'envoi. Pour « Retrouver une personne ». Inutile s\'il n\'y a personne sur les photos.')}
      ${ligne('tri', 'Trier les photos', 'Après l\'envoi. Netteté, rafales et lieux.')}
      <button class="btn-primary" id="guOptOui" style="width:100%;margin-top:6px" onclick="GU.optFin(true)">Envoyer</button>
      <button class="btn-ghost" id="guOptNon" style="width:100%;margin-top:8px" onclick="GU.optFin(false)">Annuler</button>`);
  });
}

// ---------- Ajouter des photos à la liste d'attente ----------
async function guAjouter(code, files){
  files = [...(files || [])].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
  if(!files.length) return;
  const opt = await guOptions(files);
  if(!opt) return;
  let nouveaux = 0, repris = 0; const neufs = [];
  for(const f of files){
    const id = guId(code, f);
    const deja = GU.items.find(x => x.id === id);
    if(deja){
      // Photo déjà dans la liste d'attente (reprise manuelle : on lui redonne son fichier)
      if(!deja.blob && deja.status !== 'ok'){ deja.blob = f; deja.status = deja.status === 'err' ? 'wait' : deja.status; await guSave(deja); repris++; }
      continue;
    }
    const it = { id, code, name: f.name, size: f.size, type: f.type || 'image/jpeg', status: opt.doublons ? 'verif' : 'wait', blob: f, essais: 0, opt };
    GU.items.push(it); nouveaux++; neufs.push(it);
    await guSave(it);
  }
  if(!nouveaux && !repris){ agToast('Ces photos sont déjà en cours d\'envoi'); return; }
  GU.pause = false;
  guBarre();
  if(neufs.length && opt.doublons) await guControler(code, neufs);
  guBarre(); guLancer();
}

// ---------- Détail en direct : ce qui se passe, seconde par seconde ----------
GU.journal = []; GU.temps = { envoi: 0, serveur: 0, n: 0 };
const guOct = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.round(n / 1024) + ' Ko';
const guDuree = s => { s = Math.max(0, Math.round(s)); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
const guSec = depuis => (Date.now() - depuis) / 1000;
function guNoter(txt){
  GU.journal.unshift(new Date().toLocaleTimeString('fr-FR') + '  ' + txt); GU.journal.length = Math.min(GU.journal.length, 40);
  const j = document.getElementById('guJournal'); if(j) j.innerHTML = GU.journal.map(agEsc).join('<br>');
}
function guDetail(s){
  const L = [], ph = GU.phase;
  if(GU.controle){ L.push('Avant l\'envoi : recherche des doublons, depuis ' + guDuree(guSec(GU.debutControle || Date.now()))); return L; }
  if(!ph || !s.attente || GU.pause) return L;
  L.push(ph.nom + ' (' + guOct(ph.taille) + ')');
  if(navigator.onLine === false) L.push('Pas d\'internet : reprise automatique au retour du réseau');
  else if(ph.etape === 'envoi'){
    const sec = guSec(ph.debut), v = sec > 0.5 ? ph.envoye / sec : 0, silence = guSec(ph.dernier);
    L.push('1. Envoi depuis ton appareil : ' + Math.round(ph.part * 100) + ' % · ' + guOct(ph.envoye) + ' · ' + guDuree(sec) + (v ? ' · ' + guOct(v) + '/s' : ''));
    if(silence >= 5) L.push('Rien ne part depuis ' + guDuree(silence) + ' : la connexion est bloquée ou très faible');
  } else if(ph.etape === 'serveur'){
    L.push('1. Envoi terminé en ' + guDuree(ph.dureeEnvoi));
    L.push('2. Le serveur fabrique les miniatures et enregistre : ' + guDuree(guSec(ph.debutServeur)) + (guSec(ph.debutServeur) > 40 ? ' (il se réveille peut-être)' : ''));
  } else L.push(ph.texte);
  const T = GU.temps;
  if(T.n){
    const parPhoto = (T.envoi + T.serveur) / T.n;
    L.push('Reste environ ' + guDuree(parPhoto * s.attente) + ' · ' + guDuree(parPhoto) + ' par photo (envoi ' + guDuree(T.envoi / T.n) + ', serveur ' + guDuree(T.serveur / T.n) + ')');
    L.push(T.envoi > T.serveur ? 'Le plus long : ta connexion' : 'Le plus long : le serveur, pas ta connexion');
  }
  return L;
}

// ---------- Envoi d'une photo (XMLHttpRequest : on voit les octets partir) ----------
function guEnvoyer(it, progres){
  return new Promise((ok, ko) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', galApiBase() + '/api/admin/galeries/' + encodeURIComponent(it.code) + '/photos');
    xhr.setRequestHeader('x-admin-password', galPwd);
    xhr.timeout = 10 * 60 * 1000;
    xhr.upload.onprogress = e => { if(e.lengthComputable) progres(e.loaded / e.total, e.loaded); };
    xhr.upload.onload = () => progres(1, it.size, true);
    xhr.onload = () => {
      let d = {}; try { d = JSON.parse(xhr.responseText); } catch(e){}
      if(xhr.status === 401) return ko(Object.assign(new Error('Mot de passe galerie incorrect'), { fatal: true }));
      if(xhr.status >= 200 && xhr.status < 300){ (d.nb || 0) > 0 ? ok(d) : ko(new Error('Photo refusée par le serveur')); }
      else ko(new Error(d.error || ('Erreur ' + xhr.status)));
    };
    xhr.onerror = () => ko(new Error('Connexion coupée'));
    xhr.ontimeout = () => ko(new Error('Trop long'));
    const fd = new FormData(); fd.append('photos', it.blob, it.name);
    xhr.send(fd);
  });
}
function guAttenteReseau(){
  return new Promise(ok => {
    if(navigator.onLine !== false) return ok();
    const f = () => { window.removeEventListener('online', f); ok(); };
    window.addEventListener('online', f);
  });
}
// Une photo a-t-elle déjà été reçue par le serveur (envoi coupé juste avant la réponse) ?
async function guDejaSurServeur(it){
  try {
    const l = (await galApi('/api/admin/galeries/' + encodeURIComponent(it.code) + '/photos')).photos || [];
    const fin = '-' + guNom(it.name);
    return l.some(n => n.endsWith(fin) && /^\d{10,}-[0-9a-f]{6}-/.test(n));
  } catch(e){ return false; }
}

async function guLancer(){
  if(GU.running) return;
  if(!galPwd){ guBarre(); return; }               // reprise automatique dès que le mot de passe est connu
  GU.running = true;
  GU.temps = { envoi: 0, serveur: 0, n: 0 };
  const tic = setInterval(() => guBarre(true), 1000);   // l'écran bouge chaque seconde, même quand on attend le serveur
  try { if(navigator.wakeLock) GU.wake = await navigator.wakeLock.request('screen'); } catch(e){}
  const codes = new Set();
  try {
    for(;;){
      if(GU.pause) break;
      const it = GU.items.find(x => x.status === 'wait' || x.status === 'send');
      if(!it) break;
      if(!it.blob){ it.status = 'manque'; guBarre(); continue; }
      codes.add(it.code);
      // Envoi qui avait commencé avant une coupure : on vérifie qu'il n'est pas déjà arrivé (pas de doublon)
      if(it.status === 'send' && await guDejaSurServeur(it)){ it.status = 'ok'; await guDel(it.id); guBarre(); continue; }
      it.status = 'send'; await guSave({ ...it });
      let fini = false;
      for(let t = 0; t < GU_ESSAIS.length && !fini; t++){
        if(GU.pause) break;
        if(t) { it.msg = 'Nouvel essai...'; GU.phase = { nom: it.name, taille: it.size, etape: 'attente', texte: 'Échec (' + (it.erreur || 'coupure') + '). Nouvel essai ' + (t + 1) + ' sur ' + GU_ESSAIS.length + '...' }; guBarre(); await new Promise(r => setTimeout(r, GU_ESSAIS[t])); }
        await guAttenteReseau();
        try {
          const ph = GU.phase = { nom: it.name, taille: it.size, etape: 'envoi', part: 0, envoye: 0, debut: Date.now(), dernier: Date.now() };
          it.p = 0; it.msg = ''; guNoter(it.name + ' : départ (' + guOct(it.size) + ')');
          const rep = await guEnvoyer(it, (p, octets, parti) => {
            // La barre ne dit « fini » que lorsque le serveur a répondu : l'envoi compte pour 70 %
            it.p = p * 0.7; ph.part = p; if(octets > ph.envoye){ ph.envoye = Math.min(octets, it.size); ph.dernier = Date.now(); }
            if(parti && ph.etape === 'envoi'){ ph.etape = 'serveur'; ph.debutServeur = Date.now(); ph.dureeEnvoi = guSec(ph.debut); it.p = 0.75; guNoter(it.name + ' : envoyée en ' + guDuree(ph.dureeEnvoi) + ', le serveur la traite'); }
            guBarre(true);
          });
          fini = true;
          const env = ph.dureeEnvoi !== undefined ? ph.dureeEnvoi : guSec(ph.debut), srv = ph.debutServeur ? guSec(ph.debutServeur) : 0, t2 = rep && rep.temps;
          GU.temps.envoi += env; GU.temps.serveur += srv; GU.temps.n++;
          guNoter(it.name + ' : enregistrée (envoi ' + guDuree(env) + ', serveur ' + guDuree(srv) + (t2 ? ' dont miniatures ' + guDuree(t2.miniatures / 1000) + ' et stockage ' + guDuree(t2.stockage / 1000) : '') + ')');
          guIndexAjouter(it, rep && rep.fichiers && rep.fichiers[0]);
        } catch(e){
          if(e.fatal){ GU.pause = true; it.status = 'wait'; alert(e.message); break; }
          it.msg = e.message; it.erreur = e.message; guNoter(it.name + ' : échec (' + e.message + ')');
        }
      }
      if(GU.pause && !fini){ it.status = 'send'; break; }
      if(fini){ it.status = 'ok'; it.p = 1; it.msg = ''; await guDel(it.id); }
      else { it.status = 'err'; await guSave({ ...it, status: 'err' }); }
      guBarre();
    }
  } finally {
    GU.running = false; GU.phase = null; clearInterval(tic); try { if(GU.wake) GU.wake.release(); } catch(e){}
  }
  guFin(codes);
}

function guFin(codes){
  const restant = GU.items.filter(x => x.status === 'wait' || x.status === 'send' || x.status === 'verif').length;
  if(restant || GU.pause) { guBarre(); return; }
  guIndexEnvoyer();
  const ok = GU.items.filter(x => x.status === 'ok');
  const dups = GU.items.filter(x => x.status === 'doublon');
  const err = GU.items.filter(x => x.status === 'err' || x.status === 'manque');
  if(ok.length){
    agToast(`${ok.length} photo${ok.length > 1 ? 's' : ''} ajoutée${ok.length > 1 ? 's' : ''}${err.length ? ' - ' + err.length + ' non envoyée' + (err.length > 1 ? 's' : '') : ''}`);
    const code = ok[0].code;
    if(typeof galStockageMaj === 'function') galStockageMaj(true);
    if(typeof galShowTab === 'function' && typeof galCurrent !== 'undefined' && galCurrent === code && document.getElementById('galTabBody')){ try { galShowTab('photos'); } catch(e){} }
    // Après l'envoi : seulement les analyses cochées avant l'envoi
    for(const c of [...new Set(ok.map(x => x.code))]){
      const de = ok.filter(x => x.code === c);
      if(de.some(x => !x.opt || x.opt.visages) && typeof gvLancer === 'function') setTimeout(() => { guNoter('Analyse des visages lancée'); gvLancer(c); }, 2600);
      if(de.some(x => x.opt && x.opt.tri) && typeof gtLancer === 'function') setTimeout(() => { guNoter('Tri des photos lancé'); gtLancer(c); }, 2700);
    }
  }
  // On garde seulement les photos en échec dans la liste ; le reste disparaît
  const gardes = err.concat(dups);
  Object.keys(GU.urls).forEach(k => { if(!gardes.find(x => x.id === k)){ try { URL.revokeObjectURL(GU.urls[k]); } catch(e){} delete GU.urls[k]; } });
  GU.items = gardes;
  guBarre();
  if(dups.length) setTimeout(() => guDoublons(), 600);   // la comparaison est faite : on te montre ce qui existe déjà
}

// ---------- Barre flottante ----------
function guStats(){
  const total = GU.items.filter(x => x.status !== 'doublon').length;
  const ok = GU.items.filter(x => x.status === 'ok').length;
  const cur = GU.items.find(x => x.status === 'send');
  const pct = total ? Math.round((ok + (cur && cur.p ? cur.p : 0)) / total * 100) : 0;
  return { total, ok, pct, cur, dup: GU.items.filter(x => x.status === 'doublon').length, attente: GU.items.filter(x => x.status === 'wait' || x.status === 'send' || x.status === 'verif').length, err: GU.items.filter(x => x.status === 'err' || x.status === 'manque').length };
}
function guBarre(leger){
  let el = document.getElementById('guBarre');
  const s = guStats();
  if(!s.total && !s.dup){ if(el) el.remove(); return; }
  if(!el){
    el = document.createElement('div'); el.id = 'guBarre'; el.className = 'gu-barre';
    el.onclick = e => { if(!e.target.closest('button')) guListe(); };
    document.body.appendChild(el);
  }
  const fini = !s.attente;
  const titre = fini ? (s.err ? `${s.err} photo${s.err > 1 ? 's' : ''} non envoyée${s.err > 1 ? 's' : ''}` : (s.dup ? `${s.dup} doublon${s.dup > 1 ? 's' : ''} à vérifier` : 'Envoi terminé'))
    : GU.controle ? GU.controle
    : !galPwd ? 'Envoi en attente (connexion à la galerie...)'
    : GU.pause ? 'Envoi en pause' : `Envoi des photos ${s.ok + 1} / ${s.total}`;
  el.innerHTML = `<div class="gu-ligne"><b>${titre}</b><span>${s.pct}%</span></div>
    <div class="gu-fond"><i style="width:${s.pct}%"></i></div>
    <div class="gu-detail">${guDetail(s).map(x => '<div>' + agEsc(x) + '</div>').join('')}</div>
    <div class="gu-bas"><span>${s.cur && s.cur.msg ? s.cur.msg : (fini ? '' : 'Touche pour voir les photos')}</span>
      ${s.dup ? '<button onclick="guDoublons()">Vérifier</button>' : ''}
      ${fini ? (s.err ? '<button onclick="guRelancerErreurs()">Réessayer</button>' : '')
        : `<button onclick="guPause()">${GU.pause ? 'Reprendre' : 'Pause'}</button>`}
      <button onclick="guAnnuler()">${fini ? 'Fermer' : 'Annuler'}</button></div>`;
  if(!leger) { const l = document.getElementById('guListe'); if(l) guListe(true); }
}
function guPause(){ GU.pause = !GU.pause; if(!GU.pause) guLancer(); guBarre(); }
async function guAnnuler(){
  const s = guStats();
  if(s.attente && !await agConfirm('Arrêter l\'envoi ? Les photos déjà envoyées restent dans la galerie, les autres seront oubliées.')) return;
  GU.pause = true;
  for(const it of GU.items) await guDel(it.id);
  Object.values(GU.urls).forEach(u => { try { URL.revokeObjectURL(u); } catch(e){} }); GU.urls = {};
  GU.items = []; GU.pause = false; guBarre();
  const l = document.getElementById('guListe'); if(l) agCloseSheet('guListe');
}
function guRelancerErreurs(){
  GU.items.forEach(x => { if(x.status === 'err'){ x.status = 'wait'; x.msg = ''; } });
  GU.pause = false; guBarre(); guLancer();
}

// ---------- Liste des photos en cours d'envoi + aperçu ----------
function guListe(maj){
  const s = guStats();
  const etat = { wait: 'En attente', verif: 'Comparaison...', send: 'Envoi...', ok: 'Envoyée', err: 'Échec', manque: 'Fichier à rechoisir', doublon: 'Doublon ?' };
  agSheet('guListe', `<h3>Envoi des photos (${s.ok} / ${s.total})</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">Touche une photo pour la voir en grand et la vérifier. L'envoi continue en arrière-plan.</p>
    ${GU.items.some(x => x.status === 'manque') ? `<button class="btn-secondary" style="width:100%;margin-bottom:10px" onclick="document.getElementById('galFiles')&&document.getElementById('galFiles').click()">Rechoisir les photos manquantes</button>` : ''}
    <details style="margin:0 0 10px" open><summary class="ag-hint" style="cursor:pointer;margin:0">Journal : ce qui s'est passé</summary><div id="guJournal" class="gu-journal">${GU.journal.map(agEsc).join('<br>')}</div></details>
    <div class="gu-grille">${GU.items.map((it, i) => `<button type="button" class="gu-ph ${it.status}" onclick="guVoir(${i})" title="${agEsc(it.name)}">
      ${it.blob ? `<img src="${guUrl(it)}" alt="" loading="lazy">` : '<span class="gu-vide"></span>'}<em>${etat[it.status] || ''}</em></button>`).join('')}</div>`);
}
function guVoir(i){
  const it = GU.items[i]; if(!it || !it.blob) return;
  GU.vue = i;
  let v = document.getElementById('guVue');
  if(v) v.remove();
  v = document.createElement('div'); v.id = 'guVue'; v.className = 'gu-vue';
  const dessiner = () => {
    const x = GU.items[GU.vue]; if(!x) return;
    v.innerHTML = `<button class="gu-x" onclick="guVueFermer()" aria-label="Fermer">×</button>
      <button class="gu-nav g" onclick="guVueAller(-1)" aria-label="Précédente">‹</button>
      <img src="${guUrl(x)}" alt="">
      <button class="gu-nav d" onclick="guVueAller(1)" aria-label="Suivante">›</button>
      <div class="gu-info">${agEsc(x.name)} · ${Math.round(x.size / 1024 / 1024 * 10) / 10} Mo · ${GU.vue + 1} / ${GU.items.length}</div>`;
  };
  v._d = dessiner; dessiner();
  v.onclick = e => { if(e.target === v) guVueFermer(); };
  document.body.appendChild(v);
}
function guVueAller(d){
  const n = GU.items.length; if(!n) return;
  let j = GU.vue;
  for(let k = 0; k < n; k++){ j = (j + d + n) % n; if(GU.items[j].blob) break; }
  GU.vue = j; const v = document.getElementById('guVue'); if(v && v._d) v._d();
}
function guVueFermer(){ const v = document.getElementById('guVue'); if(v) v.remove(); }


// ============================================================
// DOUBLONS : on compare chaque photo avec celles qui sont déjà dans la galerie (et entre elles)
//  - « Identique » : le contenu du fichier est exactement le même (certain) ;
//  - « Même nom, même aspect » : même nom d'origine et même image (très probable) ;
//  - « Très ressemblante » : image quasi identique (autre export, recadrage minime) : à vérifier par toi.
// Les photos suspectes ne sont PAS envoyées : elles attendent que tu les coches (retirer ou garder).
// ============================================================
const GU_IDX = {};            // code -> { p: {nomServeur: {n,s,h,d}}, sale: bool, prete: bool }

async function guSha(blob){
  try {
    const buf = await blob.arrayBuffer();
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    return Array.from(h).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch(e){ return ''; }
}
// Empreinte visuelle 64 bits (9x8 niveaux de gris, on compare chaque point à son voisin)
async function guDHash(blob){
  try {
    const bmp = await createImageBitmap(blob, { resizeWidth: 9, resizeHeight: 8, resizeQuality: 'high' });
    const c = document.createElement('canvas'); c.width = 9; c.height = 8;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, 9, 8);
    if(bmp.close) bmp.close();
    const d = x.getImageData(0, 0, 9, 8).data;
    let hex = '', nib = 0, k = 0;
    for(let y = 0; y < 8; y++) for(let i = 0; i < 8; i++){
      const a = d[(y * 9 + i) * 4] * 0.3 + d[(y * 9 + i) * 4 + 1] * 0.59 + d[(y * 9 + i) * 4 + 2] * 0.11;
      const b = d[(y * 9 + i + 1) * 4] * 0.3 + d[(y * 9 + i + 1) * 4 + 1] * 0.59 + d[(y * 9 + i + 1) * 4 + 2] * 0.11;
      nib = (nib << 1) | (a > b ? 1 : 0); k++;
      if(k % 4 === 0){ hex += nib.toString(16); nib = 0; }
    }
    return hex;
  } catch(e){ return ''; }
}
function guDist(a, b){
  if(!a || !b || a.length !== 16 || b.length !== 16) return 99;
  let n = 0;
  for(let i = 0; i < 16; i++){ let v = parseInt(a[i], 16) ^ parseInt(b[i], 16); while(v){ n += v & 1; v >>= 1; } }
  return n;
}
function guNomOrigine(nomServeur){ return String(nomServeur).replace(/^\d{10,}-[0-9a-f]{6}-/, ''); }

// Index des photos déjà dans la galerie. Les anciennes photos (sans empreinte) sont lues une seule fois puis mémorisées.
async function guIndex(code, avance){
  const I = GU_IDX[code] || (GU_IDX[code] = { p: {}, sale: false, prete: false });
  let liste = [];
  try { liste = ((await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/photos')).photos || []).filter(f => /\.(jpe?g|png|webp)$/i.test(f)); } catch(e){ I.prete = true; I.horsLigne = true; return I; }
  if(!I.charge){ try { const j = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/empreintes'); if(j && j.p) Object.assign(I.p, j.p); I.charge = true; } catch(e){} }
  const connus = new Set(liste);
  Object.keys(I.p).forEach(k => { if(!connus.has(k)){ delete I.p[k]; I.sale = true; } });   // photos supprimées depuis
  const manquantes = liste.filter(f => !I.p[f] || !I.p[f].d);
  let fait = 0;
  const un = async f => {
    try {
      const r = await fetch(galApiBase() + '/api/admin/galeries/' + encodeURIComponent(code) + '/image/' + encodeURIComponent(f) + '?v=thumb', { headers: { 'x-admin-password': galPwd } });
      if(r.ok){ const d = await guDHash(await r.blob()); I.p[f] = Object.assign(I.p[f] || {}, { n: guNomOrigine(f), d }); I.sale = true; }
    } catch(e){}
    fait++; if(avance) avance(fait, manquantes.length);
  };
  for(let i = 0; i < manquantes.length; i += 3) await Promise.all(manquantes.slice(i, i + 3).map(un));
  I.liste = liste; I.prete = true;
  if(I.sale) await guIndexEnvoyer(code);
  return I;
}
async function guIndexEnvoyer(code){
  const codes = code ? [code] : Object.keys(GU_IDX);
  for(const c of codes){
    const I = GU_IDX[c]; if(!I || !I.sale) continue;
    try { await galApi('/api/admin/galeries/' + encodeURIComponent(c) + '/empreintes', { method: 'PUT', json: { v: 1, p: I.p } }); I.sale = false; } catch(e){ /* serveur pas encore à jour : la comparaison marche quand même pendant cette visite */ }
  }
}
function guIndexAjouter(it, nomServeur){
  const I = GU_IDX[it.code];
  if(!I || !nomServeur) return;
  I.p[nomServeur] = { n: guNom(it.name), s: it.size, h: it.h || undefined, d: it.d || undefined };
  I.sale = true;
  if(Object.keys(I.p).length % 10 === 0) guIndexEnvoyer(it.code);
}

// Compare les nouvelles photos avec la galerie et entre elles
async function guControler(code, neufs){
  GU.controle = 'Comparaison avec les photos déjà dans la galerie...'; GU.debutControle = Date.now(); guBarre();
  const tic = setInterval(() => guBarre(true), 1000);
  guNoter('Recherche des doublons : ' + neufs.length + ' photo(s) à vérifier');
  let I = null;
  try { I = await guIndex(code, (a, b) => { GU.controle = `Comparaison avec la galerie : ${a} / ${b}`; guBarre(true); }); } catch(e){ I = null; }
  let n = 0;
  const vus = [];   // photos de ce lot déjà examinées
  for(const it of neufs){
    n++; GU.controle = `Vérification des doublons ${n} / ${neufs.length}`; guBarre(true);
    if(!it.blob){ it.status = 'wait'; continue; }
    it.h = await guSha(it.blob); it.d = await guDHash(it.blob);
    let dup = null;
    if(I){
      for(const [nom, e] of Object.entries(I.p)){
        let genre = null;
        if(e.h && it.h && e.h === it.h) genre = 'identique';
        else if(e.n && e.n === guNom(it.name) && ((e.s && e.s === it.size) || guDist(e.d, it.d) <= 8)) genre = 'meme-nom';
        else if(guDist(e.d, it.d) <= 4) genre = 'proche';
        if(genre && (!dup || guOrdre(genre) < guOrdre(dup.genre))) dup = { genre, avec: nom, ou: 'galerie' };
        if(dup && dup.genre === 'identique') break;
      }
    }
    if(!dup){
      for(const v of vus){
        let genre = null;
        if(v.h && it.h && v.h === it.h) genre = 'identique';
        else if(guDist(v.d, it.d) <= 4) genre = 'proche';
        if(genre){ dup = { genre, avec: v.id, ou: 'lot', nom: v.name }; break; }
      }
    }
    if(dup && !it.garde){ it.status = 'doublon'; it.dup = dup; } else { it.status = 'wait'; vus.push(it); }
    await guSave(it);
  }
  clearInterval(tic); guNoter('Recherche des doublons terminée en ' + guDuree(guSec(GU.debutControle)));
  GU.controle = '';
}
function guOrdre(g){ return g === 'identique' ? 0 : g === 'meme-nom' ? 1 : 2; }

// ---------- Fenêtre « Doublons à vérifier » ----------
const GU_LIB = { identique: 'Identique (certain)', 'meme-nom': 'Même nom, même image', proche: 'Très ressemblante : à vérifier' };
async function guMiniExistant(code, nom){
  GU.ex = GU.ex || {};
  const k = code + '|' + nom;
  if(GU.ex[k]) return GU.ex[k];
  try {
    const r = await fetch(galApiBase() + '/api/admin/galeries/' + encodeURIComponent(code) + '/image/' + encodeURIComponent(nom) + '?v=thumb', { headers: { 'x-admin-password': galPwd } });
    if(r.ok) return (GU.ex[k] = URL.createObjectURL(await r.blob()));
  } catch(e){}
  return '';
}
async function guDoublons(){
  const dups = GU.items.filter(x => x.status === 'doublon');
  if(!dups.length){ agCloseSheet('guDup'); return; }
  const lignes = [];
  for(const it of dups){
    let autre = '';
    if(it.dup.ou === 'galerie') autre = await guMiniExistant(it.code, it.dup.avec);
    else { const o = GU.items.find(x => x.id === it.dup.avec); autre = o && o.blob ? guUrl(o) : ''; }
    lignes.push({ it, autre });
  }
  GU.dupLignes = lignes; GU.dupCoche = GU.dupCoche || new Set();
  guDoublonsDessiner();
}
function guDoublonsDessiner(){
  const L = GU.dupLignes || [], C = GU.dupCoche;
  agSheet('guDup', `<h3>Doublons à vérifier (${L.length})</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">Ces photos ressemblent à des photos déjà présentes. Elles ne sont <b>pas envoyées</b> tant que tu n'as pas décidé. Coche celles qui sont des doublons, puis choisis quoi faire.</p>
    <div class="gu-dtools"><button onclick="guDupCocher('tout')">Tout cocher</button><button onclick="guDupCocher('rien')">Tout décocher</button><button onclick="guDupCocher('sur')">Cocher les identiques</button></div>
    <div class="gu-dlist">${L.map((l, i) => `<label class="gu-dl ${C.has(l.it.id) ? 'on' : ''}">
      <input type="checkbox" ${C.has(l.it.id) ? 'checked' : ''} onchange="guDupBascule(${i})">
      <div class="gu-dp"><span>Nouvelle</span><img src="${guUrl(l.it)}" alt="" onclick="event.preventDefault();guVoirUrl('${agEsc(guUrl(l.it))}')"></div>
      <div class="gu-dp"><span>${l.it.dup.ou === 'galerie' ? 'Déjà dans la galerie' : 'Dans ce lot'}</span>${l.autre ? `<img src="${l.autre}" alt="" onclick="event.preventDefault();guVoirUrl('${agEsc(l.autre)}')">` : '<div class="gu-vide"></div>'}</div>
      <div class="gu-dt"><b>${agEsc(l.it.name)}</b><em class="${l.it.dup.genre}">${GU_LIB[l.it.dup.genre]}</em></div></label>`).join('')}</div>
    <p class="ag-hint" id="guDupN" style="margin:8px 0">${C.size} cochée${C.size > 1 ? 's' : ''}</p>
    <button class="btn-danger" style="width:100%;padding:12px" ${C.size ? '' : 'disabled'} onclick="guDupRetirer()">Retirer les ${C.size} cochées (ce sont des doublons)</button>
    <button class="btn-secondary" style="width:100%;margin-top:8px" ${C.size ? '' : 'disabled'} onclick="guDupGarder()">Garder les ${C.size} cochées (pas des doublons)</button>
    <p class="ag-hint">Celles que tu ne coches pas restent en attente : tu peux y revenir avec le bouton « Vérifier » de la barre.</p>`);
}
function guDupBascule(i){ const l = GU.dupLignes[i]; if(!l) return; if(GU.dupCoche.has(l.it.id)) GU.dupCoche.delete(l.it.id); else GU.dupCoche.add(l.it.id); guDoublonsDessiner(); }
function guDupCocher(m){
  GU.dupCoche.clear();
  (GU.dupLignes || []).forEach(l => { if(m === 'tout' || (m === 'sur' && l.it.dup.genre === 'identique')) GU.dupCoche.add(l.it.id); });
  guDoublonsDessiner();
}
async function guDupRetirer(){
  const ids = [...GU.dupCoche];
  if(!ids.length) return;
  for(const id of ids){ await guDel(id); }
  GU.items = GU.items.filter(x => !ids.includes(x.id));
  GU.dupCoche.clear(); agToast(`${ids.length} doublon${ids.length > 1 ? 's' : ''} retiré${ids.length > 1 ? 's' : ''} (non envoyé${ids.length > 1 ? 's' : ''})`);
  guApresDecision();
}
async function guDupGarder(){
  const ids = new Set(GU.dupCoche);
  if(!ids.size) return;
  for(const it of GU.items){ if(ids.has(it.id)){ it.status = 'wait'; it.garde = true; it.dup = null; await guSave(it); } }
  GU.dupCoche.clear(); agToast(`${ids.size} photo${ids.size > 1 ? 's' : ''} gardée${ids.size > 1 ? 's' : ''} : envoi en cours`);
  guApresDecision(); guLancer();
}
function guApresDecision(){
  const reste = GU.items.filter(x => x.status === 'doublon').length;
  if(reste) guDoublons(); else agCloseSheet('guDup');
  guBarre();
}
function guVoirUrl(u){
  if(!u) return;
  let v = document.getElementById('guVue'); if(v) v.remove();
  v = document.createElement('div'); v.id = 'guVue'; v.className = 'gu-vue';
  v.innerHTML = `<button class="gu-x" onclick="guVueFermer()" aria-label="Fermer">×</button><img src="${u}" alt="">`;
  v.onclick = e => { if(e.target === v) guVueFermer(); };
  document.body.appendChild(v);
}

// ---------- Reprise après actualisation / fermeture ----------
async function guReprendre(){
  if(GU.init) return; GU.init = true;
  const restes = await guLireTout();
  if(!restes.length) return;
  restes.forEach(r => {
    if(GU.items.find(x => x.id === r.id)) return;
    GU.items.push({ id: r.id, code: r.code, name: r.name, size: r.size, type: r.type, blob: r.blob || null, status: ['send', 'err', 'doublon', 'verif'].includes(r.status) ? r.status : 'wait', essais: 0, h: r.h || '', d: r.d || '', dup: r.dup || null, garde: !!r.garde, opt: r.opt || null });
  });
  guBarre();
  GU.pause = false;
  // Dès que le mot de passe de la galerie est connu, l'envoi repart tout seul
  let n = 0;
  const iv = setInterval(async () => {
    n++;
    if(galPwd){
      clearInterval(iv);
      const aVerifier = GU.items.filter(x => x.status === 'verif');   // la comparaison avait été coupée
      for(const code of [...new Set(aVerifier.map(x => x.code))]) await guControler(code, aVerifier.filter(x => x.code === code));
      guBarre(); guLancer();
    } else if(n > 120) clearInterval(iv);
  }, 500);
}
window.addEventListener('beforeunload', e => { if(GU.running){ e.preventDefault(); e.returnValue = ''; } });
guReprendre();

(function(){
  const st = document.createElement('style');
  st.textContent = `
.gu-barre{position:fixed;left:10px;right:10px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:9000;max-width:520px;margin:0 auto;padding:12px 14px;border-radius:16px;background:var(--card,#1c1c1e);color:var(--text,#fff);border:1px solid rgba(128,128,128,.3);box-shadow:0 8px 28px rgba(0,0,0,.4);cursor:pointer}
.gu-ligne{display:flex;justify-content:space-between;font-size:14px;margin-bottom:8px}
.gu-fond{height:8px;border-radius:6px;background:rgba(128,128,128,.28);overflow:hidden}
.gu-fond i{display:block;height:100%;background:var(--accent,#9aa86a);transition:width .25s}
.gu-detail{font-size:12px;line-height:1.45;margin-top:8px;opacity:.85;overflow-wrap:anywhere}.gu-detail:empty{display:none}
.gu-journal{font-size:11px;line-height:1.5;max-height:22vh;overflow:auto;opacity:.8;margin-top:6px}
.gu-bas{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px}
.gu-bas span{flex:1;opacity:.7;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gu-bas button{border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font:inherit;cursor:pointer}
.gu-opt{display:flex;gap:12px;align-items:flex-start;text-align:left;padding:12px;margin-bottom:8px;border-radius:12px;background:rgba(128,128,128,.12);cursor:pointer}
.gu-opt input{width:22px;height:22px;flex:none;margin:0}.gu-opt b{display:block;font-size:14px}.gu-opt small{display:block;font-size:12px;opacity:.7;margin-top:2px}
.gu-grille{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:60vh;overflow:auto}
.gu-ph{position:relative;aspect-ratio:1;border:0;padding:0;border-radius:10px;overflow:hidden;background:rgba(128,128,128,.2);cursor:pointer}
.gu-ph img{width:100%;height:100%;object-fit:cover;display:block}
.gu-ph em{position:absolute;left:0;right:0;bottom:0;padding:3px 4px;font-style:normal;font-size:10px;background:rgba(0,0,0,.6);color:#fff;text-align:center}
.gu-ph.ok{opacity:.55}.gu-ph.err em,.gu-ph.manque em{background:#b3261e}
.gu-dtools{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.gu-dtools button{border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font:inherit;font-size:12px;cursor:pointer}
.gu-dlist{max-height:50vh;overflow:auto;display:flex;flex-direction:column;gap:8px}
.gu-dl{display:grid;grid-template-columns:auto 1fr 1fr;gap:8px;align-items:center;padding:8px;border-radius:12px;background:rgba(128,128,128,.12);border:1px solid transparent}
.gu-dl.on{border-color:var(--accent,#9aa86a)}
.gu-dl input{width:22px;height:22px}
.gu-dp span{display:block;font-size:10px;opacity:.7;margin-bottom:2px}
.gu-dp img,.gu-dp .gu-vide{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:rgba(128,128,128,.25);display:block}
.gu-dt{grid-column:1/-1;font-size:12px;display:flex;justify-content:space-between;gap:8px}.gu-dt b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gu-dt em{font-style:normal;white-space:nowrap}.gu-dt em.identique{color:#e5534b}.gu-dt em.proche{color:#d9a400}
.gu-vue{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center}
.gu-vue img{max-width:100%;max-height:100%;object-fit:contain}
.gu-x{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:14px;z-index:2;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font-size:28px;line-height:1;cursor:pointer}
.gu-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:44px;height:64px;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:30px;cursor:pointer}
.gu-nav.g{left:0;border-radius:0 12px 12px 0}.gu-nav.d{right:0;border-radius:12px 0 0 12px}
.gu-info{position:absolute;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom,0px));text-align:center;color:#ddd;font-size:12px}
`;
  document.head.appendChild(st);
})();
