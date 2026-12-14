// ============================================================
// GALERIE-ENVOI.JS - Envoi fiable des photos d'une galerie
// ------------------------------------------------------------
//  - une photo à la fois, avec 3 essais en cas de coupure (et attente du retour d'internet) ;
//  - la liste d'attente est gardée sur le téléphone (IndexedDB) : si la page est actualisée,
//    fermée ou coupée, l'envoi REPREND là où il s'est arrêté (pas de retour à zéro) ;
//  - barre de progression flottante, visible partout dans l'application, même après actualisation ;
//  - touche la barre : la liste des photos, avec un aperçu plein écran de chaque photo ;
//  - Pause / Reprendre / Annuler.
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
      tx.objectStore('q').put({ id: it.id, code: it.code, name: it.name, size: it.size, type: it.type, status: it.status, blob: it.blob || null });
      tx.oncomplete = () => ok(true); tx.onerror = tx.onabort = () => { // quota plein : on garde sans la photo (reprise manuelle possible)
        try { const t2 = db.transaction('q', 'readwrite'); t2.objectStore('q').put({ id: it.id, code: it.code, name: it.name, size: it.size, type: it.type, status: it.status, blob: null }); } catch(e){}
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

// ---------- Ajouter des photos à la liste d'attente ----------
async function guAjouter(code, files){
  files = [...(files || [])].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
  if(!files.length) return;
  let nouveaux = 0, repris = 0;
  for(const f of files){
    const id = guId(code, f);
    const deja = GU.items.find(x => x.id === id);
    if(deja){
      // Photo déjà dans la liste d'attente (reprise manuelle : on lui redonne son fichier)
      if(!deja.blob && deja.status !== 'ok'){ deja.blob = f; deja.status = deja.status === 'err' ? 'wait' : deja.status; await guSave(deja); repris++; }
      continue;
    }
    const it = { id, code, name: f.name, size: f.size, type: f.type || 'image/jpeg', status: 'wait', blob: f, essais: 0 };
    GU.items.push(it); nouveaux++;
    await guSave(it);
  }
  if(!nouveaux && !repris){ agToast('Ces photos sont déjà en cours d\'envoi'); return; }
  GU.pause = false;
  guBarre(); guLancer();
}

// ---------- Envoi d'une photo (XMLHttpRequest : on voit les octets partir) ----------
function guEnvoyer(it, progres){
  return new Promise((ok, ko) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', galApiBase() + '/api/admin/galeries/' + encodeURIComponent(it.code) + '/photos');
    xhr.setRequestHeader('x-admin-password', galPwd);
    xhr.timeout = 10 * 60 * 1000;
    xhr.upload.onprogress = e => { if(e.lengthComputable) progres(e.loaded / e.total); };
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
        if(t) { it.msg = 'Nouvel essai...'; guBarre(); await new Promise(r => setTimeout(r, GU_ESSAIS[t])); }
        await guAttenteReseau();
        try {
          await guEnvoyer(it, p => { it.p = p; guBarre(true); });
          fini = true;
        } catch(e){
          if(e.fatal){ GU.pause = true; it.status = 'wait'; alert(e.message); break; }
          it.msg = e.message;
        }
      }
      if(GU.pause && !fini){ it.status = 'send'; break; }
      if(fini){ it.status = 'ok'; it.p = 1; it.msg = ''; await guDel(it.id); }
      else { it.status = 'err'; await guSave({ ...it, status: 'err' }); }
      guBarre();
    }
  } finally {
    GU.running = false; try { if(GU.wake) GU.wake.release(); } catch(e){}
  }
  guFin(codes);
}

function guFin(codes){
  const restant = GU.items.filter(x => x.status === 'wait' || x.status === 'send').length;
  if(restant || GU.pause) { guBarre(); return; }
  const ok = GU.items.filter(x => x.status === 'ok');
  const err = GU.items.filter(x => x.status === 'err' || x.status === 'manque');
  if(ok.length){
    agToast(`${ok.length} photo${ok.length > 1 ? 's' : ''} ajoutée${ok.length > 1 ? 's' : ''}${err.length ? ' - ' + err.length + ' non envoyée' + (err.length > 1 ? 's' : '') : ''}`);
    const code = ok[0].code;
    if(typeof galShowTab === 'function' && typeof galCurrent !== 'undefined' && galCurrent === code && document.getElementById('galTabBody')){ try { galShowTab('photos'); } catch(e){} }
    // Après l'envoi : on repère les visages tout de suite (une seule fois)
    if(typeof gvLancer === 'function') setTimeout(() => gvLancer(code), 2600);
  }
  // On garde seulement les photos en échec dans la liste ; le reste disparaît
  Object.keys(GU.urls).forEach(k => { if(!err.find(x => x.id === k)){ try { URL.revokeObjectURL(GU.urls[k]); } catch(e){} delete GU.urls[k]; } });
  GU.items = err;
  guBarre();
}

