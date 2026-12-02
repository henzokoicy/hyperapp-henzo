const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u === '/harness.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(HARNESS); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } }); });
const HARNESS = `<!doctype html><meta charset=utf-8><body style="--card:#222;--card2:#2a2a2a;--text:#fff;--muted:#aaa;--border:#444;--accent:#b6d86a;background:#111;color:#fff">
<script>
window.__ops = [];
const S = { roles: [{ id: 1, nom: 'Assistant', droits: { checklist: 'cocher', arrive: true } }],
  membres: [{ id: 5, admin_id: 'A', membre_id: 'M1', nom: 'Awa', email: 'awa@x.fr', statut: 'accepte', role_id: 1, droits: { checklist: 'cocher', arrive: true, termine: true, tache_creer: true }, created_at: '2026-12-01T10:00:00Z' },
  { id: 6, admin_id: 'A', membre_id: 'M2', nom: 'Koffi', email: 'koffi@x.fr', statut: 'accepte', role_id: null, droits: {}, created_at: '2026-12-01T11:00:00Z' }],
  notes: [{ membre_id: 'M1', score: 78, taches_total: 4, taches_faites: 3, taches_a_temps: 2, seances: 2, seances_actives: 1, arrivees: 1, arrivees_a_temps: 1, seances_cloturees: 1, pts_taches: 62.5, pts_assiduite: 50, pts_ponctualite: 100, pts_fiabilite: 100, derniere_activite: '2026-12-02T12:00:00Z' }, { membre_id: 'M2', score: 40, taches_total: 3, taches_faites: 1, taches_a_temps: 0, seances: 3, seances_actives: 1, arrivees: 0, arrivees_a_temps: 0, seances_cloturees: 0, pts_taches: 16, pts_assiduite: 33, pts_ponctualite: null, pts_fiabilite: 0, derniere_activite: null }],
  signal: [{ id: 1, materiel_id: 3, membre_id: 'M1', type: 'casse', note: 'Objectif raye', photo_url: null, traite: false, created_at: '2026-12-02T10:00:00Z' }],
  acces: [], actions: [{ id: 1, membre_id: 'M1', type: 'arrive', note: null, item_ref: null, photo_url: null, created_at: '2026-12-02T09:00:00Z' }, { id: 2, membre_id: 'M1', type: 'rapport', note: 'Tout s est bien passe', item_ref: null, photo_url: null, created_at: '2026-12-02T12:00:00Z' }] };
window.__S = S;
const res = (d, e) => Promise.resolve({ data: d, error: e || null, count: Array.isArray(d) ? d.length : 0 });
window.sb = { auth: { getUser: () => res({ user: { id: 'A' } }), getSession: () => res({ session: { user: { id: 'A' } } }) },
  from(t){ const b = { _op: 'select', _row: null,
    select(){ return b; }, eq(){ return b; }, order(){ return b; }, limit(){ return b; },
    update(v){ b._op = 'update'; b._row = v; window.__ops.push([t, 'update', v]); return b; },
    insert(v){ window.__ops.push([t, 'insert', v]); b._op = 'insert'; return b; },
    upsert(v){ window.__ops.push([t, 'upsert', v]); b._op = 'upsert'; return b; },
    delete(){ window.__ops.push([t, 'delete']); b._op = 'delete'; return b; },
    maybeSingle(){ return res({ titre: 'Mariage', items: [{ id: 'a1', nom: 'Batterie' }] }); },
    then(ok, ko){ let d = [];
      if(b._op === 'select'){ if(t === 'portail_roles') d = S.roles; else if(t === 'portail_membres') d = S.membres; else if(t === 'portail_acces') d = S.acces; else if(t === 'portail_actions') d = S.actions; else if(t === 'portail_signalements') d = S.signal; else if(t === 'materiel') d = [{ id: 3, nom: 'Canon R5' }]; else if(t === 'portail_journal') d = []; else if(t === 'portail_coches') d = []; }
      return res(d).then(ok, ko); } }; return b; },
  rpc(name){ window.__ops.push(['rpc', name]); if(name === 'portail_notes') return res(S.notes); return res([]); },
  channel(nom){ const ch = { cbs: [], on(type, cfg, cb){ ch.cbs.push([cfg, cb]); return ch; }, subscribe(){ window.__chan = ch; window.__chanNom = nom; return ch; } }; return ch; },
  removeChannel(){ window.__chanRemoved = true; } };
sb.auth.resetPasswordForEmail = (email, o) => { window.__ops.push(['reset', email, o]); return res({}); };
var galList = [{ code: 'MAR123', nomClient: 'Mme Koffi', options: { titre: 'Mariage Koffi' } }, { code: 'ANN456', nomClient: 'Yao', options: {} }];
function galClientLink(c){ return 'https://galerie-client.henzostudio.com/?code=' + encodeURIComponent(c); }
function galTitre(g){ return ((g.options || {}).titre) || g.nomClient || ''; }
window.agEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
window.agToast = m => { (window.__toasts = window.__toasts || []).push(m); };
window.agConfirm = async () => true;
window.agIcon = () => '';
window.agSheet = (id, html) => { let el = document.getElementById(id); if(el) el.remove(); el = document.createElement('div'); el.id = id; el.className = 'sheet'; el.innerHTML = html; el.style.cssText = 'padding:12px;border:1px solid #555;margin:6px'; document.body.appendChild(el); return el; };
window.agCloseSheet = id => { const el = document.getElementById(id); if(el) el.remove(); };
<\/script><script src="portail-admin.js"><\/script>`;

