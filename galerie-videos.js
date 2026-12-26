// ============================================================
// GALERIE-VIDEOS.JS - Les vidéos livrées dans une galerie client (côté studio)
// ------------------------------------------------------------
//  - La vidéo part directement vers Cloudflare R2, par morceaux, en qualité d'origine (serveur : videos.js du dépôt galerie-clients).
//  - Coupure, pause, page fermée : rien n'est perdu. Après une fermeture, on rechoisit la même vidéo et l'envoi continue
//    sur ce qui manque (le navigateur ne peut pas garder plusieurs Go lui-même).
//  - Une image d'aperçu est prise dans la vidéo avant l'envoi.
//  - Onglet « Vidéos » : regarder, renommer, télécharger, corbeille (rien n'est effacé tout seul).
// Chargé par galerie.js.
// ============================================================
const GVD = { items: [], actif: false, pause: false, xhr: new Set(), wl: null, corbeille: false, d: null, sel: new Set() };
const GVD_LS = 'gal_videos_envois', GVD_PAR = 3;
const GVD_RE = /\.(mp4|mov|m4v|webm|mkv|avi|mts|m2ts|3gp)$/i;
const gvdEstVideo = f => GVD_RE.test(f.name) || (/^video\//.test(f.type) && !/\.[a-z0-9]+$/i.test(f.name));
const gvdOct = n => n >= 1073741824 ? (n / 1073741824).toFixed(2).replace('.', ',') + ' Go' : n >= 1048576 ? Math.round(n / 1048576) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko';
const gvdDuree = s => s < 60 ? Math.max(1, Math.round(s)) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + String(Math.round(s % 3600 / 60)).padStart(2, '0');
const gvdS = n => n > 1 ? 's' : '';
const gvdDort = ms => new Promise(r => setTimeout(r, ms));
function gvdMem(){ try { return JSON.parse(localStorage.getItem(GVD_LS) || '{}'); } catch(e){ return {}; } }
function gvdMemSet(k, v){ const o = gvdMem(); if(v) o[k] = v; else delete o[k]; try { localStorage.setItem(GVD_LS, JSON.stringify(o)); } catch(e){} }
const gvdCle = (dossier, f) => dossier + '|' + f.name + '|' + f.size + '|' + (f.lastModified || 0);
const gvdGalerie = d => galList.find(g => g.dossier === d);

// Appel au serveur. Le code de la galerie est relu à chaque fois : il peut changer pendant un long envoi.
async function gvdApi(dossier, chemin, json, methode){
  const g = gvdGalerie(dossier); if(!g) throw Object.assign(new Error('Galerie introuvable'), { stop: true });
  const r = await fetch(galApiBase() + '/api/admin/galeries/' + encodeURIComponent(g.code) + '/videos' + chemin, { method: methode || (json ? 'POST' : 'GET'), headers: Object.assign({ 'x-admin-password': galPwd }, json ? { 'Content-Type': 'application/json' } : {}), body: json ? JSON.stringify(json) : undefined });
  const j = await r.json().catch(() => null);
  if(r.ok && j) return j;
  // Ancien serveur : la route n'existe pas encore (réponse 404 qui n'est pas du JSON)
  if(r.status === 404 && !j) throw Object.assign(new Error('Le serveur de la galerie ne connaît pas encore les vidéos : il faut le mettre à jour sur Render.'), { stop: true });
  throw Object.assign(new Error((j && j.error) || 'Erreur ' + r.status), { status: r.status, stop: r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408 });
}

// ---------- Choisir ----------
async function gvdAjouter(code, files){
  const g = galList.find(x => x.code === code); if(!g) return;
  const inp = document.getElementById('galVids'), tous = [...(files || [])]; if(inp) inp.value = '';
  const l = tous.filter(f => f.size && gvdEstVideo(f)); if(!l.length){ if(tous.length) agToast('Choisis des vidéos (MP4, MOV...)'); return; }
  const mem = gvdMem(), neufs = l.filter(f => !GVD.items.some(x => x.cle === gvdCle(g.dossier, f) && x.etat !== 'fini'));
  if(!neufs.length){ agToast('Ces vidéos sont déjà dans la liste d\'envoi'); return; }
  const total = neufs.reduce((a, f) => a + f.size, 0);
  const st = typeof GS !== 'undefined' && GS.data && GS.data.depot && !GS.data.depot.erreur ? GS.data.depot : null, reste = st ? st.limite - st.octets : null;
  const reprises = neufs.filter(f => mem[gvdCle(g.dossier, f)]).length;
  const notes = [];
  if(reprises) notes.push(`${reprises} envoi${gvdS(reprises)} déjà commencé${gvdS(reprises)} : on continue où ça s'était arrêté.`);
  if(reste !== null && total > reste) notes.push(`Attention : il reste ${gvdOct(Math.max(0, reste))} dans ton stockage gratuit. Au-delà, Cloudflare peut te facturer.`);
  if((g.options || {}).filigrane) notes.push('Le filigrane ne se met pas sur les vidéos, seulement sur les photos.');
  if((g.options || {}).telechargement === false) notes.push('Cette galerie est « à regarder seulement » : le client pourra regarder la vidéo, pas la télécharger.');
  if(!await agConfirm(`Envoyer ${neufs.length} vidéo${gvdS(neufs.length)} (${gvdOct(total)}) dans la galerie de ${galTitre(g)} ? Qualité d'origine.${notes.length ? '\n\n' + notes.join('\n\n') : ''}`, { ok: 'Envoyer', no: 'Annuler' })) return;
  neufs.forEach(f => GVD.items.push({ id: Math.random().toString(36).slice(2), cle: gvdCle(g.dossier, f), dossier: g.dossier, nom: f.name, f, etat: 'attente', envoye: 0, msg: '' }));
  GVD.pause = false; gvdBarre(); gvdLancer();
}

// ---------- Image d'aperçu, prise dans la vidéo (si le navigateur sait la lire) ----------
function gvdAffiche(f){
  return new Promise(ok => {
    const v = document.createElement('video'), u = URL.createObjectURL(f); let fait = false;
    const fin = r => { if(fait) return; fait = true; clearTimeout(t); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); ok(r); };
    const t = setTimeout(() => fin(null), 15000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onerror = () => fin(null);
    v.onloadeddata = () => { v.currentTime = Math.min(2, (v.duration || 0) / 3) || 0.01; };
    v.onseeked = () => {
      try {
        if(!v.videoWidth) return fin(null);
        const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); fin(c.toDataURL('image/jpeg', .8));
      } catch(e){ fin(null); }
    };
    v.src = u;
  });
}

