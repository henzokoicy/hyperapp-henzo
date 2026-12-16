// Dépôt de fichiers (écran Super App) : créer, partager, lister, télécharger, fermer, nouveau code, supprimer — avec un faux serveur
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><div id="page-galerie"><div class="container"><div id="galBody"><div class="x">liste</div></div></div></div>
<script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
window._alerts=[]; function agAlert(m){ window._alerts.push(m); } function agToast(){}
window._confirm=true; function agConfirm(){ return Promise.resolve(window._confirm); }
var galPwd='mdp', galCurrent=null; window.CA_ITEMS=[]; window._appels=[]; window._opened=[]; window.open=(u)=>window._opened.push(u);
var R2=true, depots=[], fichiers={};
async function galApi(p,o){ o=o||{}; const m=o.method||'GET'; window._appels.push(m+' '+p);
  if(p==='/api/admin/depots/etat') return {r2:R2,maxGo:200};
  if(p==='/api/admin/depots' && m==='GET') return {depots: depots.slice()};
  if(p==='/api/admin/depots' && m==='POST'){ const d={id:'abcdefghijklmnop',nom:o.json.nom,note:o.json.note,code:'482913',actif:true,ouvert:true,cree:new Date().toISOString(),lien:'https://g.test/depot.html?d=abcdefghijklmnop'}; depots.unshift(d); return {depot:d}; }
  let r=p.match(/^\\/api\\/admin\\/depots\\/(\\w+)(\\/fichiers|\\/lien)?/);
  if(r){ const d=depots.find(x=>x.id===r[1]);
    if(r[2]==='/fichiers' && m==='GET') return {fichiers:fichiers[r[1]]||[],enCours:[{nom:'gros.mov'}]};
    if(r[2]==='/fichiers' && m==='DELETE'){ fichiers[r[1]]=(fichiers[r[1]]||[]).filter(f=>!o.json.noms.includes(f.cle)); return {supprimes:1}; }
    if(r[2]==='/lien') return {url:'https://r2.test/x?sig=1'};
    if(m==='PUT'){ if(o.json.nouveauCode) d.code='777000'; if('actif' in o.json){ d.actif=o.json.actif; d.ouvert=o.json.actif; } return {depot:d}; }
    if(m==='DELETE'){ depots=depots.filter(x=>x.id!==r[1]); return {ok:true}; } }
  throw new Error('inconnu '+p); }
</script><script src="/depots.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/depots.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/depots.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(400);
  t('bouton d\'entrée dans l\'onglet Galerie', (await p.locator('#depotsEntree').count()) === 1);
  t('entrée dans le guide de recherche', await p.evaluate(() => CA_ITEMS.some(i => i.id === 'depots' && i.go[0] === 'depotsOuvrir')));
  await p.locator('#depotsEntree').click(); await p.waitForTimeout(300);
  let tx = await p.locator('#depots').innerText();
  t('liste vide : message et bouton nouveau', /Aucun portail/.test(tx) && /Nouveau portail/.test(tx));
  await p.evaluate(() => depotsNouveau()); await p.fill('#dpNom', 'Rushs Koné'); await p.fill('#dpNote', 'Tout mettre'); await p.evaluate(() => depotsCreer()); await p.waitForTimeout(300);
  tx = await p.locator('#depots').innerText();
  t('portail créé : lien, code et nom affichés', /Rushs Koné/.test(tx) && /482913/.test(tx) && /depot\.html\?d=abcdefghijklmnop/.test(tx));
  t('rien reçu pour l\'instant', /Rien reçu/.test(tx) && /1 envoi\(s\) en cours/.test(tx));
  await p.evaluate(() => depotsWhatsapp());
  const w = await p.evaluate(() => _opened[0]); t('WhatsApp : message avec lien et code', /wa\.me/.test(w) && decodeURIComponent(w).includes('482913') && decodeURIComponent(w).includes('depot.html?d='));
  await p.evaluate(() => { fichiers.abcdefghijklmnop = [{ cle: 'k1', nom: 'rush 1.mp4', taille: 3221225472, date: new Date().toISOString() }, { cle: 'k2', nom: 'photo.CR3', taille: 25000000 }]; });
  await p.evaluate(() => depotsActualiser()); await p.waitForTimeout(300);
  tx = await p.locator('#depots').innerText();
  t('fichiers listés avec tailles lisibles', /rush 1\.mp4/.test(tx) && /3,00 Go/.test(tx) && /Fichiers reçus \(2/.test(tx));
  let dl = null; await p.evaluate(() => { HTMLAnchorElement.prototype.click = function(){ window._dl = this.href; }; });
  await p.evaluate(() => depotsTelecharger(0)); await p.waitForTimeout(200);
  t('téléchargement : lien signé utilisé', (await p.evaluate(() => window._dl)) === 'https://r2.test/x?sig=1');
  await p.evaluate(() => { _confirm = false; }); await p.evaluate(() => depotsSupprFichier(1)); await p.waitForTimeout(200);
  t('suppression refusée dans la confirmation : fichier gardé', await p.evaluate(() => fichiers.abcdefghijklmnop.length) === 2);
  await p.evaluate(() => { _confirm = true; }); await p.evaluate(() => depotsSupprFichier(1)); await p.waitForTimeout(300);
  t('suppression confirmée : fichier retiré', await p.evaluate(() => fichiers.abcdefghijklmnop.length) === 1);
  await p.evaluate(() => depotsBascule()); await p.waitForTimeout(200);
  t('portail fermé', /est fermé/.test(await p.locator('#depots').innerText()));
  await p.evaluate(() => depotsBascule()); await p.waitForTimeout(200);
  await p.evaluate(() => depotsNouveauCode()); await p.waitForTimeout(200);
  t('nouveau code affiché', /777000/.test(await p.locator('#depots').innerText()));
  await p.evaluate(() => { _confirm = false; }); await p.evaluate(() => depotsSupprPortail()); await p.waitForTimeout(150);
  t('suppression du portail refusée : il reste', await p.evaluate(() => depots.length) === 1);
  await p.evaluate(() => { _confirm = true; }); await p.evaluate(() => depotsSupprPortail()); await p.waitForTimeout(300);
  t('portail supprimé', await p.evaluate(() => depots.length) === 0 && /Aucun portail/.test(await p.locator('#depots').innerText()));
  await p.evaluate(() => { R2 = false; }); await p.evaluate(() => depotsOuvrir()); await p.waitForTimeout(300);
  t('R2 absent : avertissement clair', /R2 n'est pas encore branché/.test(await p.locator('#depots').innerText()));
  t('aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC'); process.exit(ko ? 1 : 0);
})();
