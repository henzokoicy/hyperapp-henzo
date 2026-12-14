// ============================================================
// STUDIO-LOCAL.JS : analyse des photos du studio SANS IA externe
// Gratuit, sans limite, sur ton appareil (même moteur que le tri des galeries :
// netteté, lumière, yeux, sourire, pose, cadrage, doublons).
// Si ça ne marche pas (modèles introuvables...), on retombe sur l'ancienne analyse par IA.
// Chargé après studio.js.
// ============================================================
(function(){
  if(typeof window.stAnalyser !== 'function') return;
  const stAnalyserIA = window.stAnalyser;
  const niveau = v => v >= 0.66 ? 'bien' : v >= 0.4 ? 'moyen' : 'faible';

  async function blobDe(p){
    if(p.file) return p.file;
    const u = p.path ? (await mkSign([p.path]))[0] : (p.url || p.thumb);
    if(!u) throw new Error('photo sans adresse');
    return mkUrlBlob(u);
  }

  // Calcule l'analyse locale (même forme que celle de l'IA). Lance une erreur si rien n'est lisible.
  window.stAnalyseLocale = async function(sel){
    if(typeof gtCharger !== 'function' || typeof gtMesurer !== 'function') throw new Error('Moteur de tri indisponible');
    await gtCharger();
    const rows = [];
    for(const p of sel){
      try {
        const m = await gtMesurer(await blobDe(p));
        rows.push({ p, m, v: gtMesures(m), s: gtNoter(m) });
      } catch(e){ console.warn('photo locale', e); }
    }
    if(!rows.length) throw new Error('Aucune photo lisible');
    const A = { photos: {}, premiere: null, ordre: [], statut: [], eviter: [], questions: [], resume: '', local: true };
    rows.forEach(r => {
      const vs = r.m.visages || [];
      const heureux = vs.length ? vs.reduce((a, v) => a + (v.heureux || 0), 0) / vs.length : 0;
      const note = Math.max(1, Math.min(10, Math.round(r.s / 10)));
      const avis = [];
      if(r.v[0] < 0.4) avis.push('un peu floue');
      if(r.v[1] < 0.35) avis.push('lumière à revoir');
      if(vs.length && r.v[2] < 0.25) avis.push('yeux fermés');
      if(vs.length && r.v[6] < 0.6) avis.push('cadrage serré');
      if(!avis.length) avis.push(note >= 7 ? 'belle photo' : 'photo correcte');
      A.photos[r.p.k] = { sourire: vs.length ? niveau(r.v[3]) : '', emotion: heureux > 0.5 ? 'joie' : '', lumiere: niveau(r.v[1]), nettete: niveau(r.v[0]), cadrage: niveau(r.v[6]), note, avis: avis.join(', ') };
    });
    const tri = rows.slice().sort((a, b) => b.s - a.s);
    // Doublons (rafales) : on garde la meilleure, les autres sortent
    const evite = new Map();
    const raison = r => {
      if(r.m.visages && r.m.visages.length && r.v[2] < 0.25) return 'yeux fermés';
      if(r.v[0] < 0.25) return 'photo floue';
      if(r.v[1] < 0.2) return 'trop sombre';
      return '';
    };
    for(let i = 0; i < tri.length; i++){
      if(evite.has(tri[i].p.k)) continue;
      for(let j = i + 1; j < tri.length; j++){
        const a = tri[i].m, b = tri[j].m;
        if(a.dh && b.dh && gtHam(a.dh, b.dh) <= 9 && gtDist(a.col, b.col) <= 0.1) evite.set(tri[j].p.k, 'presque la même photo qu\'une meilleure');
      }
    }
    tri.forEach(r => { const x = raison(r); if(x && !evite.has(r.p.k)) evite.set(r.p.k, x); });
    // On garde toujours au moins la moitié des photos (et 2 au minimum)
    const garde = Math.max(Math.min(2, rows.length), Math.ceil(rows.length / 2));
    const aEvit = tri.slice().reverse().filter(r => evite.has(r.p.k));
    while(rows.length - evite.size < garde && aEvit.length) evite.delete(aEvit.pop().p.k);
    const bonnes = tri.filter(r => !evite.has(r.p.k));
    A.premiere = bonnes.length ? { k: bonnes[0].p.k, raison: 'La plus nette et la mieux éclairée, avec les visages les plus réussis.' } : null;
    A.ordre = bonnes.map(r => r.p.k);
    A.statut = bonnes.slice(0, 2).map(r => r.p.k);
    A.eviter = tri.filter(r => evite.has(r.p.k)).map(r => ({ k: r.p.k, raison: evite.get(r.p.k) }));
    A.resume = rows.length + ' photo(s) analysée(s) sur ton téléphone.';
    return A;
  };

  window.stAnalyser = async function(){
    const sel = stSel().slice(0, 10);
    if(!sel.length || ST.busy) return;
    ST.busy = 'analyse'; stRefresh();
    try {
      ST.analyse = await window.stAnalyseLocale(sel);
      stAppliquerOrdre();
      ST.busy = ''; stRefresh();
    } catch(e){
      console.warn('Analyse locale impossible, on essaie l\'IA', e);
      ST.busy = ''; return stAnalyserIA();
    }
  };
})();
