// ============================================================
// GALERIE-TRI.JS - Trier les photos d'une galerie : meilleures photos, rafales, lieux, ordre d'affichage
// ------------------------------------------------------------
// Tout se calcule sur TON appareil (aucune photo n'est envoyée à un service externe).
// Chaque photo reçoit une note de 0 à 100 :
//   - netteté (zones nettes, même avec un fond flou), lumière (ni sombre ni brûlée) ;
//   - visages : yeux ouverts, sourire et émotion (réseau d'expressions), visage de face, visage pas coupé ;
//   - cadrage.
// Les photos presque identiques (rafales) sont regroupées : on garde la meilleure.
// Les photos prises au même endroit sont regroupées en « lieux » (couleurs du décor, dans l'ordre de la galerie).
// L'outil propose des étoiles ; TOI tu valides (tu ajoutes / retires), puis tu mets les étoilées en haut.
// C'est une aide, pas un juge : la décision finale est toujours la tienne.
// Utilise le module des visages (galerie-visages.js). Chargé par galerie.js.
// ============================================================

const GT = { items: [], lieux: [], code: '', dossier: '', tab: 'best', enCours: false, stop: false, expr: null, edit: false };
const GT_MAX = 640;

function gtCl(x, a, b){ return Math.max(a === undefined ? 0 : a, Math.min(b === undefined ? 1 : b, x)); }

// ---------- Mesures d'une image (netteté, lumière, couleurs, empreinte) ----------
function gtGris(cv){
  const w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for(let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
  return { g, w, h };
}
// Netteté : variance du Laplacien par blocs ; on retient les blocs les plus nets (un portrait au fond flou reste net)
function gtNettete(G){
  const { g, w, h } = G, BX = 8, BY = 6, bw = Math.floor(w / BX), bh = Math.floor(h / BY);
  const vars = [];
  for(let by = 0; by < BY; by++) for(let bx = 0; bx < BX; bx++){
    let s = 0, s2 = 0, n = 0;
    for(let y = by * bh + 1; y < (by + 1) * bh - 1; y++) for(let x = bx * bw + 1; x < (bx + 1) * bw - 1; x++){
      const i = y * w + x, l = (4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]) * 255;
      s += l; s2 += l * l; n++;
    }
    if(n) vars.push(s2 / n - (s / n) * (s / n));
  }
  vars.sort((a, b) => b - a);
  const k = Math.max(1, Math.round(vars.length / 4));
  const v = vars.slice(0, k).reduce((a, b) => a + b, 0) / k;
  return gtCl(Math.log(1 + v) / Math.log(1 + 700));
}
// Lumière : sur le visage principal s'il y en a un, sinon sur toute l'image
function gtLumiere(G, zone){
  const { g, w, h } = G;
  const x0 = zone ? Math.max(0, Math.floor(zone.x * w)) : 0, x1 = zone ? Math.min(w, Math.ceil((zone.x + zone.w) * w)) : w;
  const y0 = zone ? Math.max(0, Math.floor(zone.y * h)) : 0, y1 = zone ? Math.min(h, Math.ceil((zone.y + zone.h) * h)) : h;
  let s = 0, n = 0, noir = 0, blanc = 0;
  for(let y = y0; y < y1; y++) for(let x = x0; x < x1; x++){ const v = g[y * w + x]; s += v; n++; if(v < 0.04) noir++; if(v > 0.96) blanc++; }
  if(!n) return 0.5;
  const m = s / n;
  const ideal = zone ? 0.45 : 0.4;                                  // une photo studio sombre est normale : on est indulgent sans visage
  let e = 1 - Math.min(1, Math.abs(m - ideal) / (zone ? 0.4 : 0.55)) * 0.7;
  e -= (blanc / n) * 1.4 + (zone ? (noir / n) * 0.8 : (noir / n) * 0.3);
  return gtCl(e);
}
function gtCouleurs(cv){
  const c = document.createElement('canvas'); c.width = 6; c.height = 4;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 6, 4);
  const d = x.getImageData(0, 0, 6, 4).data, v = [];
  for(let i = 0; i < d.length; i += 4){ v.push(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); }
  return v;
}
function gtDist(a, b){ let s = 0; for(let i = 0; i < a.length; i++){ const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s / a.length); }
function gtDHash(cv){
  const c = document.createElement('canvas'); c.width = 9; c.height = 8;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data;
  const gr = (px, py) => d[(py * 9 + px) * 4] * 0.3 + d[(py * 9 + px) * 4 + 1] * 0.59 + d[(py * 9 + px) * 4 + 2] * 0.11;
  let hex = '', nib = 0, k = 0;
  for(let y = 0; y < 8; y++) for(let i = 0; i < 8; i++){ nib = (nib << 1) | (gr(i, y) > gr(i + 1, y) ? 1 : 0); k++; if(k % 4 === 0){ hex += nib.toString(16); nib = 0; } }
  return hex;
}
function gtHam(a, b){ let n = 0; for(let i = 0; i < 16; i++){ let v = parseInt(a[i], 16) ^ parseInt(b[i], 16); while(v){ n += v & 1; v >>= 1; } } return n; }

