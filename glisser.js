// ============================================================
// GLISSER.JS - Déplacer les choses en glissant, partout dans l'app.
// On MAINTIENT une ligne un instant (le téléphone vibre), puis on la fait glisser
// là où on veut, et on lâche. Les boutons monter / descendre restent disponibles.
// Marche sur : liste et éléments d'un kit, lignes d'une checklist, et toute liste
// qui a des boutons « Monter » / « Descendre » (Prix, Journée, Studio, IA...).
// ============================================================
(function(){
'use strict';
if(window.__glisser) return; window.__glisser = true;

const ATTENTE = 380, BOUGE = 10, TRANSFERT = 1500; // 380 ms : on soulève la ligne (pour la remonter / descendre) ; 1,5 s sans bouger : on peut la mettre DANS un autre objet
const lab = b => ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.textContent || '')).trim();
const estHaut = b => /^\s*monter/i.test(lab(b)) || /monter la/i.test(lab(b));
const estBas = b => /^\s*descendre/i.test(lab(b)) || /descendre la/i.test(lab(b));
const enfants = el => Array.from(el.children);

// ---------- Règles : quelle ligne, quelles voisines, comment déplacer ----------
const REGLES = [
  { // liste des objets d'un kit
    trouve: t => { const r = t.closest && t.closest('#prKList .kl-row'); if(!r || (window.PR && PR.kq && PR.kq.trim())) return null; return { row: r, pairs: Array.from(document.querySelectorAll('#prKList .kl-row')) }; },
    deplace: (row, de, vers) => { if(typeof window.prKitReorder === 'function') window.prKitReorder(de, vers); },
    transfert: { mode: 'lignes', depose: (row, idx, cle) => { if(typeof window.prKDepose === 'function') window.prKDepose(idx, -1, cle); } }
  },
  { // éléments dedans, dans l'écran d'un objet
    trouve: t => { const r = t.closest && t.closest('#prKObj .kd-sub'); if(!r) return null; return { row: r, pairs: Array.from(document.querySelectorAll('#prKObj .kd-sub')) }; },
    deplace: (row, de, vers) => { if(window.PR && PR.kv && typeof window.prSousReorder === 'function') window.prSousReorder(PR.kv.k, de, vers); },
    transfert: { mode: 'panneau', liste: (row, idx) => (window.PR && PR.kv && typeof window.prKDestListe === 'function') ? prKDestListe(PR.kv.k, idx) : [], depose: (row, idx, cle) => { if(window.PR && PR.kv && typeof window.prKDepose === 'function') window.prKDepose(PR.kv.k, idx, cle); } }
  },
  { // lignes d'une checklist (dans leur groupe)
    trouve: t => {
      const r = t.closest && t.closest('#prVueIn .ck-it[data-iid]'); if(!r || r.querySelector('.ck-mq') || r.classList.contains('ck-comp')) return null;
      if(t.closest('input, textarea, .ck-act')) return null;
      const sous = r.classList.contains('ck-sous'), sid = r.dataset.sur || '';
      // les voisines : même groupe (entre deux en-têtes), et pour un élément dedans : le même objet
      let a = r; while(a.previousElementSibling && !a.previousElementSibling.classList.contains('ck-grp')) a = a.previousElementSibling;
      const grp = []; for(let x = a; x && !x.classList.contains('ck-grp'); x = x.nextElementSibling){ if(x.classList.contains('ck-it')) grp.push(x); }
      const pairs = grp.filter(x => !x.classList.contains('ck-comp') && (sous ? (x.classList.contains('ck-sous') && x.dataset.sur === sid) : !x.classList.contains('ck-sous')));
      return pairs.length > 1 ? { row: r, pairs } : null;
    },
    deplace: (row, de, vers) => { const pid = Number(document.getElementById('prVueIn').dataset.pid || 0), d = vers > de ? 1 : -1; for(let i = 0; i < Math.abs(vers - de); i++){ if(typeof window.prMonter === 'function') window.prMonter(pid, row.dataset.iid, d); } }
  },
  { // toute autre liste avec des boutons Monter / Descendre
    trouve: t => {
      for(let a = t; a && a !== document.body; a = a.parentElement){
        const p = a.parentElement; if(!p) break;
        const freres = enfants(p).filter(f => Array.from(f.querySelectorAll('button')).some(estHaut) && Array.from(f.querySelectorAll('button')).some(estBas));
        if(freres.length > 1 && freres.includes(a)) return { row: a, pairs: freres, generique: true };
      }
      return null;
    },
    deplace: (row, de, vers, pairs, cheminListe) => {
      // on « clique » les boutons existants autant de fois qu'il faut, en retrouvant la ligne après chaque rafraîchissement
      const sens = vers > de ? 1 : -1; let i = de;
      for(let n = 0; n < Math.abs(vers - de); n++){
        const liste = document.querySelector(cheminListe); if(!liste) return;
        const lignes = enfants(liste).filter(f => Array.from(f.querySelectorAll('button')).some(estHaut) && Array.from(f.querySelectorAll('button')).some(estBas));
        const l = lignes[i]; if(!l) return;
        const b = Array.from(l.querySelectorAll('button')).find(sens > 0 ? estBas : estHaut); if(!b || b.disabled) return;
        b.click(); i += sens;
      }
    }
  }
];

