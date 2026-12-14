// ============================================================
// GALERIE-VISAGES.JS - Reconnaissance des visages d'une galerie client
// ------------------------------------------------------------
// Tout se passe sur TON appareil (aucun visage n'est envoyé à un service externe) :
//  1. chaque photo est lue (version réduite) et ses visages sont repérés ;
//  2. les mêmes personnes sont regroupées (un rond de visage par personne) ;
//  3. chaque photo reçoit : qui est dessus, nombre de visages, plan (gros plan / moyen / large /
//     sans visage), orientation, noir et blanc ;
//  4. le résultat est envoyé au serveur de la galerie (fichier __analyse.json) : le client
//     peut alors filtrer sa galerie par visage ou par type de photo.
// Se lance tout seul après l'envoi de photos, et à la main : bouton « Visages » d'une galerie.
// Modèles : dossier visages/ (face-api, licence MIT). Chargé par galerie.js.
// ============================================================

const GV = { pret: null, stop: false, enCours: false };
const GV_DIR = 'visages/';
const GV_MAX = 1024;           // taille de travail d'une photo (px)
const GV_SEUIL = 0.5;          // distance max entre deux visages de la même personne
const GV_FUSION = 0.42;        // deux groupes très proches sont fusionnés

function gvScript(src){
  return new Promise((ok, ko) => {
    if(window.faceapi) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Module des visages introuvable'));
    document.head.appendChild(s);
  });
}
async function gvCharger(){
  if(GV.pret) return GV.pret;
  GV.pret = (async () => {
    await gvScript(GV_DIR + 'face-api.js?v=1');
    const tf = faceapi.tf;
    try { await tf.setBackend('webgl'); await tf.ready(); } catch(e){ /* repli plus bas */ }
    if(tf.getBackend() !== 'webgl'){ await tf.setBackend('cpu'); await tf.ready(); }
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(GV_DIR + 'model'),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(GV_DIR + 'model'),
      faceapi.nets.faceRecognitionNet.loadFromUri(GV_DIR + 'model')
    ]);
  })().catch(e => { GV.pret = null; throw e; });
  return GV.pret;
}

// ---------- Une photo ----------
async function gvImage(blob){
  const url = URL.createObjectURL(blob), img = new Image();
  img.src = url;
  try { await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1500); }
  return img;
}
function gvPlan(faces, H){
  if(!faces.length) return 'sans';
  const r = Math.max(...faces.map(f => f.h)) / H;
  return r >= 0.30 ? 'gros' : r >= 0.11 ? 'moyen' : 'large';
}
function gvNoirBlanc(cv){
  const p = document.createElement('canvas'); p.width = p.height = 32;
  const x = p.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data; let s = 0;
  for(let i = 0; i < d.length; i += 4){ const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); s += mx ? (mx - mn) / mx : 0; }
  return s / (d.length / 4) < 0.08;
}
function gvVignette(cv, b){
  const m = Math.max(b.width, b.height) * 0.35, side = Math.max(b.width, b.height) + 2 * m;
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const c = document.createElement('canvas'); c.width = c.height = 72;
  c.getContext('2d').drawImage(cv, cx - side / 2, cy - side / 2, side, side, 0, 0, 72, 72);
  return c.toDataURL('image/jpeg', 0.7);
}
// Résultat : { w, h, o (orientation), nb (noir et blanc), plan, faces: [{ desc, h, aire, score, v }] }
async function gvPhoto(img){
  const r = Math.min(1, GV_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.naturalWidth * r)); cv.height = Math.max(1, Math.round(img.naturalHeight * r));
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  // Détecteur précis (SSD). Si rien n'est trouvé, on réessaie en acceptant des visages moins sûrs (de profil, penchés, maquillés).
  const lire = conf => faceapi.detectAllFaces(cv, new faceapi.SsdMobilenetv1Options({ minConfidence: conf, maxResults: 60 })).withFaceLandmarks(true).withFaceDescriptors();
  let dets = await lire(0.4);
  if(!dets.length) dets = await lire(0.2);
  const faces = dets.map(d => {
    const b = d.detection.box;
    return { desc: Array.from(d.descriptor), h: b.height, aire: b.width * b.height, score: d.detection.score, v: b.width >= cv.width * 0.02 ? gvVignette(cv, b) : '' };
  });
  const W = img.naturalWidth, H = img.naturalHeight;
  return { w: W, h: H, o: W > H * 1.05 ? 'h' : H > W * 1.05 ? 'v' : 'c', nb: gvNoirBlanc(cv), plan: gvPlan(faces, cv.height), faces };
}

