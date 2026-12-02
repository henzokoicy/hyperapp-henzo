// ============================================================
// PORTAIL MEMBRE : inscription, connexion, attente de confirmation
// Cette page ne charge RIEN de la Super App. La protection est dans la base (RLS).
// Adresse d'invitation : membre.html?a=IDENTIFIANT_DE_L_ADMIN
// ============================================================
(function(){
  var SUPABASE_URL = 'https://lzxvktkryxizclkdetaa.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_L4Udla2VCbZsNjdm9IRuJw_ExshPrPc';
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  var app = document.getElementById('app');
  var qui = document.getElementById('qui');
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var CLE_ADMIN = 'portail_admin';
  var sondage = null;
  var courant = null;   // { user, membre }

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function lire(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function ecrire(k, v){ try { if(v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch(e){} }

  // L'admin qui a invité : lu dans l'adresse, puis gardé (le lien de confirmation e-mail peut le perdre)
  function adminId(){
    try {
      var a = new URLSearchParams(location.search).get('a');
      if(a && UUID.test(a)){ ecrire(CLE_ADMIN, a.toLowerCase()); return a.toLowerCase(); }
    } catch(e){}
    var s = lire(CLE_ADMIN);
    return s && UUID.test(s) ? s : null;
  }

  function erreurFr(e){
    var m = String((e && e.message) || e || '').toLowerCase();
    if(m.indexOf('invalid login') >= 0) return 'E-mail ou mot de passe incorrect.';
    if(m.indexOf('not confirmed') >= 0) return 'Confirme d\'abord ton e-mail : ouvre le message que tu as reçu.';
    if(m.indexOf('already registered') >= 0 || m.indexOf('already been registered') >= 0) return 'Un compte existe déjà avec cet e-mail. Utilise « Se connecter ».';
    if(m.indexOf('password') >= 0 && (m.indexOf('least') >= 0 || m.indexOf('weak') >= 0 || m.indexOf('short') >= 0)) return 'Mot de passe trop faible : au moins 8 caractères.';
    if(m.indexOf('rate limit') >= 0 || m.indexOf('too many') >= 0) return 'Trop d\'essais. Attends une minute puis réessaie.';
    if(m.indexOf('valid email') >= 0 || m.indexOf('invalid email') >= 0) return 'Cette adresse e-mail n\'est pas valide.';
    if(m.indexOf('failed to fetch') >= 0 || m.indexOf('network') >= 0) return 'Pas de connexion. Vérifie internet puis réessaie.';
    return 'Une erreur est survenue. Réessaie dans un instant.';
  }

  function vue(html){ app.onclick = null; app.onchange = null; app.innerHTML = html; }
  function msg(id, texte, type){ var el = document.getElementById(id); if(el) el.innerHTML = texte ? '<div class="msg ' + (type || '') + '">' + esc(texte) + '</div>' : ''; }
  function arreterSondage(){ if(sondage){ clearInterval(sondage); sondage = null; } }

  // ---------- Connexion / inscription ----------
  function vueAuth(mode, info){
    arreterSondage(); courant = null; qui.textContent = '';
    var ins = mode === 'inscription';
    var lien = adminId();
    vue('<div class="card"><h1>' + (ins ? 'Créer mon compte' : 'Se connecter') + '</h1>' +
      '<p>' + (ins ? 'Ton compte restera sans accès jusqu\'à la confirmation de Henzo.' : 'Entre ton e-mail et ton mot de passe.') + '</p>' +
      '<div class="tabs"><button class="tab' + (ins ? '' : ' on') + '" data-m="connexion">Se connecter</button><button class="tab' + (ins ? ' on' : '') + '" data-m="inscription">Créer un compte</button></div>' +
      '<form id="f" novalidate>' +
      (ins ? '<label for="nom">Ton prénom et nom</label><input id="nom" autocomplete="name" maxlength="80">' : '') +
      '<label for="em">E-mail</label><input id="em" type="email" autocomplete="email" inputmode="email">' +
      '<label for="pw">Mot de passe' + (ins ? ' (8 caractères minimum)' : '') + '</label><input id="pw" type="password" autocomplete="' + (ins ? 'new-password' : 'current-password') + '">' +
      '<button class="btn" id="go" type="submit">' + (ins ? 'Créer mon compte' : 'Entrer') + '</button></form>' +
      '<div id="m"></div></div>' +
      (!lien ? '<div class="card"><p>Pour rejoindre l\'équipe, utilise le lien que Henzo t\'a envoyé. Sans ce lien, ta demande ne peut pas arriver jusqu\'à lui.</p></div>' : ''));
    if(info) msg('m', info.texte, info.type);
    Array.prototype.forEach.call(app.querySelectorAll('.tab'), function(b){ b.onclick = function(){ vueAuth(b.getAttribute('data-m')); }; });
    document.getElementById('f').onsubmit = function(ev){ ev.preventDefault(); envoyer(ins); };
  }

  async function envoyer(ins){
    var em = (document.getElementById('em').value || '').trim();
    var pw = document.getElementById('pw').value || '';
    var nom = ins ? (document.getElementById('nom').value || '').trim() : '';
    var go = document.getElementById('go');
    if(!em || !pw){ msg('m', 'Remplis ton e-mail et ton mot de passe.', 'bad'); return; }
    if(ins && !nom){ msg('m', 'Écris ton prénom et nom.', 'bad'); return; }
    if(ins && pw.length < 8){ msg('m', 'Le mot de passe doit avoir au moins 8 caractères.', 'bad'); return; }
    go.disabled = true; msg('m', '');
    try {
      if(ins){
        var r = await sb.auth.signUp({ email: em, password: pw, options: { data: { nom: nom }, emailRedirectTo: location.origin + location.pathname } });
        if(r.error) throw r.error;
        if(!r.data.session){
          vue('<div class="card"><span class="etat">E-mail à confirmer</span><h1>Vérifie ta boîte mail</h1><p>Nous avons envoyé un message à <b>' + esc(em) + '</b>. Ouvre-le et touche le lien pour confirmer ton adresse.</p><p>Ensuite, ta demande sera envoyée à Henzo.</p><button class="btn sec" id="retour">Retour</button></div>');
          document.getElementById('retour').onclick = function(){ vueAuth('connexion'); };
          return;
        }
        return demarrer(r.data.session.user);
      }
      var s = await sb.auth.signInWithPassword({ email: em, password: pw });
      if(s.error) throw s.error;
      demarrer(s.data.user);
    } catch(e){ msg('m', erreurFr(e), 'bad'); go.disabled = false; }
  }

  // ---------- Après connexion : retrouver ou créer la demande ----------
  async function demarrer(user){
    vue('<div class="card"><p>Chargement...</p></div>');
    try {
      var adm = adminId();
      var r = await sb.from('portail_membres').select('*').eq('membre_id', user.id);
      if(r.error) throw r.error;
      var liste = r.data || [];
      var m = null;
      for(var i = 0; i < liste.length; i++){ if(!adm || liste[i].admin_id === adm){ m = liste[i]; break; } }
      if(!m && !adm && liste.length) m = liste[0];
      if(!m){
        if(!adm) return vueSansLien(user);
        if(adm === user.id) return vueMessage(user, 'Compte principal', 'Ce compte est celui de Henzo. Le portail est réservé aux membres de l\'équipe : utilise l\'application habituelle.');
        var meta = user.user_metadata || {};
        var ins = await sb.from('portail_membres').insert({ admin_id: adm, membre_id: user.id, nom: meta.nom || '', email: user.email }).select().single();
        if(ins.error) throw ins.error;
        m = ins.data;
      }
      courant = { user: user, membre: m };
      qui.textContent = m.nom || user.email || '';
      afficher();
      arreterSondage();
      sondage = setInterval(rafraichir, 20000);
    } catch(e){
      vue('<div class="card"><h1>Oups</h1><p>' + esc(erreurFr(e)) + '</p><button class="btn" id="re">Réessayer</button><button class="lien" id="so">Se déconnecter</button></div>');
      document.getElementById('re').onclick = function(){ demarrer(user); };
      document.getElementById('so').onclick = sortir;
    }
  }

  // Retrait ou refus pris en compte vite : on relit son état régulièrement et au retour sur la page
  async function rafraichir(){
    if(!courant) return;
    try {
      var r = await sb.from('portail_membres').select('*').eq('id', courant.membre.id).maybeSingle();
      if(r.error) return;
      if(!r.data){ if(courant.affiche !== 'retire'){ courant.membre = { id: courant.membre.id, statut: 'retire', nom: courant.membre.nom }; afficher(); } return; }
      var change = r.data.statut !== courant.affiche;   // ce qui est réellement à l'écran
      courant.membre = r.data;
      if(change) afficher();
      else if(r.data.statut === 'accepte') afficher(true);   // mise à jour douce : on ne dérange pas ce qui est en train d'être écrit
    } catch(e){}
  }
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) rafraichir(); });

  function vueSansLien(user){
    qui.textContent = user.email || '';
    vue('<div class="card"><span class="etat">Lien manquant</span><h1>Il manque ton lien d\'invitation</h1><p>Ton compte existe, mais on ne sait pas à quelle équipe il doit se rattacher.</p><p>Demande à Henzo de t\'envoyer son lien d\'invitation, ouvre-le, puis reconnecte-toi.</p><button class="btn sec" id="so">Se déconnecter</button></div>');
    document.getElementById('so').onclick = sortir;
  }
  function vueMessage(user, etat, texte){
    qui.textContent = user.email || '';
    vue('<div class="card"><span class="etat">' + esc(etat) + '</span><h1>' + esc(etat) + '</h1><p>' + esc(texte) + '</p><button class="btn sec" id="so">Se déconnecter</button></div>');
    document.getElementById('so').onclick = sortir;
  }

  // ---------- Écrans selon l'état ----------
  function afficher(doux){
    var m = courant && courant.membre; if(!m) return;
    courant.affiche = m.statut;
    if(m.statut !== 'accepte'){ courant.vue = null; courant.seance = null; }
    var bout = '<button class="btn sec" id="maj">Vérifier maintenant</button><button class="lien" id="so">Se déconnecter</button>';
    if(m.statut === 'en_attente'){
      vue('<div class="card"><span class="etat">En attente</span><h1>Demande envoyée</h1><p>Ton compte est créé. <b>Henzo doit maintenant le confirmer.</b></p><p>Tant que ce n\'est pas fait, tu n\'as accès à rien. Cette page se met à jour toute seule dès qu\'il a répondu.</p>' + bout + '</div>');
    } else if(m.statut === 'refuse'){
      vue('<div class="card"><span class="etat bad">Refusée</span><h1>Demande refusée</h1><p>Henzo n\'a pas accepté cette demande. Contacte-le directement si tu penses que c\'est une erreur.</p><button class="lien" id="so">Se déconnecter</button></div>');
    } else if(m.statut === 'retire'){
      vue('<div class="card"><span class="etat bad">Accès retiré</span><h1>Ton accès a été retiré</h1><p>Tu ne peux plus voir les éléments de l\'équipe. Contacte Henzo pour plus d\'informations.</p><button class="lien" id="so">Se déconnecter</button></div>');
    } else if(m.statut === 'accepte'){
      if(courant.vue && courant.vue.id) seance(courant.vue.id, doux === true);
      else if(doux === true && app.querySelector('.np.ouvert')) return;   // il écrit un commentaire : on ne touche à rien
      else espace();
      return;
    }
    var maj = document.getElementById('maj'); if(maj) maj.onclick = function(){ maj.disabled = true; rafraichir().then(function(){ maj.disabled = false; }); };
    var so = document.getElementById('so'); if(so) so.onclick = sortir;
  }

  // ---------- Mon espace : les séances partagées ----------
  var NIV = { voir: 'Lecture seule', cocher: 'Tu peux cocher', noter: 'Tu peux cocher et noter' };
  function jolie(d){ if(!d) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); } catch(e){ return d; } }
  function estImage(s){ return typeof s === 'string' && /^(https?:\/\/|data:image\/)/i.test(s); }

  // Trois onglets : Séances (planning), Tâches, Kits. Chaque onglet ne lit que ce que Henzo a partagé (règles de la base).
  async function espace(onglet){
    if(!courant || courant.membre.statut !== 'accepte') return;
    courant.vue = null; courant.seance = null; courant.alerte = null;
    if(typeof onglet === 'string') courant.onglet = onglet;
    var on = courant.onglet || 'seances', corps = '';
    try {
      corps = on === 'taches' ? await corpsTaches() : on === 'kits' ? await corpsKits() : await corpsSeances();
    } catch(e){ corps = '<p>Impossible de charger cette partie. Vérifie ta connexion.</p>'; }
    if(!courant || courant.membre.statut !== 'accepte' || courant.vue) return;
    var tabs = [['seances', 'Séances'], ['taches', 'Tâches'], ['kits', 'Kits']].map(function(t){
      return '<button type="button" class="tab' + (t[0] === on ? ' on' : '') + '" data-o="' + t[0] + '">' + t[1] + '</button>';
    }).join('');
    vue('<div class="card"><span class="etat ok">Accès confirmé</span><h1>Mon espace</h1><div class="tabs">' + tabs + '</div><div id="mm"></div>' + corps + '<button class="lien" id="so">Se déconnecter</button></div>');
    Array.prototype.forEach.call(app.querySelectorAll('.seance'), function(b){ b.onclick = function(){ seance(Number(b.getAttribute('data-id'))); }; });
    app.onclick = clicEspace;
    document.getElementById('so').onclick = sortir;
  }

  async function corpsSeances(){
    var r = await sb.rpc('portail_mes_seances');
    var l = (r && r.data) || [];
    if(!l.length) return '<p>Henzo ne t\'a encore partagé aucune séance. Elles apparaîtront ici.</p>';
    var auj = new Date().toISOString().slice(0, 10), avenir = [], passees = [];
    l.forEach(function(s){ (!s.date_evt || s.date_evt >= auj ? avenir : passees).push(s); });
    function bloc(titre, L){
      if(!L.length) return '';
      return '<div class="grp">' + titre + '</div>' + L.map(function(s){
        return '<button type="button" class="seance" data-id="' + esc(s.id) + '"><b>' + esc(s.titre || 'Séance') + '</b><span>' + esc([jolie(s.date_evt), s.heure, s.lieu].filter(Boolean).join(' - ')) + '</span><em>' + esc(NIV[s.droit] || '') + '</em></button>';
      }).join('');
    }
    return '<p>Touche une séance pour l\'ouvrir.</p>' + bloc('À venir', avenir) + bloc('Passées', passees.reverse());
  }

  async function corpsKits(){
    var r = await sb.rpc('portail_mes_kits');
    var l = (r && r.data) || [];
    if(!l.length) return '<p>Henzo ne t\'a encore partagé aucun kit.</p>';
    return '<p>Ce que contient chaque kit (lecture seule).</p>' + l.map(function(k){
      var items = Array.isArray(k.items) ? k.items : [];
      return '<details class="kit"><summary><b>' + esc(k.nom || 'Kit') + '</b>' + (k.lieu ? '<span>' + esc(k.lieu) + '</span>' : '') + '<em>' + items.length + ' élément' + (items.length > 1 ? 's' : '') + '</em></summary>' +
        (k.description ? '<p class="kd">' + esc(k.description) + '</p>' : '') +
        items.filter(function(i){ return i && i.nom; }).map(function(i){
          var sous = Array.isArray(i.sous) ? i.sous.filter(function(x){ return x && x.nom; }) : [];
          return '<div class="ki">' + (estImage(i.photo) ? '<img class="th" src="' + esc(i.photo) + '" alt="" loading="lazy">' : '') + '<div class="nm"><b>' + esc(i.nom) + '</b>' + ((Number(i.qte) || 1) > 1 ? ' <span class="q">x' + Number(i.qte) + '</span>' : '') +
            (i.detail ? '<small>' + esc(i.detail) + '</small>' : '') + sous.map(function(x){ return '<small>dedans : ' + esc(x.nom) + ((Number(x.qte) || 1) > 1 ? ' x' + Number(x.qte) : '') + '</small>'; }).join('') + '</div></div>';
        }).join('') + '</details>';
    }).join('');
  }

  var TACHE_ETAT = { a_faire: ['À faire', ''], fait: ['Faite, en attente de Henzo', 'ok'], valide: ['Validée par Henzo', 'ok'] };
  async function corpsTaches(){
    var r = await sb.from('portail_taches').select('*').order('id', { ascending: false });
    if(r.error) throw r.error;
    var l = r.data || [];
    if(!l.length) return '<p>Henzo ne t\'a donné aucune tâche pour l\'instant.</p>';
    var auj = new Date().toISOString().slice(0, 10);
    return l.map(function(t){
      var e = TACHE_ETAT[t.statut] || [t.statut, ''], retard = t.statut === 'a_faire' && t.echeance && t.echeance < auj;
      return '<div class="tache" data-id="' + esc(t.id) + '"><div class="nm"><b>' + esc(t.titre) + '</b>' +
        '<span class="etat ' + (retard ? 'bad' : e[1]) + '">' + esc(retard ? 'En retard' : e[0]) + '</span>' +
        (t.detail ? '<small>' + esc(t.detail) + '</small>' : '') + (t.echeance ? '<small>Pour le ' + esc(jolie(t.echeance)) + '</small>' : '') +
        (t.commentaire ? '<small>Ton commentaire : ' + esc(t.commentaire) + '</small>' : '') + '</div>' +
        (t.statut === 'a_faire' ? '<button type="button" class="mini" data-t="faire">Marquer fait</button>' : t.statut === 'fait' ? '<button type="button" class="mini" data-t="defaire">Pas encore fait</button>' : '') +
        '</div>' +
        (t.statut === 'a_faire' ? '<div class="np" data-id="' + esc(t.id) + '"><textarea maxlength="300" rows="2" placeholder="Un mot pour Henzo (facultatif)"></textarea><div class="pm"></div><div class="rb"><button type="button" class="btn" data-t="confirmer">Confirmer</button><button type="button" class="btn sec" data-t="annuler">Annuler</button></div></div>' : '');
    }).join('');
  }

  async function clicEspace(ev){
    var o = ev.target.closest('[data-o]');
    if(o) return espace(o.getAttribute('data-o'));
    var b = ev.target.closest('[data-t]'); if(!b || !courant) return;
    var zone = b.closest('.tache, .np'), id = zone ? Number(zone.getAttribute('data-id')) : NaN, a = b.getAttribute('data-t');
    var np = Array.prototype.filter.call(app.querySelectorAll('.np'), function(x){ return Number(x.getAttribute('data-id')) === id; })[0];
    if(a === 'faire'){ if(np){ np.classList.toggle('ouvert'); var ta = np.querySelector('textarea'); if(np.classList.contains('ouvert') && ta) ta.focus(); } return; }
    if(a === 'annuler'){ if(np) np.classList.remove('ouvert'); return; }
    if(occupe) return;
    var fait = a === 'confirmer', commentaire = fait && np ? np.querySelector('textarea').value.trim() : null;
    if(a !== 'confirmer' && a !== 'defaire') return;
    occupe = true; b.disabled = true;
    var r;
    try { r = await sb.rpc('portail_tache_maj', { p_id: id, p_fait: fait, p_commentaire: commentaire }); } catch(e){ r = { error: e }; }
    occupe = false;
    if(r && r.error){ b.disabled = false; return refuse(r.error); }
    espace('taches');
  }

  // ---------- Une séance : la checklist à vérifier ----------
  // Ce que le membre coche n'est JAMAIS écrit dans ta checklist : tout va dans portail_coches (et le journal).
  var occupe = false;
  async function seance(id, doux){
    if(!courant || courant.membre.statut !== 'accepte') return;
    courant.vue = { id: id };
    var s, c;
    try {
      s = await sb.rpc('portail_ma_seance', { p_prep: id });
      c = await sb.from('portail_coches').select('id,item_ref,etat,note,photo_url').eq('preparation_id', id).order('id');
    } catch(e){ s = { error: e }; c = {}; }
    if(!courant || courant.membre.statut !== 'accepte' || !courant.vue || courant.vue.id !== id) return;
    if(s.error || c.error){
      if(!doux){ vue('<div class="card"><h1>Oups</h1><p>Impossible de charger la séance. Vérifie ta connexion.</p><button class="btn" id="re">Réessayer</button><button class="lien" id="ret">Retour aux séances</button></div>'); document.getElementById('re').onclick = function(){ seance(id); }; document.getElementById('ret').onclick = espace; }
      return;
    }
    var row = s.data && s.data[0];
    if(!row){ courant.vue = null; return espace(); }   // l'accès à cette séance a été retiré
    var etat = {};
    (c.data || []).forEach(function(x){ etat[x.item_ref] = x; });   // la plus récente gagne
    var sig = row.droit + '|' + (c.data || []).length + '|' + (Array.isArray(row.items) ? row.items.length : 0);
    if(doux && courant.sig === sig) return;
    if(doux && app.querySelector('.np.ouvert')) return;   // il est en train d'écrire : on ne touche à rien
    courant.sig = sig; courant.seance = { row: row, etat: etat };
    dessiner();
  }

  function dessiner(){
    var S = courant.seance, row = S.row, etat = S.etat, droit = row.droit;
    var peutCocher = droit === 'cocher' || droit === 'noter', peutNoter = droit === 'noter';
    var items = (Array.isArray(row.items) ? row.items : []).filter(function(i){ return i && i.nom && !i.inutile; });
    var groupes = [], idx = {};
    items.forEach(function(i){ var g = i.cat || 'Essentiel'; if(!(g in idx)){ idx[g] = groupes.length; groupes.push({ nom: g, L: [] }); } groupes[idx[g]].L.push(i); });
    var ver = 0, man = 0;
    items.forEach(function(i){ var e = etat[String(i.id)]; if(e && e.etat === 'pris') ver++; else if(e && e.etat === 'manque') man++; });
    var pct = items.length ? Math.round(ver * 100 / items.length) : 0;
    var h = '<div class="card"><button type="button" class="lien gauche" id="ret">Retour aux séances</button><h1>' + esc(row.titre || 'Séance') + '</h1>' +
      '<p>' + esc([jolie(row.date_evt), row.heure, row.lieu].filter(Boolean).join(' - ')) + '</p><span class="etat ok">' + esc(NIV[droit] || '') + '</span>';
    if(peutCocher) h += '<div class="bar"><i style="width:' + pct + '%"></i></div><p class="prog"><b>' + ver + ' sur ' + items.length + '</b> vérifiés' + (man ? ' - <span class="mq">' + man + ' à signaler</span>' : '') + '</p>';
    h += '<div id="mm"></div>';
    if(!items.length) h += '<p>Cette checklist est vide pour l\'instant.</p>';
    groupes.forEach(function(g){
      h += '<div class="grp">' + esc(g.nom) + '</div>';
      g.L.forEach(function(i){
        var ref = String(i.id), e = etat[ref], pris = e && e.etat === 'pris', manque = e && e.etat === 'manque';
        h += '<div class="it' + (pris ? ' pris' : '') + (i.sur_id && !i.chef ? ' sous' : '') + '" data-ref="' + esc(ref) + '">' +
          (peutCocher ? '<button type="button" class="cb' + (pris ? ' on' : '') + '" data-a="cocher" aria-pressed="' + (pris ? 'true' : 'false') + '" aria-label="Cocher ' + esc(i.nom) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>' : '<span class="pt"></span>') +
          (estImage(i.photo) ? '<img class="th" src="' + esc(i.photo) + '" alt="" loading="lazy">' : '') +
          '<div class="nm"><b>' + esc(i.nom) + '</b>' + ((Number(i.qte) || 1) > 1 ? ' <span class="q">x' + Number(i.qte) + '</span>' : '') +
          (i.detail ? '<small>' + esc(i.detail) + '</small>' : '') +
          (manque ? '<span class="mq">Signalé' + (e.note ? ' : ' + esc(e.note) : '') + '</span>' : '') + '</div>' +
          (peutNoter ? '<button type="button" class="mini" data-a="manque">Il manque</button>' : '') + '</div>' +
          (peutNoter ? '<div class="np" data-ref="' + esc(ref) + '"><textarea maxlength="300" rows="2" placeholder="Ce qui manque ou ce qui ne va pas"></textarea>' +
            '<label class="ph"><input type="file" accept="image/*" capture="environment">Ajouter une photo</label><div class="phn"></div><div class="pm"></div>' +
            '<div class="rb"><button type="button" class="btn" data-a="envoyer">Envoyer</button><button type="button" class="btn sec" data-a="annuler">Annuler</button></div></div>' : '');
      });
    });
    h += '<button type="button" class="lien" id="act">Actualiser</button></div>';
    vue(h);
    if(courant.alerte) msg('mm', courant.alerte, 'bad');
    document.getElementById('ret').onclick = espace;
    document.getElementById('act').onclick = function(){ seance(row.id); };
    app.onclick = clicSeance;
    app.onchange = function(ev){
      var f = ev.target;
      if(f && f.type === 'file'){ var n = f.parentElement.nextElementSibling; if(n) n.textContent = f.files && f.files[0] ? 'Photo prête : ' + f.files[0].name : ''; }
    };
  }

  function panneau(ref){ return Array.prototype.filter.call(app.querySelectorAll('.np'), function(x){ return x.getAttribute('data-ref') === ref; })[0]; }
  async function enregistrerCoche(ref, champs){
    var S = courant.seance;
    var r = await sb.from('portail_coches').insert(Object.assign({ admin_id: courant.membre.admin_id, preparation_id: S.row.id, item_ref: ref }, champs));
    return r.error || null;
  }
  function refuse(err){
    var texte = err && err.code === '42501' ? 'Ton accès a peut-être changé. La page se met à jour.' : 'Impossible d\'enregistrer. Vérifie ta connexion puis réessaie.';
    if(courant) courant.alerte = texte;
    msg('mm', texte, 'bad');
    if(err && err.code === '42501') rafraichir();
  }
  async function clicSeance(ev){
    var b = ev.target.closest('[data-a]'); if(!b || !courant || !courant.seance) return;
    var a = b.getAttribute('data-a'), zone = b.closest('.it, .np'), ref = zone ? zone.getAttribute('data-ref') : null;
    if(a === 'manque'){ var np = panneau(ref); if(np){ np.classList.toggle('ouvert'); var ta = np.querySelector('textarea'); if(np.classList.contains('ouvert') && ta) ta.focus(); } return; }
    if(a === 'annuler'){ var p2 = panneau(ref); if(p2) p2.classList.remove('ouvert'); return; }
    if(occupe) return;
    var etat = courant.seance.etat;
    if(a === 'cocher'){
      occupe = true; b.disabled = true;
      var nouveau = etat[ref] && etat[ref].etat === 'pris' ? 'pas_pris' : 'pris';
      var err = await enregistrerCoche(ref, { etat: nouveau });
      occupe = false;
      if(err){ b.disabled = false; return refuse(err); }
      etat[ref] = { item_ref: ref, etat: nouveau }; courant.alerte = null; courant.sig = null; dessiner();
    } else if(a === 'envoyer'){
      var pn = panneau(ref), note = pn.querySelector('textarea').value.trim(), f = pn.querySelector('input[type=file]').files[0], pm = pn.querySelector('.pm');
      if(!note && !f){ pm.textContent = 'Écris ce qui manque, ou ajoute une photo.'; return; }
      occupe = true; b.disabled = true; pm.textContent = 'Envoi...';
      var photo = null;
      try { photo = f ? await reduire(f) : null; } catch(e){ occupe = false; b.disabled = false; pm.textContent = 'Cette photo ne peut pas être lue. Essaie-en une autre.'; return; }
      var err2 = await enregistrerCoche(ref, { etat: 'manque', note: note || null, photo_url: photo });
      occupe = false;
      if(err2){ b.disabled = false; pm.textContent = ''; return refuse(err2); }
      etat[ref] = { item_ref: ref, etat: 'manque', note: note, photo_url: photo }; courant.alerte = null; courant.sig = null; dessiner();
    }
  }
  // Photo réduite sur le téléphone (800 px, JPEG) avant l'envoi : rapide et légère
  function reduire(file){
    return new Promise(function(ok, ko){
      var fr = new FileReader();
      fr.onerror = ko;
      fr.onload = function(){
        var im = new Image();
        im.onerror = ko;
        im.onload = function(){
          var k = Math.min(1, 800 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          var q = 0.7, d = cv.toDataURL('image/jpeg', q);
          while(d.length > 300000 && q > 0.3){ q -= 0.15; d = cv.toDataURL('image/jpeg', q); }
          ok(d);
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  async function sortir(){
    arreterSondage();
    try { await sb.auth.signOut(); } catch(e){}
    vueAuth('connexion');
  }

  // ---------- Démarrage ----------
  (async function(){
    adminId();
    try {
      var s = await sb.auth.getSession();
      if(s && s.data && s.data.session) return demarrer(s.data.session.user);
    } catch(e){}
    vueAuth(adminId() ? 'inscription' : 'connexion');
  })();
})();