// ---------- Visages : yeux, sourire, face, cadrage ----------
function gtOeil(pts){   // rapport hauteur / largeur de l'oeil : petit = fermé
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  return (d(pts[1], pts[5]) + d(pts[2], pts[4])) / (2 * d(pts[0], pts[3]) || 1);
}
function gtVisage(f, W, H){
  const b = f.detection.box, L = f.landmarks;
  const ear = (gtOeil(L.getLeftEye()) + gtOeil(L.getRightEye())) / 2;
  const yeuxOuverts = gtCl((ear - 0.12) / 0.1);                    // 0 = fermés, 1 = bien ouverts
  const e = f.expressions || {};
  const heureux = e.happy || 0, neutre = e.neutral || 0, surpris = e.surprised || 0;
  const negatif = (e.angry || 0) + (e.disgusted || 0) + (e.fearful || 0) + (e.sad || 0);
  const emotion = gtCl(heureux * 0.85 + neutre * 0.35 + surpris * 0.3 - negatif * 0.4 + 0.1);
  const nez = L.getNose()[3], yg = L.getLeftEye(), yd = L.getRightEye();
  const milieu = (yg[0].x + yd[3].x) / 2, large = Math.abs(yd[3].x - yg[0].x) || 1;
  const profil = gtCl(Math.abs(nez.x - milieu) / large / 0.35);   // 0 = de face, 1 = de profil
  const yl = yg[0], yr = yd[3];
  const penche = gtCl(Math.abs(Math.atan2(yr.y - yl.y, yr.x - yl.x)) * 180 / Math.PI / 25);   // 0 = tête droite, 1 = très penchée
  const bo = L.getMouth(), dm = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
  const ouv = bo.length >= 20 ? dm(bo[14], bo[18]) / (dm(bo[12], bo[16]) || 1) : 0;
  const bouche = heureux > 0.5 ? 0 : gtCl((ouv - 0.18) / 0.3);                                  // bouche ouverte sans sourire (en train de parler)
  const coupe = b.x < -b.width * 0.02 || b.y < -b.height * 0.02 || b.x + b.width > W * 1.02 || b.y + b.height > H * 1.02;
  const pose = (1 - 0.5 * penche) * (1 - 0.6 * bouche);
  const note = (0.45 * yeuxOuverts + 0.30 * emotion + 0.15 * (1 - profil) + 0.10 * (coupe ? 0 : 1)) * (0.8 + 0.2 * pose);
  return { penche, bouche, pose, h: b.height, zone: { x: b.x / W, y: b.y / H, w: b.width / W, h: b.height / H }, yeuxOuverts, heureux, emotion, profil, coupe, note };
}

async function gtCharger(){
  if(typeof gvCharger !== 'function') throw new Error('Module des visages indisponible');
  await gvCharger();
  if(!GT.expr){ GT.expr = faceapi.nets.faceExpressionNet.loadFromUri('visages/model').catch(e => { GT.expr = null; throw e; }); }
  await GT.expr;
}
async function gtMesurer(blob){
  const img = await gvImage(blob);
  const r = Math.min(1, GT_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(img.naturalWidth * r)); cv.height = Math.max(8, Math.round(img.naturalHeight * r));
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const G = gtGris(cv);
  let dets = [];
  try { dets = await faceapi.detectAllFaces(cv, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4, maxResults: 30 })).withFaceLandmarks(true).withFaceExpressions(); } catch(e){}
  const vis = dets.map(f => gtVisage(f, cv.width, cv.height));
  const hMax = vis.length ? Math.max(...vis.map(v => v.h)) : 0;
  const princ = vis.filter(v => v.h >= hMax * 0.4);                 // les passants au fond ne comptent pas
  const zone = princ.length === 1 ? princ[0].zone : null;
  return { nett: gtNettete(G), lum: gtLumiere(G, zone), visages: princ, hMax: hMax / cv.height, col: gtCouleurs(cv), dh: gtDHash(cv), W: img.naturalWidth, H: img.naturalHeight };
}

