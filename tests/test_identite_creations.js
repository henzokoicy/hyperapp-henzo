// Mesure : temps avant que l'ecran de chargement disparaisse, avec un reseau simule LENT (mobile)
// usage : node mesure_demarrage.js <dossier du site> <nom>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = require('path').resolve(__dirname, '..'), NOM = 'app';
const DELAI_FICHIER = Number(process.env.DELAI_FICHIER || 5);   // ms par fichier de l'app
const DELAI_BASE = Number(process.env.DELAI_BASE || 20);          // ms par demande a la base de donnees
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, d) => {
    if(e){ r.writeHead(404); r.end(); return; }
    let corps = d;
    if(u === '/OneSignalSDKWorker.js') corps = Buffer.from(String(d).replace(/importScripts\([^)]*OneSignalSDK\.sw\.js"\);/, ''));   // le reseau externe n'existe pas dans le test
    const ext = path.extname(f);
    const envoyer = () => { r.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' }); r.end(corps); };
    if(u === '/OneSignalSDKWorker.js') envoyer(); else setTimeout(envoyer, DELAI_FICHIER);
  });
});
// Fausse base de donnees (reponses pleines, avec un delai) : sert a TOUTES les demandes de l'app
const STUB = `window.supabase = { createClient(){
  const lat = v => new Promise(r => setTimeout(r, ${DELAI_BASE})).then(() => v);
  const user = { id: 'U1', email: 'henzo@test.fr', user_metadata: {} };
  const L = (n) => { const a = []; for(let i = 0; i < n; i++) a.push({ id: i + 1, created_at: '2026-12-0' + (1 + i % 9), date: '2026-12-0' + (1 + i % 9), name: 'Client ' + i, amount: 1000 * (i + 1), type: i % 2 ? 'revenu' : 'depense', category: 'Test', title: 'Titre ' + i }); return a; };
  const q = (t) => { const o = new Proxy(function(){}, { get(_, k){
      if(k === 'then') return (ok, ko) => lat({ data: L(['transactions', 'clients', 'shoots'].includes(t) ? 40 : 3), error: null }).then(ok, ko);
      if(k === 'maybeSingle' || k === 'single') return () => lat({ data: null, error: null });
      return () => o; }, apply(){ return o; } }); return o; };
  return { auth: { getSession: async () => ({ data: { session: { user } } }), getUser: async () => ({ data: { user } }), onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; }, signOut: async () => ({}) },
    from: q, rpc: () => lat({ data: [], error: null }), functions: { invoke: () => lat({ data: {}, error: null }) },
    channel(){ const c = { on(){ return c; }, subscribe(){ return c; } }; return c; }, removeChannel(){}, storage: { from: () => ({ list: () => lat({ data: [], error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } };
} };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if(url.startsWith('http://localhost:' + port)) return route.continue();
    if(/@supabase\/supabase-js/.test(url)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if(/\.js(\?|$)/.test(url) || /cdn|onesignal|googleapis|gstatic/.test(url)) return route.fulfill({ contentType: url.includes('.css') ? 'text/css' : 'text/javascript', body: '' });
    return route.abort();
  });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:' + port + '/index.html');
  await pg.waitForFunction(() => { const l = document.getElementById('loadingScreen'); return l && l.classList.contains('hidden'); }, null, { timeout: 30000 }).catch(() => {});
  await pg.waitForFunction(() => window.stCouleurs && window.stCouleurs.__idv && window.stLogoImg && window.stLogoImg.__idv && window.crSignature && window.crSignature.__idv && typeof window.crVueEdit === 'function' && typeof window.stMarqueHtml === 'function', null, { timeout: 30000 }).catch(() => {});
  t('Le branchement est en place (couleurs, logo, signature des créations)', await pg.evaluate(() => !!(window.stCouleurs.__idv && window.stLogoImg.__idv && window.crSignature.__idv)));

  // 1. Couleurs par défaut = ma marque, même avec le thème vert vif de l'app
  await pg.evaluate(() => document.documentElement.setAttribute('data-theme', 'graphite'));
  const c1 = await pg.evaluate(() => stCouleurs(stMarqueFusion(null)));
  t('Couleurs par défaut = ma marque, même en thème vert vif (noir profond, blanc cassé, vert olive)', c1.fond === '#0d0f0c' && c1.texte === '#f4f2ec' && c1.accent === '#8a9a5b');
  const c2 = await pg.evaluate(() => stCouleurs({ couleurs: { fond: '#123456', texte: '', accent: '' } }));
  t('Un choix fait à la main est gardé (fond #123456), le reste reste ma marque', c2.fond === '#123456' && c2.accent === '#8a9a5b');
  t('Créations : la configuration par défaut prend les couleurs de ma marque', await pg.evaluate(() => { const d = crCfgDefaut(); return d.fond === '#0d0f0c' && d.accent === '#8a9a5b' && d.texte === '#f4f2ec'; }));

  // 2. Logo de la marque par défaut, version selon le fond
  const l1 = await pg.evaluate(async () => { window.ST_MARQUE = stMarqueFusion(null); ST.m = window.ST_MARQUE; const i = await stLogoImg(); return i ? { v: i._idv, w: i.naturalWidth, alt: !!i._alt, st: ST.logoImg === i } : null; });
  t('Sans logo ajouté à la main : le logo de ma marque est utilisé, version claire sur fond sombre', !!l1 && l1.v === 'clair' && l1.w > 0 && l1.alt && l1.st);
  const l2 = await pg.evaluate(async () => { ST.m.couleurs.fond = '#f4f2ec'; const i = await stLogoImg(); return i ? i._idv : null; });
  t('Fond clair : le logo sombre est choisi (le logo clair disparaîtrait)', l2 === 'sombre');
  await pg.evaluate(() => { ST.m.couleurs.fond = ''; });

  // 3. Signature des créations sur fond clair : logo sombre
  const sig = await pg.evaluate(async () => {
    const lc = await idvLogoImg('#0d0f0c'); const rec = [];
    const g = new Proxy({}, { get: (o, k) => k === 'drawImage' ? (im) => rec.push(im._idv) : (typeof o[k] === 'undefined' ? () => {} : o[k]), set: (o, k, v) => { o[k] = v; return true; } });
    const c = { logo: true, copyright: false, encre: '#1b1b1b' }, P = { t: 'Libre Franklin', x: 'Inter' };
    crSignature(g, 1080, 1350, c, P, 1, true, lc, 'haut'); crSignature(g, 1080, 1350, c, P, 1, false, lc, 'haut');
    return rec;
  });
  t('Création sur fond clair : logo sombre ; sur fond sombre : logo clair', sig.join(',') === 'sombre,clair');

  // 4. Créations : l'éditeur propose la palette et la vérification
  const cr = await pg.evaluate(() => {
    CR.modele = 'affiche'; CR.fmt = 'post'; CR.photos = [{}]; CR.cfg = crCfgDefaut();
    const h = crVueEdit(); const z = document.createElement('div'); z.id = 'tmpcr'; z.innerHTML = h; document.body.appendChild(z);
    return { palette: /Mes couleurs de marque/.test(h), tout: /Appliquer mon identité/.test(h), sw: z.querySelectorAll('.idv-pal-sw button').length, champs: Array.from(z.querySelectorAll('.idv-pal-champs button')).map(b => b.textContent) };
  });
  t('Créations : l\'éditeur montre « Mes couleurs de marque » et « Appliquer mon identité »', cr.palette && cr.tout);
  t('Créations : 8 couleurs de marque à toucher, 5 champs (Fond, Texte, Accent, Fond clair, Bordure)', cr.sw === 8 && cr.champs.join(',') === 'Fond,Texte,Accent,Fond clair,Bordure');
  const v0 = await pg.evaluate(() => idvPalVerif('crea'));
  t('Créations : avec les couleurs par défaut, tout respecte mon identité', v0.bon === true);
  await pg.evaluate(() => { document.querySelector('#idvPal_crea .idv-pal-champs button:nth-child(3)').click(); });
  await pg.evaluate(() => { CR.cfg.accent = '#00524d'; });
  const v1 = await pg.evaluate(() => { const v = idvPalVerif('crea'); return { bon: v.bon, l: v.lignes.filter(x => !x.ok).map(x => x.k + ':' + x.prendre) }; });
  t('Créations : un accent bleu-vert hors de ma patte est signalé avec la couleur de marque à prendre', v1.bon === false && v1.l.length === 1 && /^accent:#[0-9a-f]{6}$/.test(v1.l[0]));
  t('Créations : pour un accent, la couleur proposée est une nuance de mon vert olive (pas un gris)', await pg.evaluate(() => { const l = idvPalVerif('crea').lignes.filter(x => x.k === 'accent' && x.prendre)[0]; if(!l) return false; const m = identiteDonnees.MARQUE[0].n.map(n => n.hex); return m.includes(l.prendre); }));
  await pg.evaluate(() => { idvPalCible('crea', 'fond'); idvPalApplique('crea', '#0d0f0c'); });
  const ap = await pg.evaluate(() => ({ fond: CR.cfg.fond, input: document.querySelector('#tmpcr .cr-cols input[oninput*="crSetCol(\'fond\'"]').value }));
  t('Créations : toucher une couleur de marque la met dans le champ choisi (Fond) et dans le sélecteur', ap.fond === '#0d0f0c' && ap.input === '#0d0f0c');
  await pg.evaluate(() => { CR.cfg.logo = false; CR.cfg.fond = '#00524d'; CR.cfg.texte = '#ff0000'; document.querySelector('#tmpcr input[type=checkbox][onchange*="crSet(\'logo\'"]').checked = false; idvPalRafraichir('crea'); });
  const v2 = await pg.evaluate(() => idvPalVerif('crea'));
  t('Créations : plusieurs écarts (fond, texte, logo masqué) : tous signalés', v2.bon === false && v2.lignes.filter(x => !x.ok).length >= 3);
  await pg.evaluate(() => idvPalTout('crea'));
  const tout = await pg.evaluate(() => ({ c: CR.cfg, bon: idvPalVerif('crea').bon, coche: document.querySelector('#tmpcr input[type=checkbox][onchange*="crSet(\'logo\'"]').checked }));
  t('Créations : « Appliquer mon identité » remet fond, texte, accent, fond clair, bordure et logo', tout.c.fond === '#0d0f0c' && tout.c.texte === '#f4f2ec' && tout.c.accent === '#8a9a5b' && tout.c.clair === '#f4f2ec' && tout.c.logo === true && tout.coche === true && tout.bon === true);
  // Lisibilité de la palette et de la vérification dans l'éditeur, dans les 3 thèmes
  const { auditer } = require('./contraste.js');
  await pg.evaluate(() => { document.querySelectorAll('#tmpcr details').forEach(d => { d.open = true; }); CR.cfg.accent = '#00524d'; idvPalRafraichir('crea'); });
  await pg.evaluate(() => document.documentElement.removeAttribute('data-theme'));   // thème d'origine de l'app
  { const rep = await auditer(pg, 'idvcrea', { dans: '#idvPal_crea', max: 80 }); const m = /illisibles \(contraste insuffisant\) : (\d+)/.exec(rep);
    t('Lisibilité de la palette de marque dans Créations (thème d\'origine de l\'app)', !!m && Number(m[1]) === 0); if(m && Number(m[1]) > 0) console.log(rep.split('\n').slice(0, 6).join('\n')); }
  const petits = await pg.$$eval('#idvPal_crea button', L => L.filter(b => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 43.5).length);
  t('Palette de marque : tous les boutons font au moins 44 px', petits === 0);
  const el = await pg.$('#idvPal_crea'); if(el){ await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: __dirname + '/identite_creations.png' }); }
  await pg.evaluate(() => document.getElementById('tmpcr').remove());

  // 5. Studio de publication : fiche « Ma marque »
  const st = await pg.evaluate(() => {
    window.ST_MARQUE = stMarqueFusion(null); ST.m = window.ST_MARQUE;
    const h = stMarqueHtml(); const z = document.createElement('div'); z.id = 'tmpst'; z.innerHTML = h; document.body.appendChild(z);
    return { palette: /Mes couleurs de marque/.test(h), logo: /logos\/logo-horizontal-clair-fondsombre\.png/.test(h), remettre: /Remettre les couleurs de ma marque/.test(h), ancien: /Couleurs de l'app/.test(h), indic: /Cette création respecte mon identité/.test(h), cases: z.querySelectorAll('.idv-pal-champs button').length };
  });
  t('Studio : la fiche « Ma marque » propose la palette de marque et la vérification', st.palette && st.indic && st.cases === 3);
  t('Studio : le logo de ma marque est montré (au lieu de « Pas de logo ») et le bouton « Couleurs de l\'app » est devenu « Remettre les couleurs de ma marque »', st.logo && st.remettre && !st.ancien);
  await pg.evaluate(() => { idvPalCible('studio', 'accent'); idvPalApplique('studio', '#abb689'); });
  const sa = await pg.evaluate(() => ({ a: ST.m.couleurs.accent, i: document.querySelector('#tmpst .st-col input[oninput*="couleurs[\'accent\']"]').value, s: document.querySelector('#tmpst .st-col input[oninput*="couleurs[\'accent\']"]').nextElementSibling.textContent }));
  t('Studio : toucher une couleur la met dans l\'accent (valeur, sélecteur et code affiché)', sa.a === '#abb689' && sa.i === '#abb689' && sa.s === '#abb689');
  await pg.evaluate(() => { ST.m.couleurs = { fond: '#00524d', texte: '#ffffff', accent: '#48a89a' }; idvPalRafraichir('studio'); });
  t('Studio : d\'anciennes couleurs bleu-vert sont signalées', await pg.evaluate(() => idvPalVerif('studio').bon === false));
  await pg.evaluate(() => idvPalTout('studio'));
  t('Studio : « Appliquer mon identité » remet les 3 couleurs de ma marque', await pg.evaluate(() => { const c = ST.m.couleurs; return c.fond === '#0d0f0c' && c.texte === '#f4f2ec' && c.accent === '#8a9a5b' && idvPalVerif('studio').bon; }));
  await pg.evaluate(() => document.getElementById('tmpst').remove());

  // 5 bis. Apprentissage : une création exportée et « Ma marque » enregistrée apprennent mes choix
  await pg.waitForFunction(() => window.crImages && window.crImages.__idv && window.stMarqueSave && window.stMarqueSave.__idv, null, { timeout: 15000 }).catch(() => {});
  t('Le branchement de l\'apprentissage est en place (export des créations, enregistrement de Ma marque)', await pg.evaluate(() => !!(window.crImages.__idv && window.stMarqueSave.__idv)));
  const appr = await pg.evaluate(async () => {
    const d = identiteDonnees; d.reinitialiser();
    const p = document.createElement('canvas'); p.width = 600; p.height = 800; p.getContext('2d').fillRect(0, 0, 600, 800);
    const blob = await new Promise(r => p.toBlob(r, 'image/jpeg', .8));
    CR.photos = [{ k: 'app1', file: blob }]; CR.modele = 'affiche'; CR.fmt = 'post';
    CR.cfg = crCfgDefaut(); await crImages(); const parDefaut = d.appris().n;
    Object.assign(CR.cfg, { fond: '#223344', accent: '#9aa83c' }); await crImages(); const un = d.appris().n; const f1 = d.favoris().map(x => x.hex);
    await crImages(); const encore = d.appris().n;
    CR.cfg.accent = '#44aa88'; await crImages(); const deux = d.appris().n;
    return { parDefaut, un, encore, deux, f1 };
  });
  t('Export d\'une création avec les couleurs par défaut : rien appris (aucun choix à retenir)', appr.parDefaut === 0);
  t('Export avec fond et accent choisis à la main : 2 couleurs apprises (le texte resté par défaut ne compte pas)', appr.un === 2 && appr.f1.includes('#223344') && appr.f1.includes('#9aa83c'));
  t('Exporter la MÊME création une 2e fois n\'apprend pas deux fois', appr.encore === appr.un);
  t('Changer une couleur puis exporter : c\'est une nouvelle création, le fond gardé et le nouvel accent comptent chacun une fois (+2)', appr.deux === appr.un + 2);
  const mq = await pg.evaluate(async () => {
    const d = identiteDonnees; d.reinitialiser(); window.ST_MARQUE = stMarqueFusion(null); ST.m = window.ST_MARQUE; ST.m.couleurs = { fond: '#334455', texte: '', accent: '#7a9c40' };
    let erreur = ''; try { await stMarqueSave(); } catch(e){ erreur = String(e).slice(0, 80); }
    return { n: d.appris().n, f: d.favoris().map(x => x.hex), erreur };
  });
  t('Enregistrer « Ma marque » avec des couleurs choisies : elles sont apprises', mq.n === 2 && mq.f.includes('#334455') && mq.f.includes('#7a9c40'));
  await pg.evaluate(() => identiteDonnees.reinitialiser());

  // 6. Les textes de l'IA reçoivent aussi l'identité
  t('IA partout : le contexte envoyé à l\'IA contient l\'identité visuelle', await pg.evaluate(async () => { await new Promise(r => setTimeout(r, 800)); return typeof ctxPrompt === 'function' ? /IDENTITÉ VISUELLE DE HENZO STUDIO/.test(ctxPrompt()) : false; }));

  t('Aucune erreur JavaScript dans la vraie app', errs.length === 0); if(errs.length) console.log(errs.slice(0, 4));
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
