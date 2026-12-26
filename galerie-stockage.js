// Place restante, en haut de l'onglet Galerie (chargé par galerie.js).
// Se met à jour à l'ouverture, toutes les 30 secondes et après chaque envoi.
const GS = { data: null, message: '', occupe: false };
const gsTaille = o => o >= 1073741824 ? (o / 1073741824).toFixed(2).replace('.', ',') + ' Go' : Math.round(o / 1048576) + ' Mo';

function gsLigne(titre, x){
  if(!x) return '';
  if(x.erreur) return `<div class="gs-l"><div class="gs-t"><b>${titre}</b><span>mesure impossible</span></div></div>`;
  const pct = Math.min(100, x.octets / x.limite * 100), reste = Math.max(0, x.limite - x.octets);
  const niveau = pct >= 90 ? 'rouge' : pct >= 70 ? 'orange' : '';
  return `<div class="gs-l ${niveau}"><div class="gs-t"><b>${titre}</b><span>reste ${gsTaille(reste)}</span></div>
    <div class="gs-f"><i style="width:${Math.max(1, pct)}%"></i></div>
    <small>${gsTaille(x.octets)} utilisés sur ${gsTaille(x.limite)}${niveau === 'rouge' ? ' · presque plein : supprime d\'anciens fichiers' : ''}</small></div>`;
}
function gsDessiner(){
  const e = document.getElementById('galStockage'); if(!e) return;
  e.innerHTML = GS.data
    ? gsLigne('Photos des galeries', GS.data.galeries) + gsLigne('Vidéos et gros fichiers', GS.data.depot)
    : `<div class="gs-l"><small>${GS.message || 'Mesure du stockage...'}</small></div>`;
}
async function galStockageMaj(frais){
  gsDessiner();
  if(GS.occupe || !galPwd) return;
  GS.occupe = true;
  try {
    const d = await galApi('/api/admin/stockage' + (frais ? '?frais=1' : ''));
    if(!d || (!d.galeries && !d.depot)) throw new Error('vide');
    GS.data = d; GS.message = '';
  } catch(e){ GS.message = 'Le stockage s\'affichera après la mise à jour du serveur (Render).'; }
  GS.occupe = false; gsDessiner();
}
setInterval(() => { const e = document.getElementById('galStockage'); if(e && e.offsetParent && !document.hidden) galStockageMaj(); }, 30000);
(function(){
  const st = document.createElement('style');
  st.textContent = `
#galStockage{margin:0 0 12px;display:flex;flex-direction:column;gap:8px}
.gs-l{padding:10px 12px;border-radius:14px;background:rgba(128,128,128,.12)}
.gs-t{display:flex;justify-content:space-between;gap:8px;font-size:13px}
.gs-f{height:8px;border-radius:6px;background:rgba(128,128,128,.28);overflow:hidden;margin:7px 0 5px}
.gs-f i{display:block;height:100%;background:var(--accent,#9aa86a);transition:width .4s}
.gs-l small{display:block;font-size:11px;opacity:.7}
.gs-l.orange .gs-f i{background:#d9a400}.gs-l.rouge .gs-f i{background:#e5534b}.gs-l.rouge .gs-t span{color:#e5534b;font-weight:700}
`;
  document.head.appendChild(st);
  galStockageMaj();
})();
