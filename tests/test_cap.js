// Ma route 2027 : objectif, mission du jour, victoires, bilan, idées.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const iso = j => new Date(Date.now() - j * 86400000).toISOString();
const ymd = d => d.toISOString().slice(0, 10);
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<div id="agDashMini"><div class="ag-hello">Bonjour</div></div>
<script>
function agEsc(s){return String(s)} function agIcon(){return ''} function agToast(m){ window._toast=m; }
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML=h; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agRenderDashMini(){}
const sb = { auth: { getUser: async () => ({ data: { user: null } }) } };
const _w=[]; window.open=function(u){ _w.push(u); };
let txs=[{id:1,type:'revenu',amount:300000,date:'${ymd(new Date())}'},{id:2,type:'depense',amount:5000,date:'${ymd(new Date())}'}];
let shoots=[{id:1,price:100000,montant_recu:100000,status:'shoote',date:'${iso(2)}'},{id:2,price:80000,montant_recu:0,status:'shoote',date:'${iso(3)}'},{id:3,price:60000,montant_recu:0,status:'planifie',date:'${iso(-4)}'}];
let clients=[{id:1,name:'A',created_at:'${iso(2)}'},{id:2,name:'B',created_at:'${iso(40)}'}];
let notes=[]; async function dbInsert(t,d){ return Object.assign({id:9},d); }
function showTab(){}
</script><script src="/cap.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/cap.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/cap.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(1200);
  t('carte sur l\'Accueil', await p.locator('#hzCap').count() === 1);
  t('carte propose de fixer l\'objectif', /objectif/i.test(await p.locator('#hzCap').innerText()));
  await p.locator('#hzCap .cap-ouvrir').click();
  t('Ma route s\'ouvre', await p.locator('#agCap').count() === 1);
  t('mission du jour affichée', await p.locator('#agCap .cap-fait').count() === 1);
  t('champ objectif', await p.locator('#capObj').count() === 1);
  await p.fill('#capObj', '500000'); await p.locator('#agCap .cap-obj').click();
  const txt = await p.locator('#capCorps').innerText();
  t('objectif : argent reçu 300 000', /300 000/.test(txt));
  t('objectif : il manque 200 000', /200 000/.test(txt));
  t('objectif : séances à faire (prix moyen 80 000 -> 3)', /3 séances/.test(txt));
  t('objectif gardé sur l\'appareil', await p.evaluate(() => JSON.parse(localStorage.getItem('hz_cap')).objectif) === 500000);
  const m1 = await p.locator('#capCorps b').first().innerText().catch(() => '');
  const avant = await p.evaluate(() => agCap.missionDuJour().mission.id);
  await p.locator('#agCap .cap-autre').click();
  const apres = await p.evaluate(() => agCap.missionDuJour().mission.id);
  t('« Une autre mission » change la mission', avant !== apres);
  await p.locator('#agCap .cap-fait').click(); await p.waitForTimeout(150);
  t('mission faite enregistrée', await p.evaluate(() => agCap.missionDuJour().fait) === true);
  t('série de 1 jour sur la carte', /Série : 1/.test(await p.locator('#hzCap').innerText()));
  // Victoires
  await p.locator('#agCap .cap-onglet[data-v="victoires"]').click();
  t('victoire automatique : séance payée', /séance payée/.test(await p.locator('#capCorps').innerText()));
  t('victoire automatique : nouveau client', /nouveau client/.test(await p.locator('#capCorps').innerText()));
  await p.fill('#capVic', 'Un mariage réservé pour mars'); await p.locator('#agCap .cap-vic').click();
  t('victoire ajoutée', /Un mariage réservé/.test(await p.locator('#capCorps').innerText()));
  await p.locator('#agCap .cap-vic-del').click();
  t('victoire retirée', !/Un mariage réservé/.test(await p.locator('#capCorps').innerText()));
  // Bilan
  await p.locator('#agCap .cap-onglet[data-v="bilan"]').click();
  const bil = await p.locator('#capCorps').innerText();
  t('bilan : 2 séances faites', /Séances faites\s*2/.test(bil));
  t('bilan : argent reçu', /Argent reçu\s*300 000/.test(bil));
  t('bilan : à encaisser 80 000', /80 000/.test(bil));
  t('bilan : pas suivant = récupérer l\'argent', /Récupère 80 000/.test(bil));
  // Idées
  await p.locator('#agCap .cap-onglet[data-v="idees"]').click();
  t('idées : offres', /Pack Mariage complet/.test(await p.locator('#capCorps').innerText()));
  await p.locator('#agCap .cap-niche[data-n="marque"]').click();
  t('niche : retire les offres marque', !/Contenu mensuel pour marque/.test(await p.locator('#capCorps').innerText()));
  await p.locator('#agCap .cap-sous[data-s="contenus"]').click();
  t('idées : contenus', /Avant \/ après/.test(await p.locator('#capCorps').innerText()));
  await p.locator('#agCap .cap-sous[data-s="ia"]').click();
  t('idées : IA', /Tri des photos/.test(await p.locator('#capCorps').innerText()));
  await p.locator('#agCap .cap-sous[data-s="clients"]').click();
  t('clients : partenaires', /Traiteurs/.test(await p.locator('#capCorps').innerText()));
  await p.locator('#agCap .cap-wa').first().click();
  t('WhatsApp ouvert avec le message', await p.evaluate(() => _w.length === 1 && _w[0].includes('wa.me') && _w[0].includes('Henzo')));
  await p.locator('#agCap .cap-sous[data-s="offres"]').click();
  await p.locator('#agCap .cap-note').first().click(); await p.waitForTimeout(150);
  t('Garder en note', await p.evaluate(() => notes.length === 1 && notes[0].category === 'idee'));
  t('aucun mot de baisse de prix', !/baisse|solde|rabais|moins cher/i.test(fs.readFileSync(ROOT + '/cap.js', 'utf8').replace(/jamais de baisse de prix|sans baisser ton prix|Pas de baisse|pas moins cher|pas de baisse|Ne pas se vendre|baisse de prix/gi, '')));
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
