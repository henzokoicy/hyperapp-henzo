// ============================================================
// GALERIE-PHOTOS.JS - Les photos d'une galerie (côté studio)
// ------------------------------------------------------------
//  - Toucher une photo : l'ouvrir en grand (glisser pour voir les autres, couverture, corbeille).
//  - Maintenir une photo puis glisser : changer sa place (l'ordre s'enregistre tout seul).
//  - Maintenir une photo sans bouger : lance la sélection ; ensuite un simple toucher coche / décoche.
//  - Photos sélectionnées : envoyer par lien (mini-galerie secrète), mettre en haut, copier vers une autre galerie,
//    mettre à la corbeille (30 jours pour changer d'avis).
//  - Plus de petite corbeille collée à chaque photo : on ne supprime plus par accident.
// Remplace galRenderPhotos() de galerie.js. Chargé par galerie.js.
// ============================================================

const GP = { sel: new Set(), mode: false, d: null, vue: null, sauve: null, ghost: null };
const GP_HOLD = 380;     // maintien (ms) avant de « soulever » une photo
const GP_MOUV = 9;       // déplacement (px) qui annule le maintien (c'est un défilement)

function gpSvgOk(){ return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>'; }
function gpGalerie(){ return galList.find(x => x.code === galCurrent); }
function gpSheet(id, html){ const el = agSheet(id, html); if(el) el.style.zIndex = 9600; return el; }
function gpScrollParent(el){
  for(let p = el && el.parentElement; p; p = p.parentElement){
    const o = getComputedStyle(p).overflowY;
    if((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 4) return p;
  }
  return null;
}

// ---------- Affichage de la grille ----------
function gpRendre(){
  const g = gpGalerie();
  const box = document.getElementById('galTabBody');
  if(!g || !box) return;
  const haut = window.scrollY;
  GP.sel.forEach(f => { if(!galOrder.includes(f)) GP.sel.delete(f); });
  if(!GP.sel.size && !GP.mode) GP.mode = false;
  const couv = (g.options || {}).couverture && galOrder.includes(g.options.couverture) ? g.options.couverture : galOrder[0];
  const nb = galOrder.length;
  const barre = `<div class="ag-gal-bar gp-bar"><span id="gpInfo"></span>
      <div id="gpBtns"></div></div>
    <div class="ag-hint gp-aide" id="gpAide"></div>`;
  const grille = nb ? `<div class="ag-gal-grid gp-grid" id="gpGrid">${galOrder.map((p, i) => `
    <div class="ag-gal-ph gp-t" data-f="${agEsc(p)}" data-i="${i}">
      <img loading="lazy" draggable="false" src="${galPhotoUrl(galDossier, p, 'thumb')}" alt="">
      ${p === couv ? '<span class="ag-gal-cover">Couverture</span>' : ''}
      <span class="gp-ck"></span>
    </div>`).join('')}</div>` : '<div class="ag-list"><div class="ag-empty">Pas encore de photos. Ajoute-les avec le bouton Photos.</div></div>';
  box.innerHTML = barre + grille + '<div class="gp-actions hidden" id="gpActions"></div>';
  const gr = document.getElementById('gpGrid');
  if(gr){
    gr.addEventListener('pointerdown', gpDown);
    gr.addEventListener('contextmenu', e => e.preventDefault());
  }
  gpMajSel();
  window.scrollTo(0, haut);
}

// Met à jour la sélection sans tout redessiner (on garde la position de défilement et le doigt en cours)
function gpMajSel(){
  const info = document.getElementById('gpInfo'), btns = document.getElementById('gpBtns'), aide = document.getElementById('gpAide'), act = document.getElementById('gpActions');
  if(!info) return;
  const n = GP.sel.size, nb = galOrder.length;
  document.querySelectorAll('#gpGrid .gp-t').forEach(t => {
    const on = GP.sel.has(t.dataset.f);
    t.classList.toggle('on', on);
    t.classList.toggle('mode', GP.mode);
    const ck = t.querySelector('.gp-ck'); if(ck) ck.innerHTML = on ? gpSvgOk() : '';
  });
  if(GP.mode){
    info.textContent = n ? `${n} sélectionnée${n > 1 ? 's' : ''}` : 'Touche les photos à choisir';
    btns.innerHTML = `<button class="btn-ghost" onclick="gpToutChoisir()">${n === nb ? 'Tout décocher' : 'Tout'}</button><button class="btn-ghost" onclick="gpFinSel()">Terminer</button>`;
    aide.textContent = 'Un simple toucher coche ou décoche une photo.';
  } else {
    info.textContent = `${nb} photo${nb > 1 ? 's' : ''}`;
    btns.innerHTML = `${nb ? `<button class="btn-ghost" onclick="gpDebutSel()">Sélectionner</button>` : ''}<button class="btn-ghost" onclick="gpLiens()">${agIcon('link', 15)} Liens</button><button class="btn-ghost" onclick="gpCorbeille()">${agIcon('trash', 15)} Corbeille</button>`;
    aide.textContent = nb ? 'Touche une photo pour l\'ouvrir. Maintiens-la puis glisse pour la déplacer, ou lâche pour sélectionner.' : '';
  }
  if(act){
    if(n){
      act.classList.remove('hidden');
      act.innerHTML = `<b>${n}</b><button onclick="gpPartager()">${agIcon('link', 15)} Envoyer</button><button onclick="gpEnHaut()">En haut</button><button onclick="gpCopier()">Copier vers</button><button class="gp-rouge" onclick="gpSupprimerSel()">${agIcon('trash', 15)} Supprimer</button>`;
    } else act.classList.add('hidden');
  }
}
function gpDebutSel(){ GP.mode = true; gpMajSel(); }
function gpFinSel(){ GP.mode = false; GP.sel.clear(); gpMajSel(); }
function gpToutChoisir(){ if(GP.sel.size === galOrder.length) GP.sel.clear(); else galOrder.forEach(f => GP.sel.add(f)); gpMajSel(); }
function gpBascule(f){ if(GP.sel.has(f)) GP.sel.delete(f); else GP.sel.add(f); gpMajSel(); }

// ---------- Gestes : toucher, maintenir, glisser ----------
function gpDown(e){
  if(e.button > 0 || GP.d) return;
  const t = e.target.closest('.gp-t'); if(!t) return;
  const D = { t, id: e.pointerId, x: e.clientX, y: e.clientY, armed: false, drag: false, timer: null, sp: gpScrollParent(t) };
  D.timer = setTimeout(() => gpArmer(D), GP_HOLD);
  GP.d = D;
  window.addEventListener('pointermove', gpMove);
  window.addEventListener('pointerup', gpUp);
  window.addEventListener('pointercancel', gpAnnuler);
}
function gpArmer(D){
  if(GP.d !== D) return;
  D.armed = true; D.t.classList.add('gp-lift');
  try { if(navigator.vibrate) navigator.vibrate(14); } catch(e){}
}
function gpFinGeste(){
  const D = GP.d; if(!D) return null;
  clearTimeout(D.timer); GP.d = null;
  window.removeEventListener('pointermove', gpMove); window.removeEventListener('pointerup', gpUp); window.removeEventListener('pointercancel', gpAnnuler);
  D.t.classList.remove('gp-lift');
  return D;
}
function gpMove(e){
  const D = GP.d; if(!D || e.pointerId !== D.id) return;
  const dx = e.clientX - D.x, dy = e.clientY - D.y;
  if(!D.armed){ if(Math.hypot(dx, dy) > GP_MOUV){ gpFinGeste(); } return; }   // le doigt a bougé avant le maintien : c'est un défilement
  e.preventDefault();
  if(!D.drag && Math.hypot(dx, dy) > GP_MOUV) gpDebutGlisse(D, e);
  if(D.drag) gpGlisse(D, e);
}
// Pendant un glisser, la page ne doit pas défiler sous le doigt
document.addEventListener('touchmove', e => { if(GP.d && GP.d.armed && e.cancelable) e.preventDefault(); }, { passive: false });

function gpDebutGlisse(D){
  D.drag = true;
  const r = D.t.getBoundingClientRect();
  const gh = D.t.cloneNode(true); gh.className = 'ag-gal-ph gp-ghost'; gh.style.width = r.width + 'px'; gh.style.height = r.height + 'px';
  document.body.appendChild(gh); GP.ghost = gh;
  D.dx = D.x - r.left; D.dy = D.y - r.top;
  D.t.classList.add('gp-trou');
  gpBoucleScroll(D);
}
function gpGlisse(D, e){
  D.px = e.clientX; D.py = e.clientY;
  const gh = GP.ghost; if(gh) gh.style.transform = `translate(${e.clientX - D.dx}px,${e.clientY - D.dy}px) scale(1.06)`;
  const cible = document.elementFromPoint(e.clientX, e.clientY);
  const t = cible && cible.closest ? cible.closest('.gp-t') : null;
  if(t && t !== D.t && t.parentElement === D.t.parentElement){
    const tous = [...D.t.parentElement.children];
    if(tous.indexOf(D.t) < tous.indexOf(t)) t.after(D.t); else t.before(D.t);
  }
}
function gpBoucleScroll(D){
  const pas = () => {
    if(GP.d !== D || !D.drag) return;
    const h = window.innerHeight;
    let v = 0;
    if(D.py !== undefined){ if(D.py < 110) v = -Math.ceil((110 - D.py) / 6); else if(D.py > h - 110) v = Math.ceil((D.py - (h - 110)) / 6); }
    if(v){ if(D.sp) D.sp.scrollTop += v; else window.scrollBy(0, v); }
    requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}
function gpUp(e){
  const D0 = GP.d; if(!D0 || e.pointerId !== D0.id) return;
  const D = gpFinGeste();
  if(GP.ghost){ GP.ghost.remove(); GP.ghost = null; }
  D.t.classList.remove('gp-trou');
  const f = D.t.dataset.f;
  if(D.drag){ gpFinGlisse(D); return; }
  if(D.armed){ GP.mode = true; GP.sel.add(f); gpMajSel(); return; }        // maintenu sans bouger : on sélectionne
  if(GP.mode) gpBascule(f); else gpVue(galOrder.indexOf(f));                // simple toucher
}
function gpAnnuler(){ const D = gpFinGeste(); if(!D) return; if(GP.ghost){ GP.ghost.remove(); GP.ghost = null; } D.t.classList.remove('gp-trou'); if(D.drag) gpFinGlisse(D); }
function gpFinGlisse(D){
  const ordre = [...document.querySelectorAll('#gpGrid .gp-t')].map(t => t.dataset.f);
  if(ordre.length === galOrder.length && ordre.some((f, i) => f !== galOrder[i])){
    galOrder = ordre; galOrderDirty = true;
    document.querySelectorAll('#gpGrid .gp-t').forEach((t, i) => { t.dataset.i = i; });
    gpSauverOrdre();
  }
}
// L'ordre est enregistré tout seul, un instant après le dernier déplacement
function gpSauverOrdre(){
  clearTimeout(GP.sauve);
  GP.sauve = setTimeout(async () => {
    try {
      await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/photos/ordre`, { method: 'PUT', json: { ordre: galOrder } });
      galOrderDirty = false; agToast('Ordre enregistré');
      const g = gpGalerie(); if(g && !(g.options || {}).couverture) gpRendre();       // la 1re photo = couverture
    } catch(e){ agToast('Ordre non enregistré : ' + e.message); }
  }, 500);
}

// ---------- Photo en grand ----------
function gpVue(i){
  if(i < 0 || !galOrder.length) return;
  GP.vue = { i: Math.min(i, galOrder.length - 1) };
  let v = document.getElementById('gpVue');
  if(!v){ v = document.createElement('div'); v.id = 'gpVue'; v.className = 'gp-vue'; document.body.appendChild(v); document.body.style.overflow = 'hidden'; }
  gpVueDessiner();
}
function gpVueDessiner(){
  const v = document.getElementById('gpVue'); if(!v || !GP.vue) return;
  const g = gpGalerie(), i = GP.vue.i, f = galOrder[i];
  const couv = (g && (g.options || {}).couverture && galOrder.includes(g.options.couverture)) ? g.options.couverture : galOrder[0];
  v.innerHTML = `<div class="gp-vh"><button class="gp-vx" aria-label="Fermer" onclick="gpVueFermer()">×</button><span>${i + 1} / ${galOrder.length}</span></div>
    <div class="gp-vi" id="gpVi"><img id="gpVimg" alt="" draggable="false" src="${galPhotoUrl(galDossier, f, 'medium')}"></div>
    ${i > 0 ? `<button class="gp-nav gp-g" aria-label="Précédente" onclick="gpVueAller(-1)">${agIcon('chev', 22)}</button>` : ''}
    ${i < galOrder.length - 1 ? `<button class="gp-nav gp-d" aria-label="Suivante" onclick="gpVueAller(1)">${agIcon('chev', 22)}</button>` : ''}
    <div class="gp-vb">
      <button ${f === couv ? 'disabled' : ''} onclick="gpVueCouv()">${f === couv ? 'Couverture' : 'Mettre en couverture'}</button>
      <button onclick="gpVueEnvoyer()">${agIcon('link', 15)} Envoyer</button>
      <button class="gp-rouge" onclick="gpVueSupprimer()">${agIcon('trash', 15)} Corbeille</button>
    </div>`;
  // photos voisines chargées d'avance
  [i - 1, i + 1].forEach(j => { if(galOrder[j]){ const im = new Image(); im.src = galPhotoUrl(galDossier, galOrder[j], 'medium'); } });
  const z = document.getElementById('gpVi');
  let x0 = null, y0 = null;
  z.onpointerdown = e => { x0 = e.clientX; y0 = e.clientY; };
  z.onpointerup = e => {
    if(x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if(Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) gpVueAller(dx < 0 ? 1 : -1);
    else if(Math.abs(dx) < 8 && Math.abs(dy) < 8) v.classList.toggle('gp-nu');       // toucher : cache / montre les boutons
  };
}
function gpVueAller(d){ if(!GP.vue) return; const j = GP.vue.i + d; if(j < 0 || j >= galOrder.length) return; GP.vue.i = j; gpVueDessiner(); }
function gpVueFermer(){ const v = document.getElementById('gpVue'); if(v) v.remove(); document.body.style.overflow = ''; GP.vue = null; }
document.addEventListener('keydown', e => {
  if(!GP.vue) return;
  if(e.key === 'ArrowRight') gpVueAller(1); else if(e.key === 'ArrowLeft') gpVueAller(-1); else if(e.key === 'Escape') gpVueFermer();
});
async function gpVueCouv(){ const f = galOrder[GP.vue.i]; await galSetCover(galCurrent, f); gpVueDessiner(); }
function gpVueEnvoyer(){ GP.sel = new Set([galOrder[GP.vue.i]]); gpPartager(); }
async function gpVueSupprimer(){
  const f = galOrder[GP.vue.i];
  if(!await agConfirm('Mettre cette photo à la corbeille ? Tu pourras la récupérer pendant 30 jours.')) return;
  const ok = await gpALaCorbeille([f]);
  if(!ok) return;
  if(!galOrder.length){ gpVueFermer(); return; }
  GP.vue.i = Math.min(GP.vue.i, galOrder.length - 1);
  gpVueDessiner();
}

// ---------- Corbeille ----------
// Déplace des photos dans la corbeille (par petits paquets) puis les retire de la liste.
async function gpALaCorbeille(fichiers){
  const q = `/api/admin/galeries/${encodeURIComponent(galCurrent)}/corbeille/deplacer`;
  const faites = [], erreurs = [];
  agToast('Déplacement vers la corbeille...');
  try {
    for(let i = 0; i < fichiers.length; i += 5){
      const r = await galApi(q, { method: 'POST', json: { fichiers: fichiers.slice(i, i + 5) } });
      faites.push(...(r.deplacees || [])); erreurs.push(...(r.erreurs || []));
    }
  } catch(e){ alert(e.message); }
  if(faites.length){
    galOrder = galOrder.filter(f => !faites.includes(f)); faites.forEach(f => GP.sel.delete(f));
    const g = gpGalerie(); if(g){ g.nbPhotos = galOrder.length; const nb = document.getElementById('galNb'); if(nb) nb.textContent = galOrder.length; }
    if(!GP.sel.size) GP.mode = false;
    gpRendre();
    agToast(`${faites.length} photo${faites.length > 1 ? 's' : ''} à la corbeille (30 jours pour les récupérer)`);
  }
  if(erreurs.length) alert(`${erreurs.length} photo${erreurs.length > 1 ? 's' : ''} n'ont pas pu être déplacées. Rien n'est perdu : réessaie.`);
  return faites.length > 0;
}
async function gpSupprimerSel(){
  const n = GP.sel.size; if(!n) return;
  if(!await agConfirm(`Mettre ${n} photo${n > 1 ? 's' : ''} à la corbeille ? Tu pourras les récupérer pendant 30 jours.`)) return;
  await gpALaCorbeille([...GP.sel]);
}
async function gpCorbeille(){
  let r; try { r = await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/corbeille`); } catch(e){ alert(e.message); return; }
  const items = r.items || []; GP.corb = { items, dossier: r.dossier, sel: new Set() };
  gpCorbeilleDessiner();
}
function gpCorbeilleDessiner(){
  const C = GP.corb; if(!C) return;
  const n = C.sel.size;
  gpSheet('gpCorb', `<h3>Corbeille</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">${C.items.length ? 'Les photos restent ici 30 jours, puis sont effacées pour de bon. Coche celles à remettre dans la galerie.' : 'La corbeille est vide.'}</p>
    ${C.items.length ? `<div class="ag-gal-grid gp-cgrid">${C.items.map(it => `
      <div class="ag-gal-ph gp-ct ${C.sel.has(it.f) ? 'on' : ''}" onclick="gpCorbCoche('${agEsc(it.f)}')">
        <img loading="lazy" src="${galPhotoUrl(C.dossier, it.f, 'thumb')}" alt="">
        <span class="gp-jours">${it.reste} j</span><span class="gp-ck">${C.sel.has(it.f) ? gpSvgOk() : ''}</span></div>`).join('')}</div>
      <button class="btn-primary" style="margin-top:12px" ${n ? '' : 'disabled'} onclick="gpRestaurer()">Remettre ${n || ''} photo${n > 1 ? 's' : ''} dans la galerie</button>
      <button class="btn-danger" style="width:100%;padding:12px;margin-top:8px" onclick="gpViderCorbeille()">Vider la corbeille</button>` : ''}`);
}
function gpCorbCoche(f){ const s = GP.corb.sel; if(s.has(f)) s.delete(f); else s.add(f); gpCorbeilleDessiner(); }
async function gpRestaurer(){
  const C = GP.corb; if(!C || !C.sel.size) return;
  try {
    const r = await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/corbeille/restaurer`, { method: 'POST', json: { fichiers: [...C.sel] } });
    agCloseSheet('gpCorb'); agToast(`${(r.restaurees || []).length} photo${(r.restaurees || []).length > 1 ? 's' : ''} remise${(r.restaurees || []).length > 1 ? 's' : ''} dans la galerie`);
    galShowTab('photos');
  } catch(e){ alert(e.message); }
}
async function gpViderCorbeille(){
  if(!await agConfirm('Vider la corbeille ? Les photos seront effacées pour de bon, impossible de les récupérer.')) return;
  try { await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/corbeille`, { method: 'DELETE' }); agCloseSheet('gpCorb'); agToast('Corbeille vidée'); }
  catch(e){ alert(e.message); }
}

// ---------- Mettre en haut / copier vers une autre galerie ----------
async function gpEnHaut(){
  const choisies = galOrder.filter(f => GP.sel.has(f));
  if(!choisies.length) return;
  const nouvel = choisies.concat(galOrder.filter(f => !GP.sel.has(f)));
  try {
    await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/photos/ordre`, { method: 'PUT', json: { ordre: nouvel } });
    galOrder = nouvel; galOrderDirty = false; GP.sel.clear(); GP.mode = false; gpRendre();
    agToast(`${choisies.length} photo${choisies.length > 1 ? 's' : ''} en haut de la galerie`);
  } catch(e){ alert(e.message); }
}
function gpCopier(){
  if(!GP.sel.size) return;
  const autres = galList.filter(x => x.code !== galCurrent);
  if(!autres.length){ agToast('Il n\'y a pas d\'autre galerie'); return; }
  gpSheet('gpCopie', `<h3>Copier ${GP.sel.size} photo${GP.sel.size > 1 ? 's' : ''} vers...</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">Les photos restent aussi dans cette galerie.</p>
    <div class="ag-list">${autres.map(x => `<button class="ag-row gp-dest" onclick="gpCopierVers('${agEsc(x.code)}')"><b>${agEsc(galTitre(x) || x.code)}</b><span class="ag-hint">${x.nbPhotos || 0} photo${(x.nbPhotos || 0) > 1 ? 's' : ''}</span></button>`).join('')}</div>`);
}
async function gpCopierVers(code){
  const fichiers = galOrder.filter(f => GP.sel.has(f));
  agCloseSheet('gpCopie'); agToast('Copie en cours...');
  try {
    let n = 0, err = 0;
    for(let i = 0; i < fichiers.length; i += 5){
      const r = await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/copier`, { method: 'POST', json: { vers: code, fichiers: fichiers.slice(i, i + 5) } });
      n += r.copiees || 0; err += (r.erreurs || []).length;
    }
    const d = galList.find(x => x.code === code); if(d) d.nbPhotos = (d.nbPhotos || 0) + n;
    GP.sel.clear(); GP.mode = false; gpMajSel();
    agToast(err ? `${n} copiée${n > 1 ? 's' : ''}, ${err} en échec` : `${n} photo${n > 1 ? 's' : ''} copiée${n > 1 ? 's' : ''}`);
  } catch(e){ alert(e.message); }
}

// ---------- Envoyer par lien ----------
function gpPartager(){
  const n = GP.sel.size; if(!n) return;
  const g = gpGalerie();
  gpSheet('gpPart', `<h3>Envoyer ${n} photo${n > 1 ? 's' : ''} par lien</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">La personne ne voit que ces photos, pas le reste de la galerie. Pas de mot de passe : le lien est secret et impossible à deviner.</p>
    <label>Nom du lien (la personne le voit)</label>
    <input id="gpNom" maxlength="60" value="${agEsc(g ? (galTitre(g) || '') : '')}" placeholder="Ex : Photos pour la famille">
    <label>Le lien reste valable</label>
    <div class="ag-pills" id="gpJours"><button type="button" data-v="7" onclick="agPick(this)">7 jours</button><button type="button" data-v="30" class="on" onclick="agPick(this)">30 jours</button><button type="button" data-v="0" onclick="agPick(this)">Sans fin</button></div>
    <label>Téléchargement</label>
    <div class="ag-pills" id="gpDl"><button type="button" data-v="0" class="on" onclick="agPick(this)">Regarder seulement</button><button type="button" data-v="1" onclick="agPick(this)">Peut télécharger</button></div>
    <button class="btn-primary" style="margin-top:14px" id="gpPartBtn" onclick="gpCreerLien()">Créer le lien</button>`);
}
async function gpCreerLien(){
  const photos = galOrder.filter(f => GP.sel.has(f));
  const btn = document.getElementById('gpPartBtn'); if(btn){ btn.disabled = true; btn.textContent = 'Création...'; }
  const nom = (document.getElementById('gpNom')?.value || '').trim();
  const jours = +(document.querySelector('#gpJours button.on')?.dataset.v || 30);
  const dl = document.querySelector('#gpDl button.on')?.dataset.v === '1';
  try {
    const r = await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/partages`, { method: 'POST', json: { photos, nom, jours, dl } });
    agCloseSheet('gpPart');
    GP.sel.clear(); GP.mode = false; gpMajSel();
    gpLienPret(r.url, r.nb, nom, r.expire);
  } catch(e){ if(btn){ btn.disabled = false; btn.textContent = 'Créer le lien'; } alert(e.message); }
}
function gpDateFin(expire){ return expire ? 'valable jusqu\'au ' + new Date(expire).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : 'sans date de fin'; }
function gpLienPret(url, nb, nom, expire){
  GP.url = url; GP.nomLien = nom || 'Photos';
  gpSheet('gpPret', `<h3>Lien prêt</h3>
    <p class="ag-hint" style="margin:-4px 0 10px">${nb} photo${nb > 1 ? 's' : ''}, ${gpDateFin(expire)}.</p>
    <input id="gpUrl" readonly value="${agEsc(url)}" onclick="this.select()">
    <button class="btn-primary" style="margin-top:12px" onclick="gpEnvoyerLien()">Partager...</button>
    <button class="btn-secondary" style="margin-top:8px" onclick="gpCopierLien()">${agIcon('copy', 15)} Copier le lien</button>`);
}
async function gpEnvoyerLien(url, nom){
  url = typeof url === 'string' ? url : GP.url; nom = typeof nom === 'string' ? nom : GP.nomLien;
  if(navigator.share){ try { await navigator.share({ title: nom, text: nom + ' :', url }); return; } catch(e){ if(e && e.name === 'AbortError') return; } }
  gpCopierLien(url);
}
async function gpCopierLien(url){
  url = typeof url === 'string' ? url : GP.url;
  try { await navigator.clipboard.writeText(url); agToast('Lien copié'); }
  catch(e){ const i = document.getElementById('gpUrl'); if(i){ i.select(); } agToast('Sélectionne le lien puis copie-le'); }
}

// ---------- Liens déjà envoyés ----------
async function gpLiens(){
  let r; try { r = await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/partages`); } catch(e){ alert(e.message); return; }
  GP.liens = r.liens || [];
  gpSheet('gpLiens', `<h3>Liens envoyés</h3>
    ${GP.liens.length ? `<p class="ag-hint" style="margin:-4px 0 10px">Tu peux arrêter un lien quand tu veux : il ne marche plus tout de suite.</p>
    <div class="ag-list">${GP.liens.map((l, i) => `<div class="gp-lien ${l.valide ? '' : 'fini'}"><div><b>${agEsc(l.nom || 'Sans nom')}</b>
        <div class="ag-hint">${l.nb} photo${l.nb > 1 ? 's' : ''} · ${l.valide ? gpDateFin(l.expire) : 'expiré'} · ${l.dl ? 'téléchargement permis' : 'regarder seulement'}</div></div>
      <div class="gp-lbtn">${l.valide ? `<button class="btn-ghost" onclick="gpEnvoyerLien(GP.liens[${i}].url, GP.liens[${i}].nom)">Partager</button>` : ''}<button class="btn-ghost gp-rouge" onclick="gpArreterLien(${i})">Arrêter</button></div></div>`).join('')}</div>`
      : '<p class="ag-hint">Aucun lien pour le moment. Sélectionne des photos puis touche Envoyer.</p>'}`);
}
async function gpArreterLien(i){
  const l = GP.liens[i]; if(!l) return;
  if(!await agConfirm(`Arrêter le lien « ${l.nom || 'Sans nom'} » ? La personne ne pourra plus voir les photos.`)) return;
  try { await galApi(`/api/admin/galeries/${encodeURIComponent(galCurrent)}/partages/${encodeURIComponent(l.id)}`, { method: 'DELETE' }); agToast('Lien arrêté'); gpLiens(); }
  catch(e){ alert(e.message); }
}

