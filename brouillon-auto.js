// ============================================================
// BROUILLON-AUTO.JS - Rien de ce que tu écris ne se perd.
// Pendant que tu tapes dans une fenêtre (nouvelle checklist, kit, client, note...),
// ce que tu as écrit est gardé sur l'appareil, automatiquement.
// Si tu fermes par erreur, tu sors, ou l'app se recharge : en rouvrant la même
// fenêtre, ton brouillon est remis, avec un bouton « Repartir de zéro ».
// Le brouillon disparaît tout seul quand tu enregistres.
// Jamais gardés : mots de passe, Coffre-fort, fichiers.
// ============================================================
(function(){
'use strict';
if(window.__brouillonAuto) return; window.__brouillonAuto = true;

const KEY = 'hz_drafts', MAXAGE = 24 * 3600 * 1000, MAXLEN = 20000;
const SEL = '.ag-sheet, .modal-bg';
const lire = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch(e){ return {}; } };
function ecrire(o){
  const now = Date.now(); const k = Object.keys(o);
  k.forEach(x => { if(!o[x] || now - o[x].t > MAXAGE) delete o[x]; });
  const rest = Object.keys(o).sort((a, b) => o[b].t - o[a].t);
  rest.slice(30).forEach(x => delete o[x]);
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch(e){}
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function interdit(box){
  if(box.querySelector('input[type=password]')) return true;
  if(box.closest('#cfWrap, [data-iac-off], [data-no-draft]') || box.querySelector('[data-no-draft]')) return true;
  if(/^(cf|login|auth)/i.test(box.id || '')) return true;
  return false;
}
function champs(box){
  return Array.from(box.querySelectorAll('input, textarea, select')).filter(f => {
    const t = (f.type || '').toLowerCase();
    return !['password', 'file', 'hidden', 'button', 'submit', 'reset', 'image'].includes(t) && !f.disabled && !f.hasAttribute('data-no-draft') && !f.closest('[data-no-draft]');
  });
}
function cle(f){
  const t = (f.type || '').toLowerCase();
  if(!f.id && !f.name) return null; // un champ sans identifiant fixe (liste qui se redessine) n'est pas suivi
  const base = f.id ? '#' + f.id : 'n:' + f.name;
  return t === 'radio' ? base + '=' + f.value : base;
}
function valeur(f){
  const t = (f.type || '').toLowerCase();
  if(t === 'checkbox' || t === 'radio') return f.checked ? 1 : 0;
  return String(f.value == null ? '' : f.value).slice(0, MAXLEN);
}
function instantane(box){ const o = {}; champs(box).forEach(f => { const c = cle(f); if(c) o[c] = valeur(f); }); return o; }
const memeObj = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => a[x] === b[x]); };

const suivis = new Map(); // élément -> { id, key, init, timer, restoring }
function nomDe(box){ return box.id || ''; }
const ouvert = box => box.isConnected && box.classList.contains('show');
function arreter(box, st){
  clearTimeout(st.timer);
  if(st.key && Date.now() - st.saveClick < 6000){ const o = lire(); delete o[st.key]; ecrire(o); }
  box.querySelectorAll('.hz-draft').forEach(x => x.remove());
  suivis.delete(box);
}