// ---------- Barre flottante ----------
function guStats(){
  const total = GU.items.length;
  const ok = GU.items.filter(x => x.status === 'ok').length;
  const cur = GU.items.find(x => x.status === 'send');
  const pct = total ? Math.round((ok + (cur && cur.p ? cur.p : 0)) / total * 100) : 0;
  return { total, ok, pct, cur, attente: GU.items.filter(x => x.status === 'wait' || x.status === 'send').length, err: GU.items.filter(x => x.status === 'err' || x.status === 'manque').length };
}
function guBarre(leger){
  let el = document.getElementById('guBarre');
  const s = guStats();
  if(!s.total){ if(el) el.remove(); return; }
  if(!el){
    el = document.createElement('div'); el.id = 'guBarre'; el.className = 'gu-barre';
    el.onclick = e => { if(!e.target.closest('button')) guListe(); };
    document.body.appendChild(el);
  }
  const fini = !s.attente;
  const titre = fini ? (s.err ? `${s.err} photo${s.err > 1 ? 's' : ''} non envoyée${s.err > 1 ? 's' : ''}` : 'Envoi terminé')
    : !galPwd ? 'Envoi en attente (connexion à la galerie...)'
    : GU.pause ? 'Envoi en pause' : `Envoi des photos ${s.ok + 1} / ${s.total}`;
  el.innerHTML = `<div class="gu-ligne"><b>${titre}</b><span>${s.pct}%</span></div>
    <div class="gu-fond"><i style="width:${s.pct}%"></i></div>
    <div class="gu-bas"><span>${s.cur && s.cur.msg ? s.cur.msg : (fini ? '' : 'Touche pour voir les photos')}</span>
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
  const etat = { wait: 'En attente', send: 'Envoi...', ok: 'Envoyée', err: 'Échec', manque: 'Fichier à rechoisir' };
  agSheet('guListe', `<h3>Envoi des photos (${s.ok} / ${s.total})</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">Touche une photo pour la voir en grand et la vérifier. L'envoi continue en arrière-plan.</p>
    ${GU.items.some(x => x.status === 'manque') ? `<button class="btn-secondary" style="width:100%;margin-bottom:10px" onclick="document.getElementById('galFiles')&&document.getElementById('galFiles').click()">Rechoisir les photos manquantes</button>` : ''}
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

// ---------- Reprise après actualisation / fermeture ----------
async function guReprendre(){
  if(GU.init) return; GU.init = true;
  const restes = await guLireTout();
  if(!restes.length) return;
  restes.forEach(r => {
    if(GU.items.find(x => x.id === r.id)) return;
    GU.items.push({ id: r.id, code: r.code, name: r.name, size: r.size, type: r.type, blob: r.blob || null, status: r.status === 'send' ? 'send' : (r.status === 'err' ? 'err' : 'wait'), essais: 0 });
  });
  guBarre();
  GU.pause = false;
  // Dès que le mot de passe de la galerie est connu, l'envoi repart tout seul
  let n = 0;
  const iv = setInterval(() => { n++; if(galPwd){ clearInterval(iv); guLancer(); } else if(n > 120) clearInterval(iv); }, 500);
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
.gu-bas{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px}
.gu-bas span{flex:1;opacity:.7;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gu-bas button{border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font:inherit;cursor:pointer}
.gu-grille{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:60vh;overflow:auto}
.gu-ph{position:relative;aspect-ratio:1;border:0;padding:0;border-radius:10px;overflow:hidden;background:rgba(128,128,128,.2);cursor:pointer}
.gu-ph img{width:100%;height:100%;object-fit:cover;display:block}
.gu-ph em{position:absolute;left:0;right:0;bottom:0;padding:3px 4px;font-style:normal;font-size:10px;background:rgba(0,0,0,.6);color:#fff;text-align:center}
.gu-ph.ok{opacity:.55}.gu-ph.err em,.gu-ph.manque em{background:#b3261e}
.gu-vue{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center}
.gu-vue img{max-width:100%;max-height:100%;object-fit:contain}
.gu-x{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:14px;z-index:2;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font-size:28px;line-height:1;cursor:pointer}
.gu-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:44px;height:64px;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:30px;cursor:pointer}
.gu-nav.g{left:0;border-radius:0 12px 12px 0}.gu-nav.d{right:0;border-radius:12px 0 0 12px}
.gu-info{position:absolute;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom,0px));text-align:center;color:#ddd;font-size:12px}
`;
  document.head.appendChild(st);
})();