// ---------- Envoi ----------
async function gvdReseau(it){ while(navigator.onLine === false){ if(GVD.pause || it.annule) return; it.msg = 'Pas d\'internet : reprise automatique au retour du réseau'; gvdBarre(); await gvdDort(1500); } }
async function gvdEssai(it, fn){
  const delais = [1000, 2000, 4000, 8000, 15000, 30000, 30000];
  for(let i = 0; ; i++){
    if(it.annule || GVD.pause) throw { arret: true };
    await gvdReseau(it);
    try { const r = await fn(); it.msg = ''; return r; }
    catch(e){
      if(e.stop || e.arret) throw e;
      if(i >= delais.length) throw new Error('Connexion trop instable. Touche « Réessayer » : rien n\'est perdu.');
      it.msg = 'Coupure, nouvel essai...'; gvdBarre(); await gvdDort(delais[i]);
    }
  }
}
function gvdPut(it, url, blob, avance){
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest(); GVD.xhr.add(x); let dernier = Date.now();
    // Plus rien ne part depuis 60 s : on coupe ce morceau et on le relance
    const garde = setInterval(() => { if(Date.now() - dernier > 60000) x.abort(); }, 5000);
    const fin = (f, v) => { clearInterval(garde); GVD.xhr.delete(x); f(v); };
    x.open('PUT', url); x.upload.onprogress = e => { dernier = Date.now(); avance(e.loaded); }; x.upload.onload = () => { dernier = Date.now(); };
    x.onload = () => x.status >= 200 && x.status < 300 ? fin(ok) : fin(ko, { status: x.status });
    x.onerror = x.onabort = () => fin(ko, { status: 0 }); x.send(blob);
  });
}
async function gvdEnvoyer(it){
  for(let tour = 0; tour < 4; tour++){
    let st = gvdMem()[it.cle];
    if(!st){
      const d = await gvdEssai(it, () => gvdApi(it.dossier, '/envoi/debut', { nom: it.nom, taille: it.f.size, type: it.f.type }));
      st = { cle: d.cle, f: d.f, uploadId: d.uploadId, pt: d.partTaille, nb: d.nbParts, nom: it.nom, taille: it.f.size, dossier: it.dossier }; gvdMemSet(it.cle, st);
      if(it.annule){ await gvdAbandon(it); throw { arret: true }; }
    }
    it.serveur = st.f;
    try {
      if(await gvdMorceaux(it, st)) return;
      const r = await gvdEssai(it, () => gvdApi(it.dossier, '/envoi/fin', { cle: st.cle, uploadId: st.uploadId, taille: it.f.size }));
      if(r.ok) return;
      if(r.erreur === 'taille'){ await gvdAbandon(it); }   // morceaux incohérents : on repart proprement
    } catch(e){ if(e.status !== 410) throw e; gvdMemSet(it.cle, null); it.envoye = 0; }   // envoi expiré chez Cloudflare
  }
  throw new Error('La vidéo reçue est incomplète. Touche « Réessayer ».');
}
// Envoie ce qui manque. Renvoie true si le serveur dit que la vidéo est déjà complète.
async function gvdMorceaux(it, st){
  const faites = {}, vol = {}, urls = {}; let echec = null;
  const bilan = () => { it.envoye = Math.min(it.f.size, Object.values(faites).concat(Object.values(vol)).reduce((a, b) => a + b, 0)); gvdBarre(); };
  const demander = async numeros => { const j = await gvdEssai(it, () => gvdApi(it.dossier, '/envoi/parties', { cle: st.cle, uploadId: st.uploadId, taille: it.f.size, numeros })); j.faites.forEach(p => { faites[p.n] = p.taille; }); Object.assign(urls, j.urls); bilan(); return j; };
  if((await demander([])).fini) return true;
  const file = []; for(let n = 1; n <= st.nb; n++) if(!(n in faites)) file.push(n);
  it.t0 = Date.now(); it.e0 = it.envoye;
  const ouvrier = async () => {
    while(!echec && file.length){
      const n = file.shift(); let essais = 0, refus = 0;
      for(;;){
        if(GVD.pause || it.annule){ echec = echec || { arret: true }; return; }
        try {
          await gvdReseau(it);
          if(!urls[n]) await demander([n].concat(file.slice(0, 20)));
          if(!urls[n]) break;                                             // déjà reçu
          await gvdPut(it, urls[n], it.f.slice((n - 1) * st.pt, Math.min(it.f.size, n * st.pt)), o => { vol[n] = o; bilan(); });
          faites[n] = Math.min(st.pt, it.f.size - (n - 1) * st.pt); delete vol[n]; it.msg = ''; bilan(); break;
        } catch(e){
          delete vol[n]; bilan();
          if(GVD.pause || it.annule){ echec = echec || { arret: true }; return; }
          if(e.arret || e.stop || e instanceof Error){ echec = echec || e; return; }
          if(e.status) delete urls[n]; else refus++;                       // adresse périmée : on en redemande une
          if(++essais > 7){ echec = echec || new Error(refus > 6 && !Object.keys(faites).length ? 'Le stockage refuse l\'envoi, ou la connexion est bloquée. Si ça continue avec une bonne connexion, vérifie la règle CORS dans Cloudflare.' : 'Connexion trop instable. Touche « Réessayer » : rien n\'est perdu.'); return; }
          it.msg = 'Coupure, nouvel essai...'; gvdBarre(); await gvdDort(Math.min(30000, 1000 * 2 ** essais));
        }
      }
    }
  };
  await Promise.all(Array.from({ length: GVD_PAR }, ouvrier));
  if(echec) throw echec;
  return false;
}
async function gvdAbandon(it){
  const st = gvdMem()[it.cle]; gvdMemSet(it.cle, null);
  if(st) try { await gvdApi(it.dossier, '/envoi/annuler', { cle: st.cle, uploadId: st.uploadId }); } catch(e){}
}
async function gvdVeille(){ try { if(GVD.actif && navigator.wakeLock && !GVD.wl){ GVD.wl = await navigator.wakeLock.request('screen'); GVD.wl.addEventListener('release', () => { GVD.wl = null; }); } } catch(e){} }
async function gvdLancer(){
  if(GVD.actif || GVD.pause) return;
  GVD.actif = true; gvdVeille();
  const tic = setInterval(gvdBarre, 1000);
  try {
    for(;;){
      const it = GVD.pause ? null : GVD.items.find(x => x.etat === 'attente'); if(!it) break;
      it.etat = 'envoi'; it.msg = ''; gvdBarre();
      try {
        if(it.affiche === undefined){ it.msg = 'Préparation de l\'aperçu...'; gvdBarre(); it.affiche = await gvdAffiche(it.f); it.msg = ''; }
        if(it.annule) continue;
        await gvdEnvoyer(it);
        if(it.affiche) try { await gvdEssai(it, () => gvdApi(it.dossier, '/affiche', { f: it.serveur, image: it.affiche }, 'PUT')); } catch(e){}
        gvdMemSet(it.cle, null); it.etat = 'fini'; it.envoye = it.f.size; it.sansApercu = !it.affiche; it.f = { size: it.f.size };
        gvdArrivee(it);
      } catch(e){
        if(it.annule) continue;
        if(e && e.arret) it.etat = 'attente'; else { it.etat = 'erreur'; it.msg = (e && e.message) || 'Échec'; }
      }
    }
  } finally { clearInterval(tic); GVD.actif = false; try { if(GVD.wl) GVD.wl.release(); } catch(e){} }
  gvdBarre();
  if(!GVD.pause && GVD.items.some(x => x.etat === 'attente')) gvdLancer();   // reprise demandée pendant l'arrêt
}
function gvdArrivee(it){
  const g = gvdGalerie(it.dossier); if(!g) return;
  g.nbVideos = (g.nbVideos || 0) + 1; agToast('Vidéo ajoutée : ' + it.nom);
  if(typeof galStockageMaj === 'function') galStockageMaj(true);
  if(galCurrent !== g.code) return;
  const n = document.getElementById('galNbV'); if(n) n.textContent = g.nbVideos;
  if(document.querySelector('.ag-gal-tabs button.on')?.dataset.t === 'videos') gvdOnglet();
}