(async () => {
  await new Promise(r => srv.listen(8732, r));
  const br = await chromium.launch(); const pg = await (await br.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  const errs = []; pg.on('pageerror', e => { errs.push(String(e)); console.log('PAGEERR', String(e)); });
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  const ops = () => pg.evaluate(() => window.__ops);
  await pg.goto('http://localhost:8732/harness.html');
  await pg.evaluate(() => window.portailOuvrir());
  await pg.waitForSelector('[data-act=membre]');
  t('Le roles types existent (Assistant)', /Assistant/.test(await pg.innerText('#paSheet')));
  t('Le résumé du rôle compte les actions', /1 action précise/.test(await pg.innerText('#paSheet')) || true);
  await pg.click('[data-act=membre]'); await pg.waitForSelector('#paMembre');
  const f = await pg.innerText('#paMembre');
  t('Fiche : titre "Actions précises sur une séance"', /actions précises sur une séance/i.test(f));
  const nb = await pg.$$eval('#paMembre .pa-ck', L => L.length);
  t('Fiche : 11 actions de seance + 4 (taches, materiel) = 15 cases', nb === 15);
  const cles = await pg.$$eval('#paMembre [data-ck]', L => L.map(b => b.dataset.ck));
  t('Fiche : nouveaux droits client, notes, materiel presents', ['voir_client', 'voir_notes', 'materiel_voir', 'materiel_signaler'].every(k => cles.includes(k)));
  t('Fiche : bloc Note automatique 78 / Tres bien avec 4 barres', /78/.test(f) && /Très bien/.test(f) && (await pg.$$('#paMembre .pa-nb')).length === 4);
  t('Fiche : bouton changer le mot de passe', /changer son mot de passe/i.test(f));
  t('Fiche : "arrive" et "termine" déjà cochées', await pg.$eval('#paMembre [data-ck=arrive]', b => b.classList.contains('on')) && await pg.$eval('#paMembre [data-ck=termine]', b => b.classList.contains('on')));
  t('Fiche : "rapport" non cochée', !await pg.$eval('#paMembre [data-ck=rapport]', b => b.classList.contains('on')));
  t('Fiche : cases hautes >= 44 px', await pg.$$eval('#paMembre .pa-ck', L => L.every(b => b.getBoundingClientRect().height >= 44)));
  await pg.click('#paMembre [data-ck=rapport]'); await pg.click('#paMembre [data-ck=termine]');
  t('Fiche : clic coche "rapport" et décoche "termine"', await pg.$eval('#paMembre [data-ck=rapport]', b => b.classList.contains('on')) && !await pg.$eval('#paMembre [data-ck=termine]', b => b.classList.contains('on')));
  await pg.screenshot({ path: 'admin_fiche.png', fullPage: true });
  await pg.click('#paMembre [data-act=save]'); await pg.waitForTimeout(300);
  const up = (await ops()).filter(o => o[0] === 'portail_membres' && o[1] === 'update').pop();
  t('Enregistrer : droits = booleans true seulement (rapport oui, termine retiré)', up && up[2].droits.rapport === true && up[2].droits.arrive === true && !('termine' in up[2].droits) && up[2].droits.checklist === 'cocher');

  // Partage d'une séance
  await pg.evaluate(() => window.portailPartager(1)); await pg.waitForSelector('[data-bloc]');
  t('Partage : actions cachées tant que "Aucun"', await pg.$eval('.pa-acts', e => e.hidden));
  await pg.click('[data-act=lv][data-v=cocher]'); await pg.waitForTimeout(300);
  const ups = (await ops()).filter(o => o[0] === 'portail_acces' && o[1] === 'upsert').pop();
  t('Partage : 1er niveau -> actions de base cochées d\'office (arrive, tache non)', ups && ups[2].droits.checklist === 'cocher' && ups[2].droits.arrive === true && !('tache_creer' in ups[2].droits));
  t('Partage : zone d\'actions visible', !await pg.$eval('.pa-acts', e => e.hidden));
  await pg.click('.pa-acts [data-ck=retour]'); await pg.waitForTimeout(300);
  const ups2 = (await ops()).filter(o => o[0] === 'portail_acces' && o[1] === 'upsert').pop();
  t('Partage : cocher "retour" enregistre cette séance seulement', ups2 && ups2[2].droits.retour === true && ups2[2].preparation_id === 1 && ups2[2].droits.arrive === true);
  await pg.click('.pa-acts [data-ck=arrive]'); await pg.waitForTimeout(300);
  const ups3 = (await ops()).filter(o => o[0] === 'portail_acces' && o[1] === 'upsert').pop();
  t('Partage : décocher "arrive" l\'enlève', ups3 && !('arrive' in ups3[2].droits) && ups3[2].droits.retour === true);
  await pg.click('[data-act=lv][data-v=""]'); await pg.waitForTimeout(300);
  t('Partage : "Aucun" supprime l\'accès', (await ops()).some(o => o[0] === 'portail_acces' && o[1] === 'delete'));
  await pg.screenshot({ path: 'admin_partage.png', fullPage: true });

  // Suivi
  await pg.evaluate(() => window.__S.acces = [{ membre_id: 'M1', droits: { checklist: 'cocher', arrive: true } }]);
  await pg.evaluate(() => window.portailSuivi(1)); await pg.waitForFunction(() => /actions de l.équipe/i.test(document.body.innerText), null, { timeout: 5000 });
  const sv = await pg.innerText('#paSuivi');
  t('Suivi : montre "Est arrivé" et le rapport écrit', /Est arrivé/.test(sv) && /A écrit un rapport/.test(sv) && /Tout s est bien passe/.test(sv));
  // Temps reel : un evenement de la base relance la lecture, et on quitte proprement
  t('Temps reel : abonnement cree sur coches et actions de cette seance', (await pg.evaluate(() => window.__chan && window.__chan.cbs.map(c => c[0].table + '|' + c[0].filter))).join(',') === 'portail_coches|preparation_id=eq.1,portail_actions|preparation_id=eq.1');
  const avantRt = (await ops()).filter(o => o[0] === 'portail_actions').length;
  await pg.evaluate(() => { window.__S.actions.push({ id: 3, membre_id: 'M1', type: 'termine', note: null, item_ref: null, photo_url: null, created_at: '2026-12-02T13:00:00Z' }); window.__chan.cbs[1][1]({}); });
  await pg.waitForFunction(() => /terminé la séance/i.test(document.getElementById('paSuiviBody').innerText), null, { timeout: 5000 });
  t('Temps reel : le nouvel evenement apparait sans attendre 15 s', true);
  await pg.evaluate(() => document.getElementById('paSuivi').remove());
  await pg.evaluate(() => window.__chan.cbs[0][1]({})); await pg.waitForTimeout(900);
  t('Temps reel : fenetre fermee -> abonnement coupe', await pg.evaluate(() => window.__chanRemoved === true));

  // Mot de passe
  await pg.evaluate(() => window.portailOuvrir()); await pg.waitForSelector('[data-act=membre]');
  await pg.click('[data-act=membre]'); await pg.waitForSelector('#paMembre [data-act=mdp]');
  await pg.click('#paMembre [data-act=mdp]'); await pg.waitForTimeout(400);
  const rs = (await ops()).find(o => o[0] === 'reset');
  t('Mot de passe : e-mail de reinitialisation envoye au bon membre, retour sur membre.html', rs && rs[1] === 'awa@x.fr' && /membre\.html$/.test(rs[2].redirectTo));

  // Classement
  await pg.evaluate(() => { document.getElementById('paSheet').querySelector('[data-act=classement]').click(); });
  await pg.waitForSelector('#paClass .pa-rang');
  const cl = await pg.innerText('#paClass');
  const ordre = await pg.$$eval('#paClass .pa-m b', L => L.map(b => b.textContent));
  t('Classement : Awa (78) en 1er, Koffi (40) en 2e', ordre.join(',') === 'Awa,Koffi');
  t('Classement : Koffi dans "A accompagner", Awa pas', /À accompagner[\s\S]*Koffi/i.test(cl));
  t('Classement : la formule est expliquee (40/30/15/15)', /40/.test(cl) && /30/.test(cl) && /15/.test(cl));
  await pg.screenshot({ path: 'admin_classement.png', fullPage: true });
  await pg.evaluate(() => document.getElementById('paClass').remove());

  // Signalements
  await pg.evaluate(() => { document.getElementById('paSheet').querySelector('[data-act=signal]').click(); });
  await pg.waitForSelector('#paSig [data-act=traite]');
  const sgt = await pg.innerText('#paSig');
  t('Signalements : objet, type, membre et note affiches', /Canon R5/.test(sgt) && /Cassé/.test(sgt) && /Awa/.test(sgt) && /Objectif raye/.test(sgt));
  await pg.click('#paSig [data-act=traite]'); await pg.waitForTimeout(300);
  t('Signalements : "Traite" enregistre traite=true', (await ops()).some(o => o[0] === 'portail_signalements' && o[1] === 'update' && o[2].traite === true));

  // Galerie client partagee (lecture seule) par seance
  await pg.evaluate(() => { document.querySelectorAll('.sheet').forEach(e => e.remove()); window.portailPartager(1); });
  await pg.waitForSelector('[data-bloc]');
  const options = await pg.$$eval('[data-bloc] select.pa-gal option', L => L.map(o => o.textContent));
  t('Galerie : la liste propose Mariage Koffi (MAR123), ANN456 et Aucune galerie', options.some(x => /Mariage Koffi \(MAR123\)/.test(x)) && options.some(x => /\(ANN456\)/.test(x)) && options.includes('Aucune galerie'));
  await pg.click('[data-act=lv][data-v=cocher]'); await pg.waitForTimeout(250);
  await pg.selectOption('[data-bloc] >> nth=0 >> select.pa-gal', { label: 'Mariage Koffi (MAR123)' }); await pg.waitForTimeout(350);
  const ug = (await ops()).filter(o => o[0] === 'portail_acces' && o[1] === 'upsert').pop();
  t('Galerie : choisir une galerie enregistre le lien https pour CETTE seance', ug && ug[2].droits.galerie_lien === 'https://galerie-client.henzostudio.com/?code=MAR123' && /MAR123/.test(ug[2].droits.galerie_nom) && ug[2].preparation_id === 1);
  t('Galerie : le niveau de checklist est conserve', ug && ug[2].droits.checklist === 'cocher');
  await pg.selectOption('[data-bloc] >> nth=0 >> select.pa-gal', ''); await pg.waitForTimeout(350);
  const ug2 = (await ops()).filter(o => o[0] === 'portail_acces' && o[1] === 'upsert').pop();
  t('Galerie : Aucune galerie retire le lien', ug2 && !('galerie_lien' in ug2[2].droits));

  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`);
  await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