function chemin(el){
  const parts = [];
  for(let e = el; e && e !== document.body; e = e.parentElement){
    if(e.id){ parts.unshift('#' + CSS.escape(e.id)); break; }
    const p = e.parentElement; if(!p) break;
    parts.unshift(e.tagName.toLowerCase() + ':nth-child(' + (Array.prototype.indexOf.call(p.children, e) + 1) + ')');
  }
  return parts.join(' > ');
}
function defileur(el){
  for(let e = el.parentElement; e && e !== document.body; e = e.parentElement){
    const s = getComputedStyle(e); if(/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4) return e;
  }
  return null;
}

// ---------- Glisser ----------
let attente = null, drag = null, dernierClic = 0;
function nettoie(){ clearTimeout(attente); attente = null; }
function demarre(info, regle, e){
  const { row, pairs } = info;
  const defil = defileur(row), idx = pairs.indexOf(row);
  const rect = r => r.getBoundingClientRect();
  const hauteur = rect(row).height + (parseFloat(getComputedStyle(row).marginBottom) || 0);
  drag = { row, pairs, idx, regle, defil, y0: e.clientY, dy: 0, hauteur, shifts: pairs.map(() => 0), cheminListe: info.generique ? chemin(row.parentElement) : '', vers: idx, sy: defil ? defil.scrollTop : window.scrollY, raf: 0, ptr: e.clientY };
  drag.nat = pairs.map(p => { const r = rect(p); return { top: r.top, h: r.height }; });
  row.classList.add('hz-lift'); pairs.forEach(p => { if(p !== row) p.classList.add('hz-peer'); });
  document.body.classList.add('hz-dragging');
  try { if(navigator.vibrate) navigator.vibrate(18); } catch(x){}
  drag.px = lastX; drag.py = lastY; drag.ptrX = lastX; drag.cible = null;
  if(regle.transfert){ row.style.setProperty('--hz-dur', (TRANSFERT - ATTENTE) + 'ms'); row.classList.add('hz-charge'); drag.armer = setTimeout(passeTransfert, TRANSFERT - ATTENTE); }
  boucle();
}
function passeTransfert(){
  if(!drag || drag.transfert) return;
  const d = drag; d.transfert = true; d.armer = 0;
  d.row.classList.remove('hz-charge'); d.row.classList.add('hz-transfert');
  d.pairs.forEach((p, i) => { p.style.transform = ''; d.shifts[i] = 0; }); d.vers = d.idx;
  try { if(navigator.vibrate) navigator.vibrate([40, 50, 40]); } catch(x){}
  const R = d.regle.transfert;
  const bandeau = document.createElement('div'); bandeau.id = 'hzBandeau';
  if(R.mode === 'panneau'){
    const L = R.liste(d.row, d.idx) || [];
    bandeau.innerHTML = '<div class="hz-bt">Glisse sur l\'endroit où le ranger, puis lâche</div><div class="hz-bl">' + (L.map(x => '<div class="hz-dest' + (x.sortir ? ' hz-sortir' : '') + '" data-cle="' + x.cle + '">' + String(x.nom).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) + '</div>').join('') || '<div class="hz-bt">Aucun autre endroit</div>') + '</div>';
    bandeau.className = 'hz-pan';
  } else { bandeau.innerHTML = '<div class="hz-bt">Glisse sur l\'objet où le mettre, puis lâche (relâche ailleurs : rien ne change)</div>'; bandeau.className = 'hz-haut'; }
  document.body.appendChild(bandeau); d.bandeau = bandeau;
}
function cibleSous(){
  const d = drag, R = d.regle.transfert;
  const el = document.elementFromPoint(d.ptrX, d.ptr); if(!el) return null;
  if(R.mode === 'panneau'){ const x = el.closest('.hz-dest'); return x ? { el: x, cle: (x.dataset.cle !== '' && !isNaN(Number(x.dataset.cle))) ? Number(x.dataset.cle) : x.dataset.cle } : null; }
  const x = el.closest && d.pairs.find(p => p !== d.row && p.contains(el)); return x ? { el: x, cle: d.pairs.indexOf(x) } : null;
}
function naturel(i){ const n = drag.nat[i], sc = (drag.defil ? drag.defil.scrollTop : window.scrollY) - drag.sy; return { top: n.top - sc, h: n.h }; } // positions de départ (indépendantes des animations en cours)
function maj(){
  if(!drag) return;
  const { row, pairs, idx } = drag;
  if(drag.transfert){
    row.style.transform = `translate(${drag.ptrX - drag.px}px, ${drag.ptr - drag.y0}px) scale(.94)`;
    const c = cibleSous();
    if(!drag.cible || !c || drag.cible.el !== c.el){ if(drag.cible) drag.cible.el.classList.remove('hz-cible'); drag.cible = c; if(c) c.el.classList.add('hz-cible'); }
    return;
  }
  const defil = drag.defil, sc = (defil ? defil.scrollTop : window.scrollY) - drag.sy;
  drag.dy = drag.ptr - drag.y0 + sc;
  row.style.transform = `translateY(${drag.dy}px) scale(1.02)`;
  const base = naturel(idx), centre = base.top + drag.dy + base.h / 2;
  let vers = idx;
  pairs.forEach((p, i) => { if(i === idx) return; const n = naturel(i), c = n.top + n.h / 2; if(i < idx && centre < c) vers = Math.min(vers, i); if(i > idx && centre > c) vers = Math.max(vers, i); });
  drag.vers = vers;
  pairs.forEach((p, i) => { if(i === idx) return; let s = 0; if(vers < idx && i >= vers && i < idx) s = drag.hauteur; if(vers > idx && i <= vers && i > idx) s = -drag.hauteur; drag.shifts[i] = s; p.style.transform = s ? `translateY(${s}px)` : ''; });
}
function boucle(){
  if(!drag) return;
  const h = window.innerHeight, zone = 90, y = drag.ptr;
  const hautVue = drag.defil ? drag.defil.getBoundingClientRect().top : 0, basVue = drag.defil ? drag.defil.getBoundingClientRect().bottom : h;
  let v = 0; if(y < hautVue + zone) v = -Math.ceil((hautVue + zone - y) / 6); else if(y > basVue - zone) v = Math.ceil((y - (basVue - zone)) / 6);
  if(drag.transfert && drag.regle.transfert.mode === 'panneau') v = 0;
  if(v){ if(drag.defil) drag.defil.scrollTop += v; else window.scrollBy(0, v); }
  maj();
  drag.raf = requestAnimationFrame(boucle);
}
function fin(annule){
  if(!drag) return; const d = drag; drag = null; cancelAnimationFrame(d.raf); clearTimeout(d.armer);
  const dep = (!annule && d.transfert && d.cible) ? d.cible.cle : null;
  if(d.cible) d.cible.el.classList.remove('hz-cible'); if(d.bandeau) d.bandeau.remove();
  d.row.classList.remove('hz-charge', 'hz-transfert');
  d.row.classList.remove('hz-lift'); d.pairs.forEach(p => { p.classList.remove('hz-peer'); p.style.transform = ''; }); d.row.style.transform = '';
  document.body.classList.remove('hz-dragging'); dernierClic = Date.now();
  if(dep !== null){ try { d.regle.transfert.depose(d.row, d.idx, dep); } catch(e){ console.warn('glisser', e); } return; }
  if(!annule && !d.transfert && d.vers !== d.idx){ try { d.regle.deplace(d.row, d.idx, d.vers, d.pairs, d.cheminListe); } catch(e){ console.warn('glisser', e); } }
}
document.addEventListener('pointerdown', e => {
  if(e.button > 0 || drag) return;
  const t = e.target; if(!t || !t.closest || t.closest('input, textarea, select, [contenteditable], .zm, #prCropS')) return;
  let info = null, regle = null;
  for(const r of REGLES){ const x = r.trouve(t); if(x){ info = x; regle = r; break; } }
  if(!info) return;
  const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
  nettoie();
  attente = setTimeout(() => { attente = null; demarre(info, regle, { clientY: lastY }); }, ATTENTE);
  lastX = x0; lastY = y0; depart = { x: x0, y: y0, id };
}, true);
let lastX = 0, lastY = 0, depart = null;
document.addEventListener('pointermove', e => {
  lastX = e.clientX; lastY = e.clientY;
  if(attente && depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > BOUGE){ nettoie(); return; }
  if(drag){
    drag.ptr = e.clientY; drag.ptrX = e.clientX; e.preventDefault();
    if(drag.armer && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) > 14){ clearTimeout(drag.armer); drag.armer = 0; drag.row.classList.remove('hz-charge'); } // on a bougé : c'est juste pour remonter / descendre
  }
}, { capture: true, passive: false });
['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, () => { nettoie(); if(drag) fin(false); }, true));
document.addEventListener('touchmove', e => { if(drag) e.preventDefault(); }, { passive: false, capture: true });
document.addEventListener('contextmenu', e => { if(attente || drag) e.preventDefault(); }, true);
document.addEventListener('click', e => { if(e.isTrusted && Date.now() - dernierClic < 450){ e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('keydown', e => { if(e.key === 'Escape' && drag) fin(true); });

const css = document.createElement('style');
css.textContent = `.hz-dragging,.hz-dragging *{user-select:none!important;-webkit-user-select:none!important;-webkit-touch-callout:none!important}
.hz-peer{transition:transform .16s ease}.hz-lift{position:relative;z-index:60;transition:box-shadow .15s,opacity .15s;box-shadow:0 14px 34px rgba(0,0,0,.55),0 0 0 2px var(--accent,#b4f13c)!important;opacity:.96;cursor:grabbing}`;
css.textContent += `
.hz-charge::after{content:'';position:absolute;left:0;bottom:0;height:4px;width:0;border-radius:0 4px 4px 0;background:var(--accent,#b4f13c);animation:hzCharge var(--hz-dur,1100ms) linear forwards;pointer-events:none}
@keyframes hzCharge{to{width:100%}}
.hz-lift.hz-transfert{pointer-events:none;opacity:.9;box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 0 3px #ffb347!important}
.hz-peer.hz-cible,.hz-cible{outline:3px solid var(--accent,#b4f13c);outline-offset:-3px;background:rgba(180,241,60,.14)!important}
#hzBandeau{position:fixed;left:0;right:0;z-index:2000;pointer-events:none;padding:10px 12px;font-family:inherit}
#hzBandeau.hz-haut{top:0;background:rgba(20,20,20,.94);color:#fff}
#hzBandeau.hz-pan{bottom:0;background:rgba(20,20,20,.96);color:#fff;padding-bottom:max(12px,env(safe-area-inset-bottom))}
.hz-bt{font-size:14px;font-weight:700;text-align:center;margin:0 0 8px}.hz-haut .hz-bt{margin:0}
.hz-bl{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-height:36vh;overflow:hidden}
.hz-dest{pointer-events:auto;min-height:46px;padding:0 16px;display:flex;align-items:center;border-radius:14px;border:2px solid rgba(255,255,255,.28);background:rgba(255,255,255,.08);font-size:15px;font-weight:700}
.hz-dest.hz-sortir{border-style:dashed}`;
document.head.appendChild(css);
window.HzGlisser = { fin };
})();
