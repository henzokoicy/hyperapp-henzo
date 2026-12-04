// ============================================================
// CONSEILLER : un bouton « Conseils » dans chaque partie.
// Il lit tes données (règles simples, sans IA, sans réseau) et te propose
// des corrections. RIEN n'est supprimé sans ton accord : chaque conseil a
// « Corriger » (ou « Ouvrir ») et « Ignorer ».
// Les conseils ignorés sont gardés sur cet appareil (localStorage).
// ============================================================
(function(){
  'use strict';
  const CLE_IGNORE = 'ag_conseils_ignores';
  const J = 86400000;
  const esc = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  const ico = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 18) : '');
  const get = nom => {
    try {
      if(nom === 'notes') return typeof notes !== 'undefined' ? notes : [];
      if(nom === 'clients') return typeof clients !== 'undefined' ? clients : [];
      if(nom === 'shoots') return typeof shoots !== 'undefined' ? shoots : [];
      if(nom === 'txs') return typeof txs !== 'undefined' ? txs : [];
      if(nom === 'reminders') return typeof reminders !== 'undefined' ? reminders : [];
      if(nom === 'coffres') return typeof coffres !== 'undefined' ? coffres : [];
      if(nom === 'inspirations') return typeof inspirations !== 'undefined' ? inspirations : [];
    } catch(e){}
    return [];
  };
  const ignores = () => { try { return new Set(JSON.parse(localStorage.getItem(CLE_IGNORE) || '[]')); } catch(e){ return new Set(); } };
  const garderIgnores = set => { try { localStorage.setItem(CLE_IGNORE, JSON.stringify([...set])); } catch(e){} };
  const jours = d => { const t = new Date(d).getTime(); return isNaN(t) ? 0 : Math.floor((Date.now() - t) / J); };
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const RE_TEST = /\b(test|tests|essai|essais|azerty|qwerty|lorem|xxx+|asdf|aaa+|bidon)\b/i;
  const nomNote = n => (n.title || (n.content || '').slice(0, 40) || 'Note sans titre');
  const tel = s => String(s || '').replace(/\D/g, '');
  const ouvrirPage = nom => { const b = document.querySelector('.tab-btn[data-tab="' + nom + '"]') || null; if(typeof showTab === 'function') showTab(nom, b); };

  // ---------- Les règles ----------
  // Chaque conseil : { cle, partie, titre, detail, action:{texte, fait()} | null, voir() | null }
  function reglesNotes(){
    const out = [];
    const actives = get('notes').filter(n => !n.archived);
    const vus = {};
    actives.forEach(n => {
      const nom = nomNote(n);
      const archiver = async () => { const r = await dbUpdate('notes', n.id, { archived: true }); if(r){ n.archived = true; if(typeof renderNotes === 'function') renderNotes(); } };
      const voir = () => { ouvrirPage('notes'); setTimeout(() => { if(typeof openNoteModal === 'function') openNoteModal(n.id); }, 150); };
      const txt = (n.title || '') + ' ' + (n.content || '');
      if(!(n.title || '').trim() && (n.content || '').trim().length < 3){
        out.push({ cle: 'note-vide-' + n.id, partie: 'notes', titre: 'Note vide', detail: 'Elle ne contient presque rien. Tu peux l\'archiver.', action: { texte: 'Archiver', fait: archiver }, voir });
        return;
      }
      if(RE_TEST.test(txt) && txt.trim().length < 120){
        out.push({ cle: 'note-test-' + n.id, partie: 'notes', titre: 'Ressemble à un test : ' + nom, detail: 'Si c\'est un essai, tu peux l\'archiver. Elle reste dans les notes archivées.', action: { texte: 'Archiver', fait: archiver }, voir });
        return;
      }
      const k = norm(n.title) + '|' + norm(n.content);
      if(k !== '|'){
        if(vus[k]){ out.push({ cle: 'note-doublon-' + n.id, partie: 'notes', titre: 'Doublon : ' + nom, detail: 'Une autre note a exactement le même texte. Tu peux archiver celle-ci.', action: { texte: 'Archiver', fait: archiver }, voir }); return; }
        vus[k] = 1;
      }
      if(n.reminder_date && !n.reminder_sent && jours(n.reminder_date) >= 1){
        out.push({ cle: 'note-rappel-' + n.id, partie: 'notes', titre: 'Rappel passé : ' + nom, detail: 'Le rappel date d\'il y a ' + jours(n.reminder_date) + ' jours. Tu peux le retirer, ou ouvrir la note pour choisir une nouvelle date.', action: { texte: 'Retirer le rappel', fait: async () => { const r = await dbUpdate('notes', n.id, { reminder_date: null }); if(r){ n.reminder_date = null; if(typeof renderNotes === 'function') renderNotes(); } } }, voir });
        return;
      }
      if(!n.pinned && !n.reminder_date && n.created_at && jours(n.created_at) >= 30){
        out.push({ cle: 'note-vieille-' + n.id, partie: 'notes', titre: 'Note ancienne : ' + nom, detail: 'Elle date d\'il y a ' + jours(n.created_at) + ' jours, sans rappel. Toujours utile ? Sinon, archive-la.', action: { texte: 'Archiver', fait: archiver }, voir });
      }
    });
    return out;
  }

  function reglesClients(){
    const out = [];
    const liste = get('clients').filter(c => !c.role || c.role === 'client');
    const parTel = {}, parNom = {};
    liste.forEach(c => {
      const voir = () => { ouvrirPage('photo'); setTimeout(() => { if(typeof switchPhotoTab === 'function') switchPhotoTab('clients'); if(typeof openClientModal === 'function') openClientModal(c.id); }, 150); };
      const nom = c.name || 'Client sans nom';
      if(RE_TEST.test(nom)){ out.push({ cle: 'client-test-' + c.id, partie: 'clients', titre: 'Ressemble à un test : ' + nom, detail: 'Si c\'est un essai, tu peux le supprimer. Je te demande confirmation avant.', action: { texte: 'Supprimer', fait: () => (typeof delClient === 'function' ? delClient(c.id) : null) }, voir }); return; }
      if(!(c.phone || '').trim() && !(c.email || '').trim()){
        out.push({ cle: 'client-contact-' + c.id, partie: 'clients', titre: 'Sans téléphone ni e-mail : ' + nom, detail: 'Impossible de le joindre ou de lui envoyer un message WhatsApp.', action: { texte: 'Compléter', fait: voir }, voir });
      }
      const t = tel(c.phone);
      if(t.length >= 6){ if(parTel[t]){ out.push({ cle: 'client-doublon-' + c.id, partie: 'clients', titre: 'Même numéro : ' + nom, detail: 'Le client « ' + (parTel[t].name || '') + ' » a le même numéro. C\'est peut-être la même personne.', action: { texte: 'Ouvrir', fait: voir }, voir }); } else parTel[t] = c; }
      const n = norm(nom);
      if(n){ if(parNom[n] && !(t.length >= 6 && parTel[t] && parTel[t] !== c)){ out.push({ cle: 'client-doublon-nom-' + c.id, partie: 'clients', titre: 'Même nom : ' + nom, detail: 'Deux clients ont le même nom. Fusionne-les à la main si c\'est la même personne.', action: { texte: 'Ouvrir', fait: voir }, voir }); } else parNom[n] = c; }
    });
    return out;
  }

  function reglesSeances(){
    const out = [];
    const clients = get('clients');
    get('shoots').forEach(s => {
      if(s.status === 'annule') return;
      const c = clients.find(x => x.id === s.client_id);
      const nomC = c ? c.name : 'sans client';
      const label = (s.type || 'Séance') + ' · ' + nomC + (s.date ? ' · ' + new Date(s.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '');
      const voir = () => { ouvrirPage('photo'); setTimeout(() => { if(typeof switchPhotoTab === 'function') switchPhotoTab('seances'); if(typeof openShootModal === 'function') openShootModal(s.id); }, 150); };
      const collab = s.collab || s.est_collab || (s.equipe && s.equipe.collab);
      if(RE_TEST.test((s.type || '') + ' ' + (s.location || '') + ' ' + (s.notes || ''))){
        out.push({ cle: 'seance-test-' + s.id, partie: 'seances', titre: 'Ressemble à un test : ' + label, detail: 'Si c\'est un essai, tu peux la supprimer. Je te demande confirmation avant.', action: { texte: 'Supprimer', fait: () => (typeof delShoot === 'function' ? delShoot(s.id) : null) }, voir });
        return;
      }
      if(!s.client_id){ out.push({ cle: 'seance-client-' + s.id, partie: 'seances', titre: 'Séance sans client : ' + label, detail: 'Choisis le client pour retrouver son historique.', action: { texte: 'Choisir', fait: voir }, voir }); }
      const prix = Number(s.price || 0), recu = Number(s.montant_recu || 0);
      if(!collab && prix <= 0){ out.push({ cle: 'seance-prix-' + s.id, partie: 'seances', titre: 'Séance sans prix : ' + label, detail: 'Sans prix, elle n\'apparaît pas dans tes revenus.', action: { texte: 'Ajouter le prix', fait: voir }, voir }); return; }
      if(!collab && prix > 0 && recu < prix && s.date && jours(s.date) >= 3){
        out.push({ cle: 'seance-impaye-' + s.id, partie: 'seances', titre: 'Pas encore payée : ' + label, detail: 'La séance date d\'il y a ' + jours(s.date) + ' jours. Il reste ' + Math.round(prix - recu).toLocaleString('fr-FR') + ' à encaisser. Relance le client ou note le paiement.', action: { texte: 'Noter le paiement', fait: () => { if(typeof openPaiementSeance === 'function') openPaiementSeance(s.id); else voir(); } }, voir });
      }
    });
    return out;
  }

  function reglesArgent(){
    const out = [];
    const vus = {};
    get('txs').forEach(t => {
      const montant = Number(t.amount || 0);
      const nom = (t.note || t.category || 'Mouvement') + ' · ' + montant.toLocaleString('fr-FR');
      const voir = () => ouvrirPage('historique');
      const suppr = { texte: 'Supprimer', fait: () => (typeof delTx === 'function' ? delTx(t.id) : null) };
      if(RE_TEST.test((t.note || '') + ' ' + (t.category || '')) && !t.account_id){
        out.push({ cle: 'tx-test-' + t.id, partie: 'argent', titre: 'Ressemble à un test : ' + nom, detail: 'Si c\'est un essai, tu peux le supprimer. Je te demande confirmation avant.', action: suppr, voir }); return;
      }
      if(montant === 0){ out.push({ cle: 'tx-zero-' + t.id, partie: 'argent', titre: 'Montant à zéro : ' + (t.note || t.category || 'Mouvement'), detail: 'Un mouvement à 0 ne sert à rien.', action: suppr, voir }); return; }
      const k = [t.type, montant, t.category, norm(t.note), t.date, t.account_id || ''].join('|');
      if(vus[k]){ out.push({ cle: 'tx-doublon-' + t.id, partie: 'argent', titre: 'Doublon possible : ' + nom, detail: 'Un autre mouvement identique existe le même jour (même montant, même catégorie). Vérifie, puis supprime celui-ci si besoin.', action: suppr, voir }); return; }
      vus[k] = 1;
      if(!(t.category || '').trim()){ out.push({ cle: 'tx-cat-' + t.id, partie: 'argent', titre: 'Sans catégorie : ' + nom, detail: 'Sans catégorie, il n\'apparaît pas bien dans tes statistiques.', action: { texte: 'Voir', fait: voir }, voir }); }
    });
    return out;
  }

  function reglesRappels(){
    const out = [];
    get('reminders').forEach(r => {
      if(r.sent || !r.due_date || jours(r.due_date) < 2) return;
      out.push({ cle: 'rappel-' + r.id, partie: 'notes', titre: 'Rappel jamais envoyé : ' + (r.text || 'Rappel'), detail: 'Il était prévu il y a ' + jours(r.due_date) + ' jours et n\'est jamais parti. Tu peux le retirer.', action: { texte: 'Retirer', fait: async () => { const ok = await dbDelete('reminders', r.id); if(ok && typeof reminders !== 'undefined'){ reminders = reminders.filter(x => x.id !== r.id); } } }, voir: null });
    });
    return out;
  }

  // « Tu devrais faire ça ici » : fonctions pas encore utilisées
  function reglesFonctions(){
    const out = [];
    const rien = (liste) => get(liste).length === 0;
    const idee = (cle, titre, detail, page, texte) => out.push({ cle: 'idee-' + cle, partie: 'general', titre, detail, action: { texte: texte || 'Ouvrir', fait: () => ouvrirPage(page) }, voir: null });
    if(rien('coffres')) idee('coffres', 'Aucun objectif d\'épargne', 'Crée un coffre pour mettre de l\'argent de côté (loyer, matériel, impôts).', 'objectifs');
    if(rien('inspirations')) idee('inspi', 'Aucune inspiration enregistrée', 'Garde tes références de poses et d\'ambiances au même endroit.', 'inspiration');
    if(get('notes').length && !get('notes').some(n => n.reminder_date)) idee('rappel-notes', 'Aucune note avec rappel', 'Ajoute une date de rappel à une note importante : l\'app te prévient au bon moment.', 'notes');
    if(get('shoots').length && !get('shoots').some(s => Number(s.montant_recu || 0) > 0)) idee('paiements', 'Aucun paiement noté sur tes séances', 'Note les paiements reçus : ton « à encaisser » sera juste.', 'photo');
    return out;
  }

  const PARTIES = {
    notes:   { titre: 'Notes',    regles: () => reglesNotes().concat(reglesRappels()) },
    clients: { titre: 'Clients',  regles: reglesClients },
    seances: { titre: 'Séances',  regles: reglesSeances },
    argent:  { titre: 'Argent',   regles: reglesArgent },
    general: { titre: 'Général',  regles: reglesFonctions }
  };
  // Quelles parties pour chaque page de l'app
  const PAGES = {
    dash: ['general', 'argent'], historique: ['argent'], objectifs: ['general'],
    photo: ['seances', 'clients'], notes: ['notes'], inspiration: ['general'], business: ['general']
  };

  function conseilsPour(parties){
    const ign = ignores(), tout = [];
    parties.forEach(p => { try { (PARTIES[p].regles() || []).forEach(c => { if(!ign.has(c.cle)) tout.push(c); }); } catch(e){ console.warn('conseiller', p, e); } });
    return tout;
  }

  // ---------- Affichage ----------
  let _courants = [];
  function panneau(page){
    const parties = PAGES[page] || ['general'];
    _courants = conseilsPour(parties);
    const titre = parties.map(p => PARTIES[p].titre).join(' et ');
    let h = '<h3 style="margin:0 0 4px">Conseils : ' + esc(titre) + '</h3>';
    h += '<div style="font-size:13px;color:var(--muted);margin-bottom:14px">Je regarde tes données et je te propose. Rien ne change sans ton accord.</div>';
    if(!_courants.length){
      h += '<div class="cs-vide" style="text-align:center;padding:26px 8px;color:var(--muted)">' + ico('check', 28) + '<div style="margin-top:8px;font-weight:700;color:var(--ink,inherit)">Tout est en ordre ici.</div><div style="font-size:13px;margin-top:4px">Je n\'ai rien à te proposer pour le moment.</div></div>';
    } else {
      h += '<div class="cs-liste" style="display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow:auto">';
      _courants.forEach((c, i) => {
        h += '<div class="cs-carte" data-i="' + i + '" style="background:var(--card2,var(--card));border:1px solid var(--border);border-radius:14px;padding:12px 14px">'
          + '<div style="font-weight:700;font-size:14px;line-height:1.3">' + esc(c.titre) + '</div>'
          + '<div style="font-size:13px;color:var(--muted);margin:4px 0 10px;line-height:1.4">' + esc(c.detail) + '</div>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
          + (c.action ? '<button class="cs-ok" data-i="' + i + '" style="min-height:44px;padding:0 16px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700">' + esc(c.action.texte) + '</button>' : '')
          + (c.voir && (!c.action || c.action.texte !== 'Ouvrir') ? '<button class="cs-voir" data-i="' + i + '" style="min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:600">Voir</button>' : '')
          + '<button class="cs-ign" data-i="' + i + '" style="min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--muted);font-weight:600">Ignorer</button>'
          + '</div></div>';
      });
      h += '</div>';
      h += '<div style="text-align:center;margin-top:10px"><button class="cs-reset" style="background:none;border:0;color:var(--muted);font-size:12px;text-decoration:underline;min-height:36px">Revoir les conseils ignorés</button></div>';
    }
    const bg = agSheet('agConseils', h);
    bg.addEventListener('click', async e => {
      const b = e.target.closest('button'); if(!b) return;
      if(b.classList.contains('cs-reset')){ garderIgnores(new Set()); agCloseSheet('agConseils'); panneau(page); majBadges(); return; }
      const c = _courants[Number(b.dataset.i)]; if(!c) return;
      if(b.classList.contains('cs-ign')){ const s = ignores(); s.add(c.cle); garderIgnores(s); agCloseSheet('agConseils'); panneau(page); majBadges(); return; }
      if(b.classList.contains('cs-voir')){ agCloseSheet('agConseils'); c.voir(); return; }
      if(b.classList.contains('cs-ok')){
        agCloseSheet('agConseils');
        try { await c.action.fait(); } catch(err){ console.error(err); }
        setTimeout(() => { panneau(page); majBadges(); }, 250);
      }
    });
  }

  function pageActive(){ const p = document.querySelector('.page.active'); return p ? p.id.replace('page-', '') : 'dash'; }

  // Bouton « Conseils » : mis en haut de chaque page
  function poserBoutons(){
    Object.keys(PAGES).forEach(page => {
      const cont = document.querySelector('#page-' + page + ' > .container') || document.getElementById('page-' + page);
      if(!cont || cont.querySelector('.cs-bouton')) return;
      const b = document.createElement('button');
      b.className = 'cs-bouton'; b.type = 'button'; b.dataset.page = page;
      b.style.cssText = 'display:flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;margin:0 0 12px auto;border-radius:22px;border:1px solid var(--border);background:var(--card);color:inherit;font-weight:700;font-size:14px;cursor:pointer';
      b.onclick = () => panneau(page);
      cont.insertBefore(b, cont.firstChild);
    });
    majBadges();
  }
  function majBadges(){
    document.querySelectorAll('.cs-bouton').forEach(b => {
      const n = conseilsPour(PAGES[b.dataset.page] || ['general']).length;
      b.innerHTML = ico('info', 18) + '<span>Conseils</span>' + (n ? '<span style="background:var(--accent);color:var(--on-accent,#000);border-radius:11px;min-width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;padding:0 6px">' + n + '</span>' : '');
    });
  }

  window.agConseiller = { ouvrir: panneau, majBadges, conseilsPour, poser: poserBoutons };
  function demarrer(){ poserBoutons(); setTimeout(majBadges, 2500); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
  // Les données arrivent après la connexion : on remet les pastilles à jour
  setInterval(() => { if(!document.hidden) majBadges(); }, 20000);
  document.addEventListener('click', e => { if(e.target.closest('.tab-btn,.drawer-nav,.photo-subtab')) setTimeout(majBadges, 400); });
})();
