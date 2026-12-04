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
      const suppr = [{ texte: 'Supprimer', rouvre: true, fait: () => (typeof delNote === 'function' ? delNote(n.id) : null) }];
      const txt = (n.title || '') + ' ' + (n.content || '');
      if(!(n.title || '').trim() && (n.content || '').trim().length < 3){
        out.push({ cle: 'note-vide-' + n.id, partie: 'notes', titre: 'Note vide', detail: 'Elle ne contient presque rien. Tu peux l\'archiver.', action: { texte: 'Archiver', fait: archiver }, lot: archiver, autres: suppr, voir });
        return;
      }
      if(RE_TEST.test(txt) && txt.trim().length < 120){
        out.push({ cle: 'note-test-' + n.id, partie: 'notes', titre: 'Ressemble à un test : ' + nom, detail: 'Si c\'est un essai, tu peux l\'archiver. Elle reste dans les notes archivées.', action: { texte: 'Archiver', fait: archiver }, lot: archiver, autres: suppr, voir });
        return;
      }
      const k = norm(n.title) + '|' + norm(n.content);
      if(k !== '|'){
        if(vus[k]){ out.push({ cle: 'note-doublon-' + n.id, partie: 'notes', titre: 'Doublon : ' + nom, detail: 'Une autre note a exactement le même texte. Tu peux archiver celle-ci.', action: { texte: 'Archiver', fait: archiver }, lot: archiver, autres: suppr, voir }); return; }
        vus[k] = 1;
      }
      const retirerRappel = async () => { const r = await dbUpdate('notes', n.id, { reminder_date: null }); if(r){ n.reminder_date = null; if(typeof renderNotes === 'function') renderNotes(); } };
      if(n.reminder_date && !n.reminder_sent && jours(n.reminder_date) >= 1){
        out.push({ cle: 'note-rappel-' + n.id, partie: 'notes', titre: 'Rappel passé : ' + nom, detail: 'Le rappel date d\'il y a ' + jours(n.reminder_date) + ' jours. Tu peux le retirer, ou ouvrir la note pour choisir une nouvelle date.', action: { texte: 'Retirer le rappel', fait: retirerRappel }, lot: retirerRappel, autres: suppr, voir });
        return;
      }
      if(!n.pinned && !n.reminder_date && n.created_at && jours(n.created_at) >= 30){
        out.push({ cle: 'note-vieille-' + n.id, partie: 'notes', titre: 'Note ancienne : ' + nom, detail: 'Elle date d\'il y a ' + jours(n.created_at) + ' jours, sans rappel. Toujours utile ? Sinon, archive-la.', action: { texte: 'Archiver', fait: archiver }, lot: archiver, autres: suppr, voir });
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
        out.push({ cle: 'seance-impaye-' + s.id, partie: 'seances', titre: 'Pas encore payée : ' + label, detail: 'La séance date d\'il y a ' + jours(s.date) + ' jours. Il reste ' + Math.round(prix - recu).toLocaleString('fr-FR') + ' à encaisser. Relance le client ou note le paiement.', action: { texte: 'Noter le paiement', fait: () => { if(typeof openPaiementSeance === 'function') openPaiementSeance(s.id); else voir(); } }, autres: [{ texte: 'Relancer sur WhatsApp', fait: () => ouvrirWa(c && c.phone, 'Bonjour ' + prenomDe(c) + ', il reste ' + fmtF(prix - recu) + ' F à régler pour votre séance ' + (s.type || '') + ' du ' + new Date(s.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + '. Merci !\nHENZO STUDIO') }], voir });
      }
    });
    return out;
  }

  function reglesArgent(){
    const out = [];
    try {
      const ja = window.agJournalArgent, e = ja && ja.etat();
      if(e && e.nManques >= 1){
        out.push({ cle: 'argent-oubli-' + e.manques[e.manques.length - 1], partie: 'argent', titre: e.nManques + ' jour' + (e.nManques > 1 ? 's' : '') + ' sans rien noter cette semaine', detail: ja.message(e).t, action: { texte: 'Dépense rapide', fait: () => { if(typeof aqRapide === 'function') aqRapide(); } }, autres: [{ texte: 'Rien à noter ces jours-là', rouvre: true, fait: () => ja.marquerRien(e.manques) }].concat(e.nManques >= 2 && typeof aqCaisse === 'function' ? [{ texte: 'Faire ma caisse', fait: () => aqCaisse() }] : []), voir: null });
      }
    } catch(err){}
    const vus = {};
    get('txs').forEach(t => {
      const montant = Number(t.amount || 0);
      const nom = (t.note || t.category || 'Mouvement') + ' · ' + montant.toLocaleString('fr-FR');
      const voir = () => ouvrirPage('historique');
      const suppr = { texte: 'Supprimer', fait: () => (typeof delTx === 'function' ? delTx(t.id) : null) };
      const supprLot = async () => { if(await dbDelete('transactions', t.id)) txs = txs.filter(x => x.id !== t.id); };
      if(RE_TEST.test((t.note || '') + ' ' + (t.category || '')) && !t.account_id){
        out.push({ cle: 'tx-test-' + t.id, partie: 'argent', titre: 'Ressemble à un test : ' + nom, detail: 'Si c\'est un essai, tu peux le supprimer. Je te demande confirmation avant.', action: suppr, voir }); return;
      }
      if(montant === 0){ out.push({ cle: 'tx-zero-' + t.id, partie: 'argent', titre: 'Montant à zéro : ' + (t.note || t.category || 'Mouvement'), detail: 'Un mouvement à 0 ne sert à rien.', action: suppr, lot: supprLot, voir }); return; }
      const k = [t.type, montant, t.category, norm(t.note), t.date, t.account_id || ''].join('|');
      if(vus[k]){ out.push({ cle: 'tx-doublon-' + t.id, partie: 'argent', titre: 'Doublon possible : ' + nom, detail: 'Un autre mouvement identique existe le même jour (même montant, même catégorie). Vérifie, puis supprime celui-ci si besoin.', action: suppr, lot: supprLot, voir }); return; }
      vus[k] = 1;
      if(!(t.category || '').trim()){ out.push({ cle: 'tx-cat-' + t.id, partie: 'argent', titre: 'Sans catégorie : ' + nom, detail: 'Sans catégorie, il n\'apparaît pas bien dans tes statistiques.', action: { texte: 'Voir', fait: voir }, voir }); }
    });
    return out;
  }

  function reglesRappels(){
    const out = [];
    get('reminders').forEach(r => {
      if(r.sent || !r.due_date || jours(r.due_date) < 2) return;
      const retirer = async () => { const ok = await dbDelete('reminders', r.id); if(ok && typeof reminders !== 'undefined'){ reminders = reminders.filter(x => x.id !== r.id); } };
      out.push({ cle: 'rappel-' + r.id, partie: 'notes', titre: 'Rappel jamais envoyé : ' + (r.text || 'Rappel'), detail: 'Il était prévu il y a ' + jours(r.due_date) + ' jours et n\'est jamais parti. Tu peux le retirer.', action: { texte: 'Retirer', fait: retirer }, lot: retirer, voir: null });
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


  // ---------- Message WhatsApp de relance ----------
  const numWa = t => { const c = tel(t); if(!c) return ''; return (c.startsWith('225') || c.length >= 11) ? c : '225' + c; };
  const prenomDe = c => { try { if(typeof window.hzPrenom === 'function' && c && c.name) return window.hzPrenom(c); } catch(e){} return (c && (c.name || c.nom)) ? String(c.name || c.nom).split(' ')[0] : ''; };
  const fmtF = n => Math.round(n).toLocaleString('fr-FR');
  function ouvrirWa(telephone, message){
    const n = numWa(telephone);
    window.open('https://wa.me/' + (n ? n : '') + '?text=' + encodeURIComponent(message), '_blank');
    if(!n && typeof agToast === 'function') agToast('Pas de numéro : choisis le contact dans WhatsApp', 'info');
  }

  // ---------- Kits et checklists ----------
  let _chargKits = false, _chargFact = false;
  function prDispo(){
    const PRx = window.PR;
    if(PRx && PRx.charge) return PRx;
    if(!_chargKits && typeof window.prCharger === 'function'){ _chargKits = true; Promise.resolve(window.prCharger()).then(() => majBadges()).catch(() => {}); }
    return null;
  }
  function reglesKits(){
    const out = [], PRx = prDispo(); if(!PRx) return out;
    (PRx.kits || []).forEach(k => {
      const voir = () => { if(typeof window.prKitForm === 'function') window.prKitForm(k.id); };
      if(!(k.items || []).length){ out.push({ cle: 'kit-vide-' + k.id, partie: 'kits', titre: 'Kit vide : ' + (k.nom || 'sans nom'), detail: 'Il ne contient aucun élément. Ajoutes-en, ou supprime-le s\'il ne sert plus.', action: { texte: 'Ouvrir le kit', fait: voir }, voir: null }); return; }
      if(!(k.lieu || '').trim() && !k.temporaire){ out.push({ cle: 'kit-lieu-' + k.id, partie: 'kits', titre: 'Kit sans emplacement : ' + (k.nom || ''), detail: 'Dis où il est rangé (sac, boîte, tiroir) pour le retrouver vite.', action: { texte: 'Ouvrir le kit', fait: voir }, voir: null }); }
    });
    (PRx.preps || []).forEach(q => {
      if(q.statut === 'finie' || !q.date_evt || jours(q.date_evt) < 1) return;
      const sv = q.suivi || {};
      out.push({ cle: 'prep-bilan-' + q.id, partie: 'kits', titre: 'Checklist passée, pas terminée : ' + (q.titre || ''), detail: 'L\'événement date d\'il y a ' + jours(q.date_evt) + ' jours. ' + (sv.fin_at ? 'Vérifie que tout est bien rentré, puis fais le bilan.' : 'Fais le bilan pour la classer.'), action: { texte: 'Faire le bilan', fait: () => { if(typeof window.prBilan === 'function') window.prBilan(q.id); } }, voir: null });
    });
    return out;
  }
  // Séances à venir sans checklist (rangé avec les séances)
  function reglesSeancesChecklist(){
    const out = [], PRx = prDispo(); if(!PRx) return out;
    const clientsL = get('clients');
    get('shoots').forEach(s => {
      if(s.status === 'annule' || !s.date) return;
      const j = Math.ceil((new Date(s.date).getTime() - Date.now()) / J);
      if(j < 0 || j > 14) return;
      if(typeof window.prDeLaSeance === 'function' && window.prDeLaSeance(s.id)) return;
      const c = clientsL.find(x => x.id === s.client_id);
      out.push({ cle: 'seance-checklist-' + s.id, partie: 'seances', titre: 'Pas de checklist : ' + (s.type || 'Séance') + (c ? ' · ' + c.name : ''), detail: 'La séance a lieu ' + (j <= 0 ? 'aujourd\'hui' : 'dans ' + j + ' jour' + (j > 1 ? 's' : '')) + '. Prépare ton matériel pour ne rien oublier.', action: { texte: 'Créer la checklist', fait: () => { if(typeof window.prDepuisSeance === 'function') window.prDepuisSeance(s.id); } }, voir: null });
    });
    return out;
  }

  // ---------- Factures ----------
  const FAMILLE_FACT = ['acompte', 'finale', 'simple'];
  const racineDe = d => { const L = (window.PF && PF.list) || []; let x = d, n = 0; while(x && x.parent_id && n++ < 6){ const y = L.find(z => z.id === x.parent_id); if(!y) break; x = y; } return x; };
  const resteDe = d => Math.max(0, Number(d.total_ttc || 0) - Number(d.deja_paye || 0) - Number(d.montant_paye || 0));
  function reglesFactures(){
    const out = [], PFx = window.PF;
    if(!PFx || !PFx.loaded){ if(!_chargFact && typeof window.pfCharger === 'function'){ _chargFact = true; Promise.resolve(window.pfCharger()).then(() => majBadges()).catch(() => {}); } return out; }
    const L = PFx.list || [], vusChaine = {};
    const ouvrirF = () => { if(typeof window.pfOuvrir === 'function') window.pfOuvrir(); };
    L.forEach(d => {
      const t = d.type || 'proforma', age = jours(d.date_emission || d.created_at), nomC = (d.client && (d.client.nom || d.client.name)) || 'client';
      const lib = (d.numero || '') + ' · ' + nomC;
      const msgClient = { name: nomC };
      if(t === 'proforma' && d.statut === 'envoyee' && age >= 7){
        out.push({ cle: 'fact-sansrep-' + d.id, partie: 'factures', titre: 'Pro forma sans réponse : ' + lib, detail: 'Envoyée il y a ' + age + ' jours. Une petite relance peut aider.', action: { texte: 'Relancer sur WhatsApp', fait: () => ouvrirWa(d.client && d.client.tel, 'Bonjour ' + prenomDe(msgClient) + ', je reviens vers vous au sujet du devis ' + d.numero + ' (' + fmtF(d.total_ttc || 0) + ' F). Avez-vous pu le regarder ? Merci !\nHENZO STUDIO') }, voir: ouvrirF });
      }
      if(t === 'proforma' && d.statut === 'acceptee' && age >= 2 && !L.some(x => x.parent_id === d.id)){
        out.push({ cle: 'fact-acceptee-' + d.id, partie: 'factures', titre: 'Acceptée, pas encore facturée : ' + lib, detail: 'Le client a dit oui. Crée la facture pour ne pas oublier d\'être payé.', action: { texte: Number(d.acompte_pct) > 0 ? 'Créer l\'acompte' : 'Créer la facture', fait: () => { if(typeof window.fcNouveau === 'function'){ if(typeof window.pfOuvrir === 'function'){ /* garde la liste ouverte derrière */ } window.fcNouveau(Number(d.acompte_pct) > 0 ? 'acompte' : 'finale', d.id); } } }, voir: ouvrirF });
      }
      if(FAMILLE_FACT.includes(t) && ['emise', 'partielle'].includes(d.statut)){
        const ech = d.echeance ? jours(d.echeance) : age - 7;
        if(ech >= 1 || age >= 10){
          const r = resteDe(d);
          out.push({ cle: 'fact-impayee-' + d.id, partie: 'factures', titre: 'Facture pas payée : ' + lib, detail: 'Il reste ' + fmtF(r) + ' F à recevoir (facture de ' + age + ' jours). Relance le client ou note le paiement.', action: { texte: 'Relancer sur WhatsApp', fait: () => ouvrirWa(d.client && d.client.tel, 'Bonjour ' + prenomDe(msgClient) + ', je me permets de vous relancer au sujet de la facture ' + d.numero + ' (reste ' + fmtF(r) + ' F). Pouvez-vous me confirmer la date de paiement ? Merci !\nHENZO STUDIO') }, autres: [{ texte: 'J\'ai reçu le paiement', fait: () => { if(typeof window.fcPayer === 'function') window.fcPayer(d.id); } }], voir: ouvrirF });
        }
      }
      // 2b : facture validée -> créer la séance
      const valide = (t === 'proforma' && d.statut === 'acceptee') || (FAMILLE_FACT.includes(t) && ['payee', 'partielle'].includes(d.statut));
      if(valide && age <= 90){
        const rac = racineDe(d), cleCh = rac ? rac.id : d.id;
        if(vusChaine[cleCh]) return; vusChaine[cleCh] = 1;
        const chaine = L.filter(x => (racineDe(x) || x).id === cleCh), nums = chaine.map(x => x.numero).filter(Boolean);
        const dejaFaite = chaine.some(x => x.shoot_id) || get('shoots').some(sh => nums.some(n => (sh.notes || '').includes(n)));
        if(dejaFaite) return;
        out.push({ cle: 'fact-seance-' + cleCh, partie: 'factures', titre: 'Créer la séance : ' + lib, detail: 'Cette facture est validée mais aucune séance n\'y est liée. Je peux créer la séance (et le client s\'il manque).', action: { texte: 'Créer la séance', fait: () => creerSeanceDepuis(d, chaine) }, voir: ouvrirF });
      }
    });
    return out;
  }

  // ---------- Créer une séance depuis une facture validée ----------
  function creerSeanceDepuis(d, chaine){
    const rac = (chaine || []).find(x => (x.type || 'proforma') === 'proforma') || d;
    const nomC = (d.client && (d.client.nom || d.client.name)) || '', telC = (d.client && d.client.tel) || '', mailC = (d.client && d.client.email) || '';
    const existant = get('clients').find(c => (tel(telC).length >= 6 && tel(c.phone) === tel(telC)) || (norm(c.name) && norm(c.name) === norm(nomC)));
    const demain = new Date(Date.now() + J); demain.setHours(10, 0, 0, 0);
    const local = new Date(demain.getTime() - demain.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const st = 'width:100%;min-height:44px;border-radius:12px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;padding:0 12px;font-size:15px;box-sizing:border-box';
    const h = '<h3 style="margin:0 0 4px">Créer la séance</h3><div style="font-size:13px;color:var(--muted);margin-bottom:12px">À partir de ' + esc(d.numero || 'la facture') + '. Change ce que tu veux avant de valider.</div>'
      + '<label for="csNom">Client' + (existant ? ' (déjà dans tes clients)' : ' (sera créé)') + '</label><input id="csNom" style="' + st + '" value="' + esc(existant ? existant.name : nomC) + '">'
      + '<label for="csType" style="margin-top:10px;display:block">Type de séance</label><input id="csType" style="' + st + '" value="' + esc(rac.objet || d.objet || 'Séance') + '">'
      + '<label for="csDate" style="margin-top:10px;display:block">Date et heure</label><input id="csDate" type="datetime-local" style="' + st + '" value="' + local + '">'
      + '<label for="csPrix" style="margin-top:10px;display:block">Prix (F)</label><input id="csPrix" inputmode="numeric" style="' + st + '" value="' + Math.round(Number(rac.total_ttc || d.total_ttc || 0)) + '">'
      + '<button id="csOk" style="margin-top:16px;width:100%;min-height:48px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px">Créer la séance</button>';
    const bg = agSheet('agCreerSeance', h);
    bg.querySelector('#csOk').onclick = async () => {
      const nom = bg.querySelector('#csNom').value.trim(), type = bg.querySelector('#csType').value.trim() || 'Séance';
      const date = bg.querySelector('#csDate').value, prix = Number(String(bg.querySelector('#csPrix').value).replace(/\s/g, '')) || 0;
      if(!nom || !date){ if(typeof agToast === 'function') agToast('Il faut un nom de client et une date', 'error'); return; }
      const btn = bg.querySelector('#csOk'); btn.disabled = true; btn.textContent = 'Création...';
      let cl = existant && norm(existant.name) === norm(nom) ? existant : get('clients').find(c => norm(c.name) === norm(nom));
      if(!cl){
        cl = await dbInsert('clients', { name: nom, phone: telC, email: mailC, city: '', notes: '', categories: [] });
        if(!cl){ btn.disabled = false; btn.textContent = 'Créer la séance'; return; }
        clients.unshift(cl);
      }
      const data = { client_id: cl.id, type, location: '', photo_count: 0, date, price: prix, payment: 'impaye', notes: 'Créée depuis la facture ' + (chaine && chaine.length ? chaine.map(x => x.numero).filter(Boolean).join(', ') : d.numero), shoot_expenses: [] };
      if(typeof statutSeanceSelonDate === 'function'){ data.status = statutSeanceSelonDate(date); data.status_updated_at = new Date().toISOString(); }
      const sh = await dbInsert('shoots', data);
      if(!sh){ btn.disabled = false; btn.textContent = 'Créer la séance'; return; }
      shoots.unshift(sh);
      try { if(window.sb) await sb.from('proformas').update({ shoot_id: sh.id }).eq('id', d.id); } catch(e){}
      if(typeof refreshAll === 'function') refreshAll();
      agCloseSheet('agCreerSeance');
      suiteSeance(sh, d);
      majBadges();
    };
  }
  function suiteSeance(sh, d){
    const dejaPaye = ['payee', 'partielle'].includes(d.statut);
    const b = 'min-height:48px;border-radius:12px;font-weight:700;font-size:15px;width:100%;margin-top:8px;';
    const h = '<h3 style="margin:0 0 4px">Séance créée</h3><div style="font-size:13px;color:var(--muted);margin-bottom:8px">Et maintenant ?</div>'
      + (dejaPaye ? '<button id="ssPaie" style="' + b + 'border:0;background:var(--accent);color:var(--on-accent,#000)">Noter le paiement reçu</button>' : '')
      + '<button id="ssCk" style="' + b + 'border:1px solid var(--border);background:transparent;color:inherit">Préparer la checklist</button>'
      + '<button id="ssFin" style="' + b + 'border:1px solid var(--border);background:transparent;color:var(--muted)">Terminer</button>';
    const bg = agSheet('agSuiteSeance', h);
    const q = id => bg.querySelector(id);
    if(q('#ssPaie')) q('#ssPaie').onclick = () => { agCloseSheet('agSuiteSeance'); if(typeof openPaiementSeance === 'function') openPaiementSeance(sh.id); };
    q('#ssCk').onclick = () => { agCloseSheet('agSuiteSeance'); if(typeof window.prDepuisSeance === 'function') window.prDepuisSeance(sh.id); };
    q('#ssFin').onclick = () => agCloseSheet('agSuiteSeance');
  }

  const PARTIES = {
    notes:   { titre: 'Notes',    regles: () => reglesNotes().concat(reglesRappels()) },
    clients: { titre: 'Clients',  regles: reglesClients },
    seances: { titre: 'Séances',  regles: () => reglesSeances().concat(reglesSeancesChecklist()) },
    argent:  { titre: 'Argent',   regles: reglesArgent },
    kits:    { titre: 'Kits et checklists', regles: reglesKits },
    factures:{ titre: 'Factures', regles: reglesFactures },
    general: { titre: 'Général',  regles: reglesFonctions }
  };
  // Quelles parties pour chaque page de l'app
  const PAGES = {
    dash: ['factures', 'general', 'argent'], historique: ['argent'], objectifs: ['general'], prep: ['kits'],
    photo: ['seances', 'clients'], notes: ['notes'], inspiration: ['general'], business: ['factures', 'general']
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
      const nLot = _courants.filter(c => c.lot).length;
      if(nLot >= 2) h += '<button class="cs-tout" style="width:100%;min-height:48px;margin-bottom:12px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px">Tout corriger (' + nLot + ')</button>';
      h += '<div class="cs-liste" style="display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow:auto">';
      _courants.forEach((c, i) => {
        h += '<div class="cs-carte" data-i="' + i + '" style="background:var(--card2,var(--card));border:1px solid var(--border);border-radius:14px;padding:12px 14px">'
          + '<div style="font-weight:700;font-size:14px;line-height:1.3">' + esc(c.titre) + '</div>'
          + '<div style="font-size:13px;color:var(--muted);margin:4px 0 10px;line-height:1.4">' + esc(c.detail) + '</div>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
          + (c.action ? '<button class="cs-ok" data-i="' + i + '" style="width:auto;flex:1 1 40%;min-height:44px;padding:0 12px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700">' + esc(c.action.texte) + '</button>' : '')
          + (c.autres || []).map((a, j) => '<button class="cs-aut" data-i="' + i + '" data-j="' + j + '" style="width:auto;flex:1 1 40%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--accent);background:transparent;color:var(--accent);font-weight:700">' + esc(a.texte) + '</button>').join('')
          + (c.voir && (!c.action || c.action.texte !== 'Ouvrir') ? '<button class="cs-voir" data-i="' + i + '" style="width:auto;flex:1 1 40%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:600">Voir</button>' : '')
          + '<button class="cs-ign" data-i="' + i + '" style="width:auto;flex:1 1 40%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--muted);font-weight:600">Ignorer</button>'
          + '</div></div>';
      });
      h += '</div>';
      h += '<div style="text-align:center;margin-top:10px"><button class="cs-reset" style="background:none;border:0;color:var(--muted);font-size:12px;text-decoration:underline;min-height:36px">Revoir les conseils ignorés</button></div>';
    }
    h += '<div style="text-align:center"><button class="cs-corb" style="background:none;border:0;color:var(--muted);font-size:12px;text-decoration:underline;min-height:36px">Corbeille : récupérer ce que j\'ai supprimé</button></div>';
    const bg = agSheet('agConseils', h);
    bg.addEventListener('click', async e => {
      const b = e.target.closest('button'); if(!b) return;
      if(b.classList.contains('cs-corb')){ agCloseSheet('agConseils'); if(window.agCorbeille) window.agCorbeille.ouvrir(); return; }
      if(b.classList.contains('cs-tout')){ agCloseSheet('agConseils'); toutCorriger(page); return; }
      if(b.classList.contains('cs-aut')){ const c2 = _courants[Number(b.dataset.i)]; if(c2 && c2.autres && c2.autres[Number(b.dataset.j)]){ agCloseSheet('agConseils'); const a2 = c2.autres[Number(b.dataset.j)]; try { await a2.fait(); } catch(err){ console.error(err); } if(a2.rouvre) setTimeout(() => { panneau(page); majBadges(); }, 300); } return; }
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

  // ---------- Tout corriger : liste à cocher / décocher ----------
  function toutCorriger(page){
    const lot = _courants.filter(c => c.lot);
    let h = '<h3 style="margin:0 0 4px">Tout corriger</h3><div style="font-size:13px;color:var(--muted);margin-bottom:12px">Tout est coché. Décoche ce que tu veux garder, puis valide.</div>'
      + '<div style="display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow:auto">';
    lot.forEach((c, i) => {
      h += '<label style="display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:var(--card2,var(--card));min-height:44px"><input type="checkbox" class="cl-ck" data-i="' + i + '" checked style="width:22px;height:22px;margin-top:2px;flex:none;accent-color:var(--accent)"><span><b style="font-size:14px">' + esc(c.titre) + '</b><br><span style="font-size:12px;color:var(--muted)">' + esc(c.action ? c.action.texte : 'Corriger') + '</span></span></label>';
    });
    h += '</div><button class="cl-ok" style="margin-top:14px;width:100%;min-height:48px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px"></button>'
      + '<button class="cl-non" style="margin-top:8px;width:100%;min-height:44px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--muted);font-weight:600">Annuler</button>';
    const bg = agSheet('agConseilsLot', h);
    const maj = () => { const n = bg.querySelectorAll('.cl-ck:checked').length; const ok = bg.querySelector('.cl-ok'); ok.textContent = 'Corriger ' + n + ' élément' + (n > 1 ? 's' : ''); ok.disabled = !n; ok.style.opacity = n ? 1 : .5; };
    bg.addEventListener('change', maj); maj();
    bg.querySelector('.cl-non').onclick = () => { agCloseSheet('agConseilsLot'); panneau(page); };
    bg.querySelector('.cl-ok').onclick = async () => {
      const choisis = [...bg.querySelectorAll('.cl-ck:checked')].map(x => lot[Number(x.dataset.i)]);
      const ok = bg.querySelector('.cl-ok'); ok.disabled = true; ok.textContent = 'Correction...';
      let fait = 0;
      for(const c of choisis){ try { await c.lot(); fait++; } catch(e){ console.error(e); } }
      try { if(typeof refreshAll === 'function') refreshAll(); } catch(e){}
      agCloseSheet('agConseilsLot');
      if(typeof agToast === 'function') agToast(fait + ' correction' + (fait > 1 ? 's' : '') + ' faite' + (fait > 1 ? 's' : ''));
      majBadges();
    };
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
  // ---------- Conseil du jour : un seul conseil, le plus important, en haut de l'Accueil ----------
  const CLE_JOUR = 'ag_conseil_jour_ferme';
  const PRIORITE = [/^seance-impaye-/, /^fact-impayee-/, /^argent-oubli-/, /^note-rappel-|^rappel-/, /^fact-acceptee-/, /^fact-seance-/, /^seance-prix-/, /^seance-checklist-/, /^prep-bilan-/, /^seance-client-/, /^fact-sansrep-/, /^client-contact-/, /^note-vieille-/];
  const rang = c => { const i = PRIORITE.findIndex(r => r.test(c.cle)); return i < 0 ? 99 : i; };
  const aujourdhui = () => new Date().toISOString().slice(0, 10);
  function fermesDuJour(){ try { const o = JSON.parse(localStorage.getItem(CLE_JOUR) || '{}'); return o.date === aujourdhui() ? o.cles || [] : []; } catch(e){ return []; } }
  function conseilDuJour(){
    const ferme = fermesDuJour();
    const tous = conseilsPour(['factures', 'seances', 'notes', 'argent', 'kits', 'clients']).filter(c => !ferme.includes(c.cle) && rang(c) < 99);
    tous.sort((a, b) => rang(a) - rang(b));
    return tous[0] || null;
  }
  function majCarteJour(){
    const cont = document.querySelector('#page-dash > .container'); if(!cont) return;
    let carte = cont.querySelector('.cs-jour');
    const c = conseilDuJour();
    if(!c){ if(carte) carte.remove(); return; }
    if(!carte){ carte = document.createElement('div'); carte.className = 'cs-jour'; const b = cont.querySelector('.cs-bouton'); cont.insertBefore(carte, b && b.parentNode === cont ? b.nextSibling : cont.firstChild); }
    if(carte.dataset.cle === c.cle) return;
    carte.dataset.cle = c.cle;
    carte.style.cssText = 'margin:0 0 14px;padding:14px 16px;border-radius:16px;border:1px solid var(--accent);background:var(--card);';
    carte.innerHTML = '<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);font-weight:700;margin-bottom:6px">Conseil du jour</div>'
      + '<div style="font-weight:700;font-size:15px;line-height:1.3">' + esc(c.titre) + '</div>'
      + '<div style="font-size:13px;color:var(--muted);margin:4px 0 12px;line-height:1.4">' + esc(c.detail) + '</div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
      + (c.action ? '<button class="cj-ok" style="width:auto;flex:1 1 40%;min-height:44px;padding:0 12px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700">' + esc(c.action.texte) + '</button>' : '')
      + '<button class="cj-plus" style="width:auto;flex:1 1 40%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--muted);font-weight:600">Plus tard</button>'
      + '</div>';
    carte.querySelector('.cj-plus').onclick = () => { const o = fermesDuJour(); o.push(c.cle); try { localStorage.setItem(CLE_JOUR, JSON.stringify({ date: aujourdhui(), cles: o })); } catch(e){} carte.dataset.cle = ''; majCarteJour(); };
    const ok = carte.querySelector('.cj-ok');
    if(ok) ok.onclick = async () => { try { await c.action.fait(); } catch(err){ console.error(err); } setTimeout(() => { carte.dataset.cle = ''; majBadges(); }, 300); };
  }
  function majBadges(){
    majCarteJour();
    document.querySelectorAll('.cs-bouton').forEach(b => {
      const n = conseilsPour(PAGES[b.dataset.page] || ['general']).length;
      b.innerHTML = ico('info', 18) + '<span>Conseils</span>' + (n ? '<span style="background:var(--accent);color:var(--on-accent,#000);border-radius:11px;min-width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;padding:0 6px">' + n + '</span>' : '');
    });
  }

  window.agConseiller = { ouvrir: panneau, majBadges, conseilsPour, poser: poserBoutons, du_jour: conseilDuJour };
  function demarrer(){ poserBoutons(); setTimeout(majBadges, 2500); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
  // Les données arrivent après la connexion : on remet les pastilles à jour
  setInterval(() => { if(!document.hidden) poserBoutons(); }, 20000);
  document.addEventListener('click', e => { if(e.target.closest('.tab-btn,.drawer-nav,.photo-subtab,[onclick*="showTab"]')) setTimeout(() => { poserBoutons(); }, 500); });
})();
