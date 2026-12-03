const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split('?')[0]); fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(d); } }); });

const STUB = `
window.__calls = [];
window.__scenario = window.__scenario || {};
window.supabase = { createClient: function(){
  const S = window.__scenario;
  const MAP = { presence:'presence', arrive:'arrive', termine:'termine', item_ajoute:'item_ajouter', item_retire:'item_retirer', valide_tout:'valider_tout', retour_materiel:'retour', rapport:'rapport', photo:'photo_joindre' };
  S.actions = S.actions || []; S.taches = S.taches || [{ id: 7, titre: 'Charger les batteries', statut: 'a_faire', photo_url: null }];
  const res = (data, error) => Promise.resolve({ data: data, error: error || null });
  function builder(table){
    const b = { _t: table, select(){ return b; }, eq(){ return b; }, order(){ return b; }, insert(){ return b; }, single(){ return b; },
      maybeSingle(){ return res(S.membre); },
      then(ok, ko){
        let d = [];
        if(table === 'portail_membres') d = [S.membre];
        else if(table === 'portail_coches') d = [];
        else if(table === 'portail_actions') d = S.actions;
        else if(table === 'portail_taches') d = S.taches;
        return res(d).then(ok, ko);
      } };
    return b;
  }
  return {
    auth: { resetPasswordForEmail(email, o){ window.__calls.push(['reset', email, o]); return res({}); }, getSession: () => res(S.sansSession ? { session: null } : { session: { user: { id: 'm1', email: 'm@test.fr', user_metadata: {} } } }), signOut: () => res({}), onAuthStateChange(cb){ window.__authcb = cb; return { data: { subscription: { unsubscribe(){} } } }; }, updateUser(v){ window.__calls.push(['updateUser', v]); return res({ user: {} }); }, getUser: () => res({ user: { id: 'm1' } }) },
    from: builder,
    rpc(name, args){
      window.__calls.push([name, args]);
      if(name === 'portail_mes_seances') return res([{ id: 1, titre: 'Mariage', date_evt: '2099-01-01', heure: '10:00', lieu: 'Abidjan', droit: 'cocher' }]);
      if(name === 'portail_ma_seance') return res([{ id: 1, titre: 'Mariage', date_evt: '2099-01-01', heure: '10:00', lieu: 'Abidjan', droit: 'cocher', items: [{ id: 'a1', nom: 'Batterie', qte: 1, cat: 'Essentiel' }, { id: 'a2', nom: 'Flash', qte: 1, cat: 'Essentiel' }] }]);
      if(name === 'portail_mes_droits') return res(S.droits);
      if(name === 'portail_agir'){
        const cle = MAP[args.p_type];
        if(!cle || S.droits[cle] !== true) return res(null, { code: '42501', message: 'action non autorisee' });
        S.actions.push({ id: S.actions.length + 1, type: args.p_type, item_ref: args.p_item, created_at: new Date().toISOString() });
        return res(S.actions.length);
      }
      if(name === 'portail_tache_creer'){
        if(S.membre.droits.tache_creer !== true) return res(null, { code: '42501' });
        S.taches.push({ id: 8, titre: args.p_titre, statut: 'a_faire' }); return res(8);
      }
      if(name === 'portail_tache_photo'){ if(S.membre.droits.tache_joindre !== true) return res(null, { code: '42501' }); return res(null); }
      if(name === 'portail_tache_maj') return res(null);
      if(name === 'portail_mes_kits') return res([]);
      if(name === 'portail_seance_infos'){ return res([{ client: S.droits.voir_client === true ? 'Jessica Effi' : null, notes: S.droits.voir_notes === true ? 'Arriver 1h avant' : null }]); }
      if(name === 'portail_mon_materiel') return res([{ id: 3, nom: 'Canon R5', categorie: 'Boitiers', etat: 'bon' }, { id: 4, nom: 'Flash', categorie: 'Eclairage', etat: null }]);
      if(name === 'portail_materiel_signaler'){ if(S.membre.droits.materiel_signaler !== true) return res(null, { code: '42501' }); return res(9); }
      if(name === 'portail_ma_note') return res(S.note === undefined ? [{ score: 72, pts_taches: 80, pts_assiduite: 70, pts_ponctualite: 40, pts_fiabilite: 90 }] : S.note);
      return res([]);
    }
  };
} };`;