function demarrer(box){
  if(suivis.has(box) || !nomDe(box) || interdit(box)) return;
  const st = { id: nomDe(box), key: null, init: null, timer: null, restoring: false, saveClick: 0 };
  suivis.set(box, st);
  setTimeout(() => {
    if(suivis.get(box) !== st) return;
    if(!ouvert(box) || interdit(box)) { suivis.delete(box); return; }
    st.init = instantane(box);
    // une fenêtre qui n'a aucun champ à remplir n'a pas besoin de brouillon
    if(!Object.keys(st.init).length){ suivis.delete(box); return; }
    // la signature des valeurs de départ distingue « nouveau » de « modifier telle fiche »
    st.key = st.id + ':' + Object.keys(st.init).length + ':' + hash(JSON.stringify(st.init));
    const d = lire()[st.key];
    if(d && d.f && Date.now() - d.t < MAXAGE && !memeObj(d.f, st.init)) restaurer(box, st, d);
  }, 350);
}
function hash(s){ let h = 5381; for(let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

function appliquer(box, st, vals){
  st.restoring = true;
  champs(box).forEach(f => {
    const c = cle(f); if(!c || !(c in vals)) return;
    const t = (f.type || '').toLowerCase(), v = vals[c];
    if(t === 'checkbox' || t === 'radio'){ if(f.checked !== !!v){ f.checked = !!v; f.dispatchEvent(new Event('change', { bubbles: true })); } }
    else if(String(f.value) !== String(v)){ f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  st.restoring = false;
}
function restaurer(box, st, d){
  appliquer(box, st, d.f);
  const host = box.querySelector('.modal-wrap') || box.querySelector('.modal') || box;
  const b = document.createElement('div'); b.className = 'hz-draft';
  b.innerHTML = `<span>Brouillon repris : ce que tu avais écrit est remis.</span><button type="button">Repartir de zéro</button>`;
  b.querySelector('button').onclick = () => { appliquer(box, st, st.init); const o = lire(); delete o[st.key]; ecrire(o); b.remove(); };
  host.insertBefore(b, host.firstChild);
}
function sauver(box, st){
  if(!st.init || !box.isConnected) return;
  const cur = instantane(box), o = lire();
  if(memeObj(cur, st.init)) delete o[st.key]; else o[st.key] = { t: Date.now(), f: cur };
  ecrire(o);
}
function planifier(box, st){ clearTimeout(st.timer); st.timer = setTimeout(() => sauver(box, st), 400); }

function boxDe(el){ const b = el.closest && el.closest(SEL); return b && suivis.get(b) ? { box: b, st: suivis.get(b) } : null; }
function surChamp(e){
  const f = e.target; if(!f || !f.matches || !f.matches('input, textarea, select')) return;
  const r = boxDe(f); if(!r || r.st.restoring) return;
  if(!champs(r.box).includes(f) || !cle(f)) return;
  planifier(r.box, r.st);
}
document.addEventListener('input', surChamp, true);
document.addEventListener('change', surChamp, true);

// Le bouton d'enregistrement a été touché : si la fenêtre se ferme juste après, le brouillon n'a plus de raison d'exister
const RE_SAVE = /enregistr|sauv|cr[ée]er|ajouter|valider|envoyer|terminer|confirmer|ok\b|go\(/i;
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button'); if(!b) return;
  const r = boxDe(b); if(!r) return;
  const txt = (b.textContent || '') + ' ' + (b.getAttribute('onclick') || '') + ' ' + b.className;
  if(RE_SAVE.test(txt) && !/annuler|fermer|retirer|supprimer|effacer|repartir/i.test(txt)) r.st.saveClick = Date.now();
}, true);

// Fenêtre fermée : si on venait d'enregistrer, on efface le brouillon ; sinon on le garde
function nettoyer(){
  suivis.forEach((st, box) => { if(!ouvert(box)) arreter(box, st); });
}
function scan(root){
  if(!root || root.nodeType !== 1) return;
  if(root.matches && root.matches(SEL) && ouvert(root)) demarrer(root);
  root.querySelectorAll && root.querySelectorAll(SEL).forEach(b => { if(ouvert(b)) demarrer(b); });
}
new MutationObserver(ms => {
  let ferme = false;
  ms.forEach(m => {
    if(m.type === 'attributes'){ const b = m.target; if(b.matches && b.matches(SEL)){ if(ouvert(b)) demarrer(b); else ferme = true; } return; }
    m.addedNodes.forEach(scan); if(m.removedNodes.length) ferme = true;
  });
  if(ferme) nettoyer();
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
document.querySelectorAll(SEL).forEach(b => { if(ouvert(b)) demarrer(b); });

// On enregistre aussi quand on quitte l'app ou qu'on change d'application
const flush = () => suivis.forEach((st, box) => { if(box.isConnected && st.init){ clearTimeout(st.timer); sauver(box, st); } });
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if(document.hidden) flush(); });

const css = document.createElement('style');
css.textContent = '.ag-sheet .hz-draft,.modal-bg .hz-draft{margin-right:56px!important}.hz-draft{display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--accent,#8a9a5b) 16%,var(--card2,#222));border:1px solid var(--accent,#8a9a5b);font-size:13px}.hz-draft span{flex:1}.hz-draft button{flex:none;width:auto!important;margin:0!important;padding:6px 10px!important;border-radius:10px;border:1px solid var(--border,#444);background:var(--card,#1a1a1a);color:var(--text,#fff);font-size:12px;font-weight:700;cursor:pointer}';
document.head.appendChild(css);
window.brouillonAuto = { lire, effacer: () => { try { localStorage.removeItem(KEY); } catch(e){} } };
})();