// ---------- La note ----------
// Placement des visages : proches d'un tiers de l'image ou du centre = mieux cadré (0 à 1)
function gtPlace(vs){
  const z = vs.filter(v => v.zone);
  if(!z.length) return 1;
  const cx = z.reduce((a, v) => a + v.zone.x + v.zone.w / 2, 0) / z.length, cy = z.reduce((a, v) => a + v.zone.y + v.zone.h / 2, 0) / z.length;
  const pts = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3], [0.5, 0.45]];
  const d = Math.min(...pts.map(q => Math.hypot(cx - q[0], cy - q[1])));
  return gtCl(1 - d / 0.4);
}
// Les 8 mesures de la photo (0 à 1), utilisées pour la note et pour apprendre tes goûts
function gtMesures(m){
  const vs = m.visages || [];
  const moy = k => vs.length ? vs.reduce((a, v) => a + (v[k] === undefined ? 1 : v[k]), 0) / vs.length : 0.5;
  const mini = k => vs.length ? Math.min(...vs.map(v => v[k] === undefined ? 1 : v[k])) : 0.5;
  let cad = 1;
  if(vs.length) cad = vs.some(v => v.coupe) ? 0.45 : (m.hMax < 0.07 ? 0.6 : 1);
  cad *= 0.75 + 0.25 * gtPlace(vs);
  const moyN = vs.length ? vs.reduce((a, v) => a + v.note, 0) / vs.length : 0.5;
  const minN = vs.length ? Math.min(...vs.map(v => v.note)) : 0.5;
  return [m.nett, m.lum, mini('yeuxOuverts'), moy('emotion'), 1 - moy('profil'), moy('pose'), cad, vs.length > 1 ? minN : moyN].map(x => gtCl(x));
}
function gtNoter(m){
  const nett = m.nett, lum = m.lum;
  const vs = m.visages || [];
  let cad = 1;
  if(vs.length) cad = vs.some(v => v.coupe) ? 0.45 : (m.hMax < 0.07 ? 0.6 : 1);
  cad *= 0.75 + 0.25 * gtPlace(vs);
  if(vs.length){
    const moy = vs.reduce((a, v) => a + v.note, 0) / vs.length;
    let f = vs.length > 1 ? 0.6 * moy + 0.4 * Math.min(...vs.map(v => v.note)) : moy;   // en groupe, le moins bien compte aussi
    if(vs.some(v => v.yeuxOuverts < 0.25)) f *= 0.6;                  // un visage principal a les yeux fermés
    return Math.round(100 * (0.28 * nett + 0.17 * lum + 0.45 * f + 0.10 * cad));
  }
  return Math.round(100 * (0.5 * nett + 0.3 * lum + 0.2 * cad));
}

// ---------- Apprendre tes goûts (gratuit, sur ton appareil) ----------
// À chaque fois que tu valides tes étoiles, on compare les photos étoilées aux autres :
// plus de sourires ? plus de lumière ? Ces écarts deviennent un petit bonus (jamais plus de 15 points).
const GT_CLES = ['netteté', 'lumière', 'yeux ouverts', 'sourire', 'visage de face', 'pose', 'cadrage', 'groupe'];
function gtProfil(){ try { const p = JSON.parse(localStorage.getItem('gt_profil') || 'null'); if(p && Array.isArray(p.b) && p.b.length === 8) return p; } catch(e){} return { b: new Array(8).fill(0), n: 0, sig: '' }; }
function gtProfilSave(p){ try { localStorage.setItem('gt_profil', JSON.stringify(p)); } catch(e){} }
function gtAjust(it, p){
  p = p || gtProfil();
  if(!p.n || !it.x || it.x.length !== 8) return 0;
  const tot = Math.max(0.3, p.b.reduce((a, v) => a + Math.abs(v), 0));
  const a = 20 * p.b.reduce((s, v, k) => s + v * (it.x[k] / 100 - 0.5), 0) / tot;
  return Math.max(-15, Math.min(15, a));
}
function gtReajuster(items){
  const p = gtProfil();
  items.forEach(it => { if(it.s0 === undefined) it.s0 = it.s; it.s = Math.max(0, Math.min(100, Math.round(it.s0 + gtAjust(it, p)))); });
}
function gtApprendre(items, code){
  const a = items.filter(it => it.e && it.x && it.x.length === 8), b = items.filter(it => !it.e && it.x && it.x.length === 8);
  if(a.length < 3 || b.length < 3) return false;
  const sig = (code || '') + ':' + items.filter(it => it.e).map(it => it.f).sort().join('|');
  const p = gtProfil();
  if(p.sig === sig) return false;
  const moy = l => { const o = new Array(8).fill(0); l.forEach(it => it.x.forEach((v, k) => { o[k] += v / 100 / l.length; })); return o; };
  const ma = moy(a), mb = moy(b);
  const d = ma.map((v, k) => v - mb[k]);
  const poids = p.n ? 0.5 : 1;                       // les nouveaux choix pèsent autant que l'ancien profil
  p.b = p.b.map((v, k) => Math.round((v * (1 - poids) + d[k] * poids) * 1000) / 1000);
  p.n++; p.sig = sig;
  gtProfilSave(p);
  gtReajuster(items);
  return true;
}
function gtGouts(){
  const p = gtProfil();
  if(!p.n) return '';
  const g = p.b.map((v, k) => [GT_CLES[k], v]).filter(x => Math.abs(x[1]) >= 0.04).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3);
  return g.length ? g.map(x => (x[1] > 0 ? 'plus de ' : 'moins de ') + x[0]).join(', ') : 'pas encore de préférence nette';
}