// ---------- Regrouper les visages (une personne = un groupe) ----------
function gvDist(a, b){ let s = 0; for(let i = 0; i < 128; i++){ const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); }
// items : [{ fichier, faces }] ; anciens : personnes déjà connues (avec leur empreinte c et leur nom)
function gvGrouper(items, anciens){
  const tous = [];
  items.forEach((it, p) => it.faces.forEach(f => tous.push({ p, f })));
  tous.sort((a, b) => b.f.aire - a.f.aire);                     // les plus grands visages (les plus nets) d'abord
  const G = [];
  tous.forEach(x => {
    let best = null, bd = 9;
    G.forEach(g => { const d = gvDist(g.c, x.f.desc); if(d < bd){ bd = d; best = g; } });
    if(best && bd < GV_SEUIL){ best.m.push(x); const n = best.m.length; for(let i = 0; i < 128; i++) best.c[i] += (x.f.desc[i] - best.c[i]) / n; }
    else G.push({ c: x.f.desc.slice(), m: [x] });
  });
  for(let again = true; again;){                                 // fusion des groupes presque identiques
    again = false;
    for(let i = 0; i < G.length && !again; i++) for(let j = i + 1; j < G.length && !again; j++){
      if(gvDist(G[i].c, G[j].c) < GV_FUSION){
        const a = G[i], b = G[j], na = a.m.length, nb = b.m.length;
        a.c = a.c.map((v, k) => (v * na + b.c[k] * nb) / (na + nb)); a.m = a.m.concat(b.m); G.splice(j, 1); again = true;
      }
    }
  }
  // Fusions faites à la main : si deux groupes sont tous les deux proches de l'empreinte d'une même personne connue
  // (l'empreinte d'une fusion est la moyenne des deux), ils restent fusionnés après « Actualiser ».
  (anciens || []).forEach(o => {
    if(!o.c) return;
    const proches = G.filter(g => gvDist(o.c, g.c) < GV_SEUIL * 0.75);
    if(proches.length < 2) return;
    const a = proches[0];
    proches.slice(1).forEach(b => {
      const na = a.m.length, nb = b.m.length;
      a.c = a.c.map((v, k) => (v * na + b.c[k] * nb) / (na + nb)); a.m = a.m.concat(b.m); G.splice(G.indexOf(b), 1);
    });
  });
  G.forEach(g => { g.photos = new Set(g.m.map(x => x.p)); });
  // Tous les visages sont listés (même vus sur une seule photo) ; les plus présents d'abord. Une "personne" sans vignette n'est pas gardée.
  const gardes = G.filter(g => g.m.some(x => x.f.v)).sort((a, b) => b.photos.size - a.photos.size).slice(0, 60);
  const personnes = gardes.map((g, i) => {
    const meilleur = g.m.filter(x => x.f.v).sort((a, b) => b.f.aire * b.f.score - a.f.aire * a.f.score)[0];
    let nom = '', ancien = null, ad = 9;
    (anciens || []).forEach(o => { if(o.c){ const d = gvDist(o.c, g.c); if(d < ad){ ad = d; ancien = o; } } });
    if(ancien && ad < GV_SEUIL && ancien.nom) nom = ancien.nom;
    return { id: 'p' + (i + 1), nom, n: g.photos.size, v: meilleur ? meilleur.f.v : '', c: g.c.map(x => Math.round(x * 1000) / 1000), _g: g };
  });
  const photos = {};
  items.forEach((it, p) => {
    const hMax = it.faces.length ? Math.max(...it.faces.map(f => f.h)) : 0;
    const nPrincipaux = it.faces.filter(f => f.h >= hMax * 0.4).length;   // les passants au fond ne comptent pas dans « seul / couple / groupe »
    photos[it.fichier] = { f: personnes.filter(x => x._g.photos.has(p)).map(x => x.id), n: Math.min(99, nPrincipaux), plan: it.plan, o: it.o, nb: it.nb ? 1 : 0 };
  });
  return { v: 1, personnes: personnes.map(({ _g, ...p }) => p), photos };
}

