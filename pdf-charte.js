// ============================================================
// PDF-CHARTE.JS - Charte Henzo Studio pour les PDF fabriqués par l'app (jsPDF)
// ------------------------------------------------------------
// Couleurs de la charte (version papier = thème clair), logo officiel et
// petits éléments communs. Le logo est lu une fois au chargement et gardé
// en mémoire : si il n'est pas encore prêt (ou hors ligne), le PDF reçoit
// le nom en texte à la place, il n'échoue jamais.
// Polices : celles de la charte, intégrées dans chaque PDF (pdf-polices.js) :
// Libre Franklin (gras) pour les titres, Inter pour le texte. Les anciens
// appels setFont('times' / 'helvetica') du code sont redirigés automatiquement.
// ============================================================
(function(){
'use strict';
const C = {
  encre:  [19, 21, 15],      // #13150f
  doux:   [58, 61, 50],      // #3a3d32
  muted:  [92, 95, 84],      // #5c5f54
  leger:  [168, 171, 157],   // #a8ab9d
  ligne:  [226, 224, 214],   // #e2e0d6
  fond:   [241, 239, 233],   // #f1efe9
  olive:  [95, 110, 58],     // #5f6e3a
  surOlive: [250, 249, 246]  // #faf9f6 (texte sur fond olive)
};
const LOGO = { data: null, w: 783, h: 279 };
const LOGO_CLAIR = { data: null, w: 783, h: 279 };   // logo clair, pour les bandeaux sombres
function charger(){
  try {
    fetch('logos/logo-horizontal-sombre-fondclair.png').then(r => r.ok ? r.blob() : Promise.reject()).then(b => {
      const fr = new FileReader(); fr.onload = () => { LOGO.data = fr.result; }; fr.readAsDataURL(b);
    }).catch(() => {});
    fetch('logos/logo-horizontal-clair-fondsombre.png').then(r => r.ok ? r.blob() : Promise.reject()).then(b => {
      const fr = new FileReader(); fr.onload = () => { LOGO_CLAIR.data = fr.result; }; fr.readAsDataURL(b);
    }).catch(() => {});
  } catch(e){}
}
// Pose le logo clair (sur bandeau sombre) ; renvoie la hauteur utilisée, ou 0 si pas prêt
function logoClair(doc, x, y, largeur){
  if(!LOGO_CLAIR.data) return 0;
  try { const h = largeur * LOGO_CLAIR.h / LOGO_CLAIR.w; doc.addImage(LOGO_CLAIR.data, 'PNG', x, y, largeur, h, 'hzlogoclair', 'FAST'); return h; } catch(e){ return 0; }
}
// Pose le logo (largeur en mm) ; renvoie la hauteur utilisée, ou 0 si le logo n'est pas prêt
function logo(doc, x, y, largeur){
  if(doc && doc.__hzSombre) return logoClair(doc, x, y, largeur);
  if(!LOGO.data) return 0;
  try { const h = largeur * LOGO.h / LOGO.w; doc.addImage(LOGO.data, 'PNG', x, y, largeur, h, 'hzlogo', 'FAST'); return h; } catch(e){ return 0; }
}
// Applique une couleur [r,g,b]
const texte = (doc, c) => doc.setTextColor(c[0], c[1], c[2]);
const remplir = (doc, c) => doc.setFillColor(c[0], c[1], c[2]);
const trait = (doc, c) => doc.setDrawColor(c[0], c[1], c[2]);
// ---- Polices de la charte dans tous les PDF (jsPDF) ----
(function(){
  const J = window.jspdf && window.jspdf.jsPDF, F = window.HZ_PDF_FONTS;
  if(!J || !J.API || !J.API.events || !F) return;
  J.API.events.push(['addFonts', function(){
    try {
      this.addFileToVFS('Inter-Regular.ttf', F['Inter-Regular']); this.addFont('Inter-Regular.ttf', 'Inter', 'normal');
      this.addFileToVFS('Inter-Bold.ttf', F['Inter-Bold']); this.addFont('Inter-Bold.ttf', 'Inter', 'bold');
      this.addFileToVFS('LibreFranklin-Bold.ttf', F['LibreFranklin-Bold']); this.addFont('LibreFranklin-Bold.ttf', 'LibreFranklin', 'bold');
    } catch(e){}
  }]);
  J.API.events.push(['initialized', function(){
    const orig = this.setFont;
    this.setFont = function(n, st, w){
      const k = String(n || '').toLowerCase();
      if(k === 'times') { n = 'LibreFranklin'; st = 'bold'; }
      else if(k === 'helvetica' || k === 'arial') n = 'Inter';
      if(n === 'Inter') st = /bold/i.test(st || '') ? 'bold' : 'normal';
      return orig.call(this, n, st, w);
    };
    try { this.setFont('Inter', 'normal'); } catch(e){}
  }]);
})();
// ---- Mode sombre « Vert profond » (l'ambiance de l'app) ----
// À appeler une fois juste après la création du document : toutes les couleurs
// claires du code existant sont traduites automatiquement vers la palette sombre,
// le fond de page est peint sur chaque page, et le logo clair est utilisé.
const S = {
  fond:  [20, 28, 22],     // #141c16
  carte: [27, 38, 30],     // #1b261e
  ligne: [47, 63, 51],     // #2f3f33
  puce:  [33, 48, 38],     // #213026
  texte: [238, 241, 232],  // #eef1e8
  titre: [244, 247, 238],  // #f4f7ee
  doux:  [213, 220, 203],  // #d5dccb
  muted: [169, 180, 160],  // #a9b4a0
  lime:  [182, 216, 106],  // #b6d86a
  bord:  [138, 154, 91],   // #8a9a5b
  olive: [61, 88, 48]      // remplissage vert (texte blanc dessus)
};
function lum(c){ return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
function sat(c){ const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return (mx - mn) < 30 ? 0 : (mx - mn) / mx; }   // écart faible = gris (teinté)
function verdatre(c){ return c[1] >= c[0] && c[1] > c[2] && sat(c) > 0.2; }
function melange(a, b, t){ return [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)); }
function mapTexte(c){
  const L = lum(c);
  if(sat(c) > 0.25){ return verdatre(c) ? S.lime : melange(c, [255, 255, 255], 0.55); }
  if(L >= 0.85) return S.texte;      // blanc : texte sur fond sombre
  if(L < 0.12) return S.titre;       // encre
  if(L < 0.30) return S.texte;
  if(L < 0.45) return S.doux;
  return S.muted;
}
function mapFond(c){
  const L = lum(c);
  if(sat(c) > 0.25){
    if(L > 0.55) return melange(S.fond, c, 0.2);                 // pastille claire teintée
    return verdatre(c) ? S.olive : c;                            // aplat vert / couleur foncée
  }
  if(L >= 0.985) return S.fond;
  if(L >= 0.90) return S.carte;
  if(L >= 0.60) return S.ligne;
  if(L < 0.12) return S.puce;
  return S.ligne;
}
function mapTrait(c){
  const L = lum(c);
  if(sat(c) > 0.25) return verdatre(c) ? S.bord : melange(c, [255, 255, 255], 0.3);
  if(L >= 0.60) return S.ligne;
  return S.bord;
}
function lire(args){
  if(args.length === 1 && typeof args[0] === 'string'){
    const m = /^#?([0-9a-f]{6})$/i.exec(args[0]); if(!m) return null;
    const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  if(args.length === 1 && typeof args[0] === 'number') return [args[0], args[0], args[0]];
  if(args.length === 3 && args.every(a => typeof a === 'number')) return [args[0], args[1], args[2]];
  return null;
}
function sombre(doc){
  if(!doc || doc.__hzSombre) return doc;
  doc.__hzSombre = true;
  const oT = doc.setTextColor, oF = doc.setFillColor, oD = doc.setDrawColor;
  let dernierFond = S.fond;
  doc.setTextColor = function(){ const c = lire([].slice.call(arguments)); const m = c ? mapTexte(c) : null; return m ? oT.call(this, m[0], m[1], m[2]) : oT.apply(this, arguments); };
  doc.setFillColor = function(){ const c = lire([].slice.call(arguments)); const m = c ? mapFond(c) : null; if(m) dernierFond = m; return m ? oF.call(this, m[0], m[1], m[2]) : oF.apply(this, arguments); };
  doc.setDrawColor = function(){ const c = lire([].slice.call(arguments)); const m = c ? mapTrait(c) : null; return m ? oD.call(this, m[0], m[1], m[2]) : oD.apply(this, arguments); };
  const peindre = function(){
    try {
      const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
      oF.call(doc, S.fond[0], S.fond[1], S.fond[2]); doc.rect(0, 0, w, h, 'F');
      try {
        const gs = new doc.GState({ opacity: 0.011 });
        doc.saveGraphicsState(); doc.setGState(gs);
        oF.call(doc, S.bord[0], S.bord[1], S.bord[2]);
        for(let r = 100; r >= 20; r -= 8) doc.circle(w - 10, 0, r, 'F');
        doc.restoreGraphicsState();
      } catch(e){}
      oF.call(doc, dernierFond[0], dernierFond[1], dernierFond[2]);
      oT.call(doc, S.texte[0], S.texte[1], S.texte[2]);
      oD.call(doc, S.ligne[0], S.ligne[1], S.ligne[2]);
    } catch(e){}
  };
  const oAdd = doc.addPage;
  doc.addPage = function(){ const r = oAdd.apply(this, arguments); peindre(); return r; };
  peindre();
  return doc;
}
window.hzPdf = { C, logo, logoClair, texte, remplir, trait, sombre, SOMBRE: S, prete: () => !!LOGO.data };
charger();
})();