// ---------- Rafales (photos presque identiques proches dans la galerie) ----------
function gtRafales(items){
  const p = items.map((_, i) => i);
  const racine = i => { while(p[i] !== i){ p[i] = p[p[i]]; i = p[i]; } return i; };
  for(let i = 0; i < items.length; i++) for(let j = i + 1; j < Math.min(items.length, i + 13); j++){
    if(!items[i].dh || !items[j].dh) continue;
    if(gtHam(items[i].dh, items[j].dh) <= 9 && gtDist(items[i].col, items[j].col) <= 0.1) p[racine(j)] = racine(i);
  }
  const g = {};
  items.forEach((it, i) => { (g[racine(i)] = g[racine(i)] || []).push(i); });
  let n = 0;
  Object.values(g).filter(m => m.length >= 2).forEach(m => {
    n++; const id = 'r' + n;
    const best = m.reduce((a, b) => items[b].s > items[a].s ? b : a, m[0]);
    m.forEach(i => { items[i].r = id; items[i].gagnant = i === best; items[i].taille = m.length; });
  });
}

// ---------- Lieux (même décor, dans l'ordre de la galerie) ----------
function gtMoy(vs){ const o = new Array(vs[0].length).fill(0); vs.forEach(v => v.forEach((x, k) => { o[k] += x / vs.length; })); return o; }
function gtLieux(items, T){
  T = T || 0.16;
  if(items.length < 4) return [];
  const segs = [];
  let cur = null;
  items.forEach((it, i) => {
    const recents = cur ? cur.idx.slice(-6).map(k => items[k].col) : null;
    if(!cur || gtDist(it.col, gtMoy(recents)) > T){ cur = { idx: [] }; segs.push(cur); }
    cur.idx.push(i);
  });
  // on regroupe les segments très proches, même s'ils ne se suivent pas (retour au même endroit)
  let fusion = true;
  while(fusion){
    fusion = false;
    const cs = segs.map(s => gtMoy(s.idx.map(k => items[k].col)));
    outer: for(let a = 0; a < segs.length; a++) for(let b = a + 1; b < segs.length; b++){
      if(gtDist(cs[a], cs[b]) < T * 0.6){ segs[a].idx = segs[a].idx.concat(segs[b].idx).sort((x, y) => x - y); segs.splice(b, 1); fusion = true; break outer; }
    }
  }
  // les tout petits groupes (moins de 3 photos) rejoignent le groupe le plus proche
  for(let again = true; again && segs.length > 1;){
    again = false;
    const pet = segs.findIndex(s => s.idx.length < 3);
    if(pet < 0) break;
    const c = gtMoy(segs[pet].idx.map(k => items[k].col));
    let best = -1, bd = 9;
    segs.forEach((s, k) => { if(k !== pet){ const d = gtDist(c, gtMoy(s.idx.map(q => items[q].col))); if(d < bd){ bd = d; best = k; } } });
    segs[best].idx = segs[best].idx.concat(segs[pet].idx).sort((x, y) => x - y); segs.splice(pet, 1); again = true;
  }
  segs.sort((a, b) => a.idx[0] - b.idx[0]);
  const lieux = segs.slice(0, 40).map((s, i) => ({ id: 'l' + (i + 1), nom: '' }));
  segs.forEach((s, i) => s.idx.forEach(k => { items[k].l = i < 40 ? 'l' + (i + 1) : ''; }));
  return lieux.length >= 2 ? lieux : (items.forEach(it => { it.l = ''; }), []);
}

// ---------- Étoiles proposées ----------
function gtEtoiles(items){
  const ok = items.filter(it => !it.r || it.gagnant);
  const n = Math.max(1, Math.min(80, Math.round(items.length * 0.25)));
  const tri = ok.slice().sort((a, b) => b.s - a.s).filter(it => it.s >= 40).slice(0, n);
  items.forEach(it => { it.e = 0; });
  tri.forEach(it => { it.e = 1; });
}