(async () => {
  await new Promise(r => srv.listen(8731, r));
  const br = await chromium.launch();
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  const errs = [];

  async function ouvrir(sc){
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e)));
    await pg.route('**/@supabase/supabase-js@2', r => r.fulfill({ contentType: 'text/javascript', body: 'window.__scenario = ' + JSON.stringify(sc) + ';' + STUB }));
    await pg.route('https://**', r => r.abort());
    await pg.route('**/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.__scenario = ' + JSON.stringify(sc) + ';' + STUB }));
    await pg.goto('http://localhost:8731/membre.html?a=11111111-1111-1111-1111-111111111111');
    await pg.waitForSelector('.tabs', { timeout: 8000 });
    return pg;
  }
  const membre = d => ({ id: 5, admin_id: '11111111-1111-1111-1111-111111111111', membre_id: 'm1', statut: 'accepte', nom: 'Awa', droits: d });

  // Scénario A : arrivé + proposer + rapport. PAS terminé, PAS valider tout, PAS retirer.
  let droits = { checklist: 'cocher', arrive: true, item_ajouter: true, rapport: true };
  let pg = await ouvrir({ membre: membre({ tache_creer: true }), droits });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  let txt = await pg.innerText('#app');
  t('A: bouton "Je suis arrivé" visible', /Je suis arrivé/.test(txt));
  t('A: "Proposer un élément" visible', /Proposer un élément/.test(txt));
  t('A: "rapport" visible', /Écrire un rapport/.test(txt));
  t('A: "séance terminée" ABSENT (pas le droit)', !/La séance est terminée/.test(txt));
  t('A: "Tout est vérifié" ABSENT', !/Tout est vérifié/.test(txt));
  t('A: "Retirer ?" ABSENT', (await pg.$$('[data-x=retirer]')).length === 0);
  await pg.click('[data-x=simple][data-type=arrive]');
  await pg.waitForFunction(() => /Arrivée notée/.test(document.getElementById('app').innerText), null, { timeout: 5000 });
  t('A: après clic, "Arrivée notée" et bouton grisé', await pg.$eval('[data-x=simple][data-type=arrive]', b => b.disabled));
  t('A: la base a reçu portail_agir arrive', (await pg.evaluate(() => window.__calls)).some(c => c[0] === 'portail_agir' && c[1].p_type === 'arrive'));
  await pg.click('[data-x=ouvrir][data-type=item_ajoute]');
  await pg.fill('.np[data-px=item_ajoute] input[type=text]', 'Trépied');
  await pg.click('[data-x=envoyer][data-type=item_ajoute]');
  await pg.waitForFunction(() => window.__calls.some(c => c[0] === 'portail_agir' && c[1].p_type === 'item_ajoute'), null, { timeout: 5000 });
  t('A: proposition "Trépied" envoyée avec le bon nom', (await pg.evaluate(() => window.__calls)).some(c => c[1] && c[1].p_item === 'Trépied'));
  // envoyer vide = message, pas d'appel
  await pg.click('[data-x=ouvrir][data-type=rapport]');
  const avant = (await pg.evaluate(() => window.__calls)).length;
  await pg.click('[data-x=envoyer][data-type=rapport]');
  t('A: rapport vide refusé sur place (aucun appel)', (await pg.evaluate(() => window.__calls)).length === avant && /Écris ton rapport/.test(await pg.innerText('#app')));
  // Boutons grands (44 px)
  t('A: boutons d\'action >= 44 px', await pg.$$eval('.act', L => L.length > 0 && L.every(b => b.getBoundingClientRect().height >= 44)));
  await pg.screenshot({ path: 'membre_seance.png', fullPage: true });
  await pg.close();

  // Scénario B : tous les droits seance
  droits = { checklist: 'noter', presence: true, arrive: true, termine: true, valider_tout: true, retour: true, item_ajouter: true, item_retirer: true, rapport: true, photo_joindre: true };
  pg = await ouvrir({ membre: membre({}), droits });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  txt = await pg.innerText('#app');
  t('B: les 5 boutons simples présents', ['Je confirme ma présence', 'Je suis arrivé', 'La séance est terminée', 'Tout est vérifié', 'Le matériel est bien rentré'].every(x => txt.includes(x)));
  t('B: "Retirer ?" sur chaque élément (2)', (await pg.$$('[data-x=retirer]')).length === 2);
  pg.on('dialog', d => d.accept());
  await pg.click('[data-x=retirer] >> nth=0');
  await pg.waitForFunction(() => window.__calls.some(c => c[0] === 'portail_agir' && c[1].p_type === 'item_retire'), null, { timeout: 5000 });
  t('B: retrait proposé avec le nom de l\'élément', (await pg.evaluate(() => window.__calls)).some(c => c[1] && c[1].p_type === 'item_retire' && c[1].p_item === 'Batterie'));
  await pg.close();

  // Scénario C : aucun droit d'action -> aucun bloc d'actions
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir' } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  t('C: sans droit, aucun bouton d\'action', (await pg.$$('.act')).length === 0 && !/Ce que tu peux faire/.test(await pg.innerText('#app')));
  await pg.close();

  // Scénario D : refus de la base (droits retirés entre-temps)
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'cocher', arrive: true } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  await pg.evaluate(() => { window.__scenario.droits = { checklist: 'cocher' }; });
  await pg.click('[data-x=simple][data-type=arrive]');
  await pg.waitForFunction(() => /accès a peut-être changé/.test(document.getElementById('app').innerText), null, { timeout: 5000 });
  t('D: si la base refuse (42501), message clair', true);
  await pg.close();

  // Scénario E : tâches
  pg = await ouvrir({ membre: membre({ tache_creer: true, tache_joindre: true }), droits: {} });
  await pg.click('[data-o=taches]'); await pg.waitForSelector('.tache');
  t('E: "Nouvelle tâche" visible (droit tache_creer)', /Nouvelle tâche/.test(await pg.innerText('#app')));
  t('E: "Joindre une photo" visible (droit tache_joindre)', /Joindre une photo/.test(await pg.innerText('#app')));
  await pg.click('[data-t=nouvelle]'); await pg.fill('#ntT', 'Nettoyer les objectifs'); await pg.click('[data-t=creer]');
  await pg.waitForFunction(() => /Nettoyer les objectifs/.test(document.getElementById('app').innerText), null, { timeout: 5000 });
  t('E: la nouvelle tâche apparaît', true);
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: {} });
  await pg.click('[data-o=taches]'); await pg.waitForSelector('.tache');
  t('E2: sans droits, ni "Nouvelle tâche" ni photo', !/Nouvelle tâche/.test(await pg.innerText('#app')) && (await pg.$$('[data-tp]')).length === 0);
  await pg.close();


  // Scenario F : infos de seance (client + notes)
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir', voir_client: true, voir_notes: true } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  txt = await pg.innerText('#app');
  t('F: nom du client affiche', /Jessica Effi/.test(txt));
  t('F: notes de seance affichees', /Arriver 1h avant/.test(txt));
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir', voir_client: true } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  txt = await pg.innerText('#app');
  t('F2: client oui, notes NON (droit non coche)', /Jessica Effi/.test(txt) && !/Arriver 1h avant/.test(txt));
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir' } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  t('F3: sans droit, aucune info et aucun appel a portail_seance_infos', !/Jessica/.test(await pg.innerText('#app')) && !(await pg.evaluate(() => window.__calls)).some(c => c[0] === 'portail_seance_infos'));
  await pg.close();

  // Scenario G : materiel
  pg = await ouvrir({ membre: membre({ materiel_signaler: true }), droits: {} });
  t('G: onglet Materiel visible', /Matériel/.test(await pg.innerText('.tabs')));
  await pg.click('[data-o=materiel]'); await pg.waitForSelector('.tache');
  txt = await pg.innerText('#app');
  t('G: liste du materiel (Canon R5, Flash)', /Canon R5/.test(txt) && /Flash/.test(txt));
  t('G: AUCUN prix affiche', !/prix|€|FCFA|2500000/i.test(txt));
  await pg.click('[data-mx=ouvrir] >> nth=0');
  await pg.selectOption('.np.ouvert select', 'casse'); await pg.fill('.np.ouvert textarea', 'Objectif raye');
  await pg.click('.np.ouvert [data-mx=envoyer]');
  await pg.waitForFunction(() => window.__calls.some(c => c[0] === 'portail_materiel_signaler'), null, { timeout: 5000 });
  const sg = (await pg.evaluate(() => window.__calls)).find(c => c[0] === 'portail_materiel_signaler')[1];
  t('G: signalement envoye (objet 3, casse, note)', sg.p_id === 3 && sg.p_type === 'casse' && sg.p_note === 'Objectif raye');
  await pg.close();
  pg = await ouvrir({ membre: membre({ materiel_voir: true }), droits: {} });
  await pg.click('[data-o=materiel]'); await pg.waitForSelector('.tache');
  t('G2: lecture seule = pas de bouton Signaler', (await pg.$$('[data-mx=ouvrir]')).length === 0);
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: {} });
  t('G3: sans droit materiel, pas d onglet Materiel', !/Matériel/.test(await pg.innerText('.tabs')));
  await pg.close();

  // Scenario H : Ma note
  pg = await ouvrir({ membre: membre({}), droits: {} });
  txt = await pg.innerText('#app');
  t('H: note 72 affichee avec "Tres bien"', /72/.test(txt) && /Très bien/.test(txt));
  t('H: conseil sur le point faible (ponctualite)', /Touche « Je suis arrivé » avant l'heure/.test(txt));
  await pg.screenshot({ path: 'membre_note.png', fullPage: true });
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: {}, note: [{ score: null }] });
  t('H2: sans donnee, message clair (pas de note inventee)', /apparaîtra dès que/.test(await pg.innerText('#app')));
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: {}, note: [{ score: 30, pts_taches: 20, pts_assiduite: 50, pts_ponctualite: null, pts_fiabilite: null }] });
  txt = await pg.innerText('#app');
  t('H3: note basse = ton encourageant', /On compte sur toi/.test(txt) && /remonter vite/.test(txt));
  await pg.close();

  // Scenario I : nouveau mot de passe (lien e-mail)
  pg = await ouvrir({ membre: membre({}), droits: {} });
  await pg.evaluate(() => window.__authcb('PASSWORD_RECOVERY', {}));
  await pg.waitForSelector('#np1');
  await pg.fill('#np1', 'abc'); await pg.click('#npgo');
  t('I: mot de passe trop court refuse', /Au moins 8 caractères/.test(await pg.innerText('#app')) && !(await pg.evaluate(() => window.__calls)).some(c => c[0] === 'updateUser'));
  await pg.fill('#np1', 'MonNouveauMdp9'); await pg.click('#npgo');
  await pg.waitForFunction(() => window.__calls.some(c => c[0] === 'updateUser'), null, { timeout: 5000 });
  t('I: nouveau mot de passe enregistre', (await pg.evaluate(() => window.__calls)).find(c => c[0] === 'updateUser')[1].password === 'MonNouveauMdp9');
  await pg.close();

  // Scenario J : galerie client partagee
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir', galerie_lien: 'https://galerie-client.henzostudio.com/?code=MAR123', galerie_nom: 'Mariage Koffi (MAR123)' } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  const ln = await pg.$eval('a.act', a => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target'), txt: a.innerText }));
  t('J: bouton Voir la galerie photos avec le bon lien', /Voir la galerie photos/.test(ln.txt) && ln.href === 'https://galerie-client.henzostudio.com/?code=MAR123');
  t('J: s ouvre dans un nouvel onglet, noopener', ln.target === '_blank' && /noopener/.test(ln.rel));
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir', galerie_lien: 'javascript:alert(1)', galerie_nom: 'Piege' } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  t('J: un lien non https (javascript:) est REFUSE, aucun bouton', (await pg.$$('a.act')).length === 0);
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: { checklist: 'voir' } });
  await pg.click('.seance'); await pg.waitForSelector('#ret');
  t('J: sans galerie partagee, aucun bouton galerie', (await pg.$$('a.act')).length === 0);
  await pg.close();

  // Scenario K : mot de passe oublie, demande par le membre lui-meme (ecran de connexion)
  pg = await ouvrir({ membre: membre({}), droits: {}, sansSession: true });
  await pg.click('[data-m=connexion]'); await pg.waitForSelector('#oubli');
  t('K: ecran de connexion avec le bouton Mot de passe oublie', /Mot de passe oublié \?/.test(await pg.innerText('#app')));
  t('K: bouton assez grand (>= 44 px)', await pg.$eval('#oubli', b => b.getBoundingClientRect().height >= 44));
  await pg.fill('#em', 'awa@test.fr'); await pg.click('#oubli'); await pg.waitForSelector('#eo');
  t('K: l e-mail deja ecrit est repris', await pg.$eval('#eo', i => i.value) === 'awa@test.fr');
  await pg.fill('#eo', 'pasunemail'); await pg.click('#go');
  t('K: e-mail invalide refuse sur place, aucun envoi', /adresse e-mail valide/.test(await pg.innerText('#app')) && !(await pg.evaluate(() => window.__calls)).some(c => c[0] === 'reset'));
  await pg.fill('#eo', 'awa@test.fr'); await pg.click('#go');
  await pg.waitForFunction(() => window.__calls.some(c => c[0] === 'reset'), null, { timeout: 5000 });
  const rc = (await pg.evaluate(() => window.__calls)).find(c => c[0] === 'reset');
  t('K: demande envoyee a la bonne adresse, retour sur membre.html', rc[1] === 'awa@test.fr' && /membre\.html$/.test(rc[2].redirectTo));
  t('K: message de confirmation sans reveler si le compte existe', /Si un compte existe/.test(await pg.innerText('#app')));
  await pg.screenshot({ path: 'membre_oubli.png', fullPage: true });
  await pg.click('#retc'); await pg.waitForSelector('#f');
  t('K: retour a la connexion', true);
  await pg.close();
  pg = await ouvrir({ membre: membre({}), droits: {}, sansSession: true });
  await pg.click('[data-m=inscription]'); await pg.waitForSelector('#nom');
  t('K: pas de bouton Mot de passe oublie sur Creer un compte', (await pg.$$('#oubli')).length === 0);
  await pg.close();

  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`);
  await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
