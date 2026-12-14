// ============================================================
// GALERIE-APERCU.JS - Aperçu en direct de la page du client (pendant la création et la modification)
// + choix libre de la photo de couverture (toutes les photos, pas seulement quelques-unes).
// Un petit téléphone montre : couleurs, titre, couverture, boutons, et la façon d'afficher les photos.
// Chargé par galerie.js. Dépend de GAL_THEMES / GAL_AFF / galOptsLire (galerie.js).
// ============================================================

const GAP = {};   // p -> { dossier, photos, cover }

function galApercuDonnees(p, dossier, photos, cover){ GAP[p] = { dossier: dossier || '', photos: photos || [], cover: cover || '' }; galApercuMaj(p); }

function galApercuInit(p){
  const box = document.getElementById(p + '_apercu'); if(!box) return;
  const racine = box.closest('.modal-wrap') || box.parentElement;
  const maj = () => setTimeout(() => galApercuMaj(p), 0);
  racine.addEventListener('click', maj);
  racine.addEventListener('input', maj);
  racine.addEventListener('change', maj);
  galApercuMaj(p);
}

function galApercuMaj(p){
  const box = document.getElementById(p + '_apercu'); if(!box) return;
  let o; try { o = galOptsLire(p); } catch(e){ return; }
  const th = GAL_THEMES.find(t => t[0] === o.theme) || GAL_THEMES[0];
  const bg = th[2], fg = th[3];
  const sombre = !['clair', 'creme', 'rose', 'vert'].includes(th[0]);
  const ligne = sombre ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)';
  const d = GAP[p] || { dossier: '', photos: [], cover: '' };
  const titre = (document.getElementById('galTitre')?.value || document.getElementById('galNom')?.value || document.getElementById('gaTitre')?.value || '').trim() || 'Titre de la galerie';
  const n = 9;
  const vraies = d.photos.length;
  const tuile = i => {
    if(vraies){ const f = d.photos[i % vraies]; return `<img src="${galPhotoUrl(d.dossier, f, 'thumb')}" alt="" loading="lazy">`; }
    const h = [28, 160, 200, 95, 330, 20, 270, 140, 60][i % 9];
    return `<span style="background:linear-gradient(${135 + i * 20}deg,hsl(${h},35%,${sombre ? 30 : 72}%),hsl(${h + 30},40%,${sombre ? 18 : 84}%))"></span>`;
  };
  const coverFile = d.cover || d.photos[0] || '';
  const cover = o.couvertureVisible ? `<div class="gap-cover">${coverFile ? `<img src="${galPhotoUrl(d.dossier, coverFile, 'medium')}" alt="">` : '<span></span>'}<div class="gap-voile"></div><div class="gap-ct"><b>${agEsc(titre)}</b><em>Voir les photos</em></div></div>` : '';
  const grille = ({
    mosaique: `<div class="gap-mos">${Array.from({ length: n }, (_, i) => `<div class="gap-t" style="aspect-ratio:${[3 / 4, 1, 4 / 3, 2 / 3, 1, 3 / 4, 4 / 3, 1, 2 / 3][i]}">${tuile(i)}</div>`).join('')}</div>`,
    grille: `<div class="gap-gri">${Array.from({ length: n }, (_, i) => `<div class="gap-t" style="aspect-ratio:1">${tuile(i)}</div>`).join('')}</div>`,
    grand: `<div class="gap-gr1">${Array.from({ length: 3 }, (_, i) => `<div class="gap-t" style="aspect-ratio:3/2">${tuile(i)}</div>`).join('')}</div>`,
    histoire: `<div class="gap-his">${Array.from({ length: 3 }, (_, i) => `<div class="gap-t" style="aspect-ratio:4/5">${tuile(i)}</div>`).join('')}</div>`
  })[o.affichage] || '';
  box.innerHTML = `<div class="gap-tel" style="background:${bg};color:${fg};--gl:${ligne}">
    <div class="gap-haut"><b>HENZO</b> STUDIO${o.compteur ? '<i>Expire dans 29 jours</i>' : ''}</div>
    ${cover}
    ${cover ? '' : `<div class="gap-tit">${agEsc(titre)}</div>`}
    ${o.accueil ? `<div class="gap-acc">${agEsc(o.accueil).slice(0, 90)}</div>` : ''}
    <div class="gap-btns">${o.telechargement ? '<span class="gap-b plein" style="background:' + fg + ';color:' + bg + '">Télécharger les photos</span>' : ''}${o.avis ? '<span class="gap-b">Donner mon avis</span>' : ''}</div>
    ${grille}
    ${o.fin ? `<div class="gap-acc">${agEsc(o.fin).slice(0, 90)}</div>` : ''}
  </div>
  <div class="ag-hint" style="text-align:center">${vraies ? 'Aperçu avec tes vraies photos.' : 'Aperçu : tes vraies photos apparaîtront après leur ajout.'}</div>`;
}

