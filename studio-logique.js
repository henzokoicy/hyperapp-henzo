// ============================================================
// STUDIO-LOGIQUE.JS : une vraie logique de publication
// Objectif : recevoir des messages de réservation ET se faire connaître.
// - 4 logiques au choix (résultat, Facebook + TikTok avec son, coulisses, teaser) :
//   l'app en conseille une, avec la raison, mais Henzo choisit ;
// - le plan de diffusion s'adapte à la logique choisie ;
// - les textes, hashtags (marque / local / type de séance) et conseils suivent l'objectif ;
// - apprentissage SANS saisie : l'app lit d'où viennent les nouveaux clients
//   (champ « Comment il t'a connu » déjà dans les fiches) sur les 60 derniers jours.
// Chargé après studio-local.js.
// ============================================================
(function(){
  if(typeof window.stPlanEtapes !== 'function' || typeof window.stStepDiffusion !== 'function') return;
  const planBase = window.stPlanEtapes, diffBase = window.stStepDiffusion, textesBase = window.stStepTextes, promptBase = window.stTextesPrompt;

  const SCEN = [
    { k: 'resultat', nom: 'Le résultat', court: 'Photos sur Facebook, statut WhatsApp, groupes', desc: 'La base : tes photos sur ta page, puis le statut WhatsApp et les groupes.' },
    { k: 'duo', nom: 'Facebook + TikTok avec son', court: 'Photos sur Facebook, vidéo TikTok avec un son', desc: 'Les photos sur Facebook, et une vidéo TikTok avec les mêmes photos et un son en bas.' },
    { k: 'coulisses', nom: 'Résultat + coulisses', court: 'Photos, puis une vidéo des coulisses', desc: 'Les photos sur Facebook, puis une courte vidéo des coulisses de la séance.' },
    { k: 'teaser', nom: 'Teaser puis résultat', court: "Aperçu aujourd'hui, photos demain", desc: "Aujourd'hui un aperçu en statut WhatsApp. Demain les photos sur ta page." }
  ];
  const LOGI_LABEL = Object.fromEntries(SCEN.map(s => [s.k, s]));
  const SRC_RESEAU = { 'Facebook': 'Facebook', 'TikTok': 'TikTok', 'Instagram': 'Instagram', 'Statut WhatsApp': 'WhatsApp' };

  // D'où viennent les nouveaux clients (60 derniers jours), lu dans les fiches clients
  window.stSourcesClients = function(jours){
    const lim = Date.now() - (jours || 60) * 864e5, out = {}; let total = 0, sansSource = 0;
    const L = typeof clients !== 'undefined' && Array.isArray(clients) ? clients : [];
    L.forEach(c => {
      if(typeof window.estClient === 'function' && !window.estClient(c)) return;
      if(!c.created_at || new Date(c.created_at).getTime() < lim) return;
      total++;
      const k = typeof crmSrcKey === 'function' ? crmSrcKey(c.source) : String(c.source || '');
      if(!k){ sansSource++; return; }
      out[k] = (out[k] || 0) + 1;
    });
    return { par: out, total, sansSource };
  };

  // Quelle logique conseiller, et pourquoi
  window.stScenarioReco = function(){
    const posts = (typeof MK !== 'undefined' && MK.posts) || [];
    const il = h => Date.now() - h * 36e5;
    const recents = posts.filter(p => p.status === 'publie' && new Date(p.published_at || p.date).getTime() > il(24 * 7));
    const tiktok7 = recents.some(p => /tiktok/i.test(p.network || ''));
    const aujourdhui = posts.some(p => p.status === 'publie' && new Date(p.published_at || p.date).getTime() > il(20));
    const S = window.stSourcesClients(60), p = S.par;
    const fb = p['Facebook'] || 0, tk = p['TikTok'] || 0, wa = p['Statut WhatsApp'] || 0;
    if(aujourdhui) return { k: 'teaser', why: "Tu as déjà publié aujourd'hui : garde le résultat pour demain et montre un aperçu." };
    if(tk >= 2 && tk >= fb) return { k: 'duo', why: `TikTok t'a amené ${tk} client(s) ces 60 jours : continue avec une vidéo.` };
    if(!tiktok7) return { k: 'duo', why: "Tu n'as rien publié sur TikTok cette semaine." };
    if(fb + wa >= 2) return { k: 'resultat', why: `Facebook et WhatsApp t'ont amené ${fb + wa} client(s) ces 60 jours : la base qui marche.` };
    return { k: 'resultat', why: 'La base qui marche pour une séance : Facebook, WhatsApp, groupes.' };
  };
  function courant(){
    if(!ST.scen || ST.scenShoot !== ST.shoot){ ST.scen = window.stScenarioReco().k; ST.scenShoot = ST.shoot; ST.scenChoisi = false; }
    return ST.scen;
  }
  window.stChoisirLogique = function(k){ if(!LOGI_LABEL[k]) return; ST.scen = k; ST.scenShoot = ST.shoot; ST.scenChoisi = true; stRefresh(); };

  // Le plan de diffusion s'adapte (l'étape « page » reste toujours là : c'est elle qui enregistre la publication)
  window.stPlanEtapes = function(){
    const base = planBase(), by = {}; base.forEach(e => by[e.k] = e);
    const k = courant(), { h } = stHeure();
    const tiktok = { k: 'tiktok', h: '', t: 'TikTok : vidéo avec les photos et un son en bas', d: "Utilise l'idée de vidéo du studio : tes photos, un son tendance en bas, le texte à l'écran. Mets 3 à 5 hashtags.", canal: 'tiktok' };
    if(k === 'duo') return [by.page, by.statut, { ...tiktok, h: stAddMin(h, 20) }, by.perso && { ...by.perso, h: stAddMin(h, 35) }, by.groupes && { ...by.groupes, h: stAddMin(h, 50) }, by.comm && { ...by.comm, h: stAddMin(h, 75) }, by.demain].filter(Boolean);
    if(k === 'coulisses') return [by.page, by.statut, { k: 'coulisses', h: stAddMin(h, 20), t: 'Vidéo des coulisses (TikTok ou Instagram)', d: "Une vidéo courte de la séance : préparation, installation, rires. Sans texte long : une phrase à l'écran et un son.", canal: 'tiktok' }, by.groupes && { ...by.groupes, h: stAddMin(h, 45) }, by.comm && { ...by.comm, h: stAddMin(h, 70) }, by.demain].filter(Boolean);
    if(k === 'teaser') return [
      { k: 'teaser', h, t: "Aujourd'hui : un aperçu en statut WhatsApp", d: 'Une seule photo, avec une phrase courte du genre "Bientôt…". Ne montre pas tout.', canal: 'whatsapp' },
      { ...by.page, h: 'Demain', t: 'Demain : publier les photos sur ta page Facebook', d: 'Texte "Page Facebook", les photos dans l\'ordre conseillé. Coche cette étape demain quand c\'est publié.' },
      by.statut && { ...by.statut, h: 'Demain', t: 'Demain : statut WhatsApp avec la photo principale' },
      by.groupes && { ...by.groupes, h: 'Demain' }, by.comm && { ...by.comm, h: 'Demain' }
    ].filter(Boolean);
    return base;
  };

  // La carte de choix
  function cssUneFois(){
    if(document.getElementById('stLogiCss')) return;
    const s = document.createElement('style'); s.id = 'stLogiCss';
    s.textContent = '.st-logi{display:flex;flex-direction:column;gap:8px;margin-top:10px}.st-logi button{text-align:left;border:1px solid var(--border,#333);background:transparent;color:var(--text,#fff);border-radius:12px;padding:10px 12px;font:inherit}.st-logi button.on{border-color:var(--accent,#b6f23a);background:rgba(182,242,58,.10)}.st-logi b{display:block}.st-logi small{display:block;opacity:.75;margin-top:2px}.st-logi em{font-style:normal;font-size:11px;color:var(--accent,#b6f23a)}';
    document.head.appendChild(s);
  }
  window.stCarteLogique = function(){
    cssUneFois();
    const k = courant(), reco = window.stScenarioReco(), S = window.stSourcesClients(60);
    const lignes = Object.entries(S.par).filter(([x]) => SRC_RESEAU[x]).map(([x, n]) => `${SRC_RESEAU[x]} ${n}`).join(' · ');
    const appris = S.total
      ? (lignes ? `Tes nouveaux clients des 60 derniers jours viennent de : ${lignes}${S.sansSource ? ` (${S.sansSource} sans source)` : ''}.` : `${S.total} nouveau(x) client(s) en 60 jours, mais sans « Comment il t'a connu » : remplis ce champ dans la fiche, l'app s'en servira.`)
      : "Pas encore de nouveaux clients sur 60 jours. Remplis « Comment il t'a connu » dans les fiches : l'app apprendra d'où ils viennent.";
    return `<div class="st-card"><h3>${agIcon('target', 18)} Logique de publication</h3>
      <p>Objectif : recevoir des messages de réservation et te faire connaître. Choisis comment publier cette séance.</p>
      <div class="st-logi">${SCEN.map(s => `<button type="button" class="${s.k === k ? 'on' : ''}" onclick="stChoisirLogique('${s.k}')"><b>${stE(s.nom)}</b><small>${stE(s.court)}</small>${s.k === reco.k ? `<em>Conseillée : ${stE(reco.why)}</em>` : ''}</button>`).join('')}</div>
      <p class="ag-hint" style="margin:10px 0 0">${stE(appris)}</p></div>`;
  };
  window.stStepDiffusion = function(){ return window.stCarteLogique() + diffBase(); };
  if(typeof textesBase === 'function') window.stStepTextes = function(){ return (ST.J ? '' : window.stCarteLogique()) + textesBase.apply(this, arguments); };

  // Les textes, hashtags et conseils suivent l'objectif
  window.stTextesPrompt = function(){
    const base = promptBase.apply(this, arguments), L = LOGI_LABEL[courant()];
    return base + `
LOGIQUE DE PUBLICATION CHOISIE : ${L.nom} (${L.desc}).
OBJECTIF : 1) faire écrire pour réserver : UN SEUL appel clair, vers WhatsApp ou le message privé, jamais plusieurs ; 2) être vu : première ligne accrocheuse, texte qui donne envie de partager.
HASHTAGS : mélange 2 de marque, 3 locaux (Bouaké, Côte d'Ivoire), 3 liés au type de séance ; jamais de hashtags géants et vagues comme #love ou #photography.
Dans "conseils", dis en 2 ou 3 phrases courtes comment publier selon cette logique (moment, ordre, quoi répondre aux commentaires pour pousser à réserver).`;
  };
})();
