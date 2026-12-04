// Test : « Déplacer vers… » un emplacement (liste en arbre) dans l'éditeur de kit (preparation.js)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = `<!doctype html><meta charset=utf-8><body><div id="zone"></div><div id="prVueIn"></div>
<script>
const AG_GROUPS = { studio: { tabs: [] } }, AG_TAB_LABELS = {}, AG_TITLES = {}; function showTab(){} window.showTab = showTab;
function agEsc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function agIcon(n, s){ return '<i class="ic-' + n + '"></i>'; }
function agSheet(id, html){ agCloseSheet(id); var d = document.createElement('div'); d.id = id; d.innerHTML = html; document.body.appendChild(d); return d; }
function agCloseSheet(id){ var e = document.getElementById(id); if(e) e.remove(); }
window.__toasts = []; function agToast(m){ window.__toasts.push(m); }
async function dbUpdate(t, id, d){ return Object.assign({}, ((window.PR && PR.preps) || []).find(function(x){ return x.id === id; }) || {}, d); } window.__ins = []; async function dbInsert(t, d){ var r = Object.assign({ id: 100 + window.__ins.length }, d); window.__ins.push([t, r]); return r; } async function dbDelete(){ return true; }
window.__conf = 0; function agConfirm(){ window.__conf++; return Promise.resolve(true); }
var agRenderDashMini = function(){}; document.body.insertAdjacentHTML('beforeend', '<div id="agDashMini"><div class="ag-hello"></div></div>');
function agPrompt(){ return Promise.resolve(''); }
<\/script>
<script src="/preparation.js"></script><script src="/glisser.js"></script>`;
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } }); });
(async () => {
  await new Promise(r => srv.listen(8735, r));
  const br = await chromium.launch(); const pg = await br.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8735/h.html'); await pg.waitForTimeout(400);
  if(errs.length) console.log(errs); t('preparation.js se charge sans erreur', errs.length === 0 && await pg.evaluate(() => typeof window.prKitLieu === 'function'));
  // Un kit avec un objet et un élément dedans ; trois emplacements imbriqués : Carton solide > Sac à dos > Pochette ; plus Valise (seule)
  await pg.evaluate(() => {
    PR.kits = [];
    PR.kf = { id: null, items: [{ nom: 'Mini PC', qte: 1, sous: [{ nom: 'Chargeur', qte: 1 }] }] };
    PR.lieuxDans = { 'Pochette': 'Sac à dos', 'Sac à dos': 'Carton solide' }; PR.lieuxPhotos = { 'Valise': '' };
    prKitLieu(0, 0);
  });
  const txt = await pg.innerText('#prKLieuS');
  t('Titre : « Déplacer "Chargeur" vers… »', /Déplacer « Chargeur » vers…/.test(txt));
  t('Le mot « emplacement » est utilisé', /emplacement/i.test(txt) && !/grand sac/i.test(txt));
  const rows = await pg.$$eval('#prKLieuS .lx-r', els => els.map(e => ({ n: e.querySelector('b').textContent, m: parseInt(e.style.marginLeft || '0', 10) })));
  const ordre = rows.map(r => r.n);
  t('Arbre : ordre Carton solide, Sac à dos, Pochette de suite', ordre.indexOf('Carton solide') + 1 === ordre.indexOf('Sac à dos') && ordre.indexOf('Sac à dos') + 1 === ordre.indexOf('Pochette'));
  const mg = n => rows.find(r => r.n === n).m;
  t('Décalage : 0 px, 14 px, 28 px selon le niveau', mg('Carton solide') === 0 && mg('Sac à dos') === 14 && mg('Pochette') === 28);
  t('Un emplacement seul (Valise) est au niveau 0', mg('Valise') === 0);
  t('Chaque emplacement n\'apparaît qu\'une fois', new Set(ordre).size === ordre.length);
  // Choisir « Pochette » pour l'élément
  await pg.evaluate(() => prKitLieuGo('Pochette'));
  t('Déplacement : le chargeur est rangé dans « Pochette »', await pg.evaluate(() => PR.kf.items[0].sous[0].lieu) === 'Pochette');
  t('Le chemin complet est connu : Pochette › Sac à dos › Carton solide', await pg.evaluate(() => { const o = []; let c = PR.kf.items[0].sous[0].lieu; while(c && o.length < 9){ o.push(c); c = PR.lieuxDans[c]; } return o.join(' › '); }) === 'Pochette › Sac à dos › Carton solide');
  // Protection : un emplacement ne peut pas être mis dans ce qu'il contient
  const r = await pg.evaluate(() => { PR.ld = 'Carton solide'; prLieuDansGo('Pochette'); return PR.lieuxDans['Carton solide'] || ''; });
  t('Protection : « Carton solide » ne peut pas aller dans « Pochette » (qu\'il contient)', r === '');
  const r2 = await pg.evaluate(() => { PR.ld = 'Valise'; prLieuDansGo('Carton solide'); return PR.lieuxDans['Valise']; });
  t('Une Valise peut être rangée dans « Carton solide »', r2 === 'Carton solide');
  // Boucle dans les données : l'arbre ne plante pas et n'affiche pas de doublon
  await pg.evaluate(() => { PR.lieuxDans = { 'A': 'B', 'B': 'A' }; prKitLieu(0, -1); });
  const ordre2 = await pg.$$eval('#prKLieuS .lx-r b', els => els.map(e => e.textContent));
  t('Données en boucle (A dans B, B dans A) : pas de plantage, pas de doublon', new Set(ordre2).size === ordre2.length && ordre2.includes('A') && ordre2.includes('B'));

  // ====== COMPLÉMENTS (le câble du disque dur) ======
  await pg.evaluate(() => {
    PR.lieuxDans = {}; PR.lieuxPhotos = {}; PR.kf = null;
    PR.kits = [{ id: 7, nom: 'Kit disque', lieu: 'Sac noir', items: [
      { nom: 'Disque dur externe', qte: 1, comp: [{ nom: 'Câble USB-C', qte: 1 }] },
      { nom: 'Mini PC', qte: 1, sous: [{ nom: 'Chargeur', qte: 1, comp: [{ nom: 'Câble secteur', qte: 1 }] }, { nom: 'Souris', qte: 1 }] }
    ] }];
    PR.preps = [{ id: 1, titre: 'Séance', items: [], rappels: [], suivi: {} }];
    prAjouterKit(1, 7);
  });
  const lignes = () => pg.evaluate(() => PR.preps[0].items.map(i => ({ nom: i.nom, pris: !!i.pris, comp: !!i.comp_de, chef: !!i.chef, sur: !!i.sur_id, qte: i.qte, lieu: i.lieu || '' })));
  let R = await lignes();
  t('Kit -> checklist : le câble est juste sous le disque dur', R[0].nom === 'Disque dur externe' && R[1].nom === 'Câble USB-C' && R[1].comp);
  t('Le complément hérite de l\'emplacement du disque (Sac noir)', R[1].lieu === 'Sac noir');
  t('Un complément d\'un élément dedans (câble secteur) suit son élément (chargeur)', R.findIndex(x => x.nom === 'Câble secteur') === R.findIndex(x => x.nom === 'Chargeur') + 1);
  const id = n => pg.evaluate(n => PR.preps[0].items.find(i => i.nom === n).id, n);
  await pg.evaluate(() => prVueMaj(1));
  // cocher le disque sans le câble : refusé
  await pg.evaluate(async () => prCoche(1, PR.preps[0].items.find(i => i.nom === 'Disque dur externe').id));
  R = await lignes();
  t('Disque dur : impossible de le cocher sans son câble', !R.find(x => x.nom === 'Disque dur externe').pris);
  t('Message "Prends d\'abord : Câble USB-C"', (await pg.evaluate(() => window.__toasts)).some(m => /Prends d'abord : Câble USB-C/.test(m)));
  t('La ligne du disque est marquée "en attente" (ck-attend)', await pg.evaluate(() => !!document.querySelector('.ck-attend')));
  // cocher le câble puis le disque
  await pg.evaluate(() => prCoche(1, PR.preps[0].items.find(i => i.nom === 'Câble USB-C').id));
  await pg.evaluate(() => prCoche(1, PR.preps[0].items.find(i => i.nom === 'Disque dur externe').id));
  R = await lignes();
  t('Câble coché puis disque : les deux sont pris', R.find(x => x.nom === 'Câble USB-C').pris && R.find(x => x.nom === 'Disque dur externe').pris);
  // décocher le câble décoche le disque
  await pg.evaluate(() => prCoche(1, PR.preps[0].items.find(i => i.nom === 'Câble USB-C').id));
  R = await lignes();
  t('Décocher le câble remet aussi le disque à prendre', !R.find(x => x.nom === 'Disque dur externe').pris);
  // objet avec dedans : chef bloqué tant que le câble secteur n'est pas pris
  await pg.evaluate(() => prCoche(1, PR.preps[0].items.find(i => i.nom === 'Mini PC').id));
  R = await lignes();
  t('Mini PC : impossible de tout cocher tant que le câble secteur manque', !R.find(x => x.nom === 'Mini PC').pris && !R.find(x => x.nom === 'Chargeur').pris);
  await pg.evaluate(() => { const L = PR.preps[0].items; ['Câble secteur', 'Chargeur', 'Souris'].forEach(n => prCoche(1, L.find(i => i.nom === n).id)); });
  R = await lignes();
  t('Câble secteur, chargeur, souris pris : le Mini PC se coche tout seul', R.find(x => x.nom === 'Mini PC').pris);
  // Pas besoin : le complément suit
  await pg.evaluate(async () => { await prPasBesoin(1, PR.preps[0].items.find(i => i.nom === 'Disque dur externe').id); });
  t('« Pas besoin » sur le disque met aussi le câble de côté', await pg.evaluate(() => PR.preps[0].items.filter(i => /Disque|USB-C/.test(i.nom)).every(i => i.inutile)));
  await pg.evaluate(() => prRemettre(1, PR.preps[0].items.find(i => i.nom === 'Disque dur externe').id));
  t('« Remettre » remet aussi le câble', await pg.evaluate(() => PR.preps[0].items.filter(i => /Disque|USB-C/.test(i.nom)).every(i => !i.inutile)));
  // Dupliquer : le câble est copié avec le disque
  await pg.evaluate(() => prDupliquer(1, PR.preps[0].items.find(i => i.nom === 'Disque dur externe').id));
  R = await lignes();
  t('Dupliquer le disque copie aussi son câble', R.filter(x => x.nom === 'Câble USB-C').length === 2 && R.filter(x => x.nom === 'Disque dur externe').length === 2);
  const lien = await pg.evaluate(() => { const L = PR.preps[0].items, d = L.filter(i => i.nom === 'Disque dur externe'), c = L.filter(i => i.nom === 'Câble USB-C'); return c.every(x => d.some(y => y.id === x.comp_de)) && new Set(c.map(x => x.comp_de)).size === 2; });
  t('Chaque câble est lié à son propre disque (copies indépendantes)', lien);
  // Retirer le disque retire son câble
  await pg.evaluate(async () => { const L = PR.preps[0].items; await prRetirer(1, L.filter(i => i.nom === 'Disque dur externe')[1].id); });
  R = await lignes();
  t('Retirer un disque retire son câble (un seul de chaque reste)', R.filter(x => x.nom === 'Câble USB-C').length === 1 && R.filter(x => x.nom === 'Disque dur externe').length === 1);
  // Déplacer : le câble ne bouge pas seul
  await pg.evaluate(() => { PR.preps[0].items.reverse(); prVueMaj(1); });
  R = await lignes(); const iD = R.findIndex(x => x.nom === 'Disque dur externe');
  t('Après un désordre, le câble revient juste sous son disque', R[iD + 1] && R[iD + 1].nom === 'Câble USB-C');
  // Mise à jour du kit : on ajoute un complément au kit
  await pg.evaluate(() => { PR.kits[0].items[1].sous[1].comp = [{ nom: 'Pile souris', qte: 2 }]; });
  await pg.evaluate(() => prKitSync(1, 7, false));
  R = await lignes(); const iS = R.findIndex(x => x.nom === 'Souris');
  t('Mise à jour du kit : le nouveau complément (Pile souris) arrive sous la souris', R[iS + 1] && R[iS + 1].nom === 'Pile souris' && R[iS + 1].comp);
  // Éditeur de kit : ajouter un complément
  await pg.evaluate(() => { PR.kf = { id: null, items: [{ nom: 'Disque', qte: 1 }, { nom: 'Souris', qte: 1, detail: 'sans fil' }] }; document.body.insertAdjacentHTML('beforeend', '<input id="prKNom" value="Mon kit">'); });
  await pg.evaluate(() => { PR.kits = []; prKCompTest = 1; });
  await pg.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div id="prKItems"></div>'); prKitItems(); });
  await pg.evaluate(() => { const i = document.createElement('input'); i.id = 'prCi_0_o'; i.value = 'Câble USB-C'; document.body.appendChild(i); prCompAjout(0, -1); });
  t('Éditeur : prCompAjout ajoute un complément au disque', await pg.evaluate(() => PR.kf.items[0].comp && PR.kf.items[0].comp[0].nom === 'Câble USB-C'));
  await pg.evaluate(() => prCompQte(0, -1, 0, 1));
  t('Éditeur : quantité du complément +1', await pg.evaluate(() => PR.kf.items[0].comp[0].qte) === 2);
  await pg.evaluate(() => prCompChoix(0, -1));
  t('Choix existant : la liste contient la Souris', /Souris/.test(await pg.innerText('#prKComp')));
  await pg.evaluate(() => { const i = PR.cpCand.findIndex(x => x.nom === 'Souris'); prCompChoisi(0, -1, i); });
  const cps = await pg.evaluate(() => PR.kf.items[0].comp.map(c => c.nom + '|' + (c.detail || '')));
  t('Choix existant : la souris est COPIÉE (détail gardé) comme complément', cps.includes('Souris|sans fil') && await pg.evaluate(() => PR.kf.items[1].nom) === 'Souris');
  await pg.evaluate(() => prCompSuppr(0, -1, 0));
  t('Retirer un complément', await pg.evaluate(() => PR.kf.items[0].comp.length) === 1);
  // Copie d'un objet : pas de repère partagé
  await pg.evaluate(() => { PR.kf.items[0]._k = 'AAA'; PR.kf.items[0].comp[0]._k = 'BBB'; prKitDup(0, -1); });
  t('Dupliquer un objet du kit : la copie n\'a pas les mêmes repères', await pg.evaluate(() => !PR.kf.items[1]._k && PR.kf.items[1].comp && !PR.kf.items[1].comp[0]._k && PR.kf.items[1].comp !== PR.kf.items[0].comp));

  // ====== CONTENU D'UN EMPLACEMENT ======
  await pg.evaluate(() => {
    PR.kf = null; document.getElementById('prKItems').remove();
    PR.lieuxDans = { 'Sac à dos': 'Carton solide', 'Pochette': 'Sac à dos' }; PR.lieuxPhotos = {};
    PR.kits = [
      { id: 1, nom: 'Kit PC', lieu: 'Sac à dos', items: [{ nom: 'Mini PC', qte: 1, sous: [{ nom: 'Chargeur', qte: 1 }] }, { nom: 'Disque', qte: 1, comp: [{ nom: 'Câble', qte: 1 }] }] },
      { id: 2, nom: 'Kit USB', lieu: 'Sac à dos', items: [{ nom: 'Clé USB', qte: 4, lieu: 'Pochette' }] },
      { id: 3, nom: 'Kit lumière', lieu: 'Carton solide', items: [{ nom: 'Flash', qte: 2 }] }
    ];
    prEmp('Sac à dos');
  });
  const e = await pg.innerText('#prEmp');
  t('Contenu : chemin « Carton solide › Sac à dos »', /Carton solide\s*›\s*Sac à dos/.test(e));
  t('Contenu : total 8 objets (4 directement + 4 clés USB dans la pochette)', /8 objets/.test(e) && /dont 4 directement/.test(e));
  t('Contenu : les éléments de deux kits (PC et USB) apparaissent mélangés ; la clé USB est dans la pochette', /Mini PC/.test(e) && /Chargeur/.test(e) && /Pochette/.test(e) && !/Clé USB/.test(e.split('Directement dedans')[1] || ''));
  t('Contenu : le complément (Câble) indique « Complément de Disque »', /Complément de Disque/.test(e));
  await pg.evaluate(() => prEmp('Carton solide'));
  const e2 = await pg.innerText('#prEmp');
  t('Carton solide : total = 1+1+1+1 (sac) + 4 (pochette) + 2 (flash) = 10 objets', /10 objets/.test(e2));
  t('Carton solide : liste le petit emplacement « Sac à dos »', /Sac à dos/.test(e2) && /Flash/.test(e2));
  await pg.evaluate(() => prEmpListe());
  const e3 = await pg.innerText('#prEmp');
  t('Mes emplacements : arbre avec Carton solide, Sac à dos, Pochette et compteurs', /Carton solide/.test(e3) && /Sac à dos/.test(e3) && /Pochette/.test(e3) && /4 objets/.test(e3));
  await pg.evaluate(() => { PR.kits = []; prEmp('Pochette'); });
  t('Emplacement vide : message « il reste de la place »', /il reste de la place/.test(await pg.innerText('#prEmp')));

  // ====== EMPLACEMENT TEMPORAIRE ET REMISE ======
  await pg.evaluate(() => {
    PR.lieuxDans = { 'Pochette': 'Sac photo' }; PR.lieuxPhotos = {}; PR.bases = {}; PR.kf = null; window.__ins.length = 0;
    PR.kits = [{ id: 9, nom: 'Kit studio', lieu: 'Sac photo', items: [
      { nom: 'Flash', qte: 1 },
      { nom: 'Mini PC', qte: 1, sous: [{ nom: 'Chargeur', qte: 1 }, { nom: 'Souris', qte: 1, lieu: 'Pochette' }], comp: [{ nom: 'Housse', qte: 1 }] },
      { nom: 'Trépied', qte: 1, lieu: 'Sac photo' }
    ] }];
    const d = new Date(); d.setDate(d.getDate() + 3);
    PR.preps = [{ id: 2, titre: 'Voyage Abidjan', date_evt: d.toISOString().slice(0, 10), items: [], rappels: [], suivi: {} }];
    prAjouterKit(2, 9); prVueMaj(2);
  });
  const L2 = () => pg.evaluate(() => PR.preps[0].items.map(i => ({ nom: i.nom, lieu: i.lieu || '', base: i.base_lieu === undefined ? null : i.base_lieu, id: i.id })));
  const idDe = async n => (await L2()).find(x => x.nom === n).id;
  t('Départ : le flash est dans son emplacement de base « Sac photo »', (await L2()).find(x => x.nom === 'Flash').lieu === 'Sac photo' && (await L2()).find(x => x.nom === 'Flash').base === null);
  // une ligne : Flash -> Valise rouge
  await pg.evaluate(id => prTempChoisir(2, id), await idDe('Flash'));
  t('Ranger ailleurs : la liste propose les emplacements en arbre (Sac photo, Pochette)', /Sac photo/.test(await pg.innerText('#prTemp')) && /Pochette/.test(await pg.innerText('#prTemp')));
  await pg.evaluate(() => prTempGo('Valise rouge'));
  let F = (await L2()).find(x => x.nom === 'Flash');
  t('Flash : maintenant dans « Valise rouge », sa base « Sac photo » est gardée', F.lieu === 'Valise rouge' && F.base === 'Sac photo');
  t('Badge « Temporaire » et « Vient de Sac photo » sur la ligne', await pg.evaluate(() => { const r = document.querySelector('#prVueIn .ck-tempo'); return !!r && /Temporaire/.test(r.textContent) && /Vient de Sac photo/.test(r.textContent); }));
  t('Le kit enregistré n\'est pas modifié', await pg.evaluate(() => !PR.kits[0].items[0].lieu && PR.kits[0].lieu === 'Sac photo'));
  t('Des rappels téléphone sont programmés (table reminders)', await pg.evaluate(() => window.__ins.filter(x => x[0] === 'reminders' && /remets 1 chose/.test(x[1].text)).length) >= 3);
  // un objet avec dedans : tout bouge sauf ce qui a son propre emplacement
  await pg.evaluate(id => { prTempChoisir(2, id); prTempGo('Valise rouge'); }, await idDe('Mini PC'));
  const M = await L2(); const g = n => M.find(x => x.nom === n);
  t('Mini PC : l\'objet, son chargeur et sa housse partent dans la Valise rouge', g('Mini PC').lieu === 'Valise rouge' && g('Chargeur').lieu === 'Valise rouge' && g('Housse').lieu === 'Valise rouge' && g('Housse').base === 'Sac photo');
  t('La souris (rangée à part dans la Pochette) ne bouge pas', g('Souris').lieu === 'Pochette' && g('Souris').base === null);
  // plusieurs d'un coup
  await pg.evaluate(() => prTempLot(2));
  t('Plusieurs d\'un coup : la fenêtre s\'ouvre avec la liste des choses', /Flash/.test(await pg.innerText('#prTempLot')) && /Trépied/.test(await pg.innerText('#prTempLot')));
  await pg.evaluate(id => prTempLotSel(id), await idDe('Trépied'));
  await pg.evaluate(() => prTempLotDest('Carton du voyage'));
  t('Bouton de confirmation actif et clair', /Ranger 1 chose dans « Carton du voyage »/.test(await pg.innerText('#prTempLot')) && await pg.evaluate(() => [...document.querySelectorAll('#prTempLot button')].some(b => /^Ranger 1 chose/.test(b.textContent.trim()) && !b.disabled)));
  await pg.evaluate(() => prTempLotGo());
  F = (await L2()).find(x => x.nom === 'Trépied');
  t('Trépied : dans « Carton du voyage », vient de « Sac photo »', F.lieu === 'Carton du voyage' && F.base === 'Sac photo');
  // un emplacement temporaire n'est PAS un « kit modifié »
  await pg.evaluate(async () => { window.__conf = 0; await prKitSync(2, 9, true); });
  t('Emplacement temporaire : la checklist ne propose pas « kit modifié : mettre à jour »', await pg.evaluate(() => window.__conf) === 0);
  // pas d'alerte avant la fin de l'événement
  t('Avant la fin de l\'événement : pas de carte ni de liste à remettre', await pg.evaluate(() => { agRenderDashMini(); return !document.getElementById('prDashRem') && !/à remettre dans leur emplacement/.test(document.getElementById('prVueIn').textContent); }));
  // l'événement est fini (date passée)
  await pg.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); PR.preps[0].date_evt = d.toISOString().slice(0, 10); prVueMaj(2); agRenderDashMini(); });
  t('Événement passé : bandeau « à remettre dans leur emplacement d\'origine » dans la checklist', /à remettre dans leur emplacement d'origine/.test(await pg.innerText('#prVueIn')));
  t('Carte sur l\'accueil : « 5 choses à remettre »', await pg.evaluate(() => { const c = document.getElementById('prDashRem'); return !!c && /5 choses à remettre/.test(c.textContent); }));
  await pg.evaluate(() => prRemise());
  const rem = await pg.innerText('#prRemise');
  t('Liste à remettre : groupée par emplacement temporaire, avec « Remettre dans : Sac photo »', /Valise rouge/.test(rem) && /Carton du voyage/.test(rem) && /Remettre dans : Sac photo/.test(rem));
  // un par un
  await pg.evaluate(id => prRemis(2, id), await idDe('Trépied'));
  F = (await L2()).find(x => x.nom === 'Trépied');
  t('Trépied remis : retour dans « Sac photo », plus de badge', F.lieu === 'Sac photo' && F.base === null);
  // par emplacement
  await pg.evaluate(() => prRemisLieu('Valise rouge'));
  const apres = await L2();
  t('Tout ce qui était dans la Valise rouge est remis dans « Sac photo »', ['Flash', 'Mini PC', 'Chargeur', 'Housse'].every(n => apres.find(x => x.nom === n).lieu === 'Sac photo' && apres.find(x => x.nom === n).base === null));
  t('Plus rien à remettre : la liste se ferme, les alertes s\'arrêtent', await pg.evaluate(() => !document.getElementById('prRemise') && PR.preps[0].items.every(i => i.base_lieu === undefined)));
  // ligne à la main : emplacement retenu
  await pg.evaluate(() => { prVueMaj(2); document.getElementById('prAddNom').value = 'Batterie externe'; document.getElementById('prAddTemp').checked = false; prAjouter(2); });
  const bid = await idDe('Batterie externe');
  await pg.evaluate(id => { prTempChoisir(2, id); prTempGo('Sac photo'); }, bid);
  t('Ligne à la main sans base : l\'emplacement choisi devient son emplacement (pas temporaire)', (await L2()).find(x => x.nom === 'Batterie externe').lieu === 'Sac photo' && (await L2()).find(x => x.nom === 'Batterie externe').base === null);
  t('Cet emplacement est retenu pour la prochaine fois', await pg.evaluate(() => PR.bases['batterie externe']) === 'Sac photo');

  // ====== DÉPLACER ENTRE OBJETS, CHOISIR PLUSIEURS, RAPPELS QUI CONTINUENT ======
  await pg.evaluate(() => {
    document.querySelectorAll('#prKItems, #prKNom, #prKLieu').forEach(e => e.remove());
    document.body.insertAdjacentHTML('beforeend', '<input id="prKNom" value="Kit test"><input id="prKLieu" value="Sac noir"><div id="prKItems"></div>');
    PR.lieuxDans = {}; PR.lieuxPhotos = {}; PR.kits = []; PR.ksm = null;
    PR.kf = { id: null, items: [
      { nom: 'Mini PC', qte: 1, sous: [{ nom: 'Chargeur', qte: 1 }, { nom: 'Souris', qte: 1, lieu: 'Pochette' }, { nom: 'Câble HDMI', qte: 2 }] },
      { nom: 'Sac accessoires', qte: 1 },
      { nom: 'Disque', qte: 1, comp: [{ nom: 'Câble USB', qte: 1 }] }
    ] };
    PR.kfOpen = new WeakSet(); PR.kv = null; PR.kvs = null; prKitItems();
  });
  const nomsDe = () => pg.evaluate(() => PR.kf.items.map(i => i.nom + ':' + (i.sous || []).map(x => x.nom).join('+')));
  // un seul élément : Chargeur -> Sac accessoires
  await pg.evaluate(() => prKMoveOpen([{ k: 0, m: 0 }]));
  t('Déplacer : la fenêtre propose « Sortir » et les autres objets (pas le parent)', await pg.evaluate(() => { const x = document.getElementById('prKMv').textContent; return /Sortir/.test(x) && /Sac accessoires/.test(x) && /Disque/.test(x) && !/Mini PC\s*\d+ dedans/.test(x); }));
  await pg.evaluate(() => prKMoveGo(1));
  let N = await nomsDe();
  t('Chargeur est maintenant dans « Sac accessoires » et plus dans le Mini PC', N[0] === 'Mini PC:Souris+Câble HDMI' && N[1] === 'Sac accessoires:Chargeur');
  t('Son emplacement ne change pas (il reste dans « Sac noir », comme le kit)', await pg.evaluate(() => !PR.kf.items[1].sous[0].lieu));
  t('La souris garde son emplacement à part (Pochette) quand on la déplace', await (async () => { await pg.evaluate(() => { prKMoveOpen([{ k: 0, m: 0 }]); prKMoveGo(1); }); return await pg.evaluate(() => { const s = PR.kf.items[1].sous.find(x => x.nom === 'Souris'); return !!s && s.lieu === 'Pochette'; }); })());
  // sortir
  await pg.evaluate(() => { prKMoveOpen([{ k: 1, m: 0 }]); prKMoveGo(-1); });
  N = await nomsDe();
  t('Sortir : Chargeur redevient un objet du kit, juste après son ancien objet', N[2] === 'Chargeur:' && N.length === 4);
  // plusieurs éléments dedans : Câble HDMI + Souris -> Disque
  await pg.evaluate(() => { PR.kf.items[0].sous = [{ nom: 'Chargeur2', qte: 1 }, { nom: 'Souris2', qte: 1 }, { nom: 'HDMI2', qte: 1 }]; prKitItems(); prKMulti(0); });
  t('Choisir plusieurs : le mode s\'active avec une barre d\'actions', await pg.evaluate(() => !!PR.ksm && PR.ksm.k === 0) );
  await pg.evaluate(() => { prKObjOpen(0); });
  await pg.evaluate(() => { prKSel(0, 1); prKSel(0, 2); });
  t('Deux éléments choisis : « 2 choisis »', await pg.evaluate(() => PR.ksm.set.size) === 2);
  await pg.evaluate(() => prKLot('move'));
  const dIdx = await pg.evaluate(() => PR.kf.items.findIndex(i => i.nom === 'Disque'));
  await pg.evaluate(j => prKMoveGo(j), dIdx);
  const D = await pg.evaluate(() => ({ disque: PR.kf.items.find(i => i.nom === 'Disque').sous.map(x => x.nom), pc: PR.kf.items[0].sous.map(x => x.nom), mode: PR.ksm }));
  t('Plusieurs d\'un coup : Souris2 et HDMI2 sont dans « Disque », Chargeur2 reste dans le Mini PC', JSON.stringify(D.disque) === '["Souris2","HDMI2"]' && JSON.stringify(D.pc) === '["Chargeur2"]' && D.mode === null);
  t('Le complément du Disque (Câble USB) est toujours là', await pg.evaluate(() => PR.kf.items.find(i => i.nom === 'Disque').comp[0].nom) === 'Câble USB');
  // objets du kit : un objet sans dedans va dans un autre ; un objet avec dedans est refusé
  await pg.evaluate(() => { window.__toasts.length = 0; PR.kf.items.push({ nom: 'Boîte vide', qte: 1 }); prKitItems(); prKMulti(-1); prKSel(-1, 0); prKSel(-1, PR.kf.items.findIndex(i => i.nom === 'Boîte vide')); prKLot('move'); });
  await pg.evaluate(() => prKMoveGo(PR.kf.items.findIndex(i => i.nom === 'Disque')));
  const T2 = await pg.evaluate(() => ({ toasts: window.__toasts.slice(), disque: PR.kf.items.find(i => i.nom === 'Disque').sous.map(x => x.nom), top: PR.kf.items.map(i => i.nom), miniDedans: (((PR.kf.items.find(i => i.nom === 'Disque').sous.find(x => x.nom === 'Mini PC')) || {}).sous || []).length }));
  t('Objet sans dedans (Boîte vide) rangé dans Disque', T2.disque.includes('Boîte vide') && !T2.top.includes('Boîte vide'));
  t('Objet qui contient déjà des éléments (Mini PC) : il est rangé dans Disque AVEC ce qu\'il contient', T2.disque.includes('Mini PC') && !T2.top.includes('Mini PC') && T2.miniDedans >= 1);
  await pg.evaluate(() => { PR.kf.items = [{ nom: 'Mini PC', qte: 1, sous: [{ nom: 'Souris', qte: 1 }] }]; PR.ksm = null; prKitItems(); });
  // emplacement pour plusieurs
  await pg.evaluate(() => { PR.ksm = null; });
  await pg.evaluate(() => { PR.kf.items[0].sous = [{ nom: 'a1', qte: 1 }, { nom: 'a2', qte: 1 }, { nom: 'a3', qte: 1 }]; prKitItems(); prKMulti(0); prKSel(0, 0); prKSel(0, 1); prKLot('lieu'); });
  t('Emplacement en lot : le titre annonce « Déplacer 2 choses vers… »', /Déplacer 2 choses vers/.test(await pg.innerText('#prKLieuS')));
  await pg.evaluate(() => prKitLieuGo('Valise bleue'));
  t('Les deux choisies sont rangées dans « Valise bleue », la troisième non', await pg.evaluate(() => { const s = PR.kf.items[0].sous; return s[0].lieu === 'Valise bleue' && s[1].lieu === 'Valise bleue' && !s[2].lieu; }));

  // ====== GLISSER-DÉPOSER PROTÉGÉ : mettre un objet DANS un autre (long maintien + confirmation) ======
  await pg.evaluate(() => { PR.ksm = null; PR.kf.items = [{ nom: 'Sac A', qte: 1 }, { nom: 'Sac B', qte: 1 }, { nom: 'Sac C', qte: 1, sous: [{ nom: 'Clé USB', qte: 1 }] }]; window.__conf = 0; prKitItems(); });
  const kb = async (n, sc) => pg.evaluate(([n, sc]) => { const e0 = [...document.querySelectorAll('#prKList .kl-row')].find(e => e.textContent.includes(n)); if(sc) e0.scrollIntoView({ block: 'center' }); const r = e0.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; }, [n, sc]);
  const noms = () => pg.evaluate(() => PR.kf.items.map(i => i.nom + (i.sous ? '(' + i.sous.map(x => x.nom).join(',') + ')' : '')).join(' | '));
  let a1 = await kb('Sac A', 1), b1 = await kb('Sac B');
  // 1) maintien court puis glisser : c'est seulement un changement d'ordre, aucune confirmation
  await pg.mouse.move(a1.x, a1.y); await pg.mouse.down(); await pg.waitForTimeout(520);
  for(let i = 1; i <= 8; i++){ await pg.mouse.move(a1.x, a1.y + (b1.y - a1.y + b1.h * 0.05) * i / 8); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await pg.waitForTimeout(300);
  t('Maintien court : on change seulement l\'ordre, rien n\'est rangé dedans et aucune question', await noms() === 'Sac B | Sac A | Sac C(Clé USB)' && await pg.evaluate(() => window.__conf) === 0);
  // 2) long maintien sans bouger : le mode « mettre dedans » s'active, on lâche ailleurs : rien ne change
  a1 = await kb('Sac A', 1); let c1 = await kb('Sac B');
  await pg.mouse.move(a1.x, a1.y); await pg.mouse.down(); await pg.waitForTimeout(900);
  t('Avant 1,5 s : le mode « mettre dedans » n\'est pas encore actif (barre qui se remplit)', await pg.evaluate(() => !!document.querySelector('.hz-charge') && !document.getElementById('hzBandeau')));
  await pg.waitForTimeout(1000);
  t('Après 1,5 s sans bouger : le bandeau d\'aide apparaît', await pg.evaluate(() => !!document.getElementById('hzBandeau') && !!document.querySelector('.hz-transfert')));
  for(let i = 1; i <= 6; i++){ await pg.mouse.move(a1.x + 3 * i, a1.y - 200 * i / 6); await pg.waitForTimeout(30); }
  await pg.mouse.up(); await pg.waitForTimeout(300);
  t('On lâche dans le vide : rien ne bouge, aucune question, le bandeau disparaît', await noms() === 'Sac B | Sac A | Sac C(Clé USB)' && await pg.evaluate(() => window.__conf === 0 && !document.getElementById('hzBandeau')));
  // 3) long maintien puis lâcher sur un autre objet : question puis rangé dedans
  a1 = await kb('Sac A', 1); c1 = await kb('Sac B');
  await pg.mouse.move(a1.x, a1.y); await pg.mouse.down(); await pg.waitForTimeout(1700);
  for(let i = 1; i <= 8; i++){ await pg.mouse.move(a1.x, a1.y + (c1.y - a1.y) * i / 8); await pg.waitForTimeout(40); }
  t('Au-dessus de « Sac B » : il est surligné', await pg.evaluate(() => { const c = document.querySelector('#prKList .hz-cible'); return !!c && c.textContent.includes('Sac B'); }));
  await pg.mouse.up(); await pg.waitForTimeout(400);
  t('Lâché sur « Sac B » : une question a été posée, puis Sac A est dans Sac B', await pg.evaluate(() => window.__conf) === 1 && await noms() === 'Sac B(Sac A) | Sac C(Clé USB)');
  // 4) objet qui contient des éléments : refusé
  await pg.evaluate(() => { window.__toasts.length = 0; window.__conf = 0; PR.kf.items = [{ nom: 'Sac B', qte: 1, sous: [{ nom: 'Sac A', qte: 1 }] }, { nom: 'Sac C', qte: 1, sous: [{ nom: 'Clé USB', qte: 1 }] }, { nom: 'Sac D', qte: 1 }]; prKitItems(); });
  a1 = await kb('Sac C', 1); c1 = await kb('Sac D');
  await pg.mouse.move(a1.x, a1.y); await pg.mouse.down(); await pg.waitForTimeout(1700);
  for(let i = 1; i <= 8; i++){ await pg.mouse.move(a1.x, a1.y + (c1.y - a1.y) * i / 8); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await pg.waitForTimeout(400);
  t('Un objet qui contient des éléments peut être rangé dans un autre : il emmène son contenu (après une question)', await noms() === 'Sac B(Sac A) | Sac D(Sac C)' && await pg.evaluate(() => window.__conf) === 1 && await pg.evaluate(() => PR.kf.items[1].sous[0].sous[0].nom) === 'Clé USB');
  // 5) Échap annule
  await pg.evaluate(() => { PR.kf.items = [{ nom: 'Sac B', qte: 1, sous: [{ nom: 'Sac A', qte: 1 }] }, { nom: 'Sac C', qte: 1, sous: [{ nom: 'Clé USB', qte: 1 }] }, { nom: 'Sac D', qte: 1 }]; prKitItems(); });
  a1 = await kb('Sac D', 1); c1 = await kb('Sac B'); await pg.evaluate(() => { window.__conf = 0; });
  await pg.mouse.move(a1.x, a1.y); await pg.mouse.down(); await pg.waitForTimeout(1700);
  await pg.mouse.move(c1.x, c1.y, { steps: 6 }); await pg.keyboard.press('Escape'); await pg.mouse.up(); await pg.waitForTimeout(300);
  t('Échap pendant le glissement : rien ne change', await noms() === 'Sac B(Sac A) | Sac C(Clé USB) | Sac D' && await pg.evaluate(() => window.__conf) === 0);
  // 6) éléments dedans : panneau de destinations en bas
  await pg.evaluate(() => { window.__conf = 0; PR.kf.items = [{ nom: 'Sac B', qte: 1, sous: [{ nom: 'Un', qte: 1 }, { nom: 'Deux', qte: 1 }] }, { nom: 'Sac D', qte: 1 }]; prKitItems(); prKObjOpen(0); });
  await pg.waitForTimeout(200);
  const eb = await pg.evaluate(() => { const e0 = document.querySelectorAll('#prKObj .kd-sub')[0]; e0.scrollIntoView({ block: 'center' }); const r = e0.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await pg.mouse.move(eb.x, eb.y); await pg.mouse.down(); await pg.waitForTimeout(1700);
  t('Pour un élément : le panneau des destinations apparaît en bas (Sortir, son voisin « Deux », Sac D)', await pg.evaluate(() => [...document.querySelectorAll('#hzBandeau .hz-dest')].map(x => x.textContent).join('|')) === 'Sortir du kit|› Deux|Sac D');
  const dp = await pg.evaluate(() => { const e0 = [...document.querySelectorAll('#hzBandeau .hz-dest')].find(x => x.textContent === 'Sac D'); const r = e0.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await pg.mouse.move(dp.x, dp.y, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(400);
  t('Lâché sur « Sac D » : une question puis l\'élément « Un » est dans Sac D', await pg.evaluate(() => window.__conf) === 1 && await noms() === 'Sac B(Deux) | Sac D(Un)');

  // rappels : si moins de 3 restent, on en programme d'autres
  await pg.evaluate(() => {
    PR.kf = null; window.__ins.length = 0;
    const d = new Date(); d.setDate(d.getDate() - 5);
    PR.lieuxDans = {}; PR.kits = [];
    PR.preps = [{ id: 5, titre: 'Mariage', date_evt: d.toISOString().slice(0, 10), items: [{ id: 'x1', nom: 'Flash', qte: 1, lieu: 'Valise rouge', base_lieu: 'Sac photo' }], rappels: [], suivi: { rap_remise: [{ id: 1, due: new Date(Date.now() + 86400000).toISOString() }] } }];
  });
  await pg.evaluate(() => prRemiseEntretien()); await pg.waitForTimeout(300);
  const rr = await pg.evaluate(() => ({ n: window.__ins.filter(x => x[0] === 'reminders').length, suivi: PR.preps[0].suivi.rap_remise.length }));
  t('Rappels : il en restait 1 à venir, l\'app en programme d\'autres (au moins 3 de plus)', rr.n >= 3 && rr.suivi >= 4);
  await pg.evaluate(() => { window.__ins.length = 0; PR.preps[0].items[0].lieu = 'Sac photo'; delete PR.preps[0].items[0].base_lieu; });
  await pg.evaluate(() => prRemiseEntretien()); await pg.waitForTimeout(300);
  t('Tout est remis : plus aucun rappel créé, la liste de rappels est vidée', await pg.evaluate(() => window.__ins.filter(x => x[0] === 'reminders').length) === 0 && await pg.evaluate(() => (PR.preps[0].suivi.rap_remise || []).length) === 0);

  // ====== Après l'événement : rappels « checklist à vérifier » qui continuent tant que ce n'est pas vérifié ======
  await pg.evaluate(() => {
    window.__ins.length = 0; const d = new Date(); d.setDate(d.getDate() - 2);
    PR.preps = [{ id: 21, titre: 'Mariage Awa', date_evt: d.toISOString().slice(0, 10), items: [{ id: 'a', nom: 'Flash', qte: 1, pris: true }], rappels: [], suivi: { fin_at: new Date().toISOString() } }, { id: 22, titre: 'Shooting Koffi', date_evt: d.toISOString().slice(0, 10), items: [], rappels: [], suivi: { fin_at: new Date().toISOString(), retour_at: new Date().toISOString() } }];
  });
  await pg.evaluate(() => prVerifEntretien()); await pg.waitForTimeout(400);
  const V = await pg.evaluate(() => ({ n: window.__ins.filter(x => x[0] === 'reminders').length, txt: (window.__ins.find(x => x[0] === 'reminders') || [0, {}])[1].text || '', suivi: (PR.preps[0].suivi.rap_verif || []).length, autre: (PR.preps[1].suivi.rap_verif || []).length }));
  t('Checklist à vérifier après l\'événement : plusieurs rappels sont programmés (un par jour)', V.n >= 3 && V.suivi >= 3);
  t('Le rappel dit clairement qu\'il y a une checklist à vérifier', /Mariage Awa : tu as une checklist à vérifier/.test(V.txt));
  t('Une checklist déjà vérifiée : aucun rappel', V.autre === 0);
  await pg.evaluate(() => { window.__ins.length = 0; PR.preps[0].suivi.retour_at = new Date().toISOString(); });
  await pg.evaluate(() => prVerifEntretien()); await pg.waitForTimeout(300);
  t('Quand le retour est vérifié : les rappels s\'arrêtent (liste vidée, rien de nouveau)', await pg.evaluate(() => (PR.preps[0].suivi.rap_verif || []).length === 0 && window.__ins.filter(x => x[0] === 'reminders').length === 0));
  // ====== Le jour même : un rappel par heure à partir de 15 h jusqu'au début ======
  await pg.evaluate(() => {
    window.__ins.length = 0; const d = new Date(); d.setDate(d.getDate() + 2);
    PR.preps = [{ id: 31, titre: 'Soirée Awa', date_evt: d.toISOString().slice(0, 10), heure: '20:00', items: [], rappels: [], suivi: {} }];
  });
  await pg.evaluate(() => prPlanJour(PR.preps[0])); await pg.waitForTimeout(400);
  const J = await pg.evaluate(() => window.__ins.filter(x => x[0] === 'reminders').map(x => x[1]).filter(r => /pour ce soir/.test(r.text)).map(r => r.time));
  t('Le jour même : rappels à 15h, 16h, 17h, 18h, 19h (toutes les heures avant 20h)', J.join(',') === '15:00,16:00,17:00,18:00,19:00');
  // ====== ÉLÉMENTS DANS DES ÉLÉMENTS, SANS LIMITE (Mini PC > Sacoche > Disque dur > Câble) ======
  await pg.evaluate(() => {
    PR.kf = null; PR.lieuxDans = {}; PR.bases = {};
    PR.kits = [{ id: 51, nom: 'Kit imbriqué', lieu: 'Valise', items: [
      { nom: 'Mini PC', qte: 1, sous: [{ nom: 'Sacoche', qte: 1, sous: [{ nom: 'Disque dur', qte: 1, sous: [{ nom: 'Câble', qte: 2 }] }, { nom: 'Clavier', qte: 1 }] }, { nom: 'Souris', qte: 1 }] },
      { nom: 'Flash', qte: 1 }
    ] }];
    PR.preps = [{ id: 60, titre: 'Imbriqué', items: [], rappels: [], suivi: {} }];
    document.getElementById('prVueIn').dataset.pid = 60;
    prAjouterKit(60, 51); prVueMaj(60);
  });
  const IT = n => `PR.preps[0].items.find(i => i.nom === '${n}')`;
  const etat = () => pg.evaluate(() => ['Mini PC', 'Sacoche', 'Disque dur', 'Câble', 'Clavier', 'Souris', 'Flash'].map(n => (PR.preps[0].items.find(i => i.nom === n).pris ? '1' : '0')).join(''));
  const niveaux = await pg.evaluate(() => ['Mini PC', 'Sacoche', 'Disque dur', 'Câble', 'Clavier', 'Souris', 'Flash'].map(n => prNiv(PR.preps[0], PR.preps[0].items.find(i => i.nom === n))).join(''));
  t('Kit avec 4 niveaux : la checklist a 7 lignes aux bons niveaux (0,1,2,3,2,1,0)', await pg.evaluate(() => PR.preps[0].items.length) === 7 && niveaux === '0123210');
  t('La quantité se multiplie en descendant (Câble ×2)', await pg.evaluate(() => PR.preps[0].items.find(i => i.nom === 'Câble').qte) === 2);
  t('Les lignes sont décalées selon le niveau (data-niv 0..3) et le Câble est « dedans »', await pg.evaluate(() => { const r = n => [...document.querySelectorAll('#prVueIn .ck-it')].find(e => e.querySelector('.ck-t').textContent === n); return r('Mini PC').dataset.niv === '0' && r('Sacoche').dataset.niv === '1' && r('Disque dur').dataset.niv === '2' && r('Câble').dataset.niv === '3' && r('Câble').classList.contains('ck-sous') && r('Disque dur').classList.contains('ck-chef') && r('Disque dur').classList.contains('ck-sous'); }));
  t('Un seul grand bloc : le Mini PC (et pas le Disque dur au milieu)', await pg.evaluate(() => document.querySelectorAll('#prVueIn .bl-t').length === 1 && document.querySelector('#prVueIn .bl-t .ck-t').textContent === 'Mini PC'));
  await pg.evaluate(() => prCoche(60, PR.preps[0].items.find(i => i.nom === 'Câble').id));
  t('On prend le Câble : le Disque dur se coche tout seul, mais pas la Sacoche ni le Mini PC', await etat() === '0011000');
  await pg.evaluate(() => prCoche(60, PR.preps[0].items.find(i => i.nom === 'Clavier').id));
  t('On prend le Clavier : la Sacoche se coche toute seule (tout ce qu\'elle contient est pris)', await etat() === '0111100');
  await pg.evaluate(() => prCoche(60, PR.preps[0].items.find(i => i.nom === 'Souris').id));
  t('On prend la Souris : le Mini PC se coche tout seul', await etat() === '1111110');
  await pg.evaluate(() => prCoche(60, PR.preps[0].items.find(i => i.nom === 'Câble').id));
  t('On décoche le Câble : tout ce qui le contient se décoche (Disque dur, Sacoche, Mini PC)', await etat() === '0000110');
  await pg.evaluate(() => prCoche(60, PR.preps[0].items.find(i => i.nom === 'Mini PC').id));
  t('On coche le Mini PC : tout ce qu\'il contient, à tous les niveaux, se coche', await etat() === '1111111'.replace(/1$/, '0'));
  await pg.evaluate(() => prCoche(60, PR.preps[0].items.find(i => i.nom === 'Mini PC').id));
  t('On décoche le Mini PC : tout ce qu\'il contient se décoche', await etat() === '0000000');
  // monter / descendre : la Souris passe avant la Sacoche (qui emmène tout son contenu)
  await pg.evaluate(() => prMonter(60, PR.preps[0].items.find(i => i.nom === 'Souris').id, -1));
  t('Monter la Souris : elle passe avant la Sacoche, qui garde tout son contenu', await pg.evaluate(() => PR.preps[0].items.map(i => i.nom).join(',')) === 'Mini PC,Souris,Sacoche,Disque dur,Câble,Clavier,Flash');
  await pg.evaluate(() => prMonter(60, PR.preps[0].items.find(i => i.nom === 'Souris').id, 1));
  t('Descendre la Souris : elle repasse après la Sacoche et tout son contenu', await pg.evaluate(() => PR.preps[0].items.map(i => i.nom).join(',')) === 'Mini PC,Sacoche,Disque dur,Câble,Clavier,Souris,Flash');
  // dupliquer la Sacoche : copie de toute la branche, avec ses propres groupes
  await pg.evaluate(() => prDupliquer(60, PR.preps[0].items.find(i => i.nom === 'Sacoche').id));
  const dup = await pg.evaluate(() => { const L = PR.preps[0].items, S = L.filter(i => i.nom === 'Sacoche'); const [a, b] = S; return { n: L.length, g: a.chef !== b.chef, desc: prDesc(PR.preps[0], b).map(x => x.nom).join(','), orig: prDesc(PR.preps[0], a).map(x => x.nom).join(',') }; });
  t('Dupliquer la Sacoche : toute la branche est copiée (11 lignes) avec de nouveaux groupes', dup.n === 11 && dup.g && dup.desc === 'Disque dur,Câble,Clavier' && dup.orig === 'Disque dur,Câble,Clavier');
  // « pas besoin » sur le Disque dur : la Sacoche ne l'attend plus
  await pg.evaluate(() => { PR.preps[0].items = PR.preps[0].items.slice(0, 6).concat(PR.preps[0].items.slice(-1)).filter(i => true); });
  // ----- Dans l'éditeur du kit : un élément contient d'autres éléments, et ainsi de suite -----
  await pg.evaluate(() => {
    PR.kf = { id: null, items: JSON.parse(JSON.stringify(PR.kits[0].items)), back: null, prot: true }; PR.kfOpen = new WeakSet(); PR.ksm = null;
    document.querySelectorAll('#prKItems, #prKNom, #prKLieu, #prKMv, #prKLieuS, #prKObj, #prKSub').forEach(e => e.remove());
    const d = document.createElement('div'); d.id = 'prKItems'; document.body.appendChild(d); prKitItems();
  });
  t('Éditeur : on atteint chaque niveau avec un chemin (0 = Sacoche, 0.0 = Disque dur, 0.0.0 = Câble)', await pg.evaluate(() => prNoeud(0, '0').nom + ',' + prNoeud(0, '0.0').nom + ',' + prNoeud(0, '0.0.0').nom) === 'Sacoche,Disque dur,Câble');
  await pg.evaluate(() => prKSubOpen(0, '0.0')); await pg.waitForTimeout(250);
  const sc = await pg.innerText('#prKSub');
  t('Écran d\'un élément de 2e niveau : il montre ce qu\'il contient et le niveau', /Disque dur/.test(sc) && /Dedans · 1 élément/i.test(sc) && /niveau 2/.test(sc) && /Câble/.test(sc));
  await pg.evaluate(() => { document.getElementById('prSN').value = 'Boîtier'; prSousAjoutN(0, '0.0'); }); await pg.waitForTimeout(200);
  t('On peut mettre quelque chose dans le Disque dur (niveau 3)', await pg.evaluate(() => prNoeud(0, '0.0').sous.map(x => x.nom).join(',')) === 'Câble,Boîtier');
  await pg.evaluate(() => prKSubGo(0, '0.0.0')); await pg.waitForTimeout(200);
  t('On ouvre le Câble : le titre est « Câble » et on peut mettre des choses dedans aussi (niveau 3)', /niveau 3/.test(await pg.innerText('#prKSub')) && !!(await pg.$('#prSN')));
  await pg.evaluate(() => prKSubUp()); await pg.waitForTimeout(200);
  t('Retour : on remonte d\'un niveau (Disque dur)', await pg.evaluate(() => PR.kvs.m) === '0.0' && /Disque dur/.test(await pg.innerText('#prKSubIn')));
  await pg.evaluate(() => prSousQte(0, '0.0.0', 1)); t('Quantité d\'un élément de 3e niveau', await pg.evaluate(() => prNoeud(0, '0.0.0').qte) === 3);
  await pg.evaluate(() => { prSousNom(0, '0.0.1', 'Boîtier rigide'); prKitDetail(0, '0.0.1', '3,5 pouces'); }); t('Nom et détail d\'un élément de 3e niveau', await pg.evaluate(() => prNoeud(0, '0.0.1').nom + '|' + prNoeud(0, '0.0.1').detail) === 'Boîtier rigide|3,5 pouces');
  // emplacement hérité : un élément profond prend l'emplacement de l'objet du dessus
  await pg.evaluate(() => { prNoeud(0, '0').lieu = 'Pochette'; });
  t('Un élément profond (Câble) hérite de l\'emplacement de la Sacoche (Pochette)', await pg.evaluate(() => prLieuEff(0, '0.0.0', prNoeud(0, '0.0.0'))) === 'Pochette');
  t('Le contenu de l\'emplacement liste aussi les éléments profonds', await pg.evaluate(() => prEmpTout().some(x => x.nom === 'Câble' && x.type === 'dedans' && x.de === 'Disque dur')));
  // déplacer : le Disque dur (avec son Câble) va dans la Souris
  await pg.evaluate(() => { agCloseSheet('prKSub'); PR.kvs = null; prKMoveOpen([{ k: 0, m: '0.0' }]); }); await pg.waitForTimeout(250);
  const choix = await pg.evaluate(() => [...document.querySelectorAll('#prKMv .kcl-r')].map(b => b.querySelector('b').textContent).join('|'));
  t('La liste « Déplacer dans… » montre tout l\'arbre, sans le Disque dur, ce qu\'il contient, ni la Sacoche où il est déjà', /Mini PC/.test(choix) && /Souris/.test(choix) && /Flash/.test(choix) && !/Sacoche/.test(choix) && !/Disque dur/.test(choix) && !/Câble/.test(choix));
  await pg.evaluate(() => prKMoveGo('0:1'));
  const dep = await pg.evaluate(() => ({ souris: (PR.kf.items[0].sous[1].sous || []).map(x => x.nom).join(','), cable: ((PR.kf.items[0].sous[1].sous || [])[0] || {}).sous ? PR.kf.items[0].sous[1].sous[0].sous.map(x => x.nom).join(',') : '', sacoche: PR.kf.items[0].sous[0].sous.map(x => x.nom).join(',') }));
  t('Le Disque dur est dans la Souris avec son contenu (Câble, Boîtier) ; la Sacoche ne l\'a plus', dep.souris === 'Disque dur' && dep.cable === 'Câble,Boîtier rigide' && dep.sacoche === 'Clavier');
  // refus : mettre le Mini PC dans ce qu'il contient
  await pg.evaluate(() => { window.__toasts.length = 0; PR.kmv = [{ k: 0, m: -1 }]; prKMoveGo('0:0'); });
  t('Mettre un objet dans ce qu\'il contient : refusé, rien ne change', await pg.evaluate(() => PR.kf.items[0].nom === 'Mini PC' && PR.kf.items.length === 2 && window.__toasts.some(m => /ne peut pas aller dans ce qu'il contient/.test(m))));
  // un objet avec du contenu est rangé dans un autre objet du kit (déplacement complet)
  await pg.evaluate(() => { PR.kmv = [{ k: 0, m: -1 }]; prKMoveGo('1:-1'); });
  t('Un objet avec tout son contenu (Mini PC) va dans Flash, tout le contenu suit', await pg.evaluate(() => PR.kf.items.length === 1 && PR.kf.items[0].nom === 'Flash' && PR.kf.items[0].sous[0].nom === 'Mini PC' && PR.kf.items[0].sous[0].sous[1].sous[0].nom === 'Disque dur'));
  // le kit enregistré redonne bien une checklist à 5 niveaux
  const prof = await pg.evaluate(() => { const k = { id: 77, nom: 'Prof', items: PR.kf.items }; const L = prItemsDuKit(k); const p = { items: L }; return Math.max(...L.map(i => prNiv(p, i))); });
  t('Kit enregistré : la checklist reprend tous les niveaux (Flash > Mini PC > Souris > Disque dur > Câble)', prof === 4);
  await pg.evaluate(() => { PR.kf = null; ['prKItems', 'prKSub', 'prKMv', 'prKObj'].forEach(id => { const e = document.getElementById(id); if(e) e.remove(); }); });

  // ====== GLISSER dans la checklist avec des compléments (pas de retour en arrière) ======
  await pg.evaluate(() => {
    document.querySelectorAll('#prKItems, #prKNom, #prKLieu, #prKMv, #prKLieuS, #prKObj, #prKSub').forEach(e => e.remove());
    PR.kf = null; PR.lieuxDans = {}; PR.bases = {};
    PR.kits = [{ id: 11, nom: 'Kit glisse', lieu: 'Sac', items: [
      { nom: 'Disque', qte: 1, comp: [{ nom: 'Câble USB', qte: 1 }] },
      { nom: 'Flash', qte: 1 },
      { nom: 'Trépied', qte: 1 }
    ] }];
    PR.preps = [{ id: 8, titre: 'Glisse', items: [], rappels: [], suivi: {} }];
    document.getElementById('prVueIn').dataset.pid = 8;
    prAjouterKit(8, 11); prVueMaj(8);
  });
  const ordreG = () => pg.evaluate(() => PR.preps[0].items.map(i => i.nom).join(' | '));
  t('Départ : Disque, Câble USB, Flash, Trépied', await ordreG() === 'Disque | Câble USB | Flash | Trépied');
  const box = async n => pg.evaluate(n => { const e0 = [...document.querySelectorAll('#prVueIn .ck-it')].find(e => e.querySelector('.ck-t').textContent === n); const r = e0.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; }, n);
  await pg.evaluate(() => { [...document.querySelectorAll('#prVueIn .ck-it')].find(e => e.querySelector('.ck-t').textContent === 'Flash').scrollIntoView({ block: 'center' }); });
  const bFlash = await box('Flash'), bTrep = await box('Trépied');
  await pg.mouse.move(bFlash.x, bFlash.y); await pg.mouse.down(); await pg.waitForTimeout(520);
  for(let i = 1; i <= 8; i++){ await pg.mouse.move(bFlash.x, bFlash.y + (bTrep.y - bFlash.y + bTrep.h * 0.4) * i / 8); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await pg.waitForTimeout(300);
  t('Glisser le Flash sous le Trépied : l\'ordre change', await ordreG() === 'Disque | Câble USB | Trépied | Flash');
  await pg.evaluate(() => { [...document.querySelectorAll('#prVueIn .ck-it')].find(e => e.querySelector('.ck-t').textContent === 'Disque').scrollIntoView({ block: 'center' }); });
  const bDisq = await box('Disque'), bTr2 = await box('Trépied');
  await pg.mouse.move(bDisq.x, bDisq.y); await pg.mouse.down(); await pg.waitForTimeout(520);
  for(let i = 1; i <= 8; i++){ await pg.mouse.move(bDisq.x, bDisq.y + (bTr2.y - bDisq.y + bTr2.h * 0.4) * i / 8); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await pg.waitForTimeout(300);
  const o2 = await ordreG();
  t('Glisser le Disque : il emmène son câble (toujours collé dessous), il passe sous le Trépied', /Trépied \| Disque \| Câble USB/.test(o2) || /Trépied \| Flash \| Disque \| Câble USB/.test(o2));
  await pg.evaluate(() => { [...document.querySelectorAll('#prVueIn .ck-it')].find(e => e.querySelector('.ck-t').textContent === 'Câble USB').scrollIntoView({ block: 'center' }); });
  const bCab = await box('Câble USB'); const avant = await ordreG();
  await pg.mouse.move(bCab.x, bCab.y); await pg.mouse.down(); await pg.waitForTimeout(520);
  for(let i = 1; i <= 6; i++){ await pg.mouse.move(bCab.x, bCab.y + 60 * i / 6); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await pg.waitForTimeout(300);
  t('Un complément ne se glisse pas tout seul : l\'ordre ne change pas', await ordreG() === avant);
  // ====== Formulaire de kit : ajouter un élément sans nom => message clair ; avec nom => ajouté ======
  await pg.evaluate(() => { document.querySelectorAll('#prKitF').forEach(e => e.remove()); window.__toasts.length = 0; prKitForm(); });
  await pg.evaluate(() => { document.getElementById('prKDet').value = 'Batterie'; prKitAjout(); });
  t('Ajouter sans nom (seulement le détail) : un message dit quoi faire, rien n\'est ajouté', await pg.evaluate(() => PR.kf.items.length) === 0 && (await pg.evaluate(() => window.__toasts)).some(m => /Écris d'abord le nom/.test(m)));
  await pg.evaluate(() => { document.getElementById('prKAdd').value = 'Flash'; prKitAjout(); });
  t('Ajouter avec un nom : l\'élément est ajouté', await pg.evaluate(() => PR.kf.items.length === 1 && PR.kf.items[0].nom === 'Flash'));
  t('Le formulaire du kit est en 3 zones titrées', await pg.evaluate(() => document.querySelectorAll('#prKitF .ck-zone').length) === 3);
  await pg.evaluate(() => { document.querySelectorAll('#prKitF').forEach(e => e.remove()); PR.kf = null; });
  // ====== Compléments bien visibles, y compris sur un élément DEDANS ======
  await pg.evaluate(() => { document.querySelectorAll('#prKitF, #prKObj').forEach(e => e.remove()); prKitForm(); PR.kf.items = [{ nom: 'Mini PC', qte: 1, comp: [{ nom: 'Chargeur', qte: 1 }], sous: [{ nom: 'Écran Eizo', qte: 1, comp: [{ nom: 'Câble HDMI', qte: 2 }] }, { nom: 'Souris', qte: 1 }] }, { nom: 'Sac vide', qte: 1 }]; prKitItems(); });
  const cv = await pg.evaluate(() => { const r = [...document.querySelectorAll('#prKList .kl-row')].map(x => (x.querySelector('.kl-cl') || {}).textContent || '|' + (x.querySelector('.kl-cp') || {}).textContent); prKObjOpen(0); const d = [...document.querySelectorAll('#prKObj .kd-sub')].map(x => ((x.querySelector('.kl-cl') || {}).textContent || '') + '|' + ((x.querySelector('.kl-cp') || {}).textContent || '')); return { r, d }; });
  t('Liste des objets : « + Avec : Chargeur » écrit sur la ligne du Mini PC, rien sur le Sac vide', cv.r[0] === '+ Avec : Chargeur' && /^\|?$/.test(cv.r[1].replace('|undefined', '')));
  t('Élément dedans : « + Avec : Câble HDMI ×2 » écrit sur la ligne de l\'Écran Eizo', cv.d[0] === '+ Avec : Câble HDMI ×2|');
  t('Élément dedans sans complément : rien', cv.d[1] === '|');
  await pg.evaluate(() => { prKObjFermer(); document.querySelectorAll('#prKitF').forEach(e => e.remove()); PR.kf = null; });
  // ====== Photos : retrouvées malgré les majuscules, « Mes photos », emplacements créés à l'avance ======
  const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await pg.evaluate(px => { PR.lieuxPhotos = { 'Sac doux slim viltrox': px }; PR.lieuxListe = []; PR.lieuxDans = {}; }, PX);
  t('La photo est retrouvée même si le nom est écrit autrement (majuscules)', await pg.evaluate(() => { PR.lieuxDans = { 'Sac Doux Slim Viltrox': 'Valise' }; prEmpListe(); const ok = !!document.querySelector('#prEmp .emp-r img.lx-ph'); document.getElementById('prEmp').remove(); PR.lieuxDans = {}; return ok; }));
  await pg.evaluate(() => { prPhotoSheet({ titre: 'Photo : Boîte', courant: null, onPick: d => { window.__pris = d; } }); });
  await pg.evaluate(() => prBibOuvrir()); await pg.waitForTimeout(500);
  t('« Mes photos » propose la photo déjà utilisée dans l\'app', await pg.evaluate(() => document.querySelectorAll('#prBib .bib-i').length) >= 1);
  await pg.evaluate(() => document.querySelector('#prBib .bib-i').click());
  t('Toucher une photo de « Mes photos » la remet sur l\'objet (sans refaire de photo)', await pg.evaluate(px => window.__pris === px, PX));
  await pg.evaluate(async px => { await prBibAjout(px, 'Test'); }, PX);
  t('« Mes photos » : pas de doublon', (await pg.evaluate(async () => (await prBibListe()).length)) === 1);
  await pg.evaluate(() => prLxNouv());
  await pg.evaluate(() => { document.getElementById('prLnNom').value = 'Carton du placard'; prLxNouvGo(); });
  await pg.evaluate(() => prLxNouv());
  await pg.evaluate(() => { document.getElementById('prLnNom').value = 'Pochette flash'; document.getElementById('prLnDans').value = 'Carton du placard'; prLxNouvGo(); });
  const EM = await pg.evaluate(() => ({ liste: PR.lieuxListe.slice(), dans: PR.lieuxDans['Pochette flash'], noms: prEmpNoms() }));
  t('Emplacements créés à l\'avance (sans objet dedans) : ils existent et se retrouvent dans la liste', EM.liste.includes('Carton du placard') && EM.noms.includes('Pochette flash'));
  t('La pochette est bien rangée dans le carton', EM.dans === 'Carton du placard');
  await pg.evaluate(() => { document.querySelectorAll('#prBib, #prPhC, #prLxN, #prEmp').forEach(e => e.remove()); });
  // ====== Formulaire de kit : choisir l'emplacement parmi ceux qui existent ======
  await pg.evaluate(() => { document.querySelectorAll('#prKitF, #prKLieuK').forEach(e => e.remove()); PR.lieuxListe = ['Carton du placard', 'Sac noir']; PR.lieuxDans = { 'Pochette flash': 'Sac noir' }; PR.lieuxPhotos = {}; prKitForm(); });
  t('Emplacement du kit : un bouton « Choisir l\'emplacement » (plus de case à écrire)', /Choisir l'emplacement/.test(await pg.innerText('#prKLieuBtn')) && await pg.evaluate(() => document.getElementById('prKLieu').type) === 'hidden');
  await pg.evaluate(() => prKitLieuKit());
  const lk = await pg.evaluate(() => [...document.querySelectorAll('#prKLieuK .lx-main b')].map(x => x.textContent));
  t('Le choix propose les emplacements existants (Sac noir, Pochette flash dedans, Carton du placard)', lk.includes('Sac noir') && lk.includes('Pochette flash') && lk.includes('Carton du placard'));
  await pg.evaluate(() => { [...document.querySelectorAll('#prKLieuK .lx-main')].find(b => b.textContent.includes('Pochette flash')).click(); });
  t('Choisir un emplacement existant : il est mis sur le kit et affiché', await pg.evaluate(() => document.getElementById('prKLieu').value) === 'Pochette flash' && /Pochette flash/.test(await pg.innerText('#prKLieuBtn')) && !(await pg.evaluate(() => !!document.getElementById('prKLieuK'))));
  await pg.evaluate(() => prKitLieuKit()); await pg.evaluate(() => prKitLieuKitGo('Valise neuve'));
  t('On peut aussi en créer un nouveau : il est gardé dans la liste', await pg.evaluate(() => document.getElementById('prKLieu').value === 'Valise neuve' && PR.lieuxListe.includes('Valise neuve')));
  await pg.evaluate(() => { document.querySelectorAll('#prKitF, #prKLieuK').forEach(e => e.remove()); PR.kf = null; });
  // ====== Gérer un emplacement : renommer, supprimer, choisir plusieurs ======
  await pg.evaluate(() => {
    document.querySelectorAll('#prEmp, #prLxR, #prKLieuD').forEach(e => e.remove()); window.__conf = 0;
    PR.kf = null; PR.lieuxListe = ['Carton']; PR.lieuxDans = { 'Pochette': 'Valise', 'Valise': 'Carton' }; PR.lieuxPhotos = { 'Valise': 'data:image/png;base64,AAAA' }; PR.lieuxCouleur = { 'Valise': '#fff' }; PR.bases = {};
    PR.kits = [{ id: 7, nom: 'Kit A', lieu: 'Valise', items: [{ nom: 'Flash', qte: 1, lieu: 'Pochette' }, { nom: 'Pile', qte: 1, sous: [{ nom: 'AA', qte: 1, lieu: 'Valise' }] }] }];
    PR.preps = [{ id: 9, titre: 'Test', items: [{ id: 'q', nom: 'Flash', qte: 1, lieu: 'Valise', base_lieu: 'Pochette' }], rappels: [], suivi: {} }];
    prEmpListe();
  });
  t('Mes emplacements : boutons « Choisir plusieurs » et « + Nouvel emplacement »', /Choisir plusieurs/.test(await pg.innerText('#prEmp')) && /Nouvel emplacement/.test(await pg.innerText('#prEmp')));
  await pg.evaluate(() => prLxRenom('Valise')); await pg.evaluate(() => { document.getElementById('prLxRN').value = 'Grande valise'; return prLxRenomGo('Valise'); }); await pg.waitForTimeout(300);
  const R1 = await pg.evaluate(() => ({ dans: PR.lieuxDans, ph: !!PR.lieuxPhotos['Grande valise'] && !PR.lieuxPhotos['Valise'], col: !!PR.lieuxCouleur['Grande valise'], kit: PR.kits[0].lieu, f: PR.kits[0].items[0].lieu, aa: PR.kits[0].items[1].sous[0].lieu, base: PR.preps[0].items[0].lieu }));
  t('Renommer « Valise » : le nom change partout (sous-emplacements, photo, couleur, kit, éléments, checklist)', R1.dans['Pochette'] === 'Grande valise' && R1.dans['Grande valise'] === 'Carton' && R1.ph && R1.col && R1.kit === 'Grande valise' && R1.aa === 'Grande valise' && R1.base === 'Grande valise' && R1.f === 'Pochette');
  await pg.evaluate(() => { prLxRenom('Pochette'); document.getElementById('prLxRN').value = 'Carton'; return prLxRenomGo('Pochette'); });
  t('Renommer avec un nom déjà pris : refusé', await pg.evaluate(() => PR.lieuxDans['Pochette'] === 'Grande valise'));
  await pg.evaluate(() => prLxSupprimer(['Grande valise'])); await pg.waitForTimeout(300);
  const R2 = await pg.evaluate(() => ({ conf: window.__conf, dans: PR.lieuxDans, ph: Object.keys(PR.lieuxPhotos).length, kit: PR.kits[0].lieu, aa: PR.kits[0].items[1].sous[0].lieu, f: PR.kits[0].items[0].lieu, lieu: PR.preps[0].items[0].lieu, base: PR.preps[0].items[0].base_lieu }));
  t('Supprimer « Grande valise » : une question, puis la pochette passe dans le carton', R2.conf === 1 && R2.dans['Pochette'] === 'Carton' && !('Grande valise' in R2.dans));
  t('Supprimer : kit, élément et checklist perdent seulement cet emplacement (rien d\'autre n\'est touché)', R2.kit === null && !R2.aa && R2.f === 'Pochette' && !R2.lieu && R2.base === 'Pochette' && R2.ph === 0);
  await pg.evaluate(() => { PR.lieuxDans = { 'A': '', 'B': '', 'C': 'B' }; PR.lieuxListe = ['A', 'B', 'C']; PR.kits = []; PR.preps = []; prEmpMulti(true); prEmpCoche('A'); prEmpCoche('B'); });
  t('Choisir plusieurs : « 2 choisis » et le bouton Supprimer est actif', /2 choisis/.test(await pg.innerText('#prEmpBar')) && await pg.evaluate(() => !document.getElementById('prEmpBarDel').disabled));
  await pg.evaluate(() => prLxSupprimer([...PR.empSel])); await pg.waitForTimeout(300);
  t('Supprimer plusieurs d\'un coup : A et B disparaissent, C reste', await pg.evaluate(() => !PR.lieuxListe.includes('A') && !PR.lieuxListe.includes('B') && PR.lieuxListe.includes('C') && PR.empSel === null));
  await pg.evaluate(() => { document.querySelectorAll('#prEmp, #prLxR, #prKLieuD').forEach(e => e.remove()); PR.kits = []; PR.preps = []; });
  // ====== Photo d'un grand kit ======
  await pg.evaluate(px => { document.querySelectorAll('#prKitF, #prKits').forEach(e => e.remove()); PR.kitPhotos = { 7: px }; PR.kits = [{ id: 7, nom: 'Mes flashs', lieu: '', items: [{ nom: 'Flash', qte: 1 }] }, { id: 8, nom: 'Sans photo', lieu: '', items: [{ nom: 'X', qte: 1 }] }]; prKits(); }, PX);
  t('Liste des kits : la photo du kit s\'affiche sur sa carte, pas sur l\'autre', await pg.evaluate(() => { const c = [...document.querySelectorAll('#prKits .pr-card')]; return c.length === 2 && c.filter(x => x.querySelector('.ic img')).length === 1; }));
  await pg.evaluate(() => { document.querySelectorAll('#prKits').forEach(e => e.remove()); prKitForm(7); });
  t('Écran du kit : le cadre photo montre la photo du kit', await pg.evaluate(() => !!document.querySelector('#prKitPhB img')));
  await pg.evaluate(() => { document.querySelectorAll('#prKitF').forEach(e => e.remove()); prKitForm(8); });
  t('Kit sans photo : le cadre propose d\'en ajouter une', await pg.evaluate(() => !document.querySelector('#prKitPhB img')) && /Photo du kit/.test(await pg.innerText('#prKitF')));
  await pg.evaluate(() => { PR.kf.id = null; PR.kf.photo = ''; prKitPhoto(); PR.ph.onPick('data:image/png;base64,ZZZZ'); });
  t('Nouveau kit : la photo choisie est gardée en attendant l\'enregistrement', await pg.evaluate(() => PR.kf.photo === 'data:image/png;base64,ZZZZ' && !!document.querySelector('#prKitPhB img')));
  await pg.evaluate(() => { document.querySelectorAll('#prKitF, #prPhC').forEach(e => e.remove()); PR.kf = null; PR.kits = []; PR.kitPhotos = {}; });
  // ====== Blocs visibles : un objet + ses éléments = une grande carte ======
  const bl = await pg.evaluate(() => {
    const el = document.getElementById('prVueIn'); const sv = el.innerHTML;
    el.innerHTML = '<div class="ck-it ck-chef" id="z1"></div><div class="ck-it ck-sous" id="z2"></div><div class="ck-it ck-sous" id="z3"></div><div class="ck-it" id="z4"></div><div class="ck-it ck-chef" id="z5"></div><div class="ck-it" id="z6"></div>';
    prBlocMarque(); const c = i => document.getElementById('z' + i).className; const r = [c(1), c(2), c(3), c(4), c(5), c(6)];
    el.innerHTML = sv; return r;
  });
  t('Bloc : début sur l\'objet, milieu, fin sur le dernier élément', /bl-t/.test(bl[0]) && /bl-m/.test(bl[1]) && /bl-m/.test(bl[2]) && /bl-f/.test(bl[2]) && !/bl-/.test(bl[3]));
  t('Un objet sans élément dedans ne forme pas de bloc', !/bl-/.test(bl[4]) && !/bl-/.test(bl[5]));
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
