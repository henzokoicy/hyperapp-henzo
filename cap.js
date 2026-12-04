// ============================================================
// CAP.JS - « Ma route 2027 » : motivation, idées et solutions pour vivre
// de la photo et de la vidéo en 2026 et après.
//  - Objectif de revenu du mois (barre, ce qu'il manque, nombre de séances à faire)
//  - Mission du jour (une petite action de croissance, jamais deux fois la même d'affilée)
//  - Mes victoires (automatiques + celles que tu ajoutes) et série de jours
//  - Bilan de la semaine (chiffres + une victoire + le pas suivant)
//  - Idées : offres à plus de valeur, contenus à publier, IA, trouver des clients
// Règles de la Vision Henzo Studio respectées : jamais de baisse de prix, une seule relance polie.
// Calculs sur l'appareil, sans IA. Données : localStorage + user_preferences.cap (sans nouvelle table).
// ============================================================
(function(){
  'use strict';
  const CLE = 'hz_cap';
  const J = 86400000;
  const esc = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  const ico = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 18) : '');
  const F = n => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' F';
  const jourStr = d => { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const get = nom => { try { if(nom === 'txs') return typeof txs !== 'undefined' ? txs : []; if(nom === 'shoots') return typeof shoots !== 'undefined' ? shoots : []; if(nom === 'clients') return typeof clients !== 'undefined' ? clients : []; } catch(e){} return []; };

  // ---------- Mémoire ----------
  let M = { objectif: 0, missions: {}, victoires: [], niche: ['mariage', 'portrait', 'marque', 'video'], pasdeb: '' };
  function lire(){ try { const m = JSON.parse(localStorage.getItem(CLE) || 'null'); if(m && typeof m === 'object') M = Object.assign(M, m); } catch(e){} }
  let _t = null;
  function ecrire(){
    try { localStorage.setItem(CLE, JSON.stringify(M)); } catch(e){}
    clearTimeout(_t); _t = setTimeout(distant, 1500);
  }
  async function distant(){
    try {
      if(typeof sb === 'undefined') return;
      const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id) return;
      const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
      const prefs = Object.assign({}, (data && data.user_preferences) || {}, { cap: M });
      if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
      else await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
    } catch(e){ console.warn('cap', e); }
  }
  let _charge = false;
  async function chargerDistant(){
    if(_charge || typeof sb === 'undefined') return; _charge = true;
    try {
      const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id) { _charge = false; return; }
      const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle();
      const c = data && data.user_preferences && data.user_preferences.cap;
      if(c && typeof c === 'object'){
        // on garde le plus complet : l'objectif et les victoires de l'appareil restent si l'autre est vide
        M = Object.assign({}, M, c, { objectif: c.objectif || M.objectif, victoires: (c.victoires && c.victoires.length >= M.victoires.length) ? c.victoires : M.victoires, missions: Object.assign({}, M.missions, c.missions || {}) });
        try { localStorage.setItem(CLE, JSON.stringify(M)); } catch(e){}
        majCarte();
      }
    } catch(e){ _charge = false; }
  }

  // ---------- Chiffres du mois ----------
  const debutMois = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; };
  function revenuMois(){ const d0 = debutMois().getTime(); return get('txs').filter(t => t.type === 'revenu' && new Date(t.date).getTime() >= d0).reduce((s, t) => s + Number(t.amount || 0), 0); }
  function prixMoyen(){
    const lim = Date.now() - 180 * J;
    const l = get('shoots').filter(s => Number(s.price) > 0 && s.status !== 'annule' && new Date(s.date).getTime() >= lim).map(s => Number(s.price));
    return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0;
  }
  function objectifEtat(){
    const obj = Number(M.objectif) || 0, fait = revenuMois();
    const maintenant = new Date(), fin = new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, 0);
    const joursRestants = Math.max(0, fin.getDate() - maintenant.getDate());
    const reste = Math.max(0, obj - fait), moy = prixMoyen();
    const nb = reste > 0 && moy > 0 ? Math.ceil(reste / moy) : 0;
    return { obj, fait, reste, pct: obj ? Math.min(100, Math.round(fait / obj * 100)) : 0, joursRestants, nb, moy };
  }

  // ---------- Missions du jour ----------
  // 0 = dimanche ... 6 = samedi. Chaque jour a un thème et trois missions qui tournent chaque semaine.
  const MISSIONS = {
    1: { theme: 'Trouver des clients', l: [
      { id: 'pros3', t: 'Écris à 3 prestataires de mariage', d: 'Traiteur, décorateur, salle, maquilleuse : propose un partenariat où chacun recommande l\'autre.', go: ['Voir le message', 'clients'] },
      { id: 'anciens', t: 'Écris à 1 ancien client', d: 'Un message simple pour prendre des nouvelles et dire que tu as de la place ce mois-ci. Une seule relance, jamais de baisse de prix.', go: ['Voir le message', 'clients'] },
      { id: 'repondre', t: 'Réponds à toutes tes demandes en attente', d: 'Une réponse rapide et polie fait la différence : le premier qui répond gagne souvent le client.', go: ['Ouvrir mes clients', 'page:photo'] } ] },
    2: { theme: 'Contenu', l: [
      { id: 'reel_back', t: 'Publie un Reel de coulisses', d: '15 secondes de ta dernière séance : le moment avant la photo, tes outils, une réaction. Les gens aiment voir comment tu travailles.', go: ['Voir les idées', 'contenus'] },
      { id: 'avant_apres', t: 'Publie un avant / après', d: 'Photo brute puis photo retouchée. Ça prouve ta valeur sans parler de prix.', go: ['Voir les idées', 'contenus'] },
      { id: 'temoignage', t: 'Demande un avis à un client content', d: 'Un message court avec un lien. Un avis vaut plus que dix publications.', go: ['Voir le message', 'clients'] } ] },
    3: { theme: 'Valeur et offres', l: [
      { id: 'pack', t: 'Écris ton pack le plus complet', d: 'Photo + vidéo + Reels + coulisses. Ce que le client reçoit, en une phrase par ligne.', go: ['Voir les offres', 'offres'] },
      { id: 'option', t: 'Ajoute une option payante à une offre', d: 'Livraison express, album, tirages, droits pour les marques. Chaque option augmente le panier sans baisser ton prix.', go: ['Voir les offres', 'offres'] },
      { id: 'marque', t: 'Imagine une offre mensuelle pour une marque', d: 'Un forfait contenu par mois : revenu régulier au lieu d\'un client une fois.', go: ['Voir les offres', 'offres'] } ] },
    4: { theme: 'Relancer et fidéliser', l: [
      { id: 'impayes', t: 'Relance un paiement en attente', d: 'Un message poli avec le montant et la date. Sans relance, l\'argent reste dehors.', go: ['Voir mes conseils', 'page:dash'] },
      { id: 'livrer', t: 'Livre une galerie en retard', d: 'Un client servi vite parle de toi. Termine ce qui traîne avant de commencer du neuf.', go: ['Ouvrir mes séances', 'page:photo'] },
      { id: 'merci', t: 'Envoie un merci personnalisé', d: 'À un client de la semaine : une photo de lui ou d\'elle et deux phrases.', go: ['Voir les idées', 'clients'] } ] },
    5: { theme: 'Gestion', l: [
      { id: 'compta', t: 'Mets tes dépenses à jour (15 minutes)', d: 'Un entrepreneur sait ce qu\'il gagne vraiment. Note chaque dépense de la semaine.', go: ['Ouvrir l\'historique', 'page:historique'] },
      { id: 'factures', t: 'Envoie les factures en attente', d: 'Pro forma acceptée, acompte, facture finale : rien ne doit rester dans ton téléphone.', go: ['Ouvrir les factures', 'factures'] },
      { id: 'tri', t: 'Fais du ménage : notes, doublons, tests', d: 'Ouvre « Conseils » et corrige ce qui est proposé. Ton app reste claire.', go: ['Ouvrir Conseils', 'conseils'] } ] },
    6: { theme: 'Terrain', l: [
      { id: 'multi', t: 'Pendant ta séance, filme 3 plans pour des Reels', d: 'Le décor, un détail, une émotion. Une séance = photos + vidéos + contenu à publier.', go: ['Voir les idées', 'contenus'] },
      { id: 'portfolio', t: 'Choisis 1 mariage à mettre en avant', d: 'Dix meilleures photos, un titre, une phrase d\'histoire. Un portfolio qui raconte attire plus.', go: ['Voir les idées', 'contenus'] },
      { id: 'lieu', t: 'Repère un lieu pour tes prochains shootings', d: 'Un décor extérieur que personne n\'utilise : ton style devient reconnaissable.', go: ['Voir les idées', 'contenus'] } ] },
    0: { theme: 'Bilan', l: [
      { id: 'bilan', t: 'Fais ton bilan de la semaine', d: 'Deux minutes : ce qui a marché, ce qui a manqué, le pas de la semaine suivante.', go: ['Faire le bilan', 'bilan'] },
      { id: 'bilan2', t: 'Prépare ta semaine', d: 'Choisis 3 choses importantes : une séance, une publication, une relance.', go: ['Faire le bilan', 'bilan'] },
      { id: 'repos', t: 'Prends une vraie pause', d: 'Un créatif fatigué fait des photos moyennes. Se reposer fait partie du travail.', go: ['Voir mes victoires', 'victoires'] } ] }
  };
  function semaineNum(d){ const a = new Date(d.getFullYear(), 0, 1); return Math.floor((d - a) / (7 * J)); }
  function missionDuJour(){
    const aj = jourStr(new Date()), d = new Date(), plan = MISSIONS[d.getDay()];
    const m = M.missions[aj];
    const idx = (m && typeof m.i === 'number') ? m.i : semaineNum(d) % plan.l.length;
    return { jour: aj, theme: plan.theme, mission: plan.l[idx % plan.l.length], i: idx % plan.l.length, fait: !!(m && m.fait), plan };
  }
  function autreMission(){ const mj = missionDuJour(); M.missions[mj.jour] = { i: (mj.i + 1) % mj.plan.l.length, fait: false }; ecrire(); majCarte(); }
  function faireMission(){ const mj = missionDuJour(); M.missions[mj.jour] = { i: mj.i, fait: true }; ecrire(); toast('Bravo, mission faite'); majCarte(); const z = document.getElementById('capCorps'); if(z) vue(M._vue || 'jour'); }
  function serie(){
    let n = 0; const d = new Date(); const aj = jourStr(d);
    if(!(M.missions[aj] && M.missions[aj].fait)) d.setDate(d.getDate() - 1);
    while(true){ const k = jourStr(d); if(M.missions[k] && M.missions[k].fait){ n++; d.setDate(d.getDate() - 1); } else break; }
    return n;
  }
  function toast(m){ if(typeof agToast === 'function') agToast(m); }

  // ---------- Victoires ----------
  function victoiresAuto(){
    const out = [], d0 = debutMois().getTime(), mois = new Date().toLocaleDateString('fr-FR', { month: 'long' });
    const payees = get('shoots').filter(s => Number(s.price) > 0 && Number(s.montant_recu || 0) >= Number(s.price) && new Date(s.date).getTime() >= d0);
    if(payees.length) out.push({ t: payees.length + ' séance' + (payees.length > 1 ? 's' : '') + ' payée' + (payees.length > 1 ? 's' : '') + ' en entier en ' + mois, auto: 1 });
    const nouveaux = get('clients').filter(c => (!c.role || c.role === 'client') && c.created_at && new Date(c.created_at).getTime() >= d0);
    if(nouveaux.length) out.push({ t: nouveaux.length + ' nouveau' + (nouveaux.length > 1 ? 'x' : '') + ' client' + (nouveaux.length > 1 ? 's' : '') + ' en ' + mois, auto: 1 });
    const e = objectifEtat(); if(e.obj && e.fait >= e.obj) out.push({ t: 'Objectif du mois atteint : ' + F(e.fait), auto: 1 });
    const s = serie(); if(s >= 2) out.push({ t: s + ' jours de suite avec une mission faite', auto: 1 });
    return out;
  }

  // ---------- Bilan de la semaine ----------
  function bilan(){
    const lim = Date.now() - 7 * J;
    const seances = get('shoots').filter(s => s.status !== 'annule' && new Date(s.date).getTime() >= lim && new Date(s.date).getTime() <= Date.now());
    const revenu = get('txs').filter(t => t.type === 'revenu' && new Date(t.date).getTime() >= lim).reduce((s, t) => s + Number(t.amount || 0), 0);
    const nouveaux = get('clients').filter(c => (!c.role || c.role === 'client') && c.created_at && new Date(c.created_at).getTime() >= lim).length;
    let missions = 0; for(let i = 0; i < 7; i++){ const k = jourStr(new Date(Date.now() - i * J)); if(M.missions[k] && M.missions[k].fait) missions++; }
    const impayes = get('shoots').filter(s => s.status !== 'annule' && Number(s.price) > Number(s.montant_recu || 0) && new Date(s.date).getTime() < Date.now()).reduce((a, s) => a + Number(s.price) - Number(s.montant_recu || 0), 0);
    return { seances: seances.length, revenu, nouveaux, missions, impayes };
  }

  // ---------- Idées (contenu) ----------
  const OFFRES = [
    { n: 'mariage', t: 'Pack Mariage complet', d: 'Photos + film court + 3 Reels (teaser, cérémonie, coulisses) livrés sous 72 heures. Le couple reçoit un souvenir et du contenu à partager : tu vends le résultat, pas les heures.' },
    { n: 'mariage', t: 'Pack Dot et cérémonie', d: 'Dot + cérémonie + extérieur dans un seul pack, avec une équipe photo et vidéo coordonnée. Une seule facture, un seul interlocuteur : les familles adorent.' },
    { n: 'portrait', t: 'Portrait + Reel', d: 'Une séance portrait ou couple, plus une vidéo de 15 secondes prête à publier. Le client repart avec ses photos et un contenu pour ses réseaux.' },
    { n: 'marque', t: 'Contenu mensuel pour marque', d: 'Un forfait par mois : 1 séance + 10 photos + 4 vidéos courtes. Revenu régulier, et la marque ne cherche plus ailleurs. C\'est la meilleure réponse au manque de clients.' },
    { n: 'marque', t: 'Droits d\'usage commerciaux', d: 'Une marque qui utilise tes images pour vendre doit payer en plus : droits d\'usage selon la durée et le support. Prix ajouté, pas de baisse.' },
    { n: 'tous', t: 'Livraison express', d: 'Galerie en 48 heures pour un supplément. Ceux qui sont pressés (mariage, événement) paient volontiers.' },
    { n: 'tous', t: 'Album et tirages', d: 'Après la livraison, propose un album ou des tirages encadrés. C\'est un deuxième revenu sur la même séance.' },
    { n: 'tous', t: 'Série limitée pour un grand événement', d: 'Respecte ta règle : jamais de baisse de prix. Une offre limitée dans le temps n\'est possible que pour un grand événement et sur une offre précise.' }
  ];
  const CONTENUS = [
    { n: 'mariage', t: 'Le moment que les mariés ne voient pas', d: 'Reel : la réaction d\'un parent ou d\'un ami pendant l\'entrée des mariés. Légende : « Pendant que vous disiez oui, il y avait ça. »' },
    { n: 'mariage', t: 'Avant / après retouche', d: 'Deux photos côte à côte. Montre ton style sans écrire un mot sur le prix.' },
    { n: 'mariage', t: 'Un mariage en 15 secondes', d: 'Teaser rythmé : 5 plans (préparatifs, regard, danse, famille, sortie). Publie dans les 48 heures.' },
    { n: 'portrait', t: 'Ma façon de mettre à l\'aise', d: 'Reel : trois phrases que tu dis pour détendre un client timide. Les gens réservent un photographe qui les rassure.' },
    { n: 'portrait', t: 'Photo du mois', d: 'Une photo, une histoire de trois lignes : qui, où, ce que tu as ressenti.' },
    { n: 'marque', t: 'Avant / après sur un produit', d: 'Photo faite au téléphone contre ta photo de studio. Prouve la valeur d\'un vrai photographe.' },
    { n: 'marque', t: 'Un jour de tournage', d: 'Une journée chez un client en six plans courts. Montre ton sérieux aux autres entreprises.' },
    { n: 'video', t: '3 plans, 15 secondes', d: 'Un large, un détail, un mouvement. Monte avec un son tendance. Tu peux le faire avec chaque séance.' },
    { n: 'video', t: 'Le tour du matériel', d: 'Ce que tu mets dans ton sac pour un mariage. Ça plaît et ça rassure sur ton niveau.' },
    { n: 'tous', t: 'Réponse à une question de client', d: 'Les 3 questions qu\'on te pose toujours : une vidéo courte chacune. Tu te fais connaître et tu gagnes du temps en réponses.' }
  ];
  const IA = [
    { t: 'Tri des photos', d: 'Pour trier les doublons et les photos floues avant la retouche : l\'IA gagne des heures. Toi, tu choisis les vraies favorites.' },
    { t: 'Légendes et textes', d: 'Demande trois propositions de légende, puis garde ton style. Dans l\'app : « Mon contexte » apprend ta façon d\'écrire.' },
    { t: 'Réponses aux clients', d: 'Modèles de réponses (prix, disponibilité, déroulé) prêts à copier. Gain de temps, ton ton reste poli.' },
    { t: 'Retouche rapide', d: 'Les réglages de base automatiques sur tout un mariage, puis tes retouches finales sur les photos importantes.' },
    { t: 'Ce que l\'IA ne remplace pas', d: 'Ta présence, ta direction artistique, la confiance du client et l\'émotion du jour J. Garde ça au centre de ton offre.' }
  ];
  const PARTENAIRES = ['Wedding planners', 'Traiteurs', 'Salles et lieux de réception', 'Décorateurs', 'Maquilleuses et coiffeurs', 'Stylistes et couturiers', 'Églises, mairies, associations', 'Restaurants et hôtels', 'Boutiques et marques locales', 'Écoles et universités (photo de fin d\'année)'];
  const MESSAGES = [
    { t: 'Partenariat avec un prestataire', m: 'Bonjour, je suis Henzo, photographe et vidéaste de mariage. J\'aime travailler avec des prestataires sérieux comme vous. Si vous êtes d\'accord, on peut se recommander mutuellement quand un client cherche l\'un de nos services. Je peux vous envoyer quelques photos de nos événements. Qu\'en pensez-vous ?\nHenzo Studio' },
    { t: 'Ancien client', m: 'Bonjour, j\'espère que vous allez bien. Je repense à notre séance et à tout ce que vous m\'avez confié. J\'ai quelques disponibilités ce mois-ci si vous souhaitez de nouvelles photos ou une vidéo. Je vous envoie les options si vous voulez.\nHenzo Studio' },
    { t: 'Demande d\'avis', m: 'Bonjour, merci encore pour votre confiance. Votre avis m\'aiderait beaucoup : quelques lignes sur votre expérience et ce que vous avez préféré. Merci d\'avance !\nHenzo Studio' },
    { t: 'Marque ou entreprise', m: 'Bonjour, je suis photographe et vidéaste. Je propose aux entreprises un forfait mensuel de contenus (photos et vidéos courtes) pour leurs réseaux. Je peux vous préparer un exemple adapté à votre activité, sans engagement. Quand êtes-vous disponible pour en parler ?\nHenzo Studio' }
  ];
  const PILIERS = [
    ['Apporter plus qu\'une belle image', 'Photos + vidéo + contenus pour les réseaux. Le client paie la valeur reçue, pas l\'heure.'],
    ['Être un entrepreneur', 'Tu fais aussi : communication, compta, prospection, stratégie. Une petite action par jour suffit.'],
    ['L\'IA comme outil', 'Elle trie et rédige. Toi, tu gardes la direction artistique et la relation humaine.'],
    ['Se rendre différent', 'Un style reconnaissable, une niche claire (mariage, dot, extérieur), une promesse simple.'],
    ['Ne pas se vendre au prix le plus bas', 'Quand on compare seulement le prix, tout le monde perd. Montre la valeur, ajoute des options.']
  ];
  const NICHES = [['mariage', 'Mariage et dot'], ['portrait', 'Portrait et couple'], ['marque', 'Marques et entreprises'], ['video', 'Vidéo et Reels']];
  const filtrer = l => l.filter(x => x.n === 'tous' || (M.niche || []).includes(x.n));

  // ---------- Affichage ----------
  const bouton = 'min-height:44px;padding:0 16px;border-radius:12px;font-weight:700;font-size:14px;';
  const BP = bouton + 'border:0;background:var(--accent);color:var(--on-accent,#000);';
  const BS = bouton + 'border:1px solid var(--border);background:transparent;color:inherit;';
  const carteSt = 'background:var(--card2,var(--card));border:1px solid var(--border);border-radius:14px;padding:12px 14px;margin-bottom:10px;';

  function barre(pct){ return '<div style="height:10px;border-radius:6px;background:var(--border);overflow:hidden;margin:8px 0"><div style="height:100%;width:' + pct + '%;background:var(--accent);border-radius:6px"></div></div>'; }

  function htmlObjectif(){
    const e = objectifEtat();
    if(!e.obj) return '<div style="' + carteSt + '"><b style="font-size:15px">Ton objectif du mois</b><div style="font-size:13px;color:var(--muted);margin:4px 0 10px">Choisis combien tu veux gagner ce mois. L\'app te montre où tu en es et ce qu\'il manque.</div><div style="display:flex;gap:8px"><input id="capObj" inputmode="numeric" placeholder="Ex : 500000" style="flex:1;min-height:44px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:inherit;padding:0 12px;font-size:15px"><button class="cap-obj" style="' + BP + '">Valider</button></div></div>';
    let h = '<div style="' + carteSt + '"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b style="font-size:15px;white-space:nowrap">Objectif du mois</b><button class="cap-obj-mod" style="background:none;border:0;color:var(--muted);text-decoration:underline;font-size:12px;min-height:36px">Modifier</button></div>'
      + '<div style="font-size:26px;font-weight:800;margin-top:4px">' + F(e.fait) + ' <span style="font-size:14px;font-weight:500;color:var(--muted)">sur ' + F(e.obj) + '</span></div>' + barre(e.pct);
    if(e.reste > 0) h += '<div style="font-size:13px;line-height:1.45">Il manque <b>' + F(e.reste) + '</b>, il reste <b>' + e.joursRestants + ' jour' + (e.joursRestants > 1 ? 's' : '') + '</b>.' + (e.nb ? ' Au prix moyen de tes séances (' + F(e.moy) + '), cela fait environ <b>' + e.nb + ' séance' + (e.nb > 1 ? 's' : '') + '</b> de plus.' : '') + '</div>';
    else h += '<div style="font-size:14px;font-weight:700;color:var(--accent)">Objectif atteint. Bravo !</div>';
    return h + '</div>';
  }
  function htmlMission(){
    const mj = missionDuJour(), s = serie(), m = mj.mission;
    return '<div style="' + carteSt + 'border-color:var(--accent)"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);font-weight:700;margin-bottom:6px">Mission du jour · ' + esc(mj.theme) + '</div>'
      + '<div style="font-weight:700;font-size:16px;line-height:1.3">' + esc(m.t) + '</div><div style="font-size:13px;color:var(--muted);margin:6px 0 12px;line-height:1.45">' + esc(m.d) + '</div>'
      + (mj.fait ? '<div style="font-weight:700;color:var(--accent)">Mission faite aujourd\'hui. À demain !</div>'
        : '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="cap-fait" style="' + BP + 'flex:1 1 40%;width:auto">C\'est fait</button><button class="cap-go" style="' + BS + 'flex:1 1 40%;width:auto">' + esc(m.go[0]) + '</button><button class="cap-autre" style="' + BS + 'color:var(--muted);flex:1 1 100%;width:auto">Une autre mission</button></div>')
      + (s ? '<div style="font-size:12px;color:var(--muted);margin-top:10px">Série : ' + s + ' jour' + (s > 1 ? 's' : '') + ' de suite</div>' : '') + '</div>';
  }
  function vueJour(){
    return htmlMission() + htmlObjectif()
      + '<div style="' + carteSt + '"><b style="font-size:15px">Ta route en 5 points</b>' + PILIERS.map((p, i) => '<div style="margin-top:10px"><div style="font-weight:700;font-size:14px">' + (i + 1) + '. ' + esc(p[0]) + '</div><div style="font-size:13px;color:var(--muted);line-height:1.4">' + esc(p[1]) + '</div></div>').join('') + '</div>';
  }
  function vueVictoires(){
    const auto = victoiresAuto(), perso = (M.victoires || []).slice().sort((a, b) => String(b.d).localeCompare(String(a.d)));
    let h = '<div style="' + carteSt + '"><b style="font-size:15px">Ajouter une victoire</b><div style="font-size:13px;color:var(--muted);margin:4px 0 8px">Un client content, un devis accepté, une belle photo : écris-le. Ça te servira les jours difficiles.</div><div style="display:flex;gap:8px"><input id="capVic" placeholder="Ex : Un mariage réservé pour mars" style="flex:1;min-height:44px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:inherit;padding:0 12px;font-size:15px"><button class="cap-vic" style="' + BP + '">Ajouter</button></div></div>';
    if(auto.length) h += '<div style="font-weight:700;margin:6px 0">Ce mois-ci (calculé par l\'app)</div>' + auto.map(v => '<div style="' + carteSt + 'display:flex;gap:10px;align-items:center"><span style="color:var(--accent)">' + ico('star', 20) + '</span><span style="font-size:14px">' + esc(v.t) + '</span></div>').join('');
    h += '<div style="font-weight:700;margin:10px 0 6px">Mes victoires</div>';
    h += perso.length ? perso.map((v, i) => '<div style="' + carteSt + 'display:flex;gap:10px;align-items:center;justify-content:space-between"><div><div style="font-size:14px">' + esc(v.t) + '</div><div style="font-size:12px;color:var(--muted)">' + new Date(v.d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + '</div></div><button class="cap-vic-del" data-i="' + i + '" aria-label="Retirer" style="background:none;border:0;color:var(--muted);min-height:44px;min-width:44px">' + ico('trash', 16) + '</button></div>').join('') : '<div style="color:var(--muted);font-size:13px">Pas encore de victoire notée. Commence par la dernière bonne nouvelle.</div>';
    return h;
  }
  function vueBilan(){
    const b = bilan(), e = objectifEtat(), deja = M.pasdeb === jourStr(new Date());
    const ligne = (l, v) => '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span style="color:var(--muted);font-size:14px">' + l + '</span><b>' + v + '</b></div>';
    let pas = 'Choisis une mission et fais-la.';
    if(b.impayes > 0) pas = 'Récupère ' + F(b.impayes) + ' encore à encaisser (relance polie, une seule).';
    else if(e.obj && e.reste > 0 && e.nb) pas = 'Trouve ' + e.nb + ' séance' + (e.nb > 1 ? 's' : '') + ' pour atteindre ton objectif : écris à 3 prestataires et à 1 ancien client.';
    else if(!b.seances) pas = 'Aucune séance cette semaine : publie 2 contenus et relance 2 contacts.';
    return '<div style="' + carteSt + '"><b style="font-size:15px">Ta semaine (7 derniers jours)</b>'
      + ligne('Séances faites', b.seances) + ligne('Argent reçu', F(b.revenu)) + ligne('Nouveaux clients', b.nouveaux) + ligne('Missions faites', b.missions + ' sur 7') + ligne('Encore à encaisser', F(b.impayes))
      + '</div><div style="' + carteSt + 'border-color:var(--accent)"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);font-weight:700">Le pas de la semaine prochaine</div><div style="font-size:15px;font-weight:700;margin-top:6px;line-height:1.35">' + esc(pas) + '</div></div>'
      + '<div style="' + carteSt + '"><b style="font-size:15px">Ma victoire de la semaine</b><div style="display:flex;gap:8px;margin-top:8px"><input id="capVic" placeholder="Qu\'est-ce qui a bien marché ?" style="flex:1;min-height:44px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:inherit;padding:0 12px;font-size:15px"><button class="cap-vic" style="' + BP + '">Noter</button></div></div>'
      + '<div style="font-size:12px;color:var(--muted);text-align:center">Un résumé arrive aussi chaque dimanche à 18 h en notification.</div>';
  }
  function chipsNiche(){ return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + NICHES.map(n => '<button class="cap-niche" data-n="' + n[0] + '" style="' + bouton + 'width:auto;padding:0 14px;border:1px solid ' + ((M.niche || []).includes(n[0]) ? 'var(--accent)' : 'var(--border)') + ';background:' + ((M.niche || []).includes(n[0]) ? 'var(--accent)' : 'transparent') + ';color:' + ((M.niche || []).includes(n[0]) ? 'var(--on-accent,#000)' : 'inherit') + '">' + esc(n[1]) + '</button>').join('') + '</div>'; }
  const carteIdee = (x, i, type) => '<div style="' + carteSt + '"><div style="font-weight:700;font-size:14px">' + esc(x.t) + '</div><div style="font-size:13px;color:var(--muted);margin:4px 0 10px;line-height:1.45">' + esc(x.d) + '</div><div style="display:flex;gap:8px"><button class="cap-copie" data-type="' + type + '" data-i="' + i + '" style="' + BS + 'flex:1;width:auto">Copier</button><button class="cap-note" data-type="' + type + '" data-i="' + i + '" style="' + BS + 'flex:1;width:auto">Garder en note</button></div></div>';
  function vueIdees(sous){
    sous = sous || M._ideeSous || 'offres'; M._ideeSous = sous;
    const onglets = [['offres', 'Offres'], ['contenus', 'Contenus'], ['ia', 'IA'], ['clients', 'Clients']];
    let h = '<div style="display:flex;gap:6px;margin-bottom:12px">' + onglets.map(o => '<button class="cap-sous" data-s="' + o[0] + '" style="' + bouton + 'flex:1;width:auto;padding:0 6px;border:1px solid ' + (sous === o[0] ? 'var(--accent)' : 'var(--border)') + ';background:' + (sous === o[0] ? 'var(--accent)' : 'transparent') + ';color:' + (sous === o[0] ? 'var(--on-accent,#000)' : 'inherit') + '">' + o[1] + '</button>').join('') + '</div>';
    if(sous === 'offres') h += '<div style="font-size:13px;color:var(--muted);margin-bottom:10px">Pour sortir de la guerre des prix : vends plus de valeur, pas moins cher. Fixe tes prix toi-même.</div>' + chipsNiche() + filtrer(OFFRES).map((x, i) => carteIdee(x, OFFRES.indexOf(x), 'offres')).join('');
    if(sous === 'contenus') h += '<div style="font-size:13px;color:var(--muted);margin-bottom:10px">Une séance = photos + vidéos + contenus. Choisis ce qui te ressemble.</div>' + chipsNiche() + filtrer(CONTENUS).map(x => carteIdee(x, CONTENUS.indexOf(x), 'contenus')).join('');
    if(sous === 'ia') h += '<div style="font-size:13px;color:var(--muted);margin-bottom:10px">L\'IA est un outil : elle fait le répétitif, toi tu gardes la création.</div>' + IA.map((x, i) => '<div style="' + carteSt + '"><div style="font-weight:700;font-size:14px">' + esc(x.t) + '</div><div style="font-size:13px;color:var(--muted);margin-top:4px;line-height:1.45">' + esc(x.d) + '</div></div>').join('') + '<button class="cap-ia" style="' + BP + 'width:100%">Ouvrir l\'analyse IA</button>';
    if(sous === 'clients') h += '<div style="' + carteSt + '"><b style="font-size:15px">Où trouver des clients</b><div style="font-size:13px;color:var(--muted);margin:6px 0">Ces gens croisent tes futurs clients chaque semaine :</div><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7">' + PARTENAIRES.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul></div>'
      + '<div style="font-weight:700;margin:12px 0 6px">Messages prêts (une seule relance polie)</div>' + MESSAGES.map((x, i) => '<div style="' + carteSt + '"><div style="font-weight:700;font-size:14px">' + esc(x.t) + '</div><div style="font-size:13px;color:var(--muted);margin:4px 0 10px;line-height:1.45;white-space:pre-line">' + esc(x.m) + '</div><div style="display:flex;gap:8px"><button class="cap-copie" data-type="msg" data-i="' + i + '" style="' + BS + 'flex:1;width:auto">Copier</button><button class="cap-wa" data-i="' + i + '" style="' + BP + 'flex:1;width:auto">WhatsApp</button></div></div>').join('');
    return h;
  }

  const ONGLETS = [['jour', 'Aujourd\'hui'], ['victoires', 'Victoires'], ['bilan', 'Bilan'], ['idees', 'Idées']];
  function vue(nom){
    M._vue = nom;
    const zone = document.getElementById('capCorps'); if(!zone) return;
    zone.innerHTML = nom === 'victoires' ? vueVictoires() : nom === 'bilan' ? vueBilan() : nom === 'idees' ? vueIdees() : vueJour();
    document.querySelectorAll('#agCap .cap-onglet').forEach(b => { const on = b.dataset.v === nom; b.style.borderColor = on ? 'var(--accent)' : 'var(--border)'; b.style.background = on ? 'var(--accent)' : 'transparent'; b.style.color = on ? 'var(--on-accent,#000)' : 'inherit'; });
  }
  function ouvrir(v){
    lire();
    const h = '<h3 style="margin:0 0 4px">Ma route 2027</h3><div style="font-size:13px;color:var(--muted);margin-bottom:12px">Une petite action chaque jour. Le métier change : tu avances avec lui.</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:14px">' + ONGLETS.map(o => '<button class="cap-onglet" data-v="' + o[0] + '" style="' + bouton + 'flex:1;width:auto;padding:0 4px;border:1px solid var(--border);background:transparent;color:inherit;font-size:13px">' + o[1] + '</button>').join('') + '</div>'
      + '<div id="capCorps" style="max-height:62vh;overflow:auto"></div>';
    const bg = agSheet('agCap', h);
    bg.addEventListener('click', onClic);
    vue(v || 'jour');
  }
  function liste(type){ return type === 'offres' ? OFFRES : type === 'contenus' ? CONTENUS : null; }
  async function onClic(e){
    const b = e.target.closest('button'); if(!b) return;
    const c = b.classList;
    if(c.contains('cap-onglet')) return vue(b.dataset.v);
    if(c.contains('cap-sous')){ M._ideeSous = b.dataset.s; return vue('idees'); }
    if(c.contains('cap-niche')){ const n = b.dataset.n, a = M.niche || []; M.niche = a.includes(n) ? a.filter(x => x !== n) : a.concat(n); if(!M.niche.length) M.niche = [n]; ecrire(); return vue('idees'); }
    if(c.contains('cap-obj')){ const v = Number(String((document.getElementById('capObj') || {}).value).replace(/\D/g, '')); if(!v) return toast('Écris un montant'); M.objectif = v; ecrire(); majCarte(); return vue('jour'); }
    if(c.contains('cap-obj-mod')){ M.objectif = 0; ecrire(); return vue('jour'); }
    if(c.contains('cap-fait')) return faireMission();
    if(c.contains('cap-autre')){ autreMission(); return vue('jour'); }
    if(c.contains('cap-go')) return allerA(missionDuJour().mission.go[1]);
    if(c.contains('cap-vic')){ const i = document.getElementById('capVic'), t = i && i.value.trim(); if(!t) return toast('Écris ta victoire'); M.victoires = (M.victoires || []).concat({ d: jourStr(new Date()), t }); ecrire(); toast('Victoire gardée'); return vue(M._vue); }
    if(c.contains('cap-vic-del')){ const l = (M.victoires || []).slice().sort((a, b2) => String(b2.d).localeCompare(String(a.d))); const x = l[Number(b.dataset.i)]; M.victoires = (M.victoires || []).filter(v => v !== x && !(x && v.d === x.d && v.t === x.t)); ecrire(); return vue('victoires'); }
    if(c.contains('cap-ia')){ agCloseSheet('agCap'); try { showTab('ia', document.querySelector('.tab-btn[data-tab="ia"]')); } catch(x){} return; }
    if(c.contains('cap-copie') || c.contains('cap-note')){
      const type = b.dataset.type, i = Number(b.dataset.i);
      const x = type === 'msg' ? { t: MESSAGES[i].t, d: MESSAGES[i].m } : liste(type)[i]; if(!x) return;
      const texte = type === 'msg' ? x.d : x.t + '\n' + x.d;
      if(c.contains('cap-copie')){ try { await navigator.clipboard.writeText(texte); toast('Copié'); } catch(err){ toast('Copie impossible'); } return; }
      try { const r = await dbInsert('notes', { title: x.t, content: x.d, category: 'idee', priority: 'normale' }); if(r){ notes.unshift(r); toast('Gardé dans tes notes'); } } catch(err){ toast('Erreur'); } return;
    }
    if(c.contains('cap-wa')){ const x = MESSAGES[Number(b.dataset.i)]; window.open('https://wa.me/?text=' + encodeURIComponent(x.m), '_blank'); return; }
  }
  function allerA(cible){
    if(cible === 'clients'){ M._ideeSous = 'clients'; return vue('idees'); }
    if(cible === 'contenus'){ M._ideeSous = 'contenus'; return vue('idees'); }
    if(cible === 'offres'){ M._ideeSous = 'offres'; return vue('idees'); }
    if(cible === 'bilan') return vue('bilan');
    if(cible === 'victoires') return vue('victoires');
    if(cible === 'conseils'){ agCloseSheet('agCap'); const b = document.querySelector('#page-dash .cs-bouton'); try { if(window.agConseiller) window.agConseiller.ouvrir('dash'); } catch(x){} return; }
    if(cible === 'factures'){ agCloseSheet('agCap'); if(typeof window.pfOuvrir === 'function') window.pfOuvrir(); return; }
    if(cible.indexOf('page:') === 0){ agCloseSheet('agCap'); const p = cible.slice(5); try { showTab(p, document.querySelector('.tab-btn[data-tab="' + p + '"]')); } catch(x){} }
  }

  // ---------- Carte sur l'Accueil ----------
  function majCarte(){
    const el = document.getElementById('agDashMini'); if(!el) return;
    let c = document.getElementById('hzCap');
    if(!c){
      c = document.createElement('div'); c.id = 'hzCap';
      const apres = document.getElementById('hzCroissance') || document.getElementById('ppCarte') || el.querySelector('.ag-hello');
      if(apres && apres.nextSibling) el.insertBefore(c, apres.nextSibling); else el.insertBefore(c, el.firstChild);
    }
    const e = objectifEtat(), mj = missionDuJour();
    c.style.cssText = 'background:var(--card);border:1px solid var(--border);border-radius:var(--radius-md,12px);padding:16px;margin:0 0 14px';
    c.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600">Ma route 2027</div>' + (serie() ? '<div style="font-size:12px;color:var(--accent)">Série : ' + serie() + ' j</div>' : '') + '</div>'
      + (e.obj ? '<div style="font-size:14px;margin-top:8px"><b>' + F(e.fait) + '</b> <span style="color:var(--muted)">sur ' + F(e.obj) + '</span></div>' + barre(e.pct) : '<div style="font-size:13px;color:var(--muted);margin-top:8px">Fixe ton objectif du mois pour suivre ta progression.</div>')
      + '<div style="font-size:14px;font-weight:700;margin:8px 0 12px;line-height:1.35">' + (mj.fait ? 'Mission du jour faite. Bravo !' : esc(mj.mission.t)) + '</div>'
      + '<button class="cap-ouvrir" style="' + BP + 'width:100%">' + (mj.fait ? 'Ouvrir Ma route' : 'Voir ma mission') + '</button>';
    c.querySelector('.cap-ouvrir').onclick = () => ouvrir('jour');
  }

  window.agCap = { ouvrir, majCarte, missionDuJour, objectifEtat, bilan };
  lire();
  function brancher(){
    if(typeof agRenderDashMini === 'function' && !agRenderDashMini.__cap){
      const base = agRenderDashMini;
      agRenderDashMini = window.agRenderDashMini = function(){ const r = base.apply(this, arguments); try { majCarte(); } catch(e){} return r; };
      agRenderDashMini.__cap = true;
    }
    chargerDistant(); majCarte();
  }
  let essais = 0;
  const t = setInterval(() => {
    if(typeof agRenderDashMini === 'function' && typeof shoots !== 'undefined' && typeof sb !== 'undefined'){ clearInterval(t); brancher(); }
    else if(++essais > 60) clearInterval(t);
  }, 500);
})();