// ---------- Analyse d'une galerie ----------
function gtLancer(code, opts){ return gvtDansLaFile('gt:' + code, 'Tri des photos' + gvtNom(code), () => gtLancerReel(code, opts)); }
async function gtLancerReel(code, opts){
  opts = opts || {};
  const g = (typeof galList !== 'undefined' ? galList : []).find(x => x.code === code);
  GT.enCours = true; GT.stop = false; GT.code = code; GT.dossier = g ? g.dossier : '';
  let wake = null; try { if(navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch(e){}
  const maj = (t, p) => gvtBarre({ k: 'gt:' + code, titre: 'Tri des photos' + gvtNom(code), pct: Math.round(p), texte: t, boutons: [['Arrêter', 'GT.stop=true']] });
  maj('Préparation... Garde l\'application ouverte.', 1);
  const aSauver = [];
  try {
    maj('Chargement du module...', 2);
    await gtCharger();
    const q = '/api/admin/galeries/' + encodeURIComponent(code);
    const liste = ((await galApi(q + '/photos')).photos || []).filter(f => /\.(jpe?g|png|webp)$/i.test(f));
    if(!liste.length) throw new Error('Cette galerie n\'a pas encore de photos');
    let ancien = {}; try { ancien = (await galApi(q + '/tri')).photos || {}; } catch(e){}
    const items = []; let rates = 0;
    if(opts.zero) await gvmEffacer('gt', code);
    const deja = await gvmCharger('gt', code, GT_VER);
    await gvtSave('gt', code, { total: liste.length, faits: liste.filter(f => deja.has(f)).length });
    for(let i = 0; i < liste.length; i++){
      if(GT.stop) throw Object.assign(new Error('Arrêté'), { arret: true });
      maj(`Photo ${i + 1} sur ${liste.length}${deja.size ? ' (' + deja.size + ' déjà analysées, gardées)' : ''}. Garde l'application ouverte.`, 4 + Math.round(i / liste.length * 88));
      if(deja.has(liste[i])){ const c = deja.get(liste[i]); Object.assign(c, { l: '', r: '', e: 0, gagnant: false, taille: 0, s: c.s0 !== undefined ? c.s0 : c.s }); items.push(c); continue; }
      const it = { f: liste[i], s: 0, l: '', r: '', e: 0, col: null, dh: '' };
      try {
        const r = await fetch(galApiBase() + q + '/image/' + encodeURIComponent(liste[i]), { headers: { 'x-admin-password': galPwd } });
        if(!r.ok) throw new Error('lecture ' + r.status);
        const m = await gtMesurer(await r.blob());
        it.s = gtNoter(m); it.s0 = it.s; it.x = gtMesures(m).map(v => Math.round(v * 100)); it.col = m.col; it.dh = m.dh; it.info = { yeux: m.visages.length ? Math.round(100 * m.visages.reduce((a, v) => a + v.yeuxOuverts, 0) / m.visages.length) : null, sourire: m.visages.length ? Math.round(100 * Math.max(...m.visages.map(v => v.heureux))) : null, nett: Math.round(m.nett * 100) };
        aSauver.push([liste[i], JSON.parse(JSON.stringify(it))]);
      } catch(e){ rates++; it.col = new Array(72).fill(0.5); it.dh = ''; }
      items.push(it);
      if(aSauver.length >= 8){ await gvmSauver('gt', code, GT_VER, aSauver.splice(0)); await gvtSave('gt', code, { total: liste.length, faits: items.length - rates }); }
      await new Promise(r => setTimeout(r, 0));
    }
    if(rates > liste.length / 2) throw new Error('Impossible de lire les photos de cette galerie');
    if(aSauver.length) await gvmSauver('gt', code, GT_VER, aSauver.splice(0));
    await gvmNettoyer('gt', code, liste);
    maj('Regroupement des rafales et des lieux...', 95);
    gtReajuster(items);
    gtRafales(items);
    GT.lieux = gtLieux(items);
    // Les noms de lieux et les étoiles déjà choisis sont gardés pour les photos qui existaient déjà
    gtEtoiles(items);
    Object.keys(ancien).forEach(f => { const it = items.find(x => x.f === f); if(it && ancien[f] && ancien[f].e !== undefined ) it.e = ancien[f].e ? 1 : 0; });
    GT.items = items;
    await gtSauver(true);
    await gvtDel('gt', code); gvtBarre(null, 'gt:' + code);
    if(GVQ.n <= 1) gtOuvrir(code); else agToast('Tri terminé' + gvtNom(code) + ' : ouvre « Trier » pour le voir');
  } catch(e){
    gvtBarre(null, 'gt:' + code);
    if(aSauver.length) await gvmSauver('gt', code, GT_VER, aSauver.splice(0));   // ce qui est déjà analysé est gardé
    if(e.arret) await gvtDel('gt', code);
    if(!e.arret) alert('Tri impossible : ' + (e.message || e) + '\nCe qui est déjà analysé est gardé : tu pourras reprendre sans tout refaire.'); else agToast('Tri arrêté');
  } finally {
    GT.enCours = false; try { if(wake) wake.release(); } catch(e){}
  }
}
async function gtSauver(silence){
  const photos = {}; GT.items.forEach(it => { photos[it.f] = { s: it.s0 !== undefined ? it.s0 : it.s, l: it.l || '', r: it.r || '', e: it.e ? 1 : 0, x: it.x || undefined }; });
  if(!silence) gtApprendre(GT.items, GT.code);
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(GT.code) + '/tri', { method: 'PUT', json: { v: 1, lieux: GT.lieux, photos } }); if(!silence) agToast('Tri enregistré'); return true; }
  catch(e){ if(!silence) alert(e.message); return false; }
}