// ---------- Barre d'envoi (visible partout) ----------
function gvdBarre(){
  let el = document.getElementById('gvdBarre'); const L = GVD.items;
  if(!L.length){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement('div'); el.id = 'gvdBarre'; el.className = 'gu-barre gvd-barre'; el.innerHTML = '<div class="gu-ligne"><b></b><span></span></div><div class="gu-fond"><i></i></div><div class="gu-detail"></div><div class="gu-bas"></div>'; document.body.appendChild(el); }
  // Au-dessus de la barre des photos si les deux envois tournent en même temps
  const ph = document.getElementById('guBarre'); el.style.marginBottom = ph ? ph.offsetHeight + 8 + 'px' : '';
  const fini = L.filter(x => x.etat === 'fini').length, err = L.filter(x => x.etat === 'erreur'), cur = L.find(x => x.etat === 'envoi'), reste = L.length - fini - err.length;
  const tot = L.reduce((a, x) => a + x.f.size, 0), env = L.reduce((a, x) => a + x.envoye, 0), pct = reste || err.length ? Math.min(99, Math.floor(env / tot * 100)) : 100;
  el.querySelector('b').textContent = reste ? (GVD.pause ? 'Vidéos : envoi en pause' : `Envoi de la vidéo ${Math.min(L.length, fini + err.length + 1)} / ${L.length}`) : err.length ? `${err.length} vidéo${gvdS(err.length)} non envoyée${gvdS(err.length)}` : `${fini} vidéo${gvdS(fini)} envoyée${gvdS(fini)}`;
  el.querySelector('.gu-ligne span').textContent = pct + ' %'; el.querySelector('i').style.width = pct + '%';
  const D = [];
  if(cur){
    const s = (Date.now() - (cur.t0 || Date.now())) / 1000, v = s > 3 ? (cur.envoye - cur.e0) / s : 0;
    D.push(`${cur.nom} : ${gvdOct(cur.envoye)} sur ${gvdOct(cur.f.size)}`);
    if(cur.msg) D.push(cur.msg); else if(!GVD.pause && v > 0) D.push(`${gvdOct(v)}/s · reste environ ${gvdDuree((tot - env) / v)}`);
  }
  err.forEach(x => D.push(x.nom + ' : ' + x.msg));
  if(reste) D.push('Garde l\'application ouverte. Si elle se ferme, rechoisis la même vidéo : l\'envoi continuera.');
  L.filter(x => x.sansApercu).forEach(x => D.push(x.nom + ' : ce navigateur ne sait pas lire ce format. Le client pourra la télécharger, mais peut-être pas la regarder en ligne. Pour être sûr, exporte en MP4 (H.264).'));
  el.querySelector('.gu-detail').innerHTML = D.map(x => '<div>' + agEsc(x) + '</div>').join('');
  const h = '<span></span>' + (reste ? `<button onclick="gvdPause()">${GVD.pause ? 'Reprendre' : 'Pause'}</button>` : '') + (err.length ? '<button onclick="gvdRelancer()">Réessayer</button>' : '') + `<button onclick="gvdAnnuler()">${reste ? 'Annuler' : 'Fermer'}</button>`;
  const bas = el.querySelector('.gu-bas'); if(bas.dataset.h !== h){ bas.dataset.h = h; bas.innerHTML = h; }   // ne pas recréer un bouton sous le doigt
}
function gvdPause(){ GVD.pause = !GVD.pause; if(GVD.pause) GVD.xhr.forEach(x => x.abort()); else gvdLancer(); gvdBarre(); }
function gvdRelancer(){ GVD.items.forEach(x => { if(x.etat === 'erreur'){ x.etat = 'attente'; x.msg = ''; } }); GVD.pause = false; gvdBarre(); gvdLancer(); }
async function gvdAnnuler(){
  const l = GVD.items.filter(x => x.etat === 'attente' || x.etat === 'envoi');
  if(l.length && !await agConfirm('Arrêter l\'envoi ? Les vidéos déjà envoyées restent dans la galerie. Ce qui était en cours sera à renvoyer depuis le début.\n\nPour continuer plus tard, choisis plutôt « Pause ».', { ok: 'Arrêter', no: 'Continuer' })) return;
  const a = GVD.items.filter(x => x.etat !== 'fini'); a.forEach(x => { x.annule = true; });
  if(l.length) GVD.xhr.forEach(x => x.abort());
  // « Fermer » après un échec garde le début déjà reçu ; « Annuler » l'efface chez Cloudflare
  if(l.length) l.forEach(gvdAbandon);
  GVD.items = []; GVD.pause = false; gvdBarre();
}
window.addEventListener('beforeunload', e => { if(GVD.items.some(x => x.etat === 'envoi' || x.etat === 'attente')){ e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('online', () => { if(GVD.items.some(x => x.etat === 'erreur') && !GVD.pause) gvdRelancer(); });
document.addEventListener('visibilitychange', () => { if(!document.hidden) gvdVeille(); });

// ---------- Onglet « Vidéos » ----------
const gvdActif = () => document.querySelector('.ag-gal-tabs button.on')?.dataset.t === 'videos';
async function gvdOnglet(){
  const g = galList.find(x => x.code === galCurrent), box = document.getElementById('galTabBody'); if(!g || !box) return;
  let r; try { r = await gvdApi(g.dossier, ''); }
  catch(e){ if(galCurrent === g.code && gvdActif()) box.innerHTML = `<div class="ag-list"><div class="ag-empty">${agEsc(e.message)}</div></div><button class="btn-ghost" style="width:100%" onclick="gvdOnglet()">Réessayer</button>`; return; }
  if(galCurrent !== g.code || !gvdActif()) return;      // l'écran a changé pendant l'attente
  g.nbVideos = r.videos.length; const n = document.getElementById('galNbV'); if(n) n.textContent = g.nbVideos;
  if(GVD.vu !== g.dossier){ GVD.vu = g.dossier; GVD.corbeille = false; GVD.sel.clear(); }
  GVD.d = r; gvdDessiner();
}
function gvdListe(){ return GVD.corbeille ? GVD.d.corbeille : GVD.d.videos; }
function gvdDessiner(){
  const box = document.getElementById('galTabBody'), g = galList.find(x => x.code === galCurrent); if(!box || !g || !GVD.d) return;
  const C = GVD.corbeille, L = gvdListe(), nc = GVD.d.corbeille.length; [...GVD.sel].forEach(f => { if(!L.some(v => v.f === f)) GVD.sel.delete(f); });
  const n = GVD.sel.size, mem = Object.values(gvdMem()).filter(s => s.dossier === g.dossier && !GVD.items.some(x => x.dossier === s.dossier && x.nom === s.nom && x.etat !== 'fini'));
  const b = (txt, fn, i, rouge) => `<button class="btn-ghost${rouge ? ' gp-rouge' : ''}" onclick="${fn}(${i})">${txt}</button>`;
  box.innerHTML = `<select id="gvdFiltre" aria-label="Filtre" onchange="gvdFiltrer(this.value)" style="margin-bottom:10px"><option value="">Filtre : Dans la galerie (${GVD.d.videos.length})</option><option value="c"${C ? ' selected' : ''}>Filtre : Corbeille (${nc})</option></select>
    ${mem.length && !C ? `<div class="ag-hint warn" style="margin:0 0 10px">Envoi interrompu : <b>${mem.map(s => agEsc(s.nom) + ' (' + gvdOct(s.taille) + ')').join(', ')}</b>. Rechoisis la même vidéo sur cet appareil : l'envoi continue où il s'était arrêté.</div>` : ''}
    ${C ? `<div class="ag-hint" style="margin:0 0 10px">Le client ne voit pas ces vidéos. Rien n'est effacé tout seul, mais elles prennent encore de la place.</div>` : ''}
    ${L.length > 1 ? `<div class="gvd-tout"><button class="btn-ghost" onclick="gvdTout()">${n === L.length ? 'Tout désélectionner' : 'Tout sélectionner'}</button></div>` : ''}
    ${L.length ? `<div class="gvd-l">${L.map((v, i) => `<div class="gvd-v${GVD.sel.has(v.f) ? ' on' : ''}">
      <button class="gvd-img" aria-label="Regarder ${agEsc(v.titre)}" onclick="gvdVoir(${i})">${v.mini ? `<img src="${agEsc(v.mini)}" alt="" loading="lazy">` : ''}<span>${agIcon('play', 22)}</span></button>
      <button class="gvd-ck" aria-label="Sélectionner" aria-pressed="${GVD.sel.has(v.f)}" onclick="gvdCocher(${i})"><i>${GVD.sel.has(v.f) ? '✓' : ''}</i></button>
      <div class="gvd-t"><b>${agEsc(v.titre)}</b><small>${gvdOct(v.taille)}</small></div>
      <div class="gvd-b">${C ? b('Restaurer', 'gvdRestaurer', i) + b('Supprimer définitivement', 'gvdEffacer', i, true) : b('Renommer', 'gvdRenommer', i) + b('Corbeille', 'gvdJeter', i, true)}</div></div>`).join('')}</div>`
      : `<div class="ag-list"><div class="ag-empty">${C ? 'La corbeille est vide.' : 'Pas encore de vidéo. Ajoute-la avec le bouton Vidéos, en haut.'}</div></div>`}
    ${n ? `<div class="gp-actions"><b>${n}</b>${C ? '<button onclick="gvdRestaurer()">Restaurer</button><button class="gp-rouge" onclick="gvdEffacer()">Supprimer</button>' : '<button class="gp-rouge" onclick="gvdJeter()">Corbeille</button>'}<button aria-label="Annuler la sélection" onclick="GVD.sel.clear();gvdDessiner()">×</button></div>` : ''}`;
}
function gvdFiltrer(v){ GVD.corbeille = v === 'c'; GVD.sel.clear(); gvdDessiner(); }
function gvdCocher(i){ const f = gvdListe()[i].f; if(!GVD.sel.delete(f)) GVD.sel.add(f); gvdDessiner(); }
function gvdTout(){ const L = gvdListe(); if(GVD.sel.size === L.length) GVD.sel.clear(); else L.forEach(v => GVD.sel.add(v.f)); gvdDessiner(); }
const gvdChoix = i => i === undefined ? [...GVD.sel] : [gvdListe()[i].f];
async function gvdAction(fn, ok){
  try { const g = galList.find(x => x.code === galCurrent); await fn(g.dossier); GVD.sel.clear(); agToast(ok); await gvdOnglet(); } catch(e){ agAlert(e.message); }
}
async function gvdJeter(i){
  const l = gvdChoix(i), n = l.length; if(!n) return;
  if(await agConfirm(`Mettre ${n > 1 ? 'ces ' + n + ' vidéos' : 'cette vidéo'} à la corbeille ? Le client ne ${n > 1 ? 'les' : 'la'} verra plus. Tu pourras ${n > 1 ? 'les' : 'la'} restaurer.`)) await gvdAction(d => gvdApi(d, '/corbeille', { fichiers: l }), n > 1 ? n + ' vidéos à la corbeille' : 'Vidéo à la corbeille');
}
async function gvdRestaurer(i){ const l = gvdChoix(i); if(l.length) await gvdAction(d => gvdApi(d, '/corbeille', { fichiers: l, restaurer: true }), l.length > 1 ? l.length + ' vidéos restaurées' : 'Vidéo restaurée'); }
async function gvdEffacer(i){
  const l = gvdChoix(i), n = l.length; if(!n) return;
  if(await agConfirm(`Supprimer DÉFINITIVEMENT ${n > 1 ? 'ces ' + n + ' vidéos' : 'cette vidéo'} ? Impossible à annuler.`)){
    await gvdAction(d => gvdApi(d, '', { fichiers: l }, 'DELETE'), n > 1 ? n + ' vidéos supprimées' : 'Vidéo supprimée'); if(typeof galStockageMaj === 'function') galStockageMaj(true);
  }
}
function gvdRenommer(i){
  const v = GVD.d.videos[i]; GVD.ren = v.f;
  agSheet('gvdRen', `<h3>Renommer la vidéo</h3><label>Titre vu par le client</label><input id="gvdTitre" maxlength="80" value="${agEsc(v.titre)}" placeholder="Ex : Le film de votre mariage"><button class="btn-primary" style="width:100%" onclick="gvdRenommerOk()">Enregistrer</button>`);
}
async function gvdRenommerOk(){ const titre = document.getElementById('gvdTitre').value.trim(); await gvdAction(async d => { await gvdApi(d, '/titre', { f: GVD.ren, titre }, 'PUT'); agCloseSheet('gvdRen'); }, 'Titre enregistré'); }
function gvdVoir(i){
  const v = gvdListe()[i]; gvdFermer();
  const el = document.createElement('div'); el.id = 'gvdVue'; el.className = 'gvd-vue';
  el.innerHTML = `<div class="gvd-vt"><b>${agEsc(v.titre)}</b><button aria-label="Fermer" onclick="gvdFermer()">×</button></div><video controls autoplay playsinline src="${agEsc(v.url)}"></video><p hidden>Ce navigateur ne sait pas lire cette vidéo. Le client pourra quand même la télécharger. Pour qu'elle se lise partout, exporte-la en MP4 (H.264).</p>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  const l = el.querySelector('video'); l.onerror = () => { if(l.getAttribute('src')){ l.hidden = true; el.querySelector('p').hidden = false; } };
}
function gvdFermer(){ const e = document.getElementById('gvdVue'); if(!e) return; const v = e.querySelector('video'); v.pause(); v.removeAttribute('src'); v.load(); e.remove(); document.body.style.overflow = ''; }
document.addEventListener('keydown', e => { if(e.key === 'Escape') gvdFermer(); });

(function(){
  const st = document.createElement('style');
  st.textContent = `
.gvd-barre{z-index:9001;cursor:default}
.gvd-barre .gu-bas button{min-height:44px;padding:6px 16px}
.gvd-tout{display:flex;justify-content:flex-end;margin:0 0 10px}.gvd-tout button{width:auto;margin:0;min-height:44px;padding:8px 14px;font-size:13px}
.gvd-l{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:12px}
.gvd-v{position:relative;border-radius:16px;overflow:hidden;background:var(--card,#1c1c1e);border:1px solid var(--border,rgba(128,128,128,.3));min-width:0}
.gvd-v.on{outline:3px solid var(--accent,#b6d86a);outline-offset:-3px}
.gvd-img{position:relative;display:block;width:100%;aspect-ratio:16/9;margin:0;padding:0;border:0;border-radius:0;background:#0b0f0c;cursor:pointer}
.gvd-img img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.gvd-img span{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;display:grid;place-items:center;background:rgba(0,0,0,.6);color:#fff}
.gvd-ck{position:absolute;top:2px;left:2px;width:44px;height:44px;margin:0;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}
.gvd-ck i{width:26px;height:26px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.45);display:grid;place-items:center;font-style:normal;font-weight:800;color:#141c16;box-sizing:border-box}
.gvd-v.on .gvd-ck i{background:var(--accent,#b6d86a);border-color:var(--accent,#b6d86a)}
.gvd-t{padding:10px 12px 0;display:flex;justify-content:space-between;gap:10px}.gvd-t b{min-width:0;overflow-wrap:anywhere;font-size:14px;color:var(--text)}.gvd-t small{flex:none;opacity:.7}
.gvd-b{display:flex;gap:8px;padding:10px 12px 12px}.gvd-b button{flex:1;margin:0;min-height:44px;padding:8px;font-size:13px}
.gvd-vue{position:fixed;inset:0;z-index:9500;background:#000;color:#fff;display:flex;flex-direction:column}
.gvd-vt{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px}
.gvd-vt b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gvd-vt button{flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:26px;line-height:1}
.gvd-vue video{flex:1;min-height:0;width:100%;object-fit:contain}.gvd-vue video[hidden]{display:none}
.gvd-vue p{margin:auto;max-width:420px;padding:20px;text-align:center;line-height:1.6}
`;
  document.head.appendChild(st);
})();
