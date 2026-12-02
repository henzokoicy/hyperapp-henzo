// ============================================================
// SEANCES-LISTE.JS - Page Studio > Séances : chaque séance est une ligne qui s'ouvre
//   FERMÉE : nom (en entier), date, prix, état (planifié / impayé...) : propre et lisible
//   OUVERTE : le détail (argent, notes, checklist) puis des boutons LARGES AVEC LEUR NOM, rangés par thème
//             (Argent / Avec le client / Outils / Séance). Une seule séance ouverte à la fois.
// On ne change rien aux calculs ni aux boutons : on range ce que renderShoots() et les autres fichiers
// (galerie, moodboard, publication, rappels) ont déjà mis dans chaque carte.
// Les autres fichiers ajoutent leurs boutons après coup directement dans « .actions » : on garde donc
// tous les boutons comme enfants directs de « .actions » (la mise en page se fait en CSS : ordre + grille).
// ============================================================
(function(){
  'use strict';
  if(typeof renderShoots !== 'function') return;
  var LISTE = 'shootsList', CLE = 'sh_ouvert';
  var ouvert = null;
  try { ouvert = Number(sessionStorage.getItem(CLE)) || null; } catch(e){}
  var E = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ico = function(n, t){ try { return agIcon(n, t || 18); } catch(e){ return ''; } };
  var net = function(s){ return String(s || '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ').trim(); };   // enlève l'icône ou l'emoji du début

  // Groupes (l'ordre à l'écran) et règles : d'après ce que fait le bouton
  var GROUPES = { argent: [100, 'Argent'], client: [200, 'Avec le client'], outils: [300, 'Outils'], seance: [400, 'La séance'] };
  var REGLES = [
    [/openPaiementSeance/, 'Paiement reçu', 'argent', 1, 'cash', 'pri'],
    [/ouvrirRepartitionSeance/, 'Répartir l\'argent', 'argent', 2, 'transfer', ''],
    [/resetPaiementSeance/, 'Remettre les paiements à 0', 'argent', 3, 'refresh', 'warn'],
    [/genererLienPaiementClient/, 'Envoyer le lien de paiement', 'argent', 4, 'link', ''],
    [/confirmerSeanceWhatsApp/, 'Confirmer par WhatsApp', 'client', 1, 'chat', ''],
    [/exporterShootCalendrier/, 'Ajouter au calendrier', 'client', 2, 'calendar', ''],
    [/openShootModal/, 'Modifier', 'seance', 1, 'edit', ''],
    [/reactivateShoot/, 'Réactiver la séance', 'seance', 2, 'refresh', 'pri'],
    [/cancelShoot/, 'Annuler la séance', 'seance', 3, 'ban', 'warn'],
    [/delShoot/, 'Supprimer', 'seance', 4, 'trash', 'danger']
  ];
  var PAR_CLASSE = [
    ['ot-bell', null, 'outils', 1, null, ''],           // libellé selon l'état (voir plus bas)
    ['ag-gal-btn', 'Galerie photos', 'outils', 2, 'image', ''],
    ['mb-shoot-btn', 'Moodboard', 'outils', 3, 'palette', ''],
    ['mk-shoot-btn', 'Préparer une publication', 'outils', 4, 'sparkles', '']
  ];
  // Ces boutons sont déjà « payé intégralement » ou « tout est réparti » : un état, pas une action
  var ETATS = [[/Payé intégralement/i, 'Payé intégralement'], [/Tout est réparti/i, 'Tout est réparti']];

  function identifie(b){
    var on = b.getAttribute('onclick') || '';
    for(var i = 0; i < PAR_CLASSE.length; i++) if(b.classList.contains(PAR_CLASSE[i][0])) return PAR_CLASSE[i];
    for(var j = 0; j < REGLES.length; j++) if(REGLES[j][0].test(on)) return [null].concat(REGLES[j].slice(1));
    return null;
  }

  function rangerBoutons(card){
    var a = card.querySelector('.actions'); if(!a) return;
    var vus = {};
    Array.prototype.slice.call(a.children).forEach(function(b){
      if(b.tagName !== 'BUTTON') return;
      var r = identifie(b), label, g, ord, ic, kind;
      if(r){ label = r[1]; g = r[2]; ord = r[3]; ic = r[4]; kind = r[5]; }
      else {
        var t = net(b.textContent), et = null;
        ETATS.forEach(function(e){ if(e[0].test(t)) et = e[1]; });
        if(et){ label = et; g = 'argent'; ord = 9; ic = 'check'; kind = 'etat'; }
        else { label = b.title || t || 'Action'; g = 'outils'; ord = 8; ic = null; kind = ''; }
      }
      if(b.classList.contains('ot-bell')){
        var coupe = b.classList.contains('off');
        label = coupe ? 'Rappels coupés' : 'Rappels activés';
        b.classList.toggle('sh-off', coupe);
      }
      var cle = label + '|' + (b.querySelector('svg') ? 1 : 0);
      if(b.dataset.shOk === label && b.querySelector('.sh-lb')){ /* déjà rangé */ }
      else {
        var svg = ic ? ico(ic, 18) : (b.querySelector('svg') ? b.querySelector('svg').outerHTML : '');
        b.innerHTML = svg + '<span class="sh-lb">' + E(label) + '</span>';
        b.dataset.shOk = label;
      }
      b.classList.add('sh-b');
      ['sh-pri', 'sh-warn', 'sh-danger', 'sh-etat'].forEach(function(k){ b.classList.toggle(k, 'sh-' + kind === k); });
      if(kind === 'etat'){ b.disabled = true; }
      b.style.order = String(GROUPES[g][0] + ord);
      b.dataset.shG = g; vus[g] = 1;
    });
    // Titres de rubriques (enfants directs de .actions, avec leur ordre)
    Object.keys(GROUPES).forEach(function(g){
      var h = a.querySelector(':scope > .sh-gh[data-g="' + g + '"]');
      if(vus[g]){
        if(!h){ h = document.createElement('div'); h.className = 'sh-gh'; h.dataset.g = g; h.textContent = GROUPES[g][1]; a.appendChild(h); }
        h.style.order = String(GROUPES[g][0] - 1);
      } else if(h){ h.remove(); }
    });
  }

  function construire(card){
    if(card.dataset.sh) return;
    var html = card.innerHTML;
    var m = html.match(/(?:openShootModal|reactivateShoot|delShoot)\((\d+)\)/);
    if(!m) return;                                   // ce n'est pas une carte de séance
    var id = Number(m[1]);
    var head = card.querySelector(':scope > .head'), amt = card.querySelector(':scope > .amt');
    if(!head) return;
    var nom = head.querySelector('.name');
    var titre = net(nom ? nom.textContent : 'Séance');
    var dEl = amt && amt.children[0], pEl = amt && amt.children[1];
    var urg = dEl && dEl.querySelector('span'), urgT = urg ? urg.textContent.trim() : '';
    var dateT = dEl ? net(dEl.textContent.replace(urgT, '')).replace(/[\s·]+$/, '') : '';
    var prix = pEl ? pEl.textContent.trim() : '';
    var st = head.querySelector('.shoot-status');
    var pay = null;
    Array.prototype.forEach.call(head.querySelectorAll('.shoot-badges .badge'), function(b){ if(/^(Impayé|Payé|Acompte)$/i.test(net(b.textContent))) pay = b; });
    var puces = '';
    if(st) puces += st.outerHTML;
    if(pay) puces += pay.outerHTML;
    if(st) st.classList.add('sh-dup');
    if(pay) pay.classList.add('sh-dup');
    // Le corps = tout ce qui était dans la carte (les nœuds d'origine sont gardés, les autres fichiers les retrouvent)
    var corps = document.createElement('div'); corps.className = 'sh-body';
    while(card.firstChild) corps.appendChild(card.firstChild);
    var sum = document.createElement('div');
    sum.className = 'sh-sum'; sum.setAttribute('role', 'button'); sum.tabIndex = 0; sum.setAttribute('aria-expanded', 'false');
    sum.innerHTML = '<span class="sh-ico">' + ico('camera', 20) + '</span><span class="sh-main"><b class="sh-t">' + E(titre) + '</b><span class="sh-d"><span class="sh-dd">' + E(dateT) + '</span>' + (urgT ? '<em>' + E(urgT) + '</em>' : '') + '</span>' + (puces ? '<span class="sh-ch">' + puces + '</span>' : '') + '</span>' +
      '<span class="sh-r"><b class="sh-p">' + E(prix) + '</b><i class="sh-cv">' + ico('chev', 22) + '</i></span>';
    card.appendChild(sum); card.appendChild(corps);
    card.classList.add('sh-acc'); card.dataset.sh = String(id);
  }

  function badgesRestants(card){
    var bs = card.querySelector('.sh-body .shoot-badges'); if(!bs) return;
    var reste = Array.prototype.filter.call(bs.children, function(x){ return !x.classList.contains('sh-dup'); }).length;
    bs.style.display = reste ? '' : 'none';
    if(reste && !bs.previousElementSibling) { /* rien */ }
  }

  function majEtat(){
    var l = document.getElementById(LISTE); if(!l) return;
    Array.prototype.forEach.call(l.querySelectorAll('.item-card.sh-acc'), function(c){
      var o = Number(c.dataset.sh) === ouvert;
      c.classList.toggle('open', o);
      var s = c.querySelector(':scope > .sh-sum'); if(s) s.setAttribute('aria-expanded', o ? 'true' : 'false');
    });
  }

  function ranger(){
    var l = document.getElementById(LISTE); if(!l) return;
    Array.prototype.forEach.call(l.querySelectorAll(':scope > .item-card'), function(c){ construire(c); });
    Array.prototype.forEach.call(l.querySelectorAll('.item-card.sh-acc'), function(c){ rangerBoutons(c); badgesRestants(c); });
    majEtat();
  }

  function basculer(id){
    ouvert = ouvert === id ? null : id;
    try { if(ouvert) sessionStorage.setItem(CLE, String(ouvert)); else sessionStorage.removeItem(CLE); } catch(e){}
    majEtat();
    if(ouvert){
      var c = document.querySelector('#' + LISTE + ' .item-card.sh-acc[data-sh="' + ouvert + '"]');
      if(c && c.scrollIntoView) setTimeout(function(){ c.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60);
    }
  }

  // Clic / clavier sur la ligne fermée
  document.addEventListener('click', function(e){
    var s = e.target.closest && e.target.closest('#' + LISTE + ' .sh-sum'); if(!s) return;
    var c = s.closest('.item-card.sh-acc'); if(c) basculer(Number(c.dataset.sh));
  });
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Enter' && e.key !== ' ') return;
    var s = e.target.closest && e.target.closest('#' + LISTE + ' .sh-sum'); if(!s) return;
    e.preventDefault(); var c = s.closest('.item-card.sh-acc'); if(c) basculer(Number(c.dataset.sh));
  });

  // Après chaque affichage de la liste
  var base = renderShoots;
  renderShoots = function(){
    var r = base.apply(this, arguments);
    try { ranger(); } catch(e){ if(window.console) console.error('seances-liste', e); }
    return r;
  };
  window.shOuvrir = function(id){ ouvert = Number(id) || null; majEtat(); };
  // Les autres fichiers ajoutent leurs boutons (galerie, moodboard, publication, rappels) un peu après : on les range aussi
  var t = null, obs = null;
  function surveiller(){
    var l = document.getElementById(LISTE); if(!l || obs) return;
    obs = new MutationObserver(function(){ clearTimeout(t); t = setTimeout(function(){ try { ranger(); } catch(e){} }, 120); });
    obs.observe(l, { childList: true, subtree: true });
  }
  surveiller(); setTimeout(surveiller, 1500);
  try { ranger(); } catch(e){}

  // ---------- Le style ----------
  if(!document.getElementById('shCss')){
    var st = document.createElement('style'); st.id = 'shCss';
    st.textContent = '\n' +
'#shootsList .item-card.sh-acc{padding:0 !important;overflow:hidden;transition:transform .22s ease,border-color .2s ease,box-shadow .25s ease,background .25s ease,opacity .25s ease}\n' +
'#shootsList .item-card.sh-acc.open{border-color:var(--accent) !important;background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 30%,var(--card)),color-mix(in srgb,var(--accent) 11%,var(--card))) !important;box-shadow:0 0 0 2px var(--accent),0 16px 36px -14px color-mix(in srgb,var(--accent) 65%,transparent);transform:translateY(-1px)}\n' +
'#shootsList:has(.item-card.sh-acc.open) .item-card.sh-acc:not(.open){opacity:.62}\n' +
'#shootsList:has(.item-card.sh-acc.open) .item-card.sh-acc:not(.open):hover{opacity:1}\n' +
'#shootsList .item-card.sh-acc.open .sh-body{border-top-color:color-mix(in srgb,var(--accent) 35%,transparent)}\n' +
'.sh-sum{display:flex;align-items:flex-start;gap:12px;padding:16px 14px;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none}\n' +
'.sh-sum:active{background:color-mix(in srgb,var(--accent) 8%,transparent)}\n' +
'.sh-sum:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}\n' +
'.sh-ico{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:var(--card2);color:var(--accent)}\n' +
'.sh-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}\n' +
'.sh-t{font-size:16px;line-height:1.3;font-weight:700;color:var(--text);word-break:break-word}\n' +
'.sh-d{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;font-size:13px;color:var(--muted);line-height:1.4}\n' +
'.sh-dd{white-space:nowrap}\n' +
'.sh-d em{font-style:normal;color:var(--accent-2,var(--accent));font-weight:700;white-space:nowrap}\n' +
'.sh-body svg.ag-i{display:inline-block !important;vertical-align:-3px;margin-right:6px}\n' +
'.sh-body .sh-b svg.ag-i{display:block !important;margin:0;vertical-align:baseline}\n' +
'.sh-ch{display:flex;gap:6px;flex-wrap:wrap}\n' +
'.sh-r{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:10px;padding-top:2px}\n' +
'.sh-p{font-size:15px;font-weight:800;color:var(--green);white-space:nowrap}\n' +
'.sh-cv{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:color-mix(in srgb,var(--accent) 20%,transparent);color:var(--accent-2,var(--accent));transition:transform .28s cubic-bezier(.3,1.3,.5,1),background .2s ease,color .2s ease}\n' +
'.sh-cv svg{width:22px !important;height:22px !important;stroke-width:2.8;transform:rotate(90deg)}\n' +
'.open .sh-cv{transform:rotate(180deg);background:var(--accent);color:var(--on-accent,#0d0f0c)}\n' +
'.sh-body{display:none;padding:2px 14px 16px;border-top:1px solid var(--border)}\n' +
'.open .sh-body{display:block;animation:shOuvre .26s ease-out}\n' +
'@keyframes shOuvre{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}\n' +
'.sh-body > .head{margin:12px 0 0 !important;padding:0 !important;border:0 !important}\n' +
'.sh-body > .head .name,.sh-body > .amt{display:none !important}\n' +
'.sh-dup{display:none !important}\n' +
'.sh-body .ex-ck-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin-top:12px;font-size:14px;font-weight:600}\n' +
'.sh-body .actions{display:grid !important;grid-template-columns:1fr 1fr;gap:8px !important;margin-top:6px !important}\n' +
'.sh-gh{grid-column:1/-1;font-size:12px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--accent);margin:14px 0 2px}\n' +
'.sh-b{display:flex !important;align-items:center;justify-content:center;gap:8px;width:100% !important;min-height:50px !important;height:auto !important;margin:0 !important;padding:10px 12px !important;flex:none !important;font-size:14px !important;font-weight:600 !important;line-height:1.2;text-align:center;border-radius:14px !important;transition:transform .12s ease}\n' +
'.sh-b:active{transform:scale(.97)}\n' +
'.sh-b svg{flex:none}\n' +
'.sh-b.sh-pri{grid-column:1/-1;min-height:54px;font-size:15px !important;font-weight:800 !important}\n' +
'.sh-b.sh-warn{color:var(--yellow,#e0b04a) !important;border-color:color-mix(in srgb,var(--yellow,#e0b04a) 55%,transparent) !important}\n' +
'.sh-b.sh-danger{color:var(--red) !important;border-color:var(--red) !important;background:color-mix(in srgb,var(--red) 8%,transparent) !important}\n' +
'.sh-b.sh-etat{grid-column:1/-1;opacity:.85;cursor:default}\n' +
'.sh-b.sh-off{opacity:.75}\n' +
'@media (min-width:760px){.sh-body .actions{grid-template-columns:repeat(3,1fr)}.sh-b.sh-pri{grid-column:span 3}}\n' +
'@media (prefers-reduced-motion:reduce){.open .sh-body{animation:none}.sh-cv,.sh-b,#shootsList .item-card.sh-acc{transition:none}}\n';
    document.head.appendChild(st);
  }
})();
