// ============================================================
// LEGENDE.JS - « Légende des boutons » : on ne se perd plus dans l'app
//
// - Chaque écran qui a des boutons sans nom (une icône seule) reçoit en haut un petit lien
//   « Légende des boutons » : il montre chaque bouton (la vraie image) et ce qu'il fait.
// - Les boutons sans nom reçoivent aussi une infobulle (appui long / survol) et un nom pour la lecture vocale.
// - La légende complète de toute l'app est aussi dans le menu : Réglages et aide > Légende des boutons.
// Rien n'est enregistré : tout est lu directement sur l'écran, donc toujours à jour.
// ============================================================
(function(){
if(typeof agSheet !== 'function') return;

const E = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

// ---------- Ce que veut dire chaque icône de l'app ----------
const ICONS = {
  trash: ['Supprimer', 'Retire cet élément. Une confirmation est souvent demandée avant.'],
  ban: ['Pas besoin / arrêter', 'Met de côté sans supprimer (ex. « pas besoin cette fois »), ou arrête une offre.'],
  edit: ['Modifier', 'Ouvre l\'élément pour changer ses informations.'],
  copy: ['Copier', 'Copie le texte, le lien ou le message pour le coller ailleurs.'],
  link: ['Lien', 'Copie ou ouvre un lien (page, site, partage).'],
  eye: ['Voir / afficher', 'Affiche l\'élément ou ouvre un aperçu. Barré : masquer.'],
  download: ['Télécharger / enregistrer', 'Enregistre le fichier ou l\'image sur ton appareil.'],
  plus: ['Ajouter', 'Crée un nouvel élément.'],
  search: ['Rechercher', 'Cherche dans toute la liste ou dans toute l\'app.'],
  refresh: ['Actualiser / restaurer', 'Recharge la liste, ou remet un élément supprimé.'],
  star: ['Favori', 'Met l\'élément en favori (il remonte en haut).'],
  info: ['Aide', 'Explique cette partie ou ce bouton.'],
  settings: ['Réglages', 'Ouvre les réglages ou les filtres.'],
  chat: ['Message / WhatsApp', 'Prépare un message à envoyer.'],
  calendar: ['Date / rappel', 'Ouvre le calendrier ou les rappels.'],
  mail: ['E-mail', 'Écrit ou envoie un e-mail.'],
  phone: ['Appeler', 'Lance un appel.'], phoneCall: ['Appeler', 'Lance un appel.'],
  lock: ['Verrouiller / sécurisé', 'Élément protégé ou verrouillé.'], unlock: ['Déverrouiller', 'Ouvre l\'accès protégé.'],
  sparkles: ['Aide de l\'IA', 'Demande une suggestion à l\'assistant intelligent.'],
  bulb: ['Idée / conseil', 'Montre un conseil ou une idée.'],
  heart: ['J\'aime', 'Marque comme aimé.'],
  user: ['Profil', 'Ton profil ou une personne.'], users: ['Clients / personnes', 'Les clients ou une équipe.'],
  camera: ['Séance photo', 'Une séance ou une prise de vue.'], image: ['Image', 'Photo ou image.'],
  transfer: ['Transférer', 'Déplace de l\'argent ou un élément.'],
  history: ['Historique', 'Voir ce qui s\'est passé avant.'],
  chev: ['Suivant / ouvrir', 'Ouvre l\'élément ou passe à la suite.'],
  play: ['Lecture', 'Lance la lecture.'], pause: ['Pause', 'Met en pause.'],
  scissors: ['Couper', 'Coupe ou découpe.'], target: ['Objectif', 'Un objectif ou une cible.'],
  shield: ['Protection', 'Sécurité ou fichier protégé.'], logout: ['Se déconnecter', 'Ferme ta session.'],
  arrowIn: ['Entrée d\'argent', 'Ajoute un revenu.'], arrowOut: ['Sortie d\'argent', 'Ajoute une dépense.'],
  wallet: ['Compte', 'Un compte ou de l\'argent.'], bank: ['Banque', 'Banque ou virement.'], cash: ['Espèces', 'Argent liquide.'],
  card: ['Carte / paiement', 'Une carte ou un moyen de paiement.'], wave: ['Mobile money', 'Paiement par Wave, Orange, Moov...'],
  note: ['Note', 'Une note ou un document.'], flame: ['Motivation', 'Série ou motivation.'], briefcase: ['Business / tarifs', 'Le travail, les tarifs.'],
  palette: ['Apparence', 'Couleurs et thème.'], home: ['Accueil', 'Retour à l\'accueil.'], music: ['Musique', 'Un son ou une musique.'], dice: ['Au hasard', 'Génère au hasard.']
};
// Symboles écrits en texte (sans dessin) : ce qu'ils veulent dire
const SYMBOLS = {
  '+': ['Ajouter / plus', 'Ajoute un élément ou augmente la quantité.'], '−': ['Moins', 'Diminue la quantité.'], '-': ['Moins', 'Diminue la quantité.'],
  '×': ['Fermer', 'Ferme cette fenêtre.'], '✕': ['Fermer', 'Ferme cette fenêtre.'], '✖': ['Fermer', 'Ferme cette fenêtre.'], 'x': ['Fermer', 'Ferme cette fenêtre.'], 'X': ['Fermer', 'Ferme cette fenêtre.'],
  '‹': ['Retour', 'Revient en arrière.'], '‹ ': ['Retour', 'Revient en arrière.'], '›': ['Suivant', 'Passe à la suite.'],
  '↻': ['Actualiser', 'Recharge la liste.'], '⋮': ['Plus d\'options', 'Montre d\'autres actions.'], '…': ['Plus d\'options', 'Montre d\'autres actions.'], '⋯': ['Plus d\'options', 'Montre d\'autres actions.'],
  '★': ['Favori', 'Élément en favori.'], '☆': ['Favori', 'Met en favori.'], '⭐': ['Favori', 'Met en favori.'],
  '🗑': ['Supprimer', 'Retire cet élément.'], '✏️': ['Modifier', 'Change les informations.'], '✏': ['Modifier', 'Change les informations.'],
  '👁': ['Voir', 'Affiche ou masque.'], '📋': ['Copier', 'Copie pour coller ailleurs.'], '🔗': ['Lien', 'Copie ou ouvre un lien.'], '➕': ['Ajouter', 'Crée un nouvel élément.'],
  '🔍': ['Rechercher', 'Cherche dans la liste.'], '⚙️': ['Réglages', 'Ouvre les réglages.'], '⚙': ['Réglages', 'Ouvre les réglages.'], '📎': ['Joindre', 'Ajoute un fichier.'],
  '🔒': ['Verrouiller / sécurisé', 'Élément protégé.'], '🔓': ['Déverrouiller', 'Ouvre l\'accès protégé.'], '✓': ['Valider', 'Confirme.'], '✔': ['Valider', 'Confirme.']
};
const SIG = new Map();
// Le navigateur réécrit le dessin d'une icône (ex. <path/> devient <path></path>) : on compare donc la version réécrite des deux côtés.
try {
  if(typeof AG_ICONS !== 'undefined'){
    const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    Object.keys(AG_ICONS).forEach(k => { tmp.innerHTML = AG_ICONS[k]; SIG.set(tmp.innerHTML, k); });
  }
} catch(e){}

// ---------- Lire un bouton : est-ce une icône seule ? que veut-elle dire ? ----------
const visible = el => { const r = el.getBoundingClientRect(); return !!(r.width || r.height) && getComputedStyle(el).visibility !== 'hidden'; };
function iconOnly(b){
  if(b.closest('.lg-bar, #lgSheet')) return false;
  const txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
  const svg = b.querySelector('svg');
  if(svg) return txt.length <= 2;                    // une icône, éventuellement avec une pastille (1-2 caractères)
  return !!txt && txt.length <= 2 && !/[A-Za-zÀ-ÿ0-9]{2}/.test(txt); // un symbole écrit (+, ×, 🗑...)
}
function describe(b){
  if(!iconOnly(b)) return null;
  const svg = b.querySelector('svg'), txt = (b.textContent || '').trim();
  let label = (b.getAttribute('title') || b.getAttribute('aria-label') || '').trim(), hint = '', key = '';
  if(svg){
    key = SIG.get(svg.innerHTML) || '';
    if(key && ICONS[key]){ if(!label) label = ICONS[key][0]; hint = ICONS[key][1]; }
  } else if(SYMBOLS[txt]){ if(!label) label = SYMBOLS[txt][0]; hint = SYMBOLS[txt][1]; }
  if(!label && !hint) return null;                    // icône inconnue et sans nom : on ne devine pas
  return { label, hint, key: key || txt, html: svg ? svg.outerHTML.replace(/\s(width|height)="[^"]*"/g, '') : E(txt) };
}

// ---------- Donner un nom (infobulle + lecture vocale) aux boutons qui n'en ont pas ----------
let pending = false;
function label(){
  document.querySelectorAll('button:not([data-lg]), [role=button]:not([data-lg])').forEach(b => {
    b.setAttribute('data-lg', '1');
    if(b.getAttribute('title') && b.getAttribute('aria-label')) return;
    const d = describe(b); if(!d || !d.label) return;
    if(!b.getAttribute('title')) b.setAttribute('title', d.label);
    if(!b.getAttribute('aria-label')) b.setAttribute('aria-label', d.label);
  });
}

// ---------- Où chercher les boutons « de cet écran » ----------
function scopes(){
  const sheets = [...document.querySelectorAll('.modal-bg.show, .ag-sheet')].filter(e => e.id !== 'lgSheet' && e.isConnected);
  const top = sheets[sheets.length - 1];
  if(top) return [top];
  const out = [];
  const page = document.querySelector('.page.active'); if(page) out.push(page);
  const h = document.querySelector('header'); if(h) out.push(h);
  return out;
}
function collect(roots){
  const seen = new Map();
  roots.forEach(r => r.querySelectorAll('button, [role=button]').forEach(b => {
    if(!visible(b)) return;
    const d = describe(b); if(!d) return;
    const id = d.key + '|' + d.label;
    if(!seen.has(id)) seen.set(id, d);
  }));
  return [...seen.values()];
}
function row(d){ return `<div class="lg-row"><span class="lg-ic">${d.html}</span><div><b>${E(d.label || '')}</b>${d.hint ? `<small>${E(d.hint)}</small>` : ''}</div></div>`; }

// ---------- La fenêtre « Légende des boutons » ----------
function css(){
  if(document.getElementById('lgCss')) return;
  const s = document.createElement('style'); s.id = 'lgCss';
  s.textContent = `
  .lg-bar{display:flex;margin:0 0 8px;position:relative;z-index:2}
  .lg-link{background:none;border:1px solid var(--border,#2a2d28);color:var(--muted,#8a8f86);border-radius:999px;font:600 12px Inter,system-ui,sans-serif;padding:5px 11px;cursor:pointer;margin:0;width:auto;display:inline-flex;align-items:center;gap:6px}
  .lg-link:hover{color:var(--text,#fff);border-color:var(--accent,#c5f82a)}
  #lgSheet .lg-h{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#8a8f86);margin:16px 0 6px}
  #lgSheet .lg-row{display:flex;align-items:center;gap:14px;padding:9px 0;border-bottom:1px solid var(--border,#2a2d28)}
  #lgSheet .lg-ic{flex:0 0 42px;height:42px;border-radius:12px;border:1px solid var(--border-2,var(--border,#2a2d28));background:var(--card2,#161814);display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--text,#fff)}
  #lgSheet .lg-ic svg{width:20px;height:20px}
  #lgSheet .lg-row b{display:block;font-size:14px}
  #lgSheet .lg-row small{display:block;color:var(--muted,#8a8f86);font-size:12.5px;line-height:1.4;margin-top:2px}
  #lgSheet .lg-none{color:var(--muted,#8a8f86);font-size:13.5px;line-height:1.5}`;
  document.head.appendChild(s);
}
window.legendeOuvrir = function(){
  css();
  const here = collect(scopes());
  const hereKeys = new Set(here.map(d => d.key));
  // Toute l'app : un tableau des icônes connues (pas déjà montrées plus haut)
  const all = Object.keys(ICONS).filter(k => typeof AG_ICONS !== 'undefined' && AG_ICONS[k] && !hereKeys.has(k)).map(k => ({ label: ICONS[k][0], hint: ICONS[k][1], html: agIcon(k, 20), key: k }));
  const sym = [['+', 'Ajouter / plus'], ['−', 'Moins'], ['✕', 'Fermer'], ['‹', 'Retour']].filter(x => !hereKeys.has(x[0])).map(x => ({ label: x[1], hint: (SYMBOLS[x[0]] || [])[1] || '', html: E(x[0]), key: x[0] }));
  const sh = agSheet('lgSheet', `<h3>Légende des boutons</h3>
    <div class="ag-hint" style="margin-top:0">Les boutons sans texte, avec leur image et ce qu'ils font. Sur téléphone, un appui long sur un bouton affiche aussi son nom.</div>
    <div class="lg-h">Sur cet écran</div>
    ${here.length ? here.map(row).join('') : '<div class="lg-none">Cet écran n\'a pas de bouton sans nom : tout y est écrit.</div>'}
    <details style="margin-top:14px"><summary class="lg-h" style="cursor:pointer;margin:0">Dans toute l'application (${all.length + sym.length})</summary>${all.concat(sym).map(row).join('')}</details>`);
  if(sh){ sh.style.zIndex = 100002; sh.setAttribute('data-iac-off', ''); }
};

// ---------- Le petit lien « Légende des boutons » en haut des écrans qui ont des boutons sans nom ----------
function containers(){
  const out = [];
  document.querySelectorAll('.ag-sheet .modal-wrap').forEach(w => { const id = (w.closest('.ag-sheet') || {}).id; if(id && !['hcSheet', 'lkSheet', 'lgSheet', 'cfWrap', 'hcViewer'].includes(id)) out.push([w, 'prepend']); });
  document.querySelectorAll('#hcSheet .stage, #lkSheet .stage').forEach(w => out.push([w, 'prepend']));
  const page = document.querySelector('.page.active > .container'); if(page) out.push([page, 'prepend']);
  return out;
}
function bars(){
  css();
  containers().forEach(([c, how]) => {
    const has = c.querySelector(':scope > .lg-bar');
    const n = [...c.querySelectorAll('button, [role=button]')].filter(b => describe(b)).length;
    if(n < 1){ if(has) has.remove(); return; }
    if(has) return;
    const bar = document.createElement('div'); bar.className = 'lg-bar';
    bar.innerHTML = '<button type="button" class="lg-link" onclick="legendeOuvrir()">ⓘ Légende des boutons</button>';
    c.insertBefore(bar, c.firstChild);
  });
}
function run(){ pending = false; try { label(); bars(); } catch(e){ console.warn('légende', e); } }
function schedule(){ if(pending || document.hidden) return; pending = true; setTimeout(run, 800); }
new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
document.addEventListener('click', () => setTimeout(schedule, 250), true);
setTimeout(run, 1500);
})();