// ---------- Branchement : cette grille remplace l'ancienne ----------
galRenderPhotos = gpRendre;
(function(){
  const st = document.createElement('style');
  st.textContent = `
.gp-grid{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.gp-t{touch-action:pan-y;cursor:pointer;transition:transform .15s,opacity .15s}
.gp-t.gp-lift{transform:scale(1.06);box-shadow:0 8px 24px rgba(0,0,0,.45);z-index:2}
.gp-t.gp-trou{opacity:.3;transform:none}
.gp-t.on{outline:3px solid var(--accent,#c9a96a);outline-offset:-3px}
.gp-ck{position:absolute;top:6px;left:6px;width:24px;height:24px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(0,0,0,.35);color:#fff;display:none;place-items:center}
.gp-t.mode .gp-ck,.gp-ct .gp-ck{display:grid}
.gp-t.on .gp-ck,.gp-ct.on .gp-ck{background:var(--accent,#c9a96a);color:#111;border-color:var(--accent,#c9a96a)}
.gp-ghost{position:fixed;left:0;top:0;z-index:9700;pointer-events:none;opacity:.9;box-shadow:0 14px 34px rgba(0,0,0,.55)}
.gp-aide{margin:-4px 2px 10px}
.gp-actions{position:sticky;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:50;display:flex;gap:6px;align-items:center;margin:12px 0 0;padding:8px 10px;border-radius:16px;background:var(--card,#1c1c1e);border:1px solid var(--border,rgba(128,128,128,.3));box-shadow:0 8px 28px rgba(0,0,0,.4)}
.gp-actions b{min-width:24px;text-align:center}
.gp-actions button{flex:1;margin:0;padding:9px 6px;font-size:12.5px;border-radius:11px;border:1px solid var(--border,rgba(128,128,128,.3));background:transparent;color:inherit;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:5px}
.gp-rouge{color:#ff6b6b!important}
.gp-vue{position:fixed;inset:0;z-index:9400;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}
.gp-vh{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px;background:linear-gradient(rgba(0,0,0,.7),transparent);z-index:2}
.gp-vx{width:40px;height:40px;border-radius:50%;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:24px;line-height:1;padding:0;margin:0}
.gp-vi{width:100%;height:100%;display:flex;align-items:center;justify-content:center;touch-action:pan-y}
.gp-vi img{max-width:100%;max-height:100%;object-fit:contain;user-select:none}
.gp-nav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:none;background:rgba(255,255,255,.15);color:#fff;padding:0;margin:0;display:grid;place-items:center;z-index:2}
.gp-g{left:8px}.gp-g .ag-i{transform:rotate(180deg)}.gp-d{right:8px}
.gp-vb{position:absolute;left:0;right:0;bottom:0;display:flex;gap:8px;justify-content:center;padding:12px 12px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(transparent,rgba(0,0,0,.75));z-index:2}
.gp-vb button{margin:0;padding:10px 14px;font-size:13px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:rgba(0,0,0,.4);color:#fff;font-family:inherit;display:inline-flex;align-items:center;gap:6px}
.gp-vb button:disabled{opacity:.5}
.gp-vue.gp-nu .gp-vh,.gp-vue.gp-nu .gp-vb,.gp-vue.gp-nu .gp-nav{opacity:0;pointer-events:none}
.gp-jours{position:absolute;right:6px;bottom:6px;font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:7px;background:rgba(0,0,0,.65);color:#fff}
.gp-ct{cursor:pointer}
.gp-cgrid{max-height:46vh;overflow:auto}
.gp-lien{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border,rgba(128,128,128,.2))}
.gp-lien.fini{opacity:.55}
.gp-lbtn{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp-lbtn button{margin:0;padding:7px 10px;font-size:12.5px;width:auto}
.gp-dest{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;padding:12px 4px;border:none;border-bottom:1px solid var(--border,rgba(128,128,128,.2));background:transparent;color:inherit;font-family:inherit}
`;
  document.head.appendChild(st);
})();