// ---------- Tâche longue : barre toujours visible + reprise après une actualisation ----------
// La barre reste au premier plan (même si on ferme une fenêtre) et le travail déjà fait est gardé :
// si la page est rechargée par erreur, on propose de reprendre là où ça s'était arrêté.
const GVT = { bdd: null };
function gvtBdd(){
  if(!GVT.bdd) GVT.bdd = new Promise((ok, ko) => { try { const r = indexedDB.open('henzo-galerie-analyse', 2); r.onupgradeneeded = () => { ['taches', 'photos'].forEach(n => { if(!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); } catch(e){ ko(e); } }).catch(() => null);
  return GVT.bdd;
}
async function gvtOp(mode, f, magasin){
  const db = await gvtBdd(); if(!db) return null;
  magasin = magasin || 'taches';
  return new Promise(res => { try { const tx = db.transaction(magasin, mode); const rq = f(tx.objectStore(magasin)); tx.oncomplete = () => res(rq && rq.result !== undefined ? rq.result : true); tx.onerror = tx.onabort = () => res(null); } catch(e){ res(null); } });
}
function gvtSave(type, code, data){ return gvtOp('readwrite', s => s.put(Object.assign({ type, code, date: Date.now() }, data), type + ':' + code)); }
async function gvtGet(type, code){ const t = await gvtOp('readonly', s => s.get(type + ':' + code)); return t && t !== true && Date.now() - t.date < 86400000 ? t : null; }
function gvtDel(type, code){ return gvtOp('readwrite', s => s.delete(type + ':' + code)); }

// ---------- Mémoire des photos déjà analysées (gardée sur cet appareil, même après actualisation) ----------
// Une photo déjà analysée n'est JAMAIS refaite : « Actualiser » ne traite que les nouvelles photos.
// Clé = type:galerie:fichier. Chaque entrée porte la version de l'analyse (si la méthode change, elle est refaite).
const GV_VER = 2, GT_VER = 2;
function gvmRange(type, code){ const k = type + ':' + code + ':'; return IDBKeyRange.bound(k, k + '\uffff'); }
async function gvmCharger(type, code, ver){
  const l = await gvtOp('readonly', s => s.getAll(gvmRange(type, code)), 'photos');
  const m = new Map();
  (Array.isArray(l) ? l : []).forEach(x => { if(x && x.ver === ver && x.item){ m.set(x.fichier, x.item); } });
  return m;
}
function gvmSauver(type, code, ver, liste){   // liste = [[fichier, item], ...]
  return gvtOp('readwrite', s => { liste.forEach(([f, it]) => s.put({ ver, fichier: f, item: it }, type + ':' + code + ':' + f)); return s.count(); }, 'photos');
}
async function gvmNettoyer(type, code, gardes){   // oublie les photos qui ne sont plus dans la galerie
  const l = await gvtOp('readonly', s => s.getAllKeys(gvmRange(type, code)), 'photos');
  const ok = new Set(gardes.map(f => type + ':' + code + ':' + f));
  const bad = (Array.isArray(l) ? l : []).filter(k => !ok.has(k));
  if(bad.length) await gvtOp('readwrite', s => { bad.forEach(k => s.delete(k)); return s.count(); }, 'photos');
}
function gvmEffacer(type, code){ return gvtOp('readwrite', s => s.delete(gvmRange(type, code)), 'photos'); }
// Plusieurs barres peuvent être visibles en même temps (une par analyse), empilées en haut de l'écran.
function gvtBarre(o, retirer){
  let pile = document.getElementById('gvtBarre');
  if(!o){
    if(!pile) return;
    if(retirer === undefined) pile.remove();
    else { const e = [...pile.children].find(x => x.dataset.k === retirer); if(e) e.remove(); if(!pile.children.length) pile.remove(); }
    return;
  }
  if(!pile){ pile = document.createElement('div'); pile.id = 'gvtBarre'; pile.className = 'gvt-pile'; document.body.appendChild(pile); }
  let el = [...pile.children].find(x => x.dataset.k === o.k);
  const sig = (o.boutons || []).map(b => b[0] + b[1]).join('|');
  if(el && el.dataset.sig === sig){
    el.querySelector('.gvt-t').textContent = o.titre; el.querySelector('.gvt-p').textContent = o.pct + '%';
    el.querySelector('.gvt-f i').style.width = o.pct + '%'; el.querySelector('.gvt-x').textContent = o.texte || '';
    return;
  }
  if(!el){ el = document.createElement('div'); el.className = 'gvt-barre'; el.dataset.k = o.k; pile.appendChild(el); }
  el.dataset.sig = sig;
  el.innerHTML = `<div class="gvt-l"><b class="gvt-t">${agEsc(o.titre)}</b><span class="gvt-p">${o.pct}%</span></div>
    <div class="gvt-f"><i style="width:${o.pct}%"></i></div>
    <div class="gvt-b"><span class="gvt-x">${agEsc(o.texte || '')}</span>${(o.boutons || []).map(b => `<button type="button" onclick="${b[1]}">${agEsc(b[0])}</button>`).join('')}</div>`;
}
function gvtNom(code){ const g = (typeof galList !== 'undefined' ? galList : []).find(x => x.code === code); const n = g ? ((g.options || {}).titre || g.nomClient || '') : ''; return n ? ' · ' + n : ''; }
// Les analyses lourdes (visages, tri) se font l'une après l'autre ; on peut en demander plusieurs d'un coup,
// chacune garde sa barre (« En attente » puis « en cours »).
const GVQ = { chaine: Promise.resolve(), attente: new Map(), n: 0 };
function gvtDansLaFile(k, titre, fn){
  if(GVQ.attente.has(k)){ agToast('Déjà en cours ou en attente'); return Promise.resolve(); }
  const t = { annule: false }; GVQ.attente.set(k, t); GVQ.n++;
  const place = GVQ.n;
  if(place > 1) gvtBarre({ k, titre, pct: 0, texte: 'En attente de son tour...', boutons: [['Annuler', `gvtRetirerAttente('${k}')`]] });
  const run = GVQ.chaine.then(async () => {
    if(!t.annule) await fn();
  }).catch(() => {}).then(() => { GVQ.attente.delete(k); GVQ.n--; });
  GVQ.chaine = run;
  return run;
}
function gvtRetirerAttente(k){ const t = GVQ.attente.get(k); if(t){ t.annule = true; } gvtBarre(null, k); }
// Au chargement : une analyse interrompue (page rechargée) est proposée en reprise
async function gvtInterrompues(){
  if(GV.enCours || (typeof GT !== 'undefined' && GT.enCours)) return;
  const l = await gvtOp('readonly', s => s.getAll());
  const t = (Array.isArray(l) ? l : []).filter(x => x && Date.now() - x.date < 86400000).sort((a, b) => b.date - a.date)[0];
  if(!t) return;
  const nom = t.type === 'gv' ? 'Analyse des visages' : 'Tri des photos';
  const fn = t.type === 'gv' ? 'gvLancer' : 'gtLancer';
  const c = JSON.stringify(t.code).replace(/"/g, '&quot;');
  gvtBarre({ k: 'int:' + t.type + ':' + t.code, titre: nom + ' interrompue', pct: t.total ? Math.round((t.faits || 0) / t.total * 100) : 0, texte: `${t.faits || 0} photo${t.faits > 1 ? 's' : ''} sur ${t.total || '?'} déjà faite${t.faits > 1 ? 's' : ''} (gardées)`,
    boutons: [['Reprendre', `gvtBarre(null,'int:${t.type}:${t.code}');${fn}(${c})`], ['Abandonner', `gvtDel('${t.type}',${c});gvmEffacer('${t.type}',${c});gvtBarre(null,'int:${t.type}:${t.code}')`]] });
}
window.addEventListener('beforeunload', e => { if(GV.enCours || GVQ.n > 0 || (typeof GT !== 'undefined' && GT.enCours)){ e.preventDefault(); e.returnValue = ''; } });
setTimeout(() => { try { if(typeof agEsc === 'function') gvtInterrompues(); } catch(e){} }, 2500);

// ---------- Lancer l'analyse d'une galerie ----------
function gvAttente(){ return new Promise(r => setTimeout(r, 0)); }
function gvLancer(code, opts){ return gvtDansLaFile('gv:' + code, 'Analyse des visages' + gvtNom(code), () => gvLancerReel(code, opts)); }
async function gvLancerReel(code, opts){
  opts = opts || {};
  GV.enCours = true; GV.stop = false;
  let wake = null; try { if(navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch(e){}
  const maj = (txt, pct) => gvtBarre({ k: 'gv:' + code, titre: 'Analyse des visages' + gvtNom(code), pct: Math.round(pct), texte: txt, boutons: [['Arrêter', 'GV.stop=true']] });
  maj('Préparation... Garde l\'application ouverte.', 1);
  const aSauver = [];
  try {
    maj('Chargement du module des visages...', 2);
    await gvCharger();
    const q = '/api/admin/galeries/' + encodeURIComponent(code);
    const liste = ((await galApi(q + '/photos')).photos || []).filter(f => /\.(jpe?g|png|webp)$/i.test(f));
    if(!liste.length) throw new Error('Cette galerie n\'a pas encore de photos');
    let anciens = []; try { anciens = (await galApi(q + '/analyse')).personnes || []; } catch(e){}
    const items = []; let ratees = 0, faitsAvant = 0;
    if(opts.zero) await gvmEffacer('gv', code);
    const deja = await gvmCharger('gv', code, GV_VER);
    await gvtSave('gv', code, { total: liste.length, faits: liste.filter(f => deja.has(f)).length });
    for(let i = 0; i < liste.length; i++){
      if(GV.stop) throw Object.assign(new Error('Arrêté'), { arret: true });
      maj(`Photo ${i + 1} sur ${liste.length}${deja.size ? ' (' + deja.size + ' déjà analysées, gardées)' : ''}. Garde l'application ouverte.`, 5 + Math.round(i / liste.length * 88));
      if(deja.has(liste[i])){ items.push(deja.get(liste[i])); continue; }
      try {
        const r = await fetch(galApiBase() + q + '/image/' + encodeURIComponent(liste[i]), { headers: { 'x-admin-password': galPwd } });
        if(!r.ok) throw new Error('lecture ' + r.status);
        const a = await gvPhoto(await gvImage(await r.blob()));
        const it = { fichier: liste[i], faces: a.faces, plan: a.plan, o: a.o, nb: a.nb };
        items.push(it); aSauver.push([liste[i], it]);
      } catch(e){ ratees++; items.push({ fichier: liste[i], faces: [], plan: 'sans', o: 'h', nb: false }); }
      if(aSauver.length >= 8){ await gvmSauver('gv', code, GV_VER, aSauver.splice(0)); await gvtSave('gv', code, { total: liste.length, faits: items.length - ratees }); }
      await gvAttente();
    }
    if(ratees > liste.length / 2) throw new Error('Impossible de lire les photos de cette galerie');
    if(aSauver.length) await gvmSauver('gv', code, GV_VER, aSauver.splice(0));
    await gvmNettoyer('gv', code, liste);
    maj('Regroupement des personnes...', 95);
    const res = gvGrouper(items, anciens);
    maj('Envoi du résultat...', 98);
    await galApi(q + '/analyse', { method: 'PUT', json: res });
    await gvtDel('gv', code); gvtBarre(null, 'gv:' + code);
    agToast(res.personnes.length ? `${res.personnes.length} personne${res.personnes.length > 1 ? 's' : ''} reconnue${res.personnes.length > 1 ? 's' : ''}` : 'Analyse terminée : aucune personne ne revient sur plusieurs photos');
  } catch(e){
    gvtBarre(null, 'gv:' + code);
    if(aSauver.length) await gvmSauver('gv', code, GV_VER, aSauver.splice(0));   // ce qui est déjà analysé est gardé
    if(e.arret) await gvtDel('gv', code);
    if(!e.arret) alert('Analyse impossible : ' + (e.message || e) + '\nCe qui est déjà analysé est gardé : tu pourras reprendre sans tout refaire.'); else agToast('Analyse arrêtée');
  } finally {
    GV.enCours = false; try { if(wake) wake.release(); } catch(e){}
  }
}


// ---------- Refaire les miniatures plus nettes (galeries déjà envoyées) ----------
const GV_REGEN = new Set();
async function gvRegen(code){
  if(GV_REGEN.has(code)){ agToast('Déjà en cours pour cette galerie'); return; }
  if(!await agConfirm('Refaire les miniatures de cette galerie en plus net ? Les photos originales ne changent pas. Ça peut prendre quelques minutes : garde l\'application ouverte.')) return;
  GV_REGEN.add(code); const STOP = { v: false }; GV.regenStop = GV.regenStop || {}; GV.regenStop[code] = STOP;
  let wake = null; try { if(navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch(e){}
  const q = '/api/admin/galeries/' + encodeURIComponent(code) + '/regenerer';
  let offset = 0, total = 0, fait = 0, ratees = 0, stop = false;
  const bar = (txt) => gvtBarre({ k: 'rg:' + code, titre: 'Miniatures plus nettes' + gvtNom(code), pct: total ? Math.round(Math.min(offset, total) / total * 100) : 0, texte: txt, boutons: [['Arrêter', `GV.regenStop['${code}'].v=true`]] });
  try {
    bar('Préparation...');
    for(let tour = 0; tour < 2000; tour++){
      if(STOP.v){ stop = true; break; }
      let r = null;
      for(let essai = 0; essai < 3 && !r; essai++){ try { r = await galApi(q + '?offset=' + offset + '&limite=4', { method: 'POST' }); } catch(e){ if(essai === 2) throw e; await new Promise(z => setTimeout(z, 1500)); } }
      total = r.total || total; fait += r.traites || 0; ratees += (r.erreurs || []).length; offset = r.suivant;
      bar(`${Math.min(offset, total)} photos sur ${total}`);
      if(r.termine) break;
    }
    gvtBarre(null, 'rg:' + code);
    agToast(stop ? 'Arrêté : tu peux reprendre plus tard' : (ratees ? `${fait} miniatures refaites, ${ratees} photo${ratees > 1 ? 's' : ''} en échec` : `Terminé : ${fait} miniature${fait > 1 ? 's' : ''} plus nette${fait > 1 ? 's' : ''}`));
  } catch(e){ gvtBarre(null, 'rg:' + code); alert('Impossible de continuer : ' + (e.message || e)); }
  finally { GV_REGEN.delete(code); try { if(wake) wake.release(); } catch(e){} }
}

// ---------- Donner des noms aux personnes ----------
async function gvNommer(code){
  let a; try { a = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/analyse'); } catch(e){ alert(e.message); return; }
  if(!(a.personnes || []).length){ agToast('Aucune personne reconnue pour le moment'); return; }
  GV.edit = { code, a };
  agSheet('gvNoms', `<h3>Qui est qui ?</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">Donne un nom si tu veux (Les mariés, Maman...). Facultatif : sans nom, le client voit « Personne 1 », « Personne 2 »...</p>
    ${a.personnes.map((p, i) => `<div class="gv-row"><div class="gv-v">${p.v ? `<img src="${agEsc(p.v)}" alt="">` : ''}</div>
      <div style="flex:1;min-width:0"><input id="gvN${i}" value="${agEsc(p.nom || '')}" maxlength="40" placeholder="Nom (facultatif)"><span class="gv-n">${p.n} photo${p.n > 1 ? 's' : ''}</span>
        <select id="gvM${i}" class="gv-fus" title="Si c'est la même personne qu'une autre"><option value="">Personne différente</option>${a.personnes.map((q, j) => j === i ? '' : `<option value="${j}">Même personne que ${agEsc(q.nom || 'Personne ' + (j + 1))}</option>`).join('')}</select></div>
      <button class="ag-ibtn" title="Cacher cette personne" onclick="gvRetirer(${i})">${agIcon('trash', 14)}</button></div>`).join('')}
    <button class="btn-primary" style="margin-top:12px" onclick="gvNomsSave()">Enregistrer</button>`);
}
function gvRetirer(i){
  const e = GV.edit; if(!e) return;
  e.a.personnes[i]._off = !e.a.personnes[i]._off;
  const row = document.querySelectorAll('#gvNoms .gv-row')[i]; if(row) row.style.opacity = e.a.personnes[i]._off ? '.35' : '1';
}
async function gvNomsSave(){
  const e = GV.edit; if(!e) return;
  const a = e.a;
  a.personnes.forEach((p, i) => { const inp = document.getElementById('gvN' + i); if(inp) p.nom = inp.value.trim(); });
  // Fusion : « même personne que… » (on suit la chaîne jusqu'à la personne gardée)
  const cible = i => { let k = i, g = 0; while(g++ < 10){ const v = document.getElementById('gvM' + k)?.value; if(v === '' || v == null) break; k = +v; } return k; };
  const remap = {};
  a.personnes.forEach((p, i) => { const k = cible(i); if(k !== i) remap[p.id] = a.personnes[k].id; });
  if(Object.keys(remap).length){
    // l'empreinte de la personne gardée devient la moyenne des personnes fusionnées (pour que « Actualiser » les garde ensemble)
    a.personnes.forEach(p => {
      const cibles = a.personnes.filter(q => remap[q.id] === p.id && q.c && q.c.length === 128);
      if(!cibles.length || !p.c || p.c.length !== 128) return;
      const tous = [p].concat(cibles), tot = tous.reduce((x, q) => x + (q.n || 1), 0);
      p.c = p.c.map((_, k) => Math.round(tous.reduce((x, q) => x + q.c[k] * (q.n || 1), 0) / tot * 1000) / 1000);
    });
    Object.values(a.photos).forEach(ph => { ph.f = [...new Set(ph.f.map(id => remap[id] !== undefined ? remap[id] : id))]; });
    a.personnes = a.personnes.filter(p => remap[p.id] === undefined);
    a.personnes.forEach(p => { p.n = Object.values(a.photos).filter(ph => ph.f.includes(p.id)).length; });
  }
  const off = new Set(a.personnes.filter(p => p._off).map(p => p.id));
  a.personnes = a.personnes.filter(p => !p._off).map(({ _off, ...p }) => p);
  Object.values(a.photos).forEach(ph => { ph.f = ph.f.filter(id => !off.has(id)); });
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(e.code) + '/analyse', { method: 'PUT', json: a }); agCloseSheet('gvNoms'); agToast('Noms enregistrés'); }
  catch(err){ alert(err.message); }
}

// ---------- Menu « Visages » d'une galerie ----------
async function gvMenu(code){
  let a = null; try { a = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/analyse'); } catch(e){}
  const n = a && a.personnes ? a.personnes.length : 0, vide = !a || a.vide;
  agSheet('gvMenu', `<h3>Visages de la galerie</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">${vide ? 'Pas encore analysée : le client ne peut pas encore retrouver ses photos par visage ou par type de photo.' : `${n} personne${n > 1 ? 's' : ''} reconnue${n > 1 ? 's' : ''}. Dernière analyse : ${agEsc(a.date ? new Date(a.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '')}.`}</p>
    ${n ? `<div class="gv-vs">${a.personnes.slice(0, 12).map(p => p.v ? `<img src="${agEsc(p.v)}" alt="">` : '').join('')}</div>` : ''}
    <button class="btn-primary" onclick="agCloseSheet('gvMenu');gvLancer('${agEsc(code)}')">${agIcon('refresh', 15)} ${vide ? 'Analyser les visages' : 'Actualiser les visages'}</button>
    ${n ? `<button class="btn-secondary" style="margin-top:8px" onclick="agCloseSheet('gvMenu');gvNommer('${agEsc(code)}')">${agIcon('edit', 15)} Donner des noms</button>` : ''}
    ${vide ? '' : `<button class="btn-danger" style="width:100%;padding:12px;margin-top:8px" onclick="gvSupprimer('${agEsc(code)}')">Supprimer l'analyse</button>`}
    ${vide ? '' : `<button class="btn-ghost" style="width:100%;margin-top:8px" onclick="agCloseSheet('gvMenu');gvLancer('${agEsc(code)}',{zero:1})">Tout recommencer à zéro</button>`}
    <p class="ag-hint">« Actualiser » ne regarde que les nouvelles photos : celles déjà analysées sont gardées en mémoire sur cet appareil. Les noms déjà donnés sont gardés quand la personne est reconnue.</p>`);
}
async function gvSupprimer(code){
  gvmEffacer('gv', code);
  if(!await agConfirm('Supprimer l\'analyse ? Le client ne verra plus les ronds de visages ni les filtres par type de photo.')) return;
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/analyse', { method: 'DELETE' }); agCloseSheet('gvMenu'); agToast('Analyse supprimée'); }
  catch(e){ alert(e.message); }
}

(function(){
  const st = document.createElement('style');
  st.textContent = '.gv-row{display:flex;align-items:center;gap:10px;margin-bottom:10px}.gv-v{width:56px;height:56px;border-radius:50%;overflow:hidden;background:rgba(255,255,255,.1);flex:0 0 56px}.gv-v img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.gv-row input{margin:0}.gv-n{font-size:.8rem;opacity:.65}.gv-fus{margin:6px 0 0;font-size:.85rem;padding:6px}.gv-vs{display:flex;gap:6px;margin:0 0 12px;flex-wrap:wrap}.gv-vs img{width:44px;height:44px;border-radius:50%;object-fit:cover}';
  st.textContent += '.gvt-pile{position:fixed;left:10px;right:10px;top:calc(10px + env(safe-area-inset-top,0px));z-index:100000;max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto;pointer-events:none}.gvt-pile>*{pointer-events:auto}.gvt-barre{padding:12px 14px;border-radius:16px;background:var(--card,#1c1c1e);color:var(--text,#fff);border:1px solid rgba(128,128,128,.35);box-shadow:0 8px 28px rgba(0,0,0,.5)}.gvt-l{display:flex;justify-content:space-between;gap:8px}.gvt-f{height:10px;border-radius:6px;background:rgba(128,128,128,.3);overflow:hidden;margin:8px 0}.gvt-f i{display:block;height:100%;background:var(--accent,#c9a96a);transition:width .2s}.gvt-b{display:flex;align-items:center;gap:8px}.gvt-x{flex:1;font-size:.8rem;opacity:.75}.gvt-b button{padding:7px 12px;border-radius:10px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-size:.85rem}';
  document.head.appendChild(st);
})();