// ---------- Couverture : toutes les photos, un seul toucher ----------
function galCouvChoisir(btn, p){
  btn.parentElement.querySelectorAll('button').forEach(b => b.classList.remove('on'));
  btn.classList.add('on');
  btn.parentElement.dataset.v = btn.dataset.v;
  if(GAP[p]) GAP[p].cover = btn.dataset.v;
  galApercuMaj(p);
}
// Depuis l'onglet Photos : « Mettre en couverture » sur n'importe quelle photo
async function galSetCover(code, fichier){
  const g = galList.find(x => x.code === code); if(!g) return;
  const options = Object.assign({}, g.options || {}, { couverture: fichier, couvertureVisible: true });
  try {
    const r = await galApi('/api/admin/galeries/' + encodeURIComponent(code), { method: 'PUT', json: { options } });
    g.options = (r && r.options) || options;
    agToast('Photo de couverture choisie');
    if(typeof galRenderPhotos === 'function') galRenderPhotos();
  } catch(e){ agAlert(e.message); }
}

(function(){
  const st = document.createElement('style');
  st.textContent = `
.gal-apercu{margin:6px 0 10px}
.gap-tel{width:100%;max-width:290px;margin:0 auto;border-radius:24px;border:6px solid #1c1c1e;overflow:hidden;height:430px;overflow-y:auto;font-size:11px;box-shadow:0 8px 24px rgba(0,0,0,.3);scrollbar-width:none}
.gap-tel::-webkit-scrollbar{display:none}
.gap-haut{display:flex;align-items:center;gap:4px;padding:10px 12px;letter-spacing:.12em;font-size:10px;border-bottom:1px solid var(--gl)}
.gap-haut i{margin-left:auto;font-style:normal;letter-spacing:0;opacity:.7;font-size:9px}
.gap-tit{padding:14px 12px 4px;font-size:16px;font-weight:600}
.gap-acc{padding:4px 12px;opacity:.75}
.gap-btns{display:flex;flex-direction:column;gap:6px;padding:10px 12px}
.gap-b{display:block;text-align:center;padding:8px;border-radius:999px;border:1px solid var(--gl);font-size:10px}
.gap-cover{position:relative;height:150px;overflow:hidden}
.gap-cover img,.gap-cover>span{width:100%;height:100%;object-fit:cover;display:block;background:rgba(128,128,128,.3)}
.gap-voile{position:absolute;inset:0;background:linear-gradient(transparent 30%,rgba(0,0,0,.65))}
.gap-ct{position:absolute;left:12px;right:12px;bottom:10px;color:#fff}.gap-ct b{display:block;font-size:15px}.gap-ct em{font-style:normal;font-size:9px;opacity:.85}
.gap-t{overflow:hidden;border-radius:4px;background:rgba(128,128,128,.25)}
.gap-t img,.gap-t span{width:100%;height:100%;object-fit:cover;display:block}
.gap-mos{columns:3;column-gap:3px;padding:3px}.gap-mos .gap-t{margin-bottom:3px;break-inside:avoid}
.gap-gri{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;padding:3px}
.gap-gr1{display:flex;flex-direction:column;gap:6px;padding:6px}
.gap-his{display:flex;flex-direction:column;gap:22px;padding:18px 24px}.gap-his .gap-t{border-radius:2px}
.gal-couv-choix{display:grid!important;grid-template-columns:repeat(4,1fr);gap:6px;max-height:300px;overflow-y:auto!important}
.gal-couv-choix button{width:auto!important;height:auto!important;aspect-ratio:1}
.ag-gal-cover.choix{cursor:pointer}
.ag-gal-star{position:absolute;left:6px;top:6px;border:0;border-radius:999px;padding:4px 8px;font-size:10px;background:rgba(0,0,0,.6);color:#fff;cursor:pointer}
`;
  document.head.appendChild(st);
})();