// ---------- Écran de choix : meilleures photos / par lieu ----------
async function gtOuvrir(code){
  if(GT.code !== code || !GT.items.length){
    GT.code = code;
    const g = (typeof galList !== 'undefined' ? galList : []).find(x => x.code === code); GT.dossier = g ? g.dossier : '';
    try {
      const t = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/tri');
      if(t.vide){ agToast('Pas encore de tri : lance l\'analyse d\'abord'); return; }
      GT.lieux = t.lieux || [];
      GT.items = Object.entries(t.photos).map(([f, e]) => ({ f, s: e.s, s0: e.s, x: e.x, l: e.l, r: e.r, e: e.e, gagnant: false, taille: 0 }));
      gtReajuster(GT.items);
      // rafales : le gagnant est la meilleure note du groupe
      const gr = {}; GT.items.forEach(it => { if(it.r) (gr[it.r] = gr[it.r] || []).push(it); });
      Object.values(gr).forEach(m => { const b = m.reduce((a, c) => c.s > a.s ? c : a, m[0]); m.forEach(it => { it.gagnant = it === b; it.taille = m.length; }); });
    } catch(e){ alert(e.message); return; }
  }
  gtDessiner();
}
function gtDessiner(){
  let el = document.getElementById('gtTri');
  const garder = el ? (el.querySelector('.gt-liste') || {}).scrollTop : 0;
  if(!el){ el = document.createElement('div'); el.id = 'gtTri'; el.className = 'gt-tri'; document.body.appendChild(el); document.body.style.overflow = 'hidden'; }
  const n = GT.items.length, et = GT.items.filter(x => x.e).length;
  const cell = it => `<div class="gt-c ${it.e ? 'on' : ''} ${it.r && !it.gagnant ? 'perd' : ''}">
      <img loading="lazy" src="${galPhotoUrl(GT.dossier, it.f, 'thumb')}" alt="" onclick="gtVoir('${agEsc(it.f)}')">
      <span class="gt-note" title="Note de 0 à 100">${it.s}</span>
      ${it.r ? `<span class="gt-raf">${it.gagnant ? 'Meilleure de ' + it.taille : 'Rafale'}</span>` : ''}
      <button type="button" class="gt-et" aria-label="Étoile" onclick="gtEtoile('${agEsc(it.f)}')">${it.e ? '★' : '☆'}</button></div>`;
  let corps;
  if(GT.tab === 'lieu' && GT.lieux.length){
    corps = GT.lieux.map((l, i) => {
      const m = GT.items.filter(x => x.l === l.id).sort((a, b) => b.s - a.s);
      return `<div class="gt-sec"><div class="gt-secbar"><input value="${agEsc(l.nom)}" placeholder="Lieu ${i + 1} (donne un nom)" maxlength="40" onchange="gtNomLieu('${l.id}',this.value)"><span>${m.length} photo${m.length > 1 ? 's' : ''}</span></div><div class="gt-grille">${m.map(cell).join('')}</div></div>`;
    }).join('');
  } else {
    const m = GT.items.slice().sort((a, b) => b.s - a.s);
    corps = `<div class="gt-grille">${m.map(cell).join('')}</div>`;
  }
  el.innerHTML = `<div class="gt-haut"><button class="gt-fermer" onclick="gtFermer()" aria-label="Fermer">×</button><b>Trier mes photos</b><span>${et} étoilée${et > 1 ? 's' : ''} sur ${n}</span></div>
    <div class="gt-aide">Les photos sont classées de la mieux notée à la moins bien notée. Les étoiles sont une proposition : touche l'étoile pour ajouter ou retirer. Touche une photo pour la voir en grand.</div>
    <div class="gt-onglets"><button class="${GT.tab === 'best' ? 'on' : ''}" onclick="GT.tab='best';gtDessiner()">Meilleures d'abord</button>${GT.lieux.length ? `<button class="${GT.tab === 'lieu' ? 'on' : ''}" onclick="GT.tab='lieu';gtDessiner()">Par lieu (${GT.lieux.length})</button>` : ''}
      <button onclick="gtToutes(0)">Tout décocher</button><button onclick="gtToutes(1)">Cocher le haut du classement</button></div>
    <div class="gt-liste">${corps}</div>
    <div class="gt-bas">
      <button class="btn-primary" ${et ? '' : 'disabled'} onclick="gtAppliquer('etoiles')">Mettre mes ${et} étoilées en haut</button>
      <button class="btn-secondary" ${GT.lieux.length ? '' : 'disabled'} onclick="gtAppliquer('lieux')">Ranger par lieu</button>
      <button class="btn-ghost" onclick="gtSauver()">Enregistrer mes étoiles</button></div>`;
  const l = el.querySelector('.gt-liste'); if(l && garder) l.scrollTop = garder;
}
function gtFermer(){ const el = document.getElementById('gtTri'); if(el) el.remove(); document.body.style.overflow = ''; gtVoirFermer(); }
function gtEtoile(f){ const it = GT.items.find(x => x.f === f); if(!it) return; it.e = it.e ? 0 : 1; gtDessiner(); }
function gtToutes(m){
  GT.items.forEach(it => { it.e = 0; });
  if(m){ const ok = GT.items.filter(x => !x.r || x.gagnant).sort((a, b) => b.s - a.s).filter(x => x.s >= 40).slice(0, Math.max(1, Math.min(80, Math.round(GT.items.length * 0.25)))); ok.forEach(x => { x.e = 1; }); }
  gtDessiner();
}
function gtNomLieu(id, nom){ const l = GT.lieux.find(x => x.id === id); if(l) l.nom = String(nom || '').trim().slice(0, 40); }

