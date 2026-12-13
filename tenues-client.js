// Photos de tenues (ou d'exemples) d'une option, côté client : pages tarifs.html et reserver.html.
// - Les photos sont toujours visibles sous l'option. Tant que le client n'a pas pris l'option (bouton +), elles sont grisées.
// - Une fois l'option prise : « Choisissez votre tenue », un tap sur une photo la choisit (autant de tenues que la quantité).
// - Une loupe ouvre la photo en grand (avec un bouton pour la choisir).
// - Le choix part avec la demande : lignes « Tenue choisie ... [img:adresse] » dans le message (Henzo voit les photos).
// Chaque page donne : TN.qtyOf(cle) (quantité de l'option) et TN.rerender() (redessiner la page).
(function(){
  var TN = window.TN = { sel: {}, reg: {}, qtyOf: function(){ return 0; }, rerender: function(){} };
  var CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var ZOOM = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>';
  function e(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function liste(o){ return o && o.details && Array.isArray(o.details.galerie) ? o.details.galerie.filter(function(p){ return p && p.u; }) : []; }
  function choisies(key){ var q = TN.qtyOf(key) || 0, a = TN.sel[key] || []; if(a.length > q){ a = TN.sel[key] = a.slice(0, q); } return a; }

  // HTML sous la ligne d'une option (vide s'il n'y a pas de photos)
  TN.html = function(o, key){
    var g = liste(o); if(!g.length) return '';
    TN.reg[key] = { id: o.id, name: o.name, g: g };
    var q = TN.qtyOf(key) || 0, on = q > 0, a = on ? choisies(key) : [];
    var h = '<div class="tn ' + (on ? 'on' : 'off') + '"><div class="tn-t">' + (on ? 'Choisissez votre tenue' + (q > 1 ? ' <em>' + a.length + ' / ' + q + '</em>' : (a.length ? ' <em>choisie</em>' : '')) : 'Les tenues disponibles <em>touchez + pour en choisir</em>') + '</div><div class="tn-g">';
    g.forEach(function(p, i){
      var s = a.indexOf(i) >= 0;
      h += '<div class="tn-i' + (s ? ' sel' : '') + '"><img src="' + e(p.u) + '" alt="Tenue ' + (i + 1) + '" loading="lazy" onclick="event.stopPropagation();TN.tap(\'' + key + '\',' + i + ')">' +
        '<b>' + (i + 1) + '</b>' + (s ? '<i class="tn-k">' + CHECK + '</i>' : '') +
        '<button type="button" class="tn-z" aria-label="Agrandir" onclick="event.stopPropagation();TN.zoom(\'' + key + '\',' + i + ')">' + ZOOM + '</button></div>';
    });
    return h + '</div></div>';
  };
  TN.choisir = function(key, i){
    var q = TN.qtyOf(key) || 0; if(q < 1) return false;
    var a = (TN.sel[key] = choisies(key).slice()), k = a.indexOf(i);
    if(k >= 0) a.splice(k, 1); else if(a.length < q) a.push(i); else if(q === 1) a[0] = i; else a.shift(), a.push(i);
    TN.sel[key] = a; return true;
  };
  TN.tap = function(key, i){ if(TN.choisir(key, i)) TN.rerender(); else TN.zoom(key, i); };
  TN.zoom = function(key, i){
    var r = TN.reg[key]; if(!r) return;
    var b = document.getElementById('tnLb'); if(!b){ b = document.createElement('div'); b.id = 'tnLb'; document.body.appendChild(b); }
    b._k = key; b._i = i; show();
  };
  function show(){
    var b = document.getElementById('tnLb'); if(!b) return;
    var r = TN.reg[b._k], on = (TN.qtyOf(b._k) || 0) > 0, s = (TN.sel[b._k] || []).indexOf(b._i) >= 0, n = r.g.length;
    b.innerHTML = '<button type="button" class="tx" onclick="TN.fermer()" aria-label="Fermer">&times;</button>' +
      (n > 1 ? '<button type="button" class="tp" onclick="TN.aller(-1)" aria-label="Précédente">&#8249;</button><button type="button" class="tn2" onclick="TN.aller(1)" aria-label="Suivante">&#8250;</button>' : '') +
      '<img src="' + e(r.g[b._i].u) + '" alt="" onclick="TN.fermer()"><div class="tc">Tenue ' + (b._i + 1) + ' / ' + n + '</div>' +
      (on ? '<button type="button" class="tb' + (s ? ' sel' : '') + '" onclick="TN.depuisGrand()">' + (s ? 'Retirer ce choix' : 'Choisir cette tenue') + '</button>' : '<div class="tm">Touchez + sur l\'option pour pouvoir choisir</div>');
    b.style.display = 'flex';
  }
  TN.aller = function(d){ var b = document.getElementById('tnLb'), n = TN.reg[b._k].g.length; b._i = (b._i + d + n) % n; show(); };
  TN.fermer = function(){ var b = document.getElementById('tnLb'); if(b) b.style.display = 'none'; };
  TN.depuisGrand = function(){ var b = document.getElementById('tnLb'); TN.choisir(b._k, b._i); show(); TN.rerender(); };

  // Choix du client sous forme de lignes de texte (avec l'adresse de la photo entre [img:...]).
  // filtre(key) : true si cette option fait partie de la demande ; avecImg : ajouter les adresses des photos.
  TN.lignes = function(filtre, avecImg){
    var out = [];
    Object.keys(TN.sel).forEach(function(key){
      var r = TN.reg[key]; if(!r || (filtre && !filtre(key))) return;
      choisies(key).forEach(function(i){ if(r.g[i]) out.push('Tenue choisie (' + r.name + ') : n°' + (i + 1) + (avecImg ? ' [img:' + r.g[i].u + ']' : '')); });
    });
    return out;
  };
  // Pour l'adresse : « idOption:0-2,idOption:1 » (les numéros partent de 0)
  TN.versUrl = function(filtre, idDe){
    var out = [];
    Object.keys(TN.sel).forEach(function(key){ if(!TN.reg[key] || (filtre && !filtre(key))) return; var a = choisies(key); if(a.length) out.push(idDe(key) + ':' + a.join('-')); });
    return out.join(',');
  };
  TN.depuisUrl = function(txt, cleDe){
    String(txt || '').split(',').forEach(function(x){ var p = x.split(':'); if(p.length !== 2) return; var a = p[1].split('-').map(Number).filter(function(n){ return n >= 0 && n < 50; }); if(a.length) TN.sel[cleDe(p[0])] = a; });
  };

  var st = document.createElement('style');
  st.textContent = '.tn{flex:1 0 100%;margin-top:6px}.tn-t{font-size:13px;font-weight:600;margin:6px 0 8px}.tn-t em{font-style:normal;font-weight:500;font-size:12px;opacity:.7;margin-left:6px}' +
    '.tn-g{display:flex;flex-wrap:wrap;gap:8px}.tn-i{position:relative;width:64px;height:64px}.tn-i img{width:100%;height:100%;object-fit:cover;border-radius:10px;border:2px solid var(--line,rgba(255,255,255,.14));background:var(--card2,#222);cursor:pointer;display:block;transition:opacity .2s,filter .2s,border-color .2s}' +
    '.tn.off .tn-i img{opacity:.42;filter:grayscale(.7)}.tn.on .tn-i.sel img{border-color:var(--accent,#48A89A);box-shadow:0 0 0 2px var(--accent,#48A89A)}' +
    '.tn-i b{position:absolute;left:4px;bottom:4px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:rgba(0,0,0,.62);color:#fff;font-size:11px;line-height:18px;text-align:center}' +
    '.tn-k{position:absolute;right:-5px;top:-5px;width:22px;height:22px;border-radius:50%;background:var(--accent,#48A89A);color:#fff;display:flex;align-items:center;justify-content:center}' +
    '.tn-z{position:absolute;right:3px;bottom:3px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(0,0,0,.62);color:#fff;display:flex;align-items:center;justify-content:center;padding:0;cursor:zoom-in}' +
    '#tnLb{position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.93);display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px}' +
    '#tnLb img{max-width:94vw;max-height:72vh;border-radius:12px;object-fit:contain}' +
    '#tnLb button{border:0;color:#fff;cursor:pointer;font-family:inherit}#tnLb .tx,#tnLb .tp,#tnLb .tn2{position:absolute;background:rgba(255,255,255,.14);font-size:30px;line-height:1;width:48px;height:48px;border-radius:50%}' +
    '#tnLb .tx{top:14px;right:14px}#tnLb .tp{left:10px;top:50%;margin-top:-24px}#tnLb .tn2{right:10px;top:50%;margin-top:-24px}#tnLb .tc{color:#fff;font-size:13px}' +
    '#tnLb .tb{background:var(--accent,#48A89A);font-size:16px;font-weight:700;padding:14px 26px;border-radius:14px}#tnLb .tb.sel{background:rgba(255,255,255,.18)}#tnLb .tm{color:#fff;opacity:.75;font-size:13px}' +
    '.o{flex-wrap:wrap}';
  document.head.appendChild(st);
})();
