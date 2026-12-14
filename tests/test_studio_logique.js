// Studio : logique de publication (4 logiques, plan adapté, objectif dans les textes, apprentissage sans saisie)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><meta charset="utf-8"><body></body>'); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } });
});
(async () => {
  await new Promise(r => srv.listen(8748, r));
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if (c) ok++; else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8748/');
  await pg.evaluate(() => {
    window.agIcon = () => ''; window.stE = s => String(s == null ? '' : s);
    const j = d => new Date(Date.now() - d * 864e5).toISOString();
    window.clients = [
      { id: 1, created_at: j(5), source: 'TikTok' }, { id: 2, created_at: j(9), source: 'TikTok' }, { id: 3, created_at: j(12), source: 'Facebook' },
      { id: 4, created_at: j(20), source: '' }, { id: 5, created_at: j(200), source: 'Facebook' }, { id: 6, created_at: j(3), source: 'Statut WhatsApp', role: 'modele' }
    ];
    window.estClient = c => !c.role; window.crmSrcKey = s => String(s || '').trim();
    window.MK = { posts: [] };
    window.ST = { shoot: 7, step: 4, J: null, scen: null, plan: { done: {} } };
    window.stRefresh = () => { window.__ref = (window.__ref || 0) + 1; };
    window.stHeure = () => ({ h: '19:00', why: 'le soir' });
    window.stAddMin = (h, n) => { const [H, M] = h.split(':').map(Number); const x = H * 60 + M + n; return String(Math.floor(x / 60) % 24).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
    window.stPlanEtapes = () => [
      { k: 'page', h: '19:00', t: 'page' }, { k: 'statut', h: '19:10', t: 'statut' }, { k: 'perso', h: '19:20', t: 'perso' },
      { k: 'groupes', h: '19:35', t: 'groupes' }, { k: 'comm', h: '20:00', t: 'comm' }, { k: 'insta', h: '', t: 'insta' }, { k: 'demain', h: 'Demain', t: 'demain' }
    ];
    window.stStepDiffusion = () => '<div id="diff">plan</div>';
    window.stStepTextes = () => '<div id="txt">textes</div>';
    window.stTextesPrompt = () => 'PROMPT DE BASE';
  });
  await pg.addScriptTag({ url: '/studio-logique.js' });
  // 1) apprentissage sans saisie
  const S = await pg.evaluate(() => stSourcesClients(60));
  t('sources : 4 nouveaux clients sur 60 jours (modèle et ancien exclus)', S.total === 4);
  t('sources : TikTok 2, Facebook 1, sans source 1', S.par.TikTok === 2 && S.par.Facebook === 1 && S.sansSource === 1);
  // 2) conseil
  const r1 = await pg.evaluate(() => stScenarioReco());
  t('conseil : TikTok amène des clients -> Facebook + TikTok', r1.k === 'duo' && /TikTok/.test(r1.why));
  const r2 = await pg.evaluate(() => { window.clients = []; MK.posts = [{ status: 'publie', network: 'Facebook', published_at: new Date(Date.now() - 30 * 36e5).toISOString() }, { status: 'publie', network: 'TikTok', published_at: new Date(Date.now() - 40 * 36e5).toISOString() }]; return stScenarioReco(); });
  t('conseil : base Facebook quand TikTok déjà fait et rien de neuf', r2.k === 'resultat');
  const r3 = await pg.evaluate(() => { MK.posts = [{ status: 'publie', network: 'Facebook', published_at: new Date(Date.now() - 2 * 36e5).toISOString() }]; return stScenarioReco(); });
  t('conseil : déjà publié aujourd\'hui -> teaser', r3.k === 'teaser');
  const r4 = await pg.evaluate(() => { MK.posts = []; return stScenarioReco(); });
  t('conseil : pas de TikTok cette semaine -> Facebook + TikTok', r4.k === 'duo');
  // 3) plan adapté
  const plan = async k => pg.evaluate(k2 => { stChoisirLogique(k2); return stPlanEtapes().map(e => e.k); }, k);
  const p1 = await plan('resultat'), p2 = await plan('duo'), p3 = await plan('coulisses'), p4 = await plan('teaser');
  t('plan résultat : le plan habituel', p1.join() === 'page,statut,perso,groupes,comm,insta,demain');
  t('plan duo : TikTok ajouté, sans insta', p2.includes('tiktok') && p2.includes('page') && !p2.includes('insta'));
  t('plan coulisses : vidéo des coulisses ajoutée', p3.includes('coulisses') && p3.includes('page'));
  t('plan teaser : aperçu d\'abord, page ensuite', p4[0] === 'teaser' && p4.indexOf('page') === 1);
  t('tous les plans gardent l\'étape page', [p1, p2, p3, p4].every(p => p.includes('page')));
  t('plans : aucune étape en double', [p1, p2, p3, p4].every(p => new Set(p).size === p.length));
  // 4) carte de choix
  const carte = await pg.evaluate(() => { stChoisirLogique('coulisses'); return stStepDiffusion(); });
  t('carte : les 4 logiques proposées', ['Le résultat', 'Facebook + TikTok avec son', 'Résultat + coulisses', 'Teaser puis résultat'].every(n => carte.includes(n)));
  t('carte : la logique choisie est marquée', /class="on"[^>]*onclick="stChoisirLogique\('coulisses'\)"/.test(carte));
  t('carte : une logique est conseillée avec sa raison', /Conseillée :/.test(carte));
  t('carte : le plan habituel suit', carte.includes('id="diff"'));
  t('carte : dit d\'où viennent les clients, sans rien saisir', await pg.evaluate(() => { window.clients = [{ created_at: new Date().toISOString(), source: 'TikTok' }]; return /TikTok 1/.test(stStepDiffusion()); }));
  t('carte : invite à remplir la source si absente', await pg.evaluate(() => { window.clients = [{ created_at: new Date().toISOString(), source: '' }]; return /Comment il t'a connu/.test(stStepDiffusion()); }));
  const tx1 = await pg.evaluate(() => { ST.J = null; return stStepTextes(); });
  const tx2 = await pg.evaluate(() => { ST.J = { titre: 'x' }; return stStepTextes(); });
  t('textes : la carte est montrée avant d\'écrire les textes', tx1.includes('Logique de publication') && tx1.includes('id="txt"'));
  t('textes : plus de carte une fois les textes écrits', !tx2.includes('Logique de publication') && tx2.includes('id="txt"'));
  // 5) choix mémorisé par séance, reco quand on change de séance
  const m = await pg.evaluate(() => { stChoisirLogique('teaser'); const a = ST.scen; ST.shoot = 8; const reco = stScenarioReco().k; stPlanEtapes(); return { a, b: ST.scen, reco }; });
  t('séance suivante : on repart du conseil', m.a === 'teaser' && m.b === m.reco);
  // 6) l'objectif est dans la demande à l'IA
  const pr = await pg.evaluate(() => { stChoisirLogique('duo'); return stTextesPrompt(); });
  t('prompt : garde la base', pr.startsWith('PROMPT DE BASE'));
  t('prompt : logique choisie, objectif réservation + visibilité', /Facebook \+ TikTok avec son/.test(pr) && /faire écrire pour réserver/.test(pr) && /être vu/.test(pr));
  t('prompt : hashtags marque / local / type, pas de géants', /2 de marque, 3 locaux/.test(pr) && /#love/.test(pr));
  t('prompt : conseils de diffusion selon la logique', /conseils/.test(pr));
  t('aucune erreur JS', errs.length === 0);
  console.log(ok + ' OK, ' + ko + ' ECHEC'); if (errs.length) console.log(errs.join('\n'));
  await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