// ---------- Ordre d'affichage de la galerie ----------
async function gtAppliquer(mode){
  let ordre;
  const actuel = (typeof galOrder !== 'undefined' && galCurrent === GT.code && galOrder.length) ? galOrder.slice() : null;
  let base;
  try { base = actuel || (await galApi('/api/admin/galeries/' + encodeURIComponent(GT.code) + '/photos')).photos.filter(f => /\.(jpe?g|png|webp)$/i.test(f)); } catch(e){ alert(e.message); return; }
  const note = f => (GT.items.find(x => x.f === f) || { s: 0 }).s;
  if(mode === 'etoiles'){
    const et = new Set(GT.items.filter(x => x.e).map(x => x.f));
    const haut = base.filter(f => et.has(f)).sort((a, b) => note(b) - note(a));
    ordre = haut.concat(base.filter(f => !et.has(f)));
  } else {
    const idx = id => GT.lieux.findIndex(l => l.id === id);
    const lieu = f => { const it = GT.items.find(x => x.f === f); return it && it.l ? idx(it.l) : 999; };
    ordre = base.slice().sort((a, b) => (lieu(a) - lieu(b)) || (note(b) - note(a)));
  }
  const phrase = mode === 'etoiles' ? 'Mettre tes photos étoilées en haut de la galerie ? Le reste suit dans l\'ordre actuel.' : 'Ranger toute la galerie par lieu (les mieux notées d\'abord dans chaque lieu) ?';
  if(!await agConfirm(phrase + ' Tu pourras toujours changer l\'ordre à la main ensuite.')) return;
  try {
    await galApi('/api/admin/galeries/' + encodeURIComponent(GT.code) + '/photos/ordre', { method: 'PUT', json: { ordre } });
    gtApprendre(GT.items, GT.code);
    await gtSauver(true);
    if(typeof galOrder !== 'undefined' && galCurrent === GT.code){ galOrder = ordre.slice(); galOrderDirty = false; if(typeof galRenderPhotos === 'function') galRenderPhotos(); }
    agToast('Ordre de la galerie enregistré');
    gtFermer();
  } catch(e){ alert(e.message); }
}

// ---------- Photo en grand ----------
function gtVoir(f){
  gtVoirFermer();
  const v = document.createElement('div'); v.id = 'gtVue'; v.className = 'gt-vue';
  const it = GT.items.find(x => x.f === f);
  v.innerHTML = `<button class="gt-fermer" onclick="gtVoirFermer()" aria-label="Fermer">×</button><img src="${galPhotoUrl(GT.dossier, f, 'medium')}" alt=""><div class="gt-vinfo">Note ${it ? it.s : '?'} / 100${it && it.r ? ' · ' + (it.gagnant ? 'meilleure de la rafale' : 'rafale') : ''}</div>`;
  v.onclick = e => { if(e.target === v) gtVoirFermer(); };
  document.body.appendChild(v);
}
function gtVoirFermer(){ const v = document.getElementById('gtVue'); if(v) v.remove(); }

// ---------- Menu « Trier » d'une galerie ----------
async function gtMenu(code){
  let t = null; try { t = await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/tri'); } catch(e){}
  const vide = !t || t.vide;
  const nb = vide ? 0 : Object.keys(t.photos).length, et = vide ? 0 : Object.values(t.photos).filter(x => x.e).length;
  agSheet('gtMenu', `<h3>Trier les photos</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">${vide ? 'Je peux noter chaque photo (netteté, lumière, yeux, sourire, pose, cadrage), repérer les rafales et regrouper les photos par lieu. Toi, tu choisis ensuite lesquelles passent en haut.' : `${nb} photos notées · ${et} étoilée${et > 1 ? 's' : ''} · ${(t.lieux || []).length} lieu${(t.lieux || []).length > 1 ? 'x' : ''}`}</p>
    ${vide ? '' : `<button class="btn-primary" onclick="agCloseSheet('gtMenu');gtOuvrir('${agEsc(code)}')">Voir et choisir mes photos</button>`}
    <button class="${vide ? 'btn-primary' : 'btn-secondary'}" style="margin-top:8px" onclick="agCloseSheet('gtMenu');gtLancer('${agEsc(code)}')">${agIcon('refresh', 15)} ${vide ? 'Analyser les photos' : 'Actualiser (nouvelles photos seulement)'}</button>
    ${vide ? '' : `<button class="btn-ghost" style="width:100%;margin-top:8px" onclick="agCloseSheet('gtMenu');gtLancer('${agEsc(code)}',{zero:1})">Tout recommencer à zéro</button>`}
    ${vide ? '' : `<button class="btn-danger" style="width:100%;padding:12px;margin-top:8px" onclick="gtSupprimer('${agEsc(code)}')">Supprimer le tri</button>`}
    ${gtProfil().n ? `<p class="ag-hint">J'apprends tes goûts (${gtProfil().n} validation${gtProfil().n > 1 ? 's' : ''}) : tu aimes ${agEsc(gtGouts())}. <a href="#" onclick="gtOublier();return false">Oublier mes goûts</a></p>` : '<p class="ag-hint">Quand tu valides tes étoiles, j\'apprends ce que tu aimes (sourires, lumière, cadrage...) pour mieux proposer la prochaine fois.</p>'}
    <p class="ag-hint">Note : c'est une aide automatique, pas un juge. Elle repère les photos nettes, bien éclairées, bien cadrées, où les yeux sont ouverts, la tête droite et où les gens sourient. La décision reste la tienne. Les clients voient seulement le filtre par lieu.</p>`);
}
function gtOublier(){ try { localStorage.removeItem('gt_profil'); } catch(e){} agCloseSheet('gtMenu'); agToast('Goûts oubliés'); }
async function gtSupprimer(code){
  if(!await agConfirm('Supprimer le tri ? Les notes, étoiles et lieux seront effacés (l\'ordre des photos ne change pas).')) return;
  try { await galApi('/api/admin/galeries/' + encodeURIComponent(code) + '/tri', { method: 'DELETE' }); GT.items = []; GT.lieux = []; agCloseSheet('gtMenu'); agToast('Tri supprimé'); }
  catch(e){ alert(e.message); }
}

(function(){
  const st = document.createElement('style');
  st.textContent = `
.gt-tri{position:fixed;inset:0;z-index:9100;background:var(--bg,#000);color:var(--text,#fff);display:flex;flex-direction:column}
.gt-haut{display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 8px}
.gt-haut b{flex:1;font-size:16px}.gt-haut span{font-size:12px;opacity:.7}
.gt-fermer{width:40px;height:40px;border-radius:50%;border:0;background:rgba(128,128,128,.25);color:inherit;font-size:24px;line-height:1;cursor:pointer}
.gt-aide{padding:0 14px 8px;font-size:12px;opacity:.7}
.gt-onglets{display:flex;gap:6px;padding:0 14px 8px;overflow-x:auto;scrollbar-width:none}
.gt-onglets button{flex:none;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;border-radius:999px;padding:7px 12px;font:inherit;font-size:12px;cursor:pointer}
.gt-onglets button.on{background:var(--accent);color:var(--accent-contrast,#000);border-color:var(--accent)}
.gt-liste{flex:1;overflow-y:auto;padding:0 10px 10px}
.gt-grille{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.gt-c{position:relative;aspect-ratio:1;border-radius:10px;overflow:hidden;background:rgba(128,128,128,.2);border:2px solid transparent}
.gt-c.on{border-color:var(--accent)}.gt-c.perd{opacity:.5}
.gt-c img{width:100%;height:100%;object-fit:cover;display:block}
.gt-note{position:absolute;left:5px;bottom:5px;background:rgba(0,0,0,.65);color:#fff;border-radius:999px;padding:2px 7px;font-size:11px}
.gt-raf{position:absolute;left:5px;top:5px;background:rgba(0,0,0,.65);color:#fff;border-radius:6px;padding:2px 6px;font-size:10px}
.gt-et{position:absolute;right:3px;top:3px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#ffd45e;font-size:20px;line-height:1;cursor:pointer}
.gt-sec{margin-bottom:14px}.gt-secbar{display:flex;align-items:center;gap:8px;margin:6px 0}
.gt-secbar input{flex:1;margin:0;font-size:14px}.gt-secbar span{font-size:12px;opacity:.7;white-space:nowrap}
.gt-bas{display:flex;flex-direction:column;gap:6px;padding:10px 14px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(128,128,128,.25)}
.gt-bas button{width:100%}
.gt-vue{position:fixed;inset:0;z-index:9300;background:rgba(0,0,0,.95);display:flex;align-items:center;justify-content:center}
.gt-vue img{max-width:100%;max-height:100%;object-fit:contain}
.gt-vue .gt-fermer{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:14px;background:rgba(255,255,255,.2);color:#fff}
.gt-vinfo{position:absolute;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom,0px));text-align:center;color:#ddd;font-size:13px}
`;
  document.head.appendChild(st);
})();
